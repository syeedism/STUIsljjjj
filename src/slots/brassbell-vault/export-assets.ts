// Writes the Brassbell Vault sprite sheets and manifest.json from the master style sheet, theme bible and audio engine.
// Run: node --experimental-strip-types src/slots/brassbell-vault/export-assets.ts

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, writeAssets } from '../_kit/assets.ts';
import { MASTER_DEFS, SYMBOL_ART, coinMarkup } from './art.ts';
import { SCORE } from './audio.ts';
import { COIN_LABELS, COIN_VALUES } from './math.ts';
import { meta } from './meta.ts';
import { PALETTE, RIM_LIGHT, WIN_TIERS } from './theme.ts';

const dir = dirname(fileURLToPath(import.meta.url));
const manifest = buildManifest({
  id: meta.id,
  rtp: meta.rtp,
  palette: { ...PALETTE },
  rimLighting: {
    key: `warm gaslight ${RIM_LIGHT.key.color} from the upper left, ${RIM_LIGHT.key.strokeWidth} units wide in the 100-unit symbol box`,
    fill: `teal gauge glass ${RIM_LIGHT.fill.color} at ${RIM_LIGHT.fill.opacity * 100}% from the lower right`,
  },
  safeZones: {
    symbolArt: 'x 10 to 90, y 10 to 90 of the 100-unit symbol box (WILD label at y 80 to 95)',
    coinValue: 'x 22 to 78, y 38 to 64: the coin value or jackpot name',
    framePadding: '3% of the reel frame width',
    hudBand: '44px above the reels for the respin lamps and messages, then a 40px band of jackpot plaques',
  },
  progression: 'G - Em - C - D, one chord per bar, light swing',
  score: SCORE,
  tiers: WIN_TIERS,
  featureDuckOn: 'bonus_trigger',
  timing: {
    unit: `eighth note (${(30000 / SCORE.bpm).toFixed(2)} ms; half in turbo; 0.6x with reduced motion)`,
    spinStartsOn: 'the next eighth note of the music clock',
    firstReelStop: 4,
    reelStopGap: 1,
    lineShow: '3 per line (4 for a single line), best 4 lines',
    respin: '3 eighths of spinning, then 2 to settle (3 more when a bell doubles)',
    bonusBanner: 8,
    coinCount: '1 eighth per coin (half when more than 10)',
    loops: 'win pulse = 1 beat, clock hands = 2 beats, steam = 4 to 6 bars; all loops animate transform or opacity only for 60fps',
  },
  triggers: [
    { state: 'spin_start', when: 'step.event is spin', music: 'spin', sfx: ['spin_start'], visual: 'every cell shows a moving symbol strip' },
    { state: 'reel_stop', when: 'each reel stops, left to right', sfx: ['reel_stop'], visual: 'reel lands with a small bounce' },
    { state: 'coin_land', when: 'a reel or respin lands a Brass Coin', sfx: ['coin_land', 'jackpot_land'], visual: 'coin drops in with its value; jackpot coins show their name on a coloured face' },
    { state: 'line_win', when: 'the base spin has line wins', music: 'ducked to 45%', sfx: ['line_win', 'tier1', 'tier2', 'tier3'], visual: 'a glowing line draws through each of the best 4 lines in turn, cells pulse on the beat with sparks' },
    { state: 'bonus_trigger', when: 'step.event is bonus_trigger (6 or more coins)', music: 'bonus; ducked to 30%', sfx: ['bonus_trigger'], visual: 'coins glow, Hold and Win banner, copper frame glow, empty cells go dark' },
    { state: 'respin', when: 'step.event is respin', sfx: ['respin_tick', 'respin_reset'], visual: 'only empty cells spin; the respin lamps show what is left and refill to 3 on a new coin' },
    { state: 'bell_land', when: 'a respin lands a Brass Bell (step.doubled)', sfx: ['bell_land'], visual: 'every coin rings with a copper ripple and shows its doubled value' },
    { state: 'coin_count', when: 'step.event is bonus_end', sfx: ['coin_count'], visual: 'coins light up one by one, left to right, while the bonus counts up; a jackpot plaque glows when its coin is counted' },
    { state: 'grand', when: 'bonus_end with grand (all 15 cells filled)', music: 'ducked to 25%', sfx: ['grand'], visual: 'GRAND plaque glows and a banner adds 1,000x' },
    { state: 'bonus_end', when: 'after the count', sfx: ['bonus_end'], visual: 'banner with the bonus total' },
    { state: 'big_win', when: 'total is 20x or more', music: 'ducked to 25% for tier4', sfx: ['tier3', 'tier4'], visual: 'turning light rays and a count-up' },
    { state: 'idle', when: 'the result has finished', music: 'idle', visual: 'clock hands tick and steam drifts up' },
  ],
});
const frames = Object.keys(SYMBOL_ART).map((id) => ({ name: id, markup: SYMBOL_ART[id] }));
COIN_VALUES.forEach((v, i) => frames.push({ name: `bb_coin_${COIN_LABELS[i] || v}`, markup: coinMarkup(v, COIN_LABELS[i] || undefined) }));
const n = writeAssets(dir, { defs: MASTER_DEFS, frames, manifest });
console.log(`Wrote ${n} frames and manifest.json to ${dir}`);
