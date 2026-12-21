import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeProvablyFairDice,
  sha256Hex,
  verifyProvablyFairRoll,
} from '../lib/provablyFair';
import {
  SNAKES_BOARDS,
  applySnakesRoll,
  getTileMultiplier,
  tileToGridCoord,
} from './snakesEngine';

test('Provably fair HMAC-SHA256 dice rolls are deterministic and verifiable', async () => {
  const serverSeed = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const clientSeed = 'hourdrop-player-01';
  const hash = await sha256Hex(serverSeed);

  const roll0a = await computeProvablyFairDice(serverSeed, clientSeed, 0, hash);
  const roll0b = await computeProvablyFairDice(serverSeed, clientSeed, 0, hash);
  assert.equal(roll0a.diceValue, roll0b.diceValue);
  assert.equal(roll0a.hmacHex, roll0b.hmacHex);
  assert.ok(roll0a.diceValue >= 1 && roll0a.diceValue <= 6);

  const verification = await verifyProvablyFairRoll({
    serverSeed,
    expectedServerSeedHash: hash,
    clientSeed,
    nonce: 0,
    expectedDice: roll0a.diceValue,
  });
  assert.equal(verification.hashValid, true);
  assert.equal(verification.diceValid, true);

  const tampered = await verifyProvablyFairRoll({
    serverSeed: 'deadbeef',
    expectedServerSeedHash: hash,
    clientSeed,
    nonce: 0,
    expectedDice: roll0a.diceValue,
  });
  assert.equal(tampered.hashValid, false);
});

test('Snakes & Ladders boustrophedon coords map 1..100 accurately', () => {
  assert.deepEqual(tileToGridCoord(1), { row: 9, col: 0 });
  assert.deepEqual(tileToGridCoord(10), { row: 9, col: 9 });
  assert.deepEqual(tileToGridCoord(11), { row: 8, col: 9 });
  assert.deepEqual(tileToGridCoord(20), { row: 8, col: 0 });
  assert.deepEqual(tileToGridCoord(100), { row: 0, col: 0 });
});

test('Snakes climb ladders, consume shields on snake bites, bust at 0 shields, and win at 100', () => {
  // Classic ladder 4 -> 25
  const ladder = applySnakesRoll({ mode: 'classic', currentTile: 1, diceValue: 3, shields: 3 });
  assert.equal(ladder.event, 'ladder');
  assert.equal(ladder.finalTile, SNAKES_BOARDS.classic.ladders[4]);
  assert.ok(ladder.multiplierAfter > getTileMultiplier(4, 'classic'));

  // Classic snake 27 -> 5 with 2 shields -> 1 shield left
  const snake = applySnakesRoll({ mode: 'classic', currentTile: 24, diceValue: 3, shields: 2 });
  assert.equal(snake.event, 'snake');
  assert.equal(snake.finalTile, 5);
  assert.equal(snake.shieldsAfter, 1);

  // Classic snake with 1 shield -> bust
  const bust = applySnakesRoll({ mode: 'classic', currentTile: 24, diceValue: 3, shields: 1 });
  assert.equal(bust.event, 'bust');
  assert.equal(bust.shieldsAfter, 0);
  assert.equal(bust.multiplierAfter, 0);

  // Reaching exactly 100 -> victory with max multiplier
  const win = applySnakesRoll({ mode: 'inferno', currentTile: 96, diceValue: 4, shields: 2 });
  assert.equal(win.event, 'victory');
  assert.equal(win.finalTile, 100);
  assert.equal(win.multiplierAfter, SNAKES_BOARDS.inferno.maxMultiplier);
});
