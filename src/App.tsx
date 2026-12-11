import { useCallback, useEffect, useMemo, useState } from 'react';
import { GameAction, GameState, MatchState, Player } from './engine/types';
import {
  applyPreGameAction,
  createInitialGameState,
  getCurrentPreGamePlayerIndex,
  getLegalPreGameCards,
} from './engine/preGame';
import {
  applyMainGameAction,
  canPickUpPile,
  getCurrentMainGamePlayerIndex,
  getLegalMainGameCards,
  isEndPlayerTurn,
} from './engine/mainGame';
import { chooseBotAction } from './engine/ai';
import { createMatchState, recordMatchGameResult } from './engine/match';
import { StartGameSettings, StartScreen } from './components/StartScreen';
import { GameSpeed, PhaseBanner, SPEED_OPTIONS } from './components/PhaseBanner';
import { PlayerSeat } from './components/PlayerSeat';
import { PlayerHand } from './components/PlayerHand';
import { CenterArena, ResolvedDuelSnapshot } from './components/CenterArena';
import { ActionLog } from './components/ActionLog';
import { PhaseTransitionOverlay } from './components/PhaseTransitionOverlay';
import { GameOverModal } from './components/GameOverModal';

function getSpeedTiming(speed: GameSpeed) {
  return SPEED_OPTIONS.find((opt) => opt.id === speed) ?? SPEED_OPTIONS[1]!;
}

function partitionBots(players: readonly Player[]): {
  leftBots: Player[];
  topBots: Player[];
  rightBots: Player[];
} {
  const bots = players.slice(1); // index 0 is human; 1..N-1 sit clockwise starting on the left
  if (bots.length <= 2) {
    return { leftBots: [], topBots: bots, rightBots: [] };
  }
  return {
    leftBots: [bots[0]!],
    topBots: bots.slice(1, bots.length - 1),
    rightBots: [bots[bots.length - 1]!],
  };
}

interface SafeToast {
  readonly id: number;
  readonly message: string;
}

export default function App() {
  const [settings, setSettings] = useState<StartGameSettings>({
    playerCount: 5,
    difficulty: 'normal',
    matchConfig: { mode: 'single' },
    playerNames: ['You', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4'],
  });
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [matchState, setMatchState] = useState<MatchState | null>(null);
  const [speed, setSpeed] = useState<GameSpeed>('normal');
  const [showLog, setShowLog] = useState<boolean>(true);
  const [showPhaseTransition, setShowPhaseTransition] = useState<boolean>(false);
  const [resolvedDuel, setResolvedDuel] = useState<ResolvedDuelSnapshot | null>(null);
  const [roundBanner, setRoundBanner] = useState<string | null>(null);
  const [safeToast, setSafeToast] = useState<SafeToast | null>(null);

  const startNewMatch = useCallback((nextSettings: StartGameSettings) => {
    setSettings(nextSettings);
    const initialGame = createInitialGameState({
      playerCount: nextSettings.playerCount,
      humanIndex: 0,
      dealerIndex: 0,
      playerNames: nextSettings.playerNames,
    });
    const initialMatch = createMatchState(nextSettings.matchConfig, initialGame.players);
    setGameState(initialGame);
    setMatchState(initialMatch);
    setShowPhaseTransition(false);
    setResolvedDuel(null);
    setRoundBanner(null);
    setSafeToast(null);
  }, []);

  const startNextMatchGame = useCallback(() => {
    if (!matchState) return;
    const nextDealer = matchState.gamesCompleted % settings.playerCount;
    const nextGame = createInitialGameState({
      playerCount: settings.playerCount,
      humanIndex: 0,
      dealerIndex: nextDealer,
      playerNames: settings.playerNames,
    });
    setGameState(nextGame);
    setShowPhaseTransition(false);
    setResolvedDuel(null);
    setRoundBanner(null);
    setSafeToast(null);
  }, [matchState, settings]);

  const returnToStartScreen = useCallback(() => {
    setGameState(null);
    setMatchState(null);
    setShowPhaseTransition(false);
    setResolvedDuel(null);
    setRoundBanner(null);
    setSafeToast(null);
  }, []);

  const recordIfGameOver = useCallback((nextState: GameState) => {
    if (nextState.phase === 'gameOver' && nextState.gameOver) {
      const { loserIndex, skottCount } = nextState.gameOver;
      setMatchState((prevMatch) =>
        prevMatch && !prevMatch.isMatchOver
          ? recordMatchGameResult(prevMatch, loserIndex, skottCount)
          : prevMatch,
      );
    }
  }, []);

  const dispatchAction = useCallback(
    (state: GameState, action: GameAction) => {
      if (action.type === 'PREGAME_PLAY_CARD') {
        const duelBefore = state.preGame?.duel;
        const isDefenderPlay = duelBefore?.turn === 'defender';
        const defenderCard = isDefenderPlay
          ? state.players[action.playerIndex]?.hand.find((c) => c.id === action.cardId)
          : undefined;

        const nextState = applyPreGameAction(state, action);

        if (state.phase === 'preGame' && nextState.phase === 'mainGame') {
          setResolvedDuel(null);
          setRoundBanner(null);
          setShowPhaseTransition(true);
        } else if (nextState.phase === 'gameOver') {
          setResolvedDuel(null);
          setRoundBanner(null);
          recordIfGameOver(nextState);
        } else if (
          isDefenderPlay &&
          duelBefore &&
          defenderCard &&
          nextState.phase === 'preGame' &&
          nextState.preGame &&
          !nextState.preGame.duel.isStalemate
        ) {
          const newEntries = nextState.log.slice(state.log.length);
          const outcomeEntry =
            newEntries.find(
              (e) =>
                e.message.includes('wins the duel') || e.message.includes('Stalemate ended'),
            ) ?? newEntries[newEntries.length - 1];

          setResolvedDuel({
            attackerIndex: duelBefore.attackerIndex,
            defenderIndex: duelBefore.defenderIndex,
            attackerCards: duelBefore.attackerCards,
            defenderCards: [...duelBefore.defenderCards, defenderCard],
            summary: outcomeEntry?.message ?? 'Duel resolved',
          });
        } else {
          setResolvedDuel(null);
        }

        setGameState(nextState);
        return;
      }

      const nextState = applyMainGameAction(state, action);

      // Detect any player who just emptied their hand and became Safe/Out
      const newlySafe = nextState.players.find(
        (p, idx) => p.isOut && !state.players[idx]?.isOut,
      );
      if (newlySafe) {
        const remainingActive = nextState.players.filter((p) => !p.isOut).length;
        setSafeToast({
          id: Date.now() + newlySafe.index,
          message: `${newlySafe.name} is out — Safe! (${remainingActive} ${
            remainingActive === 1 ? 'player' : 'players'
          } left)`,
        });
      }

      if (
        state.mainGame &&
        nextState.mainGame &&
        nextState.mainGame.roundNumber > state.mainGame.roundNumber
      ) {
        const newEntries = nextState.log.slice(state.log.length);
        const highlight = newEntries.find(
          (e) => e.message.includes('An end!') || e.message.includes('picks up'),
        );
        setRoundBanner(highlight?.message ?? null);
      } else {
        setRoundBanner(null);
      }

      recordIfGameOver(nextState);
      setGameState(nextState);
    },
    [recordIfGameOver],
  );

  const currentActorIndex = useMemo<number | null>(() => {
    if (!gameState) return null;
    if (gameState.phase === 'preGame') return getCurrentPreGamePlayerIndex(gameState);
    if (gameState.phase === 'mainGame') return getCurrentMainGamePlayerIndex(gameState);
    return null;
  }, [gameState]);

  const speedTiming = getSpeedTiming(speed);

  // Auto-dismiss Safe toast after a few seconds
  useEffect(() => {
    if (!safeToast) return;
    const timer = window.setTimeout(() => {
      setSafeToast(null);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [safeToast]);

  // Brief pause after a resolved Phase 1 duel so players can see both cards before clearing.
  useEffect(() => {
    if (!resolvedDuel) return;
    const timer = window.setTimeout(() => {
      setResolvedDuel(null);
    }, speedTiming.duelResolveDelayMs);
    return () => window.clearTimeout(timer);
  }, [resolvedDuel, speedTiming.duelResolveDelayMs]);

  // AI bot pacing loop.
  useEffect(() => {
    if (!gameState || showPhaseTransition || resolvedDuel !== null) return;
    if (currentActorIndex === null) return;

    const actor = gameState.players[currentActorIndex];
    if (!actor || actor.isHuman) return;

    const timer = window.setTimeout(() => {
      const botAction = chooseBotAction(gameState, currentActorIndex, settings.difficulty);
      dispatchAction(gameState, botAction);
    }, speedTiming.botDelayMs);

    return () => window.clearTimeout(timer);
  }, [
    gameState,
    currentActorIndex,
    showPhaseTransition,
    resolvedDuel,
    speedTiming.botDelayMs,
    settings.difficulty,
    dispatchAction,
  ]);

  const humanIndex = 0;

  const legalCardIds = useMemo<ReadonlySet<string>>(() => {
    if (!gameState || showPhaseTransition) return new Set();
    if (gameState.phase === 'preGame') {
      return new Set(getLegalPreGameCards(gameState, humanIndex).map((c) => c.id));
    }
    if (gameState.phase === 'mainGame') {
      return new Set(getLegalMainGameCards(gameState, humanIndex).map((c) => c.id));
    }
    return new Set();
  }, [gameState, showPhaseTransition]);

  const humanCanPickUp = useMemo<boolean>(() => {
    if (!gameState || showPhaseTransition) return false;
    return canPickUpPile(gameState, humanIndex);
  }, [gameState, showPhaseTransition]);

  const humanIsEndPlayer = useMemo<boolean>(() => {
    if (!gameState || showPhaseTransition) return false;
    return isEndPlayerTurn(gameState, humanIndex);
  }, [gameState, showPhaseTransition]);

  const handleHumanPlayCard = useCallback(
    (cardId: string) => {
      if (!gameState || showPhaseTransition) return;
      if (gameState.phase === 'preGame') {
        dispatchAction(gameState, {
          type: 'PREGAME_PLAY_CARD',
          playerIndex: humanIndex,
          cardId,
        });
      } else if (gameState.phase === 'mainGame') {
        dispatchAction(gameState, {
          type: 'MAIN_PLAY_CARD',
          playerIndex: humanIndex,
          cardId,
        });
      }
    },
    [gameState, showPhaseTransition, dispatchAction],
  );

  const handleHumanPickUp = useCallback(() => {
    if (!gameState || showPhaseTransition) return;
    if (gameState.phase === 'mainGame') {
      dispatchAction(gameState, {
        type: 'MAIN_PICK_UP',
        playerIndex: humanIndex,
      });
    }
  }, [gameState, showPhaseTransition, dispatchAction]);

  if (!gameState || !matchState) {
    return <StartScreen initialSettings={settings} onStart={startNewMatch} />;
  }

  const humanPlayer = gameState.players[humanIndex]!;
  const { leftBots, topBots, rightBots } = partitionBots(gameState.players);
  const allBots = gameState.players.slice(1);

  const isHumanTurn = !showPhaseTransition && currentActorIndex === humanIndex;
  const attackerIndex = gameState.preGame?.duel.attackerIndex ?? -1;
  const defenderIndex = gameState.preGame?.duel.defenderIndex ?? -1;
  const trompOwnerIndex =
    gameState.preGame?.trompOwnerIndex ?? gameState.mainGame?.trompOwnerIndex ?? null;
  const trumpSuit = gameState.mainGame?.trumpSuit ?? null;

  const renderBotSeat = (bot: Player, compact = false) => (
    <PlayerSeat
      key={bot.id}
      player={bot}
      phase={gameState.phase}
      isCurrentTurn={!showPhaseTransition && currentActorIndex === bot.index}
      isAttacker={gameState.phase === 'preGame' && attackerIndex === bot.index}
      isDefender={gameState.phase === 'preGame' && defenderIndex === bot.index}
      isTrompOwner={trompOwnerIndex === bot.index}
      trumpSuit={trumpSuit}
      totalSkott={matchState.standings[bot.index]?.totalSkott}
      compact={compact}
    />
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#04130e] text-slate-100">
      <PhaseBanner
        state={gameState}
        match={matchState}
        difficulty={settings.difficulty}
        speed={speed}
        onChangeSpeed={setSpeed}
        showLog={showLog}
        onToggleLog={() => setShowLog((v) => !v)}
        onNewGame={returnToStartScreen}
      />

      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Safe Player Floating Toast Banner */}
        {safeToast && (
          <div
            key={safeToast.id}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-emerald-500/95 text-slate-950 font-extrabold text-xs sm:text-sm shadow-2xl shadow-emerald-500/40 border-2 border-emerald-200 flex items-center gap-2"
          >
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-950 text-emerald-300 text-xs font-black">
              ✓
            </span>
            <span>{safeToast.message}</span>
          </div>
        )}

        {/* Main Emerald Felt Table */}
        <main className="flex-1 min-w-0 felt-table overflow-y-auto flex flex-col justify-between p-3 sm:p-4 lg:p-5 gap-3 sm:gap-4">
          {/* Mobile / Tablet Bot Strip (< lg) */}
          <div className="flex lg:hidden flex-wrap items-center justify-center gap-2.5">
            {allBots.map((bot) => renderBotSeat(bot, true))}
          </div>

          {/* Desktop Top Bots Row (>= lg) */}
          <div className="hidden lg:flex items-center justify-center gap-4">
            {topBots.map((bot) => renderBotSeat(bot, topBots.length >= 4))}
          </div>

          {/* Middle Row: Left Bot + Center Arena + Right Bot */}
          <div className="flex-1 flex items-center justify-center gap-4 my-auto">
            {leftBots.length > 0 && (
              <div className="hidden lg:flex flex-col items-center justify-center gap-3 shrink-0">
                {leftBots.map((bot) => renderBotSeat(bot))}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <CenterArena
                state={gameState}
                resolvedDuel={resolvedDuel}
                roundBanner={roundBanner}
                isHumanEndPlayer={humanIsEndPlayer}
                humanHasLegalPlay={legalCardIds.size > 0}
              />
            </div>

            {rightBots.length > 0 && (
              <div className="hidden lg:flex flex-col items-center justify-center gap-3 shrink-0">
                {rightBots.map((bot) => renderBotSeat(bot))}
              </div>
            )}
          </div>

          {/* Bottom: Human Player Hand & Controls */}
          <div className="w-full max-w-5xl mx-auto">
            <PlayerHand
              player={humanPlayer}
              phase={gameState.phase}
              isHumanTurn={isHumanTurn}
              isEndPlayer={humanIsEndPlayer}
              isAttacker={gameState.phase === 'preGame' && attackerIndex === humanIndex}
              isDefender={gameState.phase === 'preGame' && defenderIndex === humanIndex}
              isTrompOwner={trompOwnerIndex === humanIndex}
              trumpSuit={trumpSuit}
              totalSkott={matchState.standings[humanIndex]?.totalSkott}
              legalCardIds={legalCardIds}
              canPickUp={humanCanPickUp}
              activePileCount={gameState.mainGame?.activePile.length ?? 0}
              onPlayCard={handleHumanPlayCard}
              onPickUpPile={handleHumanPickUp}
            />
          </div>
        </main>

        {/* Action Log Sidebar (Desktop inline / Mobile overlay drawer) */}
        {showLog && (
          <>
            <div className="hidden md:block w-72 lg:w-80 shrink-0 h-full">
              <ActionLog entries={gameState.log} onClose={() => setShowLog(false)} />
            </div>

            <div className="md:hidden fixed inset-y-0 right-0 z-40 w-72 max-w-[85vw] shadow-2xl">
              <ActionLog entries={gameState.log} onClose={() => setShowLog(false)} />
            </div>
          </>
        )}
      </div>

      {/* Phase 1 -> Phase 2 Transition Overlay */}
      {showPhaseTransition && gameState.phase === 'mainGame' && (
        <PhaseTransitionOverlay
          state={gameState}
          onContinue={() => setShowPhaseTransition(false)}
        />
      )}

      {/* Game Over / Match Leaderboard Modal */}
      {gameState.phase === 'gameOver' && (
        <GameOverModal
          state={gameState}
          match={matchState}
          onNextGame={startNextMatchGame}
          onPlayAgain={() => startNewMatch(settings)}
          onChangeSettings={returnToStartScreen}
        />
      )}
    </div>
  );
}
