import { useMemo, useState } from 'react';
import type { SpinResult, Step } from './math';
import { COLS } from './math';
import { MASTER_DEFS, SYMBOL_ART, SYMBOL_KEY_COLOR } from './art';
import { PALETTE, WIN_TIERS } from './theme';
import { reeflineAudio } from './audio';
import { BigWin, Banner, FrameGlow, Glyph, Halo, HudBar, MasterDefs, Sparks, fmtX, kitCss, kitVars, tierOf, useReducedMotion, useScore, useSequence } from '../_kit/fx';

interface Props {
  result: SpinResult | null;
  turbo: boolean;
  muted?: boolean;
  onDone: () => void;
}

const P = 'rr';
const IDLE_GRID: string[][] = [
  ['rr_turtle', 'rr_conch', 'rr_kelp', 'rr_scallop'],
  ['rr_coral', 'rr_seahorse', 'rr_pearl', 'rr_dollar', 'rr_angelfish'],
  ['rr_scallop', 'rr_chest', 'rr_starfish'],
  ['rr_kelp', 'rr_turtle', 'rr_dollar', 'rr_conch', 'rr_coral', 'rr_seahorse'],
  ['rr_angelfish', 'rr_scallop', 'rr_kelp', 'rr_pearl'],
  ['rr_starfish', 'rr_coral', 'rr_conch', 'rr_turtle', 'rr_dollar'],
];
const STRIP = ['rr_turtle', 'rr_conch', 'rr_seahorse', 'rr_kelp', 'rr_angelfish', 'rr_scallop', 'rr_starfish', 'rr_coral', 'rr_dollar'];
const key = (c: number, r: number) => `${c}:${r}`;
const waysText = (n: number) => n.toLocaleString('en-US');

function Backdrop({ calm }: { calm: boolean }) {
  const bubbles = useMemo(
    () => Array.from({ length: 12 }, (_, i) => ({ left: `${4 + ((i * 41) % 92)}%`, size: 4 + (i % 4) * 3, bars: 3 + (i % 4), delay: -i * 0.9 })),
    []
  );
  const beat = reeflineAudio.beatMs;
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 18 }}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <linearGradient id="rr-sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d8fb0" />
            <stop offset="0.35" stopColor={PALETTE.lagoon} />
            <stop offset="1" stopColor={PALETTE.deep} />
          </linearGradient>
          <linearGradient id="rr-ray" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff1b8" stopOpacity="0.35" />
            <stop offset="1" stopColor="#fff1b8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="url(#rr-sea)" />
        {[40, 120, 210, 300, 360].map((x, i) => (
          <path key={x} className={calm ? undefined : 'rr-flicker'} d={`M${x} 0 L${x + 40 + i * 6} 0 L${x - 30 + i * 10} 260 L${x - 60} 260 Z`} fill="url(#rr-ray)" />
        ))}
        <path d="M0 262 C60 246 120 270 200 256 C280 244 340 266 400 252 L400 300 L0 300 Z" fill="#e8c98a" opacity="0.5" />
        <path d="M0 274 C80 262 160 284 240 270 C310 260 360 280 400 272 L400 300 L0 300 Z" fill="#c9a266" opacity="0.6" />
        <g fill="#ff7a59" opacity="0.55">
          <path d="M30 270 L30 236 C22 230 18 220 20 210 L26 212 C26 222 30 226 34 228 L34 206 L40 206 L40 226 C46 222 48 214 48 204 L54 206 C54 222 46 232 40 236 L40 270 Z" />
          <path d="M352 268 L352 230 C344 222 342 210 346 200 L352 204 C350 214 354 220 358 222 L358 200 L364 200 L364 268 Z" />
        </g>
        <g fill="#2f9e6e" opacity="0.6">
          <path d="M90 272 C80 250 96 238 88 220 C84 206 92 196 98 190 C96 204 102 214 106 226 C112 244 98 256 102 272 Z" />
          <path d="M300 272 C292 254 306 242 300 226 C298 216 304 208 308 204 C308 216 312 224 314 234 C318 250 306 260 310 272 Z" />
        </g>
      </svg>
      {!calm &&
        bubbles.map((b, i) => (
          <span
            key={i}
            className="rr-float"
            style={{
              left: b.left,
              bottom: '-4%',
              width: b.size,
              height: b.size,
              borderRadius: '50%',
              border: '1.5px solid #ffffffaa',
              background: 'radial-gradient(circle at 30% 30%, #ffffffcc, #ffffff22 60%)',
              animationDuration: `${Math.round(beat * 4 * b.bars)}ms`,
              animationDelay: `${Math.round(beat * 4 * b.delay)}ms`,
            }}
          />
        ))}
    </div>
  );
}

export default function Board({ result, turbo, muted = false, onDone }: Props) {
  const [grid, setGrid] = useState<string[][]>(IDLE_GRID);
  const [spinning, setSpinning] = useState<boolean[]>(() => IDLE_GRID.map(() => false));
  const [landed, setLanded] = useState<boolean[]>(() => IDLE_GRID.map(() => false));
  const [dropKey, setDropKey] = useState<number[]>(() => IDLE_GRID.map(() => 0));
  const [winCells, setWinCells] = useState<Set<string> | null>(null);
  const [bursting, setBursting] = useState<Set<string> | null>(null);
  const [ways, setWays] = useState(IDLE_GRID.reduce((a, c) => a * c.length, 1));
  const [mult, setMult] = useState(1);
  const [message, setMessage] = useState('Reels shift from 2 to 7 rows every spin');
  const [freeInfo, setFreeInfo] = useState<{ spin: number; left: number } | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const [bigWin, setBigWin] = useState<{ label: string; value: number } | null>(null);
  const [mode, setMode] = useState<'idle' | 'tumble' | 'free'>('idle');
  const [sparkSeed, setSparkSeed] = useState(0);
  const reduced = useReducedMotion();
  const audio = reeflineAudio;
  useScore(audio, muted, result);

  useSequence(
    result,
    () => audio.eighthMs * (turbo ? 0.5 : 1) * (reduced ? 0.6 : 1),
    async ({ wait, waitMs }, res) => {
      setBigWin(null);
      setBanner(null);
      setWinCells(null);
      setBursting(null);
      await waitMs(audio.msToNextEighth());
      let prev: Step | null = null;

      const showWins = async (step: Step) => {
        if (!step.wins.length) return;
        setWinCells(new Set(step.wins.flatMap((w) => w.cells.map(([c, r]) => key(c, r)))));
        setSparkSeed((s) => s + 1);
        audio.cue('win_glow');
        const best = [...step.wins].sort((a, b) => b.multiple - a.multiple)[0];
        const multText = step.mult > 1 ? ` · ×${step.mult}` : '';
        setMessage(`${step.wins.length > 1 ? `${step.wins.length} wins` : `${best.ways.toLocaleString('en-US')} way${best.ways > 1 ? 's' : ''}`}${multText} · ${fmtX(step.stepMultiple)}`);
        const tier = tierOf(WIN_TIERS, step.stepMultiple);
        if (tier) audio.cue(tier === 'tier4' ? 'tier3' : tier);
        await wait(tier === 'tier3' || tier === 'tier4' ? 6 : 4);
        if (step.burst) {
          setBursting(new Set(step.burst.map(([c, r]) => key(c, r))));
          audio.cue('burst');
          await wait(2);
        }
        setWinCells(null);
      };

      for (const step of res.steps) {
        const isFree = step.freeSpin !== null;
        if (isFree) setFreeInfo({ spin: step.freeSpin!, left: step.freeSpinsRemaining ?? 0 });
        if (step.event === 'spin' || step.event === 'fs_spin') {
          audio.setState(isFree ? 'bonus' : 'spin');
          setMode(isFree ? 'free' : 'idle');
          setMult(step.mult);
          audio.cue('spin_start');
          setMessage(isFree ? `Free spin ${step.freeSpin}` : 'Good luck');
          setLanded(Array(COLS).fill(false));
          setSpinning(Array(COLS).fill(true));
          await wait(4);
          let chests = 0;
          for (let c = 0; c < COLS; c++) {
            setGrid((g) => g.map((col, ci) => (ci === c ? step.grid[c] : col)));
            setSpinning((s) => s.map((v, ci) => (ci === c ? false : v)));
            setLanded((l) => l.map((v, ci) => (ci === c ? true : v)));
            audio.cue('reel_stop', c);
            if (step.grid[c].includes('rr_pearl')) audio.cue('pearl_land', c);
            const n = step.grid[c].filter((s) => s === 'rr_chest').length;
            if (n) {
              chests += n;
              audio.cue('chest_land', chests);
            }
            if (c < COLS - 1) await wait(1);
          }
          setWays(step.ways);
          await wait(1);
          await showWins(step);
        } else if (step.event === 'tumble') {
          audio.setState(isFree ? 'bonus' : 'feature');
          if (!isFree) setMode('tumble');
          const hit = new Set((prev?.burst ?? []).map(([c]) => c));
          setBursting(null);
          setLanded(Array(COLS).fill(false));
          setGrid(step.grid);
          setDropKey((d) => d.map((v, c) => (hit.has(c) ? v + 1 : v)));
          audio.cue('tumble_drop');
          if (isFree && prev && step.mult !== prev.mult) audio.cue('mult_up', step.mult);
          setMult(step.mult);
          setMessage(isFree ? `Tumble · multiplier ×${step.mult}` : 'Tumble');
          await wait(2);
          await showWins(step);
        } else if (step.event === 'fs_trigger') {
          audio.setState('bonus');
          setMode('free');
          setWinCells(new Set((step.scatters ?? []).map(([c, r]) => key(c, r))));
          setSparkSeed((s) => s + 1);
          audio.cue('fs_trigger');
          setBanner({ title: `${step.freeSpinsRemaining} Free Spins`, sub: 'Every tumble adds +1 to the multiplier, and it never resets' });
          setFreeInfo({ spin: 0, left: step.freeSpinsRemaining ?? 0 });
          await wait(10);
          setBanner(null);
          setWinCells(null);
        }
        prev = step;
      }

      const total = res.totalMultiple;
      if (res.steps.some((s) => s.event === 'fs_trigger')) {
        audio.cue('fs_end');
        setBanner({ title: 'Free Spins Complete', sub: `Total win ${fmtX(total)}` });
        await wait(6);
        setBanner(null);
      }
      const tier = tierOf(WIN_TIERS, total);
      if (tier === 'tier3' || tier === 'tier4') {
        audio.cue(tier);
        const label = WIN_TIERS.find((t) => t.id === tier)!.label;
        const n = reduced ? 1 : 16;
        for (let i = 1; i <= n; i++) {
          setBigWin({ label, value: (total * i) / n });
          await wait(0.5);
        }
        await wait(6);
        setBigWin(null);
      }
      setFreeInfo(null);
      setMode('idle');
      setMult(1);
      setMessage(total > 0 ? `You won ${fmtX(total)}` : 'Reels shift from 2 to 7 rows every spin');
      audio.setState('idle');
    },
    onDone
  );

  const u = audio.eighthMs * (turbo ? 0.5 : 1);
  const colPct = 100 / COLS;
  const sparkPoints = winCells
    ? [...winCells].map((k) => {
        const [c, r] = k.split(':').map(Number);
        const h = grid[c]?.length || 1;
        return { x: (c + 0.5) * colPct, y: ((r + 0.5) * 100) / h, color: SYMBOL_KEY_COLOR[grid[c]?.[r]] ?? PALETTE.aqua };
      })
    : [];

  return (
    <div style={{ ...kitVars(P, audio.eighthMs, turbo), position: 'relative', width: '100%', maxWidth: 900, margin: '0 auto', padding: 'clamp(8px, 2.5vw, 18px)', boxSizing: 'border-box', userSelect: 'none' }}>
      <style>{kitCss(P)}</style>
      <MasterDefs defs={MASTER_DEFS} />
      <Backdrop calm={reduced} />
      <HudBar
        accent={PALETTE.aqua}
        text={PALETTE.pearl}
        message={message}
        left={
          <>
            <b style={{ color: PALETTE.sun }}>{waysText(ways)}</b> ways
            {freeInfo && (
              <>
                {' '}· Free spin {freeInfo.spin} · {freeInfo.left} left · <b style={{ color: PALETTE.coral }}>×{mult}</b>
              </>
            )}
          </>
        }
      />
      <div
        role="img"
        aria-label={`Reefline Rush reels, ${waysText(ways)} ways`}
        style={{
          position: 'relative',
          aspectRatio: '6 / 4.6',
          width: '100%',
          maxHeight: '62vh',
          margin: '0 auto',
          padding: '3%',
          boxSizing: 'border-box',
          borderRadius: 18,
          background: `linear-gradient(170deg, ${PALETTE.frame}e6, ${PALETTE.deep}f2)`,
          border: `2px solid ${PALETTE.aqua}88`,
          boxShadow: `0 0 0 1px ${PALETTE.sun}33 inset, 0 12px 40px #000a, 0 0 28px ${PALETTE.aqua}33`,
        }}
      >
        {mode !== 'idle' && <FrameGlow p={P} color={mode === 'free' ? PALETTE.coral : PALETTE.aqua} />}
        <div style={{ position: 'relative', width: '100%', height: '100%', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gap: '1.6%' }}>
          {grid.map((col, c) => (
            <div key={c} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 4, minHeight: 0 }}>
              {spinning[c] ? (
                <div className="rr-cell" style={{ flex: 1, background: PALETTE.cell }}>
                  {!reduced && (
                    <div className="rr-strip" style={{ animationDelay: `${-c * 45}ms` }}>
                      {[0, 1, 2].map((i) => (
                        <div key={i}>
                          <Glyph html={SYMBOL_ART[STRIP[(c * 3 + i) % STRIP.length]]} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                col.map((id, r) => {
                  const k = key(c, r);
                  const isWin = winCells?.has(k);
                  const color = SYMBOL_KEY_COLOR[id] ?? PALETTE.aqua;
                  return (
                    <div
                      key={`${k}-${dropKey[c]}`}
                      className="rr-cell"
                      style={{
                        flex: 1,
                        minHeight: 0,
                        background: (c + r) % 2 ? PALETTE.cellAlt : PALETTE.cell,
                        opacity: winCells && !isWin ? 0.4 : 1,
                        boxShadow: isWin ? `0 0 0 2px ${color}, 0 0 16px ${color}` : undefined,
                      }}
                    >
                      {isWin && <Halo p={P} color={color} />}
                      <div
                        className={`${bursting?.has(k) ? 'rr-burst' : dropKey[c] && !landed[c] ? 'rr-drop' : landed[c] ? 'rr-landed' : ''} ${isWin && !bursting ? 'rr-win' : ''}`}
                        style={{ position: 'absolute', inset: '5%', ['--from' as string]: `-${(r + 1) * 100}%` }}
                      >
                        <Glyph html={SYMBOL_ART[id]} />
                      </div>
                      {isWin && <div key={sparkSeed} className="rr-shine" />}
                      {bursting?.has(k) && <div className="rr-ring" style={{ border: `3px solid ${color}` }} />}
                    </div>
                  );
                })
              )}
            </div>
          ))}
          {winCells && !reduced && <Sparks p={P} points={sparkPoints} seed={sparkSeed} />}
        </div>
        {banner && <Banner p={P} title={banner.title} sub={banner.sub} color={PALETTE.sun} text={PALETTE.pearl} reduced={reduced} u={u} />}
        {bigWin && <BigWin p={P} label={bigWin.label} value={fmtX(bigWin.value)} color={PALETTE.sun} second={PALETTE.aqua} reduced={reduced} u={u} />}
      </div>
    </div>
  );
}
