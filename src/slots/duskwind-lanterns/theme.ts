// Duskwind Lanterns theme bible. Locked before any art or audio: every file in this slot reads from here.

export const PALETTE = {
  night: '#0b0a24',
  dusk: '#231a4f',
  frame: '#120f33',
  cell: '#17123d',
  cellAlt: '#1d1748',
  amber: '#ffb84d',
  ember: '#ff6b4a',
  rose: '#ff7aa2',
  teal: '#4fd1c5',
  violet: '#a78bfa',
  mist: '#e0e7ff',
  ink: '#140d05',
} as const;

/**
 * One light rig for every symbol: a warm key light from the upper left (the lanterns) draws an amber rim,
 * and a cool fill from the lake below right draws a teal rim. Both are shared gradients in MASTER_DEFS.
 */
export const RIM_LIGHT = {
  key: { color: '#ffd89a', from: 'upper-left', strokeWidth: 2.2 },
  fill: { color: PALETTE.teal, from: 'lower-right', opacity: 0.55 },
} as const;

/** Safe zones, in the 100x100 symbol box and in the reel window */
export const SAFE_ZONES = {
  /** All symbol art stays inside this box so nothing touches the cell edge at 96px */
  symbolArt: { x: 10, y: 10, w: 80, h: 80 },
  /** Lantern multiplier badge corner */
  badge: { x: 66, y: 4, w: 30, h: 24 },
  /** Padding inside the reel frame, as a share of the frame width */
  framePadding: 0.03,
  /** Rows kept clear of HUD text above the reels */
  hudBandPx: 44,
} as const;

/** Music grid. Every reel stop, win and lantern move lands on this grid. */
export const MUSIC = {
  bpm: 104,
  key: 'D major pentatonic',
  /** D E F# A B, as semitones above D */
  scale: [0, 2, 4, 7, 9],
  rootHz: 146.83, // D3
  /** I - vi - IV - V, one chord per bar */
  progression: [
    [0, 4, 7],
    [9, 12, 16],
    [5, 9, 12],
    [7, 11, 14],
  ],
  beatsPerBar: 4,
} as const;

export const BEAT_MS = 60000 / MUSIC.bpm;
export const EIGHTH_MS = BEAT_MS / 2;

/** Win tiers by the step's or spin's win, as a multiple of the bet. Each tier starts higher on the scale. */
export const WIN_TIERS = [
  { id: 'tier1', label: 'Win', min: 0.0001 },
  { id: 'tier2', label: 'Nice Win', min: 2 },
  { id: 'tier3', label: 'Big Win', min: 10 },
  { id: 'tier4', label: 'Lantern Festival', min: 50 },
] as const;

export type WinTierId = (typeof WIN_TIERS)[number]['id'];

export function winTier(multiple: number): WinTierId | null {
  let tier: WinTierId | null = null;
  for (const t of WIN_TIERS) if (multiple >= t.min) tier = t.id;
  return tier;
}

/** Relative luminance and contrast, used by the 96px readability test */
export function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
