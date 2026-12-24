import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_STICKY_WILDS,
  COLS,
  FS_STICKY_WILDS,
  MAX_FREE_SPINS,
  MAX_WIN,
  ROWS,
  WHEEL_MULTIPLIERS,
  WILD_SYMBOL,
  play,
} from './math.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(181)), play(seeded(181)));
});

test('result is plain JSON with valid 6x5 grids, sticky wilds, and bounded free spins', () => {
  const rng = seeded(2027);
  for (let i = 0; i < 600; i++) {
    const res = play(rng);
    const roundTrip = JSON.parse(JSON.stringify(res));
    assert.deepEqual(roundTrip, res);
    assert.ok(res.steps.length >= 1);

    let sum = 0;
    for (const step of res.steps) {
      assert.equal(step.grid.length, COLS);
      for (const col of step.grid) {
        assert.equal(col.length, ROWS);
      }
      assert.ok(step.multiplier >= 1 && step.multiplier <= 100);
      assert.ok(step.wheelIndex >= 0 && step.wheelIndex < WHEEL_MULTIPLIERS.length);
      sum = Math.round((sum + step.stepMultiple) * 10000) / 10000;

      // Sticky wilds must always remain at their anchor coordinates
      const expectedAnchors =
        step.freeSpin !== null && step.event !== 'fs_trigger'
          ? FS_STICKY_WILDS
          : BASE_STICKY_WILDS;
      for (const [c, r] of expectedAnchors) {
        assert.equal(step.grid[c][r], WILD_SYMBOL);
      }

      if (step.freeSpin !== null) {
        assert.ok(step.freeSpin >= 1 && step.freeSpin <= MAX_FREE_SPINS);
      }
    }
    assert.equal(sum, res.totalMultiple);
  }
});

test('base game 3-cascade surge applies 5x multiplier', () => {
  const rng = seeded(777);
  let sawSurge = false;
  for (let i = 0; i < 5000; i++) {
    const res = play(rng);
    const surgeStep = res.steps.find((s) => s.event === 'surge');
    if (surgeStep) {
      sawSurge = true;
      assert.equal(surgeStep.multiplier, 5);
      assert.equal(surgeStep.chargeOrbs, 3);
      assert.ok(surgeStep.stepMultiple > 0);
      break;
    }
  }
  assert.ok(sawSurge, 'Expected at least one 5x base surge within 5000 spins');
});

test('free spins execute inside play() with non-decreasing multiplier wheel', () => {
  const rng = seeded(9001);
  let sawFs = false;
  let sawWheelAdvance = false;
  for (let i = 0; i < 15000; i++) {
    const res = play(rng);
    const fsSteps = res.steps.filter((s) => s.freeSpin !== null);
    if (fsSteps.length > 0) {
      sawFs = true;
      for (let k = 1; k < fsSteps.length; k++) {
        assert.ok(
          fsSteps[k].wheelIndex >= fsSteps[k - 1].wheelIndex,
          'Free spin wheel index must never decrease'
        );
        assert.ok(
          fsSteps[k].multiplier >= fsSteps[k - 1].multiplier,
          'Free spin multiplier must never decrease'
        );
      }
      if (fsSteps.some((s) => s.event === 'wheel')) {
        sawWheelAdvance = true;
        break;
      }
    }
  }
  assert.ok(sawFs, 'Expected free spins to trigger within 15000 spins');
  assert.ok(sawWheelAdvance, 'Expected multiplier wheel to advance during free spins');
});

test('RTP and max win', () => {
  const rng = seeded(12345);
  const spins = Number(process.env.SPINS || 2_000_000);
  let total = 0;
  let squares = 0;
  let hits = 0;
  let best = 0;
  for (let i = 0; i < spins; i++) {
    const win = play(rng).totalMultiple;
    assert.ok(Number.isFinite(win) && win >= 0 && win <= MAX_WIN);
    total += win;
    squares += win * win;
    if (win > 0) hits++;
    best = Math.max(best, win);
  }
  const rtp = total / spins;
  const error = Math.sqrt((squares / spins - rtp * rtp) / spins);
  console.log({ rtp, error, hitRate: hits / spins, best });
  assert.ok(rtp > 0.955 && rtp < 0.965, `RTP is ${(rtp * 100).toFixed(2)}%`);
});
