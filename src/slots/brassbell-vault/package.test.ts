import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageTests } from '../_kit/packageTests.ts';
import { SYMBOL_ART, SYMBOL_KEY_COLOR } from './art.ts';
import { CUES, SCORE } from './audio.ts';
import { PAYS, SYM_IDS } from './math.ts';
import { meta } from './meta.ts';
import { PALETTE, WIN_TIERS } from './theme.ts';

packageTests({
  dir: dirname(fileURLToPath(import.meta.url)),
  symIds: SYM_IDS,
  pays: PAYS,
  meta,
  art: SYMBOL_ART,
  keyColor: SYMBOL_KEY_COLOR,
  cells: [PALETTE.cell, PALETTE.cellAlt],
  score: SCORE,
  cues: CUES,
  tiers: WIN_TIERS,
  extraFrames: ['bb_coin_MINI', 'bb_coin_MINOR', 'bb_coin_MAJOR', 'bb_coin_25'],
});
