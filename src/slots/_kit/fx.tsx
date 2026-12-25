// Shared visual effects for the studio's newer slot packages: win halos, light sweeps, sparks, frame glow,
// big win rays, banners and the background music button. Every looping animation moves only transform or opacity,
// so it holds 60fps, and each Board passes durations measured in beats so the glow pulses with the music.
// With reduced motion the loops hold still and sparks and sweeps are off.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { isMusicOn, onMusicChange, setMusicOn, type SlotScore } from './score';

export const CANCELLED = Symbol('cancelled');

/** CSS keyframes and classes, prefixed per slot so two Boards never clash */
export function kitCss(p: string) {
  return `
@keyframes ${p}-strip { from { transform: translateY(-66.66%); } to { transform: translateY(0); } }
@keyframes ${p}-land { 0% { transform: translateY(-16%); } 60% { transform: translateY(5%); } 100% { transform: translateY(0); } }
@keyframes ${p}-drop { from { transform: translateY(var(--from, -120%)); } to { transform: translateY(0); } }
@keyframes ${p}-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08); } }
@keyframes ${p}-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3%); } }
@keyframes ${p}-halo { 0%, 100% { opacity: .55; transform: scale(.85); } 50% { opacity: 1; transform: scale(1.1); } }
@keyframes ${p}-shine { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(130%) skewX(-18deg); } }
@keyframes ${p}-spark { from { transform: translate(-50%, -50%) scale(1); opacity: 1; } to { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(.2); opacity: 0; } }
@keyframes ${p}-burst { 0% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.25); opacity: .9; } 100% { transform: scale(.2); opacity: 0; } }
@keyframes ${p}-ring { from { transform: scale(.4); opacity: .9; } to { transform: scale(1.6); opacity: 0; } }
@keyframes ${p}-rays { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes ${p}-frame { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
@keyframes ${p}-pop { 0% { transform: scale(.6); opacity: 0; } 60% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
@keyframes ${p}-float { from { transform: translate3d(0, 0, 0); opacity: 0; } 15% { opacity: .9; } to { transform: translate3d(var(--dx, 20px), var(--dy, -260px), 0); opacity: 0; } }
@keyframes ${p}-flicker { 0%, 100% { opacity: .75; transform: scale(1); } 30% { opacity: .95; transform: scale(1.05); } 60% { opacity: .68; transform: scale(.97); } }
.${p}-cell { position: relative; border-radius: 12%; overflow: hidden; transition: opacity 160ms linear; }
.${p}-strip { position: absolute; left: 0; right: 0; top: 0; height: 300%; animation: ${p}-strip var(--${p}-spin) linear infinite; will-change: transform; }
.${p}-strip > div { height: 33.333%; padding: 8%; opacity: .7; filter: blur(.4px); }
.${p}-landed { animation: ${p}-land var(--${p}-land) ease-out both; }
.${p}-drop { animation: ${p}-drop var(--${p}-land) cubic-bezier(.3,.9,.4,1.15) both; }
.${p}-win { animation: ${p}-pulse var(--${p}-pulse) ease-in-out infinite; }
.${p}-bob { animation: ${p}-bob var(--${p}-bar) ease-in-out infinite; }
.${p}-halo { position: absolute; inset: 0; border-radius: 12%; animation: ${p}-halo var(--${p}-pulse) ease-in-out infinite; will-change: transform, opacity; pointer-events: none; }
.${p}-shine { position: absolute; top: 0; bottom: 0; left: 0; width: 45%; background: linear-gradient(90deg, transparent, #ffffff66, transparent); animation: ${p}-shine var(--${p}-shine) ease-out both; will-change: transform; pointer-events: none; }
.${p}-spark { position: absolute; width: 6px; height: 6px; border-radius: 50%; animation: ${p}-spark var(--${p}-spark) ease-out both; will-change: transform, opacity; pointer-events: none; }
.${p}-burst { animation: ${p}-burst var(--${p}-land) ease-in both; }
.${p}-ring { position: absolute; inset: 4%; border-radius: 50%; animation: ${p}-ring var(--${p}-shine) ease-out both; pointer-events: none; }
.${p}-rays { position: absolute; left: 50%; top: 50%; width: 170%; aspect-ratio: 1; border-radius: 50%; animation: ${p}-rays 9s linear infinite; will-change: transform; pointer-events: none; }
.${p}-frameglow { position: absolute; inset: -2px; border-radius: 18px; pointer-events: none; animation: ${p}-frame var(--${p}-pulse) ease-in-out infinite; will-change: opacity; }
.${p}-float { position: absolute; animation: ${p}-float linear infinite; will-change: transform, opacity; pointer-events: none; }
.${p}-flicker { animation: ${p}-flicker var(--${p}-beat2) ease-in-out infinite; will-change: transform, opacity; }
@media (prefers-reduced-motion: reduce) {
  .${p}-strip, .${p}-landed, .${p}-drop, .${p}-win, .${p}-bob, .${p}-halo, .${p}-shine, .${p}-rays, .${p}-frameglow, .${p}-float, .${p}-flicker, .${p}-burst, .${p}-ring { animation: none !important; }
  .${p}-spark, .${p}-shine, .${p}-ring { display: none; }
}
`;
}

/** CSS custom properties for the animation timings, in milliseconds, from the slot's tempo */
export function kitVars(p: string, eighthMs: number, turbo: boolean): CSSProperties {
  const u = eighthMs * (turbo ? 0.5 : 1);
  const beat = eighthMs * 2;
  return {
    [`--${p}-spin`]: `${Math.round(u * 0.6)}ms`,
    [`--${p}-land`]: `${Math.round(u)}ms`,
    [`--${p}-pulse`]: `${Math.round(beat)}ms`,
    [`--${p}-bar`]: `${Math.round(beat * 4)}ms`,
    [`--${p}-beat2`]: `${Math.round(beat * 2)}ms`,
    [`--${p}-shine`]: `${Math.round(u * 3)}ms`,
    [`--${p}-spark`]: `${Math.round(u * 4)}ms`,
  } as CSSProperties;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return reduced;
}

/** Mute, the first-tap unlock and stopping the clock when the Board leaves */
export function useScore(score: SlotScore<string>, muted: boolean, result: unknown) {
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  useEffect(() => {
    score.setMuted(muted);
    if (!muted && result) score.start();
  }, [score, muted, result]);
  useEffect(() => {
    // Browsers only allow sound after a tap, so the first tap anywhere starts the music clock
    const unlock = () => {
      if (!mutedRef.current) score.start();
    };
    window.addEventListener?.('pointerdown', unlock);
    return () => {
      window.removeEventListener?.('pointerdown', unlock);
      score.stop();
    };
  }, [score]);
}

/**
 * Plays a result as a timed script. Timers are cleared when the result changes or the Board unmounts,
 * and onDone runs once per finished result.
 */
export function useSequence<R>(
  result: R | null,
  unitMs: () => number,
  run: (h: { wait: (units: number) => Promise<void>; waitMs: (ms: number) => Promise<void> }, result: R) => Promise<void>,
  onDone: () => void
) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const runRef = useRef(run);
  runRef.current = run;
  const unitRef = useRef(unitMs);
  unitRef.current = unitMs;
  useEffect(() => {
    if (!result) return;
    let alive = true;
    const timers: number[] = [];
    const waitMs = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        timers.push(window.setTimeout(() => (alive ? resolve() : reject(CANCELLED)), ms));
      });
    const wait = (units: number) => waitMs(units * unitRef.current());
    runRef
      .current({ wait, waitMs }, result)
      .then(() => {
        if (alive) onDoneRef.current();
      })
      .catch((err) => {
        if (err !== CANCELLED) {
          console.error(err);
          if (alive) onDoneRef.current();
        }
      });
    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [result]);
}

export function MusicButton({ accent, text }: { accent: string; text: string }) {
  const [on, setOn] = useState(isMusicOn());
  useEffect(() => onMusicChange(setOn), []);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? 'Turn background music off' : 'Turn background music on'}
      onClick={() => setMusicOn(!on)}
      style={{
        flex: 'none',
        minHeight: 36,
        padding: '0 12px',
        borderRadius: 999,
        border: `1px solid ${on ? accent : '#ffffff40'}`,
        background: on ? `${accent}22` : '#00000055',
        color: on ? accent : text,
        font: '800 12px system-ui, sans-serif',
        cursor: 'pointer',
        boxShadow: on ? `0 0 12px ${accent}55` : 'none',
      }}
    >
      {on ? '♪ Music on' : '♪ Music off'}
    </button>
  );
}

/** Inline SVG symbol from a slot's master style sheet. The markup is static art written in the slot's art.ts. */
export function Glyph({ html, label }: { html: string; label?: string }) {
  return <svg viewBox="0 0 100 100" width="100%" height="100%" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function MasterDefs({ defs }: { defs: string }) {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs dangerouslySetInnerHTML={{ __html: defs }} />
    </svg>
  );
}

/** A soft pulsing glow behind a winning cell, in the symbol's colour */
export function Halo({ p, color }: { p: string; color: string }) {
  return <div className={`${p}-halo`} style={{ background: `radial-gradient(circle, ${color}70 0%, ${color}26 45%, transparent 72%)` }} />;
}

/** Five sparks flying out of each listed cell. Positions are cell centres in percent of the board. */
export function Sparks({ p, points, seed }: { p: string; points: { x: number; y: number; color: string }[]; seed: number }) {
  return (
    <div key={seed} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {points.slice(0, 24).flatMap((pt, n) =>
        [0, 1, 2, 3, 4].map((i) => {
          const angle = (i / 5) * Math.PI * 2 + n * 0.7;
          return (
            <span
              key={`${n}-${i}`}
              className={`${p}-spark`}
              style={{
                left: `${pt.x}%`,
                top: `${pt.y}%`,
                background: pt.color,
                boxShadow: `0 0 8px ${pt.color}`,
                animationDelay: `${i * 40}ms`,
                ['--dx' as string]: `${Math.round(Math.cos(angle) * 34)}px`,
                ['--dy' as string]: `${Math.round(Math.sin(angle) * 34)}px`,
              }}
            />
          );
        })
      )}
    </div>
  );
}

export function FrameGlow({ p, color }: { p: string; color: string }) {
  return <div className={`${p}-frameglow`} style={{ boxShadow: `0 0 26px 4px ${color}aa, inset 0 0 22px ${color}77`, border: `2px solid ${color}` }} />;
}

export function Banner({ p, title, sub, color, text, reduced, u }: { p: string; title: string; sub: string; color: string; text: string; reduced: boolean; u: number }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#05031099', borderRadius: 18, zIndex: 5 }}>
      <div style={{ textAlign: 'center', padding: '4%', animation: reduced ? undefined : `${p}-pop ${Math.round(u * 2)}ms ease-out both` }}>
        <div style={{ fontFamily: 'system-ui, sans-serif', fontWeight: 900, fontSize: 'clamp(24px, 7vw, 54px)', color, textShadow: `0 0 24px ${color}88, 0 3px 0 #000` }}>{title}</div>
        <div style={{ marginTop: 6, fontSize: 'clamp(12px, 3vw, 16px)', color: text }}>{sub}</div>
      </div>
    </div>
  );
}

export function BigWin({ p, label, value, color, second, reduced, u }: { p: string; label: string; value: string; color: string; second: string; reduced: boolean; u: number }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `radial-gradient(circle, ${color}33, #050310cc 70%)`, borderRadius: 18, overflow: 'hidden', zIndex: 6 }}>
      <div
        className={`${p}-rays`}
        aria-hidden="true"
        style={{ background: `repeating-conic-gradient(${color}33 0deg 10deg, transparent 10deg 24deg)`, maskImage: 'radial-gradient(circle, #000 20%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, #000 20%, transparent 68%)' }}
      />
      <div style={{ position: 'relative', textAlign: 'center', animation: reduced ? undefined : `${p}-pop ${Math.round(u * 2)}ms ease-out both` }}>
        <div style={{ fontWeight: 900, fontSize: 'clamp(22px, 6vw, 46px)', color: second, textShadow: '0 3px 0 #000', fontFamily: 'system-ui, sans-serif' }}>{label}</div>
        <div style={{ fontWeight: 900, fontSize: 'clamp(34px, 11vw, 84px)', color, textShadow: `0 0 30px ${color}, 0 4px 0 #000`, fontFamily: 'system-ui, sans-serif', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      </div>
    </div>
  );
}

/** The top bar: info on the left, the win message in the middle, the music button on the right */
export function HudBar({ left, message, accent, text }: { left: ReactNode; message: string; accent: string; text: string }) {
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44, color: text, fontFamily: 'system-ui, sans-serif', zIndex: 2 }}>
      <span style={{ fontSize: 12, opacity: 0.9, minWidth: 0 }}>{left}</span>
      <span aria-live="polite" style={{ fontSize: 'clamp(13px, 3.4vw, 18px)', fontWeight: 800, color: accent, textAlign: 'center', textShadow: '0 2px 8px #000' }}>
        {message}
      </span>
      <MusicButton accent={accent} text={text} />
    </div>
  );
}

export const fmtX = (n: number) => `${n >= 100 ? n.toFixed(0) : n.toFixed(2).replace(/\.?0+$/, '')}×`;

/** Win tier for a multiple of the bet, from the slot's tier list */
export function tierOf<T extends { id: string; min: number }>(tiers: readonly T[], multiple: number): T['id'] | null {
  let tier: T['id'] | null = null;
  for (const t of tiers) if (multiple >= t.min) tier = t.id;
  return tier;
}
