export type SnakesRiskMode = 'classic' | 'viper' | 'inferno';

export interface SnakesBoardConfig {
  id: SnakesRiskMode;
  label: string;
  maxMultiplier: number;
  accent: string;
  ladders: Record<number, number>; // start -> top
  snakes: Record<number, number>; // head -> tail
}

export const SNAKES_BOARDS: Record<SnakesRiskMode, SnakesBoardConfig> = {
  classic: {
    id: 'classic',
    label: 'Classic',
    maxMultiplier: 10,
    accent: '#22c55e',
    ladders: {
      4: 25,
      13: 46,
      33: 49,
      42: 63,
      50: 69,
      62: 81,
      74: 92,
    },
    snakes: {
      27: 5,
      40: 3,
      43: 18,
      54: 31,
      76: 58,
      98: 41,
    },
  },
  viper: {
    id: 'viper',
    label: 'Viper',
    maxMultiplier: 25,
    accent: '#f59e0b',
    ladders: {
      5: 26,
      19: 39,
      34: 55,
      48: 68,
      64: 83,
      77: 95,
    },
    snakes: {
      24: 7,
      36: 14,
      49: 21,
      56: 29,
      66: 44,
      73: 52,
      87: 45,
      94: 53,
      99: 38,
    },
  },
  inferno: {
    id: 'inferno',
    label: 'Inferno',
    maxMultiplier: 50,
    accent: '#ef4444',
    ladders: {
      6: 35,
      22: 58,
      44: 78,
      61: 89,
      72: 96,
    },
    snakes: {
      17: 3,
      28: 9,
      38: 12,
      47: 19,
      53: 26,
      63: 34,
      69: 41,
      79: 48,
      86: 51,
      92: 60,
      95: 43,
      99: 20,
    },
  },
};

export const SNAKES_MAX_SHIELDS = 3;

export interface SnakesMoveOutcome {
  fromTile: number;
  diceValue: number;
  landedTile: number;
  finalTile: number;
  event: 'normal' | 'ladder' | 'snake' | 'overshoot' | 'victory' | 'bust';
  shieldsAfter: number;
  multiplierAfter: number;
  stepPath: number[]; // tile-by-tile hops for crisp animation
}

/**
 * Converts board tile number (1..100) into 0-indexed (row, col) coordinates
 * in standard boustrophedon layout: tile 1 bottom-left (9,0), tile 100 top-left (0,0).
 */
export function tileToGridCoord(tile: number): { row: number; col: number } {
  const clamped = Math.max(1, Math.min(100, tile));
  const zero = clamped - 1;
  const rowFromBottom = Math.floor(zero / 10);
  const posInRow = zero % 10;
  const col = rowFromBottom % 2 === 0 ? posInRow : 9 - posInRow;
  const row = 9 - rowFromBottom;
  return { row, col };
}

/** Center percentage coordinates (0..100) inside the 10×10 board for SVG ladders & snakes */
export function tileToPercentCenter(tile: number): { x: number; y: number } {
  const { row, col } = tileToGridCoord(tile);
  return {
    x: col * 10 + 5,
    y: row * 10 + 5,
  };
}

/** Smooth progressive multiplier curve based on tile progress & risk board */
export function getTileMultiplier(tile: number, mode: SnakesRiskMode): number {
  const board = SNAKES_BOARDS[mode];
  if (tile <= 1) return 1.0;
  if (tile >= 100) return board.maxMultiplier;
  const t = (tile - 1) / 99;
  const curved = 1 + (board.maxMultiplier - 1) * Math.pow(t, 1.55);
  return Math.round(curved * 100) / 100;
}

/** Applies a single dice roll deterministically to the current game state */
export function applySnakesRoll(params: {
  mode: SnakesRiskMode;
  currentTile: number;
  diceValue: number;
  shields: number;
}): SnakesMoveOutcome {
  const { mode, currentTile, diceValue, shields } = params;
  const board = SNAKES_BOARDS[mode];
  const target = currentTile + diceValue;

  if (target > 100) {
    return {
      fromTile: currentTile,
      diceValue,
      landedTile: currentTile,
      finalTile: currentTile,
      event: 'overshoot',
      shieldsAfter: shields,
      multiplierAfter: getTileMultiplier(currentTile, mode),
      stepPath: [],
    };
  }

  const stepPath: number[] = [];
  for (let t = currentTile + 1; t <= target; t++) {
    stepPath.push(t);
  }

  if (target === 100) {
    return {
      fromTile: currentTile,
      diceValue,
      landedTile: 100,
      finalTile: 100,
      event: 'victory',
      shieldsAfter: shields,
      multiplierAfter: board.maxMultiplier,
      stepPath,
    };
  }

  if (board.ladders[target] !== undefined) {
    const top = board.ladders[target];
    return {
      fromTile: currentTile,
      diceValue,
      landedTile: target,
      finalTile: top,
      event: 'ladder',
      shieldsAfter: shields,
      multiplierAfter: getTileMultiplier(top, mode),
      stepPath,
    };
  }

  if (board.snakes[target] !== undefined) {
    const tail = board.snakes[target];
    const nextShields = Math.max(0, shields - 1);
    return {
      fromTile: currentTile,
      diceValue,
      landedTile: target,
      finalTile: tail,
      event: nextShields === 0 ? 'bust' : 'snake',
      shieldsAfter: nextShields,
      multiplierAfter: nextShields === 0 ? 0 : getTileMultiplier(tail, mode),
      stepPath,
    };
  }

  return {
    fromTile: currentTile,
    diceValue,
    landedTile: target,
    finalTile: target,
    event: 'normal',
    shieldsAfter: shields,
    multiplierAfter: getTileMultiplier(target, mode),
    stepPath,
  };
}
