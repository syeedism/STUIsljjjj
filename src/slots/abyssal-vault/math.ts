export const COLS = 6;
export const ROWS = 5;
export const MAX_WIN = 5000;
export const MAX_FREE_SPINS = 40;
export const MAX_CASCADES = 20;
export const MIN_CLUSTER = 5;
export const BASE_SURGE_MULT = 5;
export const CHARGE_TARGET = 3;

export const WHEEL_MULTIPLIERS = [5, 10, 15, 25, 50, 100] as const;

export const BASE_STICKY_WILDS: readonly [number, number][] = [[2, 2]];
export const FS_STICKY_WILDS: readonly [number, number][] = [
  [1, 1],
  [4, 3],
];

export type SymbolId =
  | 'av_chalice'
  | 'av_crown'
  | 'av_chest'
  | 'av_helm'
  | 'av_ruby'
  | 'av_emerald'
  | 'av_sapphire'
  | 'av_amethyst'
  | 'av_leviathan'
  | 'av_compass';

export const WILD_SYMBOL: SymbolId = 'av_leviathan';
export const SCATTER_SYMBOL: SymbolId = 'av_compass';

const ALL_SYMBOLS: readonly SymbolId[] = [
  'av_chalice',
  'av_crown',
  'av_chest',
  'av_helm',
  'av_ruby',
  'av_emerald',
  'av_sapphire',
  'av_amethyst',
  'av_leviathan',
  'av_compass',
];

const PAYING_SYMBOLS: readonly SymbolId[] = [
  'av_chalice',
  'av_crown',
  'av_chest',
  'av_helm',
  'av_ruby',
  'av_emerald',
  'av_sapphire',
  'av_amethyst',
];

// Pay tiers for cluster sizes: [5-6, 7-8, 9-11, 12-14, 15+]
const PAYS: Record<string, readonly number[]> = {
  av_chalice: [2.21, 4.42, 10.4, 26.7, 73],
  av_crown: [1.85, 3.7, 8.55, 21.6, 58.6],
  av_chest: [1.46, 2.93, 6.7, 17, 46.3],
  av_helm: [1.15, 2.31, 5.45, 13.4, 36.5],
  av_ruby: [0.64, 1.28, 2.93, 7.3, 19.5],
  av_emerald: [0.64, 1.28, 2.93, 7.3, 19.5],
  av_sapphire: [0.46, 0.92, 2.21, 5.35, 14.6],
  av_amethyst: [0.46, 0.92, 2.21, 5.35, 14.6],
};

// Symbol weights matching ALL_SYMBOLS order (av_leviathan only placed as sticky wild)
const BASE_WEIGHTS: readonly number[] = [10, 11, 12, 13, 21, 21, 23, 23, 0, 1.8];
const FS_WEIGHTS: readonly number[] = [10, 11, 12, 13, 21, 21, 23, 23, 0, 0.75];

function buildCumulative(weights: readonly number[]): { cum: number[]; total: number } {
  const cum: number[] = [];
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    total += weights[i];
    cum.push(total);
  }
  return { cum, total };
}

const BASE_CUM = buildCumulative(BASE_WEIGHTS);
const FS_CUM = buildCumulative(FS_WEIGHTS);

export interface ClusterWin {
  symbol: SymbolId;
  size: number;
  cells: [number, number][];
  baseMultiple: number;
  multiple: number;
}

export type StepEvent =
  | 'land'
  | 'win'
  | 'surge'
  | 'fs_trigger'
  | 'wheel'
  | 'fs_retrigger'
  | 'fs_end'
  | 'cap';

export interface Step {
  event: StepEvent;
  grid: SymbolId[][];
  multiplier: number;
  wheelIndex: number;
  chargeOrbs: number;
  stickyWilds: [number, number][];
  freeSpin: number | null;
  freeSpinsTotal: number | null;
  stepMultiple: number;
  runningMultiple: number;
  wins?: ClusterWin[];
  winCells?: [number, number][];
  scatterCells?: [number, number][];
  fsAwarded?: number;
}

export interface SpinResult {
  totalMultiple: number;
  capped: boolean;
  steps: Step[];
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function cloneGrid(grid: SymbolId[][]): SymbolId[][] {
  return grid.map((col) => col.slice());
}

function clonePairs(pairs: readonly [number, number][]): [number, number][] {
  return pairs.map(([c, r]) => [c, r]);
}

function drawSymbol(rng: () => number, isFreeSpin: boolean): SymbolId {
  const table = isFreeSpin ? FS_CUM : BASE_CUM;
  const pick = rng() * table.total;
  for (let i = 0; i < table.cum.length; i++) {
    if (pick < table.cum[i]) return ALL_SYMBOLS[i];
  }
  return ALL_SYMBOLS[0];
}

function isSticky(col: number, row: number, stickyWilds: readonly [number, number][]): boolean {
  for (let i = 0; i < stickyWilds.length; i++) {
    if (stickyWilds[i][0] === col && stickyWilds[i][1] === row) return true;
  }
  return false;
}

function createFreshGrid(
  rng: () => number,
  isFreeSpin: boolean,
  stickyWilds: readonly [number, number][]
): SymbolId[][] {
  const grid: SymbolId[][] = [];
  for (let c = 0; c < COLS; c++) {
    const col: SymbolId[] = [];
    for (let r = 0; r < ROWS; r++) {
      if (isSticky(c, r, stickyWilds)) {
        col.push(WILD_SYMBOL);
      } else {
        col.push(drawSymbol(rng, isFreeSpin));
      }
    }
    grid.push(col);
  }
  return grid;
}

function clusterPay(sym: SymbolId, size: number): number {
  const tiers = PAYS[sym];
  if (!tiers || size < MIN_CLUSTER) return 0;
  if (size <= 6) return tiers[0];
  if (size <= 8) return tiers[1];
  if (size <= 11) return tiers[2];
  if (size <= 14) return tiers[3];
  return tiers[4];
}

const DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function evaluateClusters(
  grid: SymbolId[][],
  multiplier: number
): { wins: ClusterWin[]; winCells: [number, number][]; rawSum: number } {
  const wins: ClusterWin[] = [];
  const winCellFlags = new Uint8Array(COLS * ROWS);

  for (let s = 0; s < PAYING_SYMBOLS.length; s++) {
    const sym = PAYING_SYMBOLS[s];
    const visited = new Uint8Array(COLS * ROWS);

    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const startIdx = c * ROWS + r;
        if (visited[startIdx]) continue;
        const cellSym = grid[c][r];
        if (cellSym !== sym) continue;

        const queue: [number, number][] = [[c, r]];
        const cells: [number, number][] = [];
        visited[startIdx] = 1;
        let head = 0;

        while (head < queue.length) {
          const [cc, rr] = queue[head++];
          cells.push([cc, rr]);

          for (let d = 0; d < 4; d++) {
            const nc = cc + DIRS[d][0];
            const nr = rr + DIRS[d][1];
            if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
            const nIdx = nc * ROWS + nr;
            if (visited[nIdx]) continue;
            const nSym = grid[nc][nr];
            if (nSym === sym || nSym === WILD_SYMBOL) {
              visited[nIdx] = 1;
              queue.push([nc, nr]);
            }
          }
        }

        if (cells.length >= MIN_CLUSTER) {
          const baseMultiple = clusterPay(sym, cells.length);
          const scaledMultiple = round4(baseMultiple * multiplier);
          wins.push({
            symbol: sym,
            size: cells.length,
            cells,
            baseMultiple,
            multiple: scaledMultiple,
          });
          for (let k = 0; k < cells.length; k++) {
            winCellFlags[cells[k][0] * ROWS + cells[k][1]] = 1;
          }
        }
      }
    }
  }

  const winCells: [number, number][] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (winCellFlags[c * ROWS + r]) winCells.push([c, r]);
    }
  }

  let rawSum = 0;
  for (let i = 0; i < wins.length; i++) rawSum += wins[i].baseMultiple;

  return { wins, winCells, rawSum: round4(rawSum) };
}

function findScatters(grid: SymbolId[][]): [number, number][] {
  const cells: [number, number][] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (grid[c][r] === SCATTER_SYMBOL) cells.push([c, r]);
    }
  }
  return cells;
}

/**
 * Drops non-sticky symbols downward past removed winning cells while keeping
 * sticky anchor wilds locked in their exact coordinates, then refills empty
 * slots from the top.
 */
function collapseGrid(
  grid: SymbolId[][],
  winCells: readonly [number, number][],
  rng: () => number,
  isFreeSpin: boolean,
  stickyWilds: readonly [number, number][]
): SymbolId[][] {
  const removeFlags = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < winCells.length; i++) {
    const [c, r] = winCells[i];
    if (!isSticky(c, r, stickyWilds)) {
      removeFlags[c * ROWS + r] = 1;
    }
  }

  const next: SymbolId[][] = [];
  for (let c = 0; c < COLS; c++) {
    // Collect surviving non-sticky symbols bottom-to-top
    const survivors: SymbolId[] = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      if (!isSticky(c, r, stickyWilds) && !removeFlags[c * ROWS + r]) {
        survivors.push(grid[c][r]);
      }
    }

    const col: SymbolId[] = new Array(ROWS);
    let sIdx = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (isSticky(c, r, stickyWilds)) {
        col[r] = WILD_SYMBOL;
      } else if (sIdx < survivors.length) {
        col[r] = survivors[sIdx++];
      } else {
        col[r] = drawSymbol(rng, isFreeSpin);
      }
    }
    next.push(col);
  }
  return next;
}

function makeStep(
  base: Omit<Step, 'wins' | 'winCells' | 'scatterCells' | 'fsAwarded' | 'stickyWilds'> & {
    stickyWilds: readonly [number, number][];
  },
  extras?: {
    wins?: ClusterWin[];
    winCells?: [number, number][];
    scatterCells?: [number, number][];
    fsAwarded?: number;
  }
): Step {
  const step: Step = {
    event: base.event,
    grid: cloneGrid(base.grid),
    multiplier: base.multiplier,
    wheelIndex: base.wheelIndex,
    chargeOrbs: base.chargeOrbs,
    stickyWilds: clonePairs(base.stickyWilds),
    freeSpin: base.freeSpin,
    freeSpinsTotal: base.freeSpinsTotal,
    stepMultiple: round4(base.stepMultiple),
    runningMultiple: round4(base.runningMultiple),
  };
  if (extras?.wins && extras.wins.length > 0) step.wins = extras.wins;
  if (extras?.winCells && extras.winCells.length > 0) step.winCells = extras.winCells;
  if (extras?.scatterCells && extras.scatterCells.length > 0) {
    step.scatterCells = extras.scatterCells;
  }
  if (typeof extras?.fsAwarded === 'number' && extras.fsAwarded > 0) {
    step.fsAwarded = extras.fsAwarded;
  }
  return step;
}

function freeSpinsForScatters(count: number): number {
  if (count < 3) return 0;
  return Math.min(MAX_FREE_SPINS, 10 + (count - 3) * 2);
}

export function play(rng: () => number): SpinResult {
  const steps: Step[] = [];
  let running = 0;
  let capped = false;

  const addWin = (delta: number): number => {
    const room = MAX_WIN - running;
    if (room <= 0) {
      capped = true;
      return 0;
    }
    if (delta >= room) {
      running = MAX_WIN;
      capped = true;
      return round4(room);
    }
    running = round4(running + delta);
    return round4(delta);
  };

  // --- BASE GAME SPIN ---
  let baseGrid = createFreshGrid(rng, false, BASE_STICKY_WILDS);
  steps.push(
    makeStep({
      event: 'land',
      grid: baseGrid,
      multiplier: 1,
      wheelIndex: 0,
      chargeOrbs: 0,
      stickyWilds: BASE_STICKY_WILDS,
      freeSpin: null,
      freeSpinsTotal: null,
      stepMultiple: 0,
      runningMultiple: 0,
    })
  );

  let baseCascadeWins = 0;
  let baseRawSum = 0;
  let baseMultiplier = 1;

  for (let cascade = 0; cascade < MAX_CASCADES && !capped; cascade++) {
    const { wins, winCells, rawSum } = evaluateClusters(baseGrid, 1);
    if (wins.length === 0) break;

    baseCascadeWins++;
    baseRawSum = round4(baseRawSum + rawSum);
    const orbs = Math.min(CHARGE_TARGET, baseCascadeWins);
    const appliedDelta = addWin(rawSum);

    steps.push(
      makeStep(
        {
          event: 'win',
          grid: baseGrid,
          multiplier: baseMultiplier,
          wheelIndex: 0,
          chargeOrbs: orbs,
          stickyWilds: BASE_STICKY_WILDS,
          freeSpin: null,
          freeSpinsTotal: null,
          stepMultiple: appliedDelta,
          runningMultiple: running,
        },
        { wins, winCells }
      )
    );

    if (capped) {
      steps.push(
        makeStep({
          event: 'cap',
          grid: baseGrid,
          multiplier: baseMultiplier,
          wheelIndex: 0,
          chargeOrbs: orbs,
          stickyWilds: BASE_STICKY_WILDS,
          freeSpin: null,
          freeSpinsTotal: null,
          stepMultiple: 0,
          runningMultiple: MAX_WIN,
        })
      );
      return { totalMultiple: MAX_WIN, capped: true, steps };
    }

    baseGrid = collapseGrid(baseGrid, winCells, rng, false, BASE_STICKY_WILDS);
  }

  // Show the final collapsed grid after winning cascades settle so no empty cells linger
  if (baseCascadeWins > 0 && !capped) {
    steps.push(
      makeStep({
        event: 'land',
        grid: baseGrid,
        multiplier: baseMultiplier,
        wheelIndex: 0,
        chargeOrbs: Math.min(CHARGE_TARGET, baseCascadeWins),
        stickyWilds: BASE_STICKY_WILDS,
        freeSpin: null,
        freeSpinsTotal: null,
        stepMultiple: 0,
        runningMultiple: running,
      })
    );
  }

  // 3+ winning cascades in the base game triggers the 5x Abyssal Surge!
  if (baseCascadeWins >= CHARGE_TARGET && baseRawSum > 0 && !capped) {
    baseMultiplier = BASE_SURGE_MULT;
    const surgeBonus = round4(baseRawSum * (BASE_SURGE_MULT - 1));
    const appliedBonus = addWin(surgeBonus);

    steps.push(
      makeStep({
        event: 'surge',
        grid: baseGrid,
        multiplier: BASE_SURGE_MULT,
        wheelIndex: 0,
        chargeOrbs: CHARGE_TARGET,
        stickyWilds: BASE_STICKY_WILDS,
        freeSpin: null,
        freeSpinsTotal: null,
        stepMultiple: appliedBonus,
        runningMultiple: running,
      })
    );

    if (capped) {
      steps.push(
        makeStep({
          event: 'cap',
          grid: baseGrid,
          multiplier: BASE_SURGE_MULT,
          wheelIndex: 0,
          chargeOrbs: CHARGE_TARGET,
          stickyWilds: BASE_STICKY_WILDS,
          freeSpin: null,
          freeSpinsTotal: null,
          stepMultiple: 0,
          runningMultiple: MAX_WIN,
        })
      );
      return { totalMultiple: MAX_WIN, capped: true, steps };
    }
  }

  // --- CHECK FREE SPINS TRIGGER ---
  const scatters = findScatters(baseGrid);
  if (scatters.length >= 3 && !capped) {
    let totalFreeSpins = freeSpinsForScatters(scatters.length);
    let wheelIndex = 0;
    let fsWinCounter = 0;

    steps.push(
      makeStep(
        {
          event: 'fs_trigger',
          grid: baseGrid,
          multiplier: WHEEL_MULTIPLIERS[0],
          wheelIndex: 0,
          chargeOrbs: 0,
          stickyWilds: FS_STICKY_WILDS,
          freeSpin: 1,
          freeSpinsTotal: totalFreeSpins,
          stepMultiple: 0,
          runningMultiple: running,
        },
        { scatterCells: scatters, fsAwarded: totalFreeSpins }
      )
    );

    for (let fs = 1; fs <= totalFreeSpins && fs <= MAX_FREE_SPINS && !capped; fs++) {
      let fsGrid = createFreshGrid(rng, true, FS_STICKY_WILDS);
      let currentMult = WHEEL_MULTIPLIERS[wheelIndex];

      steps.push(
        makeStep({
          event: 'land',
          grid: fsGrid,
          multiplier: currentMult,
          wheelIndex,
          chargeOrbs: fsWinCounter % CHARGE_TARGET,
          stickyWilds: FS_STICKY_WILDS,
          freeSpin: fs,
          freeSpinsTotal: totalFreeSpins,
          stepMultiple: 0,
          runningMultiple: running,
        })
      );

      let fsCascadeWins = 0;
      for (let cascade = 0; cascade < MAX_CASCADES && !capped; cascade++) {
        currentMult = WHEEL_MULTIPLIERS[wheelIndex];
        const { wins, winCells, rawSum } = evaluateClusters(fsGrid, currentMult);
        if (wins.length === 0) break;

        fsCascadeWins++;
        fsWinCounter++;
        const nextOrbs =
          wheelIndex < WHEEL_MULTIPLIERS.length - 1
            ? fsWinCounter % CHARGE_TARGET === 0
              ? CHARGE_TARGET
              : fsWinCounter % CHARGE_TARGET
            : CHARGE_TARGET;

        const appliedDelta = addWin(round4(rawSum * currentMult));

        steps.push(
          makeStep(
            {
              event: 'win',
              grid: fsGrid,
              multiplier: currentMult,
              wheelIndex,
              chargeOrbs: nextOrbs,
              stickyWilds: FS_STICKY_WILDS,
              freeSpin: fs,
              freeSpinsTotal: totalFreeSpins,
              stepMultiple: appliedDelta,
              runningMultiple: running,
            },
            { wins, winCells }
          )
        );

        if (capped) {
          steps.push(
            makeStep({
              event: 'cap',
              grid: fsGrid,
              multiplier: currentMult,
              wheelIndex,
              chargeOrbs: nextOrbs,
              stickyWilds: FS_STICKY_WILDS,
              freeSpin: fs,
              freeSpinsTotal: totalFreeSpins,
              stepMultiple: 0,
              runningMultiple: MAX_WIN,
            })
          );
          return { totalMultiple: MAX_WIN, capped: true, steps };
        }

        // Every 3 winning cascades advances the Multiplier Wheel up to 100x
        const targetWheelIndex = Math.min(
          WHEEL_MULTIPLIERS.length - 1,
          Math.floor(fsWinCounter / CHARGE_TARGET)
        );
        if (targetWheelIndex > wheelIndex) {
          wheelIndex = targetWheelIndex;
          steps.push(
            makeStep({
              event: 'wheel',
              grid: fsGrid,
              multiplier: WHEEL_MULTIPLIERS[wheelIndex],
              wheelIndex,
              chargeOrbs: 0,
              stickyWilds: FS_STICKY_WILDS,
              freeSpin: fs,
              freeSpinsTotal: totalFreeSpins,
              stepMultiple: 0,
              runningMultiple: running,
            })
          );
        }

        fsGrid = collapseGrid(fsGrid, winCells, rng, true, FS_STICKY_WILDS);
      }

      if (fsCascadeWins > 0 && !capped) {
        steps.push(
          makeStep({
            event: 'land',
            grid: fsGrid,
            multiplier: WHEEL_MULTIPLIERS[wheelIndex],
            wheelIndex,
            chargeOrbs:
              wheelIndex < WHEEL_MULTIPLIERS.length - 1
                ? fsWinCounter % CHARGE_TARGET
                : CHARGE_TARGET,
            stickyWilds: FS_STICKY_WILDS,
            freeSpin: fs,
            freeSpinsTotal: totalFreeSpins,
            stepMultiple: 0,
            runningMultiple: running,
          })
        );
      }

      // Retrigger inside Free Spins (3+ Scatters add +2 per extra above 2, capped at MAX_FREE_SPINS)
      if (!capped && totalFreeSpins < MAX_FREE_SPINS) {
        const fsScatters = findScatters(fsGrid);
        if (fsScatters.length >= 3) {
          const extra = Math.min(MAX_FREE_SPINS - totalFreeSpins, 4 + (fsScatters.length - 3) * 2);
          if (extra > 0) {
            totalFreeSpins += extra;
            steps.push(
              makeStep(
                {
                  event: 'fs_retrigger',
                  grid: fsGrid,
                  multiplier: WHEEL_MULTIPLIERS[wheelIndex],
                  wheelIndex,
                  chargeOrbs:
                    wheelIndex < WHEEL_MULTIPLIERS.length - 1
                      ? fsWinCounter % CHARGE_TARGET
                      : CHARGE_TARGET,
                  stickyWilds: FS_STICKY_WILDS,
                  freeSpin: fs,
                  freeSpinsTotal: totalFreeSpins,
                  stepMultiple: 0,
                  runningMultiple: running,
                },
                { scatterCells: fsScatters, fsAwarded: extra }
              )
            );
          }
        }
      }
    }

    if (!capped) {
      const lastGrid = steps[steps.length - 1].grid;
      steps.push(
        makeStep({
          event: 'fs_end',
          grid: lastGrid,
          multiplier: WHEEL_MULTIPLIERS[wheelIndex],
          wheelIndex,
          chargeOrbs:
            wheelIndex < WHEEL_MULTIPLIERS.length - 1
              ? fsWinCounter % CHARGE_TARGET
              : CHARGE_TARGET,
          stickyWilds: FS_STICKY_WILDS,
          freeSpin: totalFreeSpins,
          freeSpinsTotal: totalFreeSpins,
          stepMultiple: 0,
          runningMultiple: running,
        })
      );
    }
  }

  return {
    totalMultiple: round4(running),
    capped,
    steps,
  };
}
