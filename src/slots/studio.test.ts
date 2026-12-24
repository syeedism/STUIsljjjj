import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateServerGameRound, SUPPORTED_GAME_IDS } from '../../server/gameEngineServer.ts';
import { sanitizeBetParams } from '../../server/betParams.ts';
import { GUIDE_SLOT_IDS } from './index.ts';

for (const gameId of GUIDE_SLOT_IDS) {
  test(`${gameId}: server round is repeatable and pays totalMultiple x bet`, () => {
    assert.ok(SUPPORTED_GAME_IDS.includes(gameId));
    assert.deepEqual(sanitizeBetParams(gameId, { isBonus: true }), {});
    for (let nonce = 0; nonce < 500; nonce++) {
      const input = { gameId, bet: 2, serverSeed: 'seed', clientSeed: 'client', nonce };
      const a = evaluateServerGameRound(input);
      assert.deepEqual(a, evaluateServerGameRound(input));
      const total = (a.outcome as { totalMultiple: number }).totalMultiple;
      assert.equal(a.win, Math.round(total * 2 * 1e8) / 1e8);
    }
  });

  test(`${gameId}: a few host numbers do not repeat through a long spin`, () => {
    const results = new Set<string>();
    for (let nonce = 0; nonce < 200; nonce++) {
      const r = evaluateServerGameRound({ gameId, bet: 1, clientSeed: 'c', nonce, randomFloats: [0.5] });
      results.add(JSON.stringify(r.outcome));
    }
    assert.ok(results.size > 190);
  });
}
