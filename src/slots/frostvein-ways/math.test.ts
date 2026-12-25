import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, evaluate, MAX_WIN, COLS, MIN_ROWS, MAX_ROWS, SYM_IDS } from './math.ts';
import { seeded, simulate } from '../_kit/mathKit.ts';

const code = (id: string) => SYM_IDS.indexOf(id as (typeof SYM_IDS)[number]);

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(7)), play(seeded(7)));
});

test('result is plain JSON; reels are 2 to 7 rows; wilds only on reels 2 to 5 with x2, x3 or x5', () => {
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
      for (const w of step.wilds) {
        assert.equal(step.grid[w.c][w.r], 'fv_wild');
        assert.ok(w.c >= 1 && w.c <= 4);
        assert.ok([2, 3, 5].includes(w.mult));
      }
    }
    assert.ok(res.totalMultiple >= 0 && res.totalMultiple <= MAX_WIN);
  }
});

test('a way through several wilds multiplies them together', () => {
  const o = code('fv_owl');
  const m = code('fv_moon');
  const w = code('fv_wild');
  const board = [[o, m], [w, m], [w, m], [m, m], [m, m], [m, m]];
  const mults = [[0, 0], [3, 0], [5, 0], [0, 0], [0, 0], [0, 0]];
  const owl = evaluate(board, mults).wins.find((x) => x.symbolId === 'fv_owl')!;
  assert.equal(owl.length, 3);
  assert.equal(owl.ways, 1);
  assert.equal(owl.wildFactor, 15);
  assert.equal(owl.multiple, 0.5 * 15);
});

test('free spins run inside play() and reels never shrink during the round', () => {
  const rng = seeded(2026);
  let saw = 0;
  for (let i = 0; i < 40000 && saw < 5; i++) {
    const res = play(rng);
    const fs = res.steps.filter((s) => s.event === 'fs_spin');
    if (!fs.length) continue;
    saw++;
    const trigger = res.steps.find((s) => s.event === 'fs_trigger')!;
    let prev = trigger.heights;
    for (const s of fs) {
      s.heights.forEach((h, c) => assert.ok(h >= prev[c], 'reel heights only grow'));
      for (const c of s.grew ?? []) assert.ok(s.heights[c] > prev[c]);
      prev = s.heights;
    }
  }
  assert.ok(saw >= 5, 'free spins triggered');
});

test('RTP and max win', () => {
  const spins = Number(process.env.SPINS || 20_000_000);
  const stats = simulate(play, (r) => r.steps.some((s: { event: string }) => s.event === 'fs_trigger'), spins, 12345, MAX_WIN);
  console.log(stats);
  assert.ok(stats.rtp > 0.955 && stats.rtp < 0.97, `RTP is ${(stats.rtp * 100).toFixed(2)}%`);
});
