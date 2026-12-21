export type LudoColor = 'red' | 'green' | 'yellow' | 'blue';

export const LUDO_COLORS: LudoColor[] = ['red', 'green', 'yellow', 'blue'];

export const LUDO_COLOR_META: Record<
  LudoColor,
  { name: string; hex: string; light: string; dark: string; startIndex: number }
> = {
  red: { name: 'Red', hex: '#ef4444', light: '#fca5a5', dark: '#7f1d1d', startIndex: 0 },
  green: { name: 'Green', hex: '#22c55e', light: '#86efac', dark: '#14532d', startIndex: 13 },
  yellow: { name: 'Yellow', hex: '#facc15', light: '#fef08a', dark: '#713f12', startIndex: 26 },
  blue: { name: 'Blue', hex: '#38bdf8', light: '#bae6fd', dark: '#0c4a6e', startIndex: 39 },
};

/**
 * 52-tile shared clockwise outer ring in [row, col] coordinates on a 15×15 board.
 */
export const MAIN_RING_COORDS: [number, number][] = [
  // Red arm ascending (0..4)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm outbound (5..10)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // Left turn (11)
  [7, 0],
  // Green arm inbound (12..17)
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Top arm ascending (18..23)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // Top turn (24)
  [0, 7],
  // Yellow arm descending (25..30)
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm outbound (31..36)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // Right turn (37)
  [7, 14],
  // Blue arm inbound (38..43)
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm descending (44..49)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // Bottom turn (50) & red approach (51)
  [14, 7], [14, 6],
];

/** 4 colored home columns (progress 51..55) + center finish slot (56) */
export const HOME_COLUMN_COORDS: Record<LudoColor, [number, number][]> = {
  red: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  yellow: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  blue: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
};

/** 4 yard base token slots inside each color's 6×6 corner square */
export const YARD_TOKEN_COORDS: Record<LudoColor, [number, number][]> = {
  red: [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]],
  green: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]],
  yellow: [[1.5, 10.5], [1.5, 12.5], [3.5, 10.5], [3.5, 12.5]],
  blue: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]],
};

/** 4 colored start squares + 4 symmetric star safe squares */
export const SAFE_RING_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const STAR_RING_INDICES = [8, 21, 34, 47];

export const LUDO_FINISH_PROGRESS = 56;

export interface LudoPlayerState {
  color: LudoColor;
  name: string;
  isBot: boolean;
  connected: boolean;
  /** Progress for each of 4 tokens: -1 = yard, 0..50 = outer ring, 51..55 = home lane, 56 = finished */
  tokens: number[];
}

export interface LudoFxEvent {
  id: string;
  type: 'capture' | 'finish' | 'six' | 'win' | 'deploy';
  color: LudoColor;
  victimColor?: LudoColor;
  row: number;
  col: number;
  message: string;
}

export interface LudoGameState {
  phase: 'lobby' | 'rolling' | 'moving' | 'finished';
  players: LudoPlayerState[];
  currentTurnIdx: number;
  diceValue: number | null;
  legalTokenIndices: number[];
  consecutiveSixes: number;
  winnerColor: LudoColor | null;
  stake: number;
  pot: number;
  lastMessage: string;
  lastFx: LudoFxEvent | null;
}

export function getRingIndex(color: LudoColor, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (LUDO_COLOR_META[color].startIndex + progress) % 52;
}

export function getLudoTokenCoord(
  color: LudoColor,
  tokenIndex: number,
  progress: number
): [number, number] {
  if (progress < 0) return YARD_TOKEN_COORDS[color][tokenIndex] ?? YARD_TOKEN_COORDS[color][0];
  if (progress <= 50) {
    const ringIdx = getRingIndex(color, progress)!;
    return MAIN_RING_COORDS[ringIdx];
  }
  const homeIdx = Math.min(5, progress - 51);
  return HOME_COLUMN_COORDS[color][homeIdx];
}

export function getLegalTokenIndices(player: LudoPlayerState, diceValue: number): number[] {
  const legal: number[] = [];
  player.tokens.forEach((prog, idx) => {
    if (prog === -1) {
      if (diceValue === 6) legal.push(idx);
    } else if (prog < LUDO_FINISH_PROGRESS) {
      if (prog + diceValue <= LUDO_FINISH_PROGRESS) legal.push(idx);
    }
  });
  return legal;
}

export function createLudoInitialState(
  players: { color: LudoColor; name: string; isBot: boolean; connected?: boolean }[],
  stake = 10,
  startImmediately = false
): LudoGameState {
  const fullPlayers: LudoPlayerState[] = players.map((p) => ({
    color: p.color,
    name: p.name,
    isBot: p.isBot,
    connected: p.connected ?? true,
    tokens: [-1, -1, -1, -1],
  }));

  return {
    phase: startImmediately ? 'rolling' : 'lobby',
    players: fullPlayers,
    currentTurnIdx: 0,
    diceValue: null,
    legalTokenIndices: [],
    consecutiveSixes: 0,
    winnerColor: null,
    stake,
    pot: Math.round(stake * fullPlayers.length * 100) / 100,
    lastMessage: startImmediately
      ? `${fullPlayers[0]?.name ?? 'Player'}'s turn — roll the dice!`
      : 'Waiting for players…',
    lastFx: null,
  };
}

/** Applies a dice roll to the authoritative Ludo state */
export function applyLudoRoll(state: LudoGameState, diceValue: number): LudoGameState {
  if (state.phase !== 'rolling' || state.players.length === 0) return state;
  const player = state.players[state.currentTurnIdx];
  const legal = getLegalTokenIndices(player, diceValue);

  const fxSix: LudoFxEvent | null =
    diceValue === 6
      ? {
          id: `six_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'six',
          color: player.color,
          row: 7,
          col: 7,
          message: `${player.name} rolled a 6!`,
        }
      : null;

  if (legal.length === 0) {
    const nextIdx = (state.currentTurnIdx + 1) % state.players.length;
    return {
      ...state,
      diceValue,
      legalTokenIndices: [],
      consecutiveSixes: 0,
      phase: 'rolling',
      currentTurnIdx: nextIdx,
      lastMessage: `${player.name} rolled ${diceValue} — no legal moves. ${state.players[nextIdx].name}'s turn.`,
      lastFx: fxSix,
    };
  }

  return {
    ...state,
    diceValue,
    legalTokenIndices: legal,
    consecutiveSixes: diceValue === 6 ? state.consecutiveSixes + 1 : 0,
    phase: 'moving',
    lastMessage: `${player.name} rolled ${diceValue} — pick a glowing token!`,
    lastFx: fxSix,
  };
}

/** Moves a token and evaluates captures, extra turns, and wins */
export function applyLudoMove(state: LudoGameState, tokenIndex: number): LudoGameState {
  if (state.phase !== 'moving' || state.diceValue === null) return state;
  if (!state.legalTokenIndices.includes(tokenIndex)) return state;

  const dice = state.diceValue;
  const players = state.players.map((p) => ({ ...p, tokens: [...p.tokens] }));
  const mover = players[state.currentTurnIdx];
  const prevProg = mover.tokens[tokenIndex];
  const nextProg = prevProg === -1 ? 0 : prevProg + dice;
  mover.tokens[tokenIndex] = nextProg;

  const [destRow, destCol] = getLudoTokenCoord(mover.color, tokenIndex, nextProg);
  let capturedColor: LudoColor | undefined;
  let capturedName = '';

  // Check capture on non-safe outer ring square
  const destRing = getRingIndex(mover.color, nextProg);
  if (destRing !== null && !SAFE_RING_INDICES.has(destRing)) {
    for (let pi = 0; pi < players.length; pi++) {
      if (pi === state.currentTurnIdx) continue;
      const opp = players[pi];
      for (let ti = 0; ti < opp.tokens.length; ti++) {
        const oppRing = getRingIndex(opp.color, opp.tokens[ti]);
        if (oppRing === destRing) {
          opp.tokens[ti] = -1;
          capturedColor = opp.color;
          capturedName = opp.name;
        }
      }
    }
  }

  const finishedToken = nextProg === LUDO_FINISH_PROGRESS;
  const allFinished = mover.tokens.every((t) => t === LUDO_FINISH_PROGRESS);

  let fx: LudoFxEvent | null = null;
  let message = `${mover.name} moved token #${tokenIndex + 1}.`;

  if (allFinished) {
    fx = {
      id: `win_${Date.now()}`,
      type: 'win',
      color: mover.color,
      row: destRow,
      col: destCol,
      message: `${mover.name} WINS $${state.pot.toFixed(2)}!`,
    };
    return {
      ...state,
      players,
      phase: 'finished',
      winnerColor: mover.color,
      legalTokenIndices: [],
      lastMessage: fx.message,
      lastFx: fx,
    };
  }

  if (capturedColor) {
    fx = {
      id: `cap_${Date.now()}`,
      type: 'capture',
      color: mover.color,
      victimColor: capturedColor,
      row: destRow,
      col: destCol,
      message: `${mover.name} captured ${capturedName}! Extra turn!`,
    };
    message = fx.message;
  } else if (finishedToken) {
    fx = {
      id: `fin_${Date.now()}`,
      type: 'finish',
      color: mover.color,
      row: destRow,
      col: destCol,
      message: `${mover.name} brought a token HOME! Extra turn!`,
    };
    message = fx.message;
  } else if (prevProg === -1) {
    fx = {
      id: `dep_${Date.now()}`,
      type: 'deploy',
      color: mover.color,
      row: destRow,
      col: destCol,
      message: `${mover.name} deployed a token! Roll again!`,
    };
    message = fx.message;
  }

  const extraTurn = dice === 6 || Boolean(capturedColor) || finishedToken;
  const nextTurnIdx = extraTurn ? state.currentTurnIdx : (state.currentTurnIdx + 1) % players.length;

  return {
    ...state,
    players,
    phase: 'rolling',
    currentTurnIdx: nextTurnIdx,
    legalTokenIndices: [],
    lastMessage: extraTurn
      ? message
      : `${message} ${players[nextTurnIdx].name}'s turn.`,
    lastFx: fx,
  };
}

/** Smart heuristic bot move selector: prioritizes Capture > Finish > Deploy > Advance */
export function chooseBotLudoToken(state: LudoGameState): number {
  const player = state.players[state.currentTurnIdx];
  const dice = state.diceValue ?? 1;
  const legal = state.legalTokenIndices;
  if (legal.length === 0) return -1;
  if (legal.length === 1) return legal[0];

  let bestToken = legal[0];
  let bestScore = -1;

  for (const idx of legal) {
    const prev = player.tokens[idx];
    const next = prev === -1 ? 0 : prev + dice;
    let score = next;

    if (next === LUDO_FINISH_PROGRESS) score += 200;
    if (prev === -1) score += 75;

    const ring = getRingIndex(player.color, next);
    if (ring !== null) {
      if (SAFE_RING_INDICES.has(ring)) score += 25;
      else {
        for (const opp of state.players) {
          if (opp.color === player.color) continue;
          if (opp.tokens.some((t) => getRingIndex(opp.color, t) === ring)) {
            score += 140; // big priority for capture!
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestToken = idx;
    }
  }

  return bestToken;
}
