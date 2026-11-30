import React, { useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';

const COLOR_TOKENS = [
  {
    role: 'Primary — Spectral Ice',
    hex: '#38BDF8',
    shades: ['#082F49', '#0C4A6E', '#075985', '#0369A1', '#0284C7', '#0EA5E9', '#38BDF8', '#7DD3FC', '#BAE6FD', '#E0F2FE'],
  },
  {
    role: 'Secondary — Deep Violet',
    hex: '#8B5CF6',
    shades: ['#2E1065', '#4C1D95', '#5B21B6', '#6D28D9', '#7C3AED', '#8B5CF6', '#A78BFA', '#C4B5FD', '#DDD6FE', '#EDE9FE'],
  },
  {
    role: 'Tertiary — Pure Signal White',
    hex: '#F8FAFC',
    shades: ['#0F172A', '#1E293B', '#334155', '#475569', '#64748B', '#94A3B8', '#CBD5E1', '#E2E8F0', '#F1F5F9', '#F8FAFC'],
  },
  {
    role: 'Neutral — Obsidian HUD',
    hex: '#000000',
    shades: ['#000000', '#050608', '#07090E', '#0B0F17', '#111827', '#1E293B', '#334155', '#475569', '#64748B', '#94A3B8'],
  },
];

export const MERMAID_UML_SOURCE = `flowchart TB
  subgraph WIN["Windows 11 Desktop (Electron + Python)"]
    HUD["Desktop HUD Electron\\n(React + Three.js Orb #000000)"]
    API["FastAPI Brain (:8765)\\nWebSocket / REST / QR Server"]
    VOICE["Voice Engine\\nSAPI5 TTS + faster-whisper VAD"]
    OS["OS & Hardware Control\\nPowerShell, psutil, mss, OpenCV, ffmpeg"]
    AGENTS["Agent Manager\\nWatchdog /agents/*.md & *.json"]
    ROUTER["Multi-API Router\\nOpenAI · Anthropic · Gemini · OpenRouter · OpenCode CLI"]
  end

  subgraph MOBILE["Android Companion (.apk)"]
    APP["Copernic Mobile HUD\\nMini-Orb + Voice Call + Remote Screen"]
    WIFI["Wi-Fi Link\\nWebSocket + aiortc WebRTC"]
    BT["Bluetooth Fallback\\nRFCOMM Socket (Ch 4)"]
  end

  HUD <-->|WebSocket + REST| API
  API --> VOICE
  API --> OS
  API --> AGENTS
  AGENTS --> ROUTER
  APP <-->|Primary High-Speed| WIFI
  WIFI <-->|Video/Audio/Telemetry| API
  APP <-.->|Failover Offline| BT
  BT <-.->|Commands/Alerts| API`;

export const DesignSystemAndUml: React.FC = () => {
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  const copyMermaid = async () => {
    await navigator.clipboard.writeText(MERMAID_UML_SOURCE);
    setCopiedMermaid(true);
    window.setTimeout(() => setCopiedMermaid(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* DESIGN SYSTEM / UI KIT BENTO GRID */}
      <div className="rounded-2xl border border-white/10 bg-[#05070b] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            {/* Simple geometric frame marker, not an invented brand logo */}
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-black font-display text-sm font-bold text-white">
              C
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Copernic AI — Design System & UI Kit
              </h3>
              <p className="text-xs text-slate-400">
                Esthétique HUD monochrome #000000 · Particules spectrales · Lisibilité haute précision
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-400">WCAG AA · 1440px Grid</span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Column 1: Colors (10-shade ramps) */}
          <div className="rounded-xl border border-white/10 bg-black p-4 space-y-3">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
              Palette & 10 Nuances
            </h4>
            <div className="space-y-3">
              {COLOR_TOKENS.map((c) => (
                <div key={c.role} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200">{c.role}</span>
                    <span className="font-mono text-slate-400">{c.hex}</span>
                  </div>
                  <div className="grid grid-cols-10 h-4 overflow-hidden rounded border border-white/10">
                    {c.shades.map((shade) => (
                      <div key={shade} style={{ backgroundColor: shade }} title={shade} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Column 2: Typography */}
          <div className="rounded-xl border border-white/10 bg-black p-4 space-y-3">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
              Typographie (2+1)
            </h4>
            <div className="space-y-2.5">
              <div className="rounded-lg border border-white/10 bg-[#090c12] p-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">Headline</div>
                  <div className="font-display text-sm font-semibold text-white">Outfit</div>
                </div>
                <span className="font-display text-3xl font-bold text-white">Aa</span>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#090c12] p-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">Body</div>
                  <div className="text-sm font-medium text-white">Manrope</div>
                </div>
                <span className="text-3xl font-medium text-slate-200">Aa</span>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#090c12] p-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">Label / Telemetry</div>
                  <div className="font-mono text-sm text-sky-300">JetBrains Mono</div>
                </div>
                <span className="font-mono text-2xl text-sky-300">Aa</span>
              </div>
            </div>
          </div>

          {/* Column 3: UI Components */}
          <div className="rounded-xl border border-white/10 bg-black p-4 space-y-3">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
              Composants UI HUD
            </h4>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black">
                Primary
              </button>
              <button type="button" className="rounded-lg bg-sky-400/20 border border-sky-400/40 px-3 py-1.5 text-xs font-medium text-sky-200">
                Secondary
              </button>
              <button type="button" className="rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-medium text-white">
                Inverted
              </button>
              <button type="button" className="rounded-lg border border-white/20 px-3 py-1.5 text-xs text-slate-200">
                Outlined
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                readOnly
                value="Rechercher un agent ou outil..."
                aria-label="Aperçu barre de recherche"
                className="w-full rounded-lg border border-white/15 bg-[#090c12] py-1.5 pl-8 pr-3 text-xs text-slate-300"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[11px] text-slate-400">
                <span>Charge NPU / GPU</span>
                <span>68%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-[68%] bg-sky-400" />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-slate-400">
              <span>Wi-Fi WebRTC · Actif</span>
              <span className="font-mono text-sky-300">24ms</span>
            </div>
          </div>
        </div>
      </div>

      {/* UML ARCHITECTURE SCHEMA (MERMAID + CLEAN DIAGRAM) */}
      <div className="rounded-2xl border border-white/10 bg-[#05070b] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Schéma UML d&apos;Architecture Monorepo (Mermaid.js)
            </h3>
            <p className="text-xs text-slate-400">
              Flux temps réel entre HUD Electron, Cerveau Python, Agents .md/.json, OpenCode CLI et Android Wi-Fi/Bluetooth.
            </p>
          </div>
          <button
            type="button"
            onClick={copyMermaid}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
          >
            {copiedMermaid ? <Check className="h-3.5 w-3.5 text-sky-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedMermaid ? 'Mermaid copié' : 'Copier Mermaid.js'}</span>
          </button>
        </div>

        {/* Clean Visual Architecture Diagram */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
          <div className="rounded-xl border border-white/15 bg-black p-4 space-y-2">
            <div className="font-mono text-[11px] text-sky-300">DESKTOP HUD (/desktop-hud)</div>
            <div className="font-semibold text-white">Electron + React + Three.js</div>
            <p className="text-slate-400">
              Orbe WebGL #000000, onboarding permissions UAC, démarrage Windows, raccourci Ctrl+Espace.
            </p>
          </div>
          <div className="rounded-xl border border-sky-400/40 bg-black p-4 space-y-2">
            <div className="font-mono text-[11px] text-sky-300">PYTHON BRAIN (/backend)</div>
            <div className="font-semibold text-white">FastAPI :8765 · WebSocket · aiortc</div>
            <p className="text-slate-400">
              Routeur Multi-API + OpenCode CLI, Watchdog /agents, SAPI5 + faster-whisper, psutil/WMI, OpenCV/mss/ffmpeg.
            </p>
          </div>
          <div className="rounded-xl border border-violet-400/40 bg-black p-4 space-y-2">
            <div className="font-mono text-[11px] text-violet-300">ANDROID COMPANION (/android-app)</div>
            <div className="font-semibold text-white">Expo RN · Wi-Fi + Bluetooth RFCOMM</div>
            <p className="text-slate-400">
              Scan QR APK, appels vocaux directs, webcam PC, capture & enregistrement écran MP4, fichiers à distance.
            </p>
          </div>
        </div>

        <pre className="rounded-xl border border-white/10 bg-black p-4 font-mono text-[11px] text-slate-300 overflow-x-auto leading-relaxed">
          {MERMAID_UML_SOURCE}
        </pre>
      </div>
    </div>
  );
};
