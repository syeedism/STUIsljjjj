import { KENO_BOARD_SIZES, KENO_MAX_PICKS, type KenoBoardSize } from '../src/games/kenoEngine.ts';

/**
 * Turns client-supplied bet parameters into the only ones the server will act on.
 * Call BEFORE any wallet debit. Game state (bonus flags, multipliers, board position)
 * must never come from the client. Throws an Error with a player-safe message.
 */
export function sanitizeBetParams(gameId: string, raw: unknown): Record<string, unknown> {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  if (gameId === 'snakes-ladders' || gameId === 'ludo-arena') {
    // Needs a server-side run (position, shields, stake) that does not exist yet.
    throw new Error('This game does not accept API bets yet');
  }

  if (gameId === 'golden-keno') {
    const boardSize = Number(p.boardSize ?? 40) as KenoBoardSize;
    if (!KENO_BOARD_SIZES.includes(boardSize)) throw new Error('Unsupported keno board size');
    const picks = Array.isArray(p.picks) ? p.picks.map(Number) : [];
    const valid =
      picks.length >= 1 &&
      picks.length <= KENO_MAX_PICKS &&
      new Set(picks).size === picks.length &&
      picks.every((n) => Number.isInteger(n) && n >= 1 && n <= boardSize);
    if (!valid) throw new Error('Invalid keno picks');
    return { boardSize, picks, mode: p.mode === 'bonus' ? 'bonus' : 'standard' };
  }

  // Slots: every paid API bet is a base-game spin.
  return {};
}
