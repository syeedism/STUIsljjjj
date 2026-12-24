import { useState } from 'react';

// The studio can only play from the main wallet. The others are listed so players know where they stand.
const OTHERS = ['Bonus wallet', 'Rain wallet'];

export default function WalletPicker({ balance }: { balance: number }) {
  const [open, setOpen] = useState(false);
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
            <button type="button" onClick={() => setOpen(false)} aria-pressed="true" className="flex w-full items-center justify-between rounded-xl border border-[#f2b824] bg-[#f2b824]/10 p-3 cursor-pointer">
              <span className="font-bold">✓ Main wallet</span>
              <span className="font-mono text-[#f2b824]">{balance.toFixed(2)} USDT</span>
            </button>
            {OTHERS.map((name) => (
              <div key={name} aria-disabled="true" className="flex items-center justify-between rounded-xl border border-white/10 p-3 text-slate-500">
                <span>{name}</span>
                <span className="text-xs">Not available in studio yet</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
