// Starfall Spire: 6x5, pays anywhere. 8 or more of a symbol anywhere on the board pays, then those symbols burst
// and new ones fall in (tumbles). Nova stars carry x2 to x100; when a spin's tumbles end with a win, every nova on the
// board is added up and multiplies that spin's win. In free spins the novas add to a total multiplier that keeps
// growing for the whole round. play(rng) decides the whole spin, free spins included. The Board only replays it.

import { clean, pick, round4, sum, type Rng } from '../_kit/mathKit.ts';

export const MAX_WIN = 5000;
export const COLS = 6;
export const ROWS = 5;
const CELLS = COLS * ROWS;
export const MIN_COUNT = 8;
const MAX_TUMBLES = 30;
const MAX_FREE_SPINS = 40;
export const FS_AWARD = 15;
const FS_RETRIGGER = 5;

export const SYM_IDS = [
  'sf_sun',
  'sf_planet',
  'sf_telescope',
  'sf_moon',
  'sf_shard_rose',
  'sf_shard_gold',
  'sf_shard_green',
  'sf_shard_blue',
  'sf_shard_violet',
  'sf_nova',
  'sf_astrolabe',
] as const;

const LAST_PAY = 8;
const NOVA = 9;
const SCATTER = 10;

/** Pays for 8-9, 10-11 and 12+ of a symbol anywhere, as multiples of the total bet */
export const PAYS: readonly (readonly number[])[] = [
  [15, 40, 80], // sun
  [4, 15, 40], // planet
  [3, 8, 25], // telescope
  [2, 3, 18], // moon
  [1.5, 2.5, 15], // rose shard
  [1.2, 2, 12], // gold shard
  [0.8, 1.5, 8], // green shard
  [0.6, 1.2, 6], // blue shard
  [0.4, 1, 3], // violet shard
];
/** Astrolabe scatter pays for 4, 5 or 6 anywhere, as multiples of the total bet */
export const SCATTER_PAYS: Record<number, number> = { 4: 3, 5: 5, 6: 50 };

export const NOVA_VALUES = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 50, 100] as const;
export const NOVA_WEIGHTS = {
  base: [380, 230, 160, 110, 70, 40, 30, 18, 12, 8, 5, 2, 0.6],
  free: [300, 220, 160, 120, 80, 50, 40, 25, 18, 12, 8, 3, 1],
} as const;

// sun..violet shard, nova, astrolabe
export const WEIGHTS = {
  base: [4, 6, 7, 8, 10, 11, 12, 13, 14, 0.6457, 1.75],
  free: [4, 6, 7, 8, 10, 11, 12, 13, 14, 4, 0.7],
} as const;
type Mode = keyof typeof WEIGHTS;

export interface Nova {
  c: number;
  r: number;
  value: number;
}

export interface StepWin {
  symbolId: string;
  count: number;
  multiple: number;
  cells: [number, number][];
}

export type StepEvent = 'spin' | 'tumble' | 'nova' | 'fs_trigger' | 'fs_spin';

export interface Step {
  event: StepEvent;
  /** grid[reel][row], row 0 at the top */
  grid: string[][];
  novas: Nova[];
  wins: StepWin[];
  /** Cells that burst after this step's wins (the next step fills them) */
  burst?: [number, number][];
  /** On a nova step: the novas added up and the win of the tumbles before them */
  novaSum?: number;
  baseWin?: number;
  /** Free spins total multiplier after this step */
  totalMult?: number;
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

const TOTALS = { base: sum(WEIGHTS.base), free: sum(WEIGHTS.free) };
const NOVA_TOTALS = { base: sum(NOVA_WEIGHTS.base), free: sum(NOVA_WEIGHTS.free) };
const idx = (c: number, r: number) => c * ROWS + r;

function drawCell(rng: Rng, mode: Mode, board: Int8Array, vals: Int16Array, k: number) {
  const v = pick(rng, WEIGHTS[mode], TOTALS[mode]);
  board[k] = v;
  vals[k] = v === NOVA ? NOVA_VALUES[pick(rng, NOVA_WEIGHTS[mode], NOVA_TOTALS[mode])] : 0;
}

/** Pays anywhere: 8 or more of a paying symbol */
export function evaluate(board: Int8Array): { wins: StepWin[]; total: number } {
  const counts = new Array(LAST_PAY + 1).fill(0);
  for (let k = 0; k < CELLS; k++) if (board[k] <= LAST_PAY) counts[board[k]]++;
  const wins: StepWin[] = [];
  let total = 0;
  for (let s = 0; s <= LAST_PAY; s++) {
    const n = counts[s];
    if (n < MIN_COUNT) continue;
    const tier = n >= 12 ? 2 : n >= 10 ? 1 : 0;
    const multiple = PAYS[s][tier];
    const cells: [number, number][] = [];
    for (let k = 0; k < CELLS; k++) if (board[k] === s) cells.push([Math.floor(k / ROWS), k % ROWS]);
    wins.push({ symbolId: SYM_IDS[s], count: n, multiple, cells });
    total = round4(total + multiple);
  }
  return { wins, total };
}

function gridOf(board: Int8Array) {
  return Array.from({ length: COLS }, (_, c) => Array.from({ length: ROWS }, (_, r) => SYM_IDS[board[idx(c, r)]]));
}

function novaList(board: Int8Array, vals: Int16Array): Nova[] {
  const out: Nova[] = [];
  for (let k = 0; k < CELLS; k++) if (board[k] === NOVA) out.push({ c: Math.floor(k / ROWS), r: k % ROWS, value: vals[k] });
  return out;
}

function scatterCells(board: Int8Array) {
  const out: [number, number][] = [];
  for (let k = 0; k < CELLS; k++) if (board[k] === SCATTER) out.push([Math.floor(k / ROWS), k % ROWS]);
  return out;
}

/** One spin and its tumbles. Returns the running total, the astrolabes on the final board and the total multiplier. */
function playSequence(
  rng: Rng,
  steps: Step[],
  free: boolean,
  freeSpin: number | null,
  freeSpinsRemaining: number | undefined,
  startTotal: number,
  totalMultIn: number
) {
  const mode: Mode = free ? 'free' : 'base';
  const board = new Int8Array(CELLS);
  const vals = new Int16Array(CELLS);
  for (let k = 0; k < CELLS; k++) drawCell(rng, mode, board, vals, k);
  let seqWin = 0;
  let event: StepEvent = free ? 'fs_spin' : 'spin';
  for (let tumble = 0; tumble <= MAX_TUMBLES; tumble++) {
    const { wins, total: stepWin } = evaluate(board);
    seqWin = round4(seqWin + stepWin);
    const burst: [number, number][] = [];
    if (wins.length && tumble < MAX_TUMBLES) for (const w of wins) burst.push(...w.cells);
    steps.push(
      clean({
        event,
        grid: gridOf(board),
        novas: novaList(board, vals),
        wins,
        burst: burst.length ? burst : undefined,
        totalMult: free ? totalMultIn : undefined,
        freeSpin,
        freeSpinsRemaining,
        stepMultiple: stepWin,
        runningMultiple: Math.min(MAX_WIN, round4(startTotal + seqWin)),
      })
    );
    if (!burst.length) break;
    // Burst the winners; everything else falls and the gaps fill from the top
    for (let c = 0; c < COLS; c++) {
      const gone = new Set(burst.filter(([bc]) => bc === c).map(([, r]) => r));
      if (!gone.size) continue;
      const keptSym: number[] = [];
      const keptVal: number[] = [];
      for (let r = 0; r < ROWS; r++) {
        if (gone.has(r)) continue;
        keptSym.push(board[idx(c, r)]);
        keptVal.push(vals[idx(c, r)]);
      }
      const n = gone.size;
      for (let r = 0; r < n; r++) drawCell(rng, mode, board, vals, idx(c, r));
      for (let i = 0; i < keptSym.length; i++) {
        board[idx(c, n + i)] = keptSym[i];
        vals[idx(c, n + i)] = keptVal[i];
      }
    }
    event = 'tumble';
  }

  const last = steps[steps.length - 1];
  const scatters = scatterCells(board);
  const scatterWin = SCATTER_PAYS[Math.min(6, scatters.length)] ?? 0;
  if (scatters.length) last.scatters = scatters;
  let totalMult = totalMultIn;
  const novas = novaList(board, vals);
  const novaSum = novas.reduce((a, n) => a + n.value, 0);
  let spinWin = seqWin;
  if (seqWin > 0 && novaSum > 0) {
    if (free) totalMult += novaSum;
    const applied = free ? totalMult : novaSum;
    spinWin = round4(seqWin * applied);
    steps.push(
      clean({
        event: 'nova' as const,
        grid: last.grid,
        novas,
        wins: [],
        novaSum,
        baseWin: seqWin,
        totalMult: free ? totalMult : undefined,
        freeSpin,
        freeSpinsRemaining,
        stepMultiple: round4(spinWin - seqWin),
        runningMultiple: Math.min(MAX_WIN, round4(startTotal + spinWin)),
      })
    );
  }
  const total = Math.min(MAX_WIN, round4(startTotal + spinWin + scatterWin));
  // The scatter pay lands with the last step of the spin
  if (scatterWin) {
    const end = steps[steps.length - 1];
    end.stepMultiple = round4(end.stepMultiple + scatterWin);
    end.runningMultiple = total;
  }
  return { total, scatters: scatters.length, scatterCells: scatters, totalMult };
}

/** rng() returns a number from 0 (included) to 1 (not included) */
export function play(rng: Rng): SpinResult {
  const steps: Step[] = [];
  const base = playSequence(rng, steps, false, null, undefined, 0, 0);
  let total = base.total;
  if (base.scatters >= 4 && total < MAX_WIN) {
    let left = FS_AWARD;
    let played = 0;
    let totalMult = 0;
    const last = steps[steps.length - 1];
    steps.push({
      event: 'fs_trigger',
      grid: last.grid,
      novas: [],
      wins: [],
      totalMult,
      freeSpin: null,
      freeSpinsRemaining: left,
      scatters: base.scatterCells,
      stepMultiple: 0,
      runningMultiple: total,
    });
    while (left > 0 && played < MAX_FREE_SPINS && total < MAX_WIN) {
      left--;
      played++;
      const fs = playSequence(rng, steps, true, played, left, total, totalMult);
      total = fs.total;
      totalMult = fs.totalMult;
      if (fs.scatters >= 3) left = Math.min(MAX_FREE_SPINS - played, left + FS_RETRIGGER);
    }
  }
  return { steps, totalMultiple: Math.min(MAX_WIN, Math.max(0, round4(total))) };
}
