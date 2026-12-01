import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  BookOpen,
  Bot,
  BrainCircuit,
  Camera,
  KeyRound,
  Lock,
  Mic,
  Monitor,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Play,
  Plug,
  Plus,
  QrCode,
  Radio,
  Search,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  Volume2,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import {
  CopernicAgent,
  CopernicAutomation,
  CopernicPlugin,
  CopernicPreferences,
  CopernicSkill,
  ExternalServiceConfig,
  GeminiPrebuiltVoice,
  ImportedMemoryProfile,
  ImportedVoiceProfile,
  McpServerConfig,
  MULTI_API_PROVIDERS,
  OrbPaletteMode,
  OrbState,
  PhoneticEntry,
  ProviderId,
} from '../utils/copernicEngine';
import { CallSessionState, TelemetryData } from './HudWidgets';

export type ControlCenterTab =
  | 'general'
  | 'providers'
  | 'extensions'
  | 'automations'
  | 'memory'
  | 'agents'
  | 'android';

export interface CopernicExtensionsState {
  mcpServers: McpServerConfig[];
  plugins: CopernicPlugin[];
  skills: CopernicSkill[];
  services: ExternalServiceConfig[];
  automations: CopernicAutomation[];
}

interface ControlCenterModalProps {
  isOpen: boolean;
  activeTab: ControlCenterTab;
  onChangeTab: (tab: ControlCenterTab) => void;
  onClose: () => void;
  preferences: CopernicPreferences;
  onUpdatePreferences: (patch: Partial<CopernicPreferences>) => void;
  onTestVoice: () => void;
  importedVoices: ImportedVoiceProfile[];
  onImportVoiceFile: (file: File, customName?: string) => Promise<void>;
  onDeleteImportedVoice: (id: string) => Promise<void>;
  localWindowsBridge: boolean;
  onToggleLocalWindowsBridge: (enabled: boolean) => void;
  paletteMode: OrbPaletteMode;
  onChangePalette: (mode: OrbPaletteMode) => void;
  agents: CopernicAgent[];
  lockedAgentId: string | null;
  onLockAgent: (id: string | null) => void;
  onAgentsUpdated: (agents: CopernicAgent[]) => void;
  extensions: CopernicExtensionsState;
  onSaveExtensions: (next: CopernicExtensionsState) => void;
  memories: ImportedMemoryProfile[];
  onImportMemory: (sourceName: string, content: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onClearConversationHistory?: () => Promise<void>;
  telemetry: TelemetryData | null;
  mobileTransport: 'wifi' | 'bluetooth' | 'disconnected';
  onChangeMobileTransport: (mode: 'wifi' | 'bluetooth' | 'disconnected') => void;
  callState: CallSessionState;
  onInitiatePcToPhoneCall: () => void;
  onSimulateIncomingPhoneCall: () => void;
  onEndCall: () => void;
  onOrbStateChange: (state: OrbState) => void;
  startupEnabled: boolean;
  onToggleStartup: (enabled: boolean) => void;
  onboardingCompleted: boolean;
  onOpenOnboarding: () => void;
  onOpenQrModal: () => void;
  onRunPrompt: (prompt: string) => void;
  activeProvider?: ProviderId;
  onSelectProvider?: (provider: ProviderId) => void;
  phoneticEntries?: PhoneticEntry[];
  onPhoneticsUpdated?: (entries: PhoneticEntry[]) => void;
  onKeysUpdated?: () => void;
  onSpeakPreview?: (text: string) => void;
}

function getModalCandidateUrls(path: string): string[] {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (typeof window !== 'undefined') {
    const loc = window.location;
    if (loc.protocol === 'https:') {
      return [clean];
    }
    if (loc.protocol === 'file:' || loc.port === '5173') {
      return [`http://127.0.0.1:3000${clean}`, clean, `http://localhost:3000${clean}`];
    }
  }
  return [clean, `http://127.0.0.1:3000${clean}`];
}

async function fetchModalApi<T>(path: string, init?: RequestInit): Promise<T> {
  const candidates = getModalCandidateUrls(path);
  let lastErr: Error | null = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, init);
      const text = await res.text();
      if (text.trim().startsWith('<') || res.headers.get('content-type')?.includes('text/html')) {
        lastErr = new Error(`Le serveur API a renvoyé du HTML au lieu de JSON (HTTP ${res.status}).`);
        continue;
      }
      return JSON.parse(text) as T;
    } catch (err) {
      lastErr = err as Error;
    }
  }
  throw lastErr || new Error(`Impossible de contacter le serveur Copernic.`);
}

export const ControlCenterModal: React.FC<ControlCenterModalProps> = ({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  preferences,
  onUpdatePreferences,
  onTestVoice,
  importedVoices,
  onImportVoiceFile,
  onDeleteImportedVoice,
  localWindowsBridge,
  onToggleLocalWindowsBridge,
  paletteMode,
  onChangePalette,
  agents,
  lockedAgentId,
  onLockAgent,
  onAgentsUpdated,
  extensions,
  onSaveExtensions,
  memories,
  onImportMemory,
  onDeleteMemory,
  onClearConversationHistory,
  telemetry,
  mobileTransport,
  onChangeMobileTransport,
  callState,
  onInitiatePcToPhoneCall,
  onSimulateIncomingPhoneCall,
  onEndCall,
  startupEnabled,
  onToggleStartup,
  onboardingCompleted,
  onOpenOnboarding,
  onOpenQrModal,
  onRunPrompt,
  activeProvider = 'google',
  onSelectProvider,
  phoneticEntries = [],
  onPhoneticsUpdated,
  onKeysUpdated,
  onSpeakPreview,
}) => {
  const [keys, setKeys] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('copernic_api_keys');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });
  const [providerStatus, setProviderStatus] = useState<Record<string, boolean>>({});
  const [providerMasked, setProviderMasked] = useState<Record<string, string>>({});
  const [providerWarnings, setProviderWarnings] = useState<Record<string, string>>({});
  const [testResults, setTestResults] = useState<Record<string, string>>({});
  const [opencodeUrl, setOpencodeUrl] = useState(MULTI_API_PROVIDERS.opencode.baseUrl);
  const [opencodeTask, setOpencodeTask] = useState('');
  const [recordingScreen, setRecordingScreen] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<'call' | 'telemetry' | 'webcam' | 'screen'>('call');
  const [importFeedback, setImportFeedback] = useState<string>('');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceImportBusy, setVoiceImportBusy] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState('');
  const [voiceCustomName, setVoiceCustomName] = useState('');
  const [recordingSample, setRecordingSample] = useState(false);
  const recorderRef = React.useRef<MediaRecorder | null>(null);

  // Form states for MCP / Skills / Services / Memory
  const [newMcpName, setNewMcpName] = useState('');
  const [newMcpTransport, setNewMcpTransport] = useState<'stdio' | 'sse' | 'http'>('stdio');
  const [newMcpEndpoint, setNewMcpEndpoint] = useState('');
  const [mcpTestMsg, setMcpTestMsg] = useState<Record<string, string>>({});

  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillTrigger, setNewSkillTrigger] = useState('');
  const [newSkillInstr, setNewSkillInstr] = useState('');

  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcEndpoint, setNewSvcEndpoint] = useState('');

  const [memorySourceName, setMemorySourceName] = useState('chatgpt-export.json');
  const [memoryRawText, setMemoryRawText] = useState('');
  const [memoryFeedback, setMemoryFeedback] = useState('');

  const [newAutoName, setNewAutoName] = useState('');
  const [newAutoTriggerType, setNewAutoTriggerType] = useState<'cpu_threshold' | 'schedule' | 'manual'>('manual');
  const [newAutoTriggerValue, setNewAutoTriggerValue] = useState('08:30');
  const [newAutoActionType, setNewAutoActionType] = useState<'notify' | 'command' | 'log'>('notify');
  const [newAutoActionPayload, setNewAutoActionPayload] = useState('');

  // Phonetic Lexicon & Diction Database state
  const [phoneticSearch, setPhoneticSearch] = useState('');
  const [phoneticWord, setPhoneticWord] = useState('');
  const [phoneticFr, setPhoneticFr] = useState('');
  const [phoneticEn, setPhoneticEn] = useState('');
  const [phoneticIpa, setPhoneticIpa] = useState('');
  const [phoneticFeedback, setPhoneticFeedback] = useState('');
  const [phoneticPreviewInput, setPhoneticPreviewInput] = useState('Oignon, chaos, 14:30, OpenCode v2.1');
  const [phoneticPreviewOutput, setPhoneticPreviewOutput] = useState('');
  const [phoneticBusy, setPhoneticBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    fetchModalApi<{
      providers?: Array<{ id: string; configured: boolean; maskedKey?: string; keyWarning?: string | null }>;
    }>('/api/providers')
      .then((data) => {
        const map: Record<string, boolean> = {};
        const masked: Record<string, string> = {};
        const warnings: Record<string, string> = {};
        for (const p of data.providers || []) {
          map[p.id] = Boolean(p.configured);
          if (p.maskedKey) masked[p.id] = p.maskedKey;
          if (p.keyWarning) warnings[p.id] = p.keyWarning;
        }
        setProviderStatus(map);
        setProviderMasked(masked);
        setProviderWarnings(warnings);
      })
      .catch(() => {});

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const loadVoices = () => {
        setAvailableVoices(window.speechSynthesis.getVoices());
      };
      loadVoices();
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const cleanLocalKeys = (rawMap: Record<string, string>) => {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawMap)) {
      if (typeof v === 'string' && v.trim()) {
        cleaned[k] = v.trim().replace(/^['"]+|['"]+$/g, '');
      }
    }
    return cleaned;
  };

  const saveKeys = async () => {
    const cleaned = cleanLocalKeys(keys);
    setKeys(cleaned);
    // 1. Immediately persist to localStorage for instant client-side resiliency
    try {
      localStorage.setItem('copernic_api_keys', JSON.stringify(cleaned));
      if (cleaned.GEMINI_API_KEY) {
        localStorage.setItem('copernic_gemini_key', cleaned.GEMINI_API_KEY);
      } else {
        localStorage.removeItem('copernic_gemini_key');
      }
    } catch {
      // ignore
    }

    // 2. Persist to backend on disk (backend/data/api_keys.json & .env)
    try {
      const data = await fetchModalApi<{
        providers?: Array<{ id: string; configured: boolean; maskedKey?: string; keyWarning?: string | null }>;
      }>('/api/providers/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: cleaned }),
      });
      const map: Record<string, boolean> = {};
      const masked: Record<string, string> = {};
      const warnings: Record<string, string> = {};
      for (const p of data.providers || []) {
        map[p.id] = Boolean(p.configured);
        if (p.maskedKey) masked[p.id] = p.maskedKey;
        if (p.keyWarning) warnings[p.id] = p.keyWarning;
      }
      setProviderStatus(map);
      setProviderMasked(masked);
      setProviderWarnings(warnings);
      setTestResults((prev) => ({
        ...prev,
        _saved: 'Clés nettoyées, enregistrées et synchronisées (.env + disque + HUD).',
      }));
      onKeysUpdated?.();
    } catch {
      setTestResults((prev) => ({
        ...prev,
        _saved: 'Clés enregistrées localement dans votre session HUD Copernic.',
      }));
      onKeysUpdated?.();
    }
  };

  const handleAddPhoneticEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneticWord.trim() || !phoneticFr.trim()) return;
    setPhoneticBusy(true);
    setPhoneticFeedback('');
    try {
      const data = await fetchModalApi<{ ok?: boolean; entries?: PhoneticEntry[]; error?: string }>('/api/phonetics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word: phoneticWord.trim(),
          phoneticFr: phoneticFr.trim(),
          phoneticEn: phoneticEn.trim() || undefined,
          ipa: phoneticIpa.trim() || undefined,
          lang: preferences.language.startsWith('en') ? 'en' : 'fr',
        }),
      });
      if (data.entries) {
        onPhoneticsUpdated?.(data.entries);
        setPhoneticWord('');
        setPhoneticFr('');
        setPhoneticEn('');
        setPhoneticIpa('');
        setPhoneticFeedback('Mot enregistré dans la base phonétique.');
      } else {
        setPhoneticFeedback(data.error || 'Impossible d’ajouter ce mot.');
      }
    } catch (err) {
      setPhoneticFeedback((err as Error).message);
    } finally {
      setPhoneticBusy(false);
    }
  };

  const handleDeletePhoneticEntry = async (id: string) => {
    setPhoneticBusy(true);
    try {
      const data = await fetchModalApi<{ ok?: boolean; entries?: PhoneticEntry[] }>(
        `/api/phonetics/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      if (data.entries) {
        onPhoneticsUpdated?.(data.entries);
        setPhoneticFeedback('Règle personnalisée supprimée.');
      }
    } catch (err) {
      setPhoneticFeedback((err as Error).message);
    } finally {
      setPhoneticBusy(false);
    }
  };

  const handlePreviewPhonetics = async (sampleText?: string) => {
    const textToTest = (sampleText ?? phoneticPreviewInput).trim();
    if (!textToTest) return;
    try {
      const data = await fetchModalApi<{ ok?: boolean; normalized?: string }>('/api/phonetics/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToTest,
          lang: preferences.language,
          accentMode: preferences.accentMode || 'english',
        }),
      });
      if (typeof data.normalized === 'string') {
        setPhoneticPreviewOutput(data.normalized);
      }
    } catch (err) {
      setPhoneticFeedback((err as Error).message);
    }
  };

  const testProvider = async (prov: ProviderId) => {
    const cfg = MULTI_API_PROVIDERS[prov];
    const cleanedVal = (keys[cfg.envKey] || '').trim().replace(/^['"]+|['"]+$/g, '');
    if (cleanedVal && cleanedVal !== keys[cfg.envKey]) {
      setKeys((prev) => ({ ...prev, [cfg.envKey]: cleanedVal }));
    }
    setTestResults((prev) => ({ ...prev, [prov]: 'Test en cours...' }));
    try {
      const data = await fetchModalApi<{ ok?: boolean; reply?: string; error?: string; status?: number }>('/api/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: prov,
          apiKey: cleanedVal || undefined,
          baseUrl: prov === 'opencode' ? opencodeUrl : undefined,
        }),
      });
      if (data.ok) {
        setProviderStatus((prev) => ({ ...prev, [prov]: true }));
        setProviderWarnings((prev) => {
          const next = { ...prev };
          delete next[prov];
          return next;
        });
      }
      setTestResults((prev) => ({
        ...prev,
        [prov]: data.ok ? `Connecté (${data.reply || 'HTTP 200'})` : `Échec: ${data.error || data.status}`,
      }));
    } catch (err) {
      const msg = (err as Error).message || '';
      const friendly = /failed to fetch|networkerror/i.test(msg)
        ? 'Serveur local Copernic hors-ligne (port 3000) — relancez start-copernic.bat'
        : msg;
      setTestResults((prev) => ({ ...prev, [prov]: `Échec: ${friendly}` }));
    }
  };

  const handleImportAgentFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    let latestAgents: CopernicAgent[] | null = null;
    let importedCount = 0;
    let lastError = '';

    for (const file of files) {
      try {
        const content = await file.text();
        const data = await fetchModalApi<{ agents?: CopernicAgent[]; error?: string }>('/api/agents/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, content }),
        });
        if (data.agents) {
          latestAgents = data.agents;
          importedCount += 1;
        } else {
          lastError = data.error || `Erreur sur ${file.name}`;
        }
      } catch (err) {
        lastError = (err as Error).message;
      }
    }

    if (latestAgents) onAgentsUpdated(latestAgents);
    if (importedCount > 0) {
      setImportFeedback(`${importedCount} fichier(s) agent importé(s) dans /agents.`);
    } else if (lastError) {
      setImportFeedback(lastError);
    }
    e.target.value = '';
  };

  const handleDeleteAgent = async (agentId: string) => {
    try {
      const data = await fetchModalApi<{ agents?: CopernicAgent[]; error?: string }>(`/api/agents/${encodeURIComponent(agentId)}`, { method: 'DELETE' });
      if (data.agents) {
        onAgentsUpdated(data.agents);
        if (lockedAgentId === agentId) onLockAgent(null);
        setImportFeedback(`Agent "${agentId}" supprimé.`);
      }
    } catch (err) {
      setImportFeedback((err as Error).message);
    }
  };

  const handleImportSkillFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const added: CopernicSkill[] = [];
    for (const f of files) {
      const text = await f.text();
      added.push({
        id: `skill-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: f.name.replace(/\.(md|txt)$/i, ''),
        description: `Skill importé (${f.name})`,
        trigger: 'auto',
        instructions: text.slice(0, 600),
        enabled: true,
      });
    }
    onSaveExtensions({ ...extensions, skills: [...added, ...extensions.skills] });
    e.target.value = '';
  };

  const handleImportMemoryFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    let count = 0;
    for (const file of files) {
      const text = await file.text();
      await onImportMemory(file.name, text);
      count += 1;
    }
    setMemoryFeedback(`${count} historique(s) de conversation assimilé(s) dans la mémoire de Copernic.`);
    e.target.value = '';
  };

  const testMcpServer = async (mcp: McpServerConfig) => {
    setMcpTestMsg((prev) => ({ ...prev, [mcp.id]: 'Vérification...' }));
    try {
      const data = await fetchModalApi<{ ok?: boolean; status?: string | number; error?: string }>('/api/extensions/mcp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: mcp.endpoint, transport: mcp.transport }),
      });
      setMcpTestMsg((prev) => ({
        ...prev,
        [mcp.id]: data.ok ? `OK (${data.status ?? 'connecté'})` : `Échec: ${data.error || data.status}`,
      }));
    } catch (err) {
      setMcpTestMsg((prev) => ({ ...prev, [mcp.id]: (err as Error).message }));
    }
  };

  const tabs: Array<{ id: ControlCenterTab; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: 'Personnalisation & Voix', icon: <Sliders className="h-3.5 w-3.5" /> },
    { id: 'providers', label: 'API & Modèles', icon: <KeyRound className="h-3.5 w-3.5" /> },
    { id: 'extensions', label: 'MCP, Plugins & Skills', icon: <Plug className="h-3.5 w-3.5" /> },
    { id: 'automations', label: 'Automations', icon: <Radio className="h-3.5 w-3.5" /> },
    { id: 'memory', label: 'Mémoire & Discussions IA', icon: <BrainCircuit className="h-3.5 w-3.5" /> },
    { id: 'agents', label: 'Agents (.md / .json)', icon: <Bot className="h-3.5 w-3.5" /> },
    { id: 'android', label: 'Téléphone & QR', icon: <Smartphone className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Paramètres Copernic"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-3 sm:p-6"
    >
      <div className="flex h-[min(90vh,860px)] w-full max-w-6xl flex-col rounded-2xl border border-white/15 bg-[#07090e] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Paramètres de Copernic
            </h2>
            <p className="text-xs text-slate-400">
              Identité, voix, serveurs MCP, services, plugins, skills, mémoire IA, agents et liaison téléphone Android.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les paramètres"
            className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <nav className="flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-black/60 px-6 py-2.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === t.id
                  ? 'bg-white text-black'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: GENERAL / PERSONALISATION / VOIX / LANGUE / WINDOWS */}
          {activeTab === 'general' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Identity & Language */}
              <div className="rounded-xl border border-white/10 bg-black p-5 space-y-4">
                <h3 className="font-display text-sm font-semibold text-white">
                  Identité, Salutation Micro & Langue
                </h3>

                <div className="space-y-1.5">
                  <label htmlFor="pref-user-title" className="block text-xs font-medium text-slate-300">
                    Comment Copernic doit-il vous appeler ?
                  </label>
                  <input
                    id="pref-user-title"
                    type="text"
                    value={preferences.userTitle}
                    onChange={(e) => onUpdatePreferences({ userTitle: e.target.value })}
                    placeholder="Ex: Patron, Sir, Abdoul, Commandant..."
                    className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {['Patron', 'Sir', 'Commandant', 'Chef'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onUpdatePreferences({ userTitle: preset })}
                        className={`rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                          preferences.userTitle === preset
                            ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                            : 'border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-medium text-slate-300">
                    Mode vocal des réponses de Copernic
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdatePreferences({ voiceEnabled: true, voiceMode: 'always_audio' })}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        preferences.voiceEnabled && preferences.voiceMode !== 'text_only'
                          ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                          : 'border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold">Répondre toujours en Audio</div>
                      <div className="text-[10px] text-slate-400">Lecture vocale automatique + texte</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdatePreferences({ voiceEnabled: false, voiceMode: 'text_only' })}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        !preferences.voiceEnabled || preferences.voiceMode === 'text_only'
                          ? 'border-red-400 bg-red-500/15 text-red-200'
                          : 'border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold">Couper la voix (Texte seul)</div>
                      <div className="text-[10px] text-slate-400">Silencieux sauf clic manuel</div>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2">
                  <label htmlFor="pref-language" className="block text-xs font-medium text-slate-300">
                    Langue globale de Copernic (Écoute & Réponses)
                  </label>
                  <select
                    id="pref-language"
                    value={preferences.language}
                    onChange={(e) =>
                      onUpdatePreferences({ language: e.target.value as CopernicPreferences['language'] })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="fr-FR">Français (fr-FR)</option>
                    <option value="en-US">English (en-US)</option>
                    <option value="es-ES">Español (es-ES)</option>
                    <option value="de-DE">Deutsch (de-DE)</option>
                  </select>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <span className="block text-xs font-medium text-slate-300">
                    Apparence de l&apos;orbe 3D
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onChangePalette('spectral')}
                      className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium ${
                        paletteMode === 'spectral'
                          ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                          : 'border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      Cyan Spectral (Référence)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangePalette('monochrome')}
                      className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium ${
                        paletteMode === 'monochrome'
                          ? 'border-white bg-white/15 text-white'
                          : 'border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      Blanc Pur Monochrome
                    </button>
                  </div>
                </div>
              </div>

              {/* Voice Synthesis & Imported Voice Settings */}
              <div className="rounded-xl border border-white/10 bg-black p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Voix de réponse & Importation vocale
                  </h3>
                  <button
                    type="button"
                    onClick={onTestVoice}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-slate-200"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Tester la voix</span>
                  </button>
                </div>

                {/* Custom Voice Import / Recording */}
                <div className="rounded-lg border border-cyan-400/25 bg-[#090c12] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-cyan-200">
                        Importer une voix personnalisée (.wav, .mp3, .ogg, .m4a)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Copernic analyse votre échantillon vocal et l&apos;utilise immédiatement pour vous répondre.
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={voiceCustomName}
                      onChange={(e) => setVoiceCustomName(e.target.value)}
                      placeholder="Nom de la voix (optionnel)"
                      className="min-w-[140px] flex-1 rounded-lg border border-white/15 bg-black px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-slate-200">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{voiceImportBusy ? 'Analyse...' : 'Importer fichier audio'}</span>
                      <input
                        type="file"
                        accept="audio/*,.wav,.mp3,.ogg,.m4a,.webm"
                        disabled={voiceImportBusy}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setVoiceImportBusy(true);
                          setVoiceFeedback('');
                          try {
                            await onImportVoiceFile(f, voiceCustomName.trim() || undefined);
                            setVoiceCustomName('');
                            setVoiceFeedback(`Voix "${f.name}" importée et activée pour les réponses de Copernic.`);
                          } catch (err) {
                            setVoiceFeedback(`Erreur: ${(err as Error).message}`);
                          } finally {
                            setVoiceImportBusy(false);
                            e.target.value = '';
                          }
                        }}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        if (recordingSample && recorderRef.current) {
                          recorderRef.current.stop();
                          setRecordingSample(false);
                          return;
                        }
                        try {
                          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                          const chunks: BlobPart[] = [];
                          const rec = new MediaRecorder(stream);
                          rec.ondataavailable = (ev) => {
                            if (ev.data.size > 0) chunks.push(ev.data);
                          };
                          rec.onstop = async () => {
                            stream.getTracks().forEach((t) => t.stop());
                            const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
                            const file = new File([blob], `ma-voix-${Date.now()}.webm`, {
                              type: blob.type,
                            });
                            setVoiceImportBusy(true);
                            try {
                              await onImportVoiceFile(file, voiceCustomName.trim() || 'Ma voix enregistrée');
                              setVoiceCustomName('');
                              setVoiceFeedback('Échantillon vocal enregistré et activé pour Copernic.');
                            } catch (err) {
                              setVoiceFeedback(`Erreur: ${(err as Error).message}`);
                            } finally {
                              setVoiceImportBusy(false);
                            }
                          };
                          recorderRef.current = rec;
                          rec.start();
                          setRecordingSample(true);
                        } catch {
                          setVoiceFeedback('Microphone inaccessible pour enregistrer un échantillon.');
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        recordingSample
                          ? 'border-red-400 bg-red-500/20 text-red-200'
                          : 'border-white/20 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {recordingSample ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                      <span>{recordingSample ? 'Arrêter' : 'Enregistrer'}</span>
                    </button>
                  </div>

                  {voiceFeedback && (
                    <div className="text-[11px] text-cyan-300">{voiceFeedback}</div>
                  )}

                  {importedVoices.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Voix importées ({importedVoices.length})</span>
                        {preferences.importedVoiceId && (
                          <button
                            type="button"
                            onClick={() => onUpdatePreferences({ importedVoiceId: '' })}
                            className="text-slate-300 hover:text-white underline"
                          >
                            Revenir à la voix système
                          </button>
                        )}
                      </div>
                      {importedVoices.map((v) => {
                        const active = preferences.importedVoiceId === v.id;
                        return (
                          <div
                            key={v.id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                              active ? 'border-cyan-400 bg-cyan-400/10' : 'border-white/10 bg-black'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onUpdatePreferences({ importedVoiceId: v.id })}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="font-medium text-white truncate">
                                {v.name} {active && <span className="text-cyan-300">· Active</span>}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {v.prebuiltMatch} · {v.stylePrompt}
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                title="Écouter l'échantillon original"
                                onClick={() => {
                                  const audio = new Audio(`/api/voices/${encodeURIComponent(v.id)}/sample`);
                                  audio.play().catch(() => {});
                                }}
                                className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                              >
                                <Play className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Supprimer la voix ${v.name}`}
                                onClick={() => onDeleteImportedVoice(v.id)}
                                className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pref-prebuilt-voice" className="block text-xs font-medium text-slate-300">
                    Voix masculine posée / Timbre neural par défaut (Gemini TTS)
                  </label>
                  <select
                    id="pref-prebuilt-voice"
                    value={preferences.prebuiltVoice || 'Charon'}
                    onChange={(e) =>
                      onUpdatePreferences({ prebuiltVoice: e.target.value as GeminiPrebuiltVoice })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="Charon">Charon — Masculine posée, grave &amp; calme (Recommandée)</option>
                    <option value="Orus">Orus — Masculine claire &amp; posée</option>
                    <option value="Fenrir">Fenrir — Masculine profonde &amp; autoritaire</option>
                    <option value="Puck">Puck — Masculine dynamique</option>
                    <option value="Kore">Kore — Féminine posée</option>
                    <option value="Zephyr">Zephyr — Neutre douce</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-300">
                    Accent &amp; Diction Phonétique
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdatePreferences({ accentMode: 'english' })}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        (preferences.accentMode || 'english') === 'english'
                          ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                          : 'border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold">Accent Anglais en Français</div>
                      <div className="text-[10px] text-slate-400">Style JARVIS / Gentleman britannique</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdatePreferences({ accentMode: 'native' })}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        preferences.accentMode === 'native'
                          ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                          : 'border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold">Français Natif Standard</div>
                      <div className="text-[10px] text-slate-400">Diction française classique</div>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Bibliothèque <span className="font-mono text-white">phoneticPronunciation</span> + <span className="font-mono text-white">num2words</span> active : énonce proprement chiffres, unités et mots irréguliers (<span className="font-mono text-white">OpenCode</span>, <span className="font-mono text-white">GitHub</span>, <span className="font-mono text-white">WebRTC</span>, <span className="font-mono text-white">oignon</span>, <span className="font-mono text-white">chaos</span>).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pref-voice-name" className="block text-xs font-medium text-slate-300">
                    Voix système de secours (Windows SAPI5 / Navigateur hors-ligne)
                  </label>
                  <select
                    id="pref-voice-name"
                    value={preferences.voiceName}
                    onChange={(e) => onUpdatePreferences({ voiceName: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="">Voix masculine automatique selon la langue</option>
                    {availableVoices.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="pref-voice-rate" className="text-slate-300">Cadence (Posée = 0.90x)</label>
                      <span className="font-mono text-cyan-300">{preferences.voiceRate.toFixed(2)}x</span>
                    </div>
                    <input
                      id="pref-voice-rate"
                      type="range"
                      min="0.70"
                      max="1.30"
                      step="0.05"
                      value={preferences.voiceRate}
                      onChange={(e) => onUpdatePreferences({ voiceRate: parseFloat(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="pref-voice-pitch" className="text-slate-300">Hauteur (Grave = 0.85)</label>
                      <span className="font-mono text-cyan-300">{preferences.voicePitch.toFixed(2)}</span>
                    </div>
                    <input
                      id="pref-voice-pitch"
                      type="range"
                      min="0.65"
                      max="1.25"
                      step="0.05"
                      value={preferences.voicePitch}
                      onChange={(e) => onUpdatePreferences({ voicePitch: parseFloat(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-white/10 pt-3">
                  <label className="flex items-center justify-between cursor-pointer text-xs">
                    <div>
                      <div className="font-medium text-white">Afficher la télémétrie matérielle sur le HUD</div>
                      <div className="text-[11px] text-slate-400">Masquer pour un HUD épuré (orbe seul) ou réafficher à tout moment</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.showTelemetry ?? true}
                      onChange={(e) => onUpdatePreferences({ showTelemetry: e.target.checked })}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer text-xs">
                    <div>
                      <div className="font-medium text-white">Écoute continue par mot-clé « Copernic »</div>
                      <div className="text-[11px] text-slate-400">Déclenche l&apos;assistant uniquement si le mot-clé est prononcé</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.wakeWordEnabled}
                      onChange={(e) => onUpdatePreferences({ wakeWordEnabled: e.target.checked })}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer text-xs">
                    <div>
                      <div className="font-medium text-white">Pont Télémétrie Windows Local (127.0.0.1:8765)</div>
                      <div className="text-[11px] text-slate-400">Lit CPU/GPU/WMI/Disques directement depuis votre backend Python Windows</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={localWindowsBridge}
                      onChange={(e) => onToggleLocalWindowsBridge(e.target.checked)}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer text-xs">
                    <div>
                      <div className="font-medium text-white">Lancer Copernic au démarrage de Windows</div>
                      <div className="text-[11px] text-slate-400">Registre HKCU\...\Run & app.setLoginItemSettings()</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={startupEnabled}
                      onChange={(e) => onToggleStartup(e.target.checked)}
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenOnboarding();
                    }}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#090c12] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-white/30 hover:text-white"
                  >
                    <ShieldCheck className="h-4 w-4 text-cyan-400" />
                    <span>
                      {onboardingCompleted
                        ? 'Revoir les permissions Windows (UAC, Micro, Caméra, Pare-feu)'
                        : 'Lancer l’assistant d’initialisation Windows (5 étapes)'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Base de données phonétique & diction */}
              <div className="lg:col-span-2 rounded-xl border border-white/10 bg-black p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-cyan-400" />
                    <div>
                      <h3 className="font-display text-sm font-semibold text-white">
                        Base de données phonétique &amp; diction ({phoneticEntries.length} mots / règles)
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Corrige automatiquement les mots irréguliers français/anglais (oignon, août, chaos, œufs, accueil), termes tech, acronymes, heures et versions.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Testeur / Aperçu phonétique */}
                <div className="rounded-lg border border-cyan-400/20 bg-[#090c12] p-3.5 space-y-2.5">
                  <div className="text-xs font-medium text-cyan-200">
                    Tester comment Copernic lit une phrase
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={phoneticPreviewInput}
                      onChange={(e) => setPhoneticPreviewInput(e.target.value)}
                      placeholder="Ex: Oignon, chaos, 14:30, OpenCode v2.1"
                      className="min-w-[220px] flex-1 rounded-lg border border-white/15 bg-black px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handlePreviewPhonetics()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                    >
                      <span>Convertir en phonétique</span>
                    </button>
                    {onSpeakPreview && (
                      <button
                        type="button"
                        onClick={() => {
                          handlePreviewPhonetics();
                          if (phoneticPreviewInput.trim()) onSpeakPreview(phoneticPreviewInput.trim());
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-slate-200"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Écouter</span>
                      </button>
                    )}
                  </div>
                  {phoneticPreviewOutput && (
                    <div className="rounded-md border border-white/10 bg-black px-3 py-2 text-xs text-cyan-200 font-mono">
                      Lecture vocale : {phoneticPreviewOutput}
                    </div>
                  )}
                </div>

                {/* Ajouter une règle personnalisée */}
                <form onSubmit={handleAddPhoneticEntry} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-3 space-y-1">
                    <label htmlFor="phonetic-word-input" className="block text-[11px] text-slate-400">
                      Mot écrit
                    </label>
                    <input
                      id="phonetic-word-input"
                      type="text"
                      value={phoneticWord}
                      onChange={(e) => setPhoneticWord(e.target.value)}
                      placeholder="Ex: Copernic, Abdoul, SaaS"
                      className="w-full rounded-lg border border-white/15 bg-[#090c12] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label htmlFor="phonetic-fr-input" className="block text-[11px] text-slate-400">
                      Comment le prononcer (FR)
                    </label>
                    <input
                      id="phonetic-fr-input"
                      type="text"
                      value={phoneticFr}
                      onChange={(e) => setPhoneticFr(e.target.value)}
                      placeholder="Ex: Ko-pèr-nik"
                      className="w-full rounded-lg border border-white/15 bg-[#090c12] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label htmlFor="phonetic-ipa-input" className="block text-[11px] text-slate-400">
                      API / IPA (optionnel)
                    </label>
                    <input
                      id="phonetic-ipa-input"
                      type="text"
                      value={phoneticIpa}
                      onChange={(e) => setPhoneticIpa(e.target.value)}
                      placeholder="Ex: /kɔ.pɛʁ.nik/"
                      className="w-full rounded-lg border border-white/15 bg-[#090c12] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={phoneticBusy || !phoneticWord.trim() || !phoneticFr.trim()}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-300 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Ajouter</span>
                    </button>
                  </div>
                </form>

                {phoneticFeedback && (
                  <div className="text-[11px] text-cyan-300">{phoneticFeedback}</div>
                )}

                {/* Recherche & Liste */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={phoneticSearch}
                      onChange={(e) => setPhoneticSearch(e.target.value)}
                      placeholder="Rechercher dans la base phonétique (ex: oignon, github, chaos, kubectl)..."
                      className="w-full rounded-lg border border-white/15 bg-[#090c12] py-1.5 pl-9 pr-3 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-lg border border-white/10 bg-[#07090e]">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 border-b border-white/10 bg-[#0b0f17] text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Mot</th>
                          <th className="px-3 py-2">API (IPA)</th>
                          <th className="px-3 py-2">Lecture FR</th>
                          <th className="px-3 py-2">Lecture EN</th>
                          <th className="px-3 py-2 text-right">Catégorie</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {phoneticEntries
                          .filter((entry) => {
                            const q = phoneticSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              entry.word.toLowerCase().includes(q) ||
                              entry.phoneticFr.toLowerCase().includes(q) ||
                              entry.phoneticEn.toLowerCase().includes(q) ||
                              entry.ipa.toLowerCase().includes(q) ||
                              entry.category.toLowerCase().includes(q)
                            );
                          })
                          .slice(0, 60)
                          .map((entry) => (
                            <tr key={entry.id} className="hover:bg-white/5">
                              <td className="px-3 py-1.5 font-medium text-white">{entry.word}</td>
                              <td className="px-3 py-1.5 font-mono text-[11px] text-slate-400">{entry.ipa || '—'}</td>
                              <td className="px-3 py-1.5 text-cyan-200">{entry.phoneticFr}</td>
                              <td className="px-3 py-1.5 text-slate-300">{entry.phoneticEn}</td>
                              <td className="px-3 py-1.5 text-right">
                                {entry.category === 'custom' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePhoneticEntry(entry.id)}
                                    className="inline-flex items-center gap-1 rounded border border-red-400/30 px-1.5 py-0.5 text-[10px] text-red-300 hover:bg-red-500/20"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>Suppr</span>
                                  </button>
                                ) : (
                                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">
                                    {entry.category}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MULTI-API & OPENCODE */}
          {activeTab === 'providers' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {Object.values(MULTI_API_PROVIDERS).map((prov) => {
                  const isActive = activeProvider === prov.id;
                  const warning = providerWarnings[prov.id];
                  const masked = providerMasked[prov.id];
                  return (
                    <div
                      key={prov.id}
                      className={`rounded-xl border bg-black p-4 space-y-3 ${
                        isActive ? 'border-cyan-400/60' : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-display text-sm font-semibold text-white">{prov.label}</h4>
                            {isActive && (
                              <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 text-[10px] font-medium text-cyan-200">
                                Actif
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-slate-400">
                            {prov.envKey}
                            {masked ? ` (${masked})` : ''}
                          </span>
                        </div>
                        <span
                          className={`text-xs ${
                            warning
                              ? 'text-amber-300'
                              : providerStatus[prov.id]
                                ? 'text-cyan-300'
                                : 'text-slate-400'
                          }`}
                        >
                          {providerStatus[prov.id] ? 'Configurée' : 'Non configurée'}
                        </span>
                      </div>

                      {warning && (
                        <div className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                          {warning}
                        </div>
                      )}

                      <input
                        type="password"
                        value={keys[prov.envKey] || ''}
                        onChange={(e) => setKeys((prev) => ({ ...prev, [prov.envKey]: e.target.value }))}
                        placeholder={masked ? `Clé active (${masked}) — coller pour remplacer...` : `Coller ${prov.envKey}...`}
                        aria-label={`Clé API ${prov.label}`}
                        className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />

                      {prov.id === 'opencode' && (
                        <input
                          type="text"
                          value={opencodeUrl}
                          onChange={(e) => setOpencodeUrl(e.target.value)}
                          aria-label="Endpoint OpenCode Zen"
                          className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 font-mono text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
                        />
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => testProvider(prov.id)}
                            className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                          >
                            Tester la connexion
                          </button>
                          {onSelectProvider && !isActive && (
                            <button
                              type="button"
                              onClick={() => onSelectProvider(prov.id)}
                              className="rounded-lg border border-cyan-400/40 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-400/15"
                            >
                              Activer
                            </button>
                          )}
                        </div>
                        {testResults[prov.id] && (
                          <span className="text-[11px] text-cyan-300 truncate max-w-[200px]">{testResults[prov.id]}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
                <span className="text-xs text-cyan-300">{testResults._saved || ''}</span>
                <button
                  type="button"
                  onClick={saveKeys}
                  className="rounded-lg bg-white px-5 py-2.5 text-xs font-semibold text-black hover:bg-slate-200"
                >
                  Enregistrer les clés API
                </button>
              </div>

              <div className="rounded-xl border border-cyan-400/30 bg-black p-4 space-y-3">
                <h4 className="font-display text-sm font-semibold text-white">
                  Pont CLI Local OpenCode (<span className="font-mono text-cyan-300">opencode run</span>)
                </h4>
                <p className="text-xs text-slate-400">
                  Délègue des tâches complexes de développement au CLI local OpenCode et diffuse les logs dans le HUD.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={opencodeTask}
                    onChange={(e) => setOpencodeTask(e.target.value)}
                    placeholder="Ex: Auditer le module WebRTC et générer les tests..."
                    className="flex-1 rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!opencodeTask.trim()) return;
                      onRunPrompt(`/opencode ${opencodeTask.trim()}`);
                      setOpencodeTask('');
                      onClose();
                    }}
                    className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-black hover:bg-cyan-300"
                  >
                    Exécuter via OpenCode
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MCP, PLUGINS, SKILLS & SERVICES */}
          {activeTab === 'extensions' && (
            <div className="space-y-6">
              {/* MCP Servers */}
              <section className="rounded-xl border border-white/10 bg-black p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                      <Plug className="h-4 w-4 text-cyan-400" />
                      Serveurs MCP (Model Context Protocol)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Connectez des serveurs MCP (stdio, SSE ou HTTP) pour exposer vos outils locaux et distants à Copernic.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={newMcpName}
                    onChange={(e) => setNewMcpName(e.target.value)}
                    placeholder="Nom (ex: Postgres MCP)"
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <select
                    value={newMcpTransport}
                    onChange={(e) => setNewMcpTransport(e.target.value as 'stdio' | 'sse' | 'http')}
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="stdio">stdio (commande locale)</option>
                    <option value="sse">SSE (URL flux)</option>
                    <option value="http">HTTP Streamable</option>
                  </select>
                  <input
                    type="text"
                    value={newMcpEndpoint}
                    onChange={(e) => setNewMcpEndpoint(e.target.value)}
                    placeholder="Commande ou URL MCP..."
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newMcpName.trim() || !newMcpEndpoint.trim()) return;
                      const created: McpServerConfig = {
                        id: `mcp-${Date.now()}`,
                        name: newMcpName.trim(),
                        transport: newMcpTransport,
                        endpoint: newMcpEndpoint.trim(),
                        enabled: true,
                        status: 'idle',
                      };
                      onSaveExtensions({ ...extensions, mcpServers: [...extensions.mcpServers, created] });
                      setNewMcpName('');
                      setNewMcpEndpoint('');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter MCP</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {extensions.mcpServers.map((mcp) => (
                    <div
                      key={mcp.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#090c12] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-medium text-white">
                          <span>{mcp.name}</span>
                          <span className="font-mono text-[10px] text-cyan-300 uppercase">{mcp.transport}</span>
                          {mcpTestMsg[mcp.id] && (
                            <span className="text-[11px] text-slate-300">· {mcpTestMsg[mcp.id]}</span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 truncate">{mcp.endpoint}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => testMcpServer(mcp)}
                          className="rounded border border-white/15 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10"
                        >
                          Tester
                        </button>
                        <input
                          type="checkbox"
                          checked={mcp.enabled}
                          aria-label={`Activer ${mcp.name}`}
                          onChange={(e) => {
                            const updated = extensions.mcpServers.map((m) =>
                              m.id === mcp.id ? { ...m, enabled: e.target.checked } : m,
                            );
                            onSaveExtensions({ ...extensions, mcpServers: updated });
                          }}
                          className="h-4 w-4 accent-cyan-400"
                        />
                        <button
                          type="button"
                          aria-label={`Supprimer ${mcp.name}`}
                          onClick={() =>
                            onSaveExtensions({
                              ...extensions,
                              mcpServers: extensions.mcpServers.filter((m) => m.id !== mcp.id),
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Plugins & Services */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-white/10 bg-black p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-cyan-400" />
                    Plugins Natifs Windows & Matériel
                  </h3>
                  <div className="space-y-2">
                    {extensions.plugins.map((plug) => (
                      <label
                        key={plug.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#090c12] px-3.5 py-2.5 cursor-pointer text-xs"
                      >
                        <div>
                          <div className="font-medium text-white">
                            {plug.name} <span className="text-[10px] text-slate-500">· {plug.category}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">{plug.description}</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={plug.enabled}
                          onChange={(e) => {
                            const updated = extensions.plugins.map((p) =>
                              p.id === plug.id ? { ...p, enabled: e.target.checked } : p,
                            );
                            onSaveExtensions({ ...extensions, plugins: updated });
                          }}
                          className="h-4 w-4 accent-cyan-400"
                        />
                      </label>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-white/10 bg-black p-5 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                    <Radio className="h-4 w-4 text-cyan-400" />
                    Services Externes & Webhooks
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSvcName}
                      onChange={(e) => setNewSvcName(e.target.value)}
                      placeholder="Service (ex: Notion, Slack)"
                      className="w-40 rounded-lg border border-white/15 bg-[#090c12] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newSvcEndpoint}
                      onChange={(e) => setNewSvcEndpoint(e.target.value)}
                      placeholder="Endpoint URL..."
                      className="flex-1 rounded-lg border border-white/15 bg-[#090c12] px-2.5 py-1.5 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSvcName.trim() || !newSvcEndpoint.trim()) return;
                        const created: ExternalServiceConfig = {
                          id: `svc-${Date.now()}`,
                          name: newSvcName.trim(),
                          endpoint: newSvcEndpoint.trim(),
                          tokenConfigured: true,
                          enabled: true,
                        };
                        onSaveExtensions({ ...extensions, services: [...extensions.services, created] });
                        setNewSvcName('');
                        setNewSvcEndpoint('');
                      }}
                      className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-slate-200"
                    >
                      Ajouter
                    </button>
                  </div>
                  <div className="space-y-2">
                    {extensions.services.map((svc) => (
                      <div
                        key={svc.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#090c12] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-white">{svc.name}</div>
                          <div className="font-mono text-[11px] text-slate-400 truncate">{svc.endpoint}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="checkbox"
                            checked={svc.enabled}
                            aria-label={`Activer ${svc.name}`}
                            onChange={(e) => {
                              const updated = extensions.services.map((s) =>
                                s.id === svc.id ? { ...s, enabled: e.target.checked } : s,
                              );
                              onSaveExtensions({ ...extensions, services: updated });
                            }}
                            className="h-4 w-4 accent-cyan-400"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onSaveExtensions({
                                ...extensions,
                                services: extensions.services.filter((s) => s.id !== svc.id),
                              })
                            }
                            className="rounded p-1 text-slate-400 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Skills */}
              <section className="rounded-xl border border-white/10 bg-black p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-cyan-400" />
                      Skills & Procédures Personnalisées
                    </h3>
                    <p className="text-xs text-slate-400">
                      Injectez des compétences réutilisables (manuelles ou importées en `.md`) dans le contexte de Copernic.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importer un Skill (.md / .txt)</span>
                    <input type="file" accept=".md,.txt" multiple onChange={handleImportSkillFile} className="sr-only" />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    placeholder="Nom du skill"
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newSkillTrigger}
                    onChange={(e) => setNewSkillTrigger(e.target.value)}
                    placeholder="Déclencheur (ex: audit, matin)"
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newSkillInstr}
                    onChange={(e) => setNewSkillInstr(e.target.value)}
                    placeholder="Instructions précises..."
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSkillName.trim() || !newSkillInstr.trim()) return;
                      const created: CopernicSkill = {
                        id: `skill-${Date.now()}`,
                        name: newSkillName.trim(),
                        description: newSkillTrigger.trim() || 'Skill personnalisé',
                        trigger: newSkillTrigger.trim() || 'auto',
                        instructions: newSkillInstr.trim(),
                        enabled: true,
                      };
                      onSaveExtensions({ ...extensions, skills: [created, ...extensions.skills] });
                      setNewSkillName('');
                      setNewSkillTrigger('');
                      setNewSkillInstr('');
                    }}
                    className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-slate-200"
                  >
                    Ajouter le skill
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {extensions.skills.map((skill) => (
                    <div
                      key={skill.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-white/10 bg-[#090c12] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-white">
                          {skill.name} <span className="font-mono text-[10px] text-cyan-300">#{skill.trigger}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300 line-clamp-2">{skill.instructions}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="checkbox"
                          checked={skill.enabled}
                          aria-label={`Activer skill ${skill.name}`}
                          onChange={(e) => {
                            const updated = extensions.skills.map((s) =>
                              s.id === skill.id ? { ...s, enabled: e.target.checked } : s,
                            );
                            onSaveExtensions({ ...extensions, skills: updated });
                          }}
                          className="h-4 w-4 accent-cyan-400"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onSaveExtensions({
                              ...extensions,
                              skills: extensions.skills.filter((s) => s.id !== skill.id),
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB: AUTOMATIONS */}
          {activeTab === 'automations' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-white/10 bg-black p-5 space-y-4">
                <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                  <Radio className="h-4 w-4 text-cyan-400" />
                  Automations & Routines Système
                </h3>
                <p className="text-xs text-slate-400">
                  Définissez des règles automatiques (seuils système, planifications ou déclencheurs) exécutées par le service de fond de Copernic.
                </p>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3 pt-2">
                  <input
                    type="text"
                    value={newAutoName}
                    onChange={(e) => setNewAutoName(e.target.value)}
                    placeholder="Nom de l'automatisation..."
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <select
                    value={newAutoTriggerType}
                    onChange={(e) => setNewAutoTriggerType(e.target.value as 'cpu_threshold' | 'schedule' | 'manual')}
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="cpu_threshold">Seuil CPU (%)</option>
                    <option value="schedule">Planification (Intervalle / Heure)</option>
                    <option value="manual">Commande Vocale / Manuel</option>
                  </select>
                  <input
                    type="text"
                    value={newAutoTriggerValue}
                    onChange={(e) => setNewAutoTriggerValue(e.target.value)}
                    placeholder="Valeur (ex: 85 ou 30m)..."
                    className="rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="flex gap-3">
                  <select
                    value={newAutoActionType}
                    onChange={(e) => setNewAutoActionType(e.target.value as 'notify' | 'command' | 'log')}
                    className="w-1/3 rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="notify">Notification & Journal</option>
                    <option value="command">Exécuter script PowerShell</option>
                    <option value="log">Enregistrer log système</option>
                  </select>
                  <input
                    type="text"
                    value={newAutoActionPayload}
                    onChange={(e) => setNewAutoActionPayload(e.target.value)}
                    placeholder="Action / Payload (ex: Get-Process ou message)..."
                    className="flex-1 rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAutoName.trim()) return;
                      const next = [
                        {
                          id: `auto-${Date.now()}`,
                          name: newAutoName.trim(),
                          triggerType: newAutoTriggerType,
                          triggerValue: newAutoTriggerValue.trim() || '85',
                          actionType: newAutoActionType,
                          actionPayload: newAutoActionPayload.trim() || 'Action exécutée',
                          enabled: true,
                        },
                        ...(extensions.automations || []),
                      ];
                      onSaveExtensions({ ...extensions, automations: next });
                      setNewAutoName('');
                      setNewAutoActionPayload('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-black hover:bg-cyan-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter</span>
                  </button>
                </div>
              </section>

              <section className="space-y-3">
                <h4 className="font-display text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Automations configurées ({(extensions.automations || []).length})
                </h4>
                {(extensions.automations || []).map((auto) => (
                  <div
                    key={auto.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black p-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white">{auto.name}</span>
                        <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-cyan-300 font-mono">
                          {auto.triggerType} : {auto.triggerValue}
                        </span>
                      </div>
                      <div className="text-slate-400 font-mono text-[11px]">
                        Action ({auto.actionType}) : {auto.actionPayload}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = (extensions.automations || []).map((a) =>
                            a.id === auto.id ? { ...a, enabled: !a.enabled } : a,
                          );
                          onSaveExtensions({ ...extensions, automations: next });
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                          auto.enabled ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'bg-white/10 text-slate-400'
                        }`}
                      >
                        {auto.enabled ? 'Actif' : 'Inactif'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (extensions.automations || []).filter((a) => a.id !== auto.id);
                          onSaveExtensions({ ...extensions, automations: next });
                        }}
                        className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            </div>
          )}

          {/* TAB 4: MEMORY & PREVIOUS AI CONVERSATIONS */}
          {activeTab === 'memory' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-black p-5">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Importer vos discussions avec d&apos;autres IA (ChatGPT, Claude, Gemini)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Copernic extrait les préférences, projets et habitudes depuis vos exports `.json`, `.md` ou `.txt` pour mieux vous connaître dès la première requête.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onClearConversationHistory && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onClearConversationHistory();
                        setMemoryFeedback('Mémoire des échanges récents effacée.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs text-slate-200 hover:bg-white/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Effacer la mémoire récente</span>
                    </button>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-slate-200">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importer un export (.json / .md / .txt)</span>
                    <input
                      type="file"
                      accept=".json,.md,.txt"
                      multiple
                      onChange={handleImportMemoryFiles}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {memoryFeedback && (
                <div className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 text-xs text-cyan-200">
                  {memoryFeedback}
                </div>
              )}

              <div className="rounded-xl border border-white/10 bg-black p-5 space-y-3">
                <h4 className="text-xs font-semibold text-slate-200">
                  Ou coller un extrait de discussion / profil personnel
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={memorySourceName}
                    onChange={(e) => setMemorySourceName(e.target.value)}
                    placeholder="Source (ex: ChatGPT-2025.json)"
                    className="w-56 rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!memoryRawText.trim()) return;
                      await onImportMemory(memorySourceName.trim() || 'notes.txt', memoryRawText);
                      setMemoryRawText('');
                      setMemoryFeedback('Mémoire ajoutée au contexte persistant de Copernic.');
                    }}
                    className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-black hover:bg-cyan-300"
                  >
                    Assimiler dans la mémoire
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={memoryRawText}
                  onChange={(e) => setMemoryRawText(e.target.value)}
                  placeholder="Collez ici une conversation passée ou vos préférences techniques..."
                  className="w-full rounded-lg border border-white/15 bg-[#090c12] p-3 text-xs text-white placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="space-y-3">
                <div className="text-xs font-medium text-slate-300">
                  Profils mémorisés ({memories.length})
                </div>
                {memories.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-black p-5 text-xs text-slate-500">
                    Aucune discussion importée pour l&apos;instant. Importez un fichier ou collez un extrait ci-dessus.
                  </div>
                ) : (
                  memories.map((mem) => (
                    <div
                      key={mem.id}
                      className="flex items-start justify-between gap-4 rounded-xl border border-white/10 bg-black p-4 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-cyan-300">{mem.sourceName}</span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {mem.messageCount} entrées · {new Date(mem.importedAt).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                        <p className="text-slate-300 leading-relaxed">{mem.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(mem.id)}
                        aria-label={`Supprimer ${mem.sourceName}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 5: AGENTS MODULAIRES */}
          {activeTab === 'agents' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-black p-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Dossier surveillé <span className="font-mono text-cyan-300">/agents</span> ({agents.length} agents)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Importez vos propres fichiers `.md` (YAML) ou `.json` depuis votre PC. Copernic affiche l&apos;agent actif dans le HUD.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {lockedAgentId && (
                    <button
                      type="button"
                      onClick={() => onLockAgent(null)}
                      className="rounded-lg border border-white/20 px-3 py-2 text-xs text-slate-200 hover:bg-white/10"
                    >
                      Revenir au routage auto
                    </button>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-slate-200">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importer mes agents (.md / .json)</span>
                    <input
                      type="file"
                      accept=".md,.json"
                      multiple
                      onChange={handleImportAgentFiles}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {importFeedback && (
                <div className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 text-xs text-cyan-200">
                  {importFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {agents.map((agent) => {
                  const isLocked = lockedAgentId === agent.id;
                  return (
                    <div
                      key={agent.id}
                      className={`rounded-xl border p-4 space-y-2.5 bg-black ${
                        isLocked ? 'border-cyan-400' : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-sm font-semibold text-white">{agent.name}</div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {agent.filename} · {agent.provider} · {agent.model}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onLockAgent(isLocked ? null : agent.id)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                              isLocked
                                ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                                : 'border-white/15 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            <Lock className="h-3 w-3" />
                            <span>{isLocked ? 'Verrouillé' : 'Verrouiller'}</span>
                          </button>
                          {agent.id !== 'orchestrator-core' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteAgent(agent.id)}
                              aria-label={`Supprimer ${agent.name}`}
                              className="rounded-md border border-white/15 p-1 text-slate-400 hover:border-red-400/50 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-300">{agent.description}</p>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Outils : {agent.tools.join(' · ') || 'Aucun'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 6: TELEPHONE & COMPAGNON ANDROID (QR + BIDIRECTIONAL CALLS) */}
          {activeTab === 'android' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-5 mx-auto w-full max-w-[340px] rounded-[28px] border-2 border-white/20 bg-black p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                  <span className="font-display font-bold tracking-widest">COPERNIC MOBILE</span>
                  <span className="font-mono text-[11px] text-cyan-300">
                    {mobileTransport === 'wifi'
                      ? 'WI-FI WEBRTC'
                      : mobileTransport === 'bluetooth'
                        ? 'BT RFCOMM'
                        : 'HORS LIGNE'}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(['call', 'telemetry', 'webcam', 'screen'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMobileViewMode(m)}
                      className={`rounded-md py-1.5 text-[10px] font-medium uppercase ${
                        mobileViewMode === m ? 'bg-white text-black' : 'bg-[#0b0f17] text-slate-300'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {mobileViewMode === 'call' && (
                  <div className="flex flex-col items-center py-5 space-y-3.5 text-center">
                    <div className="flex h-24 w-24 items-center justify-center rounded-full border border-cyan-400/40 bg-[#05080f]">
                      <Radio className={`h-9 w-9 ${callState !== 'idle' ? 'text-cyan-300' : 'text-white/70'}`} />
                    </div>
                    <p className="text-xs text-slate-300">
                      {callState === 'active'
                        ? `Appel actif via ${mobileTransport === 'bluetooth' ? 'Bluetooth RFCOMM' : 'Wi-Fi WebRTC'}.`
                        : callState === 'ringing_outgoing'
                          ? 'Sonnerie sur votre téléphone Android...'
                          : callState === 'ringing_incoming'
                            ? 'Votre téléphone appelle Copernic PC...'
                            : 'Appels bidirectionnels PC ↔ Android via Wi-Fi ou Bluetooth.'}
                    </p>
                    <div className="flex flex-col w-full gap-2">
                      {callState === 'idle' ? (
                        <>
                          <button
                            type="button"
                            onClick={onInitiatePcToPhoneCall}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-slate-200"
                          >
                            <PhoneCall className="h-4 w-4" />
                            <span>Appeler mon téléphone (PC → Mobile)</span>
                          </button>
                          <button
                            type="button"
                            onClick={onSimulateIncomingPhoneCall}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-xs font-medium text-white hover:bg-white/10"
                          >
                            <PhoneIncoming className="h-4 w-4 text-cyan-300" />
                            <span>Appeler Copernic (Mobile → PC)</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={onEndCall}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-400"
                        >
                          <PhoneOff className="h-4 w-4" />
                          <span>Raccrocher l&apos;appel</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {mobileViewMode === 'telemetry' && (
                  <div className="space-y-2 rounded-xl border border-white/10 bg-[#07090e] p-3 font-mono text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">CPU</span>
                      <span>{telemetry?.cpu.percent ?? '--'}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">RAM</span>
                      <span>
                        {telemetry?.ram.used_gb ?? '--'} / {telemetry?.ram.total_gb ?? '--'} Go
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">GPU</span>
                      <span>{telemetry?.gpu.load_percent ?? '--'}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Temp CPU</span>
                      <span>{telemetry?.cpu.temp_c ?? '--'} °C</span>
                    </div>
                  </div>
                )}

                {mobileViewMode === 'webcam' && (
                  <div className="space-y-3 rounded-xl border border-white/10 bg-[#07090e] p-3 text-center">
                    <Camera className="mx-auto h-10 w-10 text-cyan-400" />
                    <p className="text-xs text-slate-300">
                      Flux WebRTC <span className="font-mono">WebcamVideoTrack</span> (24 FPS) prêt.
                    </p>
                    <button
                      type="button"
                      onClick={() => onRunPrompt('Prends une photo avec la webcam du PC')}
                      className="w-full rounded-lg bg-white py-2 text-xs font-semibold text-black"
                    >
                      Capturer photo webcam
                    </button>
                  </div>
                )}

                {mobileViewMode === 'screen' && (
                  <div className="space-y-3 rounded-xl border border-white/10 bg-[#07090e] p-3 text-center">
                    <Monitor className="mx-auto h-10 w-10 text-cyan-400" />
                    <p className="text-xs text-slate-300">
                      Enregistreur Desktop Duplication (<span className="font-mono">ffmpeg mp4</span>)
                    </p>
                    <button
                      type="button"
                      onClick={() => setRecordingScreen((v) => !v)}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold ${
                        recordingScreen ? 'bg-red-500 text-white' : 'bg-white text-black'
                      }`}
                    >
                      <Video className="h-4 w-4" />
                      <span>{recordingScreen ? 'Arrêter enregistrement MP4' : 'Enregistrer l’écran PC'}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl border border-white/10 bg-black p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-base font-semibold text-white">
                      Appairage QR & Appels Wi-Fi / Bluetooth
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenQrModal();
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-slate-200"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>Connecter mon téléphone (QR Code)</span>
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">
                    Copernic peut vous appeler sur votre téléphone (alertes système, rappels, compte-rendu) et vous pouvez appeler Copernic depuis l&apos;application Android via <span className="font-mono text-cyan-300">Wi-Fi WebRTC</span> ou via le serveur <span className="font-mono text-violet-300">Bluetooth RFCOMM</span> (canal 4) lorsque vous êtes hors Wi-Fi.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeMobileTransport('wifi')}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
                        mobileTransport === 'wifi'
                          ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                          : 'border-white/15 text-slate-300'
                      }`}
                    >
                      <Wifi className="h-4 w-4" />
                      <span>Canal Wi-Fi WebRTC</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeMobileTransport('bluetooth')}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
                        mobileTransport === 'bluetooth'
                          ? 'border-violet-400 bg-violet-400/15 text-violet-200'
                          : 'border-white/15 text-slate-300'
                      }`}
                    >
                      <Bluetooth className="h-4 w-4" />
                      <span>Canal Bluetooth RFCOMM</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
