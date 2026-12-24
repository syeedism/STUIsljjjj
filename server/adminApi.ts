import { decidePartnerRequest, listPartnerRequests } from './partnerRequests.ts';
import express from 'express';
import {
  checkAdminLoginRateLimit,
  clearAdminLoginFailures,
  recordAdminLoginFailure,
  requireAdminAuth,
  signAdminToken,
  verifyAdminCredentials,
  type AuthedAdminRequest,
} from './adminAuth.ts';
import {
  adminCreateTable,
  adminCreateTournament,
  adminDeleteTable,
  adminForceDealTable,
  adminKickSeat,
  adminTournamentAction,
  adminUpdateSettings,
  adminUpdateTable,
  getPokerAdminOverview,
} from './pokerServer.ts';
import { getActiveLudoRoomCount } from './ludoServer.ts';
import { getStorageMode } from './db/neonStore.ts';
import { getWalletMode } from './auth.ts';
import {
  buildPortableApiManifest,
  getHostBridgePublicStatus,
  performHostHandshake,
} from './hostBridge.ts';
import { SUPPORTED_GAME_IDS } from './gameEngineServer.ts';
import {
  createOperator,
  deleteOperator,
  getActiveOperatorCount,
  listOperatorsPublic,
  updateOperator,
} from './providerOperators.ts';

export function createAdminApiRouter() {
  const router = express.Router();

  // Admin Login (rate-limited, scrypt verified, zero plaintext passwords in responses)
  router.post('/login', (req, res) => {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
    const limit = checkAdminLoginRateLimit(ip);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${limit.retryAfterSec}s.`,
      });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    if (!verifyAdminCredentials(username, password)) {
      recordAdminLoginFailure(ip);
      res.status(401).json({ error: 'Invalid admin username or password' });
      return;
    }

    clearAdminLoginFailures(ip);
    const token = signAdminToken(username.trim());
    res.json({
      token,
      admin: {
        username: username.trim(),
        role: 'admin',
      },
    });
  });

  // Live overview & KPI metrics
  router.get('/overview', requireAdminAuth, (_req: AuthedAdminRequest, res) => {
    res.json({
      ...getPokerAdminOverview(),
      ludoRooms: getActiveLudoRoomCount(),
      storageMode: getStorageMode(),
      walletMode: getWalletMode(),
      timestamp: new Date().toISOString(),
    });
  });

  // Create Cash Table
  router.post('/tables', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name : 'Custom Table';
    const created = adminCreateTable({
      name,
      theme: req.body?.theme,
      smallBlind: Number(req.body?.smallBlind ?? 1),
      bigBlind: Number(req.body?.bigBlind ?? 2),
      minBuyIn: Number(req.body?.minBuyIn ?? 40),
      maxBuyIn: Number(req.body?.maxBuyIn ?? 400),
      maxSeats: Number(req.body?.maxSeats ?? 6) as 2 | 6 | 9,
      rakePercent: req.body?.rakePercent !== undefined ? Number(req.body.rakePercent) : undefined,
      rakeCap: req.body?.rakeCap !== undefined ? Number(req.body.rakeCap) : undefined,
      turnSeconds: req.body?.turnSeconds !== undefined ? Number(req.body.turnSeconds) : undefined,
      seedBots: req.body?.seedBots !== undefined ? Number(req.body.seedBots) : 2,
    });
    res.status(201).json({ table: created });
  });

  // Update Cash / MTT Table
  router.patch('/tables/:tableId', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const updated = adminUpdateTable(req.params.tableId, {
      name: typeof req.body?.name === 'string' ? req.body.name : undefined,
      paused: typeof req.body?.paused === 'boolean' ? req.body.paused : undefined,
      rakePercent: req.body?.rakePercent !== undefined ? Number(req.body.rakePercent) : undefined,
      rakeCap: req.body?.rakeCap !== undefined ? Number(req.body.rakeCap) : undefined,
      turnSeconds: req.body?.turnSeconds !== undefined ? Number(req.body.turnSeconds) : undefined,
      smallBlind: req.body?.smallBlind !== undefined ? Number(req.body.smallBlind) : undefined,
      bigBlind: req.body?.bigBlind !== undefined ? Number(req.body.bigBlind) : undefined,
      addBot: Boolean(req.body?.addBot),
      removeBot: Boolean(req.body?.removeBot),
    });
    if (!updated) {
      res.status(404).json({ error: 'Table not found' });
      return;
    }
    res.json({ table: updated });
  });

  // Force Deal Next Hand
  router.post('/tables/:tableId/force-deal', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const ok = adminForceDealTable(req.params.tableId);
    if (!ok) {
      res.status(404).json({ error: 'Table not found' });
      return;
    }
    res.json({ ok: true });
  });

  // Kick Seated Player or Bot
  router.post('/tables/:tableId/kick', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const seatIndex = Number(req.body?.seatIndex);
    if (!Number.isInteger(seatIndex) || seatIndex < 0) {
      res.status(400).json({ error: 'Valid seatIndex required' });
      return;
    }
    const ok = adminKickSeat(req.params.tableId, seatIndex);
    if (!ok) {
      res.status(404).json({ error: 'Seat or table not found' });
      return;
    }
    res.json({ ok: true });
  });

  // Close / Delete Table
  router.delete('/tables/:tableId', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const ok = adminDeleteTable(req.params.tableId);
    if (!ok) {
      res.status(404).json({ error: 'Table not found' });
      return;
    }
    res.json({ ok: true });
  });

  // Create MTT Tournament
  router.post('/tournaments', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name : 'Custom MTT';
    const created = adminCreateTournament({
      name,
      theme: req.body?.theme,
      buyIn: Number(req.body?.buyIn ?? 25),
      startingStack: Number(req.body?.startingStack ?? 3000),
      maxPlayers: Number(req.body?.maxPlayers ?? 12),
      seatsPerTable: Number(req.body?.seatsPerTable) === 9 ? 9 : 6,
      levelDurationSec: Number(req.body?.levelDurationSec ?? 90),
      seedBots: req.body?.seedBots !== undefined ? Number(req.body.seedBots) : 6,
      autoStart: Boolean(req.body?.autoStart),
    });
    res.status(201).json({ tournament: created });
  });

  // Tournament Action (start / next_level / cancel)
  router.post('/tournaments/:tournamentId/action', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const action = req.body?.action;
    if (action !== 'start' && action !== 'next_level' && action !== 'cancel') {
      res.status(400).json({ error: 'Invalid tournament action' });
      return;
    }
    const updated = adminTournamentAction(req.params.tournamentId, action);
    if (!updated) {
      res.status(404).json({ error: 'Tournament not found' });
      return;
    }
    res.json({ tournament: updated });
  });

  // Global Poker Settings
  router.patch('/settings', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const settings = adminUpdateSettings({
      defaultRakePercent:
        req.body?.defaultRakePercent !== undefined ? Number(req.body.defaultRakePercent) : undefined,
      defaultRakeCap:
        req.body?.defaultRakeCap !== undefined ? Number(req.body.defaultRakeCap) : undefined,
      defaultTurnSeconds:
        req.body?.defaultTurnSeconds !== undefined ? Number(req.body.defaultTurnSeconds) : undefined,
      maintenanceNotice:
        typeof req.body?.maintenanceNotice === 'string' ? req.body.maintenanceNotice : undefined,
    });
    res.json({ settings });
  });

  // Mother-Site Universal API Bridge Status & Live Handshake Test
  router.get('/bridge', requireAdminAuth, (_req: AuthedAdminRequest, res) => {
    res.json({
      status: getHostBridgePublicStatus(),
      manifest: buildPortableApiManifest(SUPPORTED_GAME_IDS),
    });
  });

  router.post('/bridge/handshake', requireAdminAuth, async (_req: AuthedAdminRequest, res) => {
    const handshake = await performHostHandshake();
    res.json({
      handshake,
      status: getHostBridgePublicStatus(),
    });
  });

  // ─── Multi-Operator Mother Casino Authority Management (Zero Database Required) ───
  router.get('/partner-requests', requireAdminAuth, (_req: AuthedAdminRequest, res) => {
    res.json({ requests: listPartnerRequests(), saved: Boolean(process.env.DATA_DIR) });
  });

  router.post('/partner-requests/:id/:decision', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const { id, decision } = req.params;
    if (decision !== 'approve' && decision !== 'reject') {
      res.status(404).json({ error: 'Unknown action' });
      return;
    }
    try {
      res.json(decidePartnerRequest(String(id), decision === 'approve'));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update request' });
    }
  });

  router.get('/operators', requireAdminAuth, (_req: AuthedAdminRequest, res) => {
    res.json({
      operators: listOperatorsPublic(),
      activeCount: getActiveOperatorCount(),
    });
  });

  router.post('/operators', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Mother casino name is required' });
      return;
    }
    try {
      const created = createOperator({
        name,
        callbackBaseUrl: typeof req.body?.callbackBaseUrl === 'string' ? req.body.callbackBaseUrl : null,
        walletUrl: typeof req.body?.walletUrl === 'string' ? req.body.walletUrl : null,
        fairnessUrl: typeof req.body?.fairnessUrl === 'string' ? req.body.fairnessUrl : null,
        databaseUrl: typeof req.body?.databaseUrl === 'string' ? req.body.databaseUrl : null,
        allowedOrigins: req.body?.allowedOrigins,
        permissions: {
          wallet: req.body?.permissions?.wallet !== false,
          fairness: req.body?.permissions?.fairness !== false,
          database: req.body?.permissions?.database !== false,
        },
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create operator' });
    }
  });

  router.patch('/operators/:operatorId', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const updated = updateOperator(req.params.operatorId, {
      name: typeof req.body?.name === 'string' ? req.body.name : undefined,
      callbackBaseUrl: req.body?.callbackBaseUrl,
      walletUrl: req.body?.walletUrl,
      fairnessUrl: req.body?.fairnessUrl,
      databaseUrl: req.body?.databaseUrl,
      allowedOrigins: req.body?.allowedOrigins,
      permissions: req.body?.permissions,
      active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
      rotateSecret: Boolean(req.body?.rotateSecret),
    });
    if (!updated) {
      res.status(404).json({ error: 'Operator not found' });
      return;
    }
    res.json(updated);
  });

  router.delete('/operators/:operatorId', requireAdminAuth, (req: AuthedAdminRequest, res) => {
    const ok = deleteOperator(req.params.operatorId);
    if (!ok) {
      res.status(404).json({ error: 'Operator not found' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
