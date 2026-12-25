import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, RefreshCw, ShieldCheck, X, XCircle } from 'lucide-react';
import {
  ensureCasinoSession,
  fetchFairnessState,
  fetchVerifiedRounds,
  rotateServerSeedApi,
  updateClientSeedApi,
  verifyRoundApi,
  type FairnessActive,
  type RevealedSeed,
  type VerifiedRoundRecord,
} from '../lib/casinoApiClient';

interface UniversalFairnessModalProps {
  defaultGameId?: string;
  onClose: () => void;
}

const GAME_OPTIONS = [
  { id: 'iron-megaways', label: 'Iron Verdict (Megaways)' },
  { id: 'solar-hive', label: 'Solar Hive (Hex)' },
  { id: 'vault-breaker', label: 'Vault Breaker (Hold & Win)' },
  { id: 'forge-reactor', label: 'Forge Reactor (7×7)' },
  { id: 'neon-drum', label: 'Neon Drum (3×3)' },
  { id: 'spore-canopy', label: 'Spore Canopy' },
  { id: 'abyssal-vault', label: 'Abyssal Vault' },
  { id: 'duskwind-lanterns', label: 'Duskwind Lanterns' },
  { id: 'reefline-rush', label: 'Reefline Rush' },
  { id: 'frostvein-ways', label: 'Frostvein Ways' },
  { id: 'brassbell-vault', label: 'Brassbell Vault' },
  { id: 'emberforge-coins', label: 'Emberforge Coins' },
  { id: 'starfall-spire', label: 'Starfall Spire' },
  { id: 'golden-keno', label: 'Golden Keno' },
  { id: 'snakes-ladders', label: 'Snakes & Ladders' },
  { id: 'ludo-arena', label: 'Ludo Arena' },
];

export const UniversalFairnessModal: React.FC<UniversalFairnessModalProps> = ({
  defaultGameId = 'iron-megaways',
  onClose,
}) => {
  const [tab, setTab] = useState<'seeds' | 'verify' | 'rounds'>('seeds');
  const [active, setActive] = useState<FairnessActive | null>(null);
  const [revealed, setRevealed] = useState<RevealedSeed[]>([]);
  const [rounds, setRounds] = useState<VerifiedRoundRecord[]>([]);
  const [clientSeedInput, setClientSeedInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Verifier fields
  const [vGameId, setVGameId] = useState(defaultGameId);
  const [vServerSeed, setVServerSeed] = useState('');
  const [vServerHash, setVServerHash] = useState('');
  const [vClientSeed, setVClientSeed] = useState('');
  const [vNonce, setVNonce] = useState('0');
  const [vResult, setVResult] = useState<{
    hashValid: boolean;
    hmacHex: string;
    diceValue?: number;
    win?: number;
    multiplier?: number;
  } | null>(null);
  const [vError, setVError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await ensureCasinoSession();
      const [fair, rds] = await Promise.all([fetchFairnessState(), fetchVerifiedRounds()]);
      if (!mounted) return;
      if (fair) {
        setActive(fair.active);
        setRevealed(fair.revealed);
        setClientSeedInput(fair.active.clientSeed);
      }
      setRounds(rds);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1400);
  };

  const handleSaveClientSeed = async () => {
    if (!clientSeedInput.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const updated = await updateClientSeedApi(clientSeedInput.trim());
      if (updated) {
        setActive(updated);
        setMsg('Client seed updated.');
      }
    } catch {
      setMsg('Could not update client seed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotate = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await rotateServerSeedApi(clientSeedInput.trim() || undefined);
      setActive(res.active);
      setRevealed((prev) => [res.revealed, ...prev].slice(0, 15));
      setVServerSeed(res.revealed.serverSeed);
      setVServerHash(res.revealed.serverSeedHash);
      setVClientSeed(res.revealed.clientSeed);
      setVNonce(String(Math.max(0, res.revealed.nonce - 1)));
      setMsg('Server seed rotated and previous seed revealed.');
    } catch {
      setMsg('Could not rotate seed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async () => {
    setVError(null);
    setVResult(null);
    try {
      const res = await verifyRoundApi({
        gameId: vGameId,
        serverSeed: vServerSeed.trim(),
        serverSeedHash: vServerHash.trim(),
        clientSeed: vClientSeed.trim(),
        nonce: Math.max(0, Math.floor(Number(vNonce) || 0)),
      });
      setVResult(res);
    } catch (e) {
      setVError(e instanceof Error ? e.message : 'Verification failed');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4"
      onClick={onClose}
      role="dialog"
      aria-label="Provably Fair Engine"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-emerald-500/40 bg-[#0f131a] p-5 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-emerald-300 leading-none">
                Provably Fair (HMAC-SHA256)
              </h2>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Server-committed seeds shared across all 8 HourDrop Studio games
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fairness modal"
            className="h-8 w-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/45 border border-white/10">
          {(
            [
              ['seeds', 'Active Seeds'],
              ['verify', 'Verify Round'],
              ['rounds', `History (${rounds.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                tab === id ? 'bg-emerald-500 text-[#04140a]' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'seeds' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-white/10 bg-black/45 p-3 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Active Server Seed Hash (SHA-256 Commitment)</span>
                <button
                  type="button"
                  onClick={() => active && copyText('hash', active.serverSeedHash)}
                  className="text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  {copiedKey === 'hash' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="font-mono text-[11px] text-emerald-200 break-all">
                {active?.serverSeedHash || 'Initializing…'}
              </div>
            </div>

            <div className="grid sm:grid-cols-[1fr_92px] gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">Your Client Seed</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    maxLength={64}
                    value={clientSeedInput}
                    onChange={(e) => setClientSeedInput(e.target.value)}
                    className="flex-1 h-9 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveClientSeed}
                    className="h-9 px-3 rounded-lg border border-white/15 bg-white/8 hover:bg-white/15 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">Nonce</label>
                <div className="h-9 rounded-lg border border-white/12 bg-black/50 flex items-center justify-center font-mono text-sm font-bold text-[#fef08a]">
                  {active?.nonce ?? 0}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleRotate}
              data-testid="pf-rotate-global"
              className="w-full h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04140a] font-display text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Rotate &amp; Reveal Previous Server Seed</span>
            </button>

            {msg && <div className="text-xs text-emerald-300 font-semibold text-center">{msg}</div>}

            {revealed.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold text-slate-300">Previously Revealed Seeds</div>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {revealed.map((r, i) => (
                    <div key={`${r.serverSeedHash}_${i}`} className="rounded-lg border border-white/10 bg-black/40 p-2 text-[10px] space-y-0.5">
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Client: <span className="font-mono text-white">{r.clientSeed}</span> · Nonces: {r.nonce}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setVServerSeed(r.serverSeed);
                            setVServerHash(r.serverSeedHash);
                            setVClientSeed(r.clientSeed);
                            setVNonce(String(Math.max(0, r.nonce - 1)));
                            setTab('verify');
                          }}
                          className="text-emerald-300 hover:underline font-bold cursor-pointer"
                        >
                          Verify
                        </button>
                      </div>
                      <div className="font-mono text-amber-200 break-all">Seed: {r.serverSeed}</div>
                      <div className="font-mono text-slate-500 break-all">Hash: {r.serverSeedHash}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'verify' && (
          <div className="space-y-2.5 text-xs">
            <select
              value={vGameId}
              onChange={(e) => setVGameId(e.target.value)}
              className="w-full h-9 rounded-lg border border-white/15 bg-[#161b25] px-3 text-white"
            >
              {GAME_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Revealed Server Seed (hex)"
              value={vServerSeed}
              onChange={(e) => setVServerSeed(e.target.value)}
              className="w-full h-9 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-[11px] text-white"
            />
            <input
              type="text"
              placeholder="Committed Server Seed Hash (SHA-256)"
              value={vServerHash}
              onChange={(e) => setVServerHash(e.target.value)}
              className="w-full h-9 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-[11px] text-white"
            />
            <div className="grid grid-cols-[1fr_100px] gap-2">
              <input
                type="text"
                placeholder="Client Seed"
                value={vClientSeed}
                onChange={(e) => setVClientSeed(e.target.value)}
                className="h-9 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-[11px] text-white"
              />
              <input
                type="number"
                min={0}
                placeholder="Nonce"
                value={vNonce}
                onChange={(e) => setVNonce(e.target.value)}
                className="h-9 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-xs text-white"
              />
            </div>
            <button
              type="button"
              onClick={handleVerify}
              className="w-full h-10 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#04141e] font-display text-base font-extrabold cursor-pointer"
            >
              Verify HMAC-SHA256 Proof
            </button>

            {vError && <div className="text-rose-400 font-semibold">{vError}</div>}
            {vResult && (
              <div className={`rounded-xl border p-3 space-y-1 ${vResult.hashValid ? 'border-emerald-500/45 bg-emerald-500/10' : 'border-rose-500/45 bg-rose-500/10'}`}>
                <div className="flex items-center gap-1.5 font-bold">
                  {vResult.hashValid ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300">Commitment Hash Verified Valid</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-rose-400" />
                      <span className="text-rose-300">Hash Mismatch — Invalid Seed Pair</span>
                    </>
                  )}
                </div>
                {vResult.diceValue !== undefined && (
                  <div className="text-white font-mono">Computed Dice Roll: <strong>{vResult.diceValue}</strong></div>
                )}
                {vResult.multiplier !== undefined && (
                  <div className="text-white font-mono">Computed Multiplier: <strong>×{vResult.multiplier}</strong></div>
                )}
                <div className="font-mono text-[10px] text-slate-300 break-all">HMAC: {vResult.hmacHex}</div>
              </div>
            )}
          </div>
        )}

        {tab === 'rounds' && (
          <div className="max-h-72 overflow-y-auto space-y-1.5">
            {rounds.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-8">
                No server-verified rounds yet. Place a bet in any game to record its HMAC-SHA256 proof.
              </div>
            ) : (
              rounds.map((r) => (
                <div key={r.id} className="rounded-xl border border-white/10 bg-black/40 p-2.5 text-[11px] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{r.gameId} · nonce #{r.nonce}</div>
                    <div className="font-mono text-[9px] text-slate-400 truncate">HMAC: {r.hmacHex}</div>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <div className="text-slate-300">-{r.betAmount.toFixed(2)}</div>
                    <div className={r.payoutAmount > 0 ? 'text-[#f2b824] font-bold' : 'text-slate-500'}>
                      +{r.payoutAmount.toFixed(2)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
