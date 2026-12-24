import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';

delete process.env.DATABASE_URL;
delete process.env.ADMIN_PASSWORD;
delete process.env.ADMIN_PASSWORD_HASH;
process.env.ALLOW_OPERATOR_REAL_BETS = 'true';
process.env.CASINO_JWT_SECRET = '0123456789abcdef0123456789abcdef';
process.env.PROVIDER_OPERATORS_JSON = JSON.stringify([
  {
    operatorId: 'op_test',
    name: 'Test Casino',
    apiKey: 'hd_test_key',
    apiSecret: 'hds_test_secret',
    callbackBaseUrl: 'https://op.test',
    allowedOrigins: ['https://op.test'],
    permissions: { wallet: true, fairness: true, database: false },
  },
]);

const { createCasinoApiRouter } = await import('./casinoApi.ts');
const { verifyAdminCredentials } = await import('./adminAuth.ts');
const { signSessionToken } = await import('./auth.ts');

// Fake mother casino wallet + fairness, deduping on idempotencyKey as INTEGRATION.md requires
const realFetch = globalThis.fetch;
const host = { balance: 1000, seen: new Set<string>(), nonce: 0, failCredits: 0 };
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input);
  if (!url.startsWith('https://op.test')) return realFetch(input, init);
  const body = JSON.parse(init?.body || '{}');
  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.endsWith('/wallet')) {
    if (body.action === 'credit' && host.failCredits > 0) {
      host.failCredits -= 1;
      return reply({ error: 'down' }, 500);
    }
    if (body.action !== 'balance' && !host.seen.has(body.idempotencyKey)) {
      host.seen.add(body.idempotencyKey);
      host.balance += body.action === 'debit' ? -body.amount : body.amount;
    }
    return reply({ ok: true, balance: host.balance, currency: 'USD' });
  }
  if (url.endsWith('/fairness')) {
    return reply({ ok: true, seedId: 's1', serverSeedHash: 'h', clientSeed: 'c', nonce: ++host.nonce, serverSeed: 'a'.repeat(64) });
  }
  return reply({ ok: true, permissions: ['wallet', 'fairness'] });
}) as typeof fetch;

let base = '';
let server: any;
before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', createCasinoApiRouter());
  await new Promise<void>((done) => {
    server = app.listen(0, done);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});
after(() => server.close());

async function call(path: string, body?: unknown, token?: string) {
  const res = await realFetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as any) };
}
const demo = async () => (await call('/session/demo', {})).token as string;
const keno = (key: string, amount: number, picks: number[]) => ({
  gameId: 'golden-keno',
  amount,
  idempotencyKey: key,
  params: { boardSize: 40, picks },
});

test('client cannot set bonus state or a starting multiplier', async () => {
  const token = await demo();
  for (let i = 0; i < 40; i++) {
    const r = await call('/bet', { gameId: 'iron-megaways', amount: 1, params: { isBonus: true, startMultiplier: 1e9 } }, token);
    assert.equal(r.status, 200);
    assert.ok(r.win < 1e6, `win ${r.win}`);
  }
});

test('snakes and ludo bets are rejected without touching the wallet', async () => {
  const token = await demo();
  const start = (await call('/wallet', undefined, token)).balance;
  for (const gameId of ['snakes-ladders', 'ludo-arena']) {
    const r = await call('/bet', { gameId, amount: 5, params: { currentTile: 99 } }, token);
    assert.equal(r.status, 400);
  }
  assert.equal((await call('/wallet', undefined, token)).balance, start);
});

test('invalid keno picks are rejected before any debit', async () => {
  const token = await demo();
  const start = (await call('/wallet', undefined, token)).balance;
  for (const picks of [[], [0], [1, 1], [41]]) {
    assert.equal((await call('/bet', keno('k', 10, picks), token)).status, 400);
  }
  assert.equal((await call('/wallet', undefined, token)).balance, start);
});

test('every accepted bet is debited, even after a rejected one with the same key', async () => {
  const token = await demo();
  const start = (await call('/wallet', undefined, token)).balance;
  await call('/bet', keno('same', 10, []), token);
  const r = await call('/bet', keno('same', 10, [1, 2, 3]), token);
  assert.equal(r.balance, Math.round((start - 10 + r.win) * 1e8) / 1e8);
  const replay = await call('/bet', keno('same', 10, [1, 2, 3]), token);
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.balance, r.balance);
});

test('one player cannot reuse another player\'s key to bet for free', async () => {
  const a = await demo();
  const b = await demo();
  for (let i = 0; i < 20; i++) {
    await call('/bet', keno(`shared${i}`, 1, [1, 2, 3]), a);
    const start = (await call('/wallet', undefined, b)).balance;
    const r = await call('/bet', keno(`shared${i}`, 1, [1, 2, 3]), b);
    assert.notEqual(r.idempotentReplay, true);
    assert.ok(Math.abs(r.balance - (start - 1 + r.win)) < 1e-6, 'second player was not charged');
  }
});

const operatorToken = () =>
  signSessionToken({
    userId: 'op_test:player1',
    externalUserId: 'player1',
    operatorId: 'op_test',
    operatorName: 'Test Casino',
    currency: 'USD',
    sessionMode: 'provider',
    strictHostOnly: true,
    scopes: { wallet: true, fairness: true, database: false },
  } as any);

test('operator without database scope settles normally and is never refunded after a win', async () => {
  const token = operatorToken();
  let wagered = 0;
  let won = 0;
  const start = host.balance;
  for (let i = 0; i < 80; i++) {
    const r = await call('/bet', keno(`op${i}`, 1, [1, 2, 3, 4]), token);
    assert.equal(r.status, 200, r.error);
    wagered += 1;
    won += r.win;
  }
  assert.ok(won > 0);
  assert.ok(Math.abs(host.balance - (start - wagered + won)) < 1e-6);
});

test('a payout that keeps failing is held, not refunded or replayable', async () => {
  const token = operatorToken();
  host.failCredits = 2;
  for (let i = 0; i < 200; i++) {
    const before = host.balance;
    const r = await call('/bet', keno(`hold${i}`, 1, [1, 2, 3, 4]), token);
    if (r.status !== 502) continue;
    assert.equal(host.balance, before - 1);
    assert.equal((await call('/bet', keno(`hold${i}`, 1, [1, 2, 3, 4]), token)).status, 409);
    return;
  }
  assert.fail('no winning round in 200 bets');
});

test('casino wallets are not touched until real-money play is enabled', async () => {
  delete process.env.ALLOW_OPERATOR_REAL_BETS;
  const start = host.balance;
  const r = await call('/bet', keno('blocked', 1, [1, 2]), operatorToken());
  process.env.ALLOW_OPERATOR_REAL_BETS = 'true';
  assert.equal(r.status, 403);
  assert.equal(host.balance, start);
});

test('admin login is disabled when no password is configured', () => {
  assert.equal(process.env.ADMIN_PASSWORD_HASH, undefined);
  assert.equal(verifyAdminCredentials('syeedism', 'anything'), false);
  const source = readFileSync(new URL('./adminAuth.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /DEFAULT_ADMIN_PASSWORD|salt_v1_[0-9a-f]+:[0-9a-f]{32}/);
});
