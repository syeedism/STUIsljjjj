import { useMemo, useState } from 'react';
import type { SpinResult, Step } from './math';
import { COLS } from './math';
import { MASTER_DEFS, SYMBOL_ART, SYMBOL_KEY_COLOR, badgeMarkup } from './art';
import { PALETTE, WIN_TIERS } from './theme';
import { frostveinAudio } from './audio';
import { BigWin, Banner, FrameGlow, Glyph, Halo, HudBar, MasterDefs, Sparks, fmtX, kitCss, kitVars, tierOf, useReducedMotion, useScore, useSequence } from '../_kit/fx';

interface Props {
  result: SpinResult | null;
  turbo: boolean;
  muted?: boolean;
  onDone: () => void;
}

const P = 'fv';
const IDLE_GRID: string[][] = [
  ['fv_owl', 'fv_shard', 'fv_pine'],
  ['fv_moon', 'fv_fox', 'fv_wild', 'fv_rune', 'fv_flake'],
  ['fv_elk', 'fv_aurora', 'fv_shard', 'fv_hare'],
  ['fv_rune', 'fv_owl', 'fv_moon', 'fv_pine', 'fv_fox', 'fv_flake'],
  ['fv_hare', 'fv_wild', 'fv_shard', 'fv_elk'],
  ['fv_flake', 'fv_pine', 'fv_owl', 'fv_moon', 'fv_rune'],
];
const IDLE_MULTS: Record<string, number> = { '1:2': 3, '4:1': 2 };
const STRIP = ['fv_owl', 'fv_shard', 'fv_fox', 'fv_pine', 'fv_elk', 'fv_flake', 'fv_hare', 'fv_rune', 'fv_moon'];
const key = (c: number, r: number) => `${c}:${r}`;

function Backdrop({ calm }: { calm: boolean }) {
  const flakes = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ left: `${(i * 37) % 100}%`, size: 2 + (i % 3), bars: 4 + (i % 4), delay: -i * 0.7 })), []);
  const beat = frostveinAudio.beatMs;
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 18 }}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <linearGradient id="fv-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#02071a" />
            <stop offset="0.6" stopColor={PALETTE.night} />
            <stop offset="1" stopColor={PALETTE.ice} />
          </linearGradient>
          <linearGradient id="fv-band" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={PALETTE.aurora} stopOpacity="0" />
            <stop offset="0.4" stopColor={PALETTE.aurora} stopOpacity="0.55" />
            <stop offset="0.7" stopColor={PALETTE.violet} stopOpacity="0.45" />
            <stop offset="1" stopColor={PALETTE.violet} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="url(#fv-sky)" />
        {Array.from({ length: 36 }, (_, i) => (
          <circle key={i} cx={(i * 113) % 400} cy={(i * 47) % 140} r={i % 6 === 0 ? 1.2 : 0.6} fill={PALETTE.snow} opacity={0.3 + (i % 3) * 0.2} />
        ))}
        <g className={calm ? undefined : 'fv-flicker'}>
          <path d="M-20 90 C60 40 120 110 200 70 C270 36 330 90 420 50 L420 80 C330 120 270 66 200 104 C120 140 60 74 -20 124 Z" fill="url(#fv-band)" />
          <path d="M-20 130 C80 96 150 150 230 120 C300 96 350 130 420 110 L420 126 C350 146 300 112 230 138 C150 166 80 116 -20 150 Z" fill="url(#fv-band)" opacity="0.6" />
        </g>
        <path d="M0 220 L50 170 L80 196 L130 140 L180 200 L230 160 L280 206 L330 150 L370 190 L400 170 L400 300 L0 300 Z" fill="#14325c" />
        <path d="M130 140 L150 168 L138 166 L122 180 Z M330 150 L346 176 L334 172 L318 186 Z" fill="#e6f4ff" opacity="0.7" />
        <path d="M0 246 L70 226 L140 244 L220 222 L300 240 L400 226 L400 300 L0 300 Z" fill="#0b2242" />
      </svg>
      {!calm &&
        flakes.map((f, i) => (
          <span
            key={i}
            className="fv-float"
            style={{
              left: f.left,
              top: '-4%',
              width: f.size,
              height: f.size,
              borderRadius: '50%',
              background: PALETTE.snow,
              ['--dy' as string]: '340px',
              ['--dx' as string]: `${(i % 5) * 8 - 16}px`,
              animationDuration: `${Math.round(beat * 4 * f.bars)}ms`,
              animationDelay: `${Math.round(beat * 4 * f.delay)}ms`,
            }}
          />
        ))}
    </div>
  );
}

export default function Board({ result, turbo, muted = false, onDone }: Props) {
  const [grid, setGrid] = useState<string[][]>(IDLE_GRID);
  const [mults, setMults] = useState<Record<string, number>>(IDLE_MULTS);
  const [spinning, setSpinning] = useState<boolean[]>(() => IDLE_GRID.map(() => false));
  const [landed, setLanded] = useState<boolean[]>(() => IDLE_GRID.map(() => false));
  const [growing, setGrowing] = useState<Set<number>>(new Set());
  const [winCells, setWinCells] = useState<Set<string> | null>(null);
  const [ways, setWays] = useState(IDLE_GRID.reduce((a, c) => a * c.length, 1));
  const [message, setMessage] = useState('Ice wilds multiply each other on every way');
  const [freeInfo, setFreeInfo] = useState<{ spin: number; left: number } | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const [bigWin, setBigWin] = useState<{ label: string; value: number } | null>(null);
  const [mode, setMode] = useState<'idle' | 'free'>('idle');
  const [sparkSeed, setSparkSeed] = useState(0);
  const reduced = useReducedMotion();
  const audio = frostveinAudio;
  useScore(audio, muted, result);

  useSequence(
    result,
    () => audio.eighthMs * (turbo ? 0.5 : 1) * (reduced ? 0.6 : 1),
    async ({ wait, waitMs }, res) => {
      setBigWin(null);
      setBanner(null);
      setWinCells(null);
      await waitMs(audio.msToNextEighth());

      const showWins = async (step: Step) => {
        if (!step.wins.length) return;
        setWinCells(new Set(step.wins.flatMap((w) => w.cells.map(([c, r]) => key(c, r)))));
        setSparkSeed((s) => s + 1);
        audio.cue('win_glow');
        const best = [...step.wins].sort((a, b) => b.multiple - a.multiple)[0];
        const wild = best.wildFactor > 1 ? ` · wilds ×${+best.wildFactor.toFixed(2)}` : '';
        setMessage(`${step.wins.length > 1 ? `${step.wins.length} wins` : `${best.ways.toLocaleString('en-US')} way${best.ways > 1 ? 's' : ''}`}${wild} · ${fmtX(step.stepMultiple)}`);
        const tier = tierOf(WIN_TIERS, step.stepMultiple);
        if (tier) audio.cue(tier === 'tier4' ? 'tier3' : tier);
        await wait(tier === 'tier3' || tier === 'tier4' ? 6 : 4);
        setWinCells(null);
      };

      const spinStep = async (step: Step, isFree: boolean) => {
        audio.setState(isFree ? 'bonus' : 'spin');
        audio.cue('spin_start');
        setMessage(isFree ? `Free spin ${step.freeSpin}` : 'Good luck');
        if (step.grew?.length) {
          // Reels grow taller before they spin, and never shrink during the round
          setGrowing(new Set(step.grew));
          step.grew.forEach((c, i) => audio.cue('reel_grow', c + i));
        }
        setLanded(Array(COLS).fill(false));
        setSpinning(Array(COLS).fill(true));
        await wait(4);
        let auroras = 0;
        const m: Record<string, number> = {};
        for (const w of step.wilds) m[key(w.c, w.r)] = w.mult;
        for (let c = 0; c < COLS; c++) {
          setGrid((g) => g.map((col, ci) => (ci === c ? step.grid[c] : col)));
          setMults((old) => {
            const next: Record<string, number> = {};
            for (const [k, v] of Object.entries(old)) if (Number(k.split(':')[0]) !== c) next[k] = v;
            for (const [k, v] of Object.entries(m)) if (Number(k.split(':')[0]) === c) next[k] = v;
            return next;
          });
          setSpinning((s) => s.map((v, ci) => (ci === c ? false : v)));
          setLanded((l) => l.map((v, ci) => (ci === c ? true : v)));
          audio.cue('reel_stop', c);
          const wilds = step.wilds.filter((w) => w.c === c);
          if (wilds.length) {
            audio.cue('wild_land', c);
            audio.cue('wild_mult', Math.max(...wilds.map((w) => w.mult)));
          }
          const n = step.grid[c].filter((s) => s === 'fv_aurora').length;
          if (n) {
            auroras += n;
            audio.cue('aurora_land', auroras);
          }
          if (c < COLS - 1) await wait(1);
        }
        setGrowing(new Set());
        setWays(step.ways);
        await wait(1);
        await showWins(step);
      };

      for (const step of res.steps) {
        const isFree = step.freeSpin !== null;
        if (isFree) setFreeInfo({ spin: step.freeSpin!, left: step.freeSpinsRemaining ?? 0 });
        if (step.event === 'spin' || step.event === 'fs_spin') await spinStep(step, isFree);
        else if (step.event === 'fs_trigger') {
          audio.setState('bonus');
          setMode('free');
          setWinCells(new Set((step.scatters ?? []).map(([c, r]) => key(c, r))));
          setSparkSeed((s) => s + 1);
          audio.cue('fs_trigger');
          setBanner({ title: `${step.freeSpinsRemaining} Free Spins`, sub: 'Reels only grow from here, and ice wilds land more often' });
          setFreeInfo({ spin: 0, left: step.freeSpinsRemaining ?? 0 });
          await wait(10);
          setBanner(null);
          setWinCells(null);
        }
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
      setMessage(total > 0 ? `You won ${fmtX(total)}` : 'Ice wilds multiply each other on every way');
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
        return { x: (c + 0.5) * colPct, y: ((r + 0.5) * 100) / h, color: SYMBOL_KEY_COLOR[grid[c]?.[r]] ?? PALETTE.aurora };
      })
    : [];

  return (
    <div style={{ ...kitVars(P, audio.eighthMs, turbo), position: 'relative', width: '100%', maxWidth: 900, margin: '0 auto', padding: 'clamp(8px, 2.5vw, 18px)', boxSizing: 'border-box', userSelect: 'none' }}>
      <style>{kitCss(P)}</style>
      <MasterDefs defs={MASTER_DEFS} />
      <Backdrop calm={reduced} />
      <HudBar
        accent={PALETTE.aurora}
        text={PALETTE.snow}
        message={message}
        left={
          <>
            <b style={{ color: PALETTE.frost }}>{ways.toLocaleString('en-US')}</b> ways
            {freeInfo && (
              <>
                {' '}· Free spin {freeInfo.spin} · {freeInfo.left} left
              </>
            )}
          </>
        }
      />
      <div
        role="img"
        aria-label={`Frostvein Ways reels, ${ways.toLocaleString('en-US')} ways`}
        style={{
          position: 'relative',
          aspectRatio: '6 / 4.6',
          width: '100%',
          maxHeight: '62vh',
          margin: '0 auto',
          padding: '3%',
          boxSizing: 'border-box',
          borderRadius: 18,
          background: `linear-gradient(170deg, ${PALETTE.frame}e6, ${PALETTE.night}f2)`,
          border: `2px solid ${PALETTE.frost}88`,
          boxShadow: `0 0 0 1px ${PALETTE.aurora}33 inset, 0 12px 40px #000a, 0 0 28px ${PALETTE.aurora}33`,
        }}
      >
        {mode !== 'idle' && <FrameGlow p={P} color={PALETTE.violet} />}
        <div style={{ position: 'relative', width: '100%', height: '100%', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gap: '1.6%' }}>
          {grid.map((col, c) => (
            <div
              key={c}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                minHeight: 0,
                borderRadius: 10,
                boxShadow: growing.has(c) ? `0 0 18px ${PALETTE.aurora}, inset 0 0 12px ${PALETTE.aurora}88` : undefined,
                transition: 'box-shadow 200ms linear',
              }}
            >
              {spinning[c] ? (
                <div className="fv-cell" style={{ flex: 1, background: PALETTE.cell }}>
                  {!reduced && (
                    <div className="fv-strip" style={{ animationDelay: `${-c * 45}ms` }}>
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
                  const color = SYMBOL_KEY_COLOR[id] ?? PALETTE.aurora;
                  const mult = id === 'fv_wild' ? mults[k] : undefined;
                  return (
                    <div
                      key={k}
                      className="fv-cell"
                      style={{
                        flex: 1,
                        minHeight: 0,
                        background: (c + r) % 2 ? PALETTE.cellAlt : PALETTE.cell,
                        opacity: winCells && !isWin ? 0.4 : 1,
                        boxShadow: isWin ? `0 0 0 2px ${color}, 0 0 16px ${color}` : mult ? `inset 0 0 14px ${PALETTE.frost}66` : undefined,
                      }}
                    >
                      {(isWin || mult) && <Halo p={P} color={mult ? PALETTE.aurora : color} />}
                      <div className={`${landed[c] ? 'fv-landed' : ''} ${isWin ? 'fv-win' : ''}`} style={{ position: 'absolute', inset: '5%' }}>
                        <Glyph html={SYMBOL_ART[id] + (mult ? badgeMarkup(mult) : '')} />
                      </div>
                      {isWin && <div key={sparkSeed} className="fv-shine" />}
                    </div>
                  );
                })
              )}
            </div>
          ))}
          {winCells && !reduced && <Sparks p={P} points={sparkPoints} seed={sparkSeed} />}
        </div>
        {banner && <Banner p={P} title={banner.title} sub={banner.sub} color={PALETTE.aurora} text={PALETTE.snow} reduced={reduced} u={u} />}
        {bigWin && <BigWin p={P} label={bigWin.label} value={fmtX(bigWin.value)} color={PALETTE.aurora} second={PALETTE.violet} reduced={reduced} u={u} />}
      </div>
    </div>
  );
}
