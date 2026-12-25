/**
 * Live engine for HourDrop (hourdrop.online).
 *
 * HourDrop keeps the wallet and the provably fair seeds. For a studio slot that HourDrop has no maths for, it sends
 * this server the round's HMAC (HMAC_SHA256(serverSeed, `${clientSeed}:${nonce}:0`), which never reveals the seed)
 * and gets back the whole round. The round is a pure function of that HMAC, so anyone can replay it once the seed
 * is revealed. Every slot package in src/slots is listed here automatically, so a new slot shows up on HourDrop
 * as soon as the studio is deployed.
 *
 *   GET  /api/v1/live/games     the games HourDrop may offer, with title and max win
 *   POST /api/v1/live/evaluate  { gameId, roundHex, clientSeed, nonce } -> { gameId, multiplier, maxWin, round }
 *
 * When LIVE_ENGINE_SECRET is set, evaluate calls must carry
 * X-HourDrop-Signature-V2: t=<unix_ms>,v1=<HMAC_SHA256(secret, `${t}.${rawBody}`)>.
 */
import { Router, type Request } from 'express';
import { evaluateLiveRound, listLiveGames, signatureOk } from './liveEngine.ts';

export function createLiveEngineRouter(opts: { secret?: string; now?: () => number } = {}): Router {
  const router = Router();
  const secret = (opts.secret ?? process.env.LIVE_ENGINE_SECRET ?? '').trim();
  const now = opts.now ?? Date.now;

  router.get('/live/games', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ games: listLiveGames() });
  });

  router.post('/live/evaluate', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const raw = (req as Request & { rawBody?: string }).rawBody ?? '';
    if (secret && !signatureOk(req.headers['x-hourdrop-signature-v2'], raw, secret, now())) {
      res.status(401).json({ error: 'Bad or missing signature.' });
      return;
    }
    try {
      res.json(evaluateLiveRound((req.body ?? {}) as Record<string, unknown>));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bad request.' });
    }
  });

  return router;
}
