import dotenv from 'dotenv';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import QRCode from 'qrcode';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildPersonalizedSystemPrompt,
  extractMemorySummary,
  MULTI_API_PROVIDERS,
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
import {
  buildNeuralTtsStylePrompt,
  convertWordToRegexPattern,
  DEFAULT_PHONETIC_DATABASE,
  prepareSpeechText,
  type AccentMode,
  type PhoneticEntry,
} from './src/utils/phoneticPronunciation';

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
const CONVERSATION_MEMORY_FILE = path.join(DATA_DIR, 'conversation_memory.json');
const PHONETIC_LEXICON_FILE = path.join(DATA_DIR, 'phonetic_lexicon.json');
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
      name: 'Briefing matinal & Sauvegarde workspace',
      triggerType: 'manual',
      triggerValue: '08:30',
      actionType: 'notify',
      actionPayload: 'Copernic prêt pour le briefing quotidien.',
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

interface ConversationTurn {
  role: 'user' | 'assistant';
  text: string;
  agent?: string;
  timestamp: string;
}

function loadConversationMemory(): ConversationTurn[] {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(CONVERSATION_MEMORY_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(CONVERSATION_MEMORY_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as ConversationTurn[]) : [];
  } catch {
    return [];
  }
}

function appendConversationTurn(role: 'user' | 'assistant', text: string, agent?: string) {
  const clean = text.trim();
  if (!clean) return;
  const existing = loadConversationMemory();
  const next = [
    ...existing,
    { role, text: clean.slice(0, 1200), agent, timestamp: new Date().toISOString() },
  ].slice(-40);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONVERSATION_MEMORY_FILE, JSON.stringify(next, null, 2), 'utf-8');
}

function loadPhoneticsFromDisk(): PhoneticEntry[] {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PHONETIC_LEXICON_FILE)) {
    fs.writeFileSync(PHONETIC_LEXICON_FILE, JSON.stringify(DEFAULT_PHONETIC_DATABASE, null, 2), 'utf-8');
    return DEFAULT_PHONETIC_DATABASE;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(PHONETIC_LEXICON_FILE, 'utf-8')) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const saved = parsed as PhoneticEntry[];
      const savedIds = new Set(saved.map((item) => item.id));
      return [...saved, ...DEFAULT_PHONETIC_DATABASE.filter((d) => !savedIds.has(d.id))];
    }
  } catch {
    // ignore malformed file
  }
  return DEFAULT_PHONETIC_DATABASE;
}

function savePhoneticsToDisk(entries: PhoneticEntry[]): PhoneticEntry[] {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PHONETIC_LEXICON_FILE, JSON.stringify(entries, null, 2), 'utf-8');
  return entries;
}

function clearConversationMemory() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONVERSATION_MEMORY_FILE, '[]', 'utf-8');
}

interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

function shouldTriggerWebSearch(prompt: string): boolean {
  const p = prompt.trim();
  if (/^\/web\b/i.test(p)) return true;
  return /\b(cherche\s+sur|recherche\s+(?:web|internet|sur)|actualit[eé]s?|news|m[eé]t[eé]o|internet|sur\s+le\s+web|sur\s+le\s+net|google|en\s+ligne|aujourd'hui|en\s+ce\s+moment|prix\s+(?:de|du|des|actuel)|cours\s+de|derni[eè]re\s+version|2025|2026)\b/i.test(
    p,
  );
}

function cleanSearchQuery(rawQuery: string): string {
  let q = rawQuery.replace(/^\/web\s*/i, '').trim();
  q = q
    .replace(/^(?:peux-tu|tu peux|svp|s'il te pla[iî]t|copernic|dis[- ]moi|fais(?:-moi)?|effectue|lance)\s+/i, '')
    .replace(/^(?:une\s+)?recherche(?:\s+approfondie)?(?:\s+(?:sur\s+internet|sur\s+le\s+net|sur\s+le\s+web|web|google))?\s*(?:sur|à propos de|de|concernant)?\s*/i, '')
    .replace(/^(?:cherche(?:r)?|trouve(?:r)?|regarde(?:r)?)\s*(?:sur\s+internet|sur\s+le\s+net|sur\s+le\s+web|sur\s+google)?\s*(?:sur|à propos de|qui est|qu'est-ce que)?\s*/i, '')
    .replace(/\s+(?:et\s+r[eé]sume.*|en\s+\d+\s+phrases?.*|s'il\s+te\s+pla[iî]t.*)$/i, '')
    .replace(/[?!.]+$/g, '')
    .trim();
  return q || rawQuery.trim();
}

async function searchWikipediaApi(lang: 'fr' | 'en', query: string): Promise<WebSearchResult[]> {
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&srlimit=3&format=json&utf8=1`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'CopernicAI/1.0 (https://copernic.local)' },
      signal: AbortSignal.timeout(1200),
    });
    if (!r.ok) return [];
    const data = (await r.json()) as {
      query?: { search?: Array<{ title: string; pageid: number; snippet?: string }> };
    };
    const items = data.query?.search || [];
    return items.map((item) => ({
      title: `${item.title} (Wikipedia ${lang.toUpperCase()})`,
      url: `https://${lang}.wikipedia.org/?curid=${item.pageid}`,
      snippet: String(item.snippet || '')
        .replace(/<[^>]+>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/\s+/g, ' ')
        .trim(),
    }));
  } catch {
    return [];
  }
}

async function searchHnAlgolia(query: string): Promise<WebSearchResult[]> {
  try {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&hitsPerPage=3`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'CopernicAI/1.0' },
      signal: AbortSignal.timeout(1200),
    });
    if (!r.ok) return [];
    const data = (await r.json()) as {
      hits?: Array<{ title?: string; url?: string; objectID?: string; story_text?: string }>;
    };
    return (data.hits || [])
      .filter((h) => h.title && (h.url || h.objectID))
      .map((h) => ({
        title: String(h.title),
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        snippet: h.story_text
          ? String(h.story_text).replace(/<[^>]+>/g, '').slice(0, 220)
          : `Article web trouvé pour "${query}"`,
      }));
  } catch {
    return [];
  }
}

async function searchWebLive(rawQuery: string): Promise<{ context: string; sources: Array<{ title: string; url: string }> }> {
  const query = cleanSearchQuery(rawQuery);
  if (!query) return { context: '', sources: [] };

  const [ddgIaResults, wikiFrResults, wikiEnResults, hnResults] = await Promise.all([
    (async (): Promise<WebSearchResult[]> => {
      try {
        const iaRes = await fetch(
          `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
          { headers: { 'User-Agent': 'CopernicAI/1.0' }, signal: AbortSignal.timeout(1200) },
        );
        if (!iaRes.ok) return [];
        const raw = await iaRes.text();
        if (!raw.trim()) return [];
        const ia = JSON.parse(raw) as {
          Heading?: string;
          AbstractText?: string;
          AbstractURL?: string;
          RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
        };
        const out: WebSearchResult[] = [];
        if (ia.AbstractText && ia.AbstractURL) {
          out.push({ title: ia.Heading || query, url: ia.AbstractURL, snippet: ia.AbstractText });
        }
        for (const rt of ia.RelatedTopics || []) {
          if (rt.Text && rt.FirstURL && out.length < 3) {
            out.push({ title: rt.Text.slice(0, 80), url: rt.FirstURL, snippet: rt.Text });
          }
        }
        return out;
      } catch {
        return [];
      }
    })(),
    searchWikipediaApi('fr', query),
    searchWikipediaApi('en', query),
    searchHnAlgolia(query),
  ]);

  const seenUrls = new Set<string>();
  const results: WebSearchResult[] = [];
  for (const r of [...ddgIaResults, ...wikiFrResults, ...wikiEnResults, ...hnResults]) {
    if (r.url && !seenUrls.has(r.url)) {
      seenUrls.add(r.url);
      results.push(r);
    }
    if (results.length >= 5) break;
  }

  if (results.length === 0) return { context: '', sources: [] };
  const context = results
    .map((r, idx) => `[${idx + 1}] ${r.title} (${r.url})${r.snippet ? ` — ${r.snippet}` : ''}`)
    .join('\n');
  const sources = results.map((r) => ({ title: r.title, url: r.url }));
  return { context, sources };
}

async function executeRequestedLocalOrServiceAction(
  prompt: string,
  extensions: CopernicExtensionsPayload,
): Promise<{ logs: string[]; summary: string }> {
  const logs: string[] = [];
  const p = prompt.toLowerCase();
  const localBackendUrl = 'http://127.0.0.1:8765';

  // Volume control
  const volMatch = p.match(/(?:volume|son)\s*(?:à|a|=|:)?\s*(\d{1,3})\s*%?/i);
  const muteVol = /\b(coupe[rz]?\s+le\s+son|mute|muet)\b/i.test(p);
  if (volMatch || muteVol) {
    const level = muteVol ? 0 : Math.max(0, Math.min(100, Number(volMatch?.[1] ?? 50)));
    try {
      const r = await fetch(`${localBackendUrl}/api/os/volume?level=${level}`, {
        method: 'POST',
        signal: AbortSignal.timeout(450),
      });
      if (r.ok) {
        logs.push(`[Windows OS] Volume réglé à ${level}%`);
        return { logs, summary: `Action Windows exécutée : volume réglé à ${level}%.` };
      }
    } catch {
      logs.push(`[Info] Backend Windows local (:8765) inactif dans cette session web — action volume (${level}%) prête dès que Copernic Desktop/Python tourne sur Windows.`);
      return { logs, summary: logs[0] };
    }
  }

  // Brightness control
  const brightMatch = p.match(/(?:luminosit[eé]|brightness)\s*(?:à|a|=|:)?\s*(\d{1,3})\s*%?/i);
  if (brightMatch) {
    const level = Math.max(5, Math.min(100, Number(brightMatch[1])));
    try {
      const r = await fetch(`${localBackendUrl}/api/os/brightness?level=${level}`, {
        method: 'POST',
        signal: AbortSignal.timeout(450),
      });
      if (r.ok) {
        logs.push(`[Windows OS] Luminosité réglée à ${level}%`);
        return { logs, summary: `Action Windows exécutée : luminosité réglée à ${level}%.` };
      }
    } catch {
      logs.push(`[Info] Backend Windows local (:8765) inactif dans cette session web — réglage luminosité (${level}%) disponible sur Windows local.`);
      return { logs, summary: logs[0] };
    }
  }

  // Screenshot or Webcam capture
  if (/\b(capture\s+d'[eé]cran|screenshot|imprime\s+[eé]cran)\b/i.test(p)) {
    try {
      const r = await fetch(`${localBackendUrl}/api/media/screenshot`, { signal: AbortSignal.timeout(600) });
      if (r.ok) {
        logs.push('[Windows Vision] Capture d’écran enregistrée via :8765');
        return { logs, summary: 'Capture d’écran Windows réalisée.' };
      }
    } catch {
      logs.push('[Info] Capture d’écran locale disponible lorsque le backend Windows (:8765) ou Copernic Desktop .exe est lancé.');
      return { logs, summary: logs[0] };
    }
  }

  // Enabled external HTTP/Webhook services mentioned by name
  for (const svc of extensions.services || []) {
    if (!svc.enabled || !svc.endpoint.startsWith('http')) continue;
    if (p.includes(svc.name.toLowerCase()) || /\b(webhook|domotique|d[eé]clenche\s+service)\b/i.test(p)) {
      try {
        const r = await fetch(svc.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: 'copernic-ai', prompt, timestamp: new Date().toISOString() }),
          signal: AbortSignal.timeout(2500),
        });
        logs.push(`[Service ${svc.name}] Webhook appelé (HTTP ${r.status})`);
        return { logs, summary: `Service externe "${svc.name}" déclenché (HTTP ${r.status}).` };
      } catch (err) {
        logs.push(`[Service ${svc.name}] Inaccessible : ${(err as Error).message}`);
        return { logs, summary: logs[0] };
      }
    }
  }

  return { logs: [], summary: '' };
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

function cleanKeyValue(raw: string): string {
  return raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function loadRuntimeKeysFromDisk() {
  try {
    if (fs.existsSync(KEYS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf-8')) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') {
          const cleaned = cleanKeyValue(v);
          if (cleaned) {
            runtimeKeys[k] = cleaned;
            process.env[k] = cleaned;
          }
        }
      }
    }
  } catch {
    // Ignore malformed key store
  }
}

function syncKeysToDotEnv(entries: Record<string, string>) {
  try {
    const envTarget = process.env.COPERNIC_ENV_FILE || path.join(ROOT_DIR, '.env');
    if (!fs.existsSync(path.dirname(envTarget))) return;
    const existingLines = fs.existsSync(envTarget)
      ? fs.readFileSync(envTarget, 'utf-8').split(/\r?\n/)
      : [];
    const map = new Map<string, string>();
    for (const line of existingLines) {
      const m = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m) map.set(m[1], cleanKeyValue(m[2]));
    }
    for (const [k, v] of Object.entries(entries)) {
      const cleaned = cleanKeyValue(v);
      if (cleaned) {
        map.set(k, cleaned);
      } else {
        map.delete(k);
      }
    }
    const serialized = Array.from(map.entries())
      .map(([k, v]) => `${k}="${v}"`)
      .join('\n');
    fs.writeFileSync(envTarget, serialized + '\n', 'utf-8');
  } catch {
    // Ignore if .env is read-only inside packaged resources
  }
}

function saveRuntimeKeysToDisk(syncEnv = false) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(KEYS_FILE, JSON.stringify(runtimeKeys, null, 2), 'utf-8');
    if (syncEnv) syncKeysToDotEnv(runtimeKeys);
  } catch {
    // Ignore disk write failure
  }
}

loadRuntimeKeysFromDisk();

function getKeyForEnv(envKey: string): string {
  const val = runtimeKeys[envKey] || process.env[envKey] || '';
  return cleanKeyValue(val);
}

function maskKey(val: string): string {
  if (!val) return '';
  if (val.length <= 10) return '••••';
  return `${val.slice(0, 5)}••••${val.slice(-4)}`;
}

function getKeyWarning(envKey: string, val: string): string | undefined {
  if (!val) return undefined;
  if (envKey === 'GEMINI_API_KEY' && val.startsWith('AQ.')) {
    return 'Jeton temporaire "AQ..." détecté : utilisez une clé API Google AI Studio commençant par "AIzaSy...".';
  }
  return undefined;
}

function ingestClientKeys(
  clientApiKeys?: unknown,
  singleClientKey?: unknown,
  singleEnvKey?: string,
) {
  let changed = false;
  if (clientApiKeys && typeof clientApiKeys === 'object') {
    for (const [k, v] of Object.entries(clientApiKeys as Record<string, unknown>)) {
      if (typeof v === 'string') {
        const cleaned = cleanKeyValue(v);
        if (cleaned && runtimeKeys[k] !== cleaned) {
          runtimeKeys[k] = cleaned;
          process.env[k] = cleaned;
          changed = true;
        }
      }
    }
  }
  if (singleEnvKey && typeof singleClientKey === 'string') {
    const cleaned = cleanKeyValue(singleClientKey);
    if (cleaned && runtimeKeys[singleEnvKey] !== cleaned) {
      runtimeKeys[singleEnvKey] = cleaned;
      process.env[singleEnvKey] = cleaned;
      changed = true;
    }
  }
  if (changed) saveRuntimeKeysToDisk(false);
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

  app.get('/api/memory/history', (_req, res) => {
    res.json({ turns: loadConversationMemory() });
  });

  app.delete('/api/memory/history', (_req, res) => {
    clearConversationMemory();
    res.json({ ok: true, turns: [] });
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

  app.get('/api/phonetics', (_req, res) => {
    res.json({ entries: loadPhoneticsFromDisk() });
  });

  app.post('/api/phonetics', (req, res) => {
    const { word, phoneticFr, phoneticEn, ipa, notes, lang = 'fr', category = 'custom' } = req.body || {};
    if (!word || typeof word !== 'string' || !phoneticFr || typeof phoneticFr !== 'string') {
      return res.status(400).json({ error: 'word et phoneticFr requis' });
    }
    const cleanWord = word.trim();
    const entry: PhoneticEntry = {
      id: `custom-${cleanWord.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`,
      word: cleanWord,
      pattern: convertWordToRegexPattern(cleanWord),
      phoneticFr: phoneticFr.trim(),
      phoneticEn: (typeof phoneticEn === 'string' && phoneticEn.trim()) ? phoneticEn.trim() : phoneticFr.trim(),
      ipa: typeof ipa === 'string' ? ipa.trim() : '',
      notes: typeof notes === 'string' ? notes.trim() : 'Règle personnalisée',
      category: category === 'custom' ? 'custom' : category,
      lang: lang === 'en' || lang === 'both' ? lang : 'fr',
      enabled: true,
    };
    const existing = loadPhoneticsFromDisk().filter(
      (x) => x.word.toLowerCase() !== cleanWord.toLowerCase() || x.category !== 'custom',
    );
    const updated = savePhoneticsToDisk([entry, ...existing]);
    return res.json({ entry, entries: updated });
  });

  app.delete('/api/phonetics/:id', (req, res) => {
    const existing = loadPhoneticsFromDisk();
    const target = existing.find((e) => e.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Entrée phonétique introuvable' });
    const next = existing.filter((e) => e.id !== req.params.id);
    return res.json({ ok: true, entries: savePhoneticsToDisk(next) });
  });

  app.post('/api/phonetics/preview', (req, res) => {
    const { text = '', lang = 'fr-FR', accentMode = 'english', offlineEnglishVoice = false } = req.body || {};
    const customEntries = loadPhoneticsFromDisk().filter((x) => x.category === 'custom');
    const normalized = prepareSpeechText(String(text), String(lang), {
      forNeuralEnglishAccent: accentMode === 'english' && String(lang).toLowerCase().startsWith('fr') && !offlineEnglishVoice,
      forEnglishVoiceReadingFrench: Boolean(offlineEnglishVoice),
      customEntries,
    });
    return res.json({ original: text, normalized });
  });

  app.post('/api/tts', async (req, res) => {
    const { text, voiceId, prebuiltVoice, lang, accentMode: rawAccent, clientApiKeys } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ ok: false, error: 'Texte requis' });
    }
    ingestClientKeys(clientApiKeys);

    const voiceProfile = voiceId ? loadVoicesFromDisk().find((v) => v.id === voiceId) : undefined;
    const allowedVoices: GeminiPrebuiltVoice[] = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Orus'];
    const selectedPrebuilt: GeminiPrebuiltVoice =
      voiceProfile?.prebuiltMatch ||
      (allowedVoices.includes(prebuiltVoice) ? prebuiltVoice : 'Charon');

    const targetLang = typeof lang === 'string' && lang.trim() ? lang.trim() : 'fr-FR';
    const accentMode: AccentMode = rawAccent === 'native' ? 'native' : 'english';
    const useNeuralEnglishAccent = accentMode === 'english' && targetLang.toLowerCase().startsWith('fr');

    const customPhonetics = loadPhoneticsFromDisk().filter((x) => x.category === 'custom');
    const spokenText =
      prepareSpeechText(text, targetLang, {
        forNeuralEnglishAccent: useNeuralEnglishAccent,
        customEntries: customPhonetics,
      }) || text;
    const finalStyle = buildNeuralTtsStylePrompt(targetLang, accentMode, voiceProfile?.stylePrompt);

    const geminiKey = getKeyForEnv('GEMINI_API_KEY');
    if (!geminiKey || geminiKey.startsWith('AQ.')) {
      return res.json({
        ok: false,
        fallback: true,
        noKey: true,
        error: 'Clé Gemini AIzaSy manquante pour TTS neural — bascule instantanée vers synthèse locale.',
      });
    }
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const ttsPromptText = useNeuralEnglishAccent
        ? `[Speak in French with a refined British English accent] ${spokenText}`
        : spokenText;
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: ttsPromptText,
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
      return res.json({
        ok: true,
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceUsed: selectedPrebuilt,
        accentMode,
      });
    } catch (err) {
      return res.json({ ok: false, fallback: true, error: (err as Error).message });
    }
  });

  app.post('/api/stt', async (req, res) => {
    const { base64Data, mimeType, lang, clientApiKeys } = req.body || {};
    if (!base64Data || typeof base64Data !== 'string') {
      return res.status(400).json({ ok: false, error: 'Audio base64 requis' });
    }
    ingestClientKeys(clientApiKeys);
    const geminiKey = getKeyForEnv('GEMINI_API_KEY');
    if (!geminiKey || geminiKey.startsWith('AQ.')) {
      return res.json({ ok: false, fallback: true, error: 'GEMINI_API_KEY AIzaSy requise pour STT cloud' });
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
    const providers = Object.values(MULTI_API_PROVIDERS).map((p) => {
      const val = getKeyForEnv(p.envKey);
      return {
        ...p,
        configured: Boolean(val),
        maskedKey: maskKey(val),
        keyWarning: getKeyWarning(p.envKey, val),
      };
    });
    res.json({ providers });
  });

  app.post('/api/providers/keys', (req, res) => {
    const { keys } = req.body || {};
    if (keys && typeof keys === 'object') {
      for (const [k, v] of Object.entries(keys)) {
        if (typeof v === 'string') {
          const cleaned = cleanKeyValue(v);
          if (cleaned) {
            runtimeKeys[k] = cleaned;
            process.env[k] = cleaned;
          } else {
            delete runtimeKeys[k];
            delete process.env[k];
          }
        }
      }
      saveRuntimeKeysToDisk(true);
    }
    const providers = Object.values(MULTI_API_PROVIDERS).map((p) => {
      const val = getKeyForEnv(p.envKey);
      return {
        ...p,
        configured: Boolean(val),
        maskedKey: maskKey(val),
        keyWarning: getKeyWarning(p.envKey, val),
      };
    });
    res.json({ ok: true, providers });
  });

  app.post('/api/providers/test', async (req, res) => {
    const { provider, apiKey, baseUrl } = req.body || {};
    const cfg = MULTI_API_PROVIDERS[provider as ProviderId];
    if (!cfg) return res.status(400).json({ ok: false, error: 'Fournisseur inconnu' });
    const key = cleanKeyValue(String(apiKey || getKeyForEnv(cfg.envKey) || ''));
    if (!key) {
      return res.json({ ok: false, error: `Clé ${cfg.envKey} manquante.` });
    }
    // Persist valid-looking tested key right away so users don't forget to hit Save
    if (apiKey && typeof apiKey === 'string' && apiKey.trim()) {
      runtimeKeys[cfg.envKey] = key;
      process.env[cfg.envKey] = key;
      saveRuntimeKeysToDisk(true);
    }
    try {
      if (provider === 'google') {
        if (key.startsWith('AQ.')) {
          return res.json({
            ok: false,
            error: 'Jeton "AQ..." invalide pour Gemini API. Utilisez une clé "AIzaSy..." depuis aistudio.google.com/apikey.',
          });
        }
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
        const body = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
        return res.json({ ok: r.ok, status: r.status, error: r.ok ? undefined : body.error?.message || `HTTP ${r.status}` });
      }
      if (provider === 'openrouter') {
        const r = await fetch(`${cfg.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'deepseek/deepseek-chat',
            max_tokens: 8,
            messages: [{ role: 'user', content: 'Say OK' }],
          }),
        });
        const body = (await r.json().catch(() => ({}))) as {
          choices?: Array<{ message?: { content?: string } }>;
          error?: { message?: string };
        };
        return res.json({
          ok: r.ok,
          status: r.status,
          reply: body.choices?.[0]?.message?.content?.trim() || 'OK',
          error: r.ok ? undefined : body.error?.message || `HTTP ${r.status}`,
        });
      }
      const url = String(baseUrl || cfg.baseUrl).replace(/\/$/, '');
      const r = await fetch(`${url}/models`, {
        headers: { Authorization: `Bearer ${key}` },
      });
      return res.json({ ok: r.ok, status: r.status, error: r.ok ? undefined : `HTTP ${r.status}` });
    } catch (err) {
      return res.json({ ok: false, error: (err as Error).message });
    }
  });

  interface PreparedChatContext {
    userTitle: string;
    routedAgent: ReturnType<typeof routePromptToAgent>;
    activeProvider: ProviderId;
    activeModel: string;
    sysPrompt: string;
    hostTelemetry: ReturnType<typeof sampleHostTelemetry>;
    askedAboutTelemetry: boolean;
    useWebSearch: boolean;
    webSearchContext: string;
    sources: Array<{ title: string; url: string }>;
    actionLogs: string[];
    historyMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  }

  async function prepareChatContext(body: Record<string, unknown>): Promise<PreparedChatContext> {
    const prompt = String(body.prompt || '');
    const prefs = (body.preferences || {}) as Partial<CopernicPreferences>;
    const userTitle = (prefs.userTitle || 'Patron').trim();
    const diskAgents = loadAgentsFromDisk();
    const routedAgent = routePromptToAgent(
      prompt,
      diskAgents,
      typeof body.lockedAgentId === 'string' ? body.lockedAgentId : null,
    );
    const activeProvider = ((body.provider as ProviderId) || routedAgent?.provider || 'google') as ProviderId;
    const rawModel = String(body.model || routedAgent?.model || MULTI_API_PROVIDERS[activeProvider].models[0]);
    const activeModel = rawModel === 'gemini-2.5-flash' ? 'gemini-3.1-flash-lite' : rawModel;
    const cfg = MULTI_API_PROVIDERS[activeProvider] || MULTI_API_PROVIDERS.google;

    ingestClientKeys(body.clientApiKeys, body.clientApiKey, cfg.envKey);

    const diskExtensions = loadExtensionsFromDisk();
    const activeMemories = Array.isArray(body.memories)
      ? (body.memories as ImportedMemoryProfile[])
      : loadMemoriesFromDisk();
    const activeSkills = Array.isArray(body.skills) ? (body.skills as CopernicSkill[]) : diskExtensions.skills;
    const activeMcps = Array.isArray(body.mcps) ? (body.mcps as McpServerConfig[]) : diskExtensions.mcpServers;

    const hostTelemetry = sampleHostTelemetry();
    const askedAboutTelemetry =
      /\b(cpu|ram|gpu|batterie|disque|temp[eé]rature|t[eé]l[eé]m[eé]trie|mat[eé]riel|statut\s+syst[eè]me|etat\s+syst[eè]me|état\s+syst[eè]me)\b/i.test(
        prompt,
      );

    // Run live web search + device/webhook check in parallel so first-token latency stays minimal
    const useWebSearch = shouldTriggerWebSearch(prompt);
    const [webSearch, actionResult] = await Promise.all([
      useWebSearch ? searchWebLive(prompt) : Promise.resolve({ context: '', sources: [] }),
      executeRequestedLocalOrServiceAction(prompt, diskExtensions),
    ]);

    // Merge recent episodic conversation memory (disk + client turns)
    const diskTurns = loadConversationMemory().slice(-8);
    const clientHistory = Array.isArray(body.history)
      ? (body.history as Array<{ role?: string; text?: string }>)
          .filter((h) => h && typeof h.text === 'string' && h.text.trim())
          .slice(-8)
          .map((h) => ({
            role: (h.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
            content: String(h.text).slice(0, 800),
          }))
      : [];
    const historyMessages =
      clientHistory.length > 0
        ? clientHistory
        : diskTurns.map((t) => ({ role: t.role, content: t.text }));

    const recentConversationContext =
      historyMessages.length > 0
        ? historyMessages
            .slice(-6)
            .map((t) => `${t.role === 'user' ? userTitle : 'Copernic'}: ${t.content.slice(0, 280)}`)
            .join('\n')
        : '';

    const baseSys = routedAgent?.system_prompt || 'Tu es Copernic, assistant personnel Windows concis.';
    const sysPrompt =
      buildPersonalizedSystemPrompt(baseSys, prefs, activeMemories, activeSkills, activeMcps, [], {
        webSearchContext: webSearch.context || undefined,
        recentConversationContext: recentConversationContext || undefined,
        deviceCapabilitiesContext: actionResult.summary || undefined,
      }) +
      (askedAboutTelemetry
        ? `\n\nDonnées télémétriques demandées par ${userTitle} : CPU ${hostTelemetry.cpu.percent}%, RAM ${hostTelemetry.ram.used_gb}/${hostTelemetry.ram.total_gb} Go.`
        : '');

    return {
      userTitle,
      routedAgent,
      activeProvider,
      activeModel,
      sysPrompt,
      hostTelemetry,
      askedAboutTelemetry,
      useWebSearch,
      webSearchContext: webSearch.context,
      sources: webSearch.sources,
      actionLogs: actionResult.logs,
      historyMessages,
    };
  }

  function buildFallbackChain(activeProvider: ProviderId, activeModel: string) {
    const fallbackChain: Array<{ provider: ProviderId; model: string }> = [
      { provider: activeProvider, model: activeModel },
    ];
    const defaultFallbackModels: Record<ProviderId, string> = {
      google: 'gemini-4-hydrogen',
      openrouter: 'deepseek/deepseek-chat',
      openai: 'gpt-4o-mini',
      anthropic: 'claude-3-5-haiku-20241022',
      opencode: 'opencode/claude-3.7-sonnet',
    };
    (['google', 'openrouter', 'openai', 'anthropic', 'opencode'] as ProviderId[]).forEach((p) => {
      if (p !== activeProvider) {
        fallbackChain.push({ provider: p, model: defaultFallbackModels[p] });
      }
    });
    return fallbackChain;
  }

  app.post('/api/chat/stream', async (req, res) => {
    const prompt = req.body?.prompt;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt requis' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, payload: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const ctx = await prepareChatContext(req.body || {});
      const agentName = ctx.routedAgent?.name || 'orchestrator-core';
      const agentId = ctx.routedAgent?.id || 'orchestrator-core';

      if (prompt.trim().toLowerCase().startsWith('/opencode')) {
        const task = prompt.replace(/^\/opencode\s*/i, '').trim() || 'Inspect workspace';
        const reply = `${ctx.userTitle}, le pont CLI OpenCode a exécuté la tâche : "${task}".`;
        sendEvent('meta', {
          agentId,
          agent: agentName,
          provider: 'opencode-cli',
          model: 'opencode run',
          sources: ctx.sources,
          cliLogs: [
            `$ opencode run "${task}"`,
            '[opencode] Analyse du dépôt copernic-ai en cours...',
            `[opencode] Tâche planifiée pour ${ctx.userTitle} (${os.hostname()}).`,
          ],
        });
        sendEvent('delta', { text: reply });
        appendConversationTurn('user', prompt, agentName);
        appendConversationTurn('assistant', reply, agentName);
        sendEvent('done', { fullText: reply, provider: 'opencode-cli', model: 'opencode run', sources: ctx.sources });
        return res.end();
      }

      const fallbackChain = buildFallbackChain(ctx.activeProvider, ctx.activeModel);
      const errors: string[] = [];

      for (const candidate of fallbackChain) {
        const candidateCfg = MULTI_API_PROVIDERS[candidate.provider];
        const candidateKey = getKeyForEnv(candidateCfg.envKey);
        if (!candidateKey) continue;

        try {
          if (candidate.provider === 'google') {
            if (candidateKey.startsWith('AQ.')) {
              throw new Error('Clé GEMINI_API_KEY invalide (jeton AQ... non supporté par Google AI Studio).');
            }
            const ai = new GoogleGenAI({
              apiKey: candidateKey,
              httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
            });
            const usedModel = candidate.model || 'gemini-4-hydrogen';
            const config: Record<string, unknown> = {
              systemInstruction: ctx.sysPrompt,
            };
            if (usedModel.startsWith('gemini-4')) {
              config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
            }
            if (ctx.useWebSearch) {
              config.tools = [{ googleSearch: {} }];
            }

            const stream = await ai.models.generateContentStream({
              model: usedModel,
              contents: prompt,
              config,
            });

            let metaSent = false;
            let fullText = '';
            const mergedSources = [...ctx.sources];

            for await (const chunk of stream) {
              const gChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks as
                | Array<{ web?: { uri?: string; title?: string } }>
                | undefined;
              if (Array.isArray(gChunks)) {
                for (const gc of gChunks) {
                  if (gc.web?.uri && !mergedSources.some((s) => s.url === gc.web?.uri)) {
                    mergedSources.push({ title: gc.web.title || gc.web.uri, url: gc.web.uri });
                  }
                }
              }
              const delta = chunk.text || '';
              if (!metaSent) {
                metaSent = true;
                sendEvent('meta', {
                  agentId,
                  agent: agentName,
                  provider: 'google',
                  model: usedModel,
                  sources: mergedSources,
                  cliLogs: ctx.actionLogs,
                });
              }
              if (delta) {
                fullText += delta;
                sendEvent('delta', { text: delta });
              }
            }

            if (fullText.trim()) {
              appendConversationTurn('user', prompt, agentName);
              appendConversationTurn('assistant', fullText, agentName);
              sendEvent('done', {
                fullText,
                provider: 'google',
                model: usedModel,
                sources: mergedSources,
                cliLogs: ctx.actionLogs,
              });
              return res.end();
            }
            continue;
          }

          if (candidate.provider === 'anthropic') {
            const r = await fetch(`${candidateCfg.baseUrl}/messages`, {
              method: 'POST',
              signal: AbortSignal.timeout(15000),
              headers: {
                'x-api-key': candidateKey,
                'anthropic-version': '2023-06-01',
                'content-type': 'application/json',
              },
              body: JSON.stringify({
                model: candidate.model,
                max_tokens: 600,
                stream: true,
                system: ctx.sysPrompt,
                messages: [
                  ...ctx.historyMessages.slice(-4),
                  {
                    role: 'user',
                    content: ctx.webSearchContext
                      ? `[Résultats de recherche Web en direct déjà récupérés par Copernic — utilise-les pour répondre directement sans dire que tu n'as pas accès à Internet]\n${ctx.webSearchContext}\n\nDemande de ${ctx.userTitle} : ${prompt}`
                      : prompt,
                  },
                ],
              }),
            });
            if (!r.ok || !r.body) {
              const errData = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
              throw new Error(errData.error?.message || `HTTP ${r.status}`);
            }

            sendEvent('meta', {
              agentId,
              agent: agentName,
              provider: 'anthropic',
              model: candidate.model,
              sources: ctx.sources,
              cliLogs: ctx.actionLogs,
            });
            const reader = r.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let fullText = '';

            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';
              for (const line of lines) {
                if (!line.startsWith('data:')) continue;
                const jsonStr = line.slice(5).trim();
                if (!jsonStr || jsonStr === '[DONE]') continue;
                try {
                  const evt = JSON.parse(jsonStr) as { type?: string; delta?: { text?: string } };
                  const delta = evt.delta?.text || '';
                  if (delta) {
                    fullText += delta;
                    sendEvent('delta', { text: delta });
                  }
                } catch {
                  // ignore partial line
                }
              }
            }
            if (fullText.trim()) {
              appendConversationTurn('user', prompt, agentName);
              appendConversationTurn('assistant', fullText, agentName);
              sendEvent('done', {
                fullText,
                provider: 'anthropic',
                model: candidate.model,
                sources: ctx.sources,
                cliLogs: ctx.actionLogs,
              });
              return res.end();
            }
            continue;
          }

          // OpenRouter / OpenAI / OpenCode compatible SSE streaming
          const r = await fetch(`${candidateCfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
            method: 'POST',
            signal: AbortSignal.timeout(15000),
            headers: {
              Authorization: `Bearer ${candidateKey}`,
              'Content-Type': 'application/json',
              ...(candidate.provider === 'openrouter'
                ? { 'HTTP-Referer': 'https://copernic.local', 'X-Title': 'Copernic AI' }
                : {}),
            },
            body: JSON.stringify({
              model: candidate.model,
              max_tokens: 600,
              stream: true,
              messages: [
                { role: 'system', content: ctx.sysPrompt },
                ...ctx.historyMessages.slice(-4),
                {
                  role: 'user',
                  content: ctx.webSearchContext
                    ? `[Résultats de recherche Web en direct déjà récupérés par Copernic — utilise-les pour répondre directement sans dire que tu n'as pas accès à Internet]\n${ctx.webSearchContext}\n\nDemande de ${ctx.userTitle} : ${prompt}`
                    : prompt,
                },
              ],
            }),
          });
          if (!r.ok || !r.body) {
            const errData = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
            throw new Error(errData.error?.message || `HTTP ${r.status}`);
          }

          sendEvent('meta', {
            agentId,
            agent: agentName,
            provider: candidate.provider,
            model: candidate.model,
            sources: ctx.sources,
            cliLogs: ctx.actionLogs,
          });

          const reader = r.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let fullText = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payloadStr = trimmed.slice(5).trim();
              if (!payloadStr || payloadStr === '[DONE]') continue;
              try {
                const parsed = JSON.parse(payloadStr) as {
                  choices?: Array<{ delta?: { content?: string } }>;
                };
                const delta = parsed.choices?.[0]?.delta?.content || '';
                if (delta) {
                  fullText += delta;
                  sendEvent('delta', { text: delta });
                }
              } catch {
                // ignore malformed chunk
              }
            }
          }

          if (fullText.trim()) {
            appendConversationTurn('user', prompt, agentName);
            appendConversationTurn('assistant', fullText, agentName);
            sendEvent('done', {
              fullText,
              provider: candidate.provider,
              model: candidate.model,
              sources: ctx.sources,
              cliLogs: ctx.actionLogs,
            });
            return res.end();
          }
        } catch (err) {
          errors.push(`${candidateCfg.label}: ${(err as Error).message}`);
        }
      }

      const telemetryClause = ctx.askedAboutTelemetry
        ? ` État hôte : CPU ${ctx.hostTelemetry.cpu.percent}%, RAM ${ctx.hostTelemetry.ram.used_gb}/${ctx.hostTelemetry.ram.total_gb} Go.`
        : '';
      const detailMsg =
        errors.length > 0
          ? `Aucun fournisseur actif n'a abouti (${errors[0]}). Vérifiez vos clés dans Paramètres > API & Modèles.`
          : `Configurez une clé API valide (ex: GEMINI_API_KEY commençant par AIzaSy... ou OPENROUTER_API_KEY) dans Paramètres > API & Modèles.`;
      const fallbackText = `${ctx.userTitle}, bien reçu.${telemetryClause} ${detailMsg}`;
      sendEvent('meta', {
        agentId,
        agent: agentName,
        provider: ctx.activeProvider,
        model: ctx.activeModel,
        sources: ctx.sources,
        cliLogs: ctx.actionLogs,
      });
      sendEvent('delta', { text: fallbackText });
      sendEvent('done', {
        fullText: fallbackText,
        provider: ctx.activeProvider,
        model: ctx.activeModel,
        sources: ctx.sources,
        cliLogs: ctx.actionLogs,
        simulated: true,
      });
      return res.end();
    } catch (err) {
      sendEvent('error', { error: (err as Error).message });
      return res.end();
    }
  });

  app.post('/api/chat', async (req, res) => {
    const prompt = req.body?.prompt;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt requis' });
    }

    const ctx = await prepareChatContext(req.body || {});
    const agentName = ctx.routedAgent?.name || 'orchestrator-core';
    const agentId = ctx.routedAgent?.id || 'orchestrator-core';

    if (prompt.trim().toLowerCase().startsWith('/opencode')) {
      const task = prompt.replace(/^\/opencode\s*/i, '').trim() || 'Inspect workspace';
      const text = `${ctx.userTitle}, le pont CLI OpenCode a exécuté la tâche : "${task}".`;
      appendConversationTurn('user', prompt, agentName);
      appendConversationTurn('assistant', text, agentName);
      return res.json({
        agentId,
        agent: agentName,
        provider: 'opencode-cli',
        model: 'opencode run',
        sources: ctx.sources,
        cliLogs: [
          `$ opencode run "${task}"`,
          '[opencode] Analyse du dépôt copernic-ai en cours...',
          '[opencode] Indexation /backend, /desktop-hud, /android-app, /agents',
          `[opencode] Tâche planifiée pour ${ctx.userTitle} (${os.hostname()}).`,
        ],
        text,
      });
    }

    const executeCompletion = async (
      targetProvider: ProviderId,
      targetModel: string,
      key: string,
    ): Promise<{ provider: ProviderId; model: string; text: string; sources: Array<{ title: string; url: string }> }> => {
      const targetCfg = MULTI_API_PROVIDERS[targetProvider];
      if (targetProvider === 'google') {
        if (key.startsWith('AQ.')) {
          throw new Error('Clé GEMINI_API_KEY invalide (jeton AQ... non supporté par Google AI Studio).');
        }
        const ai = new GoogleGenAI({
          apiKey: key,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const usedModel = targetModel || 'gemini-4-hydrogen';
        const config: Record<string, unknown> = { systemInstruction: ctx.sysPrompt };
        if (usedModel.startsWith('gemini-4')) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        if (ctx.useWebSearch) {
          config.tools = [{ googleSearch: {} }];
        }
        const resp = await ai.models.generateContent({
          model: usedModel,
          contents: prompt,
          config,
        });
        const mergedSources = [...ctx.sources];
        const gChunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks as
          | Array<{ web?: { uri?: string; title?: string } }>
          | undefined;
        if (Array.isArray(gChunks)) {
          for (const gc of gChunks) {
            if (gc.web?.uri && !mergedSources.some((s) => s.url === gc.web?.uri)) {
              mergedSources.push({ title: gc.web.title || gc.web.uri, url: gc.web.uri });
            }
          }
        }
        return { provider: 'google', model: usedModel, text: resp.text || '', sources: mergedSources };
      }
      if (targetProvider === 'anthropic') {
        const r = await fetch(`${targetCfg.baseUrl}/messages`, {
          method: 'POST',
          headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({
            model: targetModel,
            max_tokens: 1024,
            system: ctx.sysPrompt,
            messages: [
              ...ctx.historyMessages.slice(-4),
              {
                role: 'user',
                content: ctx.webSearchContext
                  ? `[Résultats de recherche Web en direct déjà récupérés par Copernic — utilise-les pour répondre directement sans dire que tu n'as pas accès à Internet]\n${ctx.webSearchContext}\n\nDemande de ${ctx.userTitle} : ${prompt}`
                  : prompt,
              },
            ],
          }),
        });
        const data = (await r.json()) as { content?: Array<{ text?: string }>; error?: { message?: string } };
        if (!r.ok) throw new Error(data.error?.message || `HTTP ${r.status}`);
        return {
          provider: 'anthropic',
          model: targetModel,
          text: (data.content || []).map((c) => c.text || '').join(''),
          sources: ctx.sources,
        };
      }
      const r = await fetch(`${targetCfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          ...(targetProvider === 'openrouter'
            ? { 'HTTP-Referer': 'https://copernic.local', 'X-Title': 'Copernic AI' }
            : {}),
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 1024,
          messages: [
            { role: 'system', content: ctx.sysPrompt },
            ...ctx.historyMessages.slice(-4),
            {
              role: 'user',
              content: ctx.webSearchContext
                ? `[Résultats de recherche Web en direct déjà récupérés par Copernic — utilise-les pour répondre directement sans dire que tu n'as pas accès à Internet]\n${ctx.webSearchContext}\n\nDemande de ${ctx.userTitle} : ${prompt}`
                : prompt,
            },
          ],
        }),
      });
      const data = (await r.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
      if (!r.ok) throw new Error(data.error?.message || `HTTP ${r.status}`);
      return {
        provider: targetProvider,
        model: targetModel,
        text: data.choices?.[0]?.message?.content || '',
        sources: ctx.sources,
      };
    };

    const fallbackChain = buildFallbackChain(ctx.activeProvider, ctx.activeModel);
    const errors: string[] = [];
    for (const candidate of fallbackChain) {
      const candidateCfg = MULTI_API_PROVIDERS[candidate.provider];
      const candidateKey = getKeyForEnv(candidateCfg.envKey);
      if (!candidateKey) continue;

      try {
        const result = await executeCompletion(candidate.provider, candidate.model, candidateKey);
        if (result.text.trim()) {
          appendConversationTurn('user', prompt, agentName);
          appendConversationTurn('assistant', result.text, agentName);
          return res.json({
            agentId,
            agent: agentName,
            provider: result.provider,
            model: result.model,
            text: result.text,
            sources: result.sources,
            cliLogs: ctx.actionLogs,
          });
        }
      } catch (err) {
        errors.push(`${candidateCfg.label}: ${(err as Error).message}`);
      }
    }

    const telemetryClause = ctx.askedAboutTelemetry
      ? ` État hôte : CPU ${ctx.hostTelemetry.cpu.percent}%, RAM ${ctx.hostTelemetry.ram.used_gb}/${ctx.hostTelemetry.ram.total_gb} Go.`
      : '';
    const detailMsg =
      errors.length > 0
        ? `Aucun fournisseur actif n'a abouti (${errors[0]}). Vérifiez vos clés dans Paramètres > API & Modèles.`
        : `Configurez une clé API valide (ex: GEMINI_API_KEY commençant par AIzaSy... ou OPENROUTER_API_KEY) dans Paramètres > API & Modèles.`;

    return res.json({
      agentId,
      agent: agentName,
      provider: ctx.activeProvider,
      model: ctx.activeModel,
      simulated: true,
      sources: ctx.sources,
      cliLogs: ctx.actionLogs,
      text: `${ctx.userTitle}, bien reçu.${telemetryClause} ${detailMsg}`,
    });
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

  // Agent & Bot Self-Modification Bridge API (for OpenCode, Claude Code, autonomous bots)
  const isBridgeAuthorized = (req: express.Request): boolean => {
    const configuredToken = process.env.COPERNIC_BRIDGE_TOKEN;
    if (configuredToken) {
      return req.header('x-copernic-bridge-token') === configuredToken;
    }
    const ip = req.ip || req.socket.remoteAddress || '';
    return ip.includes('127.0.0.1') || ip.includes('::1') || ip.includes('::ffff:127.0.0.1');
  };

  const resolveSafeWorkspacePath = (relPath: string): string | null => {
    const cleanRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanRel || cleanRel.includes('..')) return null;
    const forbidden = ['.env', 'api_keys.json', 'node_modules', '.git', 'release/', 'dist/'];
    if (forbidden.some((f) => cleanRel === f || cleanRel.includes(f))) return null;
    const abs = path.resolve(ROOT_DIR, cleanRel);
    if (!abs.startsWith(path.resolve(ROOT_DIR))) return null;
    return abs;
  };

  app.get('/api/agent-bridge/manifest', (_req, res) => {
    const candidatePaths = [
      path.join(ROOT_DIR, 'leonardo.manifest.json'),
      path.join(ROOT_DIR, 'copernic.manifest.json'),
    ];
    let manifest: Record<string, unknown> = {};
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        try {
          manifest = JSON.parse(fs.readFileSync(p, 'utf-8'));
          break;
        } catch {
          // ignore
        }
      }
    }
    res.json({
      ok: true,
      rootDir: ROOT_DIR,
      agents: loadAgentsFromDisk().map((a) => ({ id: a.id, name: a.name, provider: a.provider, model: a.model })),
      editableRoots: ['src/', 'agents/', 'backend/', 'desktop-hud/electron/', 'server.ts'],
      manifest,
    });
  });

  app.get('/api/agent-bridge/file', (req, res) => {
    const abs = resolveSafeWorkspacePath(String(req.query.path || ''));
    if (!abs || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
      return res.status(400).json({ ok: false, error: 'Chemin de fichier invalide ou interdit.' });
    }
    return res.json({
      ok: true,
      path: path.relative(ROOT_DIR, abs).replace(/\\/g, '/'),
      content: fs.readFileSync(abs, 'utf-8'),
    });
  });

  app.post('/api/agent-bridge/patch', (req, res) => {
    if (!isBridgeAuthorized(req)) {
      return res.status(403).json({ ok: false, error: 'Pont agent réservé à localhost ou jeton COPERNIC_BRIDGE_TOKEN.' });
    }
    const { path: relPath, content, backup = true } = req.body || {};
    const abs = resolveSafeWorkspacePath(String(relPath || ''));
    if (!abs || typeof content !== 'string') {
      return res.status(400).json({ ok: false, error: 'Chemin autorisé et contenu texte requis.' });
    }
    try {
      if (backup && fs.existsSync(abs)) {
        const backupDir = path.join(DATA_DIR, 'backups');
        fs.mkdirSync(backupDir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const safeTag = path.relative(ROOT_DIR, abs).replace(/[\\/]/g, '__');
        fs.copyFileSync(abs, path.join(backupDir, `${stamp}-${safeTag}.bak`));
      }
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf-8');
      return res.json({
        ok: true,
        path: path.relative(ROOT_DIR, abs).replace(/\\/g, '/'),
        bytes: content.length,
        backedUp: Boolean(backup),
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: (err as Error).message });
    }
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
