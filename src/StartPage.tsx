import { useEffect, useRef, useState, type FormEvent } from 'react';
import { startScene } from './startScene';
import { connectUrl } from './hd/api';

const FIELDS = [
  { name: 'casinoName', label: 'Casino name', type: 'text', max: 64 },
  { name: 'websiteUrl', label: 'Website (https://…)', type: 'url', max: 200 },
  { name: 'apiBaseUrl', label: 'Wallet & fairness API address (https://…)', type: 'url', max: 200 },
  { name: 'contact', label: 'How to reach you (email or Telegram)', type: 'text', max: 120 },
];

const box = 'w-full rounded-xl border border-white/15 bg-white/5 p-3 text-slate-100';

export default function StartPage({ onDemo, initialForm = false }: { onDemo: () => void; initialForm?: boolean }) {
  const [showForm, setShowForm] = useState(initialForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentId, setSentId] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (canvas.current ? startScene(canvas.current) : undefined), []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/v1/partners/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.');
      setSentId(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative min-h-screen bg-[#07090e] text-slate-100 flex flex-col items-center p-6 pb-2">
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" />
      <div className="relative z-10 my-auto w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#07090e]/80 p-5 shadow-2xl backdrop-blur-sm">
        <h1 className="text-3xl font-extrabold text-center">HourDrop Studio</h1>
        <button type="button" onClick={onDemo} className="w-full rounded-xl border border-white/20 bg-white/5 p-4 font-bold cursor-pointer">
          Play Demo
          <span className="block text-xs font-normal text-slate-400">Free play. Demo payouts do not reflect real odds.</span>
        </button>
        <a href={connectUrl} className="block w-full rounded-xl bg-[#f2b824] p-4 text-center font-bold text-black">
          Connect HourDrop
          <span className="block text-xs font-normal">Play with your HourDrop wallet</span>
        </a>
        <button type="button" onClick={() => setShowForm((v) => !v)} className="w-full text-sm text-[#f2b824] underline cursor-pointer">
          Run a casino? Request API access
        </button>

        {showForm && sentId && (
          <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-sm">
            Request sent. The studio owner will review it and contact you. Reference: {sentId}
          </p>
        )}
        {showForm && !sentId && (
          <form onSubmit={submit} className="space-y-3">
            {FIELDS.map((f) => (
              <label key={f.name} className="block text-sm">
                {f.label}
                <input name={f.name} type={f.type} maxLength={f.max} required className={box} />
              </label>
            ))}
            <label className="block text-sm">
              Message (optional)
              <textarea name="message" maxLength={500} rows={3} className={box} />
            </label>
            {error && <p className="text-sm text-rose-400">{error}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#f2b824] p-3 font-bold text-black disabled:opacity-50 cursor-pointer">
              {busy ? 'Sending…' : 'Send request'}
            </button>
            <p className="text-xs text-slate-500">Nothing is connected until the studio owner approves your request.</p>
          </form>
        )}
      </div>
      <a href="/?admin=1" className="relative z-10 mt-4 text-[11px] text-slate-500 hover:text-slate-300">
        Admin
      </a>
    </main>
  );
}
