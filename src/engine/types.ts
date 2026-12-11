export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';

export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export const SUITS: readonly Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'] as const;

export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;

export interface Card {
  readonly id: string;
  readonly suit: Suit;
  readonly rank: Rank;
}

export type GamePhase = 'preGame' | 'mainGame' | 'gameOver';

export interface Player {
  readonly id: string;
  readonly index: number;
  readonly name: string;
  readonly isHuman: boolean;
  readonly hand: readonly Card[];
  readonly mainGamePile: readonly Card[];
  readonly isOut: boolean;
}

export type DuelTurn = 'attacker' | 'defender';

export interface PreGameDuel {
  readonly attackerIndex: number;
  readonly defenderIndex: number;
  readonly turn: DuelTurn;
  readonly attackerCards: readonly Card[];
  readonly defenderCards: readonly Card[];
  readonly isStalemate: boolean;
}

export interface PreGameState {
  readonly deck: readonly Card[];
  readonly trompCard: Card | null;
  readonly trompOwnerIndex: number | null;
  readonly duel: PreGameDuel;
}

export interface PlayedCard {
  readonly card: Card;
  readonly playerIndex: number;
}

export interface MainGameState {
  readonly trumpSuit: Suit;
  readonly trompCard: Card | null;
  readonly trompOwnerIndex: number;
  readonly roundNumber: number;
  readonly roundStarterIndex: number;
  readonly currentPlayerIndex: number;
  readonly roundActivePlayerCount: number;
  readonly activePile: readonly PlayedCard[];
  readonly discardPile: readonly Card[];
}

export interface GameOverState {
  readonly loserIndex: number;
  readonly skottCount: number;
}

export interface ActionLogEntry {
  readonly id: number;
  readonly phase: GamePhase;
  readonly message: string;
}

export interface GameState {
  readonly phase: GamePhase;
  readonly players: readonly Player[];
  readonly dealerIndex: number;
  readonly preGame: PreGameState | null;
  readonly mainGame: MainGameState | null;
  readonly gameOver: GameOverState | null;
  readonly log: readonly ActionLogEntry[];
}

export interface PreGamePlayCardAction {
  readonly type: 'PREGAME_PLAY_CARD';
  readonly playerIndex: number;
  readonly cardId: string;
}

export type PreGameAction = PreGamePlayCardAction;

export interface MainGamePlayCardAction {
  readonly type: 'MAIN_PLAY_CARD';
  readonly playerIndex: number;
  readonly cardId: string;
}

export interface MainGamePickUpAction {
  readonly type: 'MAIN_PICK_UP';
  readonly playerIndex: number;
}

export type MainGameAction = MainGamePlayCardAction | MainGamePickUpAction;

export type GameAction = PreGameAction | MainGameAction;

export type AIDifficulty = 'easy' | 'normal' | 'hard';

export type MatchModeType = 'single' | 'bestOf' | 'firstToSkott';

export interface MatchConfig {
  readonly mode: MatchModeType;
  readonly targetGames?: number; // Used for 'bestOf' (default 5)
  readonly skottLimit?: number; // Used for 'firstToSkott' (default 15)
}

export interface MatchPlayerStanding {
  readonly index: number;
  readonly name: string;
  readonly isHuman: boolean;
  readonly totalSkott: number;
  readonly lastGameSkott: number;
  readonly gamesLost: number;
}

export interface MatchState {
  readonly config: MatchConfig;
  readonly gamesCompleted: number;
  readonly standings: readonly MatchPlayerStanding[];
  readonly isMatchOver: boolean;
  readonly matchWinnerIndices: readonly number[];
  readonly matchLoserIndices: readonly number[];
}

export interface GameConfig {
  readonly playerCount?: number; // 3–7, default 5
  readonly humanIndex?: number; // default 0
  readonly dealerIndex?: number; // default 0
  readonly playerNames?: readonly string[];
  readonly deck?: readonly Card[]; // optional pre-ordered 52-card deck (top = index 0)
  readonly rng?: () => number; // optional RNG in [0, 1) for deterministic shuffles
}

const SUIT_SYMBOLS: Record<Suit, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
};

export function getCardId(suit: Suit, rank: Rank): string {
  return `${rank}-${suit}`;
}

export function createCard(suit: Suit, rank: Rank): Card {
  return { id: getCardId(suit, rank), suit, rank };
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(createCard(suit, rank));
    }
  }
  return deck;
}

export function shuffleDeck(cards: readonly Card[], rng: () => number = Math.random): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function formatRank(rank: Rank): string {
  switch (rank) {
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    case 14:
      return 'A';
    default:
      return String(rank);
  }
}

export function formatCard(card: Card): string {
  return `${formatRank(card.rank)}${SUIT_SYMBOLS[card.suit]}`;
}

export function appendLog(
  log: readonly ActionLogEntry[],
  phase: GamePhase,
  message: string,
): ActionLogEntry[] {
  const nextId = log.length > 0 ? log[log.length - 1]!.id + 1 : 1;
  return [...log, { id: nextId, phase, message }];
}

export function getMatchingPlayerIndices(
  players: readonly Player[],
  predicate: (player: Player) => boolean,
): number[] {
  const result: number[] = [];
  for (let i = 0; i < players.length; i++) {
    if (predicate(players[i]!)) {
      result.push(i);
    }
  }
  return result;
}

/**
 * Finds the next player clockwise after `fromIndex` matching `predicate`.
 * If `includeSelf` is true, checks `fromIndex` first before moving clockwise.
 */
export function getNextPlayerIndex(
  players: readonly Player[],
  fromIndex: number,
  predicate: (player: Player) => boolean,
  includeSelf = false,
): number | null {
  const n = players.length;
  if (n === 0) return null;
  const startOffset = includeSelf ? 0 : 1;
  const maxOffset = includeSelf ? n : n;
  for (let offset = startOffset; offset < maxOffset; offset++) {
    const idx = (fromIndex + offset) % n;
    if (predicate(players[idx]!)) {
      return idx;
    }
  }
  return null;
}
