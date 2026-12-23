import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  _resetOperatorsForTests,
  createOperator,
  deleteOperator,
  getOperatorByApiKey,
  listOperatorsPublic,
  updateOperator,
  verifySecretSignature,
} from './providerOperators.ts';

test('createOperator issues masked public metadata and verifies v1/v2 HMAC signatures', () => {
  _resetOperatorsForTests();
  const { operator, apiSecretOnce } = createOperator({
    name: 'Acme Mother Casino',
    callbackBaseUrl: 'https://acme.example.com/api/hourdrop/',
    allowedOrigins: 'https://acme.example.com, https://www.acme.example.com',
    permissions: { wallet: true, fairness: true, database: true },
  });

  assert.equal(operator.callbackBaseUrl, 'https://acme.example.com/api/hourdrop');
  assert.deepEqual(operator.allowedOrigins, ['https://acme.example.com', 'https://www.acme.example.com']);
  assert.equal('apiSecret' in (operator as unknown as Record<string, unknown>), false);
  assert.ok(operator.secretHint.includes('••••'));

  const list = listOperatorsPublic();
  assert.equal(list.length, 1);
  assert.equal('apiSecret' in (list[0] as unknown as Record<string, unknown>), false);

  const rawBody = JSON.stringify({ userId: 'u_1', gameId: 'iron-megaways' });
  const ts = Date.now();
  const sigV2 = `t=${ts},v1=${crypto.createHmac('sha256', apiSecretOnce).update(`${ts}.${rawBody}`).digest('hex')}`;
  const sigV1 = `sha256=${crypto.createHmac('sha256', apiSecretOnce).update(rawBody).digest('hex')}`;

  assert.equal(verifySecretSignature(apiSecretOnce, rawBody, undefined, sigV2), true);
  assert.equal(verifySecretSignature(apiSecretOnce, rawBody, sigV1), true);
  assert.equal(verifySecretSignature(apiSecretOnce, rawBody + 'x', sigV1, sigV2), false);

  // Stale v2 timestamp must fail
  const oldTs = Date.now() - 10 * 60_000;
  const staleV2 = `t=${oldTs},v1=${crypto.createHmac('sha256', apiSecretOnce).update(`${oldTs}.${rawBody}`).digest('hex')}`;
  assert.equal(verifySecretSignature(apiSecretOnce, rawBody, undefined, staleV2), false);
});

test('pause, rotateSecret, and revoke immediately update operator authority', () => {
  _resetOperatorsForTests();
  const { operator, apiSecretOnce } = createOperator({
    name: 'Beta Casino',
    callbackBaseUrl: 'https://beta.example.com/bridge',
  });

  const paused = updateOperator(operator.operatorId, { active: false });
  assert.equal(paused?.operator.active, false);

  const rotated = updateOperator(operator.operatorId, { active: true, rotateSecret: true });
  assert.equal(rotated?.operator.active, true);
  assert.ok(rotated?.rotatedSecretOnce);
  assert.notEqual(rotated?.rotatedSecretOnce, apiSecretOnce);

  const fetched = getOperatorByApiKey(operator.apiKey);
  assert.equal(fetched?.apiSecret, rotated?.rotatedSecretOnce);

  assert.equal(deleteOperator(operator.operatorId), true);
  assert.equal(getOperatorByApiKey(operator.apiKey), null);
});

test('PROVIDER_OPERATORS_JSON seeds operators cleanly with zero database', () => {
  const prev = process.env.PROVIDER_OPERATORS_JSON;
  process.env.PROVIDER_OPERATORS_JSON = JSON.stringify([
    {
      operatorId: 'op_seed_1',
      name: 'Gamma Casino',
      apiKey: 'hd_live_seed_key',
      apiSecret: 'hds_seed_secret_123456',
      callbackBaseUrl: 'https://gamma.example.com/api',
      permissions: { wallet: true, fairness: false, database: true },
    },
  ]);
  try {
    _resetOperatorsForTests();
    const op = getOperatorByApiKey('hd_live_seed_key');
    assert.ok(op);
    assert.equal(op.name, 'Gamma Casino');
    assert.equal(op.permissions.wallet, true);
    assert.equal(op.permissions.fairness, false);
    assert.equal(op.permissions.database, true);
  } finally {
    if (prev === undefined) delete process.env.PROVIDER_OPERATORS_JSON;
    else process.env.PROVIDER_OPERATORS_JSON = prev;
    _resetOperatorsForTests();
  }
});
