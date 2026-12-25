import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, evaluate, MAX_WIN, COLS, ROWS, SYM_IDS, NOVA_VALUES } from './math.ts';
import { seeded, simulate } from '../_kit/mathKit.ts';

const code = (id: string) => SYM_IDS.indexOf(id as (typeof SYM_IDS)[number]);

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(7)), play(seeded(7)));
});

test('8 or more anywhere pays, by count tier', () => {
  const board = new Int8Array(COLS * ROWS);
  const fill = ['sf_shard_violet', 'sf_shard_blue', 'sf_shard_green', 'sf_shard_gold', 'sf_shard_rose', 'sf_moon'].map(code);
  for (let k = 0; k < board.length; k++) board[k] = fill[k % fill.length];
  for (let k = 0; k < 10; k++) board[k * 3] = code('sf_sun');
  const counts = new Map<number, number>();
  for (const v of board) counts.set(v, (counts.get(v) ?? 0) + 1);
  const sun = evaluate(board).wins.find((w) => w.symbolId === 'sf_sun')!;
  assert.equal(sun.count, counts.get(code('sf_sun')));
  assert.equal(sun.multiple, sun.count >= 12 ? 80 : sun.count >= 10 ? 40 : 15);
});

test('tumbles only refill burst cells; novas stay put and multiply a winning spin', () => {
  const rng = seeded(4242);
  let novaSteps = 0;
  for (let i = 0; i < 20000; i++) {
    const res = play(rng);
    assert.deepEqual(JSON.parse(JSON.stringify(res)), res);
    assert.ok(res.totalMultiple >= 0 && res.totalMultiple <= MAX_WIN);
    for (let s = 1; s < res.steps.length; s++) {
      const step = res.steps[s];
      const prev = res.steps[s - 1];
      if (step.event === 'tumble') {
        prev.grid.forEach((col, c) => {
          const gone = new Set((prev.burst ?? []).filter(([bc]) => bc === c).map(([, r]) => r));
          assert.deepEqual(step.grid[c].slice(gone.size), col.filter((_, r) => !gone.has(r)));
        });
      }
      if (step.event === 'nova') {
        novaSteps++;
        assert.ok(step.baseWin! > 0 && step.novaSum! >= 2);
        for (const n of step.novas) assert.ok((NOVA_VALUES as readonly number[]).includes(n.value));
        assert.equal(step.novaSum, step.novas.reduce((a, n) => a + n.value, 0));
      }
    }
  }
  assert.ok(novaSteps > 50);
});

test('free spins total multiplier only grows', () => {
  const rng = seeded(2026);
  let saw = 0;
  for (let i = 0; i < 40000 && saw < 5; i++) {
    const res = play(rng);
    if (!res.steps.some((s) => s.event === 'fs_trigger')) continue;
    saw++;
    let m = 0;
    for (const s of res.steps.filter((x) => x.freeSpin !== null)) {
      assert.ok((s.totalMult ?? m) >= m);
      m = s.totalMult ?? m;
    }
  }
  assert.ok(saw >= 5);
});

test('RTP and max win', () => {
  const spins = Number(process.env.SPINS || 20_000_000);
  const stats = simulate(play, (r) => r.steps.some((s: { event: string }) => s.event === 'fs_trigger'), spins, 12345, MAX_WIN);
  console.log(stats);
  assert.ok(stats.rtp > 0.955 && stats.rtp < 0.97, `RTP is ${(stats.rtp * 100).toFixed(2)}%`);
});
