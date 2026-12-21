import assert from 'node:assert/strict';
import test from 'node:test';
import {
  KENO_BOARD_SIZES,
  KENO_DRAW_COUNT,
  generateAutoPicks,
  getKenoMultiplierTable,
  playKenoRound,
} from './kenoEngine';

/** Deterministic seeded LCG helper for reproducible tests */
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('All 6 Keno board sizes draw 10 unique valid standard balls', () => {
  const rng = makeRng(42);
  for (const boardSize of KENO_BOARD_SIZES) {
    const picks = generateAutoPicks(boardSize, 6, rng);
    assert.equal(picks.length, 6);
    const out = playKenoRound({ boardSize, picks, bet: 2, mode: 'standard', rng });
    assert.equal(out.standardBalls.length, KENO_DRAW_COUNT);
    assert.equal(new Set(out.standardBalls).size, KENO_DRAW_COUNT);
    assert.equal(out.goldenBall, null);
    for (const b of out.standardBalls) {
      assert.ok(b >= 1 && b <= boardSize, `ball ${b} out of range for ${boardSize}`);
    }
  }
});

test('Bonus Mode draws 1 unique Golden Ball after 10 standard balls and voids wins when Golden Ball misses', () => {
  let sawVoided = false;
  let sawGoldenWin = false;
  const rng = makeRng(1337);

  for (let i = 0; i < 80; i++) {
    const picks = generateAutoPicks(40, 8, rng);
    const out = playKenoRound({ boardSize: 40, picks, bet: 5, mode: 'bonus', rng });
    assert.equal(out.standardBalls.length, 10);
    assert.ok(out.goldenBall !== null && out.goldenBall >= 1 && out.goldenBall <= 40);
    assert.equal(new Set([...out.standardBalls, out.goldenBall]).size, 11);

    if (!picks.includes(out.goldenBall)) {
      assert.equal(out.goldenHit, false);
      assert.equal(out.multiplier, 0, 'Must pay 0 when Golden Ball is not chosen');
      assert.equal(out.payout, 0, 'Must pay $0 when Golden Ball is not chosen');
      if (out.standardMatches.length > 0) {
        assert.equal(out.voidedByGoldenMiss, true);
        sawVoided = true;
      }
    } else {
      assert.equal(out.goldenHit, true);
      assert.ok(out.multiplier > 0, 'Must pay > 0 when Golden Ball is chosen');
      assert.ok(out.payout > 0);
      sawGoldenWin = true;
    }
  }

  assert.ok(sawVoided, 'Expected at least one round where standard matched but Golden Ball missed');
  assert.ok(sawGoldenWin, 'Expected at least one round where Golden Ball hit and paid');
});

test('Bonus Mode offers higher multipliers with fewer matches than Standard Mode', () => {
  for (const boardSize of KENO_BOARD_SIZES) {
    const std = getKenoMultiplierTable(boardSize, 8, 'standard');
    const bonus = getKenoMultiplierTable(boardSize, 8, 'bonus');

    // Bonus pays even at 1 match (hitting the Golden Ball!)
    const std1 = std.find((t) => t.matches === 1)?.multiplier ?? 0;
    const bonus1 = bonus.find((t) => t.matches === 1)?.multiplier ?? 0;
    assert.equal(std1, 0, `Standard 8-pick on ${boardSize} should not pay at 1 match`);
    assert.ok(bonus1 > 0, `Bonus 8-pick on ${boardSize} must pay at 1 match`);

    // Every paying match tier in Bonus strictly beats Standard
    for (let m = 1; m <= 8; m++) {
      const s = std.find((t) => t.matches === m)?.multiplier ?? 0;
      const b = bonus.find((t) => t.matches === m)?.multiplier ?? 0;
      assert.ok(b > s, `Bonus (${b}x) must exceed Standard (${s}x) for board=${boardSize}, m=${m}`);
    }
  }
});
