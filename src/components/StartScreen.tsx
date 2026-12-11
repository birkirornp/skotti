import { useEffect, useState } from 'react';
import {
  AIDifficulty,
  MatchConfig,
  MatchModeType,
  createCard,
} from '../engine/types';
import { DEFAULT_BEST_OF_GAMES, DEFAULT_SKOTT_LIMIT } from '../engine/match';
import { PlayingCard } from './PlayingCard';

export interface StartGameSettings {
  readonly playerCount: number;
  readonly difficulty: AIDifficulty;
  readonly matchConfig: MatchConfig;
  readonly playerNames: readonly string[];
}

interface StartScreenProps {
  initialSettings?: Partial<StartGameSettings>;
  onStart: (settings: StartGameSettings) => void;
}

const PLAYER_COUNTS = [3, 4, 5, 6, 7] as const;
const MAX_PLAYERS = 7;
const NAMES_STORAGE_KEY = 'skotti-custom-names-v1';

const DIFFICULTIES: readonly { id: AIDifficulty; label: string; hint: string }[] = [
  { id: 'easy', label: 'Easy', hint: 'Casual plays' },
  { id: 'normal', label: 'Normal', hint: 'Balanced' },
  { id: 'hard', label: 'Hard', hint: 'Sharp & tactical' },
];

const MATCH_MODES: readonly { id: MatchModeType; label: string; desc: string }[] = [
  { id: 'single', label: 'Single Game', desc: 'One full game' },
  { id: 'bestOf', label: 'Best of X', desc: 'Lowest Skott wins' },
  { id: 'firstToSkott', label: 'Skott Limit', desc: 'First to X loses' },
];

function defaultNameForSlot(index: number): string {
  return index === 0 ? 'You' : `Bot ${index}`;
}

function loadSavedNames(): string[] {
  const defaults = Array.from({ length: MAX_PLAYERS }, (_, i) => defaultNameForSlot(i));
  try {
    const raw = window.localStorage.getItem(NAMES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    return defaults.map((fallback, i) =>
      typeof parsed[i] === 'string' ? parsed[i] : fallback,
    );
  } catch {
    return defaults;
  }
}

export function StartScreen({ initialSettings, onStart }: StartScreenProps) {
  const [playerCount, setPlayerCount] = useState<number>(
    initialSettings?.playerCount ?? 5,
  );
  const [difficulty, setDifficulty] = useState<AIDifficulty>(
    initialSettings?.difficulty ?? 'normal',
  );
  const [matchMode, setMatchMode] = useState<MatchModeType>(
    initialSettings?.matchConfig?.mode ?? 'single',
  );
  const [targetGames, setTargetGames] = useState<number>(
    initialSettings?.matchConfig?.targetGames ?? DEFAULT_BEST_OF_GAMES,
  );
  const [skottLimit, setSkottLimit] = useState<number>(
    initialSettings?.matchConfig?.skottLimit ?? DEFAULT_SKOTT_LIMIT,
  );
  const [nameSlots, setNameSlots] = useState<string[]>(() => {
    const saved = loadSavedNames();
    if (initialSettings?.playerNames) {
      return saved.map((name, i) => initialSettings.playerNames?.[i] ?? name);
    }
    return saved;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(NAMES_STORAGE_KEY, JSON.stringify(nameSlots));
    } catch {
      // Ignore storage quota/private mode errors
    }
  }, [nameSlots]);

  const handleNameChange = (index: number, value: string) => {
    setNameSlots((prev) => prev.map((n, i) => (i === index ? value : n)));
  };

  const handleResetNames = () => {
    setNameSlots(Array.from({ length: MAX_PLAYERS }, (_, i) => defaultNameForSlot(i)));
  };

  const handleSubmit = () => {
    const matchConfig: MatchConfig =
      matchMode === 'bestOf'
        ? { mode: 'bestOf', targetGames }
        : matchMode === 'firstToSkott'
          ? { mode: 'firstToSkott', skottLimit }
          : { mode: 'single' };

    const resolvedNames = Array.from({ length: playerCount }, (_, i) => {
      const trimmed = (nameSlots[i] ?? '').trim();
      return trimmed.length > 0 ? trimmed : defaultNameForSlot(i);
    });

    onStart({
      playerCount,
      difficulty,
      matchConfig,
      playerNames: resolvedNames,
    });
  };

  return (
    <div className="min-h-screen felt-table flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl bg-slate-950/80 backdrop-blur-md border border-emerald-400/25 shadow-2xl shadow-black/60 p-5 sm:p-7">
        {/* Decorative cards + Title */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center justify-center -space-x-4 mb-4">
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

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            SKOTTI
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-emerald-200/80">
            Two-phase trick &amp; duel card game — empty your hand, avoid the Skott.
          </p>
        </div>

        {/* Settings Grid */}
        <div className="mt-6 space-y-5">
          {/* Row 1: Players & Difficulty */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Table Size */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
                  Table Size
                </span>
                <span className="text-xs font-medium text-slate-300">
                  1 Human + {playerCount - 1} Bots
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {PLAYER_COUNTS.map((count) => {
                  const active = count === playerCount;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPlayerCount(count)}
                      className={`py-2.5 rounded-xl font-bold text-base border transition-all cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-lg shadow-emerald-500/25'
                          : 'bg-slate-900/80 text-slate-200 border-slate-700/80 hover:border-emerald-400/50 hover:bg-slate-800/80'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AI Difficulty */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
                  AI Difficulty
                </span>
                <span className="text-xs font-medium text-slate-400 capitalize">
                  {difficulty}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {DIFFICULTIES.map((opt) => {
                  const active = difficulty === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDifficulty(opt.id)}
                      className={`py-2 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                        active
                          ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg shadow-amber-400/25'
                          : 'bg-slate-900/80 text-slate-200 border-slate-700/80 hover:border-amber-400/45 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{opt.label}</div>
                      <div
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'text-slate-900/80 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Match Mode */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
                Match Mode
              </span>
              <span className="text-xs text-slate-400">
                {matchMode === 'single'
                  ? 'Single standalone game'
                  : matchMode === 'bestOf'
                    ? `Lowest total Skott after ${targetGames} games wins`
                    : `First player to reach ${skottLimit} Skott loses`}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {MATCH_MODES.map((opt) => {
                const active = matchMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMatchMode(opt.id)}
                    className={`py-2.5 px-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400 shadow-md shadow-emerald-500/15'
                        : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:border-emerald-400/40 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{opt.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* Match mode parameter control */}
            {matchMode === 'bestOf' && (
              <div className="mt-2.5 rounded-xl bg-slate-900/80 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-4">
                <label
                  htmlFor="best-of-games"
                  className="text-xs font-semibold text-slate-200 shrink-0"
                >
                  Number of Games: <strong className="text-emerald-300">{targetGames}</strong>
                </label>
                <input
                  id="best-of-games"
                  type="range"
                  min={3}
                  max={10}
                  step={1}
                  value={targetGames}
                  onChange={(e) => setTargetGames(Number(e.target.value))}
                  className="flex-1 accent-emerald-400 cursor-pointer"
                />
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">3–10</span>
              </div>
            )}

            {matchMode === 'firstToSkott' && (
              <div className="mt-2.5 rounded-xl bg-slate-900/80 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-4">
                <label
                  htmlFor="skott-limit"
                  className="text-xs font-semibold text-slate-200 shrink-0"
                >
                  Skott Limit: <strong className="text-rose-300">{skottLimit}</strong>
                </label>
                <input
                  id="skott-limit"
                  type="range"
                  min={10}
                  max={30}
                  step={1}
                  value={skottLimit}
                  onChange={(e) => setSkottLimit(Number(e.target.value))}
                  className="flex-1 accent-rose-400 cursor-pointer"
                />
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">10–30</span>
              </div>
            )}
          </div>

          {/* Row 3: Custom Player & AI Names */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90">
                Player Names
              </span>
              <button
                type="button"
                onClick={handleResetNames}
                className="text-[11px] font-semibold text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
              >
                Reset defaults
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {Array.from({ length: playerCount }).map((_, idx) => (
                <label key={idx} className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {idx === 0 ? 'You (Human)' : `AI Seat ${idx}`}
                  </span>
                  <input
                    type="text"
                    maxLength={18}
                    value={nameSlots[idx] ?? ''}
                    placeholder={defaultNameForSlot(idx)}
                    onChange={(e) => handleNameChange(idx, e.target.value)}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 border outline-none transition-colors ${
                      idx === 0
                        ? 'border-amber-400/50 text-amber-100 focus:border-amber-300'
                        : 'border-slate-700 text-slate-100 focus:border-emerald-400'
                    }`}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Start button */}
        <button
          type="button"
          onClick={handleSubmit}
          className="mt-6 w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-base tracking-wide shadow-lg shadow-amber-500/25 transition-all active:scale-[0.99] cursor-pointer"
        >
          Start {matchMode === 'single' ? 'Game' : 'Match'} ({playerCount} Players ·{' '}
          {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} AI)
        </button>
      </div>
    </div>
  );
}
