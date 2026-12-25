import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, evaluate, MAX_WIN, COLS, ROWS, SYM_IDS } from './math.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const code = (id: string) => SYM_IDS.indexOf(id as (typeof SYM_IDS)[number]);

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(7)), play(seeded(7)));
});

test('result is plain JSON with valid 5x4 grids and bounded free spins', () => {
  const rng = seeded(99);
  for (let i = 0; i < 2000; i++) {
    const res = play(rng);
    assert.deepEqual(JSON.parse(JSON.stringify(res)), res);
    for (const step of res.steps) {
      assert.equal(step.grid.length, COLS);
      for (const col of step.grid) assert.equal(col.length, ROWS);
      assert.equal(step.grid[0].includes('dl_lantern'), false, 'reel 1 never shows a lantern');
      for (const l of step.lanterns) {
        assert.equal(step.grid[l.c][l.r], 'dl_lantern');
        assert.ok(l.mult >= 1 && l.mult <= 5);
      }
      assert.ok(step.drift >= 1 && step.drift <= 10);
      if (step.freeSpin !== null) assert.ok(step.freeSpin >= 1 && step.freeSpin <= 40);
    }
    assert.ok(res.totalMultiple >= 0 && res.totalMultiple <= MAX_WIN);
  }
});

test('a way through lanterns pays the sum of their multipliers', () => {
  const board = new Int8Array(COLS * ROWS).fill(code('dl_leaf'));
  const mult = new Int8Array(COLS * ROWS);
  // Kites on reels 1 and 3, one x2 lantern on reel 2, nothing for kites on reels 4 and 5
  const set = (c: number, r: number, id: string, m = 0) => {
    board[c * ROWS + r] = code(id);
    mult[c * ROWS + r] = m;
  };
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) set(c, r, c % 2 ? 'dl_star' : 'dl_moon');
  set(0, 0, 'dl_kite');
  set(1, 1, 'dl_lantern', 2);
  set(2, 2, 'dl_kite');
  const kite = evaluate(board, mult, 1).wins.find((w) => w.symbolId === 'dl_kite');
  assert.ok(kite);
  assert.equal(kite.length, 3);
  assert.equal(kite.ways, 1);
  assert.equal(kite.multiple, 0.4);
  // The drift multiplier scales everything
  assert.equal(evaluate(board, mult, 3).wins.find((w) => w.symbolId === 'dl_kite')!.multiple, 1.2);
});

test('lanterns rise one row per respin, grow, and float off the top', () => {
  const rng = seeded(4242);
  let sawRise = false;
  let sawFloat = false;
  for (let i = 0; i < 20000 && !(sawRise && sawFloat); i++) {
    const res = play(rng);
    for (let k = 1; k < res.steps.length; k++) {
      const prev = res.steps[k - 1];
      const step = res.steps[k];
      if (step.event !== 'rise') continue;
      sawRise = true;
      if (step.floated) sawFloat = true;
      for (const l of prev.lanterns) {
        if (l.r === 0) {
          assert.ok(step.floated?.some(([c, r]) => c === l.c && r === 0));
          continue;
        }
        const moved = step.lanterns.find((m) => m.c === l.c && m.r === l.r - 1);
        assert.ok(moved, 'lantern moved up one row');
        assert.equal(moved.mult, Math.min(5, l.mult + 1));
      }
    }
  }
  assert.ok(sawRise && sawFloat);
});

test('free spins run inside play() and the drift multiplier never drops', () => {
  const rng = seeded(2026);
  let saw = false;
  for (let i = 0; i < 20000 && !saw; i++) {
    const res = play(rng);
    const fs = res.steps.filter((s) => s.freeSpin !== null);
    if (!fs.length) continue;
    saw = true;
    assert.ok(res.steps.some((s) => s.event === 'fs_trigger'));
    for (let k = 1; k < fs.length; k++) assert.ok(fs[k].drift >= fs[k - 1].drift);
  }
  assert.ok(saw, 'free spins triggered within 20000 spins');
});

test('RTP and max win', () => {
  const rng = seeded(12345);
  const spins = Number(process.env.SPINS || 16_000_000);
  let total = 0, squares = 0, hits = 0, best = 0, bonus = 0;
  for (let i = 0; i < spins; i++) {
    const res = play(rng);
    const win = res.totalMultiple;
    assert.ok(Number.isFinite(win) && win >= 0 && win <= MAX_WIN);
    total += win;
    squares += win * win;
    if (win > 0) hits++;
    if (res.steps.some((s) => s.event === 'fs_trigger')) bonus++;
    best = Math.max(best, win);
  }
  const rtp = total / spins;
  const error = Math.sqrt((squares / spins - rtp * rtp) / spins);
  console.log({ spins, rtp, error, hitRate: hits / spins, freeSpinsEvery: spins / bonus, best });
  assert.ok(rtp > 0.955 && rtp < 0.965, `RTP is ${(rtp * 100).toFixed(2)}%`);
});
