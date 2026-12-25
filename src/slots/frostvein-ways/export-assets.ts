// Writes the Frostvein Ways sprite sheets and manifest.json from the master style sheet, theme bible and audio engine.
// Run: node --experimental-strip-types src/slots/frostvein-ways/export-assets.ts

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, writeAssets } from '../_kit/assets.ts';
import { MASTER_DEFS, SYMBOL_ART, badgeMarkup } from './art.ts';
import { SCORE } from './audio.ts';
import { WILD_MULTS } from './math.ts';
import { meta } from './meta.ts';
import { PALETTE, RIM_LIGHT, WIN_TIERS } from './theme.ts';

const dir = dirname(fileURLToPath(import.meta.url));
const manifest = buildManifest({
  id: meta.id,
  rtp: meta.rtp,
  palette: { ...PALETTE },
  rimLighting: {
    key: `cold moonlight ${RIM_LIGHT.key.color} from the upper right, ${RIM_LIGHT.key.strokeWidth} units wide in the 100-unit symbol box`,
    fill: `aurora green ${RIM_LIGHT.fill.color} at ${RIM_LIGHT.fill.opacity * 100}% from the lower left`,
  },
  safeZones: {
    symbolArt: 'x 10 to 90, y 10 to 90 of the 100-unit symbol box (WILD and BONUS labels sit at y 80 to 95)',
    badge: 'x 62 to 96, y 4 to 26 (ice wild multiplier)',
    framePadding: '3% of the reel frame width',
    hudBand: '44px above the reels for the ways counter and free spins',
  },
  progression: 'Bm - G - D - A, one chord per bar',
  score: SCORE,
  tiers: WIN_TIERS,
  featureDuckOn: 'fs_trigger',
  timing: {
    unit: `eighth note (${(30000 / SCORE.bpm).toFixed(2)} ms; half in turbo; 0.6x with reduced motion)`,
    spinStartsOn: 'the next eighth note of the music clock',
    firstReelStop: 4,
    reelStopGap: 1,
    winHold: { default: 4, tier3Plus: 6 },
    freeSpinsBanner: 10,
    loops: 'win pulse = 1 beat, aurora shimmer = 2 beats, snow = 4 to 7 bars; all loops animate transform or opacity only for 60fps',
  },
  triggers: [
    { state: 'spin_start', when: 'step.event is spin or fs_spin', music: 'spin (bonus in free spins)', sfx: ['spin_start'], visual: 'every reel shows a moving symbol strip' },
    { state: 'reel_grow', when: 'a free spin lists reels in step.grew', sfx: ['reel_grow'], visual: 'the reel glows aurora green as it gains rows' },
    { state: 'reel_stop', when: 'each reel stops, left to right', sfx: ['reel_stop'], visual: 'reel lands with a small bounce; the ways counter updates after the last reel' },
    { state: 'wild_land', when: 'a reel stops with an Ice Wild (its top multiplier passed to wild_mult)', sfx: ['wild_land', 'wild_mult'], visual: 'wild glows with its x2, x3 or x5 badge' },
    { state: 'aurora_land', when: 'a reel stops with an Aurora Shard (count passed as arg)', sfx: ['aurora_land'], visual: 'shard shimmers violet' },
    { state: 'win', when: 'a step has wins', music: 'ducked to 45%', sfx: ['win_glow', 'tier1', 'tier2', 'tier3'], visual: 'halo pulsing on the beat, light sweep, five sparks per cell, other cells dim' },
    { state: 'fs_trigger', when: 'step.event is fs_trigger', music: 'bonus; ducked to 30%', sfx: ['fs_trigger'], visual: 'shards glow, banner with the spins won, violet frame glow for the round' },
    { state: 'fs_end', when: 'after the last free spin', sfx: ['fs_end'], visual: 'banner with the total' },
    { state: 'big_win', when: 'total is 12x or more', music: 'ducked to 25% for tier4', sfx: ['tier3', 'tier4'], visual: 'turning light rays and a count-up' },
    { state: 'idle', when: 'the result has finished', music: 'idle', visual: 'snow falls and the aurora shimmers' },
  ],
});
const frames = Object.keys(SYMBOL_ART).map((id) => ({ name: id, markup: SYMBOL_ART[id] }));
for (const m of WILD_MULTS) frames.push({ name: `fv_wild_x${m}`, markup: SYMBOL_ART.fv_wild + badgeMarkup(m) });
const n = writeAssets(dir, { defs: MASTER_DEFS, frames, manifest });
console.log(`Wrote ${n} frames and manifest.json to ${dir}`);
