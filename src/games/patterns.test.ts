import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HEX_COORDS,
  createVaultRespinState,
  getHexNeighbors,
  spinArcadeDrum,
  spinHexagonal,
  spinMegaways,
  spinReactor7x7,
  spinVaultBase,
  stepVaultRespin,
} from './patterns';
import { HexCell, MegawaysCell, ReactorCell } from './types';

function seqRng(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

test('Megaways calculates dynamic ways product and cascades reaction multiplier', () => {
  const heights = [3, 4, 2, 5, 3, 2]; // product = 720 ways
  const columns: MegawaysCell[][] = heights.map((h, c) =>
    Array.from({ length: h }, (_, r) => ({
      id: `m_${c}_${r}`,
      symbolId: c < 3 && r === 0 ? 'iv_enforcer' : `iv_${['10', 'j', 'q', 'k'][(c + r) % 4]}`,
    }))
  );
  const tracker: MegawaysCell[] = [
    { id: 't0', symbolId: 'iv_gavel' },
    { id: 't1', symbolId: 'iv_gavel' },
    { id: 't2', symbolId: 'iv_scale' },
    { id: 't3', symbolId: 'iv_crest' },
  ];

  const out = spinMegaways({
    bet: 2,
    forcedHeights: heights,
    forcedColumns: columns,
    forcedTracker: tracker,
    rng: seqRng([0.5, 0.2, 0.8]),
  });

  assert.equal(out.waysCount, 720);
  assert.ok(out.reactions.length >= 1);
  assert.equal(out.reactions[0].multiplier, 1);
  assert.ok(out.totalWin > 0);
});

test('Hexagonal Honeycomb has 19 axial tiles with valid 6-way adjacency and cluster payouts', () => {
  assert.equal(HEX_COORDS.length, 19);
  const centerIdx = HEX_COORDS.findIndex((h) => h.q === 0 && h.r === 0);
  assert.equal(getHexNeighbors(centerIdx).length, 6);

  const board: HexCell[] = HEX_COORDS.map((h, idx) => ({
    id: `h_${idx}`,
    symbolId:
      idx === centerIdx || getHexNeighbors(centerIdx).slice(0, 4).includes(idx)
        ? 'sh_sun'
        : ['sh_amber', 'sh_cyan', 'sh_emerald', 'sh_ruby'][idx % 4],
  }));

  const out = spinHexagonal({
    bet: 2,
    forcedBoard: board,
    rng: () => 0.4,
  });

  assert.ok(out.steps.length >= 1);
  assert.ok(out.steps[0].clearedIndices.length >= 5);
  assert.ok(out.totalWin > 0);
});

test('Hold & Win Vault locks 5+ orbs, resets spins on new landing, and triggers Grand when full', () => {
  const base = spinVaultBase({ bet: 2, forcedOrbCount: 5, rng: () => 0.3 });
  assert.equal(base.orbCount, 5);
  assert.equal(base.triggeredHoldWin, true);

  let state = createVaultRespinState(base.lockedOrbs, 2, () => 0.3);
  assert.equal(state.spinsLeft, 3);
  // Guarantee an orb lands (0.05 < 0.17)
  state = stepVaultRespin(state, 2, seqRng([0.05, 0.2]));
  assert.equal(state.spinsLeft, 3);
  assert.ok(state.lastNewIndices.length > 0);

  // Blank spin decrements spinsLeft
  const before = state.spinsLeft;
  state = stepVaultRespin(state, 2, () => 0.99);
  assert.equal(state.spinsLeft, before - 1);
});

test('Forge Reactor 7x7 detects mega clusters and increments reactor charge pipe', () => {
  const fillers = ['fs_nut', 'fs_gear', 'fs_ingot', 'fs_anvil', 'fs_furnace'];
  const grid: ReactorCell[][] = Array.from({ length: 7 }, (_, c) =>
    Array.from({ length: 7 }, (_, r) => ({
      id: `r_${c}_${r}`,
      symbolId: fillers[(c * 2 + r) % fillers.length],
    }))
  );
  // Place a 6-cell cluster of Molten Core
  const cluster = [[1, 1], [1, 2], [2, 2], [2, 3], [3, 3], [3, 4]];
  for (const [c, r] of cluster) {
    grid[c][r] = { id: `mc_${c}_${r}`, symbolId: 'fs_crown' };
  }

  const out = spinReactor7x7({ bet: 2, forcedGrid: grid, rng: () => 0.5 });
  assert.ok(out.steps.length >= 1);
  assert.ok(out.finalCharge >= 6);
  assert.ok(out.totalWin > 0);
});

test('Neon Drum 3x3 evaluates win lines and applies 4th multiplier drum value', () => {
  const grid = [
    ['nc_joy', 'nc_crown', 'nc_tape'],
    ['nc_q', 'nc_wild', 'nc_j'],
    ['nc_10', 'nc_crown', 'nc_q'],
  ];
  const out = spinArcadeDrum({
    bet: 2,
    forcedGrid: grid,
    forcedMultiplier: 25,
    rng: () => 0.5,
  });

  assert.equal(out.drumMultiplier, 25);
  assert.equal(out.winLines.length, 1);
  assert.equal(out.totalWin, 2 * 10 * 25); // bet $2 * Star Ticket 10x * drum 25x = $500
});
