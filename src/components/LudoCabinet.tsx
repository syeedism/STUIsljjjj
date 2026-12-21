import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Copy,
  Crown,
  History,
  Play,
  RotateCcw,
  ShieldCheck,
  Star,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { SLOT_CATALOG } from '../games/catalog';
import {
  HOME_COLUMN_COORDS,
  LUDO_COLOR_META,
  LUDO_FINISH_PROGRESS,
  LudoColor,
  LudoGameState,
  MAIN_RING_COORDS,
  STAR_RING_INDICES,
  YARD_TOKEN_COORDS,
  applyLudoMove,
  applyLudoRoll,
  chooseBotLudoToken,
  createLudoInitialState,
  getLudoTokenCoord,
} from '../games/ludoEngine';
import { GameId, SpinHistoryEntry } from '../games/types';
import { slotAudio } from '../lib/audio';
import { Dice3D } from './Dice3D';
import { HourDropLogo } from './HourDropLogo';
import { ParticleCanvas, ParticleCanvasHandle } from './ParticleCanvas';
import { HistoryModal } from './SlotModals';
import { UniversalFairnessModal } from './UniversalFairnessModal';

interface LudoCabinetProps {
  balance: number;
  bet: number;
  muted: boolean;
  history: SpinHistoryEntry[];
  onBackToLobby: () => void;
  onSwitchGame: (gameId: GameId) => void;
  onBalanceChange: (delta: number) => void;
  onToggleMute: () => void;
  onRecordSpin: (entry: Omit<SpinHistoryEntry, 'id' | 'timestamp'>) => void;
}

type LudoMode = 'select' | 'bots' | 'passplay' | 'online';

const RING_KEY_MAP = new Map<string, number>();
MAIN_RING_COORDS.forEach(([r, c], idx) => RING_KEY_MAP.set(`${r},${c}`, idx));

const STAR_KEY_SET = new Set<string>(
  STAR_RING_INDICES.map((i) => `${MAIN_RING_COORDS[i][0]},${MAIN_RING_COORDS[i][1]}`)
);

const START_COLOR_BY_KEY = new Map<string, LudoColor>([
  ['13,6', 'red'],
  ['6,1', 'green'],
  ['1,8', 'yellow'],
  ['8,13', 'blue'],
]);

const HOME_LANE_COLOR_BY_KEY = new Map<string, LudoColor>();
(['red', 'green', 'yellow', 'blue'] as LudoColor[]).forEach((col) => {
  HOME_COLUMN_COORDS[col].slice(0, 5).forEach(([r, c]) => {
    HOME_LANE_COLOR_BY_KEY.set(`${r},${c}`, col);
  });
});

export const LudoCabinet: React.FC<LudoCabinetProps> = ({
  balance,
  bet,
  muted,
  history,
  onBackToLobby,
  onSwitchGame,
  onBalanceChange,
  onToggleMute,
  onRecordSpin,
}) => {
  const [playMode, setPlayMode] = useState<LudoMode>('select');
  const [gameState, setGameState] = useState<LudoGameState>(() =>
    createLudoInitialState(
      [
        { color: 'red', name: 'You', isBot: false },
        { color: 'green', name: 'Bot Green', isBot: true },
        { color: 'yellow', name: 'Bot Yellow', isBot: true },
        { color: 'blue', name: 'Bot Blue', isBot: true },
      ],
      Math.max(5, bet * 5),
      true
    )
  );
  const [isRolling, setIsRolling] = useState(false);
  const [shake, setShake] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showFairness, setShowFairness] = useState(false);
  const [fxBanner, setFxBanner] = useState<{ text: string; color: string } | null>(null);

  // Real WebSocket Online Room State
  const [playerName, setPlayerName] = useState('Player');
  const [joinCode, setJoinCode] = useState('');
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomMaxPlayers, setRoomMaxPlayers] = useState<2 | 4>(4);
  const [roomStake, setRoomStake] = useState(10);
  const [yourColor, setYourColor] = useState<LudoColor | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);
  const lastFxIdRef = useRef<string | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const settledWinRef = useRef(false);

  useEffect(() => {
    document.body.dataset.state = 'playing';
    // Check ?room=XXXX query param for direct casino invite links
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('room');
    if (invite) {
      setJoinCode(invite.toUpperCase().slice(0, 4));
      setPlayMode('online');
    }
    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  // Trigger dramatic VFX on new capture / finish / six / win events
  useEffect(() => {
    const fx = gameState.lastFx;
    if (!fx || fx.id === lastFxIdRef.current) return;
    lastFxIdRef.current = fx.id;

    if (fx.type === 'capture') {
      slotAudio.playCaptureClash();
      setShake(true);
      particlesRef.current?.burst(LUDO_COLOR_META[fx.color].hex, '#fef08a', 55);
      setFxBanner({ text: fx.message, color: LUDO_COLOR_META[fx.color].hex });
      window.setTimeout(() => setShake(false), 340);
      window.setTimeout(() => setFxBanner(null), 1600);
    } else if (fx.type === 'finish') {
      slotAudio.playLadderClimb();
      particlesRef.current?.burst('#f2b824', LUDO_COLOR_META[fx.color].hex, 50);
      setFxBanner({ text: fx.message, color: '#f2b824' });
      window.setTimeout(() => setFxBanner(null), 1500);
    } else if (fx.type === 'win') {
      slotAudio.playBigWin();
      particlesRef.current?.burst('#f2b824', '#38bdf8', 95);
      setFxBanner({ text: fx.message, color: '#f2b824' });

      if (!settledWinRef.current && (playMode === 'bots' || (playMode === 'online' && yourColor))) {
        settledWinRef.current = true;
        const didWin =
          playMode === 'bots' ? fx.color === 'red' : fx.color === yourColor;
        const payout = didWin ? gameState.pot : 0;
        if (payout > 0) onBalanceChange(payout);
        onRecordSpin({
          slotId: 'ludo-arena',
          slotTitle: `Ludo Arena (${playMode === 'online' ? 'Live' : 'Bots'})`,
          bet: gameState.stake,
          win: payout,
          multiplier: payout > 0 ? gameState.players.length : 0,
          isBonus: didWin,
        });
      }
    } else if (fx.type === 'six') {
      slotAudio.playCoinFlip(6);
    }
  }, [gameState.lastFx, gameState.players.length, gameState.pot, gameState.stake, onBalanceChange, onRecordSpin, playMode, yourColor]);

  // Local Smart Bot turn automation (for vs Bots mode only)
  useEffect(() => {
    if (playMode !== 'bots') return;
    if (gameState.phase === 'lobby' || gameState.phase === 'finished') return;
    const active = gameState.players[gameState.currentTurnIdx];
    if (!active || !active.isBot) return;

    botTimerRef.current = window.setTimeout(() => {
      if (gameState.phase === 'rolling') {
        const dice = Math.floor(Math.random() * 6) + 1;
        slotAudio.playDiceRoll();
        setGameState((prev) => applyLudoRoll(prev, dice));
      } else if (gameState.phase === 'moving') {
        const pick = chooseBotLudoToken(gameState);
        if (pick >= 0) {
          setGameState((prev) => applyLudoMove(prev, pick));
        }
      }
    }, 620);

    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
  }, [playMode, gameState]);

  // Start local match (vs Bots or Pass & Play)
  const startLocalMatch = (targetMode: 'bots' | 'passplay') => {
    slotAudio.playClick();
    settledWinRef.current = false;
    lastFxIdRef.current = null;
    const stake = Math.max(2, Math.min(balance, roomStake));
    if (targetMode === 'bots' && balance >= stake) {
      onBalanceChange(-stake);
    }
    setPlayMode(targetMode);
    setRoomCode(null);
    setYourColor(targetMode === 'bots' ? 'red' : null);
    setGameState(
      createLudoInitialState(
        targetMode === 'bots'
          ? [
              { color: 'red', name: 'You', isBot: false },
              { color: 'green', name: 'Bot Green', isBot: true },
              { color: 'yellow', name: 'Bot Yellow', isBot: true },
              { color: 'blue', name: 'Bot Blue', isBot: true },
            ]
          : [
              { color: 'red', name: 'Player 1', isBot: false },
              { color: 'green', name: 'Player 2', isBot: false },
              { color: 'yellow', name: 'Player 3', isBot: false },
              { color: 'blue', name: 'Player 4', isBot: false },
            ],
        stake,
        true
      )
    );
  };

  // Connect real WebSocket to `/ws/ludo`
  const connectWebSocket = useCallback(
    (onOpenSend: Record<string, unknown>) => {
      setOnlineError(null);
      if (wsRef.current && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify(onOpenSend));
        return;
      }
      setWsStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/ludo`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('connected');
        ws.send(JSON.stringify(onOpenSend));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'ROOM_CREATED' || msg.type === 'ROOM_JOINED') {
            setRoomCode(msg.roomCode);
            sessionTokenRef.current = msg.sessionToken;
            setOnlineError(null);
          } else if (msg.type === 'ROOM_UPDATE') {
            setRoomCode(msg.roomCode);
            setYourColor(msg.yourColor);
            setIsHost(Boolean(msg.isHost));
            setGameState(msg.state);
            setPlayMode('online');
            if (msg.state.phase === 'rolling') settledWinRef.current = false;
          } else if (msg.type === 'ERROR') {
            setOnlineError(String(msg.message || 'Room error'));
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        setWsStatus('disconnected');
      };
    },
    []
  );

  const handleCreateRoom = () => {
    slotAudio.playClick();
    connectWebSocket({
      type: 'CREATE_ROOM',
      playerName: playerName.trim() || 'Host',
      maxPlayers: roomMaxPlayers,
      stake: roomStake,
    });
  };

  const handleJoinRoom = () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      setOnlineError('Enter a 4-character room code');
      return;
    }
    slotAudio.playClick();
    connectWebSocket({
      type: 'JOIN_ROOM',
      roomCode: code,
      playerName: playerName.trim() || 'Guest',
      sessionToken: sessionTokenRef.current,
    });
  };

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const copyRoomInvite = () => {
    if (!roomCode) return;
    const url = `${window.location.origin}/?game=ludo-arena&room=${roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const activePlayer = gameState.players[gameState.currentTurnIdx];
  const isMyTurn =
    playMode === 'passplay'
      ? !activePlayer?.isBot
      : playMode === 'bots'
        ? activePlayer?.color === 'red'
        : activePlayer?.color === yourColor;

  const handleRoll = () => {
    if (isRolling || gameState.phase !== 'rolling' || !isMyTurn) return;
    slotAudio.playDiceRoll();
    if (playMode === 'online') {
      setIsRolling(true);
      sendWs({ type: 'ROLL_DICE' });
      window.setTimeout(() => setIsRolling(false), 320);
      return;
    }
    setIsRolling(true);
    window.setTimeout(() => {
      const dice = Math.floor(Math.random() * 6) + 1;
      setGameState((prev) => applyLudoRoll(prev, dice));
      setIsRolling(false);
    }, 300);
  };

  const handleMoveToken = (tokenIdx: number) => {
    if (gameState.phase !== 'moving' || !isMyTurn) return;
    if (!gameState.legalTokenIndices.includes(tokenIdx)) return;
    slotAudio.playClick();
    if (playMode === 'online') {
      sendWs({ type: 'MOVE_TOKEN', tokenIndex: tokenIdx });
      return;
    }
    setGameState((prev) => applyLudoMove(prev, tokenIdx));
  };

  // Build stacked token map so multiple pawns on the same cell fan neatly
  const renderedTokens = useMemo(() => {
    const groups = new Map<string, { color: LudoColor; tokenIdx: number; row: number; col: number; prog: number }[]>();
    for (const p of gameState.players) {
      p.tokens.forEach((prog, tokenIdx) => {
        if (prog === LUDO_FINISH_PROGRESS) return; // finished pawns displayed inside center trophy area
        const [row, col] = getLudoTokenCoord(p.color, tokenIdx, prog);
        const key = `${row.toFixed(1)},${col.toFixed(1)}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push({ color: p.color, tokenIdx, row, col, prog });
      });
    }
    const items: {
      color: LudoColor;
      tokenIdx: number;
      leftPct: number;
      topPct: number;
      isLegal: boolean;
      offsetX: number;
      offsetY: number;
    }[] = [];

    for (const group of groups.values()) {
      group.forEach((t, idx) => {
        const spread = group.length > 1 ? 1.15 : 0;
        const angle = (idx / group.length) * Math.PI * 2;
        const isLegal =
          gameState.phase === 'moving' &&
          activePlayer?.color === t.color &&
          isMyTurn &&
          gameState.legalTokenIndices.includes(t.tokenIdx);

        items.push({
          color: t.color,
          tokenIdx: t.tokenIdx,
          leftPct: ((t.col + 0.5) / 15) * 100,
          topPct: ((t.row + 0.5) / 15) * 100,
          offsetX: Math.cos(angle) * spread,
          offsetY: Math.sin(angle) * spread,
          isLegal,
        });
      });
    }
    return items;
  }, [activePlayer?.color, gameState.legalTokenIndices, gameState.phase, gameState.players, isMyTurn]);

  return (
    <div
      className="h-[100dvh] w-screen overflow-hidden flex flex-col select-none relative"
      style={{
        backgroundColor: '#090c12',
        backgroundImage:
          'radial-gradient(circle at 50% 42%, rgba(56,189,248,0.16) 0%, #0e131b 46%, #07090d 86%)',
      }}
    >
      <ParticleCanvas ref={particlesRef} />

      {/* Top Navigation Bar */}
      <header className="h-11 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-white/10 bg-black/65 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToLobby}
            aria-label="Back to lobby"
            className="h-7 px-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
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
              onClick={() => onSwitchGame('snakes-ladders')}
              className="h-7 px-2 rounded-md text-xs text-emerald-300 hover:bg-emerald-500/15 whitespace-nowrap cursor-pointer"
            >
              Snakes &amp; Ladders
            </button>
            <button
              type="button"
              className="h-7 px-2.5 rounded-md text-xs font-bold whitespace-nowrap bg-[#38bdf8] text-[#05141e] cursor-default"
            >
              Ludo Arena
            </button>
          </div>

          <div className="xl:hidden font-display text-lg font-extrabold text-[#38bdf8] truncate">
            Ludo Arena
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {roomCode && (
            <button
              type="button"
              onClick={copyRoomInvite}
              className="h-7 px-2 rounded-lg border border-sky-400/50 bg-sky-500/15 text-[11px] font-mono font-bold text-sky-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span>{roomCode}</span>
              <Copy className="w-3 h-3" />
              {copiedCode && <span className="text-emerald-300 font-sans">Copied!</span>}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPlayMode('select')}
            className="h-7 px-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Rooms
          </button>
          <button
            type="button"
            onClick={() => setShowFairness(true)}
            aria-label="Open provably fair verifier"
            data-testid="ludo-fairness-button"
            className="h-7 px-2 rounded-lg border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Fair</span>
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

      {/* Main Arena */}
      <main
        className={`flex-1 min-h-0 flex items-start lg:items-center justify-center px-3 py-1.5 overflow-y-auto lg:overflow-hidden relative z-10 ${
          shake ? 'anim-cabinet-shake' : ''
        }`}
      >
        <div className="w-full max-w-[920px] flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-5 my-auto">
          {/* Classic 15×15 Ludo Board + Direct Under-Board Roll Dice Bar */}
          <div
            className="shrink-0 mx-auto relative flex flex-col gap-2"
            style={{ width: 'min(92vw, calc(100dvh - 134px), 516px)' }}
          >
            <div
              className="aspect-square w-full rounded-2xl border-[3px] border-[#f2b824]/60 bg-[#0d1118] p-1 relative overflow-hidden shadow-2xl"
              style={{ boxShadow: '0 22px 60px -16px rgba(0,0,0,0.92), 0 0 38px -12px rgba(56,189,248,0.3)' }}
              data-testid="ludo-board"
            >
              {/* 15×15 Grid Tiles */}
              <div
                className="grid w-full h-full"
                style={{
                  gridTemplateColumns: 'repeat(15, minmax(0, 1fr))',
                  gridTemplateRows: 'repeat(15, minmax(0, 1fr))',
                }}
              >
                {Array.from({ length: 15 }, (_, r) =>
                  Array.from({ length: 15 }, (_, c) => {
                    const key = `${r},${c}`;
                    const inGreenYard = r < 6 && c < 6;
                    const inYellowYard = r < 6 && c > 8;
                    const inRedYard = r > 8 && c < 6;
                    const inBlueYard = r > 8 && c > 8;
                    const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;

                    if (inGreenYard || inYellowYard || inRedYard || inBlueYard || inCenter) {
                      return <div key={key} className="bg-transparent" />;
                    }

                    const startColor = START_COLOR_BY_KEY.get(key);
                    const homeColor = HOME_LANE_COLOR_BY_KEY.get(key);
                    const isStar = STAR_KEY_SET.has(key);

                    let bg = '#1b2230';
                    if (startColor) bg = LUDO_COLOR_META[startColor].hex;
                    else if (homeColor) bg = LUDO_COLOR_META[homeColor].hex;

                    return (
                      <div
                        key={key}
                        className="border border-black/45 flex items-center justify-center relative"
                        style={{
                          backgroundColor: bg,
                          opacity: homeColor && !startColor ? 0.85 : 1,
                        }}
                      >
                        {isStar && (
                          <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#fef08a] fill-[#f2b824]" />
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* 4 Corner Yard Bases */}
              {(
                [
                  { color: 'green' as LudoColor, pos: 'top-1 left-1' },
                  { color: 'yellow' as LudoColor, pos: 'top-1 right-1' },
                  { color: 'red' as LudoColor, pos: 'bottom-1 left-1' },
                  { color: 'blue' as LudoColor, pos: 'bottom-1 right-1' },
                ]
              ).map(({ color, pos }) => {
                const isActiveTurn = activePlayer?.color === color && gameState.phase !== 'lobby';
                const meta = LUDO_COLOR_META[color];
                return (
                  <div
                    key={color}
                    className={`absolute ${pos} w-[calc(40%-4px)] h-[calc(40%-4px)] p-2.5 sm:p-3.5 flex items-center justify-center rounded-xl transition-all`}
                    style={{
                      backgroundColor: meta.dark,
                      border: `2px solid ${isActiveTurn ? '#fef08a' : meta.hex}`,
                      boxShadow: isActiveTurn ? `0 0 24px ${meta.hex}88` : undefined,
                    }}
                  >
                    <div className="w-full h-full rounded-xl bg-[#0e1218]/92 border border-white/10" />
                  </div>
                );
              })}

              {/* Pixel-Exact Yard Socket Pads aligned identically to tokens */}
              {(['red', 'green', 'yellow', 'blue'] as LudoColor[]).map((color) =>
                YARD_TOKEN_COORDS[color].map(([r, c], ti) => {
                  const meta = LUDO_COLOR_META[color];
                  return (
                    <div
                      key={`pad_${color}_${ti}`}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-[5.8%] h-[5.8%] rounded-full border-2 opacity-45 z-10"
                      style={{
                        left: `${((c + 0.5) / 15) * 100}%`,
                        top: `${((r + 0.5) / 15) * 100}%`,
                        borderColor: meta.hex,
                        backgroundColor: `${meta.hex}18`,
                      }}
                    />
                  );
                })
              )}

              {/* Center Finish Triangles */}
              <div className="pointer-events-none absolute left-[40%] top-[40%] w-[20%] h-[20%]">
                <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
                  <polygon points="0,0 100,0 50,50" fill="#facc15" />
                  <polygon points="100,0 100,100 50,50" fill="#38bdf8" />
                  <polygon points="0,100 100,100 50,50" fill="#ef4444" />
                  <polygon points="0,0 0,100 50,50" fill="#22c55e" />
                  <circle cx="50" cy="50" r="14" fill="#14161c" stroke="#fef08a" strokeWidth="2.5" />
                </svg>
                <Crown className="w-4 h-4 text-[#f2b824] absolute inset-0 m-auto" />
              </div>

              {/* Dynamic Animated Tokens */}
              {renderedTokens.map((t) => {
                const meta = LUDO_COLOR_META[t.color];
                return (
                  <button
                    key={`${t.color}_${t.tokenIdx}`}
                    type="button"
                    data-testid={`ludo-token-${t.color}-${t.tokenIdx}`}
                    disabled={!t.isLegal}
                    onClick={() => handleMoveToken(t.tokenIdx)}
                    aria-label={`${meta.name} token ${t.tokenIdx + 1}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-[5.5%] h-[5.5%] min-w-[18px] min-h-[18px] rounded-full border-2 flex items-center justify-center transition-all duration-200 z-20 ${
                      t.isLegal
                        ? 'scale-125 ring-2 ring-[#fef08a] anim-keno-gold cursor-pointer z-30'
                        : 'cursor-default'
                    }`}
                    style={{
                      left: `calc(${t.leftPct}% + ${t.offsetX}%)`,
                      top: `calc(${t.topPct}% + ${t.offsetY}%)`,
                      background: `radial-gradient(circle at 35% 30%, ${meta.light} 0%, ${meta.hex} 58%, ${meta.dark} 100%)`,
                      borderColor: t.isLegal ? '#ffffff' : '#0f1218',
                      boxShadow: t.isLegal
                        ? `0 0 16px #fef08a, 0 4px 10px rgba(0,0,0,0.8)`
                        : '0 3px 6px rgba(0,0,0,0.75)',
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white/90" />
                  </button>
                );
              })}

              {/* Capture / Finish / Win FX Banner */}
              {fxBanner && (
                <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-center z-40 px-4">
                  <div
                    className="px-5 py-2 rounded-xl bg-black/90 border-2 font-display text-2xl font-extrabold text-white tracking-wide anim-big-win text-center shadow-2xl"
                    style={{ borderColor: fxBanner.color }}
                  >
                    {fxBanner.text}
                  </div>
                </div>
              )}

              {/* Compact Mode & Multiplayer Room Overlay */}
              {(playMode === 'select' || (playMode === 'online' && gameState.phase === 'lobby')) && (
                <div className="absolute inset-0 z-40 bg-[#080b10]/94 flex items-center justify-center p-2.5 overflow-y-auto">
                  {playMode === 'select' ? (
                    <div className="w-full max-w-xs space-y-2 text-center my-auto">
                      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#f2b824] leading-none">
                        Ludo Arena
                      </h1>
                      <p className="text-[11px] text-slate-400 leading-tight">
                        Play live multiplayer rooms with friends or jump into instant matches.
                      </p>

                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          data-testid="ludo-mode-bots"
                          onClick={() => startLocalMatch('bots')}
                          className="h-14 rounded-xl border border-emerald-500/40 bg-emerald-500/12 hover:bg-emerald-500/20 flex flex-col items-center justify-center gap-0.5 text-emerald-200 font-bold text-xs cursor-pointer"
                        >
                          <Bot className="w-4 h-4" />
                          <span>vs Smart Bots</span>
                        </button>
                        <button
                          type="button"
                          data-testid="ludo-mode-passplay"
                          onClick={() => startLocalMatch('passplay')}
                          className="h-14 rounded-xl border border-sky-500/40 bg-sky-500/12 hover:bg-sky-500/20 flex flex-col items-center justify-center gap-0.5 text-sky-200 font-bold text-xs cursor-pointer"
                        >
                          <Users className="w-4 h-4" />
                          <span>Pass &amp; Play</span>
                        </button>
                      </div>

                      <div className="rounded-xl border border-[#f2b824]/35 bg-black/55 p-2.5 space-y-1.5 text-left">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#fef08a]">
                          <span className="flex items-center gap-1.5">
                            <Wifi className="w-3 h-3 text-emerald-400" />
                            Online Casino Room (Live WS)
                          </span>
                        </div>
                        <input
                          type="text"
                          value={playerName}
                          onChange={(e) => setPlayerName(e.target.value)}
                          placeholder="Your nickname"
                          className="w-full h-7 rounded-lg border border-white/15 bg-black/50 px-2.5 text-xs text-white focus:outline-none focus:border-[#f2b824]"
                        />
                        <div className="flex items-center gap-1.5">
                          <select
                            value={roomMaxPlayers}
                            onChange={(e) => setRoomMaxPlayers(Number(e.target.value) === 2 ? 2 : 4)}
                            className="h-7 rounded-lg border border-white/15 bg-[#12161e] px-2 text-[11px] text-white"
                          >
                            <option value={2}>2 Players</option>
                            <option value={4}>4 Players</option>
                          </select>
                          <select
                            value={roomStake}
                            onChange={(e) => setRoomStake(Number(e.target.value))}
                            className="h-7 rounded-lg border border-white/15 bg-[#12161e] px-2 text-[11px] text-white flex-1"
                          >
                            <option value={5}>Stake $5</option>
                            <option value={10}>Stake $10</option>
                            <option value={25}>Stake $25</option>
                            <option value={50}>Stake $50</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          data-testid="ludo-create-room"
                          onClick={handleCreateRoom}
                          className="w-full h-8 rounded-lg bg-[#f2b824] text-[#140e06] font-display text-base font-extrabold cursor-pointer"
                        >
                          CREATE LIVE ROOM
                        </button>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <input
                            type="text"
                            maxLength={4}
                            value={joinCode}
                            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                            placeholder="CODE"
                            className="flex-1 h-7 rounded-lg border border-white/15 bg-black/50 px-2.5 font-mono text-xs uppercase text-white focus:outline-none focus:border-[#38bdf8]"
                          />
                          <button
                            type="button"
                            data-testid="ludo-join-room"
                            onClick={handleJoinRoom}
                            className="h-7 px-3.5 rounded-lg bg-[#38bdf8] text-[#05141e] font-bold text-xs cursor-pointer"
                          >
                            Join
                          </button>
                        </div>
                        {onlineError && (
                          <div className="text-[10px] text-rose-400 font-semibold">{onlineError}</div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Online Room Waiting Lobby */
                    <div className="w-full max-w-xs rounded-2xl border border-[#38bdf8]/40 bg-[#10151e] p-3 space-y-2 text-center my-auto">
                      <div className="text-[10px] text-emerald-400 font-semibold uppercase tracking-widest">
                        Live Multiplayer Room ({wsStatus})
                      </div>
                      <div className="font-mono text-3xl font-extrabold tracking-[0.2em] text-[#fef08a] leading-none">
                        {roomCode}
                      </div>
                      <button
                        type="button"
                        onClick={copyRoomInvite}
                        className="mx-auto h-7 px-3 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-semibold text-sky-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedCode ? 'Invite Link Copied!' : 'Copy Invite Link'}</span>
                      </button>

                      <div className="space-y-1 text-left">
                        {gameState.players.map((p) => (
                          <div
                            key={p.color}
                            className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 flex items-center justify-between text-xs"
                          >
                            <span className="flex items-center gap-2 font-semibold text-white">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: LUDO_COLOR_META[p.color].hex }}
                              />
                              {p.name}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {p.isBot ? 'Bot' : p.connected ? 'Online' : 'Offline'}
                            </span>
                          </div>
                        ))}
                      </div>

                      {isHost ? (
                        <div className="flex gap-2">
                          {gameState.players.length < roomMaxPlayers && (
                            <button
                              type="button"
                              onClick={() => sendWs({ type: 'ADD_BOT' })}
                              className="flex-1 h-8 rounded-lg border border-white/20 bg-white/8 text-xs font-bold text-white cursor-pointer"
                            >
                              + Add Bot
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={gameState.players.length < 2}
                            onClick={() => sendWs({ type: 'START_GAME' })}
                            className="flex-1 h-8 rounded-lg bg-[#22c55e] text-[#05140b] font-display text-base font-extrabold disabled:opacity-40 cursor-pointer"
                          >
                            START
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">Waiting for host to start…</div>
                      )}
                      {onlineError && <div className="text-[10px] text-rose-400">{onlineError}</div>}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Direct Under-Board Roll Dice / Rematch Bar */}
            <div
              className="w-full rounded-xl border border-white/15 bg-[#0e131b]/95 p-2 flex items-center gap-2 shadow-xl"
              data-testid="ludo-action-bar"
            >
              <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/45 px-2.5 h-10 shrink-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activePlayer ? LUDO_COLOR_META[activePlayer.color].hex : '#38bdf8' }}
                />
                <div className="leading-tight">
                  <div className="text-[8px] text-slate-400 uppercase tracking-wider">Pot</div>
                  <div className="font-mono text-xs font-extrabold text-[#f2b824] tabular-nums">
                    ${gameState.pot.toFixed(0)}
                  </div>
                </div>
              </div>

              {gameState.phase === 'finished' ? (
                <button
                  type="button"
                  onClick={() => {
                    if (playMode === 'online') sendWs({ type: 'REMATCH' });
                    else startLocalMatch(playMode === 'passplay' ? 'passplay' : 'bots');
                  }}
                  className="flex-1 h-10 rounded-lg bg-[#f2b824] text-[#140e06] font-display text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>REMATCH</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="ludo-roll-button"
                  disabled={isRolling || gameState.phase !== 'rolling' || !isMyTurn}
                  onClick={handleRoll}
                  className="flex-1 h-10 rounded-lg font-display text-lg font-extrabold tracking-wide flex items-center justify-center gap-2 transition-transform active:scale-97 disabled:opacity-45 cursor-pointer shadow-lg"
                  style={{
                    backgroundColor: activePlayer ? LUDO_COLOR_META[activePlayer.color].hex : '#38bdf8',
                    color: activePlayer?.color === 'yellow' ? '#140e06' : '#061018',
                  }}
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span className="truncate">
                    {playMode === 'select'
                      ? 'CHOOSE MODE'
                      : gameState.phase === 'moving' && isMyTurn
                        ? 'TAP A GLOWING TOKEN'
                        : isMyTurn
                          ? 'ROLL DICE'
                          : `${activePlayer?.name ?? 'OPPONENT'}…`}
                  </span>
                </button>
              )}

              <div className="text-right leading-tight pr-1 shrink-0">
                <div className="text-[8px] text-slate-400 uppercase tracking-wider">Wallet</div>
                <div className="font-mono text-xs font-bold text-white tabular-nums">
                  ${balance.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Match Control Panel */}
          <aside className="w-full max-w-[340px] lg:w-[250px] shrink-0 rounded-2xl border border-white/12 bg-[#10141b]/95 p-3 flex flex-col gap-2.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-display text-xl font-extrabold text-[#38bdf8] leading-none">
                  Ludo Arena
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {playMode === 'online'
                    ? `Live Room ${roomCode ?? ''}`
                    : playMode === 'passplay'
                      ? 'Pass & Play'
                      : 'vs Smart Bots'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">ROOM POT</div>
                <div className="font-mono text-base font-extrabold text-[#f2b824] tabular-nums">
                  ${gameState.pot.toFixed(2)}
                </div>
              </div>
            </div>

            {/* Player Turn Cards */}
            <div className="space-y-1.5">
              {gameState.players.map((p, idx) => {
                const isTurn = idx === gameState.currentTurnIdx && gameState.phase !== 'finished';
                const homeCount = p.tokens.filter((t) => t === LUDO_FINISH_PROGRESS).length;
                const meta = LUDO_COLOR_META[p.color];
                return (
                  <div
                    key={p.color}
                    className={`rounded-xl border px-3 py-2 flex items-center justify-between text-xs transition-all ${
                      isTurn
                        ? 'border-[#fef08a] bg-white/10'
                        : 'border-white/8 bg-black/35 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded-full shrink-0 ${isTurn ? 'ring-2 ring-white' : ''}`}
                        style={{ backgroundColor: meta.hex }}
                      />
                      <span className="font-semibold text-white truncate">
                        {p.name}
                        {playMode === 'online' && yourColor === p.color ? ' (You)' : ''}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-300 shrink-0">
                      {homeCount}/4 Home
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Dice & Status */}
            <div className="rounded-xl border border-white/10 bg-black/45 p-3 flex flex-col items-center gap-2">
              <Dice3D
                value={gameState.diceValue ?? 6}
                rolling={isRolling}
                accent={activePlayer ? LUDO_COLOR_META[activePlayer.color].hex : '#f2b824'}
                size="lg"
              />
              <div className="text-center text-xs font-medium text-slate-200 leading-snug" data-testid="ludo-status">
                {gameState.lastMessage}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {showHistory && <HistoryModal history={history} onClose={() => setShowHistory(false)} />}
      {showFairness && (
        <UniversalFairnessModal
          defaultGameId="ludo-arena"
          onClose={() => setShowFairness(false)}
        />
      )}
    </div>
  );
};
