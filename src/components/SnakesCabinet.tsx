import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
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
    const nextSeed = generateRandomHex(32);
    setServerSeed(nextSeed);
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
    particlesRef.current?.burst('#f2b824', '#22c55e', 42);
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
      setPlayerTile(1);
      setShields(SNAKES_MAX_SHIELDS);
      setRollsInRun(0);
      setRunActive(true);
      setLastWin(0);
    }

    setIsRolling(true);
    isRollingRef.current = true;
    setActiveFx('none');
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

    // Dice tumble reveal
    schedule(() => {
      setDiceValue(pf.diceValue);
      setRollsInRun(activeRolls + 1);

      // Step-by-step tile hopping animation
      const hopMs = Math.round(125 * speed);
      const path = outcome.stepPath.length > 0 ? outcome.stepPath : [outcome.landedTile];
      path.forEach((tileNum, idx) => {
        schedule(() => {
          setPlayerTile(tileNum);
          slotAudio.playKenoBall(idx, false);
        }, idx * hopMs);
      });

      const afterHop = path.length * hopMs + Math.round(100 * speed);
      schedule(() => {
        // Trigger Ladder / Snake / Victory / Bust visual effects!
        if (outcome.event === 'ladder') {
          setActiveFx('ladder');
          slotAudio.playLadderClimb();
          particlesRef.current?.burst('#f2b824', '#22c55e', 48);
          setPlayerTile(outcome.finalTile);
          setBanner(`LADDER BOOST! ${outcome.landedTile} → ${outcome.finalTile} (×${outcome.multiplierAfter.toFixed(2)})`);
        } else if (outcome.event === 'snake') {
          setActiveFx('snake');
          setShake(true);
          slotAudio.playSnakeBite();
          particlesRef.current?.burst('#ef4444', '#a855f7', 42);
          setPlayerTile(outcome.finalTile);
          setShields(outcome.shieldsAfter);
          setBanner(`SNAKE BITE! Slid ${outcome.landedTile} → ${outcome.finalTile} (${outcome.shieldsAfter} shields left)`);
          schedule(() => setShake(false), 340);
        } else if (outcome.event === 'bust') {
          setActiveFx('bust');
          setShake(true);
          slotAudio.playGoldenMiss();
          particlesRef.current?.burst('#ef4444', '#7f1d1d', 52);
          setPlayerTile(outcome.finalTile);
          setShields(0);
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
          schedule(() => setShake(false), 380);
        } else if (outcome.event === 'victory') {
          setActiveFx('victory');
          const winAmt = Math.round(activeBet * outcome.multiplierAfter * 100) / 100;
          onBalanceChange(winAmt);
          setLastWin(winAmt);
          setRunActive(false);
          slotAudio.playBigWin();
          particlesRef.current?.burst('#f2b824', '#38bdf8', 90);
          setBanner(`CROWNED AT 100! ×${outcome.multiplierAfter} (+$${winAmt.toFixed(2)})`);
          onRecordSpin({
            slotId: 'snakes-ladders',
            slotTitle: `Snakes & Ladders (${board.label})`,
            bet: activeBet,
            win: winAmt,
            multiplier: outcome.multiplierAfter,
            isBonus: true,
          });
        } else if (outcome.event === 'overshoot') {
          setBanner(`Rolled ${pf.diceValue} — need exact roll for 100!`);
        } else {
          setBanner(`Moved to #${outcome.finalTile} · ×${outcome.multiplierAfter.toFixed(2)}`);
        }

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

        schedule(() => setActiveFx('none'), 650);
        setIsRolling(false);
        isRollingRef.current = false;
      }, afterHop);
    }, Math.round(320 * speed));
  }, [bet, board.label, clientSeed, nonce, onBalanceChange, onRecordSpin, playerTile, riskMode, rollsInRun, runActive, runBet, serverSeed, serverSeedHash, shields, turbo]);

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

  const tokenCoord = tileToGridCoord(playerTile);

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col select-none relative"
      style={{
        backgroundColor: '#080b0e',
        backgroundImage: `radial-gradient(circle at 50% 40%, ${board.accent}22 0%, #0d1216 48%, #07090b 86%)`,
      }}
    >
      {/* Lightweight ambient glow */}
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
                background: `radial-gradient(circle, ${o.color}26 0%, ${o.color}0a 42%, transparent 72%)`,
                animationDelay: o.delay,
              }}
            />
          );
        })}
      </div>

      <ParticleCanvas ref={particlesRef} />

      {/* Top Navigation Bar */}
      <header className="h-12 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-3 border-b border-white/10 bg-black/65 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToLobby}
            aria-label="Back to lobby"
            className="h-8 px-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <HourDropLogo size={20} />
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

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="pf-open-button"
            onClick={() => setShowFairness(true)}
            className="h-8 px-2.5 rounded-lg border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Provably Fair</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            aria-label="Open history"
            className="h-8 w-8 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="h-8 w-8 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <main
        className={`flex-1 min-h-0 flex items-center justify-center px-3 py-2 overflow-y-auto relative z-10 ${
          shake ? 'anim-cabinet-shake' : ''
        }`}
      >
        <div className="w-full max-w-[920px] grid lg:grid-cols-[1fr_250px] gap-4 items-center">
          {/* 10×10 Serpentine Board with SVG Ladders & Snakes Overlay */}
          <div className="w-full max-w-[540px] mx-auto relative">
            <div
              className="aspect-square w-full rounded-2xl border-2 p-1.5 bg-[#0e1217] relative overflow-hidden shadow-2xl"
              style={{
                borderColor: `${board.accent}88`,
                boxShadow: `0 22px 55px -16px rgba(0,0,0,0.9), 0 0 38px -12px ${board.accent}44`,
              }}
              data-testid="snakes-board"
              data-mode={riskMode}
            >
              {/* 10×10 Tile Grid */}
              <div className="grid grid-cols-10 grid-rows-10 w-full h-full gap-[2px]">
                {boardTiles.map((num) => {
                  const isStart = num === 1;
                  const isFinish = num === 100;
                  const isLadderBase = board.ladders[num] !== undefined;
                  const isSnakeHead = board.snakes[num] !== undefined;
                  const isEven = (tileToGridCoord(num).row + tileToGridCoord(num).col) % 2 === 0;
                  return (
                    <div
                      key={num}
                      className={`rounded-sm flex items-start justify-start p-0.5 sm:p-1 text-[9px] sm:text-[10px] font-mono font-bold tabular-nums relative ${
                        isFinish
                          ? 'bg-gradient-to-br from-[#f2b824] to-[#b45309] text-[#140e06]'
                          : isStart
                            ? 'bg-emerald-950/90 text-emerald-300'
                            : isSnakeHead
                              ? 'bg-rose-950/65 text-rose-300'
                              : isLadderBase
                                ? 'bg-amber-950/55 text-amber-300'
                                : isEven
                                  ? 'bg-[#171d26] text-slate-400'
                                  : 'bg-[#121720] text-slate-500'
                      }`}
                    >
                      <span className="leading-none">{num}</span>
                      {isFinish && (
                        <Crown className="w-3.5 h-3.5 text-[#140e06] absolute inset-0 m-auto" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* SVG Golden Ladders & Bioluminescent Snakes Overlay */}
              <svg
                viewBox="0 0 100 100"
                className="pointer-events-none absolute inset-1.5 w-[calc(100%-12px)] h-[calc(100%-12px)] z-10"
                aria-hidden="true"
              >
                {/* Golden Ladders */}
                {Object.entries(board.ladders).map(([fromStr, toTile]) => {
                  const a = tileToPercentCenter(Number(fromStr));
                  const b = tileToPercentCenter(toTile);
                  const dx = b.x - a.x;
                  const dy = b.y - a.y;
                  const len = Math.hypot(dx, dy) || 1;
                  const nx = (-dy / len) * 1.45;
                  const ny = (dx / len) * 1.45;
                  const rungs = Math.max(3, Math.floor(len / 5.5));
                  return (
                    <g key={`ld_${fromStr}`} opacity="0.92">
                      {/* Glow backing */}
                      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f2b824" strokeWidth="4.4" strokeLinecap="round" opacity="0.16" />
                      {/* Rails */}
                      <line x1={a.x - nx} y1={a.y - ny} x2={b.x - nx} y2={b.y - ny} stroke="#fbbf24" strokeWidth="0.95" strokeLinecap="round" />
                      <line x1={a.x + nx} y1={a.y + ny} x2={b.x + nx} y2={b.y + ny} stroke="#fef08a" strokeWidth="0.95" strokeLinecap="round" />
                      {/* Rungs */}
                      {Array.from({ length: rungs }, (_, r) => {
                        const t = (r + 1) / (rungs + 1);
                        const rx = a.x + dx * t;
                        const ry = a.y + dy * t;
                        return (
                          <line
                            key={r}
                            x1={rx - nx}
                            y1={ry - ny}
                            x2={rx + nx}
                            y2={ry + ny}
                            stroke="#fef08a"
                            strokeWidth="0.7"
                          />
                        );
                      })}
                    </g>
                  );
                })}

                {/* Neon Viper Snakes */}
                {Object.entries(board.snakes).map(([headStr, tailTile], idx) => {
                  const h = tileToPercentCenter(Number(headStr));
                  const t = tileToPercentCenter(tailTile);
                  const mx = (h.x + t.x) / 2;
                  const my = (h.y + t.y) / 2;
                  const side = idx % 2 === 0 ? 1 : -1;
                  const c1x = mx + side * 12;
                  const c1y = (h.y + my) / 2;
                  const c2x = mx - side * 12;
                  const c2y = (my + t.y) / 2;
                  const pathD = `M ${h.x} ${h.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${t.x} ${t.y}`;
                  const snakeCol = riskMode === 'inferno' ? '#ef4444' : riskMode === 'viper' ? '#f97316' : '#f43f5e';
                  return (
                    <g key={`sn_${headStr}`} opacity="0.9">
                      <path d={pathD} fill="none" stroke={snakeCol} strokeWidth="4.2" strokeLinecap="round" opacity="0.2" />
                      <path d={pathD} fill="none" stroke={snakeCol} strokeWidth="2.1" strokeLinecap="round" />
                      <path d={pathD} fill="none" stroke="#fef08a" strokeWidth="0.65" strokeDasharray="1.8 2.4" strokeLinecap="round" opacity="0.8" />
                      {/* Snake Head */}
                      <circle cx={h.x} cy={h.y} r="2.6" fill={snakeCol} stroke="#fef08a" strokeWidth="0.55" />
                      <circle cx={h.x - 0.8} cy={h.y - 0.5} r="0.55" fill="#fef08a" />
                      <circle cx={h.x + 0.8} cy={h.y - 0.5} r="0.55" fill="#fef08a" />
                    </g>
                  );
                })}
              </svg>

              {/* Animated Player Token */}
              <div
                className="pointer-events-none absolute z-20 transition-all duration-200 ease-out flex items-center justify-center"
                style={{
                  width: '10%',
                  height: '10%',
                  left: `${tokenCoord.col * 10}%`,
                  top: `${tokenCoord.row * 10}%`,
                }}
                data-testid="snakes-player-token"
                data-tile={playerTile}
              >
                <div
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#fef08a] flex items-center justify-center shadow-lg ${
                    activeFx === 'snake' || activeFx === 'bust'
                      ? 'bg-rose-500 scale-125'
                      : activeFx === 'ladder' || activeFx === 'victory'
                        ? 'bg-[#f2b824] scale-125 anim-keno-gold'
                        : 'bg-gradient-to-br from-[#38bdf8] to-[#0284c7]'
                  }`}
                  style={{ boxShadow: '0 0 18px rgba(56,189,248,0.9)' }}
                >
                  <div className="w-2.5 h-2.5 rounded-full bg-white" />
                </div>
              </div>

              {/* Event Flash Overlay */}
              {activeFx !== 'none' && (
                <div
                  className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
                  style={{
                    backgroundColor:
                      activeFx === 'snake' || activeFx === 'bust'
                        ? 'rgba(239,68,68,0.22)'
                        : 'rgba(242,184,36,0.16)',
                  }}
                >
                  <div className="px-4 py-1.5 rounded-xl bg-black/85 border border-white/25 font-display text-2xl font-extrabold tracking-wide anim-big-win" style={{ color: activeFx === 'snake' || activeFx === 'bust' ? '#fca5a5' : '#fef08a' }}>
                    {activeFx === 'ladder'
                      ? 'LADDER BOOST!'
                      : activeFx === 'snake'
                        ? 'SNAKE BITE!'
                        : activeFx === 'bust'
                          ? 'BUST!'
                          : 'VICTORY!'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Live Control & Provably Fair Card */}
          <aside className="rounded-2xl border border-white/12 bg-[#10141b]/95 p-4 flex flex-col gap-3.5 shadow-2xl">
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
                    setPlayerTile(1);
                    setShields(SNAKES_MAX_SHIELDS);
                    setBanner(null);
                  }}
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-45 ${
                    riskMode === m
                      ? 'text-[#0b0e12]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  style={riskMode === m ? { backgroundColor: SNAKES_BOARDS[m].accent } : undefined}
                >
                  {SNAKES_BOARDS[m].label}
                </button>
              ))}
            </div>

            {/* Live Multiplier + Tile + Shields */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/10 bg-black/40 p-2.5 text-center">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">Tile</div>
                <div className="font-mono text-xl font-extrabold text-white tabular-nums">
                  {playerTile}/100
                </div>
              </div>
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-center">
                <div className="text-[10px] text-amber-300/80 uppercase tracking-wider">Multiplier</div>
                <div className="font-mono text-xl font-extrabold text-[#fef08a] tabular-nums">
                  ×{currentMult.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-slate-400">Snake Shields</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: SNAKES_MAX_SHIELDS }, (_, i) => (
                  <Heart
                    key={i}
                    className={`w-4 h-4 ${
                      i < shields ? 'text-rose-400 fill-rose-400' : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* 3D Casino Dice Showcase */}
            <div className="rounded-xl border border-white/10 bg-black/45 p-3.5 flex flex-col items-center gap-2.5">
              <Dice3D value={diceValue} rolling={isRolling} accent={board.accent} size="lg" />
              {banner && (
                <div
                  data-testid="snakes-banner"
                  className="text-center text-xs font-semibold text-slate-200 leading-snug"
                >
                  {banner}
                </div>
              )}
            </div>

            {/* Action Buttons: Roll + Cash Out */}
            <div className="space-y-2">
              <button
                type="button"
                data-testid="snakes-roll-button"
                disabled={isRolling}
                onClick={handleRoll}
                className="w-full h-11 rounded-xl font-display text-xl font-extrabold tracking-wide flex items-center justify-center gap-2 transition-transform active:scale-97 disabled:opacity-55 cursor-pointer shadow-lg"
                style={{
                  backgroundColor: board.accent,
                  color: '#08120c',
                }}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{runActive ? 'ROLL DICE' : `START ($${bet.toFixed(2)})`}</span>
              </button>

              {runActive && rollsInRun > 0 && (
                <button
                  type="button"
                  data-testid="snakes-cashout-button"
                  disabled={isRolling}
                  onClick={handleCashout}
                  className="w-full h-10 rounded-xl bg-[#f2b824] text-[#140e06] font-display text-lg font-extrabold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer active:scale-97 disabled:opacity-50"
                >
                  <span>CASH OUT ${potentialCashout.toFixed(2)}</span>
                </button>
              )}
            </div>

            {/* Compact Provably Fair Proof Chip */}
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
      <footer className="shrink-0 border-t border-white/10 bg-[#0d0f14]/95 px-3 sm:px-5 py-2.5 z-20">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onToggleTurbo}
            aria-label={turbo ? 'Disable turbo' : 'Enable turbo'}
            className={`h-10 w-10 rounded-xl border flex items-center justify-center cursor-pointer ${
              turbo
                ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#38bdf8]'
                : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Zap className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-5 sm:gap-7">
            <div className="leading-tight">
              <div className="text-[10px] text-slate-400">BALANCE</div>
              <div data-testid="balance-display" className="font-mono text-sm sm:text-lg font-bold text-white tabular-nums">
                ${balance.toFixed(2)}
              </div>
            </div>
            <div className="leading-tight">
              <div className="text-[10px] text-slate-400">LAST WIN</div>
              <div className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[#f2b824]">
                ${lastWin.toFixed(2)}
              </div>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-black/45 px-1.5 py-1">
              <button
                type="button"
                disabled={runActive || isRolling || bet <= BET_STEPS[0]}
                onClick={() => adjustBet(-1)}
                aria-label="Decrease bet"
                className="h-7 w-7 rounded-lg bg-white/8 hover:bg-white/16 flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <div className="px-2 text-center leading-tight min-w-[54px]">
                <div className="text-[9px] text-slate-400">BET</div>
                <div className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                  ${bet.toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                disabled={runActive || isRolling || bet >= BET_STEPS[BET_STEPS.length - 1]}
                onClick={() => adjustBet(1)}
                aria-label="Increase bet"
                className="h-7 w-7 rounded-lg bg-white/8 hover:bg-white/16 flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowFairness(true)}
            className="h-10 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/12 text-xs font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Verify Rolls</span>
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
                <h2 className="font-display text-2xl font-extrabold text-white">
                  Provably Fair Engine
                </h2>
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
