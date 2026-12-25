import { useMemo, useState } from 'react';
import type { Nova, SpinResult, Step } from './math';
import { COLS, ROWS } from './math';
import { MASTER_DEFS, SYMBOL_ART, SYMBOL_KEY_COLOR, novaMarkup } from './art';
import { PALETTE, WIN_TIERS } from './theme';
import { starfallAudio } from './audio';
import { BigWin, Banner, FrameGlow, Glyph, Halo, HudBar, MasterDefs, Sparks, fmtX, kitCss, kitVars, tierOf, useReducedMotion, useScore, useSequence } from '../_kit/fx';

interface Props {
  result: SpinResult | null;
  turbo: boolean;
  muted?: boolean;
  onDone: () => void;
}

const P = 'sf';
const IDLE_GRID: string[][] = [
  ['sf_sun', 'sf_shard_violet', 'sf_shard_blue', 'sf_moon', 'sf_shard_gold'],
  ['sf_shard_green', 'sf_planet', 'sf_nova', 'sf_shard_rose', 'sf_shard_violet'],
  ['sf_shard_blue', 'sf_shard_gold', 'sf_telescope', 'sf_astrolabe', 'sf_shard_green'],
  ['sf_moon', 'sf_shard_rose', 'sf_shard_violet', 'sf_shard_blue', 'sf_sun'],
  ['sf_shard_gold', 'sf_nova', 'sf_shard_green', 'sf_planet', 'sf_shard_rose'],
  ['sf_telescope', 'sf_shard_blue', 'sf_shard_violet', 'sf_shard_gold', 'sf_moon'],
];
const IDLE_NOVAS: Nova[] = [
  { c: 1, r: 2, value: 5 },
  { c: 4, r: 1, value: 25 },
];
const STRIP = ['sf_sun', 'sf_shard_violet', 'sf_planet', 'sf_shard_blue', 'sf_telescope', 'sf_shard_green', 'sf_moon', 'sf_shard_rose', 'sf_shard_gold'];
const key = (c: number, r: number) => `${c}:${r}`;

function Backdrop({ calm }: { calm: boolean }) {
  const comets = useMemo(() => Array.from({ length: 5 }, (_, i) => ({ left: `${10 + i * 19}%`, bars: 4 + (i % 3) * 2, delay: -i * 1.7 })), []);
  const beat = starfallAudio.beatMs;
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 18 }}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <radialGradient id="sf-space" cx="0.7" cy="0.3" r="0.9">
            <stop offset="0" stopColor="#3a1f7a" />
            <stop offset="0.5" stopColor={PALETTE.nebula} />
            <stop offset="1" stopColor={PALETTE.void} />
          </radialGradient>
          <radialGradient id="sf-cloud" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor={PALETTE.nova} stopOpacity="0.35" />
            <stop offset="1" stopColor={PALETTE.nova} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="300" fill="url(#sf-space)" />
        <ellipse cx="300" cy="80" rx="140" ry="70" fill="url(#sf-cloud)" className={calm ? undefined : 'sf-flicker'} />
        <ellipse cx="80" cy="200" rx="120" ry="60" fill="url(#sf-cloud)" opacity="0.6" />
        {Array.from({ length: 60 }, (_, i) => (
          <circle key={i} cx={(i * 131) % 400} cy={(i * 71) % 300} r={i % 7 === 0 ? 1.4 : 0.6} fill={i % 5 === 0 ? PALETTE.starlight : PALETTE.white} opacity={0.3 + (i % 4) * 0.18} />
        ))}
        <path d="M170 300 L186 150 L200 90 L214 150 L230 300 Z" fill="#241b5e" />
        <path d="M200 90 L214 150 L200 160 Z" fill="#6f5fe0" opacity="0.6" />
        <circle cx="200" cy="86" r="6" fill={PALETTE.starlight} opacity="0.9" />
      </svg>
      {!calm &&
        comets.map((m, i) => (
          <span
            key={i}
            className="sf-float"
            style={{
              left: m.left,
              top: '-6%',
              width: 3,
              height: 3,
              borderRadius: '50%',
              background: PALETTE.white,
              boxShadow: `0 0 8px ${PALETTE.starlight}, -14px -14px 0 -1px ${PALETTE.starlight}55`,
              ['--dx' as string]: '-180px',
              ['--dy' as string]: '320px',
              animationDuration: `${Math.round(beat * 4 * m.bars)}ms`,
              animationDelay: `${Math.round(beat * 4 * m.delay)}ms`,
            }}
          />
        ))}
    </div>
  );
}

export default function Board({ result, turbo, muted = false, onDone }: Props) {
  const [grid, setGrid] = useState<string[][]>(IDLE_GRID);
  const [novas, setNovas] = useState<Nova[]>(IDLE_NOVAS);
  const [spinning, setSpinning] = useState<boolean[]>(() => IDLE_GRID.map(() => false));
  const [landed, setLanded] = useState<boolean[]>(() => IDLE_GRID.map(() => false));
  const [dropKey, setDropKey] = useState<number[]>(() => IDLE_GRID.map(() => 0));
  const [winCells, setWinCells] = useState<Set<string> | null>(null);
  const [bursting, setBursting] = useState<Set<string> | null>(null);
  const [charging, setCharging] = useState(false);
  const [novaBadge, setNovaBadge] = useState<string | null>(null);
  const [totalMult, setTotalMult] = useState<number | null>(null);
  const [message, setMessage] = useState('8 or more anywhere pays');
  const [freeInfo, setFreeInfo] = useState<{ spin: number; left: number } | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const [bigWin, setBigWin] = useState<{ label: string; value: number } | null>(null);
  const [mode, setMode] = useState<'idle' | 'tumble' | 'free'>('idle');
  const [sparkSeed, setSparkSeed] = useState(0);
  const reduced = useReducedMotion();
  const audio = starfallAudio;
  useScore(audio, muted, result);

  useSequence(
    result,
    () => audio.eighthMs * (turbo ? 0.5 : 1) * (reduced ? 0.6 : 1),
    async ({ wait, waitMs }, res) => {
      setBigWin(null);
      setBanner(null);
      setWinCells(null);
      setBursting(null);
      setNovaBadge(null);
      await waitMs(audio.msToNextEighth());
      let prev: Step | null = null;

      const showWins = async (step: Step) => {
        if (!step.wins.length) return;
        setWinCells(new Set(step.wins.flatMap((w) => w.cells.map(([c, r]) => key(c, r)))));
        setSparkSeed((s) => s + 1);
        audio.cue('win_glow');
        const best = [...step.wins].sort((a, b) => b.multiple - a.multiple)[0];
        setMessage(`${step.wins.length > 1 ? `${step.wins.length} wins` : `${best.count} anywhere`} · ${fmtX(step.stepMultiple)}`);
        const tier = tierOf(WIN_TIERS, step.stepMultiple);
        if (tier) audio.cue(tier === 'tier4' ? 'tier3' : tier);
        await wait(tier === 'tier3' || tier === 'tier4' ? 5 : 3);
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
          audio.cue('spin_start');
          setMessage(isFree ? `Free spin ${step.freeSpin}` : 'Good luck');
          setLanded(Array(COLS).fill(false));
          setSpinning(Array(COLS).fill(true));
          setNovas([]);
          await wait(4);
          let astro = 0;
          for (let c = 0; c < COLS; c++) {
            setGrid((g) => g.map((col, ci) => (ci === c ? step.grid[c] : col)));
            setNovas((n) => [...n.filter((x) => x.c !== c), ...step.novas.filter((x) => x.c === c)]);
            setSpinning((s) => s.map((v, ci) => (ci === c ? false : v)));
            setLanded((l) => l.map((v, ci) => (ci === c ? true : v)));
            audio.cue('reel_stop', c);
            for (const n of step.novas.filter((x) => x.c === c)) audio.cue('nova_land', n.value);
            const a = step.grid[c].filter((s) => s === 'sf_astrolabe').length;
            if (a) {
              astro += a;
              audio.cue('astrolabe_land', astro);
            }
            if (c < COLS - 1) await wait(1);
          }
          await wait(1);
          await showWins(step);
        } else if (step.event === 'tumble') {
          audio.setState(isFree ? 'bonus' : 'feature');
          if (!isFree) setMode('tumble');
          const hit = new Set((prev?.burst ?? []).map(([c]) => c));
          setBursting(null);
          setLanded(Array(COLS).fill(false));
          setGrid(step.grid);
          setNovas(step.novas);
          setDropKey((d) => d.map((v, c) => (hit.has(c) ? v + 1 : v)));
          audio.cue('tumble_drop');
          for (const n of step.novas) if (hit.has(n.c) && !(prev?.novas ?? []).some((p) => p.c === n.c && p.value === n.value)) audio.cue('nova_land', n.value);
          setMessage('Tumble');
          await wait(2);
          await showWins(step);
        } else if (step.event === 'nova') {
          // Every nova charges, adds up, and multiplies the spin's win
          setCharging(true);
          audio.cue('nova_charge');
          setMessage(`Novas add up to ×${step.novaSum}`);
          setNovaBadge(`+×${step.novaSum}`);
          await wait(4);
          setCharging(false);
          if (step.totalMult !== undefined) setTotalMult(step.totalMult);
          const applied = step.totalMult ?? step.novaSum ?? 1;
          setNovaBadge(`${fmtX(step.baseWin ?? 0)} × ${applied}`);
          audio.cue('nova_apply');
          setMessage(`${fmtX(step.baseWin ?? 0)} × ${applied} = ${fmtX((step.baseWin ?? 0) * applied)}`);
          const tier = tierOf(WIN_TIERS, step.stepMultiple + (step.baseWin ?? 0));
          if (tier) audio.cue(tier === 'tier4' ? 'tier3' : tier);
          await wait(5);
          setNovaBadge(null);
        } else if (step.event === 'fs_trigger') {
          audio.setState('bonus');
          setMode('free');
          setTotalMult(0);
          setWinCells(new Set((step.scatters ?? []).map(([c, r]) => key(c, r))));
          setSparkSeed((s) => s + 1);
          audio.cue('fs_trigger');
          setBanner({ title: `${step.freeSpinsRemaining} Free Spins`, sub: 'Every nova in a winning spin adds to one total multiplier' });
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
      setTotalMult(null);
      setMode('idle');
      setMessage(total > 0 ? `You won ${fmtX(total)}` : '8 or more anywhere pays');
      audio.setState('idle');
    },
    onDone
  );

  const u = audio.eighthMs * (turbo ? 0.5 : 1);
  const novaAt = new Map(novas.map((n) => [key(n.c, n.r), n.value]));
  const sparkPoints = winCells
    ? [...winCells].map((k) => {
        const [c, r] = k.split(':').map(Number);
        return { x: ((c + 0.5) * 100) / COLS, y: ((r + 0.5) * 100) / ROWS, color: SYMBOL_KEY_COLOR[grid[c]?.[r]] ?? PALETTE.starlight };
      })
    : [];

  return (
    <div style={{ ...kitVars(P, audio.eighthMs, turbo), position: 'relative', width: '100%', maxWidth: 900, margin: '0 auto', padding: 'clamp(8px, 2.5vw, 18px)', boxSizing: 'border-box', userSelect: 'none' }}>
      <style>{kitCss(P)}</style>
      <MasterDefs defs={MASTER_DEFS} />
      <Backdrop calm={reduced} />
      <HudBar
        accent={PALETTE.starlight}
        text={PALETTE.white}
        message={message}
        left={
          freeInfo ? (
            <>
              Free spin {freeInfo.spin} · {freeInfo.left} left · <b style={{ color: PALETTE.nova }}>Total ×{totalMult ?? 0}</b>
            </>
          ) : (
            '6x5 · 8+ anywhere · novas up to ×100'
          )
        }
      />
      <div
        role="img"
        aria-label="Starfall Spire board"
        style={{
          position: 'relative',
          aspectRatio: `${COLS} / ${ROWS}`,
          width: '100%',
          maxHeight: '62vh',
          margin: '0 auto',
          padding: '3%',
          boxSizing: 'border-box',
          borderRadius: 18,
          background: `linear-gradient(170deg, ${PALETTE.frame}e6, ${PALETTE.void}f2)`,
          border: `2px solid ${PALETTE.starlight}88`,
          boxShadow: `0 0 0 1px ${PALETTE.nova}33 inset, 0 12px 40px #000a, 0 0 28px ${PALETTE.starlight}33`,
        }}
      >
        {mode !== 'idle' && <FrameGlow p={P} color={mode === 'free' ? PALETTE.nova : PALETTE.cyan} />}
        <div style={{ position: 'relative', width: '100%', height: '100%', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)`, gridAutoFlow: 'column', gap: '1.8%' }}>
          {grid.map((col, c) =>
            col.map((id, r) => {
              const k = key(c, r);
              const isSpin = spinning[c];
              const isWin = winCells?.has(k);
              const nova = id === 'sf_nova' ? novaAt.get(k) : undefined;
              const color = SYMBOL_KEY_COLOR[id] ?? PALETTE.starlight;
              return (
                <div
                  key={`${k}-${dropKey[c]}`}
                  className="sf-cell"
                  style={{
                    background: (c + r) % 2 ? PALETTE.cellAlt : PALETTE.cell,
                    opacity: winCells && !isWin ? 0.4 : 1,
                    boxShadow: isWin ? `0 0 0 2px ${color}, 0 0 16px ${color}` : nova ? `inset 0 0 14px ${PALETTE.nova}88` : undefined,
                  }}
                >
                  {isSpin && !reduced ? (
                    <div className="sf-strip" style={{ animationDelay: `${-((c * 3 + r) % 5) * 40}ms` }}>
                      {[0, 1, 2].map((i) => (
                        <div key={i}>
                          <Glyph html={SYMBOL_ART[STRIP[(c * 4 + r * 2 + i) % STRIP.length]]} />
                        </div>
                      ))}
                    </div>
                  ) : isSpin ? null : (
                    <>
                      {(isWin || (nova && charging)) && <Halo p={P} color={nova ? PALETTE.nova : color} />}
                      <div
                        className={`${bursting?.has(k) ? 'sf-burst' : dropKey[c] && !landed[c] ? 'sf-drop' : landed[c] ? 'sf-landed' : ''} ${isWin || (nova && charging) ? 'sf-win' : ''}`}
                        style={{ position: 'absolute', inset: '5%', ['--from' as string]: `-${(r + 1) * 100}%` }}
                      >
                        <Glyph html={nova ? novaMarkup(nova) : SYMBOL_ART[id]} label={nova ? `Nova x${nova}` : undefined} />
                      </div>
                      {isWin && <div key={sparkSeed} className="sf-shine" />}
                      {bursting?.has(k) && <div className="sf-ring" style={{ border: `3px solid ${color}` }} />}
                    </>
                  )}
                </div>
              );
            })
          )}
          {winCells && !reduced && <Sparks p={P} points={sparkPoints} seed={sparkSeed} />}
          {novaBadge && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              <div
                style={{
                  padding: '8px 18px',
                  borderRadius: 999,
                  background: '#05040fcc',
                  border: `2px solid ${PALETTE.nova}`,
                  boxShadow: `0 0 30px ${PALETTE.nova}`,
                  color: PALETTE.white,
                  font: '900 clamp(20px, 6vw, 44px) system-ui, sans-serif',
                  animation: reduced ? undefined : `sf-pop ${Math.round(u * 2)}ms ease-out both`,
                }}
              >
                {novaBadge}
              </div>
            </div>
          )}
        </div>
        {banner && <Banner p={P} title={banner.title} sub={banner.sub} color={PALETTE.starlight} text={PALETTE.white} reduced={reduced} u={u} />}
        {bigWin && <BigWin p={P} label={bigWin.label} value={fmtX(bigWin.value)} color={PALETTE.starlight} second={PALETTE.nova} reduced={reduced} u={u} />}
      </div>
    </div>
  );
}
