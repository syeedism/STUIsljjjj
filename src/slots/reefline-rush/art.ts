// Master style sheet for Reefline Rush. Every symbol is drawn in a 100x100 box from these shared gradients,
// so the Board, the lobby poster and the exported sprite sheets all come from one source.
// The markup is static and written here, never built from outside data.

import { PALETTE, RIM_LIGHT } from './theme.ts';

export const MASTER_DEFS = `
<linearGradient id="rr-rim" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="${RIM_LIGHT.key.color}"/>
  <stop offset="0.5" stop-color="${RIM_LIGHT.key.color}" stop-opacity="0.15"/>
  <stop offset="1" stop-color="${RIM_LIGHT.fill.color}" stop-opacity="${RIM_LIGHT.fill.opacity}"/>
</linearGradient>
<radialGradient id="rr-disc" cx="0.4" cy="0.3" r="0.75">
  <stop offset="0" stop-color="#16507a"/>
  <stop offset="1" stop-color="#082a46"/>
</radialGradient>
<linearGradient id="rr-turtle-shell" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#b8f5a0"/>
  <stop offset="0.55" stop-color="#3fbf6a"/>
  <stop offset="1" stop-color="#1d6e43"/>
</linearGradient>
<linearGradient id="rr-seahorse-body" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#ffe29a"/>
  <stop offset="0.6" stop-color="#ffb02e"/>
  <stop offset="1" stop-color="#d1661b"/>
</linearGradient>
<linearGradient id="rr-angel-body" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#d7f3ff"/>
  <stop offset="0.5" stop-color="#5cc8ff"/>
  <stop offset="1" stop-color="#2a6fd6"/>
</linearGradient>
<radialGradient id="rr-star-body" cx="0.45" cy="0.4" r="0.6">
  <stop offset="0" stop-color="#ffd3c4"/>
  <stop offset="0.5" stop-color="${PALETTE.coral}"/>
  <stop offset="1" stop-color="#c93d2a"/>
</radialGradient>
<radialGradient id="rr-pearl" cx="0.38" cy="0.32" r="0.7">
  <stop offset="0" stop-color="#ffffff"/>
  <stop offset="0.45" stop-color="#f1e8ff"/>
  <stop offset="0.8" stop-color="#c7b6f2"/>
  <stop offset="1" stop-color="#8f7bd6"/>
</radialGradient>
<radialGradient id="rr-pearl-glow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="${PALETTE.aqua}" stop-opacity="0.6"/>
  <stop offset="1" stop-color="${PALETTE.aqua}" stop-opacity="0"/>
</radialGradient>
<linearGradient id="rr-clam" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#ffd0e0"/>
  <stop offset="1" stop-color="#e2668f"/>
</linearGradient>
<linearGradient id="rr-wood" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#b8743f"/>
  <stop offset="1" stop-color="#6b3a1c"/>
</linearGradient>
<radialGradient id="rr-gold" cx="0.5" cy="0.6" r="0.6">
  <stop offset="0" stop-color="#fff6c4"/>
  <stop offset="0.5" stop-color="${PALETTE.sun}"/>
  <stop offset="1" stop-color="#d99a1b"/>
</radialGradient>
`;

const rim = `stroke="url(#rr-rim)" stroke-width="${RIM_LIGHT.key.strokeWidth}" stroke-linejoin="round"`;
const shadow = (path: string) => `<g opacity="0.45" transform="translate(2.5 3.5)" fill="#010a14">${path}</g>`;

/** A dark pill with a bright word, kept at the bottom of the symbol box */
function label(word: string, color: string, width: number) {
  return `<rect x="${50 - width / 2}" y="80" width="${width}" height="15" rx="7.5" fill="${PALETTE.ink}" stroke="${color}" stroke-width="1.6"/>
<text x="50" y="91.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="900" fill="${color}">${word}</text>`;
}

/** A low symbol: a deep-water disc with a bright shell or plant on it */
function medallion(color: string, glyph: string) {
  return `
<circle cx="50" cy="50" r="38" fill="url(#rr-disc)" ${rim}/>
<circle cx="50" cy="50" r="31" fill="none" stroke="${color}" stroke-opacity="0.35" stroke-width="2"/>
<circle cx="36" cy="30" r="3" fill="#ffffff" fill-opacity="0.25"/><circle cx="66" cy="72" r="2" fill="#ffffff" fill-opacity="0.18"/>
<g fill="${color}" stroke="#ffffff" stroke-opacity="0.4" stroke-width="1.2" stroke-linejoin="round">${glyph}</g>`;
}

const TURTLE_SHELL = 'M50 24 C70 24 80 40 80 54 C80 68 66 78 50 78 C34 78 20 68 20 54 C20 40 30 24 50 24 Z';
const SEAHORSE =
  'M44 14 C56 12 64 20 62 30 L72 32 L62 38 C66 46 66 56 60 64 C56 70 58 78 64 82 C58 88 46 86 46 76 C46 68 52 62 50 54 C48 48 40 46 38 38 C36 28 36 18 44 14 Z';
const ANGEL = 'M20 50 C30 34 46 30 58 36 L70 14 L66 40 C72 44 76 48 78 50 C76 52 72 56 66 60 L70 86 L58 64 C46 70 30 66 20 50 Z';
const STAR = 'M50 10 L60 38 L90 40 L66 58 L74 88 L50 70 L26 88 L34 58 L10 40 L40 38 Z';

export const SYMBOL_ART: Record<string, string> = {
  rr_turtle: `
${shadow(`<path d="${TURTLE_SHELL}"/>`)}
<path d="M30 34 L16 22 L22 40 Z M70 34 L86 24 L78 42 Z M32 72 L20 86 L38 78 Z M68 72 L80 86 L62 78 Z" fill="#7fd99a" ${rim}/>
<ellipse cx="50" cy="20" rx="9" ry="8" fill="#9be6a9" ${rim}/>
<circle cx="46" cy="18" r="1.8" fill="${PALETTE.ink}"/><circle cx="54" cy="18" r="1.8" fill="${PALETTE.ink}"/>
<path d="${TURTLE_SHELL}" fill="url(#rr-turtle-shell)" ${rim}/>
<path d="M50 36 L60 44 L60 58 L50 66 L40 58 L40 44 Z" fill="#2c8f55" stroke="#d6ffc4" stroke-opacity="0.6" stroke-width="1.6"/>
<path d="M40 44 L28 40 M60 44 L72 40 M40 58 L28 64 M60 58 L72 64 M50 36 V26 M50 66 V77" stroke="#d6ffc4" stroke-opacity="0.55" stroke-width="1.6"/>
<path d="M32 34 C38 28 46 27 50 27" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2" stroke-linecap="round"/>`,

  rr_seahorse: `
${shadow(`<path d="${SEAHORSE}"/>`)}
<path d="M40 30 C30 32 28 42 34 48 C30 40 34 34 40 30 Z" fill="#ffcf6b" ${rim}/>
<path d="${SEAHORSE}" fill="url(#rr-seahorse-body)" ${rim}/>
<circle cx="52" cy="24" r="3.4" fill="${PALETTE.ink}"/><circle cx="51" cy="23" r="1.1" fill="#ffffff"/>
<path d="M48 40 H58 M48 48 H60 M50 56 H60 M52 64 H58" stroke="#c4511a" stroke-width="2" stroke-linecap="round" stroke-opacity="0.7"/>
<path d="M42 16 L40 8 L46 13 L48 6 L50 13" fill="#ffe29a" ${rim}/>`,

  rr_angelfish: `
${shadow(`<path d="${ANGEL}"/>`)}
<path d="${ANGEL}" fill="url(#rr-angel-body)" ${rim}/>
<path d="M40 36 C44 44 44 58 40 66 M52 34 C56 44 56 58 52 68" stroke="${PALETTE.ink}" stroke-width="3.2" stroke-opacity="0.7" fill="none"/>
<path d="M78 50 L90 40 L88 50 L90 60 Z" fill="#ffd166" ${rim}/>
<circle cx="28" cy="48" r="3" fill="${PALETTE.ink}"/><circle cx="27.4" cy="47" r="1" fill="#ffffff"/>
<path d="M58 36 L70 14 L64 38 Z" fill="#ffffff" fill-opacity="0.3"/>`,

  rr_starfish: `
${shadow(`<path d="${STAR}"/>`)}
<path d="${STAR}" fill="url(#rr-star-body)" ${rim}/>
<g fill="#ffe3d6" fill-opacity="0.85">
  <circle cx="50" cy="24" r="2.4"/><circle cx="50" cy="34" r="2.4"/><circle cx="72" cy="44" r="2.4"/><circle cx="62" cy="48" r="2.4"/>
  <circle cx="66" cy="76" r="2.4"/><circle cx="58" cy="62" r="2.4"/><circle cx="34" cy="76" r="2.4"/><circle cx="42" cy="62" r="2.4"/>
  <circle cx="28" cy="44" r="2.4"/><circle cx="38" cy="48" r="2.4"/><circle cx="50" cy="52" r="3.2"/>
</g>`,

  rr_conch: medallion('#ffb3c7', '<path d="M30 66 C24 50 34 30 54 26 C68 24 76 34 72 44 C70 52 62 52 60 46 C66 60 56 72 42 72 C36 72 32 70 30 66 Z"/><path d="M40 60 C46 52 56 46 66 42 M36 52 C42 46 48 42 56 38 M60 34 C64 36 66 40 64 44" fill="none" stroke="#7a2241" stroke-width="2.2"/><path d="M28 66 L22 74 L34 70 Z"/>'),
  rr_scallop: medallion('#ffd166', '<path d="M50 70 L28 44 C30 30 40 24 50 24 C60 24 70 30 72 44 Z"/><path d="M50 70 L36 32 M50 70 L50 26 M50 70 L64 32" fill="none" stroke="#7a4c00" stroke-width="2"/><path d="M44 70 H56 L52 76 H48 Z"/>'),
  rr_dollar: medallion('#e9e4ff', '<circle cx="50" cy="50" r="22"/><path d="M50 32 C54 40 54 46 50 50 C46 46 46 40 50 32 Z M67 44 C60 48 55 50 50 50 C54 46 60 43 67 44 Z M61 66 C56 60 53 55 50 50 C55 53 59 59 61 66 Z M39 66 C41 59 45 53 50 50 C47 55 44 60 39 66 Z M33 44 C40 43 46 46 50 50 C45 50 40 48 33 44 Z" fill="#5a4b9c" stroke="none"/>'),
  rr_coral: medallion('#ff8f70', '<path d="M46 74 L46 54 C40 50 32 44 32 32 L38 32 C38 40 42 44 46 46 L46 30 L52 30 L52 44 C56 42 60 38 60 28 L66 28 C66 42 58 50 52 54 L52 74 Z"/>'),
  rr_kelp: medallion('#5ee08a', '<path d="M42 76 C34 62 46 54 40 42 C36 34 40 26 46 22 C44 30 48 36 52 44 C58 56 48 64 50 76 Z"/><path d="M54 76 C52 64 60 58 58 48 C64 54 64 64 60 76 Z"/>'),

  rr_pearl: `
<circle cx="50" cy="50" r="46" fill="url(#rr-pearl-glow)"/>
${shadow('<path d="M14 58 C14 80 86 80 86 58 Z"/>')}
<path d="M14 58 C14 80 86 80 86 58 Z" fill="url(#rr-clam)" ${rim}/>
<path d="M14 58 C18 28 82 28 86 58 C70 50 30 50 14 58 Z" fill="url(#rr-clam)" fill-opacity="0.85" ${rim}/>
<path d="M28 44 L34 56 M42 38 L44 54 M58 38 L56 54 M72 44 L66 56" stroke="#a63a63" stroke-width="1.6" stroke-opacity="0.6"/>
<circle cx="50" cy="56" r="15" fill="url(#rr-pearl)" stroke="#ffffff" stroke-width="1.5"/>
<circle cx="45" cy="51" r="4" fill="#ffffff" fill-opacity="0.9"/>
${label('WILD', PALETTE.aqua, 34)}`,

  rr_chest: `
<circle cx="50" cy="52" r="44" fill="${PALETTE.sun}" fill-opacity="0.14"/>
${shadow('<rect x="16" y="40" width="68" height="42" rx="6"/>')}
<path d="M18 44 C18 24 82 24 82 44 Z" fill="url(#rr-wood)" ${rim}/>
<path d="M22 42 C30 32 70 32 78 42" fill="url(#rr-gold)" fill-opacity="0.9"/>
<circle cx="34" cy="38" r="5" fill="url(#rr-gold)"/><circle cx="50" cy="35" r="6" fill="url(#rr-gold)"/><circle cx="66" cy="38" r="5" fill="url(#rr-gold)"/>
<rect x="16" y="44" width="68" height="38" rx="6" fill="url(#rr-wood)" ${rim}/>
<path d="M16 56 H84 M30 44 V82 M70 44 V82" stroke="${PALETTE.sun}" stroke-width="3.2"/>
<rect x="43" y="52" width="14" height="14" rx="3" fill="url(#rr-gold)" stroke="#7a4c00" stroke-width="1.4"/>
${label('BONUS', PALETTE.sun, 44)}`,
};

/** The colour that carries each symbol at small sizes, used for readability checks and win outlines */
export const SYMBOL_KEY_COLOR: Record<string, string> = {
  rr_turtle: '#6fe08f',
  rr_seahorse: '#ffb02e',
  rr_angelfish: '#5cc8ff',
  rr_starfish: PALETTE.coral,
  rr_conch: '#ffb3c7',
  rr_scallop: PALETTE.sun,
  rr_dollar: '#e9e4ff',
  rr_coral: '#ff8f70',
  rr_kelp: '#a3f0b8',
  rr_pearl: PALETTE.aqua,
  rr_chest: '#ffe9a8',
};

export function standaloneSymbol(id: string, size = 96) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><defs>${MASTER_DEFS}</defs>${SYMBOL_ART[id]}</svg>`;
}
