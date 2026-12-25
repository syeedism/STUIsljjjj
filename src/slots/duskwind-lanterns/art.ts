// Master style sheet for Duskwind Lanterns. Every symbol is drawn in a 100x100 box from these shared gradients,
// so the Board, the lobby poster and the exported sprite sheets all come from one source.
// The markup is static and written here, never built from outside data.

import { PALETTE, RIM_LIGHT } from './theme.ts';

/** Shared defs: rim lights, glows and body gradients. Rendered once per page by the Board. */
export const MASTER_DEFS = `
<linearGradient id="dl-rim" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="${RIM_LIGHT.key.color}"/>
  <stop offset="0.5" stop-color="${RIM_LIGHT.key.color}" stop-opacity="0.15"/>
  <stop offset="1" stop-color="${RIM_LIGHT.fill.color}" stop-opacity="${RIM_LIGHT.fill.opacity}"/>
</linearGradient>
<radialGradient id="dl-glow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="${PALETTE.amber}" stop-opacity="0.55"/>
  <stop offset="1" stop-color="${PALETTE.amber}" stop-opacity="0"/>
</radialGradient>
<radialGradient id="dl-lantern-body" cx="0.45" cy="0.6" r="0.65">
  <stop offset="0" stop-color="#fff4d6"/>
  <stop offset="0.45" stop-color="${PALETTE.amber}"/>
  <stop offset="1" stop-color="#e0702a"/>
</radialGradient>
<linearGradient id="dl-kite-body" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#ffb199"/>
  <stop offset="0.5" stop-color="${PALETTE.ember}"/>
  <stop offset="1" stop-color="#c2331f"/>
</linearGradient>
<linearGradient id="dl-moth-body" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#d5fff8"/>
  <stop offset="1" stop-color="#2bb5a8"/>
</linearGradient>
<linearGradient id="dl-crane-body" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#e4dbff"/>
  <stop offset="1" stop-color="#7c5cf0"/>
</linearGradient>
<linearGradient id="dl-koi-body" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#fff1e6"/>
  <stop offset="0.6" stop-color="#fb923c"/>
  <stop offset="1" stop-color="#e2502a"/>
</linearGradient>
<radialGradient id="dl-disc" cx="0.4" cy="0.35" r="0.7">
  <stop offset="0" stop-color="#3a2f7a"/>
  <stop offset="1" stop-color="#1a1446"/>
</radialGradient>
<linearGradient id="dl-chime-body" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#ffd1df"/>
  <stop offset="0.5" stop-color="${PALETTE.rose}"/>
  <stop offset="1" stop-color="#c94376"/>
</linearGradient>
<filter id="dl-soft" x="-30%" y="-30%" width="160%" height="160%">
  <feGaussianBlur stdDeviation="2.4"/>
</filter>
`;

const rim = `stroke="url(#dl-rim)" stroke-width="${RIM_LIGHT.key.strokeWidth}" stroke-linejoin="round"`;
const shadow = (path: string) => `<g opacity="0.45" transform="translate(2.5 3.5)" fill="#05030f">${path}</g>`;

/** A low symbol: a midnight disc with a bright glyph */
function medallion(color: string, glyph: string) {
  return `
<circle cx="50" cy="50" r="38" fill="url(#dl-disc)" ${rim}/>
<circle cx="50" cy="50" r="31" fill="none" stroke="${color}" stroke-opacity="0.35" stroke-width="2"/>
<g fill="${color}" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.2" stroke-linejoin="round">${glyph}</g>`;
}

const KITE = 'M50 12 L80 46 L50 72 L20 46 Z';
const MOTH_WINGS =
  'M50 46 C38 22 16 20 14 36 C12 50 26 56 40 54 C26 60 22 76 34 80 C44 83 48 68 50 60 C52 68 56 83 66 80 C78 76 74 60 60 54 C74 56 88 50 86 36 C84 20 62 22 50 46 Z';
const CRANE_BODY = 'M36 62 L56 52 L74 62 L52 74 Z';
const CRANE_WING_L = 'M42 60 L26 18 L60 54 Z';
const CRANE_WING_R = 'M54 54 L80 14 L68 60 Z';
const CRANE_NECK = 'M38 64 L18 36 L24 33 L46 60 Z';
const CRANE_TAIL = 'M68 62 L90 46 L74 68 Z';
const CRANE = [CRANE_BODY, CRANE_WING_L, CRANE_WING_R, CRANE_NECK, CRANE_TAIL].join(' ');
const KOI =
  'M18 52 C26 34 52 28 70 40 C76 44 80 48 82 52 C80 56 76 60 70 64 C52 76 26 70 18 52 Z';
const LANTERN = 'M27 24 Q50 13 73 24 L77 66 Q50 79 23 66 Z';

export const SYMBOL_ART: Record<string, string> = {
  dl_kite: `
${shadow(`<path d="${KITE}"/>`)}
<path d="M50 72 C46 80 56 84 50 90" fill="none" stroke="${PALETTE.amber}" stroke-width="3" stroke-linecap="round"/>
<path d="M47 80 l-6 2 M53 86 l6 1" stroke="${PALETTE.rose}" stroke-width="3" stroke-linecap="round"/>
<path d="${KITE}" fill="url(#dl-kite-body)" ${rim}/>
<path d="M50 12 V72 M20 46 H80" stroke="#7a1d10" stroke-width="2.4" stroke-opacity="0.75"/>
<path d="M50 24 L68 46 L50 62 L32 46 Z" fill="#ffd89a" fill-opacity="0.35"/>`,

  dl_moth: `
${shadow(`<path d="${MOTH_WINGS}"/>`)}
<path d="${MOTH_WINGS}" fill="url(#dl-moth-body)" ${rim}/>
<circle cx="30" cy="38" r="6" fill="${PALETTE.night}"/><circle cx="30" cy="38" r="2.6" fill="${PALETTE.amber}"/>
<circle cx="70" cy="38" r="6" fill="${PALETTE.night}"/><circle cx="70" cy="38" r="2.6" fill="${PALETTE.amber}"/>
<ellipse cx="50" cy="54" rx="4" ry="16" fill="#0f3b38"/>
<path d="M48 40 C44 30 40 28 36 26 M52 40 C56 30 60 28 64 26" fill="none" stroke="#0f3b38" stroke-width="2" stroke-linecap="round"/>`,

  dl_crane: `
${shadow(`<path d="${CRANE}"/>`)}
<path d="${CRANE_WING_R}" fill="#8b6cf3" ${rim}/>
<path d="${CRANE_TAIL}" fill="#8b6cf3" ${rim}/>
<path d="${CRANE_BODY}" fill="url(#dl-crane-body)" ${rim}/>
<path d="${CRANE_NECK}" fill="url(#dl-crane-body)" ${rim}/>
<path d="M18 36 L8 40 L22 34 Z" fill="${PALETTE.amber}"/>
<path d="${CRANE_WING_L}" fill="url(#dl-crane-body)" ${rim}/>
<path d="M42 60 L26 18 L50 50 Z" fill="#ffffff" fill-opacity="0.3"/>
<path d="M36 62 L56 52 L52 74 Z" fill="#4c2fb8" fill-opacity="0.35"/>`,

  dl_koi: `
${shadow(`<path d="${KOI}"/>`)}
<path d="M80 52 L94 38 L90 52 L94 66 Z" fill="#e2502a" ${rim}/>
<path d="${KOI}" fill="url(#dl-koi-body)" ${rim}/>
<path d="M40 36 C48 44 48 58 40 68 C54 62 58 46 52 34 Z" fill="${PALETTE.ember}" fill-opacity="0.8"/>
<path d="M56 64 l8 12 l4 -12 Z" fill="#fb923c"/>
<circle cx="28" cy="48" r="3.2" fill="${PALETTE.night}"/><circle cx="27" cy="47" r="1" fill="#ffffff"/>`,

  dl_star: medallion('#facc15', '<path d="M50 26 L56 43 L74 44 L60 55 L65 73 L50 63 L35 73 L40 55 L26 44 L44 43 Z"/>'),
  dl_moon: medallion('#d8b4fe', '<path d="M60 26 A26 26 0 1 0 60 74 A20 20 0 1 1 60 26 Z"/>'),
  dl_cloud: medallion(
    '#7cc4ff',
    '<path d="M30 64 C20 64 20 50 30 50 C30 38 46 36 50 44 C54 34 72 36 70 50 C80 50 80 64 70 64 Z"/>'
  ),
  dl_wave: medallion(
    '#34e0c8',
    '<path d="M24 58 C30 44 40 44 44 54 C48 64 58 64 62 52 C66 40 76 40 78 50 L78 66 L24 66 Z"/>'
  ),
  dl_leaf: medallion(
    '#6ee787',
    '<path d="M28 70 C26 44 44 26 74 28 C74 56 56 74 28 70 Z"/><path d="M30 68 L62 38" fill="none" stroke="#14532d" stroke-width="2.6"/>'
  ),

  dl_lantern: `
<circle cx="50" cy="50" r="46" fill="url(#dl-glow)"/>
${shadow(`<path d="${LANTERN}"/>`)}
<path d="${LANTERN}" fill="url(#dl-lantern-body)" ${rim}/>
<path d="M40 20 L37 70 M60 20 L63 70" stroke="#c2581f" stroke-width="1.6" stroke-opacity="0.6"/>
<ellipse cx="50" cy="72" rx="17" ry="4.5" fill="#7a3410"/>
<path d="M50 84 C44 76 47 70 50 66 C53 70 56 76 50 84 Z" fill="#fff4d6"/>
<text x="50" y="52" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="900" fill="${PALETTE.ink}">WILD</text>`,

  dl_chime: `
<circle cx="50" cy="50" r="44" fill="${PALETTE.rose}" fill-opacity="0.12"/>
${shadow(`<rect x="22" y="18" width="56" height="8" rx="4"/>`)}
<path d="M50 6 V18 M30 26 V30 M50 26 V30 M70 26 V30" stroke="#ffd1df" stroke-width="2.4"/>
<rect x="22" y="16" width="56" height="9" rx="4.5" fill="url(#dl-chime-body)" ${rim}/>
<g fill="url(#dl-chime-body)" ${rim}>
  <rect x="25" y="30" width="11" height="40" rx="5.5"/>
  <rect x="44.5" y="30" width="11" height="52" rx="5.5"/>
  <rect x="64" y="30" width="11" height="34" rx="5.5"/>
</g>
<path d="M50 82 V88" stroke="#ffd1df" stroke-width="2"/>
<path d="M43 88 H57 L50 97 Z" fill="${PALETTE.amber}"/>`,
};

/** The colour that carries each symbol at small sizes, used for readability checks and win outlines */
export const SYMBOL_KEY_COLOR: Record<string, string> = {
  dl_kite: PALETTE.ember,
  dl_moth: '#5eead4',
  dl_crane: PALETTE.violet,
  dl_koi: '#fb923c',
  dl_star: '#facc15',
  dl_moon: '#d8b4fe',
  dl_cloud: '#7cc4ff',
  dl_wave: '#34e0c8',
  dl_leaf: '#6ee787',
  dl_lantern: PALETTE.amber,
  dl_chime: PALETTE.rose,
};

/** A lantern's multiplier badge, placed in the badge safe zone */
export function badgeMarkup(mult: number) {
  return `<g><rect x="64" y="4" width="32" height="22" rx="11" fill="${PALETTE.ink}" stroke="${PALETTE.amber}" stroke-width="2"/>
<text x="80" y="20.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" font-weight="900" fill="${PALETTE.amber}">x${mult}</text></g>`;
}

/** A whole standalone SVG for one symbol, used by the sprite export */
export function standaloneSymbol(id: string, size = 96, mult?: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><defs>${MASTER_DEFS}</defs>${SYMBOL_ART[id]}${
    mult ? badgeMarkup(mult) : ''
  }</svg>`;
}

/** The lantern without its WILD label, for posters and backgrounds */
export const LANTERN_PLAIN = SYMBOL_ART.dl_lantern.replace(/<text[\s\S]*?<\/text>/, '');
