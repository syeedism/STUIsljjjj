import { useMemo, useState } from 'react';
import type { SpinResult, Token } from './math';
import { BASE_ROWS, COLS, MAX_ROWS } from './math';
import { MASTER_DEFS, SYMBOL_ART, SYMBOL_KEY_COLOR, tokenMarkup } from './art';
import { PALETTE, WIN_TIERS } from './theme';
import { emberforgeAudio } from './audio';
import { BigWin, Banner, FrameGlow, Glyph, Halo, HudBar, MasterDefs, Sparks, fmtX, kitCss, kitVars, tierOf, useReducedMotion, useScore, useSequence } from '../_kit/fx';

interface Props {
  result: SpinResult | null;
  turbo: boolean;
  muted?: boolean;
  onDone: () => void;
}

const P = 'ef';
const IDLE_GRID: string[][] = [
  ['ef_hammer', 'ef_rune_fire', 'ef_coin'],
  ['ef_rune_wind', 'ef_wild', 'ef_helm'],
  ['ef_coin', 'ef_shield', 'ef_rune_star'],
  ['ef_bellows', 'ef_rune_stone', 'ef_rune_wave'],
  ['ef_rune_fire', 'ef_coin', 'ef_hammer'],
];
const IDLE_TOKENS: Token[] = [
  { c: 0, r: 5, kind: 'coin', value: 2 },
  { c: 2, r: 3, kind: 'coin', value: 5 },
  { c: 4, r: 4, kind: 'coin', value: 1 },
];
const STRIP = ['ef_hammer', 'ef_rune_fire', 'ef_helm', 'ef_coin', 'ef_rune_wind', 'ef_shield', 'ef_rune_stone', 'ef_bellows', 'ef_rune_star'];
const key = (c: number, r: number) => `${c}:${r}`;
const OFFSET = MAX_ROWS - BASE_ROWS;

function Backdrop({ calm }: { calm: boolean }) {
  const embers = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ left: `${(i * 29 + 7) % 100}%`, size: 2 + (i % 3), bars: 2 + (i % 3), delay: -i * 0.45 })), []);
  const beat = emberforgeAudio.beatMs;
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 18 }}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <radialGradient id="ef-fire" cx="0.5" cy="1" r="0.9">
            <stop offset="0" stopColor="#ff7a1f" stopOpacity="0.9" />
            <stop offset="0.35" stopColor="#7a1f08" />
            <stop offset="1" stopColor={PALETTE.soot} />
          </radialGradient>
        </defs>
        <rect width="400" height="300" fill="url(#ef-fire)" />
        <path d="M0 0 L120 0 L90 60 L0 80 Z M400 0 L280 0 L310 60 L400 80 Z" fill="#0a0403" />
        <path d="M60 300 L60 180 C60 140 140 120 200 120 C260 120 340 140 340 180 L340 300 Z" fill="#1a0a05" stroke="#3a1a0c" strokeWidth="6" />
        <path d="M110 300 L110 200 C110 170 160 156 200 156 C240 156 290 170 290 200 L290 300 Z" fill="#ff8a1f" opacity="0.25" className={calm ? undefined : 'ef-flicker'} />
        {[80, 140, 200, 260, 320].map((x) => (
          <rect key={x} x={x - 3} y="130" width="6" height="170" fill="#2a1208" />
        ))}
      </svg>
      {!calm &&
        embers.map((m, i) => (
          <span
            key={i}
            className="ef-float"
            style={{
              left: m.left,
              bottom: '-2%',
              width: m.size,
              height: m.size,
              borderRadius: '50%',
              background: '#ffcf6b',
              boxShadow: '0 0 6px #ff8a1f',
              ['--dx' as string]: `${(i % 5) * 10 - 20}px`,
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
  const [tokens, setTokens] = useState<Token[]>(IDLE_TOKENS);
  const [rows, setRows] = useState<number | null>(null);
  const [spinning, setSpinning] = useState<Set<string>>(new Set());
  const [landed, setLanded] = useState<Set<string>>(new Set());
  const [winCells, setWinCells] = useState<Set<string> | null>(null);
  const [respins, setRespins] = useState<number | null>(null);
  const [collecting, setCollecting] = useState<Set<string>>(new Set());
  const [counted, setCounted] = useState<Set<string>>(new Set());
  const [opening, setOpening] = useState<number | null>(null);
  const [message, setMessage] = useState('6 molten coins start Forge Respins');
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const [bigWin, setBigWin] = useState<{ label: string; value: number } | null>(null);
  const [sparkSeed, setSparkSeed] = useState(0);
  const reduced = useReducedMotion();
  const audio = emberforgeAudio;
  useScore(audio, muted, result);
  const bonus = rows !== null;

  useSequence(
    result,
    () => audio.eighthMs * (turbo ? 0.5 : 1) * (reduced ? 0.6 : 1),
    async ({ wait, waitMs }, res) => {
      setBigWin(null);
      setBanner(null);
      setWinCells(null);
      setCounted(new Set());
      await waitMs(audio.msToNextEighth());

      for (const step of res.steps) {
        if (step.event === 'spin') {
          setRows(null);
          setRespins(null);
          audio.setState('spin');
          audio.cue('spin_start');
          setMessage('Good luck');
          setLanded(new Set());
          const all = new Set<string>();
          for (let c = 0; c < COLS; c++) for (let r = 0; r < BASE_ROWS; r++) all.add(key(c, r));
          setSpinning(all);
          await wait(4);
          let coins = 0;
          for (let c = 0; c < COLS; c++) {
            setGrid((g) => g.map((col, ci) => (ci === c ? step.grid[c] : col)));
            setTokens((old) => [...old.filter((t) => t.c !== c), ...step.tokens.filter((t) => t.c === c)]);
            setSpinning((s) => new Set([...s].filter((k) => Number(k.split(':')[0]) !== c)));
            setLanded((l) => new Set([...l, ...[0, 1, 2].map((r) => key(c, r))]));
            audio.cue('reel_stop', c);
            const n = step.tokens.filter((t) => t.c === c).length;
            if (n) {
              coins += n;
              audio.cue('coin_land', coins);
            }
            if (c < COLS - 1) await wait(1);
          }
          await wait(1);
          if (step.wins.length) {
            setWinCells(new Set(step.wins.flatMap((w) => w.cells.map(([c, r]) => key(c, r)))));
            setSparkSeed((s) => s + 1);
            audio.cue('way_win');
            const best = [...step.wins].sort((a, b) => b.multiple - a.multiple)[0];
            setMessage(`${step.wins.length > 1 ? `${step.wins.length} wins` : `${best.ways} way${best.ways > 1 ? 's' : ''}`} · ${fmtX(step.stepMultiple)}`);
            const tier = tierOf(WIN_TIERS, step.stepMultiple);
            if (tier) audio.cue(tier === 'tier4' ? 'tier3' : tier);
            await wait(tier === 'tier3' || tier === 'tier4' ? 6 : 4);
            setWinCells(null);
          }
        } else if (step.event === 'bonus_trigger') {
          audio.setState('bonus');
          setWinCells(new Set(step.tokens.map((t) => key(t.c, t.r - OFFSET))));
          setSparkSeed((s) => s + 1);
          audio.cue('bonus_trigger');
          setBanner({ title: 'Forge Respins', sub: `${step.tokens.length} coins lock in place · anvils open new rows` });
          await wait(8);
          setBanner(null);
          setWinCells(null);
          setLanded(new Set());
          setGrid(step.grid);
          setTokens(step.tokens);
          setRows(step.rows ?? BASE_ROWS);
          setRespins(step.respinsLeft ?? 3);
        } else if (step.event === 'respin') {
          const prevRows = MAX_ROWS - (step.rows ?? BASE_ROWS) + (step.opened?.length ?? 0);
          const fresh = new Set((step.landed ?? []).map(([c, r]) => key(c, r)));
          const spinSet = new Set<string>();
          for (let c = 0; c < COLS; c++) for (let r = prevRows; r < MAX_ROWS; r++) if (!step.grid[c][r] || fresh.has(key(c, r))) spinSet.add(key(c, r));
          setLanded(new Set());
          setSpinning(spinSet);
          audio.cue('respin_tick');
          await wait(3);
          setSpinning(new Set());
          // Show what landed before the anvils open rows and the crucibles collect
          const before = step.tokens.map((t) => {
            const c = step.collected?.find((x) => x.c === t.c && x.r === t.r);
            return c ? { ...t, value: 0 } : t;
          });
          setTokens(before);
          setGrid(step.grid.map((col) => col.map((v, r) => (r < MAX_ROWS - (step.rows ?? 3) + (step.opened?.length ?? 0) ? 'locked' : v))));
          if (fresh.size) {
            setLanded(fresh);
            for (const t of step.tokens.filter((x) => fresh.has(key(x.c, x.r)))) audio.cue(t.kind === 'anvil' ? 'anvil_land' : t.kind === 'crucible' ? 'crucible_land' : 'coin_land', t.c);
            await wait(2);
          }
          for (const r of step.opened ?? []) {
            setOpening(r);
            audio.cue('row_open');
            setMessage('An anvil opens a new row');
            setGrid((g) => g.map((col, c) => col.map((v, rr) => (rr === r ? step.grid[c][rr] : v))));
            setRows((n) => Math.min(MAX_ROWS, (n ?? BASE_ROWS) + 1));
            await wait(3);
            setOpening(null);
          }
          setGrid(step.grid);
          for (const col of step.collected ?? []) {
            setCollecting(new Set([key(col.c, col.r)]));
            audio.cue('crucible_collect');
            setMessage(`Crucible collects ${fmtX(col.took)}`);
            await wait(4);
            setCollecting(new Set());
          }
          setTokens(step.tokens);
          if (fresh.size || step.opened) {
            audio.cue('respin_reset');
            if (!step.collected && !step.opened) setMessage(`${step.tokens.length} coins · respins back to 3`);
          } else setMessage(`${step.respinsLeft} respin${step.respinsLeft === 1 ? '' : 's'} left`);
          setRespins(step.respinsLeft ?? 0);
          await wait(2);
        } else if (step.event === 'bonus_end') {
          setRespins(null);
          const order = [...step.tokens].sort((a, b) => a.c - b.c || b.r - a.r);
          let running = 0;
          for (let i = 0; i < order.length; i++) {
            running += order[i].value;
            setCounted((s) => new Set([...s, key(order[i].c, order[i].r)]));
            audio.cue('coin_count', i);
            setMessage(`Bonus ${fmtX(running)}`);
            await wait(order.length > 12 ? 0.5 : 1);
          }
          if (step.fullForge) {
            audio.cue('full_forge');
            setBanner({ title: 'Full Forge', sub: 'Every cell filled · the bonus is doubled' });
            await wait(10);
            setBanner(null);
          }
          audio.cue('bonus_end');
          setBanner({ title: 'Forge Respins Complete', sub: `Bonus ${fmtX(step.stepMultiple)}` });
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
      setRows(null);
      setCounted(new Set());
      setMessage(total > 0 ? `You won ${fmtX(total)}` : '6 molten coins start Forge Respins');
      audio.setState('idle');
    },
    onDone
  );

  const u = audio.eighthMs * (turbo ? 0.5 : 1);
  // Base game shows 3 rows; the bonus shows the 6-row frame with locked rows as an iron grate
  const shownRows = bonus ? MAX_ROWS : BASE_ROWS;
  const rowOf = (r: number) => (bonus ? r : r + OFFSET);
  const tokenAt = new Map(tokens.map((t) => [key(t.c, t.r), t]));
  const sparkPoints = winCells
    ? [...winCells].map((k) => {
        const [c, r] = k.split(':').map(Number);
        return { x: ((c + 0.5) * 100) / COLS, y: ((r + 0.5) * 100) / shownRows, color: SYMBOL_KEY_COLOR[grid[c]?.[r]] ?? PALETTE.molten };
      })
    : [];

  return (
    <div style={{ ...kitVars(P, audio.eighthMs, turbo), position: 'relative', width: '100%', maxWidth: 900, margin: '0 auto', padding: 'clamp(8px, 2.5vw, 18px)', boxSizing: 'border-box', userSelect: 'none' }}>
      <style>{kitCss(P)}</style>
      <MasterDefs defs={MASTER_DEFS} />
      <Backdrop calm={reduced} />
      <HudBar
        accent={PALETTE.molten}
        text={PALETTE.ash}
        message={message}
        left={
          respins !== null ? (
            <span aria-label={`${respins} respins left, ${rows} rows open`}>
              Respins{' '}
              {[1, 2, 3].map((i) => (
                <span key={i} style={{ display: 'inline-block', width: 10, height: 10, margin: '0 2px', borderRadius: 2, transform: 'rotate(45deg)', background: i <= respins ? PALETTE.molten : '#ffffff22', boxShadow: i <= respins ? `0 0 8px ${PALETTE.molten}` : 'none' }} />
              ))}{' '}
              · {rows} rows
            </span>
          ) : (
            '243 ways · grows to 6 rows'
          )
        }
      />
      <div
        role="img"
        aria-label="Emberforge Coins reels"
        style={{
          position: 'relative',
          aspectRatio: '5 / 3.6',
          width: '100%',
          maxHeight: '62vh',
          margin: '0 auto',
          padding: '3%',
          boxSizing: 'border-box',
          borderRadius: 18,
          background: `linear-gradient(170deg, ${PALETTE.frame}ee, ${PALETTE.soot}f2)`,
          border: `3px solid ${PALETTE.molten}99`,
          boxShadow: `0 0 0 1px ${PALETTE.steel}33 inset, 0 12px 40px #000a, 0 0 28px ${PALETTE.molten}44`,
        }}
      >
        {bonus && <FrameGlow p={P} color={PALETTE.ember} />}
        <div style={{ position: 'relative', width: '100%', height: '100%', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${shownRows}, 1fr)`, gridAutoFlow: 'column', gap: bonus ? '1.6%' : '2.5%' }}>
          {grid.map((col, c) =>
            col.map((id, r) => {
              const k = key(c, r);
              const isSpin = spinning.has(k);
              const isWin = winCells?.has(k);
              const token = tokenAt.get(key(c, rowOf(r)));
              const isToken = Boolean(token) && id !== 'locked' && (bonus || id === 'ef_coin');
              const color = isToken ? PALETTE.gold : SYMBOL_KEY_COLOR[id] ?? PALETTE.molten;
              const lit = isWin || counted.has(k) || collecting.has(k);
              if (id === 'locked') {
                return (
                  <div key={k} className="ef-cell" style={{ background: 'repeating-linear-gradient(135deg, #1a0d08 0 8px, #24130c 8px 16px)', opacity: 0.8, boxShadow: opening === r ? `0 0 18px ${PALETTE.molten}` : 'inset 0 0 0 1px #3a1a0c' }} />
                );
              }
              return (
                <div
                  key={k}
                  className="ef-cell"
                  style={{
                    background: bonus && !id ? '#0e0503' : (c + r) % 2 ? PALETTE.cellAlt : PALETTE.cell,
                    opacity: winCells && !isWin ? 0.45 : 1,
                    boxShadow: lit ? `0 0 0 2px ${color}, 0 0 16px ${color}` : bonus && id ? `inset 0 0 14px ${PALETTE.molten}66` : opening === r ? `0 0 16px ${PALETTE.molten}` : undefined,
                  }}
                >
                  {isSpin && !reduced ? (
                    <div className="ef-strip" style={{ animationDelay: `${-((c * 3 + r) % 5) * 40}ms` }}>
                      {[0, 1, 2].map((i) => (
                        <div key={i}>
                          <Glyph html={SYMBOL_ART[bonus ? (i === 1 ? 'ef_coin' : 'ef_rune_stone') : STRIP[(c * 4 + r * 2 + i) % STRIP.length]]} />
                        </div>
                      ))}
                    </div>
                  ) : isSpin || !id ? null : (
                    <>
                      {(lit || (bonus && isToken)) && <Halo p={P} color={collecting.has(k) ? PALETTE.ember : color} />}
                      <div className={`${landed.has(k) ? (bonus ? 'ef-drop' : 'ef-landed') : ''} ${lit ? 'ef-win' : ''}`} style={{ position: 'absolute', inset: '5%', ['--from' as string]: '-60%' }}>
                        <Glyph
                          html={isToken && token ? tokenMarkup(token.kind, token.value) : SYMBOL_ART[id]}
                          label={isToken && token ? `${token.kind} ${token.value} times the bet` : undefined}
                        />
                      </div>
                      {lit && <div key={sparkSeed} className="ef-shine" />}
                      {collecting.has(k) && <div className="ef-ring" style={{ border: `3px solid ${PALETTE.ember}` }} />}
                    </>
                  )}
                </div>
              );
            })
          )}
          {winCells && !reduced && <Sparks p={P} points={sparkPoints} seed={sparkSeed} />}
        </div>
        {banner && <Banner p={P} title={banner.title} sub={banner.sub} color={PALETTE.molten} text={PALETTE.ash} reduced={reduced} u={u} />}
        {bigWin && <BigWin p={P} label={bigWin.label} value={fmtX(bigWin.value)} color={PALETTE.gold} second={PALETTE.ember} reduced={reduced} u={u} />}
      </div>
    </div>
  );
}
