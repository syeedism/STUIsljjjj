import PartnerRequests from './PartnerRequests';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Copy,
  FastForward,
  KeyRound,
  Lock,
  LogOut,
  Pause,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { PokerTheme } from '../games/pokerEngine';
import { HourDropLogo } from './HourDropLogo';

interface AdminSeat {
  seatIndex: number;
  playerId: string | null;
  name: string;
  isBot: boolean;
  stack: number;
  connected: boolean;
}

interface AdminTable {
  id: string;
  name: string;
  theme: PokerTheme;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  maxSeats: 2 | 6 | 9;
  rakePercent: number;
  rakeCap: number;
  turnSeconds: number;
  paused: boolean;
  seated: number;
  pot: number;
  phase: string;
  handNumber: number;
  tournamentId: string | null;
  rakeCollectedTotal: number;
  seats: AdminSeat[];
}

interface AdminTournament {
  id: string;
  name: string;
  theme: PokerTheme;
  buyIn: number;
  startingStack: number;
  maxPlayers: number;
  seatsPerTable: 6 | 9;
  registeredCount: number;
  remainingCount: number;
  prizePool: number;
  status: string;
  currentLevel: { level: number; smallBlind: number; bigBlind: number; durationSec: number };
  tableIds: string[];
  championName: string | null;
}

interface AdminHandAudit {
  id: string;
  tableName: string;
  handNumber: number;
  pot: number;
  rake: number;
  winners: { name: string; amount: number; handName: string }[];
  serverSeedHash: string;
  timestamp: number;
}

interface AdminOverview {
  uptimeSeconds: number;
  connectedSockets: number;
  totalTables: number;
  totalTournaments: number;
  totalSeatedPlayers: number;
  totalChipsInPlay: number;
  totalRakeCollected: number;
  ludoRooms: number;
  storageMode: string;
  walletMode: string;
  settings: {
    defaultRakePercent: number;
    defaultRakeCap: number;
    defaultTurnSeconds: number;
    maintenanceNotice: string;
  };
  tables: AdminTable[];
  tournaments: AdminTournament[];
  recentHands: AdminHandAudit[];
}

interface AdminBridgeStatus {
  connected: boolean;
  motherSiteName: string | null;
  endpointConfigured: boolean;
  handshakePermitted: boolean | null;
  lastHandshakeAt: string | null;
  lastError: string | null;
  modes: {
    wallet: 'host' | 'local';
    fairness: 'host' | 'local';
    database: 'host' | 'local';
  };
  configuredScopes: { wallet: boolean; fairness: boolean; database: boolean };
  grantedScopes: { wallet: boolean; fairness: boolean; database: boolean };
}

interface AdminOperator {
  operatorId: string;
  name: string;
  apiKey: string;
  secretHint: string;
  callbackBaseUrl: string | null;
  allowedOrigins: string[];
  permissions: { wallet: boolean; fairness: boolean; database: boolean };
  active: boolean;
  createdAt: string;
  lastLaunchAt: string | null;
  totalLaunches: number;
}

interface AdminPanelProps {
  onClose: () => void;
}

// Held strictly in JS module memory (never written to localStorage/sessionStorage)
let inMemoryAdminToken: string | null = null;
let inMemoryAdminUser: string | null = null;

export const AdminPanel: React.FC<AdminPanelProps> = ({ onClose }) => {
  const [token, setToken] = useState<string | null>(inMemoryAdminToken);
  const [adminUser, setAdminUser] = useState<string | null>(inMemoryAdminUser);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [tab, setTab] = useState<'overview' | 'tables' | 'mtt' | 'hands' | 'operators' | 'requests' | 'bridge' | 'settings'>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<AdminBridgeStatus | null>(null);
  const [operators, setOperators] = useState<AdminOperator[]>([]);
  const [newOpName, setNewOpName] = useState('');
  const [newOpCallback, setNewOpCallback] = useState('');
  const [newOpOrigins, setNewOpOrigins] = useState('');
  const [newOpWallet, setNewOpWallet] = useState(true);
  const [newOpFairness, setNewOpFairness] = useState(true);
  const [newOpDb, setNewOpDb] = useState(true);
  const [revealedOpCreds, setRevealedOpCreds] = useState<{ name: string; apiKey: string; apiSecret: string } | null>(null);
  const [copiedCred, setCopiedCred] = useState<string | null>(null);
  const [testingHandshake, setTestingHandshake] = useState(false);
  const [copiedSdk, setCopiedSdk] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Cash Table form
  const [tblName, setTblName] = useState('High Stakes Lounge');
  const [tblTheme, setTblTheme] = useState<PokerTheme>('emerald');
  const [tblSb, setTblSb] = useState('2');
  const [tblBb, setTblBb] = useState('5');
  const [tblMinBuy, setTblMinBuy] = useState('100');
  const [tblMaxBuy, setTblMaxBuy] = useState('500');
  const [tblSeats, setTblSeats] = useState<'2' | '6' | '9'>('6');
  const [tblRake, setTblRake] = useState('5');
  const [tblBots, setTblBots] = useState('2');

  // Create MTT form
  const [mttName, setMttName] = useState('Midnight Bounty MTT');
  const [mttTheme, setMttTheme] = useState<PokerTheme>('obsidian');
  const [mttBuyIn, setMttBuyIn] = useState('50');
  const [mttStack, setMttStack] = useState('4000');
  const [mttMaxPlayers, setMttMaxPlayers] = useState('12');
  const [mttLevelSec, setMttLevelSec] = useState('90');
  const [mttBots, setMttBots] = useState('6');
  const [mttAutoStart, setMttAutoStart] = useState(true);

  // Global settings form
  const [setRakePct, setSetRakePct] = useState('5');
  const [setRakeCap, setSetRakeCap] = useState('6');
  const [setTurnSec, setSetTurnSec] = useState('20');
  const [setBanner, setSetBanner] = useState('');

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  }, []);

  const adminFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const res = await fetch(path, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init.headers ?? {}),
        },
      });
      if (res.status === 401) {
        inMemoryAdminToken = null;
        inMemoryAdminUser = null;
        setToken(null);
        setAdminUser(null);
        throw new Error('Session expired');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(err.error || 'Request failed');
      }
      return res.json();
    },
    [token]
  );

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [data, bridgeRes, opsRes] = await Promise.all([
        adminFetch('/api/v1/admin/overview') as Promise<AdminOverview>,
        adminFetch('/api/v1/admin/bridge').catch(() => null) as Promise<{ status?: AdminBridgeStatus } | null>,
        adminFetch('/api/v1/admin/operators').catch(() => null) as Promise<{ operators?: AdminOperator[] } | null>,
      ]);
      setOverview(data);
      if (bridgeRes?.status) setBridgeStatus(bridgeRes.status);
      if (Array.isArray(opsRes?.operators)) setOperators(opsRes.operators);
      setSetRakePct(String(data.settings.defaultRakePercent));
      setSetRakeCap(String(data.settings.defaultRakeCap));
      setSetTurnSec(String(data.settings.defaultTurnSeconds));
      setSetBanner(data.settings.maintenanceNotice);
    } catch {
      // handled in adminFetch
    } finally {
      setLoading(false);
    }
  }, [token, adminFetch]);

  const handleTestHandshake = async () => {
    setTestingHandshake(true);
    try {
      const res = (await adminFetch('/api/v1/admin/bridge/handshake', {
        method: 'POST',
      })) as { status: AdminBridgeStatus; handshake: { permitted: boolean; siteName: string; error?: string } };
      setBridgeStatus(res.status);
      if (res.handshake.permitted) {
        flashNotice(`Handshake granted by ${res.handshake.siteName}.`);
      } else {
        flashNotice(res.handshake.error || `Mother site declined permission (${res.handshake.siteName}).`);
      }
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Handshake request failed');
    } finally {
      setTestingHandshake(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    loadOverview();
    const id = window.setInterval(loadOverview, 5000);
    return () => window.clearInterval(id);
  }, [token, loadOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/v1/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Invalid credentials');
        return;
      }
      inMemoryAdminToken = data.token;
      inMemoryAdminUser = data.admin?.username ?? username.trim();
      setToken(data.token);
      setAdminUser(inMemoryAdminUser);
      setPassword('');
    } catch {
      setAuthError('Could not reach admin authentication server.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    inMemoryAdminToken = null;
    inMemoryAdminUser = null;
    setToken(null);
    setAdminUser(null);
    setOverview(null);
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/tables', {
        method: 'POST',
        body: JSON.stringify({
          name: tblName,
          theme: tblTheme,
          smallBlind: Number(tblSb),
          bigBlind: Number(tblBb),
          minBuyIn: Number(tblMinBuy),
          maxBuyIn: Number(tblMaxBuy),
          maxSeats: Number(tblSeats),
          rakePercent: Number(tblRake),
          seedBots: Number(tblBots),
        }),
      });
      flashNotice(`Created table "${tblName}"`);
      await loadOverview();
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Create failed');
    }
  };

  const handleCreateMtt = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/tournaments', {
        method: 'POST',
        body: JSON.stringify({
          name: mttName,
          theme: mttTheme,
          buyIn: Number(mttBuyIn),
          startingStack: Number(mttStack),
          maxPlayers: Number(mttMaxPlayers),
          seatsPerTable: 6,
          levelDurationSec: Number(mttLevelSec),
          seedBots: Number(mttBots),
          autoStart: mttAutoStart,
        }),
      });
      flashNotice(`Created MTT "${mttName}"`);
      await loadOverview();
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'MTT creation failed');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          defaultRakePercent: Number(setRakePct),
          defaultRakeCap: Number(setRakeCap),
          defaultTurnSeconds: Number(setTurnSec),
          maintenanceNotice: setBanner,
        }),
      });
      flashNotice('Global settings saved and broadcast to all tables.');
      await loadOverview();
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Save failed');
    }
  };

  // Sign-in Screen
  if (!token) {
    return (
      <div className="fixed inset-0 z-50 bg-[#07090e]/95 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#f2b824]/40 bg-[#10141f] p-6 space-y-5 shadow-2xl">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#f2b824]/15 border border-[#f2b824]/45 flex items-center justify-center text-[#f2b824]">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-extrabold text-white">Admin Console</h2>
                <p className="text-xs text-slate-400">HourDrop Poker &amp; Studio Control Center</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-3.5">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Username</span>
              <input
                type="text"
                autoComplete="username"
                data-testid="admin-username-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl bg-black/55 border border-white/15 text-sm text-white focus:outline-none focus:border-[#f2b824]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                data-testid="admin-password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl bg-black/55 border border-white/15 text-sm text-white focus:outline-none focus:border-[#f2b824]"
              />
            </label>

            {authError && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs font-medium text-rose-200">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              data-testid="admin-login-submit"
              className="w-full h-11 rounded-xl bg-[#f2b824] hover:bg-[#fbbf24] disabled:opacity-50 text-black font-display text-lg font-extrabold cursor-pointer"
            >
              {isLoggingIn ? 'Signing In...' : 'Sign In to Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#07090e] text-slate-100 flex flex-col overflow-hidden">
      {/* Admin Top Header */}
      <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-white/10 bg-[#0b0e16] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <HourDropLogo size={30} />
          <div className="border-l border-white/10 pl-3">
            <div className="flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#f2b824]" />
              <span className="font-display text-lg font-extrabold text-white">Admin Console</span>
            </div>
            <div className="text-[10px] text-slate-400">Signed in as {adminUser}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOverview}
            className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-8 px-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin panel"
            className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Tabs */}
      <nav className="shrink-0 px-4 sm:px-6 h-11 border-b border-white/8 bg-[#0e121c] flex items-center gap-1.5 overflow-x-auto">
        {[
          { id: 'overview', label: 'Overview', icon: Activity },
          { id: 'tables', label: 'Cash Tables', icon: Users },
          { id: 'mtt', label: 'MTT Tournaments', icon: Trophy },
          { id: 'hands', label: 'Hand Audit', icon: Shield },
          { id: 'operators', label: 'Operators', icon: KeyRound },
          { id: 'requests', label: 'Casino Requests', icon: KeyRound },
          { id: 'bridge', label: 'API Bridge', icon: Plug },
          { id: 'settings', label: 'Settings', icon: Settings },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as typeof tab)}
            className={`h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === id ? 'bg-[#f2b824] text-black' : 'text-slate-300 hover:bg-white/8'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {notice && (
        <div className="shrink-0 px-6 py-2 bg-emerald-500/15 border-b border-emerald-400/30 text-emerald-200 text-xs font-semibold">
          {notice}
        </div>
      )}

      {/* Content */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {!overview ? (
            <div className="text-sm text-slate-400">Loading live metrics...</div>
          ) : tab === 'overview' ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: 'Active Poker Tables', value: overview.totalTables, accent: 'text-emerald-300' },
                  { label: 'Seated Players', value: overview.totalSeatedPlayers, accent: 'text-sky-300' },
                  { label: 'Chips in Play', value: `$${overview.totalChipsInPlay.toLocaleString()}`, accent: 'text-white' },
                  { label: 'Total Rake Collected', value: `$${overview.totalRakeCollected.toFixed(2)}`, accent: 'text-[#f2b824]' },
                  { label: 'MTT Tournaments', value: overview.totalTournaments, accent: 'text-amber-300' },
                  { label: 'Live WS Connections', value: overview.connectedSockets, accent: 'text-sky-300' },
                  { label: 'Ludo Live Rooms', value: overview.ludoRooms, accent: 'text-purple-300' },
                  { label: 'Storage Mode', value: overview.storageMode, accent: 'text-slate-200' },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-xl border border-white/10 bg-[#10141f] p-4 space-y-1"
                  >
                    <div className="text-[11px] text-slate-400">{k.label}</div>
                    <div className={`font-mono text-xl font-extrabold ${k.accent}`}>{k.value}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#10141f] overflow-x-auto">
                <div className="px-4 py-3 border-b border-white/8 font-display font-bold text-white">
                  Live Tables Summary
                </div>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/8 text-slate-400">
                      <th className="py-2.5 px-4">Table</th>
                      <th className="py-2.5 px-4">Blinds</th>
                      <th className="py-2.5 px-4">Players</th>
                      <th className="py-2.5 px-4">Phase</th>
                      <th className="py-2.5 px-4 text-right">Pot</th>
                      <th className="py-2.5 px-4 text-right">Rake</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {overview.tables.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-4 font-semibold text-white">
                          {t.name}{' '}
                          {t.paused && <span className="ml-1 text-[10px] text-rose-300">(PAUSED)</span>}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-300">
                          ${t.smallBlind}/${t.bigBlind}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-emerald-300">
                          {t.seated}/{t.maxSeats}
                        </td>
                        <td className="py-2.5 px-4 capitalize text-slate-300">{t.phase}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-white">${t.pot.toFixed(2)}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#f2b824]">
                          ${t.rakeCollectedTotal.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : tab === 'tables' ? (
            <div className="space-y-6">
              {/* Create Table Form */}
              <form
                onSubmit={handleCreateTable}
                className="rounded-2xl border border-white/10 bg-[#10141f] p-4 space-y-3"
              >
                <div className="flex items-center gap-2 font-display font-bold text-white">
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>Create New Cash Game Table</span>
                </div>
                <div className="grid sm:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-400">Table Name</span>
                    <input value={tblName} onChange={(e) => setTblName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Felt Theme</span>
                    <select value={tblTheme} onChange={(e) => setTblTheme(e.target.value as PokerTheme)} className="w-full h-9 px-2 rounded-lg bg-black/50 border border-white/12 text-white">
                      <option value="emerald">Emerald</option>
                      <option value="midnight">Midnight</option>
                      <option value="obsidian">Obsidian Gold</option>
                      <option value="crimson">Crimson</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Seats</span>
                    <select value={tblSeats} onChange={(e) => setTblSeats(e.target.value as '2' | '6' | '9')} className="w-full h-9 px-2 rounded-lg bg-black/50 border border-white/12 text-white">
                      <option value="2">2-Max Heads-Up</option>
                      <option value="6">6-Max</option>
                      <option value="9">9-Max Full Ring</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Small Blind ($)</span>
                    <input type="number" step="0.1" value={tblSb} onChange={(e) => setTblSb(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Big Blind ($)</span>
                    <input type="number" step="0.1" value={tblBb} onChange={(e) => setTblBb(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Min Buy-In ($)</span>
                    <input type="number" value={tblMinBuy} onChange={(e) => setTblMinBuy(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Max Buy-In ($)</span>
                    <input type="number" value={tblMaxBuy} onChange={(e) => setTblMaxBuy(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Rake %</span>
                    <input type="number" step="0.5" value={tblRake} onChange={(e) => setTblRake(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Initial Bots</span>
                    <input type="number" min="0" max="8" value={tblBots} onChange={(e) => setTblBots(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <div className="sm:col-span-2 flex items-end">
                    <button type="submit" className="w-full h-9 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#03150d] font-display font-extrabold text-sm cursor-pointer">
                      + Launch Table
                    </button>
                  </div>
                </div>
              </form>

              {/* Table Control Cards */}
              <div className="grid md:grid-cols-2 gap-4">
                {overview.tables.map((t) => (
                  <div key={t.id} className="rounded-2xl border border-white/10 bg-[#10141f] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-lg font-extrabold text-white">{t.name}</div>
                        <div className="text-xs font-mono text-slate-400">
                          ${t.smallBlind}/${t.bigBlind} · {t.seated}/{t.maxSeats} seated · Rake {t.rakePercent}% (cap ${t.rakeCap})
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          t.paused ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {t.paused ? 'Paused' : t.phase}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/api/v1/admin/tables/${t.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ paused: !t.paused }),
                          });
                          loadOverview();
                        }}
                        className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {t.paused ? <Play className="w-3 h-3 text-emerald-300" /> : <Pause className="w-3 h-3 text-amber-300" />}
                        <span>{t.paused ? 'Resume' : 'Pause'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/api/v1/admin/tables/${t.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ addBot: true }),
                          });
                          loadOverview();
                        }}
                        className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/5 hover:bg-white/12 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Bot className="w-3 h-3" />
                        <span>+ Bot</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/api/v1/admin/tables/${t.id}/force-deal`, { method: 'POST' });
                          loadOverview();
                        }}
                        className="h-8 px-2.5 rounded-lg border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 text-xs font-semibold cursor-pointer"
                      >
                        Force Deal
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/api/v1/admin/tables/${t.id}`, { method: 'DELETE' });
                          flashNotice(`Closed "${t.name}"`);
                          loadOverview();
                        }}
                        className="h-8 px-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-xs font-semibold flex items-center gap-1 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Close</span>
                      </button>
                    </div>

                    {t.seats.length > 0 && (
                      <div className="border-t border-white/8 pt-2 space-y-1">
                        {t.seats.map((s) => (
                          <div key={s.seatIndex} className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-black/30">
                            <span className="text-slate-200">
                              Seat {s.seatIndex + 1}: <strong>{s.name}</strong> {s.isBot ? '(Bot)' : ''}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[#f2b824]">${s.stack.toFixed(2)}</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminFetch(`/api/v1/admin/tables/${t.id}/kick`, {
                                    method: 'POST',
                                    body: JSON.stringify({ seatIndex: s.seatIndex }),
                                  });
                                  loadOverview();
                                }}
                                className="text-rose-300 hover:underline cursor-pointer"
                              >
                                Kick
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'mtt' ? (
            <div className="space-y-6">
              <form onSubmit={handleCreateMtt} className="rounded-2xl border border-white/10 bg-[#10141f] p-4 space-y-3">
                <div className="flex items-center gap-2 font-display font-bold text-white">
                  <Trophy className="w-4 h-4 text-[#f2b824]" />
                  <span>Create Multi-Table Tournament (MTT)</span>
                </div>
                <div className="grid sm:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-400">Tournament Name</span>
                    <input value={mttName} onChange={(e) => setMttName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Theme</span>
                    <select value={mttTheme} onChange={(e) => setMttTheme(e.target.value as PokerTheme)} className="w-full h-9 px-2 rounded-lg bg-black/50 border border-white/12 text-white">
                      <option value="obsidian">Obsidian Gold</option>
                      <option value="emerald">Emerald</option>
                      <option value="midnight">Midnight</option>
                      <option value="crimson">Crimson</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Buy-In ($)</span>
                    <input type="number" value={mttBuyIn} onChange={(e) => setMttBuyIn(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Starting Stack</span>
                    <input type="number" value={mttStack} onChange={(e) => setMttStack(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Max Players</span>
                    <input type="number" min="4" max="36" value={mttMaxPlayers} onChange={(e) => setMttMaxPlayers(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Level Duration (sec)</span>
                    <input type="number" min="30" value={mttLevelSec} onChange={(e) => setMttLevelSec(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Seed Bots</span>
                    <input type="number" min="0" value={mttBots} onChange={(e) => setMttBots(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                  </label>
                  <label className="flex items-center gap-2 text-slate-300 sm:col-span-2">
                    <input type="checkbox" checked={mttAutoStart} onChange={(e) => setMttAutoStart(e.target.checked)} className="accent-[#f2b824]" />
                    <span>Auto-start immediately</span>
                  </label>
                  <div className="sm:col-span-2">
                    <button type="submit" className="w-full h-9 rounded-lg bg-[#f2b824] hover:bg-[#fbbf24] text-black font-display font-extrabold text-sm cursor-pointer">
                      + Launch MTT Tournament
                    </button>
                  </div>
                </div>
              </form>

              <div className="grid md:grid-cols-2 gap-4">
                {overview.tournaments.map((t) => (
                  <div key={t.id} className="rounded-2xl border border-white/10 bg-[#10141f] p-4 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-display text-xl font-extrabold text-white">{t.name}</div>
                        <div className="text-xs font-mono text-slate-400">
                          {t.remainingCount}/{t.maxPlayers} left · Prize Pool ${t.prizePool} · Level {t.currentLevel.level} ({t.currentLevel.smallBlind}/{t.currentLevel.bigBlind})
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold uppercase">
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {t.status === 'registering' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/v1/admin/tournaments/${t.id}/action`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'start' }),
                            });
                            loadOverview();
                          }}
                          className="h-8 px-3 rounded-lg bg-emerald-500 text-[#03150d] text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Start Now</span>
                        </button>
                      )}
                      {(t.status === 'running' || t.status === 'final_table') && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/v1/admin/tournaments/${t.id}/action`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'next_level' }),
                            });
                            loadOverview();
                          }}
                          className="h-8 px-3 rounded-lg bg-sky-500 text-[#031521] text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <FastForward className="w-3 h-3" />
                          <span>Next Blind Level</span>
                        </button>
                      )}
                      {t.status !== 'cancelled' && t.status !== 'finished' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/v1/admin/tournaments/${t.id}/action`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'cancel' }),
                            });
                            loadOverview();
                          }}
                          className="h-8 px-3 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-xs font-bold cursor-pointer ml-auto"
                        >
                          Cancel MTT
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'hands' ? (
            <div className="rounded-2xl border border-white/10 bg-[#10141f] overflow-x-auto">
              <div className="px-4 py-3 border-b border-white/8 font-display font-bold text-white">
                Recent Settled Hands &amp; Fairness Commitments
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/8 text-slate-400">
                    <th className="py-2.5 px-4">Table</th>
                    <th className="py-2.5 px-4">Hand #</th>
                    <th className="py-2.5 px-4">Winners</th>
                    <th className="py-2.5 px-4 text-right">Pot</th>
                    <th className="py-2.5 px-4 text-right">Rake</th>
                    <th className="py-2.5 px-4">SHA-256 Seed Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {overview.recentHands.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No completed hands yet — play or watch any live table to populate audit logs.
                      </td>
                    </tr>
                  ) : (
                    overview.recentHands.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2.5 px-4 font-semibold text-white whitespace-nowrap">{h.tableName}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-300">#{h.handNumber}</td>
                        <td className="py-2.5 px-4 text-slate-200">
                          {h.winners.map((w) => `${w.name} (+$${w.amount.toFixed(2)})`).join(', ')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-white">${h.pot.toFixed(2)}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#f2b824]">${h.rake.toFixed(2)}</td>
                        <td className="py-2.5 px-4 font-mono text-[10px] text-emerald-300">
                          {h.serverSeedHash.slice(0, 18)}…
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'operators' ? (
            <div className="space-y-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newOpName.trim()) return;
                  try {
                    const res = (await adminFetch('/api/v1/admin/operators', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: newOpName.trim(),
                        callbackBaseUrl: newOpCallback.trim() || null,
                        allowedOrigins: newOpOrigins.trim() || null,
                        permissions: {
                          wallet: newOpWallet,
                          fairness: newOpFairness,
                          database: newOpDb,
                        },
                      }),
                    })) as { operator: AdminOperator; apiSecretOnce: string };
                    setRevealedOpCreds({
                      name: res.operator.name,
                      apiKey: res.operator.apiKey,
                      apiSecret: res.apiSecretOnce,
                    });
                    setNewOpName('');
                    setNewOpCallback('');
                    setNewOpOrigins('');
                    flashNotice(`Authorized operator "${res.operator.name}". Save the secret now.`);
                    await loadOverview();
                  } catch (err) {
                    flashNotice(err instanceof Error ? err.message : 'Failed to create operator');
                  }
                }}
                className="rounded-2xl border border-white/10 bg-[#10141f] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-white flex items-center gap-2">
                      <KeyRound className="w-5 h-5 text-[#f2b824]" />
                      <span>Authorize Mother Casino Operator</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      HourDrop Studio runs with zero database. Visitors get Demo Mode by default; authorized mother casinos connect via API key + HMAC signature and lock active sessions strictly to their own wallet, fairness, and database.
                    </p>
                  </div>
                </div>

                <div className="grid md:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-400">Mother Casino Name</span>
                    <input
                      data-testid="op-name-input"
                      value={newOpName}
                      onChange={(e) => setNewOpName(e.target.value)}
                      placeholder="e.g. RoyalCrypto Casino"
                      required
                      className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Callback Base URL (HTTPS)</span>
                    <input
                      data-testid="op-callback-input"
                      value={newOpCallback}
                      onChange={(e) => setNewOpCallback(e.target.value)}
                      placeholder="https://casino.example.com/api/hourdrop"
                      className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Allowed Website Origins</span>
                    <input
                      value={newOpOrigins}
                      onChange={(e) => setNewOpOrigins(e.target.value)}
                      placeholder="https://casino.example.com"
                      className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white font-mono"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newOpWallet} onChange={(e) => setNewOpWallet(e.target.checked)} className="accent-[#f2b824]" />
                      <span>Use Mother Wallet</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newOpFairness} onChange={(e) => setNewOpFairness(e.target.checked)} className="accent-[#f2b824]" />
                      <span>Use Mother Fairness</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newOpDb} onChange={(e) => setNewOpDb(e.target.checked)} className="accent-[#f2b824]" />
                      <span>Use Mother Database</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    data-testid="op-create-submit"
                    className="h-9 px-5 rounded-xl bg-[#f2b824] hover:bg-[#fbbf24] text-black font-display font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Issue API Key</span>
                  </button>
                </div>
              </form>

              {revealedOpCreds && (
                <div
                  data-testid="op-revealed-creds"
                  className="rounded-2xl border border-emerald-400/50 bg-emerald-500/10 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display font-bold text-emerald-200">
                      One-Time API Credentials for {revealedOpCreds.name}
                    </div>
                    <button
                      type="button"
                      onClick={() => setRevealedOpCreds(null)}
                      className="text-xs text-slate-300 hover:text-white cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="text-[11px] text-emerald-100/80">
                    Copy this secret now — it will not be shown again. To make operators permanent on Render without a database, paste them into <span className="font-mono">PROVIDER_OPERATORS_JSON</span>.
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg bg-black/55 border border-white/12 p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">API Key</div>
                        <div className="font-mono text-white truncate">{revealedOpCreds.apiKey}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(revealedOpCreds.apiKey).catch(() => undefined);
                          setCopiedCred('key');
                          window.setTimeout(() => setCopiedCred(null), 1500);
                        }}
                        className="h-7 px-2 rounded bg-white/10 text-[10px] font-semibold shrink-0 cursor-pointer"
                      >
                        {copiedCred === 'key' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="rounded-lg bg-black/55 border border-white/12 p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">API Secret</div>
                        <div className="font-mono text-[#f2b824] truncate">{revealedOpCreds.apiSecret}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(revealedOpCreds.apiSecret).catch(() => undefined);
                          setCopiedCred('secret');
                          window.setTimeout(() => setCopiedCred(null), 1500);
                        }}
                        className="h-7 px-2 rounded bg-white/10 text-[10px] font-semibold shrink-0 cursor-pointer"
                      >
                        {copiedCred === 'secret' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-[#10141f] overflow-x-auto">
                <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between">
                  <span className="font-display font-bold text-white">Authorized Mother Casinos ({operators.length})</span>
                  <span className="text-[11px] font-mono text-slate-400">Provider Catalog: /api/v1/provider/games</span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/8 text-slate-400">
                      <th className="py-2.5 px-4">Operator</th>
                      <th className="py-2.5 px-4">API Key</th>
                      <th className="py-2.5 px-4">Scopes</th>
                      <th className="py-2.5 px-4">Launches</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {operators.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-7 text-center text-slate-500">
                          No mother casinos registered yet. Normal site visitors run in Demo Mode until an authorized operator connects.
                        </td>
                      </tr>
                    ) : (
                      operators.map((op) => (
                        <tr key={op.operatorId}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">{op.name}</div>
                            <div className="text-[10px] font-mono text-slate-400 truncate max-w-[200px]">
                              {op.callbackBaseUrl || 'Dynamic per launch'}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-300">
                            <div>{op.apiKey}</div>
                            <div className="text-[10px] text-slate-500">{op.secretHint}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[10px] text-emerald-300">
                            {[
                              op.permissions.wallet && 'wallet',
                              op.permissions.fairness && 'fairness',
                              op.permissions.database && 'db',
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'none'}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-300">{op.totalLaunches}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                op.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {op.active ? 'Active' : 'Paused'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={async () => {
                                await adminFetch(`/api/v1/admin/operators/${op.operatorId}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ active: !op.active }),
                                });
                                flashNotice(op.active ? `Paused ${op.name} (active sessions locked).` : `Resumed ${op.name}.`);
                                loadOverview();
                              }}
                              className="h-7 px-2 rounded border border-white/15 bg-white/5 hover:bg-white/12 text-[11px] font-semibold cursor-pointer"
                            >
                              {op.active ? 'Pause' : 'Resume'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = (await adminFetch(`/api/v1/admin/operators/${op.operatorId}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ rotateSecret: true }),
                                })) as { operator: AdminOperator; rotatedSecretOnce?: string };
                                if (res.rotatedSecretOnce) {
                                  setRevealedOpCreds({
                                    name: res.operator.name,
                                    apiKey: res.operator.apiKey,
                                    apiSecret: res.rotatedSecretOnce,
                                  });
                                }
                                loadOverview();
                              }}
                              className="h-7 px-2 rounded border border-sky-400/35 bg-sky-500/10 text-sky-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Rotate
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminFetch(`/api/v1/admin/operators/${op.operatorId}`, { method: 'DELETE' });
                                flashNotice(`Revoked ${op.name}.`);
                                loadOverview();
                              }}
                              className="h-7 px-2 rounded border border-rose-500/35 bg-rose-500/10 text-rose-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Revoke
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'requests' ? (
            <PartnerRequests adminFetch={adminFetch} />
          ) : tab === 'bridge' ? (
            (() => {
              const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://your-service.onrender.com';
              const sdkSnippet = `<script src="${originUrl}/hourdrop-sdk.js"></script>\n<div id="hourdrop-game" style="width:100%;height:720px;"></div>\n<script>\n  HourDropSDK.mount({\n    container: '#hourdrop-game',\n    baseUrl: '${originUrl}',\n    game: 'iron-megaways',\n    token: '<SIGNED_LAUNCH_TOKEN_FROM_YOUR_BACKEND>',\n    onBalanceUpdate: (data) => console.log('Balance:', data.balance),\n    onSpinResult: (data) => console.log('Round:', data)\n  });\n</script>`;
              return (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-white/10 bg-[#10141f] p-5 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Plug className="w-5 h-5 text-[#f2b824]" />
                        <h3 className="font-display text-xl font-extrabold text-white">Universal Mother-Site API Bridge</h3>
                      </div>
                      <p className="text-xs text-slate-400 max-w-2xl">
                        Connect any external casino website by setting <span className="font-mono text-slate-200">HOST_CASINO_API_URL</span> and{' '}
                        <span className="font-mono text-slate-200">HOST_CASINO_SECRET</span> on Render. Each subsystem delegates automatically only when the mother site grants permission.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleTestHandshake}
                      disabled={testingHandshake}
                      data-testid="bridge-test-handshake"
                      className="h-9 px-4 rounded-xl bg-[#f2b824] hover:bg-[#fbbf24] disabled:opacity-50 text-black font-display font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${testingHandshake ? 'animate-spin' : ''}`} />
                      <span>{testingHandshake ? 'Testing...' : 'Test Handshake'}</span>
                    </button>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4">
                    {([
                      {
                        key: 'wallet',
                        title: 'Wallet System',
                        mode: bridgeStatus?.modes.wallet ?? 'local',
                        desc: 'Balance, atomic debit, win credit & automatic refund webhooks.',
                      },
                      {
                        key: 'fairness',
                        title: 'Provably Fair Engine',
                        mode: bridgeStatus?.modes.fairness ?? 'local',
                        desc: 'Delegates seed hashes, client seeds, rotation & round entropy.',
                      },
                      {
                        key: 'database',
                        title: 'Round Database',
                        mode: bridgeStatus?.modes.database ?? 'local',
                        desc: 'Persists and serves round proofs directly from the mother DB.',
                      },
                    ] as const).map((item) => (
                      <div key={item.key} className="rounded-2xl border border-white/10 bg-[#10141f] p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-white">{item.title}</span>
                          <span
                            data-testid={`bridge-mode-${item.key}`}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                              item.mode === 'host'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                                : 'bg-white/8 text-slate-300 border border-white/15'
                            }`}
                          >
                            {item.mode === 'host' ? 'Mother Site' : 'Local'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">{item.desc}</p>
                        <div className="text-[11px] font-mono text-slate-400 pt-1 border-t border-white/8">
                          Configured: {bridgeStatus?.configuredScopes[item.key] ? 'yes' : 'no'} · Granted:{' '}
                          {bridgeStatus?.grantedScopes[item.key] ? 'yes' : 'no'}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-white/10 bg-[#10141f] p-4 space-y-3">
                      <div className="font-display font-bold text-white">Connection Summary</div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between py-1 border-b border-white/6">
                          <span className="text-slate-400">Mother Site Status</span>
                          <span className={`font-semibold ${bridgeStatus?.connected ? 'text-emerald-300' : 'text-slate-200'}`}>
                            {bridgeStatus?.connected ? `Connected (${bridgeStatus.motherSiteName})` : 'Standby / Local Mode'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-white/6">
                          <span className="text-slate-400">Host Endpoint Configured</span>
                          <span className="font-mono text-slate-200">{bridgeStatus?.endpointConfigured ? 'Yes' : 'No'}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-white/6">
                          <span className="text-slate-400">Last Handshake</span>
                          <span className="font-mono text-slate-200">
                            {bridgeStatus?.lastHandshakeAt ? new Date(bridgeStatus.lastHandshakeAt).toLocaleTimeString() : 'Never'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-white/6">
                          <span className="text-slate-400">API Discovery Manifest</span>
                          <a
                            href="/api/v1/bridge/manifest"
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-[#f2b824] hover:underline"
                          >
                            /api/v1/bridge/manifest
                          </a>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-slate-400">Drop-In Embed SDK</span>
                          <a
                            href="/hourdrop-sdk.js"
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-[#f2b824] hover:underline"
                          >
                            /hourdrop-sdk.js
                          </a>
                        </div>
                      </div>
                      {bridgeStatus?.lastError && (
                        <div className="px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-400/30 text-[11px] text-amber-200">
                          {bridgeStatus.lastError}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-[#10141f] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-white">Drop-In Website Embed Snippet</span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(sdkSnippet);
                              setCopiedSdk(true);
                              window.setTimeout(() => setCopiedSdk(false), 2000);
                            } catch {
                              // ignore clipboard restrictions
                            }
                          }}
                          className="h-7 px-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          {copiedSdk ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedSdk ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <pre className="p-3 rounded-xl bg-black/55 border border-white/10 text-[10px] leading-relaxed font-mono text-emerald-200 overflow-x-auto">
                        {sdkSnippet}
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <form onSubmit={handleSaveSettings} className="max-w-xl rounded-2xl border border-white/10 bg-[#10141f] p-5 space-y-4">
              <div className="font-display text-xl font-extrabold text-white">Global Poker Settings</div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400">Default Rake %</span>
                  <input type="number" step="0.5" value={setRakePct} onChange={(e) => setSetRakePct(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Default Rake Cap ($)</span>
                  <input type="number" value={setRakeCap} onChange={(e) => setSetRakeCap(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Turn Timer (sec)</span>
                  <input type="number" min="8" max="60" value={setTurnSec} onChange={(e) => setSetTurnSec(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-black/50 border border-white/12 text-white" />
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Live Maintenance / Announcement Banner (broadcasts instantly)</span>
                <input
                  value={setBanner}
                  onChange={(e) => setSetBanner(e.target.value)}
                  placeholder="Optional notice displayed across all poker tables..."
                  className="w-full h-10 px-3 rounded-lg bg-black/50 border border-white/12 text-white"
                />
              </label>
              <button
                type="submit"
                className="h-10 px-6 rounded-xl bg-[#f2b824] hover:bg-[#fbbf24] text-black font-display font-extrabold text-sm cursor-pointer"
              >
                Save &amp; Broadcast
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
