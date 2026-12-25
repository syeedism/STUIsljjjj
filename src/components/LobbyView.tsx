import React, { useState } from 'react';
import { Play, RotateCcw, Film, ArrowRight, Trophy, ShieldCheck } from 'lucide-react';
import { SLOT_CATALOG } from '../games/catalog';
import { GameId, SpinHistoryEntry } from '../games/types';
import { HourDropLogo } from './HourDropLogo';
import { SlotPosterArt } from './SlotPosterArt';
import GameTile from '../GameTile';
import { GUIDE_META, GUIDE_SLOT_IDS } from '../slots';
import { UniversalFairnessModal } from './UniversalFairnessModal';

interface LobbyViewProps {
  balance: number;
  biggestWin: number;
  spinsPlayed: number;
  history: SpinHistoryEntry[];
  onSelectSlot: (gameId: GameId) => void;
  onReplayIntro: () => void;
  onRefillBalance: () => void;
  onOpenAdmin: () => void;
  sessionMode?: 'demo' | 'provider';
  operatorName?: string | null;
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
  onOpenAdmin,
  sessionMode = 'demo',
  operatorName = null,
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
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <a href="#top" className="shrink-0">
            <HourDropLogo size={34} showWordmark />
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-400">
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

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="text-right leading-tight">
              <div className="text-[10px] sm:text-[11px] text-slate-400">
                {sessionMode === 'provider' ? operatorName || 'Connected Wallet' : 'Demo Balance'}
              </div>
              <div className="font-mono text-xs sm:text-sm font-bold text-[#f2b824] tabular-nums">
                ${balance.toFixed(2)}
              </div>
            </div>
            {sessionMode === 'demo' && (
              <button
                type="button"
                onClick={onRefillBalance}
                aria-label="Reset balance to $1,000"
                className="h-9 px-2.5 sm:px-3 rounded-lg border border-white/15 bg-[#151820] text-xs font-semibold text-slate-200 hover:border-[#f2b824]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Refill</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-5 py-5 sm:py-6 space-y-7">
        {/* Hero Spotlight with animated HourDrop crest */}
        <section className="grid lg:grid-cols-12 gap-6 items-stretch rounded-2xl border border-white/10 bg-[#12141a] overflow-hidden">
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="text-xs font-medium text-[#38bdf8] tracking-wide">
                HourDrop Originals · Multi-Table Poker &amp; MTT · 7 Slots · Keno · Snakes · Live Ludo
              </div>
              <h1
                className="font-display text-4xl sm:text-5xl font-extrabold leading-[0.95] text-white"
                style={{ textWrap: 'balance' }}
              >
                Poker, MTT, Slots, Keno &amp; Live Boards.
              </h1>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
                Eleven distinct casino engines: Phenom-style Multi-Table Texas Hold&apos;em &amp; MTT Tournaments, 7 bold slot patterns, 20–70 tile Golden Keno, SHA-256 Provably Fair Snakes &amp; Ladders, and real-time Ludo rooms.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                data-testid="hero-play-poker"
                onClick={() => onSelectSlot('poker-arena')}
                className="h-11 px-5 rounded-xl bg-[#f2b824] text-[#0b0c10] font-display text-xl font-extrabold tracking-wide hover:bg-[#fbbf24] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Poker &amp; MTT</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectSlot('ludo-arena')}
                className="h-11 px-4 rounded-xl bg-[#38bdf8] text-[#04141f] font-display text-lg font-extrabold tracking-wide hover:bg-[#7dd3fc] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Ludo Live</span>
              </button>
              <a
                href="#collection"
                className="h-11 px-4 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white hover:bg-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>All 11</span>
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
                Eleven distinct game engines — every game opens with the animated HourDrop Studio logo sequence.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#14171f] border border-white/8 overflow-x-auto">
              {(
                [
                  { id: 'all', label: `All (${4 + GUIDE_SLOT_IDS.length + SLOT_CATALOG.length})` },
                  { id: 'board', label: 'Poker & Live' },
                  { id: 'keno', label: 'Keno' },
                  { id: 'ways', label: 'Megaways & Drum' },
                  { id: 'cluster', label: 'Clusters' },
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

          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {showBoard && (
              <>
                <GameTile id="poker-arena" title="Phenom Poker" onClick={() => onSelectSlot('poker-arena')} />
                <GameTile id="snakes-ladders" title="Snakes & Ladders" onClick={() => onSelectSlot('snakes-ladders')} />
                <GameTile id="ludo-arena" title="Ludo Arena" onClick={() => onSelectSlot('ludo-arena')} />
              </>
            )}
            {showKeno && <GameTile id="golden-keno" title="Golden Keno" onClick={() => onSelectSlot('golden-keno')} />}
            {GUIDE_SLOT_IDS.filter((id) => {
              const meta = GUIDE_META[id];
              return filter === 'all' || filter === ('filterGroup' in meta ? meta.filterGroup : 'cluster');
            }).map((id) => (
                <GameTile key={id} id={id} title={GUIDE_META[id].title} onClick={() => onSelectSlot(id)} />
              ))}
            {filteredSlots.map((slot) => (
              <GameTile key={slot.id} id={slot.id} title={slot.title} onClick={() => onSelectSlot(slot.id)} />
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
        <button type="button" data-testid="lobby-admin-button" onClick={onOpenAdmin} className="mx-auto mt-4 block text-[11px] text-slate-500 hover:text-slate-300 cursor-pointer">
          Admin
        </button>
      </footer>

      {showFairness && <UniversalFairnessModal onClose={() => setShowFairness(false)} />}
    </div>
  );
};
