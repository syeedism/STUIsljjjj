// Reefline Rush theme bible. Locked before any art or audio: every file in this slot reads from here.
import type { WinTier } from '../_kit/theme.ts';

export const PALETTE = {
  deep: '#03203a',
  lagoon: '#0a3d62',
  frame: '#06243f',
  cell: '#0b2f4f',
  cellAlt: '#0e3659',
  aqua: '#3ee6d0',
  coral: '#ff7a59',
  sun: '#ffd166',
  pearl: '#f5f0ff',
  kelp: '#5ee08a',
  ink: '#04121f',
} as const;

/** Sunlight from the surface above draws a warm rim on the top left; a cool aqua bounce comes up from the sand. */
export const RIM_LIGHT = {
  key: { color: '#fff1b8', from: 'top', strokeWidth: 2.2 },
  fill: { color: PALETTE.aqua, from: 'lower-right', opacity: 0.6 },
} as const;

export const SAFE_ZONES = {
  symbolArt: { x: 10, y: 10, w: 80, h: 80 },
  framePadding: 0.03,
  hudBandPx: 44,
  /** Ways counter and tumble multiplier live in the HUD band, never over the reels */
  waysCounter: 'HUD band, left',
} as const;

export const WIN_TIERS: readonly WinTier[] = [
  { id: 'tier1', label: 'Win', min: 0.0001 },
  { id: 'tier2', label: 'Nice Win', min: 2 },
  { id: 'tier3', label: 'Big Win', min: 15 },
  { id: 'tier4', label: 'Tidal Wave', min: 75 },
];
