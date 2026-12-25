// Frostvein Ways: 6 reels, each 2 to 7 rows high on every spin (up to 117,649 ways). No tumbles.
// Ice wilds carry x2, x3 or x5, and a way through several wilds multiplies them together.
// In Glacier free spins each reel can only grow, so the ways climb spin after spin.
// play(rng) decides the whole spin, free spins included. The Board only replays the result.

import { clean, pick, round4, sum, type Rng } from '../_kit/mathKit.ts';

export const MAX_WIN = 5000;
export const COLS = 6;
export const MIN_ROWS = 2;
export const MAX_ROWS = 7;
const MAX_FREE_SPINS = 40;
const FS_AWARD: Record<number, number> = { 3: 8, 4: 10, 5: 12, 6: 15 };
const FS_RETRIGGER = 4;

export const SYM_IDS = [
  'fv_owl',
  'fv_fox',
  'fv_elk',
  'fv_hare',
  'fv_shard',
  'fv_flake',
  'fv_rune',
  'fv_pine',
  'fv_moon',
  'fv_wild',
  'fv_aurora',
] as const;

const LAST_PAY = 8;
const WILD = 9;
const AURORA = 10;

/** Pays for one way of 3, 4, 5 or 6 reels, as multiples of the total bet */
export const PAYS: readonly (readonly number[])[] = [
  [0.5, 1, 2, 5], // owl
  [0.4, 0.8, 1.6, 4], // fox
  [0.3, 0.6, 1.2, 3], // elk
  [0.25, 0.5, 1, 2.5], // hare
  [0.1, 0.2, 0.4, 1], // shard
  [0.1, 0.2, 0.4, 1], // flake
  [0.08, 0.16, 0.32, 0.8], // rune
  [0.06, 0.12, 0.25, 0.6], // pine
  [0.06, 0.12, 0.25, 0.6], // moon
];

export const HEIGHT_WEIGHTS = [0, 0, 16, 24, 24, 18, 11, 7] as const;
/** Ice wild multipliers and how often each one lands */
export const WILD_MULTS = [2, 3, 5] as const;
export const WILD_MULT_WEIGHTS = [60, 30, 10] as const;

// owl..moon, ice wild (reels 2 to 5), aurora scatter (one per reel)
export const WEIGHTS = {
  base: [4, 5, 6, 7, 11, 11, 12, 13, 13, 1.075, 1.15],
  free: [4, 5, 6, 7, 11, 11, 12, 13, 13, 2.0, 0.7],
} as const;
type Mode = keyof typeof WEIGHTS;

export interface StepWin {
  symbolId: string;
  length: number;
  ways: number;
  /** The ways multiplier after wilds, divided across ways (shown as x on the win) */
  wildFactor: number;
  multiple: number;
  cells: [number, number][];
}

export interface Wild {
  c: number;
  r: number;
  mult: number;
}

export type StepEvent = 'spin' | 'fs_trigger' | 'fs_spin';

export interface Step {
  event: StepEvent;
  grid: string[][];
  heights: number[];
  ways: number;
  wilds: Wild[];
  wins: StepWin[];
  freeSpin: number | null;
  freeSpinsRemaining?: number;
  /** Reels that grew on this free spin */
  grew?: number[];
  scatters?: [number, number][];
  stepMultiple: number;
  runningMultiple: number;
}

export interface SpinResult {
  steps: Step[];
  totalMultiple: number;
}

const HEIGHT_TOTAL = sum(HEIGHT_WEIGHTS);
const MULT_TOTAL = sum(WILD_MULT_WEIGHTS);

function draw(rng: Rng, mode: Mode, reel: number, scatterAllowed: boolean): number {
  const w = WEIGHTS[mode];
  const wildOk = reel >= 1 && reel <= 4;
  let total = sum(w);
  if (!wildOk) total -= w[WILD];
  if (!scatterAllowed) total -= w[AURORA];
  let r = rng() * total;
  for (let i = 0; i < w.length; i++) {
    if (i === WILD && !wildOk) continue;
    if (i === AURORA && !scatterAllowed) continue;
    r -= w[i];
    if (r < 0) return i;
  }
  return LAST_PAY;
}

/**
 * Ways wins. Each wild counts as its multiplier on its reel, so the sum over every way of the product of the wilds
 * on it is the product, reel by reel, of (matching symbols + the wilds' multipliers). Exact, no enumeration.
 */
export function evaluate(board: number[][], mults: number[][]): { wins: StepWin[]; total: number } {
  const wins: StepWin[] = [];
  let total = 0;
  for (let s = 0; s <= LAST_PAY; s++) {
    let ways = 1;
    let weighted = 1;
    let length = 0;
    for (let c = 0; c < board.length; c++) {
      let n = 0;
      let w = 0;
      board[c].forEach((v, r) => {
        if (v === s) n++;
        else if (v === WILD) {
          n++;
          w += mults[c][r] - 1;
        }
      });
      if (n === 0) break;
      ways *= n;
      weighted *= n + w;
      length++;
    }
    if (length < 3) continue;
    const multiple = round4(PAYS[s][length - 3] * weighted);
    const cells: [number, number][] = [];
    for (let c = 0; c < length; c++) board[c].forEach((v, r) => (v === s || v === WILD) && cells.push([c, r]));
    wins.push({ symbolId: SYM_IDS[s], length, ways, wildFactor: round4(weighted / ways), multiple, cells });
    total = round4(total + multiple);
  }
  return { wins, total };
}

const toGrid = (board: number[][]) => board.map((col) => col.map((v) => SYM_IDS[v]));

function spinBoard(rng: Rng, mode: Mode, heights: number[]) {
  const board: number[][] = [];
  const mults: number[][] = [];
  for (let c = 0; c < COLS; c++) {
    const col: number[] = [];
    const mc: number[] = [];
    let scatter = false;
    for (let r = 0; r < heights[c]; r++) {
      const v = draw(rng, mode, c, !scatter);
      if (v === AURORA) scatter = true;
      col.push(v);
      mc.push(v === WILD ? WILD_MULTS[pick(rng, WILD_MULT_WEIGHTS, MULT_TOTAL)] : 0);
    }
    board.push(col);
    mults.push(mc);
  }
  return { board, mults };
}

function wildList(board: number[][], mults: number[][]): Wild[] {
  const out: Wild[] = [];
  board.forEach((col, c) => col.forEach((v, r) => v === WILD && out.push({ c, r, mult: mults[c][r] })));
  return out;
}

function scatterCells(board: number[][]) {
  const out: [number, number][] = [];
  board.forEach((col, c) => col.forEach((v, r) => v === AURORA && out.push([c, r])));
  return out;
}

/** rng() returns a number from 0 (included) to 1 (not included) */
export function play(rng: Rng): SpinResult {
  const steps: Step[] = [];
  const heights = Array.from({ length: COLS }, () => pick(rng, HEIGHT_WEIGHTS, HEIGHT_TOTAL));
  const first = spinBoard(rng, 'base', heights);
  const { wins, total: baseWin } = evaluate(first.board, first.mults);
  let total = Math.min(MAX_WIN, baseWin);
  const scatters = scatterCells(first.board);
  steps.push(
    clean({
      event: 'spin' as const,
      grid: toGrid(first.board),
      heights: [...heights],
      ways: heights.reduce((a, h) => a * h, 1),
      wilds: wildList(first.board, first.mults),
      wins,
      freeSpin: null,
      scatters: scatters.length ? scatters : undefined,
      stepMultiple: baseWin,
      runningMultiple: total,
    })
  );

  if (scatters.length >= 3 && total < MAX_WIN) {
    let left = FS_AWARD[Math.min(6, scatters.length)];
    let played = 0;
    // The glacier starts from the triggering spin's reel heights
    const climb = [...heights];
    steps.push({
      event: 'fs_trigger',
      grid: steps[0].grid,
      heights: [...climb],
      ways: steps[0].ways,
      wilds: [],
      wins: [],
      freeSpin: null,
      freeSpinsRemaining: left,
      scatters,
      stepMultiple: 0,
      runningMultiple: total,
    });
    while (left > 0 && played < MAX_FREE_SPINS && total < MAX_WIN) {
      left--;
      played++;
      const grew: number[] = [];
      for (let c = 0; c < COLS; c++) {
        const h = pick(rng, HEIGHT_WEIGHTS, HEIGHT_TOTAL);
        if (h > climb[c]) {
          climb[c] = h;
          grew.push(c);
        }
      }
      const fs = spinBoard(rng, 'free', climb);
      const ev = evaluate(fs.board, fs.mults);
      total = Math.min(MAX_WIN, round4(total + ev.total));
      const sc = scatterCells(fs.board);
      steps.push(
        clean({
          event: 'fs_spin' as const,
          grid: toGrid(fs.board),
          heights: [...climb],
          ways: climb.reduce((a, h) => a * h, 1),
          wilds: wildList(fs.board, fs.mults),
          wins: ev.wins,
          freeSpin: played,
          freeSpinsRemaining: left,
          grew: grew.length ? grew : undefined,
          scatters: sc.length ? sc : undefined,
          stepMultiple: ev.total,
          runningMultiple: total,
        })
      );
      if (sc.length >= 3) left = Math.min(MAX_FREE_SPINS - played, left + FS_RETRIGGER);
    }
  }
  return { steps, totalMultiple: Math.min(MAX_WIN, Math.max(0, round4(total))) };
}
