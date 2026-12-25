import express from 'express';
import http from 'node:http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { attachLudoWebSocketServer, getActiveLudoRoomCount } from './server/ludoServer.ts';
import { attachPokerWebSocketServer, getActivePokerTableCount } from './server/pokerServer.ts';
import { createCasinoApiRouter } from './server/casinoApi.ts';
import { createAdminApiRouter } from './server/adminApi.ts';
import { createPartnerApiRouter } from './server/partnerApi.ts';
import { createLiveEngineRouter } from './server/liveEngineApi.ts';
import { getStorageMode } from './server/db/neonStore.ts';
import { getWalletMode } from './server/auth.ts';
import { getHostBridgePublicStatus, performHostHandshake } from './server/hostBridge.ts';
import { getActiveOperatorCount } from './server/providerOperators.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Allow clean embedding inside hourdrop.online when integrated later
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  })
);

// Mount production-ready wallet, session & universal HMAC-SHA256 provably fair API
app.use('/api/v1', createCasinoApiRouter());
app.use('/api/v1/admin', createAdminApiRouter());
app.use('/api/v1', createPartnerApiRouter());
// Plays studio slots for HourDrop from HourDrop's own provably fair round HMAC
app.use('/api/v1', createLiveEngineRouter());

// Render health check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'hourdrop-studio-provider',
    role: 'game-provider',
    databaseRequired: false,
    defaultMode: 'demo',
    activeOperators: getActiveOperatorCount(),
    version: '4.2.0',
    provablyFair: 'HMAC-SHA256',
    storageMode: getStorageMode(),
    walletMode: getWalletMode(),
    bridge: getHostBridgePublicStatus().modes,
    multiplayerRooms: getActiveLudoRoomCount(),
    pokerTables: getActivePokerTableCount(),
    games: [
      'iron-megaways',
      'solar-hive',
      'vault-breaker',
      'forge-reactor',
      'neon-drum',
      'spore-canopy',
      'abyssal-vault',
      'duskwind-lanterns',
      'reefline-rush',
      'frostvein-ways',
      'brassbell-vault',
      'emberforge-coins',
      'starfall-spire',
      'golden-keno',
      'snakes-ladders',
      'ludo-arena',
      'poker-arena',
    ],
    timestamp: new Date().toISOString(),
  });
});

// Game manifest endpoint for host crypto casino discovery
app.get('/api/slots', (_req, res) => {
  res.status(200).json({
    provider: 'HourDrop Studio',
    role: 'game-provider',
    databaseRequired: false,
    defaultMode: 'demo',
    provablyFair: 'HMAC-SHA256',
    providerGames: '/api/v1/provider/games',
    providerHandshake: 'POST /api/v1/provider/handshake',
    providerLaunch: 'POST /api/v1/provider/session/launch',
    bridgeManifest: '/api/v1/bridge/manifest',
    bridgeStatus: '/api/v1/bridge/status',
    sdkUrl: '/hourdrop-sdk.js',
    apiEndpoints: {
      meta: '/api/v1/meta',
      providerGames: 'GET /api/v1/provider/games',
      providerHandshake: 'POST /api/v1/provider/handshake',
      providerLaunch: 'POST /api/v1/provider/session/launch',
      bridgeManifest: 'GET /api/v1/bridge/manifest',
      bridgeStatus: 'GET /api/v1/bridge/status',
      demoSession: 'POST /api/v1/session/demo',
      hostLaunch: 'POST /api/v1/session/launch',
      wallet: 'GET /api/v1/wallet',
      bet: 'POST /api/v1/bet',
      fairness: 'GET /api/v1/fairness',
      updateClientSeed: 'POST /api/v1/fairness/client-seed',
      rotateSeed: 'POST /api/v1/fairness/rotate',
      verify: 'POST /api/v1/fairness/verify',
      rounds: 'GET /api/v1/rounds',
    },
    embedQueryParams: ['game', 'token', 'balance', 'currency', 'autostart', 'room', 'admin'],
    websocketEndpoints: { ludo: '/ws/ludo', poker: '/ws/poker' },
    games: [
      { id: 'iron-megaways', title: 'Iron Verdict', pattern: 'megaways', grid: '6x(2-7)+Tracker', maxWin: '20000x' },
      { id: 'solar-hive', title: 'Solar Hive', pattern: 'hexagonal', grid: '19-Hex Honeycomb', maxWin: '15000x' },
      { id: 'vault-breaker', title: 'Vault Breaker', pattern: 'holdnwin', grid: '5x3 Cash Vault', maxWin: '5000x' },
      { id: 'forge-reactor', title: 'Forge Reactor', pattern: 'reactor', grid: '7x7 Charge Meter', maxWin: '12000x' },
      { id: 'neon-drum', title: 'Neon Drum', pattern: 'drum', grid: '3x3 + x100 Drum', maxWin: '10000x' },
      { id: 'spore-canopy', title: 'Spore Canopy', pattern: 'cluster', grid: '5x5 Clusters', maxWin: '5000x' },
      { id: 'abyssal-vault', title: 'Abyssal Vault', pattern: 'cluster', grid: '6x5 Clusters', maxWin: '5000x' },
      { id: 'duskwind-lanterns', title: 'Duskwind Lanterns', pattern: 'ways', grid: '5x4 1024 Ways', maxWin: '5000x' },
      { id: 'reefline-rush', title: 'Reefline Rush', pattern: 'ways', grid: '6 Reels · 117,649 Ways', maxWin: '10000x' },
      { id: 'frostvein-ways', title: 'Frostvein Ways', pattern: 'ways', grid: '6 Reels · 117,649 Ways', maxWin: '5000x' },
      { id: 'brassbell-vault', title: 'Brassbell Vault', pattern: 'holdnwin', grid: '5x3 Hold & Win', maxWin: '3000x' },
      { id: 'emberforge-coins', title: 'Emberforge Coins', pattern: 'holdnwin', grid: '5x3 to 5x6 Hold & Win', maxWin: '4000x' },
      { id: 'starfall-spire', title: 'Starfall Spire', pattern: 'cluster', grid: '6x5 Pays Anywhere', maxWin: '5000x' },
      { id: 'golden-keno', title: 'Golden Keno', pattern: 'keno', grid: '20/30/40/50/60/70 Tiles', maxWin: '25000x' },
      { id: 'snakes-ladders', title: 'Snakes & Ladders', pattern: 'provably-fair', grid: '10x10 Board', maxWin: '50x' },
      { id: 'ludo-arena', title: 'Ludo Arena', pattern: 'multiplayer', grid: '15x15 Live Rooms', maxWin: '4x Pot' },
      { id: 'poker-arena', title: 'Phenom Poker Room', pattern: 'multi-table-poker', grid: 'Cash + MTT Tables', maxWin: 'Uncapped' },
    ],
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const publicPath = path.resolve(__dirname, 'public');
    if (fs.existsSync(publicPath)) {
      app.use(express.static(publicPath));
    }
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const ludoWss = attachLudoWebSocketServer();
  const pokerWss = attachPokerWebSocketServer();

  httpServer.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    if (pathname === '/ws/ludo') {
      ludoWss.handleUpgrade(req, socket, head, (ws) => {
        ludoWss.emit('connection', ws, req);
      });
    } else if (pathname === '/ws/poker') {
      pokerWss.handleUpgrade(req, socket, head, (ws) => {
        pokerWss.emit('connection', ws, req);
      });
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HourDrop Studio listening on http://0.0.0.0:${PORT} (WS /ws/ludo & /ws/poker ready)`);
    if ((process.env.HOST_CASINO_API_URL || '').trim()) {
      performHostHandshake()
        .then((hs) => {
          console.log(
            `Mother-site bridge handshake: permitted=${hs.permitted} wallet=${hs.scopes.wallet} fairness=${hs.scopes.fairness} database=${hs.scopes.database}`
          );
        })
        .catch(() => {
          console.warn('Mother-site bridge handshake skipped or unreachable at startup.');
        });
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
