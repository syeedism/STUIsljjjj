import crypto from 'node:crypto';
import type { GameRoundRecord } from './db/neonStore.ts';

/**
 * Universal Permission-Gated Mother-Site Bridge Adapter.
 *
 * Allows ANY external "mother" casino website to plug HourDrop Studio into its own:
 *  - Wallet system (balance, debit, credit, refund)
 *  - Provably Fair RNG/seed system (get_seed, update_client_seed, rotate_seed, consume_seed)
 *  - Database / round persistence (record_round, get_rounds, record_poker_hand)
 *
 * Each subsystem is only delegated to the mother website when BOTH:
 *  1. An endpoint URL + shared HMAC-SHA256 secret are configured on the server, AND
 *  2. The mother website grants permission for that specific scope (via handshake or signed session launch).
 */

export interface BridgeScopes {
  wallet: boolean;
  fairness: boolean;
  database: boolean;
}

export interface HostBridgeHandshakeResult {
  permitted: boolean;
  siteName: string;
  scopes: BridgeScopes;
  minBet?: number;
  maxBet?: number;
  checkedAt: string;
  error?: string;
}

export interface HostFairnessSeed {
  id: string;
  serverSeed?: string; // Optional: when provided, HourDrop evaluates deterministically using mother's seed
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  createdAt?: string;
  revealedAt?: string | null;
}

export interface HostConsumedSeed {
  seedId: string;
  serverSeed?: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  randomFloats?: number[]; // Optional: mother site can supply exact pre-rolled floats [0,1)
}

export interface HostBridgePublicStatus {
  connected: boolean;
  motherSiteName: string | null;
  endpointConfigured: boolean;
  handshakePermitted: boolean | null;
  lastHandshakeAt: string | null;
  lastError: string | null;
  modes: {
    wallet: 'host' | 'local';
    fairness: 'host' | 'local';
    database: 'host' | 'local';
  };
  configuredScopes: BridgeScopes;
  grantedScopes: BridgeScopes;
}

const DEFAULT_TIMEOUT_MS = 6000;

let cachedHandshake: HostBridgeHandshakeResult | null = null;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '[::1]' ||
    h === '0.0.0.0' ||
    h === '169.254.169.254'
  ) {
    return true;
  }
  if (h.startsWith('10.') || h.startsWith('192.168.') || h.endsWith('.internal') || h.endsWith('.local')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) {
    return true;
  }
  return false;
}

export function validateExternalWebhookUrl(
  rawUrl: string,
  allowLocalForDev = process.env.NODE_ENV !== 'production'
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid host bridge URL configuration');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Host bridge URL must use https or http');
  }
  if (!allowLocalForDev) {
    if (parsed.protocol !== 'https:') {
      throw new Error('Production host bridge URL must use HTTPS');
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      throw new Error('Blocked private or loopback host in bridge URL');
    }
  }
  return parsed;
}

export function getBridgeSecret(): string {
  return (process.env.HOST_CASINO_SECRET || process.env.WALLET_WEBHOOK_SECRET || '').trim();
}

export function getConfiguredEndpoint(subsystem: 'wallet' | 'fairness' | 'database' | 'handshake'): string | null {
  const unified = (process.env.HOST_CASINO_API_URL || '').trim().replace(/\/+$/, '');
  if (subsystem === 'wallet') {
    const specific = (process.env.WALLET_WEBHOOK_URL || '').trim();
    if (specific) return specific;
    return unified ? `${unified}/wallet` : null;
  }
  if (subsystem === 'fairness') {
    const specific = (process.env.FAIRNESS_WEBHOOK_URL || '').trim();
    if (specific) return specific;
    return unified ? `${unified}/fairness` : null;
  }
  if (subsystem === 'database') {
    const specific = (process.env.DB_WEBHOOK_URL || '').trim();
    if (specific) return specific;
    return unified ? `${unified}/database` : null;
  }
  return unified ? `${unified}/handshake` : null;
}

export function parseConfiguredScopes(): BridgeScopes {
  const raw = (process.env.HOST_CASINO_PERMISSIONS || '').trim().toLowerCase();
  const hasSecret = getBridgeSecret().length > 0;
  const hasWalletUrl = Boolean(getConfiguredEndpoint('wallet'));
  const hasFairnessUrl = Boolean(getConfiguredEndpoint('fairness'));
  const hasDbUrl = Boolean(getConfiguredEndpoint('database'));

  if (!hasSecret) {
    return { wallet: false, fairness: false, database: false };
  }

  if (!raw) {
    return {
      wallet: hasWalletUrl,
      fairness: hasFairnessUrl,
      database: hasDbUrl,
    };
  }

  const tokens = new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const all = tokens.has('all') || tokens.has('*');
  return {
    wallet: (all || tokens.has('wallet')) && hasWalletUrl,
    fairness: (all || tokens.has('fairness')) && hasFairnessUrl,
    database: (all || tokens.has('database') || tokens.has('db')) && hasDbUrl,
  };
}

/**
 * Computes effective permission scopes by intersecting:
 *  - Server configured endpoints & HOST_CASINO_PERMISSIONS
 *  - Mother site handshake permissions (if a handshake was run)
 *  - Per-session launch permissions passed in signed POST /api/v1/session/launch
 */
export function resolveEffectiveScopes(
  sessionScopes?: Partial<BridgeScopes> | null,
  handshakeScopes?: Partial<BridgeScopes> | null
): BridgeScopes {
  const cfg = parseConfiguredScopes();
  const hs = handshakeScopes ?? (cachedHandshake ? cachedHandshake.scopes : null);
  const hsPermitted = cachedHandshake ? cachedHandshake.permitted : true;

  const allow = (key: keyof BridgeScopes): boolean => {
    if (!cfg[key]) return false;
    if (hs && (!hsPermitted || hs[key] === false)) return false;
    if (sessionScopes && typeof sessionScopes[key] === 'boolean') return sessionScopes[key]!;
    return true;
  };

  return {
    wallet: allow('wallet'),
    fairness: allow('fairness'),
    database: allow('database'),
  };
}

export function buildSignedBridgeHeaders(
  rawBody: string,
  secret: string,
  idempotencyKey?: string,
  timestamp = Date.now()
): Record<string, string> {
  const sigPayload = `${timestamp}.${rawBody}`;
  const signature = crypto.createHmac('sha256', secret).update(sigPayload).digest('hex');
  const legacySignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-HourDrop-Timestamp': String(timestamp),
    'X-HourDrop-Signature': `sha256=${legacySignature}`,
    'X-HourDrop-Signature-V2': `t=${timestamp},v1=${signature}`,
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  return headers;
}

export interface BridgeTarget {
  apiUrl?: string | null;
  walletUrl?: string | null;
  fairnessUrl?: string | null;
  databaseUrl?: string | null;
  secret: string;
  operatorId?: string;
}

export function resolveTargetEndpoint(
  target: BridgeTarget,
  subsystem: 'wallet' | 'fairness' | 'database' | 'handshake'
): string | null {
  const unified = String(target.apiUrl || '').trim().replace(/\/+$/, '');
  if (subsystem === 'wallet') {
    const specific = String(target.walletUrl || '').trim();
    return specific || (unified ? `${unified}/wallet` : null);
  }
  if (subsystem === 'fairness') {
    const specific = String(target.fairnessUrl || '').trim();
    return specific || (unified ? `${unified}/fairness` : null);
  }
  if (subsystem === 'database') {
    const specific = String(target.databaseUrl || '').trim();
    return specific || (unified ? `${unified}/database` : null);
  }
  return unified ? `${unified}/handshake` : null;
}

export async function postBridgeRequestToTarget<T>(
  target: BridgeTarget,
  subsystem: 'wallet' | 'fairness' | 'database' | 'handshake',
  payload: Record<string, unknown>,
  idempotencyKey?: string
): Promise<T> {
  const rawUrl = resolveTargetEndpoint(target, subsystem);
  const secret = String(target.secret || '').trim();
  if (!rawUrl || !secret) {
    throw new Error(`BRIDGE_${subsystem.toUpperCase()}_NOT_CONFIGURED`);
  }

  const parsed = validateExternalWebhookUrl(rawUrl);
  const timestamp = Date.now();
  const body = JSON.stringify({
    ...payload,
    ...(target.operatorId ? { operatorId: target.operatorId } : {}),
    timestamp,
  });
  const headers = buildSignedBridgeHeaders(body, secret, idempotencyKey, timestamp);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });
    if (res.status === 402 || res.status === 409) {
      throw new Error('INSUFFICIENT_FUNDS');
    }
    if (res.status === 403 || res.status === 401) {
      throw new Error('HOST_PERMISSION_DENIED');
    }
    if (!res.ok) {
      throw new Error(`Host ${subsystem} bridge returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function getEnvBridgeTarget(): BridgeTarget {
  return {
    apiUrl: (process.env.HOST_CASINO_API_URL || '').trim() || null,
    walletUrl: (process.env.WALLET_WEBHOOK_URL || '').trim() || null,
    fairnessUrl: (process.env.FAIRNESS_WEBHOOK_URL || '').trim() || null,
    databaseUrl: (process.env.DB_WEBHOOK_URL || '').trim() || null,
    secret: getBridgeSecret(),
  };
}

async function postBridgeRequest<T>(
  subsystem: 'wallet' | 'fairness' | 'database' | 'handshake',
  payload: Record<string, unknown>,
  idempotencyKey?: string
): Promise<T> {
  return postBridgeRequestToTarget<T>(getEnvBridgeTarget(), subsystem, payload, idempotencyKey);
}

/**
 * Calls the mother website's `/handshake` endpoint to confirm permission scopes dynamically.
 */
export async function performHostHandshake(): Promise<HostBridgeHandshakeResult> {
  const cfg = parseConfiguredScopes();
  const handshakeUrl = getConfiguredEndpoint('handshake');
  if (!handshakeUrl || !getBridgeSecret()) {
    const result: HostBridgeHandshakeResult = {
      permitted: false,
      siteName: 'Local Mode',
      scopes: { wallet: cfg.wallet, fairness: cfg.fairness, database: cfg.database },
      checkedAt: new Date().toISOString(),
      error: handshakeUrl ? 'Missing HOST_CASINO_SECRET / WALLET_WEBHOOK_SECRET' : 'HOST_CASINO_API_URL not set',
    };
    cachedHandshake = null;
    return result;
  }

  try {
    const res = await postBridgeRequest<{
      permitted?: boolean;
      siteName?: string;
      scopes?: Partial<BridgeScopes>;
      minBet?: number;
      maxBet?: number;
    }>('handshake', {
      action: 'handshake',
      provider: 'HourDrop Studio',
      version: '4.1.0',
      requestedScopes: cfg,
    });

    const result: HostBridgeHandshakeResult = {
      permitted: Boolean(res.permitted),
      siteName: String(res.siteName || 'Host Casino').slice(0, 64),
      scopes: {
        wallet: Boolean(res.permitted && cfg.wallet && res.scopes?.wallet !== false),
        fairness: Boolean(res.permitted && cfg.fairness && res.scopes?.fairness !== false),
        database: Boolean(res.permitted && cfg.database && res.scopes?.database !== false),
      },
      minBet: typeof res.minBet === 'number' && Number.isFinite(res.minBet) ? res.minBet : undefined,
      maxBet: typeof res.maxBet === 'number' && Number.isFinite(res.maxBet) ? res.maxBet : undefined,
      checkedAt: new Date().toISOString(),
    };
    cachedHandshake = result;
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Handshake failed';
    const result: HostBridgeHandshakeResult = {
      permitted: false,
      siteName: 'Unreachable Host',
      scopes: { wallet: false, fairness: false, database: false },
      checkedAt: new Date().toISOString(),
      error: message,
    };
    cachedHandshake = result;
    return result;
  }
}

export function getHostBridgePublicStatus(): HostBridgePublicStatus {
  const configured = parseConfiguredScopes();
  const effective = resolveEffectiveScopes();
  const endpointConfigured = Boolean(
    getConfiguredEndpoint('handshake') ||
      getConfiguredEndpoint('wallet') ||
      getConfiguredEndpoint('fairness') ||
      getConfiguredEndpoint('database')
  );

  return {
    connected: Boolean(cachedHandshake?.permitted),
    motherSiteName: cachedHandshake?.siteName ?? null,
    endpointConfigured,
    handshakePermitted: cachedHandshake ? cachedHandshake.permitted : null,
    lastHandshakeAt: cachedHandshake?.checkedAt ?? null,
    lastError: cachedHandshake?.error ?? null,
    modes: {
      wallet: effective.wallet ? 'host' : 'local',
      fairness: effective.fairness ? 'host' : 'local',
      database: effective.database ? 'host' : 'local',
    },
    configuredScopes: configured,
    grantedScopes: effective,
  };
}

// ─── Delegated Wallet Operations ───
export async function bridgeWalletAction(
  params: {
    action: 'balance' | 'debit' | 'credit' | 'refund';
    externalUserId: string;
    currency: string;
    amount: number;
    idempotencyKey: string;
    roundId?: string;
    gameId?: string;
  },
  target?: BridgeTarget
): Promise<{ balance: number }> {
  const effectiveTarget = target ?? getEnvBridgeTarget();
  const json = await postBridgeRequestToTarget<{ ok?: boolean; balance?: number; error?: string }>(
    effectiveTarget,
    'wallet',
    params,
    params.idempotencyKey
  );
  if (json.ok === false) {
    throw new Error(json.error === 'INSUFFICIENT_FUNDS' ? 'INSUFFICIENT_FUNDS' : (json.error || 'Wallet rejected'));
  }
  if (typeof json.balance !== 'number' || !Number.isFinite(json.balance)) {
    throw new Error('Invalid balance response from mother-site wallet');
  }
  return { balance: json.balance };
}

// ─── Delegated Target Handshake (Per Mother Casino Operator) ───
export async function performTargetHandshake(
  target: BridgeTarget,
  requestedScopes: BridgeScopes
): Promise<HostBridgeHandshakeResult> {
  const handshakeUrl = resolveTargetEndpoint(target, 'handshake');
  if (!handshakeUrl || !target.secret) {
    return {
      permitted: false,
      siteName: 'Unconfigured Target',
      scopes: { wallet: false, fairness: false, database: false },
      checkedAt: new Date().toISOString(),
      error: 'Missing mother-site callback URL or secret',
    };
  }
  try {
    const res = await postBridgeRequestToTarget<{
      permitted?: boolean;
      siteName?: string;
      scopes?: Partial<BridgeScopes>;
      minBet?: number;
      maxBet?: number;
    }>(target, 'handshake', {
      action: 'handshake',
      provider: 'HourDrop Studio',
      version: '4.2.0',
      requestedScopes,
    });
    return {
      permitted: Boolean(res.permitted),
      siteName: String(res.siteName || 'Mother Casino').slice(0, 64),
      scopes: {
        wallet: Boolean(res.permitted && requestedScopes.wallet && res.scopes?.wallet !== false),
        fairness: Boolean(res.permitted && requestedScopes.fairness && res.scopes?.fairness !== false),
        database: Boolean(res.permitted && requestedScopes.database && res.scopes?.database !== false),
      },
      minBet: typeof res.minBet === 'number' && Number.isFinite(res.minBet) ? res.minBet : undefined,
      maxBet: typeof res.maxBet === 'number' && Number.isFinite(res.maxBet) ? res.maxBet : undefined,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      permitted: false,
      siteName: 'Unreachable Host',
      scopes: { wallet: false, fairness: false, database: false },
      checkedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : 'Handshake failed',
    };
  }
}

// ─── Delegated Provably Fair Operations ───
export async function bridgeFairnessGet(
  externalUserId: string,
  target?: BridgeTarget
): Promise<{
  active: HostFairnessSeed;
  revealed: HostFairnessSeed[];
}> {
  const effectiveTarget = target ?? getEnvBridgeTarget();
  const json = await postBridgeRequestToTarget<{
    ok?: boolean;
    active?: HostFairnessSeed;
    revealed?: HostFairnessSeed[];
  }>(effectiveTarget, 'fairness', {
    action: 'get_seed',
    externalUserId,
  });
  if (json.ok === false || !json.active?.serverSeedHash || !json.active?.clientSeed) {
    throw new Error('Invalid fairness response from mother site');
  }
  return {
    active: {
      id: String(json.active.id || 'host_active'),
      serverSeedHash: String(json.active.serverSeedHash),
      clientSeed: String(json.active.clientSeed),
      nonce: Number(json.active.nonce ?? 0),
      createdAt: json.active.createdAt,
    },
    revealed: Array.isArray(json.revealed) ? json.revealed : [],
  };
}

export async function bridgeFairnessUpdateClientSeed(
  externalUserId: string,
  clientSeed: string,
  target?: BridgeTarget
): Promise<HostFairnessSeed> {
  const effectiveTarget = target ?? getEnvBridgeTarget();
  const json = await postBridgeRequestToTarget<{ ok?: boolean; active?: HostFairnessSeed }>(
    effectiveTarget,
    'fairness',
    {
      action: 'update_client_seed',
      externalUserId,
      clientSeed,
    }
  );
  if (json.ok === false || !json.active?.serverSeedHash) {
    throw new Error('Mother site rejected client seed update');
  }
  return json.active;
}

export async function bridgeFairnessRotate(
  externalUserId: string,
  nextClientSeed?: string,
  target?: BridgeTarget
): Promise<{ revealed: HostFairnessSeed; active: HostFairnessSeed }> {
  const effectiveTarget = target ?? getEnvBridgeTarget();
  const json = await postBridgeRequestToTarget<{
    ok?: boolean;
    revealed?: HostFairnessSeed;
    active?: HostFairnessSeed;
  }>(effectiveTarget, 'fairness', {
    action: 'rotate_seed',
    externalUserId,
    clientSeed: nextClientSeed,
  });
  if (json.ok === false || !json.revealed || !json.active) {
    throw new Error('Mother site rejected seed rotation');
  }
  return { revealed: json.revealed, active: json.active };
}

export async function bridgeFairnessConsume(
  params: {
    externalUserId: string;
    gameId: string;
    roundId: string;
    idempotencyKey: string;
  },
  target?: BridgeTarget
): Promise<HostConsumedSeed> {
  const effectiveTarget = target ?? getEnvBridgeTarget();
  const json = await postBridgeRequestToTarget<{
    ok?: boolean;
    seedId?: string;
    serverSeed?: string;
    serverSeedHash?: string;
    clientSeed?: string;
    nonce?: number;
    randomFloats?: number[];
  }>(
    effectiveTarget,
    'fairness',
    {
      action: 'consume_seed',
      ...params,
    },
    `rng_${params.idempotencyKey}`
  );
  if (
    json.ok === false ||
    !json.serverSeedHash ||
    !json.clientSeed ||
    typeof json.nonce !== 'number'
  ) {
    throw new Error('Mother site fairness engine returned invalid seed material');
  }
  return {
    seedId: String(json.seedId || `host_${json.nonce}`),
    serverSeed: typeof json.serverSeed === 'string' ? json.serverSeed : undefined,
    serverSeedHash: json.serverSeedHash,
    clientSeed: json.clientSeed,
    nonce: json.nonce,
    randomFloats: Array.isArray(json.randomFloats) ? json.randomFloats : undefined,
  };
}

// ─── Delegated Database Persistence Operations ───
export async function bridgeDbRecordRound(
  params: {
    externalUserId: string;
    round: GameRoundRecord;
  },
  target?: BridgeTarget
): Promise<void> {
  const effectiveTarget = target ?? getEnvBridgeTarget();
  const json = await postBridgeRequestToTarget<{ ok?: boolean }>(
    effectiveTarget,
    'database',
    {
      action: 'record_round',
      externalUserId: params.externalUserId,
      round: params.round,
    },
    `db_${params.round.idempotencyKey}`
  );
  if (json.ok === false) {
    throw new Error('Mother site database rejected round record');
  }
}

export async function bridgeDbGetRounds(
  externalUserId: string,
  limit = 30,
  target?: BridgeTarget
): Promise<GameRoundRecord[]> {
  const effectiveTarget = target ?? getEnvBridgeTarget();
  const json = await postBridgeRequestToTarget<{ ok?: boolean; rounds?: GameRoundRecord[] }>(
    effectiveTarget,
    'database',
    {
      action: 'get_rounds',
      externalUserId,
      limit,
    }
  );
  if (json.ok === false) {
    throw new Error('Mother site database rejected rounds query');
  }
  return Array.isArray(json.rounds) ? json.rounds : [];
}

/** Public self-describing integration manifest so ANY host casino can auto-discover HourDrop's contract. */
export function buildPortableApiManifest(supportedGames: readonly string[]) {
  return {
    provider: 'HourDrop Studio',
    schemaVersion: '1.0.0',
    sdkUrl: '/hourdrop-sdk.js',
    auth: {
      launchEndpoint: 'POST /api/v1/session/launch',
      signatureHeaders: {
        v1: 'X-HourDrop-Signature: sha256=<HMAC_SHA256(secret, rawBody)>',
        v2: 'X-HourDrop-Signature-V2: t=<ms>,v1=<HMAC_SHA256(secret, timestamp + "." + rawBody)>',
      },
      playerAuth: 'Authorization: Bearer <token> (in-memory only, never localStorage)',
    },
    permissionScopes: {
      wallet: {
        description: 'Delegate balance, debit, credit, and refund to the mother website wallet API.',
        actions: ['balance', 'debit', 'credit', 'refund'],
      },
      fairness: {
        description: 'Delegate seed commitments, client seed updates, rotation, and round seed consumption to the mother website provably fair engine.',
        actions: ['get_seed', 'update_client_seed', 'rotate_seed', 'consume_seed'],
      },
      database: {
        description: 'Persist and query round history & proofs directly in the mother website database.',
        actions: ['record_round', 'get_rounds'],
      },
    },
    envVars: [
      'HOST_CASINO_API_URL',
      'HOST_CASINO_SECRET',
      'HOST_CASINO_PERMISSIONS',
      'WALLET_WEBHOOK_URL',
      'FAIRNESS_WEBHOOK_URL',
      'DB_WEBHOOK_URL',
      'ALLOWED_ORIGINS',
    ],
    endpoints: {
      status: 'GET /api/v1/bridge/status',
      manifest: 'GET /api/v1/bridge/manifest',
      launchSession: 'POST /api/v1/session/launch',
      demoSession: 'POST /api/v1/session/demo',
      wallet: 'GET /api/v1/wallet',
      bet: 'POST /api/v1/bet',
      fairness: 'GET /api/v1/fairness',
      updateClientSeed: 'POST /api/v1/fairness/client-seed',
      rotateSeed: 'POST /api/v1/fairness/rotate',
      verify: 'POST /api/v1/fairness/verify',
      rounds: 'GET /api/v1/rounds',
      adminLogin: 'POST /api/v1/admin/login',
      adminBridgeTest: 'POST /api/v1/admin/bridge/handshake',
    },
    websockets: {
      ludo: '/ws/ludo',
      pokerAndMtt: '/ws/poker',
    },
    games: supportedGames,
  };
}

/** Test-only helper to clear cached handshake state cleanly */
export function _resetHandshakeCacheForTests() {
  cachedHandshake = null;
}
