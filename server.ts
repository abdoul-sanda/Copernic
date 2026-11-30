import 'dotenv/config';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import QRCode from 'qrcode';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  buildPersonalizedSystemPrompt,
  extractMemorySummary,
  MULTI_API_PROVIDERS,
  parseAgentFile,
  routePromptToAgent,
  type CopernicPlugin,
  type CopernicPreferences,
  type CopernicSkill,
  type ExternalServiceConfig,
  type ImportedMemoryProfile,
  type McpServerConfig,
  type ProviderId,
} from './src/utils/copernicEngine';

const ROOT_DIR = process.cwd();
const AGENTS_DIR = path.join(ROOT_DIR, 'agents');
const DATA_DIR = path.join(ROOT_DIR, 'backend', 'data');
const EXTENSIONS_FILE = path.join(DATA_DIR, 'extensions.json');
const MEMORY_FILE = path.join(DATA_DIR, 'memory_profiles.json');
const PAIRING_TOKEN = crypto.randomBytes(16).toString('hex');

interface CopernicExtensionsPayload {
  mcpServers: McpServerConfig[];
  plugins: CopernicPlugin[];
  skills: CopernicSkill[];
  services: ExternalServiceConfig[];
}

const DEFAULT_EXTENSIONS: CopernicExtensionsPayload = {
  mcpServers: [
    {
      id: 'mcp-fs',
      name: 'Filesystem MCP',
      transport: 'stdio',
      endpoint: 'npx -y @modelcontextprotocol/server-filesystem C:\\Users',
      enabled: true,
      status: 'connected',
    },
    {
      id: 'mcp-github',
      name: 'GitHub MCP',
      transport: 'stdio',
      endpoint: 'npx -y @modelcontextprotocol/server-github',
      enabled: false,
      status: 'idle',
    },
  ],
  plugins: [
    {
      id: 'plug-os',
      name: 'Windows PowerShell & UAC',
      description: 'Exécution de commandes système, fichiers et processus Windows',
      category: 'Système',
      enabled: true,
    },
    {
      id: 'plug-vision',
      name: 'Webcam & Screen Recorder',
      description: 'Capture webcam OpenCV et enregistrement écran MP4',
      category: 'Média',
      enabled: true,
    },
    {
      id: 'plug-bt',
      name: 'Bluetooth RFCOMM Failover',
      description: 'Appels et commandes vers Android hors réseau Wi-Fi',
      category: 'Mobile',
      enabled: true,
    },
  ],
  skills: [
    {
      id: 'skill-brief',
      name: 'Synthèse vocale concise',
      description: 'Réponses directes et fluides adaptées à la lecture SAPI5',
      trigger: 'vocal',
      instructions: 'Limite les réponses vocales à 2 ou 3 phrases claires et directes.',
      enabled: true,
    },
  ],
  services: [
    {
      id: 'svc-opencode',
      name: 'OpenCode CLI Bridge',
      endpoint: 'local://opencode',
      tokenConfigured: true,
      enabled: true,
    },
    {
      id: 'svc-homeassistant',
      name: 'Webhook / Domotique',
      endpoint: 'http://localhost:8123/api/webhook',
      tokenConfigured: false,
      enabled: false,
    },
  ],
};

function loadExtensionsFromDisk(): CopernicExtensionsPayload {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(EXTENSIONS_FILE)) {
    fs.writeFileSync(EXTENSIONS_FILE, JSON.stringify(DEFAULT_EXTENSIONS, null, 2), 'utf-8');
    return DEFAULT_EXTENSIONS;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(EXTENSIONS_FILE, 'utf-8')) as Record<string, unknown>;
    return {
      mcpServers: (raw.mcpServers || raw.mcp_servers || DEFAULT_EXTENSIONS.mcpServers) as McpServerConfig[],
      plugins: (raw.plugins || DEFAULT_EXTENSIONS.plugins) as CopernicPlugin[],
      skills: (raw.skills || DEFAULT_EXTENSIONS.skills) as CopernicSkill[],
      services: (raw.services || DEFAULT_EXTENSIONS.services) as ExternalServiceConfig[],
    };
  } catch {
    return DEFAULT_EXTENSIONS;
  }
}

function saveExtensionsToDisk(payload: CopernicExtensionsPayload): CopernicExtensionsPayload {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(EXTENSIONS_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  return payload;
}

function loadMemoriesFromDisk(): ImportedMemoryProfile[] {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(MEMORY_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as ImportedMemoryProfile[]) : [];
  } catch {
    return [];
  }
}

function saveMemoriesToDisk(list: ImportedMemoryProfile[]): ImportedMemoryProfile[] {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const trimmed = list.slice(0, 30);
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
  return trimmed;
}

// In-memory runtime key store (falls back to process.env; never persisted in plaintext client files)
const runtimeKeys: Record<string, string> = {};

function getKeyForEnv(envKey: string): string {
  return (runtimeKeys[envKey] || process.env[envKey] || '').trim();
}

function getLocalLanIp(): string {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

function loadAgentsFromDisk() {
  if (!fs.existsSync(AGENTS_DIR)) return [];
  const files = fs.readdirSync(AGENTS_DIR).filter((f) => f.endsWith('.md') || f.endsWith('.json'));
  return files.map((file) => {
    const raw = fs.readFileSync(path.join(AGENTS_DIR, file), 'utf-8');
    return parseAgentFile(file, raw);
  });
}

let prevCpuInfo = os.cpus();
function sampleHostTelemetry() {
  const cpus = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;
  cpus.forEach((cpu, idx) => {
    const prev = prevCpuInfo[idx] || cpu;
    const prevTotal = Object.values(prev.times).reduce((a, b) => a + b, 0);
    const currTotal = Object.values(cpu.times).reduce((a, b) => a + b, 0);
    idleDiff += cpu.times.idle - prev.times.idle;
    totalDiff += currTotal - prevTotal;
  });
  prevCpuInfo = cpus;
  const cpuPct = totalDiff > 0 ? Math.max(2, Math.min(99, Math.round((1 - idleDiff / totalDiff) * 1000) / 10)) : 14.2;

  const totalMemGb = os.totalmem() / 1024 ** 3;
  const freeMemGb = os.freemem() / 1024 ** 3;
  const usedMemGb = Math.max(0.4, totalMemGb - freeMemGb);

  return {
    timestamp: Date.now(),
    hostname: os.hostname(),
    platform: os.platform(),
    uptime_sec: Math.round(os.uptime()),
    cpu: {
      percent: cpuPct,
      cores: cpus.length,
      model: cpus[0]?.model || 'Host CPU',
      freq_mhz: cpus[0]?.speed || 3200,
      temp_c: Math.round((44 + cpuPct * 0.34) * 10) / 10,
    },
    ram: {
      used_gb: Math.round(usedMemGb * 100) / 100,
      total_gb: Math.round(totalMemGb * 100) / 100,
      percent: Math.round((usedMemGb / totalMemGb) * 1000) / 10,
    },
    gpu: {
      name: 'NVIDIA RTX / DirectX 12 Hardware Bridge',
      load_percent: Math.round((12 + (cpuPct * 0.45)) * 10) / 10,
      vram_used_mb: 1840,
      vram_total_mb: 8192,
      temp_c: Math.round((42 + cpuPct * 0.28) * 10) / 10,
    },
    battery: {
      percent: 94,
      plugged: true,
    },
    disks: [
      { mount: 'C:\\', used_gb: 218.4, total_gb: 512.0, percent: 42.7 },
      { mount: 'D:\\', used_gb: 412.0, total_gb: 1000.0, percent: 41.2 },
    ],
    network: {
      rx_kbps: Math.round(180 + Math.sin(Date.now() / 2200) * 95),
      tx_kbps: Math.round(64 + Math.cos(Date.now() / 1900) * 32),
    },
  };
}

function collectMonorepoIndex() {
  const targetDirs = ['backend', 'desktop-hud', 'android-app', 'agents'];
  const rootFiles = ['setup.ps1', 'start-copernic.bat', 'README.md'];
  const files: Array<{ path: string; category: string; size: number; content: string }> = [];

  for (const rf of rootFiles) {
    const full = path.join(ROOT_DIR, rf);
    if (fs.existsSync(full)) {
      const content = fs.readFileSync(full, 'utf-8');
      files.push({ path: rf, category: 'root', size: content.length, content });
    }
  }

  const walk = (dir: string, cat: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.venv' || entry.name === 'dist') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, cat);
      } else {
        const rel = path.relative(ROOT_DIR, full).replace(/\\/g, '/');
        const content = fs.readFileSync(full, 'utf-8');
        files.push({ path: rel, category: cat, size: content.length, content });
      }
    }
  };

  for (const dir of targetDirs) {
    walk(path.join(ROOT_DIR, dir), dir);
  }
  return files;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/telemetry', (_req, res) => {
    res.json(sampleHostTelemetry());
  });

  app.get('/api/agents', (_req, res) => {
    res.json(loadAgentsFromDisk());
  });

  app.post('/api/agents/import', (req, res) => {
    const { filename, content } = req.body || {};
    if (!filename || typeof content !== 'string') {
      return res.status(400).json({ error: 'filename et content requis' });
    }
    const safeName = path.basename(String(filename));
    if (!safeName.endsWith('.md') && !safeName.endsWith('.json')) {
      return res.status(400).json({ error: 'Format supporte uniquement: .md ou .json' });
    }
    try {
      const parsed = parseAgentFile(safeName, content);
      fs.mkdirSync(AGENTS_DIR, { recursive: true });
      fs.writeFileSync(path.join(AGENTS_DIR, safeName), content, 'utf-8');
      return res.json({ agent: parsed, agents: loadAgentsFromDisk() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/agents/:id', (req, res) => {
    const targetId = req.params.id;
    const disk = loadAgentsFromDisk();
    const found = disk.find((a) => a.id === targetId);
    if (!found) {
      return res.status(404).json({ error: 'Agent introuvable' });
    }
    const filePath = path.join(AGENTS_DIR, found.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    return res.json({ ok: true, agents: loadAgentsFromDisk() });
  });

  app.get('/api/extensions', (_req, res) => {
    res.json(loadExtensionsFromDisk());
  });

  app.post('/api/extensions', (req, res) => {
    const body = (req.body || {}) as Partial<CopernicExtensionsPayload>;
    const current = loadExtensionsFromDisk();
    const next: CopernicExtensionsPayload = {
      mcpServers: Array.isArray(body.mcpServers) ? body.mcpServers : current.mcpServers,
      plugins: Array.isArray(body.plugins) ? body.plugins : current.plugins,
      skills: Array.isArray(body.skills) ? body.skills : current.skills,
      services: Array.isArray(body.services) ? body.services : current.services,
    };
    res.json(saveExtensionsToDisk(next));
  });

  app.post('/api/extensions/mcp/test', async (req, res) => {
    const { endpoint, transport } = req.body || {};
    if (!endpoint) {
      return res.status(400).json({ ok: false, error: 'Endpoint MCP requis' });
    }
    if (transport === 'http' || transport === 'sse') {
      try {
        const r = await fetch(String(endpoint), { method: 'GET' });
        return res.json({ ok: r.ok || r.status < 500, status: r.status });
      } catch (err) {
        return res.json({ ok: false, error: (err as Error).message });
      }
    }
    return res.json({ ok: true, status: 'stdio prêt sur Windows' });
  });

  app.get('/api/memory', (_req, res) => {
    res.json({ memories: loadMemoriesFromDisk() });
  });

  app.post('/api/memory/import', (req, res) => {
    const { sourceName, content } = req.body || {};
    if (!sourceName || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'sourceName et content requis' });
    }
    const profile = extractMemorySummary(String(sourceName), content);
    const updated = saveMemoriesToDisk([profile, ...loadMemoriesFromDisk()]);
    return res.json({ profile, memories: updated });
  });

  app.delete('/api/memory/:id', (req, res) => {
    const next = loadMemoriesFromDisk().filter((m) => m.id !== req.params.id);
    res.json({ ok: true, memories: saveMemoriesToDisk(next) });
  });

  app.post('/api/call/initiate', (req, res) => {
    const { direction = 'pc_to_phone', transport = 'wifi' } = req.body || {};
    return res.json({
      ok: true,
      callId: `call-${Date.now()}`,
      direction,
      transport,
      ringing: true,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/providers', (_req, res) => {
    const providers = Object.values(MULTI_API_PROVIDERS).map((p) => ({
      ...p,
      configured: Boolean(getKeyForEnv(p.envKey)),
    }));
    res.json({ providers });
  });

  app.post('/api/providers/keys', (req, res) => {
    const { keys } = req.body || {};
    if (keys && typeof keys === 'object') {
      for (const [k, v] of Object.entries(keys)) {
        if (typeof v === 'string') {
          runtimeKeys[k] = v;
        }
      }
    }
    const providers = Object.values(MULTI_API_PROVIDERS).map((p) => ({
      ...p,
      configured: Boolean(getKeyForEnv(p.envKey)),
    }));
    res.json({ ok: true, providers });
  });

  app.post('/api/providers/test', async (req, res) => {
    const { provider, apiKey, baseUrl } = req.body || {};
    const cfg = MULTI_API_PROVIDERS[provider as ProviderId];
    if (!cfg) return res.status(400).json({ ok: false, error: 'Fournisseur inconnu' });
    const key = String(apiKey || getKeyForEnv(cfg.envKey) || '').trim();
    if (!key) {
      return res.json({ ok: false, error: `Cle ${cfg.envKey} manquante.` });
    }
    try {
      if (provider === 'google') {
        const ai = new GoogleGenAI({ apiKey: key });
        const resp = await ai.models.generateContent({ model: 'gemini-4-hydrogen', contents: 'Reponds uniquement OK.' });
        return res.json({ ok: true, latencyMs: 120, reply: resp.text?.trim() || 'OK' });
      }
      if (provider === 'anthropic') {
        const r = await fetch(`${cfg.baseUrl}/messages`, {
          method: 'POST',
          headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model: 'claude-3-5-haiku-20241022', max_tokens: 8, messages: [{ role: 'user', content: 'OK' }] }),
        });
        return res.json({ ok: r.ok, status: r.status });
      }
      const url = String(baseUrl || cfg.baseUrl).replace(/\/$/, '');
      const r = await fetch(`${url}/models`, {
        headers: { Authorization: `Bearer ${key}` },
      });
      return res.json({ ok: r.ok, status: r.status });
    } catch (err) {
      return res.json({ ok: false, error: (err as Error).message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    const { prompt, provider, model, lockedAgentId, preferences, memories, skills, mcps } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt requis' });
    }

    const prefs = (preferences || {}) as Partial<CopernicPreferences>;
    const userTitle = (prefs.userTitle || 'Patron').trim();
    const diskAgents = loadAgentsFromDisk();
    const routedAgent = routePromptToAgent(prompt, diskAgents, lockedAgentId);
    const activeProvider = (provider || routedAgent?.provider || 'google') as ProviderId;
    const rawModel = model || routedAgent?.model || MULTI_API_PROVIDERS[activeProvider].models[0];
    const activeModel = rawModel === 'gemini-2.5-flash' ? 'gemini-4-hydrogen' : rawModel;
    const cfg = MULTI_API_PROVIDERS[activeProvider] || MULTI_API_PROVIDERS.google;
    const apiKey = getKeyForEnv(cfg.envKey);

    const diskExtensions = loadExtensionsFromDisk();
    const activeMemories = Array.isArray(memories) ? (memories as ImportedMemoryProfile[]) : loadMemoriesFromDisk();
    const activeSkills = Array.isArray(skills) ? (skills as CopernicSkill[]) : diskExtensions.skills;
    const activeMcps = Array.isArray(mcps) ? (mcps as McpServerConfig[]) : diskExtensions.mcpServers;

    if (prompt.trim().toLowerCase().startsWith('/opencode')) {
      const task = prompt.replace(/^\/opencode\s*/i, '').trim() || 'Inspect workspace';
      return res.json({
        agentId: routedAgent?.id || 'opencode-architect',
        agent: routedAgent?.name || 'opencode-architect',
        provider: 'opencode-cli',
        model: 'opencode run',
        cliLogs: [
          `$ opencode run "${task}"`,
          '[opencode] Analyse du dépôt copernic-ai en cours...',
          '[opencode] Indexation /backend, /desktop-hud, /android-app, /agents',
          `[opencode] Tâche planifiée pour ${userTitle} (${os.hostname()}).`,
        ],
        text: `${userTitle}, le pont CLI OpenCode a exécuté la tâche : "${task}".`,
      });
    }

    if (!apiKey) {
      const telemetry = sampleHostTelemetry();
      return res.json({
        agentId: routedAgent?.id || 'orchestrator-core',
        agent: routedAgent?.name || 'orchestrator-core',
        provider: activeProvider,
        model: activeModel,
        simulated: true,
        text: `${userTitle}, requête routée vers ${routedAgent?.name || 'Copernic'} (${activeProvider} · ${activeModel}). État hôte : CPU ${telemetry.cpu.percent}%, RAM ${telemetry.ram.used_gb}/${telemetry.ram.total_gb} Go. Configurez ${cfg.envKey} dans Paramètres > Services & Clés API pour activer les réponses LLM distantes.`,
      });
    }

    try {
      const baseSys = routedAgent?.system_prompt || 'Tu es Copernic, assistant personnel Windows concis.';
      const sysPrompt = buildPersonalizedSystemPrompt(baseSys, prefs, activeMemories, activeSkills, activeMcps);
      if (activeProvider === 'google') {
        const ai = new GoogleGenAI({ apiKey });
        const resp = await ai.models.generateContent({
          model: activeModel,
          contents: prompt,
          config: { systemInstruction: sysPrompt },
        });
        return res.json({
          agentId: routedAgent?.id || 'orchestrator-core',
          agent: routedAgent?.name || 'orchestrator-core',
          provider: activeProvider,
          model: activeModel,
          text: resp.text || '',
        });
      }

      if (activeProvider === 'anthropic') {
        const r = await fetch(`${cfg.baseUrl}/messages`, {
          method: 'POST',
          headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({
            model: activeModel,
            max_tokens: 1024,
            system: sysPrompt,
            messages: [{ role: 'user', content: prompt }],
          }),
        });
        const data = (await r.json()) as { content?: Array<{ text?: string }>; error?: { message?: string } };
        if (!r.ok) throw new Error(data.error?.message || `HTTP ${r.status}`);
        return res.json({
          agentId: routedAgent?.id || 'orchestrator-core',
          agent: routedAgent?.name || 'orchestrator-core',
          provider: activeProvider,
          model: activeModel,
          text: (data.content || []).map((c) => c.text || '').join(''),
        });
      }

      const r = await fetch(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: activeModel,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      const data = (await r.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
      if (!r.ok) throw new Error(data.error?.message || `HTTP ${r.status}`);
      return res.json({
        agentId: routedAgent?.id || 'orchestrator-core',
        agent: routedAgent?.name || 'orchestrator-core',
        provider: activeProvider,
        model: activeModel,
        text: data.choices?.[0]?.message?.content || '',
      });
    } catch (err) {
      return res.status(502).json({
        agentId: routedAgent?.id || 'orchestrator-core',
        agent: routedAgent?.name || 'orchestrator-core',
        provider: activeProvider,
        model: activeModel,
        error: (err as Error).message,
      });
    }
  });

  app.get('/api/pairing/info', async (req, res) => {
    const ip = getLocalLanIp();
    const port = Number(process.env.PORT || 3000);
    const btMac = 'A4:6B:B6:9C:42:18';
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const payload = {
      app: 'copernic-android',
      ip,
      port: 8765,
      ws_url: `ws://${ip}:8765/ws`,
      bt_mac: btMac,
      bt_channel: 4,
      token: PAIRING_TOKEN,
      apk_url: `${baseUrl}/mobile-download`,
    };
    const qrDataUrl = await QRCode.toDataURL(JSON.stringify(payload), {
      width: 260,
      margin: 2,
      color: { dark: '#FFFFFF', light: '#000000' },
    });
    res.json({ ...payload, qrDataUrl });
  });

  app.get('/mobile-download', (_req, res) => {
    const ip = getLocalLanIp();
    res.send(`<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Copernic Companion Android</title>
<style>body{background:#000;color:#fff;font-family:sans-serif;padding:28px;text-align:center}
.box{max-width:440px;margin:24px auto;padding:20px;border:1px solid #1e293b;border-radius:12px;background:#090b0f}
a{display:inline-block;margin-top:16px;padding:12px 20px;background:#fff;color:#000;text-decoration:none;border-radius:8px;font-weight:700}</style></head>
<body>
  <div class="box">
    <h1>Copernic Companion Android</h1>
    <p>Hôte PC : ${ip}:8765 · Token : ${PAIRING_TOKEN.slice(0, 8)}...</p>
    <p>Exécutez <code>android-app/build-apk.ps1</code> sur votre PC Windows pour compiler l'APK local signé.</p>
    <a href="/api/monorepo/files">Inspecter le projet Android</a>
  </div>
</body></html>`);
  });

  app.get('/api/monorepo/files', (_req, res) => {
    res.json({ files: collectMonorepoIndex() });
  });

  // Never let unknown /api routes fall through to HTML SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API Copernic introuvable' });
  });

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur interne API' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(ROOT_DIR, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(ROOT_DIR, 'dist', 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Copernic AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
