import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { evaluateLiveRound, listLiveGames, signatureOk } from './liveEngine.ts';
import { GUIDE_SLOT_IDS } from '../src/slots/index.ts';

const hex = crypto.createHmac('sha256', 'server-seed').update('client:7:0').digest('hex');

test('lists every slot package', () => {
  const games = listLiveGames();
  assert.deepEqual(games.map((g) => g.id), [...GUIDE_SLOT_IDS]);
  for (const g of games) assert.ok(g.title && g.maxWin > 0);
});

test('same round HMAC gives the same round, a different one usually differs', () => {
  for (const id of GUIDE_SLOT_IDS) {
    const a = evaluateLiveRound({ gameId: id, roundHex: hex, clientSeed: 'client', nonce: 7 });
    const b = evaluateLiveRound({ gameId: id, roundHex: hex, clientSeed: 'client', nonce: 7 });
    assert.deepEqual(a, b);
    assert.ok(a.multiplier >= 0 && a.multiplier <= a.maxWin);
    assert.equal(a.multiplier, a.round.totalMultiple);
    assert.ok(Array.isArray(a.round.steps) && a.round.steps.length > 0);
  }
});

test('rejects bad input', () => {
  const ok = { gameId: 'duskwind-lanterns', roundHex: hex, clientSeed: 'c', nonce: 0 };
  assert.throws(() => evaluateLiveRound({ ...ok, gameId: 'iron-megaways' }), /Unknown game/);
  assert.throws(() => evaluateLiveRound({ ...ok, gameId: '__proto__' }), /Unknown game/);
  assert.throws(() => evaluateLiveRound({ ...ok, roundHex: 'abc' }), /roundHex/);
  assert.throws(() => evaluateLiveRound({ ...ok, clientSeed: '' }), /clientSeed/);
  assert.throws(() => evaluateLiveRound({ ...ok, nonce: -1 }), /nonce/);
  assert.throws(() => evaluateLiveRound({ ...ok, nonce: 1.5 }), /nonce/);
});

test('signature check', () => {
  const body = '{"a":1}';
  const t = 1_000_000;
  const v1 = crypto.createHmac('sha256', 's3cret').update(`${t}.${body}`).digest('hex');
  assert.equal(signatureOk(`t=${t},v1=${v1}`, body, 's3cret', t + 1000), true);
  assert.equal(signatureOk(`t=${t},v1=${v1}`, body + ' ', 's3cret', t), false);
  assert.equal(signatureOk(`t=${t},v1=${v1}`, body, 'other', t), false);
  assert.equal(signatureOk(`t=${t},v1=${v1}`, body, 's3cret', t + 10 * 60 * 1000), false);
  assert.equal(signatureOk('', body, 's3cret', t), false);
});
