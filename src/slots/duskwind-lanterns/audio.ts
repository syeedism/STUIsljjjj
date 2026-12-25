// Duskwind Lanterns audio, composed in code with Web Audio. No files to download.
// Background score: six instrumental stems on one 104 BPM clock in D major pentatonic
// (string pad, warm bass, soft drums, koto-style pluck, bamboo flute lead, glass arpeggio).
// Sound effects land on the same grid. Music and effects go through their own buses, then one compressor,
// so stacked sounds do not clip. Players can switch the music off and keep the sound effects.

import { BEAT_MS, EIGHTH_MS, MUSIC } from './theme.ts';

export type StemId = 'pad' | 'bass' | 'drums' | 'pluck' | 'flute' | 'arp';
export type MusicState = 'idle' | 'spin' | 'respin' | 'free';

export const STEMS: readonly StemId[] = ['pad', 'bass', 'drums', 'pluck', 'flute', 'arp'];

/** Stem levels for each game state (0 to 1). Changes glide over one beat. */
export const STEM_MIX: Record<MusicState, Record<StemId, number>> = {
  idle: { pad: 0.8, bass: 0.6, drums: 0.35, pluck: 0.7, flute: 0.8, arp: 0 },
  spin: { pad: 1, bass: 1, drums: 0.9, pluck: 1, flute: 0.6, arp: 0.3 },
  respin: { pad: 1, bass: 1, drums: 1, pluck: 1, flute: 0.5, arp: 1 },
  free: { pad: 1, bass: 1, drums: 1, pluck: 1, flute: 1, arp: 1 },
};

/** Ducking: the music bus drops while these cues play, then recovers */
export const DUCKING = {
  win: { depth: 0.45, attackMs: 30, holdMs: 350, releaseMs: 600 },
  bigwin: { depth: 0.25, attackMs: 40, holdMs: 1400, releaseMs: 900 },
  fs_trigger: { depth: 0.3, attackMs: 30, holdMs: 900, releaseMs: 700 },
} as const;

/**
 * Peak gain each voice may reach before the compressor. The loudest moment (all stems ducked under a tier4
 * fanfare plus a reel stop) stays under 1.0 at the bus input, and the compressor holds the rest.
 */
export const HEADROOM = {
  pad: 0.03 * 6, // three chord notes, two detuned voices each
  bass: 0.13,
  drums: 0.12,
  pluck: 0.06,
  flute: 0.05,
  arp: 0.035,
  reelStop: 0.16,
  winVoice: 0.07,
  maxWinVoices: 8,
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
  'win_glow',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'fs_trigger',
  'fs_end',
] as const;
export type CueId = (typeof CUES)[number];

/**
 * Melody, as [scale step on the ladder above D3, start eighth, length in eighths], one phrase per 4 bars.
 * Two phrases alternate; the pluck plays an answering figure on every bar.
 */
export const FLUTE_PHRASES: readonly (readonly (readonly [number, number, number])[])[] = [
  [
    [12, 0, 3], [11, 3, 1], [12, 4, 4],
    [14, 8, 2], [13, 10, 2], [12, 12, 4],
    [10, 16, 3], [11, 19, 1], [12, 20, 2], [14, 22, 2],
    [15, 24, 6], [14, 30, 2],
  ],
  [
    [15, 0, 2], [14, 2, 2], [12, 4, 4],
    [11, 8, 3], [12, 11, 1], [10, 12, 4],
    [9, 16, 2], [10, 18, 2], [12, 20, 4],
    [11, 24, 3], [10, 27, 1], [10, 28, 4],
  ],
];
/** Pluck figure per bar: [chord tone index (3 = octave), eighth] */
export const PLUCK_FIGURE: readonly (readonly [number, number])[] = [
  [0, 0], [2, 1], [3, 3], [1, 4], [2, 6], [3, 7],
];

const hz = (semitones: number, octave = 0) => MUSIC.rootHz * 2 ** ((semitones + 12 * octave) / 12);
/** The nth note of the pentatonic ladder above D3 */
const ladder = (n: number) => hz(MUSIC.scale[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5));

let sessionMusicOn = true;

class DuskwindAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private musicSwitch!: GainNode;
  private sfxBus!: GainNode;
  private stems = {} as Record<StemId, GainNode>;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startTime = 0;
  private nextEighth = 0;
  private state: MusicState = 'idle';
  private muted = false;
  private listeners = new Set<(on: boolean) => void>();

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
      // musicBus carries ducking, musicSwitch carries the player's music on/off
      this.musicBus = ctx.createGain();
      this.musicSwitch = ctx.createGain();
      this.musicSwitch.gain.value = sessionMusicOn ? 1 : 0;
      this.musicBus.connect(this.musicSwitch).connect(comp);
      this.sfxBus = ctx.createGain();
      this.sfxBus.connect(comp);
      for (const id of STEMS) {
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

  /** The player's background music switch. Sound effects keep playing either way. */
  get musicOn() {
    return sessionMusicOn;
  }

  setMusicOn(on: boolean) {
    sessionMusicOn = on;
    if (this.ctx) this.musicSwitch.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.12);
    if (on && !this.muted) this.start();
    this.listeners.forEach((fn) => fn(on));
  }

  onMusicChange(fn: (on: boolean) => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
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
    for (const id of STEMS) {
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
      // The clock keeps time with the music off, so spins stay on the grid; only the notes are skipped
      if (sessionMusicOn) this.scheduleEighth(this.nextEighth, this.startTime + this.nextEighth * e);
      this.nextEighth++;
    }
  }

  private scheduleEighth(n: number, t: number) {
    const e = EIGHTH_MS / 1000;
    const perBar = MUSIC.beatsPerBar * 2;
    const barCount = Math.floor(n / perBar);
    const bar = barCount % MUSIC.progression.length;
    const pos = n % perBar;
    const chord = MUSIC.progression[bar];
    const tones = [...chord, chord[0] + 12];

    // Strings: each chord tone as two slightly detuned saws through a soft lowpass
    if (pos === 0) {
      for (const st of chord) {
        for (const detune of [-6, 6]) this.string(this.stems.pad, hz(st), t, e * perBar, HEADROOM.pad / 6, detune);
      }
    }
    // Bass: root on beats 1 and 3, a passing fifth at the end of every other bar
    if (pos === 0 || pos === 4) this.bass(hz(chord[0], -1), t, e * 1.8, HEADROOM.bass);
    if (pos === 7 && bar % 2 === 1) this.bass(hz(chord[2], -1), t, e * 0.9, HEADROOM.bass * 0.7);
    // Drums: soft kick on 1 and 3, brushed snare on 2 and 4, shaker on every eighth
    if (pos === 0 || pos === 4) this.kick(this.stems.drums, t, HEADROOM.drums);
    if (pos === 2 || pos === 6) this.noiseHit(this.stems.drums, t, HEADROOM.drums * 0.35, 0.12, 1800, 'bandpass');
    this.noiseHit(this.stems.drums, t, pos % 2 ? HEADROOM.drums * 0.18 : HEADROOM.drums * 0.1, 0.035, 8000, 'highpass');
    // Koto-style pluck answering figure
    for (const [tone, at] of PLUCK_FIGURE) {
      if (at === pos) this.pluck(this.stems.pluck, hz(tones[tone], 1), t, HEADROOM.pluck);
    }
    // Bamboo flute: one phrase across four bars, two phrases alternating
    const phrase = FLUTE_PHRASES[Math.floor(barCount / 4) % FLUTE_PHRASES.length];
    const inPhrase = (barCount % 4) * perBar + pos;
    for (const [step, at, len] of phrase) {
      if (at === inPhrase) this.flute(ladder(step), t, e * len, HEADROOM.flute);
    }
    // Glass arpeggio on eighths, an octave up in the second half of the bar
    const arpNote = chord[[0, 1, 2, 1][pos % 4]] + (pos >= 4 ? 12 : 0);
    this.bell(this.stems.arp, hz(arpNote, 2), t, e * 1.2, HEADROOM.arp);
  }

  // ---------- instruments ----------

  private env(g: GainNode, t: number, peak: number, attack: number, dur: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  private tone(dest: AudioNode, freq: number, t: number, dur: number, type: OscillatorType, peak: number, attack: number, endFreq?: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
    this.env(g, t, peak, attack, dur);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private string(dest: AudioNode, freq: number, t: number, dur: number, peak: number, detune: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.detune.value = detune;
    f.type = 'lowpass';
    f.frequency.value = 900;
    f.Q.value = 0.4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(peak * 0.8, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.05);
    osc.connect(f).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + dur * 1.1);
  }

  private bass(freq: number, t: number, dur: number, peak: number) {
    this.tone(this.stems.bass, freq, t, dur, 'sine', peak, 0.01);
    this.tone(this.stems.bass, freq * 2, t, dur * 0.5, 'triangle', peak * 0.25, 0.005);
  }

  private kick(dest: AudioNode, t: number, peak: number) {
    this.tone(dest, 110, t, 0.22, 'sine', peak, 0.003, 42);
  }

  private pluck(dest: AudioNode, freq: number, t: number, peak: number) {
    // Bright attack that darkens fast, like a plucked silk string
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq * 8, t);
    f.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 0.25);
    this.env(g, t, peak, 0.003, 0.7);
    osc.connect(f).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.75);
    this.tone(dest, freq * 2.01, t, 0.18, 'sine', peak * 0.3, 0.002);
  }

  private flute(freq: number, t: number, dur: number, peak: number) {
    // Soft sine with a slow vibrato and a breath of noise at the start
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    lfo.frequency.value = 5;
    lfoGain.gain.setValueAtTime(0, t);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.012, t + Math.min(dur, 0.6));
    lfo.connect(lfoGain).connect(osc.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.08);
    g.gain.setValueAtTime(peak, t + Math.max(0.09, dur - 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    osc.connect(g).connect(this.stems.flute);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.2);
    lfo.stop(t + dur + 0.2);
    this.noiseHit(this.stems.flute, t, peak * 0.25, 0.09, freq * 2, 'bandpass');
  }

  private bell(dest: AudioNode, freq: number, t: number, dur: number, peak: number) {
    for (const [ratio, p] of [[1, 1], [2.76, 0.35], [5.4, 0.12]] as const) {
      this.tone(dest, freq * ratio, t, dur / ratio ** 0.3, 'sine', peak * p, 0.002);
    }
  }

  private noiseHit(dest: AudioNode, t: number, peak: number, dur: number, freq: number, type: BiquadFilterType) {
    const ctx = this.ctx!;
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (type === 'bandpass') f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, (t * 7.31) % 0.5);
    src.stop(t + dur + 0.02);
  }

  private whoosh(t: number, dur: number, from: number, to: number, peak: number) {
    const ctx = this.ctx!;
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  /** A marimba-like mallet note: warm fundamental, a bright overtone that dies fast */
  private mallet(freq: number, t: number, peak: number, dur = 0.9) {
    this.tone(this.sfxBus, freq, t, dur, 'sine', peak, 0.002);
    this.tone(this.sfxBus, freq * 4, t, 0.12, 'sine', peak * 0.35, 0.001);
    this.tone(this.sfxBus, freq * 10, t, 0.04, 'sine', peak * 0.12, 0.001);
  }

  private sparkle(t: number, count: number, start: number, peak: number) {
    const e = EIGHTH_MS / 1000;
    for (let i = 0; i < count; i++) this.bell(this.sfxBus, ladder(start + ((i * 3) % 7)) * 2, t + i * e * 0.25, 0.5, peak);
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
        // A rising paper rustle and a soft wind gust
        this.whoosh(t, e * 2.5, 250, 3200, 0.05);
        this.noiseHit(sfx, t, 0.03, 0.15, 5000, 'highpass');
        break;
      case 'reel_stop': {
        // Layered wooden reel stop: low drum thud, hollow wood knock pitched up the scale, a felt click
        const f = ladder(arg + 2);
        this.tone(sfx, 90, t, 0.16, 'sine', HEADROOM.reelStop * 0.8, 0.002, 45);
        this.tone(sfx, f, t, 0.12, 'triangle', HEADROOM.reelStop * 0.45, 0.001, f * 0.94);
        this.tone(sfx, f * 2.4, t, 0.05, 'sine', HEADROOM.reelStop * 0.2, 0.001);
        this.noiseHit(sfx, t, 0.04, 0.03, 3200, 'bandpass');
        break;
      }
      case 'lantern_land':
        // Warm glass bell with a breath of flame
        this.bell(sfx, ladder(12 + arg), t, 1.4, 0.07);
        this.noiseHit(sfx, t + 0.02, 0.025, 0.4, 1200, 'bandpass');
        break;
      case 'lantern_rise':
        this.whoosh(t, e * 2, 300, 2000, 0.05);
        this.tone(sfx, ladder(10), t, e * 2, 'sine', 0.035, 0.08, ladder(12));
        this.tone(sfx, ladder(12), t + e, e * 1.5, 'sine', 0.025, 0.06, ladder(14));
        break;
      case 'lantern_float':
        this.sparkle(t, 6, 14, 0.03);
        break;
      case 'chime_land':
        this.bell(sfx, ladder(15 + arg), t, 1.8, 0.065);
        this.bell(sfx, ladder(17 + arg), t + 0.04, 1.4, 0.03);
        break;
      case 'win_glow':
        // A soft swell under the glow on winning cells
        this.tone(sfx, ladder(10), t, e * 3, 'sine', 0.03, e * 1.2);
        this.tone(sfx, ladder(12), t, e * 3, 'sine', 0.025, e * 1.2);
        break;
      case 'tier1':
      case 'tier2':
      case 'tier3':
      case 'tier4': {
        const tier = Number(id.slice(4));
        // Each tier starts higher and plays more mallet notes; the peak per voice stays fixed so stacks stay clean
        const start = 5 + (tier - 1) * 2;
        const notes = [3, 5, 7, 10][tier - 1];
        const step = e * 0.5;
        for (let i = 0; i < notes; i++) this.mallet(ladder(start + i), t + i * step, HEADROOM.winVoice);
        if (tier >= 2) this.sparkle(t + notes * step, tier * 2, start + notes, 0.025);
        if (tier >= 3) {
          const end = t + notes * step;
          for (const n of [0, 2, 4]) this.string(sfx, ladder(start + notes + n) / 2, end, e * 8, HEADROOM.winVoice * 0.5, 0);
          this.kick(sfx, end, 0.1);
        }
        this.duck(tier === 4 ? 'bigwin' : 'win');
        break;
      }
      case 'fs_trigger':
        // Temple gong and a run of chimes
        this.tone(sfx, 98, t, 3, 'sine', 0.09, 0.01, 92);
        this.tone(sfx, 98 * 2.3, t, 2, 'sine', 0.035, 0.01);
        this.noiseHit(sfx, t, 0.04, 0.6, 600, 'bandpass');
        for (let i = 0; i < 6; i++) this.bell(sfx, ladder(10 + [0, 2, 3, 4, 5, 7][i]), t + 0.2 + i * e * 0.5, 1.4, 0.045);
        this.duck('fs_trigger');
        break;
      case 'fs_end':
        for (let i = 0; i < 6; i++) this.mallet(ladder(15 - i), t + i * e * 0.5, 0.05);
        this.tone(sfx, 98, t + 3 * e, 2, 'sine', 0.06, 0.01, 94);
        break;
    }
  }

  get musicState() {
    return this.state;
  }
}

export const duskwindAudio = new DuskwindAudio();
