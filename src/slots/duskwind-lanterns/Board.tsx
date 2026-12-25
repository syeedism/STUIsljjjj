import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { SpinResult, Step } from './math';
import { COLS, ROWS } from './math';
import { MASTER_DEFS, SYMBOL_ART, SYMBOL_KEY_COLOR, badgeMarkup } from './art';
import { BEAT_MS, EIGHTH_MS, PALETTE, winTier } from './theme';
import { duskwindAudio } from './audio';

interface Props {
  result: SpinResult | null;
  turbo: boolean;
  muted?: boolean;
  onDone: () => void;
}

interface LanternView {
  key: number;
  c: number;
  r: number;
  mult: number;
  floating: boolean;
}

const IDLE_GRID: string[][] = [
  ['dl_kite', 'dl_star', 'dl_moth', 'dl_leaf'],
  ['dl_cloud', 'dl_crane', 'dl_lantern', 'dl_wave'],
  ['dl_moon', 'dl_chime', 'dl_koi', 'dl_star'],
  ['dl_wave', 'dl_kite', 'dl_leaf', 'dl_moth'],
  ['dl_crane', 'dl_cloud', 'dl_moon', 'dl_koi'],
];
const STRIP = ['dl_kite', 'dl_star', 'dl_moth', 'dl_wave', 'dl_crane', 'dl_cloud', 'dl_koi', 'dl_leaf', 'dl_moon'];
const CANCELLED = Symbol('cancelled');
const cellKey = (c: number, r: number) => `${c}:${r}`;
const fmt = (n: number) => `${n >= 100 ? n.toFixed(0) : n.toFixed(2).replace(/\.?0+$/, '')}×`;

function Glyph({ id, mult }: { id: string; mult?: number }) {
  const html = SYMBOL_ART[id] + (mult ? badgeMarkup(mult) : '');
  return <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Hidden master style sheet: shared gradients and rim lights for every symbol on the page */
function MasterDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs dangerouslySetInnerHTML={{ __html: MASTER_DEFS }} />
    </svg>
  );
}

const CSS = `
@keyframes dl-strip { from { transform: translateY(-66.66%); } to { transform: translateY(0); } }
@keyframes dl-land { 0% { transform: translateY(-14%); } 60% { transform: translateY(4%); } 100% { transform: translateY(0); } }
@keyframes dl-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes dl-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3%); } }
@keyframes dl-drift { from { transform: translate3d(0, 0, 0); opacity: 0; } 15% { opacity: .9; } to { transform: translate3d(30px, -260px, 0); opacity: 0; } }
@keyframes dl-pop { 0% { transform: scale(.6); opacity: 0; } 60% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
@keyframes dl-halo { 0%, 100% { opacity: .55; transform: scale(.85); } 50% { opacity: 1; transform: scale(1.08); } }
@keyframes dl-shine { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(130%) skewX(-18deg); } }
@keyframes dl-spark { from { transform: translate(-50%, -50%) scale(1); opacity: 1; } to { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(.2); opacity: 0; } }
@keyframes dl-flicker { 0%, 100% { opacity: .75; transform: scale(1); } 30% { opacity: .95; transform: scale(1.05); } 60% { opacity: .68; transform: scale(.97); } }
@keyframes dl-rays { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes dl-frame { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
@keyframes dl-trail { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }
.dl-cell { position: relative; border-radius: 12%; overflow: hidden; transition: opacity 160ms linear; }
.dl-strip { position: absolute; left: 0; right: 0; top: 0; height: 300%; animation: dl-strip var(--dl-spin) linear infinite; will-change: transform; }
.dl-strip > div { height: 33.333%; padding: 8%; opacity: .75; }
.dl-landed { animation: dl-land var(--dl-land) ease-out both; }
.dl-win { animation: dl-pulse var(--dl-pulse) ease-in-out infinite; }
.dl-bob { animation: dl-bob var(--dl-bob) ease-in-out infinite; }
.dl-halo { position: absolute; inset: 0; border-radius: 12%; animation: dl-halo var(--dl-pulse) ease-in-out infinite; will-change: transform, opacity; }
.dl-shine { position: absolute; top: 0; bottom: 0; left: 0; width: 45%; background: linear-gradient(90deg, transparent, #ffffff55, transparent); animation: dl-shine var(--dl-shine) ease-out both; will-change: transform; }
.dl-spark { position: absolute; width: 6px; height: 6px; border-radius: 50%; animation: dl-spark var(--dl-spark) ease-out both; will-change: transform, opacity; }
.dl-light { position: absolute; inset: -55%; border-radius: 50%; pointer-events: none; animation: dl-flicker var(--dl-flicker) ease-in-out infinite; will-change: transform, opacity; }
.dl-rays { position: absolute; left: 50%; top: 50%; width: 170%; aspect-ratio: 1; border-radius: 50%; animation: dl-rays 9s linear infinite; will-change: transform; pointer-events: none; }
.dl-frameglow { position: absolute; inset: -2px; border-radius: 18px; pointer-events: none; animation: dl-frame var(--dl-pulse) ease-in-out infinite; will-change: opacity; }
.dl-trail { animation: dl-trail var(--dl-shine) ease-out both; }
.dl-sky-lantern { position: absolute; width: 10px; height: 13px; border-radius: 40% 40% 30% 30%; background: radial-gradient(circle at 50% 70%, #fff4d6, ${PALETTE.amber} 55%, #e0702a); box-shadow: 0 0 10px ${PALETTE.amber}; animation: dl-drift linear infinite; will-change: transform, opacity; }
@media (prefers-reduced-motion: reduce) {
  .dl-strip, .dl-landed, .dl-win, .dl-bob, .dl-sky-lantern, .dl-halo, .dl-shine, .dl-light, .dl-rays, .dl-frameglow, .dl-trail { animation: none !important; }
  .dl-spark, .dl-shine { display: none; }
}
`;

function Backdrop({ calm }: { calm: boolean }) {
  const lanterns = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        left: `${6 + ((i * 37) % 88)}%`,
        bottom: `${8 + ((i * 23) % 30)}%`,
        // Loops last a whole number of bars so the sky moves with the music
        duration: BEAT_MS * 4 * (4 + (i % 3) * 2),
        delay: -BEAT_MS * i * 3,
        scale: 0.6 + (i % 4) * 0.2,
      })),
    []
  );
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 18 }}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <linearGradient id="dl-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={PALETTE.night} />
            <stop offset="0.55" stopColor={PALETTE.dusk} />
            <stop offset="0.8" stopColor="#5b2a5e" />
            <stop offset="1" stopColor="#c2563c" />
          </linearGradient>
          <linearGradient id="dl-lake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1b2a5a" />
            <stop offset="1" stopColor={PALETTE.night} />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="url(#dl-sky)" />
        {Array.from({ length: 40 }, (_, i) => (
          <circle key={i} cx={(i * 97) % 400} cy={(i * 53) % 150} r={i % 5 === 0 ? 1.2 : 0.6} fill={PALETTE.mist} opacity={0.3 + (i % 3) * 0.2} />
        ))}
        <path d="M0 230 L60 190 L110 214 L170 170 L230 208 L290 180 L350 205 L400 188 L400 240 L0 240 Z" fill="#1a1238" />
        <path d="M0 236 L50 214 L120 228 L200 204 L270 226 L340 210 L400 222 L400 242 L0 242 Z" fill="#110c2a" />
        <rect y="240" width="400" height="60" fill="url(#dl-lake)" />
        {[60, 140, 230, 320].map((x) => (
          <rect key={x} x={x} y={250 + (x % 3) * 9} width="26" height="2" rx="1" fill={PALETTE.amber} opacity="0.35" />
        ))}
      </svg>
      {!calm &&
        lanterns.map((l, i) => (
          <span
            key={i}
            className="dl-sky-lantern"
            style={{ left: l.left, bottom: l.bottom, animationDuration: `${l.duration}ms`, animationDelay: `${l.delay}ms`, scale: String(l.scale) }}
          />
        ))}
    </div>
  );
}

export default function Board({ result, turbo, muted = false, onDone }: Props) {
  const [grid, setGrid] = useState<string[][]>(IDLE_GRID);
  const [spinning, setSpinning] = useState<boolean[][]>(() => IDLE_GRID.map((col) => col.map(() => false)));
  const [landed, setLanded] = useState<boolean[]>(() => IDLE_GRID.map(() => false));
  const [lanterns, setLanterns] = useState<LanternView[]>([{ key: 0, c: 1, r: 2, mult: 1, floating: false }]);
  const [winCells, setWinCells] = useState<Set<string> | null>(null);
  const [message, setMessage] = useState('Lanterns rise and grow on every respin');
  const [freeInfo, setFreeInfo] = useState<{ spin: number; left: number; drift: number } | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const [bigWin, setBigWin] = useState<{ label: string; value: number } | null>(null);
  const [reduced, setReduced] = useState(false);
  const [mode, setMode] = useState<'idle' | 'respin' | 'free'>('idle');
  const [winPath, setWinPath] = useState<{ points: string; color: string; id: number } | null>(null);
  const [musicOn, setMusicOn] = useState(duskwindAudio.musicOn);
  useEffect(() => duskwindAudio.onMusicChange(setMusicOn), []);

  const turboRef = useRef(turbo);
  turboRef.current = turbo;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const keySeq = useRef(1);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    duskwindAudio.setMuted(muted);
    if (!muted && result) duskwindAudio.start();
  }, [muted, result]);

  // Browsers only allow sound after a tap, so the first tap anywhere starts the music clock
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  useEffect(() => {
    const unlock = () => {
      if (!mutedRef.current) duskwindAudio.start();
    };
    window.addEventListener?.('pointerdown', unlock);
    return () => {
      window.removeEventListener?.('pointerdown', unlock);
      duskwindAudio.stop();
    };
  }, []);

  useEffect(() => {
    if (!result) return;
    let alive = true;
    const timers: number[] = [];
    const unit = () => EIGHTH_MS * (turboRef.current ? 0.5 : 1) * (reduced ? 0.6 : 1);
    const wait = (eighths: number) =>
      new Promise<void>((resolve, reject) => {
        timers.push(window.setTimeout(() => (alive ? resolve() : reject(CANCELLED)), eighths * unit()));
      });
    const waitMs = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        timers.push(window.setTimeout(() => (alive ? resolve() : reject(CANCELLED)), ms));
      });

    const showWins = async (step: Step) => {
      if (!step.wins.length) return;
      const cells = new Set<string>();
      for (const w of step.wins) for (const [c, r] of w.cells) cells.add(cellKey(c, r));
      setWinCells(cells);
      const best = [...step.wins].sort((a, b) => b.multiple - a.multiple)[0];
      // A glowing trail through the best win, one cell per reel, keeping close to the last row it used
      const pts: string[] = [];
      let lastRow = -1;
      for (let c = 0; c < best.length; c++) {
        const rows = best.cells.filter(([cc]) => cc === c).map(([, r]) => r);
        if (!rows.length) continue;
        const r = lastRow < 0 ? rows[0] : rows.reduce((a, b) => (Math.abs(b - lastRow) < Math.abs(a - lastRow) ? b : a));
        lastRow = r;
        pts.push(`${((c + 0.5) * 100) / COLS},${((r + 0.5) * 100) / ROWS}`);
      }
      setWinPath({ points: pts.join(' '), color: SYMBOL_KEY_COLOR[best.symbolId] ?? PALETTE.amber, id: keySeq.current++ });
      duskwindAudio.cue('win_glow');
      setMessage(`${step.wins.length > 1 ? `${step.wins.length} wins` : `${best.ways} way${best.ways > 1 ? 's' : ''}`} · ${fmt(step.stepMultiple)}`);
      const tier = winTier(step.stepMultiple);
      if (tier) duskwindAudio.cue(tier === 'tier4' ? 'tier3' : tier);
      await wait(tier === 'tier3' || tier === 'tier4' ? 6 : 4);
      setWinCells(null);
      setWinPath(null);
    };

    /** Spin some cells, then stop the columns one eighth note apart */
    const spinCells = async (step: Step, mask: boolean[][], firstStop: number, onColumn?: (c: number) => void) => {
      setLanded(Array(COLS).fill(false));
      setSpinning(mask);
      const cols = [...Array(COLS).keys()].filter((c) => mask[c].some(Boolean));
      await wait(firstStop);
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        setGrid((g) => g.map((col, ci) => (ci === c ? step.grid[c] : col)));
        setSpinning((s) => s.map((col, ci) => (ci === c ? col.map(() => false) : col)));
        setLanded((l) => l.map((v, ci) => (ci === c ? true : v)));
        duskwindAudio.cue('reel_stop', c);
        onColumn?.(c);
        if (i < cols.length - 1) await wait(1);
      }
      await wait(1);
    };

    const run = async () => {
      setBigWin(null);
      setBanner(null);
      setWinCells(null);
      setWinPath(null);
      await waitMs(duskwindAudio.msToNextEighth());
      let prev: Step | null = null;
      let chimesSeen = 0;

      for (const step of result.steps) {
        const isFree = step.freeSpin !== null;
        if (isFree) setFreeInfo({ spin: step.freeSpin!, left: step.freeSpinsRemaining ?? 0, drift: step.drift });

        if (step.event === 'spin' || step.event === 'fs_spin') {
          duskwindAudio.setState(isFree ? 'free' : 'spin');
          setMode(isFree ? 'free' : 'idle');
          duskwindAudio.cue('spin_start');
          setMessage(isFree ? `Free spin ${step.freeSpin}` : 'Good luck');
          setLanterns([]);
          chimesSeen = 0;
          await spinCells(step, step.grid.map((col) => col.map(() => true)), 4, (c) => {
            const landedHere = step.lanterns.filter((l) => l.c === c);
            if (landedHere.length) {
              duskwindAudio.cue('lantern_land', c);
              setLanterns((ls) => [...ls, ...landedHere.map((l) => ({ ...l, key: keySeq.current++, floating: false }))]);
            }
            const chimes = step.grid[c].filter((s) => s === 'dl_chime').length;
            if (chimes) {
              chimesSeen += chimes;
              duskwindAudio.cue('chime_land', chimesSeen);
            }
          });
          await showWins(step);
        } else if (step.event === 'rise') {
          duskwindAudio.setState(isFree ? 'free' : 'respin');
          setMode(isFree ? 'free' : 'respin');
          duskwindAudio.cue('lantern_rise');
          if (step.floated) duskwindAudio.cue('lantern_float');
          // Lanterns glide up one row; those on the top row float away
          setLanterns((ls) =>
            ls.map((l) =>
              l.r === 0
                ? { ...l, r: -1, floating: true }
                : { ...l, r: l.r - 1, mult: Math.min(5, l.mult + 1) }
            )
          );
          setMessage(step.floated && isFree ? `Drift multiplier ×${step.drift}` : 'Updraft respin');
          const held = new Set(step.lanterns.map((l) => cellKey(l.c, l.r)));
          const prevHeld = new Set((prev?.lanterns ?? []).map((l) => cellKey(l.c, l.r - 1)));
          const mask = step.grid.map((col, c) => col.map((_, r) => !held.has(cellKey(c, r))));
          await wait(2);
          setLanterns((ls) => ls.filter((l) => !l.floating));
          await spinCells(step, mask, 2, (c) => {
            const fresh = step.lanterns.filter((l) => l.c === c && !prevHeld.has(cellKey(l.c, l.r)));
            if (fresh.length) {
              duskwindAudio.cue('lantern_land', c);
              setLanterns((ls) => [...ls, ...fresh.map((l) => ({ ...l, key: keySeq.current++, floating: false }))]);
            }
          });
          // Keep the shown multipliers exactly as the result says
          setLanterns((ls) => ls.map((l) => ({ ...l, mult: step.lanterns.find((s) => s.c === l.c && s.r === l.r)?.mult ?? l.mult })));
          await showWins(step);
        } else if (step.event === 'fs_trigger') {
          duskwindAudio.setState('free');
          setMode('free');
          setLanterns([]);
          setWinCells(new Set((step.scatters ?? []).map(([c, r]) => cellKey(c, r))));
          duskwindAudio.cue('fs_trigger');
          setBanner({ title: `${step.freeSpinsRemaining} Free Spins`, sub: 'Every lantern that floats away adds +1 to the drift multiplier' });
          setFreeInfo({ spin: 0, left: step.freeSpinsRemaining ?? 0, drift: 1 });
          await wait(10);
          setBanner(null);
          setWinCells(null);
        }
        prev = step;
      }

      const total = result.totalMultiple;
      const hadFree = result.steps.some((s) => s.event === 'fs_trigger');
      if (hadFree) {
        duskwindAudio.cue('fs_end');
        setBanner({ title: 'Free Spins Complete', sub: `Total win ${fmt(total)}` });
        await wait(6);
        setBanner(null);
      }
      const tier = winTier(total);
      if (tier === 'tier3' || tier === 'tier4') {
        duskwindAudio.cue(tier);
        const label = tier === 'tier4' ? 'Lantern Festival' : 'Big Win';
        const steps = reduced ? 1 : 16;
        for (let i = 1; i <= steps; i++) {
          setBigWin({ label, value: (total * i) / steps });
          await wait(0.5);
        }
        await wait(6);
        setBigWin(null);
      }
      setFreeInfo(null);
      setMode('idle');
      setMessage(total > 0 ? `You won ${fmt(total)}` : 'Lanterns rise and grow on every respin');
      duskwindAudio.setState('idle');
    };

    run()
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const u = EIGHTH_MS * (turbo ? 0.5 : 1);
  const vars = {
    '--dl-spin': `${Math.round(u * 0.6)}ms`,
    '--dl-land': `${Math.round(u)}ms`,
    '--dl-pulse': `${Math.round(BEAT_MS)}ms`,
    '--dl-bob': `${Math.round(BEAT_MS * 4)}ms`,
    '--dl-shine': `${Math.round(u * 3)}ms`,
    '--dl-spark': `${Math.round(u * 4)}ms`,
    '--dl-flicker': `${Math.round(BEAT_MS * 2)}ms`,
  } as CSSProperties;
  const lanternAt = new Set(lanterns.filter((l) => !l.floating).map((l) => cellKey(l.c, l.r)));
  const cellPct = 100 / COLS;
  const rowPct = 100 / ROWS;

  return (
    <div style={{ ...vars, position: 'relative', width: '100%', maxWidth: 900, margin: '0 auto', padding: 'clamp(8px, 2.5vw, 18px)', boxSizing: 'border-box', userSelect: 'none' }}>
      <style>{CSS}</style>
      <MasterDefs />
      <Backdrop calm={reduced} />

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44, color: PALETTE.mist, fontFamily: 'system-ui, sans-serif' }}>
        <span style={{ fontSize: 12, opacity: 0.9, minWidth: 0 }}>
          {freeInfo ? (
            <>
              Free spin {freeInfo.spin} · {freeInfo.left} left · <b style={{ color: PALETTE.amber }}>Drift ×{freeInfo.drift}</b>
            </>
          ) : (
            '1024 ways · lanterns up to ×5'
          )}
        </span>
        <span aria-live="polite" style={{ fontSize: 'clamp(13px, 3.4vw, 18px)', fontWeight: 800, color: PALETTE.amber, textAlign: 'center', textShadow: '0 2px 8px #000' }}>
          {message}
        </span>
        <button
          type="button"
          aria-pressed={musicOn}
          aria-label={musicOn ? 'Turn background music off' : 'Turn background music on'}
          onClick={() => duskwindAudio.setMusicOn(!musicOn)}
          style={{
            flex: 'none',
            minHeight: 36,
            padding: '0 12px',
            borderRadius: 999,
            border: `1px solid ${musicOn ? PALETTE.amber : '#ffffff40'}`,
            background: musicOn ? `${PALETTE.amber}22` : '#00000055',
            color: musicOn ? PALETTE.amber : PALETTE.mist,
            font: '800 12px system-ui, sans-serif',
            cursor: 'pointer',
            boxShadow: musicOn ? `0 0 12px ${PALETTE.amber}55` : 'none',
          }}
        >
          {musicOn ? '♪ Music on' : '♪ Music off'}
        </button>
      </div>

      <div
        role="img"
        aria-label="Duskwind Lanterns reels"
        style={{
          position: 'relative',
          aspectRatio: `${COLS} / ${ROWS}`,
          width: '100%',
          maxHeight: '62vh',
          margin: '0 auto',
          padding: '3%',
          boxSizing: 'border-box',
          borderRadius: 18,
          background: `linear-gradient(160deg, ${PALETTE.frame}ee, ${PALETTE.night}f2)`,
          border: `2px solid ${PALETTE.amber}88`,
          boxShadow: `0 0 0 1px ${PALETTE.teal}33 inset, 0 12px 40px #000a, 0 0 28px ${PALETTE.amber}33`,
        }}
      >
        {mode !== 'idle' && (
          <div
            className="dl-frameglow"
            style={{
              boxShadow: `0 0 26px 4px ${mode === 'free' ? PALETTE.rose : PALETTE.amber}aa, inset 0 0 22px ${mode === 'free' ? PALETTE.rose : PALETTE.amber}77`,
              border: `2px solid ${mode === 'free' ? PALETTE.rose : PALETTE.amber}`,
            }}
          />
        )}
        <div style={{ position: 'relative', width: '100%', height: '100%', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)`, gridAutoFlow: 'column', gap: '2%' }}>
          {grid.map((col, c) =>
            col.map((id, r) => {
              const k = cellKey(c, r);
              const isSpin = spinning[c]?.[r];
              const isWin = winCells?.has(k);
              const dim = winCells && !isWin;
              return (
                <div
                  key={k}
                  className="dl-cell"
                  style={{
                    background: (c + r) % 2 ? PALETTE.cellAlt : PALETTE.cell,
                    opacity: dim ? 0.4 : 1,
                    boxShadow: isWin ? `0 0 0 2px ${SYMBOL_KEY_COLOR[id] ?? PALETTE.amber}, 0 0 16px ${SYMBOL_KEY_COLOR[id] ?? PALETTE.amber}` : undefined,
                  }}
                >
                  {isSpin && !reduced ? (
                    <div className="dl-strip" style={{ animationDelay: `${-((c * 3 + r) % 5) * 40}ms` }}>
                      {[0, 1, 2].map((i) => (
                        <div key={i}>
                          <Glyph id={STRIP[(c * 4 + r * 2 + i) % STRIP.length]} />
                        </div>
                      ))}
                    </div>
                  ) : isSpin ? (
                    <div style={{ position: 'absolute', inset: 0, opacity: 0.25 }} />
                  ) : lanternAt.has(k) || id === 'dl_lantern' ? null : (
                    <>
                      {isWin && (
                        <div className="dl-halo" style={{ background: `radial-gradient(circle, ${SYMBOL_KEY_COLOR[id] ?? PALETTE.amber}66 0%, ${SYMBOL_KEY_COLOR[id] ?? PALETTE.amber}22 45%, transparent 72%)` }} />
                      )}
                      <div className={`${landed[c] ? 'dl-landed' : ''} ${isWin ? 'dl-win' : ''}`} style={{ position: 'absolute', inset: '6%' }}>
                        <Glyph id={id} />
                      </div>
                      {isWin && <div key={winPath?.id} className="dl-shine" />}
                    </>
                  )}
                </div>
              );
            })
          )}

          {/* Lanterns live on their own layer so they can glide between rows */}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {lanterns.map((l) => (
              <div
                key={l.key}
                style={{
                  position: 'absolute',
                  left: `${l.c * cellPct}%`,
                  top: 0,
                  width: `${cellPct}%`,
                  height: `${rowPct}%`,
                  transform: `translateY(${l.r * 100}%)`,
                  opacity: l.floating ? 0 : 1,
                  transition: reduced ? 'none' : `transform ${Math.round(u * 2)}ms cubic-bezier(.3,.7,.3,1), opacity ${Math.round(u * 2)}ms linear`,
                  padding: '1%',
                  boxSizing: 'border-box',
                }}
              >
                <div
                  className="dl-light"
                  style={{
                    // Brighter light as the multiplier grows
                    background: `radial-gradient(circle, ${PALETTE.amber}${['33', '44', '55', '66', '80'][l.mult - 1] ?? '55'} 0%, ${PALETTE.amber}1a 40%, transparent 68%)`,
                    mixBlendMode: 'screen',
                  }}
                />
                <div className={`${winCells?.has(cellKey(l.c, l.r)) ? 'dl-win' : 'dl-bob'}`} style={{ position: 'relative', width: '100%', height: '100%' }}>
                  <Glyph id="dl_lantern" mult={l.mult} />
                </div>
              </div>
            ))}
          </div>

          {/* Win glow: a light trail through the best win and sparks from every winning cell */}
          {winPath && (
            <svg key={winPath.id} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible', filter: `drop-shadow(0 0 6px ${winPath.color})` }}>
              <polyline className="dl-trail" points={winPath.points} pathLength={100} strokeDasharray="100" fill="none" stroke={winPath.color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity={0.9} />
              <polyline className="dl-trail" points={winPath.points} pathLength={100} strokeDasharray="100" fill="none" stroke="#ffffff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          {winCells && !reduced && (
            <div key={winPath?.id} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
              {[...winCells].slice(0, 20).flatMap((k) => {
                const [c, r] = k.split(':').map(Number);
                const color = SYMBOL_KEY_COLOR[grid[c]?.[r]] ?? PALETTE.amber;
                return [0, 1, 2, 3, 4].map((i) => {
                  const angle = (i / 5) * Math.PI * 2 + c + r;
                  return (
                    <span
                      key={`${k}-${i}`}
                      className="dl-spark"
                      style={{
                        left: `${(c + 0.5) * cellPct}%`,
                        top: `${(r + 0.5) * rowPct}%`,
                        background: color,
                        boxShadow: `0 0 8px ${color}`,
                        animationDelay: `${i * 40}ms`,
                        ['--dx' as string]: `${Math.round(Math.cos(angle) * 34)}px`,
                        ['--dy' as string]: `${Math.round(Math.sin(angle) * 34)}px`,
                      }}
                    />
                  );
                });
              })}
            </div>
          )}
        </div>

        {banner && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#05031099', borderRadius: 18 }}>
            <div style={{ textAlign: 'center', padding: '4%', animation: reduced ? undefined : `dl-pop ${Math.round(u * 2)}ms ease-out both` }}>
              <div style={{ fontFamily: 'system-ui, sans-serif', fontWeight: 900, fontSize: 'clamp(24px, 7vw, 54px)', color: PALETTE.amber, textShadow: `0 0 24px ${PALETTE.amber}88, 0 3px 0 #000` }}>{banner.title}</div>
              <div style={{ marginTop: 6, fontSize: 'clamp(12px, 3vw, 16px)', color: PALETTE.mist }}>{banner.sub}</div>
            </div>
          </div>
        )}

        {bigWin && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(circle, #ffb84d33, #050310cc 70%)', borderRadius: 18, overflow: 'hidden' }}>
            <div
              className="dl-rays"
              aria-hidden="true"
              style={{ background: `repeating-conic-gradient(${PALETTE.amber}33 0deg 10deg, transparent 10deg 24deg)`, maskImage: 'radial-gradient(circle, #000 20%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, #000 20%, transparent 68%)' }}
            />
            <div style={{ position: 'relative', textAlign: 'center', animation: reduced ? undefined : `dl-pop ${Math.round(u * 2)}ms ease-out both` }}>
              <div style={{ fontWeight: 900, fontSize: 'clamp(22px, 6vw, 46px)', color: PALETTE.rose, textShadow: '0 3px 0 #000', fontFamily: 'system-ui, sans-serif' }}>{bigWin.label}</div>
              <div style={{ fontWeight: 900, fontSize: 'clamp(34px, 11vw, 84px)', color: PALETTE.amber, textShadow: `0 0 30px ${PALETTE.amber}, 0 4px 0 #000`, fontFamily: 'system-ui, sans-serif', fontVariantNumeric: 'tabular-nums' }}>
                {fmt(bigWin.value)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
