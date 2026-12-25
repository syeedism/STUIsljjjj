// Master style sheet for Frostvein Ways: low-poly animals cut from ice, frosted runes and aurora crystals.
// Every symbol is drawn in a 100x100 box from these shared gradients, so the Board, the lobby poster and the
// exported sprite sheets all come from one source. The markup is static and written here, never built from outside data.

import { PALETTE, RIM_LIGHT } from './theme.ts';

export const MASTER_DEFS = `
<linearGradient id="fv-rim" x1="1" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="${RIM_LIGHT.key.color}"/>
  <stop offset="0.5" stop-color="${RIM_LIGHT.key.color}" stop-opacity="0.15"/>
  <stop offset="1" stop-color="${RIM_LIGHT.fill.color}" stop-opacity="${RIM_LIGHT.fill.opacity}"/>
</linearGradient>
<radialGradient id="fv-disc" cx="0.6" cy="0.3" r="0.8">
  <stop offset="0" stop-color="#1f4778"/>
  <stop offset="1" stop-color="#0a1c3c"/>
</radialGradient>
<linearGradient id="fv-ice" x1="1" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#ffffff"/>
  <stop offset="0.45" stop-color="#bfe9ff"/>
  <stop offset="1" stop-color="#4f8fd6"/>
</linearGradient>
<linearGradient id="fv-aurora" x1="0" y1="1" x2="1" y2="0">
  <stop offset="0" stop-color="#5cffc2"/>
  <stop offset="0.5" stop-color="#58d7ff"/>
  <stop offset="1" stop-color="#b18cff"/>
</linearGradient>
<radialGradient id="fv-glow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="${PALETTE.aurora}" stop-opacity="0.55"/>
  <stop offset="1" stop-color="${PALETTE.aurora}" stop-opacity="0"/>
</radialGradient>
`;

const rim = `stroke="url(#fv-rim)" stroke-width="${RIM_LIGHT.key.strokeWidth}" stroke-linejoin="round"`;
const shadow = (path: string) => `<g opacity="0.45" transform="translate(-2.5 3.5)" fill="#01040c">${path}</g>`;
/** Facets: each polygon gets a lighter or darker shade of the animal's colour, like cut ice */
const facet = (points: string, fill: string, opacity = 1) => `<polygon points="${points}" fill="${fill}" fill-opacity="${opacity}"/>`;

function label(word: string, color: string, width: number) {
  return `<rect x="${50 - width / 2}" y="80" width="${width}" height="15" rx="7.5" fill="${PALETTE.ink}" stroke="${color}" stroke-width="1.6"/>
<text x="50" y="91.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="900" fill="${color}">${word}</text>`;
}

function medallion(color: string, glyph: string) {
  return `
<polygon points="50,12 83,31 83,69 50,88 17,69 17,31" fill="url(#fv-disc)" ${rim}/>
<polygon points="50,19 77,35 77,65 50,81 23,65 23,35" fill="none" stroke="${color}" stroke-opacity="0.35" stroke-width="2"/>
<g fill="${color}" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1.2" stroke-linejoin="round">${glyph}</g>`;
}

const OWL = '50,14 74,26 80,52 70,80 50,88 30,80 20,52 26,26';
const FOX = '20,20 38,38 62,38 80,20 78,52 50,86 22,52';
const ELK_HEAD = '40,42 60,42 64,62 54,86 46,86 36,62';
const HARE = '38,10 46,40 54,40 62,10 66,44 72,64 50,88 28,64 34,44';

export const SYMBOL_ART: Record<string, string> = {
  fv_owl: `
${shadow(`<polygon points="${OWL}"/>`)}
<polygon points="${OWL}" fill="#c9b8ff" ${rim}/>
${facet('50,14 74,26 50,40', '#e6dcff')}
${facet('50,14 26,26 50,40', '#b39dff')}
${facet('20,52 50,58 30,80', '#8d73e8')}
${facet('80,52 50,58 70,80', '#a48bf5')}
${facet('30,80 50,58 70,80 50,88', '#7a5fd6')}
<circle cx="38" cy="42" r="10" fill="#f2f8ff"/><circle cx="62" cy="42" r="10" fill="#f2f8ff"/>
<circle cx="38" cy="42" r="5" fill="${PALETTE.ink}"/><circle cx="62" cy="42" r="5" fill="${PALETTE.ink}"/>
<circle cx="36.5" cy="40.5" r="1.6" fill="#ffffff"/><circle cx="60.5" cy="40.5" r="1.6" fill="#ffffff"/>
<polygon points="46,50 54,50 50,60" fill="#ffd27a"/>
<polygon points="26,26 20,12 34,22" fill="#e6dcff" ${rim}/><polygon points="74,26 80,12 66,22" fill="#e6dcff" ${rim}/>`,

  fv_fox: `
${shadow(`<polygon points="${FOX}"/>`)}
<polygon points="${FOX}" fill="#ff9a5c" ${rim}/>
${facet('20,20 38,38 22,52', '#ffbe8f')}
${facet('80,20 62,38 78,52', '#e8763a')}
${facet('38,38 62,38 50,56', '#ffb27a')}
${facet('22,52 50,56 50,86', '#fff1e6')}
${facet('78,52 50,56 50,86', '#e9dcd2')}
<polygon points="26,26 34,36 26,42" fill="#5a2a14"/><polygon points="74,26 66,36 74,42" fill="#5a2a14"/>
<polygon points="36,50 44,52 38,55" fill="${PALETTE.ink}"/><polygon points="64,50 56,52 62,55" fill="${PALETTE.ink}"/>
<polygon points="46,80 54,80 50,86" fill="${PALETTE.ink}"/>`,

  fv_elk: `
${shadow(`<polygon points="${ELK_HEAD}"/>`)}
<path d="M42 44 L30 30 L18 32 M30 30 L26 16 M30 30 L36 18 M58 44 L70 30 L82 32 M70 30 L74 16 M70 30 L64 18" fill="none" stroke="#f2e6c9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M42 44 L30 30 L18 32 M30 30 L26 16 M30 30 L36 18 M58 44 L70 30 L82 32 M70 30 L74 16 M70 30 L64 18" fill="none" stroke="url(#fv-rim)" stroke-width="1.4" stroke-linecap="round"/>
<polygon points="${ELK_HEAD}" fill="#9fd0ff" ${rim}/>
${facet('40,42 50,42 46,64 36,62', '#d8efff')}
${facet('60,42 50,42 54,64 64,62', '#79b6f2')}
${facet('46,64 54,64 54,86 46,86', '#5b98da')}
<polygon points="40,52 45,54 41,56" fill="${PALETTE.ink}"/><polygon points="60,52 55,54 59,56" fill="${PALETTE.ink}"/>
<polygon points="34,44 26,48 36,50" fill="#9fd0ff" ${rim}/><polygon points="66,44 74,48 64,50" fill="#9fd0ff" ${rim}/>`,

  fv_hare: `
${shadow(`<polygon points="${HARE}"/>`)}
<polygon points="${HARE}" fill="#e9f4ff" ${rim}/>
${facet('38,10 46,40 34,44', '#ffffff')}
${facet('62,10 54,40 66,44', '#c6dcf2')}
${facet('41,16 44,36 38,38', '#ffb3c7')}
${facet('59,16 56,36 62,38', '#ff9fb8')}
${facet('28,64 50,70 50,88', '#d4e6f8')}
${facet('72,64 50,70 50,88', '#b9d0ea')}
<polygon points="40,54 46,56 41,58" fill="${PALETTE.ink}"/><polygon points="60,54 54,56 59,58" fill="${PALETTE.ink}"/>
<polygon points="47,66 53,66 50,70" fill="#ff8fab"/>`,

  fv_shard: medallion('#7fd8ff', '<polygon points="50,24 62,46 54,76 46,76 38,46"/><polygon points="50,24 54,76 46,76" fill="#ffffff" fill-opacity="0.35" stroke="none"/>'),
  fv_flake: medallion(
    '#e2f3ff',
    '<path d="M50 24 V76 M27.5 37 L72.5 63 M27.5 63 L72.5 37 M44 28 L50 34 L56 28 M44 72 L50 66 L56 72 M30 44 L37 42 L35 35 M70 56 L63 58 L65 65 M30 56 L37 58 L35 65 M70 44 L63 42 L65 35" fill="none" stroke="#e2f3ff" stroke-opacity="1" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
  ),
  fv_rune: medallion('#5cffc2', '<path d="M40 26 V74 M40 30 L60 42 L40 54 M40 54 L62 74" fill="none" stroke="#5cffc2" stroke-opacity="1" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'),
  fv_pine: medallion('#7cf08a', '<polygon points="50,22 64,42 57,42 68,58 58,58 70,72 30,72 42,58 32,58 43,42 36,42"/><rect x="46" y="72" width="8" height="8"/>'),
  fv_moon: medallion('#ffe08a', '<path d="M63 27.5 A26 26 0 1 0 63 72.5 A22.7 22.7 0 1 1 63 27.5 Z"/><circle cx="66" cy="36" r="2.4"/><circle cx="70" cy="56" r="1.8"/>'),

  fv_wild: `
<circle cx="50" cy="48" r="46" fill="url(#fv-glow)"/>
${shadow('<polygon points="50,8 70,30 66,72 50,82 34,72 30,30"/>')}
<polygon points="50,8 70,30 66,72 50,82 34,72 30,30" fill="url(#fv-ice)" ${rim}/>
<polygon points="50,8 70,30 50,44" fill="#ffffff" fill-opacity="0.65"/>
<polygon points="30,30 50,44 34,72" fill="#7fc0ff" fill-opacity="0.5"/>
<polygon points="50,44 66,72 50,82" fill="#3f7fcf" fill-opacity="0.55"/>
<polygon points="22,40 30,30 34,56" fill="url(#fv-ice)" ${rim}/><polygon points="78,40 70,30 66,56" fill="url(#fv-ice)" ${rim}/>
${label('WILD', PALETTE.frost, 34)}`,

  fv_aurora: `
<circle cx="50" cy="50" r="44" fill="${PALETTE.violet}" fill-opacity="0.14"/>
<path d="M10 40 C26 22 40 46 54 30 C66 18 80 30 90 22 L90 36 C80 44 66 32 54 44 C40 60 26 36 10 54 Z" fill="url(#fv-aurora)" fill-opacity="0.85"/>
${shadow('<polygon points="50,20 66,44 58,76 42,76 34,44"/>')}
<polygon points="50,20 66,44 58,76 42,76 34,44" fill="url(#fv-aurora)" ${rim}/>
<polygon points="50,20 66,44 50,52" fill="#ffffff" fill-opacity="0.5"/>
<polygon points="34,44 50,52 42,76" fill="#2f6fb0" fill-opacity="0.35"/>
${label('BONUS', PALETTE.aurora, 44)}`,
};

/** The colour that carries each symbol at small sizes, used for readability checks and win outlines */
export const SYMBOL_KEY_COLOR: Record<string, string> = {
  fv_owl: '#c9b8ff',
  fv_fox: '#ff9a5c',
  fv_elk: '#9fd0ff',
  fv_hare: '#f6fbff',
  fv_shard: '#7fd8ff',
  fv_flake: '#e2f3ff',
  fv_rune: PALETTE.aurora,
  fv_pine: '#7cf08a',
  fv_moon: '#ffe08a',
  fv_wild: PALETTE.frost,
  fv_aurora: PALETTE.violet,
};

/** An ice wild's multiplier badge, in the badge safe zone */
export function badgeMarkup(mult: number) {
  const color = mult >= 5 ? PALETTE.violet : mult >= 3 ? PALETTE.aurora : PALETTE.frost;
  return `<g><rect x="62" y="4" width="34" height="22" rx="11" fill="${PALETTE.ink}" stroke="${color}" stroke-width="2"/>
<text x="79" y="20.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" font-weight="900" fill="${color}">x${mult}</text></g>`;
}
