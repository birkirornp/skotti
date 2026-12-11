import { useEffect, useRef, useState } from 'react';
import { AIDifficulty, GameState, MatchState } from '../engine/types';
import { getSortedStandings } from '../engine/match';
import { SUIT_META } from './PlayingCard';

export type GameSpeed = 'slow' | 'normal' | 'fast' | 'ultraFast';

export const SPEED_OPTIONS: readonly {
  readonly id: GameSpeed;
  readonly label: string;
  readonly shortLabel: string;
  readonly botDelayMs: number;
  readonly duelResolveDelayMs: number;
}[] = [
  { id: 'slow', label: 'Slow', shortLabel: 'Slow', botDelayMs: 2000, duelResolveDelayMs: 2200 },
  {
    id: 'normal',
    label: 'Normal',
    shortLabel: 'Norm',
    botDelayMs: 1300,
    duelResolveDelayMs: 1500,
  },
  { id: 'fast', label: 'Fast', shortLabel: 'Fast', botDelayMs: 750, duelResolveDelayMs: 1000 },
  {
    id: 'ultraFast',
    label: 'Ultra Fast',
    shortLabel: 'Ultra',
    botDelayMs: 250,
    duelResolveDelayMs: 350,
  },
];

interface PhaseBannerProps {
  state: GameState;
  match: MatchState;
  difficulty: AIDifficulty;
  speed: GameSpeed;
  onChangeSpeed: (speed: GameSpeed) => void;
  showLog: boolean;
  onToggleLog: () => void;
  onNewGame: () => void;
}

export function PhaseBanner({
  state,
  match,
  difficulty,
  speed,
  onChangeSpeed,
  showLog,
  onToggleLog,
  onNewGame,
}: PhaseBannerProps) {
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showLeaderboard) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowLeaderboard(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [showLeaderboard]);

  const trumpSuit = state.mainGame?.trumpSuit ?? null;
  const trumpMeta = trumpSuit ? SUIT_META[trumpSuit] : null;
  const sortedStandings = getSortedStandings(match);

  const currentGameNumber = match.isMatchOver
    ? match.gamesCompleted
    : match.gamesCompleted + 1;

  const matchLabel =
    match.config.mode === 'bestOf'
      ? `Game ${currentGameNumber}/${match.config.targetGames}`
      : match.config.mode === 'firstToSkott'
        ? `Game ${currentGameNumber} · Limit ${match.config.skottLimit}`
        : null;

  return (
    <header className="w-full bg-slate-950/85 backdrop-blur-md border-b border-emerald-500/20 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 z-30">
      {/* Left: Brand + Phase + Match info */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        <span className="font-black tracking-wider text-base sm:text-lg text-amber-300">
          SKOTTI
        </span>

        <div className="h-4 w-px bg-slate-700" />

        {state.phase === 'preGame' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-200 border border-amber-400/35">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            Phase 1: Pre-Game
          </span>
        )}

        {state.phase === 'mainGame' && state.mainGame && (
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-200 border border-emerald-400/35">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Phase 2 · R{state.mainGame.roundNumber}
            </span>
            {trumpMeta && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-bold border ${trumpMeta.badgeClass}`}
              >
                <span className="text-sm leading-none">{trumpMeta.symbol}</span>
                <span className="hidden sm:inline">{trumpMeta.label}</span>
              </span>
            )}
          </div>
        )}

        {state.phase === 'gameOver' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40">
            Game Over
          </span>
        )}

        <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-900 text-slate-300 border border-slate-700 capitalize">
          AI: {difficulty}
        </span>

        {matchLabel && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-950/90 text-emerald-200 border border-emerald-500/35 tabular-nums">
            {matchLabel}
          </span>
        )}
      </div>

      {/* Right: 4-Speed Segmented Control + Leaderboard + Log + New Game */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {/* 4 Speed Selector */}
        <div
          role="group"
          aria-label="Game speed"
          className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-700 p-0.5"
        >
          {SPEED_OPTIONS.map((opt) => {
            const active = speed === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={`${opt.label} (${opt.botDelayMs}ms)`}
                onClick={() => onChangeSpeed(opt.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <span className="hidden sm:inline">{opt.label}</span>
                <span className="sm:hidden">{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Mid-Match Leaderboard Popover */}
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setShowLeaderboard((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              showLeaderboard
                ? 'bg-amber-400/20 text-amber-200 border-amber-400/50'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
            }`}
          >
            Scores
          </button>

          {showLeaderboard && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-slate-950/95 backdrop-blur-md border border-emerald-400/30 shadow-2xl shadow-black/75 p-3.5 z-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  Skott Leaderboard
                </span>
                <span className="text-[11px] text-slate-400">
                  {match.config.mode === 'single'
                    ? 'Single Game'
                    : match.config.mode === 'bestOf'
                      ? `Best of ${match.config.targetGames}`
                      : `Limit: ${match.config.skottLimit} Skott`}
                </span>
              </div>

              <div className="space-y-1">
                {sortedStandings.map((entry, rankIdx) => {
                  const limit = match.config.skottLimit;
                  const nearLimit =
                    match.config.mode === 'firstToSkott' &&
                    limit !== undefined &&
                    entry.totalSkott >= Math.ceil(limit * 0.7);
                  return (
                    <div
                      key={entry.index}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border ${
                        entry.isHuman
                          ? 'bg-amber-400/10 border-amber-400/30 text-amber-100'
                          : 'bg-slate-900/80 border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-bold text-slate-400 w-4 tabular-nums">
                          #{rankIdx + 1}
                        </span>
                        <span className="font-semibold truncate">{entry.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span
                          className={`font-extrabold ${
                            nearLimit ? 'text-rose-400' : 'text-emerald-200'
                          }`}
                        >
                          {entry.totalSkott} Skott
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>Lower Skott is better</span>
                <span>{match.gamesCompleted} completed</span>
              </div>
            </div>
          )}
        </div>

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
          New Match
        </button>
      </div>
    </header>
  );
}
