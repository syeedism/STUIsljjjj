// Writes the Duskwind Lanterns sprite sheets from the master style sheet in art.ts.
// Run: node --experimental-strip-types src/slots/duskwind-lanterns/export-sprites.ts
// It writes symbols.svg and symbols.json. The PNG sheets are rendered from symbols.svg
// (for example: python3 -c "import cairosvg; cairosvg.svg2png(url='symbols.svg', write_to='symbols.png')").

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MASTER_DEFS, SYMBOL_ART, badgeMarkup } from './art.ts';

const CELL = 96;
const COLUMNS = 4;
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'sprites');
mkdirSync(out, { recursive: true });

// Base symbols, then lantern frames with every multiplier badge
const frames: { name: string; markup: string }[] = Object.keys(SYMBOL_ART).map((id) => ({ name: id, markup: SYMBOL_ART[id] }));
for (let m = 1; m <= 5; m++) frames.push({ name: `dl_lantern_x${m}`, markup: SYMBOL_ART.dl_lantern + badgeMarkup(m) });

const rows = Math.ceil(frames.length / COLUMNS);
const width = COLUMNS * CELL;
const height = rows * CELL;
const atlas: Record<string, { x: number; y: number; w: number; h: number }> = {};
let body = '';
frames.forEach((f, i) => {
  const x = (i % COLUMNS) * CELL;
  const y = Math.floor(i / COLUMNS) * CELL;
  atlas[f.name] = { x, y, w: CELL, h: CELL };
  body += `<svg x="${x}" y="${y}" width="${CELL}" height="${CELL}" viewBox="0 0 100 100">${f.markup}</svg>\n`;
});

writeFileSync(
  join(out, 'symbols.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n<defs>${MASTER_DEFS}</defs>\n${body}</svg>\n`
);
writeFileSync(
  join(out, 'symbols.json'),
  JSON.stringify({ image: 'symbols.png', image2x: 'symbols@2x.png', cell: CELL, size: { w: width, h: height }, frames: atlas }, null, 2) + '\n'
);
console.log(`Wrote ${frames.length} frames to ${out}`);
