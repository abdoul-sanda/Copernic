import React, { useState } from 'react';
import { Activity, CheckCircle2, Clock, Play, ShieldAlert, Square, Trash2, X } from 'lucide-react';

export interface CopernicTaskItem {
  id: string;
  title: string;
  status: 'running' | 'completed' | 'aborted' | 'failed';
  timestamp: string;
  agent?: string;
  detail?: string;
}

interface TaskManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: CopernicTaskItem[];
  onAbortTask: (id: string) => void;
  onClearTasks: () => void;
}

export const TaskManagerModal: React.FC<TaskManagerModalProps> = ({
  isOpen,
  onClose,
  tasks,
  onAbortTask,
  onClearTasks,
}) => {
  const [filter, setFilter] = useState<'all' | 'running' | 'completed'>('all');

  if (!isOpen) return null;

  const filtered = tasks.filter((t) => {
    if (filter === 'running') return t.status === 'running';
    if (filter === 'completed') return t.status === 'completed' || t.status === 'aborted';
    return true;
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gestionnaire de tâches Copernic"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div className="flex h-[min(85vh,720px)] w-full max-w-4xl flex-col rounded-2xl border border-white/15 bg-[#07090e] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-black/60">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-cyan-400 animate-pulse" />
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Gestionnaire de tâches Copernic ({tasks.length})
              </h2>
              <p className="text-xs text-slate-400">
                Suivi en temps réel des actions, scripts, modélisations 3D et requêtes exécutées par l&apos;assistant.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {tasks.length > 0 && (
              <button
                type="button"
                onClick={onClearTasks}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Effacer l&apos;historique</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le gestionnaire de tâches"
              className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex items-center justify-between border-b border-white/15 bg-black/40 px-6 py-2.5 text-xs">
          <div className="flex gap-2">
            {(['all', 'running', 'completed'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  filter === f
                    ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/40'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {f === 'all' ? 'Toutes' : f === 'running' ? 'En cours' : 'Terminées / Arrêtées'}
              </button>
            ))}
          </div>
          <span className="text-slate-400">
            {filtered.length} tâche(s) affichée(s)
          </span>
        </div>

        {/* Task List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-slate-500 text-xs">
              <Clock className="h-8 w-8 mb-2 text-slate-600" />
              <span>Aucune tâche enregistrée dans ce filtre.</span>
            </div>
          ) : (
            filtered.map((t) => {
              const isRunning = t.status === 'running';
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-4 rounded-xl border p-4 ${
                    isRunning ? 'border-cyan-400/40 bg-cyan-400/5' : 'border-white/10 bg-[#090c12]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                          isRunning
                            ? 'bg-cyan-400/25 text-cyan-200 animate-pulse'
                            : t.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {isRunning ? <Play className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                        <span>{isRunning ? 'EN COURS' : t.status.toUpperCase()}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">{t.timestamp}</span>
                      {t.agent && (
                        <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                          {t.agent}
                        </span>
                      )}
                    </div>
                    <div className="font-medium text-xs text-white truncate">{t.title}</div>
                    {t.detail && <div className="text-[11px] text-slate-400 truncate">{t.detail}</div>}
                  </div>

                  <div className="shrink-0">
                    {isRunning ? (
                      <button
                        type="button"
                        onClick={() => onAbortTask(t.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/30"
                      >
                        <Square className="h-3.5 w-3.5" />
                        <span>Stopper</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500 font-mono">Terminé</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
