// Master style sheet for Emberforge Coins: forged iron, glowing metal and carved runestones in a mountain foundry.
// Every symbol is drawn in a 100x100 box from these shared gradients, so the Board, the lobby poster and the
// exported sprite sheets all come from one source. The markup is static and written here, never built from outside data.

import { PALETTE, RIM_LIGHT } from './theme.ts';

export const MASTER_DEFS = `
<linearGradient id="ef-rim" x1="0" y1="1" x2="1" y2="0">
  <stop offset="0" stop-color="${RIM_LIGHT.key.color}"/>
  <stop offset="0.5" stop-color="${RIM_LIGHT.key.color}" stop-opacity="0.15"/>
  <stop offset="1" stop-color="${RIM_LIGHT.fill.color}" stop-opacity="${RIM_LIGHT.fill.opacity}"/>
</linearGradient>
<linearGradient id="ef-iron" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#d9e3ee"/>
  <stop offset="0.45" stop-color="${PALETTE.steel}"/>
  <stop offset="1" stop-color="#4a5868"/>
</linearGradient>
<linearGradient id="ef-hot" x1="0" y1="1" x2="0" y2="0">
  <stop offset="0" stop-color="#b8240f"/>
  <stop offset="0.5" stop-color="${PALETTE.molten}"/>
  <stop offset="1" stop-color="#ffe08a"/>
</linearGradient>
<linearGradient id="ef-wood" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#a8683a"/>
  <stop offset="1" stop-color="#5a2e14"/>
</linearGradient>
<radialGradient id="ef-stone" cx="0.4" cy="0.35" r="0.75">
  <stop offset="0" stop-color="#4a3a34"/>
  <stop offset="1" stop-color="#221815"/>
</radialGradient>
<radialGradient id="ef-coin" cx="0.4" cy="0.35" r="0.75">
  <stop offset="0" stop-color="#fff1b0"/>
  <stop offset="0.35" stop-color="${PALETTE.gold}"/>
  <stop offset="0.75" stop-color="${PALETTE.molten}"/>
  <stop offset="1" stop-color="#9a2a0c"/>
</radialGradient>
<radialGradient id="ef-glow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="${PALETTE.molten}" stop-opacity="0.6"/>
  <stop offset="1" stop-color="${PALETTE.molten}" stop-opacity="0"/>
</radialGradient>
`;

const rim = `stroke="url(#ef-rim)" stroke-width="${RIM_LIGHT.key.strokeWidth}" stroke-linejoin="round"`;
const shadow = (inner: string) => `<g opacity="0.5" transform="translate(2.5 3.5)" fill="#030100">${inner}</g>`;

function label(word: string, color: string, width: number) {
  return `<rect x="${50 - width / 2}" y="80" width="${width}" height="15" rx="7.5" fill="${PALETTE.ink}" stroke="${color}" stroke-width="1.6"/>
<text x="50" y="91.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="900" fill="${color}">${word}</text>`;
}

/** A low symbol: a rough runestone with a glowing carved rune */
function runestone(color: string, rune: string) {
  return `
<path d="M28 16 L70 12 L86 34 L82 78 L54 90 L20 80 L14 40 Z" fill="url(#ef-stone)" ${rim}/>
<path d="M30 24 L66 20 M18 46 L22 70" stroke="#ffffff" stroke-opacity="0.08" stroke-width="2"/>
<g fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.35">${rune}</g>
<g fill="none" stroke="${color}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">${rune}</g>`;
}

export const SYMBOL_ART: Record<string, string> = {
  ef_hammer: `
${shadow('<rect x="22" y="16" width="56" height="26" rx="4"/><rect x="45" y="40" width="10" height="46" rx="3"/>')}
<rect x="45" y="38" width="10" height="50" rx="3" fill="url(#ef-wood)" ${rim}/>
<path d="M45 70 H55 M45 76 H55" stroke="#3a1a08" stroke-width="2"/>
<path d="M20 18 H76 L82 24 V36 L76 42 H20 Z" fill="url(#ef-iron)" ${rim}/>
<path d="M60 18 H76 L82 24 V36 L76 42 H60 Z" fill="url(#ef-hot)" opacity="0.95"/>
<path d="M24 22 H56" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.4" stroke-linecap="round"/>`,

  ef_helm: `
${shadow('<path d="M20 60 C20 26 80 26 80 60 L76 84 L24 84 Z"/>')}
<path d="M50 10 L56 26 L44 26 Z" fill="url(#ef-hot)"/>
<path d="M20 58 C20 26 80 26 80 58 L76 84 L60 84 L58 62 L42 62 L40 84 L24 84 Z" fill="url(#ef-iron)" ${rim}/>
<path d="M30 52 H70 L66 58 H34 Z" fill="${PALETTE.ink}"/>
<path d="M50 30 V62" stroke="#4a5868" stroke-width="4"/>
<path d="M28 44 C30 34 38 30 46 30" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="26" cy="70" r="2" fill="${PALETTE.gold}"/><circle cx="74" cy="70" r="2" fill="${PALETTE.gold}"/>`,

  ef_shield: `
${shadow('<path d="M50 12 L82 22 C82 54 72 76 50 88 C28 76 18 54 18 22 Z"/>')}
<path d="M50 12 L82 22 C82 54 72 76 50 88 C28 76 18 54 18 22 Z" fill="url(#ef-wood)" ${rim}/>
<path d="M50 12 L82 22 C82 54 72 76 50 88 C28 76 18 54 18 22 Z" fill="none" stroke="url(#ef-iron)" stroke-width="5"/>
<circle cx="50" cy="46" r="13" fill="url(#ef-hot)" stroke="url(#ef-iron)" stroke-width="3"/>
<path d="M50 20 V33 M50 59 V80 M24 46 H37 M63 46 H76" stroke="url(#ef-iron)" stroke-width="4"/>`,

  ef_bellows: `
${shadow('<path d="M16 30 L66 20 L66 80 L16 70 Z"/>')}
<path d="M66 44 H84 L88 50 L84 56 H66 Z" fill="url(#ef-iron)" ${rim}/>
<path d="M14 30 L66 20 L66 80 L14 70 Z" fill="url(#ef-wood)" ${rim}/>
<path d="M22 36 L58 30 M22 50 L58 50 M22 64 L58 70" stroke="#ffcf9a" stroke-opacity="0.55" stroke-width="2.4"/>
<path d="M14 30 L6 26 M14 70 L6 74" stroke="url(#ef-iron)" stroke-width="4" stroke-linecap="round"/>
<path d="M88 42 C92 46 92 54 88 58" fill="none" stroke="${PALETTE.molten}" stroke-width="2.4" stroke-linecap="round"/>`,

  ef_rune_fire: runestone('#ff9b54', '<path d="M50 28 V74 M50 28 L36 44 M50 28 L64 44 M38 58 L62 58"/>'),
  ef_rune_stone: runestone('#e8d3c2', '<path d="M36 28 V74 M64 28 V74 M36 51 H64"/>'),
  ef_rune_wind: runestone('#8fe3ff', '<path d="M34 30 L50 50 L66 30 M50 50 V74"/>'),
  ef_rune_wave: runestone('#5ee0b0', '<path d="M32 40 L42 30 L52 40 L62 30 L70 38 M32 64 L42 54 L52 64 L62 54 L70 62"/>'),
  ef_rune_star: runestone('#ffd86b', '<path d="M50 26 V76 M30 38 L70 64 M30 64 L70 38"/>'),

  ef_wild: `
<circle cx="50" cy="48" r="46" fill="url(#ef-glow)"/>
${shadow('<path d="M50 10 C62 30 76 42 76 60 C76 76 64 84 50 84 C36 84 24 76 24 60 C24 42 38 30 50 10 Z"/>')}
<path d="M50 10 C62 30 76 42 76 60 C76 76 64 84 50 84 C36 84 24 76 24 60 C24 42 38 30 50 10 Z" fill="url(#ef-hot)" ${rim}/>
<path d="M50 34 C56 44 64 50 64 60 C64 70 58 74 50 74 C42 74 36 70 36 60 C36 50 44 44 50 34 Z" fill="#ffe08a"/>
<path d="M40 30 C36 40 32 46 32 54" fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round"/>
${label('WILD', PALETTE.molten, 34)}`,

  ef_coin: `
<circle cx="50" cy="50" r="44" fill="url(#ef-glow)"/>
${shadow('<polygon points="50,12 82,30 82,70 50,88 18,70 18,30"/>')}
<polygon points="50,12 82,30 82,70 50,88 18,70 18,30" fill="url(#ef-coin)" ${rim}/>
<polygon points="50,20 75,34 75,66 50,80 25,66 25,34" fill="none" stroke="#9a2a0c" stroke-width="2"/>
<path d="M26 32 L50 18" stroke="#ffffff" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round"/>`,

  ef_anvil: `
<circle cx="50" cy="52" r="44" fill="${PALETTE.steel}" fill-opacity="0.15"/>
${shadow('<path d="M12 34 H78 C78 46 68 52 60 54 L64 76 H36 L40 54 C30 52 22 46 12 34 Z"/>')}
<path d="M10 32 H80 C80 44 70 52 60 54 L64 74 H36 L40 54 C30 52 20 44 10 32 Z" fill="url(#ef-iron)" ${rim}/>
<rect x="28" y="74" width="44" height="8" rx="2" fill="#4a5868" ${rim}/>
<path d="M18 36 H74" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.4" stroke-linecap="round"/>
<path d="M50 10 V22 M40 14 L46 24 M60 14 L54 24" stroke="${PALETTE.gold}" stroke-width="3" stroke-linecap="round"/>`,

  ef_crucible: `
<circle cx="50" cy="52" r="44" fill="${PALETTE.ember}" fill-opacity="0.16"/>
${shadow('<path d="M18 30 H82 L74 82 H26 Z"/>')}
<path d="M18 30 H82 L74 82 H26 Z" fill="url(#ef-iron)" ${rim}/>
<ellipse cx="50" cy="30" rx="32" ry="8" fill="url(#ef-hot)" ${rim}/>
<path d="M30 30 C34 22 40 26 44 20 C48 26 56 18 58 26 C62 22 68 26 70 30 Z" fill="#ffe08a"/>
<path d="M14 40 L22 40 M78 40 L86 40" stroke="url(#ef-iron)" stroke-width="5" stroke-linecap="round"/>
<path d="M30 44 L34 74" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2.4" stroke-linecap="round"/>`,
};

/** The colour that carries each symbol at small sizes, used for readability checks and win outlines */
export const SYMBOL_KEY_COLOR: Record<string, string> = {
  ef_hammer: '#c9d6e4',
  ef_helm: PALETTE.steel,
  ef_shield: '#e0a070',
  ef_bellows: '#d89a6a',
  ef_rune_fire: '#ff9b54',
  ef_rune_stone: '#e8d3c2',
  ef_rune_wind: '#8fe3ff',
  ef_rune_wave: '#5ee0b0',
  ef_rune_star: '#ffd86b',
  ef_wild: PALETTE.molten,
  ef_coin: PALETTE.gold,
  ef_anvil: '#dfe8f2',
  ef_crucible: '#ff7a5c',
};

export function coinText(value: number) {
  return `${value >= 100 ? Math.round(value) : +value.toFixed(2)}×`;
}

/** A token with its value stamped in the coin value safe zone. Anvils and crucibles show their value on a plate. */
export function tokenMarkup(kind: 'coin' | 'anvil' | 'crucible', value: number) {
  const text = coinText(value);
  const size = text.length >= 6 ? 14 : text.length >= 4 ? 18 : 23;
  if (kind === 'coin') {
    return `${SYMBOL_ART.ef_coin}<text x="50" y="${50 + size * 0.36}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${size}" font-weight="900" fill="#3a0f02">${text}</text>`;
  }
  const art = kind === 'anvil' ? SYMBOL_ART.ef_anvil : SYMBOL_ART.ef_crucible;
  return `${art}<rect x="24" y="${kind === 'anvil' ? 40 : 46}" width="52" height="20" rx="6" fill="${PALETTE.ink}" stroke="${PALETTE.gold}" stroke-width="1.6"/>
<text x="50" y="${kind === 'anvil' ? 55 : 61}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${value ? Math.min(size, 15) : 10}" font-weight="900" fill="${PALETTE.gold}">${value ? text : 'COLLECT'}</text>`;
}
