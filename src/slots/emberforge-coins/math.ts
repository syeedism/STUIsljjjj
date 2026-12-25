// Emberforge Coins: 5x3 with 243 ways, and a Forge Respins bonus on a board that grows.
// 6 or more Molten Coins lock and start 3 respins on the 5x3 board. Anvils open one more row above (up to 6 rows,
// 30 cells), Crucibles take the value of every other coin on the board, and filling every cell doubles the bonus.
// play(rng) decides the whole spin; the Board only replays it.

import { clean, pick, round4, sum, type Rng } from '../_kit/mathKit.ts';

export const MAX_WIN = 4000;
export const COLS = 5;
export const BASE_ROWS = 3;
export const MAX_ROWS = 6;
export const TRIGGER_COINS = 6;
export const RESPINS = 3;

export const SYM_IDS = [
  'ef_hammer',
  'ef_helm',
  'ef_shield',
  'ef_bellows',
  'ef_rune_fire',
  'ef_rune_stone',
  'ef_rune_wind',
  'ef_rune_wave',
  'ef_rune_star',
  'ef_wild',
  'ef_coin',
  'ef_anvil',
  'ef_crucible',
] as const;

const LAST_PAY = 8;
const WILD = 9;
const COIN = 10;

/** Pays for one way of 3, 4 or 5 reels, as multiples of the total bet */
export const PAYS: readonly (readonly number[])[] = [
  [2, 6, 20], // hammer
  [1.6, 5, 16], // helm
  [1.2, 4, 12], // shield
  [1, 3, 10], // bellows
  [0.4, 1, 3.5], // fire rune
  [0.4, 1, 3.5], // stone rune
  [0.35, 0.9, 2.8], // wind rune
  [0.35, 0.9, 2.8], // wave rune
  [0.3, 0.7, 2.2], // star rune
];

/** Base game weights: hammer..star rune, molten wild (reels 2 to 4), molten coin */
export const WEIGHTS = [4, 5, 6, 7, 10, 10, 11, 12, 12, 1.6, 11.5] as const;

export const COIN_VALUES = [0.5, 1, 2, 3, 4, 5, 8, 10, 15, 25] as const;
export const COIN_WEIGHTS = [240, 250, 180, 120, 80, 60, 30, 20, 10, 4] as const;

/** Chances for each empty cell on each respin */
export const RESPIN_CHANCE = { coin: 0.08274, anvil: 0.0223, crucible: 0.0045 } as const;

export interface Token {
  c: number;
  /** Row on the 6-row frame, 0 at the top. The board starts on rows 3 to 5. */
  r: number;
  kind: 'coin' | 'anvil' | 'crucible';
  value: number;
}

export interface WayWin {
  symbolId: string;
  length: number;
  ways: number;
  multiple: number;
  cells: [number, number][];
}

export type StepEvent = 'spin' | 'bonus_trigger' | 'respin' | 'bonus_end';

export interface Step {
  event: StepEvent;
  /** Base spin: grid[reel][row] of 3 rows. Bonus: 6 rows, '' for an empty cell, 'locked' for a row not open yet. */
  grid: string[][];
  wins: WayWin[];
  tokens: Token[];
  /** Rows open on the bonus board (3 to 6) */
  rows?: number;
  landed?: [number, number][];
  /** Row opened by an anvil on this respin */
  opened?: number[];
  /** Crucibles that collected on this respin, with what each took */
  collected?: { c: number; r: number; took: number }[];
  respinsLeft?: number;
  /** Every cell filled: the bonus is doubled */
  fullForge?: boolean;
  stepMultiple: number;
  runningMultiple: number;
}

export interface SpinResult {
  steps: Step[];
  totalMultiple: number;
}

const WEIGHT_TOTAL = sum(WEIGHTS);
const WEIGHT_TOTAL_NO_WILD = WEIGHT_TOTAL - WEIGHTS[WILD];
const COIN_TOTAL = sum(COIN_WEIGHTS);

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

const coinValue = (rng: Rng) => COIN_VALUES[pick(rng, COIN_WEIGHTS, COIN_TOTAL)];

/** 243-ways wins on the 5x3 base board. The molten wild stands in for every paying symbol. */
export function evaluate(board: number[][]): { wins: WayWin[]; total: number } {
  const wins: WayWin[] = [];
  let total = 0;
  for (let s = 0; s <= LAST_PAY; s++) {
    let ways = 1;
    let length = 0;
    for (let c = 0; c < COLS; c++) {
      let n = 0;
      for (const v of board[c]) if (v === s || v === WILD) n++;
      if (n === 0) break;
      ways *= n;
      length++;
    }
    if (length < 3) continue;
    const multiple = round4(PAYS[s][length - 3] * ways);
    const cells: [number, number][] = [];
    for (let c = 0; c < length; c++) board[c].forEach((v, r) => (v === s || v === WILD) && cells.push([c, r]));
    wins.push({ symbolId: SYM_IDS[s], length, ways, multiple, cells });
    total = round4(total + multiple);
  }
  return { wins, total };
}

const tokenSum = (tokens: Token[]) => round4(tokens.reduce((a, t) => a + t.value, 0));
const kindId = { coin: 'ef_coin', anvil: 'ef_anvil', crucible: 'ef_crucible' } as const;

function bonusGrid(tokens: Token[], rows: number): string[][] {
  const g = Array.from({ length: COLS }, () => Array.from({ length: MAX_ROWS }, (_, r) => (r < MAX_ROWS - rows ? 'locked' : '')));
  for (const t of tokens) g[t.c][t.r] = kindId[t.kind];
  return g;
}

const copy = (tokens: Token[]) => tokens.map((t) => ({ ...t }));

/** rng() returns a number from 0 (included) to 1 (not included) */
export function play(rng: Rng): SpinResult {
  const steps: Step[] = [];
  const board: number[][] = [];
  const tokens: Token[] = [];
  for (let c = 0; c < COLS; c++) {
    const col: number[] = [];
    for (let r = 0; r < BASE_ROWS; r++) {
      const v = draw(rng, c);
      col.push(v);
      if (v === COIN) tokens.push({ c, r: r + MAX_ROWS - BASE_ROWS, kind: 'coin', value: coinValue(rng) });
    }
    board.push(col);
  }
  const { wins, total: wayWin } = evaluate(board);
  let total = Math.min(MAX_WIN, wayWin);
  steps.push({
    event: 'spin',
    grid: board.map((col) => col.map((v) => SYM_IDS[v])),
    wins,
    tokens: copy(tokens),
    stepMultiple: wayWin,
    runningMultiple: total,
  });

  if (tokens.length >= TRIGGER_COINS) {
    let rows = BASE_ROWS;
    let left = RESPINS;
    const held = new Set(tokens.map((t) => t.c * MAX_ROWS + t.r));
    steps.push({ event: 'bonus_trigger', grid: bonusGrid(tokens, rows), wins: [], tokens: copy(tokens), rows, respinsLeft: left, stepMultiple: 0, runningMultiple: total });
    while (left > 0 && held.size < COLS * rows) {
      left--;
      const landed: [number, number][] = [];
      const fresh: Token[] = [];
      for (let c = 0; c < COLS; c++) {
        for (let r = MAX_ROWS - rows; r < MAX_ROWS; r++) {
          if (held.has(c * MAX_ROWS + r)) continue;
          const roll = rng();
          let kind: Token['kind'] | null = null;
          if (roll < RESPIN_CHANCE.coin) kind = 'coin';
          else if (roll < RESPIN_CHANCE.coin + RESPIN_CHANCE.anvil) kind = rows < MAX_ROWS ? 'anvil' : 'coin';
          else if (roll < RESPIN_CHANCE.coin + RESPIN_CHANCE.anvil + RESPIN_CHANCE.crucible) kind = 'crucible';
          if (!kind) continue;
          held.add(c * MAX_ROWS + r);
          const t: Token = { c, r, kind, value: kind === 'crucible' ? 0 : coinValue(rng) };
          fresh.push(t);
          landed.push([c, r]);
        }
      }
      tokens.push(...fresh);
      // Anvils open one row each, from the bottom up
      const opened: number[] = [];
      for (const t of fresh) {
        if (t.kind === 'anvil' && rows < MAX_ROWS) {
          rows++;
          opened.push(MAX_ROWS - rows);
        }
      }
      // Each crucible, in landing order, takes the value of every other token on the board
      const collected: { c: number; r: number; took: number }[] = [];
      for (const t of fresh) {
        if (t.kind !== 'crucible') continue;
        const took = round4(tokenSum(tokens) - t.value);
        t.value = round4(t.value + took);
        collected.push({ c: t.c, r: t.r, took });
      }
      if (landed.length || opened.length) left = RESPINS;
      steps.push(
        clean({
          event: 'respin' as const,
          grid: bonusGrid(tokens, rows),
          wins: [],
          tokens: copy(tokens),
          rows,
          landed: landed.length ? landed : undefined,
          opened: opened.length ? opened : undefined,
          collected: collected.length ? collected : undefined,
          respinsLeft: left,
          stepMultiple: 0,
          runningMultiple: total,
        })
      );
    }
    const fullForge = held.size === COLS * MAX_ROWS;
    const bonusWin = round4(tokenSum(tokens) * (fullForge ? 2 : 1));
    total = Math.min(MAX_WIN, round4(total + bonusWin));
    steps.push(
      clean({
        event: 'bonus_end' as const,
        grid: bonusGrid(tokens, rows),
        wins: [],
        tokens: copy(tokens),
        rows,
        fullForge: fullForge || undefined,
        stepMultiple: bonusWin,
        runningMultiple: total,
      })
    );
  }
  return { steps, totalMultiple: Math.min(MAX_WIN, Math.max(0, round4(total))) };
}
