import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, evaluate, MAX_WIN, COLS, MIN_ROWS, MAX_ROWS, SYM_IDS, waysOf } from './math.ts';
import { seeded, simulate } from '../_kit/mathKit.ts';

const code = (id: string) => SYM_IDS.indexOf(id as (typeof SYM_IDS)[number]);

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(7)), play(seeded(7)));
});

test('result is plain JSON; reels are 2 to 7 rows and ways are their product', () => {
  const rng = seeded(99);
  for (let i = 0; i < 3000; i++) {
    const res = play(rng);
    assert.deepEqual(JSON.parse(JSON.stringify(res)), res);
    for (const step of res.steps) {
      assert.equal(step.grid.length, COLS);
      step.grid.forEach((col, c) => {
        assert.equal(col.length, step.heights[c]);
        assert.ok(col.length >= MIN_ROWS && col.length <= MAX_ROWS);
      });
      assert.equal(step.ways, waysOf(step.heights));
      assert.equal(step.grid[0].includes('rr_pearl'), false, 'reel 1 never shows a pearl');
    }
    assert.ok(res.totalMultiple >= 0 && res.totalMultiple <= MAX_WIN);
  }
});

test('ways pay the product of matches per reel, with pearls wild from reel 2', () => {
  const k = code('rr_kelp');
  const t = code('rr_turtle');
  const p = code('rr_pearl');
  const board = [
    [t, k, k],
    [t, p, k, k],
    [t, t],
    [k, k, k],
    [k, k],
    [k, k],
  ];
  const turtle = evaluate(board, 1).wins.find((w) => w.symbolId === 'rr_turtle')!;
  assert.equal(turtle.length, 3);
  assert.equal(turtle.ways, 1 * 2 * 2);
  assert.equal(turtle.multiple, 0.4 * 4);
  assert.equal(evaluate(board, 3).wins.find((w) => w.symbolId === 'rr_turtle')!.multiple, 4.8);
});

test('tumbles keep each reel height and only refill burst cells', () => {
  const rng = seeded(4242);
  let saw = 0;
  for (let i = 0; i < 5000; i++) {
    const res = play(rng);
    for (let s = 1; s < res.steps.length; s++) {
      const step = res.steps[s];
      if (step.event !== 'tumble') continue;
      const prev = res.steps[s - 1];
      saw++;
      assert.deepEqual(step.heights, prev.heights);
      prev.grid.forEach((col, c) => {
        const gone = new Set((prev.burst ?? []).filter(([bc]) => bc === c).map(([, r]) => r));
        const kept = col.filter((_, r) => !gone.has(r));
        assert.deepEqual(step.grid[c].slice(gone.size), kept, 'survivors fall to the bottom in order');
      });
    }
  }
  assert.ok(saw > 100);
});

test('free spins run inside play() and the multiplier climbs by 1 per tumble', () => {
  const rng = seeded(2026);
  let saw = false;
  for (let i = 0; i < 30000 && !saw; i++) {
    const res = play(rng);
    const fs = res.steps.filter((s) => s.freeSpin !== null);
    if (!fs.length) continue;
    saw = true;
    for (let k = 1; k < fs.length; k++) {
      assert.ok(fs[k].mult >= fs[k - 1].mult);
      if (fs[k].event === 'tumble') assert.equal(fs[k].mult, fs[k - 1].mult + 1);
    }
  }
  assert.ok(saw, 'free spins triggered');
});

test('RTP and max win', () => {
  const spins = Number(process.env.SPINS || 20_000_000);
  const stats = simulate(play, (r) => r.steps.some((s: { event: string }) => s.event === 'fs_trigger'), spins, 12345, MAX_WIN);
  console.log(stats);
  assert.ok(stats.rtp > 0.955 && stats.rtp < 0.97, `RTP is ${(stats.rtp * 100).toFixed(2)}%`);
});
