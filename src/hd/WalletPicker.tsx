import { useState } from 'react';

export interface SideWallet {
  balance: number;
  wagerLeft: number;
}

/** All three HourDrop wallets. Only the main wallet can be played in the studio. */
export default function WalletPicker({ balance, rain, bonus }: { balance: number; rain?: SideWallet; bonus?: SideWallet }) {
  const [open, setOpen] = useState(false);
  const others = [
    { name: 'Rain wallet', wallet: rain },
    { name: 'Bonus wallet', wallet: bonus },
  ];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="rounded-xl border border-[#f2b824]/60 bg-[#f2b824]/15 px-3 py-2 text-left cursor-pointer"
      >
        <span className="block text-[10px] text-slate-400">Main wallet ▾</span>
        <span className="font-mono text-sm font-bold text-[#f2b824]">{balance.toFixed(2)} USDT</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[50] flex items-center justify-center bg-black/70 p-5" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Wallets" onClick={(e) => e.stopPropagation()} className="pop-in w-full max-w-sm space-y-2 rounded-2xl border border-white/15 bg-[#12141c] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold">Wallets</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close wallets" className="px-2 text-xl cursor-pointer">×</button>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#f2b824] bg-[#f2b824]/10 p-3">
              <span className="font-bold">✓ Main wallet<span className="block text-xs font-normal text-slate-400">Used for studio games</span></span>
              <span className="font-mono text-[#f2b824]">{balance.toFixed(2)} USDT</span>
            </div>
            {others.map(({ name, wallet }) => (
              <div key={name} className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                <span className="font-bold">
                  {name}
                  <span className="block text-xs font-normal text-slate-500">
                    {wallet && wallet.wagerLeft > 0 ? `$${wallet.wagerLeft.toFixed(2)} left to wager` : 'View only here'}
                  </span>
                </span>
                <span className="font-mono text-slate-200">{wallet ? `${wallet.balance.toFixed(2)} USDT` : '—'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
