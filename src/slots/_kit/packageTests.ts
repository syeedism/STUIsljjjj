// Package checks shared by the slot packages: art and meta match the math, 96px readability, the manifest matches
// the audio engine, the score stays in key and in time, gain staging leaves headroom, and the sprite sheets exist.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { contrast, type WinTier } from './theme.ts';
import { MUSIC_STATES, STEMS, musicPeak, type ScoreConfig } from './score.ts';

export interface PackageUnderTest {
  dir: string;
  symIds: readonly string[];
  pays: readonly (readonly number[])[];
  meta: { id: string; symbols: { id: string; pays: number[] }[]; rtp: string };
  art: Record<string, string>;
  keyColor: Record<string, string>;
  cells: readonly string[];
  score: ScoreConfig;
  cues: readonly string[];
  tiers: readonly WinTier[];
  /** Extra sprite frames that must be in the atlas (for example multiplier badges) */
  extraFrames?: string[];
}

export function packageTests(pkg: PackageUnderTest) {
  const manifest = JSON.parse(readFileSync(join(pkg.dir, 'manifest.json'), 'utf8'));

  test('every symbol has art, a key colour and a meta entry that matches the math', () => {
    assert.deepEqual(pkg.meta.symbols.map((s) => s.id), [...pkg.symIds]);
    for (const id of pkg.symIds) {
      assert.ok(pkg.art[id], `art for ${id}`);
      assert.ok(pkg.keyColor[id], `key colour for ${id}`);
    }
    pkg.meta.symbols.slice(0, pkg.pays.length).forEach((s, i) => assert.deepEqual(s.pays, [...pkg.pays[i]]));
    assert.equal(manifest.slot, pkg.meta.id);
    assert.equal(manifest.rtp, pkg.meta.rtp);
  });

  test('symbols stay readable at 96px: strong contrast with both cell colours, distinct colours', () => {
    for (const id of pkg.symIds) {
      for (const bg of pkg.cells) {
        const ratio = contrast(pkg.keyColor[id], bg);
        assert.ok(ratio >= 4.5, `${id} contrast ${ratio.toFixed(2)} on ${bg}`);
      }
    }
    const colours = new Set(pkg.symIds.map((id) => pkg.keyColor[id].toLowerCase()));
    assert.equal(colours.size, pkg.symIds.length, 'every symbol has its own key colour');
  });

  test('symbol art stays inside the 100-unit box', () => {
    for (const id of pkg.symIds) {
      const numbers = (pkg.art[id]
        .replace(/#[0-9a-fA-F]{3,8}\b/g, '')
        .replace(/url\(#[^)]*\)/g, '')
        .replace(/font-weight="\d+"/g, '')
        .match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
      for (const n of numbers) assert.ok(n >= -15 && n <= 110, `${id} has a coordinate ${n}`);
    }
  });

  test('manifest cues, tiers, mix and ducking match the audio engine', () => {
    for (const t of manifest.triggers) for (const cue of t.sfx ?? []) assert.ok(pkg.cues.includes(cue), `cue ${cue} exists`);
    for (const cue of pkg.cues) assert.ok(manifest.triggers.some((t: { sfx?: string[] }) => t.sfx?.includes(cue)), `cue ${cue} has a trigger`);
    assert.deepEqual(manifest.musicStates, pkg.score.mix);
    assert.deepEqual(manifest.winTiers.map((t: WinTier) => t.id), pkg.tiers.map((t) => t.id));
    assert.deepEqual(manifest.ducking.rules.map((r: { depth: number }) => r.depth), [pkg.score.ducking.win.depth, pkg.score.ducking.bigwin.depth, pkg.score.ducking.feature.depth]);
    assert.equal(manifest.themeBible.music.bpm, pkg.score.bpm);
    assert.ok(String(manifest.music.playerSwitch).includes('Music on/off'));
  });

  test('background score stays in key and in time', () => {
    for (const state of MUSIC_STATES) assert.deepEqual(Object.keys(pkg.score.mix[state]).sort(), [...STEMS].sort());
    assert.ok(pkg.score.melody.length >= 2, 'at least two melody phrases');
    for (const phrase of pkg.score.melody) {
      let end = 0;
      for (const [step, at, len] of phrase) {
        assert.ok(Number.isInteger(step) && step >= 0, 'notes are steps on the scale ladder');
        assert.ok(at >= end, 'notes do not overlap');
        end = at + len;
      }
      assert.ok(end <= 32, 'a phrase fits its 4 bars');
    }
    for (const [tone, at] of pkg.score.figure) assert.ok(tone >= 0 && tone <= 3 && at >= 0 && at < 8);
    for (const [tone, at, len] of pkg.score.bassLine) assert.ok(tone >= 0 && tone <= 3 && at >= 0 && at + len <= 8);
    for (const part of Object.values(pkg.score.drums)) for (const at of part) assert.ok(at >= 0 && at < 8);
  });

  test('win tiers climb with the win', () => {
    for (let i = 1; i < pkg.tiers.length; i++) assert.ok(pkg.tiers[i].min > pkg.tiers[i - 1].min);
    assert.equal(pkg.tiers.length, 4);
  });

  test('gain staging leaves headroom before the compressor', () => {
    const h = pkg.score.headroom;
    const music = musicPeak(h);
    const loudestSfx = h.winVoice * h.maxWinVoices + h.reelStop;
    assert.ok(music * pkg.score.ducking.bigwin.depth + loudestSfx < 1, 'tier4 moment stays under full scale');
    assert.ok(music + h.reelStop < 1, 'reel stops over full music stay under full scale');
  });

  test('sprite sheets exist with alpha and an atlas for every frame', () => {
    const atlas = JSON.parse(readFileSync(join(pkg.dir, 'sprites', 'symbols.json'), 'utf8'));
    for (const id of [...pkg.symIds, ...(pkg.extraFrames ?? [])]) assert.ok(atlas.frames[id], `atlas frame ${id}`);
    for (const f of ['symbols.png', 'symbols@2x.png', 'symbols.svg']) assert.ok(existsSync(join(pkg.dir, 'sprites', f)), f);
    const png = readFileSync(join(pkg.dir, 'sprites', 'symbols.png'));
    assert.equal(png[25], 6, 'PNG is RGBA');
  });
}
