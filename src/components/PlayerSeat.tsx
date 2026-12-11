import { GamePhase, Player, Suit } from '../engine/types';
import { CardBack, SUIT_META } from './PlayingCard';

interface PlayerSeatProps {
  player: Player;
  phase: GamePhase;
  isCurrentTurn: boolean;
  isAttacker: boolean;
  isDefender: boolean;
  isTrompOwner: boolean;
  trumpSuit: Suit | null;
  totalSkott?: number;
  compact?: boolean;
}

export function PlayerSeat({
  player,
  phase,
  isCurrentTurn,
  isAttacker,
  isDefender,
  isTrompOwner,
  trumpSuit,
  totalSkott,
  compact = false,
}: PlayerSeatProps) {
  const visibleCardBacks = Math.min(player.hand.length, 5);
  const trumpSymbol = trumpSuit ? SUIT_META[trumpSuit].symbol : null;

  const containerClasses = player.isOut
    ? 'bg-slate-900/50 border-slate-600/50 opacity-60'
    : isCurrentTurn
      ? 'bg-slate-900/90 border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.35)] ring-1 ring-amber-300/60'
      : 'bg-slate-950/75 border-emerald-500/25 hover:border-emerald-400/40';

  return (
    <div
      className={`relative rounded-2xl border backdrop-blur-sm transition-all duration-300 ${
        compact ? 'px-2.5 py-2 min-w-[138px] max-w-[178px]' : 'px-3 py-2.5 min-w-[156px] max-w-[200px]'
      } ${containerClasses}`}
    >
      {/* Top row: Name + Active dot / SAFE badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isCurrentTurn && !player.isOut && (
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
          )}
          <span
            className={`font-bold text-sm truncate ${
              player.isOut ? 'text-slate-400 line-through decoration-slate-500/70' : 'text-slate-100'
            }`}
          >
            {player.name}
          </span>
        </div>

        {player.isOut ? (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-widest bg-emerald-500/25 text-emerald-200 border border-emerald-400/60 shrink-0 shadow-sm">
            SAFE
          </span>
        ) : (
          totalSkott !== undefined &&
          totalSkott > 0 && (
            <span
              title="Cumulative Skott in this match"
              className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-200 border border-rose-400/30 tabular-nums shrink-0"
            >
              {totalSkott} Sk
            </span>
          )
        )}
      </div>

      {/* Role & Tromp tags */}
      <div className="mt-1.5 flex flex-wrap items-center gap-1 min-h-[20px]">
        {phase === 'preGame' && isAttacker && (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-orange-500/25 text-orange-200 border border-orange-400/45">
            Attacker
          </span>
        )}
        {phase === 'preGame' && isDefender && (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-sky-500/25 text-sky-200 border border-sky-400/45">
            Defender
          </span>
        )}
        {isTrompOwner && (
          <span
            title={phase === 'preGame' ? 'Holding face-down Tromp card' : 'Revealed the Tromp card'}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
              player.isOut
                ? 'bg-slate-800/70 text-slate-400 border-slate-700'
                : 'bg-amber-400/20 text-amber-200 border-amber-400/45'
            }`}
          >
            ★ Tromp{trumpSymbol ? ` ${trumpSymbol}` : ''}
          </span>
        )}
        {phase === 'preGame' && player.hand.length === 0 && (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">
            Waiting
          </span>
        )}
      </div>

      {/* Card backs + counts */}
      <div className="mt-2 flex items-center justify-between gap-2">
        {player.isOut ? (
          <div className="w-full py-1.5 rounded-lg bg-slate-950/60 border border-slate-700/60 flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300/90">
            <span>✓</span>
            <span>Out · Safe</span>
          </div>
        ) : (
          <>
            {/* Mini card back fan */}
            <div className="flex items-center -space-x-6 h-12 pl-0.5">
              {visibleCardBacks > 0 ? (
                Array.from({ length: visibleCardBacks }).map((_, i) => (
                  <CardBack key={i} size="xs" className="shadow-sm" />
                ))
              ) : (
                <span className="text-[11px] italic text-slate-500 pl-0.5">No cards</span>
              )}
            </div>

            {/* Stat pills */}
            <div className="flex flex-col items-end gap-1 text-[11px]">
              <span className="px-2 py-0.5 rounded-md bg-slate-900/90 text-slate-200 border border-slate-700/80 font-semibold tabular-nums">
                Hand: <strong className="text-white">{player.hand.length}</strong>
              </span>
              {phase === 'preGame' && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-950/90 text-emerald-200 border border-emerald-500/30 font-semibold tabular-nums">
                  Pile: <strong className="text-emerald-100">{player.mainGamePile.length}</strong>
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
