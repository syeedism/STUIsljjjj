/**
 * Pure No-Limit Texas Hold'em Poker Engine (Node 22 & Browser compatible).
 * Supports deterministic HMAC-SHA256 shuffling via optional `rng`,
 * exact 7-card best-5 hand evaluation with kickers, side-pot settlement,
 * configurable rake & cap, and smart bot decision heuristics.
 */

export type Suit = 's' | 'h' | 'd' | 'c';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A

export interface Card {
  rank: Rank;
  suit: Suit;
  code: string; // e.g. 'As', 'Th', '7d', '2c'
}

export type PokerPhase = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
export type PokerActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in';
export type PokerTheme = 'emerald' | 'midnight' | 'obsidian' | 'crimson';

export interface EvaluatedHand {
  category: number; // 0=High Card .. 9=Royal Flush
  name: string;
  ranks: number[]; // tie-breaker tuple descending
  bestCards: Card[];
}

export interface PokerSeatState {
  seatIndex: number; // 0 .. maxSeats - 1
  playerId: string | null;
  name: string;
  avatarColor: string;
  isBot: boolean;
  connected: boolean;
  stack: number;
  betInRound: number; // contribution on current street
  totalContributed: number; // total committed during entire hand
  folded: boolean;
  allIn: boolean;
  sittingOut: boolean;
  inHand: boolean;
  holeCards: Card[]; // strictly stripped on server before broadcasting to opponents!
  lastActionLabel: string | null;
  isWinner: boolean;
  wonAmount: number;
  handName: string | null;
}

export interface PokerPotAward {
  playerId: string;
  name: string;
  seatIndex: number;
  amount: number;
  handName: string;
  potLabel: string;
}

export interface PokerTableConfig {
  id: string;
  name: string;
  theme: PokerTheme;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  maxSeats: 2 | 6 | 9;
  rakePercent: number; // e.g. 5 for 5%
  rakeCap: number; // e.g. 3 big blinds worth or dollar cap
  turnSeconds: number;
  paused: boolean;
}

export interface PokerActionLogEntry {
  id: string;
  text: string;
  timestamp: number;
  kind: 'deal' | 'action' | 'street' | 'win' | 'system';
}

export interface PokerTableState {
  config: PokerTableConfig;
  handNumber: number;
  phase: PokerPhase;
  dealerSeat: number;
  sbSeat: number;
  bbSeat: number;
  activeSeat: number | null;
  turnDeadline: number | null;
  deck: Card[]; // stripped on server before broadcast
  communityCards: Card[];
  seats: PokerSeatState[];
  pot: number;
  currentBet: number;
  minRaise: number;
  lastAggressorSeat: number | null;
  streetActedSeats: number[];
  rakeCollectedTotal: number;
  lastHandRake: number;
  awards: PokerPotAward[];
  log: PokerActionLogEntry[];
  serverSeedHash: string;
  showdownCardsRevealed: boolean;
  handEndedAt: number | null;
}

export interface LegalActions {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canBet: boolean;
  canRaise: boolean;
  minBetOrRaiseTo: number;
  maxBetOrRaiseTo: number;
}

const SUITS: Suit[] = ['s', 'h', 'd', 'c'];
const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const RANK_CHAR: Record<Rank, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A',
};
const RANK_NAME: Record<number, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  10: '10', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace',
};
const RANK_PLURAL: Record<number, string> = {
  2: '2s', 3: '3s', 4: '4s', 5: '5s', 6: '6s', 7: '7s', 8: '8s', 9: '9s',
  10: '10s', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces',
};

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, code: `${RANK_CHAR[rank]}${suit}` });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[], rng: () => number = Math.random): Card[] {
  const copy = deck.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function parseCardCode(code: string): Card {
  const rc = code[0]?.toUpperCase();
  const sc = code[1]?.toLowerCase() as Suit;
  const rankMap: Record<string, Rank> = {
    '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
    T: 10, J: 11, Q: 12, K: 13, A: 14,
  };
  const rank = rankMap[rc];
  if (!rank || !SUITS.includes(sc)) {
    throw new Error(`Invalid card code: ${code}`);
  }
  return { rank, suit: sc, code: `${RANK_CHAR[rank]}${sc}` };
}

function compareRankTuples(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function compareEvaluatedHands(a: EvaluatedHand, b: EvaluatedHand): number {
  if (a.category !== b.category) return a.category - b.category;
  return compareRankTuples(a.ranks, b.ranks);
}

function findStraightHigh(uniqueDescRanks: number[]): number | null {
  if (uniqueDescRanks.length < 5) return null;
  for (let i = 0; i <= uniqueDescRanks.length - 5; i++) {
    const top = uniqueDescRanks[i];
    if (
      uniqueDescRanks[i + 1] === top - 1 &&
      uniqueDescRanks[i + 2] === top - 2 &&
      uniqueDescRanks[i + 3] === top - 3 &&
      uniqueDescRanks[i + 4] === top - 4
    ) {
      return top;
    }
  }
  // Wheel straight: A-2-3-4-5
  if (
    uniqueDescRanks.includes(14) &&
    uniqueDescRanks.includes(5) &&
    uniqueDescRanks.includes(4) &&
    uniqueDescRanks.includes(3) &&
    uniqueDescRanks.includes(2)
  ) {
    return 5;
  }
  return null;
}

function pickStraightCards(cards: Card[], straightHigh: number): Card[] {
  const needed = straightHigh === 5 ? [5, 4, 3, 2, 14] : [straightHigh, straightHigh - 1, straightHigh - 2, straightHigh - 3, straightHigh - 4];
  const result: Card[] = [];
  for (const r of needed) {
    const found = cards.find((c) => c.rank === r && !result.includes(c));
    if (found) result.push(found);
  }
  return result;
}

/** Exact 5-to-7 card Texas Hold'em hand evaluator. */
export function evaluateBestHand(cards: Card[]): EvaluatedHand {
  if (cards.length < 5) {
    const sorted = cards.slice().sort((a, b) => b.rank - a.rank);
    const top = sorted[0]?.rank ?? 2;
    const isPair = sorted.length >= 2 && sorted[0].rank === sorted[1].rank;
    return {
      category: isPair ? 1 : 0,
      name: isPair ? `Pair of ${RANK_PLURAL[top]}` : `${RANK_NAME[top]} High`,
      ranks: sorted.map((c) => c.rank),
      bestCards: sorted,
    };
  }

  const sorted = cards.slice().sort((a, b) => b.rank - a.rank);

  // Group by suit for flush / straight flush
  const bySuit: Record<Suit, Card[]> = { s: [], h: [], d: [], c: [] };
  for (const c of sorted) bySuit[c.suit].push(c);
  const flushSuit = SUITS.find((s) => bySuit[s].length >= 5) ?? null;

  if (flushSuit) {
    const fCards = bySuit[flushSuit];
    const fUnique = Array.from(new Set(fCards.map((c) => c.rank))).sort((a, b) => b - a);
    const sfHigh = findStraightHigh(fUnique);
    if (sfHigh !== null) {
      const sfCards = pickStraightCards(fCards, sfHigh);
      if (sfHigh === 14) {
        return { category: 9, name: 'Royal Flush', ranks: [14], bestCards: sfCards };
      }
      return {
        category: 8,
        name: `Straight Flush (${RANK_NAME[sfHigh]} High)`,
        ranks: [sfHigh],
        bestCards: sfCards,
      };
    }
  }

  // Group by rank count
  const counts = new Map<number, Card[]>();
  for (const c of sorted) {
    const arr = counts.get(c.rank) ?? [];
    arr.push(c);
    counts.set(c.rank, arr);
  }
  const groups = Array.from(counts.entries())
    .map(([rank, arr]) => ({ rank, count: arr.length, cards: arr }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : b.rank - a.rank));

  // Four of a Kind
  if (groups[0].count === 4) {
    const quadRank = groups[0].rank;
    const kicker = sorted.find((c) => c.rank !== quadRank)!;
    return {
      category: 7,
      name: `Four of a Kind, ${RANK_PLURAL[quadRank]}`,
      ranks: [quadRank, kicker.rank],
      bestCards: [...groups[0].cards, kicker],
    };
  }

  // Full House
  const trips = groups.filter((g) => g.count === 3);
  const pairs = groups.filter((g) => g.count >= 2);
  if (trips.length >= 1) {
    const tripGroup = trips[0];
    const housePair = pairs.find((g) => g.rank !== tripGroup.rank);
    if (housePair) {
      return {
        category: 6,
        name: `Full House, ${RANK_PLURAL[tripGroup.rank]} over ${RANK_PLURAL[housePair.rank]}`,
        ranks: [tripGroup.rank, housePair.rank],
        bestCards: [...tripGroup.cards, ...housePair.cards.slice(0, 2)],
      };
    }
  }

  // Flush
  if (flushSuit) {
    const top5 = bySuit[flushSuit].slice(0, 5);
    return {
      category: 5,
      name: `Flush (${RANK_NAME[top5[0].rank]} High)`,
      ranks: top5.map((c) => c.rank),
      bestCards: top5,
    };
  }

  // Straight
  const uniqueRanks = Array.from(new Set(sorted.map((c) => c.rank))).sort((a, b) => b - a);
  const stHigh = findStraightHigh(uniqueRanks);
  if (stHigh !== null) {
    return {
      category: 4,
      name: `Straight (${RANK_NAME[stHigh]} High)`,
      ranks: [stHigh],
      bestCards: pickStraightCards(sorted, stHigh),
    };
  }

  // Three of a Kind
  if (trips.length >= 1) {
    const tripGroup = trips[0];
    const kickers = sorted.filter((c) => c.rank !== tripGroup.rank).slice(0, 2);
    return {
      category: 3,
      name: `Three of a Kind, ${RANK_PLURAL[tripGroup.rank]}`,
      ranks: [tripGroup.rank, ...kickers.map((c) => c.rank)],
      bestCards: [...tripGroup.cards, ...kickers],
    };
  }

  // Two Pair
  const exactPairs = groups.filter((g) => g.count === 2);
  if (exactPairs.length >= 2) {
    const p1 = exactPairs[0];
    const p2 = exactPairs[1];
    const kicker = sorted.find((c) => c.rank !== p1.rank && c.rank !== p2.rank)!;
    return {
      category: 2,
      name: `Two Pair, ${RANK_PLURAL[p1.rank]} & ${RANK_PLURAL[p2.rank]}`,
      ranks: [p1.rank, p2.rank, kicker.rank],
      bestCards: [...p1.cards, ...p2.cards, kicker],
    };
  }

  // One Pair
  if (exactPairs.length === 1) {
    const p = exactPairs[0];
    const kickers = sorted.filter((c) => c.rank !== p.rank).slice(0, 3);
    return {
      category: 1,
      name: `Pair of ${RANK_PLURAL[p.rank]}`,
      ranks: [p.rank, ...kickers.map((c) => c.rank)],
      bestCards: [...p.cards, ...kickers],
    };
  }

  // High Card
  const top5 = sorted.slice(0, 5);
  return {
    category: 0,
    name: `${RANK_NAME[top5[0].rank]} High`,
    ranks: top5.map((c) => c.rank),
    bestCards: top5,
  };
}

export function createEmptySeats(maxSeats: 2 | 6 | 9): PokerSeatState[] {
  return Array.from({ length: maxSeats }, (_, seatIndex) => ({
    seatIndex,
    playerId: null,
    name: '',
    avatarColor: '#38bdf8',
    isBot: false,
    connected: false,
    stack: 0,
    betInRound: 0,
    totalContributed: 0,
    folded: false,
    allIn: false,
    sittingOut: false,
    inHand: false,
    holeCards: [],
    lastActionLabel: null,
    isWinner: false,
    wonAmount: 0,
    handName: null,
  }));
}

export function createInitialTableState(config: PokerTableConfig, serverSeedHash = ''): PokerTableState {
  return {
    config: { ...config },
    handNumber: 0,
    phase: 'waiting',
    dealerSeat: 0,
    sbSeat: 0,
    bbSeat: 0,
    activeSeat: null,
    turnDeadline: null,
    deck: [],
    communityCards: [],
    seats: createEmptySeats(config.maxSeats),
    pot: 0,
    currentBet: 0,
    minRaise: config.bigBlind,
    lastAggressorSeat: null,
    streetActedSeats: [],
    rakeCollectedTotal: 0,
    lastHandRake: 0,
    awards: [],
    log: [
      {
        id: 'init',
        text: `Welcome to ${config.name} ($${config.smallBlind}/$${config.bigBlind} NLH).`,
        timestamp: Date.now(),
        kind: 'system',
      },
    ],
    serverSeedHash,
    showdownCardsRevealed: false,
    handEndedAt: null,
  };
}

function pushLog(state: PokerTableState, text: string, kind: PokerActionLogEntry['kind'] = 'action') {
  state.log = [
    {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      timestamp: Date.now(),
      kind,
    },
    ...state.log,
  ].slice(0, 40);
}

function getEligibleNextSeats(state: PokerTableState): PokerSeatState[] {
  return state.seats.filter((s) => s.playerId !== null && !s.sittingOut && s.stack > 0);
}

function nextOccupiedIndex(
  seats: PokerSeatState[],
  fromSeat: number,
  predicate: (s: PokerSeatState) => boolean
): number {
  const n = seats.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (fromSeat + offset) % n;
    if (predicate(seats[idx])) return idx;
  }
  return -1;
}

export function startNewHand(
  state: PokerTableState,
  rng: () => number = Math.random,
  serverSeedHash = '',
  now = Date.now()
): boolean {
  const eligible = getEligibleNextSeats(state);
  if (eligible.length < 2) {
    state.phase = 'waiting';
    state.activeSeat = null;
    state.turnDeadline = null;
    return false;
  }

  state.handNumber += 1;
  state.phase = 'preflop';
  state.serverSeedHash = serverSeedHash || state.serverSeedHash;
  state.communityCards = [];
  state.awards = [];
  state.lastHandRake = 0;
  state.showdownCardsRevealed = false;
  state.handEndedAt = null;
  state.streetActedSeats = [];
  state.lastAggressorSeat = null;

  // Reset seats
  for (const seat of state.seats) {
    const participates = seat.playerId !== null && !seat.sittingOut && seat.stack > 0;
    seat.inHand = participates;
    seat.folded = !participates;
    seat.allIn = false;
    seat.betInRound = 0;
    seat.totalContributed = 0;
    seat.holeCards = [];
    seat.lastActionLabel = null;
    seat.isWinner = false;
    seat.wonAmount = 0;
    seat.handName = null;
  }

  const deck = shuffleDeck(createDeck(), rng);
  state.deck = deck;

  // Rotate button
  const inHandPred = (s: PokerSeatState) => s.inHand;
  const dealerSeat =
    state.handNumber === 1
      ? nextOccupiedIndex(state.seats, -1, inHandPred)
      : nextOccupiedIndex(state.seats, state.dealerSeat, inHandPred);
  state.dealerSeat = dealerSeat;

  // Blinds (Heads-Up rule: Dealer posts SB, opponent posts BB)
  const inHandCount = eligible.length;
  const sbSeat = inHandCount === 2 ? dealerSeat : nextOccupiedIndex(state.seats, dealerSeat, inHandPred);
  const bbSeat = nextOccupiedIndex(state.seats, sbSeat, inHandPred);
  state.sbSeat = sbSeat;
  state.bbSeat = bbSeat;

  // Post blinds
  const postBlind = (seatIdx: number, amount: number, label: string) => {
    const seat = state.seats[seatIdx];
    const paid = roundMoney(Math.min(seat.stack, amount));
    seat.stack = roundMoney(seat.stack - paid);
    seat.betInRound = paid;
    seat.totalContributed = paid;
    if (seat.stack === 0) seat.allIn = true;
    seat.lastActionLabel = `${label} $${paid.toFixed(2).replace(/\.00$/, '')}`;
  };
  postBlind(sbSeat, state.config.smallBlind, 'SB');
  postBlind(bbSeat, state.config.bigBlind, 'BB');

  state.pot = roundMoney(
    state.seats.reduce((sum, s) => sum + s.totalContributed, 0)
  );
  state.currentBet = roundMoney(Math.max(state.seats[sbSeat].betInRound, state.seats[bbSeat].betInRound));
  state.minRaise = state.config.bigBlind;

  // Deal 2 hole cards clockwise from SB
  for (let round = 0; round < 2; round++) {
    let idx = sbSeat;
    for (let c = 0; c < inHandCount; c++) {
      const card = state.deck.pop()!;
      state.seats[idx].holeCards.push(card);
      idx = nextOccupiedIndex(state.seats, idx, inHandPred);
    }
  }

  // First to act preflop: UTG (left of BB; in HU, SB/dealer acts first)
  const firstToAct = nextOccupiedIndex(state.seats, bbSeat, (s) => s.inHand && !s.folded && !s.allIn);
  state.activeSeat = firstToAct >= 0 ? firstToAct : null;
  state.turnDeadline = firstToAct >= 0 ? now + state.config.turnSeconds * 1000 : null;

  pushLog(state, `Hand #${state.handNumber} dealt ($${state.config.smallBlind}/$${state.config.bigBlind}).`, 'deal');

  // Edge case: everyone all-in from posting blinds
  if (state.activeSeat === null) {
    runOutToShowdown(state, now);
  }

  return true;
}

export function getLegalActions(state: PokerTableState, seatIndex: number): LegalActions {
  const empty: LegalActions = {
    canFold: false,
    canCheck: false,
    canCall: false,
    callAmount: 0,
    canBet: false,
    canRaise: false,
    minBetOrRaiseTo: 0,
    maxBetOrRaiseTo: 0,
  };
  if (state.activeSeat !== seatIndex || state.phase === 'waiting' || state.phase === 'showdown') {
    return empty;
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inHand || seat.folded || seat.allIn) return empty;

  const toCall = roundMoney(Math.max(0, state.currentBet - seat.betInRound));
  const maxTotal = roundMoney(seat.betInRound + seat.stack);
  const canCheck = toCall <= 0.0001;
  const canCall = toCall > 0.0001 && seat.stack > 0;
  const callAmount = roundMoney(Math.min(toCall, seat.stack));
  const minTo = state.currentBet === 0
    ? Math.min(maxTotal, state.config.bigBlind)
    : Math.min(maxTotal, roundMoney(state.currentBet + state.minRaise));
  const canIncrease = maxTotal > state.currentBet + 0.001;

  return {
    canFold: !canCheck,
    canCheck,
    canCall,
    callAmount,
    canBet: state.currentBet === 0 && canIncrease,
    canRaise: state.currentBet > 0 && canIncrease,
    minBetOrRaiseTo: minTo,
    maxBetOrRaiseTo: maxTotal,
  };
}

function getActiveContenders(state: PokerTableState): PokerSeatState[] {
  return state.seats.filter((s) => s.inHand && !s.folded);
}

function getCanActSeats(state: PokerTableState): PokerSeatState[] {
  return state.seats.filter((s) => s.inHand && !s.folded && !s.allIn);
}

function awardPotUncontested(state: PokerTableState, winner: PokerSeatState, now: number) {
  const totalPot = roundMoney(state.seats.reduce((sum, s) => sum + s.totalContributed, 0));
  // Standard no-flop-no-drop: no rake on uncontested preflop folds
  const shouldRake = state.communityCards.length > 0 && state.config.rakePercent > 0;
  const rake = shouldRake
    ? roundMoney(Math.min(state.config.rakeCap, (totalPot * state.config.rakePercent) / 100))
    : 0;
  const net = roundMoney(Math.max(0, totalPot - rake));

  winner.stack = roundMoney(winner.stack + net);
  winner.isWinner = true;
  winner.wonAmount = net;
  winner.handName = 'Uncontested Pot';

  state.lastHandRake = rake;
  state.rakeCollectedTotal = roundMoney(state.rakeCollectedTotal + rake);
  state.pot = totalPot;
  state.phase = 'showdown';
  state.activeSeat = null;
  state.turnDeadline = null;
  state.handEndedAt = now;
  state.showdownCardsRevealed = false;
  state.awards = [
    {
      playerId: winner.playerId ?? '',
      name: winner.name,
      seatIndex: winner.seatIndex,
      amount: net,
      handName: 'Uncontested',
      potLabel: 'Main Pot',
    },
  ];
  pushLog(state, `${winner.name} wins $${net.toFixed(2)} (everyone folded).`, 'win');
}

function settleShowdown(state: PokerTableState, now: number) {
  const contenders = getActiveContenders(state);
  if (contenders.length === 1) {
    awardPotUncontested(state, contenders[0], now);
    return;
  }

  state.phase = 'showdown';
  state.activeSeat = null;
  state.turnDeadline = null;
  state.handEndedAt = now;
  state.showdownCardsRevealed = true;

  const evalBySeat = new Map<number, EvaluatedHand>();
  for (const s of contenders) {
    const hand = evaluateBestHand([...s.holeCards, ...state.communityCards]);
    evalBySeat.set(s.seatIndex, hand);
    s.handName = hand.name;
  }

  const totalPot = roundMoney(state.seats.reduce((sum, s) => sum + s.totalContributed, 0));
  const rake =
    state.config.rakePercent > 0
      ? roundMoney(Math.min(state.config.rakeCap, (totalPot * state.config.rakePercent) / 100))
      : 0;
  state.lastHandRake = rake;
  state.rakeCollectedTotal = roundMoney(state.rakeCollectedTotal + rake);
  state.pot = totalPot;

  // Build side pots based on distinct contribution tiers
  const levels = Array.from(
    new Set(state.seats.filter((s) => s.totalContributed > 0).map((s) => roundMoney(s.totalContributed)))
  ).sort((a, b) => a - b);

  const pots: { label: string; amount: number; eligibleSeats: number[] }[] = [];
  let prev = 0;
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i];
    const diff = roundMoney(level - prev);
    if (diff <= 0) continue;
    let sliceTotal = 0;
    const eligible: number[] = [];
    for (const s of state.seats) {
      if (s.totalContributed >= level - 0.0001) {
        sliceTotal = roundMoney(sliceTotal + diff);
        if (s.inHand && !s.folded) eligible.push(s.seatIndex);
      } else if (s.totalContributed > prev) {
        sliceTotal = roundMoney(sliceTotal + (s.totalContributed - prev));
      }
    }
    if (sliceTotal > 0 && eligible.length > 0) {
      pots.push({
        label: i === 0 ? 'Main Pot' : `Side Pot ${i}`,
        amount: sliceTotal,
        eligibleSeats: eligible,
      });
    } else if (sliceTotal > 0 && pots.length > 0) {
      pots[pots.length - 1].amount = roundMoney(pots[pots.length - 1].amount + sliceTotal);
    }
    prev = level;
  }

  // Subtract total rake proportionally from pots (starting from main pot)
  let rakeRemaining = rake;
  for (const pot of pots) {
    if (rakeRemaining <= 0) break;
    const take = roundMoney(Math.min(rakeRemaining, pot.amount));
    pot.amount = roundMoney(pot.amount - take);
    rakeRemaining = roundMoney(rakeRemaining - take);
  }

  const awards: PokerPotAward[] = [];
  for (const pot of pots) {
    if (pot.amount <= 0) continue;
    let bestHand = evalBySeat.get(pot.eligibleSeats[0])!;
    let winners = [pot.eligibleSeats[0]];
    for (let i = 1; i < pot.eligibleSeats.length; i++) {
      const seatIdx = pot.eligibleSeats[i];
      const h = evalBySeat.get(seatIdx)!;
      const cmp = compareEvaluatedHands(h, bestHand);
      if (cmp > 0) {
        bestHand = h;
        winners = [seatIdx];
      } else if (cmp === 0) {
        winners.push(seatIdx);
      }
    }

    // Split evenly down to cents (odd cent goes to first winner clockwise from dealer)
    const share = Math.floor((pot.amount * 100) / winners.length) / 100;
    let remainderCents = Math.round((pot.amount - share * winners.length) * 100);
    for (const seatIdx of winners) {
      const seat = state.seats[seatIdx];
      const bonus = remainderCents > 0 ? 0.01 : 0;
      if (remainderCents > 0) remainderCents -= 1;
      const amt = roundMoney(share + bonus);
      seat.stack = roundMoney(seat.stack + amt);
      seat.isWinner = true;
      seat.wonAmount = roundMoney(seat.wonAmount + amt);
      awards.push({
        playerId: seat.playerId ?? '',
        name: seat.name,
        seatIndex: seat.seatIndex,
        amount: amt,
        handName: bestHand.name,
        potLabel: pot.label,
      });
    }
  }

  state.awards = awards;
  for (const a of awards) {
    pushLog(state, `${a.name} wins $${a.amount.toFixed(2)} (${a.potLabel} · ${a.handName}).`, 'win');
  }
}

function dealNextStreet(state: PokerTableState, now: number) {
  for (const seat of state.seats) {
    seat.betInRound = 0;
    if (!seat.folded && !seat.allIn) seat.lastActionLabel = null;
  }
  state.currentBet = 0;
  state.minRaise = state.config.bigBlind;
  state.streetActedSeats = [];
  state.lastAggressorSeat = null;

  if (state.phase === 'preflop') {
    state.deck.pop(); // burn
    state.communityCards.push(state.deck.pop()!, state.deck.pop()!, state.deck.pop()!);
    state.phase = 'flop';
    pushLog(state, `Flop: ${state.communityCards.map((c) => c.code).join(' ')}`, 'street');
  } else if (state.phase === 'flop') {
    state.deck.pop(); // burn
    state.communityCards.push(state.deck.pop()!);
    state.phase = 'turn';
    pushLog(state, `Turn: ${state.communityCards[3].code}`, 'street');
  } else if (state.phase === 'turn') {
    state.deck.pop(); // burn
    state.communityCards.push(state.deck.pop()!);
    state.phase = 'river';
    pushLog(state, `River: ${state.communityCards[4].code}`, 'street');
  } else {
    settleShowdown(state, now);
    return;
  }

  const canAct = getCanActSeats(state);
  if (canAct.length <= 1) {
    runOutToShowdown(state, now);
    return;
  }

  const first = nextOccupiedIndex(state.seats, state.dealerSeat, (s) => s.inHand && !s.folded && !s.allIn);
  state.activeSeat = first >= 0 ? first : null;
  state.turnDeadline = first >= 0 ? now + state.config.turnSeconds * 1000 : null;
}

function runOutToShowdown(state: PokerTableState, now: number) {
  state.showdownCardsRevealed = true;
  while (state.communityCards.length < 5 && state.deck.length >= 2) {
    state.deck.pop(); // burn
    state.communityCards.push(state.deck.pop()!);
  }
  settleShowdown(state, now);
}

function isBettingRoundComplete(state: PokerTableState): boolean {
  const canAct = getCanActSeats(state);
  if (canAct.length === 0) return true;
  for (const s of canAct) {
    if (!state.streetActedSeats.includes(s.seatIndex)) return false;
    if (roundMoney(s.betInRound) < roundMoney(state.currentBet) - 0.0001) return false;
  }
  return true;
}

export function applyPokerAction(
  state: PokerTableState,
  seatIndex: number,
  action: PokerActionType,
  targetAmount?: number,
  now = Date.now()
): { ok: boolean; error?: string } {
  const legal = getLegalActions(state, seatIndex);
  const seat = state.seats[seatIndex];
  if (!seat || state.activeSeat !== seatIndex) {
    return { ok: false, error: 'Not your turn' };
  }

  if (action === 'fold') {
    if (!legal.canFold && !legal.canCheck) return { ok: false, error: 'Cannot fold' };
    seat.folded = true;
    seat.lastActionLabel = 'FOLD';
    pushLog(state, `${seat.name} folds.`);
  } else if (action === 'check') {
    if (!legal.canCheck) return { ok: false, error: 'Cannot check — must call or fold' };
    seat.lastActionLabel = 'CHECK';
    pushLog(state, `${seat.name} checks.`);
  } else if (action === 'call') {
    if (!legal.canCall) return { ok: false, error: 'Nothing to call' };
    const pay = legal.callAmount;
    seat.stack = roundMoney(seat.stack - pay);
    seat.betInRound = roundMoney(seat.betInRound + pay);
    seat.totalContributed = roundMoney(seat.totalContributed + pay);
    if (seat.stack === 0) {
      seat.allIn = true;
      seat.lastActionLabel = `ALL-IN $${seat.betInRound}`;
      pushLog(state, `${seat.name} calls all-in for $${pay.toFixed(2)}.`);
    } else {
      seat.lastActionLabel = `CALL $${pay}`;
      pushLog(state, `${seat.name} calls $${pay.toFixed(2)}.`);
    }
  } else if (action === 'bet' || action === 'raise' || action === 'all_in') {
    let desiredTo = action === 'all_in'
      ? legal.maxBetOrRaiseTo
      : roundMoney(Number(targetAmount ?? legal.minBetOrRaiseTo));
    if (!Number.isFinite(desiredTo)) desiredTo = legal.minBetOrRaiseTo;
    desiredTo = Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, desiredTo));
    const pay = roundMoney(desiredTo - seat.betInRound);
    if (pay <= 0 || pay > seat.stack + 0.001) {
      return { ok: false, error: 'Invalid bet/raise amount' };
    }
    const prevBet = state.currentBet;
    const raiseSize = roundMoney(desiredTo - prevBet);
    if (raiseSize >= state.minRaise) {
      state.minRaise = raiseSize;
    }
    seat.stack = roundMoney(Math.max(0, seat.stack - pay));
    seat.betInRound = roundMoney(seat.betInRound + pay);
    seat.totalContributed = roundMoney(seat.totalContributed + pay);
    if (seat.betInRound > state.currentBet) {
      state.currentBet = seat.betInRound;
      state.lastAggressorSeat = seatIndex;
      // Re-open action for everyone else still able to act
      state.streetActedSeats = [seatIndex];
    }
    if (seat.stack === 0) {
      seat.allIn = true;
      seat.lastActionLabel = `ALL-IN $${seat.betInRound}`;
      pushLog(state, `${seat.name} goes ALL-IN to $${seat.betInRound.toFixed(2)}!`);
    } else if (prevBet === 0) {
      seat.lastActionLabel = `BET $${seat.betInRound}`;
      pushLog(state, `${seat.name} bets $${seat.betInRound.toFixed(2)}.`);
    } else {
      seat.lastActionLabel = `RAISE $${seat.betInRound}`;
      pushLog(state, `${seat.name} raises to $${seat.betInRound.toFixed(2)}.`);
    }
  } else {
    return { ok: false, error: 'Unknown action' };
  }

  if (!state.streetActedSeats.includes(seatIndex)) {
    state.streetActedSeats.push(seatIndex);
  }
  state.pot = roundMoney(state.seats.reduce((sum, s) => sum + s.totalContributed, 0));

  const contenders = getActiveContenders(state);
  if (contenders.length === 1) {
    awardPotUncontested(state, contenders[0], now);
    return { ok: true };
  }

  if (isBettingRoundComplete(state)) {
    dealNextStreet(state, now);
    return { ok: true };
  }

  const next = nextOccupiedIndex(state.seats, seatIndex, (s) => s.inHand && !s.folded && !s.allIn);
  if (next < 0) {
    dealNextStreet(state, now);
    return { ok: true };
  }
  state.activeSeat = next;
  state.turnDeadline = now + state.config.turnSeconds * 1000;
  return { ok: true };
}

/** Smart lightweight bot heuristic so open tables always play realistic, responsive poker. */
export function chooseBotPokerAction(
  state: PokerTableState,
  seatIndex: number,
  rng: () => number = Math.random
): { action: PokerActionType; amount?: number } {
  const legal = getLegalActions(state, seatIndex);
  const seat = state.seats[seatIndex];
  if (!seat || (!legal.canCheck && !legal.canCall && !legal.canFold)) {
    return { action: 'check' };
  }

  const cards = [...seat.holeCards, ...state.communityCards];
  let strength = 0.35;

  if (state.phase === 'preflop' && seat.holeCards.length === 2) {
    const [a, b] = seat.holeCards;
    const hi = Math.max(a.rank, b.rank);
    const lo = Math.min(a.rank, b.rank);
    const paired = a.rank === b.rank;
    const suited = a.suit === b.suit;
    strength = paired
      ? 0.65 + (hi / 14) * 0.33
      : (hi + lo) / 30 + (suited ? 0.08 : 0) + (hi - lo <= 2 ? 0.05 : 0);
  } else if (cards.length >= 5) {
    const evalH = evaluateBestHand(cards);
    strength = Math.min(0.99, 0.25 + evalH.category * 0.14 + (evalH.ranks[0] ?? 2) / 60);
  }

  const roll = rng();
  const potOdds = legal.callAmount > 0 ? legal.callAmount / (state.pot + legal.callAmount) : 0;

  // Strong hand: raise / bet
  if ((strength > 0.78 || (strength > 0.62 && roll > 0.58)) && (legal.canRaise || legal.canBet)) {
    const potTarget = roundMoney(state.currentBet + Math.max(state.minRaise, state.pot * (0.55 + roll * 0.45)));
    const amount = Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, potTarget));
    return { action: legal.canBet ? 'bet' : 'raise', amount };
  }

  // Check if free
  if (legal.canCheck) {
    if (roll > 0.84 && legal.canBet) {
      return {
        action: 'bet',
        amount: Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, roundMoney(state.pot * 0.5))),
      };
    }
    return { action: 'check' };
  }

  // Call reasonable price or fold junk
  if (strength >= potOdds + 0.18 || (legal.callAmount <= state.config.bigBlind * 2 && roll > 0.28)) {
    return { action: 'call' };
  }

  return { action: 'fold' };
}

/** Strips hidden opponent hole cards and deck before broadcasting to a specific player (or observer). */
export function sanitizeTableForViewer(
  state: PokerTableState,
  viewerPlayerId: string | null
): PokerTableState {
  const showAll = state.showdownCardsRevealed;
  return {
    ...state,
    deck: [],
    seats: state.seats.map((seat) => {
      const revealCards =
        seat.playerId !== null &&
        ((viewerPlayerId !== null && seat.playerId === viewerPlayerId) ||
          (showAll && seat.inHand && !seat.folded));
      return {
        ...seat,
        holeCards: revealCards ? seat.holeCards.slice() : [],
      };
    }),
  };
}
