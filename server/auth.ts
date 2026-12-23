import crypto from 'node:crypto';
import type { Request } from 'express';
import type { BridgeScopes } from './hostBridge.ts';

// Ephemeral fallback when CASINO_JWT_SECRET is unset (local preview only).
// Always configure CASINO_JWT_SECRET in Render Environment Variables for production.
const RUNTIME_SESSION_SECRET =
  process.env.CASINO_JWT_SECRET && process.env.CASINO_JWT_SECRET.trim().length >= 16
    ? process.env.CASINO_JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export interface SessionPayload {
  userId: string;
  username: string;
  currency: string;
  isDemo: boolean;
  externalUserId?: string | null;
  scopes?: BridgeScopes;
  /** Bound when launched via multi-operator Game Provider API (never contains apiSecret!) */
  operatorId?: string;
  operatorName?: string;
  /** When true, real-money session NEVER falls back to local demo wallet/fairness/database */
  strictHostOnly?: boolean;
  callbackBaseUrl?: string;
  callbackUrls?: {
    wallet?: string;
    fairness?: string;
    database?: string;
  };
  exp: number;
}

function base64UrlEncode(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

function base64UrlDecode(str: string): string {
  return Buffer.from(str, 'base64url').toString('utf8');
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 86_400): string {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = base64UrlEncode(JSON.stringify(full));
  const sig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as SessionPayload;
    if (!parsed.userId || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerSession(req: Request): SessionPayload | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return verifySessionToken(token);
}

/**
 * Verifies server-to-server HMAC-SHA256 signatures from the mother casino platform
 * when issuing a real-money player launch token via POST /api/v1/session/launch.
 * Accepts either v2 timestamped header (X-HourDrop-Signature-V2: t=<ms>,v1=<hex>)
 * or legacy v1 header (X-HourDrop-Signature: sha256=<hex>).
 */
export function verifyHostSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  signatureV2Header?: string | undefined
): boolean {
  const secret = (process.env.HOST_CASINO_SECRET || process.env.WALLET_WEBHOOK_SECRET || '').trim();
  if (!secret) return false;

  if (signatureV2Header) {
    const parts = Object.fromEntries(
      signatureV2Header.split(',').map((kv) => {
        const idx = kv.indexOf('=');
        return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ['', ''];
      })
    );
    const ts = Number(parts.t);
    const v1 = parts.v1 || '';
    if (Number.isFinite(ts) && v1 && Math.abs(Date.now() - ts) <= 5 * 60_000) {
      const expectedV2 = crypto.createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
      const a = Buffer.from(v1, 'hex');
      const b = Buffer.from(expectedV2, 'hex');
      if (a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b)) {
        return true;
      }
    }
  }

  if (!signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(signatureHeader.replace(/^sha256=/i, ''), 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function isBlockedWebhookHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '169.254.169.254') return true;
  if (h.startsWith('10.') || h.startsWith('192.168.') || h.endsWith('.internal')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

export function getWalletMode(): 'webhook' | 'neon-postgres' | 'memory-preview' {
  const hasSecret = Boolean((process.env.HOST_CASINO_SECRET || process.env.WALLET_WEBHOOK_SECRET || '').trim());
  const hasWalletEndpoint = Boolean(
    (process.env.WALLET_WEBHOOK_URL || '').trim() || (process.env.HOST_CASINO_API_URL || '').trim()
  );
  if (hasSecret && hasWalletEndpoint) {
    return 'webhook';
  }
  return process.env.DATABASE_URL ? 'neon-postgres' : 'memory-preview';
}

/**
 * Calls the host crypto website's seamless wallet webhook (if configured via env vars).
 * Uses strict HMAC-SHA256 request signing and blocks private/metadata hosts.
 */
export async function callHostWalletWebhook(payload: {
  action: 'balance' | 'debit' | 'credit' | 'refund';
  externalUserId: string;
  currency: string;
  amount: number;
  idempotencyKey: string;
  roundId?: string;
  gameId?: string;
}): Promise<{ balance: number } | null> {
  const baseUrl = process.env.WALLET_WEBHOOK_URL;
  const secret = process.env.WALLET_WEBHOOK_SECRET;
  if (!baseUrl || !secret) return null;

  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error('Invalid WALLET_WEBHOOK_URL configuration');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('WALLET_WEBHOOK_URL must use http or https');
  }
  if (process.env.NODE_ENV === 'production' && isBlockedWebhookHost(parsed.hostname)) {
    throw new Error('Blocked private host in WALLET_WEBHOOK_URL');
  }

  const body = JSON.stringify({ ...payload, timestamp: Date.now() });
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-HourDrop-Signature': `sha256=${signature}`,
        'Idempotency-Key': payload.idempotencyKey,
      },
      body,
      signal: controller.signal,
    });
    if (res.status === 402 || res.status === 409) {
      throw new Error('INSUFFICIENT_FUNDS');
    }
    if (!res.ok) {
      throw new Error(`Host wallet webhook error (${res.status})`);
    }
    const json = (await res.json()) as { balance?: number };
    if (typeof json.balance !== 'number' || !Number.isFinite(json.balance)) {
      throw new Error('Invalid balance response from host wallet');
    }
    return { balance: json.balance };
  } finally {
    clearTimeout(timeout);
  }
}

export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS || '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
