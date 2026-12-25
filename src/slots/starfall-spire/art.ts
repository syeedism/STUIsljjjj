// Master style sheet for Starfall Spire: an observatory at the top of a crystal spire, with celestial instruments,
// cut-crystal shards and nova stars. Every symbol is drawn in a 100x100 box from these shared gradients, so the Board,
// the lobby poster and the exported sprite sheets all come from one source. The markup is static and written here.

import { PALETTE, RIM_LIGHT } from './theme.ts';

export const MASTER_DEFS = `
<linearGradient id="sf-rim" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="${RIM_LIGHT.key.color}"/>
  <stop offset="0.5" stop-color="${RIM_LIGHT.key.color}" stop-opacity="0.15"/>
  <stop offset="1" stop-color="${RIM_LIGHT.fill.color}" stop-opacity="${RIM_LIGHT.fill.opacity}"/>
</linearGradient>
<radialGradient id="sf-sun" cx="0.45" cy="0.4" r="0.6">
  <stop offset="0" stop-color="#fffbe6"/>
  <stop offset="0.45" stop-color="${PALETTE.starlight}"/>
  <stop offset="1" stop-color="#ff8a3d"/>
</radialGradient>
<linearGradient id="sf-planet" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#b9f6ff"/>
  <stop offset="0.5" stop-color="${PALETTE.cyan}"/>
  <stop offset="1" stop-color="#2b6fd6"/>
</linearGradient>
<linearGradient id="sf-brass" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#fff0c2"/>
  <stop offset="0.45" stop-color="#e6b24a"/>
  <stop offset="1" stop-color="#8a5a12"/>
</linearGradient>
<linearGradient id="sf-moon" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#ffffff"/>
  <stop offset="1" stop-color="#c9b8ff"/>
</linearGradient>
<radialGradient id="sf-nova" cx="0.5" cy="0.45" r="0.6">
  <stop offset="0" stop-color="#ffffff"/>
  <stop offset="0.4" stop-color="#ffb3ee"/>
  <stop offset="1" stop-color="${PALETTE.nova}"/>
</radialGradient>
<radialGradient id="sf-glow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="${PALETTE.nova}" stop-opacity="0.6"/>
  <stop offset="1" stop-color="${PALETTE.nova}" stop-opacity="0"/>
</radialGradient>
<radialGradient id="sf-sunglow" cx="0.5" cy="0.5" r="0.5">
  <stop offset="0" stop-color="${PALETTE.starlight}" stop-opacity="0.5"/>
  <stop offset="1" stop-color="${PALETTE.starlight}" stop-opacity="0"/>
</radialGradient>
`;

const rim = `stroke="url(#sf-rim)" stroke-width="${RIM_LIGHT.key.strokeWidth}" stroke-linejoin="round"`;
const shadow = (inner: string) => `<g opacity="0.45" transform="translate(2.5 3.5)" fill="#010008">${inner}</g>`;

/** A star polygon with n points */
function starPoints(cx: number, cy: number, outer: number, inner: number, n: number, rot = -Math.PI / 2) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** A low symbol: a faceted crystal, each with its own cut so colour is never the only difference */
function shard(color: string, light: string, dark: string, outline: string, facets: string) {
  return `
${shadow(`<polygon points="${outline}"/>`)}
<polygon points="${outline}" fill="${color}" ${rim}/>
${facets.replace(/LIGHT/g, light).replace(/DARK/g, dark)}
<polygon points="${outline}" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1"/>`;
}

function label(word: string, color: string, width: number) {
  return `<rect x="${50 - width / 2}" y="80" width="${width}" height="15" rx="7.5" fill="${PALETTE.ink}" stroke="${color}" stroke-width="1.6"/>
<text x="50" y="91.5" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="900" fill="${color}">${word}</text>`;
}

export const SYMBOL_ART: Record<string, string> = {
  sf_sun: `
<circle cx="50" cy="50" r="46" fill="url(#sf-sunglow)"/>
${shadow(`<polygon points="${starPoints(50, 50, 40, 26, 12)}"/>`)}
<polygon points="${starPoints(50, 50, 40, 26, 12)}" fill="#ffb347" ${rim}/>
<circle cx="50" cy="50" r="24" fill="url(#sf-sun)" ${rim}/>
<circle cx="50" cy="50" r="15" fill="#fffbe6" fill-opacity="0.55"/>
<path d="M36 40 C40 33 46 30 52 30" fill="none" stroke="#ffffff" stroke-opacity="0.8" stroke-width="2.6" stroke-linecap="round"/>`,

  sf_planet: `
${shadow('<circle cx="50" cy="50" r="24"/>')}
<path d="M12 62 C10 54 34 42 50 40 C70 38 92 42 88 50" fill="none" stroke="#ffd56b" stroke-width="5" stroke-linecap="round"/>
<circle cx="50" cy="50" r="24" fill="url(#sf-planet)" ${rim}/>
<path d="M28 44 C40 40 60 42 72 48 M28 56 C42 54 58 56 72 60" fill="none" stroke="#1f4fa8" stroke-opacity="0.45" stroke-width="3"/>
<path d="M88 50 C92 58 70 64 50 64 C30 64 12 66 12 62" fill="none" stroke="#ffd56b" stroke-width="5" stroke-linecap="round"/>
<path d="M36 38 C40 33 46 30 52 30" fill="none" stroke="#ffffff" stroke-opacity="0.8" stroke-width="2.4" stroke-linecap="round"/>`,

  sf_telescope: `
${shadow('<path d="M18 52 L74 22 L82 38 L26 68 Z"/>')}
<path d="M44 58 L32 88 M48 58 L50 88 M52 56 L70 86" stroke="#8a5a12" stroke-width="3.4" stroke-linecap="round"/>
<path d="M16 54 L72 24 L82 40 L26 70 Z" fill="url(#sf-brass)" ${rim}/>
<path d="M70 22 L80 16 L90 34 L80 40 Z" fill="url(#sf-brass)" ${rim}/>
<path d="M82 17 L87 14 L92 31 L87 34 Z" fill="${PALETTE.cyan}"/>
<path d="M36 44 L42 56 M56 34 L62 46" stroke="#5a3a08" stroke-width="2.4"/>
<path d="M22 54 L68 30" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.2" stroke-linecap="round"/>`,

  sf_moon: `
${shadow('<path d="M67 20.6 A34 34 0 1 0 67 79.4 A29.5 29.5 0 1 1 67 20.6 Z"/>')}
<path d="M67 20.6 A34 34 0 1 0 67 79.4 A29.5 29.5 0 1 1 67 20.6 Z" fill="url(#sf-moon)" ${rim}/>
<circle cx="26" cy="44" r="4" fill="#b7a3f2" fill-opacity="0.6"/><circle cx="28" cy="62" r="3" fill="#b7a3f2" fill-opacity="0.6"/>
<polygon points="${starPoints(74, 40, 8, 3, 4)}" fill="${PALETTE.starlight}"/>
<polygon points="${starPoints(80, 64, 5, 2, 4)}" fill="${PALETTE.starlight}"/>`,

  sf_shard_rose: shard('#ff6f9e', '#ffc2d6', '#c43a68', '50,12 78,40 50,88 22,40', '<polygon points="50,12 78,40 50,46" fill="LIGHT"/><polygon points="22,40 50,46 50,88" fill="DARK"/>'),
  sf_shard_gold: shard('#ffc94a', '#fff0b8', '#c98a12', '50,14 82,32 82,68 50,86 18,68 18,32', '<polygon points="50,14 82,32 50,50 18,32" fill="LIGHT"/><polygon points="18,68 50,50 50,86" fill="DARK"/>'),
  sf_shard_green: shard('#4fe59a', '#c6ffe0', '#1f9a5c', '50,12 86,80 14,80', '<polygon points="50,12 86,80 50,58" fill="LIGHT"/><polygon points="14,80 50,58 50,80" fill="DARK"/>'),
  sf_shard_blue: shard('#5ab8ff', '#cbe9ff', '#1f6fc4', '30,14 70,14 86,50 70,86 30,86 14,50', '<polygon points="30,14 70,14 50,50" fill="LIGHT"/><polygon points="30,86 50,50 70,86" fill="DARK"/>'),
  sf_shard_violet: shard('#b98cff', '#e6d6ff', '#6f43d6', starPoints(50, 50, 38, 20, 5), '<polygon points="50,12 50,50 31,44" fill="LIGHT"/><polygon points="50,50 66,62 72,80" fill="DARK"/>'),

  sf_nova: `
<circle cx="50" cy="50" r="46" fill="url(#sf-glow)"/>
${shadow(`<polygon points="${starPoints(50, 50, 42, 18, 8)}"/>`)}
<polygon points="${starPoints(50, 50, 42, 18, 8)}" fill="url(#sf-nova)" ${rim}/>
<polygon points="${starPoints(50, 50, 30, 14, 8, -Math.PI / 2 + Math.PI / 8)}" fill="#ffffff" fill-opacity="0.35"/>`,

  sf_astrolabe: `
<circle cx="50" cy="48" r="44" fill="${PALETTE.cyan}" fill-opacity="0.12"/>
${shadow('<circle cx="50" cy="46" r="32"/>')}
<circle cx="50" cy="46" r="32" fill="url(#sf-brass)" ${rim}/>
<circle cx="50" cy="46" r="24" fill="${PALETTE.nebula}" stroke="#fff0c2" stroke-width="1.6"/>
<circle cx="50" cy="46" r="15" fill="none" stroke="${PALETTE.cyan}" stroke-width="1.6" stroke-dasharray="3 3"/>
<path d="M50 22 V70 M26 46 H74" stroke="#fff0c2" stroke-opacity="0.5" stroke-width="1.2"/>
<path d="M50 46 L64 30" stroke="${PALETTE.starlight}" stroke-width="3" stroke-linecap="round"/>
<polygon points="${starPoints(64, 30, 6, 2.4, 4)}" fill="#ffffff"/>
<circle cx="50" cy="46" r="3" fill="${PALETTE.starlight}"/>
<circle cx="50" cy="12" r="4" fill="none" stroke="url(#sf-brass)" stroke-width="3"/>
${label('BONUS', PALETTE.cyan, 44)}`,
};

/** The colour that carries each symbol at small sizes, used for readability checks and win outlines */
export const SYMBOL_KEY_COLOR: Record<string, string> = {
  sf_sun: PALETTE.starlight,
  sf_planet: PALETTE.cyan,
  sf_telescope: '#e6b24a',
  sf_moon: '#e2d8ff',
  sf_shard_rose: '#ff6f9e',
  sf_shard_gold: '#ffc94a',
  sf_shard_green: '#4fe59a',
  sf_shard_blue: '#5ab8ff',
  sf_shard_violet: '#b98cff',
  sf_nova: PALETTE.nova,
  sf_astrolabe: '#9ff0ff',
};

/** A nova star with its multiplier across the centre */
export function novaMarkup(value: number) {
  const text = `x${value}`;
  const size = text.length >= 4 ? 19 : 24;
  return `${SYMBOL_ART.sf_nova}<text x="50" y="${50 + size * 0.36}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${size}" font-weight="900" fill="#3a0838">${text}</text>`;
}
