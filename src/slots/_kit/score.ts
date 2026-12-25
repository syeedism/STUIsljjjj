// Shared audio engine for the studio's newer slot packages, composed in code with Web Audio (no files to download).
// Each slot gives it a score: tempo, key, chord progression, an instrument for each of six stems, a melody, a drum
// pattern, a mix for each game state and its own sound effect cues. Every note and cue lands on one clock.
// Music and effects go through their own buses, then one compressor and a master gain, so stacked sounds do not clip.
// The player's music switch is shared by every slot built on this engine and lasts for the session; sound effects keep
// playing when the music is off, and the clock keeps time so spins still start on the beat.

export type StemId = 'pad' | 'bass' | 'drums' | 'pluck' | 'lead' | 'arp';
export const STEMS: readonly StemId[] = ['pad', 'bass', 'drums', 'pluck', 'lead', 'arp'];

/** idle: waiting. spin: reels turning. feature: tumbles, respins and other in-spin events. bonus: free spins or hold and win. */
export type MusicState = 'idle' | 'spin' | 'feature' | 'bonus';
export const MUSIC_STATES: readonly MusicState[] = ['idle', 'spin', 'feature', 'bonus'];

export interface Voicing {
  pad: 'strings' | 'glass' | 'organ' | 'choir' | 'synth';
  bass: 'round' | 'tuba' | 'pulse' | 'cello';
  drums: 'brush' | 'hand' | 'taiko' | 'electro' | 'frame';
  pluck: 'marimba' | 'kalimba' | 'musicbox' | 'celesta' | 'harp' | 'dulcimer';
  lead: 'flute' | 'steelpan' | 'clarinet' | 'horn' | 'synth' | 'whistle';
  arp: 'bell' | 'glass' | 'glock' | 'synth';
}

export interface DuckRule {
  depth: number;
  attackMs: number;
  holdMs: number;
  releaseMs: number;
}

export interface Headroom {
  pad: number;
  bass: number;
  drums: number;
  pluck: number;
  lead: number;
  arp: number;
  reelStop: number;
  winVoice: number;
  maxWinVoices: number;
  masterGain: number;
}

export const COMPRESSOR = { threshold: -10, knee: 6, ratio: 8, attack: 0.003, release: 0.15 } as const;

export interface ScoreConfig {
  bpm: number;
  key: string;
  rootHz: number;
  /** Scale, as semitones above the root. The melody, the effects and the win tiers all climb this ladder. */
  scale: readonly number[];
  /** One chord per bar, as semitones above the root */
  progression: readonly (readonly number[])[];
  beatsPerBar: 4;
  voicing: Voicing;
  /** Stem levels for each state (0 to 1); changes glide over a third of a beat */
  mix: Record<MusicState, Record<StemId, number>>;
  /** Lead phrases: [ladder step, start eighth, length in eighths], each phrase 4 bars long; phrases alternate */
  melody: readonly (readonly (readonly [number, number, number])[])[];
  /** Pluck figure per bar: [chord tone index (3 = octave), eighth] */
  figure: readonly (readonly [number, number])[];
  /** Bass per bar: [chord tone index, eighth, length in eighths, octave below root (-1 or -2)] */
  bassLine: readonly (readonly [number, number, number, number])[];
  /** Eighths in each bar where each drum plays */
  drums: { kick: readonly number[]; snare: readonly number[]; hat: readonly number[] };
  /** Arpeggio on every eighth (1) or every quarter (2) */
  arpEvery: 1 | 2;
  /** 0 = straight; 0.33 = a light shuffle on the off eighths */
  swing: number;
  headroom: Headroom;
  ducking: { win: DuckRule; bigwin: DuckRule; feature: DuckRule };
}

let kitMusicOn = true;
const musicListeners = new Set<(on: boolean) => void>();
const engines = new Set<SlotScore<string>>();

export function isMusicOn() {
  return kitMusicOn;
}

/** The player's background music switch, shared by every slot on this engine */
export function setMusicOn(on: boolean) {
  kitMusicOn = on;
  engines.forEach((e) => e.applyMusicSwitch());
  musicListeners.forEach((fn) => fn(on));
}

export function onMusicChange(fn: (on: boolean) => void) {
  musicListeners.add(fn);
  return () => {
    musicListeners.delete(fn);
  };
}

/** Sound tools the slots' effect cues are built from. Times are AudioContext seconds. */
export interface Fx {
  now: number;
  /** One eighth note in seconds */
  e: number;
  /** The nth note of the scale ladder above the root */
  ladder: (n: number) => number;
  tone: (freq: number, t: number, dur: number, type: OscillatorType, peak: number, attack: number, endFreq?: number) => void;
  bell: (freq: number, t: number, dur: number, peak: number) => void;
  mallet: (freq: number, t: number, peak: number, dur?: number) => void;
  noise: (t: number, peak: number, dur: number, freq: number, type: BiquadFilterType) => void;
  whoosh: (t: number, dur: number, from: number, to: number, peak: number) => void;
  sparkle: (t: number, count: number, startStep: number, peak: number) => void;
  gong: (t: number, freq: number, peak: number, dur?: number) => void;
  /** A bright metal clink, pitched on the ladder */
  clink: (t: number, step: number, peak: number) => void;
  /** A low hit: a pitched drum thump */
  thud: (t: number, freq: number, peak: number) => void;
  /** A water bubble: a short rising sine */
  bubble: (t: number, freq: number, peak: number) => void;
  /** A sustained chord of ladder steps with soft strings */
  swell: (t: number, steps: readonly number[], dur: number, peak: number) => void;
  /** The pluck stem's instrument, played as an effect */
  pluck: (freq: number, t: number, peak: number) => void;
  /** Ascending win fanfare for tiers 1 to 4: each tier starts higher on the ladder and plays more notes */
  fanfare: (tier: 1 | 2 | 3 | 4, t: number) => void;
  /** Layered reel stop pitched up the ladder from reel to reel */
  reelStop: (reel: number, t: number, body: 'wood' | 'metal' | 'glass' | 'stone') => void;
  duck: (kind: 'win' | 'bigwin' | 'feature') => void;
}

export type CuePlayer<C extends string> = (fx: Fx, id: C, arg: number) => void;

export class SlotScore<C extends string> {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private musicSwitch!: GainNode;
  private sfxBus!: GainNode;
  private stems = {} as Record<StemId, GainNode>;
  private noiseBuf: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startTime = 0;
  private nextEighth = 0;
  private state: MusicState = 'idle';
  private muted = false;
  readonly eighthMs: number;
  readonly beatMs: number;

  readonly config: ScoreConfig;
  readonly cues: readonly C[];
  private readonly player: CuePlayer<C>;

  constructor(config: ScoreConfig, cues: readonly C[], player: CuePlayer<C>) {
    this.config = config;
    this.cues = cues;
    this.player = player;
    this.beatMs = 60000 / config.bpm;
    this.eighthMs = this.beatMs / 2;
  }

  private hz(semitones: number, octave = 0) {
    return this.config.rootHz * 2 ** ((semitones + 12 * octave) / 12);
  }

  ladder(n: number) {
    const sc = this.config.scale;
    const len = sc.length;
    return this.hz(sc[((n % len) + len) % len] + 12 * Math.floor(n / len));
  }

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = COMPRESSOR.threshold;
      comp.knee.value = COMPRESSOR.knee;
      comp.ratio.value = COMPRESSOR.ratio;
      comp.attack.value = COMPRESSOR.attack;
      comp.release.value = COMPRESSOR.release;
      this.master = ctx.createGain();
      this.master.gain.value = this.config.headroom.masterGain;
      comp.connect(this.master).connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.musicSwitch = ctx.createGain();
      this.musicSwitch.gain.value = kitMusicOn ? 1 : 0;
      this.musicBus.connect(this.musicSwitch).connect(comp);
      this.sfxBus = ctx.createGain();
      this.sfxBus.connect(comp);
      for (const id of STEMS) {
        const g = ctx.createGain();
        g.gain.value = this.config.mix.idle[id];
        g.connect(this.musicBus);
        this.stems[id] = g;
      }
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let seed = 7;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 2147483647) * 2 - 1;
      }
      this.noiseBuf = buf;
      this.ctx = ctx;
      engines.add(this as SlotScore<string>);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  applyMusicSwitch() {
    if (this.ctx) this.musicSwitch.gain.setTargetAtTime(kitMusicOn ? 1 : 0, this.ctx.currentTime, 0.12);
    if (kitMusicOn && !this.muted && this.ctx) this.start();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : this.config.headroom.masterGain, this.ctx.currentTime, 0.05);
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

  /** Stop the clock and let the audio device go, when the Board leaves the page */
  dispose() {
    this.stop();
    engines.delete(this as SlotScore<string>);
    const ctx = this.ctx;
    this.ctx = null;
    ctx?.close().catch(() => {});
  }

  setState(state: MusicState) {
    this.state = state;
    const ctx = this.ctx;
    if (!ctx) return;
    for (const id of STEMS) this.stems[id].gain.setTargetAtTime(this.config.mix[state][id], ctx.currentTime, this.beatMs / 3000);
  }

  get musicState() {
    return this.state;
  }

  /** Milliseconds until the next eighth note, so a Board can start a spin on the grid */
  msToNextEighth(): number {
    const ctx = this.ctx;
    if (!ctx || !this.timer) return 0;
    const e = this.eighthMs / 1000;
    const since = ctx.currentTime - this.startTime;
    return Math.max(0, (Math.ceil(since / e) * e - since) * 1000);
  }

  /** Play a sound effect cue now */
  cue(id: C, arg = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.player(this.fx(ctx.currentTime + 0.005), id, arg);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    const e = this.eighthMs / 1000;
    while (this.startTime + this.nextEighth * e < ctx.currentTime + 0.12) {
      // The clock keeps time with the music off, so spins stay on the grid; only the notes are skipped
      if (kitMusicOn) {
        const swing = this.nextEighth % 2 ? this.config.swing * e : 0;
        this.scheduleEighth(this.nextEighth, this.startTime + this.nextEighth * e + swing);
      }
      this.nextEighth++;
    }
  }

  private scheduleEighth(n: number, t: number) {
    const cfg = this.config;
    const e = this.eighthMs / 1000;
    const perBar = cfg.beatsPerBar * 2;
    const barCount = Math.floor(n / perBar);
    const chord = cfg.progression[barCount % cfg.progression.length];
    const tones = [...chord, chord[0] + 12];
    const pos = n % perBar;
    const h = cfg.headroom;
    const v = cfg.voicing;

    if (pos === 0) this.pad(v.pad, chord, t, e * perBar, h.pad / (chord.length * 2));
    for (const [tone, at, len, oct] of cfg.bassLine) if (at === pos) this.bass(v.bass, this.hz(tones[tone], oct), t, e * len, h.bass);
    if (cfg.drums.kick.includes(pos)) this.drum(v.drums, 'kick', t, h.drums);
    if (cfg.drums.snare.includes(pos)) this.drum(v.drums, 'snare', t, h.drums);
    if (cfg.drums.hat.includes(pos)) this.drum(v.drums, 'hat', t, h.drums);
    for (const [tone, at] of cfg.figure) if (at === pos) this.pluckVoice(v.pluck, this.hz(tones[tone], 1), t, h.pluck, this.stems.pluck);
    const phrase = cfg.melody[Math.floor(barCount / 4) % cfg.melody.length];
    const inPhrase = (barCount % 4) * perBar + pos;
    for (const [step, at, len] of phrase) if (at === inPhrase) this.lead(v.lead, this.ladder(step), t, e * len, h.lead);
    if (pos % cfg.arpEvery === 0) {
      const note = chord[[0, 1, 2, 1][(pos / cfg.arpEvery) % 4]] + (pos >= 4 ? 12 : 0);
      this.arp(v.arp, this.hz(note, 2), t, e * 1.2 * cfg.arpEvery, h.arp);
    }
  }

  // ---------- building blocks ----------

  private osc(dest: AudioNode, freq: number, t: number, dur: number, type: OscillatorType, peak: number, attack: number, endFreq?: number, detune = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur));
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** A held note through a filter, with a slow attack and an optional vibrato */
  private held(
    dest: AudioNode,
    freq: number,
    t: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    attack: number,
    filter: { type: BiquadFilterType; freq: number; q?: number },
    detune = 0,
    vibrato = 0
  ) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    f.type = filter.type;
    f.frequency.value = filter.freq;
    f.Q.value = filter.q ?? 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack, dur - 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
    o.connect(f).connect(g).connect(dest);
    if (vibrato) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 5.2;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(freq * vibrato, t + Math.min(dur, 0.5));
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.25);
    }
    o.start(t);
    o.stop(t + dur + 0.25);
  }

  private noiseTo(dest: AudioNode, t: number, peak: number, dur: number, freq: number, type: BiquadFilterType, q = 1.2) {
    const ctx = this.ctx!;
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (type === 'bandpass') f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, (t * 7.31) % 0.5);
    src.stop(t + dur + 0.02);
  }

  private bellTo(dest: AudioNode, freq: number, t: number, dur: number, peak: number, partials: readonly (readonly [number, number])[] = [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
    for (const [ratio, p] of partials) this.osc(dest, freq * ratio, t, dur / ratio ** 0.3, 'sine', peak * p, 0.002);
  }

  // ---------- instruments ----------

  private pad(kind: Voicing['pad'], chord: readonly number[], t: number, dur: number, peak: number) {
    const dest = this.stems.pad;
    for (const st of chord) {
      const f = this.hz(st);
      switch (kind) {
        case 'strings':
          for (const d of [-6, 6]) this.held(dest, f, t, dur, 'sawtooth', peak, dur * 0.3, { type: 'lowpass', freq: 900, q: 0.4 }, d);
          break;
        case 'glass':
          this.held(dest, f * 2, t, dur, 'sine', peak, dur * 0.35, { type: 'lowpass', freq: 4000 });
          this.held(dest, f * 4, t, dur, 'sine', peak * 0.35, dur * 0.45, { type: 'lowpass', freq: 6000 }, 4);
          break;
        case 'organ':
          this.held(dest, f, t, dur, 'square', peak * 0.7, 0.04, { type: 'lowpass', freq: 1100 });
          this.held(dest, f * 2, t, dur, 'sine', peak * 0.6, 0.04, { type: 'lowpass', freq: 3000 });
          break;
        case 'choir':
          // A saw through two vowel formants reads as a soft "ah"
          for (const [formant, gain] of [[720, 1], [1150, 0.6]] as const) {
            this.held(dest, f, t, dur, 'sawtooth', peak * gain, dur * 0.35, { type: 'bandpass', freq: formant, q: 4 }, gain === 1 ? -5 : 5, 0.006);
          }
          break;
        case 'synth':
          for (const d of [-12, 12]) this.held(dest, f, t, dur, 'sawtooth', peak, dur * 0.25, { type: 'lowpass', freq: 1400, q: 1.2 }, d);
          break;
      }
    }
  }

  private bass(kind: Voicing['bass'], f: number, t: number, dur: number, peak: number) {
    const dest = this.stems.bass;
    switch (kind) {
      case 'round':
        this.osc(dest, f, t, dur, 'sine', peak, 0.01);
        this.osc(dest, f * 2, t, dur * 0.5, 'triangle', peak * 0.25, 0.005);
        break;
      case 'tuba':
        this.held(dest, f, t, dur, 'square', peak * 0.55, 0.035, { type: 'lowpass', freq: 380, q: 1 });
        this.osc(dest, f, t, dur, 'sine', peak * 0.5, 0.03);
        break;
      case 'pulse':
        this.held(dest, f, t, dur * 0.8, 'square', peak * 0.5, 0.005, { type: 'lowpass', freq: 520, q: 3 });
        this.osc(dest, f / 2, t, dur * 0.8, 'sine', peak * 0.5, 0.005);
        break;
      case 'cello':
        this.held(dest, f, t, dur, 'sawtooth', peak * 0.8, 0.09, { type: 'lowpass', freq: 650, q: 0.8 }, 0, 0.004);
        break;
    }
  }

  private drum(kind: Voicing['drums'], part: 'kick' | 'snare' | 'hat', t: number, peak: number) {
    const dest = this.stems.drums;
    if (part === 'kick') {
      if (kind === 'taiko') {
        this.osc(dest, 80, t, 0.55, 'sine', peak, 0.004, 38);
        this.noiseTo(dest, t, peak * 0.25, 0.08, 300, 'lowpass');
      } else if (kind === 'electro') this.osc(dest, 150, t, 0.28, 'sine', peak, 0.002, 44);
      else if (kind === 'hand') this.osc(dest, 140, t, 0.2, 'sine', peak * 0.8, 0.002, 90);
      else if (kind === 'frame') this.osc(dest, 92, t, 0.35, 'sine', peak * 0.8, 0.004, 60);
      else this.osc(dest, 110, t, 0.22, 'sine', peak, 0.003, 42);
    } else if (part === 'snare') {
      if (kind === 'taiko') this.noiseTo(dest, t, peak * 0.45, 0.05, 2600, 'bandpass', 3);
      else if (kind === 'electro') for (const d of [0, 0.012, 0.024]) this.noiseTo(dest, t + d, peak * 0.3, 0.09, 1300, 'bandpass');
      else if (kind === 'hand') {
        this.osc(dest, 320, t, 0.12, 'sine', peak * 0.5, 0.002, 280);
        this.noiseTo(dest, t, peak * 0.15, 0.04, 2000, 'bandpass');
      } else if (kind === 'frame') this.noiseTo(dest, t, peak * 0.3, 0.3, 7000, 'highpass');
      else this.noiseTo(dest, t, peak * 0.35, 0.12, 1800, 'bandpass');
    } else {
      const hp = kind === 'electro' ? 9000 : kind === 'taiko' ? 6000 : 8000;
      this.noiseTo(dest, t, peak * (kind === 'frame' ? 0.08 : 0.14), kind === 'hand' ? 0.06 : 0.035, hp, 'highpass');
    }
  }

  private pluckVoice(kind: Voicing['pluck'], f: number, t: number, peak: number, dest: AudioNode) {
    switch (kind) {
      case 'marimba':
        this.osc(dest, f, t, 0.8, 'sine', peak, 0.002);
        this.osc(dest, f * 4, t, 0.1, 'sine', peak * 0.3, 0.001);
        break;
      case 'kalimba':
        this.osc(dest, f, t, 0.9, 'sine', peak, 0.002, f * 0.995);
        this.osc(dest, f * 5.4, t, 0.06, 'sine', peak * 0.25, 0.001);
        break;
      case 'musicbox':
        this.bellTo(dest, f * 2, t, 1.3, peak * 0.8, [[1, 1], [3, 0.25], [6.5, 0.08]]);
        break;
      case 'celesta':
        this.bellTo(dest, f * 2, t, 0.9, peak * 0.8, [[1, 1], [4, 0.2]]);
        break;
      case 'harp': {
        const ctx = this.ctx!;
        const o = ctx.createOscillator();
        const fl = ctx.createBiquadFilter();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        fl.type = 'lowpass';
        fl.frequency.setValueAtTime(f * 8, t);
        fl.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.3);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        o.connect(fl).connect(g).connect(dest);
        o.start(t);
        o.stop(t + 0.95);
        break;
      }
      case 'dulcimer':
        for (const d of [-7, 7]) this.osc(dest, f, t, 0.7, 'triangle', peak * 0.55, 0.001, undefined, d);
        this.noiseTo(dest, t, peak * 0.2, 0.02, 3000, 'bandpass');
        break;
    }
  }

  private lead(kind: Voicing['lead'], f: number, t: number, dur: number, peak: number) {
    const dest = this.stems.lead;
    switch (kind) {
      case 'flute':
        this.held(dest, f, t, dur, 'sine', peak, 0.08, { type: 'lowpass', freq: 5000 }, 0, 0.012);
        this.noiseTo(dest, t, peak * 0.25, 0.09, f * 2, 'bandpass');
        break;
      case 'whistle':
        this.held(dest, f * 2, t, dur, 'sine', peak * 0.8, 0.05, { type: 'lowpass', freq: 8000 }, 0, 0.01);
        this.noiseTo(dest, t, peak * 0.15, 0.06, f * 4, 'bandpass');
        break;
      case 'steelpan':
        // Struck, so long notes are re-struck every quarter
        for (let k = 0; k < Math.max(1, Math.round(dur / (this.eighthMs / 500))); k++) {
          const tt = t + k * (this.eighthMs / 500);
          this.bellTo(dest, f * 2, tt, 0.7, peak * (k ? 0.6 : 1), [[1, 1], [2, 0.4], [3.98, 0.15]]);
        }
        break;
      case 'clarinet':
        this.held(dest, f, t, dur, 'square', peak * 0.6, 0.05, { type: 'lowpass', freq: 1500, q: 0.7 }, 0, 0.006);
        break;
      case 'horn':
        this.held(dest, f, t, dur, 'sawtooth', peak * 0.7, 0.07, { type: 'lowpass', freq: 850, q: 0.9 }, 0, 0.004);
        break;
      case 'synth':
        this.held(dest, f, t, dur, 'sawtooth', peak * 0.6, 0.02, { type: 'lowpass', freq: 2200, q: 2 }, 0, 0.008);
        this.held(dest, f, t, dur, 'square', peak * 0.25, 0.02, { type: 'lowpass', freq: 1600 }, 8);
        break;
    }
  }

  private arp(kind: Voicing['arp'], f: number, t: number, dur: number, peak: number) {
    const dest = this.stems.arp;
    switch (kind) {
      case 'bell':
        this.bellTo(dest, f, t, dur, peak);
        break;
      case 'glass':
        this.bellTo(dest, f, t, dur * 1.4, peak, [[1, 1], [3, 0.18]]);
        break;
      case 'glock':
        this.bellTo(dest, f, t, dur * 0.8, peak, [[1, 1], [2.76, 0.5], [5.4, 0.2]]);
        break;
      case 'synth':
        this.held(dest, f, t, dur * 0.5, 'square', peak * 0.7, 0.004, { type: 'lowpass', freq: 2600, q: 4 });
        break;
    }
  }

  // ---------- effects ----------

  private fx(now: number): Fx {
    const sfx = this.sfxBus;
    const e = this.eighthMs / 1000;
    const ladder = (n: number) => this.ladder(n);
    const h = this.config.headroom;
    const fx: Fx = {
      now,
      e,
      ladder,
      tone: (freq, t, dur, type, peak, attack, endFreq) => this.osc(sfx, freq, t, dur, type, peak, attack, endFreq),
      bell: (freq, t, dur, peak) => this.bellTo(sfx, freq, t, dur, peak),
      mallet: (freq, t, peak, dur = 0.9) => {
        this.osc(sfx, freq, t, dur, 'sine', peak, 0.002);
        this.osc(sfx, freq * 4, t, 0.12, 'sine', peak * 0.35, 0.001);
        this.osc(sfx, freq * 10, t, 0.04, 'sine', peak * 0.12, 0.001);
      },
      noise: (t, peak, dur, freq, type) => this.noiseTo(sfx, t, peak, dur, freq, type),
      whoosh: (t, dur, from, to, peak) => {
        const ctx = this.ctx!;
        if (!this.noiseBuf) return;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 2.5;
        f.frequency.setValueAtTime(from, t);
        f.frequency.exponentialRampToValueAtTime(to, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f).connect(g).connect(sfx);
        src.start(t);
        src.stop(t + dur + 0.02);
      },
      sparkle: (t, count, start, peak) => {
        for (let i = 0; i < count; i++) this.bellTo(sfx, ladder(start + ((i * 3) % 7)) * 2, t + i * e * 0.25, 0.5, peak);
      },
      gong: (t, freq, peak, dur = 3) => {
        this.osc(sfx, freq, t, dur, 'sine', peak, 0.01, freq * 0.94);
        this.osc(sfx, freq * 2.3, t, dur * 0.66, 'sine', peak * 0.4, 0.01);
        this.osc(sfx, freq * 3.7, t, dur * 0.4, 'sine', peak * 0.15, 0.01);
        this.noiseTo(sfx, t, peak * 0.45, 0.6, 600, 'bandpass');
      },
      clink: (t, step, peak) => {
        const f = ladder(step) * 4;
        this.osc(sfx, f, t, 0.35, 'sine', peak, 0.001);
        this.osc(sfx, f * 1.48, t, 0.25, 'sine', peak * 0.5, 0.001);
        this.osc(sfx, f * 2.9, t, 0.08, 'sine', peak * 0.2, 0.001);
        this.noiseTo(sfx, t, peak * 0.4, 0.02, 6000, 'highpass');
      },
      thud: (t, freq, peak) => {
        this.osc(sfx, freq, t, 0.25, 'sine', peak, 0.002, freq * 0.5);
        this.noiseTo(sfx, t, peak * 0.25, 0.05, 400, 'lowpass');
      },
      bubble: (t, freq, peak) => this.osc(sfx, freq, t, 0.09, 'sine', peak, 0.004, freq * 2.2),
      swell: (t, steps, dur, peak) => {
        for (const n of steps) for (const d of [-5, 5]) this.held(sfx, ladder(n), t, dur, 'sawtooth', peak / 2, dur * 0.3, { type: 'lowpass', freq: 1200, q: 0.4 }, d);
      },
      pluck: (freq, t, peak) => this.pluckVoice(this.config.voicing.pluck, freq, t, peak, sfx),
      fanfare: (tier, t) => {
        const start = 5 + (tier - 1) * 2;
        const notes = [3, 5, 7, 10][tier - 1];
        const step = e * 0.5;
        for (let i = 0; i < notes; i++) {
          this.osc(sfx, ladder(start + i), t + i * step, 0.9, 'sine', h.winVoice, 0.002);
          this.osc(sfx, ladder(start + i) * 4, t + i * step, 0.12, 'sine', h.winVoice * 0.35, 0.001);
        }
        if (tier >= 2) fx.sparkle(t + notes * step, tier * 2, start + notes, 0.025);
        if (tier >= 3) {
          const end = t + notes * step;
          fx.swell(end, [start + notes, start + notes + 2, start + notes + 4].map((n) => n - this.config.scale.length), e * 8, h.winVoice);
          fx.thud(end, 70, 0.1);
        }
        fx.duck(tier === 4 ? 'bigwin' : 'win');
      },
      reelStop: (reel, t, body) => {
        const f = ladder(reel + 2);
        const p = h.reelStop;
        this.osc(sfx, body === 'stone' ? 70 : 90, t, 0.16, 'sine', p * 0.8, 0.002, 42);
        if (body === 'wood') {
          this.osc(sfx, f, t, 0.12, 'triangle', p * 0.45, 0.001, f * 0.94);
          this.noiseTo(sfx, t, 0.04, 0.03, 3200, 'bandpass');
        } else if (body === 'metal') {
          this.bellTo(sfx, f * 2, t, 0.3, p * 0.3, [[1, 1], [2.4, 0.4]]);
          this.noiseTo(sfx, t, 0.05, 0.025, 5000, 'highpass');
        } else if (body === 'glass') {
          this.bellTo(sfx, f * 2, t, 0.5, p * 0.3, [[1, 1], [3, 0.3]]);
        } else {
          this.osc(sfx, f / 2, t, 0.12, 'triangle', p * 0.5, 0.001, f * 0.4);
          this.noiseTo(sfx, t, 0.06, 0.05, 900, 'bandpass');
        }
      },
      duck: (kind) => {
        const ctx = this.ctx!;
        const d = this.config.ducking[kind];
        const g = this.musicBus.gain;
        const t = ctx.currentTime;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(d.depth, t + d.attackMs / 1000);
        g.setValueAtTime(d.depth, t + (d.attackMs + d.holdMs) / 1000);
        g.linearRampToValueAtTime(1, t + (d.attackMs + d.holdMs + d.releaseMs) / 1000);
      },
    };
    return fx;
  }
}

/** Peak sum of the music stems, used by the headroom tests */
export function musicPeak(h: Headroom) {
  return h.pad + h.bass + h.drums + h.pluck + h.lead + h.arp;
}
