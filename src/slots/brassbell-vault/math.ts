// Brassbell Vault: 5x3 with 20 fixed lines, and a Hold and Win bonus.
// 6 or more Brass Coins lock in place and start 3 respins. Every new coin resets the respins to 3.
// Coins carry cash values or the Mini, Minor and Major jackpots; a Brass Bell doubles every coin on the board,
// and filling all 15 cells adds the Grand jackpot. play(rng) decides the whole spin; the Board only replays it.

import { clean, pick, round4, sum, type Rng } from '../_kit/mathKit.ts';

export const MAX_WIN = 3000;
export const COLS = 5;
export const ROWS = 3;
const CELLS = COLS * ROWS;
export const TRIGGER_COINS = 6;
export const RESPINS = 3;

export const SYM_IDS = [
  'bb_watch',
  'bb_padlock',
  'bb_gears',
  'bb_hourglass',
  'bb_a',
  'bb_k',
  'bb_q',
  'bb_j',
  'bb_ten',
  'bb_wild',
  'bb_coin',
  'bb_bell',
] as const;

const LAST_PAY = 8;
const WILD = 9;
const COIN = 10;
const BELL = 11;

/** Line pays for 3, 4 or 5 in a row from reel 1, as multiples of the total bet (all 20 lines share it) */
export const PAYS: readonly (readonly number[])[] = [
  [5, 20, 80], // watch
  [4, 15, 60], // padlock
  [3, 10, 40], // gears
  [2.5, 8, 30], // hourglass
  [1.2, 3, 10], // A
  [1.2, 3, 10], // K
  [1, 2.5, 8], // Q
  [0.8, 2, 6], // J
  [0.8, 2, 6], // 10
];

/** Row on each reel for each of the 20 lines, row 0 at the top */
export const LINES: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2], [1, 0, 1, 2, 1], [1, 2, 1, 0, 1], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 2, 0, 2, 0], [2, 0, 2, 0, 2], [0, 2, 2, 2, 0],
];

/** Base game draw weights: watch..ten, clockwork wild (reels 2 to 4), brass coin */
export const WEIGHTS = [4, 5, 6, 7, 10, 10, 11, 12, 12, 2.2, 12] as const;

/** Coin values, as multiples of the bet. Jackpot coins are labelled. */
export const COIN_VALUES = [0.5, 1, 2, 3, 5, 8, 10, 15, 25, 20, 50, 200] as const;
export const COIN_LABELS = ['', '', '', '', '', '', '', '', '', 'MINI', 'MINOR', 'MAJOR'] as const;
export const COIN_WEIGHTS = [260, 260, 170, 110, 70, 40, 30, 16, 8, 10, 3, 0.6] as const;
export const GRAND = 1000;

/** Chance for each empty cell on each respin */
export const RESPIN_COIN_CHANCE = 0.07346;
export const RESPIN_BELL_CHANCE = 0.0035;

export interface LineWin {
  line: number;
  symbolId: string;
  length: number;
  multiple: number;
  cells: [number, number][];
}

export interface Coin {
  c: number;
  r: number;
  value: number;
  label?: string;
}

export type StepEvent = 'spin' | 'bonus_trigger' | 'respin' | 'bonus_end';

export interface Step {
  event: StepEvent;
  /** grid[reel][row]; in the bonus, cells without a coin show '' */
  grid: string[][];
  wins: LineWin[];
  coins: Coin[];
  /** Coins (and bells) that landed on this respin */
  landed?: [number, number][];
  /** A bell landed and doubled every coin */
  doubled?: boolean;
  respinsLeft?: number;
  grand?: boolean;
  stepMultiple: number;
  runningMultiple: number;
}

export interface SpinResult {
  steps: Step[];
  totalMultiple: number;
}

const WEIGHT_TOTAL_NO_WILD = sum(WEIGHTS) - WEIGHTS[WILD];
const WEIGHT_TOTAL = sum(WEIGHTS);
const COIN_TOTAL = sum(COIN_WEIGHTS);
const idx = (c: number, r: number) => c * ROWS + r;

function draw(rng: Rng, reel: number) {
  const wildOk = reel >= 1 && reel <= 3;
  let r = rng() * (wildOk ? WEIGHT_TOTAL : WEIGHT_TOTAL_NO_WILD);
  for (let i = 0; i < WEIGHTS.length; i++) {
    if (i === WILD && !wildOk) continue;
    r -= WEIGHTS[i];
    if (r < 0) return i;
  }
  return LAST_PAY;
}

function coinValue(rng: Rng): { value: number; label?: string } {
  const i = pick(rng, COIN_WEIGHTS, COIN_TOTAL);
  return COIN_LABELS[i] ? { value: COIN_VALUES[i], label: COIN_LABELS[i] } : { value: COIN_VALUES[i] };
}

/** Line wins. The clockwork wild stands in for every paying symbol; coins break a line. */
export function evaluate(board: Int8Array): { wins: LineWin[]; total: number } {
  const wins: LineWin[] = [];
  let total = 0;
  LINES.forEach((line, li) => {
    let sym = -1;
    let length = 0;
    for (let c = 0; c < COLS; c++) {
      const v = board[idx(c, line[c])];
      if (v === WILD) {
        length++;
        continue;
      }
      if (v > LAST_PAY) break;
      if (sym === -1) sym = v;
      else if (v !== sym) break;
      length++;
    }
    // Lines of wilds alone pay as the top symbol (wilds only land on reels 2 to 4, so this cannot happen from reel 1)
    if (sym === -1 || length < 3) return;
    const multiple = round4(PAYS[sym][length - 3]);
    wins.push({ line: li, symbolId: SYM_IDS[sym], length, multiple, cells: line.slice(0, length).map((r, c) => [c, r] as [number, number]) });
    total = round4(total + multiple);
  });
  return { wins, total };
}

const coinSum = (coins: Coin[]) => round4(coins.reduce((a, k) => a + k.value, 0));

function gridOf(board: Int8Array): string[][] {
  return Array.from({ length: COLS }, (_, c) => Array.from({ length: ROWS }, (_, r) => SYM_IDS[board[idx(c, r)]]));
}

function bonusGrid(coins: Coin[], bells: Set<number>): string[][] {
  const g = Array.from({ length: COLS }, () => Array.from({ length: ROWS }, () => ''));
  for (const k of coins) g[k.c][k.r] = 'bb_coin';
  for (const b of bells) g[Math.floor(b / ROWS)][b % ROWS] = 'bb_bell';
  return g;
}

/** rng() returns a number from 0 (included) to 1 (not included) */
export function play(rng: Rng): SpinResult {
  const steps: Step[] = [];
  const board = new Int8Array(CELLS);
  const coins: Coin[] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const v = draw(rng, c);
      board[idx(c, r)] = v;
      if (v === COIN) coins.push({ c, r, ...coinValue(rng) });
    }
  }
  const { wins, total: lineWin } = evaluate(board);
  let total = Math.min(MAX_WIN, lineWin);
  steps.push({ event: 'spin', grid: gridOf(board), wins, coins: coins.map((k) => ({ ...k })), stepMultiple: lineWin, runningMultiple: total });

  if (coins.length >= TRIGGER_COINS) {
    const held = new Set(coins.map((k) => idx(k.c, k.r)));
    const bells = new Set<number>();
    let left = RESPINS;
    steps.push({ event: 'bonus_trigger', grid: bonusGrid(coins, bells), wins: [], coins: coins.map((k) => ({ ...k })), respinsLeft: left, stepMultiple: 0, runningMultiple: total });
    while (left > 0 && held.size < CELLS) {
      left--;
      const landed: [number, number][] = [];
      let doubled = false;
      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
          const k = idx(c, r);
          if (held.has(k)) continue;
          const roll = rng();
          if (roll < RESPIN_COIN_CHANCE) {
            held.add(k);
            coins.push({ c, r, ...coinValue(rng) });
            landed.push([c, r]);
          } else if (roll < RESPIN_COIN_CHANCE + RESPIN_BELL_CHANCE) {
            held.add(k);
            bells.add(k);
            landed.push([c, r]);
            doubled = true;
          }
        }
      }
      if (doubled) {
        // Each bell that landed doubles every coin on the board once
        const times = landed.filter(([c, r]) => bells.has(idx(c, r))).length;
        for (const coin of coins) coin.value = round4(coin.value * 2 ** times);
      }
      if (landed.length) left = RESPINS;
      steps.push(
        clean({
          event: 'respin' as const,
          grid: bonusGrid(coins, bells),
          wins: [],
          coins: coins.map((k) => ({ ...k })),
          landed: landed.length ? landed : undefined,
          doubled: doubled || undefined,
          respinsLeft: left,
          stepMultiple: 0,
          runningMultiple: total,
        })
      );
    }
    const grand = held.size === CELLS;
    const bonusWin = round4(coinSum(coins) + (grand ? GRAND : 0));
    total = Math.min(MAX_WIN, round4(total + bonusWin));
    steps.push(
      clean({
        event: 'bonus_end' as const,
        grid: bonusGrid(coins, bells),
        wins: [],
        coins: coins.map((k) => ({ ...k })),
        grand: grand || undefined,
        stepMultiple: bonusWin,
        runningMultiple: total,
      })
    );
  }
  return { steps, totalMultiple: Math.min(MAX_WIN, Math.max(0, round4(total))) };
}
