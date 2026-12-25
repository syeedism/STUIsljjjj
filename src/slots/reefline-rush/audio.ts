// Reefline Rush audio: an island groove at 116 BPM in E Mixolydian, composed in code on the shared slot engine.
// Stems: soft organ pad, round bass on the off-beats, hand drums and shaker, marimba figure, steel pan lead, glass arpeggio.

import { SlotScore, type ScoreConfig } from '../_kit/score.ts';

export const SCORE: ScoreConfig = {
  bpm: 116,
  key: 'E Mixolydian',
  rootHz: 164.81, // E3
  scale: [0, 2, 4, 5, 7, 9, 10],
  // E - D - A - B, one chord per bar
  progression: [
    [0, 4, 7],
    [10, 14, 17],
    [5, 9, 12],
    [7, 11, 14],
  ],
  beatsPerBar: 4,
  voicing: { pad: 'organ', bass: 'round', drums: 'hand', pluck: 'marimba', lead: 'steelpan', arp: 'glass' },
  mix: {
    idle: { pad: 0.7, bass: 0.6, drums: 0.4, pluck: 0.8, lead: 0.8, arp: 0 },
    spin: { pad: 0.9, bass: 1, drums: 0.9, pluck: 1, lead: 0.6, arp: 0.3 },
    feature: { pad: 1, bass: 1, drums: 1, pluck: 1, lead: 0.5, arp: 1 },
    bonus: { pad: 1, bass: 1, drums: 1, pluck: 1, lead: 1, arp: 1 },
  },
  melody: [
    [
      [7, 0, 1], [9, 1, 1], [11, 2, 2], [9, 4, 1], [11, 5, 1], [12, 6, 2],
      [11, 8, 2], [9, 10, 2], [7, 12, 4],
      [8, 16, 1], [9, 17, 1], [11, 18, 2], [12, 20, 2], [14, 22, 2],
      [12, 24, 2], [11, 26, 2], [9, 28, 4],
    ],
    [
      [11, 0, 2], [12, 2, 1], [11, 3, 1], [9, 4, 4],
      [7, 8, 2], [9, 10, 1], [11, 11, 1], [12, 12, 4],
      [14, 16, 2], [12, 18, 2], [11, 20, 2], [9, 22, 2],
      [8, 24, 2], [7, 26, 6],
    ],
  ],
  figure: [[0, 0], [2, 1], [1, 3], [3, 4], [2, 5], [1, 7]],
  bassLine: [[0, 0, 2, -1], [0, 3, 1, -1], [2, 4, 2, -1], [1, 6, 1, -1], [0, 7, 1, -1]],
  drums: { kick: [0, 3, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] },
  arpEvery: 1,
  swing: 0.12,
  headroom: { pad: 0.16, bass: 0.13, drums: 0.12, pluck: 0.06, lead: 0.05, arp: 0.035, reelStop: 0.16, winVoice: 0.07, maxWinVoices: 8, masterGain: 0.8 },
  ducking: {
    win: { depth: 0.45, attackMs: 30, holdMs: 350, releaseMs: 600 },
    bigwin: { depth: 0.25, attackMs: 40, holdMs: 1400, releaseMs: 900 },
    feature: { depth: 0.3, attackMs: 30, holdMs: 900, releaseMs: 700 },
  },
};

export const CUES = [
  'spin_start',
  'reel_stop',
  'pearl_land',
  'chest_land',
  'burst',
  'tumble_drop',
  'mult_up',
  'win_glow',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'fs_trigger',
  'fs_end',
] as const;
export type CueId = (typeof CUES)[number];

export const reeflineAudio = new SlotScore<CueId>(SCORE, CUES, (fx, id, arg) => {
  const t = fx.now;
  const e = fx.e;
  switch (id) {
    case 'spin_start':
      // A rush of water and a few rising bubbles
      fx.whoosh(t, e * 3, 300, 2600, 0.05);
      for (let i = 0; i < 4; i++) fx.bubble(t + i * e * 0.35, 500 + i * 160, 0.03);
      break;
    case 'reel_stop':
      fx.reelStop(arg, t, 'wood');
      fx.bubble(t + 0.02, 700 + arg * 90, 0.015);
      break;
    case 'pearl_land':
      fx.bell(fx.ladder(14 + arg), t, 1.4, 0.06);
      fx.noise(t, 0.02, 0.5, 2400, 'bandpass');
      break;
    case 'chest_land':
      // A wooden knock and a run of coins inside
      fx.thud(t, 120, 0.09);
      for (let i = 0; i < 3; i++) fx.clink(t + 0.05 + i * e * 0.2, 10 + arg + i, 0.03);
      break;
    case 'burst':
      // Bubbles popping where the winners were
      for (let i = 0; i < 6; i++) fx.bubble(t + i * 0.03, 600 + ((i * 137) % 700), 0.025);
      fx.noise(t, 0.03, 0.18, 3000, 'bandpass');
      break;
    case 'tumble_drop':
      fx.whoosh(t, e * 1.5, 2400, 400, 0.035);
      fx.thud(t + e * 1.2, 80, 0.06);
      break;
    case 'mult_up':
      fx.pluck(fx.ladder(14 + Math.min(arg, 10)), t, 0.06);
      fx.pluck(fx.ladder(16 + Math.min(arg, 10)), t + e * 0.5, 0.05);
      break;
    case 'win_glow':
      fx.tone(fx.ladder(10), t, e * 3, 'sine', 0.03, e * 1.2);
      fx.tone(fx.ladder(12), t, e * 3, 'sine', 0.025, e * 1.2);
      break;
    case 'tier1':
    case 'tier2':
    case 'tier3':
    case 'tier4':
      fx.fanfare(Number(id.slice(4)) as 1 | 2 | 3 | 4, t);
      break;
    case 'fs_trigger':
      // A deep conch call, then a wave of bells
      fx.tone(110, t, 2.4, 'sawtooth', 0.04, 0.3, 112);
      fx.tone(164.81, t + 0.2, 2.2, 'sine', 0.05, 0.25);
      fx.whoosh(t, 2, 200, 1600, 0.06);
      for (let i = 0; i < 7; i++) fx.bell(fx.ladder(12 + i), t + 0.4 + i * e * 0.5, 1.2, 0.04);
      fx.duck('feature');
      break;
    case 'fs_end':
      for (let i = 0; i < 6; i++) fx.mallet(fx.ladder(18 - i), t + i * e * 0.5, 0.05);
      fx.whoosh(t + 3 * e, 1.4, 1600, 200, 0.05);
      break;
  }
});
