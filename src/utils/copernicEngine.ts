import {
  AccentMode,
  convertWordToRegexPattern,
  DEFAULT_PHONETIC_DATABASE,
  PhoneticEntry,
  prepareSpeechText,
  selectVoiceWithAccent,
  SpeechPrepOptions,
} from './phoneticPronunciation';

export { convertWordToRegexPattern, DEFAULT_PHONETIC_DATABASE };
export type { AccentMode, PhoneticEntry, SpeechPrepOptions };
export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'call';
export type OrbPaletteMode = 'spectral' | 'monochrome';
export type ProviderId = 'google' | 'openai' | 'anthropic' | 'openrouter' | 'opencode';

export type GeminiPrebuiltVoice = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr' | 'Orus';

export type VoiceReplyMode = 'always_audio' | 'auto' | 'text_only';

export interface CopernicPreferences {
  userTitle: string;
  language: 'fr-FR' | 'en-US' | 'es-ES' | 'de-DE';
  wakeGreeting: string;
  voiceName: string;
  prebuiltVoice: GeminiPrebuiltVoice;
  importedVoiceId: string;
  accentMode: AccentMode;
  voiceRate: number;
  voicePitch: number;
  wakeWordEnabled: boolean;
  voiceEnabled: boolean;
  voiceMode: VoiceReplyMode;
  showTelemetry: boolean;
}

export const DEFAULT_PREFERENCES: CopernicPreferences = {
  userTitle: 'Patron',
  language: 'fr-FR',
  wakeGreeting: '',
  voiceName: '',
  prebuiltVoice: 'Charon',
  importedVoiceId: '',
  accentMode: 'english',
  voiceRate: 0.90,
  voicePitch: 0.85,
  wakeWordEnabled: false,
  voiceEnabled: true,
  voiceMode: 'always_audio',
  showTelemetry: true,
};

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
      'deepseek/deepseek-chat',
      'meta-llama/llama-3.3-70b-instruct',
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

export const FR_TECHNICAL_PRONUNCIATION_LEXICON: Array<[RegExp, string]> = [
  // Plateformes IA, CLI & Modèles
  [/\bopencode\b/gi, 'Opène Code'],
  [/\bopenai\b/gi, 'Opène A-I'],
  [/\bopenrouter\b/gi, 'Opène Routeur'],
  [/\bchatgpt\b/gi, 'Tchat G-P-T'],
  [/\bdeepseek\b/gi, 'Dipe-sik'],
  [/\banthropic\b/gi, 'Anthropique'],
  [/\bgemini\b/gi, 'Djé-mi-naï'],
  [/\bclaude\b/gi, 'Clôde'],
  [/\bcopilot\b/gi, 'Ko-paï-lote'],
  [/\bollama\b/gi, 'O-la-ma'],
  [/\bwhisper\b/gi, 'Ouis-peur'],
  [/\bfaster-whisper\b/gi, 'Fasteur Ouis-peur'],
  [/\bpytorch\b/gi, 'Paï-tortche'],
  [/\btensorflow\b/gi, 'Tène-seur-flô'],
  [/\blangchain\b/gi, 'Langue-tchéne'],
  [/\bcursor\b/gi, 'Keur-seur'],

  // Outils Dev, Frameworks & Protocoles
  [/\bgithub\b/gi, 'Guite-heub'],
  [/\bgitlab\b/gi, 'Guite-lab'],
  [/\bgit\b/gi, 'Guite'],
  [/\bfastapi\b/gi, 'Fast A-P-I'],
  [/\btypescript\b/gi, 'Taïpe-scripte'],
  [/\bjavascript\b/gi, 'Java-scripte'],
  [/\bnode\.js\b/gi, 'Node Ji-èsse'],
  [/\bnext\.js\b/gi, 'Nèxte Ji-èsse'],
  [/\bthree\.js\b/gi, 'Sri Ji-èsse'],
  [/\breact\b/gi, 'Ri-acte'],
  [/\bpowershell\b/gi, 'Pawer-shell'],
  [/\belectron\b/gi, 'Électron'],
  [/\btailwindcss\b/gi, 'Téle-ouinde C-S-S'],
  [/\btailwind\b/gi, 'Téle-ouinde'],
  [/\bwindows\b/gi, 'Ouine-dôze'],
  [/\bandroid\b/gi, 'An-dro-ïde'],
  [/\bbluetooth\b/gi, 'Bloutouf'],
  [/\bwi-?fi\b/gi, 'Waï-faï'],
  [/\bwebrtc\b/gi, 'Web R-T-C'],
  [/\brfcomm\b/gi, 'R-F-Kom'],
  [/\bwebsocket\b/gi, 'Ouèb-sokète'],
  [/\bwebsockets\b/gi, 'Ouèb-sokètes'],
  [/\bwebgl\b/gi, 'Ouèb G-L'],
  [/\bdocker\b/gi, 'Dokeur'],
  [/\bkubernetes\b/gi, 'Koubèr-né-tèsse'],
  [/\bpostgresql\b/gi, 'Post-grèsse Q-L'],
  [/\bsqlite\b/gi, 'S-Q-Laïte'],
  [/\bmysql\b/gi, 'Maï S-Q-L'],
  [/\bmongodb\b/gi, 'Mongo D-B'],
  [/\bgraphql\b/gi, 'Graf Q-L'],
  [/\boauth\b/gi, 'O-Auth'],
  [/\blocalhost\b/gi, 'lo-cal-hôste'],
  [/\bffmpeg\b/gi, 'èf-èf-èm-pègue'],
  [/\buvicorn\b/gi, 'you-vi-korne'],
  [/\bpydantic\b/gi, 'paï-dantike'],
  [/\bpyttsx3\b/gi, 'paï-té-té-èsse-trois'],
  [/\baiortc\b/gi, 'aï-o-èr-té-cé'],
  [/\bpsutil\b/gi, 'pé-èsse-utile'],
  [/\bwebrtcvad\b/gi, 'Web R-T-C V-A-D'],
  [/\bqrcode\b/gi, 'ku-èr-kode'],
  [/\bnvidia-smi\b/gi, 'èn-vi-dia èsse-ème-i'],
  [/\bvenv\b/gi, 'vé-ènve'],
  [/\bnpm\b/gi, 'ène-pé-ème'],
  [/\bnpx\b/gi, 'ène-pé-ixe'],
  [/\bpnpm\b/gi, 'pé-ène-pé-ème'],
  [/\bpip\b/gi, 'pipe'],

  // Acronymes & Sigles techniques
  [/\bvram\b/gi, 'V-RAM'],
  [/\bnvme\b/gi, 'N-V-M-E'],
  [/\bmcp\b/gi, 'M-C-P'],
  [/\bapi\b/gi, 'A-P-I'],
  [/\bcli\b/gi, 'C-L-I'],
  [/\bcpu\b/gi, 'C-P-U'],
  [/\bgpu\b/gi, 'G-P-U'],
  [/\bnpu\b/gi, 'N-P-U'],
  [/\buac\b/gi, 'U-A-C'],
  [/\bllm\b/gi, 'L-L-M'],
  [/\btts\b/gi, 'T-T-S'],
  [/\bstt\b/gi, 'S-T-T'],
  [/\bvad\b/gi, 'V-A-D'],
  [/\bhud\b/gi, 'H-U-D'],
  [/\bsdk\b/gi, 'S-D-K'],
  [/\bapk\b/gi, 'A-P-K'],
  [/\bexe\b/gi, 'Èg-zé'],
  [/\burl\b/gi, 'U-R-L'],
  [/\buri\b/gi, 'U-R-I'],
  [/\bssh\b/gi, 'S-S-H'],
  [/\bssl\b/gi, 'S-S-L'],
  [/\btls\b/gi, 'T-L-S'],
  [/\bhttps\b/gi, 'H-T-T-P-S'],
  [/\bhttp\b/gi, 'H-T-T-P'],
  [/\bdns\b/gi, 'D-N-S'],
  [/\bdhcp\b/gi, 'D-H-C-P'],
  [/\bjwt\b/gi, 'J-W-T'],
  [/\bsql\b/gi, 'S-Q-L'],
  [/\bhtml\b/gi, 'H-T-M-L'],
  [/\bcss\b/gi, 'C-S-S'],
  [/\bcsv\b/gi, 'C-S-V'],
  [/\bxml\b/gi, 'X-M-L'],
  [/\bjson\b/gi, 'Ji-zone'],
  [/\byaml\b/gi, 'Ya-meul'],
  [/\bbios\b/gi, 'Bi-osse'],
  [/\buefi\b/gi, 'U-E-F-I'],
  [/\bssd\b/gi, 'S-S-D'],
  [/\bhdd\b/gi, 'H-D-D'],
  [/\busb\b/gi, 'U-S-B'],
  [/\bhdmi\b/gi, 'H-D-M-I'],
  [/\bfps\b/gi, 'F-P-S'],
  [/\bide\b/gi, 'I-D-E'],
  [/\bgui\b/gi, 'G-U-I'],
  [/\bwmi\b/gi, 'W-M-I'],

  // Extensions de fichiers
  [/\.json\b/gi, ' point ji-zone'],
  [/\.ya?ml\b/gi, ' point ya-meul'],
  [/\.tsx\b/gi, ' point té-èsse-ixe'],
  [/\.ts\b/gi, ' point té-èsse'],
  [/\.jsx\b/gi, ' point ji-èsse-ixe'],
  [/\.js\b/gi, ' point ji-èsse'],
  [/\.py\b/gi, ' point paï'],
  [/\.ps1\b/gi, ' point pé-èsse-un'],
  [/\.bat\b/gi, ' point bate'],
  [/\.exe\b/gi, ' point èg-zé'],
  [/\.apk\b/gi, ' point a-pé-ka'],
  [/\.md\b/gi, ' point èm-dé'],
  [/\.env\b/gi, ' point ènve'],

  // Anglicismes techniques courants
  [/\bstartup\b/gi, 'starte-eup'],
  [/\bsetup\b/gi, 'sète-eup'],
  [/\bbackup\b/gi, 'bak-eup'],
  [/\bfeedback\b/gi, 'fid-bak'],
  [/\bworkflow\b/gi, 'ouork-flô'],
  [/\bframework\b/gi, 'fréme-ouork'],
  [/\bframeworks\b/gi, 'fréme-ouorks'],
  [/\bbackend\b/gi, 'bak-ènde'],
  [/\bfrontend\b/gi, 'fronte-ènde'],
  [/\bfullstack\b/gi, 'foule-stak'],
  [/\bmonorepo\b/gi, 'mono-répo'],
  [/\bdashboard\b/gi, 'dache-borde'],
  [/\bfirewall\b/gi, 'faïeur-wôl'],
  [/\bstreaming\b/gi, 'strimingue'],
  [/\bstream\b/gi, 'strime'],
  [/\bcloud\b/gi, 'claoude'],
  [/\bdebug\b/gi, 'débeug'],
  [/\bbugs?\b/gi, 'beug'],
  [/\bprompts?\b/gi, 'prompte'],
  [/\btokens?\b/gi, 'tô-kène'],
  [/\bwebhooks?\b/gi, 'ouèb-houk'],
  [/\bplugins?\b/gi, 'pleug-ine'],
  [/\bskills?\b/gi, 'skil'],
  [/\bbuild\b/gi, 'bilde'],
  [/\brelease\b/gi, 'rilize'],
  [/\bcommit\b/gi, 'komite'],
  [/\bmerge\b/gi, 'meurdj'],
  [/\bscreenshot\b/gi, 'skrine-chote'],
  [/\bwebcam\b/gi, 'ouèb-kame'],
  [/\bsmartphone\b/gi, 'smarte-fone'],
  [/\bhardware\b/gi, 'harde-ouèr'],
  [/\bsoftware\b/gi, 'softe-ouèr'],
  [/\bfirmware\b/gi, 'feurm-ouèr'],
  [/\bmiddleware\b/gi, 'mideul-ouèr'],
  [/\bgateway\b/gi, 'guéte-oué'],
  [/\bendpoint\b/gi, 'ènde-poïnte'],
  [/\btimeout\b/gi, 'taïme-aoute'],
  [/\boffline\b/gi, 'ofe-laïne'],
  [/\bonline\b/gi, 'one-laïne'],
  [/\bupdate\b/gi, 'eup-déte'],
  [/\bupgrade\b/gi, 'eup-gréde'],
  [/\bdownload\b/gi, 'daone-lôde'],
  [/\bupload\b/gi, 'eup-lôde'],
  [/\blogin\b/gi, 'log-ine'],
  [/\blogout\b/gi, 'log-aoute'],
  [/\bping\b/gi, 'pingue'],
  [/\bthreads?\b/gi, 'srède'],
  [/\bdesign\b/gi, 'dizaïne'],
  [/\bbenchmark\b/gi, 'bèntche-mark'],
  [/\bpairing\b/gi, 'péring'],
  [/\bdrivers?\b/gi, 'draï-veur'],
  [/\bruntime\b/gi, 'reune-taïme'],
  [/\bpayload\b/gi, 'pé-lôde'],
  [/\bsocket\b/gi, 'sokète'],
  [/\bsandbox\b/gi, 'sande-boxe'],
  [/\broadmap\b/gi, 'rôde-mape'],
  [/\bchecklist\b/gi, 'tchèk-liste'],
  [/\bthrottling\b/gi, 'srot-lingue'],
  [/\blatency\b/gi, 'lé-tène-si'],
];

export const FR_NON_LITERAL_WORDS_LEXICON: Array<[RegExp, string]> = [
  // Mots français à orthographe trompeuse / consonnes muettes / prononciation non littérale
  [/\boignons?\b/gi, 'ognon'],
  [/\bmessieurs\b/gi, 'méssieu'],
  [/\bfemmes?\b/gi, 'fame'],
  [/\baoût\b/gi, 'oût'],
  [/\bpaons?\b/gi, 'pan'],
  [/\bfaons?\b/gi, 'fan'],
  [/\btaons?\b/gi, 'ton'],
  [/\bpoêles?\b/gi, 'pouale'],
  [/\basthme\b/gi, 'asme'],
  [/\bbaptêmes?\b/gi, 'batême'],
  [/\bbaptiser\b/gi, 'batiser'],
  [/\bsculptures?\b/gi, 'sculture'],
  [/\bsculpteurs?\b/gi, 'sculteur'],
  [/\bautomne\b/gi, 'autone'],
  [/\bcondamner\b/gi, 'condaner'],
  [/\bcondamnation\b/gi, 'condanation'],
  [/\bsolennel(le)?s?\b/gi, 'solanel$1'],
  [/\bsecondaires?\b/gi, 'segondaire'],
  [/\bsecondes?\b/gi, 'segonde'],
  [/\bseconds?\b/gi, 'segond'],
  [/\btabac\b/gi, 'taba'],
  [/\bestomac\b/gi, 'estoma'],
  [/\bporcs?\b/gi, 'por'],
  [/\bclefs?\b/gi, 'clé'],
  [/\bboeufs\b/gi, 'beu'],
  [/\boeufs\b/gi, 'eu'],
  [/\bchaos\b/gi, 'kao'],
  [/\bchaotiques?\b/gi, 'kaotique'],
  [/\borchestres?\b/gi, 'orkestre'],
  [/\béchos?\b/gi, 'éko'],
  [/\bchorales?\b/gi, 'korale'],
  [/\bchoeurs?\b/gi, 'keur'],
  [/\bchronologies?\b/gi, 'kronologie'],
  [/\bchroniques?\b/gi, 'kronique'],
  [/\bchronos?\b/gi, 'krono'],
  [/\bpsychologies?\b/gi, 'psikologie'],
  [/\bpsychologiques?\b/gi, 'psikologique'],
  [/\byachts?\b/gi, 'yote'],
  [/\bfuel\b/gi, 'fioul'],
  [/\bweek-?ends?\b/gi, 'ouik-ènde'],
  [/\bparkings?\b/gi, 'par-kingue'],
  [/\btee-?shirts?\b/gi, 'ti-cheurte'],
  [/\bmanagers?\b/gi, 'manadjeur'],
  [/\bleaders?\b/gi, 'lideur'],
  [/\bmeetings?\b/gi, 'mitingue'],
  [/\bchallenges?\b/gi, 'tchalendj'],
  [/\bbriefings?\b/gi, 'brifingue'],
  [/\bdébriefings?\b/gi, 'débrifingue'],
  [/\bdebriefings?\b/gi, 'débrifingue'],
  [/\bplannings?\b/gi, 'planingue'],
  [/\bmarketing\b/gi, 'markétingue'],
  [/\bnewsletters?\b/gi, 'niouz-léteur'],
  [/\bpodcasts?\b/gi, 'pode-kaste'],
  [/\bbusiness\b/gi, 'bizness'],
  [/\bstatu quo\b/gi, 'statu kwo'],
  [/\bcurriculum vitae\b/gi, 'kurikulom vité'],
  [/\b(?:e-?mail|emails?)\b/gi, 'i-méle'],
  [/\betc\./gi, 'ète cétéra'],
  [/\bvs\.?\b/gi, 'contre'],
  [/°C\b/g, ' degrés Celsius'],
  [/(\d+)\s*%/g, '$1 pour cent'],
];

export const EN_NON_LITERAL_WORDS_LEXICON: Array<[RegExp, string]> = [
  [/\bopencode\b/gi, 'Open Code'],
  [/\bwebrtcvad\b/gi, 'Web R T C V A D'],
  [/\bwebrtc\b/gi, 'Web R T C'],
  [/\brfcomm\b/gi, 'R F Comm'],
  [/\bgui\b/gi, 'G U I'],
  [/\bsql\b/gi, 'S Q L'],
  [/\bnginx\b/gi, 'Engine X'],
  [/\bkubectl\b/gi, 'Kube C T L'],
  [/\bcolonel\b/gi, 'kernel'],
  [/\bqueue\b/gi, 'kyoo'],
  [/°C\b/g, ' degrees Celsius'],
];

export function normalizeTextForSpeech(
  rawText: string,
  lang = 'fr-FR',
  options?: SpeechPrepOptions,
): string {
  return prepareSpeechText(rawText, lang, options);
}

export function selectBestMaleVoice(
  voices: SpeechSynthesisVoice[],
  targetLang: string,
  accentMode: AccentMode = 'english',
): SpeechSynthesisVoice | undefined {
  return selectVoiceWithAccent(voices, targetLang, accentMode);
}

export interface TelemetryAlertInput {
  cpu?: { percent?: number | null; temp_c?: number | null };
  ram?: { percent?: number | null };
  gpu?: { temp_c?: number | null; load_percent?: number | null };
  battery?: { percent?: number | null; plugged?: boolean | null } | null;
  disks?: Array<{ mount?: string; percent?: number | null }>;
}

export function evaluateTelemetryAlerts(
  hostTelemetry?: TelemetryAlertInput | null,
  clientBattery?: { percent?: number | null; plugged?: boolean | null } | null,
): string[] {
  const alerts: string[] = [];
  if (hostTelemetry?.cpu?.percent != null && hostTelemetry.cpu.percent >= 90) {
    alerts.push(`CPU critique à ${hostTelemetry.cpu.percent}%`);
  }
  if (hostTelemetry?.ram?.percent != null && hostTelemetry.ram.percent >= 92) {
    alerts.push(`Mémoire RAM critique à ${hostTelemetry.ram.percent}%`);
  }
  const maxTemp = Math.max(hostTelemetry?.cpu?.temp_c ?? 0, hostTelemetry?.gpu?.temp_c ?? 0);
  if (maxTemp >= 85) {
    alerts.push(`Température matérielle élevée (${maxTemp}°C)`);
  }
  const bat = clientBattery ?? hostTelemetry?.battery;
  if (bat && bat.percent != null && bat.percent <= 15 && !bat.plugged) {
    alerts.push(`Batterie critique à ${bat.percent}% (non branchée)`);
  }
  const fullDisk = hostTelemetry?.disks?.find((d) => (d.percent ?? 0) >= 92);
  if (fullDisk) {
    alerts.push(`Disque ${fullDisk.mount || ''} presque plein (${fullDisk.percent}%)`);
  }
  return alerts;
}

export interface CopernicAutomation {
  id: string;
  name: string;
  triggerType: 'cpu_threshold' | 'schedule' | 'manual';
  triggerValue: string;
  actionType: 'notify' | 'command' | 'log';
  actionPayload: string;
  enabled: boolean;
}

export function buildPersonalizedSystemPrompt(
  basePrompt: string,
  prefs?: Partial<CopernicPreferences>,
  memories: ImportedMemoryProfile[] = [],
  skills: CopernicSkill[] = [],
  mcps: McpServerConfig[] = [],
  _telemetryAlerts: string[] = [],
  extraContext?: {
    webSearchContext?: string;
    recentConversationContext?: string;
    deviceCapabilitiesContext?: string;
  },
): string {
  const title = (prefs?.userTitle || 'Patron').trim();
  const langMap: Record<string, string> = {
    'fr-FR': 'français',
    'en-US': 'anglais',
    'es-ES': 'espagnol',
    'de-DE': 'allemand',
  };
  const langLabel = langMap[prefs?.language || 'fr-FR'] || 'français';

  let out = `${basePrompt}\n\nConsignes utilisateur : Adresse-toi à l'utilisateur en l'appelant "${title}". Réponds toujours en ${langLabel}, de manière directe, vive et synthétique (2 à 4 phrases sauf demande explicite de détails), avec un ton posé et naturel pour la lecture vocale.\nRègle absolue : Copernic ne prend jamais l'initiative de parler, d'alerter ou de commenter l'état matériel (CPU, RAM, etc.) de son propre chef. Il ne parle et ne répond qu'exclusivement lorsqu'il est sollicité ou interrogé par ${title}.`;

  if (memories.length > 0) {
    const memText = memories
      .slice(0, 5)
      .map((m) => `- [${m.sourceName}] ${m.summary}`)
      .join('\n');
    out += `\n\nMémoire personnelle issue des discussions précédentes de ${title} :\n${memText}`;
  }

  if (extraContext?.recentConversationContext) {
    out += `\n\nMémoire récente de vos échanges avec Copernic :\n${extraContext.recentConversationContext}`;
  }

  const activeSkills = skills.filter((s) => s.enabled);
  if (activeSkills.length > 0) {
    out += `\n\nSkills actifs :\n${activeSkills.map((s) => `- ${s.name}: ${s.instructions}`).join('\n')}`;
  }

  const activeMcps = mcps.filter((m) => m.enabled);
  if (activeMcps.length > 0) {
    out += `\n\nServeurs MCP connectés : ${activeMcps.map((m) => `${m.name} (${m.transport})`).join(', ')}.`;
  }

  if (extraContext?.webSearchContext) {
    out += `\n\n[ACCÈS WEB EN DIRECT ACTIVÉ] Le serveur Copernic vient de récupérer pour toi ces résultats Internet en temps réel. Tu DOIS répondre en te basant sur ces informations et citer les sources pertinentes, sans jamais affirmer que tu n'as pas accès à Internet :\n${extraContext.webSearchContext}`;
  }

  if (extraContext?.deviceCapabilitiesContext) {
    out += `\n\nCapacités système et actions exécutées :\n${extraContext.deviceCapabilitiesContext}`;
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
        waveAmplitude: 0.14 + clamped * 0.20,
        waveSpeed: 1.05 + clamped * 0.55,
        rotationSpeed: 0.14,
        pointSizeScale: 1.05 + clamped * 0.22,
        expansion: 1.0 + clamped * 0.08,
      };
    case 'thinking':
      return {
        waveAmplitude: 0.20,
        waveSpeed: 1.75,
        rotationSpeed: 0.28,
        pointSizeScale: 1.14,
        expansion: 0.98,
      };
    case 'speaking':
      return {
        waveAmplitude: 0.16 + clamped * 0.13,
        waveSpeed: 0.95 + clamped * 0.35,
        rotationSpeed: 0.13,
        pointSizeScale: 1.05 + clamped * 0.15,
        expansion: 1.01 + clamped * 0.06,
      };
    case 'call':
      return {
        waveAmplitude: 0.17 + clamped * 0.15,
        waveSpeed: 1.15,
        rotationSpeed: 0.20,
        pointSizeScale: 1.15,
        expansion: 1.03,
      };
    case 'idle':
    default:
      return {
        waveAmplitude: 0.14,
        waveSpeed: 0.65,
        rotationSpeed: 0.10,
        pointSizeScale: 1.0,
        expansion: 1.0,
      };
  }
}
