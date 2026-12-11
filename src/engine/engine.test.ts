import { describe, expect, it } from 'vitest';
import {
  Card,
  GameState,
  Player,
  Suit,
  createCard,
  createDeck,
} from './types';
import {
  applyPreGameAction,
  createInitialGameState,
  getCurrentPreGamePlayerIndex,
  getLegalPreGameCards,
} from './preGame';
import {
  applyMainGameAction,
  canBeatCard,
  canPickUpPile,
  getLegalMainGameCards,
  isEndPlayerTurn,
} from './mainGame';
import {
  chooseBotAction,
  chooseMainGameAction,
  choosePreGameAction,
} from './ai';
import {
  createMatchState,
  getSortedStandings,
  recordMatchGameResult,
} from './match';

/**
 * Deterministic PRNG (Mulberry32) for reproducible simulation tests.
 */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Helper to assert strict 52-card conservation across the entire GameState.
 */
function assert52CardConservation(state: GameState): void {
  const allCards: Card[] = [];

  for (const player of state.players) {
    allCards.push(...player.hand, ...player.mainGamePile);
  }

  if (state.preGame) {
    allCards.push(
      ...state.preGame.deck,
      ...state.preGame.duel.attackerCards,
      ...state.preGame.duel.defenderCards,
    );
    if (state.preGame.trompCard) {
      allCards.push(state.preGame.trompCard);
    }
  }

  if (state.mainGame) {
    allCards.push(
      ...state.mainGame.activePile.map((e) => e.card),
      ...state.mainGame.discardPile,
    );
  }

  if (state.phase !== 'gameOver') {
    expect(allCards).toHaveLength(52);
    const uniqueIds = new Set(allCards.map((c) => c.id));
    expect(uniqueIds.size).toBe(52);
  }
}

/**
 * Builds a synthetic Phase 1 GameState for targeted edge-case testing.
 */
function buildPreGameState(params: {
  hands: Card[][];
  piles?: Card[][];
  deck?: Card[];
  trompCard?: Card | null;
  trompOwnerIndex?: number | null;
  attackerIndex?: number;
  defenderIndex?: number;
  dealerIndex?: number;
}): GameState {
  const players: Player[] = params.hands.map((hand, index) => ({
    id: `player-${index}`,
    index,
    name: `P${index}`,
    isHuman: index === 0,
    hand,
    mainGamePile: params.piles?.[index] ?? [],
    isOut: false,
  }));

  return {
    phase: 'preGame',
    players,
    dealerIndex: params.dealerIndex ?? 0,
    preGame: {
      deck: params.deck ?? [],
      trompCard: params.trompCard ?? null,
      trompOwnerIndex: params.trompOwnerIndex ?? null,
      duel: {
        attackerIndex: params.attackerIndex ?? 1,
        defenderIndex: params.defenderIndex ?? 2,
        turn: 'attacker',
        attackerCards: [],
        defenderCards: [],
        isStalemate: false,
      },
    },
    mainGame: null,
    gameOver: null,
    log: [],
  };
}

/**
 * Builds a synthetic Phase 2 GameState for targeted edge-case testing.
 */
function buildMainGameState(params: {
  hands: Card[][];
  trumpSuit: Suit;
  starterIndex?: number;
  currentPlayerIndex?: number;
  trompOwnerIndex?: number;
  roundActivePlayerCount?: number;
  activePile?: { card: Card; playerIndex: number }[];
  discardPile?: Card[];
}): GameState {
  const players: Player[] = params.hands.map((hand, index) => ({
    id: `player-${index}`,
    index,
    name: `P${index}`,
    isHuman: index === 0,
    hand,
    mainGamePile: [],
    isOut: hand.length === 0,
  }));

  const activeCount =
    params.roundActivePlayerCount ?? players.filter((p) => !p.isOut).length;
  const starter = params.starterIndex ?? 0;

  return {
    phase: 'mainGame',
    players,
    dealerIndex: 0,
    preGame: null,
    mainGame: {
      trumpSuit: params.trumpSuit,
      trompCard: createCard(params.trumpSuit, 2),
      trompOwnerIndex: params.trompOwnerIndex ?? starter,
      roundNumber: 1,
      roundStarterIndex: starter,
      currentPlayerIndex: params.currentPlayerIndex ?? starter,
      roundActivePlayerCount: activeCount,
      activePile: params.activePile ?? [],
      discardPile: params.discardPile ?? [],
    },
    gameOver: null,
    log: [],
  };
}

describe('Core Setup & Deal', () => {
  it('deals 3 cards to each player and leaves the rest in the deck (default 5 players)', () => {
    const state = createInitialGameState({ rng: createSeededRng(42) });

    expect(state.phase).toBe('preGame');
    expect(state.players).toHaveLength(5);
    for (const p of state.players) {
      expect(p.hand).toHaveLength(3);
      expect(p.mainGamePile).toHaveLength(0);
      expect(p.isOut).toBe(false);
    }
    expect(state.preGame?.deck).toHaveLength(52 - 15);
    expect(state.preGame?.trompCard).toBeNull();
    expect(state.preGame?.duel.attackerIndex).toBe(1);
    expect(state.preGame?.duel.defenderIndex).toBe(2);
    assert52CardConservation(state);
  });

  it('supports 3 to 7 players and rejects invalid player counts', () => {
    for (const count of [3, 4, 5, 6, 7]) {
      const state = createInitialGameState({ playerCount: count, rng: createSeededRng(count) });
      expect(state.players).toHaveLength(count);
      expect(state.preGame?.deck).toHaveLength(52 - count * 3);
      assert52CardConservation(state);
    }

    expect(() => createInitialGameState({ playerCount: 2 })).toThrow();
    expect(() => createInitialGameState({ playerCount: 8 })).toThrow();
  });

  it('wraps starting attacker and defender clockwise from dealerIndex', () => {
    const state = createInitialGameState({
      playerCount: 5,
      dealerIndex: 4,
      rng: createSeededRng(7),
    });
    expect(state.preGame?.duel.attackerIndex).toBe(0);
    expect(state.preGame?.duel.defenderIndex).toBe(1);
  });

  it('never mutates previous GameState when applying actions', () => {
    const initial = createInitialGameState({ playerCount: 4, rng: createSeededRng(99) });
    const snapshot = structuredClone(initial);

    const attackerIdx = getCurrentPreGamePlayerIndex(initial)!;
    const cardId = initial.players[attackerIdx]!.hand[0]!.id;
    const next = applyPreGameAction(initial, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: attackerIdx,
      cardId,
    });

    expect(initial).toEqual(snapshot);
    expect(next).not.toBe(initial);
    expect(next.players[attackerIdx]!.hand).toHaveLength(2);
  });
});

describe('Phase 1: Pre-Game Rules & Edge Cases', () => {
  it('ignores suits (rank only), allows Defender to freely play lower card, draws immediately, and keeps same Defender when Attacker wins', () => {
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3), createCard('clubs', 4)],
        [createCard('hearts', 10), createCard('spades', 5), createCard('diamonds', 6)],
        // Defender holds Ace (14) AND a 4, freely chooses the 4!
        [createCard('spades', 14), createCard('diamonds', 4), createCard('clubs', 8)],
      ],
      deck: [
        createCard('hearts', 7),
        createCard('clubs', 9),
        createCard('spades', 12),
        createCard('diamonds', 13),
      ],
      attackerIndex: 1,
      defenderIndex: 2,
    });

    // Defender has all 3 cards legal (not forced to play higher)
    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 10).id,
    });
    expect(getLegalPreGameCards(next, 2)).toHaveLength(3);

    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('diamonds', 4).id,
    });

    // Attacker (P1) won 10 vs 4
    expect(next.players[1]!.mainGamePile.map((c) => c.id)).toEqual([
      createCard('hearts', 10).id,
      createCard('diamonds', 4).id,
    ]);
    expect(next.players[2]!.mainGamePile).toHaveLength(0);

    // Immediate draw kept both hands at 3 (deck shrunk from 4 to 2)
    expect(next.players[1]!.hand).toHaveLength(3);
    expect(next.players[2]!.hand).toHaveLength(3);
    expect(next.players[1]!.hand.some((c) => c.id === createCard('hearts', 7).id)).toBe(true);
    expect(next.players[2]!.hand.some((c) => c.id === createCard('clubs', 9).id)).toBe(true);
    expect(next.preGame?.deck).toHaveLength(2);

    // Attacker continues dueling the SAME Defender
    expect(next.preGame?.duel.attackerIndex).toBe(1);
    expect(next.preGame?.duel.defenderIndex).toBe(2);
    expect(next.preGame?.duel.turn).toBe('attacker');
  });

  it('makes Defender the new Attacker against next active player clockwise when Defender wins', () => {
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3), createCard('clubs', 4)],
        [createCard('hearts', 5), createCard('spades', 6), createCard('diamonds', 7)],
        [createCard('spades', 11), createCard('diamonds', 4), createCard('clubs', 8)],
      ],
      deck: [
        createCard('hearts', 9),
        createCard('clubs', 10),
        createCard('spades', 12),
      ],
      attackerIndex: 1,
      defenderIndex: 2,
    });

    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 5).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 11).id,
    });

    expect(next.players[2]!.mainGamePile).toHaveLength(2);
    // P2 becomes Attacker, next active clockwise is P0
    expect(next.preGame?.duel.attackerIndex).toBe(2);
    expect(next.preGame?.duel.defenderIndex).toBe(0);
    expect(next.preGame?.duel.turn).toBe('attacker');
  });

  it('handles Stalemate (Tie): draws immediately, accumulates duel pile, and winner takes all cards', () => {
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3), createCard('clubs', 4)],
        [createCard('hearts', 8), createCard('spades', 13), createCard('diamonds', 5)],
        [createCard('clubs', 8), createCard('diamonds', 6), createCard('spades', 9)],
      ],
      deck: [
        createCard('hearts', 10),
        createCard('diamonds', 11),
        createCard('clubs', 12),
        createCard('spades', 14),
        createCard('hearts', 2),
      ],
      attackerIndex: 1,
      defenderIndex: 2,
    });

    // Pair 1: 8 vs 8 (Tie!)
    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 8).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('clubs', 8).id,
    });

    expect(next.preGame?.duel.isStalemate).toBe(true);
    expect(next.preGame?.duel.attackerCards).toHaveLength(1);
    expect(next.preGame?.duel.defenderCards).toHaveLength(1);
    expect(next.preGame?.duel.turn).toBe('attacker');
    // Both drew immediately despite tie
    expect(next.players[1]!.hand).toHaveLength(3);
    expect(next.players[2]!.hand).toHaveLength(3);
    expect(next.preGame?.deck).toHaveLength(3);

    // Pair 2: P1 plays K(13), P2 plays 9 -> P1 wins ALL 4 cards!
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('spades', 13).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 9).id,
    });

    expect(next.preGame?.duel.isStalemate).toBe(false);
    expect(next.players[1]!.mainGamePile).toHaveLength(4);
    expect(next.players[2]!.mainGamePile).toHaveLength(0);
    // P1 keeps attacking P2
    expect(next.preGame?.duel.attackerIndex).toBe(1);
    expect(next.preGame?.duel.defenderIndex).toBe(2);
  });

  it('handles Stalemate Out-of-Cards edge case: each player takes back only the cards they personally played', () => {
    // Deck is empty, tromp already claimed. P1 has 1 card left, P2 has 2 cards, P0 has 2 cards.
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3)],
        [createCard('hearts', 9)], // Attacker's last card!
        [createCard('spades', 9), createCard('diamonds', 4)],
      ],
      deck: [],
      trompCard: createCard('hearts', 14),
      trompOwnerIndex: 0,
      attackerIndex: 1,
      defenderIndex: 2,
    });

    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 9).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 9).id,
    });

    // P1 has 0 cards left -> stalemate cannot continue -> each takes back their own played card
    expect(next.phase).toBe('preGame');
    expect(next.players[1]!.mainGamePile.map((c) => c.id)).toEqual([createCard('hearts', 9).id]);
    expect(next.players[2]!.mainGamePile.map((c) => c.id)).toEqual([createCard('spades', 9).id]);
    // P1 is out of cards, so P2 becomes Attacker against P0
    expect(next.preGame?.duel.attackerIndex).toBe(2);
    expect(next.preGame?.duel.defenderIndex).toBe(0);
  });

  it('handles multi-round Stalemate Out-of-Cards where BOTH players run out on the 2nd tie', () => {
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3)],
        [createCard('hearts', 7), createCard('diamonds', 10)],
        [createCard('spades', 7), createCard('clubs', 10)],
        [createCard('hearts', 4)],
      ],
      deck: [],
      trompCard: createCard('spades', 14),
      trompOwnerIndex: 0,
      attackerIndex: 1,
      defenderIndex: 2,
    });

    // Tie 1: 7 vs 7
    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 7).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 7).id,
    });
    expect(next.preGame?.duel.isStalemate).toBe(true);

    // Tie 2: 10 vs 10 (both players now have 0 cards left!)
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('diamonds', 10).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('clubs', 10).id,
    });

    expect(next.players[1]!.mainGamePile.map((c) => c.id)).toEqual([
      createCard('hearts', 7).id,
      createCard('diamonds', 10).id,
    ]);
    expect(next.players[2]!.mainGamePile.map((c) => c.id)).toEqual([
      createCard('spades', 7).id,
      createCard('clubs', 10).id,
    ]);
    // Both P1 & P2 empty -> next active clockwise after P2 is P3, then P0
    expect(next.preGame?.duel.attackerIndex).toBe(3);
    expect(next.preGame?.duel.defenderIndex).toBe(0);
  });

  it('claims the last card ("Tromp") face-down without putting it into hand when deck has 2 cards (Defender claims)', () => {
    const tromp = createCard('hearts', 14);
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3), createCard('clubs', 4)],
        [createCard('hearts', 10), createCard('spades', 5), createCard('diamonds', 6)],
        [createCard('spades', 3), createCard('diamonds', 4), createCard('clubs', 8)],
      ],
      deck: [createCard('clubs', 11), tromp], // 2 cards left: Attacker draws J♣, Defender claims A♥ as Tromp!
      attackerIndex: 1,
      defenderIndex: 2,
    });

    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 10).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 3).id,
    });

    expect(next.preGame?.deck).toHaveLength(0);
    expect(next.preGame?.trompCard).toEqual(tromp);
    expect(next.preGame?.trompOwnerIndex).toBe(2);
    // Attacker drew J♣ -> hand size 3; Defender claimed tromp -> NOT in hand (hand size 2)
    expect(next.players[1]!.hand).toHaveLength(3);
    expect(next.players[2]!.hand).toHaveLength(2);
    expect(next.players[2]!.hand.some((c) => c.id === tromp.id)).toBe(false);
  });

  it('claims the last card ("Tromp") by Attacker when deck has 1 card before duel', () => {
    const tromp = createCard('diamonds', 12);
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3), createCard('clubs', 4)],
        [createCard('hearts', 10), createCard('spades', 5), createCard('diamonds', 6)],
        [createCard('spades', 3), createCard('diamonds', 4), createCard('clubs', 8)],
      ],
      deck: [tromp], // 1 card left: Attacker claims it as Tromp, Defender draws nothing
      attackerIndex: 1,
      defenderIndex: 2,
    });

    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 10).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 3).id,
    });

    expect(next.preGame?.deck).toHaveLength(0);
    expect(next.preGame?.trompCard).toEqual(tromp);
    expect(next.preGame?.trompOwnerIndex).toBe(1);
    expect(next.players[1]!.hand).toHaveLength(2);
    expect(next.players[2]!.hand).toHaveLength(2);
    expect(next.players[1]!.hand.some((c) => c.id === tromp.id)).toBe(false);
  });

  it('Rule 7: when Attacker wins a duel with their last card, Defender becomes the new Attacker against next active player', () => {
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3)],
        [createCard('hearts', 13)], // Attacker's last card (wins!)
        [createCard('spades', 3), createCard('diamonds', 4)],
      ],
      deck: [],
      trompCard: createCard('spades', 14),
      trompOwnerIndex: 0,
      attackerIndex: 1,
      defenderIndex: 2,
    });

    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 13).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 3).id,
    });

    expect(next.phase).toBe('preGame');
    expect(next.players[1]!.hand).toHaveLength(0);
    expect(next.players[1]!.mainGamePile).toHaveLength(2);
    // Defender (P2) becomes new Attacker against P0 (skipping empty P1)
    expect(next.preGame?.duel.attackerIndex).toBe(2);
    expect(next.preGame?.duel.defenderIndex).toBe(0);
  });

  it('ends Phase 1 when 1 player has leftover cards, reveals tromp, marks 0-card players safe, and trompOwner starts Phase 2', () => {
    const tromp = createCard('clubs', 11);
    const state = buildPreGameState({
      hands: [
        [], // P0 already ran out of cards and has 0 in mainGamePile -> will be immediately safe!
        [createCard('hearts', 12)], // P1's last card
        [createCard('spades', 4), createCard('diamonds', 5), createCard('diamonds', 6)], // P2 has 2 leftover after duel
      ],
      piles: [
        [], // P0 has 0 cards -> safe!
        [createCard('hearts', 2)],
        [createCard('spades', 2)],
      ],
      deck: [],
      trompCard: tromp,
      trompOwnerIndex: 2,
      attackerIndex: 1,
      defenderIndex: 2,
    });

    let next = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 12).id,
    });
    next = applyPreGameAction(next, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('spades', 4).id,
    });

    // Only P2 had leftover cards -> moved into P2's mainGamePile -> Phase 2 begins!
    expect(next.phase).toBe('mainGame');
    expect(next.preGame).toBeNull();
    expect(next.mainGame).not.toBeNull();

    // Tromp revealed: clubs is trump, trompCard added to P2's Phase 2 hand
    expect(next.mainGame?.trumpSuit).toBe('clubs');
    expect(next.mainGame?.trompCard).toEqual(tromp);
    expect(next.mainGame?.roundStarterIndex).toBe(2);
    expect(next.mainGame?.currentPlayerIndex).toBe(2);

    // P0 had 0 cards -> immediately safe/out!
    expect(next.players[0]!.isOut).toBe(true);
    expect(next.players[0]!.hand).toHaveLength(0);
    // Only 2 active players in Phase 2 (P1 and P2)
    expect(next.mainGame?.roundActivePlayerCount).toBe(2);

    // P1 hand: previous pile [2♥] + won duel [Q♥, 4♠] = 3 cards
    expect(next.players[1]!.hand).toHaveLength(3);
    // P2 hand: previous pile [2♠] + leftover [5♦, 6♦] + tromp [J♣] = 4 cards
    expect(next.players[2]!.hand).toHaveLength(4);
    expect(next.players[2]!.hand.some((c) => c.id === tromp.id)).toBe(true);
  });

  it('rejects out-of-turn plays and cards not in hand during Phase 1', () => {
    const state = createInitialGameState({ playerCount: 4, rng: createSeededRng(1) });
    expect(() =>
      applyPreGameAction(state, {
        type: 'PREGAME_PLAY_CARD',
        playerIndex: 2, // Defender, not Attacker (1)
        cardId: state.players[2]!.hand[0]!.id,
      }),
    ).toThrow();

    expect(() =>
      applyPreGameAction(state, {
        type: 'PREGAME_PLAY_CARD',
        playerIndex: 1,
        cardId: 'non-existent-card',
      }),
    ).toThrow();
  });
});

describe('Phase 2: Main Game Rules & Edge Cases', () => {
  it('enforces legal beat rules including trumping anytime (even when holding higher led suit)', () => {
    const trumpSuit: Suit = 'hearts';
    const topNonTrump = createCard('spades', 8);
    const topTrump = createCard('hearts', 7);

    // Non-trump top card (8♠):
    expect(canBeatCard(createCard('spades', 9), topNonTrump, trumpSuit)).toBe(true);
    expect(canBeatCard(createCard('spades', 7), topNonTrump, trumpSuit)).toBe(false);
    expect(canBeatCard(createCard('clubs', 14), topNonTrump, trumpSuit)).toBe(false);
    // Any trump beats any non-trump (even 2♥ beats A♠!)
    expect(canBeatCard(createCard('hearts', 2), createCard('spades', 14), trumpSuit)).toBe(true);

    // Trump top card (7♥):
    expect(canBeatCard(createCard('hearts', 8), topTrump, trumpSuit)).toBe(true);
    expect(canBeatCard(createCard('hearts', 6), topTrump, trumpSuit)).toBe(false);
    expect(canBeatCard(createCard('spades', 14), topTrump, trumpSuit)).toBe(false);

    // Trumping anytime when player ALSO holds a higher card of the led suit:
    const state = buildMainGameState({
      hands: [
        [createCard('spades', 8), createCard('clubs', 3)],
        // P1 holds K♠ (higher led suit) AND 2♥ (low trump) -> BOTH must be legal!
        [createCard('spades', 13), createCard('hearts', 2), createCard('diamonds', 14)],
        [createCard('clubs', 5), createCard('clubs', 6)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    let next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('spades', 8).id,
    });

    const legalP1 = getLegalMainGameCards(next, 1).map((c) => c.id);
    expect(legalP1).toContain(createCard('spades', 13).id);
    expect(legalP1).toContain(createCard('hearts', 2).id);
    expect(legalP1).not.toContain(createCard('diamonds', 14).id);

    // P1 chooses to trump with 2♥ despite holding K♠
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 2).id,
    });
    expect(next.mainGame?.activePile).toHaveLength(2);
    expect(next.mainGame?.currentPlayerIndex).toBe(2);

    // P2 tries to play illegal non-trump over 2♥ -> rejected
    expect(() =>
      applyMainGameAction(next, {
        type: 'MAIN_PLAY_CARD',
        playerIndex: 2,
        cardId: createCard('clubs', 6).id,
      }),
    ).toThrow();
  });

  it('allows Voluntary Pickup even when holding legal beating cards, and advances Starter clockwise', () => {
    const state = buildMainGameState({
      hands: [
        [createCard('spades', 5), createCard('clubs', 3)],
        [createCard('spades', 14), createCard('hearts', 14)], // P1 has TWO legal beats!
        [createCard('diamonds', 7), createCard('diamonds', 8)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    // Starter cannot pick up an empty pile
    expect(canPickUpPile(state, 0)).toBe(false);
    expect(() =>
      applyMainGameAction(state, { type: 'MAIN_PICK_UP', playerIndex: 0 }),
    ).toThrow();

    let next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('spades', 5).id,
    });

    // P1 has legal beats AND can still voluntarily pick up
    expect(getLegalMainGameCards(next, 1)).toHaveLength(2);
    expect(canPickUpPile(next, 1)).toBe(true);

    next = applyMainGameAction(next, { type: 'MAIN_PICK_UP', playerIndex: 1 });

    // P1 absorbed 5♠ (hand size 2 -> 3), pile cleared, P2 starts Round 2
    expect(next.players[1]!.hand).toHaveLength(3);
    expect(next.players[1]!.hand.some((c) => c.id === createCard('spades', 5).id)).toBe(true);
    expect(next.mainGame?.activePile).toHaveLength(0);
    expect(next.mainGame?.roundNumber).toBe(2);
    expect(next.mainGame?.roundStarterIndex).toBe(2);
    expect(next.mainGame?.currentPlayerIndex).toBe(2);
  });

  it('handles "An End" (Closing the Circle): permanently discards pile and Closer starts next round', () => {
    const state = buildMainGameState({
      hands: [
        [createCard('clubs', 4), createCard('diamonds', 2)],
        [createCard('clubs', 7), createCard('diamonds', 3)],
        [createCard('clubs', 10), createCard('diamonds', 4)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    let next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('clubs', 4).id,
    });
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('clubs', 7).id,
    });
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('clubs', 10).id,
    });

    // All 3 active players played -> "An End"!
    expect(next.phase).toBe('mainGame');
    expect(next.mainGame?.activePile).toHaveLength(0);
    expect(next.mainGame?.discardPile.map((c) => c.id)).toEqual([
      createCard('clubs', 4).id,
      createCard('clubs', 7).id,
      createCard('clubs', 10).id,
    ]);
    // Closer (P2) still has cards -> P2 starts Round 2!
    expect(next.mainGame?.roundNumber).toBe(2);
    expect(next.mainGame?.roundStarterIndex).toBe(2);
    expect(next.mainGame?.currentPlayerIndex).toBe(2);
  });

  it('handles Going Out on "An End" (closing the circle with player\'s very last card)', () => {
    const state = buildMainGameState({
      hands: [
        [createCard('clubs', 4), createCard('diamonds', 2)],
        [createCard('clubs', 7), createCard('diamonds', 3)],
        [createCard('clubs', 10)], // P2's ONLY card!
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    let next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('clubs', 4).id,
    });
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('clubs', 7).id,
    });
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('clubs', 10).id,
    });

    // P2 closed the circle on their last card -> P2 is OUT, pile discarded, next active left (P0) starts!
    expect(next.phase).toBe('mainGame');
    expect(next.players[2]!.isOut).toBe(true);
    expect(next.players[2]!.hand).toHaveLength(0);
    expect(next.mainGame?.discardPile).toHaveLength(3);
    expect(next.mainGame?.activePile).toHaveLength(0);
    expect(next.mainGame?.roundNumber).toBe(2);
    expect(next.mainGame?.roundStarterIndex).toBe(0);
    expect(next.mainGame?.currentPlayerIndex).toBe(0);
    expect(next.mainGame?.roundActivePlayerCount).toBe(2);
  });

  it('uses round-start activePlayerCount for "An End" even if an earlier player goes out mid-round', () => {
    const state = buildMainGameState({
      hands: [
        [createCard('clubs', 4)], // P0 goes out leading!
        [createCard('clubs', 7), createCard('diamonds', 3)],
        [createCard('clubs', 10), createCard('diamonds', 4)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    // P0 plays last card and goes out immediately
    let next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('clubs', 4).id,
    });
    expect(next.players[0]!.isOut).toBe(true);
    expect(next.mainGame?.roundActivePlayerCount).toBe(3);

    // P1 beats 4♣ with 7♣ -> still only 2 cards in pile (< 3), round continues to P2
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('clubs', 7).id,
    });
    expect(next.mainGame?.activePile).toHaveLength(2);
    expect(next.mainGame?.currentPlayerIndex).toBe(2);

    // P2 beats 7♣ with 10♣ -> 3 cards in pile === roundActivePlayerCount (3) -> "An End"!
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('clubs', 10).id,
    });
    expect(next.mainGame?.discardPile).toHaveLength(3);
    expect(next.mainGame?.roundStarterIndex).toBe(2);
    expect(next.mainGame?.roundActivePlayerCount).toBe(2);
  });

  it('ends the game immediately when only 1 active player remains and reports their Skott count', () => {
    const state = buildMainGameState({
      hands: [
        [], // P0 already out
        [createCard('spades', 9)], // P1 has 1 card left
        [createCard('clubs', 2), createCard('clubs', 3), createCard('diamonds', 4)], // P2 has 3 cards
      ],
      trumpSuit: 'hearts',
      starterIndex: 1,
    });

    const next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('spades', 9).id,
    });

    expect(next.phase).toBe('gameOver');
    expect(next.players[1]!.isOut).toBe(true);
    expect(next.gameOver).toEqual({
      loserIndex: 2,
      skottCount: 3,
    });
  });

  it('ends the game immediately if the second-to-last player goes out while closing the circle', () => {
    const state = buildMainGameState({
      hands: [
        [createCard('spades', 4), createCard('clubs', 5), createCard('diamonds', 6)], // P0 has 3 -> 2 left
        [createCard('spades', 10)], // P1 has 1 card
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    let next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('spades', 4).id,
    });
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('spades', 10).id,
    });

    expect(next.phase).toBe('gameOver');
    expect(next.gameOver).toEqual({
      loserIndex: 0,
      skottCount: 2,
    });
  });
});

describe('AI Bot Decisions & Full End-to-End Simulations', () => {
  it('AI Defender freely chooses a losing card to dodge unwanted Phase 1 piles', () => {
    const state = buildPreGameState({
      hands: [
        [createCard('clubs', 2), createCard('clubs', 3), createCard('clubs', 4)],
        [createCard('hearts', 10), createCard('spades', 5), createCard('diamonds', 6)],
        [createCard('spades', 14), createCard('diamonds', 9), createCard('clubs', 3)],
      ],
      deck: [createCard('hearts', 7), createCard('clubs', 8), createCard('spades', 11)],
      attackerIndex: 1,
      defenderIndex: 2,
    });

    const afterAttack = applyPreGameAction(state, {
      type: 'PREGAME_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 10).id,
    });

    const botAction = choosePreGameAction(afterAttack, 2);
    // Bot chooses 9♦ (highest card still losing to 10♥) instead of winning with A♠
    expect(botAction.cardId).toBe(createCard('diamonds', 9).id);
  });

  it('AI voluntarily picks up a lone high non-trump instead of burning Ace of trumps mid-round', () => {
    const state = buildMainGameState({
      hands: [
        [createCard('spades', 13), createCard('clubs', 3), createCard('clubs', 4), createCard('clubs', 5)],
        // P1 can ONLY beat K♠ with A♥ (top trump), holds 4 cards, and isn't closing the circle
        [createCard('hearts', 14), createCard('diamonds', 2), createCard('diamonds', 5), createCard('clubs', 6)],
        [createCard('diamonds', 7), createCard('diamonds', 8), createCard('diamonds', 9)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    const afterLead = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('spades', 13).id,
    });

    const botAction = chooseMainGameAction(afterLead, 1);
    expect(botAction.type).toBe('MAIN_PICK_UP');
  });

  it('simulates complete bot-only games from Phase 1 to Game Over across 3–7 players with 52-card conservation on every move', () => {
    for (const playerCount of [3, 4, 5, 6, 7]) {
      for (const seed of [1, 42, 1337]) {
        let state = createInitialGameState({
          playerCount,
          humanIndex: -1,
          dealerIndex: seed % playerCount,
          rng: createSeededRng(seed * 31 + playerCount),
        });

        let steps = 0;
        const maxSteps = 2000;
        let sawMainGame = false;

        while (state.phase !== 'gameOver' && steps < maxSteps) {
          assert52CardConservation(state);
          const action = chooseBotAction(state);

          if (action.type === 'PREGAME_PLAY_CARD') {
            state = applyPreGameAction(state, action);
          } else {
            state = applyMainGameAction(state, action);
          }

          if (state.phase === 'mainGame') {
            sawMainGame = true;
          }
          steps++;
        }

        expect(state.phase).toBe('gameOver');
        expect(steps).toBeLessThan(maxSteps);
        expect(sawMainGame).toBe(true);
        expect(state.gameOver).not.toBeNull();

        const loser = state.players[state.gameOver!.loserIndex]!;
        expect(loser.isOut).toBe(false);
        expect(loser.hand.length).toBe(state.gameOver!.skottCount);
        expect(loser.hand.length).toBeGreaterThan(0);

        // Every other player must be out with 0 cards
        for (const p of state.players) {
          if (p.index !== loser.index) {
            expect(p.isOut).toBe(true);
            expect(p.hand).toHaveLength(0);
          }
        }
      }
    }
  });

  it('creates a valid standard 52-card deck with unique IDs', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => c.id)).size).toBe(52);
  });

  it('isEndPlayerTurn detects the final player in the current circle accurately', () => {
    const state = buildMainGameState({
      hands: [
        [createCard('clubs', 4), createCard('diamonds', 2)],
        [createCard('clubs', 7), createCard('diamonds', 3)],
        [createCard('clubs', 10), createCard('diamonds', 4)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });

    // Pile empty: nobody is End Player yet
    expect(isEndPlayerTurn(state, 0)).toBe(false);

    // After P0 leads (1 card of 3): P1 is NOT End Player
    let next = applyMainGameAction(state, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('clubs', 4).id,
    });
    expect(isEndPlayerTurn(next, 1)).toBe(false);
    expect(isEndPlayerTurn(next, 2)).toBe(false);

    // After P1 plays (2 cards of 3): P2 IS the End Player!
    next = applyMainGameAction(next, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('clubs', 7).id,
    });
    expect(isEndPlayerTurn(next, 2)).toBe(true);
    expect(isEndPlayerTurn(next, 1)).toBe(false);
  });

  it('AI difficulties differentiate Easy, Normal, and Hard behavior', () => {
    // Mid-round: P1 only has J♥ (high trump) vs Q♠, with 4 cards in hand and opponents comfortable
    const midRound = buildMainGameState({
      hands: [
        [createCard('spades', 12), createCard('clubs', 3), createCard('clubs', 4), createCard('clubs', 5)],
        [createCard('hearts', 11), createCard('diamonds', 2), createCard('diamonds', 5), createCard('clubs', 6)],
        [createCard('diamonds', 7), createCard('diamonds', 8), createCard('diamonds', 9)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
    });
    const afterLead = applyMainGameAction(midRound, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 0,
      cardId: createCard('spades', 12).id,
    });

    // Easy plays the legal card casually without protecting J♥
    expect(chooseMainGameAction(afterLead, 1, 'easy', createSeededRng(1)).type).toBe('MAIN_PLAY_CARD');
    // Hard protects J♥ mid-round via smart voluntary pickup
    expect(chooseMainGameAction(afterLead, 1, 'hard', createSeededRng(1)).type).toBe('MAIN_PICK_UP');

    // Now make P2 the End Player with only A♥ (highest trump) — Hard MUST prioritize closing the circle ("An End")!
    const afterP1 = applyMainGameAction(afterLead, {
      type: 'MAIN_PLAY_CARD',
      playerIndex: 1,
      cardId: createCard('hearts', 11).id,
    });
    const endState = buildMainGameState({
      hands: [
        [createCard('clubs', 3), createCard('clubs', 4), createCard('clubs', 5)],
        [createCard('diamonds', 2), createCard('diamonds', 5), createCard('clubs', 6)],
        [createCard('hearts', 14), createCard('diamonds', 7), createCard('diamonds', 8), createCard('diamonds', 9)],
      ],
      trumpSuit: 'hearts',
      starterIndex: 0,
      currentPlayerIndex: 2,
      roundActivePlayerCount: 3,
      activePile: [...afterP1.mainGame!.activePile],
    });

    expect(isEndPlayerTurn(endState, 2)).toBe(true);
    const hardEndAction = chooseMainGameAction(endState, 2, 'hard', createSeededRng(1));
    expect(hardEndAction).toEqual({
      type: 'MAIN_PLAY_CARD',
      playerIndex: 2,
      cardId: createCard('hearts', 14).id,
    });
  });

  it('simulates complete bot-only games cleanly across easy, normal, and hard difficulties', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const rng = createSeededRng(difficulty === 'easy' ? 11 : difficulty === 'normal' ? 22 : 33);
      let state = createInitialGameState({
        playerCount: 5,
        humanIndex: -1,
        rng,
      });

      let steps = 0;
      while (state.phase !== 'gameOver' && steps < 2500) {
        assert52CardConservation(state);
        const action = chooseBotAction(state, undefined, difficulty, rng);
        state =
          action.type === 'PREGAME_PLAY_CARD'
            ? applyPreGameAction(state, action)
            : applyMainGameAction(state, action);
        steps++;
      }

      expect(state.phase).toBe('gameOver');
      expect(steps).toBeLessThan(2500);
      expect(state.gameOver?.skottCount).toBeGreaterThan(0);
    }
  });
});

describe('Match Modes & Cumulative Skott Leaderboard', () => {
  const samplePlayers = [
    { index: 0, name: 'You', isHuman: true },
    { index: 1, name: 'Alice', isHuman: false },
    { index: 2, name: 'Bob', isHuman: false },
  ];

  it('Single Game mode ends immediately after 1 game', () => {
    const match = createMatchState({ mode: 'single' }, samplePlayers);
    expect(match.isMatchOver).toBe(false);

    const after = recordMatchGameResult(match, 1, 6);
    expect(after.isMatchOver).toBe(true);
    expect(after.gamesCompleted).toBe(1);
    expect(after.standings[1]!.totalSkott).toBe(6);
    expect(after.standings[1]!.lastGameSkott).toBe(6);
    expect(after.matchLoserIndices).toEqual([1]);
    expect(after.matchWinnerIndices).toEqual([0, 2]);
  });

  it('Best of X Games tracks cumulative Skott and crowns lowest total Skott winner', () => {
    let match = createMatchState({ mode: 'bestOf', targetGames: 3 }, samplePlayers);

    match = recordMatchGameResult(match, 1, 5); // Alice: 5
    expect(match.isMatchOver).toBe(false);
    expect(match.gamesCompleted).toBe(1);

    match = recordMatchGameResult(match, 2, 8); // Bob: 8
    expect(match.isMatchOver).toBe(false);
    expect(match.standings[1]!.lastGameSkott).toBe(0);
    expect(match.standings[2]!.lastGameSkott).toBe(8);

    match = recordMatchGameResult(match, 1, 4); // Alice: 9 total, You: 0, Bob: 8
    expect(match.isMatchOver).toBe(true);
    expect(match.gamesCompleted).toBe(3);
    expect(match.matchWinnerIndices).toEqual([0]); // You (0 Skott)
    expect(match.matchLoserIndices).toEqual([1]); // Alice (9 Skott)

    const sorted = getSortedStandings(match);
    expect(sorted.map((s) => s.index)).toEqual([0, 2, 1]);
  });

  it('First to X Skott Loses ends as soon as any player reaches or exceeds the limit', () => {
    let match = createMatchState({ mode: 'firstToSkott', skottLimit: 12 }, samplePlayers);

    match = recordMatchGameResult(match, 2, 7); // Bob: 7 (< 12)
    expect(match.isMatchOver).toBe(false);

    match = recordMatchGameResult(match, 0, 4); // You: 4 (< 12)
    expect(match.isMatchOver).toBe(false);

    match = recordMatchGameResult(match, 2, 6); // Bob: 13 (>= 12!) -> Match Over!
    expect(match.isMatchOver).toBe(true);
    expect(match.matchLoserIndices).toEqual([2]);
    expect(match.matchWinnerIndices).toEqual([1]); // Alice (0 Skott)

    expect(() => recordMatchGameResult(match, 0, 2)).toThrow();
  });
});
