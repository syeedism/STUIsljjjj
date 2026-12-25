import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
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
  type GameRoundRecord,
} from './db/neonStore.ts';
import { computeFairDice, verifyCommitment } from './fairness.ts';
import {
  SUPPORTED_GAME_IDS,
  evaluateServerGameRound,
  type SupportedGameId,
} from './gameEngineServer.ts';
import { sanitizeBetParams } from './betParams.ts';
import {
  bridgeDbGetRounds,
  bridgeDbRecordRound,
  bridgeFairnessConsume,
  bridgeFairnessGet,
  bridgeFairnessRotate,
  bridgeFairnessUpdateClientSeed,
  bridgeWalletAction,
  buildPortableApiManifest,
  getBridgeSecret,
  getHostBridgePublicStatus,
  performTargetHandshake,
  resolveEffectiveScopes,
  validateExternalWebhookUrl,
  type BridgeScopes,
  type BridgeTarget,
} from './hostBridge.ts';
import {
  getAllOperatorAllowedOrigins,
  getOperatorByApiKey,
  getOperatorById,
  recordOperatorLaunch,
  verifySecretSignature,
  type ProviderOperator,
} from './providerOperators.ts';

const MIN_BET = Number(process.env.MIN_BET || 0.1);
const MAX_BET = Number(process.env.MAX_BET || 10_000);

const PROVIDER_GAME_CATALOG = [
  { id: 'iron-megaways', title: 'Iron Verdict', category: 'slots', engine: 'megaways', grid: '6x(2-7)+Tracker', maxWin: '20000x' },
  { id: 'solar-hive', title: 'Solar Hive', category: 'slots', engine: 'hexagonal', grid: '19-Hex Honeycomb', maxWin: '15000x' },
  { id: 'vault-breaker', title: 'Vault Breaker', category: 'slots', engine: 'holdnwin', grid: '5x3 Cash Vault', maxWin: '5000x' },
  { id: 'forge-reactor', title: 'Forge Reactor', category: 'slots', engine: 'reactor', grid: '7x7 Charge Meter', maxWin: '12000x' },
  { id: 'neon-drum', title: 'Neon Drum', category: 'slots', engine: 'drum', grid: '3x3 + x100 Drum', maxWin: '10000x' },
  { id: 'spore-canopy', title: 'Spore Canopy', category: 'slots', engine: 'cluster', grid: '5x5 Clusters', maxWin: '5000x' },
  { id: 'abyssal-vault', title: 'Abyssal Vault', category: 'slots', engine: 'cluster', grid: '6x5 Clusters', maxWin: '5000x' },
  { id: 'duskwind-lanterns', title: 'Duskwind Lanterns', category: 'slots', engine: 'ways', grid: '5x4 1024 Ways', maxWin: '5000x' },
  { id: 'reefline-rush', title: 'Reefline Rush', category: 'slots', engine: 'ways', grid: '6 Reels · 117,649 Ways', maxWin: '10000x' },
  { id: 'frostvein-ways', title: 'Frostvein Ways', category: 'slots', engine: 'ways', grid: '6 Reels · 117,649 Ways', maxWin: '5000x' },
  { id: 'brassbell-vault', title: 'Brassbell Vault', category: 'slots', engine: 'holdnwin', grid: '5x3 Hold & Win', maxWin: '3000x' },
  { id: 'emberforge-coins', title: 'Emberforge Coins', category: 'slots', engine: 'holdnwin', grid: '5x3 to 5x6 Hold & Win', maxWin: '4000x' },
  { id: 'starfall-spire', title: 'Starfall Spire', category: 'slots', engine: 'cluster', grid: '6x5 Pays Anywhere', maxWin: '5000x' },
  { id: 'golden-keno', title: 'Golden Keno', category: 'keno', engine: 'keno', grid: '20/30/40/50/60/70 Tiles', maxWin: '25000x' },
  { id: 'snakes-ladders', title: 'Snakes & Ladders', category: 'board', engine: 'provably-fair', grid: '10x10 Board', maxWin: '50x' },
  { id: 'ludo-arena', title: 'Ludo Arena', category: 'multiplayer', engine: 'multiplayer', grid: '15x15 Live Rooms', maxWin: '4x Pot' },
  { id: 'poker-arena', title: 'Phenom Poker Room', category: 'poker', engine: 'multi-table-poker', grid: 'Cash + MTT Tables', maxWin: 'Uncapped' },
] as const;

// Bets being settled, or whose payout needs manual reconciliation (user-scoped keys)
const openBets = new Set<string>();

// Bounded replay cache for bets whose proof is not stored locally
const hostIdempotencyCache = new Map<string, { round: GameRoundRecord; balance: number; ts: number }>();
const HOST_IDEMPOTENCY_MAX = 5000;

function rememberHostRound(cacheKey: string, round: GameRoundRecord, balance: number) {
  if (hostIdempotencyCache.size >= HOST_IDEMPOTENCY_MAX) {
    const oldestKey = hostIdempotencyCache.keys().next().value;
    if (oldestKey) hostIdempotencyCache.delete(oldestKey);
  }
  hostIdempotencyCache.set(cacheKey, { round, balance, ts: Date.now() });
}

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

function safeOriginOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function pickAllowedCallbackUrl(
  requested: unknown,
  registered: string | null
): string | null {
  const reqUrl = typeof requested === 'string' && requested.trim() ? requested.trim().replace(/\/+$/, '') : null;
  if (!reqUrl) return registered;
  // Validate format & SSRF rules immediately
  validateExternalWebhookUrl(reqUrl);
  // If operator registered a fixed origin, prevent overriding to an unrelated host
  if (registered) {
    const regOrigin = safeOriginOf(registered);
    const reqOrigin = safeOriginOf(reqUrl);
    if (regOrigin && reqOrigin && regOrigin !== reqOrigin) {
      throw new Error('CALLBACK_ORIGIN_MISMATCH');
    }
  }
  return reqUrl;
}

interface LaunchAuthority {
  kind: 'operator' | 'legacy';
  operator?: ProviderOperator;
  operatorId?: string;
  operatorName: string;
  secret: string;
  callbackBaseUrl: string | null;
  callbackUrls: { wallet?: string; fairness?: string; database?: string };
  maxScopes: BridgeScopes;
}

function resolveLaunchAuthority(
  req: Request,
  rawBody: string
): { authority?: LaunchAuthority; status?: number; error?: string } {
  const apiKey = (req.headers['x-hourdrop-api-key'] as string | undefined)?.trim();
  const sigV1 = req.headers['x-hourdrop-signature'] as string | undefined;
  const sigV2 = req.headers['x-hourdrop-signature-v2'] as string | undefined;

  // Multi-operator provider authority (recommended, zero database required)
  if (apiKey) {
    const op = getOperatorByApiKey(apiKey);
    if (!op) {
      return { status: 401, error: 'Unknown provider API key' };
    }
    if (!op.active) {
      return { status: 403, error: 'Operator authority is paused or revoked' };
    }
    if (!verifySecretSignature(op.apiSecret, rawBody, sigV1, sigV2)) {
      return { status: 401, error: 'Invalid operator HMAC signature' };
    }

    try {
      const callbackBaseUrl = pickAllowedCallbackUrl(req.body?.callbackBaseUrl, op.callbackBaseUrl);
      const walletUrl = pickAllowedCallbackUrl(req.body?.walletUrl, op.walletUrl) ?? undefined;
      const fairnessUrl = pickAllowedCallbackUrl(req.body?.fairnessUrl, op.fairnessUrl) ?? undefined;
      const databaseUrl = pickAllowedCallbackUrl(req.body?.databaseUrl, op.databaseUrl) ?? undefined;

      return {
        authority: {
          kind: 'operator',
          operator: op,
          operatorId: op.operatorId,
          operatorName: op.name,
          secret: op.apiSecret,
          callbackBaseUrl,
          callbackUrls: { wallet: walletUrl, fairness: fairnessUrl, database: databaseUrl },
          maxScopes: { ...op.permissions },
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid callback URL';
      return { status: 400, error: msg === 'CALLBACK_ORIGIN_MISMATCH' ? 'Callback URL does not match registered operator domain' : msg };
    }
  }

  // Legacy single-host shared secret fallback (HOST_CASINO_SECRET / WALLET_WEBHOOK_SECRET)
  if (!verifyHostSignature(rawBody, sigV1, sigV2)) {
    return { status: 401, error: 'Missing X-HourDrop-API-Key or invalid host signature' };
  }

  try {
    const envBase = (process.env.HOST_CASINO_API_URL || '').trim().replace(/\/+$/, '') || null;
    const callbackBaseUrl = pickAllowedCallbackUrl(req.body?.callbackBaseUrl, envBase);
    const walletUrl = pickAllowedCallbackUrl(req.body?.walletUrl, (process.env.WALLET_WEBHOOK_URL || '').trim() || null) ?? undefined;
    const fairnessUrl = pickAllowedCallbackUrl(req.body?.fairnessUrl, (process.env.FAIRNESS_WEBHOOK_URL || '').trim() || null) ?? undefined;
    const databaseUrl = pickAllowedCallbackUrl(req.body?.databaseUrl, (process.env.DB_WEBHOOK_URL || '').trim() || null) ?? undefined;

    return {
      authority: {
        kind: 'legacy',
        operatorName: String(req.body?.siteName || 'Mother Casino').slice(0, 64),
        secret: getBridgeSecret(),
        callbackBaseUrl,
        callbackUrls: { wallet: walletUrl, fairness: fairnessUrl, database: databaseUrl },
        maxScopes: {
          wallet: Boolean(callbackBaseUrl || walletUrl),
          fairness: Boolean(callbackBaseUrl || fairnessUrl),
          database: Boolean(callbackBaseUrl || databaseUrl),
        },
      },
    };
  } catch (err) {
    return { status: 400, error: err instanceof Error ? err.message : 'Invalid callback URL' };
  }
}

/**
 * Resolves the live mother-casino bridge target for an authenticated player session.
 * Throws OPERATOR_REVOKED if the operator was paused/deleted in the Admin Console.
 */
function resolveSessionConnection(session: SessionPayload): {
  scopes: BridgeScopes;
  target: BridgeTarget | null;
  strictHostOnly: boolean;
  operatorName: string | null;
} {
  if (session.isDemo || !session.externalUserId) {
    return {
      scopes: { wallet: false, fairness: false, database: false },
      target: null,
      strictHostOnly: false,
      operatorName: null,
    };
  }

  // Operator-bound multi-tenant session (zero DB needed!)
  if (session.operatorId) {
    const op = getOperatorById(session.operatorId);
    if (!op || !op.active) {
      throw new Error('OPERATOR_REVOKED');
    }
    const target: BridgeTarget = {
      apiUrl: session.callbackBaseUrl ?? op.callbackBaseUrl,
      walletUrl: session.callbackUrls?.wallet ?? op.walletUrl,
      fairnessUrl: session.callbackUrls?.fairness ?? op.fairnessUrl,
      databaseUrl: session.callbackUrls?.database ?? op.databaseUrl,
      secret: op.apiSecret,
      operatorId: op.operatorId,
    };
    const scopes: BridgeScopes = {
      wallet: Boolean(session.scopes?.wallet && op.permissions.wallet && (target.apiUrl || target.walletUrl)),
      fairness: Boolean(session.scopes?.fairness && op.permissions.fairness && (target.apiUrl || target.fairnessUrl)),
      database: Boolean(session.scopes?.database && op.permissions.database && (target.apiUrl || target.databaseUrl)),
    };
    return {
      scopes,
      target,
      strictHostOnly: Boolean(session.strictHostOnly),
      operatorName: op.name,
    };
  }

  // Legacy single-host session bound via callbackBaseUrl or env vars
  if (session.callbackBaseUrl || session.strictHostOnly) {
    const secret = getBridgeSecret();
    if (!secret) {
      throw new Error('HOST_DISCONNECTED');
    }
    const target: BridgeTarget = {
      apiUrl: session.callbackBaseUrl ?? ((process.env.HOST_CASINO_API_URL || '').trim() || null),
      walletUrl: session.callbackUrls?.wallet ?? ((process.env.WALLET_WEBHOOK_URL || '').trim() || null),
      fairnessUrl: session.callbackUrls?.fairness ?? ((process.env.FAIRNESS_WEBHOOK_URL || '').trim() || null),
      databaseUrl: session.callbackUrls?.database ?? ((process.env.DB_WEBHOOK_URL || '').trim() || null),
      secret,
    };
    return {
      scopes: {
        wallet: Boolean(session.scopes?.wallet),
        fairness: Boolean(session.scopes?.fairness),
        database: Boolean(session.scopes?.database),
      },
      target,
      strictHostOnly: Boolean(session.strictHostOnly),
      operatorName: session.operatorName ?? 'Mother Casino',
    };
  }

  const scopes = resolveEffectiveScopes(session.scopes);
  const envTarget: BridgeTarget | null = getBridgeSecret()
    ? {
        apiUrl: (process.env.HOST_CASINO_API_URL || '').trim() || null,
        walletUrl: (process.env.WALLET_WEBHOOK_URL || '').trim() || null,
        fairnessUrl: (process.env.FAIRNESS_WEBHOOK_URL || '').trim() || null,
        databaseUrl: (process.env.DB_WEBHOOK_URL || '').trim() || null,
        secret: getBridgeSecret(),
      }
    : null;
  return {
    scopes,
    target: envTarget,
    strictHostOnly: false,
    operatorName: null,
  };
}

function respondBridgeFailure(res: Response, err: unknown, fallbackMessage: string) {
  const msg = err instanceof Error ? err.message : '';
  if (msg === 'OPERATOR_REVOKED' || msg === 'HOST_PERMISSION_DENIED') {
    res.status(403).json({
      error: 'Mother casino authority disconnected or revoked. Play is paused.',
      disconnected: true,
    });
    return;
  }
  if (msg === 'INSUFFICIENT_FUNDS') {
    res.status(402).json({ error: 'Insufficient wallet balance on mother casino' });
    return;
  }
  res.status(503).json({
    error: fallbackMessage,
    disconnected: true,
  });
}

export function createCasinoApiRouter() {
  const router = express.Router();

  // Dynamic CORS for allowed mother casino origins (env allowlist + active registered operators)
  router.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowlist = new Set([...getAllowedOrigins(), ...getAllOperatorAllowedOrigins()]);
    if (origin && allowlist.size > 0 && allowlist.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, Idempotency-Key, X-HourDrop-API-Key, X-HourDrop-Signature, X-HourDrop-Signature-V2, X-HourDrop-Timestamp'
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Public provider catalog for mother casinos (zero secrets)
  router.get('/provider/games', (_req, res) => {
    res.json({
      provider: 'HourDrop Studio',
      role: 'game-provider',
      databaseRequired: false,
      defaultMode: 'demo',
      sdkUrl: '/hourdrop-sdk.js',
      manifestUrl: '/api/v1/bridge/manifest',
      launchEndpoint: 'POST /api/v1/provider/session/launch',
      handshakeEndpoint: 'POST /api/v1/provider/handshake',
      authHeaders: [
        'X-HourDrop-API-Key: <operator-api-key>',
        'X-HourDrop-Signature-V2: t=<ms>,v1=<HMAC_SHA256(apiSecret, timestamp + "." + rawBody)>',
      ],
      games: PROVIDER_GAME_CATALOG,
    });
  });

  // Public self-describing manifest for ANY mother casino site integrating via API
  router.get('/bridge/manifest', (_req, res) => {
    res.json({
      role: 'game-provider',
      databaseRequired: false,
      defaultMode: 'demo',
      strictMotherLockWhenConnected: true,
      ...buildPortableApiManifest(SUPPORTED_GAME_IDS),
      providerEndpoints: {
        games: 'GET /api/v1/provider/games',
        handshake: 'POST /api/v1/provider/handshake',
        launch: 'POST /api/v1/provider/session/launch',
      },
    });
  });

  // Public read-only bridge status (strictly booleans/modes, zero secrets)
  router.get('/bridge/status', (_req, res) => {
    res.json({
      role: 'game-provider',
      databaseRequired: false,
      defaultMode: 'demo',
      ...getHostBridgePublicStatus(),
    });
  });

  // Public integration metadata (no secrets exposed)
  router.get('/meta', (_req, res) => {
    const bridge = getHostBridgePublicStatus();
    res.json({
      provider: 'HourDrop Studio',
      role: 'game-provider',
      databaseRequired: false,
      defaultMode: 'demo',
      storageMode: getStorageMode(),
      walletMode: getWalletMode(),
      bridgeModes: bridge.modes,
      motherSiteConnected: bridge.connected,
      provablyFair: 'HMAC-SHA256',
      minBet: MIN_BET,
      maxBet: MAX_BET,
      games: SUPPORTED_GAME_IDS,
      catalogUrl: '/api/v1/provider/games',
      manifestUrl: '/api/v1/bridge/manifest',
      sdkUrl: '/hourdrop-sdk.js',
    });
  });

  /**
   * Mother-casino self-test handshake endpoint.
   * Verifies the mother site's API key + HMAC signature AND pings its /handshake callback
   * to confirm wallet, fairness, and database permissions before launching players.
   */
  router.post('/provider/handshake', async (req, res) => {
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    const { authority, status, error } = resolveLaunchAuthority(req, rawBody);
    if (!authority) {
      res.status(status || 401).json({ ok: false, error: error || 'Unauthorized' });
      return;
    }

    const reqPerms =
      req.body?.permissions && typeof req.body.permissions === 'object'
        ? (req.body.permissions as Partial<BridgeScopes>)
        : undefined;
    const requestedScopes: BridgeScopes = {
      wallet: Boolean(authority.maxScopes.wallet && (authority.callbackBaseUrl || authority.callbackUrls.wallet) && reqPerms?.wallet !== false),
      fairness: Boolean(authority.maxScopes.fairness && (authority.callbackBaseUrl || authority.callbackUrls.fairness) && reqPerms?.fairness !== false),
      database: Boolean(authority.maxScopes.database && (authority.callbackBaseUrl || authority.callbackUrls.database) && reqPerms?.database !== false),
    };

    const target: BridgeTarget = {
      apiUrl: authority.callbackBaseUrl,
      walletUrl: authority.callbackUrls.wallet,
      fairnessUrl: authority.callbackUrls.fairness,
      databaseUrl: authority.callbackUrls.database,
      secret: authority.secret,
      operatorId: authority.operatorId,
    };

    const handshake = await performTargetHandshake(target, requestedScopes);
    res.status(handshake.permitted ? 200 : 502).json({
      ok: handshake.permitted,
      operator: authority.operatorName,
      databaseRequiredOnProvider: false,
      handshake,
      gamesCount: PROVIDER_GAME_CATALOG.length,
    });
  });

  /**
   * Issue a pure in-memory Demo Showcase session token (no database required).
   * Used when visitors open the site directly without a mother-casino launch token.
   */
  router.post('/session/demo', async (req, res) => {
    try {
      const requestedCurrency =
        typeof req.body?.currency === 'string'
          ? req.body.currency.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'USD'
          : 'USD';
      const userId = `demo_${crypto.randomBytes(8).toString('hex')}`;
      const wallet = await ensureUserAndWallet({
        userId,
        username: 'Demo Player',
        currency: requestedCurrency,
        isDemo: true,
        initialBalance: 1000,
      });
      const seed = await getOrCreateActiveSeed(userId);
      const token = signSessionToken({
        userId,
        username: 'Demo Player',
        currency: wallet.currency,
        isDemo: true,
        strictHostOnly: false,
        scopes: { wallet: false, fairness: false, database: false },
      });
      res.json({
        token,
        sessionMode: 'demo',
        user: { id: userId, username: 'Demo Player', isDemo: true, currency: wallet.currency },
        balance: wallet.balance,
        walletMode: 'demo',
        storageMode: 'memory-demo',
        scopes: { wallet: false, fairness: false, database: false },
        fairness: {
          serverSeedHash: seed.serverSeedHash,
          clientSeed: seed.clientSeed,
          nonce: seed.nonce,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to create demo session' });
    }
  });

  /**
   * Shared handler for authorized mother-casino real-money game launches.
   * Supports BOTH multi-operator keys (X-HourDrop-API-Key + HMAC) AND legacy single-host secret.
   * When callback URLs are bound, locks the session strictly to the mother site (strictHostOnly: true)
   * with ZERO local database writes and fail-closed disconnection protection.
   */
  const handleProviderLaunch = async (req: Request, res: Response) => {
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    const { authority, status, error } = resolveLaunchAuthority(req, rawBody);
    if (!authority) {
      res.status(status || 401).json({ error: error || 'Invalid host signature' });
      return;
    }

    try {
      const externalUserId = String(req.body?.userId || '').trim().slice(0, 128);
      const username = String(req.body?.username || 'Player').trim().slice(0, 64);
      const currency =
        String(req.body?.currency || 'USDT')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 8) || 'USDT';
      const requestedGame = typeof req.body?.gameId === 'string' ? req.body.gameId.trim() : 'iron-megaways';
      const initialBalance = Number.isFinite(Number(req.body?.balance))
        ? Math.max(0, Number(req.body.balance))
        : 0;

      if (!externalUserId) {
        res.status(400).json({ error: 'Missing userId' });
        return;
      }

      const rawPerms =
        req.body?.permissions && typeof req.body.permissions === 'object'
          ? (req.body.permissions as Partial<BridgeScopes>)
          : undefined;

      const hasCallback = Boolean(
        authority.callbackBaseUrl ||
          authority.callbackUrls.wallet ||
          authority.callbackUrls.fairness ||
          authority.callbackUrls.database
      );

      let scopes: BridgeScopes = {
        wallet: Boolean(authority.maxScopes.wallet && (authority.callbackBaseUrl || authority.callbackUrls.wallet) && rawPerms?.wallet !== false),
        fairness: Boolean(authority.maxScopes.fairness && (authority.callbackBaseUrl || authority.callbackUrls.fairness) && rawPerms?.fairness !== false),
        database: Boolean(authority.maxScopes.database && (authority.callbackBaseUrl || authority.callbackUrls.database) && rawPerms?.database !== false),
      };

      let connectedSiteName = authority.operatorName;
      const target: BridgeTarget = {
        apiUrl: authority.callbackBaseUrl,
        walletUrl: authority.callbackUrls.wallet,
        fairnessUrl: authority.callbackUrls.fairness,
        databaseUrl: authority.callbackUrls.database,
        secret: authority.secret,
        operatorId: authority.operatorId,
      };

      // Live authority handshake with the mother casino when callback URL is present
      if (hasCallback && authority.callbackBaseUrl) {
        const hs = await performTargetHandshake(target, scopes);
        if (!hs.permitted) {
          res.status(403).json({
            error: hs.error || 'Mother casino did not grant permission during handshake',
            disconnected: true,
          });
          return;
        }
        scopes = hs.scopes;
        connectedSiteName = hs.siteName || authority.operatorName;
      }

      const internalId = `ext_${crypto.createHash('sha256').update(`${authority.operatorId || 'host'}:${externalUserId}`).digest('hex').slice(0, 24)}`;
      const strictHostOnly = hasCallback && (scopes.wallet || scopes.fairness || scopes.database);

      let balance = initialBalance;
      if (scopes.wallet) {
        try {
          const remote = await bridgeWalletAction(
            {
              action: 'balance',
              externalUserId,
              currency,
              amount: 0,
              idempotencyKey: `launch_bal_${crypto.randomUUID()}`,
            },
            target
          );
          balance = remote.balance;
        } catch (err) {
          respondBridgeFailure(res, err, 'Mother casino wallet unreachable during launch');
          return;
        }
      } else {
        const wallet = await ensureUserAndWallet({
          userId: internalId,
          externalUserId,
          username,
          currency,
          isDemo: false,
          initialBalance,
        });
        balance = wallet.balance;
      }

      if (!scopes.fairness) {
        await getOrCreateActiveSeed(internalId);
      }

      if (authority.operatorId) {
        recordOperatorLaunch(authority.operatorId);
      }

      const token = signSessionToken(
        {
          userId: internalId,
          externalUserId,
          username,
          currency,
          isDemo: false,
          scopes,
          operatorId: authority.operatorId,
          operatorName: connectedSiteName,
          strictHostOnly,
          callbackBaseUrl: authority.callbackBaseUrl ?? undefined,
          callbackUrls: authority.callbackUrls,
        },
        3600
      );

      const safeOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
      const launchUrl = `${safeOrigin}/?game=${encodeURIComponent(requestedGame)}&autostart=1&token=${encodeURIComponent(token)}`;

      res.json({
        token,
        launchUrl,
        sessionMode: strictHostOnly ? 'provider' : 'hybrid',
        operatorName: connectedSiteName,
        currency,
        balance,
        scopes,
        strictHostOnly,
        modes: {
          wallet: scopes.wallet ? 'host' : 'local',
          fairness: scopes.fairness ? 'host' : 'local',
          database: scopes.database ? 'host' : 'local',
        },
      });
    } catch {
      res.status(500).json({ error: 'Launch session failed' });
    }
  };

  router.post('/session/launch', handleProviderLaunch);
  router.post('/provider/session/launch', handleProviderLaunch);

  // ─── Wallet & Ledger (Strictly mother-site wallet while connected!) ───
  router.get('/wallet', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    try {
      const conn = resolveSessionConnection(session);
      let balance = 0;
      if (conn.scopes.wallet && session.externalUserId && conn.target) {
        const remote = await bridgeWalletAction(
          {
            action: 'balance',
            externalUserId: session.externalUserId,
            currency: session.currency,
            amount: 0,
            idempotencyKey: `bal_${crypto.randomUUID()}`,
          },
          conn.target
        );
        balance = remote.balance;
      } else if (conn.strictHostOnly) {
        res.status(503).json({
          error: 'Mother casino wallet is disconnected. Play is paused until reconnected.',
          disconnected: true,
        });
        return;
      } else {
        const w = await getWalletBalance(session.userId, session.currency);
        balance = w.balance;
      }

      const ledger = conn.scopes.wallet ? [] : await getRecentLedger(session.userId, 20);
      res.json({
        balance,
        currency: session.currency,
        sessionMode: session.isDemo ? 'demo' : conn.strictHostOnly ? 'provider' : 'local',
        operatorName: conn.operatorName,
        walletMode: conn.scopes.wallet ? 'host' : session.isDemo ? 'demo' : getWalletMode(),
        storageMode: conn.scopes.database ? 'host' : session.isDemo ? 'memory-demo' : getStorageMode(),
        scopes: conn.scopes,
        strictHostOnly: conn.strictHostOnly,
        ledger,
      });
    } catch (err) {
      respondBridgeFailure(res, err, 'Mother casino wallet is unreachable. Play paused.');
    }
  });

  // ─── Provably Fair Endpoints (Strictly mother-site fairness while connected!) ───
  router.get('/fairness', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    try {
      const conn = resolveSessionConnection(session);
      if (conn.scopes.fairness && session.externalUserId && conn.target) {
        const remote = await bridgeFairnessGet(session.externalUserId, conn.target);
        res.json({
          mode: 'host',
          operatorName: conn.operatorName,
          active: {
            serverSeedHash: remote.active.serverSeedHash,
            clientSeed: remote.active.clientSeed,
            nonce: remote.active.nonce,
            createdAt: remote.active.createdAt,
          },
          revealed: remote.revealed.map((s) => ({
            id: s.id,
            serverSeed: s.serverSeed,
            serverSeedHash: s.serverSeedHash,
            clientSeed: s.clientSeed,
            nonce: s.nonce,
            revealedAt: s.revealedAt,
          })),
        });
        return;
      }

      if (conn.strictHostOnly) {
        res.status(503).json({ error: 'Mother casino fairness engine is disconnected.', disconnected: true });
        return;
      }

      const active = await getOrCreateActiveSeed(session.userId);
      const revealed = await getRevealedSeeds(session.userId, 15);
      res.json({
        mode: session.isDemo ? 'demo' : 'local',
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
    } catch (err) {
      respondBridgeFailure(res, err, 'Failed to reach mother casino fairness engine.');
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
      const conn = resolveSessionConnection(session);
      if (conn.scopes.fairness && session.externalUserId && conn.target) {
        const updated = await bridgeFairnessUpdateClientSeed(session.externalUserId, raw, conn.target);
        res.json({
          mode: 'host',
          active: {
            serverSeedHash: updated.serverSeedHash,
            clientSeed: updated.clientSeed,
            nonce: updated.nonce,
          },
        });
        return;
      }
      if (conn.strictHostOnly) {
        res.status(503).json({ error: 'Mother casino fairness engine is disconnected.', disconnected: true });
        return;
      }
      const updated = await updateClientSeed(session.userId, raw);
      res.json({
        mode: session.isDemo ? 'demo' : 'local',
        active: {
          serverSeedHash: updated.serverSeedHash,
          clientSeed: updated.clientSeed,
          nonce: updated.nonce,
        },
      });
    } catch (err) {
      respondBridgeFailure(res, err, 'Failed to update client seed on mother casino.');
    }
  });

  router.post('/fairness/rotate', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const nextClientSeed =
      typeof req.body?.clientSeed === 'string' ? req.body.clientSeed.trim() : undefined;
    try {
      const conn = resolveSessionConnection(session);
      if (conn.scopes.fairness && session.externalUserId && conn.target) {
        const { revealed, active } = await bridgeFairnessRotate(
          session.externalUserId,
          nextClientSeed,
          conn.target
        );
        res.json({
          mode: 'host',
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
        return;
      }
      if (conn.strictHostOnly) {
        res.status(503).json({ error: 'Mother casino fairness engine is disconnected.', disconnected: true });
        return;
      }
      const { revealed, active } = await rotateServerSeed(session.userId, nextClientSeed);
      res.json({
        mode: session.isDemo ? 'demo' : 'local',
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
    } catch (err) {
      respondBridgeFailure(res, err, 'Failed to rotate server seed on mother casino.');
    }
  });

  /** Public independent verifier — recomputes commitment hash and exact outcome for ANY game */
  router.post('/fairness/verify', (req, res) => {
    const serverSeed = typeof req.body?.serverSeed === 'string' ? req.body.serverSeed.trim() : '';
    const serverSeedHash =
      typeof req.body?.serverSeedHash === 'string' ? req.body.serverSeedHash.trim() : '';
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

  // ─── Authoritative Atomic Bet Settlement (Strictly mother-site while connected!) ───
  router.post('/bet', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    let conn: ReturnType<typeof resolveSessionConnection>;
    try {
      conn = resolveSessionConnection(session);
    } catch (err) {
      respondBridgeFailure(res, err, 'Mother casino authority disconnected.');
      return;
    }

    const { scopes, target, strictHostOnly } = conn;
    const gameId = String(req.body?.gameId || '') as SupportedGameId;
    const amount = Number(req.body?.amount);
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim().length > 0
        ? req.body.idempotencyKey.trim().slice(0, 128)
        : `bet_${crypto.randomUUID()}`;

    if (!SUPPORTED_GAME_IDS.includes(gameId)) {
      res.status(400).json({ error: 'Unsupported gameId' });
      return;
    }
    if (!Number.isFinite(amount) || amount < MIN_BET || amount > MAX_BET) {
      res.status(400).json({ error: `Bet amount must be between ${MIN_BET} and ${MAX_BET}` });
      return;
    }

    let gameParams: Record<string, unknown>;
    try {
      gameParams = sanitizeBetParams(gameId, req.body?.params);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid bet parameters' });
      return;
    }

    // Slot payout math is not calibrated for real money yet, so casino wallets stay untouched
    if (strictHostOnly && process.env.ALLOW_OPERATOR_REAL_BETS !== 'true') {
      res.status(403).json({ error: 'Real-money play is not enabled for casino connections yet' });
      return;
    }

    // Keys are scoped to the player. Claim the key before any await so two copies cannot both run.
    const cacheKey = `${session.userId}:${idempotencyKey}`;
    if (openBets.has(cacheKey)) {
      res.status(409).json({ error: 'This bet is already being processed' });
      return;
    }
    openBets.add(cacheKey);

    // Idempotent retry check
    {
      const cached = hostIdempotencyCache.get(cacheKey);
      if (cached) {
        res.json({
          roundId: cached.round.id,
          gameId: cached.round.gameId,
          currency: cached.round.currency,
          bet: cached.round.betAmount,
          win: cached.round.payoutAmount,
          multiplier: cached.round.multiplier,
          balance: cached.balance,
          outcome: cached.round.outcome,
          fairness: {
            serverSeedHash: cached.round.serverSeedHash,
            clientSeed: cached.round.clientSeed,
            nonce: cached.round.nonce,
            hmacHex: cached.round.hmacHex,
          },
          bridgeModes: {
            wallet: scopes.wallet ? 'host' : 'local',
            fairness: scopes.fairness ? 'host' : 'local',
            database: scopes.database ? 'host' : 'local',
          },
          idempotentReplay: true,
        });
        return;
      }
    }
    if (!scopes.database && !strictHostOnly) {
      const existingRound = await getRoundByIdempotencyKey(session.userId, cacheKey);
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
          bridgeModes: {
            wallet: scopes.wallet ? 'host' : 'local',
            fairness: scopes.fairness ? 'host' : 'local',
            database: scopes.database ? 'host' : 'local',
          },
          idempotentReplay: true,
        });
        return;
      }
    }

    // Wallet keys are unique per execution, so no settlement can reuse an earlier debit.
    const roundId = `rnd_${crypto.randomUUID()}`;
    let balanceAfterDebit = 0;

    try {
      // 1. Atomic debit (Mother Site wallet if connected, else local Demo wallet)
      if (scopes.wallet && session.externalUserId && target) {
        const debit = await bridgeWalletAction(
          {
            action: 'debit',
            externalUserId: session.externalUserId,
            currency: session.currency,
            amount,
            idempotencyKey: `debit_${roundId}`,
            roundId,
            gameId,
          },
          target
        );
        balanceAfterDebit = debit.balance;
      } else if (strictHostOnly) {
        throw new Error('HOST_DISCONNECTED');
      } else {
        const debit = await atomicWalletAdjust({
          userId: session.userId,
          currency: session.currency,
          txType: 'bet',
          delta: -amount,
          idempotencyKey: `debit_${roundId}`,
          roundId,
          metadata: { gameId },
        });
        balanceAfterDebit = debit.balance;
      }
    } catch (err) {
      openBets.delete(cacheKey);
      respondBridgeFailure(res, err, 'Mother casino wallet debit failed. Bet was not placed.');
      return;
    }

    let settled = false;
    try {
      // 2. Consume next Provably Fair seed/nonce (Mother Site if connected, else local Demo)
      let seedId: string;
      let serverSeedHash: string;
      let clientSeed: string;
      let usedNonce: number;
      let serverSeed: string | undefined;
      let randomFloats: number[] | undefined;

      if (scopes.fairness && session.externalUserId && target) {
        const consumed = await bridgeFairnessConsume(
          {
            externalUserId: session.externalUserId,
            gameId,
            roundId,
            idempotencyKey: `fair_${roundId}`,
          },
          target
        );
        if (!consumed.serverSeed && (!consumed.randomFloats || consumed.randomFloats.length === 0)) {
          throw new Error('HOST_FAIRNESS_MISSING_ENTROPY');
        }
        seedId = consumed.seedId;
        serverSeedHash = consumed.serverSeedHash;
        clientSeed = consumed.clientSeed;
        usedNonce = consumed.nonce;
        serverSeed = consumed.serverSeed;
        randomFloats = consumed.randomFloats;
      } else if (strictHostOnly) {
        throw new Error('HOST_DISCONNECTED');
      } else {
        const localSeed = await consumeNextNonce(session.userId);
        seedId = localSeed.seed.id;
        serverSeedHash = localSeed.seed.serverSeedHash;
        clientSeed = localSeed.seed.clientSeed;
        usedNonce = localSeed.usedNonce;
        serverSeed = localSeed.seed.serverSeed;
      }

      const evaluated = evaluateServerGameRound({
        gameId,
        bet: amount,
        serverSeed,
        clientSeed,
        nonce: usedNonce,
        randomFloats,
        gameParams,
      });

      // 3. Payout. Once an outcome exists the stake is never refunded.
      let finalBalance = balanceAfterDebit;
      const creditWin = async () => {
        if (scopes.wallet && session.externalUserId && target) {
          const credit = await bridgeWalletAction(
            {
              action: 'credit',
              externalUserId: session.externalUserId,
              currency: session.currency,
              amount: evaluated.win,
              idempotencyKey: `win_${roundId}`,
              roundId,
              gameId,
            },
            target
          );
          finalBalance = credit.balance;
        } else {
          const credit = await atomicWalletAdjust({
            userId: session.userId,
            currency: session.currency,
            txType: 'win',
            delta: evaluated.win,
            idempotencyKey: `win_${roundId}`,
            roundId,
            metadata: { gameId, multiplier: evaluated.multiplier },
          });
          finalBalance = credit.balance;
        }
      };
      if (evaluated.win > 0) {
        try {
          // Same wallet key on the retry, so a credit that already landed is not repeated
          await creditWin().catch(() => creditWin());
        } catch (err) {
          settled = true; // leave the key in openBets so it cannot be replayed
          console.error(
            `PAYOUT NEEDS RECONCILIATION round=${roundId} user=${session.userId} win=${evaluated.win} ${session.currency}`,
            err
          );
          res.status(502).json({ error: 'Payout is pending confirmation', roundId });
          return;
        }
      }
      // 4. Persist round proof (Mother Site DB when connected — ZERO local DB write!)
      const roundRecord: GameRoundRecord = {
        id: roundId,
        userId: session.userId,
        gameId,
        currency: session.currency,
        betAmount: amount,
        payoutAmount: evaluated.win,
        multiplier: evaluated.multiplier,
        seedId,
        serverSeedHash,
        clientSeed,
        nonce: usedNonce,
        hmacHex: evaluated.hmacHex,
        params: gameParams,
        outcome: evaluated.outcome,
        status: 'settled',
        idempotencyKey: cacheKey,
        createdAt: new Date().toISOString(),
      };

      try {
        if (scopes.database && session.externalUserId && target) {
          rememberHostRound(cacheKey, roundRecord, finalBalance);
          await bridgeDbRecordRound({ externalUserId: session.externalUserId, round: roundRecord }, target);
        } else if (!strictHostOnly) {
          await recordGameRound(roundRecord);
        } else {
          // Operator did not grant the database scope: nothing to persist
          rememberHostRound(cacheKey, roundRecord, finalBalance);
        }
      } catch (err) {
        console.error(`ROUND NOT RECORDED round=${roundId}`, err);
        rememberHostRound(cacheKey, roundRecord, finalBalance);
      }
      settled = true;
      openBets.delete(cacheKey);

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
          serverSeedHash,
          clientSeed,
          nonce: usedNonce,
          hmacHex: evaluated.hmacHex,
        },
        operatorName: conn.operatorName,
        bridgeModes: {
          wallet: scopes.wallet ? 'host' : 'local',
          fairness: scopes.fairness ? 'host' : 'local',
          database: scopes.database ? 'host' : 'local',
        },
      });
    } catch (err) {
      if (settled) {
        console.error(`Response failed after settlement round=${roundId}`, err);
        return;
      }
      // Refund when no outcome could be produced (fairness or engine failure)
      try {
        if (scopes.wallet && session.externalUserId && target) {
          await bridgeWalletAction(
            {
              action: 'refund',
              externalUserId: session.externalUserId,
              currency: session.currency,
              amount,
              idempotencyKey: `refund_${roundId}`,
              roundId,
              gameId,
            },
            target
          );
        } else {
          await atomicWalletAdjust({
            userId: session.userId,
            currency: session.currency,
            txType: 'refund',
            delta: amount,
            idempotencyKey: `refund_${roundId}`,
            roundId,
            metadata: { gameId, reason: 'settlement_error' },
          });
        }
      } catch {
        // fail silently after internal refund attempt
      }
      openBets.delete(cacheKey);
      res.status(strictHostOnly ? 503 : 500).json({
        error: 'Mother casino connection interrupted; bet refunded.',
        disconnected: strictHostOnly,
      });
    }
  });

  // ─── Round History (Strictly mother-site DB while connected!) ───
  router.get('/rounds', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    try {
      const conn = resolveSessionConnection(session);
      if (conn.scopes.database && session.externalUserId && conn.target) {
        const rounds = await bridgeDbGetRounds(session.externalUserId, 30, conn.target);
        res.json({ mode: 'host', operatorName: conn.operatorName, rounds });
        return;
      }
      if (conn.strictHostOnly) {
        res.status(503).json({ error: 'Mother casino database disconnected.', disconnected: true });
        return;
      }
      const rounds = await getRecentRounds(session.userId, 30);
      res.json({ mode: session.isDemo ? 'demo' : 'local', rounds });
    } catch (err) {
      respondBridgeFailure(res, err, 'Failed to load rounds from mother casino.');
    }
  });

  return router;
}
