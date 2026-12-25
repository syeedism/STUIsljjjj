import {
  spinArcadeDrum,
  spinHexagonal,
  spinMegaways,
  spinReactor7x7,
  spinVaultBase,
} from '../src/games/patterns.ts';
import { GUIDE_MATH, isGuideSlot } from '../src/slots/index.ts';
import {
  KENO_BOARD_SIZES,
  KENO_MAX_PICKS,
  playKenoRound,
  type KenoBoardSize,
  type KenoMode,
} from '../src/games/kenoEngine.ts';
import {
  applySnakesRoll,
  type SnakesRiskMode,
} from '../src/games/snakesEngine.ts';
import { computeFairDice, createSeededRng } from './fairness.ts';

export const SUPPORTED_GAME_IDS = [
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
] as const;

export type SupportedGameId = (typeof SUPPORTED_GAME_IDS)[number];

export interface ServerBetResult {
  gameId: SupportedGameId;
  bet: number;
  win: number;
  multiplier: number;
  hmacHex: string;
  outcome: Record<string, unknown>;
}

/**
 * Authoritative deterministic round evaluator for ALL supported games.
 * Strictly driven by HMAC-SHA256(serverSeed, clientSeed:nonce). Zero Math.random().
 */
export function evaluateServerGameRound(params: {
  gameId: SupportedGameId;
  bet: number;
  serverSeed?: string;
  clientSeed: string;
  nonce: number;
  randomFloats?: number[];
  gameParams?: Record<string, unknown>;
}): ServerBetResult {
  const { gameId, bet, serverSeed, clientSeed, nonce, randomFloats } = params;
  const gp = params.gameParams ?? {};

  // Build deterministic RNG either from mother-site pre-rolled floats or HMAC-SHA256(serverSeed, clientSeed:nonce)
  const useExternalFloats = Array.isArray(randomFloats) && randomFloats.length > 0;
  let floatIdx = 0;
  const seeded = !useExternalFloats
    ? createSeededRng(serverSeed || '', clientSeed, nonce)
    : null;
  const rng = useExternalFloats
    ? () => {
        const val = randomFloats![floatIdx % randomFloats!.length];
        floatIdx += 1;
        const clamped = Number.isFinite(val) ? val - Math.floor(val) : 0;
        return Math.min(0.999999999, Math.max(0, clamped));
      }
    : seeded!.next;
  const externalProofHex = useExternalFloats
    ? `external:${clientSeed}:${nonce}`
    : seeded!.firstHmacHex;

  if (gameId === 'snakes-ladders') {
    const modeRaw = gp.mode;
    const mode: SnakesRiskMode =
      modeRaw === 'viper' || modeRaw === 'inferno' ? modeRaw : 'classic';
    const currentTile = Math.max(1, Math.min(99, Math.floor(Number(gp.currentTile || 1))));
    const shields = Math.max(1, Math.min(3, Math.floor(Number(gp.shields || 3))));
    const fairDice = useExternalFloats
      ? { diceValue: Math.floor(rng() * 6) + 1, hmacHex: externalProofHex }
      : computeFairDice(serverSeed || '', clientSeed, nonce);
    const outcome = applySnakesRoll({
      mode,
      currentTile,
      diceValue: fairDice.diceValue,
      shields,
    });
    const win = outcome.event === 'victory'
      ? Math.round(bet * outcome.multiplierAfter * 1e8) / 1e8
      : 0;
    return {
      gameId,
      bet,
      win,
      multiplier: outcome.event === 'victory' ? outcome.multiplierAfter : 0,
      hmacHex: fairDice.hmacHex,
      outcome: {
        ...outcome,
      },
    };
  }

  const seededRef = { firstHmacHex: externalProofHex };

  if (gameId === 'golden-keno') {
    const sizeNum = Number(gp.boardSize || 40);
    const boardSize: KenoBoardSize = KENO_BOARD_SIZES.includes(sizeNum as KenoBoardSize)
      ? (sizeNum as KenoBoardSize)
      : 40;
    const mode: KenoMode = gp.mode === 'bonus' ? 'bonus' : 'standard';
    const rawPicks = Array.isArray(gp.picks) ? gp.picks : [1, 2, 3];
    const cleanPicks = Array.from(
      new Set(
        rawPicks
          .map((n) => Math.floor(Number(n)))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= boardSize)
      )
    ).slice(0, KENO_MAX_PICKS);
    if (cleanPicks.length === 0) {
      throw new Error('INVALID_PICKS');
    }
    const result = playKenoRound({
      boardSize,
      picks: cleanPicks,
      bet,
      mode,
      rng,
    });
    return {
      gameId,
      bet,
      win: Math.round(result.payout * 1e8) / 1e8,
      multiplier: result.multiplier,
      hmacHex: seededRef.firstHmacHex,
      outcome: result as unknown as Record<string, unknown>,
    };
  }

  if (isGuideSlot(gameId)) {
    // These games draw a long, open-ended run of numbers. A short list of host floats must not repeat,
    // so host floats only seed an HMAC stream.
    const stream = useExternalFloats
      ? createSeededRng(randomFloats!.join(','), clientSeed, nonce)
      : seeded!;
    const result = GUIDE_MATH[gameId](stream.next);
    return {
      gameId,
      bet,
      win: Math.round(result.totalMultiple * bet * 1e8) / 1e8,
      multiplier: result.totalMultiple,
      hmacHex: seededRef.firstHmacHex,
      outcome: result as unknown as Record<string, unknown>,
    };
  }

  if (gameId === 'iron-megaways') {
    const isBonus = Boolean(gp.isBonus);
    const startMultiplier = Math.max(1, Number(gp.startMultiplier || 1));
    const result = spinMegaways({ bet, isBonus, startMultiplier, rng });
    return {
      gameId,
      bet,
      win: Math.round(result.totalWin * 1e8) / 1e8,
      multiplier: bet > 0 ? Math.round((result.totalWin / bet) * 100) / 100 : 0,
      hmacHex: seededRef.firstHmacHex,
      outcome: result as unknown as Record<string, unknown>,
    };
  }

  if (gameId === 'solar-hive') {
    const isBonus = Boolean(gp.isBonus);
    const result = spinHexagonal({ bet, isBonus, rng });
    return {
      gameId,
      bet,
      win: Math.round(result.totalWin * 1e8) / 1e8,
      multiplier: bet > 0 ? Math.round((result.totalWin / bet) * 100) / 100 : 0,
      hmacHex: seededRef.firstHmacHex,
      outcome: result as unknown as Record<string, unknown>,
    };
  }

  if (gameId === 'vault-breaker') {
    const result = spinVaultBase({ bet, rng });
    return {
      gameId,
      bet,
      win: Math.round(result.totalWin * 1e8) / 1e8,
      multiplier: bet > 0 ? Math.round((result.totalWin / bet) * 100) / 100 : 0,
      hmacHex: seededRef.firstHmacHex,
      outcome: result as unknown as Record<string, unknown>,
    };
  }

  if (gameId === 'forge-reactor') {
    const isBonus = Boolean(gp.isBonus);
    const result = spinReactor7x7({ bet, isBonus, rng });
    return {
      gameId,
      bet,
      win: Math.round(result.totalWin * 1e8) / 1e8,
      multiplier: bet > 0 ? Math.round((result.totalWin / bet) * 100) / 100 : 0,
      hmacHex: seededRef.firstHmacHex,
      outcome: result as unknown as Record<string, unknown>,
    };
  }

  if (gameId === 'neon-drum') {
    const isBonus = Boolean(gp.isBonus);
    const result = spinArcadeDrum({ bet, isBonus, rng });
    return {
      gameId,
      bet,
      win: Math.round(result.totalWin * 1e8) / 1e8,
      multiplier: bet > 0 ? Math.round((result.totalWin / bet) * 100) / 100 : 0,
      hmacHex: seededRef.firstHmacHex,
      outcome: result as unknown as Record<string, unknown>,
    };
  }

  // Ludo Arena standalone fair dice roll
  const fairDice = useExternalFloats
    ? { diceValue: Math.floor(rng() * 6) + 1, hmacHex: externalProofHex }
    : computeFairDice(serverSeed || '', clientSeed, nonce);
  return {
    gameId: 'ludo-arena',
    bet,
    win: 0,
    multiplier: 0,
    hmacHex: fairDice.hmacHex,
    outcome: { diceValue: fairDice.diceValue },
  };
}
