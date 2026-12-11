import { useEffect, useRef } from 'react';
import { ActionLogEntry } from '../engine/types';

interface ActionLogProps {
  entries: readonly ActionLogEntry[];
  onClose?: () => void;
}

function getEntryStyle(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('an end!')) {
    return 'border-l-2 border-emerald-400 bg-emerald-500/10 text-emerald-100';
  }
  if (lower.includes('stalemate') || lower.includes('tie (')) {
    return 'border-l-2 border-amber-400 bg-amber-500/10 text-amber-100';
  }
  if (lower.includes('tromp') || lower.includes('trump suit')) {
    return 'border-l-2 border-amber-300 bg-amber-400/15 text-amber-100 font-semibold';
  }
  if (lower.includes('picks up')) {
    return 'border-l-2 border-rose-400 bg-rose-500/10 text-rose-100';
  }
  if (lower.includes('safe') || lower.includes('out (safe)')) {
    return 'border-l-2 border-teal-400 bg-teal-500/10 text-teal-100 font-semibold';
  }
  if (lower.includes('game over')) {
    return 'border-l-2 border-rose-500 bg-rose-500/20 text-white font-bold';
  }
  return 'border-l-2 border-slate-700 text-slate-300';
}

export function ActionLog({ entries, onClose }: ActionLogProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length]);

  return (
    <aside className="flex flex-col h-full bg-slate-950/90 backdrop-blur-md border-l border-emerald-500/20">
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            Action Log
          </h2>
          <span className="text-[11px] text-slate-400 tabular-nums">{entries.length}</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-800 cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1.5 text-xs">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`px-2.5 py-1.5 rounded-r-md leading-snug ${getEntryStyle(entry.message)}`}
          >
            {entry.message}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </aside>
  );
}
