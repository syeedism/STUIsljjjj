// Writes the Starfall Spire sprite sheets and manifest.json from the master style sheet, theme bible and audio engine.
// Run: node --experimental-strip-types src/slots/starfall-spire/export-assets.ts

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, writeAssets } from '../_kit/assets.ts';
import { MASTER_DEFS, SYMBOL_ART, novaMarkup } from './art.ts';
import { SCORE } from './audio.ts';
import { NOVA_VALUES } from './math.ts';
import { meta } from './meta.ts';
import { PALETTE, RIM_LIGHT, WIN_TIERS } from './theme.ts';

const dir = dirname(fileURLToPath(import.meta.url));
const manifest = buildManifest({
  id: meta.id,
  rtp: meta.rtp,
  palette: { ...PALETTE },
  rimLighting: {
    key: `white-gold starlight ${RIM_LIGHT.key.color} from the upper left, ${RIM_LIGHT.key.strokeWidth} units wide in the 100-unit symbol box`,
    fill: `magenta nebula ${RIM_LIGHT.fill.color} at ${RIM_LIGHT.fill.opacity * 100}% from the lower right`,
  },
  safeZones: {
    symbolArt: 'x 10 to 90, y 10 to 90 of the 100-unit symbol box (BONUS label at y 80 to 95)',
    novaValue: 'x 24 to 76, y 38 to 64: the nova multiplier',
    framePadding: '3% of the reel frame width',
    hudBand: '44px above the reels for free spins and the total multiplier',
  },
  progression: 'Am - F - C - G, one chord per bar',
  score: SCORE,
  tiers: WIN_TIERS,
  featureDuckOn: 'fs_trigger',
  timing: {
    unit: `eighth note (${(30000 / SCORE.bpm).toFixed(2)} ms; half in turbo; 0.6x with reduced motion)`,
    spinStartsOn: 'the next eighth note of the music clock',
    firstReelStop: 4,
    reelStopGap: 1,
    winHold: { default: 3, tier3Plus: 5 },
    burst: 2,
    tumbleDrop: 2,
    novaCharge: 4,
    novaApply: 5,
    freeSpinsBanner: 10,
    loops: 'win pulse = 1 beat, nebula = 2 beats, shooting stars = 4 to 8 bars; all loops animate transform or opacity only for 60fps',
  },
  triggers: [
    { state: 'spin_start', when: 'step.event is spin or fs_spin', music: 'spin (bonus in free spins)', sfx: ['spin_start'], visual: 'every reel shows a moving symbol strip' },
    { state: 'reel_stop', when: 'each reel stops, left to right', sfx: ['reel_stop'], visual: 'reel lands with a small bounce' },
    { state: 'nova_land', when: 'a nova star lands (its value passed as arg; higher rings higher)', sfx: ['nova_land'], visual: 'nova glows pink with its multiplier' },
    { state: 'astrolabe_land', when: 'a reel stops with an Astrolabe (count passed as arg)', sfx: ['astrolabe_land'], visual: 'astrolabe needle glints' },
    { state: 'win', when: 'a step has wins', music: 'ducked to 45%', sfx: ['win_glow', 'tier1', 'tier2', 'tier3'], visual: 'halo pulsing on the beat, light sweep, five sparks per cell, other cells dim' },
    { state: 'burst', when: 'step.burst lists the winning cells', sfx: ['burst'], visual: 'crystals pop with a ripple ring' },
    { state: 'tumble', when: 'step.event is tumble', music: 'feature (bonus in free spins)', sfx: ['tumble_drop'], visual: 'symbols in the hit reels drop in from above; the frame glows cyan' },
    { state: 'nova', when: 'step.event is nova', sfx: ['nova_charge', 'nova_apply'], visual: 'every nova pulses, a badge shows their sum, then the win times the multiplier' },
    { state: 'fs_trigger', when: 'step.event is fs_trigger', music: 'bonus; ducked to 30%', sfx: ['fs_trigger'], visual: 'astrolabes glow, banner with the spins won, pink frame glow and the total multiplier in the HUD' },
    { state: 'fs_end', when: 'after the last free spin', sfx: ['fs_end'], visual: 'banner with the total' },
    { state: 'big_win', when: 'total is 20x or more', music: 'ducked to 25% for tier4', sfx: ['tier3', 'tier4'], visual: 'turning light rays and a count-up' },
    { state: 'idle', when: 'the result has finished', music: 'idle', visual: 'shooting stars cross and the nebula breathes' },
  ],
});
const frames = Object.keys(SYMBOL_ART).map((id) => ({ name: id, markup: SYMBOL_ART[id] }));
for (const v of NOVA_VALUES) frames.push({ name: `sf_nova_x${v}`, markup: novaMarkup(v) });
const n = writeAssets(dir, { defs: MASTER_DEFS, frames, manifest });
console.log(`Wrote ${n} frames and manifest.json to ${dir}`);
