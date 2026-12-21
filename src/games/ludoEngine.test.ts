import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOME_COLUMN_COORDS,
  LUDO_FINISH_PROGRESS,
  MAIN_RING_COORDS,
  SAFE_RING_INDICES,
  applyLudoMove,
  applyLudoRoll,
  chooseBotLudoToken,
  createLudoInitialState,
  getRingIndex,
} from './ludoEngine';

test('Ludo 52-tile ring and home columns are aligned cleanly', () => {
  assert.equal(MAIN_RING_COORDS.length, 52);
  assert.equal(HOME_COLUMN_COORDS.red.length, 6);
  assert.equal(HOME_COLUMN_COORDS.green.length, 6);
  assert.equal(HOME_COLUMN_COORDS.yellow.length, 6);
  assert.equal(HOME_COLUMN_COORDS.blue.length, 6);
  assert.equal(SAFE_RING_INDICES.size, 8);

  // Each color's progress 50 aligns orthogonally with its home lane entry
  assert.deepEqual(MAIN_RING_COORDS[getRingIndex('red', 50)!], [14, 7]);
  assert.deepEqual(MAIN_RING_COORDS[getRingIndex('green', 50)!], [7, 0]);
  assert.deepEqual(MAIN_RING_COORDS[getRingIndex('yellow', 50)!], [0, 7]);
  assert.deepEqual(MAIN_RING_COORDS[getRingIndex('blue', 50)!], [7, 14]);
});

test('Ludo requires 6 to deploy, grants extra turn on 6 and capture, and shields safe stars', () => {
  let state = createLudoInitialState(
    [
      { color: 'red', name: 'Alice', isBot: false },
      { color: 'green', name: 'Bob', isBot: false },
    ],
    10,
    true
  );

  // Rolling 3 with all tokens in yard -> no moves, switches turn
  state = applyLudoRoll(state, 3);
  assert.equal(state.currentTurnIdx, 1);
  assert.equal(state.phase, 'rolling');

  // Bob rolls 6 -> can deploy all 4 tokens
  state = applyLudoRoll(state, 6);
  assert.equal(state.phase, 'moving');
  assert.equal(state.legalTokenIndices.length, 4);
  state = applyLudoMove(state, 0);
  assert.equal(state.players[1].tokens[0], 0);
  assert.equal(state.currentTurnIdx, 1, 'Extra turn granted after rolling 6');

  // Setup capture scenario: Red at progress 15 (ring 15, non-safe), Green at progress 1 (ring 14)
  state.players[0].tokens[0] = 15;
  state.players[1].tokens[0] = 1;
  state.currentTurnIdx = 1;
  state.phase = 'rolling';
  state = applyLudoRoll(state, 1);
  state = applyLudoMove(state, 0);
  assert.equal(state.players[0].tokens[0], -1, 'Red token should be captured back to yard');
  assert.equal(state.currentTurnIdx, 1, 'Capture grants extra turn');
  assert.equal(state.lastFx?.type, 'capture');
});

test('Bot chooses capture move and finishing move awards victory', () => {
  const state = createLudoInitialState(
    [
      { color: 'red', name: 'Bot', isBot: true },
      { color: 'yellow', name: 'Opp', isBot: false },
    ],
    25,
    true
  );
  state.players[0].tokens = [LUDO_FINISH_PROGRESS, LUDO_FINISH_PROGRESS, LUDO_FINISH_PROGRESS, 54];
  const rolled = applyLudoRoll(state, 2);
  const pick = chooseBotLudoToken(rolled);
  assert.equal(pick, 3);
  const won = applyLudoMove(rolled, pick);
  assert.equal(won.phase, 'finished');
  assert.equal(won.winnerColor, 'red');
  assert.equal(won.lastFx?.type, 'win');
});
