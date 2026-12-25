// Writes the Reefline Rush sprite sheets and manifest.json from the master style sheet, theme bible and audio engine.
// Run: node --experimental-strip-types src/slots/reefline-rush/export-assets.ts

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, writeAssets } from '../_kit/assets.ts';
import { MASTER_DEFS, SYMBOL_ART } from './art.ts';
import { CUES, SCORE } from './audio.ts';
import { meta } from './meta.ts';
import { PALETTE, RIM_LIGHT, WIN_TIERS } from './theme.ts';

const dir = dirname(fileURLToPath(import.meta.url));
const manifest = buildManifest({
  id: meta.id,
  rtp: meta.rtp,
  palette: { ...PALETTE },
  rimLighting: {
    key: `warm sunlight ${RIM_LIGHT.key.color} from the surface, top left, ${RIM_LIGHT.key.strokeWidth} units wide in the 100-unit symbol box`,
    fill: `aqua bounce ${RIM_LIGHT.fill.color} at ${RIM_LIGHT.fill.opacity * 100}% from the sand, lower right`,
  },
  safeZones: {
    symbolArt: 'x 10 to 90, y 10 to 90 of the 100-unit symbol box (WILD and BONUS labels sit at y 80 to 96 with a dark outline)',
    framePadding: '3% of the reel frame width',
    hudBand: '44px above the reels for the ways counter, free spins and the tumble multiplier',
  },
  progression: 'E - D - A - B, one chord per bar',
  score: SCORE,
  tiers: WIN_TIERS,
  featureDuckOn: 'fs_trigger',
  timing: {
    unit: `eighth note (${(30000 / SCORE.bpm).toFixed(2)} ms; half in turbo; 0.6x with reduced motion)`,
    spinStartsOn: 'the next eighth note of the music clock',
    firstReelStop: 4,
    reelStopGap: 1,
    winHold: { default: 4, tier3Plus: 6 },
    burst: 2,
    tumbleDrop: 2,
    freeSpinsBanner: 10,
    loops: 'win pulse = 1 beat, light rays = 2 beats, bubbles = 3 to 6 bars; all loops animate transform or opacity only for 60fps',
  },
  triggers: [
    { state: 'spin_start', when: 'step.event is spin or fs_spin', music: 'spin (bonus in free spins)', sfx: ['spin_start'], visual: 'every reel shows a moving symbol strip' },
    { state: 'reel_stop', when: 'each reel stops, left to right, with its new height', sfx: ['reel_stop'], visual: 'reel lands with a small bounce; the ways counter updates after the last reel' },
    { state: 'pearl_land', when: 'a reel stops with a Pearl Wild', sfx: ['pearl_land'], visual: 'pearl glows aqua' },
    { state: 'chest_land', when: 'a reel stops with a Sunken Chest (count passed as arg)', sfx: ['chest_land'], visual: 'chest glints gold' },
    { state: 'win', when: 'a step has wins', music: 'ducked to 45%', sfx: ['win_glow', 'tier1', 'tier2', 'tier3'], visual: 'halo in the symbol colour pulsing on the beat, light sweep, five sparks per cell, other cells dim' },
    { state: 'burst', when: 'step.burst lists the cells that won', sfx: ['burst'], visual: 'winning cells pop with a ripple ring' },
    { state: 'tumble', when: 'step.event is tumble', music: 'feature (bonus in free spins)', sfx: ['tumble_drop'], visual: 'symbols in the hit reels drop in from above; the frame glows aqua' },
    { state: 'mult_up', when: 'a free spins tumble raises the multiplier', sfx: ['mult_up'], visual: 'multiplier in the HUD steps up' },
    { state: 'fs_trigger', when: 'step.event is fs_trigger', music: 'bonus; ducked to 30%', sfx: ['fs_trigger'], visual: 'chests glow, banner with the spins won, coral frame glow for the round' },
    { state: 'fs_end', when: 'after the last free spin', sfx: ['fs_end'], visual: 'banner with the total' },
    { state: 'big_win', when: 'total is 15x or more', music: 'ducked to 25% for tier4', sfx: ['tier3', 'tier4'], visual: 'turning light rays and a count-up' },
    { state: 'idle', when: 'the result has finished', music: 'idle', visual: 'bubbles rise and light rays shimmer' },
  ],
});
const n = writeAssets(dir, { defs: MASTER_DEFS, frames: Object.keys(SYMBOL_ART).map((id) => ({ name: id, markup: SYMBOL_ART[id] })), manifest });
console.log(`Wrote ${n} frames and manifest.json to ${dir}`);
