/**
 * Client-side API bridge for HourDrop Studio's real-money wallet & universal HMAC-SHA256 provably fair engine.
 * Security rule: Bearer session token is kept strictly in JS/React memory (never localStorage or sessionStorage).
 */

export interface FairnessActive {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  createdAt?: string;
}

export interface RevealedSeed {
  id?: string;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  revealedAt: string | null;
}

export interface WalletSnapshot {
  balance: number;
  currency: string;
  sessionMode?: 'demo' | 'provider' | 'local';
  operatorName?: string | null;
  strictHostOnly?: boolean;
  walletMode: 'host' | 'demo' | 'webhook' | 'neon-postgres' | 'memory-preview';
  storageMode: 'host' | 'memory-demo' | 'neon-postgres' | 'memory-preview';
}

export interface VerifiedRoundRecord {
  id: string;
  gameId: string;
  currency: string;
  betAmount: number;
  payoutAmount: number;
  multiplier: number;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  hmacHex: string;
  createdAt: string;
}

// Held strictly in JS module memory (never written to localStorage/sessionStorage)
let sessionToken: string | null = null;
let disconnectHandler: ((message: string) => void) | null = null;

export function setProviderDisconnectHandler(fn: ((message: string) => void) | null) {
  disconnectHandler = fn;
}

function notifyIfDisconnected(status: number, body: { disconnected?: boolean; error?: string }) {
  if (body?.disconnected || status === 503) {
    disconnectHandler?.(body?.error || 'Mother casino API disconnected. Play is paused until reconnected.');
  }
}

export function setInMemorySessionToken(token: string | null) {
  sessionToken = token;
}

export function getInMemorySessionToken(): string | null {
  return sessionToken;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  return headers;
}

/**
 * Ensures an active in-memory Bearer token exists.
 * - Direct visitors run cleanly in Demo Mode (zero database needed).
 * - Mother-casino launches pass `?token=...`, which is consumed into memory and stripped from the URL.
 */
export async function ensureCasinoSession(preferredCurrency = 'USD'): Promise<{
  token: string;
  balance: number;
  currency: string;
  sessionMode?: 'demo' | 'provider' | 'local';
  operatorName?: string | null;
  strictHostOnly?: boolean;
  walletMode: WalletSnapshot['walletMode'];
  storageMode: WalletSnapshot['storageMode'];
  fairness?: FairnessActive;
} | null> {
  try {
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('token');
    if (urlToken) {
      sessionToken = urlToken.trim();
      params.delete('token');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', next);
      const w = await fetchWalletSnapshot();
      const f = await fetchFairnessState();
      if (w) {
        return {
          token: sessionToken,
          balance: w.balance,
          currency: w.currency,
          sessionMode: w.sessionMode,
          operatorName: w.operatorName,
          strictHostOnly: w.strictHostOnly,
          walletMode: w.walletMode,
          storageMode: w.storageMode,
          fairness: f?.active,
        };
      }
      // Never silently fall back to Demo Mode when an explicit host launch token fails!
      disconnectHandler?.('Could not verify your session with the mother casino API.');
      return null;
    }

    if (sessionToken) {
      const w = await fetchWalletSnapshot();
      if (w) {
        return {
          token: sessionToken,
          balance: w.balance,
          currency: w.currency,
          sessionMode: w.sessionMode,
          operatorName: w.operatorName,
          strictHostOnly: w.strictHostOnly,
          walletMode: w.walletMode,
          storageMode: w.storageMode,
        };
      }
    }

    const res = await fetch('/api/v1/session/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency: preferredCurrency }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    sessionToken = data.token;
    return { ...data, sessionMode: 'demo' };
  } catch {
    return null;
  }
}

export async function fetchWalletSnapshot(): Promise<WalletSnapshot | null> {
  if (!sessionToken) return null;
  const res = await fetch('/api/v1/wallet', { headers: authHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    notifyIfDisconnected(res.status, err);
    return null;
  }
  return res.json();
}

export async function fetchFairnessState(): Promise<{
  active: FairnessActive;
  revealed: RevealedSeed[];
} | null> {
  if (!sessionToken) return null;
  const res = await fetch('/api/v1/fairness', { headers: authHeaders() });
  if (!res.ok) return null;
  return res.json();
}

export async function updateClientSeedApi(clientSeed: string): Promise<FairnessActive | null> {
  if (!sessionToken) return null;
  const res = await fetch('/api/v1/fairness/client-seed', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ clientSeed }),
  });
  if (!res.ok) throw new Error('Failed to update client seed');
  const json = await res.json();
  return json.active;
}

export async function rotateServerSeedApi(clientSeed?: string): Promise<{
  revealed: RevealedSeed;
  active: FairnessActive;
}> {
  const res = await fetch('/api/v1/fairness/rotate', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ clientSeed }),
  });
  if (!res.ok) throw new Error('Failed to rotate server seed');
  return res.json();
}

export async function verifyRoundApi(params: {
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  gameId: string;
  bet?: number;
  params?: Record<string, unknown>;
}): Promise<{
  hashValid: boolean;
  gameId: string;
  hmacHex: string;
  diceValue?: number;
  win?: number;
  multiplier?: number;
  outcome?: Record<string, unknown>;
}> {
  const res = await fetch('/api/v1/fairness/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Verification failed' }));
    throw new Error(err.error || 'Verification failed');
  }
  return res.json();
}

export async function fetchVerifiedRounds(): Promise<VerifiedRoundRecord[]> {
  if (!sessionToken) return [];
  const res = await fetch('/api/v1/rounds', { headers: authHeaders() });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.rounds) ? data.rounds : [];
}

/**
 * Places a server-authoritative real-money / provably-fair bet with a unique idempotency key.
 * Returns updated balance, outcome payload, and HMAC-SHA256 proof.
 */
export async function placeServerBet(params: {
  gameId: string;
  amount: number;
  gameParams?: Record<string, unknown>;
}): Promise<{
  roundId: string;
  balance: number;
  win: number;
  multiplier: number;
  outcome: Record<string, unknown>;
  fairness: { serverSeedHash: string; clientSeed: string; nonce: number; hmacHex: string };
}> {
  const idempotencyKey =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const res = await fetch('/api/v1/bet', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      gameId: params.gameId,
      amount: params.amount,
      idempotencyKey,
      params: params.gameParams ?? {},
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Bet rejected' }));
    notifyIfDisconnected(res.status, err);
    throw new Error(err.error || 'Bet rejected');
  }
  return res.json();
}
