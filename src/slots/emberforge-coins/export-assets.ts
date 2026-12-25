// Writes the Emberforge Coins sprite sheets and manifest.json from the master style sheet, theme bible and audio engine.
// Run: node --experimental-strip-types src/slots/emberforge-coins/export-assets.ts

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, writeAssets } from '../_kit/assets.ts';
import { MASTER_DEFS, SYMBOL_ART, tokenMarkup } from './art.ts';
import { SCORE } from './audio.ts';
import { COIN_VALUES } from './math.ts';
import { meta } from './meta.ts';
import { PALETTE, RIM_LIGHT, WIN_TIERS } from './theme.ts';

const dir = dirname(fileURLToPath(import.meta.url));
const manifest = buildManifest({
  id: meta.id,
  rtp: meta.rtp,
  palette: { ...PALETTE },
  rimLighting: {
    key: `molten forge light ${RIM_LIGHT.key.color} from the lower left, ${RIM_LIGHT.key.strokeWidth} units wide in the 100-unit symbol box`,
    fill: `cool steel ${RIM_LIGHT.fill.color} at ${RIM_LIGHT.fill.opacity * 100}% from the upper right`,
  },
  safeZones: {
    symbolArt: 'x 10 to 90, y 10 to 90 of the 100-unit symbol box (WILD label at y 80 to 95)',
    coinValue: 'x 22 to 78, y 38 to 64: the coin value; anvils and crucibles show it on a dark plate',
    framePadding: '3% of the reel frame width',
    hudBand: '44px above the reels for respin lamps, open rows and messages',
    lockedRows: 'rows above the open board show an iron grate until an anvil opens them',
  },
  progression: 'Dm - Bb - Gm - A, one chord per bar',
  score: SCORE,
  tiers: WIN_TIERS,
  featureDuckOn: 'bonus_trigger',
  timing: {
    unit: `eighth note (${(30000 / SCORE.bpm).toFixed(2)} ms; half in turbo; 0.6x with reduced motion)`,
    spinStartsOn: 'the next eighth note of the music clock',
    firstReelStop: 4,
    reelStopGap: 1,
    winHold: { default: 4, tier3Plus: 6 },
    respin: '3 eighths of spinning, 2 to land, 3 per opened row, 4 per crucible collect',
    bonusBanner: 8,
    coinCount: '1 eighth per token (half when more than 12)',
    loops: 'win pulse = 1 beat, forge glow = 2 beats, embers = 2 to 4 bars; all loops animate transform or opacity only for 60fps',
  },
  triggers: [
    { state: 'spin_start', when: 'step.event is spin', music: 'spin', sfx: ['spin_start'], visual: 'every cell shows a moving symbol strip' },
    { state: 'reel_stop', when: 'each reel stops, left to right', sfx: ['reel_stop'], visual: 'reel lands with a small bounce' },
    { state: 'coin_land', when: 'a reel or respin lands a Molten Coin', sfx: ['coin_land'], visual: 'coin drops in glowing with its value' },
    { state: 'way_win', when: 'the base spin has ways wins', music: 'ducked to 45%', sfx: ['way_win', 'tier1', 'tier2', 'tier3'], visual: 'halo pulsing on the beat, light sweep, five sparks per cell, other cells dim' },
    { state: 'bonus_trigger', when: 'step.event is bonus_trigger (6 or more coins)', music: 'bonus; ducked to 30%', sfx: ['bonus_trigger'], visual: 'coins glow, banner, the board switches to the 6-row frame with 3 rows behind an iron grate, ember frame glow' },
    { state: 'respin', when: 'step.event is respin', sfx: ['respin_tick', 'respin_reset'], visual: 'only empty open cells spin; diamond lamps show the respins left' },
    { state: 'anvil_land', when: 'a respin lands an Anvil', sfx: ['anvil_land', 'row_open'], visual: 'the grate over the next row glows and opens' },
    { state: 'crucible', when: 'a respin lands a Crucible (step.collected)', sfx: ['crucible_land', 'crucible_collect'], visual: 'the crucible rings red, then shows its new value' },
    { state: 'coin_count', when: 'step.event is bonus_end', sfx: ['coin_count'], visual: 'tokens light up one by one while the bonus counts up' },
    { state: 'full_forge', when: 'bonus_end with fullForge (all 30 cells)', music: 'ducked to 25%', sfx: ['full_forge'], visual: 'banner: the bonus is doubled' },
    { state: 'bonus_end', when: 'after the count', sfx: ['bonus_end'], visual: 'banner with the bonus total' },
    { state: 'big_win', when: 'total is 20x or more', music: 'ducked to 25% for tier4', sfx: ['tier3', 'tier4'], visual: 'turning light rays and a count-up' },
    { state: 'idle', when: 'the result has finished', music: 'idle', visual: 'embers rise and the forge mouth flickers' },
  ],
});
const frames = Object.keys(SYMBOL_ART).map((id) => ({ name: id, markup: SYMBOL_ART[id] }));
for (const v of COIN_VALUES) frames.push({ name: `ef_coin_${v}`, markup: tokenMarkup('coin', v) });
frames.push({ name: 'ef_anvil_value', markup: tokenMarkup('anvil', 5) });
frames.push({ name: 'ef_crucible_collect', markup: tokenMarkup('crucible', 0) });
const n = writeAssets(dir, { defs: MASTER_DEFS, frames, manifest });
console.log(`Wrote ${n} frames and manifest.json to ${dir}`);
