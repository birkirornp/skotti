import { useMemo } from 'react';
import { Card, GamePhase, Player, Suit } from '../engine/types';
import { PlayingCard, SUIT_META } from './PlayingCard';

interface PlayerHandProps {
  player: Player;
  phase: GamePhase;
  isHumanTurn: boolean;
  isEndPlayer: boolean;
  isAttacker: boolean;
  isDefender: boolean;
  isTrompOwner: boolean;
  trumpSuit: Suit | null;
  totalSkott?: number;
  legalCardIds: ReadonlySet<string>;
  canPickUp: boolean;
  activePileCount: number;
  onPlayCard: (cardId: string) => void;
  onPickUpPile: () => void;
}

const SUIT_ORDER: Record<Suit, number> = {
  clubs: 0,
  diamonds: 1,
  spades: 2,
  hearts: 3,
};

export function PlayerHand({
  player,
  phase,
  isHumanTurn,
  isEndPlayer,
  isAttacker,
  isDefender,
  isTrompOwner,
  trumpSuit,
  totalSkott,
  legalCardIds,
  canPickUp,
  activePileCount,
  onPlayCard,
  onPickUpPile,
}: PlayerHandProps) {
  const displayCards = useMemo<readonly Card[]>(() => {
    if (phase !== 'mainGame' || !trumpSuit) {
      return player.hand;
    }
    return [...player.hand].sort((a, b) => {
      const aTrump = a.suit === trumpSuit ? 1 : 0;
      const bTrump = b.suit === trumpSuit ? 1 : 0;
      if (aTrump !== bTrump) return aTrump - bTrump;
      if (a.suit !== b.suit) return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
      return a.rank - b.rank;
    });
  }, [player.hand, phase, trumpSuit]);

  const hasLegalPlay = legalCardIds.size > 0;
  const isMandatoryPickup = phase === 'mainGame' && isHumanTurn && canPickUp && !hasLegalPlay;
  const showEndPlayerAlert = phase === 'mainGame' && isHumanTurn && isEndPlayer;
  const trumpSymbol = trumpSuit ? SUIT_META[trumpSuit].symbol : null;

  const overlapClass =
    displayCards.length > 14
      ? '-space-x-9 sm:-space-x-8'
      : displayCards.length > 9
        ? '-space-x-6 sm:-space-x-5'
        : displayCards.length > 6
          ? '-space-x-3 sm:-space-x-2'
          : 'gap-2 sm:gap-3';

  let turnPrompt = '';
  if (player.isOut) {
    turnPrompt = 'You emptied your hand — you are safe!';
  } else if (isHumanTurn) {
    if (phase === 'preGame') {
      turnPrompt = isAttacker
        ? 'Your turn to Attack — play any card'
        : 'Your turn to Defend — play any card (higher or lower)';
    } else if (phase === 'mainGame') {
      if (activePileCount === 0) {
        turnPrompt = 'Your turn to Lead — play any card to start the round';
      } else if (hasLegalPlay) {
        turnPrompt = 'Beat the top card (or trump anytime) — or voluntarily pick up';
      } else {
        turnPrompt = 'No legal play available — you must pick up the pile';
      }
    }
  } else if (phase === 'preGame' && player.hand.length === 0) {
    turnPrompt = 'Out of Phase 1 cards — waiting for other duels to finish';
  }

  return (
    <section
      className={`w-full rounded-2xl border backdrop-blur-md transition-all duration-200 px-3 sm:px-5 py-3 ${
        player.isOut
          ? 'bg-slate-900/55 border-slate-600/60 opacity-85'
          : showEndPlayerAlert && hasLegalPlay
            ? 'bg-slate-950/90 border-emerald-400 shadow-[0_0_32px_rgba(52,211,153,0.35)] ring-1 ring-emerald-300/60'
            : isHumanTurn
              ? 'bg-slate-950/85 border-amber-400 shadow-[0_0_30px_rgba(251,191,36,0.28)]'
              : 'bg-slate-950/75 border-emerald-500/20'
      }`}
    >
      {/* Prominent End Player Alert Banner */}
      {showEndPlayerAlert && (
        <div
          className={`mb-2.5 px-3.5 py-2 rounded-xl border flex flex-wrap items-center justify-center gap-2 text-center text-xs sm:text-sm font-extrabold ${
            hasLegalPlay
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100 shadow-inner'
              : 'bg-rose-500/20 border-rose-400/50 text-rose-100'
          }`}
        >
          <span className="px-2 py-0.5 rounded-md text-[10px] uppercase tracking-widest bg-emerald-400 text-slate-950 font-black">
            End Player
          </span>
          <span>
            {hasLegalPlay
              ? 'You are the End Player — playing a legal card discards the pile & gives you the lead!'
              : 'You are the End Player, but have no legal beat — you must pick up the pile.'}
          </span>
        </div>
      )}

      {/* Header row: Human badges + Prompt + Pick Up button */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="font-extrabold text-sm sm:text-base text-white">{player.name}</span>

          {isHumanTurn && !player.isOut && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide bg-amber-400 text-slate-950">
              Your Turn
            </span>
          )}

          {player.isOut && (
            <span className="px-2.5 py-0.5 rounded-md text-xs font-black uppercase tracking-widest bg-emerald-500/25 text-emerald-200 border border-emerald-400/60">
              SAFE
            </span>
          )}

          {phase === 'preGame' && isAttacker && (
            <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-orange-500/25 text-orange-200 border border-orange-400/45">
              Attacker
            </span>
          )}

          {phase === 'preGame' && isDefender && (
            <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-sky-500/25 text-sky-200 border border-sky-400/45">
              Defender
            </span>
          )}

          {isTrompOwner && (
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-400/20 text-amber-200 border border-amber-400/45">
              ★ Tromp{trumpSymbol ? ` ${trumpSymbol}` : ''}
            </span>
          )}

          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-slate-200 border border-slate-700 text-xs font-semibold tabular-nums">
            Hand: <strong className="text-white">{player.hand.length}</strong>
          </span>

          {phase === 'preGame' && (
            <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-200 border border-emerald-500/30 text-xs font-semibold tabular-nums">
              Main Pile: <strong className="text-emerald-100">{player.mainGamePile.length}</strong>
            </span>
          )}

          {totalSkott !== undefined && totalSkott > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-200 border border-rose-400/35 text-xs font-bold tabular-nums">
              Match Skott: {totalSkott}
            </span>
          )}
        </div>

        {/* Right: Turn prompt + Pick Up Pile CTA */}
        <div className="flex flex-wrap items-center gap-2.5">
          {turnPrompt && !showEndPlayerAlert && (
            <span
              className={`text-xs font-medium ${
                isHumanTurn ? 'text-amber-200' : 'text-slate-400'
              }`}
            >
              {turnPrompt}
            </span>
          )}

          {phase === 'mainGame' && isHumanTurn && canPickUp && (
            <button
              type="button"
              onClick={onPickUpPile}
              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer active:scale-95 ${
                isMandatoryPickup
                  ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-lg shadow-rose-500/30 ring-2 ring-rose-300/70'
                  : 'bg-slate-800 hover:bg-amber-500/25 text-amber-200 border border-amber-400/50 hover:border-amber-300'
              }`}
            >
              Pick Up Pile ({activePileCount})
              {!isMandatoryPickup && (
                <span className="ml-1 text-[11px] font-normal text-amber-200/80">· Voluntary</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Cards row */}
      <div className="w-full overflow-x-auto pb-1 pt-3">
        {displayCards.length > 0 ? (
          <div className={`flex items-end justify-center min-w-min px-3 ${overlapClass}`}>
            {displayCards.map((card) => {
              const isLegal = isHumanTurn && legalCardIds.has(card.id);
              const isDimmed = isHumanTurn && !isLegal;
              const isTrump = phase === 'mainGame' && trumpSuit === card.suit;
              return (
                <div
                  key={card.id}
                  className="transition-transform duration-150 hover:z-30"
                >
                  <PlayingCard
                    card={card}
                    size={phase === 'preGame' ? 'lg' : 'md'}
                    isTrump={isTrump}
                    playable={isLegal}
                    dimmed={isDimmed}
                    onClick={() => onPlayCard(card.id)}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-24 flex items-center justify-center text-sm text-emerald-200/75 italic">
            {player.isOut
              ? '✓ SAFE! Watching remaining players finish the game...'
              : 'Your hand is empty.'}
          </div>
        )}
      </div>
    </section>
  );
}
