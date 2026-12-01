import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Bot,
  Cpu,
  EyeOff,
  Lock,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Settings,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { MULTI_API_PROVIDERS, OrbState, ProviderId } from '../utils/copernicEngine';
import { ClientDeviceTelemetry } from '../utils/deviceTelemetry';
import { TranscriptDrawer, TranscriptEntry } from './TranscriptDrawer';

export interface TelemetryData {
  hostname?: string;
  source?: 'local-windows' | 'server-host';
  cpu: { percent: number; cores: number; freq_mhz: number; temp_c?: number | null };
  ram: { used_gb: number; total_gb: number; percent: number };
  gpu: {
    name: string;
    load_percent: number | null;
    vram_used_mb: number | null;
    vram_total_mb: number | null;
    temp_c?: number | null;
  };
  battery?: { percent: number; plugged: boolean } | null;
  disks: Array<{ mount: string; used_gb: number; total_gb: number; percent: number }>;
  network: { rx_kbps: number; tx_kbps: number };
}

export interface HudNotification {
  id: string;
  time: string;
  title: string;
  detail: string;
}

export type CallSessionState = 'idle' | 'ringing_outgoing' | 'ringing_incoming' | 'active';

interface HudWidgetsProps {
  telemetry: TelemetryData | null;
  clientTelemetry: ClientDeviceTelemetry | null;
  orbState: OrbState;
  userTitle: string;
  language: string;
  activeProvider: ProviderId;
  activeModel: string;
  activeAgentName: string;
  isAgentLocked: boolean;
  onChangeModel: (provider: ProviderId, model: string) => void;
  micActive: boolean;
  micStatusLabel?: string;
  onToggleMic: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  showTelemetry: boolean;
  onToggleTelemetry: () => void;
  mobileTransport: 'wifi' | 'bluetooth' | 'disconnected';
  callState: CallSessionState;
  onAnswerCall: () => void;
  onEndCall: () => void;
  notifications: HudNotification[];
  onDismissNotification: (id: string) => void;
  onClearNotifications: () => void;
  onOpenSettings: () => void;
  transcript: TranscriptEntry[];
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onSendPrompt: (prompt: string) => void;
  onAbortPrompt?: () => void;
  onSpeakMessage?: (text: string) => void;
  isBusy: boolean;
  onOpenTaskManager: () => void;
  onToggleMiniCompanion: () => void;
}

const STATE_LABELS: Record<OrbState, string> = {
  idle: 'En veille',
  listening: 'Écoute vocale',
  thinking: 'Traitement',
  speaking: 'Synthèse vocale',
  call: 'Appel Android actif',
};

export const HudWidgets: React.FC<HudWidgetsProps> = ({
  telemetry,
  clientTelemetry,
  orbState,
  userTitle,
  language,
  activeProvider,
  activeModel,
  activeAgentName,
  isAgentLocked,
  onChangeModel,
  micActive,
  micStatusLabel,
  onToggleMic,
  voiceEnabled,
  onToggleVoice,
  showTelemetry,
  onToggleTelemetry,
  mobileTransport,
  callState,
  onAnswerCall,
  onEndCall,
  notifications,
  onDismissNotification,
  onClearNotifications,
  onOpenSettings,
  transcript,
  drawerOpen,
  onToggleDrawer,
  onSendPrompt,
  onAbortPrompt,
  onSpeakMessage,
  isBusy,
  onOpenTaskManager,
  onToggleMiniCompanion,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [notifExpanded, setNotifExpanded] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const locale = language || 'fr-FR';
  const formattedDate = now.toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const providerLabel = MULTI_API_PROVIDERS[activeProvider]?.label || activeProvider;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-7">
      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-6">
        {/* Top Left: Identity, Clock, Active Agent, Connections */}
        <section
          aria-label="Horloge et état système"
          className="pointer-events-auto max-w-md space-y-1.5 text-left"
        >
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-display text-lg font-semibold tracking-wider text-white uppercase">
              Leonardo
            </h1>
            <span className="text-xs text-slate-500">·</span>
            <span className="text-xs font-medium text-cyan-300">{STATE_LABELS[orbState]}</span>
            <span className="text-xs text-slate-600">·</span>
            <span className="text-xs text-slate-400">{userTitle}</span>
          </div>

          <div>
            <div className="font-mono text-2xl sm:text-3xl font-medium tracking-tight text-white tabular-nums">
              {formattedTime}
            </div>
            <div className="text-xs capitalize text-slate-400">{formattedDate}</div>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>{providerLabel}</span>
            </span>
            <span className="text-slate-600" aria-hidden="true">/</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-cyan-200">
              {isAgentLocked ? (
                <Lock className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              ) : (
                <Bot className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              )}
              <span>Agent : {activeAgentName}</span>
            </span>
            <span className="text-slate-600" aria-hidden="true">/</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              {mobileTransport === 'bluetooth' ? (
                <Smartphone className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
              )}
              <span>
                {mobileTransport === 'wifi'
                  ? 'Wi-Fi WebRTC'
                  : mobileTransport === 'bluetooth'
                    ? 'Bluetooth RFCOMM'
                    : 'Mobile en attente'}
              </span>
            </span>
          </div>
        </section>

        {/* Top Right: Real Hardware Telemetry (User Device + Host OS) — Hideable */}
        {showTelemetry ? (
          <aside
            aria-label="Télémétrie matérielle en direct"
            className="pointer-events-auto hidden md:block w-[370px] rounded-xl border border-white/10 bg-[#07090e]/90 px-4 py-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-200 whitespace-nowrap">
                <Cpu className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                {telemetry?.source === 'local-windows' ? 'PC Windows Local' : 'Appareil & Hôte'}
              </span>
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[11px] text-cyan-300 truncate tabular-nums">
                  {telemetry?.source === 'local-windows'
                    ? telemetry.hostname || 'WINDOWS-PC'
                    : clientTelemetry?.deviceLabel || telemetry?.hostname || 'Détection...'}
                </span>
                <button
                  type="button"
                  onClick={onToggleTelemetry}
                  aria-label="Masquer la télémétrie"
                  title="Masquer la télémétrie"
                  className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white transition-colors shrink-0"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-300">
              <span className="text-slate-500">CPU</span>
              <span>
                {telemetry
                  ? `${telemetry.cpu.percent}%${
                      telemetry.cpu.temp_c != null
                        ? ` · ${telemetry.cpu.temp_c}°C`
                        : ` · ${clientTelemetry?.cpuCores ?? telemetry.cpu.cores}c`
                    }`
                  : clientTelemetry
                    ? `${clientTelemetry.cpuCores} cœurs`
                    : '--'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-300">
              <span className="text-slate-500">RAM</span>
              <span>
                {telemetry?.source === 'local-windows'
                  ? `${telemetry.ram.used_gb}/${telemetry.ram.total_gb}G`
                  : clientTelemetry?.deviceMemoryGb
                    ? `${clientTelemetry.deviceMemoryGb} Go app.`
                    : telemetry
                      ? `${telemetry.ram.used_gb}/${telemetry.ram.total_gb}G`
                      : '--'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-300">
              <span className="text-slate-500">GPU</span>
              <span>
                {telemetry?.gpu.load_percent != null
                  ? `${telemetry.gpu.load_percent}%${telemetry.gpu.temp_c != null ? ` · ${telemetry.gpu.temp_c}°C` : ''}`
                  : clientTelemetry?.gpuName
                    ? 'WebGL actif'
                    : 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-300">
              <span className="text-slate-500">
                {telemetry?.gpu.vram_used_mb != null ? 'VRAM' : 'ÉCRAN'}
              </span>
              <span>
                {telemetry?.gpu.vram_used_mb != null
                  ? `${Math.round(telemetry.gpu.vram_used_mb / 100) / 10}G`
                  : clientTelemetry?.screenResolution || 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-300">
              <span className="text-slate-500">BAT</span>
              <span>
                {clientTelemetry?.battery
                  ? `${clientTelemetry.battery.percent}%${clientTelemetry.battery.plugged ? '+' : ''}`
                  : telemetry?.battery
                    ? `${telemetry.battery.percent}%${telemetry.battery.plugged ? '+' : ''}`
                    : 'Secteur'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-slate-300">
              <span className="text-slate-500">NET</span>
              <span>
                {telemetry && (telemetry.network.rx_kbps > 0 || telemetry.network.tx_kbps > 0)
                  ? `${telemetry.network.rx_kbps}/${telemetry.network.tx_kbps}k`
                  : clientTelemetry?.network.downlinkMbps != null
                    ? `${clientTelemetry.network.downlinkMbps} Mbps`
                    : clientTelemetry?.network.online
                      ? 'En ligne'
                      : '--'}
              </span>
            </div>
          </div>

          {(clientTelemetry?.gpuName || telemetry?.gpu.name) && (
            <div className="mt-2 truncate border-t border-white/10 pt-1.5 font-mono text-[11px] text-slate-300">
              GPU : {telemetry?.source === 'local-windows' ? telemetry.gpu.name : clientTelemetry?.gpuName || telemetry?.gpu.name}
            </div>
          )}

          {(telemetry?.disks?.[0] || clientTelemetry?.storage) && (
            <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
              <span>{telemetry?.disks?.[0] ? `Disque ${telemetry.disks[0].mount}` : 'Stockage navigateur'}</span>
              <span>
                {telemetry?.disks?.[0]
                  ? `${telemetry.disks[0].used_gb} / ${telemetry.disks[0].total_gb} Go (${telemetry.disks[0].percent}%)`
                  : `${clientTelemetry?.storage?.used_gb} / ${clientTelemetry?.storage?.total_gb} Go`}
              </span>
            </div>
          )}
          </aside>
        ) : (
          <div className="pointer-events-auto hidden md:flex items-center">
            <button
              type="button"
              onClick={onToggleTelemetry}
              aria-label="Afficher la télémétrie"
              title="Afficher la télémétrie"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#07090e]/90 text-slate-400 hover:border-white/30 hover:text-cyan-300 transition-colors"
            >
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* UNIFIED BOTTOM DOCK (Uncluttered: Phone QR & Extensions live inside Paramètres) */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        {/* Bottom Left: Model Selector, Mic, Unified Settings */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <label htmlFor="hud-model-select" className="sr-only">
            Sélecteur rapide du modèle actif
          </label>
          <select
            id="hud-model-select"
            value={`${activeProvider}::${activeModel}`}
            onChange={(e) => {
              const [prov, mdl] = e.target.value.split('::');
              onChangeModel(prov as ProviderId, mdl);
            }}
            className="h-10 max-w-[205px] truncate rounded-lg border border-white/15 bg-[#090c12] px-3 text-xs font-medium text-white focus:border-cyan-400 focus:outline-none"
          >
            {Object.values(MULTI_API_PROVIDERS).map((prov) => (
              <optgroup key={prov.id} label={prov.label}>
                {prov.models.map((m) => (
                  <option key={`${prov.id}::${m}`} value={`${prov.id}::${m}`}>
                    {prov.label} — {m}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micActive ? 'Couper le microphone' : 'Activer le microphone'}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              micActive
                ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                : 'border-white/15 bg-[#090c12] text-slate-200 hover:border-white/30'
            }`}
          >
            {micActive ? <Mic className="h-4 w-4 animate-pulse" /> : <MicOff className="h-4 w-4" />}
            <span>{micActive ? micStatusLabel || 'Écoute' : 'Micro'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            aria-label={voiceEnabled ? 'Couper la voix de Copernic' : 'Activer la voix de Copernic'}
            title={voiceEnabled ? 'Voix activée (cliquer pour couper)' : 'Voix coupée (cliquer pour activer l’audio)'}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors shrink-0 ${
              voiceEnabled
                ? 'border-cyan-400/40 bg-[#090c12] text-cyan-300 hover:border-cyan-300'
                : 'border-red-400/40 bg-red-500/10 text-red-300 hover:border-red-300'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={onOpenTaskManager}
            aria-label="Gestionnaire de tâches"
            title="Gestionnaire de tâches en cours et exécutées"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#090c12] text-slate-200 hover:border-cyan-400 hover:text-cyan-300 transition-colors shrink-0"
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleMiniCompanion}
            aria-label="Mode mini compagnon de bureau"
            title="Afficher le mini compagnon flottant"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#090c12] text-slate-200 hover:border-violet-400 hover:text-violet-300 transition-colors shrink-0"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Ouvrir les paramètres Copernic"
            title="Paramètres"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#090c12] text-slate-200 hover:border-white/30 hover:text-white transition-colors shrink-0"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom Center: Integrated Command Bar + Upward Log Drawer */}
        <TranscriptDrawer
          entries={transcript}
          isOpen={drawerOpen}
          onToggleOpen={onToggleDrawer}
          onSendPrompt={onSendPrompt}
          onAbortPrompt={onAbortPrompt}
          onSpeakMessage={onSpeakMessage}
          isBusy={isBusy}
          activeAgentName={activeAgentName}
          isAgentLocked={isAgentLocked}
        />

        {/* Bottom Right: Compact Active Call Banner (only when ringing/active) & Notifications */}
        <div className="pointer-events-auto relative flex items-center justify-end gap-2 shrink-0">
          {callState !== 'idle' && (
            <div className="flex h-10 items-center gap-2 rounded-lg border border-cyan-400/50 bg-[#09121a] px-3 text-xs text-white">
              <Phone className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              <span className="whitespace-nowrap">
                {callState === 'ringing_outgoing'
                  ? `Appel Mobile (${mobileTransport === 'bluetooth' ? 'BT' : 'Wi-Fi'})...`
                  : callState === 'ringing_incoming'
                    ? `Appel entrant (${mobileTransport === 'bluetooth' ? 'BT' : 'Wi-Fi'})`
                    : `Appel actif (${mobileTransport === 'bluetooth' ? 'BT' : 'Wi-Fi'})`}
              </span>
              {callState === 'ringing_incoming' && (
                <button
                  type="button"
                  onClick={onAnswerCall}
                  className="rounded bg-white px-2 py-1 text-[11px] font-semibold text-black hover:bg-slate-200"
                >
                  Répondre
                </button>
              )}
              <button
                type="button"
                onClick={onEndCall}
                aria-label="Raccrocher"
                className="inline-flex items-center gap-1 rounded bg-red-500 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-400"
              >
                <PhoneOff className="h-3 w-3" />
                <span>Raccrocher</span>
              </button>
            </div>
          )}

          {notifExpanded && (
            <div className="absolute bottom-full right-0 mb-3 w-80 rounded-xl border border-white/15 bg-[#090c12] p-3 text-xs shadow-2xl">
              <div className="mb-2 flex items-center justify-between gap-2 font-medium text-slate-300">
                <span>Centre de notifications</span>
                <div className="flex items-center gap-2">
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearNotifications}
                      className="text-[11px] text-cyan-300 hover:text-white transition-colors"
                    >
                      Tout effacer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifExpanded(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    Fermer
                  </button>
                </div>
              </div>
              {notifications.length === 0 ? (
                <p className="border-t border-white/10 pt-2 text-[11px] text-slate-500">
                  Aucune notification.
                </p>
              ) : (
                <ul className="max-h-44 space-y-2 overflow-y-auto">
                  {notifications.map((n) => (
                    <li key={n.id} className="border-t border-white/10 pt-1.5">
                      <div className="flex items-center justify-between gap-2 text-slate-200">
                        <span className="font-medium truncate">{n.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono text-[10px] text-slate-500">{n.time}</span>
                          <button
                            type="button"
                            onClick={() => onDismissNotification(n.id)}
                            aria-label={`Supprimer la notification ${n.title}`}
                            className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-0.5 text-slate-400">{n.detail}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setNotifExpanded((v) => !v)}
            aria-label="Notifications système"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#090c12] px-3 text-xs font-medium text-slate-300 hover:border-white/30 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">{notifications.length}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
