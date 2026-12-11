import {
  Card,
  GameState,
  MainGameAction,
  PlayedCard,
  Player,
  Suit,
  appendLog,
  formatCard,
  getMatchingPlayerIndices,
  getNextPlayerIndex,
} from './types';

/**
 * Returns true if `candidate` legally beats `topCard` given `trumpSuit`.
 * - If topCard is NOT trump: higher rank of same suit OR any trump card.
 * - If topCard IS trump: higher rank trump only.
 */
export function canBeatCard(candidate: Card, topCard: Card, trumpSuit: Suit): boolean {
  if (topCard.suit === trumpSuit) {
    return candidate.suit === trumpSuit && candidate.rank > topCard.rank;
  }
  if (candidate.suit === trumpSuit) {
    return true;
  }
  return candidate.suit === topCard.suit && candidate.rank > topCard.rank;
}

export function getCurrentMainGamePlayerIndex(state: GameState): number | null {
  if (state.phase !== 'mainGame' || !state.mainGame) {
    return null;
  }
  return state.mainGame.currentPlayerIndex;
}

export function getLegalMainGameCards(state: GameState, playerIndex: number): readonly Card[] {
  if (state.phase !== 'mainGame' || !state.mainGame) {
    return [];
  }
  if (state.mainGame.currentPlayerIndex !== playerIndex) {
    return [];
  }
  const player = state.players[playerIndex];
  if (!player || player.isOut) {
    return [];
  }

  const { activePile, trumpSuit } = state.mainGame;
  if (activePile.length === 0) {
    return player.hand;
  }

  const topCard = activePile[activePile.length - 1]!.card;
  return player.hand.filter((card) => canBeatCard(card, topCard, trumpSuit));
}

export function canPickUpPile(state: GameState, playerIndex: number): boolean {
  if (state.phase !== 'mainGame' || !state.mainGame) {
    return false;
  }
  if (state.mainGame.currentPlayerIndex !== playerIndex) {
    return false;
  }
  return state.mainGame.activePile.length > 0;
}

/**
 * Returns true when it is `playerIndex`'s turn in Phase 2 and they are the final player
 * in the current circle (meaning playing any legal card will trigger "An End" and discard the pile).
 */
export function isEndPlayerTurn(state: GameState, playerIndex: number): boolean {
  if (state.phase !== 'mainGame' || !state.mainGame) {
    return false;
  }
  const { currentPlayerIndex, activePile, roundActivePlayerCount } = state.mainGame;
  if (currentPlayerIndex !== playerIndex) {
    return false;
  }
  return activePile.length > 0 && activePile.length + 1 === roundActivePlayerCount;
}

function updatePlayer(
  players: readonly Player[],
  index: number,
  updater: (player: Player) => Player,
): Player[] {
  return players.map((p, i) => (i === index ? updater(p) : p));
}

function isActivePlayer(player: Player): boolean {
  return !player.isOut;
}

export function applyMainGameAction(state: GameState, action: MainGameAction): GameState {
  if (state.phase !== 'mainGame' || !state.mainGame) {
    throw new Error(`Cannot apply main-game action during phase "${state.phase}"`);
  }

  const { mainGame } = state;
  if (action.playerIndex !== mainGame.currentPlayerIndex) {
    throw new Error(
      `It is player ${mainGame.currentPlayerIndex}'s turn, not player ${action.playerIndex}'s turn`,
    );
  }

  const actingPlayer = state.players[action.playerIndex];
  if (!actingPlayer || actingPlayer.isOut) {
    throw new Error(`Player ${action.playerIndex} is not active in Phase 2`);
  }

  // Action 1: Pick up the active pile (mandatory when no legal plays, or voluntary anytime pile is non-empty).
  if (action.type === 'MAIN_PICK_UP') {
    if (mainGame.activePile.length === 0) {
      throw new Error('Cannot pick up an empty active pile');
    }

    const pickedUpCards = mainGame.activePile.map((entry) => entry.card);
    const players = updatePlayer(state.players, action.playerIndex, (p) => ({
      ...p,
      hand: [...p.hand, ...pickedUpCards],
    }));

    const activeIndices = getMatchingPlayerIndices(players, isActivePlayer);
    const nextStarter = getNextPlayerIndex(players, action.playerIndex, isActivePlayer);
    if (nextStarter === null) {
      throw new Error('Expected at least two active players after pile pickup');
    }

    let log = appendLog(
      state.log,
      'mainGame',
      `${actingPlayer.name} picks up ${pickedUpCards.length} card(s).`,
    );
    log = appendLog(
      log,
      'mainGame',
      `Round ${mainGame.roundNumber + 1} begins. ${players[nextStarter]!.name} starts.`,
    );

    return {
      ...state,
      players,
      mainGame: {
        ...mainGame,
        roundNumber: mainGame.roundNumber + 1,
        roundStarterIndex: nextStarter,
        currentPlayerIndex: nextStarter,
        roundActivePlayerCount: activeIndices.length,
        activePile: [],
      },
      log,
    };
  }

  // Action 2: Play a card from hand.
  if (action.type !== 'MAIN_PLAY_CARD') {
    throw new Error('Unsupported main-game action type');
  }

  const cardIndex = actingPlayer.hand.findIndex((c) => c.id === action.cardId);
  if (cardIndex === -1) {
    throw new Error(`Card "${action.cardId}" is not in player ${action.playerIndex}'s hand`);
  }

  const playedCard = actingPlayer.hand[cardIndex]!;
  const isLeading = mainGame.activePile.length === 0;

  if (!isLeading) {
    const topCard = mainGame.activePile[mainGame.activePile.length - 1]!.card;
    if (!canBeatCard(playedCard, topCard, mainGame.trumpSuit)) {
      throw new Error(
        `Card ${formatCard(playedCard)} cannot legally beat ${formatCard(topCard)} (trump: ${mainGame.trumpSuit})`,
      );
    }
  }

  const nextHand = actingPlayer.hand.filter((_, i) => i !== cardIndex);
  const wentOut = nextHand.length === 0;

  const players = updatePlayer(state.players, action.playerIndex, (p) => ({
    ...p,
    hand: nextHand,
    isOut: wentOut,
  }));

  const playedEntry: PlayedCard = { card: playedCard, playerIndex: action.playerIndex };
  const nextActivePile: PlayedCard[] = [...mainGame.activePile, playedEntry];

  let log = [...state.log];
  if (isLeading) {
    log = appendLog(log, 'mainGame', `${actingPlayer.name} leads ${formatCard(playedCard)}.`);
  } else {
    const topCard = mainGame.activePile[mainGame.activePile.length - 1]!.card;
    const isTrumpPlay =
      playedCard.suit === mainGame.trumpSuit && topCard.suit !== mainGame.trumpSuit;
    const verb = isTrumpPlay ? 'trumps' : 'beats';
    log = appendLog(
      log,
      'mainGame',
      `${actingPlayer.name} ${verb} ${formatCard(topCard)} with ${formatCard(playedCard)}.`,
    );
  }

  if (wentOut) {
    log = appendLog(
      log,
      'mainGame',
      `${actingPlayer.name} played their last card and is out (safe)!`,
    );
  }

  const remainingActive = getMatchingPlayerIndices(players, isActivePlayer);
  const closedCircle = nextActivePile.length === mainGame.roundActivePlayerCount;

  // Game Over: whenever only 1 active player remains.
  if (remainingActive.length <= 1) {
    const loserIndex = remainingActive[0]!;
    const skottCount = players[loserIndex]!.hand.length;
    if (closedCircle) {
      log = appendLog(
        log,
        'mainGame',
        `An end! ${actingPlayer.name} closes the circle; ${nextActivePile.length} cards discarded.`,
      );
    }
    log = appendLog(
      log,
      'gameOver',
      `Game over! ${players[loserIndex]!.name} loses with a Skott of ${skottCount}.`,
    );

    return {
      ...state,
      phase: 'gameOver',
      players,
      preGame: null,
      mainGame: null,
      gameOver: {
        loserIndex,
        skottCount,
      },
      log,
    };
  }

  // "An End" (Closing the Circle): every active player at round start played without pickup.
  if (closedCircle) {
    const discardedCards = nextActivePile.map((entry) => entry.card);
    const nextDiscardPile = [...mainGame.discardPile, ...discardedCards];

    log = appendLog(
      log,
      'mainGame',
      `An end! ${actingPlayer.name} closes the circle; ${discardedCards.length} cards permanently discarded.`,
    );

    // If the closer went out on their last card, the next active player to their left starts.
    const nextStarter = wentOut
      ? getNextPlayerIndex(players, action.playerIndex, isActivePlayer)!
      : action.playerIndex;

    log = appendLog(
      log,
      'mainGame',
      `Round ${mainGame.roundNumber + 1} begins. ${players[nextStarter]!.name} starts.`,
    );

    return {
      ...state,
      players,
      mainGame: {
        ...mainGame,
        roundNumber: mainGame.roundNumber + 1,
        roundStarterIndex: nextStarter,
        currentPlayerIndex: nextStarter,
        roundActivePlayerCount: remainingActive.length,
        activePile: [],
        discardPile: nextDiscardPile,
      },
      log,
    };
  }

  // Round continues to the next active player clockwise.
  const nextPlayer = getNextPlayerIndex(players, action.playerIndex, isActivePlayer)!;

  return {
    ...state,
    players,
    mainGame: {
      ...mainGame,
      currentPlayerIndex: nextPlayer,
      activePile: nextActivePile,
    },
    log,
  };
}
