/**
 * Real-money mode: the studio only draws the games. HourDrop (hourdrop.online) decides every result, moves the
 * wallet and proves fairness. The cabinets and game types in this folder are copied from the HourDrop repo, so
 * update them together with it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { BET_STEPS, getSlotById } from './games/studio/catalog';
import { getKenoPayTable, type KenoDrawResult } from './games/studio/kenoEngine';
import type { StudioPlayResult, StudioRoundData } from './games/studio/replay';
import { slotAudio } from './lib/studioAudio';
import { PatternSlotCabinet } from './components/games/studio/PatternSlotCabinet';
import { KenoCabinet, type KenoPlayConfig } from './components/games/studio/KenoCabinet';
import { HOURDROP_URL, clearToken, hourdrop } from './api';
import './hd.css';
import GameTile from '../GameTile';
import WalletPicker, { type SideWallet, type WalletId } from './WalletPicker';
import { startScene } from '../startScene';
import GuideCabinet from '../slots/GuideCabinet';
import { GUIDE_META, isGuideSlot, type GuideSlotId } from '../slots';

const SLOTS = ['iron-megaways', 'solar-hive', 'vault-breaker', 'forge-reactor', 'neon-drum'] as const;

interface Session {
  username: string;
  balance: number;
  wallet?: WalletId;
  main?: { balance: number };
  rain?: SideWallet;
  bonus?: SideWallet;
  fairness: { serverSeedHash: string; clientSeed: string; nonce: number };
  /** Studio slots HourDrop plays through the studio's live engine. Older HourDrop builds leave it out. */
  liveGames?: string[];
}

interface Played extends Session {
  payout: number;
  multiplier: number;
  data: any;
}

export default function HourDropApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [game, setGame] = useState<string | null>(null);
  const [bet, setBet] = useState(1);
  const [turbo, setTurbo] = useState(false);
  const [muted, setMuted] = useState(() => slotAudio.isMuted());
  const [held, setHeld] = useState(0);
  const pending = useRef<Played | null>(null);
  // Guide slots keep their own running balance while open; HourDrop's latest snapshot is applied on leaving
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const latest = useRef<Played | null>(null);
  slotAudio.setMuted(muted);
  const scene = useRef<HTMLCanvasElement>(null);
  const atHome = Boolean(session) && !error && !game;
  useEffect(() => (atHome && scene.current ? startScene(scene.current) : undefined), [atHome]);

  useEffect(() => {
    hourdrop<Session>('/api/studio/session')
      .then(setSession)
      .catch((e) => setError(e.message));
  }, []);

  const play = useCallback(
    async (gameId: string, params: unknown) => {
      const res = await hourdrop<Played>('/api/studio/play', { gameId, betAmount: bet, params });
      pending.current = res;
      setHeld(bet);
      return res;
    },
    [bet]
  );

  const onSlotPlay = useCallback(async (): Promise<StudioPlayResult> => {
    const res = await play(game!, { bet });
    const replay = res.data?.replay as StudioRoundData | undefined;
    if (!replay?.spins?.length) throw new Error('Round data missing. Check your balance on HourDrop.');
    return { round: replay, payout: res.payout, bet };
  }, [play, game, bet]);

  const onKenoPlay = useCallback(
    async (cfg: KenoPlayConfig): Promise<KenoDrawResult> => {
      const res = await play('golden-keno', cfg);
      return {
        ...res.data,
        bet,
        multiplier: res.multiplier,
        payout: res.payout,
        table: getKenoPayTable(cfg.boardSize, cfg.picks.length, cfg.mode),
      };
    },
    [play, bet]
  );

  const remotePlay = useCallback(async (gameId: GuideSlotId, amount: number) => {
    const res = await hourdrop<Played>('/api/studio/play', { gameId, betAmount: amount, params: {} });
    latest.current = res;
    return { outcome: res.data?.round, win: res.payout, balance: res.balance };
  }, []);

  // The shown balance changes only after the animation, so it does not give the result away
  const onRoundDone = useCallback(() => {
    if (pending.current) setSession(pending.current);
    pending.current = null;
    setHeld(0);
  }, []);

  if (error || !session) {
    return (
      <div className="min-h-screen bg-[#07090e] text-slate-100 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p>{error || 'Connecting to HourDrop…'}</p>
        {error && (
          <a href="/?connect=1" onClick={clearToken} className="rounded-xl bg-[#f2b824] px-5 py-3 font-bold text-black">
            Reconnect with HourDrop
          </a>
        )}
      </div>
    );
  }

  const shared = {
    balance: Math.max(0, session.balance - held),
    bet,
    muted,
    turbo,
    walletLabel: session.wallet ?? 'main',
    onWalletToggle: () => undefined,
    onBackToLobby: () => {
      onRoundDone();
      setGame(null);
    },
    onBetChange: (b: number) => setBet(Math.min(BET_STEPS[BET_STEPS.length - 1], Math.max(BET_STEPS[0], b))),
    onToggleMute: () => setMuted((m) => !m),
    onToggleTurbo: () => setTurbo((t) => !t),
    onRoundDone,
  };

  if (game && isGuideSlot(game)) {
    const leave = () => {
      if (latest.current) setSession(latest.current);
      latest.current = null;
      setLiveBalance(null);
      setGame(null);
    };
    return (
      <GuideCabinet
        key={game}
        slotId={game}
        provider={false}
        remotePlay={remotePlay}
        balance={liveBalance ?? session.balance}
        bet={bet}
        muted={muted}
        turbo={turbo}
        onBackToLobby={leave}
        onBalanceChange={(d) => setLiveBalance((b) => Math.round(((b ?? session.balance) + d) * 100) / 100)}
        onBetChange={shared.onBetChange}
        onToggleMute={shared.onToggleMute}
        onToggleTurbo={shared.onToggleTurbo}
        onRecordSpin={() => undefined}
      />
    );
  }
  if (game === 'golden-keno') return <KenoCabinet {...shared} onPlay={onKenoPlay} />;
  if (game) return <PatternSlotCabinet key={game} {...shared} slot={getSlotById(game)!} onPlay={onSlotPlay} />;

  return (
    <div className="relative min-h-screen bg-[#07090e] text-slate-100">
      <canvas ref={scene} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" />
      <div className="rise-in relative z-10 mx-auto max-w-lg space-y-4 p-4">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold">HourDrop Studio</h1>
            <p className="text-sm text-slate-400">{session.username}</p>
          </div>
          <WalletPicker
            selected={session.wallet ?? 'main'}
            main={session.main?.balance ?? session.balance}
            rain={session.rain}
            bonus={session.bonus}
            onSelect={async (wallet) => setSession(await hourdrop<Session>('/api/studio/wallet', { wallet }))}
          />
        </header>
        <div className="grid grid-cols-3 gap-2">
          {SLOTS.map((id) => (
            <GameTile key={id} id={id} title={getSlotById(id)!.title} onClick={() => setGame(id)} />
          ))}
          <GameTile id="golden-keno" title="Golden Keno" onClick={() => setGame('golden-keno')} />
          {(session.liveGames ?? []).filter(isGuideSlot).map((id) => (
            <GameTile key={id} id={id} title={GUIDE_META[id].title} onClick={() => setGame(id)} />
          ))}
        </div>
        <p className="break-all text-xs text-slate-500">
          Provably fair · seed hash {session.fairness.serverSeedHash} · next nonce {session.fairness.nonce}
        </p>
        <a href={HOURDROP_URL} className="text-sm text-[#f2b824] underline">
          Deposit, withdraw and verify on HourDrop
        </a>
      </div>
    </div>
  );
}
