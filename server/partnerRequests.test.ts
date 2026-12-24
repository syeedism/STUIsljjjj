import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'studio-'));
const store = await import('./partnerRequests.ts');
const operators = await import('./providerOperators.ts');

const form = {
  casinoName: 'Test Casino',
  websiteUrl: 'https://casino.example',
  apiBaseUrl: 'https://casino.example/api/studio',
  contact: '@casino_handle',
};

test('a request creates no key until the owner approves it', () => {
  const request = store.submitPartnerRequest(form);
  assert.equal(operators.listOperatorsPublic().length, 0);
  assert.throws(() => store.submitPartnerRequest(form), /already waiting/);
  const { credentials } = store.decidePartnerRequest(request.id, true);
  assert.ok(credentials?.apiKey && credentials.apiSecret);
  assert.equal(operators.listOperatorsPublic().length, 1);
  assert.throws(() => store.decidePartnerRequest(request.id, true), /already decided/);
});

test('rejecting creates nothing, and requests survive a restart', () => {
  const request = store.submitPartnerRequest({ ...form, websiteUrl: 'https://other.example' });
  assert.equal(store.decidePartnerRequest(request.id, false).credentials, null);
  store._resetPartnerRequestsForTests();
  assert.deepEqual(store.listPartnerRequests().map((r) => r.status), ['rejected', 'approved']);
  assert.equal(operators.listOperatorsPublic().length, 1);
});

test('only https addresses are accepted', () => {
  for (const websiteUrl of ['http://x.example', 'javascript:alert(1)', 'not a url']) {
    assert.throws(() => store.submitPartnerRequest({ ...form, websiteUrl }), /https/);
  }
});
