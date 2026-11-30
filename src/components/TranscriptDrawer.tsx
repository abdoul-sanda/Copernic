import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Send, Terminal } from 'lucide-react';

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
}

export const TranscriptDrawer: React.FC<TranscriptDrawerProps> = ({
  entries,
  isOpen,
  onToggleOpen,
  onSendPrompt,
  isBusy,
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
      className="pointer-events-auto fixed bottom-20 left-1/2 z-20 w-[min(560px,90vw)] -translate-x-1/2"
    >
      <div className="rounded-xl border border-white/15 bg-[#07090e]/95 shadow-2xl">
        <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={isOpen}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white"
          >
            <Terminal className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>Transcription & Logs ({entries.length})</span>
            {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
          <span className="font-mono text-[11px] text-slate-500">
            Astuce : /opencode &lt;tâche&gt;
          </span>
        </div>

        {isOpen && (
          <div className="max-h-56 overflow-y-auto px-4 py-3 space-y-3 text-xs">
            {entries.length === 0 ? (
              <p className="text-slate-500">
                Aucun échange enregistré. Parlez au micro ou saisissez une commande système ci-dessous.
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
                        <span className="text-sky-300">{entry.agent}</span>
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
                    <pre className="mt-1 rounded-md border border-white/10 bg-black p-2 font-mono text-[11px] text-sky-200 overflow-x-auto">
                      {entry.cliLogs.join('\n')}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        <form onSubmit={submit} className="flex items-center gap-2 p-2">
          <label htmlFor="copernic-command-input" className="sr-only">
            Commande ou message pour Copernic
          </label>
          <input
            id="copernic-command-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Demander à Copernic (ex: Lance un diagnostic CPU, /opencode refactor)..."
            className="flex-1 rounded-lg bg-black/80 border border-white/10 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            aria-label="Envoyer la commande"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-slate-200 disabled:opacity-40 transition-colors"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isBusy ? '...' : 'Envoyer'}</span>
          </button>
        </form>
      </div>
    </section>
  );
};
