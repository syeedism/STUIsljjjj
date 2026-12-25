export const meta = {
  id: 'reefline-rush',
  title: 'Reefline Rush',
  subtitle: 'A sunlit coral reef where every reel grows and shrinks, and winning symbols burst into bubbles',
  mechanicName: 'Shifting Reels',
  mechanicSummary:
    '6 reels that each land 2 to 7 rows high, for up to 117,649 ways. Match 3 or more symbols on adjacent reels from the left. Winning symbols burst and new ones tumble in until no win is left. Pearl wilds land on reels 2 to 6.',
  gridLabel: '6 reels · up to 117,649 Ways',
  payHeader: 'Pays per way (× bet, 3 / 4 / 5 / 6 reels)',
  /** Lobby tab this slot belongs to */
  filterGroup: 'ways',
  volatility: 3,
  rtp: '96.36%',
  maxWin: 10000,
  accent: '#3ee6d0',
  accentSecondary: '#ff7a59',
  theme: {
    bgPrimary: '#03203a',
    bgSecondary: '#0a3d62',
    frameBg: '#06243f',
    frameBorder: '#3ee6d0',
    cellBg: '#0b2f4f',
    cellAltBg: '#0e3659',
    accent: '#3ee6d0',
    accentSecondary: '#ff7a59',
    accentText: '#04121f',
    glowRgba: 'rgba(62, 230, 208, 0.3)',
  },
  // pays: one way of 3, 4, 5 or 6 reels, as multiples of the bet
  symbols: [
    { id: 'rr_turtle', label: 'Sea Turtle', tier: 'high', pays: [0.4, 0.8, 1.6, 4], color: '#6fe08f' },
    { id: 'rr_seahorse', label: 'Seahorse', tier: 'high', pays: [0.3, 0.6, 1.2, 3], color: '#ffb02e' },
    { id: 'rr_angelfish', label: 'Angelfish', tier: 'high', pays: [0.25, 0.5, 1, 2.5], color: '#5cc8ff' },
    { id: 'rr_starfish', label: 'Starfish', tier: 'high', pays: [0.2, 0.4, 0.8, 2], color: '#ff7a59' },
    { id: 'rr_conch', label: 'Conch', tier: 'low', pays: [0.08, 0.16, 0.3, 0.8], color: '#ffb3c7' },
    { id: 'rr_scallop', label: 'Scallop', tier: 'low', pays: [0.08, 0.16, 0.3, 0.8], color: '#ffd166' },
    { id: 'rr_dollar', label: 'Sand Dollar', tier: 'low', pays: [0.06, 0.12, 0.24, 0.6], color: '#e9e4ff' },
    { id: 'rr_coral', label: 'Coral', tier: 'low', pays: [0.06, 0.12, 0.24, 0.6], color: '#ff8f70' },
    { id: 'rr_kelp', label: 'Kelp', tier: 'low', pays: [0.04, 0.1, 0.2, 0.5], color: '#a3f0b8' },
    { id: 'rr_pearl', label: 'Pearl Wild', tier: 'wild', pays: [], color: '#3ee6d0' },
    { id: 'rr_chest', label: 'Sunken Chest', tier: 'scatter', pays: [], color: '#ffe9a8' },
  ],
  features: [
    {
      title: 'Shifting Reels',
      detail: 'Every reel lands 2 to 7 rows high, so each spin has its own number of ways, from 64 up to 117,649.',
    },
    {
      title: 'Reef Tumbles',
      detail: 'Winning symbols burst into bubbles and the rest fall down. New symbols fill the gaps, and the reels keep tumbling while they win.',
    },
    {
      title: 'Rising Tide Free Spins',
      detail: '4, 5 or 6 Sunken Chests award 12, 15 or 20 Free Spins (3 more chests add 5, up to 50). Every tumble adds +1 to the win multiplier, and it never resets during the round.',
    },
  ],
};
