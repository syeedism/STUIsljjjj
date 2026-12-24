export interface StepWin {
  symbolId: string;
  cells: [number, number][];
  multiple: number;
}

export interface Step {
  grid: string[][];
  wins: StepWin[];
  multiplier: number;
  freeSpin: number | null;
  event?: 'spin' | 'surge' | 'infect' | 'win' | 'fs_trigger' | 'fs_spin';
  infectionLinks?: { from: [number, number]; to: [number, number] }[];
  revertedCells?: [number, number][];
  addedCaps?: [number, number][];
  baseMonkeys?: Record<string, string>;
  freeSpinsRemaining?: number;
  stepMultiple?: number;
  runningMultiple?: number;
}

export interface SpinResult {
  steps: Step[];
  totalMultiple: number;
}

export const MAX_WIN = 5000;

const COLS = 5;
const ROWS = 5;
const CELLS = COLS * ROWS;
const MIN_CLUSTER = 5;
const MAX_ACTIVE_WILDS = 4;
const MAX_REVERTS_PER_CASCADE = 1;
const MAX_MULTIPLIER = 8;
const MAX_CASCADES = 20;
const MAX_FREE_SPINS = 40;
const BASE_FREE_SPINS = 8;
const EXTRA_FREE_SPINS = 2;

const SYM_SAGE = 0;
const SYM_MANDRILL = 1;
const SYM_MARMOSET = 2;
const SYM_SPADE = 3;
const SYM_HEART = 4;
const SYM_DIAMOND = 5;
const SYM_CLUB = 6;
const SYM_CAP = 7;
const SYM_TROUPE = 8;
const SYM_LOTUS = 9;

const SYM_IDS: readonly string[] = [
  'sc_sage',
  'sc_mandrill',
  'sc_marmoset',
  'sc_spade',
  'sc_heart',
  'sc_diamond',
  'sc_club',
  'sc_cap',
  'sc_troupe',
  'sc_lotus',
];

/** Cluster pay tiers: [5, 6, 7-8, 9-11, 12-14, 15+] as multiples of bet */
const PAYS: readonly (readonly number[])[] = [
  [0.56, 1.12, 2.25, 5.6, 14.2, 42.5],  // sc_sage
  [0.46, 0.91, 1.82, 4.5, 11.7, 34.5],  // sc_mandrill
  [0.36, 0.71, 1.42, 3.55, 9.1, 26.5],  // sc_marmoset
  [0.2, 0.41, 0.81, 2.03, 5.3, 15.2],   // sc_spade
  [0.2, 0.41, 0.81, 2.03, 5.3, 15.2],   // sc_heart
  [0.15, 0.31, 0.61, 1.52, 4.05, 11.2], // sc_diamond
  [0.15, 0.31, 0.61, 1.52, 4.05, 11.2], // sc_club
];

// Base and Free Spin draw weights for indices 0..9 (sc_troupe is never drawn directly)
const BASE_WEIGHTS: readonly number[] = [10, 11, 12, 22, 22, 24, 24, 0.84, 0, 2.1];
const FS_WEIGHTS: readonly number[] = [11, 12, 13, 21, 21, 23, 23, 1.88, 0, 0.85];

function buildCdf(weights: readonly number[]): { cdf: number[]; total: number } {
  const cdf: number[] = [];
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += weights[i];
    cdf.push(sum);
  }
  return { cdf, total: sum };
}

const BASE_DIST = buildCdf(BASE_WEIGHTS);
const FS_DIST = buildCdf(FS_WEIGHTS);

const BASE_NO_SCATTER_WEIGHTS: readonly number[] = [10, 11, 12, 22, 22, 24, 24, 0.84, 0, 0];
const FS_NO_SCATTER_WEIGHTS: readonly number[] = [11, 12, 13, 21, 21, 23, 23, 1.88, 0, 0];
const BASE_NS_DIST = buildCdf(BASE_NO_SCATTER_WEIGHTS);
const FS_NS_DIST = buildCdf(FS_NO_SCATTER_WEIGHTS);

const SURGE_CHANCE_BASE = 0.048;
const SURGE_CHANCE_FS = 0.16;

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function drawSymbol(
  rng: () => number,
  isFreeSpin: boolean,
  allowScatter: boolean
): number {
  const dist = isFreeSpin
    ? allowScatter
      ? FS_DIST
      : FS_NS_DIST
    : allowScatter
      ? BASE_DIST
      : BASE_NS_DIST;
  const pick = rng() * dist.total;
  for (let i = 0; i < dist.cdf.length; i++) {
    if (pick < dist.cdf[i]) return i;
  }
  return SYM_CLUB;
}

function isMonkey(sym: number): boolean {
  return sym === SYM_SAGE || sym === SYM_MANDRILL || sym === SYM_MARMOSET;
}

function isWild(sym: number): boolean {
  return sym === SYM_CAP || sym === SYM_TROUPE;
}

function getPay(sym: number, count: number): number {
  if (count < MIN_CLUSTER || sym > SYM_CLUB) return 0;
  const row = PAYS[sym];
  if (count >= 15) return row[5];
  if (count >= 12) return row[4];
  if (count >= 9) return row[3];
  if (count >= 7) return row[2];
  if (count >= 6) return row[1];
  return row[0];
}

function toGrid(board: Int8Array): string[][] {
  const grid: string[][] = new Array(COLS);
  for (let c = 0; c < COLS; c++) {
    const col: string[] = new Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
      col[r] = SYM_IDS[board[c * ROWS + r]];
    }
    grid[c] = col;
  }
  return grid;
}

function snapshotBaseMonkeys(
  baseMonkeyArr: Int8Array,
  board: Int8Array
): Record<string, string> | undefined {
  let map: Record<string, string> | undefined;
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === SYM_TROUPE && baseMonkeyArr[i] >= 0) {
      if (!map) map = {};
      const c = (i / ROWS) | 0;
      const r = i % ROWS;
      map[`${c}:${r}`] = SYM_IDS[baseMonkeyArr[i]];
    }
  }
  return map;
}

function makeStep(
  board: Int8Array,
  wins: StepWin[],
  multiplier: number,
  freeSpin: number | null,
  event: Step['event'],
  stepMultiple: number,
  runningMultiple: number,
  extras?: {
    infectionLinks?: { from: [number, number]; to: [number, number] }[];
    revertedCells?: [number, number][];
    addedCaps?: [number, number][];
    baseMonkeys?: Record<string, string>;
    freeSpinsRemaining?: number;
  }
): Step {
  const step: Step = {
    grid: toGrid(board),
    wins,
    multiplier,
    freeSpin,
    event,
    stepMultiple,
    runningMultiple,
  };
  if (extras?.infectionLinks && extras.infectionLinks.length > 0) {
    step.infectionLinks = extras.infectionLinks;
  }
  if (extras?.revertedCells && extras.revertedCells.length > 0) {
    step.revertedCells = extras.revertedCells;
  }
  if (extras?.addedCaps && extras.addedCaps.length > 0) {
    step.addedCaps = extras.addedCaps;
  }
  if (extras?.baseMonkeys) {
    step.baseMonkeys = extras.baseMonkeys;
  }
  if (extras?.freeSpinsRemaining !== undefined) {
    step.freeSpinsRemaining = extras.freeSpinsRemaining;
  }
  return step;
}

function spreadInfections(
  board: Int8Array,
  baseMonkeyArr: Int8Array
): { from: [number, number]; to: [number, number] }[] {
  const links: { from: [number, number]; to: [number, number] }[] = [];
  const queue = new Int8Array(CELLS);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < CELLS; i++) {
    if (isWild(board[i])) {
      queue[tail++] = i;
    }
  }

  while (head < tail && tail < MAX_ACTIVE_WILDS) {
    const idx = queue[head++];
    const c = (idx / ROWS) | 0;
    const r = idx % ROWS;

    const nbCheck = (nc: number, nr: number): void => {
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || tail >= MAX_ACTIVE_WILDS) return;
      const nIdx = nc * ROWS + nr;
      if (isMonkey(board[nIdx])) {
        baseMonkeyArr[nIdx] = board[nIdx];
        board[nIdx] = SYM_TROUPE;
        links.push({ from: [c, r], to: [nc, nr] });
        queue[tail++] = nIdx;
      }
    };

    nbCheck(c - 1, r);
    nbCheck(c + 1, r);
    nbCheck(c, r - 1);
    nbCheck(c, r + 1);
  }

  return links;
}

function evaluateClusters(
  board: Int8Array,
  multiplier: number
): { wins: StepWin[]; winMask: Uint8Array; stepMultiple: number } {
  const wins: StepWin[] = [];
  const winMask = new Uint8Array(CELLS);
  const visited = new Uint8Array(CELLS);
  const localSeen = new Uint8Array(CELLS);
  const queue = new Int8Array(CELLS);
  const clusterIdx = new Int8Array(CELLS);
  let stepMultiple = 0;

  for (let sym = 0; sym <= SYM_CLUB; sym++) {
    visited.fill(0);
    for (let start = 0; start < CELLS; start++) {
      if (board[start] !== sym || visited[start]) continue;

      localSeen.fill(0);
      let head = 0;
      let tail = 0;
      let len = 0;
      queue[tail++] = start;
      localSeen[start] = 1;

      while (head < tail) {
        const cur = queue[head++];
        clusterIdx[len++] = cur;
        if (board[cur] === sym) visited[cur] = 1;

        const c = (cur / ROWS) | 0;
        const r = cur % ROWS;

        const tryPush = (nc: number, nr: number): void => {
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) return;
          const nIdx = nc * ROWS + nr;
          if (localSeen[nIdx]) return;
          const ns = board[nIdx];
          if (ns === sym || isWild(ns)) {
            localSeen[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        };

        tryPush(c - 1, r);
        tryPush(c + 1, r);
        tryPush(c, r - 1);
        tryPush(c, r + 1);
      }

      if (len >= MIN_CLUSTER) {
        const basePay = getPay(sym, len);
        const multiple = round4(basePay * multiplier);
        const cells: [number, number][] = new Array(len);
        for (let k = 0; k < len; k++) {
          const ci = clusterIdx[k];
          winMask[ci] = 1;
          cells[k] = [(ci / ROWS) | 0, ci % ROWS];
        }
        wins.push({ symbolId: SYM_IDS[sym], cells, multiple });
        stepMultiple = round4(stepMultiple + multiple);
      }
    }
  }

  return { wins, winMask, stepMultiple };
}

function countScatters(board: Int8Array): number {
  let count = 0;
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === SYM_LOTUS) count++;
  }
  return count;
}

function fillFreshBoard(rng: () => number, isFreeSpin: boolean): Int8Array {
  const board = new Int8Array(CELLS);
  let scatters = 0;
  for (let i = 0; i < CELLS; i++) {
    const sym = drawSymbol(rng, isFreeSpin, scatters < 4);
    if (sym === SYM_LOTUS) scatters++;
    board[i] = sym;
  }
  return board;
}

function playSingleSpinSequence(
  rng: () => number,
  steps: Step[],
  freeSpinNum: number | null,
  startingMultiplier: number,
  runningTotal: number,
  freeSpinsRemaining: number
): { multiplier: number; total: number; scattersSeen: number } {
  const isFreeSpin = freeSpinNum !== null;
  let multiplier = startingMultiplier;
  let total = runningTotal;
  const board = fillFreshBoard(rng, isFreeSpin);
  const baseMonkeyArr = new Int8Array(CELLS);
  baseMonkeyArr.fill(-1);
  let surgeUsed = false;
  const fsRem = isFreeSpin ? freeSpinsRemaining : undefined;

  steps.push(
    makeStep(
      board,
      [],
      multiplier,
      freeSpinNum,
      isFreeSpin ? 'fs_spin' : 'spin',
      0,
      total,
      { freeSpinsRemaining: fsRem }
    )
  );

  for (let cas = 0; cas < MAX_CASCADES; cas++) {
    let links = spreadInfections(board, baseMonkeyArr);

    if (links.length > 0) {
      steps.push(
        makeStep(board, [], multiplier, freeSpinNum, 'infect', 0, total, {
          infectionLinks: links,
          baseMonkeys: snapshotBaseMonkeys(baseMonkeyArr, board),
          freeSpinsRemaining: fsRem,
        })
      );
    }

    let { wins, winMask, stepMultiple } = evaluateClusters(board, multiplier);

    // Random Spore Surge on dry first check without any wilds present
    if (cas === 0 && wins.length === 0 && !surgeUsed) {
      let hasWild = false;
      for (let i = 0; i < CELLS; i++) {
        if (isWild(board[i])) {
          hasWild = true;
          break;
        }
      }
      if (!hasWild && rng() < (isFreeSpin ? SURGE_CHANCE_FS : SURGE_CHANCE_BASE)) {
        surgeUsed = true;
        const candidates: number[] = [];
        for (let i = 0; i < CELLS; i++) {
          if (board[i] !== SYM_LOTUS) candidates.push(i);
        }
        if (candidates.length > 0) {
          const idx = candidates[(rng() * candidates.length) | 0];
          board[idx] = SYM_CAP;
          const addedCaps: [number, number][] = [[(idx / ROWS) | 0, idx % ROWS]];

          steps.push(
            makeStep(board, [], multiplier, freeSpinNum, 'surge', 0, total, {
              addedCaps,
              freeSpinsRemaining: fsRem,
            })
          );

          links = spreadInfections(board, baseMonkeyArr);
          if (links.length > 0) {
            steps.push(
              makeStep(board, [], multiplier, freeSpinNum, 'infect', 0, total, {
                infectionLinks: links,
                baseMonkeys: snapshotBaseMonkeys(baseMonkeyArr, board),
                freeSpinsRemaining: fsRem,
              })
            );
          }

          const reEval = evaluateClusters(board, multiplier);
          wins = reEval.wins;
          winMask = reEval.winMask;
          stepMultiple = reEval.stepMultiple;
        }
      }
    }

    if (wins.length === 0) break;

    total = Math.min(MAX_WIN, round4(total + stepMultiple));

    // Signature loop: up to MAX_REVERTS_PER_CASCADE winning Wild Troupe reverts into a Glow Cap
    const revertedCells: [number, number][] = [];
    for (let i = 0; i < CELLS; i++) {
      if (winMask[i] && board[i] === SYM_TROUPE && revertedCells.length < MAX_REVERTS_PER_CASCADE) {
        revertedCells.push([(i / ROWS) | 0, i % ROWS]);
      }
    }

    steps.push(
      makeStep(board, wins, multiplier, freeSpinNum, 'win', stepMultiple, total, {
        revertedCells,
        baseMonkeys: snapshotBaseMonkeys(baseMonkeyArr, board),
        freeSpinsRemaining: fsRem,
      })
    );

    if (total >= MAX_WIN) break;

    multiplier = Math.min(MAX_MULTIPLIER, multiplier + 1);

    // Apply revert + gravity collapse + refill
    let reverted = 0;
    for (let i = 0; i < CELLS; i++) {
      if (winMask[i] && board[i] === SYM_TROUPE && reverted < MAX_REVERTS_PER_CASCADE) {
        board[i] = SYM_CAP;
        baseMonkeyArr[i] = -1;
        winMask[i] = 0;
        reverted++;
      }
    }

    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const idx = c * ROWS + r;
        if (!winMask[idx]) {
          board[c * ROWS + write] = board[idx];
          baseMonkeyArr[c * ROWS + write] = baseMonkeyArr[idx];
          write--;
        }
      }
      while (write >= 0) {
        board[c * ROWS + write] = drawSymbol(rng, isFreeSpin, false);
        baseMonkeyArr[c * ROWS + write] = -1;
        write--;
      }
    }

    steps.push(
      makeStep(
        board,
        [],
        multiplier,
        freeSpinNum,
        isFreeSpin ? 'fs_spin' : 'spin',
        0,
        total,
        {
          baseMonkeys: snapshotBaseMonkeys(baseMonkeyArr, board),
          freeSpinsRemaining: fsRem,
        }
      )
    );
  }

  return { multiplier, total, scattersSeen: countScatters(board) };
}

/** rng() returns a number from 0 (included) to 1 (not included) */
export function play(rng: () => number): SpinResult {
  const steps: Step[] = [];
  let total = 0;

  const base = playSingleSpinSequence(rng, steps, null, 1, total, 0);
  total = base.total;

  if (base.scattersSeen >= 3 && total < MAX_WIN) {
    let freeSpinsLeft = Math.min(
      MAX_FREE_SPINS,
      BASE_FREE_SPINS + (base.scattersSeen - 3) * EXTRA_FREE_SPINS
    );
    let fsPlayed = 0;
    let fsMultiplier = 1;

    steps.push({
      grid: steps[steps.length - 1].grid,
      wins: [],
      multiplier: fsMultiplier,
      freeSpin: null,
      event: 'fs_trigger',
      freeSpinsRemaining: freeSpinsLeft,
      stepMultiple: 0,
      runningMultiple: total,
    });

    while (freeSpinsLeft > 0 && fsPlayed < MAX_FREE_SPINS && total < MAX_WIN) {
      freeSpinsLeft--;
      fsPlayed++;
      const fs = playSingleSpinSequence(
        rng,
        steps,
        fsPlayed,
        fsMultiplier,
        total,
        freeSpinsLeft
      );
      fsMultiplier = fs.multiplier;
      total = fs.total;

      if (fs.scattersSeen >= 3 && fsPlayed + freeSpinsLeft < MAX_FREE_SPINS) {
        const add = BASE_FREE_SPINS + (fs.scattersSeen - 3) * EXTRA_FREE_SPINS;
        freeSpinsLeft = Math.min(MAX_FREE_SPINS - fsPlayed, freeSpinsLeft + add);
      }
    }
  }

  const totalMultiple = Math.min(MAX_WIN, Math.max(0, round4(total)));
  return { steps, totalMultiple };
}
