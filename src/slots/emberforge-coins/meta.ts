export const meta = {
  id: 'emberforge-coins',
  title: 'Emberforge Coins',
  subtitle: 'A mountain foundry where molten coins lock in place, anvils open new rows and crucibles pour every coin into one',
  mechanicName: 'Forge Respins',
  mechanicSummary:
    '5 reels, 3 rows, 243 ways. 6 or more Molten Coins start Forge Respins on the 5x3 board: coins lock, you get 3 respins, and every new coin resets them to 3. Anvils open one more row above, up to 6 rows and 30 cells. Crucibles take the value of every other coin on the board. Fill all 30 cells and the bonus doubles.',
  gridLabel: '5x3 · 243 Ways · Grows to 5x6',
  payHeader: 'Pays per way (× bet, 3 / 4 / 5 reels)',
  /** Lobby tab this slot belongs to */
  filterGroup: 'holdnwin',
  volatility: 3,
  rtp: '96.36%',
  maxWin: 4000,
  accent: '#ff8a1f',
  accentSecondary: '#ff4d3d',
  theme: {
    bgPrimary: '#120806',
    bgSecondary: '#2a0f08',
    frameBg: '#1c0b06',
    frameBorder: '#ff8a1f',
    cellBg: '#24100a',
    cellAltBg: '#2c140c',
    accent: '#ff8a1f',
    accentSecondary: '#ff4d3d',
    accentText: '#0d0503',
    glowRgba: 'rgba(255, 138, 31, 0.3)',
  },
  // pays: one way of 3, 4 or 5 reels, as multiples of the bet
  symbols: [
    { id: 'ef_hammer', label: 'Forge Hammer', tier: 'high', pays: [2, 6, 20], color: '#c9d6e4' },
    { id: 'ef_helm', label: 'Iron Helm', tier: 'high', pays: [1.6, 5, 16], color: '#9fb3c8' },
    { id: 'ef_shield', label: 'Oak Shield', tier: 'high', pays: [1.2, 4, 12], color: '#e0a070' },
    { id: 'ef_bellows', label: 'Bellows', tier: 'high', pays: [1, 3, 10], color: '#d89a6a' },
    { id: 'ef_rune_fire', label: 'Fire Rune', tier: 'low', pays: [0.4, 1, 3.5], color: '#ff9b54' },
    { id: 'ef_rune_stone', label: 'Stone Rune', tier: 'low', pays: [0.4, 1, 3.5], color: '#e8d3c2' },
    { id: 'ef_rune_wind', label: 'Wind Rune', tier: 'low', pays: [0.35, 0.9, 2.8], color: '#8fe3ff' },
    { id: 'ef_rune_wave', label: 'Wave Rune', tier: 'low', pays: [0.35, 0.9, 2.8], color: '#5ee0b0' },
    { id: 'ef_rune_star', label: 'Star Rune', tier: 'low', pays: [0.3, 0.7, 2.2], color: '#ffd86b' },
    { id: 'ef_wild', label: 'Molten Wild', tier: 'wild', pays: [], color: '#ff8a1f' },
    { id: 'ef_coin', label: 'Molten Coin', tier: 'scatter', pays: [], color: '#ffc94a' },
    { id: 'ef_anvil', label: 'Anvil', tier: 'bonus', pays: [], color: '#dfe8f2' },
    { id: 'ef_crucible', label: 'Crucible', tier: 'bonus', pays: [], color: '#ff7a5c' },
  ],
  features: [
    {
      title: 'Forge Respins',
      detail: '6 or more Molten Coins lock in place and award 3 respins on the 5x3 board. Only empty cells spin, and every new coin resets the respins to 3. Coins show 0.5× to 25× the bet.',
    },
    {
      title: 'Anvils and Crucibles',
      detail: 'An Anvil carries a coin value and opens one more row above the board, up to 6 rows. A Crucible takes the value of every other coin on the board at the moment it lands.',
    },
    {
      title: 'Full Forge',
      detail: 'Fill all 30 cells of the 6-row board and the whole bonus is doubled.',
    },
  ],
};
