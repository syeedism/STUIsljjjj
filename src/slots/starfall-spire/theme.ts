// Starfall Spire theme bible. Locked before any art or audio: every file in this slot reads from here.
import type { WinTier } from '../_kit/theme.ts';

export const PALETTE = {
  void: '#070818',
  nebula: '#1b1446',
  frame: '#0d0b2a',
  cell: '#14113a',
  cellAlt: '#1a1648',
  starlight: '#ffd56b',
  nova: '#ff5fd2',
  cyan: '#66e7ff',
  white: '#f4f1ff',
  ink: '#05040f',
} as const;

/** White-gold starlight from the upper left draws the key rim; the magenta nebula fills from the lower right. */
export const RIM_LIGHT = {
  key: { color: '#fff4cc', from: 'upper-left', strokeWidth: 2.2 },
  fill: { color: PALETTE.nova, from: 'lower-right', opacity: 0.5 },
} as const;

export const SAFE_ZONES = {
  symbolArt: { x: 10, y: 10, w: 80, h: 80 },
  /** Nova multiplier value sits across the star's centre */
  novaValue: { x: 24, y: 38, w: 52, h: 26 },
  framePadding: 0.03,
  hudBandPx: 44,
} as const;

export const WIN_TIERS: readonly WinTier[] = [
  { id: 'tier1', label: 'Win', min: 0.0001 },
  { id: 'tier2', label: 'Nice Win', min: 3 },
  { id: 'tier3', label: 'Big Win', min: 20 },
  { id: 'tier4', label: 'Supernova', min: 100 },
];
