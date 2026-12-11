import { GameState } from '../engine/types';
import { PlayingCard } from './PlayingCard';

interface GameOverModalProps {
  state: GameState;
  onPlayAgain: () => void;
  onChangeSettings: () => void;
}

export function GameOverModal({
  state,
  onPlayAgain,
  onChangeSettings,
}: GameOverModalProps) {
  if (state.phase !== 'gameOver' || !state.gameOver) return null;

  const { loserIndex, skottCount } = state.gameOver;
  const loser = state.players[loserIndex]!;
  const humanLost = loser.isHuman;
  const safePlayers = state.players.filter((p) => p.index !== loserIndex);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-emerald-400/35 shadow-2xl shadow-black/80 p-6 text-center">
        <span
          className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border ${
            humanLost
              ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
              : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
          }`}
        >
          {humanLost ? 'You Got Skotti!' : 'You Are Safe!'}
        </span>

        <h2 className="mt-3 text-3xl font-black text-white">Game Over</h2>

        <p className="mt-2 text-sm text-slate-300">
          <strong className="text-rose-300">{loser.name}</strong> is the last player holding cards.
        </p>

        {/* Big Skott Count Badge */}
        <div className="mt-4 inline-flex flex-col items-center justify-center px-6 py-3 rounded-2xl bg-rose-500/15 border border-rose-400/40">
          <span className="text-[11px] font-bold uppercase tracking-widest text-rose-200">
            Final Skott
          </span>
          <span className="text-4xl font-black text-white tabular-nums leading-tight">
            {skottCount}
          </span>
          <span className="text-xs text-rose-200/80">
            remaining card{skottCount === 1 ? '' : 's'}
          </span>
        </div>

        {/* Loser's leftover cards */}
        {loser.hand.length > 0 && (
          <div className="mt-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              {loser.name}&apos;s Remaining Cards
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5 max-h-36 overflow-y-auto py-1">
              {loser.hand.map((card) => (
                <PlayingCard key={card.id} card={card} size="xs" />
              ))}
            </div>
          </div>
        )}

        {/* Safe players */}
        <div className="mt-4 text-xs text-emerald-200/80">
          <span className="font-semibold text-emerald-300">Safe:</span>{' '}
          {safePlayers.map((p) => p.name).join(', ')}
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/25 transition-all cursor-pointer"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onChangeSettings}
            className="sm:w-auto py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm border border-slate-700 transition-colors cursor-pointer"
          >
            Change Players
          </button>
        </div>
      </div>
    </div>
  );
}
