import { useCallback, useEffect, useState } from 'react';
import { getSlotById, SLOT_MAP } from './games/catalog';
import { GameId, PatternSlotId, SpinHistoryEntry } from './games/types';
import { slotAudio } from './lib/audio';
import {
  emitHourDropEvent,
  getInitialQueryParams,
  loadPersistedState,
  savePersistedState,
} from './lib/hourdropBridge';
import { IntroVideoSplash } from './components/IntroVideoSplash';
import { KenoCabinet } from './components/KenoCabinet';
import { LobbyView } from './components/LobbyView';
import { LudoCabinet } from './components/LudoCabinet';
import { PatternSlotCabinet } from './components/PatternSlotCabinet';
import { PokerCabinet } from './components/PokerCabinet';
import { SnakesCabinet } from './components/SnakesCabinet';
import { AdminPanel } from './components/AdminPanel';
import GuideCabinet from './slots/GuideCabinet';
import { GUIDE_META, isGuideSlot } from './slots';

import {
  ensureCasinoSession,
  fetchWalletSnapshot,
  setProviderDisconnectHandler,
} from './lib/casinoApiClient';

type AppScreen = 'intro' | 'lobby' | 'game';

export default function App() {
  const initialQuery = getInitialQueryParams();
  const [persisted, setPersisted] = useState(() => loadPersistedState());
  const [screen, setScreen] = useState<AppScreen>(() => {
    if (initialQuery.autostart) {
      return initialQuery.game ? 'game' : 'lobby';
    }
    return 'intro';
  });
  const [activeGameId, setActiveGameId] = useState<GameId | null>(initialQuery.game);
  const [pendingGameId, setPendingGameId] = useState<GameId | null>(initialQuery.game);
  const [showAdmin, setShowAdmin] = useState<boolean>(
    () => new URLSearchParams(window.location.search).get('admin') === '1'
  );
  const [sessionMode, setSessionMode] = useState<'demo' | 'provider'>('demo');
  const [operatorName, setOperatorName] = useState<string | null>(null);
  const [disconnectMessage, setDisconnectMessage] = useState<string | null>(null);

  useEffect(() => {
    slotAudio.setMuted(persisted.muted);
    savePersistedState(persisted);
  }, [persisted]);

  useEffect(() => {
    setProviderDisconnectHandler((msg) => {
      setDisconnectMessage(msg);
    });
    const hasHostToken = new URLSearchParams(window.location.search).has('token');
    ensureCasinoSession()
      .then((session) => {
        if (!session) return;
        const isProvider = session.sessionMode === 'provider' || Boolean(session.strictHostOnly);
        setSessionMode(isProvider ? 'provider' : 'demo');
        setOperatorName(session.operatorName ?? null);
        if (hasHostToken || isProvider) {
          setPersisted((prev) => ({
            ...prev,
            balance: Math.round(session.balance * 100) / 100,
          }));
        }
      })
      .catch(() => undefined);

    emitHourDropEvent('HOURDROP_READY', {
      balance: persisted.balance,
      activeSlot: activeGameId,
    });
    return () => {
      setProviderDisconnectHandler(null);
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    setPersisted((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const handleToggleTurbo = useCallback(() => {
    setPersisted((prev) => ({ ...prev, turbo: !prev.turbo }));
  }, []);

  const handleBetChange = useCallback((nextBet: number) => {
    setPersisted((prev) => ({ ...prev, selectedBet: nextBet }));
  }, []);

  const handleBalanceChange = useCallback((delta: number) => {
    setPersisted((prev) => {
      const balance = Math.max(0, Math.round((prev.balance + delta) * 100) / 100);
      emitHourDropEvent('HOURDROP_BALANCE_UPDATE', { balance, delta });
      return { ...prev, balance };
    });
  }, []);

  const handleRecordSpin = useCallback((entry: Omit<SpinHistoryEntry, 'id' | 'timestamp'>) => {
    const full: SpinHistoryEntry = {
      ...entry,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
    };
    setPersisted((prev) => ({
      ...prev,
      history: [full, ...prev.history].slice(0, 30),
      spinsPlayed: prev.spinsPlayed + 1,
      totalWon: Math.round((prev.totalWon + entry.win) * 100) / 100,
      biggestWin: Math.max(prev.biggestWin, entry.win),
    }));
    emitHourDropEvent('HOURDROP_SPIN_RESULT', { ...full });
  }, []);

  const handleRefillBalance = useCallback(() => {
    if (sessionMode === 'provider') return;
    slotAudio.playClick();
    setPersisted((prev) => ({ ...prev, balance: 1000 }));
    emitHourDropEvent('HOURDROP_BALANCE_UPDATE', { balance: 1000, delta: 1000 });
  }, [sessionMode]);

  // Launching or switching any game ALWAYS plays the HourDrop Studio intro video first!
  const handleLaunchGame = useCallback((gameId: GameId) => {
    slotAudio.playClick();
    setPendingGameId(gameId);
    setScreen('intro');
    emitHourDropEvent('HOURDROP_GAME_SELECTED', { slotId: gameId });
  }, []);

  const handleIntroComplete = useCallback(() => {
    if (pendingGameId) {
      setActiveGameId(pendingGameId);
      setScreen('game');
    } else {
      setScreen('lobby');
    }
  }, [pendingGameId]);

  const handleBackToLobby = useCallback(() => {
    slotAudio.playClick();
    setScreen('lobby');
  }, []);

  const handleReplayIntro = useCallback(() => {
    setPendingGameId(null);
    setScreen('intro');
  }, []);

  const isSpecialGame = (id: GameId | null) =>
    id === 'golden-keno' ||
    id === 'snakes-ladders' ||
    id === 'ludo-arena' ||
    id === 'poker-arena';

  const activeSlot =
    activeGameId && !isSpecialGame(activeGameId) && !isGuideSlot(activeGameId) ? SLOT_MAP[activeGameId as PatternSlotId] : null;
  const pendingSlot =
    pendingGameId && !isSpecialGame(pendingGameId) && !isGuideSlot(pendingGameId)
      ? getSlotById(pendingGameId as PatternSlotId)
      : null;

  if (showAdmin) {
    return <AdminPanel onClose={() => setShowAdmin(false)} />;
  }

  if (disconnectMessage) {
    return (
      <div className="fixed inset-0 z-50 bg-[#07090e] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-[#10141f] p-6 space-y-4 text-center shadow-2xl">
          <h2 className="font-display text-2xl font-extrabold text-white">
            Mother Casino Disconnected
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">{disconnectMessage}</p>
          <p className="text-xs text-slate-400">
            Real-money play stays paused and never switches to demo balance while a mother casino session is active.
          </p>
          <button
            type="button"
            onClick={async () => {
              const w = await fetchWalletSnapshot();
              if (w) {
                setDisconnectMessage(null);
                setPersisted((prev) => ({ ...prev, balance: Math.round(w.balance * 100) / 100 }));
              }
            }}
            className="w-full h-11 rounded-xl bg-[#f2b824] hover:bg-[#fbbf24] text-black font-display text-base font-extrabold cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'intro') {
    const label =
      pendingGameId === 'golden-keno'
        ? 'Golden Keno'
        : pendingGameId === 'snakes-ladders'
          ? 'Snakes & Ladders'
          : pendingGameId === 'ludo-arena'
            ? 'Ludo Arena'
            : pendingGameId === 'poker-arena'
              ? 'Phenom Poker Room'
              : isGuideSlot(pendingGameId)
                ? GUIDE_META[pendingGameId].title
                : pendingSlot?.title ?? 'HourDrop Studio';
    const accent =
      pendingGameId === 'snakes-ladders'
        ? '#22c55e'
        : pendingGameId === 'ludo-arena'
          ? '#38bdf8'
          : pendingGameId === 'poker-arena'
            ? '#10b981'
            : isGuideSlot(pendingGameId)
              ? GUIDE_META[pendingGameId].accent
              : pendingSlot?.accent ?? '#f2b824';
    return (
      <IntroVideoSplash
        targetLabel={label}
        accentColor={accent}
        muted={persisted.muted}
        onToggleMute={handleToggleMute}
        onComplete={handleIntroComplete}
      />
    );
  }

  if (screen === 'game' && activeGameId === 'golden-keno') {
    return (
      <KenoCabinet
        balance={persisted.balance}
        bet={persisted.selectedBet}
        muted={persisted.muted}
        turbo={persisted.turbo}
        history={persisted.history}
        onBackToLobby={handleBackToLobby}
        onSwitchGame={handleLaunchGame}
        onBalanceChange={handleBalanceChange}
        onBetChange={handleBetChange}
        onToggleMute={handleToggleMute}
        onToggleTurbo={handleToggleTurbo}
        onRecordSpin={handleRecordSpin}
      />
    );
  }

  if (screen === 'game' && activeGameId === 'snakes-ladders') {
    return (
      <SnakesCabinet
        balance={persisted.balance}
        bet={persisted.selectedBet}
        muted={persisted.muted}
        turbo={persisted.turbo}
        history={persisted.history}
        onBackToLobby={handleBackToLobby}
        onSwitchGame={handleLaunchGame}
        onBalanceChange={handleBalanceChange}
        onBetChange={handleBetChange}
        onToggleMute={handleToggleMute}
        onToggleTurbo={handleToggleTurbo}
        onRecordSpin={handleRecordSpin}
      />
    );
  }

  if (screen === 'game' && activeGameId === 'ludo-arena') {
    return (
      <LudoCabinet
        balance={persisted.balance}
        bet={persisted.selectedBet}
        muted={persisted.muted}
        history={persisted.history}
        onBackToLobby={handleBackToLobby}
        onSwitchGame={handleLaunchGame}
        onBalanceChange={handleBalanceChange}
        onToggleMute={handleToggleMute}
        onRecordSpin={handleRecordSpin}
      />
    );
  }

  if (screen === 'game' && activeGameId === 'poker-arena') {
    return (
      <PokerCabinet
        balance={persisted.balance}
        muted={persisted.muted}
        onBackToLobby={handleBackToLobby}
        onBalanceChange={handleBalanceChange}
        onToggleMute={handleToggleMute}
        onOpenAdmin={() => setShowAdmin(true)}
      />
    );
  }

  if (screen === 'game' && isGuideSlot(activeGameId)) {
    return (
      <GuideCabinet
        key={activeGameId}
        slotId={activeGameId}
        provider={sessionMode === 'provider'}
        balance={persisted.balance}
        bet={persisted.selectedBet}
        muted={persisted.muted}
        turbo={persisted.turbo}
        onBackToLobby={handleBackToLobby}
        onBalanceChange={handleBalanceChange}
        onBetChange={handleBetChange}
        onToggleMute={handleToggleMute}
        onToggleTurbo={handleToggleTurbo}
        onRecordSpin={handleRecordSpin}
      />
    );
  }

  if (screen === 'game' && activeSlot) {
    return (
      <PatternSlotCabinet
        key={activeSlot.id}
        slot={activeSlot}
        balance={persisted.balance}
        bet={persisted.selectedBet}
        muted={persisted.muted}
        turbo={persisted.turbo}
        history={persisted.history}
        onBackToLobby={handleBackToLobby}
        onSwitchSlot={handleLaunchGame}
        onBalanceChange={handleBalanceChange}
        onBetChange={handleBetChange}
        onToggleMute={handleToggleMute}
        onToggleTurbo={handleToggleTurbo}
        onRecordSpin={handleRecordSpin}
      />
    );
  }

  return (
    <LobbyView
      balance={persisted.balance}
      biggestWin={persisted.biggestWin}
      spinsPlayed={persisted.spinsPlayed}
      history={persisted.history}
      sessionMode={sessionMode}
      operatorName={operatorName}
      onSelectSlot={handleLaunchGame}
      onReplayIntro={handleReplayIntro}
      onRefillBalance={handleRefillBalance}
      onOpenAdmin={() => setShowAdmin(true)}
    />
  );
}
