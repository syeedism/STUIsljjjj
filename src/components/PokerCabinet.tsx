import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Clock,
  Grid2x2,
  Layers,
  LogOut,
  MessageSquare,
  Plus,
  Send,
  Shield,
  ShieldCheck,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  evaluateBestHand,
  getLegalActions,
  roundMoney,
  type PokerActionType,
  type PokerTableState,
  type PokerTheme,
} from '../games/pokerEngine';
import { slotAudio } from '../lib/audio';
import { HourDropLogo } from './HourDropLogo';
import { PlayingCard } from './PlayingCard';
import { UniversalFairnessModal } from './UniversalFairnessModal';

interface TableSummary {
  id: string;
  name: string;
  theme: PokerTheme;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  maxSeats: 2 | 6 | 9;
  rakePercent: number;
  rakeCap: number;
  turnSeconds: number;
  paused: boolean;
  seated: number;
  pot: number;
  avgPot: number;
  phase: string;
  handNumber: number;
  tournamentId: string | null;
  serverSeedHash: string;
}

interface TournamentStanding {
  playerId: string;
  name: string;
  isBot: boolean;
  chips: number;
  finishRank: number | null;
  prizeAwarded: number;
  tableId: string | null;
}

interface TournamentSummary {
  id: string;
  name: string;
  theme: PokerTheme;
  buyIn: number;
  startingStack: number;
  maxPlayers: number;
  seatsPerTable: 6 | 9;
  registeredCount: number;
  remainingCount: number;
  prizePool: number;
  payoutPercents: number[];
  status: 'registering' | 'running' | 'final_table' | 'finished' | 'cancelled';
  currentLevel: { level: number; smallBlind: number; bigBlind: number; durationSec: number };
  nextLevel: { level: number; smallBlind: number; bigBlind: number; durationSec: number } | null;
  levelEndsAt: number | null;
  avgStack: number;
  tableIds: string[];
  championName: string | null;
  standings: TournamentStanding[];
}

interface PokerCabinetProps {
  balance: number;
  muted: boolean;
  onBackToLobby: () => void;
  onBalanceChange: (delta: number) => void;
  onToggleMute: () => void;
  onOpenAdmin: () => void;
}

const THEME_STYLES: Record<
  PokerTheme,
  { felt: string; border: string; glow: string; badge: string }
> = {
  emerald: {
    felt: 'radial-gradient(ellipse at 50% 42%, #0f5c43 0%, #093b2b 58%, #052219 100%)',
    border: 'rgba(16, 185, 129, 0.65)',
    glow: '0 0 45px rgba(16, 185, 129, 0.25)',
    badge: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
  },
  midnight: {
    felt: 'radial-gradient(ellipse at 50% 42%, #133b6e 0%, #0c2344 58%, #061326 100%)',
    border: 'rgba(56, 189, 248, 0.65)',
    glow: '0 0 45px rgba(56, 189, 248, 0.25)',
    badge: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
  },
  obsidian: {
    felt: 'radial-gradient(ellipse at 50% 42%, #292524 0%, #171717 62%, #09090b 100%)',
    border: 'rgba(242, 184, 36, 0.72)',
    glow: '0 0 45px rgba(242, 184, 36, 0.25)',
    badge: 'text-[#f2b824] border-[#f2b824]/40 bg-[#f2b824]/10',
  },
  crimson: {
    felt: 'radial-gradient(ellipse at 50% 42%, #6e1423 0%, #3d0b14 60%, #1f050a 100%)',
    border: 'rgba(251, 113, 133, 0.65)',
    glow: '0 0 45px rgba(244, 63, 94, 0.25)',
    badge: 'text-rose-300 border-rose-400/35 bg-rose-500/10',
  },
};

function getSeatCoords(maxSeats: number): { left: string; top: string }[] {
  if (maxSeats === 2) {
    return [
      { left: '50%', top: '86%' },
      { left: '50%', top: '12%' },
    ];
  }
  if (maxSeats === 9) {
    return [
      { left: '50%', top: '86%' },
      { left: '20%', top: '80%' },
      { left: '7%', top: '54%' },
      { left: '16%', top: '22%' },
      { left: '38%', top: '10%' },
      { left: '62%', top: '10%' },
      { left: '84%', top: '22%' },
      { left: '93%', top: '54%' },
      { left: '80%', top: '80%' },
    ];
  }
  // 6-Max balanced oval
  return [
    { left: '50%', top: '87%' },
    { left: '12%', top: '66%' },
    { left: '12%', top: '27%' },
    { left: '50%', top: '10%' },
    { left: '88%', top: '27%' },
    { left: '88%', top: '66%' },
  ];
}

function formatMoney(v: number): string {
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

function formatCountdown(endsAt: number | null, now: number): string {
  if (!endsAt) return '--:--';
  const sec = Math.max(0, Math.floor((endsAt - now) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

type ViewMode = 'lobby' | 'table' | 'grid';
type PreAction = null | 'check_fold' | 'call_any';

export const PokerCabinet: React.FC<PokerCabinetProps> = ({
  balance,
  muted,
  onBackToLobby,
  onBalanceChange,
  onToggleMute,
  onOpenAdmin,
}) => {
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('You');
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [openTableIds, setOpenTableIds] = useState<string[]>([]);
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [tableStates, setTableStates] = useState<Record<string, PokerTableState>>({});
  const [tableTournaments, setTableTournaments] = useState<Record<string, string | null>>({});
  const [turnAlerts, setTurnAlerts] = useState<Record<string, boolean>>({});

  const [viewMode, setViewMode] = useState<ViewMode>('lobby');
  const [lobbyTab, setLobbyTab] = useState<'all' | 'cash' | 'mtt'>('all');
  const [fourColor, setFourColor] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'log' | 'chat' | 'mtt'>('log');
  const [chatInput, setChatInput] = useState('');
  const [showFairness, setShowFairness] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Per-table raise slider & pre-action
  const [raiseInputs, setRaiseInputs] = useState<Record<string, number>>({});
  const [preActions, setPreActions] = useState<Record<string, PreAction>>({});

  // Buy-In Modal
  const [buyInTarget, setBuyInTarget] = useState<TableSummary | null>(null);
  const [buyInAmount, setBuyInAmount] = useState(100);

  // Clock ticker for blind countdown & turn timers
  const [nowTs, setNowTs] = useState(() => Date.now());

  const wsRef = useRef<WebSocket | null>(null);
  const balanceRef = useRef(balance);
  const preActionsRef = useRef(preActions);
  const onBalanceChangeRef = useRef(onBalanceChange);
  const toastTimerRef = useRef<number | null>(null);

  balanceRef.current = balance;
  preActionsRef.current = preActions;
  onBalanceChangeRef.current = onBalanceChange;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  // Connect real WebSocket to `/ws/poker`
  useEffect(() => {
    let closedByUnmount = false;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const connect = () => {
      if (closedByUnmount) return;
      setWsStatus('connecting');
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/poker`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'welcome') {
            setPlayerId(data.playerId);
            setTables(data.tables ?? []);
            setTournaments(data.tournaments ?? []);
            setMaintenanceNotice(data.settings?.maintenanceNotice ?? '');
          } else if (data.type === 'lobby_snapshot') {
            setTables(data.tables ?? []);
            setTournaments(data.tournaments ?? []);
            setMaintenanceNotice(data.settings?.maintenanceNotice ?? '');
          } else if (data.type === 'table_state') {
            const st = data.state as PokerTableState;
            setTableStates((prev) => ({ ...prev, [data.tableId]: st }));
            setTableTournaments((prev) => ({ ...prev, [data.tableId]: data.tournamentId ?? null }));
            setOpenTableIds((prev) => (prev.includes(data.tableId) ? prev : [...prev.slice(-3), data.tableId]));
          } else if (data.type === 'seated') {
            onBalanceChangeRef.current(-Number(data.buyIn || 0));
            setActiveTableId(data.tableId);
            setViewMode('table');
            setOpenTableIds((prev) => (prev.includes(data.tableId) ? prev : [...prev.slice(-3), data.tableId]));
            slotAudio.playCoinFlip(2);
            showToast(`Seated with ${formatMoney(data.buyIn)}`);
          } else if (data.type === 'left_seat') {
            const refunded = Number(data.refunded || 0);
            if (refunded > 0) onBalanceChangeRef.current(refunded);
            showToast(refunded > 0 ? `Cashed out ${formatMoney(refunded)}` : 'Left tournament seat');
          } else if (data.type === 'tournament_registered') {
            onBalanceChangeRef.current(-Number(data.buyIn || 0));
            setActiveTableId(data.tableId);
            setViewMode('table');
            setOpenTableIds((prev) => (prev.includes(data.tableId) ? prev : [...prev.slice(-3), data.tableId]));
            setDrawerTab('mtt');
            slotAudio.playBonusTrigger();
            showToast(`Registered in MTT! Buy-in ${formatMoney(data.buyIn)}`);
          } else if (data.type === 'turn_alert') {
            setTurnAlerts((prev) => ({ ...prev, [data.tableId]: true }));
            slotAudio.playClick();
          } else if (data.type === 'table_closed') {
            setOpenTableIds((prev) => prev.filter((id) => id !== data.tableId));
            showToast('A table was closed by administrator.');
          } else if (data.type === 'kicked') {
            showToast(data.message || 'Removed from table.');
          } else if (data.type === 'error') {
            showToast(data.message || 'Action rejected');
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        setWsStatus('disconnected');
        if (!closedByUnmount) {
          window.setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      closedByUnmount = true;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      wsRef.current?.close();
    };
  }, [showToast]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Execute queued Pre-Actions automatically when turn arrives
  useEffect(() => {
    if (!playerId) return;
    for (const [tid, st] of Object.entries(tableStates)) {
      const seat = st.seats.find((s) => s.playerId === playerId);
      if (!seat || st.activeSeat !== seat.seatIndex) continue;
      setTurnAlerts((prev) => (prev[tid] ? { ...prev, [tid]: false } : prev));
      const queued = preActionsRef.current[tid];
      if (!queued) continue;
      const legal = getLegalActions(st, seat.seatIndex);
      if (queued === 'check_fold') {
        sendWs({ type: 'action', tableId: tid, action: legal.canCheck ? 'check' : 'fold' });
      } else if (queued === 'call_any') {
        sendWs({ type: 'action', tableId: tid, action: legal.canCheck ? 'check' : 'call' });
      }
      setPreActions((prev) => ({ ...prev, [tid]: null }));
    }
  }, [tableStates, playerId, sendWs]);

  const handleOpenWatchTable = (tableId: string) => {
    slotAudio.playClick();
    sendWs({ type: 'subscribe', tableId });
    setOpenTableIds((prev) => (prev.includes(tableId) ? prev : [...prev.slice(-3), tableId]));
    setActiveTableId(tableId);
    setViewMode('table');
    setTurnAlerts((prev) => ({ ...prev, [tableId]: false }));
  };

  const handleStartSitBuyIn = (tbl: TableSummary) => {
    slotAudio.playClick();
    const defaultBuy = Math.min(balance, Math.max(tbl.minBuyIn, Math.min(tbl.maxBuyIn, tbl.bigBlind * 50)));
    setBuyInAmount(Math.max(tbl.minBuyIn, roundMoney(defaultBuy)));
    setBuyInTarget(tbl);
  };

  const handleConfirmSit = () => {
    if (!buyInTarget) return;
    if (balance < buyInTarget.minBuyIn) {
      showToast('Insufficient balance — click Refill in Lobby');
      return;
    }
    const clamped = Math.min(balance, Math.max(buyInTarget.minBuyIn, Math.min(buyInTarget.maxBuyIn, buyInAmount)));
    sendWs({
      type: 'sit',
      tableId: buyInTarget.id,
      name: playerName.trim() || 'You',
      buyIn: clamped,
    });
    setBuyInTarget(null);
  };

  const handleRegisterTournament = (t: TournamentSummary) => {
    slotAudio.playClick();
    if (balance < t.buyIn) {
      showToast(`Need ${formatMoney(t.buyIn)} to register`);
      return;
    }
    sendWs({
      type: 'register_tournament',
      tournamentId: t.id,
      name: playerName.trim() || 'You',
    });
  };

  const handleSendAction = (tableId: string, action: PokerActionType, amount?: number) => {
    slotAudio.playClick();
    setTurnAlerts((prev) => ({ ...prev, [tableId]: false }));
    sendWs({ type: 'action', tableId, action, amount });
  };

  const handleCloseTableTab = (tableId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    sendWs({ type: 'unsubscribe', tableId });
    setOpenTableIds((prev) => {
      const next = prev.filter((id) => id !== tableId);
      if (activeTableId === tableId) {
        setActiveTableId(next[0] ?? null);
        if (next.length === 0) setViewMode('lobby');
      }
      return next;
    });
  };

  const filteredCashTables = useMemo(
    () => tables.filter((t) => !t.tournamentId),
    [tables]
  );

  const activeState = activeTableId ? tableStates[activeTableId] : null;
  const activeTournamentId = activeTableId ? tableTournaments[activeTableId] : null;
  const activeTournament = activeTournamentId
    ? tournaments.find((t) => t.id === activeTournamentId) ?? null
    : null;

  // Render a single furnished oval table (works in BOTH full-focus AND compact 2×2 tiled grid!)
  const renderPokerTable = (tableId: string, compact = false) => {
    const st = tableStates[tableId];
    if (!st) {
      return (
        <div className="flex-1 flex items-center justify-center rounded-2xl border border-white/10 bg-[#0f1219] text-slate-400 text-sm">
          Connecting to table...
        </div>
      );
    }

    const theme = THEME_STYLES[st.config.theme] ?? THEME_STYLES.emerald;
    const seatCoords = getSeatCoords(st.config.maxSeats);
    const mySeatIdx = st.seats.findIndex((s) => s.playerId === playerId);
    const mySeat = mySeatIdx >= 0 ? st.seats[mySeatIdx] : null;
    const legal = mySeat ? getLegalActions(st, mySeat.seatIndex) : null;
    const isMyTurn = mySeat !== null && st.activeSeat === mySeat.seatIndex;
    const isSeated = mySeat !== null;
    const tInfo = tableTournaments[tableId]
      ? tournaments.find((t) => t.id === tableTournaments[tableId]) ?? null
      : null;

    // Rotate seats visually so hero sits at bottom center (index 0 visually)
    const rotatedSeats = st.seats.map((seat, rawIdx) => {
      const visualIdx =
        mySeatIdx >= 0
          ? (rawIdx - mySeatIdx + st.seats.length) % st.seats.length
          : rawIdx;
      return { seat, coord: seatCoords[visualIdx] ?? { left: '50%', top: '50%' } };
    });

    const myBestHand =
      mySeat && mySeat.holeCards.length > 0 && st.phase !== 'waiting'
        ? evaluateBestHand([...mySeat.holeCards, ...st.communityCards])
        : null;

    const raiseVal =
      legal && (legal.canBet || legal.canRaise)
        ? Math.min(
            legal.maxBetOrRaiseTo,
            Math.max(legal.minBetOrRaiseTo, raiseInputs[tableId] ?? legal.minBetOrRaiseTo)
          )
        : 0;

    return (
      <div
        key={tableId}
        className={`flex flex-col min-h-0 flex-1 rounded-2xl border bg-[#0c0f15] overflow-hidden ${
          isMyTurn ? 'border-[#f2b824] shadow-[0_0_24px_rgba(242,184,36,0.28)]' : 'border-white/10'
        }`}
      >
        {/* Table mini header */}
        <div className="shrink-0 h-9 px-3 flex items-center justify-between gap-2 bg-black/55 border-b border-white/8 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-bold text-white truncate">{st.config.name}</span>
            <span className={`px-1.5 py-0.5 rounded border font-mono text-[10px] shrink-0 ${theme.badge}`}>
              ${st.config.smallBlind}/${st.config.bigBlind}
            </span>
            {tInfo && (
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-200 font-mono text-[10px] shrink-0">
                <Clock className="w-2.5 h-2.5" />
                L{tInfo.currentLevel.level} · {formatCountdown(tInfo.levelEndsAt, nowTs)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isSeated && !tInfo && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'leave_seat', tableId })}
                className="px-2 py-0.5 rounded bg-white/8 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-white/10 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-2.5 h-2.5" />
                <span>Leave</span>
              </button>
            )}
            {!isSeated && !tInfo && (
              <button
                type="button"
                onClick={() => {
                  const summary = tables.find((t) => t.id === tableId);
                  if (summary) handleStartSitBuyIn(summary);
                }}
                className="px-2.5 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-[#03150d] font-bold text-[10px] cursor-pointer"
              >
                Sit Here
              </button>
            )}
            {compact && (
              <button
                type="button"
                onClick={() => {
                  setActiveTableId(tableId);
                  setViewMode('table');
                }}
                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 text-[10px] cursor-pointer"
              >
                Focus
              </button>
            )}
          </div>
        </div>

        {/* Felt Oval Stage */}
        <div className="relative flex-1 min-h-0 p-2 sm:p-4 flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#171b26_0%,#090b10_72%)]">
          {/* Outer wooden/brass rail */}
          <div
            className="relative w-full h-full max-w-[920px] max-h-[500px] rounded-[999px] p-[8px] sm:p-[12px] bg-gradient-to-b from-[#2b2e3a] via-[#171922] to-[#0d0f15]"
            style={{
              boxShadow: `${theme.glow}, inset 0 2px 6px rgba(255,255,255,0.12), 0 24px 60px rgba(0,0,0,0.75)`,
            }}
          >
            {/* Glowing felt surface */}
            <div
              className="relative w-full h-full rounded-[999px] border-2"
              style={{
                background: theme.felt,
                borderColor: theme.border,
                boxShadow: 'inset 0 0 60px rgba(0,0,0,0.55)',
              }}
            >
              {/* Subtle stitched inner betting oval */}
              <div className="pointer-events-none absolute inset-[14%] sm:inset-[16%] rounded-[999px] border border-dashed border-white/15" />

              {/* Watermark */}
              <div className="pointer-events-none absolute inset-x-0 top-[26%] text-center font-display text-[11px] sm:text-base font-extrabold tracking-[0.26em] uppercase text-white/[0.08]">
                HourDrop Poker
              </div>

              {/* Oversized Centered Pot Display (Phenom-inspired anchor) */}
              <div className="absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 z-10">
                <div className="px-3.5 py-1 rounded-full bg-black/70 border border-[#f2b824]/50 shadow-[0_6px_18px_rgba(0,0,0,0.5)] flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fde047] to-[#b45309] border border-white/40" />
                  <span className="text-[10px] uppercase tracking-wider text-slate-300 font-semibold">Pot</span>
                  <span
                    data-testid="poker-pot-value"
                    className={`font-mono font-extrabold text-[#f2b824] tabular-nums ${
                      compact ? 'text-xs' : 'text-base sm:text-lg'
                    }`}
                  >
                    {formatMoney(st.pot)}
                  </span>
                </div>
              </div>

              {/* Community Cards */}
              <div className="absolute left-1/2 top-[53%] -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 sm:gap-2 z-10">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const card = st.communityCards[idx];
                  if (!card) {
                    return (
                      <div
                        key={idx}
                        className={`${
                          compact ? 'w-7 h-10 rounded-[5px]' : 'w-10 h-14 sm:w-13 sm:h-[74px] rounded-lg'
                        } border border-dashed border-white/15 bg-black/20`}
                      />
                    );
                  }
                  return (
                    <PlayingCard
                      key={card.code}
                      card={card}
                      fourColor={fourColor}
                      size={compact ? 'xs' : 'md'}
                    />
                  );
                })}
              </div>

              {/* Winners banner overlay */}
              {st.phase === 'showdown' && st.awards.length > 0 && (
                <div className="absolute left-1/2 top-[70%] -translate-x-1/2 -translate-y-1/2 z-20 px-3 py-1 rounded-full bg-black/85 border border-[#f2b824]/70 text-[#fde047] text-[11px] font-bold shadow-[0_0_24px_rgba(242,184,36,0.4)] whitespace-nowrap">
                  🏆 {st.awards[0].name} wins {formatMoney(st.awards[0].amount)} · {st.awards[0].handName}
                </div>
              )}

              {/* Seats positioned around the oval */}
              {rotatedSeats.map(({ seat, coord }) => {
                const isHero = seat.playerId !== null && seat.playerId === playerId;
                const isActive = st.activeSeat === seat.seatIndex && st.phase !== 'waiting' && st.phase !== 'showdown';
                const remainingMs = isActive && st.turnDeadline ? Math.max(0, st.turnDeadline - nowTs) : 0;
                const timerPct = isActive ? Math.min(100, (remainingMs / (st.config.turnSeconds * 1000)) * 100) : 0;

                if (!seat.playerId) {
                  return (
                    <button
                      key={seat.seatIndex}
                      type="button"
                      onClick={() => {
                        if (tInfo) return;
                        const summary = tables.find((t) => t.id === tableId);
                        if (summary) handleStartSitBuyIn(summary);
                      }}
                      style={{ left: coord.left, top: coord.top }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-10 w-16 sm:w-20 h-9 sm:h-10 rounded-full border border-dashed border-white/25 bg-black/35 hover:bg-emerald-500/20 hover:border-emerald-400/60 text-[10px] font-semibold text-slate-300/80 transition-colors cursor-pointer"
                    >
                      {tInfo ? 'Empty' : '+ Sit'}
                    </button>
                  );
                }

                return (
                  <div
                    key={seat.seatIndex}
                    style={{ left: coord.left, top: coord.top }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-0.5 transition-opacity ${
                      seat.folded && st.phase !== 'showdown' && st.phase !== 'waiting' ? 'opacity-50' : 'opacity-100'
                    }`}
                  >
                    {/* Hole cards */}
                    {seat.inHand && (
                      <div className={`flex items-center -space-x-2 ${isHero && !compact ? 'mb-0.5' : '-mb-1.5'}`}>
                        {seat.holeCards.length === 2 ? (
                          seat.holeCards.map((c) => (
                            <PlayingCard
                              key={c.code}
                              card={c}
                              fourColor={fourColor}
                              size={compact ? 'xs' : isHero ? 'md' : 'sm'}
                              highlight={seat.isWinner}
                              dim={seat.folded}
                            />
                          ))
                        ) : !seat.folded ? (
                          <>
                            <PlayingCard faceDown size={compact ? 'xs' : 'sm'} />
                            <PlayingCard faceDown size={compact ? 'xs' : 'sm'} />
                          </>
                        ) : null}
                      </div>
                    )}

                    {/* Seat nameplate & stack */}
                    <div
                      className={`relative min-w-[82px] sm:min-w-[106px] rounded-xl border px-2 py-1 bg-[#0b0e15]/95 shadow-[0_6px_18px_rgba(0,0,0,0.65)] overflow-hidden ${
                        seat.isWinner
                          ? 'border-[#f2b824] ring-2 ring-[#f2b824]/70'
                          : isActive
                            ? 'border-[#38bdf8] ring-2 ring-[#38bdf8]/60'
                            : isHero
                              ? 'border-emerald-400/55'
                              : 'border-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-white/30 flex items-center justify-center text-[8px] font-black text-black"
                          style={{ background: seat.avatarColor }}
                        >
                          {seat.isBot ? 'B' : seat.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="text-[10px] font-bold text-white truncate max-w-[68px]">
                            {isHero ? 'You' : seat.name}
                          </div>
                          <div className="font-mono text-[10px] font-bold text-[#f2b824] tabular-nums">
                            {formatMoney(seat.stack)}
                          </div>
                        </div>
                      </div>

                      {/* Turn countdown progress strip */}
                      {isActive && (
                        <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10">
                          <div
                            className="h-full transition-all duration-300"
                            style={{
                              width: `${timerPct}%`,
                              background: timerPct < 30 ? '#f43f5e' : '#38bdf8',
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Status / Action / Dealer pucks */}
                    <div className="flex items-center gap-1">
                      {st.dealerSeat === seat.seatIndex && st.phase !== 'waiting' && (
                        <span className="px-1.5 py-0.2 rounded-full bg-white text-black font-black text-[9px] shadow">
                          D
                        </span>
                      )}
                      {seat.betInRound > 0 && st.phase !== 'showdown' && (
                        <span className="px-1.5 py-0.2 rounded-full bg-black/85 border border-[#f2b824]/50 text-[#fde047] font-mono text-[9px] font-bold">
                          {formatMoney(seat.betInRound)}
                        </span>
                      )}
                      {seat.lastActionLabel && !seat.isWinner && (
                        <span className="px-1.5 py-0.2 rounded bg-black/75 text-slate-200 border border-white/10 text-[9px] font-bold uppercase tracking-tight">
                          {seat.lastActionLabel}
                        </span>
                      )}
                      {seat.isWinner && seat.handName && (
                        <span className="px-1.5 py-0.2 rounded bg-[#f2b824] text-black text-[9px] font-extrabold">
                          {seat.handName}
                        </span>
                      )}
                    </div>

                    {/* Hero best hand badge */}
                    {isHero && myBestHand && !compact && (
                      <div className="text-[10px] font-bold text-emerald-300 bg-emerald-950/85 border border-emerald-400/35 px-2 py-0.5 rounded-full">
                        {myBestHand.name}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Direct Under-Table Action Controls Bar */}
        <div className="shrink-0 border-t border-white/10 bg-[#0d1018] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          {!isSeated ? (
            <div className="flex items-center justify-between w-full gap-2 text-xs text-slate-400">
              <span>Spectating {st.config.name} · {st.config.paused ? 'Paused' : `Hand #${st.handNumber}`}</span>
              {tInfo ? (
                <button
                  type="button"
                  onClick={() => handleRegisterTournament(tInfo)}
                  className="h-9 px-4 rounded-xl bg-[#f2b824] text-black font-display font-extrabold text-sm hover:bg-[#fbbf24] cursor-pointer"
                >
                  Register ({formatMoney(tInfo.buyIn)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const summary = tables.find((t) => t.id === tableId);
                    if (summary) handleStartSitBuyIn(summary);
                  }}
                  className="h-9 px-4 rounded-xl bg-emerald-500 text-[#03150d] font-display font-extrabold text-sm hover:bg-emerald-400 cursor-pointer"
                >
                  Sit &amp; Buy In
                </button>
              )}
            </div>
          ) : isMyTurn && legal ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2" data-testid="poker-action-bar">
              {/* Primary quick calls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSendAction(tableId, 'fold')}
                  className="h-10 px-4 sm:px-5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-display font-extrabold tracking-wide text-sm sm:text-base active:scale-[0.97] transition cursor-pointer"
                >
                  FOLD
                </button>
                {legal.canCheck ? (
                  <button
                    type="button"
                    onClick={() => handleSendAction(tableId, 'check')}
                    className="h-10 px-4 sm:px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#031521] font-display font-extrabold tracking-wide text-sm sm:text-base active:scale-[0.97] transition cursor-pointer"
                  >
                    CHECK
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSendAction(tableId, 'call')}
                    className="h-10 px-4 sm:px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#03150d] font-display font-extrabold tracking-wide text-sm sm:text-base active:scale-[0.97] transition cursor-pointer"
                  >
                    CALL {formatMoney(legal.callAmount)}
                  </button>
                )}
              </div>

              {/* Raise presets + slider */}
              {(legal.canBet || legal.canRaise) && !compact && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { label: '½ POT', val: roundMoney(st.currentBet + st.pot * 0.5) },
                    { label: 'POT', val: roundMoney(st.currentBet + st.pot) },
                    { label: '2×', val: roundMoney(Math.max(st.config.bigBlind * 2, st.currentBet * 2)) },
                    { label: 'ALL-IN', val: legal.maxBetOrRaiseTo },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        setRaiseInputs((prev) => ({
                          ...prev,
                          [tableId]: Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, p.val)),
                        }))
                      }
                      className="h-8 px-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-[11px] font-bold text-slate-200 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                  <input
                    type="range"
                    min={legal.minBetOrRaiseTo}
                    max={legal.maxBetOrRaiseTo}
                    step={Math.max(0.5, st.config.smallBlind)}
                    value={raiseVal}
                    onChange={(e) =>
                      setRaiseInputs((prev) => ({ ...prev, [tableId]: Number(e.target.value) }))
                    }
                    className="w-24 sm:w-28 accent-[#f2b824]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleSendAction(
                        tableId,
                        raiseVal >= legal.maxBetOrRaiseTo - 0.01
                          ? 'all_in'
                          : legal.canBet
                            ? 'bet'
                            : 'raise',
                        raiseVal
                      )
                    }
                    className="h-10 px-4 sm:px-5 rounded-xl bg-[#f2b824] hover:bg-[#fbbf24] text-[#09090b] font-display font-extrabold tracking-wide text-sm sm:text-base active:scale-[0.97] transition cursor-pointer whitespace-nowrap"
                  >
                    {raiseVal >= legal.maxBetOrRaiseTo - 0.01
                      ? 'ALL-IN'
                      : `${legal.canBet ? 'BET' : 'RAISE'} ${formatMoney(raiseVal)}`}
                  </button>
                </div>
              )}

              {/* Compact mode raise shortcut */}
              {(legal.canBet || legal.canRaise) && compact && (
                <button
                  type="button"
                  onClick={() =>
                    handleSendAction(tableId, legal.canBet ? 'bet' : 'raise', legal.minBetOrRaiseTo)
                  }
                  className="h-10 px-3 rounded-xl bg-[#f2b824] text-black font-display font-extrabold text-xs cursor-pointer"
                >
                  {legal.canBet ? 'BET' : 'RAISE'} {formatMoney(legal.minBetOrRaiseTo)}
                </button>
              )}
            </div>
          ) : (
            <div className="w-full flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">
                  {st.phase === 'waiting'
                    ? 'Waiting for players...'
                    : st.phase === 'showdown'
                      ? 'Next hand dealing shortly...'
                      : 'Pre-Action:'}
                </span>
                {st.phase !== 'waiting' && st.phase !== 'showdown' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setPreActions((prev) => ({
                          ...prev,
                          [tableId]: prev[tableId] === 'check_fold' ? null : 'check_fold',
                        }))
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        preActions[tableId] === 'check_fold'
                          ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                          : 'bg-white/5 border-white/12 text-slate-300'
                      }`}
                    >
                      Check / Fold
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreActions((prev) => ({
                          ...prev,
                          [tableId]: prev[tableId] === 'call_any' ? null : 'call_any',
                        }))
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        preActions[tableId] === 'call_any'
                          ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                          : 'bg-white/5 border-white/12 text-slate-300'
                      }`}
                    >
                      Call Any
                    </button>
                  </>
                )}
              </div>
              {!tInfo && st.seats.filter((s) => s.playerId).length < st.config.maxSeats && (
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'add_bot', tableId })}
                  className="h-7 px-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  <Bot className="w-3 h-3" />
                  <span>+ Bot</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-[#080a0f] text-slate-100 overflow-hidden">
      {/* Top Phenom-Inspired Navigation Bar */}
      <header className="h-12 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0b0d14]">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToLobby}
            className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Studio</span>
          </button>
          <HourDropLogo size={28} />
          <div className="hidden md:flex items-center gap-1.5 pl-1 border-l border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('lobby')}
              data-testid="poker-lobby-tab"
              className={`h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'lobby'
                  ? 'bg-[#f2b824] text-black'
                  : 'text-slate-300 hover:bg-white/8'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Poker Lobby</span>
            </button>
            {openTableIds.length > 0 && (
              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'grid' ? 'table' : 'grid')}
                data-testid="poker-grid-toggle"
                className={`h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#38bdf8] text-[#031521]'
                    : 'text-slate-300 hover:bg-white/8 border border-white/10'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>{viewMode === 'grid' ? 'Single View' : `Tile Grid (${openTableIds.length})`}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className={`hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold ${
              wsStatus === 'connected'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <Wifi className="w-3 h-3" />
            <span>{wsStatus === 'connected' ? 'Live' : '...'}</span>
          </div>

          <div className="px-2.5 py-1 rounded-lg bg-black/55 border border-white/10 font-mono text-xs font-bold text-[#f2b824] tabular-nums">
            {formatMoney(balance)}
          </div>

          <button
            type="button"
            onClick={() => setFourColor((v) => !v)}
            title="Toggle 4-Color Deck"
            className="hidden sm:flex h-8 px-2 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-[10px] font-bold text-slate-200 items-center cursor-pointer"
          >
            {fourColor ? '4C' : '2C'}
          </button>

          <button
            type="button"
            onClick={() => setShowFairness(true)}
            aria-label="Open provably fair verifier"
            className="h-8 px-2 rounded-lg border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Fair</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            data-testid="poker-admin-button"
            className="h-8 px-2.5 rounded-lg border border-[#f2b824]/40 bg-[#f2b824]/12 hover:bg-[#f2b824]/25 text-[#fde047] text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Admin</span>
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

      {/* Maintenance banner (configurable in Admin Panel) */}
      {maintenanceNotice && (
        <div className="shrink-0 px-4 py-1.5 bg-amber-500/15 border-b border-amber-400/30 text-amber-200 text-xs font-medium text-center">
          {maintenanceNotice}
        </div>
      )}

      {/* Multi-Table Tab Bar (always visible when tables are open for 1-click switching!) */}
      {openTableIds.length > 0 && (
        <div className="shrink-0 h-9 px-3 flex items-center gap-1.5 bg-[#0e1118] border-b border-white/8 overflow-x-auto">
          {openTableIds.map((tid) => {
            const st = tableStates[tid];
            const isActive = viewMode === 'table' && activeTableId === tid;
            const alert = turnAlerts[tid];
            return (
              <button
                key={tid}
                type="button"
                onClick={() => {
                  setActiveTableId(tid);
                  setViewMode('table');
                  setTurnAlerts((prev) => ({ ...prev, [tid]: false }));
                }}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                  alert
                    ? 'bg-[#f2b824]/25 border-[#f2b824] text-[#fde047] animate-pulse'
                    : isActive
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <span className="truncate max-w-[130px]">{st?.config.name ?? tid}</span>
                {alert && <span className="text-[9px] font-black uppercase">ACT</span>}
                <X
                  className="w-3 h-3 opacity-60 hover:opacity-100"
                  onClick={(e) => handleCloseTableTab(tid, e)}
                />
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setViewMode('lobby')}
            className="h-7 px-2.5 rounded-lg border border-dashed border-white/20 hover:border-[#f2b824]/60 text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Table</span>
          </button>
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        {viewMode === 'lobby' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-6xl mx-auto space-y-6">
              {/* Hero bar */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-emerald-400 tracking-wide uppercase">
                    Phenom-Style Multi-Table Room · Cash Games &amp; MTT
                  </div>
                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                    Live Poker Lobby
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#12151e]">
                    {(['all', 'cash', 'mtt'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setLobbyTab(tab)}
                        className={`h-8 px-3.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                          lobbyTab === tab ? 'bg-white text-black' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tab === 'mtt' ? 'MTT Tournaments' : tab === 'cash' ? 'Cash Games' : 'All Action'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* MTT Multi-Table Tournaments */}
              {(lobbyTab === 'all' || lobbyTab === 'mtt') && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#f2b824]" />
                    <h2 className="font-display text-xl font-extrabold text-white">
                      Multi-Table Tournaments (MTT)
                    </h2>
                  </div>
                  <div className="grid md:grid-cols-2 gap-4">
                    {tournaments.map((t) => {
                      const theme = THEME_STYLES[t.theme] ?? THEME_STYLES.emerald;
                      const isRegistered = t.standings.some((p) => p.playerId === playerId);
                      return (
                        <div
                          key={t.id}
                          className="rounded-2xl border border-white/10 bg-[#11151f] p-4 flex flex-col gap-3 hover:border-[#f2b824]/45 transition"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${theme.badge}`}>
                                  {t.status.replace('_', ' ')}
                                </span>
                                <span className="text-[11px] font-mono text-slate-400">
                                  {t.tableIds.length} Table{t.tableIds.length === 1 ? '' : 's'} · {t.seatsPerTable}-Max
                                </span>
                              </div>
                              <h3 className="font-display text-2xl font-extrabold text-white mt-1">{t.name}</h3>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] text-slate-400 uppercase">Prize Pool</div>
                              <div className="font-mono text-lg font-extrabold text-[#f2b824]">
                                {formatMoney(t.prizePool)}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-2 text-center rounded-xl bg-black/35 border border-white/6 p-2.5">
                            <div>
                              <div className="text-[10px] text-slate-400">Buy-In</div>
                              <div className="font-mono text-xs font-bold text-white">{formatMoney(t.buyIn)}</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400">Players</div>
                              <div className="font-mono text-xs font-bold text-emerald-300">
                                {t.remainingCount}/{t.maxPlayers}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400">Blinds</div>
                              <div className="font-mono text-xs font-bold text-white">
                                {t.currentLevel.smallBlind}/{t.currentLevel.bigBlind}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400">Next Lvl</div>
                              <div className="font-mono text-xs font-bold text-sky-300">
                                {t.status === 'registering' ? 'Pending' : formatCountdown(t.levelEndsAt, nowTs)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-400">
                              Payouts: {t.payoutPercents.map((p, i) => `${i + 1}st ${p}%`).join(' · ')}
                            </span>
                            <div className="flex items-center gap-2">
                              {t.tableIds[0] && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenWatchTable(t.tableIds[0])}
                                  className="h-9 px-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-semibold text-slate-200 cursor-pointer"
                                >
                                  Watch
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={t.status === 'finished' || t.status === 'cancelled'}
                                onClick={() =>
                                  isRegistered && t.tableIds[0]
                                    ? handleOpenWatchTable(t.tableIds[0])
                                    : handleRegisterTournament(t)
                                }
                                className="h-9 px-4 rounded-xl bg-[#f2b824] hover:bg-[#fbbf24] disabled:opacity-40 text-black font-display font-extrabold text-sm cursor-pointer"
                              >
                                {t.status === 'finished'
                                  ? `Won by ${t.championName}`
                                  : isRegistered
                                    ? 'Go to Table'
                                    : `Register · ${formatMoney(t.buyIn)}`}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Cash Games Grid */}
              {(lobbyTab === 'all' || lobbyTab === 'cash') && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-400" />
                    <h2 className="font-display text-xl font-extrabold text-white">Cash Game Tables</h2>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-2 gap-4">
                    {filteredCashTables.map((tbl) => {
                      const theme = THEME_STYLES[tbl.theme] ?? THEME_STYLES.emerald;
                      return (
                        <div
                          key={tbl.id}
                          className="rounded-2xl border border-white/10 bg-[#11151f] overflow-hidden hover:border-emerald-400/45 transition flex flex-col"
                        >
                          <div className="p-4 flex items-center justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${theme.badge}`}>
                                  {tbl.theme}
                                </span>
                                <span className="font-mono text-xs font-bold text-slate-300">
                                  ${tbl.smallBlind} / ${tbl.bigBlind} NLH
                                </span>
                                {tbl.paused && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                                    PAUSED
                                  </span>
                                )}
                              </div>
                              <h3 className="font-display text-2xl font-extrabold text-white truncate">
                                {tbl.name}
                              </h3>
                              <div className="flex items-center gap-4 text-[11px] text-slate-400 font-mono">
                                <span>Seats {tbl.seated}/{tbl.maxSeats}</span>
                                <span>Avg Pot {formatMoney(tbl.avgPot)}</span>
                                <span>Buy-in {formatMoney(tbl.minBuyIn)}–{formatMoney(tbl.maxBuyIn)}</span>
                              </div>
                            </div>
                            <div className="flex flex-col gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartSitBuyIn(tbl)}
                                data-testid={`sit-${tbl.id}`}
                                className="h-9 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#03150d] font-display font-extrabold text-sm cursor-pointer whitespace-nowrap"
                              >
                                Sit &amp; Play
                              </button>
                              <button
                                type="button"
                                data-testid={`watch-${tbl.id}`}
                                onClick={() => handleOpenWatchTable(tbl.id)}
                                className="h-7 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-[11px] font-semibold text-slate-300 cursor-pointer"
                              >
                                Watch
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div
            className={`flex-1 min-h-0 p-2 grid gap-2 overflow-y-auto ${
              openTableIds.length <= 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            {openTableIds.slice(0, 4).map((tid) => renderPokerTable(tid, openTableIds.length > 1))}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <div className="flex-1 min-w-0 min-h-0 p-2 sm:p-3 flex flex-col">
              {activeTableId ? renderPokerTable(activeTableId, false) : null}
            </div>

            {/* Collapsible compact right rail (Hand Log / Chat / MTT Standings) */}
            {drawerOpen && activeState && (
              <aside className="w-72 shrink-0 border-l border-white/10 bg-[#0d1018] flex flex-col min-h-0">
                <div className="h-10 px-2 flex items-center justify-between border-b border-white/8">
                  <div className="flex items-center gap-1">
                    {(['log', 'chat', ...(activeTournament ? ['mtt'] : [])] as ('log' | 'chat' | 'mtt')[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setDrawerTab(t)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-bold uppercase cursor-pointer ${
                          drawerTab === t ? 'bg-[#f2b824] text-black' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {t === 'mtt' ? 'Standings' : t}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-1.5 text-xs">
                  {drawerTab === 'mtt' && activeTournament ? (
                    <div className="space-y-3">
                      <div className="rounded-xl bg-black/45 border border-white/8 p-2.5 space-y-1">
                        <div className="text-[10px] text-amber-300 font-bold uppercase">
                          Level {activeTournament.currentLevel.level} · {formatCountdown(activeTournament.levelEndsAt, nowTs)}
                        </div>
                        <div className="font-mono text-sm font-bold text-white">
                          Blinds {activeTournament.currentLevel.smallBlind}/{activeTournament.currentLevel.bigBlind}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {activeTournament.remainingCount} left · Avg {activeTournament.avgStack.toLocaleString()} chips
                        </div>
                      </div>
                      <div className="space-y-1">
                        {activeTournament.standings.map((p, idx) => (
                          <div
                            key={p.playerId}
                            className={`flex items-center justify-between px-2 py-1.5 rounded-lg border ${
                              p.finishRank ? 'opacity-50 border-white/5 bg-black/20' : 'border-white/8 bg-white/[0.03]'
                            }`}
                          >
                            <span className="truncate font-semibold text-white">
                              #{p.finishRank ?? idx + 1} {p.name}
                            </span>
                            <span className="font-mono text-[11px] text-[#f2b824]">
                              {p.finishRank ? (p.prizeAwarded > 0 ? formatMoney(p.prizeAwarded) : 'OUT') : p.chips.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    activeState.log.map((entry) => (
                      <div
                        key={entry.id}
                        className={`px-2 py-1 rounded ${
                          entry.kind === 'win'
                            ? 'bg-[#f2b824]/15 text-[#fde047] font-semibold'
                            : entry.kind === 'street'
                              ? 'bg-sky-500/15 text-sky-200 font-semibold'
                              : 'text-slate-300'
                        }`}
                      >
                        {entry.text}
                      </div>
                    ))
                  )}
                </div>

                {drawerTab === 'chat' && activeTableId && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatInput.trim()) return;
                      sendWs({ type: 'chat', tableId: activeTableId, text: chatInput.trim() });
                      setChatInput('');
                    }}
                    className="p-2 border-t border-white/8 flex items-center gap-1.5"
                  >
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Say something..."
                      className="flex-1 h-8 px-2.5 rounded-lg bg-black/50 border border-white/12 text-xs text-white focus:outline-none focus:border-[#f2b824]"
                    />
                    <button
                      type="submit"
                      className="h-8 w-8 rounded-lg bg-[#f2b824] text-black flex items-center justify-center cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </aside>
            )}

            {!drawerOpen && activeState && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open table feed"
                className="shrink-0 w-8 border-l border-white/10 bg-[#0d1018] hover:bg-white/8 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </main>

      {/* Buy-In Modal */}
      {buyInTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setBuyInTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#f2b824]/45 bg-[#11151f] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-bold uppercase text-emerald-400">Cash Game Buy-In</div>
                <h2 className="font-display text-2xl font-extrabold text-white">{buyInTarget.name}</h2>
                <div className="text-xs text-slate-400 font-mono">
                  Blinds ${buyInTarget.smallBlind}/${buyInTarget.bigBlind} · Range {formatMoney(buyInTarget.minBuyIn)}–{formatMoney(buyInTarget.maxBuyIn)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBuyInTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-300 font-medium">Table Display Name</span>
                <input
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  maxLength={20}
                  className="w-full h-10 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Stack Buy-In</span>
                  <span className="font-mono text-base font-extrabold text-[#f2b824]">
                    {formatMoney(buyInAmount)}
                  </span>
                </div>
                <input
                  type="range"
                  min={buyInTarget.minBuyIn}
                  max={Math.max(buyInTarget.minBuyIn, Math.min(buyInTarget.maxBuyIn, balance))}
                  step={Math.max(1, buyInTarget.bigBlind)}
                  value={buyInAmount}
                  onChange={(e) => setBuyInAmount(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
                <div className="flex items-center gap-2">
                  {[buyInTarget.minBuyIn, roundMoney((buyInTarget.minBuyIn + buyInTarget.maxBuyIn) / 2), Math.min(buyInTarget.maxBuyIn, balance)].map((v, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setBuyInAmount(Math.max(buyInTarget.minBuyIn, v))}
                      className="flex-1 h-8 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 font-mono text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      {formatMoney(Math.max(buyInTarget.minBuyIn, v))}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmSit}
              data-testid="confirm-buyin-button"
              className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#03150d] font-display text-lg font-extrabold cursor-pointer"
            >
              Take Seat · {formatMoney(buyInAmount)}
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-black/90 border border-[#f2b824]/50 text-[#fde047] text-xs font-bold shadow-xl">
          {toast}
        </div>
      )}

      {showFairness && (
        <UniversalFairnessModal
          defaultGameId="poker-arena"
          onClose={() => setShowFairness(false)}
        />
      )}
    </div>
  );
};
