import { useCallback, useEffect, useState } from 'react';

interface PartnerRequest {
  id: string;
  casinoName: string;
  websiteUrl: string;
  apiBaseUrl: string;
  contact: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export default function PartnerRequests({ adminFetch }: { adminFetch: (path: string, init?: RequestInit) => Promise<any> }) {
  const [requests, setRequests] = useState<PartnerRequest[]>([]);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState('');
  const [keys, setKeys] = useState<{ name: string; apiKey: string; apiSecret: string } | null>(null);

  const load = useCallback(() => {
    adminFetch('/api/v1/admin/partner-requests')
      .then((data) => {
        setRequests(data.requests);
        setSaved(data.saved);
      })
      .catch((e) => setError(e.message));
  }, [adminFetch]);
  useEffect(load, [load]);

  const decide = async (request: PartnerRequest, decision: 'approve' | 'reject') => {
    if (!window.confirm(`${decision === 'approve' ? 'Approve' : 'Reject'} ${request.casinoName}?`)) return;
    setError('');
    try {
      const result = await adminFetch(`/api/v1/admin/partner-requests/${request.id}/${decision}`, { method: 'POST' });
      if (result.credentials) setKeys({ name: request.casinoName, ...result.credentials });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    }
  };

  return (
    <div className="space-y-3 text-sm">
      {!saved && <p className="text-amber-300">No storage volume is set up: requests and keys are lost when the server restarts.</p>}
      {error && <p className="text-rose-400">{error}</p>}
      {keys && (
        <div className="rounded-xl border border-[#f2b824]/50 bg-[#f2b824]/10 p-4 space-y-1 break-all">
          <p className="font-bold">Keys for {keys.name}. The secret is shown only now; send it privately.</p>
          <p>API key: <code className="select-all">{keys.apiKey}</code></p>
          <p>API secret: <code className="select-all">{keys.apiSecret}</code></p>
          <button type="button" onClick={() => setKeys(null)} className="underline cursor-pointer">I have copied it</button>
        </div>
      )}
      {requests.length === 0 && <p className="text-slate-400">No requests yet.</p>}
      {requests.map((r) => (
        <div key={r.id} className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-1 break-all">
          <p className="font-bold">{r.casinoName} · {r.status}</p>
          <p>Website: {r.websiteUrl}</p>
          <p>API: {r.apiBaseUrl}</p>
          <p>Contact: {r.contact}</p>
          {r.message && <p className="text-slate-300">{r.message}</p>}
          <p className="text-xs text-slate-500">{new Date(r.createdAt).toLocaleString()}</p>
          {r.status === 'pending' && (
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => decide(r, 'approve')} className="rounded-lg bg-[#f2b824] px-3 py-1.5 font-bold text-black cursor-pointer">Approve</button>
              <button type="button" onClick={() => decide(r, 'reject')} className="rounded-lg border border-white/20 px-3 py-1.5 cursor-pointer">Reject</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
