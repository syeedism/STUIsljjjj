// Writes a slot package's sprite sheets (SVG, PNG at 96px and 192px, JSON atlas) and its state-trigger manifest.
// Run each slot's export-assets.ts with: node --experimental-strip-types src/slots/<id>/export-assets.ts

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CELL = 96;
const COLUMNS = 4;

export function writeAssets(dir: string, opts: { defs: string; frames: { name: string; markup: string }[]; manifest: unknown }) {
  const out = join(dir, 'sprites');
  mkdirSync(out, { recursive: true });
  const rows = Math.ceil(opts.frames.length / COLUMNS);
  const width = COLUMNS * CELL;
  const height = rows * CELL;
  const atlas: Record<string, { x: number; y: number; w: number; h: number }> = {};
  let body = '';
  opts.frames.forEach((f, i) => {
    const x = (i % COLUMNS) * CELL;
    const y = Math.floor(i / COLUMNS) * CELL;
    atlas[f.name] = { x, y, w: CELL, h: CELL };
    body += `<svg x="${x}" y="${y}" width="${CELL}" height="${CELL}" viewBox="0 0 100 100">${f.markup}</svg>\n`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n<defs>${opts.defs}</defs>\n${body}</svg>\n`;
  writeFileSync(join(out, 'symbols.svg'), svg);
  writeFileSync(
    join(out, 'symbols.json'),
    JSON.stringify({ image: 'symbols.png', image2x: 'symbols@2x.png', cell: CELL, size: { w: width, h: height }, frames: atlas }, null, 2) + '\n'
  );
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(opts.manifest, null, 2) + '\n');
  // PNGs with a transparent background; needs rsvg-convert or ImageMagick on the machine that exports
  for (const [name, scale] of [['symbols.png', 1], ['symbols@2x.png', 2]] as const) {
    const src = join(out, 'symbols.svg');
    const dest = join(out, name);
    try {
      execFileSync('rsvg-convert', ['-z', String(scale), '-o', dest, src], { stdio: 'ignore' });
    } catch {
      // Fallback: CairoSVG (pip install cairosvg)
      execFileSync('python3', ['-c', 'import sys, cairosvg; cairosvg.svg2png(url=sys.argv[1], write_to=sys.argv[2], scale=float(sys.argv[3]))', src, dest, String(scale)]);
    }
  }
  return opts.frames.length;
}

import type { ScoreConfig } from './score.ts';
import { COMPRESSOR, STEMS } from './score.ts';
import type { WinTier } from './theme.ts';

export interface Trigger {
  state: string;
  when: string;
  sfx?: string[];
  music?: string;
  visual: string;
}

/** The JSON state-trigger manifest handed over with every slot package */
export function buildManifest(o: {
  id: string;
  rtp: string;
  palette: Record<string, string>;
  rimLighting: { key: string; fill: string };
  safeZones: Record<string, string>;
  progression: string;
  score: ScoreConfig;
  tiers: readonly WinTier[];
  timing: Record<string, unknown>;
  featureDuckOn: string;
  triggers: Trigger[];
}) {
  const s = o.score;
  return {
    slot: o.id,
    version: 1,
    rtp: o.rtp,
    themeBible: {
      palette: o.palette,
      rimLighting: o.rimLighting,
      safeZones: o.safeZones,
      music: { bpm: s.bpm, key: s.key, progression: o.progression, eighthMs: Math.round((30000 / s.bpm) * 100) / 100 },
      masterStyleSheet: 'art.ts MASTER_DEFS: every symbol, the lobby poster and the sprite sheets share these gradients and rim lights',
    },
    timing: o.timing,
    musicStates: s.mix,
    music: {
      engine: 'src/slots/_kit/score.ts, composed in code with Web Audio, no audio files',
      stems: Object.fromEntries(STEMS.map((id) => [id, s.voicing[id]])),
      playerSwitch: 'Music on/off button in the board top bar. Off silences the score only; sound effects keep playing and the clock keeps time. One switch for every slot on this engine, kept for the session, never stored.',
    },
    ducking: {
      bus: 'music',
      rules: [
        { on: 'tier1|tier2|tier3', ...s.ducking.win },
        { on: 'tier4', ...s.ducking.bigwin },
        { on: o.featureDuckOn, ...s.ducking.feature },
      ],
      antiClipping: `music bus -> music switch, plus sfx bus -> compressor (threshold ${COMPRESSOR.threshold} dB, knee ${COMPRESSOR.knee}, ratio ${COMPRESSOR.ratio}, attack 3 ms, release 150 ms) -> master gain ${s.headroom.masterGain}; each win voice peaks at ${s.headroom.winVoice}`,
    },
    winTiers: o.tiers,
    triggers: o.triggers,
  };
}
