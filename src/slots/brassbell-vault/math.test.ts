import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, evaluate, MAX_WIN, COLS, ROWS, SYM_IDS, LINES, GRAND, TRIGGER_COINS, RESPINS } from './math.ts';
import { seeded, simulate } from '../_kit/mathKit.ts';

const code = (id: string) => SYM_IDS.indexOf(id as (typeof SYM_IDS)[number]);

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(7)), play(seeded(7)));
});

test('20 distinct lines, each one row per reel', () => {
  assert.equal(LINES.length, 20);
  assert.equal(new Set(LINES.map((l) => l.join())).size, 20);
  for (const l of LINES) assert.ok(l.length === COLS && l.every((r) => r >= 0 && r < ROWS));
});

test('a line pays from reel 1 with the wild standing in, and a coin breaks it', () => {
  const board = new Int8Array(COLS * ROWS).fill(code('bb_ten'));
  const set = (c: number, r: number, id: string) => (board[c * ROWS + r] = code(id));
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) set(c, r, (c + r) % 2 ? 'bb_j' : 'bb_q');
  set(0, 1, 'bb_watch');
  set(1, 1, 'bb_wild');
  set(2, 1, 'bb_watch');
  set(3, 1, 'bb_watch');
  set(4, 1, 'bb_coin');
  const win = evaluate(board).wins.find((w) => w.line === 0)!;
  assert.equal(win.symbolId, 'bb_watch');
  assert.equal(win.length, 4);
  assert.equal(win.multiple, 20);
});

test('hold and win: needs 6 coins, coins never move, respins reset to 3 on a new coin, bells double', () => {
  const rng = seeded(4242);
  let bonuses = 0;
  let bells = 0;
  for (let i = 0; i < 40000 && bonuses < 300; i++) {
    const res = play(rng);
    assert.deepEqual(JSON.parse(JSON.stringify(res)), res);
    assert.ok(res.totalMultiple >= 0 && res.totalMultiple <= MAX_WIN);
    const trig = res.steps.find((s) => s.event === 'bonus_trigger');
    if (!trig) continue;
    bonuses++;
    assert.ok(trig.coins.length >= TRIGGER_COINS);
    let prev = trig;
    for (const s of res.steps.filter((x) => x.event === 'respin')) {
      for (const k of prev.coins) assert.ok(s.coins.some((n) => n.c === k.c && n.r === k.r), 'locked coins stay');
      if (s.landed) assert.equal(s.respinsLeft, RESPINS);
      if (s.doubled) {
        bells++;
        const old = prev.coins[0];
        const now = s.coins.find((n) => n.c === old.c && n.r === old.r)!;
        assert.ok(now.value >= old.value * 2);
      }
      prev = s;
    }
    const end = res.steps.at(-1)!;
    assert.equal(end.event, 'bonus_end');
    const sum = end.coins.reduce((a, k) => a + k.value, 0) + (end.grand ? GRAND : 0);
    assert.ok(Math.abs(end.stepMultiple - sum) < 1e-6);
  }
  assert.ok(bonuses >= 100 && bells > 0);
});

test('RTP and max win', () => {
  const spins = Number(process.env.SPINS || 20_000_000);
  const stats = simulate(play, (r) => r.steps.some((s: { event: string }) => s.event === 'bonus_trigger'), spins, 12345, MAX_WIN);
  console.log(stats);
  assert.ok(stats.rtp > 0.955 && stats.rtp < 0.97, `RTP is ${(stats.rtp * 100).toFixed(2)}%`);
});
