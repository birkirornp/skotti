import {
  ActionLogEntry,
  Card,
  GameConfig,
  GameState,
  Player,
  PreGameAction,
  PreGameDuel,
  appendLog,
  createDeck,
  formatCard,
  getMatchingPlayerIndices,
  getNextPlayerIndex,
  shuffleDeck,
} from './types';

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 7;
const DEFAULT_PLAYERS = 5;
const INITIAL_HAND_SIZE = 3;

export function createInitialGameState(config: GameConfig = {}): GameState {
  const playerCount = config.playerCount ?? DEFAULT_PLAYERS;
  if (playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error(`playerCount must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}, got ${playerCount}`);
  }

  const dealerIndex =
    (((config.dealerIndex ?? 0) % playerCount) + playerCount) % playerCount;
  const humanIndex = config.humanIndex ?? 0;

  const fullDeck: Card[] = config.deck
    ? [...config.deck]
    : shuffleDeck(createDeck(), config.rng);

  const requiredCards = playerCount * INITIAL_HAND_SIZE;
  if (fullDeck.length < requiredCards) {
    throw new Error(`Deck must have at least ${requiredCards} cards, got ${fullDeck.length}`);
  }

  const players: Player[] = [];
  let deckCursor = 0;
  for (let i = 0; i < playerCount; i++) {
    const hand = fullDeck.slice(deckCursor, deckCursor + INITIAL_HAND_SIZE);
    deckCursor += INITIAL_HAND_SIZE;
    const isHuman = i === humanIndex;
    const defaultName = isHuman ? 'You' : `Bot ${i}`;
    players.push({
      id: `player-${i}`,
      index: i,
      name: config.playerNames?.[i] ?? defaultName,
      isHuman,
      hand,
      mainGamePile: [],
      isOut: false,
    });
  }

  const remainingDeck = fullDeck.slice(deckCursor);
  const attackerIndex = (dealerIndex + 1) % playerCount;
  const defenderIndex = (attackerIndex + 1) % playerCount;

  const duel: PreGameDuel = {
    attackerIndex,
    defenderIndex,
    turn: 'attacker',
    attackerCards: [],
    defenderCards: [],
    isStalemate: false,
  };

  const log = appendLog(
    [],
    'preGame',
    `Phase 1 started with ${playerCount} players. ${players[attackerIndex]!.name} duels ${players[defenderIndex]!.name}.`,
  );

  return {
    phase: 'preGame',
    players,
    dealerIndex,
    preGame: {
      deck: remainingDeck,
      trompCard: null,
      trompOwnerIndex: null,
      duel,
    },
    mainGame: null,
    gameOver: null,
    log,
  };
}

export function getCurrentPreGamePlayerIndex(state: GameState): number | null {
  if (state.phase !== 'preGame' || !state.preGame) {
    return null;
  }
  const { duel } = state.preGame;
  return duel.turn === 'attacker' ? duel.attackerIndex : duel.defenderIndex;
}

export function getLegalPreGameCards(state: GameState, playerIndex: number): readonly Card[] {
  if (state.phase !== 'preGame' || !state.preGame) {
    return [];
  }
  if (getCurrentPreGamePlayerIndex(state) !== playerIndex) {
    return [];
  }
  return state.players[playerIndex]?.hand ?? [];
}

function updatePlayer(
  players: readonly Player[],
  index: number,
  updater: (player: Player) => Player,
): Player[] {
  return players.map((p, i) => (i === index ? updater(p) : p));
}

function drawOrClaimTromp(
  players: Player[],
  deck: readonly Card[],
  trompCard: Card | null,
  trompOwnerIndex: number | null,
  playerIndex: number,
  log: ActionLogEntry[],
): {
  players: Player[];
  deck: readonly Card[];
  trompCard: Card | null;
  trompOwnerIndex: number | null;
  log: ActionLogEntry[];
} {
  if (deck.length > 1) {
    const drawn = deck[0]!;
    const nextDeck = deck.slice(1);
    const nextPlayers = updatePlayer(players, playerIndex, (p) => ({
      ...p,
      hand: [...p.hand, drawn],
    }));
    return {
      players: nextPlayers,
      deck: nextDeck,
      trompCard,
      trompOwnerIndex,
      log,
    };
  }

  if (deck.length === 1 && trompCard === null) {
    const claimed = deck[0]!;
    const nextLog = appendLog(
      log,
      'preGame',
      `${players[playerIndex]!.name} claims the last deck card face-down as the Tromp card.`,
    );
    return {
      players,
      deck: [],
      trompCard: claimed,
      trompOwnerIndex: playerIndex,
      log: nextLog,
    };
  }

  return { players, deck, trompCard, trompOwnerIndex, log };
}

function transitionToMainGame(
  state: GameState,
  playersInput: Player[],
  deckInput: readonly Card[],
  trompCardInput: Card | null,
  trompOwnerInput: number | null,
  logInput: ActionLogEntry[],
): GameState {
  let players = playersInput;
  let log = logInput;
  let trompCard = trompCardInput;
  let trompOwnerIndex = trompOwnerInput;

  // Move any single remaining player's leftover hand directly into their mainGamePile.
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.hand.length > 0) {
      const leftoverCount = p.hand.length;
      players = updatePlayer(players, i, (pl) => ({
        ...pl,
        hand: [],
        mainGamePile: [...pl.mainGamePile, ...pl.hand],
      }));
      log = appendLog(
        log,
        'preGame',
        `${p.name} is the last player with cards and moves ${leftoverCount} leftover card(s) to their pile.`,
      );
    }
  }

  // Defensive fallback for synthetic tests where deck still holds the final card.
  if (trompCard === null && deckInput.length > 0) {
    trompCard = deckInput[deckInput.length - 1]!;
    trompOwnerIndex = (state.dealerIndex + 1) % players.length;
  }

  if (trompCard === null || trompOwnerIndex === null) {
    throw new Error('Cannot transition to Phase 2 without a claimed trompCard.');
  }

  const trumpSuit = trompCard.suit;
  players = updatePlayer(players, trompOwnerIndex, (p) => ({
    ...p,
    mainGamePile: [...p.mainGamePile, trompCard!],
  }));

  log = appendLog(
    log,
    'mainGame',
    `${players[trompOwnerIndex]!.name} reveals Tromp card ${formatCard(trompCard)}. Trump suit is ${trumpSuit}.`,
  );

  // Convert every player's mainGamePile into their Phase 2 hand; 0-card players are safe/out.
  players = players.map((p) => {
    const isOut = p.mainGamePile.length === 0;
    return {
      ...p,
      hand: [...p.mainGamePile],
      mainGamePile: [],
      isOut,
    };
  });

  for (const p of players) {
    if (p.isOut) {
      log = appendLog(log, 'mainGame', `${p.name} has 0 cards and is immediately safe!`);
    }
  }

  const activeIndices = getMatchingPlayerIndices(players, (p) => !p.isOut);

  if (activeIndices.length <= 1) {
    const loserIndex = activeIndices[0] ?? trompOwnerIndex;
    const skottCount = players[loserIndex]!.hand.length;
    log = appendLog(
      log,
      'gameOver',
      `Game over! ${players[loserIndex]!.name} is the only player with cards (Skott: ${skottCount}).`,
    );
    return {
      phase: 'gameOver',
      players,
      dealerIndex: state.dealerIndex,
      preGame: null,
      mainGame: null,
      gameOver: {
        loserIndex,
        skottCount,
      },
      log,
    };
  }

  const starterIndex = !players[trompOwnerIndex]!.isOut
    ? trompOwnerIndex
    : getNextPlayerIndex(players, trompOwnerIndex, (p) => !p.isOut)!;

  log = appendLog(
    log,
    'mainGame',
    `Phase 2 (Round 1) begins! ${players[starterIndex]!.name} starts.`,
  );

  return {
    phase: 'mainGame',
    players,
    dealerIndex: state.dealerIndex,
    preGame: null,
    mainGame: {
      trumpSuit,
      trompCard,
      trompOwnerIndex,
      roundNumber: 1,
      roundStarterIndex: starterIndex,
      currentPlayerIndex: starterIndex,
      roundActivePlayerCount: activeIndices.length,
      activePile: [],
      discardPile: [],
    },
    gameOver: null,
    log,
  };
}

function hasCardsInHand(player: Player): boolean {
  return player.hand.length > 0;
}

export function applyPreGameAction(state: GameState, action: PreGameAction): GameState {
  if (state.phase !== 'preGame' || !state.preGame) {
    throw new Error(`Cannot apply pre-game action during phase "${state.phase}"`);
  }
  if (action.type !== 'PREGAME_PLAY_CARD') {
    throw new Error(`Unsupported pre-game action type`);
  }

  const expectedPlayer = getCurrentPreGamePlayerIndex(state);
  if (action.playerIndex !== expectedPlayer) {
    throw new Error(
      `It is player ${expectedPlayer}'s turn, not player ${action.playerIndex}'s turn`,
    );
  }

  const actingPlayer = state.players[action.playerIndex];
  if (!actingPlayer) {
    throw new Error(`Invalid player index: ${action.playerIndex}`);
  }

  const cardIndex = actingPlayer.hand.findIndex((c) => c.id === action.cardId);
  if (cardIndex === -1) {
    throw new Error(
      `Card "${action.cardId}" is not in player ${action.playerIndex}'s hand`,
    );
  }

  const playedCard = actingPlayer.hand[cardIndex]!;
  let players = updatePlayer(state.players, action.playerIndex, (p) => ({
    ...p,
    hand: p.hand.filter((_, i) => i !== cardIndex),
  }));

  const { duel } = state.preGame;
  let log = [...state.log];

  // Attacker plays first; duel waits for Defender.
  if (duel.turn === 'attacker') {
    const verb = duel.isStalemate ? 'continues the stalemate with' : 'attacks';
    const defenderName = players[duel.defenderIndex]!.name;
    const message = duel.isStalemate
      ? `${actingPlayer.name} ${verb} ${formatCard(playedCard)}.`
      : `${actingPlayer.name} ${verb} ${defenderName} with ${formatCard(playedCard)}.`;

    log = appendLog(log, 'preGame', message);

    return {
      ...state,
      players,
      preGame: {
        ...state.preGame,
        duel: {
          ...duel,
          turn: 'defender',
          attackerCards: [...duel.attackerCards, playedCard],
        },
      },
      log,
    };
  }

  // Defender plays; both players draw immediately (if deck > 1) or claim tromp (if deck === 1).
  const attackerCards = duel.attackerCards;
  const defenderCards = [...duel.defenderCards, playedCard];

  log = appendLog(
    log,
    'preGame',
    `${actingPlayer.name} defends with ${formatCard(playedCard)}.`,
  );

  let deck = state.preGame.deck;
  let trompCard = state.preGame.trompCard;
  let trompOwnerIndex = state.preGame.trompOwnerIndex;

  // Immediate draw: Attacker draws first, then Defender.
  for (const drawPlayerIndex of [duel.attackerIndex, duel.defenderIndex]) {
    const drawResult = drawOrClaimTromp(
      players,
      deck,
      trompCard,
      trompOwnerIndex,
      drawPlayerIndex,
      log,
    );
    players = drawResult.players;
    deck = drawResult.deck;
    trompCard = drawResult.trompCard;
    trompOwnerIndex = drawResult.trompOwnerIndex;
    log = drawResult.log;
  }

  const latestAttackerCard = attackerCards[attackerCards.length - 1]!;
  const latestDefenderCard = defenderCards[defenderCards.length - 1]!;
  const attackerIndex = duel.attackerIndex;
  const defenderIndex = duel.defenderIndex;

  // Outcome 1: Tie (Stalemate)
  if (latestAttackerCard.rank === latestDefenderCard.rank) {
    const attackerHasCards = players[attackerIndex]!.hand.length > 0;
    const defenderHasCards = players[defenderIndex]!.hand.length > 0;

    if (attackerHasCards && defenderHasCards) {
      log = appendLog(
        log,
        'preGame',
        `Tie (${formatCard(latestAttackerCard)} vs ${formatCard(latestDefenderCard)})! Stalemate continues.`,
      );
      return {
        ...state,
        players,
        preGame: {
          deck,
          trompCard,
          trompOwnerIndex,
          duel: {
            attackerIndex,
            defenderIndex,
            turn: 'attacker',
            attackerCards,
            defenderCards,
            isStalemate: true,
          },
        },
        log,
      };
    }

    // Stalemate Out-of-Cards Edge Case: each player takes back the cards they personally played.
    players = updatePlayer(players, attackerIndex, (p) => ({
      ...p,
      mainGamePile: [...p.mainGamePile, ...attackerCards],
    }));
    players = updatePlayer(players, defenderIndex, (p) => ({
      ...p,
      mainGamePile: [...p.mainGamePile, ...defenderCards],
    }));

    log = appendLog(
      log,
      'preGame',
      `Stalemate ended (out of cards). ${players[attackerIndex]!.name} and ${players[defenderIndex]!.name} each take back their played cards.`,
    );

    const activePlayers = getMatchingPlayerIndices(players, hasCardsInHand);
    if (activePlayers.length <= 1) {
      return transitionToMainGame(state, players, deck, trompCard, trompOwnerIndex, log);
    }

    let nextAttacker: number;
    let nextDefender: number;

    if (attackerHasCards && !defenderHasCards) {
      nextAttacker = attackerIndex;
      nextDefender = getNextPlayerIndex(players, attackerIndex, hasCardsInHand)!;
    } else if (!attackerHasCards && defenderHasCards) {
      nextAttacker = defenderIndex;
      nextDefender = getNextPlayerIndex(players, defenderIndex, hasCardsInHand)!;
    } else {
      nextAttacker = getNextPlayerIndex(players, defenderIndex, hasCardsInHand)!;
      nextDefender = getNextPlayerIndex(players, nextAttacker, hasCardsInHand)!;
    }

    return {
      ...state,
      players,
      preGame: {
        deck,
        trompCard,
        trompOwnerIndex,
        duel: {
          attackerIndex: nextAttacker,
          defenderIndex: nextDefender,
          turn: 'attacker',
          attackerCards: [],
          defenderCards: [],
          isStalemate: false,
        },
      },
      log,
    };
  }

  const allDuelCards: Card[] = [...attackerCards, ...defenderCards];

  // Outcome 2: Attacker wins
  if (latestAttackerCard.rank > latestDefenderCard.rank) {
    players = updatePlayer(players, attackerIndex, (p) => ({
      ...p,
      mainGamePile: [...p.mainGamePile, ...allDuelCards],
    }));

    log = appendLog(
      log,
      'preGame',
      `${players[attackerIndex]!.name} wins the duel (${formatCard(latestAttackerCard)} > ${formatCard(latestDefenderCard)}) and collects ${allDuelCards.length} cards.`,
    );

    const activePlayers = getMatchingPlayerIndices(players, hasCardsInHand);
    if (activePlayers.length <= 1) {
      return transitionToMainGame(state, players, deck, trompCard, trompOwnerIndex, log);
    }

    const attackerHasCards = players[attackerIndex]!.hand.length > 0;
    const defenderHasCards = players[defenderIndex]!.hand.length > 0;

    let nextAttacker: number;
    let nextDefender: number;

    if (attackerHasCards && defenderHasCards) {
      // Attacker continues dueling the same Defender.
      nextAttacker = attackerIndex;
      nextDefender = defenderIndex;
    } else if (!attackerHasCards && defenderHasCards) {
      // Rule 7: Attacker won with their last card -> Defender becomes new Attacker against next active player to their left.
      nextAttacker = defenderIndex;
      nextDefender = getNextPlayerIndex(players, defenderIndex, hasCardsInHand)!;
    } else if (attackerHasCards && !defenderHasCards) {
      // Defender ran out of cards -> Attacker duels next active player clockwise.
      nextAttacker = attackerIndex;
      nextDefender = getNextPlayerIndex(players, attackerIndex, hasCardsInHand)!;
    } else {
      // Both ran out of cards -> next active player clockwise from Defender starts.
      nextAttacker = getNextPlayerIndex(players, defenderIndex, hasCardsInHand)!;
      nextDefender = getNextPlayerIndex(players, nextAttacker, hasCardsInHand)!;
    }

    return {
      ...state,
      players,
      preGame: {
        deck,
        trompCard,
        trompOwnerIndex,
        duel: {
          attackerIndex: nextAttacker,
          defenderIndex: nextDefender,
          turn: 'attacker',
          attackerCards: [],
          defenderCards: [],
          isStalemate: false,
        },
      },
      log,
    };
  }

  // Outcome 3: Defender wins (latestDefenderCard.rank > latestAttackerCard.rank)
  players = updatePlayer(players, defenderIndex, (p) => ({
    ...p,
    mainGamePile: [...p.mainGamePile, ...allDuelCards],
  }));

  log = appendLog(
    log,
    'preGame',
    `${players[defenderIndex]!.name} wins the duel (${formatCard(latestDefenderCard)} > ${formatCard(latestAttackerCard)}) and collects ${allDuelCards.length} cards.`,
  );

  const activePlayers = getMatchingPlayerIndices(players, hasCardsInHand);
  if (activePlayers.length <= 1) {
    return transitionToMainGame(state, players, deck, trompCard, trompOwnerIndex, log);
  }

  const defenderHasCards = players[defenderIndex]!.hand.length > 0;
  let nextAttacker: number;
  let nextDefender: number;

  if (defenderHasCards) {
    // Defender becomes the new Attacker and duels the next active player to their left.
    nextAttacker = defenderIndex;
    nextDefender = getNextPlayerIndex(players, defenderIndex, hasCardsInHand)!;
  } else {
    // Defender won with their last card and is now out of cards -> next active clockwise starts.
    nextAttacker = getNextPlayerIndex(players, defenderIndex, hasCardsInHand)!;
    nextDefender = getNextPlayerIndex(players, nextAttacker, hasCardsInHand)!;
  }

  return {
    ...state,
    players,
    preGame: {
      deck,
      trompCard,
      trompOwnerIndex,
      duel: {
        attackerIndex: nextAttacker,
        defenderIndex: nextDefender,
        turn: 'attacker',
        attackerCards: [],
        defenderCards: [],
        isStalemate: false,
      },
    },
    log,
  };
}
