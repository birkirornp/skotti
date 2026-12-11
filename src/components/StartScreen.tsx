import { useState } from 'react';
import { createCard } from '../engine/types';
import { PlayingCard } from './PlayingCard';

interface StartScreenProps {
  defaultPlayerCount?: number;
  onStart: (playerCount: number) => void;
}

const PLAYER_COUNTS = [3, 4, 5, 6, 7] as const;

export function StartScreen({ defaultPlayerCount = 5, onStart }: StartScreenProps) {
  const [playerCount, setPlayerCount] = useState<number>(defaultPlayerCount);

  return (
    <div className="min-h-screen felt-table flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg rounded-3xl bg-slate-950/75 backdrop-blur-md border border-emerald-400/25 shadow-2xl shadow-black/60 p-6 sm:p-8">
        {/* Decorative cards + Title */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center justify-center -space-x-4 mb-5">
            <PlayingCard
              card={createCard('spades', 14)}
              size="sm"
              className="-rotate-12 shadow-xl"
            />
            <PlayingCard
              card={createCard('hearts', 13)}
              size="sm"
              isTrump
              className="z-10 -translate-y-1.5 shadow-xl"
            />
            <PlayingCard
              card={createCard('diamonds', 12)}
              size="sm"
              className="rotate-12 shadow-xl"
            />
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
            SKOTTI
          </h1>
          <p className="mt-1.5 text-sm text-emerald-200/80">
            Two-phase trick &amp; duel card game — empty your hand, avoid the Skott.
          </p>
        </div>

        {/* Player count picker */}
        <div className="mt-7">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
              Table Size
            </span>
            <span className="text-xs font-medium text-slate-300">
              You + {playerCount - 1} AI Bots
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {PLAYER_COUNTS.map((count) => {
              const active = count === playerCount;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => setPlayerCount(count)}
                  className={`py-3 rounded-xl font-bold text-lg border transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-lg shadow-emerald-500/30 scale-[1.03]'
                      : 'bg-slate-900/80 text-slate-200 border-slate-700/80 hover:border-emerald-400/50 hover:bg-slate-800/80'
                  }`}
                >
                  {count}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick rules overview */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/20 p-3.5">
            <div className="font-bold text-amber-300 mb-1">Phase 1 · Pre-Game</div>
            <p className="text-slate-300 leading-relaxed">
              Duel clockwise by rank only. Winners collect cards into their Phase 2 hand; the last
              deck card becomes the hidden <span className="text-amber-200 font-semibold">Tromp</span>.
            </p>
          </div>
          <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/20 p-3.5">
            <div className="font-bold text-emerald-300 mb-1">Phase 2 · Main Game</div>
            <p className="text-slate-300 leading-relaxed">
              Beat the top card (same suit higher or trump anytime) or pick up the pile. Close the
              circle to discard. Last player left loses!
            </p>
          </div>
        </div>

        {/* Start button */}
        <button
          type="button"
          onClick={() => onStart(playerCount)}
          className="mt-7 w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-base tracking-wide shadow-lg shadow-amber-500/25 transition-all active:scale-[0.99] cursor-pointer"
        >
          Start Game ({playerCount} Players)
        </button>
      </div>
    </div>
  );
}
