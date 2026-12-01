import React, { useState } from 'react';
import { EyeOff, Maximize2, Mic, MicOff, Sparkles } from 'lucide-react';
import { OrbState } from '../utils/copernicEngine';

interface MiniCompanionProps {
  orbState: OrbState;
  micActive: boolean;
  onToggleMic: () => void;
  onExpand: () => void;
  onHide: () => void;
}

export const MiniCompanionWidget: React.FC<MiniCompanionProps> = ({
  orbState,
  micActive,
  onToggleMic,
  onExpand,
  onHide,
}) => {
  const [minimized, setMinimized] = useState(false);

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-full border border-cyan-400/50 bg-[#07090e]/95 px-3 py-1.5 shadow-2xl backdrop-blur-md">
        <div className="h-3 w-3 rounded-full bg-cyan-400 animate-ping" />
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="text-xs font-semibold text-white hover:text-cyan-300"
        >
          Copernic Mini
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto fixed bottom-6 right-6 z-50 flex flex-col items-center gap-2 rounded-2xl border border-cyan-400/40 bg-[#07090e]/90 p-3 shadow-2xl backdrop-blur-lg">
      <div className="flex items-center justify-between w-full gap-3 px-1">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-display text-xs font-semibold text-white">Copernic Compagnon</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onExpand}
            title="Agrandir en mode complet"
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Réduire en mini-bulle"
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <EyeOff className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500/20 via-black to-violet-600/20 border border-cyan-400/30">
        <div className="absolute inset-2 rounded-full border border-cyan-400/30 animate-spin" style={{ animationDuration: '8s' }} />
        <div className="h-10 w-10 rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 shadow-[0_0_20px_rgba(0,240,255,0.8)] animate-pulse" />
      </div>

      <div className="flex items-center gap-2 w-full">
        <button
          type="button"
          onClick={onToggleMic}
          className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-medium transition-colors ${
            micActive ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200' : 'border-white/15 bg-black text-slate-200 hover:bg-white/10'
          }`}
        >
          {micActive ? <Mic className="h-3.5 w-3.5 animate-pulse" /> : <MicOff className="h-3.5 w-3.5" />}
          <span>{micActive ? 'Écoute' : 'Parler'}</span>
        </button>
        <button
          type="button"
          onClick={onHide}
          title="Masquer le compagnon"
          className="rounded-lg border border-white/15 bg-black px-2.5 py-1.5 text-xs text-slate-400 hover:text-white"
        >
          Masquer
        </button>
      </div>
    </div>
  );
};
