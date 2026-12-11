import { GameState } from '../engine/types';
import { PlayingCard, SUIT_META } from './PlayingCard';

interface PhaseTransitionOverlayProps {
  state: GameState;
  onContinue: () => void;
}

export function PhaseTransitionOverlay({ state, onContinue }: PhaseTransitionOverlayProps) {
  if (!state.mainGame) return null;

  const { trompCard, trompOwnerIndex, trumpSuit, roundStarterIndex } = state.mainGame;
  const trumpMeta = SUIT_META[trumpSuit];
  const ownerName = state.players[trompOwnerIndex]?.name ?? 'Player';
  const starterName = state.players[roundStarterIndex]?.name ?? ownerName;
  const safePlayers = state.players.filter((p) => p.isOut);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-amber-400/40 shadow-2xl shadow-black/75 p-6 text-center">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-amber-400/20 text-amber-200 border border-amber-400/40">
          Phase 1 Complete · Tromp Revealed
        </span>

        <div className="mt-5 flex flex-col items-center">
          {trompCard && (
            <div className="p-2 rounded-2xl bg-amber-400/10 ring-2 ring-amber-400/50 shadow-xl shadow-amber-500/20">
              <PlayingCard card={trompCard} size="lg" isTrump />
            </div>
          )}

          <h2 className="mt-4 text-2xl font-black text-white flex items-center justify-center gap-2">
            <span className={trumpMeta.isRed ? 'text-rose-400' : 'text-slate-100'}>
              {trumpMeta.symbol}
            </span>
            <span>{trumpMeta.label} is Trump!</span>
          </h2>

          <p className="mt-1 text-sm text-slate-300">
            <strong className="text-amber-200">{ownerName}</strong> revealed the Tromp card.{' '}
            <strong className="text-emerald-200">{starterName}</strong> starts Round 1.
          </p>
        </div>

        {/* Safe players callout */}
        {safePlayers.length > 0 && (
          <div className="mt-4 rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-100">
            <div className="font-bold text-emerald-200 uppercase tracking-wide mb-0.5">
              Finished with 0 Cards — Immediately Safe!
            </div>
            <div>{safePlayers.map((p) => p.name).join(', ')} will sit out Phase 2.</div>
          </div>
        )}

        {/* Phase 2 starting hand counts */}
        <div className="mt-4 rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-left">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Phase 2 Starting Hands
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {state.players.map((player) => (
              <div
                key={player.id}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800/80"
              >
                <span className="font-semibold text-slate-200 truncate">{player.name}</span>
                {player.isOut ? (
                  <span className="text-[11px] font-bold text-emerald-300">Safe!</span>
                ) : (
                  <span className="font-bold text-amber-200 tabular-nums">
                    {player.hand.length} cards
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onContinue}
          className="mt-6 w-full py-3 px-5 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-slate-950 font-extrabold text-sm tracking-wide shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
        >
          Start Phase 2
        </button>
      </div>
    </div>
  );
}
