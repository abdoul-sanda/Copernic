import React, { useEffect, useState } from 'react';
import {
  Bell,
  Cpu,
  Mic,
  MicOff,
  QrCode,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { MULTI_API_PROVIDERS, OrbPaletteMode, OrbState, ProviderId } from '../utils/copernicEngine';

export interface TelemetryData {
  hostname?: string;
  cpu: { percent: number; cores: number; freq_mhz: number; temp_c?: number | null };
  ram: { used_gb: number; total_gb: number; percent: number };
  gpu: { name: string; load_percent: number; vram_used_mb: number; vram_total_mb: number; temp_c?: number | null };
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

interface HudWidgetsProps {
  telemetry: TelemetryData | null;
  orbState: OrbState;
  paletteMode: OrbPaletteMode;
  onTogglePalette: () => void;
  activeProvider: ProviderId;
  activeModel: string;
  onChangeModel: (provider: ProviderId, model: string) => void;
  micActive: boolean;
  continuousListening: boolean;
  onToggleMic: () => void;
  onToggleContinuous: () => void;
  mobileTransport: 'wifi' | 'bluetooth' | 'disconnected';
  notifications: HudNotification[];
  onOpenQrModal: () => void;
  onOpenControlCenter: (tab?: 'providers' | 'agents' | 'android' | 'design' | 'repo') => void;
  onOpenOnboarding: () => void;
  onboardingCompleted: boolean;
}

const STATE_LABELS: Record<OrbState, string> = {
  idle: 'En veille',
  listening: 'Écoute vocale',
  thinking: 'Traitement',
  speaking: 'Synthèse SAPI5',
  call: 'Appel Android actif',
};

export const HudWidgets: React.FC<HudWidgetsProps> = ({
  telemetry,
  orbState,
  paletteMode,
  onTogglePalette,
  activeProvider,
  activeModel,
  onChangeModel,
  micActive,
  continuousListening,
  onToggleMic,
  onToggleContinuous,
  mobileTransport,
  notifications,
  onOpenQrModal,
  onOpenControlCenter,
  onOpenOnboarding,
  onboardingCompleted,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [notifExpanded, setNotifExpanded] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formattedDate = now.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const providerLabel = MULTI_API_PROVIDERS[activeProvider]?.label || activeProvider;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-7">
      {/* TOP BAR: TOP-LEFT (DATE, CLOCK, API, MOBILE) & TOP-RIGHT (HARDWARE TELEMETRY) */}
      <div className="flex items-start justify-between gap-6">
        {/* Top Left */}
        <section
          aria-label="Horloge et état système"
          className="pointer-events-auto max-w-sm space-y-2 text-left"
        >
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-lg font-semibold tracking-wider text-white uppercase">
              Copernic
            </h1>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-sky-300">{STATE_LABELS[orbState]}</span>
          </div>

          <div className="space-y-0.5">
            <div className="font-mono text-2xl sm:text-3xl font-medium tracking-tight text-white tabular-nums">
              {formattedTime}
            </div>
            <div className="text-xs capitalize text-slate-400">{formattedDate}</div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>{providerLabel}</span>
            </span>
            <span className="text-slate-600" aria-hidden="true">/</span>
            <span className="inline-flex items-center gap-1.5">
              {mobileTransport === 'bluetooth' ? (
                <Smartphone className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
              )}
              <span>
                {mobileTransport === 'wifi'
                  ? 'Android Wi-Fi WebRTC'
                  : mobileTransport === 'bluetooth'
                    ? 'Android Bluetooth RFCOMM'
                    : 'Mobile en attente'}
              </span>
            </span>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
              <span>
                {onboardingCompleted ? 'Permissions Windows vérifiées' : 'Initialiser permissions Windows (5 étapes)'}
              </span>
            </button>
          </div>
        </section>

        {/* Top Right: Live Hardware Telemetry */}
        <aside
          aria-label="Télémétrie matérielle en direct"
          className="pointer-events-auto hidden sm:block w-80 rounded-xl border border-white/10 bg-[#07090d]/90 px-4 py-3 text-right"
        >
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
              <Cpu className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Télémétrie Matérielle
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {telemetry?.hostname || 'WINDOWS-PC'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-left font-mono text-xs tabular-nums">
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-500">CPU</span>
              <span>
                {telemetry ? `${telemetry.cpu.percent}% · ${telemetry.cpu.temp_c ?? 48}°C` : '--'}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-500">RAM</span>
              <span>
                {telemetry ? `${telemetry.ram.used_gb}/${telemetry.ram.total_gb}G` : '--'}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-500">GPU</span>
              <span>
                {telemetry ? `${telemetry.gpu.load_percent}% · ${telemetry.gpu.temp_c ?? 45}°C` : '--'}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-500">VRAM</span>
              <span>
                {telemetry ? `${Math.round(telemetry.gpu.vram_used_mb / 100) / 10}G` : '--'}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-500">BAT</span>
              <span>
                {telemetry?.battery ? `${telemetry.battery.percent}%${telemetry.battery.plugged ? '+' : ''}` : 'AC'}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-500">NET</span>
              <span>
                {telemetry ? `${telemetry.network.rx_kbps}/${telemetry.network.tx_kbps}k` : '--'}
              </span>
            </div>
          </div>

          {telemetry?.disks?.[0] && (
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
              <span>Disque {telemetry.disks[0].mount}</span>
              <span>
                {telemetry.disks[0].used_gb} / {telemetry.disks[0].total_gb} Go ({telemetry.disks[0].percent}%)
              </span>
            </div>
          )}
        </aside>
      </div>

      {/* BOTTOM BAR: BOTTOM-LEFT (MODEL, MIC, SETTINGS) & BOTTOM-RIGHT (NOTIFICATIONS & QR CODE) */}
      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-end sm:justify-between">
        {/* Bottom Left */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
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
            className="h-10 rounded-lg border border-white/15 bg-[#090c12] px-3 text-xs font-medium text-white focus:border-sky-400 focus:outline-none"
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
            className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
              micActive
                ? 'border-sky-400 bg-sky-400/15 text-sky-200'
                : 'border-white/15 bg-[#090c12] text-slate-200 hover:border-white/30'
            }`}
          >
            {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            <span>{micActive ? 'Écoute active' : 'Micro'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleContinuous}
            aria-pressed={continuousListening}
            className={`h-10 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              continuousListening
                ? 'border-violet-400/70 bg-violet-500/15 text-violet-200'
                : 'border-white/15 bg-[#090c12] text-slate-400 hover:text-white'
            }`}
          >
            Mot-clé « Copernic »
          </button>

          <button
            type="button"
            onClick={onTogglePalette}
            className="h-10 rounded-lg border border-white/15 bg-[#090c12] px-3 text-xs font-medium text-slate-300 hover:border-white/30 hover:text-white transition-colors whitespace-nowrap"
          >
            Orbe: {paletteMode === 'spectral' ? 'Spectral' : 'Blanc Pur'}
          </button>

          <button
            type="button"
            onClick={() => onOpenControlCenter('providers')}
            aria-label="Ouvrir Paramètres et Agents"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-[#090c12] px-3.5 text-xs font-medium text-slate-200 hover:border-white/30 hover:text-white transition-colors whitespace-nowrap"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>Paramètres & Agents</span>
          </button>
        </div>

        {/* Bottom Right */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {notifExpanded && (
            <div className="w-80 rounded-xl border border-white/15 bg-[#090c12] p-3 text-xs">
              <div className="mb-2 flex items-center justify-between text-slate-300 font-medium">
                <span>Centre de notifications</span>
                <button
                  type="button"
                  onClick={() => setNotifExpanded(false)}
                  className="text-slate-400 hover:text-white"
                >
                  Fermer
                </button>
              </div>
              <ul className="space-y-2 max-h-44 overflow-y-auto">
                {notifications.map((n) => (
                  <li key={n.id} className="border-t border-white/10 pt-1.5">
                    <div className="flex justify-between text-slate-200">
                      <span className="font-medium">{n.title}</span>
                      <span className="font-mono text-[10px] text-slate-500">{n.time}</span>
                    </div>
                    <p className="text-slate-400 mt-0.5">{n.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotifExpanded((v) => !v)}
              aria-label="Notifications système"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-[#090c12] px-3 text-xs font-medium text-slate-300 hover:border-white/30 hover:text-white transition-colors whitespace-nowrap"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">{notifications.length}</span>
            </button>

            <button
              type="button"
              onClick={onOpenQrModal}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-slate-200 transition-colors whitespace-nowrap"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>Connecter mon téléphone (QR Code)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
