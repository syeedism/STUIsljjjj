import { Router } from 'express';
import { submitPartnerRequest } from './partnerRequests.ts';

const WINDOW_MS = 60 * 60 * 1000;
const PER_WINDOW = 5;

export function createPartnerApiRouter(): Router {
  const router = Router();
  const seen = new Map<string, { count: number; until: number }>();

  router.post('/partners/requests', (req, res) => {
    // Behind the host's proxy the last forwarded address is the one the proxy saw
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',').pop()!.trim();
    const now = Date.now();
    if (seen.size > 5000) seen.clear();
    const entry = seen.get(ip);
    const current = entry && entry.until > now ? entry : { count: 0, until: now + WINDOW_MS };
    if (current.count >= PER_WINDOW) {
      res.status(429).json({ error: 'Too many requests. Please try again in an hour.' });
      return;
    }
    seen.set(ip, { ...current, count: current.count + 1 });
    try {
      const { id, status } = submitPartnerRequest((req.body ?? {}) as Record<string, unknown>);
      res.status(201).json({ id, status });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Request failed' });
    }
  });

  return router;
}
