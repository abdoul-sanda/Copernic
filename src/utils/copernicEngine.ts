export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'call';
export type OrbPaletteMode = 'spectral' | 'monochrome';
export type ProviderId = 'google' | 'openai' | 'anthropic' | 'openrouter' | 'opencode';

export interface CopernicPreferences {
  userTitle: string;
  language: 'fr-FR' | 'en-US' | 'es-ES' | 'de-DE';
  wakeGreeting: string;
  voiceName: string;
  importedVoiceId: string;
  voiceRate: number;
  voicePitch: number;
  wakeWordEnabled: boolean;
}

export const DEFAULT_PREFERENCES: CopernicPreferences = {
  userTitle: 'Patron',
  language: 'fr-FR',
  wakeGreeting: 'Welcome Sir',
  voiceName: '',
  importedVoiceId: '',
  voiceRate: 1.05,
  voicePitch: 1.0,
  wakeWordEnabled: false,
};

export type GeminiPrebuiltVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export interface ImportedVoiceProfile {
  id: string;
  name: string;
  filename: string;
  mimeType: string;
  importedAt: string;
  stylePrompt: string;
  prebuiltMatch: GeminiPrebuiltVoice;
  suggestedPitch: number;
  suggestedRate: number;
}

export function cleanGpuRendererName(rawRenderer: string): string {
  const trimmed = rawRenderer.trim();
  const angleMatch = trimmed.match(/^ANGLE\s*\((?:[^,]+,\s*)?([^,()]+(?:\([^)]*\))?)/i);
  if (angleMatch && angleMatch[1]) {
    return angleMatch[1].replace(/\s*Direct3D.*$/i, '').trim();
  }
  return trimmed || 'GPU Standard';
}

export interface CopernicAgent {
  id: string;
  filename: string;
  format: 'md' | 'json';
  name: string;
  description: string;
  model: string;
  provider: ProviderId;
  tools: string[];
  priority: number;
  system_prompt: string;
  raw?: string;
}

export interface McpServerConfig {
  id: string;
  name: string;
  transport: 'stdio' | 'sse' | 'http';
  endpoint: string;
  enabled: boolean;
  status?: 'connected' | 'idle' | 'error';
}

export interface CopernicPlugin {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
}

export interface CopernicSkill {
  id: string;
  name: string;
  description: string;
  trigger: string;
  instructions: string;
  enabled: boolean;
}

export interface ExternalServiceConfig {
  id: string;
  name: string;
  endpoint: string;
  tokenConfigured: boolean;
  enabled: boolean;
}

export interface ImportedMemoryProfile {
  id: string;
  sourceName: string;
  importedAt: string;
  messageCount: number;
  summary: string;
}

export interface ProviderConfig {
  id: ProviderId;
  label: string;
  envKey: string;
  baseUrl: string;
  models: string[];
  supportsCliBridge?: boolean;
}

export const MULTI_API_PROVIDERS: Record<ProviderId, ProviderConfig> = {
  google: {
    id: 'google',
    label: 'Google Gemini',
    envKey: 'GEMINI_API_KEY',
    baseUrl: 'https://generativelanguage.googleapis.com',
    models: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    envKey: 'OPENAI_API_KEY',
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4o', 'gpt-4o-mini', 'o1', 'o3-mini'],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    envKey: 'ANTHROPIC_API_KEY',
    baseUrl: 'https://api.anthropic.com/v1',
    models: ['claude-3-7-sonnet-20250219', 'claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    envKey: 'OPENROUTER_API_KEY',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      'anthropic/claude-3.7-sonnet',
      'openai/gpt-4o',
      'deepseek/deepseek-r1',
    ],
  },
  opencode: {
    id: 'opencode',
    label: 'OpenCode Zen / CLI',
    envKey: 'OPENCODE_API_KEY',
    baseUrl: 'https://opencode.ai/zen/v1',
    models: ['opencode/claude-3.7-sonnet', 'opencode/gpt-4o', 'opencode/grok-code'],
    supportsCliBridge: true,
  },
};

export function extractMemorySummary(sourceName: string, rawContent: string): ImportedMemoryProfile {
  let textToAnalyze = rawContent;
  let messageCount = 0;

  if (sourceName.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(rawContent) as unknown;
      const messages: string[] = [];
      const collect = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(collect);
          return;
        }
        const obj = node as Record<string, unknown>;
        if (typeof obj.content === 'string') {
          messages.push(obj.content);
        } else if (Array.isArray(obj.parts)) {
          obj.parts.forEach((p) => {
            if (typeof p === 'string') messages.push(p);
          });
        } else if (typeof obj.text === 'string') {
          messages.push(obj.text);
        }
        Object.values(obj).forEach((val) => {
          if (val && typeof val === 'object') collect(val);
        });
      };
      collect(parsed);
      messageCount = messages.length;
      textToAnalyze = messages.slice(0, 40).join('\n');
    } catch {
      messageCount = 1;
    }
  } else {
    const lines = rawContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
    messageCount = lines.length;
    textToAnalyze = lines.slice(0, 50).join('\n');
  }

  const compact = textToAnalyze.replace(/\s+/g, ' ').trim();
  const summary =
    compact.length > 600
      ? `${compact.slice(0, 597)}...`
      : compact || `Historique importé depuis ${sourceName}`;

  return {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sourceName,
    importedAt: new Date().toISOString(),
    messageCount: Math.max(1, messageCount),
    summary,
  };
}

export function buildPersonalizedSystemPrompt(
  basePrompt: string,
  prefs?: Partial<CopernicPreferences>,
  memories: ImportedMemoryProfile[] = [],
  skills: CopernicSkill[] = [],
  mcps: McpServerConfig[] = [],
): string {
  const title = (prefs?.userTitle || 'Patron').trim();
  const langMap: Record<string, string> = {
    'fr-FR': 'français',
    'en-US': 'anglais',
    'es-ES': 'espagnol',
    'de-DE': 'allemand',
  };
  const langLabel = langMap[prefs?.language || 'fr-FR'] || 'français';

  let out = `${basePrompt}\n\nConsignes utilisateur : Adresse-toi à l'utilisateur en l'appelant "${title}". Réponds toujours en ${langLabel}, de façon claire et naturelle pour la synthèse vocale.`;

  if (memories.length > 0) {
    const memText = memories
      .slice(0, 5)
      .map((m) => `- [${m.sourceName}] ${m.summary}`)
      .join('\n');
    out += `\n\nMémoire personnelle issue des discussions précédentes de ${title} :\n${memText}`;
  }

  const activeSkills = skills.filter((s) => s.enabled);
  if (activeSkills.length > 0) {
    out += `\n\nSkills actifs :\n${activeSkills.map((s) => `- ${s.name}: ${s.instructions}`).join('\n')}`;
  }

  const activeMcps = mcps.filter((m) => m.enabled);
  if (activeMcps.length > 0) {
    out += `\n\nServeurs MCP connectés : ${activeMcps.map((m) => `${m.name} (${m.transport})`).join(', ')}.`;
  }

  return out;
}

export function parseAgentFile(filename: string, rawContent: string): CopernicAgent {
  const stem = filename.replace(/\.(md|json)$/i, '');
  if (filename.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(rawContent) as Partial<CopernicAgent>;
    return {
      id: stem,
      filename,
      format: 'json',
      name: parsed.name || stem,
      description: parsed.description || '',
      model: parsed.model || 'gemini-4-hydrogen',
      provider: (parsed.provider as ProviderId) || 'google',
      tools: Array.isArray(parsed.tools) ? parsed.tools : [],
      priority: Number(parsed.priority ?? 50),
      system_prompt: parsed.system_prompt || '',
      raw: rawContent,
    };
  }

  const fmMatch = rawContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!fmMatch) {
    return {
      id: stem,
      filename,
      format: 'md',
      name: stem,
      description: 'Agent Markdown personnalisé',
      model: 'gemini-4-hydrogen',
      provider: 'google',
      tools: [],
      priority: 50,
      system_prompt: rawContent.trim(),
      raw: rawContent,
    };
  }

  const yamlBlock = fmMatch[1];
  const body = fmMatch[2].trim();
  const lines = yamlBlock.split(/\r?\n/);

  const meta: Record<string, string | string[]> = {};
  let currentKey: string | null = null;
  let multilineMode = false;
  let listMode = false;

  for (const line of lines) {
    if (listMode && /^\s*-\s+(.+)$/.test(line) && currentKey) {
      const val = line.replace(/^\s*-\s+/, '').trim();
      const arr = Array.isArray(meta[currentKey]) ? (meta[currentKey] as string[]) : [];
      arr.push(val);
      meta[currentKey] = arr;
      continue;
    }

    if (multilineMode && /^\s{2,}/.test(line) && currentKey) {
      meta[currentKey] = `${meta[currentKey] ? `${meta[currentKey]}\n` : ''}${line.trim()}`;
      continue;
    }

    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (kv) {
      currentKey = kv[1];
      const rawVal = kv[2].trim();
      multilineMode = rawVal === '|' || rawVal === '>';
      listMode = rawVal === '';
      if (multilineMode) {
        meta[currentKey] = '';
      } else if (listMode) {
        meta[currentKey] = [];
      } else {
        meta[currentKey] = rawVal.replace(/^['"]|['"]$/g, '');
      }
    }
  }

  const tools = Array.isArray(meta.tools) ? meta.tools : [];
  return {
    id: stem,
    filename,
    format: 'md',
    name: String(meta.name || stem),
    description: String(meta.description || ''),
    model: String(meta.model || 'gemini-4-hydrogen'),
    provider: (String(meta.provider || 'google') as ProviderId) || 'google',
    tools,
    priority: Number(meta.priority ?? 50),
    system_prompt: String(meta.system_prompt || body),
    raw: rawContent,
  };
}

export function routePromptToAgent(
  prompt: string,
  agents: CopernicAgent[],
  lockedAgentId?: string | null,
): CopernicAgent | null {
  if (!agents.length) return null;
  if (lockedAgentId) {
    const locked = agents.find((a) => a.id === lockedAgentId);
    if (locked) return locked;
  }

  const text = prompt.toLowerCase();
  const domainBuckets: Record<string, string[]> = {
    opencode: ['code', 'opencode', 'refactor', 'bug', 'typescript', 'python', 'git', 'repo', 'script', 'build'],
    system: ['powershell', 'processus', 'ram', 'cpu', 'fichier', 'dossier', 'pare-feu', 'windows', 'redemarr', 'uac'],
    vision: ['ecran', 'screen', 'webcam', 'camera', 'photo', 'video', 'enregistr', 'capture', 'regarde'],
    media: ['volume', 'son', 'luminosite', 'bluetooth', 'audio', 'micro', 'musique'],
  };

  let bestAgent = agents[0];
  let bestScore = -1;

  for (const agent of agents) {
    let score = Math.floor((agent.priority || 50) / 10);
    const haystack = `${agent.name} ${agent.description} ${agent.tools.join(' ')}`.toLowerCase();

    const words = text.match(/[a-z0-9àâéèêëîïôùûç]{4,}/g) || [];
    for (const w of words) {
      if (haystack.includes(w)) score += 15;
    }

    for (const [bucket, kws] of Object.entries(domainBuckets)) {
      if (agent.id.toLowerCase().includes(bucket) && kws.some((k) => text.includes(k))) {
        score += 40;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestAgent = agent;
    }
  }

  return bestAgent;
}

export function detectWakeWord(transcript: string, wakeWord = 'copernic'): boolean {
  const normalized = transcript.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const target = wakeWord.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return new RegExp(`\\b${target}\\b`, 'i').test(normalized);
}

export function computeOrbDynamics(state: OrbState, audioLevel: number): {
  waveAmplitude: number;
  waveSpeed: number;
  rotationSpeed: number;
  pointSizeScale: number;
  expansion: number;
} {
  const clamped = Math.max(0, Math.min(1, audioLevel));
  switch (state) {
    case 'listening':
      return {
        waveAmplitude: 0.14 + clamped * 0.34,
        waveSpeed: 1.8 + clamped * 1.4,
        rotationSpeed: 0.18,
        pointSizeScale: 1.08 + clamped * 0.3,
        expansion: 1.0 - clamped * 0.06 + clamped * 0.12,
      };
    case 'thinking':
      return {
        waveAmplitude: 0.26,
        waveSpeed: 3.4,
        rotationSpeed: 0.55,
        pointSizeScale: 1.22,
        expansion: 0.96,
      };
    case 'speaking':
      return {
        waveAmplitude: 0.22 + clamped * 0.38,
        waveSpeed: 2.6 + clamped * 2.2,
        rotationSpeed: 0.28,
        pointSizeScale: 1.15 + clamped * 0.35,
        expansion: 1.04 + clamped * 0.14,
      };
    case 'call':
      return {
        waveAmplitude: 0.2 + clamped * 0.28,
        waveSpeed: 2.4,
        rotationSpeed: 0.36,
        pointSizeScale: 1.25,
        expansion: 1.06,
      };
    case 'idle':
    default:
      return {
        waveAmplitude: 0.16,
        waveSpeed: 0.85,
        rotationSpeed: 0.12,
        pointSizeScale: 1.0,
        expansion: 1.0,
      };
  }
}
