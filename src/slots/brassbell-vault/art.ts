// Master style sheet for Brassbell Vault: polished brass, walnut and gauge glass in a clocktower vault.
// Every symbol is drawn in a 100x100 box from these shared gradients, so the Board, the lobby poster and the
// exported sprite sheets all come from one source. The markup is static and written here, never built from outside data.

import { PALETTE, RIM_LIGHT } from './theme.ts';

export const MASTER_DEFS = `
<linearGradient id="bb-rim" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="${RIM_LIGHT.key.color}"/>
  <stop offset="0.5" stop-color="${RIM_LIGHT.key.color}" stop-opacity="0.15"/>
  <stop offset="1" stop-color="${RIM_LIGHT.fill.color}" stop-opacity="${RIM_LIGHT.fill.opacity}"/>
</linearGradient>
<linearGradient id="bb-brass" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#fff0c2"/>
  <stop offset="0.35" stop-color="${PALETTE.brass}"/>
  <stop offset="0.7" stop-color="#b9781f"/>
  <stop offset="1" stop-color="#7a4a12"/>
</linearGradient>
<linearGradient id="bb-copper" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#ffd2b3"/>
  <stop offset="0.45" stop-color="${PALETTE.copper}"/>
  <stop offset="1" stop-color="#9c3f16"/>
</linearGradient>
<radialGradient id="bb-face" cx="0.4" cy="0.35" r="0.7">
  <stop offset="0" stop-color="#fffaf0"/>
  <stop offset="1" stop-color="#e8d8b8"/>
</radialGradient>
<linearGradient id="bb-plate" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#4a2c1c"/>
  <stop offset="1" stop-color="#26150c"/>
</linearGradient>
<linearGradient id="bb-glass" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#c9fff8" stop-opacity="0.9"/>
  <stop offset="1" stop-color="${PALETTE.gauge}" stop-opacity="0.55"/>
</linearGradient>
<radialGradient id="bb-coin" cx="0.38" cy="0.32" r="0.75">
  <stop offset="0" stop-color="#fff6d6"/>
  <stop offset="0.4" stop-color="#ffd36b"/>
  <stop offset="0.85" stop-color="#d18a1f"/>
  <stop offset="1" stop-color="#8a5410"/>
</radialGradient>
<radialGradient id="bb-glow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="${PALETTE.brass}" stop-opacity="0.55"/>
  <stop offset="1" stop-color="${PALETTE.brass}" stop-opacity="0"/>
</radialGradient>
`;

const rim = `stroke="url(#bb-rim)" stroke-width="${RIM_LIGHT.key.strokeWidth}" stroke-linejoin="round"`;
const shadow = (inner: string) => `<g opacity="0.5" transform="translate(2.5 3.5)" fill="#050201">${inner}</g>`;

/** A gear outline with n teeth, centred at (cx, cy) */
function gear(cx: number, cy: number, r: number, teeth: number) {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * 0.8 : r;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** A low symbol: a riveted walnut plate with an engraved brass letter */
function plate(color: string, letter: string, size = 44) {
  return `
<rect x="16" y="14" width="68" height="72" rx="10" fill="url(#bb-plate)" ${rim}/>
<rect x="22" y="20" width="56" height="60" rx="6" fill="none" stroke="${color}" stroke-opacity="0.4" stroke-width="1.6"/>
<circle cx="22" cy="20" r="2.2" fill="url(#bb-brass)"/><circle cx="78" cy="20" r="2.2" fill="url(#bb-brass)"/>
<circle cx="22" cy="80" r="2.2" fill="url(#bb-brass)"/><circle cx="78" cy="80" r="2.2" fill="url(#bb-brass)"/>
<text x="50" y="${50 + size * 0.35}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" font-weight="700" fill="${color}" stroke="#2a1608" stroke-width="1.2">${letter}</text>`;
}

function label(word: string, color: string, width: number) {
  return `<rect x="${50 - width / 2}" y="80" width="${width}" height="15" rx="7.5" fill="${PALETTE.ink}" stroke="${color}" stroke-width="1.6"/>
<text x="50" y="91.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="900" fill="${color}">${word}</text>`;
}

export const SYMBOL_ART: Record<string, string> = {
  bb_watch: `
${shadow('<circle cx="50" cy="56" r="32"/>')}
<path d="M44 14 H56 L54 22 H46 Z" fill="url(#bb-brass)" ${rim}/>
<circle cx="50" cy="12" r="5" fill="none" stroke="url(#bb-brass)" stroke-width="3"/>
<circle cx="50" cy="56" r="32" fill="url(#bb-brass)" ${rim}/>
<circle cx="50" cy="56" r="25" fill="url(#bb-face)"/>
<g stroke="#3a1f14" stroke-width="2.2" stroke-linecap="round">
  <path d="M50 35 V39 M50 73 V77 M29 56 H33 M67 56 H71"/>
  <path d="M50 56 L50 42 M50 56 L61 62"/>
</g>
<circle cx="50" cy="56" r="2.6" fill="${PALETTE.copper}"/>
<path d="M30 40 C36 32 44 30 50 30" fill="none" stroke="#ffffff" stroke-opacity="0.7" stroke-width="2.4" stroke-linecap="round"/>`,

  bb_padlock: `
${shadow('<rect x="22" y="42" width="56" height="44" rx="8"/>')}
<path d="M32 44 V32 C32 14 68 14 68 32 V44" fill="none" stroke="url(#bb-copper)" stroke-width="8" stroke-linecap="round"/>
<rect x="22" y="42" width="56" height="44" rx="8" fill="url(#bb-copper)" ${rim}/>
<circle cx="50" cy="60" r="6" fill="#4a1d0a"/><path d="M47 62 H53 L52 74 H48 Z" fill="#4a1d0a"/>
<path d="M28 48 H72" stroke="#ffe0c8" stroke-opacity="0.6" stroke-width="2"/>`,

  bb_gears: `
${shadow(`<polygon points="${gear(40, 44, 26, 10)}"/>`)}
<polygon points="${gear(66, 68, 18, 8)}" fill="url(#bb-copper)" ${rim}/>
<circle cx="66" cy="68" r="6" fill="#4a1d0a"/>
<polygon points="${gear(40, 44, 26, 10)}" fill="url(#bb-brass)" ${rim}/>
<circle cx="40" cy="44" r="12" fill="#5a3410" stroke="#ffe2a8" stroke-opacity="0.6" stroke-width="1.6"/>
<circle cx="40" cy="44" r="4" fill="url(#bb-brass)"/>`,

  bb_hourglass: `
${shadow('<rect x="24" y="14" width="52" height="72" rx="4"/>')}
<rect x="22" y="12" width="56" height="8" rx="3" fill="url(#bb-brass)" ${rim}/>
<rect x="22" y="80" width="56" height="8" rx="3" fill="url(#bb-brass)" ${rim}/>
<path d="M30 20 C30 40 46 44 46 50 C46 56 30 60 30 80 H70 C70 60 54 56 54 50 C54 44 70 40 70 20 Z" fill="url(#bb-glass)" ${rim}/>
<path d="M36 30 H64 C62 40 52 44 50 48 C48 44 38 40 36 30 Z" fill="${PALETTE.brass}"/>
<path d="M50 52 V66 M34 78 C40 68 60 68 66 78 Z" fill="${PALETTE.brass}" stroke="${PALETTE.brass}" stroke-width="1.6"/>
<path d="M26 20 V80 M74 20 V80" stroke="url(#bb-brass)" stroke-width="3"/>`,

  bb_a: plate('#ffd36b', 'A'),
  bb_k: plate('#ff9d66', 'K'),
  bb_q: plate('#7ee0d4', 'Q'),
  bb_j: plate('#e7c6ff', 'J'),
  bb_ten: plate('#f5ead6', '10', 36),

  bb_wild: `
<circle cx="50" cy="48" r="46" fill="url(#bb-glow)"/>
${shadow(`<polygon points="${gear(50, 44, 32, 12)}"/>`)}
<polygon points="${gear(50, 44, 32, 12)}" fill="url(#bb-brass)" ${rim}/>
<circle cx="50" cy="44" r="21" fill="#2a1608" stroke="${PALETTE.brass}" stroke-width="2"/>
<circle cx="40" cy="44" r="9" fill="none" stroke="url(#bb-copper)" stroke-width="5"/>
<path d="M48 44 H66 M60 44 V51 M66 44 V53" fill="none" stroke="url(#bb-copper)" stroke-width="5" stroke-linecap="round"/>
${label('WILD', PALETTE.brass, 34)}`,

  bb_coin: `
${shadow('<circle cx="50" cy="50" r="38"/>')}
<circle cx="50" cy="50" r="38" fill="url(#bb-coin)" ${rim}/>
<circle cx="50" cy="50" r="31" fill="none" stroke="#8a5410" stroke-width="2" stroke-dasharray="3 3"/>
<circle cx="50" cy="50" r="26" fill="#e9a93a" fill-opacity="0.35"/>
<path d="M28 34 C34 24 44 20 52 20" fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round"/>`,

  bb_bell: `
<circle cx="50" cy="50" r="46" fill="${PALETTE.copper}" fill-opacity="0.16"/>
${shadow('<path d="M24 70 C26 44 32 26 50 24 C68 26 74 44 76 70 Z"/>')}
<path d="M44 16 C44 10 56 10 56 16 L56 22 H44 Z" fill="url(#bb-brass)" ${rim}/>
<path d="M22 72 C26 44 32 24 50 22 C68 24 74 44 78 72 Z" fill="url(#bb-brass)" ${rim}/>
<rect x="18" y="68" width="64" height="8" rx="4" fill="url(#bb-copper)" ${rim}/>
<circle cx="50" cy="82" r="6" fill="url(#bb-copper)"/>
<path d="M34 60 C36 42 40 32 48 28" fill="none" stroke="#ffffff" stroke-opacity="0.7" stroke-width="3" stroke-linecap="round"/>
<text x="50" y="60" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="900" fill="#3a1f14">x2</text>`,
};

/** The colour that carries each symbol at small sizes, used for readability checks and win outlines */
export const SYMBOL_KEY_COLOR: Record<string, string> = {
  bb_watch: '#ffe08a',
  bb_padlock: PALETTE.copper,
  bb_gears: '#f2b84b',
  bb_hourglass: PALETTE.gauge,
  bb_a: '#ffd36b',
  bb_k: '#ff9d66',
  bb_q: '#7ee0d4',
  bb_j: '#e7c6ff',
  bb_ten: PALETTE.steam,
  bb_wild: '#ffcf70',
  bb_coin: '#ffe6a3',
  bb_bell: '#ffb27a',
};

/** The value shown on a coin: a multiple of the bet, or a jackpot name */
export function coinText(value: number, label?: string) {
  if (label) return label;
  return `${value >= 100 ? Math.round(value) : +value.toFixed(2)}×`;
}

/** The coin with its value stamped in the coin value safe zone */
export function coinMarkup(value: number, label?: string) {
  const text = coinText(value, label);
  const jackpot = Boolean(label);
  const size = text.length >= 5 ? 14 : text.length === 4 ? 18 : 24;
  return `${SYMBOL_ART.bb_coin}
${jackpot ? `<circle cx="50" cy="50" r="27" fill="${label === 'MAJOR' ? '#7a1f3a' : label === 'MINOR' ? '#1f4f7a' : '#1f6a4a'}"/>` : ''}
<text x="50" y="${50 + size * 0.36}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${size}" font-weight="900" fill="${jackpot ? '#fff6d6' : '#3a1f08'}">${text}</text>`;
}
