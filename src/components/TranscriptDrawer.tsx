import React, { useState } from 'react';
import { Bot, ChevronDown, ChevronUp, Lock, Send, Terminal } from 'lucide-react';

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'copernic' | 'system';
  agent?: string;
  provider?: string;
  text: string;
  cliLogs?: string[];
  timestamp: string;
}

interface TranscriptDrawerProps {
  entries: TranscriptEntry[];
  isOpen: boolean;
  onToggleOpen: () => void;
  onSendPrompt: (prompt: string) => void;
  isBusy: boolean;
  activeAgentName: string;
  isAgentLocked: boolean;
}

export const TranscriptDrawer: React.FC<TranscriptDrawerProps> = ({
  entries,
  isOpen,
  onToggleOpen,
  onSendPrompt,
  isBusy,
  activeAgentName,
  isAgentLocked,
}) => {
  const [input, setInput] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    onSendPrompt(trimmed);
    setInput('');
  };

  return (
    <section
      aria-label="Console et transcription Copernic"
      className="relative pointer-events-auto w-full lg:max-w-[520px] flex-1"
    >
      {/* Upward expandable log drawer — never overlaps bottom-left or bottom-right controls */}
      {isOpen && (
        <div className="absolute bottom-full left-0 right-0 mb-3 rounded-xl border border-white/15 bg-[#07090e]/95 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-2 font-medium text-slate-200 whitespace-nowrap">
                <Terminal className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                Transcription ({entries.length})
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 text-cyan-300 truncate">
                {isAgentLocked ? <Lock className="h-3 w-3 shrink-0" /> : <Bot className="h-3 w-3 shrink-0" />}
                <span className="truncate">{activeAgentName}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleOpen}
              className="text-slate-400 hover:text-white transition-colors shrink-0 ml-2"
            >
              Réduire
            </button>
          </div>
          <div className="max-h-60 overflow-y-auto px-4 py-3 space-y-3 text-xs">
            {entries.length === 0 ? (
              <p className="text-slate-500">
                Aucun échange enregistré. Parlez au micro ou saisissez une commande ci-dessous (ex: /opencode).
              </p>
            ) : (
              entries.map((entry) => (
                <div key={entry.id} className="space-y-1">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-semibold text-white">
                      {entry.role === 'user' ? 'Vous' : entry.role === 'copernic' ? 'Copernic' : 'Système'}
                    </span>
                    {entry.agent && (
                      <>
                        <span>·</span>
                        <span className="text-cyan-300">{entry.agent}</span>
                      </>
                    )}
                    {entry.provider && (
                      <>
                        <span>·</span>
                        <span className="font-mono text-slate-400">{entry.provider}</span>
                      </>
                    )}
                    <span className="ml-auto font-mono text-[10px] text-slate-500">{entry.timestamp}</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">{entry.text}</p>
                  {entry.cliLogs && entry.cliLogs.length > 0 && (
                    <pre className="mt-1 rounded-md border border-white/10 bg-black p-2 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                      {entry.cliLogs.join('\n')}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sleek single-row command bar with active session agent indicator */}
      <form
        onSubmit={submit}
        className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#090c12]/95 px-2"
      >
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          aria-label="Afficher ou masquer les logs"
          className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
        >
          <Terminal className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          <span className="tabular-nums">{entries.length}</span>
          {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
        </button>

        <span
          title={isAgentLocked ? `Agent verrouillé : ${activeAgentName}` : `Agent actif : ${activeAgentName}`}
          className="hidden sm:inline-flex h-7 items-center gap-1 border-l border-white/10 pl-2 pr-1 text-[11px] text-cyan-300 whitespace-nowrap shrink-0 max-w-[140px]"
        >
          {isAgentLocked ? <Lock className="h-3 w-3 shrink-0" /> : <Bot className="h-3 w-3 shrink-0" />}
          <span className="truncate">{activeAgentName}</span>
        </span>

        <label htmlFor="copernic-command-input" className="sr-only">
          Commande ou message pour Copernic
        </label>
        <input
          id="copernic-command-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Parler ou saisir (/opencode, diagnostic...)"
          className="min-w-0 flex-1 bg-transparent px-2 text-xs text-white placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isBusy || !input.trim()}
          aria-label="Envoyer la commande"
          className="inline-flex h-7 items-center gap-1 rounded-md bg-white px-2.5 text-[11px] font-semibold text-black hover:bg-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="h-3 w-3" aria-hidden="true" />
          <span>{isBusy ? '...' : 'Envoyer'}</span>
        </button>
      </form>
    </section>
  );
};
