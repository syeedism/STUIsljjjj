// Emberforge Coins audio: a foundry march at 108 BPM in D harmonic minor, composed in code on the shared slot engine.
// Stems: low choir pad, pulsing bass, taiko drums with rim clacks, hammered dulcimer figure, horn lead, bell arpeggio.

import { SlotScore, type ScoreConfig } from '../_kit/score.ts';

export const SCORE: ScoreConfig = {
  bpm: 108,
  key: 'D harmonic minor',
  rootHz: 146.83, // D3
  scale: [0, 2, 3, 5, 7, 8, 11],
  // Dm - Bb - Gm - A, one chord per bar
  progression: [
    [0, 3, 7],
    [10, 14, 17],
    [5, 8, 12],
    [7, 11, 14],
  ],
  beatsPerBar: 4,
  voicing: { pad: 'choir', bass: 'pulse', drums: 'taiko', pluck: 'dulcimer', lead: 'horn', arp: 'bell' },
  mix: {
    idle: { pad: 0.8, bass: 0.6, drums: 0.5, pluck: 0.7, lead: 0.7, arp: 0 },
    spin: { pad: 1, bass: 1, drums: 0.9, pluck: 1, lead: 0.5, arp: 0.3 },
    feature: { pad: 1, bass: 1, drums: 1, pluck: 0.8, lead: 0.4, arp: 1 },
    bonus: { pad: 1, bass: 1, drums: 1, pluck: 1, lead: 1, arp: 1 },
  },
  melody: [
    [
      [7, 0, 3], [8, 3, 1], [9, 4, 4],
      [10, 8, 2], [9, 10, 2], [8, 12, 2], [7, 14, 2],
      [6, 16, 3], [7, 19, 1], [8, 20, 4],
      [7, 24, 8],
    ],
    [
      [11, 0, 2], [10, 2, 2], [9, 4, 4],
      [10, 8, 2], [11, 10, 2], [12, 12, 4],
      [11, 16, 2], [10, 18, 2], [9, 20, 2], [8, 22, 2],
      [6, 24, 4], [7, 28, 4],
    ],
  ],
  figure: [[0, 0], [2, 1], [3, 2], [2, 3], [1, 4], [2, 5], [3, 6], [2, 7]],
  bassLine: [[0, 0, 1, -1], [0, 1, 1, -1], [0, 2, 1, -1], [0, 3, 1, -1], [0, 4, 1, -1], [2, 5, 1, -1], [0, 6, 1, -1], [1, 7, 1, -1]],
  drums: { kick: [0, 3, 4, 6], snare: [2, 6], hat: [1, 3, 5, 7] },
  arpEvery: 2,
  swing: 0,
  headroom: { pad: 0.15, bass: 0.13, drums: 0.13, pluck: 0.055, lead: 0.05, arp: 0.03, reelStop: 0.16, winVoice: 0.07, maxWinVoices: 8, masterGain: 0.8 },
  ducking: {
    win: { depth: 0.45, attackMs: 30, holdMs: 350, releaseMs: 600 },
    bigwin: { depth: 0.25, attackMs: 40, holdMs: 1400, releaseMs: 900 },
    feature: { depth: 0.3, attackMs: 30, holdMs: 1000, releaseMs: 700 },
  },
};

export const CUES = [
  'spin_start',
  'reel_stop',
  'coin_land',
  'anvil_land',
  'row_open',
  'crucible_land',
  'crucible_collect',
  'respin_tick',
  'respin_reset',
  'way_win',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'bonus_trigger',
  'coin_count',
  'full_forge',
  'bonus_end',
] as const;
export type CueId = (typeof CUES)[number];

export const emberforgeAudio = new SlotScore<CueId>(SCORE, CUES, (fx, id, arg) => {
  const t = fx.now;
  const e = fx.e;
  switch (id) {
    case 'spin_start':
      // A pump of the bellows and a rush of fire
      fx.whoosh(t, e * 2, 200, 1400, 0.06);
      fx.noise(t + e, 0.03, 0.4, 900, 'lowpass');
      break;
    case 'reel_stop':
      fx.reelStop(arg, t, 'stone');
      break;
    case 'coin_land':
      // Hot metal clink with a hiss
      fx.clink(t, 7 + (arg % 7), 0.045);
      fx.noise(t + 0.02, 0.025, 0.25, 5000, 'highpass');
      break;
    case 'anvil_land':
      // Hammer on anvil: a ringing strike, twice
      fx.clink(t, 14, 0.07);
      fx.thud(t, 90, 0.08);
      fx.clink(t + e, 16, 0.05);
      break;
    case 'row_open':
      // A heavy grate grinds open
      fx.whoosh(t, e * 3, 120, 600, 0.06);
      fx.thud(t + e * 2.5, 60, 0.1);
      fx.swell(t, [7, 9, 11], e * 4, 0.035);
      break;
    case 'crucible_land':
      fx.thud(t, 70, 0.08);
      fx.noise(t, 0.04, 0.6, 500, 'lowpass');
      break;
    case 'crucible_collect':
      // Molten metal pours in: a long rising glide
      fx.tone(fx.ladder(0), t, e * 4, 'sawtooth', 0.03, e, fx.ladder(14));
      fx.whoosh(t, e * 4, 300, 3000, 0.05);
      fx.sparkle(t + e * 3, 6, 14, 0.025);
      fx.duck('win');
      break;
    case 'respin_tick':
      fx.noise(t, 0.05, 0.05, 2600, 'bandpass');
      break;
    case 'respin_reset':
      fx.pluck(fx.ladder(14), t, 0.06);
      fx.pluck(fx.ladder(16), t + e * 0.5, 0.05);
      break;
    case 'way_win':
      fx.tone(fx.ladder(9), t, e * 3, 'sine', 0.03, e);
      fx.tone(fx.ladder(11), t, e * 3, 'sine', 0.025, e);
      break;
    case 'tier1':
    case 'tier2':
    case 'tier3':
    case 'tier4':
      fx.fanfare(Number(id.slice(4)) as 1 | 2 | 3 | 4, t);
      break;
    case 'bonus_trigger':
      // Three hammer blows, then the forge roars
      for (let i = 0; i < 3; i++) {
        fx.clink(t + i * e, 12 + i, 0.06);
        fx.thud(t + i * e, 80, 0.09);
      }
      fx.whoosh(t + e * 3, 2, 150, 2500, 0.07);
      fx.gong(t + e * 3, 73.4, 0.06, 3);
      fx.duck('feature');
      break;
    case 'coin_count':
      fx.clink(t, 7 + (arg % 14), 0.04);
      break;
    case 'full_forge':
      for (let i = 0; i < 10; i++) fx.clink(t + i * e * 0.4, 7 + i, 0.05);
      fx.gong(t, 73.4, 0.08, 4);
      fx.duck('bigwin');
      break;
    case 'bonus_end':
      for (let i = 0; i < 5; i++) fx.mallet(fx.ladder(14 - i), t + i * e * 0.5, 0.05);
      fx.whoosh(t + e * 2, 1.5, 1500, 150, 0.05);
      break;
  }
});
