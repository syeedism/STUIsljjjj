import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Crown,
  Heart,
  History,
  Play,
  RefreshCw,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
  Zap,
  CheckCircle2,
} from 'lucide-react';
import { BET_STEPS, SLOT_CATALOG } from '../games/catalog';
import {
  SNAKES_BOARDS,
  SNAKES_MAX_SHIELDS,
  SnakesRiskMode,
  applySnakesRoll,
  getTileMultiplier,
  tileToGridCoord,
  tileToPercentCenter,
} from '../games/snakesEngine';
import { GameId, SpinHistoryEntry } from '../games/types';
import { slotAudio } from '../lib/audio';
import {
  computeProvablyFairDice,
  generateRandomHex,
  sha256Hex,
  verifyProvablyFairRoll,
} from '../lib/provablyFair';
import { Dice3D } from './Dice3D';
import { HourDropLogo } from './HourDropLogo';
import { ParticleCanvas, ParticleCanvasHandle } from './ParticleCanvas';
import { HistoryModal } from './SlotModals';
import { SnakesBoardArt, buildSnakeCurve, sampleCubicBezier } from './SnakesBoardArt';

interface SnakesCabinetProps {
  balance: number;
  bet: number;
  muted: boolean;
  turbo: boolean;
  history: SpinHistoryEntry[];
  onBackToLobby: () => void;
  onSwitchGame: (gameId: GameId) => void;
  onBalanceChange: (delta: number) => void;
  onBetChange: (bet: number) => void;
  onToggleMute: () => void;
  onToggleTurbo: () => void;
  onRecordSpin: (entry: Omit<SpinHistoryEntry, 'id' | 'timestamp'>) => void;
}

interface RollProofLog {
  id: string;
  serverSeedHash: string;
  revealedServerSeed?: string;
  clientSeed: string;
  nonce: number;
  hmacHex: string;
  diceValue: number;
  event: string;
  fromTile: number;
  finalTile: number;
  verified?: boolean;
}

const AMBIENT_ORBS = [
  { left: '8%', top: '20%', size: 120, color: '#22c55e', delay: '0s' },
  { left: '90%', top: '26%', size: 140, color: '#f2b824', delay: '1.6s' },
  { left: '16%', top: '76%', size: 110, color: '#ef4444', delay: '2.6s' },
  { left: '82%', top: '72%', size: 130, color: '#38bdf8', delay: '1.2s' },
];

const EMBERS = [
  { left: '12%', bottom: '10%', delay: '0s' },
  { left: '34%', bottom: '28%', delay: '1.1s' },
  { left: '62%', bottom: '18%', delay: '2.2s' },
  { left: '84%', bottom: '32%', delay: '0.7s' },
  { left: '48%', bottom: '52%', delay: '1.8s' },
  { left: '76%', bottom: '68%', delay: '2.9s' },
];

export const SnakesCabinet: React.FC<SnakesCabinetProps> = ({
  balance,
  bet,
  muted,
  turbo,
  history,
  onBackToLobby,
  onSwitchGame,
  onBalanceChange,
  onBetChange,
  onToggleMute,
  onToggleTurbo,
  onRecordSpin,
}) => {
  const [riskMode, setRiskMode] = useState<SnakesRiskMode>('classic');
  const [runActive, setRunActive] = useState(false);
  const [runBet, setRunBet] = useState(bet);
  const [playerTile, setPlayerTile] = useState(1);
  // Smooth percentage override for sliding directly along curved snake body / gliding straight up ladder
  const [tokenPos, setTokenPos] = useState<{ x: number; y: number }>(() => tileToPercentCenter(1));
  const [trailTiles, setTrailTiles] = useState<number[]>([]);
  const [hopTick, setHopTick] = useState(0);
  const [rippleKey, setRippleKey] = useState(0);
  const [activeLadderBase, setActiveLadderBase] = useState<number | null>(null);
  const [activeSnakeHead, setActiveSnakeHead] = useState<number | null>(null);
  const [shields, setShields] = useState(SNAKES_MAX_SHIELDS);
  const [rollsInRun, setRollsInRun] = useState(0);
  const [diceValue, setDiceValue] = useState(6);
  const [isRolling, setIsRolling] = useState(false);
  const [activeFx, setActiveFx] = useState<'none' | 'ladder' | 'snake' | 'victory' | 'bust'>('none');
  const [banner, setBanner] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [showFairness, setShowFairness] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [lastWin, setLastWin] = useState(0);

  // Real Provably Fair Seed Pair
  const [serverSeed, setServerSeed] = useState(() => generateRandomHex(32));
  const [serverSeedHash, setServerSeedHash] = useState('');
  const [clientSeed, setClientSeed] = useState('hourdrop-player');
  const [nonce, setNonce] = useState(0);
  const [proofLogs, setProofLogs] = useState<RollProofLog[]>([]);
  const [lastRevealedSeed, setLastRevealedSeed] = useState<{ hash: string; seed: string } | null>(null);

  const timersRef = useRef<number[]>([]);
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);
  const balanceRef = useRef(balance);
  const isRollingRef = useRef(false);

  balanceRef.current = balance;
  isRollingRef.current = isRolling;

  useEffect(() => {
    document.body.dataset.state = 'playing';
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    let alive = true;
    sha256Hex(serverSeed).then((h) => {
      if (alive) setServerSeedHash(h);
    });
    return () => {
      alive = false;
    };
  }, [serverSeed]);

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  const board = SNAKES_BOARDS[riskMode];
  const currentMult = useMemo(() => getTileMultiplier(playerTile, riskMode), [playerTile, riskMode]);
  const potentialCashout = Math.round(runBet * currentMult * 100) / 100;

  const moveTokenToTile = (tileNum: number) => {
    setPlayerTile(tileNum);
    setTokenPos(tileToPercentCenter(tileNum));
    setHopTick((t) => t + 1);
    setRippleKey((k) => k + 1);
  };

  const rotateServerSeed = async () => {
    if (isRolling) return;
    slotAudio.playClick();
    const oldSeed = serverSeed;
    const oldHash = serverSeedHash;
    setLastRevealedSeed({ hash: oldHash, seed: oldSeed });
    setProofLogs((prev) =>
      prev.map((log) =>
        log.serverSeedHash === oldHash ? { ...log, revealedServerSeed: oldSeed } : log
      )
    );
    setServerSeed(generateRandomHex(32));
    setNonce(0);
    setBanner('New provably fair server seed committed!');
  };

  const verifyLog = async (logId: string) => {
    const target = proofLogs.find((l) => l.id === logId);
    if (!target || !target.revealedServerSeed) return;
    const res = await verifyProvablyFairRoll({
      serverSeed: target.revealedServerSeed,
      expectedServerSeedHash: target.serverSeedHash,
      clientSeed: target.clientSeed,
      nonce: target.nonce,
      expectedDice: target.diceValue,
    });
    setProofLogs((prev) =>
      prev.map((l) => (l.id === logId ? { ...l, verified: res.hashValid && res.diceValid } : l))
    );
  };

  const handleCashout = () => {
    if (!runActive || isRolling || rollsInRun === 0) return;
    const winAmt = Math.round(runBet * currentMult * 100) / 100;
    onBalanceChange(winAmt);
    setLastWin(winAmt);
    setRunActive(false);
    setActiveFx('victory');
    slotAudio.playWinSmall();
    particlesRef.current?.burst('#f2b824', '#22c55e', 48);
    setBanner(`Cashed Out ×${currentMult.toFixed(2)} (+$${winAmt.toFixed(2)})`);
    onRecordSpin({
      slotId: 'snakes-ladders',
      slotTitle: `Snakes & Ladders (${board.label})`,
      bet: runBet,
      win: winAmt,
      multiplier: currentMult,
      isBonus: false,
    });
    schedule(() => setActiveFx('none'), 900);
  };

  const handleRoll = useCallback(async () => {
    if (isRollingRef.current) return;

    let activeBet = runBet;
    let activeTile = playerTile;
    let activeShields = shields;
    let activeRolls = rollsInRun;

    if (!runActive) {
      if (balanceRef.current < bet) {
        setBanner('Insufficient balance — lower bet or refill in Lobby');
        return;
      }
      onBalanceChange(-bet);
      activeBet = bet;
      activeTile = 1;
      activeShields = SNAKES_MAX_SHIELDS;
      activeRolls = 0;
      setRunBet(bet);
      moveTokenToTile(1);
      setTrailTiles([1]);
      setShields(SNAKES_MAX_SHIELDS);
      setRollsInRun(0);
      setRunActive(true);
      setLastWin(0);
    }

    setIsRolling(true);
    isRollingRef.current = true;
    setActiveFx('none');
    setActiveLadderBase(null);
    setActiveSnakeHead(null);
    setBanner(null);
    slotAudio.playDiceRoll();

    const rollNonce = nonce;
    const pf = await computeProvablyFairDice(serverSeed, clientSeed, rollNonce, serverSeedHash);
    setNonce((n) => n + 1);

    const speed = turbo ? 0.5 : 1;
    const outcome = applySnakesRoll({
      mode: riskMode,
      currentTile: activeTile,
      diceValue: pf.diceValue,
      shields: activeShields,
    });

    const snakeEntries = Object.entries(board.snakes);

    const finishRoll = () => {
      setProofLogs((prev) =>
        [
          {
            id: `${Date.now()}_${rollNonce}`,
            serverSeedHash: pf.serverSeedHash,
            clientSeed: pf.clientSeed,
            nonce: pf.nonce,
            hmacHex: pf.hmacHex,
            diceValue: pf.diceValue,
            event: outcome.event,
            fromTile: outcome.fromTile,
            finalTile: outcome.finalTile,
          },
          ...prev,
        ].slice(0, 20)
      );
      setIsRolling(false);
      isRollingRef.current = false;
    };

    // Dice tumble reveal
    schedule(() => {
      setDiceValue(pf.diceValue);
      setRollsInRun(activeRolls + 1);

      // Step-by-step parabolic hop animation with fading trail
      const hopMs = Math.round(165 * speed);
      const path = outcome.stepPath.length > 0 ? outcome.stepPath : [outcome.landedTile];
      path.forEach((tileNum, idx) => {
        schedule(() => {
          moveTokenToTile(tileNum);
          setTrailTiles((prev) => [...prev.slice(-4), tileNum]);
          slotAudio.playKenoBall(idx, false);
        }, idx * hopMs);
      });

      const afterHop = path.length * hopMs + Math.round(120 * speed);
      schedule(() => {
        if (outcome.event === 'ladder') {
          setActiveFx('ladder');
          setActiveLadderBase(outcome.landedTile);
          slotAudio.playLadderClimb();
          particlesRef.current?.burst('#f2b824', '#38bdf8', 58);

          // Glide token smoothly up the exact ladder line in 6 frames
          const startPt = tileToPercentCenter(outcome.landedTile);
          const endPt = tileToPercentCenter(outcome.finalTile);
          const frames = 6;
          const fMs = Math.round(70 * speed);
          for (let f = 1; f <= frames; f++) {
            const u = f / frames;
            schedule(() => {
              setTokenPos({
                x: startPt.x + (endPt.x - startPt.x) * u,
                y: startPt.y + (endPt.y - startPt.y) * u,
              });
              if (f === frames) {
                setPlayerTile(outcome.finalTile);
                setRippleKey((k) => k + 1);
                setBanner(`LADDER BOOST! ${outcome.landedTile} → ${outcome.finalTile} (×${outcome.multiplierAfter.toFixed(2)})`);
                schedule(() => {
                  setActiveFx('none');
                  setActiveLadderBase(null);
                  finishRoll();
                }, Math.round(360 * speed));
              }
            }, f * fMs);
          }
          return;
        }

        if (outcome.event === 'snake' || outcome.event === 'bust') {
          setActiveFx(outcome.event);
          setActiveSnakeHead(outcome.landedTile);
          setShake(true);
          if (outcome.event === 'bust') slotAudio.playGoldenMiss();
          else slotAudio.playSnakeBite();
          particlesRef.current?.burst('#ef4444', '#a3e635', 52);

          // Slide token realistically ALONG the exact cubic Bezier snake curve!
          const snakeIdx = snakeEntries.findIndex(([h]) => Number(h) === outcome.landedTile);
          const spec = buildSnakeCurve(outcome.landedTile, outcome.finalTile, Math.max(0, snakeIdx));
          const slideSteps = 10;
          const sMs = Math.round(52 * speed);
          for (let s = 1; s <= slideSteps; s++) {
            const pt = sampleCubicBezier(spec, s / slideSteps);
            schedule(() => {
              setTokenPos(pt);
              if (s === slideSteps) {
                setPlayerTile(outcome.finalTile);
                setShields(outcome.shieldsAfter);
                setRippleKey((k) => k + 1);
                if (outcome.event === 'bust') {
                  setRunActive(false);
                  setBanner(`BUST! All shields broken on snake #${outcome.landedTile}`);
                  onRecordSpin({
                    slotId: 'snakes-ladders',
                    slotTitle: `Snakes & Ladders (${board.label})`,
                    bet: activeBet,
                    win: 0,
                    multiplier: 0,
                    isBonus: false,
                  });
                } else {
                  setBanner(`SNAKE BITE! Slid ${outcome.landedTile} → ${outcome.finalTile} (${outcome.shieldsAfter} left)`);
                }
                schedule(() => {
                  setShake(false);
                  setActiveFx('none');
                  setActiveSnakeHead(null);
                  finishRoll();
                }, Math.round(380 * speed));
              }
            }, s * sMs);
          }
          return;
        }

        if (outcome.event === 'victory') {
          setActiveFx('victory');
          const winAmt = Math.round(activeBet * outcome.multiplierAfter * 100) / 100;
          onBalanceChange(winAmt);
          setLastWin(winAmt);
          setRunActive(false);
          slotAudio.playBigWin();
          particlesRef.current?.burst('#f2b824', '#38bdf8', 95);
          setBanner(`CROWNED AT 100! ×${outcome.multiplierAfter} (+$${winAmt.toFixed(2)})`);
          onRecordSpin({
            slotId: 'snakes-ladders',
            slotTitle: `Snakes & Ladders (${board.label})`,
            bet: activeBet,
            win: winAmt,
            multiplier: outcome.multiplierAfter,
            isBonus: true,
          });
          schedule(() => setActiveFx('none'), 900);
          finishRoll();
          return;
        }

        if (outcome.event === 'overshoot') {
          setBanner(`Rolled ${pf.diceValue} — need exact roll for 100!`);
        } else {
          setBanner(`Moved to #${outcome.finalTile} · ×${outcome.multiplierAfter.toFixed(2)}`);
        }
        finishRoll();
      }, afterHop);
    }, Math.round(360 * speed));
  }, [bet, board.label, board.snakes, clientSeed, nonce, onBalanceChange, onRecordSpin, playerTile, riskMode, rollsInRun, runActive, runBet, serverSeed, serverSeedHash, shields, turbo]);

  const adjustBet = (dir: -1 | 1) => {
    if (runActive || isRolling) return;
    slotAudio.playClick();
    const idx = BET_STEPS.findIndex((b) => b >= bet);
    const cur = idx === -1 ? 4 : idx;
    onBetChange(BET_STEPS[Math.max(0, Math.min(BET_STEPS.length - 1, cur + dir))]);
  };

  // Precompute 10×10 board array in visual top-to-bottom order
  const boardTiles = useMemo(() => {
    const arr: number[] = [];
    for (let r = 0; r < 10; r++) {
      const rowFromBottom = 9 - r;
      for (let c = 0; c < 10; c++) {
        const colIndex = rowFromBottom % 2 === 0 ? c : 9 - c;
        arr.push(rowFromBottom * 10 + colIndex + 1);
      }
    }
    return arr;
  }, []);

  return (
    <div
      className="h-[100dvh] w-screen overflow-hidden flex flex-col select-none relative"
      style={{
        backgroundColor: '#070a0d',
        backgroundImage: `radial-gradient(circle at 50% 40%, ${board.accent}26 0%, #0b1116 48%, #06080b 86%)`,
      }}
    >
      {/* Ambient radial glow orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {AMBIENT_ORBS.map((o, i) => {
          const sz = o.size * 2.5;
          return (
            <div
              key={i}
              className="absolute rounded-full anim-ambient-orb"
              style={{
                left: `calc(${o.left} - ${sz / 2}px)`,
                top: `calc(${o.top} - ${sz / 2}px)`,
                width: sz,
                height: sz,
                background: `radial-gradient(circle, ${o.color}24 0%, ${o.color}0a 42%, transparent 72%)`,
                animationDelay: o.delay,
              }}
            />
          );
        })}
      </div>

      <ParticleCanvas ref={particlesRef} />

      {/* Top Header */}
      <header className="h-11 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-3 border-b border-white/10 bg-black/70 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToLobby}
            aria-label="Back to lobby"
            className="h-7 px-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <HourDropLogo size={18} />
          </button>

          <div className="hidden xl:flex items-center gap-1 border-l border-white/12 pl-3">
            {SLOT_CATALOG.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSwitchGame(item.id)}
                className="h-7 px-2 rounded-md text-xs text-slate-400 hover:text-white hover:bg-white/8 whitespace-nowrap cursor-pointer"
              >
                {item.title}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onSwitchGame('golden-keno')}
              className="h-7 px-2 rounded-md text-xs text-amber-300 hover:bg-amber-500/15 whitespace-nowrap cursor-pointer"
            >
              Golden Keno
            </button>
            <button
              type="button"
              className="h-7 px-2.5 rounded-md text-xs font-bold whitespace-nowrap bg-[#22c55e] text-[#04140a] cursor-default"
            >
              Snakes &amp; Ladders
            </button>
            <button
              type="button"
              onClick={() => onSwitchGame('ludo-arena')}
              className="h-7 px-2 rounded-md text-xs text-sky-300 hover:bg-sky-500/15 whitespace-nowrap cursor-pointer"
            >
              Ludo Arena
            </button>
          </div>

          <div className="xl:hidden font-display text-lg font-extrabold text-[#22c55e] truncate">
            Snakes &amp; Ladders
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="pf-open-button"
            onClick={() => setShowFairness(true)}
            className="h-7 px-2.5 rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Provably Fair</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            aria-label="Open history"
            className="h-7 w-7 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="h-7 w-7 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Stage — Mathematically Clamped to Fit 100% on ANY Screen Height! */}
      <main
        className={`flex-1 min-h-0 flex items-start lg:items-center justify-center px-3 py-1.5 overflow-y-auto lg:overflow-hidden relative z-10 ${
          shake ? 'anim-cabinet-shake' : ''
        }`}
      >
        <div className="w-full max-w-[940px] flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-5 my-auto">
          {/* Viewport-clamped 10×10 Square Board + Direct Under-Board Bet & Roll Bar */}
          <div
            className="shrink-0 mx-auto relative flex flex-col gap-2"
            style={{
              width: 'min(92vw, calc(100dvh - 178px), 516px)',
            }}
          >
            <div
              className="aspect-square w-full rounded-2xl border-[3px] p-1.5 bg-[#0c1015] relative overflow-hidden shadow-2xl"
              style={{
                borderColor: `${board.accent}99`,
                boxShadow: `0 20px 55px -16px rgba(0,0,0,0.92), 0 0 40px -12px ${board.accent}48, inset 0 0 24px rgba(0,0,0,0.75)`,
              }}
              data-testid="snakes-board"
              data-mode={riskMode}
            >
              {/* Subtle Ambient Floating Embers inside Board */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden z-0" aria-hidden="true">
                {EMBERS.map((em, i) => (
                  <div
                    key={i}
                    className="absolute w-1.5 h-1.5 rounded-full anim-sn-ember"
                    style={{
                      left: em.left,
                      bottom: em.bottom,
                      backgroundColor: i % 2 === 0 ? '#f2b824' : board.accent,
                      animationDelay: em.delay,
                    }}
                  />
                ))}
              </div>

              {/* 10×10 Tactile Tile Grid */}
              <div className="grid grid-cols-10 grid-rows-10 w-full h-full gap-[2px] relative z-[1]">
                {boardTiles.map((num) => {
                  const isStart = num === 1;
                  const isFinish = num === 100;
                  const isLadderBase = board.ladders[num] !== undefined;
                  const isSnakeHead = board.snakes[num] !== undefined;
                  const isTrail = trailTiles.includes(num);
                  const { row, col } = tileToGridCoord(num);
                  const isEven = (row + col) % 2 === 0;
                  return (
                    <div
                      key={num}
                      className={`rounded-[5px] flex items-start justify-start p-0.5 sm:p-1 text-[8px] sm:text-[10px] font-mono font-bold tabular-nums relative border transition-colors ${
                        isFinish
                          ? 'bg-gradient-to-br from-[#fef08a] via-[#f59e0b] to-[#b45309] text-[#140e06] border-[#fef9c3]'
                          : isStart
                            ? 'bg-gradient-to-br from-emerald-900 to-emerald-950 text-emerald-200 border-emerald-500/50'
                            : isSnakeHead
                              ? 'bg-gradient-to-br from-rose-950/90 to-[#180a0d] text-rose-300 border-rose-500/40'
                              : isLadderBase
                                ? 'bg-gradient-to-br from-amber-950/85 to-[#171209] text-amber-200 border-amber-400/40'
                                : isTrail
                                  ? 'bg-[#1c2b3a] text-sky-200 border-sky-400/35'
                                  : isEven
                                    ? 'bg-[#161c26] text-slate-400 border-white/[0.04]'
                                    : 'bg-[#11161e] text-slate-500 border-white/[0.03]'
                      }`}
                    >
                      <span className="leading-none relative z-10">{num}</span>
                      {isFinish && (
                        <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#140e06] absolute inset-0 m-auto drop-shadow" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Artisan 3D Golden Ladders & Bioluminescent Viper Snakes */}
              <SnakesBoardArt
                riskMode={riskMode}
                activeSnakeHead={activeSnakeHead}
                activeLadderBase={activeLadderBase}
              />

              {/* Animated Player Token + Expanding Landing Ripple Ring */}
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center"
                style={{
                  left: `${tokenPos.x}%`,
                  top: `${tokenPos.y}%`,
                  width: '9%',
                  height: '9%',
                  transition: activeFx === 'ladder' || activeFx === 'snake' || activeFx === 'bust' ? 'left 70ms linear, top 70ms linear' : 'left 140ms cubic-bezier(0.22,1,0.36,1), top 140ms cubic-bezier(0.22,1,0.36,1)',
                }}
                data-testid="snakes-player-token"
                data-tile={playerTile}
              >
                {/* Expanding Landing Ripple */}
                <div
                  key={`rip_${rippleKey}`}
                  className="absolute inset-0 rounded-full border-2 anim-sn-ripple"
                  style={{
                    borderColor:
                      activeFx === 'snake' || activeFx === 'bust' ? '#f43f5e' : activeFx === 'ladder' ? '#fef08a' : '#38bdf8',
                  }}
                />
                {/* Player Pawn with Parabolic Hop Arc */}
                <div
                  key={`hop_${hopTick}`}
                  className={`w-[72%] h-[72%] rounded-full border-2 border-[#fef08a] flex items-center justify-center shadow-lg ${
                    activeFx === 'none' ? 'anim-sn-hop' : ''
                  } ${
                    activeFx === 'snake' || activeFx === 'bust'
                      ? 'bg-gradient-to-br from-rose-400 to-rose-700 scale-125'
                      : activeFx === 'ladder' || activeFx === 'victory'
                        ? 'bg-gradient-to-br from-[#fef08a] to-[#d97706] scale-125'
                        : 'bg-gradient-to-br from-[#7dd3fc] via-[#0ea5e9] to-[#0369a1]'
                  }`}
                  style={{
                    boxShadow:
                      activeFx === 'snake' || activeFx === 'bust'
                        ? '0 0 22px rgba(244,63,94,0.95)'
                        : activeFx === 'ladder' || activeFx === 'victory'
                          ? '0 0 24px rgba(254,240,138,0.95)'
                          : '0 0 20px rgba(56,189,248,0.95), 0 4px 8px rgba(0,0,0,0.8)',
                  }}
                >
                  <div className="w-2 h-2 rounded-full bg-white shadow" />
                </div>
              </div>

              {/* Dramatic Bite Fang Slash / Ladder Burst Overlay */}
              {(activeFx === 'snake' || activeFx === 'bust') && (
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-rose-950/30">
                  <svg viewBox="0 0 120 120" className="w-36 h-36 anim-sn-fang" aria-hidden="true">
                    <path d="M18 12 L52 108 M44 8 L76 108 M72 16 L104 104" stroke="#fef08a" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
                    <path d="M18 12 L52 108 M44 8 L76 108 M72 16 L104 104" stroke="#ef4444" strokeWidth="10" strokeLinecap="round" opacity="0.45" />
                  </svg>
                  <div className="absolute bottom-4 px-4 py-1 rounded-xl bg-black/90 border-2 border-rose-500 font-display text-2xl font-extrabold text-[#fca5a5] anim-big-win">
                    {activeFx === 'bust' ? 'BUST!' : 'SNAKE BITE!'}
                  </div>
                </div>
              )}

              {activeFx === 'ladder' && (
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-amber-500/12">
                  <div className="px-5 py-1.5 rounded-xl bg-black/90 border-2 border-[#f2b824] font-display text-2xl font-extrabold text-[#fef08a] anim-big-win shadow-2xl">
                    LADDER BOOST!
                  </div>
                </div>
              )}

              {activeFx === 'victory' && (
                <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-amber-500/18">
                  <div className="px-6 py-2 rounded-2xl bg-black/90 border-2 border-[#fef08a] font-display text-3xl font-extrabold text-[#fef08a] anim-big-win shadow-2xl flex items-center gap-2">
                    <Crown className="w-6 h-6" />
                    <span>VICTORY!</span>
                  </div>
                </div>
              )}
            </div>

            {/* Direct Under-Board Action Bar: Place Bet / Roll Dice / Cash Out */}
            <div
              className="w-full rounded-xl border border-white/15 bg-[#0e131b]/95 p-2 flex flex-wrap sm:flex-nowrap items-center gap-2 shadow-xl"
              data-testid="snakes-action-bar"
            >
              {/* Bet Selector */}
              <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-black/50 px-1 py-0.5 shrink-0">
                <button
                  type="button"
                  disabled={runActive || isRolling || bet <= BET_STEPS[0]}
                  onClick={() => adjustBet(-1)}
                  aria-label="Decrease bet"
                  className="h-8 w-7 rounded-md bg-white/8 hover:bg-white/16 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <div className="px-1.5 text-center leading-tight min-w-[50px]">
                  <div className="text-[8px] text-slate-400 uppercase tracking-wider">Bet</div>
                  <div data-testid="bet-display" className="font-mono text-xs font-bold text-white tabular-nums">
                    ${bet.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={runActive || isRolling || bet >= BET_STEPS[BET_STEPS.length - 1]}
                  onClick={() => adjustBet(1)}
                  aria-label="Increase bet"
                  className="h-8 w-7 rounded-md bg-white/8 hover:bg-white/16 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Primary Place Bet / Roll Dice CTA */}
              <button
                type="button"
                data-testid="snakes-roll-button"
                disabled={isRolling}
                onClick={handleRoll}
                className="flex-1 min-w-[120px] h-10 rounded-lg font-display text-lg sm:text-xl font-extrabold tracking-wide flex items-center justify-center gap-1.5 transition-transform active:scale-97 disabled:opacity-55 cursor-pointer shadow-lg"
                style={{ backgroundColor: board.accent, color: '#08120c' }}
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span className="truncate">
                  {runActive ? 'ROLL DICE' : `PLACE BET ($${bet.toFixed(2)})`}
                </span>
              </button>

              {runActive && rollsInRun > 0 && (
                <button
                  type="button"
                  data-testid="snakes-cashout-button"
                  disabled={isRolling}
                  onClick={handleCashout}
                  className="h-10 px-3 rounded-lg bg-[#f2b824] text-[#140e06] font-display text-base sm:text-lg font-extrabold tracking-wide flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer active:scale-97 disabled:opacity-50"
                >
                  CASH ${potentialCashout.toFixed(2)}
                </button>
              )}
            </div>
          </div>

          {/* Compact Right Control & Provably Fair Panel */}
          <aside className="w-full max-w-[340px] lg:w-[250px] shrink-0 rounded-2xl border border-white/12 bg-[#10141b]/95 p-3.5 flex flex-col gap-2.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-2xl font-extrabold text-[#22c55e] leading-none">
                Snakes &amp; Ladders
              </h1>
              <span className="font-mono text-xs font-bold text-[#f2b824]">
                Max {board.maxMultiplier}×
              </span>
            </div>

            {/* Risk Map Toggle */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/45 border border-white/10">
              {(['classic', 'viper', 'inferno'] as SnakesRiskMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`snakes-mode-${m}`}
                  disabled={runActive || isRolling}
                  onClick={() => {
                    slotAudio.playClick();
                    setRiskMode(m);
                    moveTokenToTile(1);
                    setTrailTiles([]);
                    setShields(SNAKES_MAX_SHIELDS);
                    setBanner(null);
                  }}
                  className={`py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-45 ${
                    riskMode === m ? 'text-[#0b0e12]' : 'text-slate-400 hover:text-white'
                  }`}
                  style={riskMode === m ? { backgroundColor: SNAKES_BOARDS[m].accent } : undefined}
                >
                  {SNAKES_BOARDS[m].label}
                </button>
              ))}
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/10 bg-black/40 py-1.5 px-2 text-center">
                <div className="text-[9px] text-slate-400 uppercase tracking-wider">Tile</div>
                <div className="font-mono text-lg font-extrabold text-white tabular-nums leading-tight">
                  {playerTile}/100
                </div>
              </div>
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 py-1.5 px-2 text-center">
                <div className="text-[9px] text-amber-300/80 uppercase tracking-wider">Multiplier</div>
                <div className="font-mono text-lg font-extrabold text-[#fef08a] tabular-nums leading-tight">
                  ×{currentMult.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] text-slate-400">Snake Shields</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: SNAKES_MAX_SHIELDS }, (_, i) => (
                  <Heart
                    key={i}
                    className={`w-4 h-4 ${i < shields ? 'text-rose-400 fill-rose-400' : 'text-slate-700'}`}
                  />
                ))}
              </div>
            </div>

            {/* 3D Casino Dice Showcase */}
            <div className="rounded-xl border border-white/10 bg-black/45 p-3 flex flex-col items-center gap-2">
              <Dice3D value={diceValue} rolling={isRolling} accent={board.accent} size="md" />
              {banner && (
                <div data-testid="snakes-banner" className="text-center text-[11px] font-semibold text-slate-200 leading-snug">
                  {banner}
                </div>
              )}
            </div>

            {/* Provably Fair Proof Chip */}
            <button
              type="button"
              onClick={() => setShowFairness(true)}
              className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-2.5 py-1.5 text-left hover:bg-emerald-500/15 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-[10px] text-emerald-300 font-semibold">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  HMAC-SHA256 Fair
                </span>
                <span className="font-mono">n={nonce}</span>
              </div>
              <div className="font-mono text-[9px] text-slate-400 truncate mt-0.5">
                {serverSeedHash || 'Generating seed hash...'}
              </div>
            </button>
          </aside>
        </div>
      </main>

      {/* Bottom Dock */}
      <footer className="shrink-0 border-t border-white/10 bg-[#0d0f14]/95 px-2.5 sm:px-5 py-1.5 sm:py-2 z-20">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={onToggleTurbo}
            aria-label={turbo ? 'Disable turbo' : 'Enable turbo'}
            className={`h-8 w-8 sm:h-9 sm:w-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer ${
              turbo
                ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#38bdf8]'
                : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Zap className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3 sm:gap-7">
            <div className="leading-tight">
              <div className="text-[9px] sm:text-[10px] text-slate-400">BALANCE</div>
              <div data-testid="balance-display" className="font-mono text-xs sm:text-base font-bold text-white tabular-nums">
                ${balance.toFixed(2)}
              </div>
            </div>
            <div className="leading-tight">
              <div className="text-[9px] sm:text-[10px] text-slate-400">LAST WIN</div>
              <div className="font-mono text-xs sm:text-base font-bold tabular-nums text-[#f2b824]">
                ${lastWin.toFixed(2)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowFairness(true)}
            aria-label="Verify rolls"
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/12 text-xs font-bold text-emerald-300 flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span className="hidden sm:inline">Verify Rolls</span>
          </button>
        </div>
      </footer>

      {/* Provably Fair Modal */}
      {showFairness && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setShowFairness(false)}
          role="dialog"
          aria-label="Provably Fair Verifier"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-emerald-500/35 bg-[#10141c] p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <h2 className="font-display text-2xl font-extrabold text-white">Provably Fair Engine</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowFairness(false)}
                aria-label="Close"
                className="h-8 w-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Active Server Seed Hash (SHA-256)</label>
                <div className="font-mono text-[11px] bg-black/50 border border-white/10 rounded-lg px-2.5 py-2 break-all text-emerald-300">
                  {serverSeedHash}
                </div>
              </div>
              <div className="grid sm:grid-cols-[1fr_110px] gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">Your Client Seed</label>
                  <input
                    type="text"
                    value={clientSeed}
                    disabled={isRolling}
                    onChange={(e) => setClientSeed(e.target.value)}
                    className="w-full h-9 rounded-lg border border-white/15 bg-black/45 px-2.5 font-mono text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Next Nonce</label>
                  <div className="h-9 rounded-lg border border-white/10 bg-black/45 px-2.5 font-mono text-xs text-white flex items-center">
                    {nonce}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={rotateServerSeed}
                className="w-full h-9 rounded-lg bg-emerald-500 text-[#04140a] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Rotate Seed &amp; Reveal Previous Server Seed</span>
              </button>
              {lastRevealedSeed && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1">
                  <div className="text-[10px] text-amber-300 font-bold">Last Revealed Server Seed</div>
                  <div className="font-mono text-[10px] break-all text-white">{lastRevealedSeed.seed}</div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">Recent Roll Proofs</div>
              {proofLogs.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">Roll the dice to generate HMAC-SHA256 proofs.</div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {proofLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-white/10 bg-black/40 p-2 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-white">
                          Dice <strong>{log.diceValue}</strong> · n={log.nonce} · {log.fromTile}→{log.finalTile}
                        </div>
                        <div className="font-mono text-[9px] text-slate-500 truncate">
                          HMAC: {log.hmacHex.slice(0, 28)}…
                        </div>
                      </div>
                      {log.verified ? (
                        <span className="text-emerald-400 font-bold flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                        </span>
                      ) : log.revealedServerSeed ? (
                        <button
                          type="button"
                          onClick={() => verifyLog(log.id)}
                          className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 font-bold shrink-0 cursor-pointer"
                        >
                          Verify
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-500 shrink-0">Rotate to verify</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showHistory && <HistoryModal history={history} onClose={() => setShowHistory(false)} />}
    </div>
  );
};
