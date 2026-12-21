import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  callHostWalletWebhook,
  extractBearerSession,
  getAllowedOrigins,
  getWalletMode,
  signSessionToken,
  verifyHostSignature,
  type SessionPayload,
} from './auth.ts';
import {
  atomicWalletAdjust,
  consumeNextNonce,
  ensureUserAndWallet,
  getOrCreateActiveSeed,
  getRecentLedger,
  getRecentRounds,
  getRevealedSeeds,
  getRoundByIdempotencyKey,
  getStorageMode,
  getWalletBalance,
  recordGameRound,
  rotateServerSeed,
  updateClientSeed,
} from './db/neonStore.ts';
import { computeFairDice, verifyCommitment } from './fairness.ts';
import {
  SUPPORTED_GAME_IDS,
  evaluateServerGameRound,
  type SupportedGameId,
} from './gameEngineServer.ts';

const MIN_BET = Number(process.env.MIN_BET || 0.1);
const MAX_BET = Number(process.env.MAX_BET || 10_000);

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const session = extractBearerSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.session = session;
  next();
}

export function createCasinoApiRouter() {
  const router = express.Router();

  // Scoped CORS for allowed crypto casino origins (never wildcard on authenticated routes)
  const allowedOrigins = getAllowedOrigins();
  router.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.length > 0 && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key, X-HourDrop-Signature');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Public integration metadata (no secrets exposed)
  router.get('/meta', (_req, res) => {
    res.json({
      provider: 'HourDrop Studio',
      storageMode: getStorageMode(),
      walletMode: getWalletMode(),
      provablyFair: 'HMAC-SHA256',
      minBet: MIN_BET,
      maxBet: MAX_BET,
      games: SUPPORTED_GAME_IDS,
    });
  });

  /**
   * Issue a guest/demo preview session token (strictly non-real-money unless host launches signed token).
   * Stored ONLY in JS/React memory on the client (never localStorage).
   */
  router.post('/session/demo', async (req, res) => {
    try {
      const requestedCurrency = typeof req.body?.currency === 'string'
        ? req.body.currency.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'USD'
        : 'USD';
      const userId = `demo_${crypto.randomBytes(8).toString('hex')}`;
      const wallet = await ensureUserAndWallet({
        userId,
        username: 'Guest Player',
        currency: requestedCurrency,
        isDemo: true,
        initialBalance: 1000,
      });
      const seed = await getOrCreateActiveSeed(userId);
      const token = signSessionToken({
        userId,
        username: 'Guest Player',
        currency: wallet.currency,
        isDemo: true,
      });
      res.json({
        token,
        user: { id: userId, username: 'Guest Player', isDemo: true, currency: wallet.currency },
        balance: wallet.balance,
        walletMode: getWalletMode(),
        storageMode: getStorageMode(),
        fairness: {
          serverSeedHash: seed.serverSeedHash,
          clientSeed: seed.clientSeed,
          nonce: seed.nonce,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to create session' });
    }
  });

  /**
   * Server-to-server real-money player launch route for the host crypto website (hourdrop.online).
   * Must be signed with X-HourDrop-Signature: sha256=HMAC_SHA256(WALLET_WEBHOOK_SECRET, rawBody).
   */
  router.post('/session/launch', async (req, res) => {
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    if (!verifyHostSignature(rawBody, req.headers['x-hourdrop-signature'] as string | undefined)) {
      res.status(401).json({ error: 'Invalid host signature' });
      return;
    }
    try {
      const externalUserId = String(req.body?.userId || '').trim().slice(0, 128);
      const username = String(req.body?.username || 'Player').trim().slice(0, 64);
      const currency = String(req.body?.currency || 'USDT').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'USDT';
      const initialBalance = Number.isFinite(Number(req.body?.balance)) ? Math.max(0, Number(req.body.balance)) : 0;
      if (!externalUserId) {
        res.status(400).json({ error: 'Missing userId' });
        return;
      }
      const internalId = `ext_${crypto.createHash('sha256').update(externalUserId).digest('hex').slice(0, 24)}`;
      const wallet = await ensureUserAndWallet({
        userId: internalId,
        externalUserId,
        username,
        currency,
        isDemo: false,
        initialBalance,
      });
      await getOrCreateActiveSeed(internalId);
      const token = signSessionToken({
        userId: internalId,
        externalUserId,
        username,
        currency: wallet.currency,
        isDemo: false,
      }, 3600);
      res.json({
        token,
        currency: wallet.currency,
        balance: wallet.balance,
      });
    } catch {
      res.status(500).json({ error: 'Launch session failed' });
    }
  });

  // ─── Wallet & Ledger ───
  router.get('/wallet', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    try {
      const walletMode = getWalletMode();
      let balance = 0;
      if (walletMode === 'webhook' && !session.isDemo && session.externalUserId) {
        const remote = await callHostWalletWebhook({
          action: 'balance',
          externalUserId: session.externalUserId,
          currency: session.currency,
          amount: 0,
          idempotencyKey: `bal_${crypto.randomUUID()}`,
        });
        balance = remote?.balance ?? 0;
      } else {
        const w = await getWalletBalance(session.userId, session.currency);
        balance = w.balance;
      }
      const ledger = await getRecentLedger(session.userId, 20);
      res.json({
        balance,
        currency: session.currency,
        walletMode,
        storageMode: getStorageMode(),
        ledger,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load wallet' });
    }
  });

  // ─── Universal Provably Fair Endpoints (All 8 Games) ───
  router.get('/fairness', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    try {
      const active = await getOrCreateActiveSeed(session.userId);
      const revealed = await getRevealedSeeds(session.userId, 15);
      res.json({
        active: {
          serverSeedHash: active.serverSeedHash,
          clientSeed: active.clientSeed,
          nonce: active.nonce,
          createdAt: active.createdAt,
        },
        revealed: revealed.map((s) => ({
          id: s.id,
          serverSeed: s.serverSeed,
          serverSeedHash: s.serverSeedHash,
          clientSeed: s.clientSeed,
          nonce: s.nonce,
          revealedAt: s.revealedAt,
        })),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load fairness data' });
    }
  });

  router.post('/fairness/client-seed', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const raw = typeof req.body?.clientSeed === 'string' ? req.body.clientSeed.trim() : '';
    if (!raw || raw.length > 64) {
      res.status(400).json({ error: 'Client seed must be 1–64 characters' });
      return;
    }
    try {
      const updated = await updateClientSeed(session.userId, raw);
      res.json({
        active: {
          serverSeedHash: updated.serverSeedHash,
          clientSeed: updated.clientSeed,
          nonce: updated.nonce,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to update client seed' });
    }
  });

  router.post('/fairness/rotate', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const nextClientSeed = typeof req.body?.clientSeed === 'string' ? req.body.clientSeed.trim() : undefined;
    try {
      const { revealed, active } = await rotateServerSeed(session.userId, nextClientSeed);
      res.json({
        revealed: {
          serverSeed: revealed.serverSeed,
          serverSeedHash: revealed.serverSeedHash,
          clientSeed: revealed.clientSeed,
          nonce: revealed.nonce,
          revealedAt: revealed.revealedAt,
        },
        active: {
          serverSeedHash: active.serverSeedHash,
          clientSeed: active.clientSeed,
          nonce: active.nonce,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to rotate server seed' });
    }
  });

  /** Public independent verifier — recomputes commitment hash and exact outcome for ANY game */
  router.post('/fairness/verify', (req, res) => {
    const serverSeed = typeof req.body?.serverSeed === 'string' ? req.body.serverSeed.trim() : '';
    const serverSeedHash = typeof req.body?.serverSeedHash === 'string' ? req.body.serverSeedHash.trim() : '';
    const clientSeed = typeof req.body?.clientSeed === 'string' ? req.body.clientSeed.trim() : '';
    const nonce = Number(req.body?.nonce);
    const gameId = String(req.body?.gameId || 'snakes-ladders') as SupportedGameId;
    const bet = Number.isFinite(Number(req.body?.bet)) ? Math.max(0.1, Number(req.body.bet)) : 1;

    if (!serverSeed || !serverSeedHash || !clientSeed || !Number.isInteger(nonce) || nonce < 0) {
      res.status(400).json({ error: 'Missing required verification fields' });
      return;
    }
    if (!SUPPORTED_GAME_IDS.includes(gameId)) {
      res.status(400).json({ error: 'Unsupported gameId' });
      return;
    }

    const hashValid = verifyCommitment(serverSeed, serverSeedHash);
    if (gameId === 'snakes-ladders' || gameId === 'ludo-arena') {
      const dice = computeFairDice(serverSeed, clientSeed, nonce);
      res.json({
        hashValid,
        gameId,
        hmacHex: dice.hmacHex,
        diceValue: dice.diceValue,
      });
      return;
    }

    try {
      const evaluated = evaluateServerGameRound({
        gameId,
        bet,
        serverSeed,
        clientSeed,
        nonce,
        gameParams: typeof req.body?.params === 'object' && req.body.params ? req.body.params : {},
      });
      res.json({
        hashValid,
        gameId,
        hmacHex: evaluated.hmacHex,
        win: evaluated.win,
        multiplier: evaluated.multiplier,
        outcome: evaluated.outcome,
      });
    } catch {
      res.status(400).json({ error: 'Verification parameters invalid' });
    }
  });

  // ─── Authoritative Atomic Real-Money Bet Settlement (All 8 Games) ───
  router.post('/bet', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const gameId = String(req.body?.gameId || '') as SupportedGameId;
    const amount = Number(req.body?.amount);
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim().length > 0
        ? req.body.idempotencyKey.trim().slice(0, 128)
        : `bet_${crypto.randomUUID()}`;
    const gameParams = typeof req.body?.params === 'object' && req.body.params ? req.body.params : {};

    if (!SUPPORTED_GAME_IDS.includes(gameId)) {
      res.status(400).json({ error: 'Unsupported gameId' });
      return;
    }
    if (!Number.isFinite(amount) || amount < MIN_BET || amount > MAX_BET) {
      res.status(400).json({ error: `Bet amount must be between ${MIN_BET} and ${MAX_BET}` });
      return;
    }

    // Return existing settled round immediately on idempotent retry
    const existingRound = await getRoundByIdempotencyKey(session.userId, idempotencyKey);
    if (existingRound) {
      const w = await getWalletBalance(session.userId, session.currency);
      res.json({
        roundId: existingRound.id,
        gameId: existingRound.gameId,
        currency: existingRound.currency,
        bet: existingRound.betAmount,
        win: existingRound.payoutAmount,
        multiplier: existingRound.multiplier,
        balance: w.balance,
        outcome: existingRound.outcome,
        fairness: {
          serverSeedHash: existingRound.serverSeedHash,
          clientSeed: existingRound.clientSeed,
          nonce: existingRound.nonce,
          hmacHex: existingRound.hmacHex,
        },
        idempotentReplay: true,
      });
      return;
    }

    const roundId = `rnd_${crypto.randomUUID()}`;
    const walletMode = getWalletMode();
    let balanceAfterDebit = 0;

    try {
      // 1. Atomic debit
      if (walletMode === 'webhook' && !session.isDemo && session.externalUserId) {
        const debit = await callHostWalletWebhook({
          action: 'debit',
          externalUserId: session.externalUserId,
          currency: session.currency,
          amount,
          idempotencyKey: `debit_${idempotencyKey}`,
          roundId,
          gameId,
        });
        balanceAfterDebit = debit?.balance ?? 0;
      } else {
        const debit = await atomicWalletAdjust({
          userId: session.userId,
          currency: session.currency,
          txType: 'bet',
          delta: -amount,
          idempotencyKey: `debit_${idempotencyKey}`,
          roundId,
          metadata: { gameId },
        });
        balanceAfterDebit = debit.balance;
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_FUNDS') {
        res.status(402).json({ error: 'Insufficient wallet balance' });
        return;
      }
      res.status(500).json({ error: 'Wallet debit failed' });
      return;
    }

    try {
      // 2. Consume next HMAC-SHA256 nonce and evaluate deterministic outcome
      const { seed, usedNonce } = await consumeNextNonce(session.userId);
      const evaluated = evaluateServerGameRound({
        gameId,
        bet: amount,
        serverSeed: seed.serverSeed,
        clientSeed: seed.clientSeed,
        nonce: usedNonce,
        gameParams,
      });

      // 3. Atomic payout credit if won > 0
      let finalBalance = balanceAfterDebit;
      if (evaluated.win > 0) {
        if (walletMode === 'webhook' && !session.isDemo && session.externalUserId) {
          const credit = await callHostWalletWebhook({
            action: 'credit',
            externalUserId: session.externalUserId,
            currency: session.currency,
            amount: evaluated.win,
            idempotencyKey: `win_${idempotencyKey}`,
            roundId,
            gameId,
          });
          finalBalance = credit?.balance ?? finalBalance + evaluated.win;
        } else {
          const credit = await atomicWalletAdjust({
            userId: session.userId,
            currency: session.currency,
            txType: 'win',
            delta: evaluated.win,
            idempotencyKey: `win_${idempotencyKey}`,
            roundId,
            metadata: { gameId, multiplier: evaluated.multiplier },
          });
          finalBalance = credit.balance;
        }
      }

      // 4. Persist immutable round proof record
      await recordGameRound({
        id: roundId,
        userId: session.userId,
        gameId,
        currency: session.currency,
        betAmount: amount,
        payoutAmount: evaluated.win,
        multiplier: evaluated.multiplier,
        seedId: seed.id,
        serverSeedHash: seed.serverSeedHash,
        clientSeed: seed.clientSeed,
        nonce: usedNonce,
        hmacHex: evaluated.hmacHex,
        params: gameParams,
        outcome: evaluated.outcome,
        status: 'settled',
        idempotencyKey,
        createdAt: new Date().toISOString(),
      });

      res.json({
        roundId,
        gameId,
        currency: session.currency,
        bet: amount,
        win: evaluated.win,
        multiplier: evaluated.multiplier,
        balance: finalBalance,
        outcome: evaluated.outcome,
        fairness: {
          serverSeedHash: seed.serverSeedHash,
          clientSeed: seed.clientSeed,
          nonce: usedNonce,
          hmacHex: evaluated.hmacHex,
        },
      });
    } catch {
      // Automatic refund on engine error so players never lose debited funds
      try {
        if (walletMode === 'webhook' && !session.isDemo && session.externalUserId) {
          await callHostWalletWebhook({
            action: 'refund',
            externalUserId: session.externalUserId,
            currency: session.currency,
            amount,
            idempotencyKey: `refund_${idempotencyKey}`,
            roundId,
            gameId,
          });
        } else {
          await atomicWalletAdjust({
            userId: session.userId,
            currency: session.currency,
            txType: 'refund',
            delta: amount,
            idempotencyKey: `refund_${idempotencyKey}`,
            roundId,
            metadata: { gameId, reason: 'settlement_error' },
          });
        }
      } catch {
        // log only internally
      }
      res.status(500).json({ error: 'Round settlement failed; bet refunded' });
    }
  });

  // ─── Round History with Proof Metadata ───
  router.get('/rounds', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    try {
      const rounds = await getRecentRounds(session.userId, 30);
      res.json({ rounds });
    } catch {
      res.status(500).json({ error: 'Failed to load rounds' });
    }
  });

  return router;
}
