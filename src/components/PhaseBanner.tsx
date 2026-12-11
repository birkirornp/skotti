import { GameState } from '../engine/types';
import { SUIT_META } from './PlayingCard';

export type GameSpeed = 'normal' | 'fast';

interface PhaseBannerProps {
  state: GameState;
  speed: GameSpeed;
  onToggleSpeed: () => void;
  showLog: boolean;
  onToggleLog: () => void;
  onNewGame: () => void;
}

export function PhaseBanner({
  state,
  speed,
  onToggleSpeed,
  showLog,
  onToggleLog,
  onNewGame,
}: PhaseBannerProps) {
  const trumpSuit = state.mainGame?.trumpSuit ?? null;
  const trumpMeta = trumpSuit ? SUIT_META[trumpSuit] : null;

  return (
    <header className="w-full bg-slate-950/85 backdrop-blur-md border-b border-emerald-500/20 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 z-20">
      {/* Left: Brand + Phase indicator */}
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        <span className="font-black tracking-wider text-base sm:text-lg text-amber-300">
          SKOTTI
        </span>

        <div className="h-4 w-px bg-slate-700" />

        {state.phase === 'preGame' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-200 border border-amber-400/35">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            Phase 1: Pre-Game Duels
          </span>
        )}

        {state.phase === 'mainGame' && state.mainGame && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-200 border border-emerald-400/35">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Phase 2 · Round {state.mainGame.roundNumber}
            </span>
            {trumpMeta && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${trumpMeta.badgeClass}`}
              >
                <span className="text-sm leading-none">{trumpMeta.symbol}</span>
                <span>Trump: {trumpMeta.label}</span>
              </span>
            )}
          </div>
        )}

        {state.phase === 'gameOver' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40">
            Game Over
          </span>
        )}
      </div>

      {/* Right: Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleSpeed}
          title="Toggle AI bot speed"
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
        >
          Speed:{' '}
          <span className={speed === 'fast' ? 'text-amber-300' : 'text-emerald-300'}>
            {speed === 'fast' ? 'Fast' : 'Normal'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleLog}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
            showLog
              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
          }`}
        >
          Log ({state.log.length})
        </button>

        <button
          type="button"
          onClick={onNewGame}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-rose-950/60 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-500/40 transition-colors cursor-pointer"
        >
          New Game
        </button>
      </div>
    </header>
  );
}
