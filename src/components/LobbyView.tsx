import React, { useState } from 'react';
import { Play, RotateCcw, Film, ArrowRight, Trophy, ShieldCheck } from 'lucide-react';
import { SLOT_CATALOG } from '../games/catalog';
import { GameId, SpinHistoryEntry } from '../games/types';
import { HourDropLogo } from './HourDropLogo';
import { SlotPosterArt } from './SlotPosterArt';
import { UniversalFairnessModal } from './UniversalFairnessModal';

interface LobbyViewProps {
  balance: number;
  biggestWin: number;
  spinsPlayed: number;
  history: SpinHistoryEntry[];
  onSelectSlot: (gameId: GameId) => void;
  onReplayIntro: () => void;
  onRefillBalance: () => void;
}

type FilterKey = 'all' | 'board' | 'keno' | 'ways' | 'cluster' | 'holdnwin';

export const LobbyView: React.FC<LobbyViewProps> = ({
  balance,
  biggestWin,
  spinsPlayed,
  history,
  onSelectSlot,
  onReplayIntro,
  onRefillBalance,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [showFairness, setShowFairness] = useState(false);
  const filteredSlots = SLOT_CATALOG.filter((s) => filter === 'all' || s.filterGroup === filter);
  const showKeno = filter === 'all' || filter === 'keno';
  const showBoard = filter === 'all' || filter === 'board';

  return (
    <div className="min-h-screen hd-metal-bg text-[#f3f4f6] flex flex-col">
      {/* Clean 3-zone top bar with furnished animated HourDrop Studio Logo */}
      <header className="sticky top-0 z-20 border-b border-white/8 bg-[#0b0c10]/95">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="shrink-0">
            <HourDropLogo size={38} showWordmark />
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <a href="#collection" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Games
            </a>
            <a href="#recent" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Recent Wins
            </a>
            <button
              type="button"
              onClick={onReplayIntro}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Logo Intro</span>
            </button>
            <button
              type="button"
              data-testid="lobby-fairness-button"
              onClick={() => setShowFairness(true)}
              className="text-emerald-300 hover:text-emerald-200 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Provably Fair</span>
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right leading-tight">
              <div className="text-[11px] text-slate-400">Balance</div>
              <div className="font-mono text-sm font-bold text-[#f2b824] tabular-nums">
                ${balance.toFixed(2)}
              </div>
            </div>
            <button
              type="button"
              onClick={onRefillBalance}
              aria-label="Reset balance to $1,000"
              className="h-9 px-3 rounded-lg border border-white/15 bg-[#151820] text-xs font-semibold text-slate-200 hover:border-[#f2b824]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refill</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-5 py-5 sm:py-6 space-y-7">
        {/* Hero Spotlight with animated HourDrop crest */}
        <section className="grid lg:grid-cols-12 gap-6 items-stretch rounded-2xl border border-white/10 bg-[#12141a] overflow-hidden">
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="text-xs font-medium text-[#38bdf8] tracking-wide">
                HourDrop Originals · 5 Slots · Keno · Snakes · Live Ludo
              </div>
              <h1
                className="font-display text-4xl sm:text-5xl font-extrabold leading-[0.95] text-white"
                style={{ textWrap: 'balance' }}
              >
                Slots, Golden Keno, Snakes &amp; Live Ludo.
              </h1>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
                Eight distinct casino engines: 5 bold slot patterns, 20–70 tile Golden Keno, SHA-256 Provably Fair Snakes &amp; Ladders, and real-time WebSocket multiplayer Ludo rooms ready for hourdrop.online.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onSelectSlot('ludo-arena')}
                className="h-11 px-5 rounded-xl bg-[#38bdf8] text-[#04141f] font-display text-xl font-extrabold tracking-wide hover:bg-[#7dd3fc] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Ludo Live</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectSlot('snakes-ladders')}
                className="h-11 px-5 rounded-xl bg-[#22c55e] text-[#04140a] font-display text-xl font-extrabold tracking-wide hover:bg-[#4ade80] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Snakes &amp; Ladders</span>
              </button>
              <a
                href="#collection"
                className="h-11 px-4 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white hover:bg-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>All 8</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectSlot('golden-keno')}
            aria-label="Launch Golden Keno"
            className="lg:col-span-6 relative min-h-[210px] lg:max-h-[270px] overflow-hidden group cursor-pointer text-left"
          >
            <div className="w-full h-full transition-transform duration-500 group-hover:scale-[1.03]">
              <SlotPosterArt slotId="golden-keno" />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b0c10]/90 via-transparent to-transparent" />
            <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between">
              <div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  Golden Keno
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  20–70 Tiles · Transformer Golden Ball · Max 25,000×
                </div>
              </div>
              <span className="h-10 w-10 rounded-full bg-[#f2b824] text-[#140e06] flex items-center justify-center shrink-0">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </span>
            </div>
          </button>
        </section>

        {/* Session Stats Strip */}
        <section className="grid grid-cols-3 gap-4 border-y border-white/8 py-3.5">
          <div>
            <div className="text-xs text-slate-400">Wallet Balance</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-0.5">
              ${balance.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Biggest Win</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-[#f2b824] tabular-nums mt-0.5">
              ${biggestWin.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Spins Played</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-0.5">
              {spinsPlayed}
            </div>
          </div>
        </section>

        {/* Five-Pattern Collection */}
        <section id="collection" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                Game Collection
              </h2>
              <p className="text-sm text-slate-400 mt-0.5">
                Eight distinct game engines — every game opens with the animated HourDrop Studio logo sequence.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#14171f] border border-white/8 overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'All (8)' },
                  { id: 'board', label: 'Board & Live' },
                  { id: 'keno', label: 'Keno' },
                  { id: 'ways', label: 'Megaways & Drum' },
                  { id: 'cluster', label: 'Hex & 7×7' },
                  { id: 'holdnwin', label: 'Hold & Win' },
                ] as { id: FilterKey; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#f2b824] text-[#110d05]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {showBoard && (
              <>
                <article
                  data-testid="slot-card-snakes-ladders"
                  className="group rounded-2xl border border-emerald-500/35 bg-[#13151b] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-1 hover:border-emerald-400/75"
                >
                  <button
                    type="button"
                    onClick={() => onSelectSlot('snakes-ladders')}
                    className="relative aspect-[16/10] w-full overflow-hidden text-left cursor-pointer"
                    aria-label="Open Snakes and Ladders"
                  >
                    <div className="w-full h-full transition-transform duration-300 group-hover:scale-105">
                      <SlotPosterArt slotId="snakes-ladders" />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-[#13151b] via-transparent to-transparent" />
                  </button>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-400">
                        <span>Provably Fair · HMAC-SHA256</span>
                        <span className="mx-1.5">·</span>
                        <span className="text-[#22c55e]">50× Max</span>
                      </div>
                      <h3 className="font-display text-2xl font-extrabold text-white leading-none">
                        Snakes &amp; Ladders
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Classic/Viper/Inferno risk boards with glowing golden ladders, neon viper strikes, 3D dice, cash-out multipliers, and verifiable SHA-256 roll proofs.
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-white/8">
                      <span className="text-[11px] font-semibold text-emerald-400">Provably Fair</span>
                      <button
                        type="button"
                        onClick={() => onSelectSlot('snakes-ladders')}
                        className="h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer bg-[#22c55e] text-[#05140b]"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play</span>
                      </button>
                    </div>
                  </div>
                </article>

                <article
                  data-testid="slot-card-ludo-arena"
                  className="group rounded-2xl border border-sky-500/35 bg-[#13151b] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-1 hover:border-sky-400/75"
                >
                  <button
                    type="button"
                    onClick={() => onSelectSlot('ludo-arena')}
                    className="relative aspect-[16/10] w-full overflow-hidden text-left cursor-pointer"
                    aria-label="Open Ludo Arena"
                  >
                    <div className="w-full h-full transition-transform duration-300 group-hover:scale-105">
                      <SlotPosterArt slotId="ludo-arena" />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-[#13151b] via-transparent to-transparent" />
                  </button>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-400">
                        <span>Live Multiplayer · WebSockets</span>
                        <span className="mx-1.5">·</span>
                        <span className="text-[#38bdf8]">4× Room Pot</span>
                      </div>
                      <h3 className="font-display text-2xl font-extrabold text-white leading-none">
                        Ludo Arena
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Create shareable 4-char casino rooms so real players compete live, or play Pass &amp; Play and Smart Bots with capture explosions and star safe zones.
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-white/8">
                      <span className="text-[11px] font-semibold text-sky-400">Live Rooms + Bots</span>
                      <button
                        type="button"
                        onClick={() => onSelectSlot('ludo-arena')}
                        className="h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer bg-[#38bdf8] text-[#04141f]"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play</span>
                      </button>
                    </div>
                  </div>
                </article>
              </>
            )}
            {showKeno && (
              <article
                data-testid="slot-card-golden-keno"
                className="group rounded-2xl border border-[#f2b824]/35 bg-[#13151b] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-1 hover:border-[#f2b824]/70"
              >
                <button
                  type="button"
                  onClick={() => onSelectSlot('golden-keno')}
                  className="relative aspect-[16/10] w-full overflow-hidden text-left cursor-pointer"
                  aria-label="Open Golden Keno"
                >
                  <div className="w-full h-full transition-transform duration-300 group-hover:scale-105">
                    <SlotPosterArt slotId="golden-keno" />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#13151b] via-transparent to-transparent" />
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-400">
                      <span>20–70 Tile Keno</span>
                      <span className="mx-1.5">·</span>
                      <span className="text-[#f2b824]">25,000× Max</span>
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-white leading-none">
                      Golden Keno
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Selectable 20/30/40/50/60/70 tiles with 10-ball draws and a Transformer Golden Ball Bonus Mode: higher multipliers with fewer matches when the Golden Ball lands on your pick.
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-white/8">
                    <div className="flex items-center gap-1.5" aria-label="Volatility 4 of 5">
                      <span className="text-[11px] text-slate-400 mr-1">Mode</span>
                      <span className="text-[11px] font-semibold text-[#38bdf8]">Std</span>
                      <span className="text-[11px] text-slate-500">/</span>
                      <span className="text-[11px] font-semibold text-[#f2b824]">Golden</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectSlot('golden-keno')}
                      className="h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform active:scale-95 cursor-pointer bg-[#f2b824] text-[#110d05]"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </button>
                  </div>
                </div>
              </article>
            )}
            {filteredSlots.map((slot) => (
              <article
                key={slot.id}
                data-testid={`slot-card-${slot.id}`}
                className="group rounded-2xl border border-white/10 bg-[#13151b] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-1 hover:border-white/25"
              >
                <button
                  type="button"
                  onClick={() => onSelectSlot(slot.id)}
                  className="relative aspect-[16/10] w-full overflow-hidden text-left cursor-pointer"
                  aria-label={`Open ${slot.title}`}
                >
                  <div className="w-full h-full transition-transform duration-300 group-hover:scale-105">
                    <SlotPosterArt slotId={slot.id} />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#13151b] via-transparent to-transparent" />
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-400">
                      <span>{slot.mechanicName}</span>
                      <span className="mx-1.5">·</span>
                      <span style={{ color: slot.accent }}>{slot.maxWinLabel} Max</span>
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-white leading-none">
                      {slot.title}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {slot.mechanicSummary}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-white/8">
                    <div className="flex items-center gap-1.5" aria-label={`Volatility ${slot.volatility} of 5`}>
                      <span className="text-[11px] text-slate-400 mr-1">Vol</span>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span
                          key={n}
                          className="h-2.5 w-1.5 rounded-xs"
                          style={{
                            backgroundColor: n <= slot.volatility ? slot.accent : '#2a2f3a',
                          }}
                        />
                      ))}
                      <span className="text-[11px] text-slate-500 ml-1.5 tabular-nums">{slot.rtp}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectSlot(slot.id)}
                      className="h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform active:scale-95 cursor-pointer"
                      style={{
                        backgroundColor: slot.accent,
                        color: slot.theme.accentText,
                      }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Recent Spins */}
        <section id="recent" className="space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#f2b824]" />
            <h2 className="font-display text-2xl font-bold text-white">Recent Activity</h2>
          </div>

          {history.length === 0 ? (
            <div className="rounded-xl border border-white/8 bg-[#12141a] p-6 text-sm text-slate-400">
              No spins recorded yet. Launch any slot above to start playing.
            </div>
          ) : (
            <div className="rounded-xl border border-white/8 bg-[#12141a] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/8 text-slate-400">
                    <th className="py-3 px-4 font-medium">Game</th>
                    <th className="py-3 px-4 font-medium">Type</th>
                    <th className="py-3 px-4 font-medium text-right">Bet</th>
                    <th className="py-3 px-4 font-medium text-right">Multiplier</th>
                    <th className="py-3 px-4 font-medium text-right">Payout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {history.slice(0, 8).map((entry) => (
                    <tr key={entry.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-medium text-white whitespace-nowrap">{entry.slotTitle}</td>
                      <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">
                        {entry.isBonus ? 'Bonus Round' : 'Base Spin'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-300">
                        ${entry.bet.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-300">
                        {entry.multiplier.toFixed(1)}×
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums ${
                          entry.win > 0 ? 'text-[#f2b824]' : 'text-slate-500'
                        }`}
                      >
                        ${entry.win.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-white/8 py-6 px-5 text-center text-xs text-slate-500">
        HourDrop Studio · Free-play demo credits · Ready for hourdrop.online integration
      </footer>

      {showFairness && <UniversalFairnessModal onClose={() => setShowFairness(false)} />}
    </div>
  );
};
