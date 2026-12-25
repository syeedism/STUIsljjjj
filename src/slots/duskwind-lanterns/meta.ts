export const meta = {
  id: 'duskwind-lanterns',
  title: 'Duskwind Lanterns',
  subtitle: 'Sky lanterns rise over a dusk lake, growing their multipliers on every respin',
  mechanicName: 'Updraft',
  mechanicSummary:
    '1024 ways on 5 reels and 4 rows: match 3 or more symbols on adjacent reels from the left. Sky Lantern wilds land on reels 2 to 5. Whenever a lantern is showing, it rises one row and grows its multiplier by 1 (up to x5) while every other cell respins, until the last lantern floats off the top. A way through lanterns pays the sum of their multipliers.',
  gridLabel: '5x4 · 1024 Ways',
  payHeader: 'Pays per way (× bet, 3 / 4 / 5 reels)',
  /** Lobby tab this slot belongs to */
  filterGroup: 'ways',
  volatility: 4,
  rtp: '96.36%',
  maxWin: 5000,
  accent: '#ffb84d',
  accentSecondary: '#ff7aa2',
  theme: {
    bgPrimary: '#0b0a24',
    bgSecondary: '#231a4f',
    frameBg: '#120f33',
    frameBorder: '#ffb84d',
    cellBg: '#17123d',
    cellAltBg: '#1d1748',
    accent: '#ffb84d',
    accentSecondary: '#ff7aa2',
    accentText: '#140d05',
    glowRgba: 'rgba(255, 184, 77, 0.3)',
  },
  // pays: one way of 3, 4 or 5 reels, as multiples of the bet
  symbols: [
    { id: 'dl_kite', label: 'Ember Kite', tier: 'high', pays: [0.2, 0.6, 2], weight: 6, color: '#ff6b4a' },
    { id: 'dl_moth', label: 'Moon Moth', tier: 'high', pays: [0.16, 0.48, 1.6], weight: 7, color: '#5eead4' },
    { id: 'dl_crane', label: 'Paper Crane', tier: 'high', pays: [0.12, 0.4, 1.2], weight: 8, color: '#a78bfa' },
    { id: 'dl_koi', label: 'River Koi', tier: 'high', pays: [0.1, 0.32, 1], weight: 9, color: '#fb923c' },
    { id: 'dl_star', label: 'Star Glyph', tier: 'low', pays: [0.06, 0.16, 0.48], weight: 12, color: '#facc15' },
    { id: 'dl_moon', label: 'Moon Glyph', tier: 'low', pays: [0.06, 0.16, 0.48], weight: 12, color: '#d8b4fe' },
    { id: 'dl_cloud', label: 'Cloud Glyph', tier: 'low', pays: [0.05, 0.14, 0.4], weight: 13, color: '#7cc4ff' },
    { id: 'dl_wave', label: 'Wave Glyph', tier: 'low', pays: [0.04, 0.12, 0.4], weight: 14, color: '#34e0c8' },
    { id: 'dl_leaf', label: 'Leaf Glyph', tier: 'low', pays: [0.04, 0.12, 0.4], weight: 14, color: '#6ee787' },
    { id: 'dl_lantern', label: 'Sky Lantern', tier: 'wild', pays: [], weight: 0.9, color: '#ffb84d' },
    { id: 'dl_chime', label: 'Wind Chime', tier: 'scatter', pays: [], weight: 2, color: '#ff7aa2' },
  ],
  features: [
    {
      title: 'Updraft Respins',
      detail: 'While a Sky Lantern is on the reels, it rises one row and its multiplier grows by 1, up to x5. Every other cell respins and can land new lanterns. Lanterns on the top row float away.',
    },
    {
      title: 'Lantern Multipliers',
      detail: 'Lanterns are wild for every paying symbol. A way that passes through lanterns pays the sum of their multipliers.',
    },
    {
      title: 'Drift Free Spins',
      detail: '3, 4 or 5 Wind Chimes award 8, 10 or 12 Free Spins (3 more chimes add 5, capped at 40). Lanterns land more often, and every lantern that floats away adds +1 to a drift multiplier on all wins, up to x10. It never resets during the round.',
    },
  ],
};
