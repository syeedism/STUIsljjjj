import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, evaluate, MAX_WIN, COLS, BASE_ROWS, MAX_ROWS, SYM_IDS, TRIGGER_COINS, RESPINS } from './math.ts';
import { seeded, simulate } from '../_kit/mathKit.ts';

const code = (id: string) => SYM_IDS.indexOf(id as (typeof SYM_IDS)[number]);

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(7)), play(seeded(7)));
});

test('243 ways: matches per reel multiply and the molten wild stands in', () => {
  const s = code('ef_rune_star');
  const h = code('ef_hammer');
  const w = code('ef_wild');
  const board = [[h, s, s], [w, h, s], [h, s, s], [s, s, s], [s, s, s]];
  const hammer = evaluate(board).wins.find((x) => x.symbolId === 'ef_hammer')!;
  assert.equal(hammer.length, 3);
  assert.equal(hammer.ways, 2);
  assert.equal(hammer.multiple, 4);
});

test('forge respins: 6 coins start, rows open bottom up, tokens never move, crucibles collect', () => {
  const rng = seeded(4242);
  let bonuses = 0;
  let opened = 0;
  let collected = 0;
  for (let i = 0; i < 40000 && bonuses < 300; i++) {
    const res = play(rng);
    assert.deepEqual(JSON.parse(JSON.stringify(res)), res);
    assert.ok(res.totalMultiple >= 0 && res.totalMultiple <= MAX_WIN);
    const trig = res.steps.find((s) => s.event === 'bonus_trigger');
    if (!trig) continue;
    bonuses++;
    assert.ok(trig.tokens.length >= TRIGGER_COINS);
    assert.equal(trig.rows, BASE_ROWS);
    let prev = trig;
    for (const s of res.steps.filter((x) => x.event === 'respin')) {
      assert.ok(s.rows! >= prev.rows! && s.rows! <= MAX_ROWS);
      for (const t of s.tokens) assert.ok(t.r >= MAX_ROWS - s.rows!, 'tokens sit in open rows');
      for (const t of prev.tokens) assert.ok(s.tokens.some((n) => n.c === t.c && n.r === t.r), 'tokens stay');
      if (s.landed || s.opened) assert.equal(s.respinsLeft, RESPINS);
      if (s.opened) opened += s.opened.length;
      for (const col of s.collected ?? []) {
        collected++;
        const cru = s.tokens.find((t) => t.c === col.c && t.r === col.r)!;
        assert.equal(cru.kind, 'crucible');
        assert.ok(cru.value >= col.took - 1e-9);
      }
      assert.equal(s.grid.length, COLS);
      prev = s;
    }
    const end = res.steps.at(-1)!;
    const sum = end.tokens.reduce((a, t) => a + t.value, 0) * (end.fullForge ? 2 : 1);
    assert.ok(Math.abs(end.stepMultiple - sum) < 1e-6);
  }
  assert.ok(bonuses >= 100 && opened > 0 && collected > 0);
});

test('RTP and max win', () => {
  const spins = Number(process.env.SPINS || 20_000_000);
  const stats = simulate(play, (r) => r.steps.some((s: { event: string }) => s.event === 'bonus_trigger'), spins, 12345, MAX_WIN);
  console.log(stats);
  assert.ok(stats.rtp > 0.955 && stats.rtp < 0.97, `RTP is ${(stats.rtp * 100).toFixed(2)}%`);
});
