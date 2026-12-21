import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  History,
  Info,
  Play,
  Repeat,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BET_STEPS, SLOT_CATALOG } from '../games/catalog';
import {
  createInitialArcadeGrid,
  createInitialHexBoard,
  createInitialMegawaysState,
  createInitialReactorGrid,
  createInitialVaultDisplay,
  createVaultRespinState,
  spinArcadeDrum,
  spinHexagonal,
  spinMegaways,
  spinReactor7x7,
  spinVaultBase,
  stepVaultRespin,
} from '../games/patterns';
import {
  DrumWinLine,
  GameId,
  HexCell,
  MegawaysCell,
  ReactorCell,
  ReactorModifierEvent,
  SlotDefinition,
  SpinHistoryEntry,
  VaultOrb,
  VaultRespinState,
} from '../games/types';
import { slotAudio } from '../lib/audio';
import { HourDropLogo } from './HourDropLogo';
import { ParticleCanvas, ParticleCanvasHandle } from './ParticleCanvas';
import { AutoplayModal, BonusBuyModal, HistoryModal, PaytableModal } from './SlotModals';
import { UniversalFairnessModal } from './UniversalFairnessModal';
import { ArcadeDrumBoard } from './boards/ArcadeDrumBoard';
import { HexagonalBoard } from './boards/HexagonalBoard';
import { HoldAndWinBoard } from './boards/HoldAndWinBoard';
import { MegawaysBoard } from './boards/MegawaysBoard';
import { Reactor7x7Board } from './boards/Reactor7x7Board';

interface PatternSlotCabinetProps {
  slot: SlotDefinition;
  balance: number;
  bet: number;
  muted: boolean;
  turbo: boolean;
  history: SpinHistoryEntry[];
  onBackToLobby: () => void;
  onSwitchSlot: (slotId: GameId) => void;
  onBalanceChange: (delta: number) => void;
  onBetChange: (bet: number) => void;
  onToggleMute: () => void;
  onToggleTurbo: () => void;
  onRecordSpin: (entry: Omit<SpinHistoryEntry, 'id' | 'timestamp'>) => void;
}

const AMBIENT_ORBS = [
  { left: '8%', top: '20%', size: 120, delay: '0s' },
  { left: '86%', top: '28%', size: 150, delay: '1.6s' },
  { left: '16%', top: '76%', size: 100, delay: '3.1s' },
  { left: '80%', top: '72%', size: 130, delay: '2.2s' },
];

export const PatternSlotCabinet: React.FC<PatternSlotCabinetProps> = ({
  slot,
  balance,
  bet,
  muted,
  turbo,
  history,
  onBackToLobby,
  onSwitchSlot,
  onBalanceChange,
  onBetChange,
  onToggleMute,
  onToggleTurbo,
  onRecordSpin,
}) => {
  // Shared controls
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWin, setLastWin] = useState(0);
  const [displayedWin, setDisplayedWin] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [bonusMode, setBonusMode] = useState(false);
  const [freeSpinsLeft, setFreeSpinsLeft] = useState(0);
  const [autoplayLeft, setAutoplayLeft] = useState(0);

  // Modals & Big Win
  const [showPaytable, setShowPaytable] = useState(false);
  const [showBonusBuy, setShowBonusBuy] = useState(false);
  const [showAutoplay, setShowAutoplay] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showFairness, setShowFairness] = useState(false);
  const [bigWinOverlay, setBigWinOverlay] = useState<{
    tier: 'BIG' | 'MEGA' | 'EPIC';
    amount: number;
    mult: number;
  } | null>(null);

  // 1. Megaways state
  const [mwInit] = useState(() => createInitialMegawaysState());
  const [mwHeights, setMwHeights] = useState<number[]>(mwInit.heights);
  const [mwCols, setMwCols] = useState<MegawaysCell[][]>(mwInit.columns);
  const [mwTracker, setMwTracker] = useState<MegawaysCell[]>(mwInit.tracker);
  const [mwWays, setMwWays] = useState(() => mwInit.heights.reduce((p, h) => p * h, 1));
  const [mwMult, setMwMult] = useState(1);
  const [mwSpinCols, setMwSpinCols] = useState<boolean[]>([false, false, false, false, false, false]);
  const [mwWinMain, setMwWinMain] = useState<Set<string>>(new Set());
  const [mwWinTracker, setMwWinTracker] = useState<Set<number>>(new Set());

  // 2. Hexagonal state
  const [hexBoard, setHexBoard] = useState<HexCell[]>(() => createInitialHexBoard());
  const [hexMult, setHexMult] = useState(1);
  const [hexWinIdx, setHexWinIdx] = useState<Set<number>>(new Set());

  // 3. Hold & Win Vault state
  const [vaultInit] = useState(() => createInitialVaultDisplay());
  const [vaultBase, setVaultBase] = useState<string[]>(vaultInit.baseSymbols);
  const [vaultOrbs, setVaultOrbs] = useState<(VaultOrb | null)[]>(vaultInit.lockedOrbs);
  const [vaultHold, setVaultHold] = useState<VaultRespinState | null>(null);

  // 4. Reactor 7x7 state
  const [rxGrid, setRxGrid] = useState<ReactorCell[][]>(() => createInitialReactorGrid());
  const [rxCharge, setRxCharge] = useState(0);
  const [rxWinKeys, setRxWinKeys] = useState<Set<string>>(new Set());
  const [rxModifier, setRxModifier] = useState<ReactorModifierEvent | null>(null);

  // 5. Arcade Drum 3x3 state
  const [drGrid, setDrGrid] = useState<string[][]>(() => createInitialArcadeGrid());
  const [drMult, setDrMult] = useState(1);
  const [drSpinningCols, setDrSpinningCols] = useState<boolean[]>([false, false, false]);
  const [drDrumSpinning, setDrDrumSpinning] = useState(false);
  const [drWinLines, setDrWinLines] = useState<DrumWinLine[]>([]);
  const [drNudged, setDrNudged] = useState(false);

  const timersRef = useRef<number[]>([]);
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);
  const balanceRef = useRef(balance);
  const isSpinningRef = useRef(false);
  const bonusModeRef = useRef(false);
  const freeSpinsRef = useRef(0);
  const vaultHoldRef = useRef<VaultRespinState | null>(null);
  const autoplayRef = useRef(0);

  balanceRef.current = balance;
  isSpinningRef.current = isSpinning;
  bonusModeRef.current = bonusMode;
  freeSpinsRef.current = freeSpinsLeft;
  vaultHoldRef.current = vaultHold;
  autoplayRef.current = autoplayLeft;

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };
  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    document.body.dataset.state = 'playing';
    return () => clearTimers();
  }, []);

  // Reset per-game state cleanly on switch
  useEffect(() => {
    clearTimers();
    setIsSpinning(false);
    isSpinningRef.current = false;
    setLastWin(0);
    setDisplayedWin(0);
    setBanner(null);
    setBonusMode(false);
    bonusModeRef.current = false;
    setFreeSpinsLeft(0);
    freeSpinsRef.current = 0;
    setAutoplayLeft(0);
    setBigWinOverlay(null);
    setVaultHold(null);
    vaultHoldRef.current = null;
    setMwWinMain(new Set());
    setMwWinTracker(new Set());
    setHexWinIdx(new Set());
    setRxWinKeys(new Set());
    setRxModifier(null);
    setRxCharge(0);
    setDrWinLines([]);
    setDrNudged(false);
    setDrDrumSpinning(false);
  }, [slot.id]);

  // Smooth win counter tick-up
  useEffect(() => {
    if (lastWin <= 0) {
      setDisplayedWin(0);
      return;
    }
    const start = performance.now();
    const dur = Math.min(580, 220 + lastWin * 1.5);
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      setDisplayedWin(lastWin * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [lastWin]);

  const triggerShake = () => {
    setShake(true);
    schedule(() => setShake(false), 320);
  };

  const concludeWin = useCallback(
    (winAmt: number, isBonusSpin: boolean, triggerBonus?: boolean) => {
      const mult = bet > 0 ? winAmt / bet : 0;
      if (winAmt > 0) {
        onBalanceChange(winAmt);
        setLastWin(winAmt);
      }
      onRecordSpin({
        slotId: slot.id,
        slotTitle: slot.title,
        bet,
        win: winAmt,
        multiplier: Math.round(mult * 100) / 100,
        isBonus: isBonusSpin,
      });

      if (mult >= 10) {
        slotAudio.playBigWin();
        particlesRef.current?.burst(slot.accent, slot.accentSecondary, 56);
        setBigWinOverlay({
          tier: mult >= 50 ? 'EPIC' : mult >= 25 ? 'MEGA' : 'BIG',
          amount: winAmt,
          mult,
        });
      } else if (winAmt > 0) {
        slotAudio.playWinSmall();
        particlesRef.current?.burst(slot.accent, '#ffffff', 20);
      }

      if (triggerBonus && slot.id !== 'vault-breaker') {
        slotAudio.playBonusTrigger();
        particlesRef.current?.burst(slot.accent, slot.accentSecondary, 55);
        setBonusMode(true);
        bonusModeRef.current = true;
        setFreeSpinsLeft(slot.bonusSpins);
        freeSpinsRef.current = slot.bonusSpins;
        setBanner(`${slot.bonusName} Triggered!`);
        setAutoplayLeft(0);
      } else if (isBonusSpin && slot.id !== 'vault-breaker') {
        const nextLeft = Math.max(0, freeSpinsRef.current - 1);
        setFreeSpinsLeft(nextLeft);
        freeSpinsRef.current = nextLeft;
        if (nextLeft === 0) {
          setBonusMode(false);
          bonusModeRef.current = false;
          setBanner('Bonus Complete!');
        }
      } else if (autoplayRef.current > 0) {
        const nextAuto = autoplayRef.current - 1;
        setAutoplayLeft(nextAuto);
        autoplayRef.current = nextAuto;
      }

      setIsSpinning(false);
      isSpinningRef.current = false;
    },
    [bet, onBalanceChange, onRecordSpin, slot]
  );

  const performSpin = useCallback(() => {
    if (isSpinningRef.current) return;
    setBigWinOverlay(null);

    const speed = turbo ? 0.48 : 1;

    // ─── HOLD & WIN VAULT RESPIN STEP ───────────────────────────
    if (slot.id === 'vault-breaker' && vaultHoldRef.current && vaultHoldRef.current.active) {
      setIsSpinning(true);
      isSpinningRef.current = true;
      slotAudio.playSpinStart();
      schedule(() => {
        const next = stepVaultRespin(vaultHoldRef.current!, bet);
        setVaultHold(next);
        vaultHoldRef.current = next;
        if (next.lastNewIndices.length > 0) {
          slotAudio.playCoinFlip(next.lastNewIndices.length);
          triggerShake();
          particlesRef.current?.burst('#f2b824', '#10b981', 26);
          if (next.collectorIndex !== null) {
            setBanner('COLLECTOR DRILL SWEPT ALL ORBS!');
          } else {
            setBanner(`+${next.lastNewIndices.length} Locked — Respins Reset to 3`);
          }
        } else {
          slotAudio.playReelStop(2);
          setBanner(next.spinsLeft > 0 ? `${next.spinsLeft} Respins Remaining` : 'Vault Complete!');
        }

        if (!next.active) {
          if (next.grandAwarded) {
            setBanner('GRAND 1,000× JACKPOT!');
            particlesRef.current?.burst('#f2b824', '#e879f9', 80);
          }
          const finalTotal = next.totalLockedValue;
          concludeWin(finalTotal, true, false);
          schedule(() => {
            setVaultHold(null);
            vaultHoldRef.current = null;
            setBonusMode(false);
            bonusModeRef.current = false;
          }, 1200);
        } else {
          setIsSpinning(false);
          isSpinningRef.current = false;
        }
      }, Math.round(520 * speed));
      return;
    }

    const isBonus = bonusModeRef.current;
    if (!isBonus && balanceRef.current < bet) {
      setAutoplayLeft(0);
      setBanner('Insufficient balance — lower bet or refill in Lobby');
      return;
    }
    if (!isBonus) onBalanceChange(-bet);

    setIsSpinning(true);
    isSpinningRef.current = true;
    setLastWin(0);
    setBanner(null);
    slotAudio.playSpinStart();

    // ─── 1. MEGAWAYS ────────────────────────────────────────────
    if (slot.id === 'iron-megaways') {
      const out = spinMegaways({ bet, isBonus, startMultiplier: isBonus ? mwMult : 1 });
      setMwWinMain(new Set());
      setMwWinTracker(new Set());
      setMwSpinCols([true, true, true, true, true, true]);
      if (!isBonus) setMwMult(1);

      const base = Math.round(240 * speed);
      const step = Math.round(105 * speed);
      for (let c = 0; c < 6; c++) {
        schedule(() => {
          setMwHeights((prev) => {
            const n = [...prev];
            n[c] = out.heights[c];
            return n;
          });
          setMwCols((prev) => {
            const n = prev.map((col) => [...col]);
            n[c] = out.initialColumns[c];
            return n;
          });
          if (c === 3) {
            setMwTracker(out.initialTracker);
            setMwWays(out.waysCount);
          }
          setMwSpinCols((prev) => {
            const n = [...prev];
            n[c] = false;
            return n;
          });
          slotAudio.playReelStop(c);
        }, base + c * step);
      }

      const afterStop = base + 6 * step + Math.round(120 * speed);
      schedule(() => {
        setMwWays(out.waysCount);
        if (out.reactions.length === 0) {
          concludeWin(0, isBonus, out.triggeredBonus);
          return;
        }
        const rDur = Math.round(580 * speed);
        out.reactions.forEach((rx, idx) => {
          schedule(() => {
            slotAudio.playCascadePop(idx);
            setMwCols(rx.columnsBefore);
            setMwTracker(rx.trackerBefore);
            setMwWinMain(new Set(rx.winningMainKeys));
            setMwWinTracker(new Set(rx.winningTrackerIndices));
            setMwMult(rx.multiplier);
            setBanner(`Avalanche ×${rx.multiplier} — $${rx.stepWin.toFixed(2)}`);
            if (idx > 0) triggerShake();
            particlesRef.current?.burst('#f2b824', '#c8372d', 18);

            schedule(() => {
              setMwWinMain(new Set());
              setMwWinTracker(new Set());
              setMwCols(rx.columnsAfter);
              setMwTracker(rx.trackerAfter);
            }, Math.round(300 * speed));
          }, idx * rDur);
        });
        schedule(
          () => concludeWin(out.totalWin, isBonus, out.triggeredBonus),
          out.reactions.length * rDur + Math.round(180 * speed)
        );
      }, afterStop);
      return;
    }

    // ─── 2. HEXAGONAL HONEYCOMB ─────────────────────────────────
    if (slot.id === 'solar-hive') {
      const out = spinHexagonal({ bet, isBonus });
      setHexWinIdx(new Set());
      setHexMult(1);

      schedule(() => {
        setHexBoard(out.initialBoard);
        slotAudio.playReelStop(2);
        if (out.steps.length === 0) {
          concludeWin(0, isBonus, out.triggeredBonus);
          return;
        }
        const sDur = Math.round(620 * speed);
        out.steps.forEach((st, i) => {
          schedule(() => {
            slotAudio.playCascadePop(i + 1);
            setHexBoard(st.boardBefore);
            setHexWinIdx(new Set(st.clearedIndices));
            setHexMult(st.multiplier);
            setBanner(`Hex Burst ×${st.multiplier} — $${st.stepWin.toFixed(2)}`);
            triggerShake();
            particlesRef.current?.burst('#38bdf8', '#f2b824', 22);
            schedule(() => {
              setHexWinIdx(new Set());
              setHexBoard(st.boardAfter);
            }, Math.round(320 * speed));
          }, i * sDur);
        });
        schedule(
          () => concludeWin(out.totalWin, isBonus, out.triggeredBonus),
          out.steps.length * sDur + Math.round(200 * speed)
        );
      }, Math.round(380 * speed));
      return;
    }

    // ─── 3. HOLD & WIN VAULT BASE SPIN ──────────────────────────
    if (slot.id === 'vault-breaker') {
      const out = spinVaultBase({ bet });
      schedule(() => {
        setVaultBase(out.baseSymbols);
        setVaultOrbs(out.lockedOrbs);
        if (out.orbCount > 0) slotAudio.playCoinFlip(out.orbCount);
        else slotAudio.playReelStop(2);

        if (out.triggeredHoldWin) {
          slotAudio.playBonusTrigger();
          triggerShake();
          particlesRef.current?.burst('#f2b824', '#10b981', 45);
          const hs = createVaultRespinState(out.lockedOrbs, bet);
          setVaultHold(hs);
          vaultHoldRef.current = hs;
          setBonusMode(true);
          bonusModeRef.current = true;
          setBanner('HOLD & WIN LOCKED — 3 RESPINS!');
          setAutoplayLeft(0);
          setIsSpinning(false);
          isSpinningRef.current = false;
          return;
        }
        concludeWin(out.totalWin, false, false);
      }, Math.round(450 * speed));
      return;
    }

    // ─── 4. REACTOR 7×7 MEGA-CLUSTER ────────────────────────────
    if (slot.id === 'forge-reactor') {
      const out = spinReactor7x7({ bet, isBonus });
      setRxWinKeys(new Set());
      setRxModifier(null);
      setRxCharge(isBonus ? 8 : 0);

      schedule(() => {
        setRxGrid(out.initialGrid);
        slotAudio.playReelStop(3);
        if (out.steps.length === 0) {
          concludeWin(0, isBonus, out.triggeredBonus);
          return;
        }
        const sDur = Math.round(620 * speed);
        out.steps.forEach((st, i) => {
          schedule(() => {
            setRxGrid(st.gridBefore);
            setRxCharge(st.chargeAfter);
            if (st.modifier) {
              slotAudio.playDuelExpand();
              triggerShake();
              setRxModifier(st.modifier);
              setRxWinKeys(new Set(st.modifier.affectedKeys));
              particlesRef.current?.burst('#a3e635', '#fb923c', 36);
            } else {
              slotAudio.playCascadePop(i);
              setRxModifier(null);
              setRxWinKeys(new Set(st.clearedKeys));
              particlesRef.current?.burst('#fb923c', '#facc15', 16);
            }
            schedule(() => {
              setRxWinKeys(new Set());
              setRxModifier(null);
              setRxGrid(st.gridAfter);
            }, Math.round(310 * speed));
          }, i * sDur);
        });
        schedule(
          () => concludeWin(out.totalWin, isBonus, out.triggeredBonus),
          out.steps.length * sDur + Math.round(200 * speed)
        );
      }, Math.round(400 * speed));
      return;
    }

    // ─── 5. ARCADE 3×3 + 4TH MULTIPLIER DRUM ────────────────────
    if (slot.id === 'neon-drum') {
      const out = spinArcadeDrum({ bet, isBonus });
      setDrWinLines([]);
      setDrNudged(false);
      setDrSpinningCols([true, true, true]);
      setDrDrumSpinning(true);

      const base = Math.round(240 * speed);
      const step = Math.round(135 * speed);
      for (let c = 0; c < 3; c++) {
        schedule(() => {
          setDrGrid((prev) => {
            const n = prev.map((col) => [...col]);
            n[c] = out.grid[c];
            return n;
          });
          setDrSpinningCols((prev) => {
            const n = [...prev];
            n[c] = false;
            return n;
          });
          slotAudio.playReelStop(c);
        }, base + c * step);
      }

      // 4th Multiplier Drum locks dramatically LAST!
      schedule(() => {
        setDrDrumSpinning(false);
        setDrMult(out.drumMultiplier);
        setDrNudged(out.nudged);
        setDrWinLines(out.winLines);
        if (out.nudged) {
          slotAudio.playClawSwallow();
          triggerShake();
          setBanner(`HYPER NUDGE → ×${out.drumMultiplier}!`);
        } else if (out.drumMultiplier >= 10 && out.winLines.length > 0) {
          triggerShake();
          particlesRef.current?.burst('#e879f9', '#2dd4bf', 40);
        } else {
          slotAudio.playReelStop(4);
        }
        concludeWin(out.totalWin, isBonus, out.triggeredBonus);
      }, base + 3 * step + Math.round(240 * speed));
    }
  }, [bet, concludeWin, mwMult, onBalanceChange, slot, turbo]);

  // Autoplay loop
  useEffect(() => {
    if (autoplayLeft > 0 && !isSpinning && !bonusMode && !vaultHold) {
      const id = window.setTimeout(() => {
        if (autoplayRef.current > 0 && !isSpinningRef.current) performSpin();
      }, turbo ? 260 : 540);
      return () => window.clearTimeout(id);
    }
  }, [autoplayLeft, isSpinning, bonusMode, vaultHold, performSpin, turbo]);

  // Spacebar spin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showPaytable || showBonusBuy || showAutoplay || showHistory) {
        if (e.key === 'Escape') {
          setShowPaytable(false);
          setShowBonusBuy(false);
          setShowAutoplay(false);
          setShowHistory(false);
        }
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (bigWinOverlay) setBigWinOverlay(null);
        else if (autoplayRef.current > 0) setAutoplayLeft(0);
        else performSpin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPaytable, showBonusBuy, showAutoplay, showHistory, bigWinOverlay, performSpin]);

  const handleBonusBuy = () => {
    const cost = Math.round(bet * slot.bonusBuyMultiplier * 100) / 100;
    if (balance < cost) return;
    onBalanceChange(-cost);
    setShowBonusBuy(false);
    slotAudio.playBonusTrigger();
    particlesRef.current?.burst(slot.accent, slot.accentSecondary, 55);

    if (slot.id === 'vault-breaker') {
      const hs = createVaultRespinState(Array(15).fill(null), bet);
      setVaultHold(hs);
      vaultHoldRef.current = hs;
      setBonusMode(true);
      bonusModeRef.current = true;
      setBanner('VAULT LOCK ACTIVATED — 3 RESPINS!');
    } else {
      setBonusMode(true);
      bonusModeRef.current = true;
      setFreeSpinsLeft(slot.bonusSpins);
      freeSpinsRef.current = slot.bonusSpins;
      setBanner(`${slot.bonusName} Activated!`);
    }
  };

  const adjustBet = (dir: -1 | 1) => {
    if (isSpinning || bonusMode || vaultHold) return;
    slotAudio.playClick();
    const idx = BET_STEPS.findIndex((b) => b >= bet);
    const cur = idx === -1 ? 4 : idx;
    onBetChange(BET_STEPS[Math.max(0, Math.min(BET_STEPS.length - 1, cur + dir))]);
  };

  const bonusBuyCost = Math.round(bet * slot.bonusBuyMultiplier * 100) / 100;
  const boardMaxWidthClass =
    slot.patternTag === 'megaways'
      ? 'max-w-[680px]'
      : slot.patternTag === 'holdnwin'
        ? 'max-w-[650px]'
        : slot.patternTag === 'hexagonal'
          ? 'max-w-[540px]'
          : 'max-w-[560px]';

  return (
    <div
      className="h-[100dvh] w-screen overflow-hidden flex flex-col select-none relative"
      style={{
        backgroundColor: slot.theme.bgPrimary,
        backgroundImage: `radial-gradient(circle at 50% 42%, ${slot.theme.glowRgba} 0%, ${slot.theme.bgSecondary} 44%, ${slot.theme.bgPrimary} 84%)`,
      }}
    >
      {/* Per-Game Ambient Glow Orbs VFX (lightweight radial gradients, zero blur filter) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {AMBIENT_ORBS.map((o, i) => {
          const orbColor = i % 2 === 0 ? slot.accent : slot.accentSecondary;
          const orbSize = o.size * 2.6;
          return (
            <div
              key={i}
              className="absolute rounded-full anim-ambient-orb"
              style={{
                left: `calc(${o.left} - ${orbSize / 2}px)`,
                top: `calc(${o.top} - ${orbSize / 2}px)`,
                width: orbSize,
                height: orbSize,
                background: `radial-gradient(circle, ${orbColor}2e 0%, ${orbColor}10 42%, transparent 72%)`,
                animationDelay: o.delay,
              }}
            />
          );
        })}
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage: `linear-gradient(${slot.accent} 1px, transparent 1px), linear-gradient(90deg, ${slot.accent} 1px, transparent 1px)`,
            backgroundSize: '44px 44px',
          }}
        />
      </div>

      <ParticleCanvas ref={particlesRef} />

      {/* Compact Top Bar with Furnished Animated HourDrop Crest */}
      <header className="h-11 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-4 border-b border-white/10 bg-black/60 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToLobby}
            aria-label="Back to lobby"
            className="h-7 px-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <HourDropLogo size={20} />
          </button>

          <div className="hidden lg:flex items-center gap-1 border-l border-white/12 pl-3">
            {SLOT_CATALOG.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== slot.id) onSwitchSlot(item.id);
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  item.id === slot.id
                    ? 'text-[#0e0b08] font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-white/8'
                }`}
                style={item.id === slot.id ? { backgroundColor: item.accent } : undefined}
              >
                {item.title}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onSwitchSlot('golden-keno')}
              className="h-7 px-2.5 rounded-md text-xs font-medium text-amber-300 hover:text-[#fef08a] hover:bg-amber-500/15 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Golden Keno
            </button>
            <button
              type="button"
              onClick={() => onSwitchSlot('snakes-ladders')}
              className="h-7 px-2.5 rounded-md text-xs font-medium text-emerald-300 hover:bg-emerald-500/15 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Snakes
            </button>
            <button
              type="button"
              onClick={() => onSwitchSlot('ludo-arena')}
              className="h-7 px-2.5 rounded-md text-xs font-medium text-sky-300 hover:bg-sky-500/15 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Ludo
            </button>
          </div>

          <div className="lg:hidden font-display text-lg font-extrabold text-white truncate">
            {slot.title}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-400 mr-2">
            {slot.gridLabel}
          </span>
          <button
            type="button"
            onClick={() => setShowFairness(true)}
            aria-label="Open provably fair verifier"
            data-testid="slot-fairness-button"
            className="h-8 px-2.5 rounded-lg border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Fair</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            aria-label="Open spin history"
            className="h-8 w-8 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowPaytable(true)}
            aria-label="Open paytable and rules"
            className="h-8 w-8 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Info className="w-4 h-4" />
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

      {/* Main Dynamic Pattern Stage */}
      <main
        className={`flex-1 min-h-0 flex flex-col items-center justify-start sm:justify-center px-3 py-2 overflow-y-auto relative z-10 ${
          shake ? 'anim-cabinet-shake' : ''
        }`}
      >
        <div className={`w-full ${boardMaxWidthClass} flex flex-col items-center gap-2 my-auto`}>
          <div className="w-full flex items-baseline justify-between px-1">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1
                className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-none truncate"
                style={{ color: slot.accent }}
              >
                {slot.title}
              </h1>
              <span className="hidden sm:inline text-xs text-slate-400">
                {slot.mechanicName}
              </span>
            </div>
            {bonusMode && slot.id !== 'vault-breaker' ? (
              <span className="font-mono text-xs sm:text-sm font-bold tabular-nums" style={{ color: slot.accent }}>
                Free Spins: {freeSpinsLeft}
              </span>
            ) : (
              <span className="text-xs text-slate-400 whitespace-nowrap">Max {slot.maxWinLabel}</span>
            )}
          </div>

          {/* Route to Dedicated Pattern Board */}
        {slot.patternTag === 'megaways' && (
          <MegawaysBoard
            slot={slot}
            heights={mwHeights}
            columns={mwCols}
            tracker={mwTracker}
            waysCount={mwWays}
            multiplier={mwMult}
            spinningCols={mwSpinCols}
            winMainKeys={mwWinMain}
            winTrackerIndices={mwWinTracker}
            reactionBanner={banner}
          />
        )}
        {slot.patternTag === 'hexagonal' && (
          <HexagonalBoard
            slot={slot}
            board={hexBoard}
            multiplier={hexMult}
            isSpinning={isSpinning && hexWinIdx.size === 0}
            winIndices={hexWinIdx}
            reactionBanner={banner}
          />
        )}
        {slot.patternTag === 'holdnwin' && (
          <HoldAndWinBoard
            slot={slot}
            bet={bet}
            baseSymbols={vaultBase}
            orbs={vaultOrbs}
            holdState={vaultHold}
            spinningCells={isSpinning}
            banner={banner}
          />
        )}
        {slot.patternTag === 'reactor' && (
          <Reactor7x7Board
            slot={slot}
            grid={rxGrid}
            charge={rxCharge}
            isSpinning={isSpinning && rxWinKeys.size === 0}
            winKeys={rxWinKeys}
            activeModifier={rxModifier}
          />
        )}
        {slot.patternTag === 'drum' && (
          <ArcadeDrumBoard
            slot={slot}
            grid={drGrid}
            drumMultiplier={drMult}
            drumSpinning={drDrumSpinning}
            spinningCols={drSpinningCols}
            winLines={drWinLines}
            nudged={drNudged}
          />
        )}
          {/* Direct Under-Board Action Bar — Pixel-Aligned to Board Width */}
          <div
            className="w-full rounded-xl border border-white/15 bg-[#0e121a]/95 px-2 py-1.5 flex items-center justify-between gap-1.5 shadow-xl"
            data-testid="slot-action-bar"
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={bonusMode || Boolean(vaultHold) || isSpinning}
                onClick={() => setShowBonusBuy(true)}
                className="h-9 px-2.5 rounded-lg font-display text-xs sm:text-sm font-extrabold tracking-wide flex items-center gap-1 whitespace-nowrap shrink-0 transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: slot.accent, color: slot.theme.accentText }}
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>BUY</span>
                {(slot.patternTag === 'megaways' || slot.patternTag === 'holdnwin') && (
                  <span className="hidden sm:inline font-mono text-[10px] font-bold opacity-85">
                    ${bonusBuyCost.toFixed(0)}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onToggleTurbo}
                aria-label={turbo ? 'Disable turbo mode' : 'Enable turbo mode'}
                className={`h-9 w-8 sm:w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                  turbo
                    ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#38bdf8]'
                    : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
              <button
                type="button"
                disabled={bonusMode || Boolean(vaultHold)}
                onClick={() => {
                  if (autoplayLeft > 0) setAutoplayLeft(0);
                  else setShowAutoplay(true);
                }}
                aria-label={autoplayLeft > 0 ? 'Stop autoplay' : 'Open autoplay settings'}
                className={`h-9 px-2 rounded-lg border flex items-center gap-1 text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer ${
                  autoplayLeft > 0
                    ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                    : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {autoplayLeft > 0 ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span className="font-mono tabular-nums">{autoplayLeft}</span>
                  </>
                ) : (
                  <Repeat className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="leading-tight hidden sm:block">
                <div className="text-[8px] text-slate-400 uppercase">Bal</div>
                <div data-testid="balance-display" className="font-mono text-xs font-bold text-white tabular-nums">
                  ${balance.toFixed(2)}
                </div>
              </div>
              {(slot.patternTag === 'megaways' || slot.patternTag === 'holdnwin') && (
                <div className="leading-tight hidden md:block min-w-[46px]">
                  <div className="text-[8px] text-slate-400 uppercase">Win</div>
                  <div
                    data-testid="win-display"
                    className="font-mono text-xs font-bold tabular-nums"
                    style={{ color: displayedWin > 0 ? slot.accent : '#64748b' }}
                  >
                    ${displayedWin.toFixed(2)}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-0.5 sm:gap-1 rounded-lg border border-white/12 bg-black/50 px-1 py-0.5">
                <button
                  type="button"
                  disabled={isSpinning || bonusMode || Boolean(vaultHold) || bet <= BET_STEPS[0]}
                  onClick={() => adjustBet(-1)}
                  aria-label="Decrease bet"
                  className="h-7 w-6 sm:w-7 rounded-md bg-white/8 hover:bg-white/16 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <div className="px-1 text-center leading-tight min-w-[42px] sm:min-w-[46px]">
                  <div className="text-[8px] text-slate-400 uppercase">Bet</div>
                  <div data-testid="bet-display" className="font-mono text-[11px] sm:text-xs font-bold text-white tabular-nums">
                    ${bet.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSpinning || bonusMode || Boolean(vaultHold) || bet >= BET_STEPS[BET_STEPS.length - 1]}
                  onClick={() => adjustBet(1)}
                  aria-label="Increase bet"
                  className="h-7 w-6 sm:w-7 rounded-md bg-white/8 hover:bg-white/16 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="spin-button"
              disabled={isSpinning}
              onClick={() => {
                if (autoplayLeft > 0) setAutoplayLeft(0);
                else performSpin();
              }}
              aria-label={vaultHold ? 'Spin hold and win respin' : bonusMode ? 'Play free spin' : 'Place bet and spin reels'}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-lg font-display text-sm sm:text-base font-extrabold tracking-wide flex items-center justify-center gap-1.5 shrink-0 transition-transform active:scale-95 disabled:opacity-60 cursor-pointer shadow-lg"
              style={{
                backgroundColor: slot.accent,
                color: slot.theme.accentText,
                boxShadow: `0 0 20px -4px ${slot.theme.glowRgba}`,
              }}
            >
              {isSpinning ? (
                <div className="h-4 w-4 rounded-full border-[2.5px] border-current border-t-transparent animate-spin" />
              ) : vaultHold ? (
                <span className="font-display text-sm sm:text-base font-extrabold whitespace-nowrap">RESPIN ({vaultHold.spinsLeft})</span>
              ) : bonusMode ? (
                <span className="font-display text-sm sm:text-base font-extrabold whitespace-nowrap">FREE ({freeSpinsLeft})</span>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" />
                  <span className="whitespace-nowrap">SPIN</span>
                </>
              )}
            </button>
          </div>
          {/* Mobile balance / win micro-strip directly below bar */}
          <div className="w-full flex sm:hidden items-center justify-between px-1 text-[11px] font-mono">
            <span className="text-slate-400">BAL <span className="text-white font-bold">${balance.toFixed(2)}</span></span>
            <span className="text-slate-400">WIN <span className="font-bold" style={{ color: displayedWin > 0 ? slot.accent : '#64748b' }}>${displayedWin.toFixed(2)}</span></span>
          </div>
        </div>
      </main>

      {/* Big Win Overlay */}
      {bigWinOverlay && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 cursor-pointer"
          onClick={() => setBigWinOverlay(null)}
          role="dialog"
          aria-label="Big win celebration"
        >
          <div className="text-center anim-big-win px-6">
            <div className="font-display text-6xl sm:text-8xl font-extrabold italic leading-none" style={{ color: slot.accent }}>
              {bigWinOverlay.tier} WIN
            </div>
            <div className="font-mono text-4xl sm:text-6xl font-bold text-white tabular-nums mt-3">
              ${bigWinOverlay.amount.toFixed(2)}
            </div>
            <div className="font-mono text-lg text-slate-300 tabular-nums mt-1">
              {bigWinOverlay.mult.toFixed(1)}× Bet
            </div>
            <div className="text-xs text-slate-400 mt-5">Tap anywhere or press Space to continue</div>
          </div>
        </div>
      )}

      {showPaytable && <PaytableModal slot={slot} bet={bet} onClose={() => setShowPaytable(false)} />}
      {showBonusBuy && (
        <BonusBuyModal slot={slot} bet={bet} balance={balance} onBuy={handleBonusBuy} onClose={() => setShowBonusBuy(false)} />
      )}
      {showAutoplay && (
        <AutoplayModal
          onStart={(c) => {
            setShowAutoplay(false);
            setAutoplayLeft(c);
            autoplayRef.current = c;
          }}
          onClose={() => setShowAutoplay(false)}
        />
      )}
      {showHistory && <HistoryModal history={history} onClose={() => setShowHistory(false)} />}
      {showFairness && (
        <UniversalFairnessModal
          defaultGameId={slot.id}
          onClose={() => setShowFairness(false)}
        />
      )}
    </div>
  );
};
