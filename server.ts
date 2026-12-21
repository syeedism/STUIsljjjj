import express from 'express';
import http from 'node:http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { attachLudoWebSocketServer, getActiveLudoRoomCount } from './server/ludoServer.ts';
import { createCasinoApiRouter } from './server/casinoApi.ts';
import { getStorageMode } from './server/db/neonStore.ts';
import { getWalletMode } from './server/auth.ts';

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

// Render health check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'hourdrop-studio-slots',
    version: '4.0.0',
    provablyFair: 'HMAC-SHA256',
    storageMode: getStorageMode(),
    walletMode: getWalletMode(),
    multiplayerRooms: getActiveLudoRoomCount(),
    games: [
      'iron-megaways',
      'solar-hive',
      'vault-breaker',
      'forge-reactor',
      'neon-drum',
      'golden-keno',
      'snakes-ladders',
      'ludo-arena',
    ],
    timestamp: new Date().toISOString(),
  });
});

// Game manifest endpoint for host crypto casino discovery
app.get('/api/slots', (_req, res) => {
  res.status(200).json({
    provider: 'HourDrop Studio',
    provablyFair: 'HMAC-SHA256',
    apiEndpoints: {
      meta: '/api/v1/meta',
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
    embedQueryParams: ['game', 'token', 'balance', 'currency', 'autostart', 'room'],
    websocketEndpoints: { ludo: '/ws/ludo' },
    games: [
      { id: 'iron-megaways', title: 'Iron Verdict', pattern: 'megaways', grid: '6x(2-7)+Tracker', maxWin: '20000x' },
      { id: 'solar-hive', title: 'Solar Hive', pattern: 'hexagonal', grid: '19-Hex Honeycomb', maxWin: '15000x' },
      { id: 'vault-breaker', title: 'Vault Breaker', pattern: 'holdnwin', grid: '5x3 Cash Vault', maxWin: '5000x' },
      { id: 'forge-reactor', title: 'Forge Reactor', pattern: 'reactor', grid: '7x7 Charge Meter', maxWin: '12000x' },
      { id: 'neon-drum', title: 'Neon Drum', pattern: 'drum', grid: '3x3 + x100 Drum', maxWin: '10000x' },
      { id: 'golden-keno', title: 'Golden Keno', pattern: 'keno', grid: '20/30/40/50/60/70 Tiles', maxWin: '25000x' },
      { id: 'snakes-ladders', title: 'Snakes & Ladders', pattern: 'provably-fair', grid: '10x10 Board', maxWin: '50x' },
      { id: 'ludo-arena', title: 'Ludo Arena', pattern: 'multiplayer', grid: '15x15 Live Rooms', maxWin: '4x Pot' },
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
  attachLudoWebSocketServer(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HourDrop Studio listening on http://0.0.0.0:${PORT} (WS /ws/ludo ready)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
