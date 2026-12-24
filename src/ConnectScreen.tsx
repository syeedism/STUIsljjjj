import { useState, type FormEvent } from 'react';
import { HOURDROP_URL, connectWithCode } from './hd/api';

/** Connect with a one-time code from HourDrop. No password is ever typed here. */
export default function ConnectScreen() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await connectWithCode(code);
      window.location.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0f0e11] text-white">
      <header className="border-b border-[#e6a93c]/20 bg-[#141216] px-3 py-3">
        <a href="/" className="text-sm font-extrabold">HOURDROP STUDIO</a>
      </header>
      <main className="rise-in mx-auto max-w-sm px-6 pt-20 text-center">
        <h1 className="text-2xl font-extrabold">Connect HourDrop</h1>
        <p className="mt-3 text-sm text-[#8a7a66]">
          On HourDrop, open your profile, choose <b>Connect Studio</b> and type the code here.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            aria-label="Studio code"
            placeholder="Studio code"
            autoComplete="one-time-code"
            maxLength={12}
            required
            className="w-full rounded-lg border border-white/15 bg-white/5 p-3 text-center font-mono text-xl tracking-[0.3em]"
          />
          {error && <p className="text-sm text-rose-400">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#e6a93c] py-3 font-bold text-[#1a1206] disabled:opacity-50 cursor-pointer">
            {busy ? 'Connecting…' : 'Connect'}
          </button>
        </form>
        <a href={`${HOURDROP_URL}/?section=profile&tab=app`} target="_blank" rel="noreferrer" className="mt-5 inline-block text-sm text-[#e6a93c] underline">
          Get my code
        </a>
      </main>
    </div>
  );
}
