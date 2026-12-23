import crypto from 'node:crypto';
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  applyPokerAction,
  chooseBotPokerAction,
  createInitialTableState,
  roundMoney,
  sanitizeTableForViewer,
  startNewHand,
  type PokerActionType,
  type PokerTableConfig,
  type PokerTableState,
  type PokerTheme,
} from '../src/games/pokerEngine.ts';
import { createSeededRng } from './fairness.ts';

export interface BlindLevel {
  level: number;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  durationSec: number;
}

export type TournamentStatus = 'registering' | 'running' | 'final_table' | 'finished' | 'cancelled';

export interface TournamentPlayerRecord {
  playerId: string;
  name: string;
  isBot: boolean;
  chips: number;
  eliminatedAt: number | null;
  finishRank: number | null;
  prizeAwarded: number;
  tableId: string | null;
}

export interface PokerTournament {
  id: string;
  name: string;
  theme: PokerTheme;
  buyIn: number;
  startingStack: number;
  maxPlayers: number;
  seatsPerTable: 6 | 9;
  blindLevels: BlindLevel[];
  payoutPercents: number[]; // e.g. [50, 30, 20]
  currentLevelIndex: number;
  levelEndsAt: number | null;
  status: TournamentStatus;
  tableIds: string[];
  players: Map<string, TournamentPlayerRecord>;
  prizePool: number;
  createdAt: number;
  finishedAt: number | null;
  championName: string | null;
}

interface InternalTable {
  state: PokerTableState;
  serverSeed: string;
  nextBotActionAt: number | null;
  nextHandAt: number | null;
  tournamentId: string | null;
  avgPot: number;
  handsLastHour: number;
  subscribers: Set<ConnectedClient>;
}

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  name: string;
  subscribedTables: Set<string>;
}

export interface HandAuditRecord {
  id: string;
  tableId: string;
  tableName: string;
  tournamentId: string | null;
  handNumber: number;
  pot: number;
  rake: number;
  winners: { name: string; amount: number; handName: string }[];
  serverSeedHash: string;
  timestamp: number;
}

export interface GlobalPokerSettings {
  defaultRakePercent: number;
  defaultRakeCap: number;
  defaultTurnSeconds: number;
  maintenanceNotice: string;
}

const BOT_NAMES = [
  'ViperAce', 'SatoshiBluff', 'RiverQueen', 'LunaStacks', 'NeonGrinder',
  'KryptoKid', 'JadeCheck', 'NovaAllIn', 'OrionTilt', 'BlitzCall',
  'MaverickX', 'AriaFold', 'TitanPot', 'CipherBet', 'VegaShark',
];

const AVATAR_COLORS = [
  '#38bdf8', '#22c55e', '#f2b824', '#a855f7', '#fb7185', '#f97316', '#2dd4bf', '#60a5fa',
];

const DEFAULT_BLIND_LEVELS: BlindLevel[] = [
  { level: 1, smallBlind: 25, bigBlind: 50, ante: 0, durationSec: 90 },
  { level: 2, smallBlind: 50, bigBlind: 100, ante: 0, durationSec: 90 },
  { level: 3, smallBlind: 100, bigBlind: 200, ante: 0, durationSec: 90 },
  { level: 4, smallBlind: 200, bigBlind: 400, ante: 0, durationSec: 90 },
  { level: 5, smallBlind: 400, bigBlind: 800, ante: 0, durationSec: 90 },
  { level: 6, smallBlind: 800, bigBlind: 1600, ante: 0, durationSec: 120 },
  { level: 7, smallBlind: 1500, bigBlind: 3000, ante: 0, durationSec: 120 },
];

const tables = new Map<string, InternalTable>();
const tournaments = new Map<string, PokerTournament>();
const allClients = new Set<ConnectedClient>();
const handAuditLog: HandAuditRecord[] = [];
const serverStartedAt = Date.now();
let botCounter = 1;
let globalSettings: GlobalPokerSettings = {
  defaultRakePercent: 5,
  defaultRakeCap: 6,
  defaultTurnSeconds: 20,
  maintenanceNotice: '',
};

function makeSeedPair(): { serverSeed: string; serverSeedHash: string } {
  const serverSeed = crypto.randomBytes(32).toString('hex');
  const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');
  return { serverSeed, serverSeedHash };
}

function nextBotIdentity(): { playerId: string; name: string; color: string } {
  const idx = botCounter++;
  return {
    playerId: `bot_${idx}`,
    name: BOT_NAMES[(idx - 1) % BOT_NAMES.length] + (idx > BOT_NAMES.length ? idx : ''),
    color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
  };
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === 1) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket race
    }
  }
}

function seatPlayerOnInternalTable(
  tbl: InternalTable,
  player: { playerId: string; name: string; isBot: boolean; color: string; buyIn: number },
  preferredSeat?: number
): number {
  const existing = tbl.state.seats.find((s) => s.playerId === player.playerId);
  if (existing) {
    existing.connected = true;
    existing.sittingOut = false;
    return existing.seatIndex;
  }

  let seatIdx = -1;
  if (
    typeof preferredSeat === 'number' &&
    preferredSeat >= 0 &&
    preferredSeat < tbl.state.seats.length &&
    tbl.state.seats[preferredSeat].playerId === null
  ) {
    seatIdx = preferredSeat;
  } else {
    seatIdx = tbl.state.seats.findIndex((s) => s.playerId === null);
  }
  if (seatIdx < 0) return -1;

  const s = tbl.state.seats[seatIdx];
  s.playerId = player.playerId;
  s.name = player.name;
  s.isBot = player.isBot;
  s.avatarColor = player.color;
  s.connected = true;
  s.stack = roundMoney(player.buyIn);
  s.betInRound = 0;
  s.totalContributed = 0;
  s.folded = true;
  s.allIn = false;
  s.sittingOut = false;
  s.inHand = false;
  s.holeCards = [];
  s.lastActionLabel = null;
  s.isWinner = false;
  s.wonAmount = 0;
  s.handName = null;
  return seatIdx;
}

function getSeatedCount(tbl: InternalTable): number {
  return tbl.state.seats.filter((s) => s.playerId !== null).length;
}

function serializeTableSummary(tbl: InternalTable) {
  const cfg = tbl.state.config;
  const seated = getSeatedCount(tbl);
  return {
    id: cfg.id,
    name: cfg.name,
    theme: cfg.theme,
    smallBlind: cfg.smallBlind,
    bigBlind: cfg.bigBlind,
    minBuyIn: cfg.minBuyIn,
    maxBuyIn: cfg.maxBuyIn,
    maxSeats: cfg.maxSeats,
    rakePercent: cfg.rakePercent,
    rakeCap: cfg.rakeCap,
    turnSeconds: cfg.turnSeconds,
    paused: cfg.paused,
    seated,
    pot: tbl.state.pot,
    avgPot: tbl.avgPot,
    phase: tbl.state.phase,
    handNumber: tbl.state.handNumber,
    tournamentId: tbl.tournamentId,
    rakeCollectedTotal: tbl.state.rakeCollectedTotal,
    serverSeedHash: tbl.state.serverSeedHash,
  };
}

function serializeTournamentSummary(t: PokerTournament) {
  const playersArr = Array.from(t.players.values());
  const remaining = playersArr.filter((p) => p.eliminatedAt === null && p.chips > 0);
  const avgStack = remaining.length > 0
    ? Math.round(remaining.reduce((s, p) => s + p.chips, 0) / remaining.length)
    : t.startingStack;
  const lvl = t.blindLevels[Math.min(t.currentLevelIndex, t.blindLevels.length - 1)];
  const nextLvl = t.blindLevels[t.currentLevelIndex + 1] ?? null;

  return {
    id: t.id,
    name: t.name,
    theme: t.theme,
    buyIn: t.buyIn,
    startingStack: t.startingStack,
    maxPlayers: t.maxPlayers,
    seatsPerTable: t.seatsPerTable,
    registeredCount: playersArr.length,
    remainingCount: remaining.length,
    prizePool: t.prizePool,
    payoutPercents: t.payoutPercents,
    status: t.status,
    currentLevel: lvl,
    nextLevel: nextLvl,
    levelEndsAt: t.levelEndsAt,
    avgStack,
    tableIds: t.tableIds,
    championName: t.championName,
    standings: playersArr
      .slice()
      .sort((a, b) => {
        if (a.finishRank !== null && b.finishRank !== null) return a.finishRank - b.finishRank;
        if (a.finishRank !== null) return 1;
        if (b.finishRank !== null) return -1;
        return b.chips - a.chips;
      })
      .map((p) => ({
        playerId: p.playerId,
        name: p.name,
        isBot: p.isBot,
        chips: p.chips,
        finishRank: p.finishRank,
        prizeAwarded: p.prizeAwarded,
        tableId: p.tableId,
      })),
  };
}

function broadcastLobbySnapshot() {
  const payload = {
    type: 'lobby_snapshot',
    tables: Array.from(tables.values()).map(serializeTableSummary),
    tournaments: Array.from(tournaments.values()).map(serializeTournamentSummary),
    settings: { maintenanceNotice: globalSettings.maintenanceNotice },
  };
  for (const client of allClients) {
    sendJson(client.ws, payload);
  }
}

function broadcastTableState(tbl: InternalTable) {
  const now = Date.now();
  const baseMeta = {
    type: 'table_state',
    tableId: tbl.state.config.id,
    tournamentId: tbl.tournamentId,
    serverNow: now,
  };
  for (const client of tbl.subscribers) {
    const sanitized = sanitizeTableForViewer(tbl.state, client.playerId);
    sendJson(client.ws, {
      ...baseMeta,
      state: sanitized,
    });
  }
  // Notify seated players who aren't actively viewing this table if it's their turn
  for (const seat of tbl.state.seats) {
    if (!seat.playerId || seat.isBot) continue;
    if (tbl.state.activeSeat === seat.seatIndex) {
      for (const client of allClients) {
        if (client.playerId === seat.playerId && !tbl.subscribers.has(client)) {
          sendJson(client.ws, {
            type: 'turn_alert',
            tableId: tbl.state.config.id,
            tableName: tbl.state.config.name,
            deadline: tbl.state.turnDeadline,
          });
        }
      }
    }
  }
}

function createCashTableInternal(config: PokerTableConfig, seedBots = 0): InternalTable {
  const { serverSeed, serverSeedHash } = makeSeedPair();
  const state = createInitialTableState(config, serverSeedHash);
  const tbl: InternalTable = {
    state,
    serverSeed,
    nextBotActionAt: null,
    nextHandAt: null,
    tournamentId: null,
    avgPot: roundMoney(config.bigBlind * 8),
    handsLastHour: 0,
    subscribers: new Set(),
  };

  for (let i = 0; i < Math.min(seedBots, config.maxSeats - 1); i++) {
    const bot = nextBotIdentity();
    const buyIn = roundMoney(Math.max(config.minBuyIn, Math.min(config.maxBuyIn, config.bigBlind * 100)));
    seatPlayerOnInternalTable(tbl, { ...bot, isBot: true, buyIn });
  }

  tables.set(config.id, tbl);
  if (getSeatedCount(tbl) >= 2 && !config.paused) {
    dealTableHand(tbl);
  }
  return tbl;
}

function dealTableHand(tbl: InternalTable) {
  if (tbl.state.config.paused) return;

  // Cash game bots auto-rebuy if busted
  if (!tbl.tournamentId) {
    for (const s of tbl.state.seats) {
      if (s.playerId && s.isBot && s.stack < tbl.state.config.bigBlind * 10) {
        s.stack = roundMoney(Math.max(tbl.state.config.minBuyIn, tbl.state.config.bigBlind * 100));
      }
    }
  }

  const { serverSeed, serverSeedHash } = makeSeedPair();
  tbl.serverSeed = serverSeed;
  const rng = createSeededRng(serverSeed, tbl.state.config.id, tbl.state.handNumber + 1).next;
  const started = startNewHand(tbl.state, rng, serverSeedHash);
  tbl.nextHandAt = null;
  if (started) {
    scheduleBotIfNeeded(tbl);
  }
  broadcastTableState(tbl);
}

function scheduleBotIfNeeded(tbl: InternalTable) {
  if (tbl.state.activeSeat === null || tbl.state.phase === 'waiting' || tbl.state.phase === 'showdown') {
    tbl.nextBotActionAt = null;
    return;
  }
  const active = tbl.state.seats[tbl.state.activeSeat];
  if (active && active.isBot) {
    tbl.nextBotActionAt = Date.now() + 850 + Math.floor(Math.random() * 650);
  } else {
    tbl.nextBotActionAt = null;
  }
}

function recordCompletedHand(tbl: InternalTable) {
  tbl.handsLastHour += 1;
  tbl.avgPot = roundMoney(tbl.avgPot * 0.78 + tbl.state.pot * 0.22);
  handAuditLog.unshift({
    id: `h_${crypto.randomUUID().slice(0, 8)}`,
    tableId: tbl.state.config.id,
    tableName: tbl.state.config.name,
    tournamentId: tbl.tournamentId,
    handNumber: tbl.state.handNumber,
    pot: tbl.state.pot,
    rake: tbl.state.lastHandRake,
    winners: tbl.state.awards.map((a) => ({
      name: a.name,
      amount: a.amount,
      handName: a.handName,
    })),
    serverSeedHash: tbl.state.serverSeedHash,
    timestamp: Date.now(),
  });
  if (handAuditLog.length > 80) handAuditLog.length = 80;

  // Sync tournament player chips & handle eliminations + Final Table merge
  if (tbl.tournamentId) {
    const t = tournaments.get(tbl.tournamentId);
    if (t) {
      syncTournamentAfterHand(t, tbl);
    }
  }
}

function syncTournamentAfterHand(t: PokerTournament, tbl: InternalTable) {
  const now = Date.now();
  const newlyBusted: TournamentPlayerRecord[] = [];
  for (const s of tbl.state.seats) {
    if (!s.playerId) continue;
    const rec = t.players.get(s.playerId);
    if (!rec) continue;
    rec.chips = s.stack;
    if (s.stack <= 0 && rec.eliminatedAt === null) {
      rec.eliminatedAt = now;
      newlyBusted.push(rec);
      // Clear seat so busted player is visibly removed next hand
      s.playerId = null;
      s.name = '';
      s.isBot = false;
      s.stack = 0;
      s.connected = false;
      s.inHand = false;
      s.holeCards = [];
    }
  }

  // Assign finish ranks for newly busted players
  if (newlyBusted.length > 0) {
    const aliveCount = Array.from(t.players.values()).filter((p) => p.eliminatedAt === null).length;
    newlyBusted.forEach((p, idx) => {
      const rank = aliveCount + newlyBusted.length - idx;
      p.finishRank = rank;
      p.tableId = null;
      const pct = t.payoutPercents[rank - 1];
      if (pct && pct > 0) {
        p.prizeAwarded = roundMoney((t.prizePool * pct) / 100);
      }
    });
  }

  // Check remaining players across all tournament tables
  const survivors = Array.from(t.players.values()).filter((p) => p.eliminatedAt === null);

  if (survivors.length <= 1 && (t.status === 'running' || t.status === 'final_table')) {
    t.status = 'finished';
    t.finishedAt = now;
    t.levelEndsAt = null;
    if (survivors.length === 1) {
      const champ = survivors[0];
      champ.finishRank = 1;
      champ.prizeAwarded = roundMoney((t.prizePool * (t.payoutPercents[0] ?? 100)) / 100);
      t.championName = champ.name;
    }
    // Pause all tables for finished MTT
    for (const tid of t.tableIds) {
      const tt = tables.get(tid);
      if (tt) tt.state.config.paused = true;
    }
    broadcastLobbySnapshot();
    return;
  }

  // Automatic Final Table Consolidation when survivors fit on a single table!
  if (t.tableIds.length > 1 && survivors.length <= t.seatsPerTable && t.status === 'running') {
    const finalTableId = t.tableIds[0];
    const finalTbl = tables.get(finalTableId);
    if (finalTbl) {
      t.status = 'final_table';
      finalTbl.state.config.name = `${t.name} · FINAL TABLE`;
      for (let i = 1; i < t.tableIds.length; i++) {
        const oldTbl = tables.get(t.tableIds[i]);
        if (!oldTbl) continue;
        for (const s of oldTbl.state.seats) {
          if (!s.playerId) continue;
          const rec = t.players.get(s.playerId);
          if (!rec || rec.eliminatedAt !== null || rec.chips <= 0) continue;
          seatPlayerOnInternalTable(finalTbl, {
            playerId: rec.playerId,
            name: rec.name,
            isBot: rec.isBot,
            color: s.avatarColor,
            buyIn: rec.chips,
          });
          rec.tableId = finalTableId;
        }
        // Transfer subscribers to Final Table
        for (const sub of oldTbl.subscribers) {
          sub.subscribedTables.delete(oldTbl.state.config.id);
          sub.subscribedTables.add(finalTableId);
          finalTbl.subscribers.add(sub);
        }
        tables.delete(oldTbl.state.config.id);
      }
      t.tableIds = [finalTableId];
      broadcastTableState(finalTbl);
      broadcastLobbySnapshot();
    }
  }
}

function createTournamentInternal(params: {
  id?: string;
  name: string;
  theme: PokerTheme;
  buyIn: number;
  startingStack: number;
  maxPlayers: number;
  seatsPerTable: 6 | 9;
  levelDurationSec: number;
  seedBots: number;
  autoStart?: boolean;
}): PokerTournament {
  const id = params.id || `mtt_${crypto.randomBytes(3).toString('hex')}`;
  const tableCount = Math.max(1, Math.ceil(params.maxPlayers / params.seatsPerTable));
  const tableIds: string[] = [];

  const blindLevels = DEFAULT_BLIND_LEVELS.map((lvl) => ({
    ...lvl,
    durationSec: params.levelDurationSec || lvl.durationSec,
  }));

  const t: PokerTournament = {
    id,
    name: params.name,
    theme: params.theme,
    buyIn: params.buyIn,
    startingStack: params.startingStack,
    maxPlayers: params.maxPlayers,
    seatsPerTable: params.seatsPerTable,
    blindLevels,
    payoutPercents: [50, 30, 20],
    currentLevelIndex: 0,
    levelEndsAt: null,
    status: 'registering',
    tableIds,
    players: new Map(),
    prizePool: 0,
    createdAt: Date.now(),
    finishedAt: null,
    championName: null,
  };

  for (let i = 0; i < tableCount; i++) {
    const tid = `${id}_t${i + 1}`;
    const cfg: PokerTableConfig = {
      id: tid,
      name: `${params.name} · Table ${i + 1}`,
      theme: params.theme,
      smallBlind: blindLevels[0].smallBlind,
      bigBlind: blindLevels[0].bigBlind,
      minBuyIn: params.startingStack,
      maxBuyIn: params.startingStack,
      maxSeats: params.seatsPerTable,
      rakePercent: 0, // MTT rake handled via entry fee
      rakeCap: 0,
      turnSeconds: globalSettings.defaultTurnSeconds,
      paused: true,
    };
    createCashTableInternal(cfg, 0);
    const tbl = tables.get(tid)!;
    tbl.tournamentId = id;
    tableIds.push(tid);
  }

  tournaments.set(id, t);

  const botCount = Math.min(params.seedBots, params.maxPlayers - 1);
  for (let i = 0; i < botCount; i++) {
    const bot = nextBotIdentity();
    registerPlayerInTournament(t, { playerId: bot.playerId, name: bot.name, isBot: true, color: bot.color });
  }

  if (params.autoStart && t.players.size >= 2) {
    startTournamentInternal(t);
  }

  return t;
}

function registerPlayerInTournament(
  t: PokerTournament,
  player: { playerId: string; name: string; isBot: boolean; color: string }
): { ok: boolean; tableId?: string; error?: string } {
  if (t.status === 'finished' || t.status === 'cancelled') {
    return { ok: false, error: 'Tournament is closed' };
  }
  const existing = t.players.get(player.playerId);
  if (existing) {
    return { ok: true, tableId: existing.tableId ?? t.tableIds[0] };
  }
  if (t.players.size >= t.maxPlayers) {
    return { ok: false, error: 'Tournament is full' };
  }

  // Pick table with fewest seated players for balanced seating
  let targetTid = t.tableIds[0];
  let bestCount = Infinity;
  for (const tid of t.tableIds) {
    const tbl = tables.get(tid);
    if (!tbl) continue;
    const count = getSeatedCount(tbl);
    if (count < tbl.state.config.maxSeats && count < bestCount) {
      bestCount = count;
      targetTid = tid;
    }
  }
  const targetTbl = tables.get(targetTid);
  if (!targetTbl) return { ok: false, error: 'No available table' };

  const seatIdx = seatPlayerOnInternalTable(targetTbl, {
    ...player,
    buyIn: t.startingStack,
  });
  if (seatIdx < 0) return { ok: false, error: 'Table full' };

  t.players.set(player.playerId, {
    playerId: player.playerId,
    name: player.name,
    isBot: player.isBot,
    chips: t.startingStack,
    eliminatedAt: null,
    finishRank: null,
    prizeAwarded: 0,
    tableId: targetTid,
  });
  t.prizePool = roundMoney(t.players.size * t.buyIn);

  if (t.status === 'running' || t.status === 'final_table') {
    targetTbl.state.config.paused = false;
    if (targetTbl.state.phase === 'waiting' && getSeatedCount(targetTbl) >= 2) {
      dealTableHand(targetTbl);
    } else {
      broadcastTableState(targetTbl);
    }
  }
  return { ok: true, tableId: targetTid };
}

function startTournamentInternal(t: PokerTournament) {
  if (t.status === 'finished' || t.status === 'cancelled') return;
  const lvl = t.blindLevels[t.currentLevelIndex];
  t.status = t.tableIds.length === 1 ? 'final_table' : 'running';
  t.levelEndsAt = Date.now() + lvl.durationSec * 1000;
  for (const tid of t.tableIds) {
    const tbl = tables.get(tid);
    if (!tbl) continue;
    tbl.state.config.smallBlind = lvl.smallBlind;
    tbl.state.config.bigBlind = lvl.bigBlind;
    tbl.state.config.paused = false;
    if (getSeatedCount(tbl) >= 2 && tbl.state.phase === 'waiting') {
      dealTableHand(tbl);
    } else {
      broadcastTableState(tbl);
    }
  }
  broadcastLobbySnapshot();
}

function advanceTournamentBlindLevel(t: PokerTournament) {
  if (t.currentLevelIndex < t.blindLevels.length - 1) {
    t.currentLevelIndex += 1;
  }
  const lvl = t.blindLevels[t.currentLevelIndex];
  t.levelEndsAt = Date.now() + lvl.durationSec * 1000;
  for (const tid of t.tableIds) {
    const tbl = tables.get(tid);
    if (!tbl) continue;
    tbl.state.config.smallBlind = lvl.smallBlind;
    tbl.state.config.bigBlind = lvl.bigBlind;
    broadcastTableState(tbl);
  }
  broadcastLobbySnapshot();
}

function seedInitialPokerWorld() {
  if (tables.size > 0) return;

  // 4 signature Phenom-inspired cash tables
  createCashTableInternal(
    {
      id: 'emerald-bay',
      name: 'Emerald Bay · 6-Max',
      theme: 'emerald',
      smallBlind: 0.5,
      bigBlind: 1,
      minBuyIn: 20,
      maxBuyIn: 200,
      maxSeats: 6,
      rakePercent: 5,
      rakeCap: 3,
      turnSeconds: 20,
      paused: false,
    },
    3
  );
  createCashTableInternal(
    {
      id: 'velvet-crown',
      name: 'Velvet Crown · 6-Max',
      theme: 'midnight',
      smallBlind: 1,
      bigBlind: 2,
      minBuyIn: 40,
      maxBuyIn: 400,
      maxSeats: 6,
      rakePercent: 5,
      rakeCap: 6,
      turnSeconds: 20,
      paused: false,
    },
    4
  );
  createCashTableInternal(
    {
      id: 'obsidian-vip',
      name: 'Obsidian VIP · High Roller',
      theme: 'obsidian',
      smallBlind: 5,
      bigBlind: 10,
      minBuyIn: 200,
      maxBuyIn: 2000,
      maxSeats: 6,
      rakePercent: 4,
      rakeCap: 15,
      turnSeconds: 25,
      paused: false,
    },
    2
  );
  createCashTableInternal(
    {
      id: 'lightning-hu',
      name: 'Lightning Duel · Heads-Up',
      theme: 'crimson',
      smallBlind: 2,
      bigBlind: 5,
      minBuyIn: 100,
      maxBuyIn: 500,
      maxSeats: 2,
      rakePercent: 4,
      rakeCap: 8,
      turnSeconds: 15,
      paused: false,
    },
    1
  );

  // 2 Live Multi-Table Tournaments (MTT)
  createTournamentInternal({
    id: 'daily-turbo-mtt',
    name: 'HourDrop Daily Turbo',
    theme: 'emerald',
    buyIn: 25,
    startingStack: 3000,
    maxPlayers: 12,
    seatsPerTable: 6,
    levelDurationSec: 90,
    seedBots: 7,
    autoStart: true,
  });

  createTournamentInternal({
    id: 'high-roller-mtt',
    name: 'Phenom High Roller MTT',
    theme: 'obsidian',
    buyIn: 100,
    startingStack: 5000,
    maxPlayers: 12,
    seatsPerTable: 6,
    levelDurationSec: 120,
    seedBots: 6,
    autoStart: false,
  });
}

let engineTickInterval: ReturnType<typeof setInterval> | null = null;

function runServerTick() {
  const now = Date.now();

  // Check MTT blind clocks
  for (const t of tournaments.values()) {
    if ((t.status === 'running' || t.status === 'final_table') && t.levelEndsAt && now >= t.levelEndsAt) {
      advanceTournamentBlindLevel(t);
    }
  }

  for (const tbl of tables.values()) {
    if (tbl.state.config.paused) continue;

    // Auto-start next hand after showdown pause
    if (tbl.state.phase === 'showdown') {
      if (tbl.nextHandAt === null) {
        tbl.nextHandAt = now + 3800;
      } else if (now >= tbl.nextHandAt) {
        dealTableHand(tbl);
      }
      continue;
    }

    // Idle table with 2+ players
    if (tbl.state.phase === 'waiting' && getSeatedCount(tbl) >= 2 && !tbl.tournamentId) {
      dealTableHand(tbl);
      continue;
    }

    // Bot turn execution
    if (tbl.state.activeSeat !== null && tbl.nextBotActionAt && now >= tbl.nextBotActionAt) {
      const seatIdx = tbl.state.activeSeat;
      const seat = tbl.state.seats[seatIdx];
      if (seat && seat.isBot) {
        const decision = chooseBotPokerAction(tbl.state, seatIdx);
        applyPokerAction(tbl.state, seatIdx, decision.action, decision.amount, now);
        if ((tbl.state.phase as string) === 'showdown') {
          recordCompletedHand(tbl);
          tbl.nextHandAt = now + 3800;
          tbl.nextBotActionAt = null;
        } else {
          scheduleBotIfNeeded(tbl);
        }
        broadcastTableState(tbl);
      }
      continue;
    }

    // Human turn timeout auto check/fold
    if (tbl.state.activeSeat !== null && tbl.state.turnDeadline && now >= tbl.state.turnDeadline) {
      const seatIdx = tbl.state.activeSeat;
      const seat = tbl.state.seats[seatIdx];
      if (seat && seat.inHand && !seat.folded) {
        const canCheck = roundMoney(tbl.state.currentBet - seat.betInRound) <= 0.0001;
        applyPokerAction(tbl.state, seatIdx, canCheck ? 'check' : 'fold', undefined, now);
        if ((tbl.state.phase as string) === 'showdown') {
          recordCompletedHand(tbl);
          tbl.nextHandAt = now + 3800;
          tbl.nextBotActionAt = null;
        } else {
          scheduleBotIfNeeded(tbl);
        }
        broadcastTableState(tbl);
      }
    }
  }
}

export function attachPokerWebSocketServer(_httpServer?: Server): WebSocketServer {
  seedInitialPokerWorld();

  if (!engineTickInterval) {
    engineTickInterval = setInterval(runServerTick, 500);
  }

  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      ws,
      playerId: `p_${crypto.randomBytes(6).toString('hex')}`,
      name: 'Player',
      subscribedTables: new Set(),
    };
    allClients.add(client);

    // Immediately push identity + lobby snapshot
    sendJson(ws, {
      type: 'welcome',
      playerId: client.playerId,
      tables: Array.from(tables.values()).map(serializeTableSummary),
      tournaments: Array.from(tournaments.values()).map(serializeTournamentSummary),
      settings: { maintenanceNotice: globalSettings.maintenanceNotice },
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        const type = String(msg?.type || '');

        if (type === 'set_identity') {
          const cleanName = String(msg.name || 'Player').trim().slice(0, 20) || 'Player';
          client.name = cleanName;
          return;
        }

        if (type === 'get_lobby') {
          sendJson(ws, {
            type: 'lobby_snapshot',
            tables: Array.from(tables.values()).map(serializeTableSummary),
            tournaments: Array.from(tournaments.values()).map(serializeTournamentSummary),
            settings: { maintenanceNotice: globalSettings.maintenanceNotice },
          });
          return;
        }

        if (type === 'subscribe') {
          const tableId = String(msg.tableId || '');
          const tbl = tables.get(tableId);
          if (!tbl) {
            sendJson(ws, { type: 'error', message: 'Table not found' });
            return;
          }
          client.subscribedTables.add(tableId);
          tbl.subscribers.add(client);
          sendJson(ws, {
            type: 'table_state',
            tableId,
            tournamentId: tbl.tournamentId,
            serverNow: Date.now(),
            state: sanitizeTableForViewer(tbl.state, client.playerId),
          });
          return;
        }

        if (type === 'unsubscribe') {
          const tableId = String(msg.tableId || '');
          client.subscribedTables.delete(tableId);
          const tbl = tables.get(tableId);
          tbl?.subscribers.delete(client);
          return;
        }

        if (type === 'sit') {
          const tableId = String(msg.tableId || '');
          const tbl = tables.get(tableId);
          if (!tbl) {
            sendJson(ws, { type: 'error', message: 'Table not found' });
            return;
          }
          if (tbl.tournamentId) {
            sendJson(ws, { type: 'error', message: 'Use tournament registration to join MTT tables.' });
            return;
          }
          const name = String(msg.name || client.name || 'Player').trim().slice(0, 20) || 'Player';
          client.name = name;
          const requestedBuyIn = Number(msg.buyIn);
          const buyIn = Number.isFinite(requestedBuyIn)
            ? roundMoney(Math.max(tbl.state.config.minBuyIn, Math.min(tbl.state.config.maxBuyIn, requestedBuyIn)))
            : tbl.state.config.minBuyIn;
          const preferredSeat = typeof msg.seatIndex === 'number' ? msg.seatIndex : undefined;

          const seatIdx = seatPlayerOnInternalTable(
            tbl,
            {
              playerId: client.playerId,
              name,
              isBot: false,
              color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
              buyIn,
            },
            preferredSeat
          );
          if (seatIdx < 0) {
            sendJson(ws, { type: 'error', message: 'No open seats available at this table' });
            return;
          }
          client.subscribedTables.add(tableId);
          tbl.subscribers.add(client);
          sendJson(ws, { type: 'seated', tableId, seatIndex: seatIdx, buyIn });
          if (tbl.state.phase === 'waiting' && getSeatedCount(tbl) >= 2) {
            dealTableHand(tbl);
          } else {
            broadcastTableState(tbl);
          }
          broadcastLobbySnapshot();
          return;
        }

        if (type === 'leave_seat') {
          const tableId = String(msg.tableId || '');
          const tbl = tables.get(tableId);
          if (!tbl) return;
          const seat = tbl.state.seats.find((s) => s.playerId === client.playerId);
          if (!seat) return;
          const refunded = seat.stack;
          if (tbl.state.activeSeat === seat.seatIndex) {
            applyPokerAction(tbl.state, seat.seatIndex, 'fold');
            if (tbl.state.phase === 'showdown') recordCompletedHand(tbl);
          }
          seat.playerId = null;
          seat.name = '';
          seat.isBot = false;
          seat.connected = false;
          seat.stack = 0;
          seat.holeCards = [];
          seat.inHand = false;
          seat.folded = true;
          sendJson(ws, { type: 'left_seat', tableId, refunded: tbl.tournamentId ? 0 : refunded });
          broadcastTableState(tbl);
          broadcastLobbySnapshot();
          return;
        }

        if (type === 'action') {
          const tableId = String(msg.tableId || '');
          const tbl = tables.get(tableId);
          if (!tbl) return;
          const seat = tbl.state.seats.find((s) => s.playerId === client.playerId);
          if (!seat) return;
          const action = String(msg.action || '') as PokerActionType;
          const amount = msg.amount !== undefined ? Number(msg.amount) : undefined;
          const res = applyPokerAction(tbl.state, seat.seatIndex, action, amount);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error || 'Action rejected' });
            return;
          }
          if (tbl.state.phase === 'showdown') {
            recordCompletedHand(tbl);
            tbl.nextHandAt = Date.now() + 3800;
            tbl.nextBotActionAt = null;
          } else {
            scheduleBotIfNeeded(tbl);
          }
          broadcastTableState(tbl);
          return;
        }

        if (type === 'register_tournament') {
          const tournamentId = String(msg.tournamentId || '');
          const t = tournaments.get(tournamentId);
          if (!t) {
            sendJson(ws, { type: 'error', message: 'Tournament not found' });
            return;
          }
          const name = String(msg.name || client.name || 'Player').trim().slice(0, 20) || 'Player';
          client.name = name;
          const reg = registerPlayerInTournament(t, {
            playerId: client.playerId,
            name,
            isBot: false,
            color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
          });
          if (!reg.ok) {
            sendJson(ws, { type: 'error', message: reg.error || 'Registration failed' });
            return;
          }
          const tableId = reg.tableId!;
          const tbl = tables.get(tableId);
          if (tbl) {
            client.subscribedTables.add(tableId);
            tbl.subscribers.add(client);
            sendJson(ws, {
              type: 'tournament_registered',
              tournamentId,
              tableId,
              buyIn: t.buyIn,
              tournament: serializeTournamentSummary(t),
            });
            broadcastTableState(tbl);
          }
          broadcastLobbySnapshot();
          return;
        }

        if (type === 'add_bot') {
          const tableId = String(msg.tableId || '');
          const tbl = tables.get(tableId);
          if (!tbl || tbl.tournamentId) return;
          const bot = nextBotIdentity();
          const buyIn = roundMoney(Math.max(tbl.state.config.minBuyIn, tbl.state.config.bigBlind * 100));
          seatPlayerOnInternalTable(tbl, { ...bot, isBot: true, buyIn });
          if (tbl.state.phase === 'waiting' && getSeatedCount(tbl) >= 2) {
            dealTableHand(tbl);
          } else {
            broadcastTableState(tbl);
          }
          broadcastLobbySnapshot();
          return;
        }

        if (type === 'chat') {
          const tableId = String(msg.tableId || '');
          const tbl = tables.get(tableId);
          const text = String(msg.text || '').trim().slice(0, 120);
          if (!tbl || !text) return;
          tbl.state.log = [
            {
              id: `c_${Date.now()}`,
              text: `${client.name}: ${text}`,
              timestamp: Date.now(),
              kind: 'system' as const,
            },
            ...tbl.state.log,
          ].slice(0, 40);
          broadcastTableState(tbl);
        }
      } catch {
        // ignore malformed packets
      }
    });

    ws.on('close', () => {
      for (const tid of client.subscribedTables) {
        const tbl = tables.get(tid);
        if (!tbl) continue;
        tbl.subscribers.delete(client);
        const seat = tbl.state.seats.find((s) => s.playerId === client.playerId);
        if (seat) {
          seat.connected = false;
        }
      }
      allClients.delete(client);
    });
  });

  return wss;
}

// ─── Admin Control Helpers ───
export function getActivePokerTableCount(): number {
  return tables.size;
}

export function getPokerAdminOverview() {
  const tableList = Array.from(tables.values()).map((tbl) => ({
    ...serializeTableSummary(tbl),
    seats: tbl.state.seats
      .filter((s) => s.playerId !== null)
      .map((s) => ({
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        name: s.name,
        isBot: s.isBot,
        stack: s.stack,
        connected: s.connected,
      })),
  }));

  const totalSeatedPlayers = tableList.reduce((sum, t) => sum + t.seated, 0);
  const totalChipsInPlay = roundMoney(
    tableList.reduce(
      (sum, t) => sum + t.seats.reduce((ss, p) => ss + p.stack, 0),
      0
    )
  );
  const totalRakeCollected = roundMoney(
    tableList.reduce((sum, t) => sum + t.rakeCollectedTotal, 0)
  );

  return {
    uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
    connectedSockets: allClients.size,
    totalTables: tables.size,
    totalTournaments: tournaments.size,
    totalSeatedPlayers,
    totalChipsInPlay,
    totalRakeCollected,
    settings: globalSettings,
    tables: tableList,
    tournaments: Array.from(tournaments.values()).map(serializeTournamentSummary),
    recentHands: handAuditLog.slice(0, 30),
  };
}

export function adminCreateTable(params: {
  name: string;
  theme?: PokerTheme;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  maxSeats: 2 | 6 | 9;
  rakePercent?: number;
  rakeCap?: number;
  turnSeconds?: number;
  seedBots?: number;
}) {
  const id = `tbl_${crypto.randomBytes(3).toString('hex')}`;
  const theme: PokerTheme =
    params.theme === 'midnight' || params.theme === 'obsidian' || params.theme === 'crimson'
      ? params.theme
      : 'emerald';
  const maxSeats: 2 | 6 | 9 = params.maxSeats === 2 || params.maxSeats === 9 ? params.maxSeats : 6;
  const tbl = createCashTableInternal(
    {
      id,
      name: params.name.trim().slice(0, 40) || 'Custom Table',
      theme,
      smallBlind: Math.max(0.05, Number(params.smallBlind) || 1),
      bigBlind: Math.max(0.1, Number(params.bigBlind) || 2),
      minBuyIn: Math.max(1, Number(params.minBuyIn) || 40),
      maxBuyIn: Math.max(10, Number(params.maxBuyIn) || 400),
      maxSeats,
      rakePercent: Math.max(0, Math.min(15, Number(params.rakePercent ?? globalSettings.defaultRakePercent))),
      rakeCap: Math.max(0, Number(params.rakeCap ?? globalSettings.defaultRakeCap)),
      turnSeconds: Math.max(8, Math.min(60, Number(params.turnSeconds ?? globalSettings.defaultTurnSeconds))),
      paused: false,
    },
    Math.max(0, Math.min(maxSeats - 1, Number(params.seedBots ?? 2)))
  );
  broadcastLobbySnapshot();
  return serializeTableSummary(tbl);
}

export function adminUpdateTable(
  tableId: string,
  patch: {
    name?: string;
    paused?: boolean;
    rakePercent?: number;
    rakeCap?: number;
    turnSeconds?: number;
    smallBlind?: number;
    bigBlind?: number;
    addBot?: boolean;
    removeBot?: boolean;
  }
) {
  const tbl = tables.get(tableId);
  if (!tbl) return null;

  if (typeof patch.name === 'string' && patch.name.trim()) {
    tbl.state.config.name = patch.name.trim().slice(0, 40);
  }
  if (typeof patch.paused === 'boolean') {
    tbl.state.config.paused = patch.paused;
  }
  if (typeof patch.rakePercent === 'number' && Number.isFinite(patch.rakePercent)) {
    tbl.state.config.rakePercent = Math.max(0, Math.min(15, patch.rakePercent));
  }
  if (typeof patch.rakeCap === 'number' && Number.isFinite(patch.rakeCap)) {
    tbl.state.config.rakeCap = Math.max(0, patch.rakeCap);
  }
  if (typeof patch.turnSeconds === 'number' && Number.isFinite(patch.turnSeconds)) {
    tbl.state.config.turnSeconds = Math.max(8, Math.min(60, Math.round(patch.turnSeconds)));
  }
  if (typeof patch.smallBlind === 'number' && patch.smallBlind > 0) {
    tbl.state.config.smallBlind = patch.smallBlind;
  }
  if (typeof patch.bigBlind === 'number' && patch.bigBlind > 0) {
    tbl.state.config.bigBlind = patch.bigBlind;
  }
  if (patch.addBot) {
    const bot = nextBotIdentity();
    const buyIn = roundMoney(Math.max(tbl.state.config.minBuyIn, tbl.state.config.bigBlind * 100));
    seatPlayerOnInternalTable(tbl, { ...bot, isBot: true, buyIn });
  }
  if (patch.removeBot) {
    const botSeat = tbl.state.seats.find((s) => s.playerId !== null && s.isBot);
    if (botSeat) {
      botSeat.playerId = null;
      botSeat.name = '';
      botSeat.isBot = false;
      botSeat.stack = 0;
      botSeat.inHand = false;
      botSeat.folded = true;
      botSeat.holeCards = [];
    }
  }
  broadcastTableState(tbl);
  broadcastLobbySnapshot();
  return serializeTableSummary(tbl);
}

export function adminDeleteTable(tableId: string): boolean {
  const tbl = tables.get(tableId);
  if (!tbl) return false;
  for (const sub of tbl.subscribers) {
    sub.subscribedTables.delete(tableId);
    sendJson(sub.ws, { type: 'table_closed', tableId });
  }
  tables.delete(tableId);
  broadcastLobbySnapshot();
  return true;
}

export function adminForceDealTable(tableId: string): boolean {
  const tbl = tables.get(tableId);
  if (!tbl) return false;
  tbl.state.config.paused = false;
  dealTableHand(tbl);
  return true;
}

export function adminKickSeat(tableId: string, seatIndex: number): boolean {
  const tbl = tables.get(tableId);
  if (!tbl) return false;
  const seat = tbl.state.seats[seatIndex];
  if (!seat || !seat.playerId) return false;
  const kickedId = seat.playerId;
  seat.playerId = null;
  seat.name = '';
  seat.isBot = false;
  seat.connected = false;
  seat.stack = 0;
  seat.inHand = false;
  seat.folded = true;
  seat.holeCards = [];
  for (const c of allClients) {
    if (c.playerId === kickedId) {
      sendJson(c.ws, { type: 'kicked', tableId, message: 'Removed from table by administrator.' });
    }
  }
  broadcastTableState(tbl);
  broadcastLobbySnapshot();
  return true;
}

export function adminCreateTournament(params: {
  name: string;
  theme?: PokerTheme;
  buyIn: number;
  startingStack: number;
  maxPlayers: number;
  seatsPerTable?: 6 | 9;
  levelDurationSec?: number;
  seedBots?: number;
  autoStart?: boolean;
}) {
  const theme: PokerTheme =
    params.theme === 'midnight' || params.theme === 'obsidian' || params.theme === 'crimson'
      ? params.theme
      : 'emerald';
  const t = createTournamentInternal({
    name: params.name.trim().slice(0, 48) || 'Custom MTT',
    theme,
    buyIn: Math.max(0, Number(params.buyIn) || 25),
    startingStack: Math.max(500, Math.round(Number(params.startingStack) || 3000)),
    maxPlayers: Math.max(4, Math.min(36, Math.round(Number(params.maxPlayers) || 12))),
    seatsPerTable: params.seatsPerTable === 9 ? 9 : 6,
    levelDurationSec: Math.max(30, Math.min(600, Math.round(Number(params.levelDurationSec) || 90))),
    seedBots: Math.max(0, Number(params.seedBots ?? 4)),
    autoStart: Boolean(params.autoStart),
  });
  broadcastLobbySnapshot();
  return serializeTournamentSummary(t);
}

export function adminTournamentAction(
  tournamentId: string,
  action: 'start' | 'next_level' | 'cancel'
) {
  const t = tournaments.get(tournamentId);
  if (!t) return null;
  if (action === 'start') {
    startTournamentInternal(t);
  } else if (action === 'next_level') {
    advanceTournamentBlindLevel(t);
  } else if (action === 'cancel') {
    t.status = 'cancelled';
    t.levelEndsAt = null;
    for (const tid of t.tableIds) {
      adminDeleteTable(tid);
    }
    t.tableIds = [];
  }
  broadcastLobbySnapshot();
  return serializeTournamentSummary(t);
}

export function adminUpdateSettings(patch: Partial<GlobalPokerSettings>): GlobalPokerSettings {
  if (typeof patch.defaultRakePercent === 'number' && Number.isFinite(patch.defaultRakePercent)) {
    globalSettings.defaultRakePercent = Math.max(0, Math.min(15, patch.defaultRakePercent));
  }
  if (typeof patch.defaultRakeCap === 'number' && Number.isFinite(patch.defaultRakeCap)) {
    globalSettings.defaultRakeCap = Math.max(0, patch.defaultRakeCap);
  }
  if (typeof patch.defaultTurnSeconds === 'number' && Number.isFinite(patch.defaultTurnSeconds)) {
    globalSettings.defaultTurnSeconds = Math.max(8, Math.min(60, Math.round(patch.defaultTurnSeconds)));
  }
  if (typeof patch.maintenanceNotice === 'string') {
    globalSettings.maintenanceNotice = patch.maintenanceNotice.trim().slice(0, 180);
  }
  broadcastLobbySnapshot();
  return { ...globalSettings };
}
