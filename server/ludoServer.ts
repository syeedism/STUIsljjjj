import { randomInt, randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  LUDO_COLORS,
  applyLudoMove,
  applyLudoRoll,
  chooseBotLudoToken,
  createLudoInitialState,
  type LudoColor,
  type LudoGameState,
} from '../src/games/ludoEngine.ts';

interface SeatInfo {
  color: LudoColor;
  name: string;
  isBot: boolean;
  sessionToken: string;
  ws: WebSocket | null;
}

interface LudoRoom {
  code: string;
  maxPlayers: number;
  stake: number;
  hostToken: string;
  seats: SeatInfo[];
  state: LudoGameState;
  botTimer: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

const rooms = new Map<string, LudoRoom>();

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[randomInt(0, chars.length)];
  }
  return rooms.has(code) ? makeRoomCode() : code;
}

function sendJson(ws: WebSocket | null, payload: unknown) {
  if (ws && ws.readyState === 1) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket race
    }
  }
}

function syncRoomPlayersFromSeats(room: LudoRoom) {
  room.state.players = room.state.players.map((p) => {
    const seat = room.seats.find((s) => s.color === p.color);
    return {
      ...p,
      connected: seat ? seat.isBot || Boolean(seat.ws && seat.ws.readyState === 1) : false,
    };
  });
}

function broadcastRoom(room: LudoRoom) {
  syncRoomPlayersFromSeats(room);
  for (const seat of room.seats) {
    if (!seat.isBot && seat.ws) {
      sendJson(seat.ws, {
        type: 'ROOM_UPDATE',
        roomCode: room.code,
        maxPlayers: room.maxPlayers,
        stake: room.stake,
        yourColor: seat.color,
        isHost: seat.sessionToken === room.hostToken,
        state: room.state,
      });
    }
  }
}

function maybeScheduleBotTurn(room: LudoRoom) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (room.state.phase === 'lobby' || room.state.phase === 'finished') return;
  const activePlayer = room.state.players[room.state.currentTurnIdx];
  if (!activePlayer || !activePlayer.isBot) return;

  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (room.state.phase === 'rolling') {
      const dice = randomInt(1, 7);
      room.state = applyLudoRoll(room.state, dice);
      broadcastRoom(room);
      maybeScheduleBotTurn(room);
    } else if (room.state.phase === 'moving') {
      const tokenIdx = chooseBotLudoToken(room.state);
      if (tokenIdx >= 0) {
        room.state = applyLudoMove(room.state, tokenIdx);
        broadcastRoom(room);
        maybeScheduleBotTurn(room);
      }
    }
  }, 650);
}

/**
 * Attaches the authoritative Ludo WebSocket multiplayer server onto the shared
 * Express HTTP server at path `/ws/ludo`.
 */
export function attachLudoWebSocketServer(_httpServer?: Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    let joinedRoomCode: string | null = null;
    let joinedToken: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        sendJson(ws, { type: 'ERROR', message: 'Invalid JSON payload' });
        return;
      }

      const type = String(msg.type || '');

      if (type === 'CREATE_ROOM') {
        const playerName = String(msg.playerName || 'Host').slice(0, 18);
        const maxPlayers = msg.maxPlayers === 2 ? 2 : 4;
        const stake = Math.max(0, Math.min(1000, Number(msg.stake) || 10));
        const code = makeRoomCode();
        const token = randomBytes(12).toString('hex');
        const seat: SeatInfo = {
          color: LUDO_COLORS[0],
          name: playerName,
          isBot: false,
          sessionToken: token,
          ws,
        };
        const room: LudoRoom = {
          code,
          maxPlayers,
          stake,
          hostToken: token,
          seats: [seat],
          state: createLudoInitialState([{ color: seat.color, name: seat.name, isBot: false }], stake, false),
          botTimer: null,
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        joinedRoomCode = code;
        joinedToken = token;
        sendJson(ws, { type: 'ROOM_CREATED', roomCode: code, sessionToken: token });
        broadcastRoom(room);
        return;
      }

      if (type === 'JOIN_ROOM') {
        const code = String(msg.roomCode || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'ERROR', message: `Room ${code} not found` });
          return;
        }
        const providedToken = typeof msg.sessionToken === 'string' ? msg.sessionToken : null;
        if (providedToken) {
          const existing = room.seats.find((s) => s.sessionToken === providedToken);
          if (existing) {
            existing.ws = ws;
            joinedRoomCode = code;
            joinedToken = providedToken;
            sendJson(ws, { type: 'ROOM_JOINED', roomCode: code, sessionToken: providedToken });
            broadcastRoom(room);
            return;
          }
        }
        if (room.state.phase !== 'lobby') {
          sendJson(ws, { type: 'ERROR', message: 'Match already in progress' });
          return;
        }
        if (room.seats.length >= room.maxPlayers) {
          sendJson(ws, { type: 'ERROR', message: 'Room is full' });
          return;
        }
        const takenColors = new Set(room.seats.map((s) => s.color));
        const nextColor = LUDO_COLORS.find((c) => !takenColors.has(c));
        if (!nextColor) {
          sendJson(ws, { type: 'ERROR', message: 'No open seats' });
          return;
        }
        const token = randomBytes(12).toString('hex');
        const playerName = String(msg.playerName || `Player ${room.seats.length + 1}`).slice(0, 18);
        room.seats.push({
          color: nextColor,
          name: playerName,
          isBot: false,
          sessionToken: token,
          ws,
        });
        room.state = createLudoInitialState(
          room.seats.map((s) => ({ color: s.color, name: s.name, isBot: s.isBot })),
          room.stake,
          false
        );
        joinedRoomCode = code;
        joinedToken = token;
        sendJson(ws, { type: 'ROOM_JOINED', roomCode: code, sessionToken: token });
        broadcastRoom(room);
        return;
      }

      if (!joinedRoomCode || !joinedToken) {
        sendJson(ws, { type: 'ERROR', message: 'Join or create a room first' });
        return;
      }
      const room = rooms.get(joinedRoomCode);
      if (!room) {
        sendJson(ws, { type: 'ERROR', message: 'Room expired' });
        return;
      }
      const senderSeat = room.seats.find((s) => s.sessionToken === joinedToken);
      if (!senderSeat) return;

      if (type === 'ADD_BOT') {
        if (room.state.phase !== 'lobby' || joinedToken !== room.hostToken) return;
        if (room.seats.length >= room.maxPlayers) return;
        const taken = new Set(room.seats.map((s) => s.color));
        const nextColor = LUDO_COLORS.find((c) => !taken.has(c));
        if (!nextColor) return;
        room.seats.push({
          color: nextColor,
          name: `Bot ${nextColor.toUpperCase()}`,
          isBot: true,
          sessionToken: `bot_${nextColor}_${randomBytes(4).toString('hex')}`,
          ws: null,
        });
        room.state = createLudoInitialState(
          room.seats.map((s) => ({ color: s.color, name: s.name, isBot: s.isBot })),
          room.stake,
          false
        );
        broadcastRoom(room);
        return;
      }

      if (type === 'START_GAME') {
        if (room.state.phase !== 'lobby' || joinedToken !== room.hostToken) return;
        if (room.seats.length < 2) {
          sendJson(ws, { type: 'ERROR', message: 'Need at least 2 players (or add a bot)' });
          return;
        }
        room.state = createLudoInitialState(
          room.seats.map((s) => ({ color: s.color, name: s.name, isBot: s.isBot })),
          room.stake,
          true
        );
        broadcastRoom(room);
        maybeScheduleBotTurn(room);
        return;
      }

      if (type === 'ROLL_DICE') {
        const active = room.state.players[room.state.currentTurnIdx];
        if (!active || active.color !== senderSeat.color || room.state.phase !== 'rolling') return;
        const dice = randomInt(1, 7);
        room.state = applyLudoRoll(room.state, dice);
        broadcastRoom(room);
        maybeScheduleBotTurn(room);
        return;
      }

      if (type === 'MOVE_TOKEN') {
        const active = room.state.players[room.state.currentTurnIdx];
        if (!active || active.color !== senderSeat.color || room.state.phase !== 'moving') return;
        const tokenIndex = Number(msg.tokenIndex);
        room.state = applyLudoMove(room.state, tokenIndex);
        broadcastRoom(room);
        maybeScheduleBotTurn(room);
        return;
      }

      if (type === 'REMATCH') {
        if (room.state.phase !== 'finished') return;
        room.state = createLudoInitialState(
          room.seats.map((s) => ({ color: s.color, name: s.name, isBot: s.isBot })),
          room.stake,
          true
        );
        broadcastRoom(room);
        maybeScheduleBotTurn(room);
      }
    });

    ws.on('close', () => {
      if (joinedRoomCode && joinedToken) {
        const room = rooms.get(joinedRoomCode);
        if (room) {
          const seat = room.seats.find((s) => s.sessionToken === joinedToken);
          if (seat) {
            seat.ws = null;
            broadcastRoom(room);
          }
        }
      }
    });
  });

  // Periodic cleanup of stale empty rooms (>2 hours)
  setInterval(() => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [code, room] of rooms.entries()) {
      const anyConnected = room.seats.some((s) => !s.isBot && s.ws && s.ws.readyState === 1);
      if (!anyConnected && room.createdAt < cutoff) {
        if (room.botTimer) clearTimeout(room.botTimer);
        rooms.delete(code);
      }
    }
  }, 15 * 60 * 1000).unref?.();
  return wss;
}

export function getActiveLudoRoomCount(): number {
  return rooms.size;
}
