import React from 'react';
import type { Card, Suit } from '../games/pokerEngine';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  fourColor?: boolean;
  highlight?: boolean;
  dim?: boolean;
  className?: string;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

function getSuitColor(suit: Suit, fourColor: boolean): string {
  if (fourColor) {
    if (suit === 's') return '#0f172a';
    if (suit === 'h') return '#dc2626';
    if (suit === 'd') return '#2563eb';
    return '#15803d';
  }
  return suit === 'h' || suit === 'd' ? '#dc2626' : '#0f172a';
}

function formatRank(rank: number): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  if (rank === 10) return '10';
  return String(rank);
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps['size']>, { box: string; rank: string; cornerSuit: string; center: string }> = {
  xs: { box: 'w-7 h-10 rounded-[5px]', rank: 'text-[10px]', cornerSuit: 'text-[8px]', center: 'text-sm' },
  sm: { box: 'w-10 h-14 rounded-md', rank: 'text-xs', cornerSuit: 'text-[9px]', center: 'text-lg' },
  md: { box: 'w-13 h-[74px] rounded-lg', rank: 'text-sm', cornerSuit: 'text-[10px]', center: 'text-2xl' },
  lg: { box: 'w-16 h-[92px] rounded-xl', rank: 'text-base', cornerSuit: 'text-xs', center: 'text-3xl' },
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  size = 'md',
  fourColor = true,
  highlight = false,
  dim = false,
  className = '',
}) => {
  const sz = SIZE_CLASSES[size];

  if (faceDown || !card) {
    return (
      <div
        className={`${sz.box} relative shrink-0 select-none overflow-hidden border border-[#f2b824]/45 shadow-[0_6px_16px_rgba(0,0,0,0.55)] bg-[#0f172a] ${dim ? 'opacity-40' : ''} ${className}`}
      >
        <div
          className="absolute inset-[2px] rounded-[inherit] border border-[#f2b824]/25"
          style={{
            background:
              'repeating-linear-gradient(45deg, rgba(242,184,36,0.14) 0px, rgba(242,184,36,0.14) 2px, rgba(15,23,42,0.96) 2px, rgba(15,23,42,0.96) 7px)',
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-3.5 h-3.5 rotate-45 border border-[#f2b824]/70 bg-[#1e293b]/90 shadow-[0_0_8px_rgba(242,184,36,0.35)]" />
        </div>
      </div>
    );
  }

  const color = getSuitColor(card.suit, fourColor);
  const symbol = SUIT_SYMBOL[card.suit];
  const rankLabel = formatRank(card.rank);

  return (
    <div
      className={`${sz.box} relative shrink-0 select-none bg-gradient-to-br from-[#ffffff] via-[#f8fafc] to-[#e2e8f0] border transition-transform duration-200 ${
        highlight
          ? 'border-[#f2b824] ring-2 ring-[#f2b824]/80 shadow-[0_0_20px_rgba(242,184,36,0.55)] -translate-y-1'
          : 'border-slate-300/90 shadow-[0_6px_16px_rgba(0,0,0,0.5)]'
      } ${dim ? 'opacity-45 grayscale' : ''} ${className}`}
    >
      {/* Top-left rank & suit */}
      <div
        className="absolute top-[2px] left-[4px] leading-none font-extrabold flex flex-col items-center tracking-tighter"
        style={{ color }}
      >
        <span className={sz.rank}>{rankLabel}</span>
        <span className={`${sz.cornerSuit} -mt-[1px]`}>{symbol}</span>
      </div>

      {/* Center crisp suit pip */}
      <div
        className={`absolute inset-0 flex items-center justify-center ${sz.center} leading-none font-bold pointer-events-none`}
        style={{ color }}
      >
        {symbol}
      </div>

      {/* Bottom-right mirrored corner */}
      <div
        className="absolute bottom-[2px] right-[4px] leading-none font-extrabold flex flex-col items-center rotate-180 tracking-tighter"
        style={{ color }}
      >
        <span className={sz.rank}>{rankLabel}</span>
        <span className={`${sz.cornerSuit} -mt-[1px]`}>{symbol}</span>
      </div>
    </div>
  );
};
