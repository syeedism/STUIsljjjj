export const meta = {
  id: 'brassbell-vault',
  title: 'Brassbell Vault',
  subtitle: 'A clocktower vault of brass coins, where 6 coins lock in place and every new coin winds the respins back to 3',
  mechanicName: 'Hold and Win',
  mechanicSummary:
    '5 reels, 3 rows, 20 fixed lines paying left to right. 6 or more Brass Coins start Hold and Win: coins lock, you get 3 respins, and every new coin resets them to 3. Coins carry cash values or the Mini, Minor and Major jackpots. A Brass Bell doubles every coin, and filling all 15 cells adds the Grand.',
  gridLabel: '5x3 · 20 Lines · Hold and Win',
  payHeader: 'Pays per line (× bet, 3 / 4 / 5 in a row)',
  /** Lobby tab this slot belongs to */
  filterGroup: 'holdnwin',
  volatility: 4,
  rtp: '96.36%',
  maxWin: 3000,
  accent: '#f2b84b',
  accentSecondary: '#ff8a4c',
  theme: {
    bgPrimary: '#1a0f0a',
    bgSecondary: '#3a1f14',
    frameBg: '#24140d',
    frameBorder: '#f2b84b',
    cellBg: '#2c1a12',
    cellAltBg: '#331f15',
    accent: '#f2b84b',
    accentSecondary: '#ff8a4c',
    accentText: '#120904',
    glowRgba: 'rgba(242, 184, 75, 0.3)',
  },
  // pays: one line of 3, 4 or 5 from reel 1, as multiples of the total bet
  symbols: [
    { id: 'bb_watch', label: 'Pocket Watch', tier: 'high', pays: [5, 20, 80], color: '#ffe08a' },
    { id: 'bb_padlock', label: 'Copper Padlock', tier: 'high', pays: [4, 15, 60], color: '#ff8a4c' },
    { id: 'bb_gears', label: 'Gear Pair', tier: 'high', pays: [3, 10, 40], color: '#f2b84b' },
    { id: 'bb_hourglass', label: 'Hourglass', tier: 'high', pays: [2.5, 8, 30], color: '#4fd1c5' },
    { id: 'bb_a', label: 'A', tier: 'low', pays: [1.2, 3, 10], color: '#ffd36b' },
    { id: 'bb_k', label: 'K', tier: 'low', pays: [1.2, 3, 10], color: '#ff9d66' },
    { id: 'bb_q', label: 'Q', tier: 'low', pays: [1, 2.5, 8], color: '#7ee0d4' },
    { id: 'bb_j', label: 'J', tier: 'low', pays: [0.8, 2, 6], color: '#e7c6ff' },
    { id: 'bb_ten', label: '10', tier: 'low', pays: [0.8, 2, 6], color: '#f5ead6' },
    { id: 'bb_wild', label: 'Clockwork Wild', tier: 'wild', pays: [], color: '#ffcf70' },
    { id: 'bb_coin', label: 'Brass Coin', tier: 'scatter', pays: [], color: '#ffe6a3' },
    { id: 'bb_bell', label: 'Brass Bell', tier: 'bonus', pays: [], color: '#ffb27a' },
  ],
  features: [
    {
      title: 'Hold and Win',
      detail: '6 or more Brass Coins lock in place and award 3 respins. Only empty cells spin, and every new coin resets the respins to 3. The bonus pays the sum of every coin.',
    },
    {
      title: 'Jackpot Coins',
      detail: 'Coins show 0.5× to 25× the bet, or a jackpot: Mini 20×, Minor 50× or Major 200×. Fill all 15 cells to add the Grand, 1,000× the bet.',
    },
    {
      title: 'Brass Bell',
      detail: 'A Brass Bell can land during the respins. It doubles the value of every coin on the board, jackpots included, and fills a cell toward the Grand.',
    },
  ],
};
