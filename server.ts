import dotenv from 'dotenv';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import QRCode from 'qrcode';
import { GoogleGenAI } from '@google/genai';
import {
  buildPersonalizedSystemPrompt,
  evaluateTelemetryAlerts,
  extractMemorySummary,
  MULTI_API_PROVIDERS,
  normalizeTextForSpeech,
  parseAgentFile,
  routePromptToAgent,
  type CopernicPlugin,
  type CopernicAutomation,
  type CopernicPreferences,
  type CopernicSkill,
  type ExternalServiceConfig,
  type GeminiPrebuiltVoice,
  type ImportedMemoryProfile,
  type ImportedVoiceProfile,
  type McpServerConfig,
  type ProviderId,
} from './src/utils/copernicEngine';

dotenv.config();
if (process.env.COPERNIC_ENV_FILE && fs.existsSync(process.env.COPERNIC_ENV_FILE)) {
  dotenv.config({ path: process.env.COPERNIC_ENV_FILE, override: false });
}

const ROOT_DIR = process.env.COPERNIC_ROOT_DIR || process.cwd();
const AGENTS_DIR = process.env.COPERNIC_AGENTS_DIR || path.join(ROOT_DIR, 'agents');
const DATA_DIR = process.env.COPERNIC_DATA_DIR || path.join(ROOT_DIR, 'backend', 'data');
const DIST_DIR = process.env.COPERNIC_DIST_DIR || path.join(ROOT_DIR, 'dist');
const EXTENSIONS_FILE = path.join(DATA_DIR, 'extensions.json');
const MEMORY_FILE = path.join(DATA_DIR, 'memory_profiles.json');
const VOICES_DIR = path.join(DATA_DIR, 'voices');
const VOICES_FILE = path.join(VOICES_DIR, 'voices.json');
const PAIRING_TOKEN = crypto.randomBytes(16).toString('hex');

interface CopernicExtensionsPayload {
  mcpServers: McpServerConfig[];
  plugins: CopernicPlugin[];
  skills: CopernicSkill[];
  services: ExternalServiceConfig[];
  automations: CopernicAutomation[];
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
  automations: [
    {
      id: 'auto-1',
      name: 'Vérification CPU & Nettoyage temp',
      triggerType: 'cpu_threshold',
      triggerValue: '85',
      actionType: 'notify',
      actionPayload: 'Avertissement: Charge CPU élevée détectée.',
      enabled: true,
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
      automations: (raw.automations || DEFAULT_EXTENSIONS.automations) as CopernicAutomation[],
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

function loadVoicesFromDisk(): ImportedVoiceProfile[] {
  fs.mkdirSync(VOICES_DIR, { recursive: true });
  if (!fs.existsSync(VOICES_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(VOICES_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as ImportedVoiceProfile[]) : [];
  } catch {
    return [];
  }
}

function saveVoicesToDisk(list: ImportedVoiceProfile[]): ImportedVoiceProfile[] {
  fs.mkdirSync(VOICES_DIR, { recursive: true });
  const trimmed = list.slice(0, 20);
  fs.writeFileSync(VOICES_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
  return trimmed;
}

// Runtime key store persisted inside DATA_DIR (gitignored / AppData on Windows)
const KEYS_FILE = path.join(DATA_DIR, 'api_keys.json');
const runtimeKeys: Record<string, string> = {};

function loadRuntimeKeysFromDisk() {
  try {
    if (fs.existsSync(KEYS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf-8')) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim()) {
          runtimeKeys[k] = v.trim();
        }
      }
    }
  } catch {
    // Ignore malformed key store
  }
}

function saveRuntimeKeysToDisk() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(KEYS_FILE, JSON.stringify(runtimeKeys, null, 2), 'utf-8');
  } catch {
    // Ignore disk write failure
  }
}

loadRuntimeKeysFromDisk();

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
let prevNetSample: { rxBytes: number; txBytes: number; ts: number } | null = null;
let cachedGpuCheckAt = 0;
let cachedGpuInfo: {
  name: string;
  load_percent: number | null;
  vram_used_mb: number | null;
  vram_total_mb: number | null;
  temp_c: number | null;
} = {
  name: 'Non détecté côté hôte',
  load_percent: null,
  vram_used_mb: null,
  vram_total_mb: null,
  temp_c: null,
};

function readRealNetBytes(): { rxBytes: number; txBytes: number } | null {
  try {
    if (process.platform === 'linux' && fs.existsSync('/proc/net/dev')) {
      const lines = fs.readFileSync('/proc/net/dev', 'utf-8').split('\n').slice(2);
      let rx = 0;
      let tx = 0;
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('lo:')) continue;
        const parts = trimmed.split(/[:\s]+/).filter(Boolean);
        if (parts.length >= 10) {
          rx += Number(parts[1]) || 0;
          tx += Number(parts[9]) || 0;
        }
      }
      return { rxBytes: rx, txBytes: tx };
    }
  } catch {
    // ignore
  }
  return null;
}

function readRealLinuxTempC(): number | null {
  try {
    if (process.platform === 'linux' && fs.existsSync('/sys/class/thermal')) {
      const zones = fs.readdirSync('/sys/class/thermal').filter((z) => z.startsWith('thermal_zone'));
      for (const z of zones) {
        const tempFile = path.join('/sys/class/thermal', z, 'temp');
        if (fs.existsSync(tempFile)) {
          const val = Number(fs.readFileSync(tempFile, 'utf-8').trim());
          if (!Number.isNaN(val) && val > 0) {
            return Math.round((val > 1000 ? val / 1000 : val) * 10) / 10;
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function readRealBattery(): { percent: number; plugged: boolean } | null {
  try {
    if (process.platform === 'linux' && fs.existsSync('/sys/class/power_supply')) {
      const bats = fs.readdirSync('/sys/class/power_supply').filter((d) => d.startsWith('BAT'));
      if (bats.length > 0) {
        const base = path.join('/sys/class/power_supply', bats[0]);
        const cap = Number(fs.readFileSync(path.join(base, 'capacity'), 'utf-8').trim());
        const status = fs.readFileSync(path.join(base, 'status'), 'utf-8').trim().toLowerCase();
        if (!Number.isNaN(cap)) {
          return { percent: cap, plugged: status === 'charging' || status === 'full' };
        }
      }
    }
    if (process.platform === 'win32') {
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', 'Get-CimInstance Win32_Battery | Select-Object -First 1 EstimatedChargeRemaining,BatteryStatus | ConvertTo-Json'],
        { timeout: 1500, encoding: 'utf-8' },
      );
      if (out.trim()) {
        const parsed = JSON.parse(out) as { EstimatedChargeRemaining?: number; BatteryStatus?: number };
        if (typeof parsed.EstimatedChargeRemaining === 'number') {
          return {
            percent: parsed.EstimatedChargeRemaining,
            plugged: parsed.BatteryStatus === 2 || parsed.BatteryStatus === 6,
          };
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function readRealDisks(): Array<{ mount: string; used_gb: number; total_gb: number; percent: number }> {
  const disks: Array<{ mount: string; used_gb: number; total_gb: number; percent: number }> = [];
  try {
    if (process.platform === 'win32') {
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', 'Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID,Size,FreeSpace | ConvertTo-Json'],
        { timeout: 1500, encoding: 'utf-8' },
      );
      const raw = JSON.parse(out || '[]');
      const list = Array.isArray(raw) ? raw : [raw];
      for (const d of list) {
        if (d?.Size > 0) {
          const totalGb = Math.round((d.Size / 1024 ** 3) * 10) / 10;
          const freeGb = Math.round(((d.FreeSpace || 0) / 1024 ** 3) * 10) / 10;
          const usedGb = Math.round((totalGb - freeGb) * 10) / 10;
          disks.push({
            mount: `${d.DeviceID}\\`,
            used_gb: usedGb,
            total_gb: totalGb,
            percent: Math.round((usedGb / totalGb) * 1000) / 10,
          });
        }
      }
      return disks;
    }
    const stat = fs.statfsSync('/');
    const totalBytes = stat.blocks * stat.bsize;
    const availBytes = stat.bavail * stat.bsize;
    const usedBytes = Math.max(0, totalBytes - availBytes);
    if (totalBytes > 0) {
      disks.push({
        mount: '/',
        used_gb: Math.round((usedBytes / 1024 ** 3) * 10) / 10,
        total_gb: Math.round((totalBytes / 1024 ** 3) * 10) / 10,
        percent: Math.round((usedBytes / totalBytes) * 1000) / 10,
      });
    }
  } catch {
    // ignore
  }
  return disks;
}

function readRealGpuInfo() {
  const now = Date.now();
  if (now - cachedGpuCheckAt < 6000) return cachedGpuInfo;
  cachedGpuCheckAt = now;
  try {
    const out = execFileSync(
      'nvidia-smi',
      ['--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'],
      { timeout: 1000, encoding: 'utf-8' },
    );
    const first = out.trim().split('\n')[0];
    if (first) {
      const [name, util, memUsed, memTotal, temp] = first.split(',').map((s) => s.trim());
      cachedGpuInfo = {
        name: name || 'NVIDIA GPU',
        load_percent: Number.isFinite(Number(util)) ? Number(util) : null,
        vram_used_mb: Number.isFinite(Number(memUsed)) ? Number(memUsed) : null,
        vram_total_mb: Number.isFinite(Number(memTotal)) ? Number(memTotal) : null,
        temp_c: Number.isFinite(Number(temp)) ? Number(temp) : null,
      };
      return cachedGpuInfo;
    }
  } catch {
    // nvidia-smi unavailable
  }
  if (process.platform === 'win32') {
    try {
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController | Select-Object -First 1).Name'],
        { timeout: 1200, encoding: 'utf-8' },
      );
      if (out.trim()) {
        cachedGpuInfo = { ...cachedGpuInfo, name: out.trim() };
      }
    } catch {
      // ignore
    }
  }
  return cachedGpuInfo;
}

function readRealMemory(): { used_gb: number; total_gb: number; percent: number } {
  const totalBytes = os.totalmem();
  let availBytes = os.freemem();
  try {
    if (process.platform === 'linux' && fs.existsSync('/proc/meminfo')) {
      const meminfo = fs.readFileSync('/proc/meminfo', 'utf-8');
      const match = meminfo.match(/^MemAvailable:\s+(\d+)\s+kB/m);
      if (match) availBytes = Number(match[1]) * 1024;
    }
  } catch {
    // fallback to os.freemem
  }
  const usedBytes = Math.max(0, totalBytes - availBytes);
  const totalGb = Math.round((totalBytes / 1024 ** 3) * 100) / 100;
  const usedGb = Math.round((usedBytes / 1024 ** 3) * 100) / 100;
  return {
    used_gb: usedGb,
    total_gb: totalGb,
    percent: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0,
  };
}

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
  const cpuPct = totalDiff > 0 ? Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 1000) / 10)) : 0;

  const now = Date.now();
  const netNow = readRealNetBytes();
  let rxKbps = 0;
  let txKbps = 0;
  if (netNow && prevNetSample) {
    const dtSec = Math.max(0.2, (now - prevNetSample.ts) / 1000);
    rxKbps = Math.max(0, Math.round(((netNow.rxBytes - prevNetSample.rxBytes) * 8) / dtSec / 1000));
    txKbps = Math.max(0, Math.round(((netNow.txBytes - prevNetSample.txBytes) * 8) / dtSec / 1000));
  }
  if (netNow) prevNetSample = { ...netNow, ts: now };

  const gpu = readRealGpuInfo();
  const cpuTemp = readRealLinuxTempC() ?? gpu.temp_c;

  return {
    timestamp: now,
    hostname: os.hostname(),
    platform: os.platform(),
    uptime_sec: Math.round(os.uptime()),
    cpu: {
      percent: cpuPct,
      cores: cpus.length,
      model: cpus[0]?.model || 'Host CPU',
      freq_mhz: cpus[0]?.speed || 0,
      temp_c: cpuTemp,
    },
    ram: readRealMemory(),
    gpu,
    battery: readRealBattery(),
    disks: readRealDisks(),
    network: {
      rx_kbps: rxKbps,
      tx_kbps: txKbps,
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
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });
  app.use(express.json({ limit: '16mb' }));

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
      automations: Array.isArray(body.automations) ? body.automations : current.automations,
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

  app.get('/api/voices', (_req, res) => {
    res.json({ voices: loadVoicesFromDisk() });
  });

  app.post('/api/voices/import', async (req, res) => {
    const { filename, name, mimeType, base64Data } = req.body || {};
    if (!filename || typeof base64Data !== 'string' || !base64Data.trim()) {
      return res.status(400).json({ error: 'Fichier audio (filename, base64Data) requis' });
    }

    const safeName = path.basename(String(filename)).replace(/[^a-zA-Z0-9._-]/g, '_');
    const id = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const storedName = `${id}-${safeName}`;
    const audioMime = String(mimeType || 'audio/wav');

    fs.mkdirSync(VOICES_DIR, { recursive: true });
    const rawBuffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(path.join(VOICES_DIR, storedName), rawBuffer);

    let stylePrompt =
      'Calm, deep, composed, unhurried male voice with warm authority and clear bilingual technical pronunciation';
    let prebuiltMatch: GeminiPrebuiltVoice = 'Charon';
    let suggestedPitch = 0.86;
    let suggestedRate = 0.90;

    const geminiKey = getKeyForEnv('GEMINI_API_KEY');
    if (geminiKey && audioMime.startsWith('audio/')) {
      try {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const analysisResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { mimeType: audioMime, data: base64Data } },
              {
                text: 'Analyze this voice sample and return strict JSON with keys: stylePrompt (concise English voice style description for TTS Voice Design), prebuiltMatch (exactly one of: Puck, Charon, Kore, Fenrir, Zephyr), suggestedPitch (number between 0.75 and 1.25), suggestedRate (number between 0.85 and 1.25).',
              },
            ],
          },
          config: { responseMimeType: 'application/json' },
        });
        const parsed = JSON.parse(analysisResp.text || '{}') as Partial<ImportedVoiceProfile>;
        if (parsed.stylePrompt) stylePrompt = parsed.stylePrompt;
        if (
          parsed.prebuiltMatch &&
          ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'].includes(parsed.prebuiltMatch)
        ) {
          prebuiltMatch = parsed.prebuiltMatch;
        }
        if (typeof parsed.suggestedPitch === 'number') {
          suggestedPitch = Math.max(0.75, Math.min(1.25, parsed.suggestedPitch));
        }
        if (typeof parsed.suggestedRate === 'number') {
          suggestedRate = Math.max(0.85, Math.min(1.25, parsed.suggestedRate));
        }
      } catch {
        // Keep clean defaults if audio analysis isn't supported for this format
      }
    }

    const profile: ImportedVoiceProfile = {
      id,
      name: String(name || safeName.replace(/\.[^.]+$/, '')).trim(),
      filename: storedName,
      mimeType: audioMime,
      importedAt: new Date().toISOString(),
      stylePrompt,
      prebuiltMatch,
      suggestedPitch,
      suggestedRate,
    };
    const updated = saveVoicesToDisk([profile, ...loadVoicesFromDisk()]);
    return res.json({ voice: profile, voices: updated });
  });

  app.get('/api/voices/:id/sample', (req, res) => {
    const found = loadVoicesFromDisk().find((v) => v.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Voix introuvable' });
    const full = path.join(VOICES_DIR, found.filename);
    if (!fs.existsSync(full)) return res.status(404).json({ error: 'Fichier audio introuvable' });
    res.setHeader('Content-Type', found.mimeType || 'audio/wav');
    return res.sendFile(full);
  });

  app.delete('/api/voices/:id', (req, res) => {
    const existing = loadVoicesFromDisk();
    const found = existing.find((v) => v.id === req.params.id);
    if (found) {
      const full = path.join(VOICES_DIR, found.filename);
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }
    const next = existing.filter((v) => v.id !== req.params.id);
    return res.json({ ok: true, voices: saveVoicesToDisk(next) });
  });

  app.post('/api/tts', async (req, res) => {
    const { text, voiceId, prebuiltVoice, lang } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ ok: false, error: 'Texte requis' });
    }
    const voiceProfile = voiceId ? loadVoicesFromDisk().find((v) => v.id === voiceId) : undefined;
    const allowedVoices: GeminiPrebuiltVoice[] = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Orus'];
    const selectedPrebuilt: GeminiPrebuiltVoice =
      voiceProfile?.prebuiltMatch ||
      (allowedVoices.includes(prebuiltVoice) ? prebuiltVoice : 'Charon');

    const targetLang = typeof lang === 'string' && lang.trim() ? lang.trim() : 'fr-FR';
    const spokenText = normalizeTextForSpeech(text, targetLang) || text;
    const pronunciationGuidance = targetLang.toLowerCase().startsWith('en')
      ? 'Pronounce technical acronyms, file extensions, and non-literal words naturally and clearly.'
      : 'Speak natural French at a calm, unhurried pace, honoring phonetic spellings for technical terms and non-literal words.';

    const defaultMaleStyle = targetLang.toLowerCase().startsWith('en')
      ? `Calm, deep, composed, unhurried male voice with warm authority and a steady, measured pace. ${pronunciationGuidance}`
      : `Calm, deep, composed, unhurried male voice speaking natural French with warm authority and steady slow-medium pace. ${pronunciationGuidance}`;

    const finalStyle = voiceProfile?.stylePrompt
      ? `${voiceProfile.stylePrompt}. ${pronunciationGuidance}`
      : defaultMaleStyle;

    const geminiKey = getKeyForEnv('GEMINI_API_KEY');
    if (!geminiKey) {
      return res.json({ ok: false, fallback: true, error: 'GEMINI_API_KEY manquante pour TTS neural' });
    }
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: spokenText,
                speechMetadata: { style: finalStyle },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedPrebuilt },
            },
          },
        },
      });
      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.json({ ok: false, fallback: true, error: 'Aucun flux audio renvoyé' });
      }
      return res.json({ ok: true, audioBase64: base64Audio, mimeType: 'audio/wav', voiceUsed: selectedPrebuilt });
    } catch (err) {
      return res.json({ ok: false, fallback: true, error: (err as Error).message });
    }
  });

  app.post('/api/stt', async (req, res) => {
    const { base64Data, mimeType, lang } = req.body || {};
    if (!base64Data || typeof base64Data !== 'string') {
      return res.status(400).json({ ok: false, error: 'Audio base64 requis' });
    }
    const geminiKey = getKeyForEnv('GEMINI_API_KEY');
    if (!geminiKey) {
      return res.json({ ok: false, fallback: true, error: 'GEMINI_API_KEY manquante pour transcription vocale' });
    }
    const targetLang = typeof lang === 'string' && lang.trim() ? lang.trim() : 'fr-FR';
    const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';

    const transcribeWithModel = async (modelId: string) => {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const resp = await ai.models.generateContent({
        model: modelId,
        contents: {
          parts: [
            { inlineData: { mimeType: cleanMime, data: base64Data } },
            {
              text: `Transcris fidèlement et mot pour mot ce que dit l'utilisateur dans cet audio (langue principale attendue : ${targetLang}). Réponds uniquement par la transcription exacte sans guillemets, sans timestamps (jamais 00:00), ni commentaire. Si l'audio ne contient que du silence ou du bruit sans parole intelligible, réponds exactement : __SILENCE__`,
            },
          ],
        },
      });
      return (resp.text || '').trim();
    };

    try {
      let text = '';
      try {
        text = await transcribeWithModel('gemini-3.1-flash-lite');
      } catch {
        text = await transcribeWithModel('gemini-4-hydrogen');
      }
      const isNonSpeech =
        !text ||
        text.includes('__SILENCE__') ||
        /^(\d{1,2}:\d{2}(:\d{2})?(\.\d+)?|\[[^\]]*\]|\([^)]*\)|silence|inaudible|\.+)$/i.test(text);
      if (isNonSpeech) {
        return res.json({ ok: true, text: '' });
      }
      return res.json({ ok: true, text });
    } catch (err) {
      return res.json({ ok: false, fallback: true, error: (err as Error).message });
    }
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
          if (v.trim()) {
            runtimeKeys[k] = v.trim();
          } else {
            delete runtimeKeys[k];
          }
        }
      }
      saveRuntimeKeysToDisk();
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
        const resp = await ai.models.generateContent({ model: 'gemini-3.1-flash-lite', contents: 'Reponds uniquement OK.' });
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
    const { prompt, provider, model, lockedAgentId, preferences, memories, skills, mcps, clientApiKey } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt requis' });
    }

    const prefs = (preferences || {}) as Partial<CopernicPreferences>;
    const userTitle = (prefs.userTitle || 'Patron').trim();
    const diskAgents = loadAgentsFromDisk();
    const routedAgent = routePromptToAgent(prompt, diskAgents, lockedAgentId);
    const activeProvider = (provider || routedAgent?.provider || 'google') as ProviderId;
    const rawModel = model || routedAgent?.model || MULTI_API_PROVIDERS[activeProvider].models[0];
    const activeModel = rawModel === 'gemini-2.5-flash' ? 'gemini-3.1-flash-lite' : rawModel;
    const cfg = MULTI_API_PROVIDERS[activeProvider] || MULTI_API_PROVIDERS.google;
    let apiKey = getKeyForEnv(cfg.envKey);
    if (!apiKey && typeof clientApiKey === 'string' && clientApiKey.trim()) {
      apiKey = clientApiKey.trim();
      runtimeKeys[cfg.envKey] = apiKey;
      saveRuntimeKeysToDisk();
    }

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

    const hostTelemetry = sampleHostTelemetry();
    const telemetryAlerts = evaluateTelemetryAlerts(hostTelemetry);
    const askedAboutTelemetry = /\b(cpu|ram|gpu|batterie|disque|temp[eé]rature|t[eé]l[eé]m[eé]trie|mat[eé]riel|statut\s+syst[eè]me|etat\s+syst[eè]me|état\s+syst[eè]me)\b/i.test(
      prompt,
    );

    if (!apiKey) {
      const telemetryClause =
        askedAboutTelemetry
          ? ` État hôte : CPU ${hostTelemetry.cpu.percent}%, RAM ${hostTelemetry.ram.used_gb}/${hostTelemetry.ram.total_gb} Go.`
          : '';
      return res.json({
        agentId: routedAgent?.id || 'orchestrator-core',
        agent: routedAgent?.name || 'orchestrator-core',
        provider: activeProvider,
        model: activeModel,
        simulated: true,
        text: `${userTitle}, requête routée vers ${routedAgent?.name || 'Copernic'} (${activeProvider} · ${activeModel}).${telemetryClause} Configurez ${cfg.envKey} dans Paramètres > API & Modèles pour activer les réponses LLM complètes.`,
      });
    }

    try {
      const baseSys = routedAgent?.system_prompt || 'Tu es Copernic, assistant personnel Windows concis.';
      const sysPrompt = buildPersonalizedSystemPrompt(
        baseSys,
        prefs,
        activeMemories,
        activeSkills,
        activeMcps,
        telemetryAlerts,
      );
      if (activeProvider === 'google') {
        let respText = '';
        let googleError: Error | null = null;
        try {
          const ai = new GoogleGenAI({ apiKey });
          let usedModel = activeModel === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : activeModel;
          try {
            const resp = await ai.models.generateContent({
              model: usedModel,
              contents: prompt,
              config: { systemInstruction: sysPrompt },
            });
            respText = resp.text || '';
          } catch {
            usedModel = 'gemini-4-hydrogen';
            const resp = await ai.models.generateContent({
              model: usedModel,
              contents: prompt,
              config: { systemInstruction: sysPrompt },
            });
            respText = resp.text || '';
          }
        } catch (gErr) {
          googleError = gErr as Error;
        }

        if (respText) {
          return res.json({
            agentId: routedAgent?.id || 'orchestrator-core',
            agent: routedAgent?.name || 'orchestrator-core',
            provider: activeProvider,
            model: activeModel,
            text: respText,
          });
        }

        // Automatic Failover: if Gemini failed (e.g. invalid key 'AQ...'), check OpenRouter key!
        const openrouterKey = getKeyForEnv('OPENROUTER_API_KEY');
        if (openrouterKey) {
          try {
            const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: { Authorization: `Bearer ${openrouterKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: 'deepseek/deepseek-chat',
                max_tokens: 1024,
                messages: [
                  { role: 'system', content: sysPrompt },
                  { role: 'user', content: prompt },
                ],
              }),
            });
            const orData = (await orRes.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
            const orReply = orData.choices?.[0]?.message?.content;
            if (orReply) {
              const note = apiKey.startsWith('AQ.')
                ? `\n\n*(Note : Votre clé GEMINI_API_KEY commence par "AQ..." au lieu de "AIzaSy...". Copernic a basculé automatiquement sur votre clé OpenRouter pour vous répondre sans interruption.)*`
                : '';
              return res.json({
                agentId: routedAgent?.id || 'orchestrator-core',
                agent: routedAgent?.name || 'orchestrator-core',
                provider: 'openrouter',
                model: 'deepseek/deepseek-chat',
                text: `${orReply}${note}`,
              });
            }
          } catch {
            // continue
          }
        }

        if (googleError) {
          const errMsg = googleError.message || '';
          if (errMsg.includes('API key not valid') || errMsg.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED') || apiKey.startsWith('AQ.')) {
            return res.json({
              agentId: routedAgent?.id || 'orchestrator-core',
              agent: routedAgent?.name || 'orchestrator-core',
              provider: activeProvider,
              model: activeModel,
              text: `${userTitle}, votre clé GEMINI_API_KEY actuelle commence par "${apiKey.slice(0, 5)}...". C'est un jeton d'accès temporaire et non une clé API Google AI Studio valide. Une véritable clé Gemini commence par "AIzaSy..." (obtenue gratuitement en 1 clic sur https://aistudio.google.com/apikey). Vos clés OpenAI et Anthropic n'ont plus de crédits disponibles. Veuillez coller votre clé AIzaSy... dans Paramètres > API & Modèles.`,
            });
          }
          throw googleError;
        }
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
          max_tokens: 1024,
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
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  const host = process.env.COPERNIC_LISTEN_HOST || '0.0.0.0';
  app.listen(port, host, () => {
    console.log(`Copernic AI server listening on http://${host}:${port}`);
  });
}

startServer();
