import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

const ADMIN_SIGNING_SECRET =
  process.env.CASINO_JWT_SECRET || crypto.randomBytes(32).toString('hex');

const DEFAULT_ADMIN_USERNAME = 'syeedism';
// Salted scrypt hash fallback so no plaintext password appears in source code.
// Override in production via ADMIN_USERNAME and ADMIN_PASSWORD_HASH (or ADMIN_PASSWORD) env vars.
const DEFAULT_ADMIN_PASSWORD_HASH =
  'hd_admin_salt_v1_9f4e:ea2f7cad69fcb5fe8d89ef4f2ffc2f9fae12b004d61b7d5b4b6200b9fffc10e94e3df32428955200154c7ffe2e1006c2c02df9a8c5535ec4da14da95cfeb0f91';

const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const attemptsByIp = new Map<string, { count: number; resetAt: number }>();

export interface AdminSessionPayload {
  sub: string;
  role: 'admin';
  iat: number;
  exp: number;
}

export interface AuthedAdminRequest extends Request {
  admin?: AdminSessionPayload;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function hashPasswordScrypt(password: string, salt?: string): string {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return `${actualSalt}:${hash}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function getAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || DEFAULT_ADMIN_USERNAME).trim();
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const expectedUser = getAdminUsername();
  const userBuf = Buffer.from(username.trim(), 'utf8');
  const expUserBuf = Buffer.from(expectedUser, 'utf8');
  const userMatch =
    userBuf.length === expUserBuf.length && crypto.timingSafeEqual(userBuf, expUserBuf);

  let passMatch = false;
  const envHash = process.env.ADMIN_PASSWORD_HASH;
  const envPlain = process.env.ADMIN_PASSWORD;

  if (envHash && envHash.includes(':')) {
    passMatch = verifyPasswordScrypt(password, envHash);
  } else if (envPlain && envPlain.length > 0) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPlain, 'utf8');
    passMatch = a.length === b.length && crypto.timingSafeEqual(a, b);
  } else {
    passMatch = verifyPasswordScrypt(password, DEFAULT_ADMIN_PASSWORD_HASH);
  }

  return userMatch && passMatch;
}

export function checkAdminLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const rec = attemptsByIp.get(ip);
  if (!rec || rec.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (rec.count >= LOGIN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((rec.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordAdminLoginFailure(ip: string): void {
  const now = Date.now();
  const rec = attemptsByIp.get(ip);
  if (!rec || rec.resetAt <= now) {
    attemptsByIp.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

export function clearAdminLoginFailures(ip: string): void {
  attemptsByIp.delete(ip);
}

export function signAdminToken(username: string, ttlSeconds = 8 * 3600): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    sub: username,
    role: 'admin',
    iat: now,
    exp: now + ttlSeconds,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', ADMIN_SIGNING_SECRET)
    .update(`admin.${encoded}`)
    .digest();
  return `adm_${encoded}.${base64UrlEncode(sig)}`;
}

export function verifyAdminToken(token: string): AdminSessionPayload | null {
  if (!token.startsWith('adm_')) return null;
  const raw = token.slice(4);
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = base64UrlEncode(
    crypto.createHmac('sha256', ADMIN_SIGNING_SECRET).update(`admin.${encoded}`).digest()
  );
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as AdminSessionPayload;
    if (parsed.role !== 'admin' || !parsed.sub || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function requireAdminAuth(req: AuthedAdminRequest, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }
  const session = verifyAdminToken(auth.slice(7).trim());
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired admin session' });
    return;
  }
  req.admin = session;
  next();
}
