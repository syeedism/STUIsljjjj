/**
 * Live engine for HourDrop (hourdrop.online): plays one studio slot round from HourDrop's round HMAC.
 * Pure, no express, so it can be tested on its own. See liveEngineApi.ts for the routes.
 */
import crypto from 'node:crypto';
import { GUIDE_MATH, GUIDE_META, GUIDE_SLOT_IDS, isGuideSlot } from '../src/slots/index.ts';
import { createSeededRng } from './fairness.ts';

export const SIGNATURE_WINDOW_MS = 5 * 60 * 1000;

export interface LiveGame {
  id: string;
  title: string;
  maxWin: number;
  rtp: string;
  gridLabel: string;
}

export function listLiveGames(): LiveGame[] {
  return GUIDE_SLOT_IDS.map((id) => {
    const m = GUIDE_META[id];
    return { id, title: m.title, maxWin: m.maxWin, rtp: m.rtp, gridLabel: m.gridLabel };
  });
}

/** Plays one whole round from HourDrop's round HMAC. Throws on bad input. */
export function evaluateLiveRound(input: { gameId: unknown; roundHex: unknown; clientSeed: unknown; nonce: unknown }) {
  const gameId = String(input.gameId ?? '');
  if (!isGuideSlot(gameId)) throw new Error('Unknown game.');
  const roundHex = String(input.roundHex ?? '');
  if (!/^[0-9a-f]{64}$/.test(roundHex)) throw new Error('roundHex must be 64 lowercase hex characters.');
  const clientSeed = String(input.clientSeed ?? '');
  if (!clientSeed || clientSeed.length > 128) throw new Error('clientSeed must be 1 to 128 characters.');
  const nonce = Number(input.nonce);
  if (!Number.isSafeInteger(nonce) || nonce < 0) throw new Error('nonce must be a whole number of 0 or more.');

  const maxWin = GUIDE_META[gameId].maxWin;
  const round = GUIDE_MATH[gameId](createSeededRng(roundHex, clientSeed, nonce).next);
  const multiplier = Math.min(maxWin, Math.max(0, Number(round.totalMultiple) || 0));
  return { gameId, multiplier, maxWin, round };
}

/** Checks X-HourDrop-Signature-V2: t=<unix_ms>,v1=<HMAC_SHA256(secret, `${t}.${rawBody}`)> */
export function signatureOk(headerValue: unknown, rawBody: string, secret: string, now: number): boolean {
  const header = String(headerValue || '');
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.trim().split('=') as [string, string]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(now - t) > SIGNATURE_WINDOW_MS) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest();
  const given = Buffer.from(String(parts.v1 || ''), 'hex');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}
