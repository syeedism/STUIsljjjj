// Small helpers shared by the studio's newer slot packages. Pure functions, no browser APIs,
// so math files that import them still run on the studio server through evaluateServerGameRound.

export type Rng = () => number;

/** Round to 4 decimals, the precision every result uses for multiples of the bet */
export function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}

/** Index picked from a list of weights. A zero weight is never picked. */
export function pick(rng: Rng, weights: readonly number[], total?: number): number {
  let sum = total ?? 0;
  if (total === undefined) for (let i = 0; i < weights.length; i++) sum += weights[i];
  let r = rng() * sum;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] <= 0) continue;
    r -= weights[i];
    if (r < 0) return i;
  }
  for (let i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;
  return 0;
}

export function sum(weights: readonly number[]) {
  let s = 0;
  for (const w of weights) s += w;
  return s;
}

/** Results are sent as JSON, so optional fields are left out rather than set to undefined */
export function clean<T extends object>(obj: T): T {
  for (const key of Object.keys(obj) as (keyof T)[]) {
    if (obj[key] === undefined) delete obj[key];
  }
  return obj;
}

/** The deterministic generator used by every slot's tests and RTP runs */
export function seeded(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimStats {
  spins: number;
  rtp: number;
  error: number;
  hitRate: number;
  featureEvery: number;
  featureShare: number;
  best: number;
  /** Standard deviation of one spin's win, in bets */
  sd: number;
}

/** Run many spins and measure RTP, hit rate, feature rate and spread */
export function simulate(
  play: (rng: Rng) => { totalMultiple: number },
  isFeature: (res: any) => boolean,
  spins: number,
  seed: number,
  cap: number
): SimStats {
  const rng = seeded(seed);
  let total = 0, squares = 0, hits = 0, best = 0, features = 0, featureWin = 0;
  for (let i = 0; i < spins; i++) {
    const res = play(rng);
    const win = res.totalMultiple;
    if (!(Number.isFinite(win) && win >= 0 && win <= cap)) throw new Error(`bad win ${win}`);
    total += win;
    squares += win * win;
    if (win > 0) hits++;
    if (isFeature(res)) {
      features++;
      featureWin += win;
    }
    if (win > best) best = win;
  }
  const rtp = total / spins;
  const variance = squares / spins - rtp * rtp;
  return {
    spins,
    rtp,
    error: Math.sqrt(variance / spins),
    hitRate: hits / spins,
    featureEvery: features ? spins / features : Infinity,
    featureShare: total ? featureWin / total : 0,
    best,
    sd: Math.sqrt(variance),
  };
}

/**
 * Volatility on the studio's 1 to 5 scale, from the standard deviation of one spin's win.
 * Ways games with small frequent wins sit near 4 to 8; feature-heavy games run well past 15.
 */
export function volatilityScore(sd: number) {
  if (sd < 4) return 1;
  if (sd < 7) return 2;
  if (sd < 11) return 3;
  if (sd < 18) return 4;
  return 5;
}
