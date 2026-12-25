import { useMemo, useState } from 'react';
import type { Coin, SpinResult, Step } from './math';
import { COLS, GRAND, LINES, ROWS } from './math';
import { MASTER_DEFS, SYMBOL_ART, SYMBOL_KEY_COLOR, coinMarkup } from './art';
import { PALETTE, WIN_TIERS } from './theme';
import { brassbellAudio } from './audio';
import { BigWin, Banner, FrameGlow, Glyph, Halo, HudBar, MasterDefs, Sparks, fmtX, kitCss, kitVars, tierOf, useReducedMotion, useScore, useSequence } from '../_kit/fx';

interface Props {
  result: SpinResult | null;
  turbo: boolean;
  muted?: boolean;
  onDone: () => void;
}

const P = 'bb';
const IDLE_GRID: string[][] = [
  ['bb_watch', 'bb_a', 'bb_coin'],
  ['bb_k', 'bb_wild', 'bb_gears'],
  ['bb_coin', 'bb_hourglass', 'bb_q'],
  ['bb_padlock', 'bb_j', 'bb_ten'],
  ['bb_a', 'bb_coin', 'bb_watch'],
];
const IDLE_COINS: Coin[] = [
  { c: 0, r: 2, value: 2 },
  { c: 2, r: 0, value: 20, label: 'MINI' },
  { c: 4, r: 1, value: 5 },
];
const STRIP = ['bb_watch', 'bb_a', 'bb_gears', 'bb_coin', 'bb_k', 'bb_hourglass', 'bb_q', 'bb_padlock', 'bb_j', 'bb_ten'];
const JACKPOTS = [
  { label: 'MINI', value: 20, color: '#5fd39a' },
  { label: 'MINOR', value: 50, color: '#6fb6ff' },
  { label: 'MAJOR', value: 200, color: '#ff7aa2' },
  { label: 'GRAND', value: GRAND, color: PALETTE.brass },
];
const key = (c: number, r: number) => `${c}:${r}`;

function Backdrop({ calm }: { calm: boolean }) {
  const steam = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ left: `${8 + i * 14}%`, bars: 4 + (i % 3), delay: -i * 1.3 })), []);
  const beat = brassbellAudio.beatMs;
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 18 }}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <radialGradient id="bb-room" cx="0.5" cy="0.35" r="0.8">
            <stop offset="0" stopColor="#5a321e" />
            <stop offset="0.6" stopColor={PALETTE.mahogany} />
            <stop offset="1" stopColor={PALETTE.walnut} />
          </radialGradient>
        </defs>
        <rect width="400" height="300" fill="url(#bb-room)" />
        <g fill="none" stroke={PALETTE.brass} strokeOpacity="0.18" strokeWidth="6">
          <circle cx="200" cy="120" r="110" />
          <circle cx="200" cy="120" r="80" strokeWidth="2" />
        </g>
        <g stroke={PALETTE.brass} strokeOpacity="0.3" strokeWidth="3" strokeLinecap="round">
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <path key={i} d={`M${200 + Math.cos(a) * 92} ${120 + Math.sin(a) * 92} L${200 + Math.cos(a) * 102} ${120 + Math.sin(a) * 102}`} />;
          })}
        </g>
        <g className={calm ? undefined : 'bb-flicker'} style={{ transformOrigin: '200px 120px' }}>
          <path d="M200 120 L200 46 M200 120 L250 140" stroke={PALETTE.brass} strokeOpacity="0.35" strokeWidth="5" strokeLinecap="round" />
        </g>
        <path d="M0 40 H400 M0 260 H400" stroke="#7a4a12" strokeWidth="10" opacity="0.6" />
        {[30, 370].map((x) => (
          <g key={x}>
            <rect x={x - 14} y="40" width="28" height="220" fill="#4a2c1c" />
            <circle cx={x} cy="150" r="18" fill="#1f4f4a" stroke={PALETTE.brass} strokeWidth="4" />
            <path d={`M${x} 150 L${x + 9} 142`} stroke={PALETTE.gauge} strokeWidth="2.4" />
          </g>
        ))}
      </svg>
      {!calm &&
        steam.map((s, i) => (
          <span
            key={i}
            className="bb-float"
            style={{
              left: s.left,
              bottom: '6%',
              width: 26,
              height: 26,
              borderRadius: '50%',
              background: 'radial-gradient(circle, #f5ead655, transparent 70%)',
              animationDuration: `${Math.round(beat * 4 * s.bars)}ms`,
              animationDelay: `${Math.round(beat * 4 * s.delay)}ms`,
            }}
          />
        ))}
    </div>
  );
}

export default function Board({ result, turbo, muted = false, onDone }: Props) {
  const [grid, setGrid] = useState<string[][]>(IDLE_GRID);
  const [coins, setCoins] = useState<Coin[]>(IDLE_COINS);
  const [spinning, setSpinning] = useState<boolean[][]>(() => IDLE_GRID.map((col) => col.map(() => false)));
  const [landed, setLanded] = useState<Set<string>>(new Set());
  const [winCells, setWinCells] = useState<Set<string> | null>(null);
  const [linePath, setLinePath] = useState<{ points: string; color: string; id: number } | null>(null);
  const [bonus, setBonus] = useState(false);
  const [respins, setRespins] = useState<number | null>(null);
  const [doubled, setDoubled] = useState(0);
  const [counted, setCounted] = useState<Set<string>>(new Set());
  const [jackpotHit, setJackpotHit] = useState<string | null>(null);
  const [message, setMessage] = useState('6 coins start Hold and Win');
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const [bigWin, setBigWin] = useState<{ label: string; value: number } | null>(null);
  const [sparkSeed, setSparkSeed] = useState(0);
  const reduced = useReducedMotion();
  const audio = brassbellAudio;
  useScore(audio, muted, result);

  useSequence(
    result,
    () => audio.eighthMs * (turbo ? 0.5 : 1) * (reduced ? 0.6 : 1),
    async ({ wait, waitMs }, res) => {
      setBigWin(null);
      setBanner(null);
      setWinCells(null);
      setLinePath(null);
      setCounted(new Set());
      setJackpotHit(null);
      await waitMs(audio.msToNextEighth());

      for (const step of res.steps) {
        if (step.event === 'spin') {
          setBonus(false);
          setRespins(null);
          audio.setState('spin');
          audio.cue('spin_start');
          setMessage('Good luck');
          setLanded(new Set());
          setSpinning(IDLE_GRID.map((col) => col.map(() => true)));
          await wait(4);
          let coinCount = 0;
          for (let c = 0; c < COLS; c++) {
            setGrid((g) => g.map((col, ci) => (ci === c ? step.grid[c] : col)));
            setCoins((old) => [...old.filter((k) => k.c !== c), ...step.coins.filter((k) => k.c === c)]);
            setSpinning((s) => s.map((col, ci) => (ci === c ? col.map(() => false) : col)));
            setLanded((l) => new Set([...l, ...[0, 1, 2].map((r) => key(c, r))]));
            audio.cue('reel_stop', c);
            const here = step.coins.filter((k) => k.c === c);
            if (here.length) {
              coinCount += here.length;
              audio.cue(here.some((k) => k.label) ? 'jackpot_land' : 'coin_land', coinCount);
            }
            if (c < COLS - 1) await wait(1);
          }
          await wait(1);
          if (step.wins.length) {
            // Light each winning line in turn, the best first
            const ordered = [...step.wins].sort((a, b) => b.multiple - a.multiple).slice(0, 4);
            setWinCells(new Set(step.wins.flatMap((w) => w.cells.map(([c, r]) => key(c, r)))));
            setSparkSeed((s) => s + 1);
            audio.cue('line_win');
            const tier = tierOf(WIN_TIERS, step.stepMultiple);
            if (tier) audio.cue(tier === 'tier4' ? 'tier3' : tier);
            for (const w of ordered) {
              const pts = LINES[w.line].map((r, c) => `${((c + 0.5) * 100) / COLS},${((r + 0.5) * 100) / ROWS}`).join(' ');
              setLinePath({ points: pts, color: SYMBOL_KEY_COLOR[w.symbolId] ?? PALETTE.brass, id: Math.random() });
              setMessage(`Line ${w.line + 1} · ${w.length} in a row · ${fmtX(w.multiple)}`);
              await wait(ordered.length > 1 ? 3 : 4);
            }
            setMessage(`${step.wins.length} line${step.wins.length > 1 ? 's' : ''} · ${fmtX(step.stepMultiple)}`);
            await wait(2);
            setLinePath(null);
            setWinCells(null);
          }
        } else if (step.event === 'bonus_trigger') {
          audio.setState('bonus');
          setWinCells(new Set(step.coins.map((k) => key(k.c, k.r))));
          setSparkSeed((s) => s + 1);
          audio.cue('bonus_trigger');
          setBanner({ title: 'Hold and Win', sub: `${step.coins.length} coins lock in place · 3 respins, reset by every new coin` });
          await wait(8);
          setBanner(null);
          setWinCells(null);
          setBonus(true);
          setGrid(step.grid);
          setCoins(step.coins);
          setRespins(step.respinsLeft ?? 3);
        } else if (step.event === 'respin') {
          const empty = step.grid.map((col, c) => col.map((_, r) => !coinAtPrev(step, c, r)));
          setLanded(new Set());
          setSpinning(empty);
          audio.cue('respin_tick');
          await wait(3);
          setSpinning(IDLE_GRID.map((col) => col.map(() => false)));
          setGrid(step.grid);
          setCoins(step.coins);
          if (step.landed?.length) {
            setLanded(new Set(step.landed.map(([c, r]) => key(c, r))));
            for (const [c, r] of step.landed) {
              const coin = step.coins.find((k) => k.c === c && k.r === r);
              if (step.grid[c][r] === 'bb_bell') audio.cue('bell_land');
              else audio.cue(coin?.label ? 'jackpot_land' : 'coin_land', c);
            }
            if (step.doubled) {
              setDoubled((d) => d + 1);
              setMessage('Brass Bell · every coin doubled');
              await wait(3);
            } else setMessage(`${step.coins.length} coins · respins back to 3`);
            audio.cue('respin_reset');
          } else setMessage(`${step.respinsLeft} respin${step.respinsLeft === 1 ? '' : 's'} left`);
          setRespins(step.respinsLeft ?? 0);
          await wait(2);
        } else if (step.event === 'bonus_end') {
          setRespins(null);
          // Count every coin, left to right
          const order = [...step.coins].sort((a, b) => a.c - b.c || a.r - b.r);
          let running = 0;
          for (let i = 0; i < order.length; i++) {
            const k = order[i];
            running += k.value;
            setCounted((s) => new Set([...s, key(k.c, k.r)]));
            if (k.label) setJackpotHit(k.label);
            audio.cue('coin_count', i);
            setMessage(`Bonus ${fmtX(running)}`);
            await wait(order.length > 10 ? 0.5 : 1);
          }
          if (step.grand) {
            setJackpotHit('GRAND');
            audio.cue('grand');
            setBanner({ title: 'GRAND', sub: `Every cell filled · +${GRAND}× the bet` });
            await wait(10);
            setBanner(null);
          }
          audio.cue('bonus_end');
          setBanner({ title: 'Hold and Win Complete', sub: `Bonus ${fmtX(step.stepMultiple)}` });
          await wait(6);
          setBanner(null);
        }
      }

      const total = res.totalMultiple;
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
      setBonus(false);
      setCounted(new Set());
      setJackpotHit(null);
      setMessage(total > 0 ? `You won ${fmtX(total)}` : '6 coins start Hold and Win');
      audio.setState('idle');
    },
    onDone
  );

  const u = audio.eighthMs * (turbo ? 0.5 : 1);
  const coinAt = new Map(coins.map((k) => [key(k.c, k.r), k]));
  const sparkPoints = winCells
    ? [...winCells].map((k) => {
        const [c, r] = k.split(':').map(Number);
        return { x: ((c + 0.5) * 100) / COLS, y: ((r + 0.5) * 100) / ROWS, color: SYMBOL_KEY_COLOR[grid[c]?.[r]] ?? PALETTE.brass };
      })
    : [];

  return (
    <div style={{ ...kitVars(P, audio.eighthMs, turbo), position: 'relative', width: '100%', maxWidth: 900, margin: '0 auto', padding: 'clamp(8px, 2.5vw, 18px)', boxSizing: 'border-box', userSelect: 'none' }}>
      <style>{kitCss(P)}</style>
      <MasterDefs defs={MASTER_DEFS} />
      <Backdrop calm={reduced} />
      <HudBar
        accent={PALETTE.brass}
        text={PALETTE.steam}
        message={message}
        left={
          respins !== null ? (
            <span aria-label={`${respins} respins left`}>
              Respins{' '}
              {[1, 2, 3].map((i) => (
                <span key={i} style={{ display: 'inline-block', width: 10, height: 10, margin: '0 2px', borderRadius: '50%', background: i <= respins ? PALETTE.brass : '#ffffff22', boxShadow: i <= respins ? `0 0 8px ${PALETTE.brass}` : 'none' }} />
              ))}
            </span>
          ) : (
            '20 lines · Hold and Win'
          )
        }
      />
      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, margin: '2px 0 8px', zIndex: 2 }}>
        {JACKPOTS.map((j) => {
          const hit = jackpotHit === j.label;
          return (
            <div
              key={j.label}
              className={hit ? 'bb-win' : undefined}
              style={{
                textAlign: 'center',
                padding: '4px 2px',
                borderRadius: 10,
                background: `linear-gradient(180deg, ${PALETTE.mahogany}, ${PALETTE.walnut})`,
                border: `1.5px solid ${j.color}${hit ? '' : '88'}`,
                boxShadow: hit ? `0 0 18px ${j.color}` : 'none',
                fontFamily: 'system-ui, sans-serif',
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1, color: j.color }}>{j.label}</div>
              <div style={{ fontSize: 'clamp(12px, 3vw, 16px)', fontWeight: 900, color: PALETTE.steam }}>{j.value.toLocaleString('en-US')}×</div>
            </div>
          );
        })}
      </div>
      <div
        role="img"
        aria-label="Brassbell Vault reels"
        style={{
          position: 'relative',
          aspectRatio: `${COLS} / ${ROWS}`,
          width: '100%',
          maxHeight: '56vh',
          margin: '0 auto',
          padding: '3%',
          boxSizing: 'border-box',
          borderRadius: 18,
          background: `linear-gradient(170deg, ${PALETTE.frame}ee, ${PALETTE.walnut}f2)`,
          border: `3px solid ${PALETTE.brass}aa`,
          boxShadow: `0 0 0 1px ${PALETTE.gauge}33 inset, 0 12px 40px #000a, 0 0 28px ${PALETTE.brass}33`,
        }}
      >
        {bonus && <FrameGlow p={P} color={PALETTE.copper} />}
        <div style={{ position: 'relative', width: '100%', height: '100%', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)`, gridAutoFlow: 'column', gap: '2.5%' }}>
          {grid.map((col, c) =>
            col.map((id, r) => {
              const k = key(c, r);
              const isSpin = spinning[c]?.[r];
              const isWin = winCells?.has(k);
              const coin = coinAt.get(k);
              const isCoin = id === 'bb_coin' && coin;
              const color = SYMBOL_KEY_COLOR[id] ?? PALETTE.brass;
              const lit = isWin || counted.has(k);
              return (
                <div
                  key={k}
                  className="bb-cell"
                  style={{
                    background: bonus && !id ? '#0e0704' : (c + r) % 2 ? PALETTE.cellAlt : PALETTE.cell,
                    opacity: (winCells && !isWin) || (bonus && !id) ? 0.55 : 1,
                    boxShadow: lit ? `0 0 0 2px ${color}, 0 0 16px ${color}` : bonus && id ? `inset 0 0 14px ${PALETTE.brass}66` : undefined,
                  }}
                >
                  {isSpin && !reduced ? (
                    <div className="bb-strip" style={{ animationDelay: `${-((c * 3 + r) % 5) * 40}ms` }}>
                      {[0, 1, 2].map((i) => (
                        <div key={i}>
                          <Glyph html={SYMBOL_ART[bonus ? (i === 1 ? 'bb_coin' : 'bb_ten') : STRIP[(c * 4 + r * 2 + i) % STRIP.length]]} />
                        </div>
                      ))}
                    </div>
                  ) : isSpin || !id ? null : (
                    <>
                      {(lit || (bonus && isCoin)) && <Halo p={P} color={color} />}
                      <div
                        key={isCoin ? `${k}-${doubled}` : k}
                        className={`${landed.has(k) ? (bonus ? 'bb-drop' : 'bb-landed') : ''} ${lit ? 'bb-win' : ''}`}
                        style={{ position: 'absolute', inset: '6%', ['--from' as string]: '-60%' }}
                      >
                        <Glyph html={isCoin ? coinMarkup(coin.value, coin.label) : SYMBOL_ART[id]} label={isCoin ? `Coin ${coin.label ?? coin.value + ' times the bet'}` : undefined} />
                      </div>
                      {lit && <div key={sparkSeed} className="bb-shine" />}
                      {bonus && isCoin && doubled > 0 && <div key={`ring-${doubled}`} className="bb-ring" style={{ border: `3px solid ${PALETTE.copper}` }} />}
                    </>
                  )}
                </div>
              );
            })
          )}
          {linePath && (
            <svg key={linePath.id} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible', filter: `drop-shadow(0 0 6px ${linePath.color})` }}>
              <polyline className="bb-trail" points={linePath.points} pathLength={100} strokeDasharray="100" fill="none" stroke={linePath.color} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ animation: reduced ? undefined : `bb-trail ${Math.round(u * 3)}ms ease-out both` }} />
              <polyline points={linePath.points} fill="none" stroke="#fff6d6" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          {winCells && !reduced && <Sparks p={P} points={sparkPoints} seed={sparkSeed} />}
        </div>
        <style>{`@keyframes bb-trail { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }`}</style>
        {banner && <Banner p={P} title={banner.title} sub={banner.sub} color={PALETTE.brass} text={PALETTE.steam} reduced={reduced} u={u} />}
        {bigWin && <BigWin p={P} label={bigWin.label} value={fmtX(bigWin.value)} color={PALETTE.brass} second={PALETTE.copper} reduced={reduced} u={u} />}
      </div>
    </div>
  );
}

/** A cell that already held a coin or bell before this respin stays still */
function coinAtPrev(step: Step, c: number, r: number) {
  const landedHere = step.landed?.some(([lc, lr]) => lc === c && lr === r);
  return Boolean(step.grid[c][r]) && !landedHere;
}
