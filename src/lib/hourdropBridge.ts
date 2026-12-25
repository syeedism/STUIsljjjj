import { SlotId, SpinHistoryEntry } from '../games/types';

const STORAGE_KEY = 'hourdrop_slots_state_v1';

export interface PersistedState {
  balance: number;
  selectedBet: number;
  muted: boolean;
  turbo: boolean;
  history: SpinHistoryEntry[];
  totalWon: number;
  biggestWin: number;
  spinsPlayed: number;
}

const DEFAULT_STATE: PersistedState = {
  balance: 1000,
  selectedBet: 2,
  muted: false,
  turbo: false,
  history: [],
  totalWon: 0,
  biggestWin: 0,
  spinsPlayed: 0,
};

export function loadPersistedState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const params = new URLSearchParams(window.location.search);
    const rawBalanceParam = params.get('balance');
    const parsedQueryBalance =
      rawBalanceParam !== null && rawBalanceParam.trim() !== ''
        ? Number(rawBalanceParam)
        : NaN;

    const parsed = raw ? (JSON.parse(raw) as Partial<PersistedState>) : {};
    const balance =
      Number.isFinite(parsedQueryBalance) && parsedQueryBalance >= 0
        ? parsedQueryBalance
        : typeof parsed.balance === 'number' && Number.isFinite(parsed.balance)
          ? parsed.balance
          : DEFAULT_STATE.balance;

    return {
      balance: Math.round(balance * 100) / 100,
      selectedBet: typeof parsed.selectedBet === 'number' ? parsed.selectedBet : DEFAULT_STATE.selectedBet,
      muted: Boolean(parsed.muted),
      turbo: Boolean(parsed.turbo),
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : [],
      totalWon: typeof parsed.totalWon === 'number' ? parsed.totalWon : 0,
      biggestWin: typeof parsed.biggestWin === 'number' ? parsed.biggestWin : 0,
      spinsPlayed: typeof parsed.spinsPlayed === 'number' ? parsed.spinsPlayed : 0,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function savePersistedState(state: PersistedState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...state,
      history: state.history.slice(0, 30),
    }));
  } catch {
    // ignore quota errors
  }
}

/** Optional postMessage event bridge for embedding inside hourdrop.online */
export function emitHourDropEvent(
  type: 'HOURDROP_READY' | 'HOURDROP_GAME_SELECTED' | 'HOURDROP_BALANCE_UPDATE' | 'HOURDROP_SPIN_RESULT',
  payload: Record<string, unknown>
): void {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          source: 'hourdrop-studio-slots',
          type,
          payload,
          timestamp: Date.now(),
        },
        '*'
      );
    }
  } catch {
    // ignore cross-origin sandbox restrictions
  }
}

export function getInitialQueryParams(): { game: SlotId | null; autostart: boolean } {
  const params = new URLSearchParams(window.location.search);
  const g = params.get('game');
  const map: Record<string, SlotId> = {
    'iron-megaways': 'iron-megaways',
    'solar-hive': 'solar-hive',
    'vault-breaker': 'vault-breaker',
    'forge-reactor': 'forge-reactor',
    'neon-drum': 'neon-drum',
    'spore-canopy': 'spore-canopy',
    'abyssal-vault': 'abyssal-vault',
    'duskwind-lanterns': 'duskwind-lanterns',
    'reefline-rush': 'reefline-rush',
    'frostvein-ways': 'frostvein-ways',
    'brassbell-vault': 'brassbell-vault',
    'emberforge-coins': 'emberforge-coins',
    'starfall-spire': 'starfall-spire',
    'iron-verdict': 'iron-megaways',
    'acid-pulse': 'solar-hive',
    'golden-vault': 'vault-breaker',
    'forge-stacks': 'forge-reactor',
    'neon-claw': 'neon-drum',
    'golden-keno': 'golden-keno',
    keno: 'golden-keno',
    'snakes-ladders': 'snakes-ladders',
    snakes: 'snakes-ladders',
    'ludo-arena': 'ludo-arena',
    ludo: 'ludo-arena',
    'poker-arena': 'poker-arena',
    poker: 'poker-arena',
  };
  return {
    game: g && map[g] ? map[g] : null,
    autostart: params.get('autostart') === '1',
  };
}
