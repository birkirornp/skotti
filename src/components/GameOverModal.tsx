import { GameState, MatchState } from '../engine/types';
import { getSortedStandings } from '../engine/match';
import { PlayingCard } from './PlayingCard';

interface GameOverModalProps {
  state: GameState;
  match: MatchState;
  onNextGame: () => void;
  onPlayAgain: () => void;
  onChangeSettings: () => void;
}

export function GameOverModal({
  state,
  match,
  onNextGame,
  onPlayAgain,
  onChangeSettings,
}: GameOverModalProps) {
  if (state.phase !== 'gameOver' || !state.gameOver) return null;

  const { loserIndex, skottCount } = state.gameOver;
  const loser = state.players[loserIndex]!;
  const humanLostGame = loser.isHuman;
  const sortedStandings = getSortedStandings(match);
  const isMultiGameMatch = match.config.mode !== 'single';

  const winnerNames = match.matchWinnerIndices
    .map((idx) => match.standings[idx]?.name)
    .filter(Boolean)
    .join(' & ');
  const matchLoserNames = match.matchLoserIndices
    .map((idx) => match.standings[idx]?.name)
    .filter(Boolean)
    .join(' & ');

  const humanWonMatch = match.matchWinnerIndices.includes(0);
  const humanLostMatch = match.matchLoserIndices.includes(0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-emerald-400/35 shadow-2xl shadow-black/80 p-5 sm:p-6 text-center my-auto">
        {/* Top status pill */}
        <span
          className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border ${
            match.isMatchOver && isMultiGameMatch
              ? humanWonMatch
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                : humanLostMatch
                  ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                  : 'bg-amber-400/20 text-amber-200 border-amber-400/50'
              : humanLostGame
                ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
          }`}
        >
          {match.isMatchOver && isMultiGameMatch
            ? 'Match Complete'
            : isMultiGameMatch
              ? `Game ${match.gamesCompleted} Complete`
              : humanLostGame
                ? 'You Got Skotti!'
                : 'You Are Safe!'}
        </span>

        {/* Heading */}
        <h2 className="mt-2.5 text-2xl sm:text-3xl font-black text-white">
          {match.isMatchOver && isMultiGameMatch ? 'Final Match Results' : 'Game Over'}
        </h2>

        {/* This game's loser summary */}
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-sm text-slate-300">
          <span>
            <strong className="text-rose-300">{loser.name}</strong> lost this game with
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/45 text-rose-100 font-black tabular-nums">
            +{skottCount} Skott
          </span>
        </div>

        {/* Final Match Over Banner for Multi-Game Matches */}
        {match.isMatchOver && isMultiGameMatch && (
          <div className="mt-4 rounded-2xl bg-amber-400/10 border border-amber-400/35 px-4 py-3 text-xs sm:text-sm space-y-1">
            {match.config.mode === 'bestOf' ? (
              <>
                <div className="font-extrabold text-amber-200">
                  🏆 Match Winner{match.matchWinnerIndices.length > 1 ? 's' : ''}: {winnerNames}
                </div>
                <div className="text-slate-300 text-xs">
                  Finished all {match.config.targetGames} games · Lowest total Skott wins!
                </div>
              </>
            ) : (
              <>
                <div className="font-extrabold text-rose-300">
                  💥 {matchLoserNames} hit the {match.config.skottLimit} Skott limit and lost the
                  match!
                </div>
                <div className="text-emerald-200 text-xs font-semibold">
                  🏆 Best Standing: {winnerNames}
                </div>
              </>
            )}
          </div>
        )}

        {/* Loser's leftover cards */}
        {loser.hand.length > 0 && (
          <div className="mt-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              {loser.name}&apos;s Remaining Cards ({skottCount})
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1 max-h-24 overflow-y-auto py-0.5">
              {loser.hand.map((card) => (
                <PlayingCard key={card.id} card={card} size="xs" />
              ))}
            </div>
          </div>
        )}

        {/* Cumulative Skott Leaderboard */}
        <div className="mt-4 rounded-2xl bg-slate-900/90 border border-slate-800 p-3 text-left">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              Skott Leaderboard
            </span>
            <span className="text-[11px] text-slate-400">
              {match.config.mode === 'bestOf'
                ? `Game ${match.gamesCompleted} of ${match.config.targetGames}`
                : match.config.mode === 'firstToSkott'
                  ? `Limit: ${match.config.skottLimit} Skott`
                  : 'Lowest is best'}
            </span>
          </div>

          <div className="space-y-1.5">
            {sortedStandings.map((entry, idx) => {
              const hitLimit =
                match.config.mode === 'firstToSkott' &&
                match.config.skottLimit !== undefined &&
                entry.totalSkott >= match.config.skottLimit;
              const isWinner = match.isMatchOver && match.matchWinnerIndices.includes(entry.index);

              return (
                <div
                  key={entry.index}
                  className={`flex items-center justify-between px-3 py-1.5 rounded-xl text-xs border ${
                    hitLimit
                      ? 'bg-rose-500/15 border-rose-400/50 text-rose-100'
                      : isWinner && isMultiGameMatch
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                        : entry.isHuman
                          ? 'bg-amber-400/10 border-amber-400/35 text-amber-100'
                          : 'bg-slate-950/75 border-slate-800 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-black text-slate-400 w-5 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-bold truncate">{entry.name}</span>
                    {isWinner && isMultiGameMatch && (
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-400/20 text-emerald-200">
                        Winner
                      </span>
                    )}
                    {hitLimit && (
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200">
                        Limit Hit
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                    {entry.lastGameSkott > 0 ? (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-500/20 text-rose-200 border border-rose-400/35">
                        +{entry.lastGameSkott}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-emerald-300/80">Safe</span>
                    )}

                    <span className="font-black text-sm text-white min-w-[3.75rem] text-right">
                      {entry.totalSkott}
                      {match.config.mode === 'firstToSkott' && match.config.skottLimit
                        ? `/${match.config.skottLimit}`
                        : ' Sk'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
          {!match.isMatchOver ? (
            <button
              type="button"
              onClick={onNextGame}
              className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
            >
              Next Game (Game {match.gamesCompleted + 1})
            </button>
          ) : (
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/25 transition-all cursor-pointer"
            >
              {isMultiGameMatch ? 'Play New Match' : 'Play Again'}
            </button>
          )}

          <button
            type="button"
            onClick={onChangeSettings}
            className="sm:w-auto py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm border border-slate-700 transition-colors cursor-pointer"
          >
            Settings
          </button>
        </div>
      </div>
    </div>
  );
}
