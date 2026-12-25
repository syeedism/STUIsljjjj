// Brassbell Vault theme bible. Locked before any art or audio: every file in this slot reads from here.
import type { WinTier } from '../_kit/theme.ts';

export const PALETTE = {
  walnut: '#1a0f0a',
  mahogany: '#3a1f14',
  frame: '#24140d',
  cell: '#2c1a12',
  cellAlt: '#331f15',
  brass: '#f2b84b',
  copper: '#ff8a4c',
  steam: '#f5ead6',
  gauge: '#4fd1c5',
  ink: '#120904',
} as const;

/** Warm gaslight from the upper left draws a pale gold rim; the teal glass of the pressure gauges throws a fill from the lower right. */
export const RIM_LIGHT = {
  key: { color: '#ffe2a8', from: 'upper-left', strokeWidth: 2.2 },
  fill: { color: PALETTE.gauge, from: 'lower-right', opacity: 0.5 },
} as const;

export const SAFE_ZONES = {
  symbolArt: { x: 10, y: 10, w: 80, h: 80 },
  /** Coin value text sits in the middle of the coin face */
  coinValue: { x: 22, y: 38, w: 56, h: 26 },
  framePadding: 0.03,
  hudBandPx: 44,
  /** Jackpot plaques sit in a band above the reels */
  jackpotBandPx: 40,
} as const;

export const WIN_TIERS: readonly WinTier[] = [
  { id: 'tier1', label: 'Win', min: 0.0001 },
  { id: 'tier2', label: 'Nice Win', min: 3 },
  { id: 'tier3', label: 'Big Win', min: 20 },
  { id: 'tier4', label: 'Vault Cracked', min: 100 },
];
