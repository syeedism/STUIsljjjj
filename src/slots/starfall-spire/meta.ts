export const meta = {
  id: 'starfall-spire',
  title: 'Starfall Spire',
  subtitle: 'An observatory on a crystal spire, where shards tumble, nova stars multiply the win and free spins build one growing multiplier',
  mechanicName: 'Pay Anywhere',
  mechanicSummary:
    '6 reels, 5 rows, pays anywhere: 8 or more of a symbol anywhere on the board wins. Winning symbols burst and new ones fall in until no win is left. Nova stars carry x2 to x100; when a spin ends with a win, every nova on the board is added up and multiplies that win.',
  gridLabel: '6x5 · Pays Anywhere',
  payHeader: 'Pays anywhere (× bet, 8-9 / 10-11 / 12+)',
  /** Lobby tab this slot belongs to */
  filterGroup: 'cluster',
  volatility: 3,
  rtp: '96.36%',
  maxWin: 5000,
  accent: '#ffd56b',
  accentSecondary: '#ff5fd2',
  theme: {
    bgPrimary: '#070818',
    bgSecondary: '#1b1446',
    frameBg: '#0d0b2a',
    frameBorder: '#ffd56b',
    cellBg: '#14113a',
    cellAltBg: '#1a1648',
    accent: '#ffd56b',
    accentSecondary: '#ff5fd2',
    accentText: '#05040f',
    glowRgba: 'rgba(255, 213, 107, 0.3)',
  },
  // pays: 8-9, 10-11 or 12+ anywhere on the board, as multiples of the bet
  symbols: [
    { id: 'sf_sun', label: 'Sunburst', tier: 'high', pays: [15, 40, 80], color: '#ffd56b' },
    { id: 'sf_planet', label: 'Ringed Planet', tier: 'high', pays: [4, 15, 40], color: '#66e7ff' },
    { id: 'sf_telescope', label: 'Brass Telescope', tier: 'high', pays: [3, 8, 25], color: '#e6b24a' },
    { id: 'sf_moon', label: 'Crescent Moon', tier: 'high', pays: [2, 3, 18], color: '#e2d8ff' },
    { id: 'sf_shard_rose', label: 'Rose Shard', tier: 'low', pays: [1.5, 2.5, 15], color: '#ff6f9e' },
    { id: 'sf_shard_gold', label: 'Gold Shard', tier: 'low', pays: [1.2, 2, 12], color: '#ffc94a' },
    { id: 'sf_shard_green', label: 'Green Shard', tier: 'low', pays: [0.8, 1.5, 8], color: '#4fe59a' },
    { id: 'sf_shard_blue', label: 'Blue Shard', tier: 'low', pays: [0.6, 1.2, 6], color: '#5ab8ff' },
    { id: 'sf_shard_violet', label: 'Violet Shard', tier: 'low', pays: [0.4, 1, 3], color: '#b98cff' },
    { id: 'sf_nova', label: 'Nova Star', tier: 'multiplier', pays: [], color: '#ff5fd2' },
    { id: 'sf_astrolabe', label: 'Astrolabe', tier: 'scatter', pays: [], color: '#9ff0ff' },
  ],
  features: [
    {
      title: 'Starfall Tumbles',
      detail: 'Winning symbols burst into light and the rest fall down. New symbols fill the gaps, and the board keeps tumbling while it wins.',
    },
    {
      title: 'Nova Stars',
      detail: 'Nova stars land with x2 to x100 and stay through the tumbles. When the tumbles end with a win, every nova on the board is added up and multiplies that spin\'s win.',
    },
    {
      title: 'Celestial Free Spins',
      detail: '4 or more Astrolabes award 15 Free Spins and pay 3×, 5× or 50× for 4, 5 or 6. In free spins every nova in a winning spin adds to one total multiplier that keeps growing for the whole round; 3 or more Astrolabes add 5 spins.',
    },
  ],
};
