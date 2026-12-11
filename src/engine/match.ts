import {
  MatchConfig,
  MatchPlayerStanding,
  MatchState,
  Player,
} from './types';

export const DEFAULT_BEST_OF_GAMES = 5;
export const DEFAULT_SKOTT_LIMIT = 15;

export function createMatchState(
  config: MatchConfig,
  players: readonly Pick<Player, 'index' | 'name' | 'isHuman'>[],
): MatchState {
  if (players.length < 3 || players.length > 7) {
    throw new Error(`Match requires 3 to 7 players, got ${players.length}`);
  }

  const normalizedConfig: MatchConfig =
    config.mode === 'bestOf'
      ? {
          mode: 'bestOf',
          targetGames: Math.max(1, Math.floor(config.targetGames ?? DEFAULT_BEST_OF_GAMES)),
        }
      : config.mode === 'firstToSkott'
        ? {
            mode: 'firstToSkott',
            skottLimit: Math.max(1, Math.floor(config.skottLimit ?? DEFAULT_SKOTT_LIMIT)),
          }
        : { mode: 'single' };

  const standings: MatchPlayerStanding[] = players.map((p) => ({
    index: p.index,
    name: p.name,
    isHuman: p.isHuman,
    totalSkott: 0,
    lastGameSkott: 0,
    gamesLost: 0,
  }));

  return {
    config: normalizedConfig,
    gamesCompleted: 0,
    standings,
    isMatchOver: false,
    matchWinnerIndices: [],
    matchLoserIndices: [],
  };
}

export function recordMatchGameResult(
  match: MatchState,
  loserIndex: number,
  skottCount: number,
): MatchState {
  if (match.isMatchOver) {
    throw new Error('Cannot record a game result on an already completed match');
  }
  if (loserIndex < 0 || loserIndex >= match.standings.length) {
    throw new Error(`Invalid loserIndex: ${loserIndex}`);
  }
  if (skottCount < 0) {
    throw new Error(`skottCount cannot be negative: ${skottCount}`);
  }

  const standings: MatchPlayerStanding[] = match.standings.map((entry) =>
    entry.index === loserIndex
      ? {
          ...entry,
          totalSkott: entry.totalSkott + skottCount,
          lastGameSkott: skottCount,
          gamesLost: entry.gamesLost + 1,
        }
      : {
          ...entry,
          lastGameSkott: 0,
        },
  );

  const gamesCompleted = match.gamesCompleted + 1;
  const { config } = match;

  let isMatchOver = false;
  if (config.mode === 'single') {
    isMatchOver = gamesCompleted >= 1;
  } else if (config.mode === 'bestOf') {
    isMatchOver = gamesCompleted >= (config.targetGames ?? DEFAULT_BEST_OF_GAMES);
  } else if (config.mode === 'firstToSkott') {
    const limit = config.skottLimit ?? DEFAULT_SKOTT_LIMIT;
    isMatchOver = standings.some((s) => s.totalSkott >= limit);
  }

  let matchWinnerIndices: number[] = [];
  let matchLoserIndices: number[] = [];

  if (isMatchOver) {
    const minSkott = Math.min(...standings.map((s) => s.totalSkott));
    const maxSkott = Math.max(...standings.map((s) => s.totalSkott));
    matchWinnerIndices = standings
      .filter((s) => s.totalSkott === minSkott)
      .map((s) => s.index);
    matchLoserIndices = standings
      .filter((s) => s.totalSkott === maxSkott)
      .map((s) => s.index);
  }

  return {
    ...match,
    gamesCompleted,
    standings,
    isMatchOver,
    matchWinnerIndices,
    matchLoserIndices,
  };
}

/**
 * Returns standings sorted from lowest (best) total Skott to highest (worst).
 */
export function getSortedStandings(match: MatchState): MatchPlayerStanding[] {
  return [...match.standings].sort((a, b) => {
    if (a.totalSkott !== b.totalSkott) return a.totalSkott - b.totalSkott;
    if (a.gamesLost !== b.gamesLost) return a.gamesLost - b.gamesLost;
    if (a.lastGameSkott !== b.lastGameSkott) return a.lastGameSkott - b.lastGameSkott;
    return a.index - b.index;
  });
}
