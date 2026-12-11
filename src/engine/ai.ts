import {
  AIDifficulty,
  Card,
  GameAction,
  GameState,
  MainGameAction,
  PreGameAction,
  Suit,
} from './types';
import { getCurrentPreGamePlayerIndex, getLegalPreGameCards } from './preGame';
import {
  getCurrentMainGamePlayerIndex,
  getLegalMainGameCards,
  isEndPlayerTurn,
} from './mainGame';

function sortCardsAscending(cards: readonly Card[]): Card[] {
  return [...cards].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.id.localeCompare(b.id);
  });
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.floor(rng() * items.length);
  return items[Math.min(Math.max(idx, 0), items.length - 1)]!;
}

/**
 * Chooses a Phase 1 (Pre-Game) card for a bot according to `difficulty`.
 * - easy: casual random legal play.
 * - normal: balanced baseline (low attacks, dodge as defender when possible).
 * - hard: actively dodges duels when holding low cards, sheds highest losing card
 *         as defender, avoids big stalemate piles, and banks high cards cleanly when forced to win.
 */
export function choosePreGameAction(
  state: GameState,
  playerIndex: number,
  difficulty: AIDifficulty = 'normal',
  rng: () => number = Math.random,
): PreGameAction {
  if (state.phase !== 'preGame' || !state.preGame) {
    throw new Error(`Cannot choose pre-game action during phase "${state.phase}"`);
  }

  const legalCards = getLegalPreGameCards(state, playerIndex);
  if (legalCards.length === 0) {
    throw new Error(`Player ${playerIndex} has no legal pre-game plays`);
  }

  if (difficulty === 'easy') {
    return {
      type: 'PREGAME_PLAY_CARD',
      playerIndex,
      cardId: pickRandom(legalCards, rng).id,
    };
  }

  const sorted = sortCardsAscending(legalCards);
  const { duel } = state.preGame;

  if (duel.turn === 'attacker') {
    if (difficulty === 'hard') {
      const cardsAtStake = duel.attackerCards.length + duel.defenderCards.length;
      // In a stalemate, always throw our lowest card to dodge absorbing a bloated pile.
      if (duel.isStalemate && cardsAtStake >= 2) {
        return {
          type: 'PREGAME_PLAY_CARD',
          playerIndex,
          cardId: sorted[0]!.id,
        };
      }
      // If all cards in hand are premium (J/Q/K/A), attack with highest so we win & bank it safely.
      if (sorted[0]!.rank >= 11) {
        return {
          type: 'PREGAME_PLAY_CARD',
          playerIndex,
          cardId: sorted[sorted.length - 1]!.id,
        };
      }
    }

    // Normal & Hard default: lead lowest card to dodge winning Phase 1 piles.
    return {
      type: 'PREGAME_PLAY_CARD',
      playerIndex,
      cardId: sorted[0]!.id,
    };
  }

  // Defender turn
  const attackerCard = duel.attackerCards[duel.attackerCards.length - 1]!;
  const losingCards = sorted.filter((c) => c.rank < attackerCard.rank);

  if (losingCards.length > 0) {
    // Hard & Normal: shed the highest card that still loses, keeping lowest cards for future dodges.
    const chosen = losingCards[losingCards.length - 1]!;
    return {
      type: 'PREGAME_PLAY_CARD',
      playerIndex,
      cardId: chosen.id,
    };
  }

  if (difficulty === 'hard') {
    // Cannot strictly lose: check if tying a low card risks a stalemate we can't easily dodge.
    // If attacker played a premium card (Q/K) and we hold a higher card (K/A), bank the strong pair!
    const beatingCards = sorted.filter((c) => c.rank > attackerCard.rank);
    if (beatingCards.length > 0) {
      // Play our highest beating card so high ranks enter our mainGamePile while lower ranks stay in hand.
      return {
        type: 'PREGAME_PLAY_CARD',
        playerIndex,
        cardId: beatingCards[beatingCards.length - 1]!.id,
      };
    }
  }

  // Fallback (all cards tie or beat): play highest card so strong ranks go to our own pile.
  const chosen = sorted[sorted.length - 1]!;
  return {
    type: 'PREGAME_PLAY_CARD',
    playerIndex,
    cardId: chosen.id,
  };
}

function chooseHardLeadCard(
  state: GameState,
  playerIndex: number,
  nonTrumps: readonly Card[],
  trumps: readonly Card[],
): Card {
  const activeOpponents = state.players.filter(
    (p) => !p.isOut && p.index !== playerIndex,
  );
  const opponentNearlyOut = activeOpponents.some((p) => p.hand.length <= 2);

  if (nonTrumps.length > 0) {
    // If an opponent is 1–2 cards away from going out, lead a stronger non-trump to pressure them
    // instead of handing them an easy low card to beat.
    if (opponentNearlyOut && nonTrumps.length > 1) {
      return nonTrumps[nonTrumps.length - 1]!;
    }

    // Otherwise, prefer shedding the lowest card from our longest non-trump suit
    // so we clear weak cards early while keeping high cards & trumps for control.
    const suitCounts = new Map<Suit, number>();
    for (const c of nonTrumps) {
      suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
    }

    const lowestRank = nonTrumps[0]!.rank;
    const nearLowest = nonTrumps.filter((c) => c.rank <= lowestRank + 2);
    nearLowest.sort((a, b) => {
      const countDiff = (suitCounts.get(b.suit) ?? 0) - (suitCounts.get(a.suit) ?? 0);
      if (countDiff !== 0) return countDiff;
      return a.rank - b.rank;
    });
    return nearLowest[0]!;
  }

  return trumps[0]!;
}

/**
 * Chooses a Phase 2 (Main Game) action for a bot according to `difficulty`.
 * - easy: casual random legal plays, doesn't protect high trumps, rarely makes smart pickups.
 * - normal: balanced baseline strategy.
 * - hard: prioritizes closing the circle ("An End"), protects high trumps, and makes smart
 *         voluntary pickups of high cards / trumps mid-round.
 */
export function chooseMainGameAction(
  state: GameState,
  playerIndex: number,
  difficulty: AIDifficulty = 'normal',
  rng: () => number = Math.random,
): MainGameAction {
  if (state.phase !== 'mainGame' || !state.mainGame) {
    throw new Error(`Cannot choose main-game action during phase "${state.phase}"`);
  }

  const { mainGame } = state;
  if (mainGame.currentPlayerIndex !== playerIndex) {
    throw new Error(
      `It is player ${mainGame.currentPlayerIndex}'s turn, not player ${playerIndex}'s turn`,
    );
  }

  const player = state.players[playerIndex]!;
  const legalCards = getLegalMainGameCards(state, playerIndex);
  const { activePile, trumpSuit } = mainGame;

  // Easy AI: casual random legal plays (doesn't protect high trumps or plan voluntary pickups)
  if (difficulty === 'easy') {
    if (activePile.length === 0) {
      if (legalCards.length === 0) {
        throw new Error(`Player ${playerIndex} has no cards to lead`);
      }
      return {
        type: 'MAIN_PLAY_CARD',
        playerIndex,
        cardId: pickRandom(legalCards, rng).id,
      };
    }

    if (legalCards.length === 0) {
      return { type: 'MAIN_PICK_UP', playerIndex };
    }

    if (player.hand.length === 1) {
      return { type: 'MAIN_PLAY_CARD', playerIndex, cardId: legalCards[0]!.id };
    }

    return {
      type: 'MAIN_PLAY_CARD',
      playerIndex,
      cardId: pickRandom(legalCards, rng).id,
    };
  }

  const nonTrumps = sortCardsAscending(legalCards.filter((c) => c.suit !== trumpSuit));
  const trumps = sortCardsAscending(legalCards.filter((c) => c.suit === trumpSuit));

  // Leading a new round
  if (activePile.length === 0) {
    const chosen =
      difficulty === 'hard'
        ? chooseHardLeadCard(state, playerIndex, nonTrumps, trumps)
        : (nonTrumps[0] ?? trumps[0]);
    if (!chosen) {
      throw new Error(`Player ${playerIndex} has no cards to lead`);
    }
    return {
      type: 'MAIN_PLAY_CARD',
      playerIndex,
      cardId: chosen.id,
    };
  }

  // Responding: no legal beat -> must pick up
  if (legalCards.length === 0) {
    return {
      type: 'MAIN_PICK_UP',
      playerIndex,
    };
  }

  // Always go out immediately if holding a single legal card
  if (player.hand.length === 1) {
    return {
      type: 'MAIN_PLAY_CARD',
      playerIndex,
      cardId: legalCards[0]!.id,
    };
  }

  const isClosingCircle = isEndPlayerTurn(state, playerIndex);

  // Hard & Normal: when closing the circle ("An End"), ALWAYS prioritize discarding the pile & taking the lead!
  if (isClosingCircle) {
    const chosen = nonTrumps[0] ?? trumps[0]!;
    return {
      type: 'MAIN_PLAY_CARD',
      playerIndex,
      cardId: chosen.id,
    };
  }

  const everyoneHasComfortableHand = state.players.every(
    (p) => p.isOut || p.index === playerIndex || p.hand.length > 2,
  );
  const topCard = activePile[activePile.length - 1]!.card;

  if (difficulty === 'hard') {
    const pileHasTrump = activePile.some((e) => e.card.suit === trumpSuit);
    const pileHasHighCard = activePile.some((e) => e.card.rank >= 12);

    // Hard strategic pickup #1: Harvest a small pile containing a trump or K/A when our cheapest beat
    // would burn an Ace/King or a high trump, provided our hand is manageable and opponents aren't near out.
    if (
      everyoneHasComfortableHand &&
      activePile.length <= 2 &&
      player.hand.length >= 3 &&
      player.hand.length <= 6
    ) {
      const cheapestNonTrump = nonTrumps[0];
      const cheapestTrump = trumps[0];

      // Only trumps can beat it: protect high trumps (J/Q/K/A) against a small pile!
      if (!cheapestNonTrump && cheapestTrump && cheapestTrump.rank >= 11) {
        if (pileHasTrump || pileHasHighCard || activePile.length === 1) {
          return { type: 'MAIN_PICK_UP', playerIndex };
        }
      }

      // Even if we have a beat, snipe a lone/pair trump pile rather than burning a K/A trump.
      if (pileHasTrump && !cheapestNonTrump && cheapestTrump && cheapestTrump.rank >= 10) {
        return { type: 'MAIN_PICK_UP', playerIndex };
      }
    }

    // Prefer cheapest legal non-trump beat first (preserve trumps).
    if (nonTrumps.length > 0) {
      return {
        type: 'MAIN_PLAY_CARD',
        playerIndex,
        cardId: nonTrumps[0]!.id,
      };
    }

    return {
      type: 'MAIN_PLAY_CARD',
      playerIndex,
      cardId: trumps[0]!.id,
    };
  }

  // Normal difficulty mid-round play:
  if (nonTrumps.length > 0) {
    return {
      type: 'MAIN_PLAY_CARD',
      playerIndex,
      cardId: nonTrumps[0]!.id,
    };
  }

  const cheapestTrump = trumps[0]!;
  const shouldVoluntarilyPickUp =
    cheapestTrump.rank >= 13 &&
    activePile.length === 1 &&
    topCard.suit !== trumpSuit &&
    topCard.rank >= 12 &&
    player.hand.length >= 4 &&
    player.hand.length < 7 &&
    everyoneHasComfortableHand;

  if (shouldVoluntarilyPickUp) {
    return {
      type: 'MAIN_PICK_UP',
      playerIndex,
    };
  }

  return {
    type: 'MAIN_PLAY_CARD',
    playerIndex,
    cardId: cheapestTrump.id,
  };
}

/**
 * Convenience dispatcher that chooses the next bot action for the active player in either phase.
 */
export function chooseBotAction(
  state: GameState,
  playerIndex?: number,
  difficulty: AIDifficulty = 'normal',
  rng: () => number = Math.random,
): GameAction {
  if (state.phase === 'preGame') {
    const active = playerIndex ?? getCurrentPreGamePlayerIndex(state);
    if (active === null) {
      throw new Error('No active pre-game player');
    }
    return choosePreGameAction(state, active, difficulty, rng);
  }

  if (state.phase === 'mainGame') {
    const active = playerIndex ?? getCurrentMainGamePlayerIndex(state);
    if (active === null) {
      throw new Error('No active main-game player');
    }
    return chooseMainGameAction(state, active, difficulty, rng);
  }

  throw new Error(`Cannot choose bot action during phase "${state.phase}"`);
}
