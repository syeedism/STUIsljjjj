// Reefline Rush: 6 reels, each 2 to 7 rows high on every spin (up to 117,649 ways), with tumbling wins.
// Winning symbols burst and new ones fall in. In free spins every tumble adds +1 to a multiplier that never resets.
// play(rng) decides the whole spin, free spins included. The Board only replays the result.

import { clean, pick, round4, sum, type Rng } from '../_kit/mathKit.ts';

export const MAX_WIN = 10000;
export const COLS = 6;
export const MIN_ROWS = 2;
export const MAX_ROWS = 7;
const MAX_TUMBLES = 40;
const MAX_FREE_SPINS = 50;
const FS_AWARD: Record<number, number> = { 4: 12, 5: 15, 6: 20 };
const FS_RETRIGGER = 5;

export const SYM_IDS = [
  'rr_turtle',
  'rr_seahorse',
  'rr_angelfish',
  'rr_starfish',
  'rr_conch',
  'rr_scallop',
  'rr_dollar',
  'rr_coral',
  'rr_kelp',
  'rr_pearl',
  'rr_chest',
] as const;
export type SymId = (typeof SYM_IDS)[number];

const LAST_PAY = 8;
const PEARL = 9;
const CHEST = 10;

/** Pays for one way of 3, 4, 5 or 6 reels, as multiples of the total bet */
export const PAYS: readonly (readonly number[])[] = [
  [0.4, 0.8, 1.6, 4], // turtle
  [0.3, 0.6, 1.2, 3], // seahorse
  [0.25, 0.5, 1, 2.5], // angelfish
  [0.2, 0.4, 0.8, 2], // starfish
  [0.08, 0.16, 0.3, 0.8], // conch
  [0.08, 0.16, 0.3, 0.8], // scallop
  [0.06, 0.12, 0.24, 0.6], // sand dollar
  [0.06, 0.12, 0.24, 0.6], // coral
  [0.04, 0.1, 0.2, 0.5], // kelp
];

/** Reel heights, 2 to 7 rows, drawn for each reel on every spin */
export const HEIGHT_WEIGHTS = [0, 0, 14, 22, 24, 20, 12, 8] as const;

// Draw weights for turtle..kelp, pearl wild (reels 2 to 6), chest scatter
export const WEIGHTS = {
  base: [4, 5, 6, 7, 11, 11, 12, 12, 13, 0.9625, 2.6],
  free: [4, 5, 6, 7, 11, 11, 12, 12, 13, 1.4, 0.7],
} as const;
type Mode = keyof typeof WEIGHTS;

export interface StepWin {
  symbolId: string;
  length: number;
  ways: number;
  multiple: number;
  cells: [number, number][];
}

export type StepEvent = 'spin' | 'tumble' | 'fs_trigger' | 'fs_spin';

export interface Step {
  event: StepEvent;
  /** grid[reel][row], row 0 at the top. Each reel has its own height. */
  grid: string[][];
  heights: number[];
  ways: number;
  wins: StepWin[];
  /** Cells that burst after this step's wins (the next step fills them) */
  burst?: [number, number][];
  /** Free spins tumble multiplier applied to this step's wins */
  mult: number;
  freeSpin: number | null;
  freeSpinsRemaining?: number;
  scatters?: [number, number][];
  stepMultiple: number;
  runningMultiple: number;
}

export interface SpinResult {
  steps: Step[];
  totalMultiple: number;
}

const HEIGHT_TOTAL = sum(HEIGHT_WEIGHTS);
const TOTALS = {
  base: [sum(WEIGHTS.base) - WEIGHTS.base[PEARL], sum(WEIGHTS.base)],
  free: [sum(WEIGHTS.free) - WEIGHTS.free[PEARL], sum(WEIGHTS.free)],
};

function draw(rng: Rng, mode: Mode, reel: number, chimeAllowed: boolean): number {
  const w = WEIGHTS[mode];
  let total = reel === 0 ? TOTALS[mode][0] : TOTALS[mode][1];
  if (!chimeAllowed) total -= w[CHEST];
  let r = rng() * total;
  for (let i = 0; i < w.length; i++) {
    if (i === PEARL && reel === 0) continue;
    if (i === CHEST && !chimeAllowed) continue;
    r -= w[i];
    if (r < 0) return i;
  }
  return LAST_PAY;
}

/** Ways wins on a board of reels with their own heights. Pearls are wild from reel 2 on. */
export function evaluate(board: number[][], mult: number): { wins: StepWin[]; total: number } {
  const wins: StepWin[] = [];
  let total = 0;
  for (let s = 0; s <= LAST_PAY; s++) {
    let ways = 1;
    let length = 0;
    for (let c = 0; c < board.length; c++) {
      let n = 0;
      for (const v of board[c]) if (v === s || (v === PEARL && c > 0)) n++;
      if (n === 0) break;
      ways *= n;
      length++;
    }
    if (length < 3) continue;
    const multiple = round4(PAYS[s][length - 3] * ways * mult);
    const cells: [number, number][] = [];
    for (let c = 0; c < length; c++) {
      board[c].forEach((v, r) => {
        if (v === s || v === PEARL) cells.push([c, r]);
      });
    }
    wins.push({ symbolId: SYM_IDS[s], length, ways, multiple, cells });
    total = round4(total + multiple);
  }
  return { wins, total };
}

export function waysOf(heights: number[]) {
  return heights.reduce((a, h) => a * h, 1);
}

const toGrid = (board: number[][]) => board.map((col) => col.map((v) => SYM_IDS[v]));

function scatterCells(board: number[][]) {
  const out: [number, number][] = [];
  board.forEach((col, c) => col.forEach((v, r) => v === CHEST && out.push([c, r])));
  return out;
}

/** One spin and its tumbles. Returns the running total, chests seen and the multiplier after the spin. */
function playSequence(
  rng: Rng,
  steps: Step[],
  free: boolean,
  freeSpin: number | null,
  freeSpinsRemaining: number | undefined,
  startTotal: number,
  multIn: number
) {
  const mode: Mode = free ? 'free' : 'base';
  const heights: number[] = [];
  const board: number[][] = [];
  for (let c = 0; c < COLS; c++) {
    const h = pick(rng, HEIGHT_WEIGHTS, HEIGHT_TOTAL);
    heights.push(h);
    const col: number[] = [];
    let chest = false;
    for (let r = 0; r < h; r++) {
      const v = draw(rng, mode, c, !chest);
      if (v === CHEST) chest = true;
      col.push(v);
    }
    board.push(col);
  }
  const scatters = scatterCells(board);
  let total = startTotal;
  let mult = multIn;
  let event: StepEvent = free ? 'fs_spin' : 'spin';
  for (let tumble = 0; tumble <= MAX_TUMBLES; tumble++) {
    const { wins, total: stepWin } = evaluate(board, mult);
    total = Math.min(MAX_WIN, round4(total + stepWin));
    const burst: [number, number][] = [];
    if (wins.length && total < MAX_WIN && tumble < MAX_TUMBLES) {
      const seen = new Set<number>();
      for (const w of wins) for (const [c, r] of w.cells) {
        const k = c * 8 + r;
        if (!seen.has(k)) {
          seen.add(k);
          burst.push([c, r]);
        }
      }
    }
    steps.push(
      clean({
        event,
        grid: toGrid(board),
        heights: [...heights],
        ways: waysOf(heights),
        wins,
        burst: burst.length ? burst : undefined,
        mult,
        freeSpin,
        freeSpinsRemaining,
        scatters: event !== 'tumble' && scatters.length ? scatters : undefined,
        stepMultiple: stepWin,
        runningMultiple: total,
      })
    );
    if (!burst.length) break;
    // Burst cells, let the rest fall, and fill each reel from the top
    for (let c = 0; c < COLS; c++) {
      const gone = new Set(burst.filter(([bc]) => bc === c).map(([, r]) => r));
      if (!gone.size) continue;
      const kept = board[c].filter((_, r) => !gone.has(r));
      const fresh: number[] = [];
      for (let i = 0; i < gone.size; i++) fresh.push(draw(rng, mode, c, false));
      board[c] = [...fresh, ...kept];
    }
    if (free) mult += 1;
    event = 'tumble';
  }
  return { total, chests: scatters.length, mult };
}

/** rng() returns a number from 0 (included) to 1 (not included) */
export function play(rng: Rng): SpinResult {
  const steps: Step[] = [];
  const base = playSequence(rng, steps, false, null, undefined, 0, 1);
  let total = base.total;

  if (base.chests >= 4 && total < MAX_WIN) {
    let left = FS_AWARD[Math.min(6, base.chests)];
    let played = 0;
    let mult = 1;
    const last = steps[steps.length - 1];
    steps.push({
      event: 'fs_trigger',
      grid: last.grid,
      heights: last.heights,
      ways: last.ways,
      wins: [],
      mult,
      freeSpin: null,
      freeSpinsRemaining: left,
      scatters: steps.find((s) => s.event === 'spin')?.scatters,
      stepMultiple: 0,
      runningMultiple: total,
    });
    while (left > 0 && played < MAX_FREE_SPINS && total < MAX_WIN) {
      left--;
      played++;
      const fs = playSequence(rng, steps, true, played, left, total, mult);
      total = fs.total;
      mult = fs.mult;
      if (fs.chests >= 3) left = Math.min(MAX_FREE_SPINS - played, left + FS_RETRIGGER);
    }
  }
  return { steps, totalMultiple: Math.min(MAX_WIN, Math.max(0, round4(total))) };
}
