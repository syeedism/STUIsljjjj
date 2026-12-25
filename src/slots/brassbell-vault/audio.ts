// Brassbell Vault audio: a clockwork swing at 96 BPM in G major, composed in code on the shared slot engine.
// Stems: harmonium pad, tuba bass, brushed drums with a tick-tock hat, music box figure, clarinet lead, glockenspiel arpeggio.

import { SlotScore, type ScoreConfig } from '../_kit/score.ts';

export const SCORE: ScoreConfig = {
  bpm: 96,
  key: 'G major',
  rootHz: 196.0, // G3
  scale: [0, 2, 4, 5, 7, 9, 11],
  // G - Em - C - D, one chord per bar
  progression: [
    [0, 4, 7],
    [9, 12, 16],
    [5, 9, 12],
    [7, 11, 14],
  ],
  beatsPerBar: 4,
  voicing: { pad: 'organ', bass: 'tuba', drums: 'brush', pluck: 'musicbox', lead: 'clarinet', arp: 'glock' },
  mix: {
    idle: { pad: 0.6, bass: 0.7, drums: 0.5, pluck: 0.8, lead: 0.8, arp: 0 },
    spin: { pad: 0.8, bass: 1, drums: 0.9, pluck: 1, lead: 0.6, arp: 0.3 },
    feature: { pad: 0.9, bass: 1, drums: 1, pluck: 1, lead: 0.4, arp: 1 },
    bonus: { pad: 1, bass: 1, drums: 1, pluck: 1, lead: 1, arp: 1 },
  },
  melody: [
    [
      [7, 0, 2], [9, 2, 1], [11, 3, 1], [12, 4, 4],
      [11, 8, 2], [9, 10, 2], [8, 12, 2], [9, 14, 2],
      [7, 16, 3], [6, 19, 1], [7, 20, 2], [9, 22, 2],
      [11, 24, 4], [9, 28, 4],
    ],
    [
      [12, 0, 3], [11, 3, 1], [9, 4, 2], [11, 6, 2],
      [12, 8, 2], [14, 10, 2], [12, 12, 4],
      [11, 16, 2], [9, 18, 2], [8, 20, 2], [6, 22, 2],
      [7, 24, 8],
    ],
  ],
  figure: [[0, 0], [2, 2], [3, 3], [1, 4], [2, 6], [3, 7]],
  bassLine: [[0, 0, 2, -1], [2, 2, 2, -1], [0, 4, 2, -1], [2, 6, 2, -1]],
  drums: { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] },
  arpEvery: 1,
  swing: 0.3,
  headroom: { pad: 0.14, bass: 0.14, drums: 0.12, pluck: 0.06, lead: 0.05, arp: 0.03, reelStop: 0.16, winVoice: 0.07, maxWinVoices: 8, masterGain: 0.8 },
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
  'jackpot_land',
  'bell_land',
  'respin_tick',
  'respin_reset',
  'line_win',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'bonus_trigger',
  'coin_count',
  'grand',
  'bonus_end',
] as const;
export type CueId = (typeof CUES)[number];

export const brassbellAudio = new SlotScore<CueId>(SCORE, CUES, (fx, id, arg) => {
  const t = fx.now;
  const e = fx.e;
  switch (id) {
    case 'spin_start':
      // A ratchet winding up and a puff of steam
      for (let i = 0; i < 6; i++) fx.noise(t + i * 0.035, 0.035, 0.02, 2600 + i * 200, 'bandpass');
      fx.whoosh(t + 0.1, e * 2, 2000, 600, 0.035);
      break;
    case 'reel_stop':
      fx.reelStop(arg, t, 'metal');
      break;
    case 'coin_land':
      fx.clink(t, 7 + arg, 0.05);
      fx.clink(t + 0.05, 9 + arg, 0.03);
      break;
    case 'jackpot_land':
      fx.clink(t, 12, 0.05);
      fx.bell(fx.ladder(14), t + 0.05, 1.8, 0.06);
      fx.bell(fx.ladder(16), t + e * 0.5, 1.6, 0.05);
      break;
    case 'bell_land':
      // The brass bell rings twice: every coin doubles
      fx.bell(fx.ladder(7), t, 2.4, 0.08);
      fx.bell(fx.ladder(7), t + e * 2, 2.4, 0.07);
      fx.sparkle(t + e, 6, 14, 0.025);
      fx.duck('win');
      break;
    case 'respin_tick':
      // Clock tick-tock as a respin spins
      fx.noise(t, 0.05, 0.02, 3500, 'bandpass');
      fx.noise(t + e, 0.04, 0.02, 2600, 'bandpass');
      break;
    case 'respin_reset':
      fx.pluck(fx.ladder(14), t, 0.06);
      fx.pluck(fx.ladder(16), t + e * 0.5, 0.05);
      break;
    case 'line_win':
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
      // The vault door: heavy bolts slide back, then the bell tower chimes
      for (let i = 0; i < 3; i++) fx.thud(t + i * e * 0.6, 70 - i * 6, 0.1);
      fx.gong(t + e * 2, 98, 0.06, 3);
      for (let i = 0; i < 6; i++) fx.bell(fx.ladder(7 + [0, 2, 4, 7, 9, 11][i]), t + e * 2.5 + i * e * 0.5, 1.4, 0.045);
      fx.duck('feature');
      break;
    case 'coin_count':
      // One clink per coin as the bonus is counted, climbing the scale
      fx.clink(t, 7 + (arg % 14), 0.04);
      break;
    case 'grand':
      for (let i = 0; i < 10; i++) fx.bell(fx.ladder(7 + i), t + i * e * 0.4, 1.8, 0.05);
      fx.gong(t, 98, 0.07, 4);
      fx.duck('bigwin');
      break;
    case 'bonus_end':
      for (let i = 0; i < 5; i++) fx.mallet(fx.ladder(14 - i), t + i * e * 0.5, 0.05);
      break;
  }
});
