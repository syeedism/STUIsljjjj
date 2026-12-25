import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYMBOL_ART, SYMBOL_KEY_COLOR } from './art.ts';
import { CUES, DUCKING, FLUTE_PHRASES, HEADROOM, PLUCK_FIGURE, STEM_MIX, STEMS } from './audio.ts';
import { PALETTE, WIN_TIERS, contrast, winTier } from './theme.ts';
import { SYM_IDS, PAYS } from './math.ts';
import { meta } from './meta.ts';

const here = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8'));

test('every symbol has art, a key colour and a meta entry that matches the math', () => {
  assert.deepEqual(meta.symbols.map((s) => s.id), [...SYM_IDS]);
  for (const id of SYM_IDS) {
    assert.ok(SYMBOL_ART[id], `art for ${id}`);
    assert.ok(SYMBOL_KEY_COLOR[id], `key colour for ${id}`);
  }
  meta.symbols.slice(0, PAYS.length).forEach((s, i) => assert.deepEqual(s.pays, [...PAYS[i]]));
});

test('symbols stay readable at 96px: strong contrast with both cell colours, distinct colours', () => {
  for (const id of SYM_IDS) {
    for (const bg of [PALETTE.cell, PALETTE.cellAlt]) {
      const ratio = contrast(SYMBOL_KEY_COLOR[id], bg);
      assert.ok(ratio >= 4.5, `${id} contrast ${ratio.toFixed(2)} on ${bg}`);
    }
  }
  const colours = new Set(SYM_IDS.map((id) => SYMBOL_KEY_COLOR[id].toLowerCase()));
  assert.equal(colours.size, SYM_IDS.length);
});

test('symbol art coordinates stay near the 100-unit box (relative path steps included)', () => {
  for (const id of SYM_IDS) {
    const numbers = (SYMBOL_ART[id].replace(/#[0-9a-fA-F]{3,8}\b/g, '').replace(/font-weight="\d+"/g, '').match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    for (const n of numbers) assert.ok(n >= -15 && n <= 110, `${id} has a coordinate ${n}`);
  }
});

test('manifest cues, tiers and mix match the audio engine', () => {
  for (const t of manifest.triggers) {
    for (const part of String(t.sfx ?? '').split(/[| ]/)) {
      if (/^[a-z_0-9]+$/.test(part) && (part.startsWith('tier') || part.includes('_'))) {
        assert.ok((CUES as readonly string[]).includes(part), `cue ${part} exists`);
      }
    }
  }
  assert.deepEqual(manifest.musicStates, STEM_MIX);
  assert.deepEqual(manifest.winTiers.map((t: { id: string }) => t.id), WIN_TIERS.map((t) => t.id));
  assert.equal(manifest.ducking.rules[0].depth, DUCKING.win.depth);
  assert.equal(manifest.ducking.rules[1].depth, DUCKING.bigwin.depth);
  assert.equal(manifest.themeBible.music.bpm, 104);
});

test('background score stays in key and in time', () => {
  assert.equal(STEMS.length, 6);
  for (const state of Object.values(STEM_MIX)) assert.deepEqual(Object.keys(state).sort(), [...STEMS].sort());
  for (const phrase of FLUTE_PHRASES) {
    // Every phrase fits its 4 bars of 8 eighths, with no overlapping notes
    let end = 0;
    for (const [step, at, len] of phrase) {
      assert.ok(Number.isInteger(step) && step >= 0, 'notes are pentatonic ladder steps');
      assert.ok(at >= end, 'notes do not overlap');
      end = at + len;
    }
    assert.ok(end <= 32);
  }
  for (const [tone, at] of PLUCK_FIGURE) assert.ok(tone >= 0 && tone <= 3 && at >= 0 && at < 8);
  assert.ok(manifest.music.playerSwitch.includes('Music on/off'));
});

test('win tiers climb with the win', () => {
  assert.equal(winTier(0), null);
  assert.equal(winTier(0.5), 'tier1');
  assert.equal(winTier(3), 'tier2');
  assert.equal(winTier(12), 'tier3');
  assert.equal(winTier(80), 'tier4');
});

test('gain staging leaves headroom before the compressor', () => {
  const music = HEADROOM.pad + HEADROOM.bass + HEADROOM.drums + HEADROOM.pluck + HEADROOM.flute + HEADROOM.arp;
  const loudestSfx = HEADROOM.winVoice * HEADROOM.maxWinVoices + HEADROOM.reelStop;
  // Music is ducked to 0.25 under the tier4 fanfare
  assert.ok(music * DUCKING.bigwin.depth + loudestSfx < 1, 'tier4 moment stays under full scale');
  assert.ok(music + HEADROOM.reelStop < 1, 'reel stops over full music stay under full scale');
});

test('sprite sheets exist with alpha and an atlas for every frame', () => {
  const atlas = JSON.parse(readFileSync(join(here, 'sprites', 'symbols.json'), 'utf8'));
  for (const id of SYM_IDS) assert.ok(atlas.frames[id], `atlas frame ${id}`);
  for (let m = 1; m <= 5; m++) assert.ok(atlas.frames[`dl_lantern_x${m}`]);
  for (const f of ['symbols.png', 'symbols@2x.png', 'symbols.svg']) assert.ok(existsSync(join(here, 'sprites', f)), f);
  const png = readFileSync(join(here, 'sprites', 'symbols.png'));
  // PNG colour type 6 = RGBA
  assert.equal(png[25], 6);
});
