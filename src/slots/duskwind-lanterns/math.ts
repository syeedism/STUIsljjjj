// Duskwind Lanterns: 5x4, 1024 ways. Sky Lantern wilds rise one row per respin and grow their multiplier.
// play(rng) decides the whole spin, free spins included. The Board only replays the result.

export interface Lantern {
  c: number;
  r: number;
  mult: number;
}

export interface StepWin {
  symbolId: string;
  /** Number of reels the win covers, from reel 1 */
  length: number;
  ways: number;
  multiple: number;
  cells: [number, number][];
}

export type StepEvent = 'spin' | 'rise' | 'fs_trigger' | 'fs_spin';

export interface Step {
  event: StepEvent;
  /** grid[column][row], row 0 at the top */
  grid: string[][];
  lanterns: Lantern[];
  wins: StepWin[];
  /** Lanterns that floated off the top row on this rise */
  floated?: [number, number][];
  /** Reel columns that spin on this step (held lanterns stay still) */
  spinning?: boolean[];
  freeSpin: number | null;
  freeSpinsRemaining?: number;
  /** Free spins drift multiplier, 1 in the base game */
  drift: number;
  scatters?: [number, number][];
  stepMultiple: number;
  runningMultiple: number;
}

export interface SpinResult {
  steps: Step[];
  totalMultiple: number;
}

export const MAX_WIN = 5000;
export const COLS = 5;
export const ROWS = 4;
const CELLS = COLS * ROWS;
const MAX_RESPINS = 12;
const MAX_LANTERN_MULT = 5;
const MAX_DRIFT = 10;
const MAX_FREE_SPINS = 40;
const FS_AWARD = [0, 0, 0, 8, 10, 12];
const FS_RETRIGGER = 5;

export const SYM_IDS = [
  'dl_kite',
  'dl_moth',
  'dl_crane',
  'dl_koi',
  'dl_star',
  'dl_moon',
  'dl_cloud',
  'dl_wave',
  'dl_leaf',
  'dl_lantern',
  'dl_chime',
] as const;

const KITE = 0;
const LEAF = 8;
const LANTERN = 9;
const CHIME = 10;

/** Pays for one way of 3, 4 or 5 reels, as multiples of the total bet */
export const PAYS: readonly (readonly number[])[] = [
  [0.2, 0.6, 2], // dl_kite
  [0.16, 0.48, 1.6], // dl_moth
  [0.12, 0.4, 1.2], // dl_crane
  [0.1, 0.32, 1], // dl_koi
  [0.06, 0.16, 0.48], // dl_star
  [0.06, 0.16, 0.48], // dl_moon
  [0.05, 0.14, 0.4], // dl_cloud
  [0.04, 0.12, 0.4], // dl_wave
  [0.04, 0.12, 0.4], // dl_leaf
];

// Draw weights for kite..leaf (9 paying symbols), lantern, chime. Reel 1 never draws lanterns.
export const WEIGHTS = {
  base: [6, 7, 8, 9, 12, 12, 13, 14, 14, 0.9, 2],
  respin: [6, 7, 8, 9, 12, 12, 13, 14, 14, 0.45, 0],
  free: [6, 7, 8, 9, 12, 12, 13, 14, 14, 2.4, 0.8],
  freeRespin: [6, 7, 8, 9, 12, 12, 13, 14, 14, 1.1, 0],
} as const;

type Mode = keyof typeof WEIGHTS;

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}

function draw(rng: () => number, mode: Mode, col: number, allowChime: boolean): number {
  const w = WEIGHTS[mode];
  let total = 0;
  for (let i = 0; i < w.length; i++) {
    if (i === LANTERN && col === 0) continue;
    if (i === CHIME && !allowChime) continue;
    total += w[i];
  }
  let pick = rng() * total;
  for (let i = 0; i < w.length; i++) {
    if (i === LANTERN && col === 0) continue;
    if (i === CHIME && !allowChime) continue;
    pick -= w[i];
    if (pick < 0) return i;
  }
  return LEAF;
}

const idx = (c: number, r: number) => c * ROWS + r;

/** Steps are sent as JSON, so optional fields are left out rather than set to undefined */
function pushStep(steps: Step[], step: Step) {
  for (const key of Object.keys(step) as (keyof Step)[]) {
    if (step[key] === undefined) delete step[key];
  }
  steps.push(step);
}

function toGrid(board: Int8Array): string[][] {
  const grid: string[][] = [];
  for (let c = 0; c < COLS; c++) {
    const col: string[] = [];
    for (let r = 0; r < ROWS; r++) col.push(SYM_IDS[board[idx(c, r)]]);
    grid.push(col);
  }
  return grid;
}

function lanternList(board: Int8Array, mult: Int8Array): Lantern[] {
  const out: Lantern[] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (board[idx(c, r)] === LANTERN) out.push({ c, r, mult: mult[idx(c, r)] });
    }
  }
  return out;
}

/**
 * Ways wins. A way that passes through Sky Lanterns pays the sum of their multipliers;
 * a way with no lantern pays x1. Summed over every way, that is exact and needs no enumeration.
 */
export function evaluate(board: Int8Array, mult: Int8Array, drift: number): { wins: StepWin[]; total: number } {
  const wins: StepWin[] = [];
  let total = 0;
  for (let s = KITE; s <= LEAF; s++) {
    const real: number[] = [];
    const all: number[] = [];
    const lanternSum: number[] = [];
    let length = 0;
    for (let c = 0; c < COLS; c++) {
      let n = 0;
      let k = 0;
      let sum = 0;
      for (let r = 0; r < ROWS; r++) {
        const v = board[idx(c, r)];
        if (v === s) n++;
        else if (v === LANTERN) {
          k++;
          sum += mult[idx(c, r)];
        }
      }
      if (n + k === 0) break;
      // A win must start with the symbol itself on reel 1; lanterns never land there anyway
      if (c === 0 && n === 0) break;
      real.push(n);
      all.push(n + k);
      lanternSum.push(sum);
      length++;
    }
    if (length < 3) continue;

    let ways = 1;
    let plain = 1;
    for (let c = 0; c < length; c++) {
      ways *= all[c];
      plain *= real[c];
    }
    let weighted = plain;
    for (let c = 0; c < length; c++) {
      if (lanternSum[c] === 0) continue;
      weighted += lanternSum[c] * (ways / all[c]);
    }
    const multiple = round4(PAYS[s][length - 3] * weighted * drift);
    const cells: [number, number][] = [];
    for (let c = 0; c < length; c++) {
      for (let r = 0; r < ROWS; r++) {
        const v = board[idx(c, r)];
        if (v === s || v === LANTERN) cells.push([c, r]);
      }
    }
    wins.push({ symbolId: SYM_IDS[s], length, ways, multiple, cells });
    total = round4(total + multiple);
  }
  return { wins, total };
}

function scatterCells(board: Int8Array): [number, number][] {
  const out: [number, number][] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) if (board[idx(c, r)] === CHIME) out.push([c, r]);
  }
  return out;
}

function freshBoard(rng: () => number, mode: Mode, board: Int8Array, mult: Int8Array) {
  for (let c = 0; c < COLS; c++) {
    let chime = false;
    for (let r = 0; r < ROWS; r++) {
      const v = draw(rng, mode, c, !chime);
      if (v === CHIME) chime = true;
      board[idx(c, r)] = v;
      mult[idx(c, r)] = v === LANTERN ? 1 : 0;
    }
  }
}

/** One spin and its lantern respins. Returns the new total, the chime count and lanterns that floated away. */
function playSequence(
  rng: () => number,
  steps: Step[],
  free: boolean,
  freeSpin: number | null,
  freeSpinsRemaining: number | undefined,
  startTotal: number,
  driftIn: number
): { total: number; chimes: number; drift: number } {
  const board = new Int8Array(CELLS);
  const mult = new Int8Array(CELLS);
  let total = startTotal;
  let drift = driftIn;
  freshBoard(rng, free ? 'free' : 'base', board, mult);
  const scatters = scatterCells(board);

  let { wins, total: step } = evaluate(board, mult, drift);
  total = Math.min(MAX_WIN, round4(total + step));
  pushStep(steps, {
    event: free ? 'fs_spin' : 'spin',
    grid: toGrid(board),
    lanterns: lanternList(board, mult),
    wins,
    spinning: [true, true, true, true, true],
    freeSpin,
    freeSpinsRemaining,
    drift,
    scatters: scatters.length ? scatters : undefined,
    stepMultiple: step,
    runningMultiple: total,
  });

  let respins = 0;
  while (total < MAX_WIN && respins < MAX_RESPINS && lanternList(board, mult).length > 0) {
    respins++;
    const floated: [number, number][] = [];
    const nextBoard = new Int8Array(CELLS).fill(-1);
    const nextMult = new Int8Array(CELLS);
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (board[idx(c, r)] !== LANTERN) continue;
        if (r === 0) {
          floated.push([c, r]);
          continue;
        }
        nextBoard[idx(c, r - 1)] = LANTERN;
        nextMult[idx(c, r - 1)] = Math.min(MAX_LANTERN_MULT, mult[idx(c, r)] + 1);
      }
    }
    if (free) drift = Math.min(MAX_DRIFT, drift + floated.length);
    const spinning: boolean[] = [];
    for (let c = 0; c < COLS; c++) {
      let any = false;
      for (let r = 0; r < ROWS; r++) {
        if (nextBoard[idx(c, r)] !== -1) continue;
        any = true;
        const v = draw(rng, free ? 'freeRespin' : 'respin', c, false);
        nextBoard[idx(c, r)] = v;
        nextMult[idx(c, r)] = v === LANTERN ? 1 : 0;
      }
      spinning.push(any);
    }
    board.set(nextBoard);
    mult.set(nextMult);
    ({ wins, total: step } = evaluate(board, mult, drift));
    total = Math.min(MAX_WIN, round4(total + step));
    pushStep(steps, {
      event: 'rise',
      grid: toGrid(board),
      lanterns: lanternList(board, mult),
      wins,
      floated: floated.length ? floated : undefined,
      spinning,
      freeSpin,
      freeSpinsRemaining,
      drift,
      stepMultiple: step,
      runningMultiple: total,
    });
  }

  return { total, chimes: scatters.length, drift };
}

/** rng() returns a number from 0 (included) to 1 (not included) */
export function play(rng: () => number): SpinResult {
  const steps: Step[] = [];
  const base = playSequence(rng, steps, false, null, undefined, 0, 1);
  let total = base.total;

  if (base.chimes >= 3 && total < MAX_WIN) {
    let left = FS_AWARD[base.chimes];
    let played = 0;
    let drift = 1;
    const last = steps[steps.length - 1];
    pushStep(steps, {
      event: 'fs_trigger',
      grid: last.grid,
      lanterns: [],
      wins: [],
      freeSpin: null,
      freeSpinsRemaining: left,
      drift,
      scatters: steps.find((s) => s.event === 'spin')?.scatters,
      stepMultiple: 0,
      runningMultiple: total,
    });
    while (left > 0 && played < MAX_FREE_SPINS && total < MAX_WIN) {
      left--;
      played++;
      const fs = playSequence(rng, steps, true, played, left, total, drift);
      total = fs.total;
      drift = fs.drift;
      if (fs.chimes >= 3) left = Math.min(MAX_FREE_SPINS - played, left + FS_RETRIGGER);
    }
  }

  return { steps, totalMultiple: Math.min(MAX_WIN, Math.max(0, round4(total))) };
}
