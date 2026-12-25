export const meta = {
  id: 'frostvein-ways',
  title: 'Frostvein Ways',
  subtitle: 'An aurora glacier where ice wilds multiply each other and the reels grow taller through free spins',
  mechanicName: 'Glacier Ways',
  mechanicSummary:
    '6 reels that each land 2 to 7 rows high, for up to 117,649 ways. Match 3 or more symbols on adjacent reels from the left. Ice wilds land on reels 2 to 5 with x2, x3 or x5, and a way through several wilds multiplies them together.',
  gridLabel: '6 reels · up to 117,649 Ways',
  payHeader: 'Pays per way (× bet, 3 / 4 / 5 / 6 reels)',
  /** Lobby tab this slot belongs to */
  filterGroup: 'ways',
  volatility: 3,
  rtp: '96.36%',
  maxWin: 5000,
  accent: '#5cffc2',
  accentSecondary: '#b18cff',
  theme: {
    bgPrimary: '#06122b',
    bgSecondary: '#0d2a4d',
    frameBg: '#081a36',
    frameBorder: '#5cffc2',
    cellBg: '#0c2244',
    cellAltBg: '#102a52',
    accent: '#5cffc2',
    accentSecondary: '#b18cff',
    accentText: '#030a18',
    glowRgba: 'rgba(92, 255, 194, 0.3)',
  },
  // pays: one way of 3, 4, 5 or 6 reels, as multiples of the bet
  symbols: [
    { id: 'fv_owl', label: 'Snow Owl', tier: 'high', pays: [0.5, 1, 2, 5], color: '#c9b8ff' },
    { id: 'fv_fox', label: 'Ember Fox', tier: 'high', pays: [0.4, 0.8, 1.6, 4], color: '#ff9a5c' },
    { id: 'fv_elk', label: 'Frost Elk', tier: 'high', pays: [0.3, 0.6, 1.2, 3], color: '#9fd0ff' },
    { id: 'fv_hare', label: 'Ice Hare', tier: 'high', pays: [0.25, 0.5, 1, 2.5], color: '#f6fbff' },
    { id: 'fv_shard', label: 'Ice Shard', tier: 'low', pays: [0.1, 0.2, 0.4, 1], color: '#7fd8ff' },
    { id: 'fv_flake', label: 'Snowflake', tier: 'low', pays: [0.1, 0.2, 0.4, 1], color: '#e2f3ff' },
    { id: 'fv_rune', label: 'Frost Rune', tier: 'low', pays: [0.08, 0.16, 0.32, 0.8], color: '#5cffc2' },
    { id: 'fv_pine', label: 'Pine', tier: 'low', pays: [0.06, 0.12, 0.25, 0.6], color: '#7cf08a' },
    { id: 'fv_moon', label: 'Moon', tier: 'low', pays: [0.06, 0.12, 0.25, 0.6], color: '#ffe08a' },
    { id: 'fv_wild', label: 'Ice Wild', tier: 'wild', pays: [], color: '#bfe9ff' },
    { id: 'fv_aurora', label: 'Aurora Shard', tier: 'scatter', pays: [], color: '#b18cff' },
  ],
  features: [
    {
      title: 'Glacier Ways',
      detail: 'Every reel lands 2 to 7 rows high, so each spin has its own number of ways, from 64 up to 117,649.',
    },
    {
      title: 'Multiplying Ice Wilds',
      detail: 'Ice wilds land on reels 2 to 5 carrying x2, x3 or x5. A way through two or more wilds multiplies them together, so x3 and x5 on one way pay x15.',
    },
    {
      title: 'Glacier Climb Free Spins',
      detail: '3, 4, 5 or 6 Aurora Shards award 8, 10, 12 or 15 Free Spins (3 more add 4, up to 40). Reels can only grow during the round, so the ways keep climbing, and ice wilds land more often.',
    },
  ],
};
