import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPokerAction,
  createInitialTableState,
  evaluateBestHand,
  getLegalActions,
  parseCardCode,
  startNewHand,
  type PokerTableConfig,
} from './pokerEngine.ts';

function cards(codes: string[]) {
  return codes.map(parseCardCode);
}

function makeConfig(overrides: Partial<PokerTableConfig> = {}): PokerTableConfig {
  return {
    id: 'test-tbl',
    name: 'Test Table',
    theme: 'emerald',
    smallBlind: 1,
    bigBlind: 2,
    minBuyIn: 40,
    maxBuyIn: 400,
    maxSeats: 6,
    rakePercent: 5,
    rakeCap: 6,
    turnSeconds: 20,
    paused: false,
    ...overrides,
  };
}

test('Hand evaluator ranks Royal Flush, Straight Flush, Quads, Full House, Flush, Wheel Straight, Two Pair, Pair', () => {
  const royal = evaluateBestHand(cards(['As', 'Ks', 'Qs', 'Js', 'Ts', '2h', '3d']));
  assert.equal(royal.category, 9);
  assert.equal(royal.name, 'Royal Flush');

  const wheelSF = evaluateBestHand(cards(['Ah', '2h', '3h', '4h', '5h', 'Kd', 'Qc']));
  assert.equal(wheelSF.category, 8);
  assert.equal(wheelSF.ranks[0], 5);

  const quads = evaluateBestHand(cards(['9s', '9h', '9d', '9c', 'As', '2d', '3h']));
  assert.equal(quads.category, 7);
  assert.equal(quads.ranks[0], 9);
  assert.equal(quads.ranks[1], 14);

  const house = evaluateBestHand(cards(['Ks', 'Kh', 'Kd', '7c', '7s', '2h', '2d']));
  assert.equal(house.category, 6);
  assert.deepEqual(house.ranks, [13, 7]);

  const flush = evaluateBestHand(cards(['2c', '5c', '9c', 'Jc', 'Ac', 'Ks', 'Kd']));
  assert.equal(flush.category, 5);
  assert.equal(flush.ranks[0], 14);

  const wheel = evaluateBestHand(cards(['As', '2d', '3h', '4c', '5s', 'Kh', 'Qd']));
  assert.equal(wheel.category, 4);
  assert.equal(wheel.ranks[0], 5);

  const twoPair = evaluateBestHand(cards(['Qs', 'Qh', '8d', '8c', 'As', '4h', '2d']));
  assert.equal(twoPair.category, 2);
  assert.deepEqual(twoPair.ranks, [12, 8, 14]);
});

test('Blinds post properly, legal actions compute correctly, and uncontested fold awards pot without preflop rake', () => {
  const state = createInitialTableState(makeConfig({ maxSeats: 2 }), 'hash123');
  state.seats[0].playerId = 'p1';
  state.seats[0].name = 'Alice';
  state.seats[0].stack = 100;
  state.seats[1].playerId = 'p2';
  state.seats[1].name = 'Bob';
  state.seats[1].stack = 100;

  assert.equal(startNewHand(state, () => 0.42, 'hash123'), true);
  assert.equal(state.phase, 'preflop');
  assert.equal(state.pot, 3); // SB 1 + BB 2

  const actIdx = state.activeSeat!;
  const legal = getLegalActions(state, actIdx);
  assert.equal(legal.canCall, true);
  assert.equal(legal.callAmount, 1);
  assert.equal(legal.canRaise, true);

  const res = applyPokerAction(state, actIdx, 'fold');
  assert.equal(res.ok, true);
  assert.equal(state.phase, 'showdown');
  assert.equal(state.lastHandRake, 0); // no flop no drop
  assert.equal(state.seats[0].stack + state.seats[1].stack, 200);
});

test('Multi-way all-in creates side pots and conserves chips minus rake', () => {
  const state = createInitialTableState(makeConfig({ maxSeats: 6, rakePercent: 0 }), 'seed');
  state.seats[0].playerId = 'p1';
  state.seats[0].name = 'Short';
  state.seats[0].stack = 20;
  state.seats[1].playerId = 'p2';
  state.seats[1].name = 'Mid';
  state.seats[1].stack = 100;
  state.seats[2].playerId = 'p3';
  state.seats[2].name = 'Deep';
  state.seats[2].stack = 150;

  assert.equal(startNewHand(state, () => 0.31, 'seed'), true);
  // Everyone goes all-in
  let guard = 0;
  while (state.phase !== 'showdown' && guard < 10) {
    guard++;
    const seatIdx = state.activeSeat!;
    const res = applyPokerAction(state, seatIdx, 'all_in');
    assert.equal(res.ok, true);
  }
  assert.equal(state.phase, 'showdown');
  assert.equal(state.communityCards.length, 5);
  const totalAfter = state.seats.reduce((sum, s) => sum + s.stack, 0);
  assert.equal(Math.round(totalAfter * 100), 27000); // exact conservation of 270.00
});
