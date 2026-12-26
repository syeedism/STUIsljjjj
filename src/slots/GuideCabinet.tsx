import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Info, Volume2, VolumeX, Zap } from 'lucide-react';
import { BET_STEPS } from '../games/catalog';
import type { SpinHistoryEntry } from '../games/types';
import { placeServerBet } from '../lib/casinoApiClient';
import { slotAudio } from '../lib/audio';
import { GUIDE_MATH, GUIDE_META, type GuideSlotId } from './index';
import SporeBoard from './spore-canopy/Board';
import AbyssalBoard from './abyssal-vault/Board';
import DuskwindBoard from './duskwind-lanterns/Board';
import ReeflineBoard from './reefline-rush/Board';
import FrostveinBoard from './frostvein-ways/Board';
import BrassbellBoard from './brassbell-vault/Board';
import EmberforgeBoard from './emberforge-coins/Board';
import StarfallBoard from './starfall-spire/Board';

const BOARDS = { 'spore-canopy': SporeBoard, 'abyssal-vault': AbyssalBoard, 'duskwind-lanterns': DuskwindBoard,
  'reefline-rush': ReeflineBoard,
  'frostvein-ways': FrostveinBoard,
  'brassbell-vault': BrassbellBoard,
  'emberforge-coins': EmberforgeBoard,
  'starfall-spire': StarfallBoard,
};

interface Props {
  slotId: GuideSlotId;
  /** In a casino session the server decides the spin and moves the money */
  provider: boolean;
  balance: number;
  bet: number;
  muted: boolean;
  turbo: boolean;
  onBackToLobby: () => void;
  onBalanceChange: (delta: number) => void;
  onBetChange: (bet: number) => void;
  onToggleMute: () => void;
  onToggleTurbo: () => void;
  onRecordSpin: (entry: Omit<SpinHistoryEntry, 'id' | 'timestamp'>) => void;
  /** HourDrop wallet mode: hourdrop.online decides the spin and moves the money. Wins over `provider`. */
  remotePlay?: (slotId: GuideSlotId, bet: number) => Promise<{ outcome: any; win: number; balance: number }>;
}

/** Uniform number in [0, 1) from the browser's secure generator, for demo play */
const demoRng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000;
const money = (n: number) => `$${n.toFixed(2)}`;
const cents = (n: number) => Math.round(n * 100) / 100;

export default function GuideCabinet(props: Props) {
  const { slotId, provider, balance, bet, muted, turbo } = props;
  const meta = GUIDE_META[slotId];
  // Boards that play their own sound take the mute setting; the others ignore it
  const Board = BOARDS[slotId] as typeof DuskwindBoard;
  const [result, setResult] = useState<any>(null);
  const [spinning, setSpinning] = useState(false);
  const [win, setWin] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [rules, setRules] = useState(false);
  const busy = useRef(false);
  // A win waiting for its animation. Paid on screen when it ends, or when the player leaves first.
  const pending = useRef<(() => void) | null>(null);

  const settle = () => {
    pending.current?.();
    pending.current = null;
  };
  useEffect(() => () => settle(), []);

  const spin = async () => {
    if (busy.current || bet > balance) return;
    busy.current = true;
    setSpinning(true);
    setWin(null);
    setError('');
    slotAudio.playClick();
    try {
      let next: any;
      let paid: number;
      if (props.remotePlay || provider) {
        const res = props.remotePlay
          ? await props.remotePlay(slotId, bet)
          : await placeServerBet({ gameId: slotId, amount: bet });
        if (!res.outcome?.steps) throw new Error('Round data missing. Check your balance on HourDrop.');
        next = res.outcome;
        paid = res.win;
        props.onBalanceChange(cents(res.balance - paid - balance));
      } else {
        next = GUIDE_MATH[slotId](demoRng);
        paid = cents(next.totalMultiple * bet);
        props.onBalanceChange(-bet);
      }
      pending.current = () => {
        if (paid > 0) props.onBalanceChange(paid);
        props.onRecordSpin({ slotId, slotTitle: meta.title, bet, win: paid, multiplier: next.totalMultiple, isBonus: false });
        setWin(paid);
      };
      setResult(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Spin failed.');
      busy.current = false;
      setSpinning(false);
    }
  };

  const done = () => {
    settle();
    busy.current = false;
    setSpinning(false);
  };

  const stepBet = (dir: number) => {
    const i = BET_STEPS.indexOf(bet);
    const from = i < 0 ? 0 : i;
    props.onBetChange(BET_STEPS[Math.min(BET_STEPS.length - 1, Math.max(0, from + dir))]);
  };

  const iconBtn = 'h-10 w-10 flex items-center justify-center rounded-lg border border-white/15 bg-black/30 cursor-pointer';

  return (
    <div className="min-h-screen flex flex-col text-slate-100" style={{ background: `linear-gradient(180deg, ${meta.theme.bgSecondary}, ${meta.theme.bgPrimary})` }}>
      <header className="flex items-center gap-2 p-3">
        <button type="button" aria-label="Back to lobby" className={iconBtn} disabled={spinning} onClick={props.onBackToLobby}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="font-display text-xl font-extrabold truncate" style={{ color: meta.accent }}>{meta.title}</h1>
          <p className="text-[11px] text-slate-400 truncate">{meta.gridLabel} · RTP {meta.rtp} · Max {meta.maxWin.toLocaleString()}×</p>
        </div>
        <button type="button" aria-label="Rules and pay table" className={iconBtn} onClick={() => setRules(true)}>
          <Info className="w-5 h-5" />
        </button>
        <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} className={iconBtn} onClick={props.onToggleMute}>
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </header>

      <main className="flex-1 w-full max-w-[900px] mx-auto px-2">
        <Board result={result} turbo={turbo} muted={muted} onDone={done} />
      </main>

      <footer className="sticky bottom-0 border-t border-white/10 bg-black/70 p-3">
        <div className="max-w-[900px] mx-auto space-y-2">
          {error && <p className="text-center text-sm text-rose-300">{error}</p>}
          <div className="flex justify-between text-sm">
            <span>Balance <b className="font-mono">{money(balance)}</b></span>
            <span aria-live="polite">Win <b className="font-mono" style={{ color: meta.accent }}>{win === null ? '—' : money(win)}</b></span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Lower bet" className={iconBtn} disabled={spinning} onClick={() => stepBet(-1)}>−</button>
            <span className="w-16 text-center font-mono text-sm">{money(bet)}</span>
            <button type="button" aria-label="Raise bet" className={iconBtn} disabled={spinning} onClick={() => stepBet(1)}>+</button>
            <button
              type="button"
              data-testid="guide-spin"
              onClick={spin}
              disabled={spinning || bet > balance}
              className="flex-1 h-12 rounded-xl font-display text-xl font-extrabold disabled:opacity-50 cursor-pointer"
              style={{ background: meta.accent, color: meta.theme.accentText }}
            >
              {spinning ? 'Spinning…' : bet > balance ? 'Low balance' : 'SPIN'}
            </button>
            <button type="button" aria-label="Turbo" aria-pressed={turbo} className={iconBtn} style={turbo ? { color: meta.accent, borderColor: meta.accent } : undefined} onClick={props.onToggleTurbo}>
              <Zap className="w-5 h-5" />
            </button>
          </div>
        </div>
      </footer>

      {rules && (
        <div role="dialog" aria-label="Rules" className="fixed inset-0 z-50 bg-black/80 overflow-y-auto p-4" onClick={() => setRules(false)}>
          <div className="mx-auto max-w-md rounded-2xl border border-white/15 bg-[#10141f] p-4 space-y-3">
            <p className="text-sm">{meta.mechanicSummary}</p>
            {meta.features.map((f) => (
              <p key={f.title} className="text-sm"><b style={{ color: meta.accent }}>{f.title}.</b> {f.detail}</p>
            ))}
            <table className="w-full text-xs">
              <thead><tr className="text-slate-400 text-left"><th>Symbol</th><th className="text-right">{'payHeader' in meta ? meta.payHeader : 'Pays (× bet, by cluster size)'}</th></tr></thead>
              <tbody>
                {meta.symbols.filter((s) => s.pays.length).map((s) => (
                  <tr key={s.id}><td style={{ color: s.color }}>{s.label}</td><td className="text-right font-mono">{s.pays.join(' / ')}</td></tr>
                ))}
              </tbody>
            </table>
            <button type="button" className="w-full h-10 rounded-lg bg-white/10 cursor-pointer">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
