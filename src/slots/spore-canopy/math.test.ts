import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, MAX_WIN } from './math.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('same random numbers give the same result', () => {
  assert.deepEqual(play(seeded(7)), play(seeded(7)));
});

test('result is plain JSON with valid 5x5 grids and bounded free spins', () => {
  const rng = seeded(99);
  for (let i = 0; i < 500; i++) {
    const res = play(rng);
    const roundTrip = JSON.parse(JSON.stringify(res));
    assert.deepEqual(roundTrip, res);
    assert.ok(res.steps.length >= 1);
    for (const step of res.steps) {
      assert.equal(step.grid.length, 5);
      for (const col of step.grid) {
        assert.equal(col.length, 5);
      }
      assert.ok(step.multiplier >= 1);
      if (step.freeSpin !== null) {
        assert.ok(step.freeSpin >= 1 && step.freeSpin <= 40);
      }
    }
  }
});

test('spore infection chain turns touching primates into Wild Troupe and reverts winning ones to Glow Caps', () => {
  const rng = seeded(4242);
  let sawInfect = false;
  let sawRevert = false;
  for (let i = 0; i < 5000; i++) {
    const res = play(rng);
    for (const s of res.steps) {
      if (s.infectionLinks && s.infectionLinks.length > 0) sawInfect = true;
      if (s.revertedCells && s.revertedCells.length > 0) sawRevert = true;
    }
    if (sawInfect && sawRevert) break;
  }
  assert.ok(sawInfect, 'Expected at least one spore chain infection');
  assert.ok(sawRevert, 'Expected at least one winning Wild Troupe reverting to Glow Cap');
});

test('free spins execute inside play() with non-resetting multiplier', () => {
  const rng = seeded(2026);
  let sawFs = false;
  for (let i = 0; i < 10000; i++) {
    const res = play(rng);
    const fsSteps = res.steps.filter((s) => s.freeSpin !== null);
    if (fsSteps.length > 0) {
      sawFs = true;
      for (let k = 1; k < fsSteps.length; k++) {
        assert.ok(
          fsSteps[k].multiplier >= fsSteps[k - 1].multiplier,
          'Free spin multiplier must never decrease'
        );
      }
      break;
    }
  }
  assert.ok(sawFs, 'Expected free spins to trigger within 10000 spins');
});

test('RTP and max win', () => {
  const rng = seeded(12345);
  const spins = Number(process.env.SPINS || 2_000_000);
  let total = 0, squares = 0, hits = 0, best = 0;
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
