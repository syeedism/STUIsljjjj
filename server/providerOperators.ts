import { readData, writeData } from './dataFile.ts';
import crypto from 'node:crypto';
import type { BridgeScopes } from './hostBridge.ts';

/**
 * Stateless In-Memory Multi-Operator Registry for HourDrop Studio (Game Provider Mode).
 *
 * Allows HourDrop Studio to run with ZERO database:
 *  - Visitors without a launch token play pure in-memory Demo Mode.
 *  - Authorized mother casinos register API keys via PROVIDER_OPERATORS_JSON (permanent on Render)
 *    or live inside the Admin Console -> Operators tab (instant create / pause / rotate / revoke).
 *  - Secrets are NEVER returned by list endpoints and NEVER embedded inside player Bearer tokens.
 */

export interface ProviderOperator {
  operatorId: string;
  name: string;
  apiKey: string;
  apiSecret: string;
  callbackBaseUrl: string | null;
  walletUrl: string | null;
  fairnessUrl: string | null;
  databaseUrl: string | null;
  allowedOrigins: string[];
  permissions: BridgeScopes;
  active: boolean;
  createdAt: string;
  lastLaunchAt: string | null;
  totalLaunches: number;
}

export interface ProviderOperatorPublic {
  operatorId: string;
  name: string;
  apiKey: string;
  secretHint: string;
  callbackBaseUrl: string | null;
  walletUrl: string | null;
  fairnessUrl: string | null;
  databaseUrl: string | null;
  allowedOrigins: string[];
  permissions: BridgeScopes;
  active: boolean;
  createdAt: string;
  lastLaunchAt: string | null;
  totalLaunches: number;
}

const operatorsById = new Map<string, ProviderOperator>();
const operatorIdByApiKey = new Map<string, string>();
let seededFromEnv = false;

function normalizeBaseUrl(raw?: string | null): string | null {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  return trimmed || null;
}

function normalizeOrigins(raw?: string[] | string | null): string[] {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  return Array.from(
    new Set(
      list
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter((s) => s.startsWith('https://') || s.startsWith('http://'))
    )
  );
}

function generateApiKey(): string {
  return `hd_live_${crypto.randomBytes(12).toString('hex')}`;
}

function generateApiSecret(): string {
  return `hds_${crypto.randomBytes(24).toString('hex')}`;
}

function maskSecret(secret: string): string {
  if (secret.length <= 8) return '••••••••';
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

export function toPublicOperator(op: ProviderOperator): ProviderOperatorPublic {
  return {
    operatorId: op.operatorId,
    name: op.name,
    apiKey: op.apiKey,
    secretHint: maskSecret(op.apiSecret),
    callbackBaseUrl: op.callbackBaseUrl,
    walletUrl: op.walletUrl,
    fairnessUrl: op.fairnessUrl,
    databaseUrl: op.databaseUrl,
    allowedOrigins: [...op.allowedOrigins],
    permissions: { ...op.permissions },
    active: op.active,
    createdAt: op.createdAt,
    lastLaunchAt: op.lastLaunchAt,
    totalLaunches: op.totalLaunches,
  };
}

const FILE = 'operators.json';
/** Operators from the environment are not written to disk */
const envIds = new Set<string>();

function persist() {
  writeData(FILE, [...operatorsById.values()].filter((op) => !envIds.has(op.operatorId)));
}

function loadSeedOperatorsFromEnv() {
  if (seededFromEnv) return;
  seededFromEnv = true;
  for (const op of readData<ProviderOperator[]>(FILE, [])) {
    operatorsById.set(op.operatorId, op);
    operatorIdByApiKey.set(op.apiKey, op.operatorId);
  }

  const rawJson = (process.env.PROVIDER_OPERATORS_JSON || '').trim();
  if (!rawJson) return;

  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return;
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const apiKey = String(entry.apiKey || '').trim();
      const apiSecret = String(entry.apiSecret || '').trim();
      const name = String(entry.name || 'Mother Casino').trim().slice(0, 64);
      if (!apiKey || !apiSecret) continue;
      const operatorId =
        String(entry.operatorId || '').trim() ||
        `op_${crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12)}`;
      const op: ProviderOperator = {
        operatorId,
        name,
        apiKey,
        apiSecret,
        callbackBaseUrl: normalizeBaseUrl(entry.callbackBaseUrl),
        walletUrl: normalizeBaseUrl(entry.walletUrl),
        fairnessUrl: normalizeBaseUrl(entry.fairnessUrl),
        databaseUrl: normalizeBaseUrl(entry.databaseUrl),
        allowedOrigins: normalizeOrigins(entry.allowedOrigins),
        permissions: {
          wallet: entry.permissions?.wallet !== false,
          fairness: entry.permissions?.fairness !== false,
          database: entry.permissions?.database !== false,
        },
        active: entry.active !== false,
        createdAt: new Date().toISOString(),
        lastLaunchAt: null,
        totalLaunches: 0,
      };
      envIds.add(op.operatorId);
      operatorsById.set(op.operatorId, op);
      operatorIdByApiKey.set(op.apiKey, op.operatorId);
    }
  } catch {
    // Malformed PROVIDER_OPERATORS_JSON should not crash demo showcase startup
  }
}

export function listOperatorsPublic(): ProviderOperatorPublic[] {
  loadSeedOperatorsFromEnv();
  return Array.from(operatorsById.values()).map(toPublicOperator);
}

export function getActiveOperatorCount(): number {
  loadSeedOperatorsFromEnv();
  let count = 0;
  for (const op of operatorsById.values()) {
    if (op.active) count += 1;
  }
  return count;
}

export function getOperatorById(operatorId: string): ProviderOperator | null {
  loadSeedOperatorsFromEnv();
  return operatorsById.get(operatorId) ?? null;
}

export function getOperatorByApiKey(apiKey: string): ProviderOperator | null {
  loadSeedOperatorsFromEnv();
  const id = operatorIdByApiKey.get(apiKey.trim());
  return id ? operatorsById.get(id) ?? null : null;
}

export function getAllOperatorAllowedOrigins(): string[] {
  loadSeedOperatorsFromEnv();
  const out = new Set<string>();
  for (const op of operatorsById.values()) {
    if (!op.active) continue;
    for (const origin of op.allowedOrigins) out.add(origin);
  }
  return Array.from(out);
}

export function createOperator(input: {
  name: string;
  callbackBaseUrl?: string | null;
  walletUrl?: string | null;
  fairnessUrl?: string | null;
  databaseUrl?: string | null;
  allowedOrigins?: string[] | string | null;
  permissions?: Partial<BridgeScopes>;
  apiKey?: string;
  apiSecret?: string;
}): { operator: ProviderOperatorPublic; apiSecretOnce: string } {
  loadSeedOperatorsFromEnv();
  const operatorId = `op_${crypto.randomBytes(6).toString('hex')}`;
  const apiKey = input.apiKey?.trim() || generateApiKey();
  const apiSecret = input.apiSecret?.trim() || generateApiSecret();

  if (operatorIdByApiKey.has(apiKey)) {
    throw new Error('Operator API key already exists');
  }

  const op: ProviderOperator = {
    operatorId,
    name: String(input.name || 'Mother Casino').trim().slice(0, 64) || 'Mother Casino',
    apiKey,
    apiSecret,
    callbackBaseUrl: normalizeBaseUrl(input.callbackBaseUrl),
    walletUrl: normalizeBaseUrl(input.walletUrl),
    fairnessUrl: normalizeBaseUrl(input.fairnessUrl),
    databaseUrl: normalizeBaseUrl(input.databaseUrl),
    allowedOrigins: normalizeOrigins(input.allowedOrigins),
    permissions: {
      wallet: input.permissions?.wallet !== false,
      fairness: input.permissions?.fairness !== false,
      database: input.permissions?.database !== false,
    },
    active: true,
    createdAt: new Date().toISOString(),
    lastLaunchAt: null,
    totalLaunches: 0,
  };

  operatorsById.set(op.operatorId, op);
  operatorIdByApiKey.set(op.apiKey, op.operatorId);
  persist();
  return {
    operator: toPublicOperator(op),
    apiSecretOnce: apiSecret,
  };
}

export function updateOperator(
  operatorId: string,
  patch: {
    name?: string;
    callbackBaseUrl?: string | null;
    walletUrl?: string | null;
    fairnessUrl?: string | null;
    databaseUrl?: string | null;
    allowedOrigins?: string[] | string | null;
    permissions?: Partial<BridgeScopes>;
    active?: boolean;
    rotateSecret?: boolean;
  }
): { operator: ProviderOperatorPublic; rotatedSecretOnce?: string } | null {
  loadSeedOperatorsFromEnv();
  const op = operatorsById.get(operatorId);
  if (!op) return null;

  if (typeof patch.name === 'string' && patch.name.trim()) {
    op.name = patch.name.trim().slice(0, 64);
  }
  if (patch.callbackBaseUrl !== undefined) {
    op.callbackBaseUrl = normalizeBaseUrl(patch.callbackBaseUrl);
  }
  if (patch.walletUrl !== undefined) {
    op.walletUrl = normalizeBaseUrl(patch.walletUrl);
  }
  if (patch.fairnessUrl !== undefined) {
    op.fairnessUrl = normalizeBaseUrl(patch.fairnessUrl);
  }
  if (patch.databaseUrl !== undefined) {
    op.databaseUrl = normalizeBaseUrl(patch.databaseUrl);
  }
  if (patch.allowedOrigins !== undefined) {
    op.allowedOrigins = normalizeOrigins(patch.allowedOrigins);
  }
  if (patch.permissions) {
    if (typeof patch.permissions.wallet === 'boolean') op.permissions.wallet = patch.permissions.wallet;
    if (typeof patch.permissions.fairness === 'boolean') op.permissions.fairness = patch.permissions.fairness;
    if (typeof patch.permissions.database === 'boolean') op.permissions.database = patch.permissions.database;
  }
  if (typeof patch.active === 'boolean') {
    op.active = patch.active;
  }

  let rotatedSecretOnce: string | undefined;
  if (patch.rotateSecret) {
    op.apiSecret = generateApiSecret();
    rotatedSecretOnce = op.apiSecret;
  }

  persist();
  return {
    operator: toPublicOperator(op),
    rotatedSecretOnce,
  };
}

export function deleteOperator(operatorId: string): boolean {
  loadSeedOperatorsFromEnv();
  const op = operatorsById.get(operatorId);
  if (!op) return false;
  operatorIdByApiKey.delete(op.apiKey);
  operatorsById.delete(operatorId);
  persist();
  return true;
}

export function recordOperatorLaunch(operatorId: string) {
  const op = operatorsById.get(operatorId);
  if (!op) return;
  op.lastLaunchAt = new Date().toISOString();
  op.totalLaunches += 1;
}

export function verifySecretSignature(
  secret: string,
  rawBody: string,
  sigV1?: string,
  sigV2?: string
): boolean {
  const cleanSecret = secret.trim();
  if (!cleanSecret) return false;

  if (sigV2) {
    const parts = Object.fromEntries(
      sigV2.split(',').map((kv) => {
        const idx = kv.indexOf('=');
        return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ['', ''];
      })
    );
    const ts = Number(parts.t);
    const v1 = parts.v1 || '';
    if (Number.isFinite(ts) && v1 && Math.abs(Date.now() - ts) <= 5 * 60_000) {
      const expectedV2 = crypto.createHmac('sha256', cleanSecret).update(`${ts}.${rawBody}`).digest('hex');
      const a = Buffer.from(v1, 'hex');
      const b = Buffer.from(expectedV2, 'hex');
      if (a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b)) {
        return true;
      }
    }
  }

  if (!sigV1) return false;
  const expected = crypto.createHmac('sha256', cleanSecret).update(rawBody).digest('hex');
  const a = Buffer.from(sigV1.replace(/^sha256=/i, ''), 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Test-only reset helper */
export function _resetOperatorsForTests() {
  operatorsById.clear();
  operatorIdByApiKey.clear();
  seededFromEnv = false;
}
