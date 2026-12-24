import { useState } from 'react';

export type WalletId = 'main' | 'rain' | 'bonus';
export interface SideWallet {
  balance: number;
  wagerLeft: number;
}

interface Props {
  selected: WalletId;
  main: number;
  rain?: SideWallet;
  bonus?: SideWallet;
  onSelect: (wallet: WalletId) => Promise<void>;
}

const NAMES: Record<WalletId, string> = { main: 'Main wallet', rain: 'Rain wallet', bonus: 'Bonus wallet' };

/** All three HourDrop wallets. Bets come from the selected one. */
export default function WalletPicker({ selected, main, rain, bonus, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const wallets = [
    { id: 'main' as const, balance: main, wagerLeft: 0 },
    { id: 'rain' as const, balance: rain?.balance ?? 0, wagerLeft: rain?.wagerLeft ?? 0 },
    { id: 'bonus' as const, balance: bonus?.balance ?? 0, wagerLeft: bonus?.wagerLeft ?? 0 },
  ];
  const current = wallets.find((w) => w.id === selected)!;

  const choose = async (wallet: WalletId) => {
    setBusy(true);
    setError('');
    try {
      await onSelect(wallet);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch wallets.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="rounded-xl border border-[#f2b824]/60 bg-[#f2b824]/15 px-3 py-2 text-left cursor-pointer"
      >
        <span className="block text-[10px] text-slate-400">{NAMES[selected]} ▾</span>
        <span className="font-mono text-sm font-bold text-[#f2b824]">{current.balance.toFixed(2)} USDT</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[50] flex items-center justify-center bg-black/70 p-5" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Wallets" onClick={(e) => e.stopPropagation()} className="pop-in w-full max-w-sm space-y-2 rounded-2xl border border-white/15 bg-[#12141c] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold">Play from</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close wallets" className="px-2 text-xl cursor-pointer">×</button>
            </div>
            {wallets.map((w) => (
              <button
                key={w.id}
                type="button"
                disabled={busy}
                aria-pressed={w.id === selected}
                onClick={() => void choose(w.id)}
                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left cursor-pointer disabled:opacity-60 ${
                  w.id === selected ? 'border-[#f2b824] bg-[#f2b824]/10' : 'border-white/10'
                }`}
              >
                <span className="font-bold">
                  {w.id === selected ? '✓ ' : ''}
                  {NAMES[w.id]}
                  {w.wagerLeft > 0 && <span className="block text-xs font-normal text-slate-400">${w.wagerLeft.toFixed(2)} left to wager</span>}
                </span>
                <span className="font-mono text-[#f2b824]">{w.balance.toFixed(2)} USDT</span>
              </button>
            ))}
            {error && <p className="text-sm text-rose-400">{error}</p>}
          </div>
        </div>
      )}
    </>
  );
}
