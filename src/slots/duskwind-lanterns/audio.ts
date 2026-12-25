// Duskwind Lanterns audio, composed in code with Web Audio. No files to download.
// Four music stems run on one 104 BPM clock in D major pentatonic. Sound effects land on the same grid.
// Music and effects go through their own buses, then one compressor, so stacked sounds do not clip.

import { BEAT_MS, EIGHTH_MS, MUSIC, type WinTierId } from './theme.ts';

export type StemId = 'pad' | 'bass' | 'pulse' | 'arp';
export type MusicState = 'idle' | 'spin' | 'respin' | 'free';

/** Stem levels for each game state (0 to 1). Changes glide over one beat. */
export const STEM_MIX: Record<MusicState, Record<StemId, number>> = {
  idle: { pad: 0.7, bass: 0.35, pulse: 0, arp: 0 },
  spin: { pad: 1, bass: 1, pulse: 0.8, arp: 0 },
  respin: { pad: 1, bass: 1, pulse: 1, arp: 0.8 },
  free: { pad: 1, bass: 1, pulse: 1, arp: 1 },
};

/** Ducking: the music bus drops while these cues play, then recovers */
export const DUCKING = {
  win: { depth: 0.45, attackMs: 30, holdMs: 350, releaseMs: 600 },
  bigwin: { depth: 0.25, attackMs: 40, holdMs: 1400, releaseMs: 900 },
  fs_trigger: { depth: 0.3, attackMs: 30, holdMs: 900, releaseMs: 700 },
} as const;

/**
 * Peak gain each voice may reach before the compressor. The loudest moment (all stems plus a tier4 fanfare)
 * stays under 1.0 at the bus input, and the compressor holds the rest.
 */
export const HEADROOM = {
  pad: 0.05 * 3,
  bass: 0.14,
  pulse: 0.05,
  arp: 0.05,
  reelStop: 0.16,
  winVoice: 0.08,
  maxWinVoices: 7,
  masterGain: 0.8,
  compressor: { threshold: -10, knee: 6, ratio: 8, attack: 0.003, release: 0.15 },
} as const;

export const CUES = [
  'spin_start',
  'reel_stop',
  'lantern_land',
  'lantern_rise',
  'lantern_float',
  'chime_land',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'fs_trigger',
  'fs_end',
] as const;
export type CueId = (typeof CUES)[number];

const hz = (semitones: number, octave = 0) => MUSIC.rootHz * 2 ** ((semitones + 12 * octave) / 12);
/** The nth note of the pentatonic ladder above D3 */
const ladder = (n: number) => hz(MUSIC.scale[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5));

class DuskwindAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private stems = {} as Record<StemId, GainNode>;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startTime = 0;
  private nextEighth = 0;
  private state: MusicState = 'idle';
  private muted = false;

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const comp = ctx.createDynamicsCompressor();
      const c = HEADROOM.compressor;
      comp.threshold.value = c.threshold;
      comp.knee.value = c.knee;
      comp.ratio.value = c.ratio;
      comp.attack.value = c.attack;
      comp.release.value = c.release;
      this.master = ctx.createGain();
      this.master.gain.value = HEADROOM.masterGain;
      comp.connect(this.master).connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.sfxBus = ctx.createGain();
      this.musicBus.connect(comp);
      this.sfxBus.connect(comp);
      for (const id of ['pad', 'bass', 'pulse', 'arp'] as StemId[]) {
        const g = ctx.createGain();
        g.gain.value = STEM_MIX.idle[id];
        g.connect(this.musicBus);
        this.stems[id] = g;
      }
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let seed = 1;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 2147483647) * 2 - 1;
      }
      this.noise = buf;
      this.ctx = ctx;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : HEADROOM.masterGain, this.ctx.currentTime, 0.05);
  }

  /** Start the music clock. Safe to call more than once. */
  start() {
    const ctx = this.ensure();
    if (!ctx || this.timer) return;
    this.startTime = ctx.currentTime + 0.05;
    this.nextEighth = 0;
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setState(state: MusicState) {
    this.state = state;
    const ctx = this.ctx;
    if (!ctx) return;
    for (const id of Object.keys(this.stems) as StemId[]) {
      this.stems[id].gain.setTargetAtTime(STEM_MIX[state][id], ctx.currentTime, BEAT_MS / 1000 / 3);
    }
  }

  /** Milliseconds until the next eighth note, so the Board can start a spin on the grid */
  msToNextEighth(): number {
    const ctx = this.ctx;
    if (!ctx || !this.timer) return 0;
    const e = EIGHTH_MS / 1000;
    const since = ctx.currentTime - this.startTime;
    const next = Math.ceil(since / e) * e;
    return Math.max(0, (next - since) * 1000);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    const e = EIGHTH_MS / 1000;
    while (this.startTime + this.nextEighth * e < ctx.currentTime + 0.12) {
      this.scheduleEighth(this.nextEighth, this.startTime + this.nextEighth * e);
      this.nextEighth++;
    }
  }

  private scheduleEighth(n: number, t: number) {
    const e = EIGHTH_MS / 1000;
    const eighthsPerBar = MUSIC.beatsPerBar * 2;
    const bar = Math.floor(n / eighthsPerBar) % MUSIC.progression.length;
    const pos = n % eighthsPerBar;
    const chord = MUSIC.progression[bar];
    if (pos === 0) {
      for (const st of chord) this.voice(this.stems.pad, hz(st), t, e * eighthsPerBar, 'triangle', HEADROOM.pad / 3, 0.35);
    }
    if (pos === 0 || pos === 4) this.voice(this.stems.bass, hz(chord[0], -1), t, e * 1.8, 'sine', HEADROOM.bass, 0.01);
    if (pos === 6 && bar % 2 === 1) this.voice(this.stems.bass, hz(chord[2], -1), t, e * 0.9, 'sine', HEADROOM.bass * 0.7, 0.01);
    this.hat(this.stems.pulse, t, pos % 2 ? HEADROOM.pulse : HEADROOM.pulse * 0.5);
    const arpNote = chord[[0, 1, 2, 1][pos % 4]] + (pos >= 4 ? 12 : 0);
    this.voice(this.stems.arp, hz(arpNote, 1), t, e * 0.8, 'triangle', HEADROOM.arp, 0.005);
  }

  private voice(dest: AudioNode, freq: number, t: number, dur: number, type: OscillatorType, peak: number, attack: number, endFreq?: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private hat(dest: AudioNode, t: number, peak: number, dur = 0.04, freq = 7000) {
    const ctx = this.ctx!;
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private whoosh(t: number, dur: number, from: number, to: number, peak: number) {
    const ctx = this.ctx!;
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private duck(kind: keyof typeof DUCKING) {
    const ctx = this.ctx!;
    const d = DUCKING[kind];
    const g = this.musicBus.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(d.depth, t + d.attackMs / 1000);
    g.setValueAtTime(d.depth, t + (d.attackMs + d.holdMs) / 1000);
    g.linearRampToValueAtTime(1, t + (d.attackMs + d.holdMs + d.releaseMs) / 1000);
  }

  /** Play a cue now. reel_stop takes the reel index, lantern_land and chime_land take a count. */
  cue(id: CueId, arg = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const e = EIGHTH_MS / 1000;
    const sfx = this.sfxBus;
    switch (id) {
      case 'spin_start':
        this.whoosh(t, e * 2, 300, 2400, 0.06);
        break;
      case 'reel_stop': {
        // A low wooden thump pitched up the scale reel by reel, plus a short click
        const f = ladder(arg) / 2;
        this.voice(sfx, f * 1.6, t, 0.09, 'sine', HEADROOM.reelStop, 0.002, f * 0.6);
        this.hat(sfx, t, 0.05, 0.025, 2500);
        break;
      }
      case 'lantern_land':
        this.voice(sfx, ladder(12 + arg), t, 0.5, 'sine', 0.07, 0.003);
        this.voice(sfx, ladder(14 + arg) * 2, t + 0.02, 0.35, 'sine', 0.03, 0.003);
        break;
      case 'lantern_rise':
        this.whoosh(t, e * 2, 400, 1800, 0.05);
        this.voice(sfx, ladder(10), t, e * 2, 'triangle', 0.03, 0.05, ladder(12));
        break;
      case 'lantern_float':
        for (let i = 0; i < 4; i++) this.voice(sfx, ladder(13 + i * 2), t + i * e * 0.5, e, 'sine', 0.04, 0.003);
        break;
      case 'chime_land':
        for (const [ratio, peak] of [[1, 0.06], [2.76, 0.03], [5.4, 0.015]] as const) {
          this.voice(sfx, ladder(15 + arg) * ratio, t, 1.1, 'sine', peak, 0.002);
        }
        break;
      case 'tier1':
      case 'tier2':
      case 'tier3':
      case 'tier4': {
        const tier = Number(id.slice(4));
        // Each tier starts higher and plays more notes; peak per voice stays fixed so stacking stays clean
        const start = 5 + (tier - 1) * 2;
        const notes = [3, 5, 7, 10][tier - 1];
        const step = tier === 4 ? e * 0.5 : e * 0.5;
        for (let i = 0; i < notes; i++) {
          this.voice(sfx, ladder(start + i), t + i * step, e * 1.6, 'triangle', HEADROOM.winVoice, 0.004);
        }
        if (tier >= 3) {
          const end = t + notes * step;
          for (const n of [0, 2, 4]) this.voice(sfx, ladder(start + notes + n), end, e * 6, 'triangle', HEADROOM.winVoice * 0.8, 0.02);
        }
        this.duck(tier === 4 ? 'bigwin' : 'win');
        break;
      }
      case 'fs_trigger':
        for (let i = 0; i < 4; i++) {
          for (const [ratio, peak] of [[1, 0.05], [2.76, 0.02]] as const) {
            this.voice(sfx, ladder(10 + [0, 2, 3, 4][i]) * ratio, t + i * e, 1.4, 'sine', peak, 0.002);
          }
        }
        this.duck('fs_trigger');
        break;
      case 'fs_end':
        for (let i = 0; i < 5; i++) this.voice(sfx, ladder(14 - i), t + i * e * 0.5, e * 1.5, 'triangle', 0.05, 0.004);
        break;
    }
  }

  get musicState() {
    return this.state;
  }
}

export const duskwindAudio = new DuskwindAudio();
