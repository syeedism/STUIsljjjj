// Emberforge Coins theme bible. Locked before any art or audio: every file in this slot reads from here.
import type { WinTier } from '../_kit/theme.ts';

export const PALETTE = {
  soot: '#120806',
  forge: '#2a0f08',
  frame: '#1c0b06',
  cell: '#24100a',
  cellAlt: '#2c140c',
  molten: '#ff8a1f',
  ember: '#ff4d3d',
  gold: '#ffc94a',
  ash: '#f3e6dc',
  steel: '#9fb3c8',
  ink: '#0d0503',
} as const;

/** The forge fire below draws a molten rim from the lower left; cool steel light from a high window fills from the upper right. */
export const RIM_LIGHT = {
  key: { color: '#ffb36b', from: 'lower-left', strokeWidth: 2.2 },
  fill: { color: PALETTE.steel, from: 'upper-right', opacity: 0.55 },
} as const;

export const SAFE_ZONES = {
  symbolArt: { x: 10, y: 10, w: 80, h: 80 },
  coinValue: { x: 22, y: 38, w: 56, h: 26 },
  framePadding: 0.03,
  hudBandPx: 44,
  /** Locked rows above the bonus board show a cooled iron grate */
  lockedRows: 'rows 0 to 2 of the 6-row bonus frame until an anvil opens them',
} as const;

export const WIN_TIERS: readonly WinTier[] = [
  { id: 'tier1', label: 'Win', min: 0.0001 },
  { id: 'tier2', label: 'Nice Win', min: 3 },
  { id: 'tier3', label: 'Big Win', min: 20 },
  { id: 'tier4', label: 'Forge Fire', min: 100 },
];
