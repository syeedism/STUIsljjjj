// Frostvein Ways theme bible. Locked before any art or audio: every file in this slot reads from here.
import type { WinTier } from '../_kit/theme.ts';

export const PALETTE = {
  night: '#06122b',
  ice: '#0d2a4d',
  frame: '#081a36',
  cell: '#0c2244',
  cellAlt: '#102a52',
  aurora: '#5cffc2',
  violet: '#b18cff',
  frost: '#bfe9ff',
  snow: '#f2f8ff',
  ink: '#030a18',
} as const;

/** Cold moonlight from the upper right draws a white rim; the aurora throws a green fill rim from the lower left. */
export const RIM_LIGHT = {
  key: { color: '#e6f4ff', from: 'upper-right', strokeWidth: 2.2 },
  fill: { color: PALETTE.aurora, from: 'lower-left', opacity: 0.55 },
} as const;

export const SAFE_ZONES = {
  symbolArt: { x: 10, y: 10, w: 80, h: 80 },
  /** Ice wild multiplier badge */
  badge: { x: 62, y: 4, w: 34, h: 22 },
  framePadding: 0.03,
  hudBandPx: 44,
} as const;

export const WIN_TIERS: readonly WinTier[] = [
  { id: 'tier1', label: 'Win', min: 0.0001 },
  { id: 'tier2', label: 'Nice Win', min: 2 },
  { id: 'tier3', label: 'Big Win', min: 12 },
  { id: 'tier4', label: 'Aurora Win', min: 60 },
];
