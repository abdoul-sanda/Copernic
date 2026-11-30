import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Bot,
  Camera,
  Check,
  Code2,
  Copy,
  FolderGit2,
  KeyRound,
  Lock,
  Monitor,
  Phone,
  PhoneOff,
  Radio,
  Smartphone,
  Upload,
  Video,
  Wifi,
  X,
} from 'lucide-react';
import {
  CopernicAgent,
  MULTI_API_PROVIDERS,
  OrbState,
  ProviderId,
} from '../utils/copernicEngine';
import { TelemetryData } from './HudWidgets';
import { DesignSystemAndUml } from './DesignSystemAndUml';

export type ControlCenterTab = 'providers' | 'agents' | 'android' | 'design' | 'repo';

interface MonorepoFile {
  path: string;
  category: string;
  size: number;
  content: string;
}

interface ControlCenterModalProps {
  isOpen: boolean;
  activeTab: ControlCenterTab;
  onChangeTab: (tab: ControlCenterTab) => void;
  onClose: () => void;
  agents: CopernicAgent[];
  lockedAgentId: string | null;
  onLockAgent: (id: string | null) => void;
  onAgentsUpdated: (agents: CopernicAgent[]) => void;
  telemetry: TelemetryData | null;
  mobileTransport: 'wifi' | 'bluetooth' | 'disconnected';
  onChangeMobileTransport: (mode: 'wifi' | 'bluetooth' | 'disconnected') => void;
  callActive: boolean;
  onToggleCall: () => void;
  onOrbStateChange: (state: OrbState) => void;
  startupEnabled: boolean;
  onToggleStartup: (enabled: boolean) => void;
  onRunPrompt: (prompt: string) => void;
}

export const ControlCenterModal: React.FC<ControlCenterModalProps> = ({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  agents,
  lockedAgentId,
  onLockAgent,
  onAgentsUpdated,
  telemetry,
  mobileTransport,
  onChangeMobileTransport,
  callActive,
  onToggleCall,
  startupEnabled,
  onToggleStartup,
  onRunPrompt,
}) => {
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [providerStatus, setProviderStatus] = useState<Record<string, boolean>>({});
  const [testResults, setTestResults] = useState<Record<string, string>>({});
  const [opencodeUrl, setOpencodeUrl] = useState(MULTI_API_PROVIDERS.opencode.baseUrl);
  const [opencodeTask, setOpencodeTask] = useState('');
  const [recordingScreen, setRecordingScreen] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<'call' | 'webcam' | 'screen' | 'telemetry'>('call');
  const [repoFiles, setRepoFiles] = useState<MonorepoFile[]>([]);
  const [selectedRepoFile, setSelectedRepoFile] = useState<MonorepoFile | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/providers')
      .then((r) => r.json())
      .then((data) => {
        const map: Record<string, boolean> = {};
        for (const p of data.providers || []) {
          map[p.id] = Boolean(p.configured);
        }
        setProviderStatus(map);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'repo' || repoFiles.length > 0) return;
    fetch('/api/monorepo/files')
      .then((r) => r.json())
      .then((data) => {
        const list = (data.files || []) as MonorepoFile[];
        setRepoFiles(list);
        if (list.length > 0) setSelectedRepoFile(list[0]);
      })
      .catch(() => {});
  }, [isOpen, activeTab, repoFiles.length]);

  if (!isOpen) return null;

  const saveKeys = async () => {
    const res = await fetch('/api/providers/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys }),
    });
    const data = await res.json();
    const map: Record<string, boolean> = {};
    for (const p of data.providers || []) map[p.id] = Boolean(p.configured);
    setProviderStatus(map);
    setTestResults((prev) => ({ ...prev, _saved: 'Clés enregistrées dans la session chiffrée.' }));
  };

  const testProvider = async (prov: ProviderId) => {
    const cfg = MULTI_API_PROVIDERS[prov];
    setTestResults((prev) => ({ ...prev, [prov]: 'Test en cours...' }));
    const res = await fetch('/api/providers/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: prov,
        apiKey: keys[cfg.envKey],
        baseUrl: prov === 'opencode' ? opencodeUrl : undefined,
      }),
    });
    const data = await res.json();
    setTestResults((prev) => ({
      ...prev,
      [prov]: data.ok ? `Connecté (${data.reply || 'HTTP 200'})` : `Échec: ${data.error || data.status}`,
    }));
  };

  const handleImportAgentFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    const res = await fetch('/api/agents/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, content }),
    });
    const data = await res.json();
    if (res.ok && data.agents) {
      onAgentsUpdated(data.agents);
      setImportFeedback(`Agent "${data.agent?.name || file.name}" importé dans /agents.`);
    } else {
      setImportFeedback(data.error || 'Erreur lors de l’import.');
    }
    e.target.value = '';
  };

  const copyRepoFile = async () => {
    if (!selectedRepoFile) return;
    await navigator.clipboard.writeText(selectedRepoFile.content);
    setCopiedPath(selectedRepoFile.path);
    window.setTimeout(() => setCopiedPath(null), 1600);
  };

  const tabs: Array<{ id: ControlCenterTab; label: string; icon: React.ReactNode }> = [
    { id: 'providers', label: 'Routeur Multi-API & OpenCode', icon: <KeyRound className="h-3.5 w-3.5" /> },
    { id: 'agents', label: 'Agents (.md / .json)', icon: <Bot className="h-3.5 w-3.5" /> },
    { id: 'android', label: 'Compagnon Android', icon: <Smartphone className="h-3.5 w-3.5" /> },
    { id: 'design', label: 'Design System & UML', icon: <Code2 className="h-3.5 w-3.5" /> },
    { id: 'repo', label: 'Dépôt copernic-ai', icon: <FolderGit2 className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Centre de contrôle Copernic"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-3 sm:p-6"
    >
      <div className="flex h-[min(88vh,860px)] w-full max-w-6xl flex-col rounded-2xl border border-white/15 bg-[#07090e] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Centre de Contrôle & Architecture Copernic
            </h2>
            <p className="text-xs text-slate-400">
              Routeur Multi-API, OpenCode CLI, Agents /agents, Compagnon Android, Design System & Dépôt GitHub
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le centre de contrôle"
            className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <nav className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-black/60 px-6 py-2.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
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
          {/* TAB 1: MULTI-API & OPENCODE */}
          {activeTab === 'providers' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-black p-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Démarrage automatique sous Windows
                  </h3>
                  <p className="text-xs text-slate-400">
                    Active le lancement de Copernic au démarrage de la session (HKCU\...\Run / Electron LoginItem).
                  </p>
                </div>
                <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={startupEnabled}
                    onChange={(e) => onToggleStartup(e.target.checked)}
                    className="h-4 w-4 accent-sky-400"
                  />
                  <span>{startupEnabled ? 'Activé au démarrage' : 'Désactivé'}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {Object.values(MULTI_API_PROVIDERS).map((prov) => (
                  <div
                    key={prov.id}
                    className="rounded-xl border border-white/10 bg-black p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-display text-sm font-semibold text-white">{prov.label}</h4>
                        <span className="font-mono text-[11px] text-slate-400">{prov.envKey}</span>
                      </div>
                      <span className="text-xs text-slate-300">
                        {providerStatus[prov.id] ? 'Configurée' : 'Non configurée'}
                      </span>
                    </div>

                    <input
                      type="password"
                      value={keys[prov.envKey] || ''}
                      onChange={(e) => setKeys((prev) => ({ ...prev, [prov.envKey]: e.target.value }))}
                      placeholder={`Coller ${prov.envKey}...`}
                      aria-label={`Clé API ${prov.label}`}
                      className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                    />

                    {prov.id === 'opencode' && (
                      <input
                        type="text"
                        value={opencodeUrl}
                        onChange={(e) => setOpencodeUrl(e.target.value)}
                        aria-label="Endpoint OpenCode Zen"
                        className="w-full rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 font-mono text-xs text-sky-200 focus:border-sky-400 focus:outline-none"
                      />
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => testProvider(prov.id)}
                        className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                      >
                        Tester la connexion
                      </button>
                      {testResults[prov.id] && (
                        <span className="text-[11px] text-sky-300 truncate">{testResults[prov.id]}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
                <span className="text-xs text-sky-300">{testResults._saved || ''}</span>
                <button
                  type="button"
                  onClick={saveKeys}
                  className="rounded-lg bg-white px-5 py-2.5 text-xs font-semibold text-black hover:bg-slate-200"
                >
                  Enregistrer les clés API
                </button>
              </div>

              {/* OpenCode CLI Bridge */}
              <div className="rounded-xl border border-sky-400/30 bg-black p-4 space-y-3">
                <h4 className="font-display text-sm font-semibold text-white">
                  Pont CLI Local OpenCode (<span className="font-mono text-sky-300">opencode run</span>)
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
                    className="flex-1 rounded-lg border border-white/15 bg-[#090c12] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!opencodeTask.trim()) return;
                      onRunPrompt(`/opencode ${opencodeTask.trim()}`);
                      setOpencodeTask('');
                      onClose();
                    }}
                    className="rounded-lg bg-sky-400 px-4 py-2 text-xs font-semibold text-black hover:bg-sky-300"
                  >
                    Exécuter via OpenCode
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AGENTS MODULAIRES */}
          {activeTab === 'agents' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-black p-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Dossier surveillé <span className="font-mono text-sky-300">/agents</span> ({agents.length} agents)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Copernic orchestre et route automatiquement vers l&apos;agent .md (YAML) ou .json le plus adapté.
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
                    <span>Importer un agent (.md / .json)</span>
                    <input
                      type="file"
                      accept=".md,.json"
                      onChange={handleImportAgentFile}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {importFeedback && (
                <div className="rounded-lg border border-sky-400/40 bg-sky-400/10 px-4 py-2.5 text-xs text-sky-200">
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
                        isLocked ? 'border-sky-400' : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-sm font-semibold text-white">{agent.name}</div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {agent.filename} · {agent.provider} · {agent.model}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLockAgent(isLocked ? null : agent.id)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                            isLocked
                              ? 'border-sky-400 bg-sky-400/15 text-sky-200'
                              : 'border-white/15 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <Lock className="h-3 w-3" />
                          <span>{isLocked ? 'Verrouillé' : 'Verrouiller'}</span>
                        </button>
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

          {/* TAB 3: COMPAGNON ANDROID */}
          {activeTab === 'android' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Mobile Phone Frame */}
              <div className="lg:col-span-5 mx-auto w-full max-w-[340px] rounded-[28px] border-2 border-white/20 bg-black p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                  <span className="font-display font-bold tracking-widest">COPERNIC MOBILE</span>
                  <span className="font-mono text-[11px] text-sky-300">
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
                  <div className="flex flex-col items-center py-6 space-y-4 text-center">
                    <div className="flex h-28 w-28 items-center justify-center rounded-full border border-sky-400/40 bg-[#05080f]">
                      <Radio className={`h-10 w-10 ${callActive ? 'text-sky-300' : 'text-white/70'}`} />
                    </div>
                    <p className="text-xs text-slate-300">
                      {callActive
                        ? 'Flux audio bidirectionnel actif : votre voix mobile pilote le PC en direct.'
                        : 'Lancez un appel vocal direct vers Copernic Windows.'}
                    </p>
                    <button
                      type="button"
                      onClick={onToggleCall}
                      className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold ${
                        callActive ? 'bg-red-500 text-white' : 'bg-white text-black'
                      }`}
                    >
                      {callActive ? <PhoneOff className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                      <span>{callActive ? 'Raccrocher' : 'Appeler Copernic'}</span>
                    </button>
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
                    <Camera className="mx-auto h-10 w-10 text-sky-400" />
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
                    <Monitor className="mx-auto h-10 w-10 text-sky-400" />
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

              {/* Dual Protocol Switcher & Explanation */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl border border-white/10 bg-black p-5 space-y-4">
                  <h3 className="font-display text-base font-semibold text-white">
                    Double Protocole Wi-Fi WebRTC & Bluetooth RFCOMM
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    L&apos;application Android native (<span className="font-mono text-sky-300">/android-app/App.tsx</span>) maintient une liaison Wi-Fi haute vitesse pour la vidéo webcam/écran WebRTC et les appels vocaux, et bascule automatiquement sur le serveur Python Bluetooth RFCOMM si le réseau Wi-Fi est indisponible.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeMobileTransport('wifi')}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
                        mobileTransport === 'wifi'
                          ? 'border-sky-400 bg-sky-400/15 text-sky-200'
                          : 'border-white/15 text-slate-300'
                      }`}
                    >
                      <Wifi className="h-4 w-4" />
                      <span>Mode Wi-Fi WebRTC</span>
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
                      <span>Bascule Bluetooth RFCOMM</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: DESIGN SYSTEM & UML */}
          {activeTab === 'design' && <DesignSystemAndUml />}

          {/* TAB 5: REPOSITORY EXPLORER */}
          {activeTab === 'repo' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 h-[62vh]">
              <div className="lg:col-span-4 rounded-xl border border-white/10 bg-black p-3 overflow-y-auto space-y-1">
                <div className="px-2 pb-2 text-xs font-semibold text-slate-300 border-b border-white/10">
                  Arborescence copernic-ai ({repoFiles.length} fichiers)
                </div>
                {repoFiles.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedRepoFile(file)}
                    className={`w-full text-left rounded-md px-2.5 py-1.5 font-mono text-[11px] truncate transition-colors ${
                      selectedRepoFile?.path === file.path
                        ? 'bg-white text-black font-semibold'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {file.path}
                  </button>
                ))}
              </div>

              <div className="lg:col-span-8 flex flex-col rounded-xl border border-white/10 bg-black overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-sky-300">
                    {selectedRepoFile?.path || 'Sélectionnez un fichier'}
                  </span>
                  {selectedRepoFile && (
                    <button
                      type="button"
                      onClick={copyRepoFile}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10"
                    >
                      {copiedPath === selectedRepoFile.path ? (
                        <Check className="h-3.5 w-3.5 text-sky-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedPath === selectedRepoFile.path ? 'Copié' : 'Copier'}</span>
                    </button>
                  )}
                </div>
                <pre className="flex-1 overflow-auto p-4 font-mono text-[11px] text-slate-200 leading-relaxed">
                  {selectedRepoFile?.content || 'Chargement du dépôt...'}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
