import { useState } from 'react';
import { connectUrl } from './hd/api';

/** The start page's three choices, reachable while playing the demo */
export default function DemoSidebar({ onStartPage, onRequestAccess }: { onStartPage: () => void; onRequestAccess: () => void }) {
  const [open, setOpen] = useState(false);
  const item = 'block w-full rounded-xl border p-3 text-left text-sm font-bold cursor-pointer';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-label="Open studio menu"
        className="fixed left-0 top-1/2 z-[60] -translate-y-1/2 rounded-r-lg bg-[#f2b824] px-1.5 py-3 text-xs font-bold text-black shadow-lg cursor-pointer [writing-mode:vertical-rl]"
      >
        ☰ Menu
      </button>
      {open && (
        <div className="fixed inset-0 z-[70] bg-black/60" onClick={() => setOpen(false)}>
          <nav
            aria-label="Studio menu"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-64 max-w-[80vw] flex-col gap-3 border-r border-white/10 bg-[#0d111b] p-4 text-slate-100"
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold">HourDrop Studio</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="px-2 text-xl cursor-pointer">×</button>
            </div>
            <button type="button" onClick={() => setOpen(false)} className={`${item} border-[#f2b824]/60 bg-white/5`}>
              Play Demo
              <span className="block text-xs font-normal text-slate-400">You are playing it now</span>
            </button>
            <a href={connectUrl} className={`${item} border-[#f2b824] bg-[#f2b824] text-black`}>
              Connect HourDrop
              <span className="block text-xs font-normal">Play with your HourDrop wallet</span>
            </a>
            <button type="button" onClick={onRequestAccess} className={`${item} border-white/15 bg-white/5`}>
              Request API access
              <span className="block text-xs font-normal text-slate-400">For casino owners</span>
            </button>
            <button type="button" onClick={onStartPage} className="mt-auto text-xs text-slate-400 underline cursor-pointer">
              Back to start page
            </button>
          </nav>
        </div>
      )}
    </>
  );
}
