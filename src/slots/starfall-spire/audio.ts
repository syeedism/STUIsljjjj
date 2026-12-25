// Starfall Spire audio: a cosmic pulse at 124 BPM in A minor, composed in code on the shared slot engine.
// Stems: wide synth pad, pulsing bass, light electronic drums, harp figure, soaring synth lead, synth arpeggio.

import { SlotScore, type ScoreConfig } from '../_kit/score.ts';

export const SCORE: ScoreConfig = {
  bpm: 124,
  key: 'A natural minor',
  rootHz: 110.0, // A2
  scale: [0, 2, 3, 5, 7, 8, 10],
  // Am - F - C - G, one chord per bar
  progression: [
    [0, 3, 7],
    [8, 12, 15],
    [3, 7, 10],
    [10, 14, 17],
  ],
  beatsPerBar: 4,
  voicing: { pad: 'synth', bass: 'pulse', drums: 'electro', pluck: 'harp', lead: 'synth', arp: 'synth' },
  mix: {
    idle: { pad: 0.8, bass: 0.6, drums: 0.3, pluck: 0.8, lead: 0.7, arp: 0.3 },
    spin: { pad: 1, bass: 1, drums: 0.9, pluck: 1, lead: 0.5, arp: 0.7 },
    feature: { pad: 1, bass: 1, drums: 1, pluck: 0.8, lead: 0.4, arp: 1 },
    bonus: { pad: 1, bass: 1, drums: 1, pluck: 1, lead: 1, arp: 1 },
  },
  melody: [
    [
      [14, 0, 2], [15, 2, 2], [17, 4, 4],
      [16, 8, 2], [15, 10, 2], [14, 12, 4],
      [12, 16, 2], [14, 18, 2], [15, 20, 4],
      [14, 24, 8],
    ],
    [
      [17, 0, 3], [19, 3, 1], [17, 4, 4],
      [15, 8, 2], [14, 10, 2], [12, 12, 4],
      [11, 16, 2], [12, 18, 2], [14, 20, 4],
      [12, 24, 4], [14, 28, 4],
    ],
  ],
  figure: [[0, 0], [1, 1], [2, 2], [3, 3], [2, 4], [1, 5], [2, 6], [3, 7]],
  bassLine: [[0, 0, 1, -1], [0, 1, 1, -2], [0, 2, 1, -1], [0, 3, 1, -2], [0, 4, 1, -1], [0, 5, 1, -2], [2, 6, 1, -1], [0, 7, 1, -2]],
  drums: { kick: [0, 2, 4, 6], snare: [2, 6], hat: [1, 3, 5, 7] },
  arpEvery: 1,
  swing: 0,
  headroom: { pad: 0.14, bass: 0.13, drums: 0.13, pluck: 0.055, lead: 0.045, arp: 0.03, reelStop: 0.15, winVoice: 0.07, maxWinVoices: 8, masterGain: 0.8 },
  ducking: {
    win: { depth: 0.45, attackMs: 30, holdMs: 350, releaseMs: 600 },
    bigwin: { depth: 0.25, attackMs: 40, holdMs: 1400, releaseMs: 900 },
    feature: { depth: 0.3, attackMs: 30, holdMs: 900, releaseMs: 700 },
  },
};

export const CUES = [
  'spin_start',
  'reel_stop',
  'nova_land',
  'astrolabe_land',
  'burst',
  'tumble_drop',
  'nova_charge',
  'nova_apply',
  'win_glow',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'fs_trigger',
  'fs_end',
] as const;
export type CueId = (typeof CUES)[number];

export const starfallAudio = new SlotScore<CueId>(SCORE, CUES, (fx, id, arg) => {
  const t = fx.now;
  const e = fx.e;
  switch (id) {
    case 'spin_start':
      // A rising filter sweep, like a telescope dome opening
      fx.whoosh(t, e * 3, 300, 6000, 0.05);
      fx.tone(fx.ladder(7), t, e * 2, 'sawtooth', 0.02, e, fx.ladder(14));
      break;
    case 'reel_stop':
      fx.reelStop(arg, t, 'glass');
      break;
    case 'nova_land':
      // Higher values ring higher
      fx.bell(fx.ladder(14 + Math.min(10, Math.round(Math.log2(Math.max(2, arg)) * 2))), t, 1.6, 0.06);
      fx.sparkle(t + 0.05, 3, 18, 0.02);
      break;
    case 'astrolabe_land':
      fx.bell(fx.ladder(10 + arg * 2), t, 1.8, 0.06);
      fx.bell(fx.ladder(14 + arg * 2), t + 0.05, 1.4, 0.03);
      break;
    case 'burst':
      // Crystals shatter into light
      fx.noise(t, 0.05, 0.25, 6000, 'highpass');
      fx.sparkle(t, 5, 16, 0.025);
      break;
    case 'tumble_drop':
      fx.whoosh(t, e * 1.5, 4000, 500, 0.035);
      fx.thud(t + e * 1.2, 70, 0.05);
      break;
    case 'nova_charge':
      // Novas charge up together before they multiply the win
      fx.tone(fx.ladder(7), t, e * 4, 'sawtooth', 0.03, e * 3, fx.ladder(21));
      fx.whoosh(t, e * 4, 400, 7000, 0.05);
      break;
    case 'nova_apply':
      fx.gong(t, 220, 0.05, 1.6);
      fx.sparkle(t, 8, 14, 0.03);
      fx.duck('win');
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
      fx.gong(t, 55, 0.08, 4);
      fx.swell(t, [7, 9, 11], e * 10, 0.05);
      for (let i = 0; i < 8; i++) fx.bell(fx.ladder(14 + i), t + 0.3 + i * e * 0.5, 1.4, 0.04);
      fx.duck('feature');
      break;
    case 'fs_end':
      for (let i = 0; i < 6; i++) fx.bell(fx.ladder(21 - i), t + i * e * 0.5, 1.2, 0.045);
      fx.gong(t + 3 * e, 55, 0.05, 2.5);
      break;
  }
});
