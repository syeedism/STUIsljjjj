// Frostvein Ways audio: a slow glacier theme at 84 BPM in B minor, composed in code on the shared slot engine.
// Stems: glass pad, bowed cello bass, frame drum and jingles, celesta figure, airy whistle lead, crystal bell arpeggio.

import { SlotScore, type ScoreConfig } from '../_kit/score.ts';

export const SCORE: ScoreConfig = {
  bpm: 84,
  key: 'B natural minor',
  rootHz: 123.47, // B2
  scale: [0, 2, 3, 5, 7, 8, 10],
  // Bm - G - D - A, one chord per bar
  progression: [
    [0, 3, 7],
    [8, 12, 15],
    [3, 7, 10],
    [10, 14, 17],
  ],
  beatsPerBar: 4,
  voicing: { pad: 'glass', bass: 'cello', drums: 'frame', pluck: 'celesta', lead: 'whistle', arp: 'bell' },
  mix: {
    idle: { pad: 0.9, bass: 0.7, drums: 0.25, pluck: 0.8, lead: 0.8, arp: 0 },
    spin: { pad: 1, bass: 1, drums: 0.8, pluck: 1, lead: 0.6, arp: 0.4 },
    feature: { pad: 1, bass: 1, drums: 1, pluck: 1, lead: 0.5, arp: 1 },
    bonus: { pad: 1, bass: 1, drums: 1, pluck: 1, lead: 1, arp: 1 },
  },
  melody: [
    [
      [14, 0, 4], [12, 4, 2], [11, 6, 2],
      [10, 8, 6], [11, 14, 2],
      [12, 16, 3], [14, 19, 1], [15, 20, 4],
      [14, 24, 8],
    ],
    [
      [17, 0, 3], [15, 3, 1], [14, 4, 4],
      [12, 8, 4], [11, 12, 4],
      [10, 16, 2], [11, 18, 2], [12, 20, 4],
      [11, 24, 4], [7, 28, 4],
    ],
  ],
  figure: [[0, 0], [1, 2], [2, 3], [3, 4], [2, 6]],
  bassLine: [[0, 0, 4, -1], [2, 4, 4, -1]],
  drums: { kick: [0], snare: [4], hat: [2, 6] },
  arpEvery: 2,
  swing: 0,
  headroom: { pad: 0.16, bass: 0.14, drums: 0.1, pluck: 0.06, lead: 0.05, arp: 0.04, reelStop: 0.15, winVoice: 0.07, maxWinVoices: 8, masterGain: 0.8 },
  ducking: {
    win: { depth: 0.45, attackMs: 30, holdMs: 350, releaseMs: 600 },
    bigwin: { depth: 0.25, attackMs: 40, holdMs: 1400, releaseMs: 900 },
    feature: { depth: 0.3, attackMs: 30, holdMs: 1000, releaseMs: 800 },
  },
};

export const CUES = [
  'spin_start',
  'reel_stop',
  'wild_land',
  'wild_mult',
  'aurora_land',
  'reel_grow',
  'win_glow',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'fs_trigger',
  'fs_end',
] as const;
export type CueId = (typeof CUES)[number];

export const frostveinAudio = new SlotScore<CueId>(SCORE, CUES, (fx, id, arg) => {
  const t = fx.now;
  const e = fx.e;
  switch (id) {
    case 'spin_start':
      // A cold gust and a shimmer of ice
      fx.whoosh(t, e * 3, 600, 5000, 0.05);
      fx.sparkle(t + e, 3, 16, 0.015);
      break;
    case 'reel_stop':
      fx.reelStop(arg, t, 'glass');
      break;
    case 'wild_land':
      // Ice cracking into place
      fx.noise(t, 0.06, 0.08, 4000, 'highpass');
      fx.noise(t + 0.04, 0.04, 0.06, 2500, 'bandpass');
      fx.bell(fx.ladder(14 + arg), t + 0.05, 1.6, 0.05);
      break;
    case 'wild_mult':
      // Higher multipliers ring higher
      fx.bell(fx.ladder(arg >= 5 ? 21 : arg >= 3 ? 19 : 17), t, 1.4, 0.05);
      fx.bell(fx.ladder(arg >= 5 ? 23 : arg >= 3 ? 21 : 19), t + e * 0.5, 1.2, 0.035);
      break;
    case 'aurora_land':
      fx.swell(t, [14 + arg, 16 + arg], e * 4, 0.03);
      fx.bell(fx.ladder(16 + arg), t, 1.8, 0.05);
      break;
    case 'reel_grow':
      // A rising crystal glide as a reel grows taller
      fx.tone(fx.ladder(10 + arg), t, e * 2, 'sine', 0.035, 0.05, fx.ladder(14 + arg));
      fx.noise(t, 0.03, 0.3, 6000, 'highpass');
      break;
    case 'win_glow':
      fx.tone(fx.ladder(14), t, e * 3, 'sine', 0.03, e * 1.2);
      fx.tone(fx.ladder(16), t, e * 3, 'sine', 0.025, e * 1.2);
      break;
    case 'tier1':
    case 'tier2':
    case 'tier3':
    case 'tier4':
      fx.fanfare(Number(id.slice(4)) as 1 | 2 | 3 | 4, t);
      break;
    case 'fs_trigger':
      // A low bowed swell under a cascade of crystal bells
      fx.gong(t, 61.7, 0.07, 3.5);
      fx.swell(t, [0, 4, 7], e * 10, 0.05);
      for (let i = 0; i < 8; i++) fx.bell(fx.ladder(14 + i), t + 0.3 + i * e * 0.5, 1.6, 0.04);
      fx.duck('feature');
      break;
    case 'fs_end':
      for (let i = 0; i < 6; i++) fx.bell(fx.ladder(20 - i), t + i * e * 0.5, 1.2, 0.045);
      fx.gong(t + 3 * e, 61.7, 0.05, 2.5);
      break;
  }
});
