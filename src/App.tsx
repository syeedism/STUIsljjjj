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
import { SnakesCabinet } from './components/SnakesCabinet';

import { ensureCasinoSession } from './lib/casinoApiClient';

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

  useEffect(() => {
    slotAudio.setMuted(persisted.muted);
    savePersistedState(persisted);
  }, [persisted]);

  useEffect(() => {
    const hasHostToken = new URLSearchParams(window.location.search).has('token');
    ensureCasinoSession().then((session) => {
      if (session && hasHostToken) {
        setPersisted((prev) => ({
          ...prev,
          balance: Math.round(session.balance * 100) / 100,
        }));
      }
    }).catch(() => undefined);

    emitHourDropEvent('HOURDROP_READY', {
      balance: persisted.balance,
      activeSlot: activeGameId,
    });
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
    slotAudio.playClick();
    setPersisted((prev) => ({ ...prev, balance: 1000 }));
    emitHourDropEvent('HOURDROP_BALANCE_UPDATE', { balance: 1000, delta: 1000 });
  }, []);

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
    id === 'golden-keno' || id === 'snakes-ladders' || id === 'ludo-arena';

  const activeSlot =
    activeGameId && !isSpecialGame(activeGameId) ? SLOT_MAP[activeGameId as PatternSlotId] : null;
  const pendingSlot =
    pendingGameId && !isSpecialGame(pendingGameId)
      ? getSlotById(pendingGameId as PatternSlotId)
      : null;

  if (screen === 'intro') {
    const label =
      pendingGameId === 'golden-keno'
        ? 'Golden Keno'
        : pendingGameId === 'snakes-ladders'
          ? 'Snakes & Ladders'
          : pendingGameId === 'ludo-arena'
            ? 'Ludo Arena'
            : pendingSlot?.title ?? 'HourDrop Studio';
    const accent =
      pendingGameId === 'snakes-ladders'
        ? '#22c55e'
        : pendingGameId === 'ludo-arena'
          ? '#38bdf8'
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
      onSelectSlot={handleLaunchGame}
      onReplayIntro={handleReplayIntro}
      onRefillBalance={handleRefillBalance}
    />
  );
}
