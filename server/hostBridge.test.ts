import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  _resetHandshakeCacheForTests,
  buildPortableApiManifest,
  buildSignedBridgeHeaders,
  resolveEffectiveScopes,
  validateExternalWebhookUrl,
} from './hostBridge.ts';

test('validateExternalWebhookUrl blocks private/loopback/metadata hosts in production mode', () => {
  assert.throws(() => validateExternalWebhookUrl('http://example.com/hook', false));
  assert.throws(() => validateExternalWebhookUrl('https://127.0.0.1/hook', false));
  assert.throws(() => validateExternalWebhookUrl('https://localhost/hook', false));
  assert.throws(() => validateExternalWebhookUrl('https://169.254.169.254/latest', false));
  assert.throws(() => validateExternalWebhookUrl('https://10.0.0.5/hook', false));
  assert.throws(() => validateExternalWebhookUrl('https://192.168.1.10/hook', false));
  assert.throws(() => validateExternalWebhookUrl('https://172.16.0.10/hook', false));
  const ok = validateExternalWebhookUrl('https://casino.example.org/api/hourdrop', false);
  assert.equal(ok.hostname, 'casino.example.org');
});

test('buildSignedBridgeHeaders produces verifiable HMAC-SHA256 v1 and v2 signatures', () => {
  const secret = 'test-shared-secret';
  const body = JSON.stringify({ action: 'debit', amount: 10 });
  const ts = 1700000000000;
  const headers = buildSignedBridgeHeaders(body, secret, 'idem-99', ts);

  const expectedV1 = crypto.createHmac('sha256', secret).update(body).digest('hex');
  const expectedV2 = crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');

  assert.equal(headers['X-HourDrop-Signature'], `sha256=${expectedV1}`);
  assert.equal(headers['X-HourDrop-Signature-V2'], `t=${ts},v1=${expectedV2}`);
  assert.equal(headers['Idempotency-Key'], 'idem-99');
  assert.equal(headers['X-HourDrop-Timestamp'], String(ts));
});

test('resolveEffectiveScopes intersects server config, handshake permissions, and session scopes', () => {
  const prevUrl = process.env.HOST_CASINO_API_URL;
  const prevSec = process.env.HOST_CASINO_SECRET;
  const prevPerms = process.env.HOST_CASINO_PERMISSIONS;
  try {
    process.env.HOST_CASINO_API_URL = 'https://mother.example.com/bridge';
    process.env.HOST_CASINO_SECRET = 'supersecretvalue123';
    process.env.HOST_CASINO_PERMISSIONS = 'wallet,fairness,database';
    _resetHandshakeCacheForTests();

    const allOn = resolveEffectiveScopes();
    assert.deepEqual(allOn, { wallet: true, fairness: true, database: true });

    const restrictedByHandshake = resolveEffectiveScopes(null, { wallet: true, fairness: false, database: true });
    assert.deepEqual(restrictedByHandshake, { wallet: true, fairness: false, database: true });

    const restrictedBySession = resolveEffectiveScopes({ wallet: true, fairness: true, database: false });
    assert.deepEqual(restrictedBySession, { wallet: true, fairness: true, database: false });
  } finally {
    process.env.HOST_CASINO_API_URL = prevUrl;
    process.env.HOST_CASINO_SECRET = prevSec;
    process.env.HOST_CASINO_PERMISSIONS = prevPerms;
    _resetHandshakeCacheForTests();
  }
});

test('buildPortableApiManifest exposes self-describing scopes, endpoints, and games without secrets', () => {
  const m = buildPortableApiManifest(['iron-megaways', 'poker-arena']);
  assert.equal(m.sdkUrl, '/hourdrop-sdk.js');
  assert.ok(m.permissionScopes.wallet);
  assert.ok(m.permissionScopes.fairness);
  assert.ok(m.permissionScopes.database);
  assert.deepEqual(m.games, ['iron-megaways', 'poker-arena']);
});
