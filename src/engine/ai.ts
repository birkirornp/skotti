import {
  Card,
  GameAction,
  GameState,
  MainGameAction,
  PreGameAction,
} from './types';
import { getCurrentPreGamePlayerIndex, getLegalPreGameCards } from './preGame';
import { getCurrentMainGamePlayerIndex, getLegalMainGameCards } from './mainGame';

function sortCardsAscending(cards: readonly Card[]): Card[] {
  return [...cards].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Chooses a Phase 1 (Pre-Game) card for a bot.
 * Strategy:
 * - In Skotti, collecting fewer cards in Phase 1 means an easier Phase 2.
 * - As Attacker: play the lowest-rank card to minimize winning unwanted piles.
 * - As Defender: freely choose the highest card that still loses to the attacker's card
 *   (shedding mediocre cards while dodging the pile). If all cards tie or beat the attacker,
 *   play the highest card so strong cards enter our own mainGamePile.
 */
export function choosePreGameAction(state: GameState, playerIndex: number): PreGameAction {
  if (state.phase !== 'preGame' || !state.preGame) {
    throw new Error(`Cannot choose pre-game action during phase "${state.phase}"`);
  }

  const legalCards = getLegalPreGameCards(state, playerIndex);
  if (legalCards.length === 0) {
    throw new Error(`Player ${playerIndex} has no legal pre-game plays`);
  }

  const sorted = sortCardsAscending(legalCards);
  const { duel } = state.preGame;

  if (duel.turn === 'attacker') {
    return {
      type: 'PREGAME_PLAY_CARD',
      playerIndex,
      cardId: sorted[0]!.id,
    };
  }

  const attackerCard = duel.attackerCards[duel.attackerCards.length - 1]!;
  const losingCards = sorted.filter((c) => c.rank < attackerCard.rank);

  if (losingCards.length > 0) {
    // Shed the highest losing card so lower cards remain for dodging future attacks.
    const chosen = losingCards[losingCards.length - 1]!;
    return {
      type: 'PREGAME_PLAY_CARD',
      playerIndex,
      cardId: chosen.id,
    };
  }

  // Cannot lose cleanly: play the highest card to keep strong ranks if we win the duel.
  const chosen = sorted[sorted.length - 1]!;
  return {
    type: 'PREGAME_PLAY_CARD',
    playerIndex,
    cardId: chosen.id,
  };
}

/**
 * Chooses a Phase 2 (Main Game) action for a bot.
 * Strategy:
 * - When leading: play the lowest non-trump card (or lowest trump if hand is all trumps).
 * - When responding with no legal beat: must pick up.
 * - When responding with 1 card left: always play to go out immediately.
 * - When responding and closing the circle ("An End"): play cheapest legal card (prefer non-trump).
 * - Mid-round: prefer cheapest legal non-trump beat; if only King/Ace of trumps can beat
 *   a lone high non-trump (Q/K/A) and no opponent is near going out, may voluntarily pick up
 *   to preserve the top trump. Otherwise play cheapest legal trump.
 */
export function chooseMainGameAction(state: GameState, playerIndex: number): MainGameAction {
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
  const { activePile, trumpSuit, roundActivePlayerCount } = mainGame;

  const nonTrumps = sortCardsAscending(legalCards.filter((c) => c.suit !== trumpSuit));
  const trumps = sortCardsAscending(legalCards.filter((c) => c.suit === trumpSuit));

  // Leading a new round
  if (activePile.length === 0) {
    const chosen = nonTrumps[0] ?? trumps[0];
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

  const isClosingCircle = activePile.length + 1 === roundActivePlayerCount;

  // Prefer lowest legal non-trump beat first
  if (nonTrumps.length > 0) {
    return {
      type: 'MAIN_PLAY_CARD',
      playerIndex,
      cardId: nonTrumps[0]!.id,
    };
  }

  // Only trump cards can beat the top card
  const cheapestTrump = trumps[0]!;
  const topCard = activePile[activePile.length - 1]!.card;

  if (!isClosingCircle) {
    const everyoneHasComfortableHand = state.players.every(
      (p) => p.isOut || p.index === playerIndex || p.hand.length > 2,
    );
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
export function chooseBotAction(state: GameState, playerIndex?: number): GameAction {
  if (state.phase === 'preGame') {
    const active = playerIndex ?? getCurrentPreGamePlayerIndex(state);
    if (active === null) {
      throw new Error('No active pre-game player');
    }
    return choosePreGameAction(state, active);
  }

  if (state.phase === 'mainGame') {
    const active = playerIndex ?? getCurrentMainGamePlayerIndex(state);
    if (active === null) {
      throw new Error('No active main-game player');
    }
    return chooseMainGameAction(state, active);
  }

  throw new Error(`Cannot choose bot action during phase "${state.phase}"`);
}
