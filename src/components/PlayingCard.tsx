import { Card, Suit, formatRank } from '../engine/types';

export const SUIT_META: Record<
  Suit,
  { symbol: string; label: string; isRed: boolean; badgeClass: string }
> = {
  hearts: {
    symbol: '♥',
    label: 'Hearts',
    isRed: true,
    badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  },
  diamonds: {
    symbol: '♦',
    label: 'Diamonds',
    isRed: true,
    badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  },
  clubs: {
    symbol: '♣',
    label: 'Clubs',
    isRed: false,
    badgeClass: 'bg-slate-700/70 text-slate-100 border-slate-400/40',
  },
  spades: {
    symbol: '♠',
    label: 'Spades',
    isRed: false,
    badgeClass: 'bg-slate-700/70 text-slate-100 border-slate-400/40',
  },
};

type CardSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<CardSize, { box: string; rank: string; pip: string; center: string }> = {
  xs: {
    box: 'w-9 h-13 rounded-md',
    rank: 'text-[10px] leading-none',
    pip: 'text-[10px] leading-none',
    center: 'text-base',
  },
  sm: {
    box: 'w-14 h-20 rounded-lg',
    rank: 'text-xs leading-none',
    pip: 'text-xs leading-none',
    center: 'text-2xl',
  },
  md: {
    box: 'w-[4.5rem] h-[6.5rem] sm:w-20 sm:h-28 rounded-xl',
    rank: 'text-sm leading-none',
    pip: 'text-xs leading-none',
    center: 'text-3xl',
  },
  lg: {
    box: 'w-22 h-32 sm:w-24 sm:h-34 rounded-xl',
    rank: 'text-base leading-none',
    pip: 'text-sm leading-none',
    center: 'text-4xl',
  },
};

interface PlayingCardProps {
  card: Card;
  size?: CardSize;
  isTrump?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

export function PlayingCard({
  card,
  size = 'md',
  isTrump = false,
  playable = false,
  dimmed = false,
  selected = false,
  onClick,
  className = '',
}: PlayingCardProps) {
  const meta = SUIT_META[card.suit];
  const dims = SIZE_CLASSES[size];
  const rankStr = formatRank(card.rank);
  const colorClass = meta.isRed ? 'text-rose-600' : 'text-slate-900';

  const interactiveClasses = onClick
    ? playable
      ? 'cursor-pointer hover:-translate-y-3 hover:shadow-xl hover:shadow-amber-400/25 hover:ring-2 hover:ring-amber-300 active:translate-y-0 transition-all duration-150'
      : 'cursor-not-allowed'
    : '';

  const stateClasses = dimmed
    ? 'opacity-45 brightness-75 saturate-75'
    : playable
      ? 'ring-2 ring-amber-300/80 shadow-lg shadow-amber-400/20'
      : 'shadow-md shadow-black/40';

  const trumpAccent = isTrump
    ? 'bg-gradient-to-b from-amber-50 via-[#fffdf7] to-amber-50/90 border-amber-400'
    : 'bg-[#fffdf9] border-slate-300';

  const selectedClasses = selected ? '-translate-y-3 ring-2 ring-emerald-400' : '';

  const content = (
    <>
      {/* Top-left corner index */}
      <div className={`absolute top-1.5 left-1.5 flex flex-col items-center font-bold ${colorClass}`}>
        <span className={dims.rank}>{rankStr}</span>
        <span className={dims.pip}>{meta.symbol}</span>
      </div>

      {/* Center suit symbol */}
      <div className={`flex items-center justify-center ${colorClass} ${dims.center} select-none`}>
        {meta.symbol}
      </div>

      {/* Trump indicator dot/star */}
      {isTrump && (
        <span
          title="Trump suit"
          className="absolute top-1 right-1 text-[10px] font-bold text-amber-500 leading-none select-none"
        >
          ★
        </span>
      )}

      {/* Bottom-right corner index */}
      <div
        className={`absolute bottom-1.5 right-1.5 flex flex-col items-center font-bold rotate-180 ${colorClass}`}
      >
        <span className={dims.rank}>{rankStr}</span>
        <span className={dims.pip}>{meta.symbol}</span>
      </div>
    </>
  );

  const baseClasses = `relative inline-flex items-center justify-center border select-none shrink-0 ${dims.box} ${trumpAccent} ${stateClasses} ${interactiveClasses} ${selectedClasses} ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={playable ? onClick : undefined}
        disabled={!playable}
        aria-label={`${rankStr} of ${meta.label}${isTrump ? ' (Trump)' : ''}`}
        className={baseClasses}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      aria-label={`${rankStr} of ${meta.label}${isTrump ? ' (Trump)' : ''}`}
      className={baseClasses}
    >
      {content}
    </div>
  );
}

interface CardBackProps {
  size?: CardSize;
  label?: string;
  className?: string;
}

export function CardBack({ size = 'md', label, className = '' }: CardBackProps) {
  const dims = SIZE_CLASSES[size];
  return (
    <div
      className={`relative inline-flex items-center justify-center border-2 border-slate-200/80 shadow-md shadow-black/50 select-none shrink-0 p-1 bg-slate-900 ${dims.box} ${className}`}
    >
      <div className="w-full h-full rounded-[inherit] card-back-pattern border border-amber-300/40 flex items-center justify-center">
        {label ? (
          <span className="px-1.5 py-0.5 rounded bg-slate-950/80 text-amber-200 text-xs font-bold border border-amber-400/30">
            {label}
          </span>
        ) : (
          <span className="text-amber-300/60 text-sm">✦</span>
        )}
      </div>
    </div>
  );
}
