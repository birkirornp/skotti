import { Card, GameState } from '../engine/types';
import { CardBack, PlayingCard, SUIT_META } from './PlayingCard';

export interface ResolvedDuelSnapshot {
  readonly attackerIndex: number;
  readonly defenderIndex: number;
  readonly attackerCards: readonly Card[];
  readonly defenderCards: readonly Card[];
  readonly summary: string;
}

interface CenterArenaProps {
  state: GameState;
  resolvedDuel: ResolvedDuelSnapshot | null;
  roundBanner: string | null;
  isHumanEndPlayer: boolean;
  humanHasLegalPlay: boolean;
}

export function CenterArena({
  state,
  resolvedDuel,
  roundBanner,
  isHumanEndPlayer,
  humanHasLegalPlay,
}: CenterArenaProps) {
  if (state.phase === 'preGame' && state.preGame) {
    const { deck, trompOwnerIndex, duel } = state.preGame;

    const showingSnapshot = resolvedDuel !== null && duel.attackerCards.length === 0;
    const displayAttackerIndex = showingSnapshot ? resolvedDuel.attackerIndex : duel.attackerIndex;
    const displayDefenderIndex = showingSnapshot ? resolvedDuel.defenderIndex : duel.defenderIndex;
    const attackerCards = showingSnapshot ? resolvedDuel.attackerCards : duel.attackerCards;
    const defenderCards = showingSnapshot ? resolvedDuel.defenderCards : duel.defenderCards;
    const isStalemate = !showingSnapshot && duel.isStalemate;

    const attackerName = state.players[displayAttackerIndex]?.name ?? 'Attacker';
    const defenderName = state.players[displayDefenderIndex]?.name ?? 'Defender';
    const trompOwnerName =
      trompOwnerIndex !== null ? state.players[trompOwnerIndex]?.name ?? null : null;

    const cardsAtStake = attackerCards.length + defenderCards.length;

    return (
      <div className="w-full max-w-2xl mx-auto rounded-3xl bg-emerald-950/55 border border-emerald-400/20 shadow-inner shadow-black/40 px-4 sm:px-6 py-4 sm:py-5">
        {/* Matchup Header */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-4 text-center">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-500/20 text-orange-200 border border-orange-400/35">
            {attackerName}
          </span>
          <span className="text-xs font-black uppercase tracking-widest text-emerald-300/70">
            vs
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-200 border border-sky-400/35">
            {defenderName}
          </span>

          {isStalemate && (
            <span className="ml-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wide bg-amber-400 text-slate-950 animate-pulse">
              Stalemate! ({cardsAtStake} cards at stake)
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-8">
          {/* Draw Deck */}
          <div className="flex flex-col items-center gap-1.5 shrink-0">
            <div className="relative">
              {deck.length > 0 ? (
                <>
                  {deck.length > 2 && (
                    <CardBack
                      size="sm"
                      className="absolute -top-1 -left-1 opacity-60 pointer-events-none"
                    />
                  )}
                  <CardBack
                    size="sm"
                    label={String(deck.length)}
                    className={
                      deck.length === 1
                        ? 'ring-2 ring-amber-400 shadow-lg shadow-amber-400/30'
                        : ''
                    }
                  />
                </>
              ) : (
                <div className="w-14 h-20 rounded-lg border-2 border-dashed border-emerald-500/30 flex items-center justify-center text-[10px] font-semibold text-emerald-300/50 text-center px-1">
                  Empty
                </div>
              )}
            </div>

            <span className="text-[11px] font-semibold text-emerald-200/80">
              {deck.length === 1 ? 'Last Card (Tromp)' : `Deck: ${deck.length}`}
            </span>

            {trompOwnerName && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/15 text-amber-200 border border-amber-400/35">
                ★ {trompOwnerName} holds Tromp
              </span>
            )}
          </div>

          <div className="hidden sm:block h-24 w-px bg-emerald-400/15" />

          {/* Duel Cards */}
          <div className="flex items-center justify-center gap-5 sm:gap-7">
            {/* Attacker Side */}
            <div className="flex flex-col items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-orange-300/90">
                {attackerName}
              </span>
              <div className="relative min-w-[5rem] h-28 flex items-center justify-center">
                {attackerCards.length > 0 ? (
                  <div className="flex items-center -space-x-10">
                    {attackerCards.map((card, idx) => (
                      <div
                        key={card.id}
                        style={{ zIndex: idx + 1 }}
                        className={idx < attackerCards.length - 1 ? 'opacity-80 scale-95' : ''}
                      >
                        <PlayingCard card={card} size="md" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="w-[4.5rem] h-[6.5rem] sm:w-20 sm:h-28 rounded-xl border-2 border-dashed border-orange-400/35 bg-orange-950/20 flex items-center justify-center text-[11px] text-orange-200/60 font-medium text-center px-1">
                    Attacks
                  </div>
                )}
              </div>
            </div>

            {/* Center VS divider */}
            <div className="flex flex-col items-center">
              <span className="text-lg font-black text-emerald-300/40 select-none">⚔</span>
            </div>

            {/* Defender Side */}
            <div className="flex flex-col items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300/90">
                {defenderName}
              </span>
              <div className="relative min-w-[5rem] h-28 flex items-center justify-center">
                {defenderCards.length > 0 ? (
                  <div className="flex items-center -space-x-10">
                    {defenderCards.map((card, idx) => (
                      <div
                        key={card.id}
                        style={{ zIndex: idx + 1 }}
                        className={idx < defenderCards.length - 1 ? 'opacity-80 scale-95' : ''}
                      >
                        <PlayingCard card={card} size="md" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="w-[4.5rem] h-[6.5rem] sm:w-20 sm:h-28 rounded-xl border-2 border-dashed border-sky-400/35 bg-sky-950/20 flex items-center justify-center text-[11px] text-sky-200/60 font-medium text-center px-1">
                    Defends
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Outcome / status strip */}
        <div className="mt-3 min-h-[22px] flex items-center justify-center">
          {showingSnapshot ? (
            <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-amber-400/20 text-amber-100 border border-amber-400/40">
              {resolvedDuel.summary}
            </span>
          ) : isStalemate ? (
            <span className="text-xs font-semibold text-amber-200">
              Ranks tied! {duel.turn === 'attacker' ? attackerName : defenderName} plays next to break the stalemate.
            </span>
          ) : (
            <span className="text-xs text-emerald-200/70">
              Suits ignored in Phase 1 · Highest rank wins the duel
            </span>
          )}
        </div>
      </div>
    );
  }

  if (state.phase === 'mainGame' && state.mainGame) {
    const { trumpSuit, activePile, discardPile, roundActivePlayerCount, currentPlayerIndex } =
      state.mainGame;
    const trumpMeta = SUIT_META[trumpSuit];
    const currentName = state.players[currentPlayerIndex]?.name ?? 'Player';
    const remainingActiveCount = state.players.filter((p) => !p.isOut).length;

    const topEntry = activePile.length > 0 ? activePile[activePile.length - 1]! : null;
    const previousEntries = activePile.length > 1 ? activePile.slice(0, -1).slice(-5) : [];

    return (
      <div
        className={`w-full max-w-2xl mx-auto rounded-3xl border shadow-inner shadow-black/40 px-4 sm:px-6 py-4 sm:py-5 transition-colors duration-200 ${
          isHumanEndPlayer && humanHasLegalPlay
            ? 'bg-emerald-950/70 border-emerald-400/60 shadow-[0_0_28px_rgba(52,211,153,0.22)]'
            : 'bg-emerald-950/55 border-emerald-400/20'
        }`}
      >
        {/* Top status pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${trumpMeta.badgeClass}`}
          >
            <span className="text-base leading-none">{trumpMeta.symbol}</span>
            <span>Trump: {trumpMeta.label}</span>
          </span>

          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border tabular-nums ${
              isHumanEndPlayer
                ? 'bg-emerald-500/25 text-emerald-100 border-emerald-300/60 font-extrabold'
                : 'bg-slate-900/80 text-emerald-200 border-emerald-500/30'
            }`}
          >
            Circle: <strong>{activePile.length}</strong> / {roundActivePlayerCount}
          </span>

          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-900/80 text-slate-200 border border-slate-700 tabular-nums">
            Active: <strong className="text-emerald-300">{remainingActiveCount}</strong>
          </span>

          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-900/80 text-slate-300 border border-slate-700 tabular-nums">
            Discarded: <strong className="text-white">{discardPile.length}</strong>
          </span>
        </div>

        {/* Center-pile End Player Badge */}
        {isHumanEndPlayer && (
          <div className="mb-3 flex justify-center">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${
                humanHasLegalPlay
                  ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow-lg shadow-emerald-400/25 animate-pulse'
                  : 'bg-rose-500/25 text-rose-100 border-rose-400/50'
              }`}
            >
              <span>★</span>
              <span>
                {humanHasLegalPlay
                  ? 'End Player — Play a card to close the circle & discard!'
                  : 'End Player — No legal beat (must pick up)'}
              </span>
            </span>
          </div>
        )}

        {/* Center Active Pile + Discard stack */}
        <div className="flex items-center justify-center gap-6 sm:gap-10 min-h-[9rem]">
          {/* Active Pile */}
          <div className="flex flex-col items-center gap-2">
            {topEntry ? (
              <div className="flex items-center justify-center">
                {previousEntries.length > 0 && (
                  <div className="flex items-center -space-x-10 mr-[-2.25rem]">
                    {previousEntries.map((entry, idx) => (
                      <div
                        key={entry.card.id}
                        style={{
                          zIndex: idx + 1,
                          transform: `rotate(${(idx - previousEntries.length) * 4}deg)`,
                        }}
                        className="opacity-75 scale-90"
                      >
                        <PlayingCard
                          card={entry.card}
                          size="md"
                          isTrump={entry.card.suit === trumpSuit}
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="relative z-20">
                  <PlayingCard
                    card={topEntry.card}
                    size="lg"
                    isTrump={topEntry.card.suit === trumpSuit}
                    className="shadow-2xl shadow-black/60"
                  />
                </div>
              </div>
            ) : (
              <div className="w-24 h-34 rounded-xl border-2 border-dashed border-emerald-400/35 bg-emerald-950/30 flex flex-col items-center justify-center text-center px-2 gap-1">
                <span className="text-xl text-emerald-400/40">{trumpMeta.symbol}</span>
                <span className="text-[11px] font-semibold text-emerald-200/70">
                  {currentName} leads
                </span>
              </div>
            )}

            <div className="text-xs text-emerald-100/85 font-medium">
              {topEntry ? (
                <>
                  Played by{' '}
                  <strong className="text-amber-200">
                    {state.players[topEntry.playerIndex]?.name}
                  </strong>
                  {' · '}
                  <span>
                    {activePile.length} card{activePile.length === 1 ? '' : 's'} in pile
                  </span>
                </>
              ) : (
                <span>New round — any card may lead</span>
              )}
            </div>
          </div>

          {/* Discard visual stack */}
          {discardPile.length > 0 && (
            <div className="hidden sm:flex flex-col items-center gap-1.5 opacity-85">
              <div className="relative">
                <CardBack size="sm" label={String(discardPile.length)} className="opacity-75" />
              </div>
              <span className="text-[11px] font-semibold text-slate-300">Discarded</span>
            </div>
          )}
        </div>

        {/* Brief toast banner for "An End" or Pickup */}
        <div className="mt-2.5 min-h-[22px] flex items-center justify-center">
          {roundBanner ? (
            <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-amber-400/20 text-amber-100 border border-amber-400/40">
              {roundBanner}
            </span>
          ) : (
            <span className="text-xs text-emerald-200/65">
              {activePile.length > 0
                ? `${currentName}'s turn — beat top card or pick up pile`
                : `Waiting for ${currentName} to play the opening card`}
            </span>
          )}
        </div>
      </div>
    );
  }

  return null;
}
