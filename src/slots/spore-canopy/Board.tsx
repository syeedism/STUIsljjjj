import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SpinResult, Step } from './math';

export interface BoardProps {
  result: SpinResult | null;
  turbo: boolean;
  onDone: () => void;
}

const COLS = 5;
const ROWS = 5;
const MULT_LADDER = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const MULT_REEL_STRIP = [6, 7, 8, ...MULT_LADDER, 1, 2, 3] as const;
const MULT_STRIP_OFFSET = 3;
const BLAST_ORBS = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const AMBIENT_SPORES = [
  { x: 14, size: 5, dur: 9.5, delay: 0.2, color: 'rgba(253, 224, 71, 0.55)' },
  { x: 34, size: 4, dur: 11.2, delay: 2.1, color: 'rgba(232, 121, 249, 0.5)' },
  { x: 58, size: 6, dur: 10.4, delay: 0.9, color: 'rgba(34, 211, 238, 0.45)' },
  { x: 82, size: 4.5, dur: 12.0, delay: 3.0, color: 'rgba(163, 230, 53, 0.45)' },
] as const;

const CELEBRATION_COINS = [
  { x: 12, d: 0.0, s: 0.95, dur: 2.2 },
  { x: 26, d: 0.35, s: 1.05, dur: 2.4 },
  { x: 41, d: 0.15, s: 0.85, dur: 2.1 },
  { x: 56, d: 0.45, s: 1.1, dur: 2.5 },
  { x: 71, d: 0.2, s: 0.95, dur: 2.3 },
  { x: 86, d: 0.5, s: 0.9, dur: 2.15 },
  { x: 33, d: 0.75, s: 1.0, dur: 2.35 },
  { x: 64, d: 0.7, s: 0.9, dur: 2.25 },
] as const;

const IDLE_GRID: string[][] = [
  ['sc_spade', 'sc_sage', 'sc_diamond', 'sc_heart', 'sc_club'],
  ['sc_heart', 'sc_marmoset', 'sc_cap', 'sc_mandrill', 'sc_diamond'],
  ['sc_lotus', 'sc_mandrill', 'sc_sage', 'sc_spade', 'sc_heart'],
  ['sc_diamond', 'sc_heart', 'sc_marmoset', 'sc_club', 'sc_lotus'],
  ['sc_club', 'sc_spade', 'sc_diamond', 'sc_sage', 'sc_spade'],
];

const SC_STYLES = `
.sc-board-root {
  width: 100%;
  max-width: 560px;
  min-width: 280px;
  margin: 0 auto;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #f8fafc;
  user-select: none;
  box-sizing: border-box;
}
.sc-board-root *, .sc-board-root *::before, .sc-board-root *::after {
  box-sizing: border-box;
}
.sc-defs {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
}
.sc-frame {
  position: relative;
  border-radius: 20px;
  padding: 10px;
  background: linear-gradient(165deg, #210d44 0%, #0d0420 52%, #190836 100%);
  border: 1.5px solid rgba(192, 132, 252, 0.55);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  overflow: hidden;
  transition: border-color 480ms ease;
}
.sc-frame.sc-fs-active {
  border-color: rgba(253, 224, 71, 0.88);
  background: linear-gradient(165deg, #2f0d52 0%, #110429 52%, #260c3c 100%);
}
.sc-frame.sc-pulse {
  animation: scBoardBreath 680ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Multiplier Reel Strip */
.sc-mult-bar {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.sc-mult-meta {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.sc-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  line-height: 1.1;
  white-space: nowrap;
}
.sc-badge-step {
  background: rgba(15, 7, 36, 0.88);
  border: 1px solid rgba(253, 224, 71, 0.45);
  color: #fde047;
  font-variant-numeric: tabular-nums;
}
.sc-badge-fs {
  background: linear-gradient(135deg, #e879f9 0%, #9333ea 100%);
  border: 1px solid #fde047;
  color: #ffffff;
}
.sc-mult-reel-wrap {
  position: relative;
  flex: 1;
  max-width: 240px;
  height: 32px;
  border-radius: 999px;
  background: linear-gradient(180deg, #0b031a 0%, #1c0b3d 50%, #0b031a 100%);
  border: 1.5px solid rgba(192, 132, 252, 0.42);
  overflow: hidden;
}
.sc-mult-reel-wrap.sc-fs-reel {
  border-color: rgba(253, 224, 71, 0.85);
}
.sc-mult-reel-track {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  display: flex;
  align-items: center;
  transition: transform 680ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.sc-mult-chip {
  width: 48px;
  height: 100%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
  color: rgba(226, 232, 240, 0.38);
  font-variant-numeric: tabular-nums;
  transition: color 400ms ease, transform 400ms ease;
}
.sc-mult-chip.sc-mult-active {
  color: #fde047;
  font-size: 15px;
  font-weight: 900;
  transform: scale(1.1);
}
.sc-mult-lens {
  position: absolute;
  left: 50%;
  top: 2px;
  bottom: 2px;
  width: 54px;
  transform: translateX(-50%);
  border-radius: 999px;
  border: 1.5px solid rgba(253, 224, 71, 0.9);
  background: radial-gradient(circle, rgba(253, 224, 71, 0.22) 0%, rgba(232, 121, 249, 0.08) 100%);
  pointer-events: none;
}
.sc-mult-lens.sc-lens-glow {
  animation: scLensGlow 720ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Main 5x5 Stage */
.sc-stage {
  position: relative;
  z-index: 1;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 14px;
  background: radial-gradient(circle at 50% 35%, #240f4c 0%, #0d041e 72%, #070212 100%);
  border: 1px solid rgba(192, 132, 252, 0.28);
  padding: 5px;
  overflow: hidden;
  contain: layout paint;
}
.sc-stage.sc-stage-fs {
  background: radial-gradient(circle at 50% 35%, #371063 0%, #120428 70%, #080214 100%);
  border-color: rgba(253, 224, 71, 0.45);
}

/* Soft ambient spore bokeh (low count, slow drift) */
.sc-ambient-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}
.sc-ambient-dot {
  position: absolute;
  bottom: -12px;
  border-radius: 999px;
  opacity: 0;
  animation: scSporeDrift linear infinite;
  will-change: transform, opacity;
}

/* Grid & Cells (stable keys, pure transform/opacity animations) */
.sc-grid {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  grid-template-rows: repeat(5, 1fr);
  gap: 5px;
  width: 100%;
  height: 100%;
}
.sc-cell {
  position: relative;
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(33, 14, 66, 0.94) 0%, rgba(16, 6, 36, 0.97) 100%);
  border: 1px solid rgba(192, 132, 252, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6%;
  transition: opacity 380ms ease, transform 420ms cubic-bezier(0.22, 1, 0.36, 1), border-color 320ms ease;
}
.sc-cell.sc-cell-alt {
  background: linear-gradient(180deg, rgba(40, 16, 78, 0.94) 0%, rgba(20, 8, 44, 0.97) 100%);
}
/* Dedicated GPU glow backing layer (opacity animated, zero box-shadow repaint) */
.sc-cell-glow {
  position: absolute;
  inset: -4px;
  border-radius: 13px;
  pointer-events: none;
  opacity: 0;
  background: radial-gradient(circle, rgba(253, 224, 71, 0.72) 0%, rgba(232, 121, 249, 0.42) 52%, transparent 74%);
  transition: opacity 380ms ease;
  z-index: 0;
}
.sc-cell-glow.sc-glow-lime {
  background: radial-gradient(circle, rgba(163, 230, 53, 0.8) 0%, rgba(253, 224, 71, 0.5) 54%, transparent 76%);
}
.sc-cell-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  overflow: hidden;
}
.sc-cell svg.sc-sym-svg {
  width: 100%;
  height: 100%;
  display: block;
}

/* Smooth slow waterfall drop & cascade settle */
.sc-cell.sc-drop {
  animation: scSmoothDrop 620ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sc-cell.sc-cascade-drop {
  animation: scSmoothCascade 540ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Gentle alive pulse on Wilds / Scatters */
.sc-cell.sc-alive-wild svg.sc-sym-svg {
  animation: scGentleBreath 3.2s ease-in-out infinite;
}
.sc-cell.sc-alive-scatter svg.sc-sym-svg {
  animation: scGentleBreath 3.6s ease-in-out infinite;
}
.sc-cell.sc-scatter-excite {
  border-color: #f472b6;
  z-index: 4;
}
.sc-cell.sc-scatter-excite .sc-cell-glow {
  opacity: 0.95;
  animation: scSoftGlowPulse 900ms ease-in-out infinite alternate;
}

/* Win Beat 1: Slow Spotlight & Luminous Halo Charge */
.sc-cell.sc-dim {
  opacity: 0.3;
  transform: scale(0.95);
}
.sc-cell.sc-win {
  border-color: #fde047;
  z-index: 5;
  animation: scWinCharge 820ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sc-cell.sc-win .sc-cell-glow {
  opacity: 1;
  animation: scSoftGlowPulse 760ms ease-in-out infinite alternate;
}
.sc-cell.sc-win .sc-cell-inner::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, transparent 20%, rgba(255, 255, 255, 0.65) 50%, transparent 80%);
  animation: scPearlSweep 780ms ease-out both;
  pointer-events: none;
}

/* Win Beat 2: Slow, Smooth Glowing Blast (expanding radiance + soft dissolve) */
.sc-cell.sc-blast {
  border-color: #fef08a;
  z-index: 6;
  animation: scSmoothBlast 760ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.sc-cell.sc-blast .sc-cell-glow {
  opacity: 1;
  animation: scBlastHalo 760ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

/* Wild Troupe -> Glow Cap Smooth Glowing Bloom Morph */
.sc-cell.sc-revert-morph {
  border-color: #a3e635;
  z-index: 7;
  animation: scCapBloom 740ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sc-cell.sc-revert-morph .sc-cell-glow {
  opacity: 1;
  animation: scSoftGlowPulse 650ms ease-in-out infinite alternate;
}
.sc-revert-tag {
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  background: linear-gradient(135deg, #fde047 0%, #a3e635 100%);
  color: #140624;
  font-size: 8px;
  font-weight: 900;
  letter-spacing: 0.06em;
  padding: 1px 5px;
  border-radius: 999px;
  line-height: 1.1;
  white-space: nowrap;
}

/* Spore Chain Infect Glow Bloom */
.sc-cell.sc-infect-target {
  border-color: #fde047;
  z-index: 6;
  animation: scInfectBloom 760ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sc-cell.sc-infect-target .sc-cell-glow {
  opacity: 1;
  animation: scSoftGlowPulse 700ms ease-in-out infinite alternate;
}
.sc-cell.sc-infect-source {
  border-color: #fde047;
  z-index: 5;
}
.sc-cell.sc-infect-source .sc-cell-glow {
  opacity: 0.78;
}

/* Spore Surge Slow Bloom */
.sc-cell.sc-surge {
  border-color: #fde047;
  z-index: 6;
  animation: scSurgeBloom 820ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sc-cell.sc-surge .sc-cell-glow {
  opacity: 1;
}

.sc-troupe-halo {
  transform-origin: 32px 32px;
  animation: scSlowSpin 8s linear infinite;
}

/* Lightweight SVG Overlay (Smooth Glowing Waves & Orbs) */
.sc-overlay-svg {
  position: absolute;
  inset: 5px;
  width: calc(100% - 10px);
  height: calc(100% - 10px);
  z-index: 8;
  pointer-events: none;
  overflow: visible;
}
.sc-link-glow {
  stroke-dasharray: 120;
  stroke-dashoffset: 120;
  animation: scArcDraw 560ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.sc-link-core {
  stroke-dasharray: 120;
  stroke-dashoffset: 120;
  animation: scArcDraw 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.sc-surge-beam {
  transform-origin: center top;
  animation: scBeamFade 860ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.sc-blast-ring {
  transform-box: fill-box;
  transform-origin: center;
  animation: scRingExpand 760ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.sc-blast-orb {
  transform-box: fill-box;
  transform-origin: center;
  animation: scOrbDrift 740ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

/* Floating Smooth Payout Callout */
.sc-float-win {
  position: absolute;
  transform: translate(-50%, -50%);
  z-index: 9;
  pointer-events: none;
  text-align: center;
  animation: scFloatSmooth 1200ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sc-float-val {
  font-size: clamp(16px, 4.5vw, 24px);
  font-weight: 900;
  color: #fef08a;
  text-shadow: 0 2px 0 #4a044e, 0 4px 12px rgba(0, 0, 0, 0.85);
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.sc-float-sub {
  margin-top: 2px;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #f5d0fe;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.9);
}

/* Free Spins & Big Win Celebration Banner */
.sc-banner {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  overflow: hidden;
  background: radial-gradient(circle, rgba(232, 121, 249, 0.28) 0%, rgba(8, 3, 20, 0.72) 100%);
  animation: scFadeIn 420ms ease-out both;
}
.sc-banner-rays {
  position: absolute;
  width: 155%;
  height: 155%;
  background: conic-gradient(
    from 0deg,
    transparent 0deg,
    rgba(253, 224, 71, 0.24) 20deg,
    transparent 45deg,
    rgba(232, 121, 249, 0.2) 65deg,
    transparent 90deg,
    rgba(253, 224, 71, 0.24) 110deg,
    transparent 135deg,
    rgba(34, 211, 238, 0.18) 155deg,
    transparent 180deg,
    rgba(253, 224, 71, 0.24) 200deg,
    transparent 225deg,
    rgba(232, 121, 249, 0.2) 245deg,
    transparent 270deg,
    rgba(253, 224, 71, 0.24) 290deg,
    transparent 315deg,
    rgba(34, 211, 238, 0.18) 335deg,
    transparent 360deg
  );
  animation: scSlowSpin 14s linear infinite;
  will-change: transform;
}
.sc-coin-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.sc-coin {
  position: absolute;
  top: -18px;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 35%, #fef9c3 0%, #fde047 52%, #d97706 100%);
  border: 1.5px solid #fff7ed;
  animation: scCoinGlide linear infinite;
  will-change: transform, opacity;
}
.sc-banner-card {
  position: relative;
  z-index: 2;
  padding: 16px 28px;
  border-radius: 18px;
  border: 2px solid #fde047;
  background: linear-gradient(145deg, rgba(64, 17, 124, 0.96) 0%, rgba(20, 6, 36, 0.98) 100%);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.68);
  text-align: center;
  animation: scCardReveal 560ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sc-banner-title {
  font-size: clamp(18px, 5vw, 28px);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background: linear-gradient(180deg, #fef9c3 0%, #fde047 55%, #f59e0b 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  line-height: 1.05;
}
.sc-banner-amount {
  margin-top: 6px;
  font-size: clamp(24px, 6.2vw, 34px);
  font-weight: 900;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.sc-banner-sub {
  margin-top: 6px;
  font-size: 11px;
  font-weight: 800;
  color: #f5d0fe;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* Bottom Win Strip */
.sc-win-strip {
  position: relative;
  z-index: 2;
  margin-top: 8px;
  min-height: 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #cbd5e1;
  font-variant-numeric: tabular-nums;
}
.sc-win-label {
  color: #e9d5ff;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sc-win-val {
  color: #fde047;
  font-weight: 900;
  white-space: nowrap;
}
.sc-win-val.sc-val-pop {
  animation: scValPop 480ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Keyframes (transform + opacity only for silky 60fps!) */
@keyframes scBoardBreath {
  0% { transform: scale(1); }
  45% { transform: scale(1.008); }
  100% { transform: scale(1); }
}
@keyframes scSporeDrift {
  0% { transform: translate3d(0, 0, 0) scale(0.75); opacity: 0; }
  20% { opacity: 0.55; }
  55% { transform: translate3d(6px, -170px, 0) scale(1.05); opacity: 0.38; }
  100% { transform: translate3d(-4px, -340px, 0) scale(0.65); opacity: 0; }
}
@keyframes scSlowSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes scGentleBreath {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.045); }
}
@keyframes scSoftGlowPulse {
  0% { opacity: 0.65; transform: scale(0.96); }
  100% { opacity: 1; transform: scale(1.06); }
}
@keyframes scLensGlow {
  0% { transform: translateX(-50%) scale(1.22); opacity: 0.65; }
  100% { transform: translateX(-50%) scale(1); opacity: 1; }
}
@keyframes scSmoothDrop {
  0% { transform: translate3d(0, -34%, 0) scale(0.92); opacity: 0; }
  70% { transform: translate3d(0, 3%, 0) scale(1.02); opacity: 1; }
  100% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
}
@keyframes scSmoothCascade {
  0% { transform: translate3d(0, -24%, 0) scale(0.95); opacity: 0.25; }
  72% { transform: translate3d(0, 2.5%, 0) scale(1.015); opacity: 1; }
  100% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
}
@keyframes scWinCharge {
  0% { transform: scale(1); }
  55% { transform: scale(1.07); }
  100% { transform: scale(1.05); }
}
@keyframes scPearlSweep {
  0% { transform: translateX(-110%); opacity: 0; }
  25% { opacity: 1; }
  100% { transform: translateX(110%); opacity: 0; }
}
@keyframes scSmoothBlast {
  0% { transform: scale(1.05); opacity: 1; }
  38% { transform: scale(1.18); opacity: 0.96; }
  100% { transform: scale(1.32); opacity: 0; }
}
@keyframes scBlastHalo {
  0% { transform: scale(1); opacity: 0.95; }
  45% { transform: scale(1.42); opacity: 1; }
  100% { transform: scale(1.85); opacity: 0; }
}
@keyframes scCapBloom {
  0% { transform: scale(0.88); opacity: 0.7; }
  55% { transform: scale(1.12); opacity: 1; }
  100% { transform: scale(1.03); opacity: 1; }
}
@keyframes scInfectBloom {
  0% { transform: scale(0.8); opacity: 0.5; }
  58% { transform: scale(1.1); opacity: 1; }
  100% { transform: scale(1.02); opacity: 1; }
}
@keyframes scSurgeBloom {
  0% { transform: scale(0.45); opacity: 0; }
  62% { transform: scale(1.12); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes scArcDraw {
  to { stroke-dashoffset: 0; }
}
@keyframes scBeamFade {
  0% { opacity: 0; transform: scaleY(0); }
  32% { opacity: 0.9; transform: scaleY(1); }
  100% { opacity: 0; transform: scaleY(1); }
}
@keyframes scRingExpand {
  0% { transform: scale(0.32); opacity: 0.92; }
  100% { transform: scale(2.05); opacity: 0; }
}
@keyframes scOrbDrift {
  0% { transform: translate(0, 0) scale(1); opacity: 0.95; }
  100% { transform: translate(var(--dx), var(--dy)) scale(0.25); opacity: 0; }
}
@keyframes scFloatSmooth {
  0% { transform: translate(-50%, -20%) scale(0.75); opacity: 0; }
  25% { transform: translate(-50%, -52%) scale(1.06); opacity: 1; }
  75% { transform: translate(-50%, -84%) scale(1); opacity: 1; }
  100% { transform: translate(-50%, -108%) scale(0.95); opacity: 0; }
}
@keyframes scFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes scCardReveal {
  0% { transform: scale(0.82) translateY(10px); opacity: 0; }
  100% { transform: scale(1) translateY(0); opacity: 1; }
}
@keyframes scCoinGlide {
  0% { transform: translate3d(0, -18px, 0) scale(var(--cs, 1)); opacity: 0; }
  18% { opacity: 1; }
  85% { opacity: 1; }
  100% { transform: translate3d(0, 380px, 0) scale(var(--cs, 1)); opacity: 0; }
}
@keyframes scValPop {
  0% { transform: scale(0.9); }
  55% { transform: scale(1.18); }
  100% { transform: scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .sc-board-root *,
  .sc-board-root *::before,
  .sc-board-root *::after {
    animation: none !important;
    transition: none !important;
  }
  .sc-link-glow,
  .sc-link-core {
    stroke-dashoffset: 0;
  }
}
`;

function SharedSvgDefs(): React.ReactElement {
  return (
    <svg className="sc-defs" aria-hidden="true">
      <defs>
        <radialGradient id="scSageBg" cx="50%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#f5d0fe" />
          <stop offset="55%" stopColor="#c026d3" />
          <stop offset="100%" stopColor="#4a044e" />
        </radialGradient>
        <radialGradient id="scManBg" cx="50%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#a5f3fc" />
          <stop offset="55%" stopColor="#0891b2" />
          <stop offset="100%" stopColor="#164e63" />
        </radialGradient>
        <radialGradient id="scMarBg" cx="50%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#ecfccb" />
          <stop offset="55%" stopColor="#65a30d" />
          <stop offset="100%" stopColor="#1a2e05" />
        </radialGradient>
        <linearGradient id="scSpadeG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e9d5ff" />
          <stop offset="50%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#581c87" />
        </linearGradient>
        <linearGradient id="scHeartG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fecdd3" />
          <stop offset="48%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#9f1239" />
        </linearGradient>
        <linearGradient id="scDiamG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="45%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#075985" />
        </linearGradient>
        <linearGradient id="scClubG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#dcfce7" />
          <stop offset="50%" stopColor="#4ade80" />
          <stop offset="100%" stopColor="#14532d" />
        </linearGradient>
        <radialGradient id="scCapGlow" cx="50%" cy="35%" r="55%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#d97706" />
        </radialGradient>
        <linearGradient id="scLotusG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fbcfe8" />
          <stop offset="55%" stopColor="#e879f9" />
          <stop offset="100%" stopColor="#701a75" />
        </linearGradient>
        <linearGradient id="scBeamG" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgba(253, 224, 71, 0)" />
          <stop offset="65%" stopColor="rgba(253, 224, 71, 0.72)" />
          <stop offset="100%" stopColor="rgba(255, 255, 255, 0.95)" />
        </linearGradient>
        <radialGradient id="scBlastFill" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
          <stop offset="42%" stopColor="#fde047" stopOpacity="0.58" />
          <stop offset="76%" stopColor="#e879f9" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#e879f9" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

function PrimateGlyph({ id }: { id: string }): React.ReactElement {
  switch (id) {
    case 'sc_mandrill':
      return (
        <g>
          <circle cx="32" cy="33" r="24" fill="url(#scManBg)" stroke="#67e8f9" strokeWidth="2.5" />
          <circle cx="11" cy="31" r="6.8" fill="#0e7490" stroke="#a5f3fc" strokeWidth="1.5" />
          <circle cx="53" cy="31" r="6.8" fill="#0e7490" stroke="#a5f3fc" strokeWidth="1.5" />
          <path d="M23 32 L17 44 L29 47 L35 47 L47 44 L41 32 Z" fill="#06b6d4" opacity="0.55" />
          <ellipse cx="32" cy="40" rx="12.5" ry="10.5" fill="#ecfeff" />
          <rect x="29" y="25" width="6" height="14" rx="3" fill="#f43f5e" />
          <circle cx="24" cy="28" r="3.4" fill="#083344" />
          <circle cx="40" cy="28" r="3.4" fill="#083344" />
          <circle cx="25" cy="27" r="1.2" fill="#fff" />
          <circle cx="41" cy="27" r="1.2" fill="#fff" />
          <path d="M25 44 Q32 48 39 44" fill="none" stroke="#164e63" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'sc_marmoset':
      return (
        <g>
          <path d="M6 20 Q16 14 21 26 Z" fill="#fef08a" stroke="#84cc16" strokeWidth="1.4" />
          <path d="M58 20 Q48 14 43 26 Z" fill="#fef08a" stroke="#84cc16" strokeWidth="1.4" />
          <circle cx="32" cy="34" r="22" fill="url(#scMarBg)" stroke="#bef264" strokeWidth="2.5" />
          <ellipse cx="32" cy="39" rx="13" ry="11" fill="#f7fee7" />
          <circle cx="25" cy="29" r="3.6" fill="#1a2e05" />
          <circle cx="39" cy="29" r="3.6" fill="#1a2e05" />
          <circle cx="26.2" cy="27.8" r="1.3" fill="#fff" />
          <circle cx="40.2" cy="27.8" r="1.3" fill="#fff" />
          <ellipse cx="32" cy="37" rx="3.4" ry="2.4" fill="#4d7c0f" />
          <path d="M25 43 Q32 48 39 43" fill="none" stroke="#365314" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'sc_sage':
    default:
      return (
        <g>
          <circle cx="32" cy="34" r="24" fill="url(#scSageBg)" stroke="#f0abfc" strokeWidth="2.5" />
          <circle cx="11" cy="32" r="7" fill="#a21caf" stroke="#f5d0fe" strokeWidth="1.5" />
          <circle cx="53" cy="32" r="7" fill="#a21caf" stroke="#f5d0fe" strokeWidth="1.5" />
          <path d="M22 14 L27 7 L32 13 L37 7 L42 14 Z" fill="#fde047" stroke="#b45309" strokeWidth="1.2" />
          <ellipse cx="32" cy="39" rx="14" ry="12" fill="#f5d0fe" opacity="0.92" />
          <ellipse cx="25" cy="29" rx="3.4" ry="3.8" fill="#1e0730" />
          <ellipse cx="39" cy="29" rx="3.4" ry="3.8" fill="#1e0730" />
          <circle cx="26" cy="28" r="1.2" fill="#fff" />
          <circle cx="40" cy="28" r="1.2" fill="#fff" />
          <ellipse cx="29" cy="37" rx="1.7" ry="1.2" fill="#581c87" />
          <ellipse cx="35" cy="37" rx="1.7" ry="1.2" fill="#581c87" />
          <path d="M24 43 Q32 49 40 43" fill="none" stroke="#581c87" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );
  }
}

const SymbolSvg = React.memo(function SymbolSvg({ id, baseId }: { id: string; baseId?: string }): React.ReactElement {
  switch (id) {
    case 'sc_sage':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Silverback Sage">
          <PrimateGlyph id="sc_sage" />
        </svg>
      );
    case 'sc_mandrill':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Prism Mandrill">
          <PrimateGlyph id="sc_mandrill" />
        </svg>
      );
    case 'sc_marmoset':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Glow Marmoset">
          <PrimateGlyph id="sc_marmoset" />
        </svg>
      );
    case 'sc_spade':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Violet Spade">
          <path
            d="M32 8 C22 22 10 29 10 40 C10 48 17 51 24 47 C27 45 29 42 29 42 L25 56 L39 56 L35 42 C35 42 37 45 40 47 C47 51 54 48 54 40 C54 29 42 22 32 8 Z"
            fill="url(#scSpadeG)"
            stroke="#f3e8ff"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M27 25 Q22 32 20 38" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
        </svg>
      );
    case 'sc_heart':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Coral Heart">
          <path
            d="M32 54 C14 42 9 32 9 23 C9 15 15 10 22 10 C27 10 30 13 32 17 C34 13 37 10 42 10 C49 10 55 15 55 23 C55 32 50 42 32 54 Z"
            fill="url(#scHeartG)"
            stroke="#ffe4e6"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M18 22 Q19 16 24 16" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
        </svg>
      );
    case 'sc_diamond':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Cyan Diamond">
          <polygon
            points="32,7 54,32 32,57 10,32"
            fill="url(#scDiamG)"
            stroke="#e0f2fe"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <polygon points="32,16 44,32 32,48 20,32" fill="#7dd3fc" opacity="0.35" />
          <path d="M24 26 L32 16 L36 22" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    case 'sc_club':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Lime Club">
          <path
            d="M32 9 C24 9 20 15 21 22 C13 21 8 27 8 34 C8 42 15 47 23 45 C26 44 28 42 29 40 L25 56 L39 56 L35 40 C36 42 38 44 41 45 C49 47 56 42 56 34 C56 27 51 21 43 22 C44 15 40 9 32 9 Z"
            fill="url(#scClubG)"
            stroke="#dcfce7"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="28" cy="18" r="3" fill="#ffffff" opacity="0.45" />
        </svg>
      );
    case 'sc_cap':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Glow Cap Wild">
          <circle cx="32" cy="30" r="28" fill="#fde047" opacity="0.22" />
          <path d="M25 32 L39 32 L41 50 Q32 54 23 50 Z" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
          <path
            d="M8 34 C9 15 20 8 32 8 C44 8 55 15 56 34 C46 39 18 39 8 34 Z"
            fill="url(#scCapGlow)"
            stroke="#fef9c3"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="23" cy="22" r="4.2" fill="#ffffff" opacity="0.9" />
          <circle cx="40" cy="21" r="3.6" fill="#ffffff" opacity="0.9" />
          <circle cx="32" cy="15" r="2.8" fill="#e879f9" opacity="0.95" />
          <rect x="17" y="42" width="30" height="13" rx="6.5" fill="#140624" stroke="#fde047" strokeWidth="1.7" />
          <text x="32" y="51.5" textAnchor="middle" fill="#fde047" fontSize="9" fontWeight="900" letterSpacing="0.8">
            WILD
          </text>
        </svg>
      );
    case 'sc_troupe': {
      const resolvedBase = baseId && baseId !== 'sc_troupe' ? baseId : 'sc_sage';
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Wild Troupe">
          <circle cx="32" cy="32" r="29" fill="#fde047" opacity="0.24" />
          <circle
            className="sc-troupe-halo"
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="#fde047"
            strokeWidth="3"
            strokeDasharray="6 4"
          />
          <g transform="translate(5 3) scale(0.84)">
            <PrimateGlyph id={resolvedBase} />
          </g>
          <rect x="15" y="44" width="34" height="13" rx="6.5" fill="#140624" stroke="#fde047" strokeWidth="1.8" />
          <text x="32" y="53.2" textAnchor="middle" fill="#fde047" fontSize="8.8" fontWeight="900" letterSpacing="0.7">
            WILD
          </text>
        </svg>
      );
    }
    case 'sc_lotus':
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-label="Moon Lotus Scatter">
          <circle cx="32" cy="30" r="26" fill="#e879f9" opacity="0.24" />
          <path d="M32 7 Q42 22 32 42 Q22 22 32 7 Z" fill="url(#scLotusG)" stroke="#fdf4ff" strokeWidth="2" />
          <path d="M12 22 Q27 22 32 42 Q15 39 12 22 Z" fill="url(#scLotusG)" stroke="#fdf4ff" strokeWidth="1.8" />
          <path d="M52 22 Q37 22 32 42 Q49 39 52 22 Z" fill="url(#scLotusG)" stroke="#fdf4ff" strokeWidth="1.8" />
          <path d="M7 37 Q22 32 32 44 Q14 48 7 37 Z" fill="#c026d3" stroke="#fbcfe8" strokeWidth="1.5" />
          <path d="M57 37 Q42 32 32 44 Q50 48 57 37 Z" fill="#c026d3" stroke="#fbcfe8" strokeWidth="1.5" />
          <circle cx="32" cy="27" r="5" fill="#fde047" stroke="#fff" strokeWidth="1.5" />
          <rect x="11" y="45" width="42" height="13" rx="6.5" fill="#140624" stroke="#f472b6" strokeWidth="1.7" />
          <text x="32" y="54" textAnchor="middle" fill="#fdf4ff" fontSize="8" fontWeight="900" letterSpacing="0.5">
            BONUS
          </text>
        </svg>
      );
    default:
      return (
        <svg className="sc-sym-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="20" fill="#334155" />
        </svg>
      );
  }
});

function getStepDuration(step: Step, turbo: boolean, reducedMotion: boolean): number {
  if (reducedMotion) {
    if (step.event === 'fs_trigger') return 460;
    if (step.event === 'win') return 320;
    return 140;
  }
  const factor = turbo ? 0.55 : 1;
  switch (step.event) {
    case 'fs_trigger':
      return Math.round(2100 * factor);
    case 'win':
      return Math.round(1620 * factor);
    case 'infect':
      return Math.round(1080 * factor);
    case 'surge':
      return Math.round(1020 * factor);
    case 'fs_spin':
    case 'spin':
    default:
      return Math.round(780 * factor);
  }
}

function getCelebrationTier(total: number): 'none' | 'big' | 'mega' | 'super' {
  if (total >= 50) return 'super';
  if (total >= 25) return 'mega';
  if (total >= 10) return 'big';
  return 'none';
}

function formatMult(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}x` : `${rounded.toFixed(2)}x`;
}

export default function Board({ result, turbo, onDone }: BoardProps): React.ReactElement {
  const [stepIdx, setStepIdx] = useState<number>(-1);
  const [winBeat, setWinBeat] = useState<'charge' | 'blast'>('charge');
  const [celebrating, setCelebrating] = useState<boolean>(false);
  const [celebValue, setCelebValue] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [reelWidth, setReelWidth] = useState<number>(240);

  const reelRef = useRef<HTMLDivElement | null>(null);
  const onDoneRef = useRef(onDone);
  const turboRef = useRef(turbo);
  const reducedMotionRef = useRef(reducedMotion);
  const completedResultRef = useRef<SpinResult | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  onDoneRef.current = onDone;
  turboRef.current = turbo;
  reducedMotionRef.current = reducedMotion;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(mq.matches);
    apply();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const el = reelRef.current;
    if (!el) return;
    const measure = () => setReelWidth(el.clientWidth || 240);
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, []);

  // Single sequential step scheduler: toggling turbo mid-spin NEVER restarts the spin!
  useEffect(() => {
    let cancelled = false;

    const clearAll = () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const schedule = (fn: () => void, ms: number) => {
      clearAll();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (!cancelled) fn();
      }, ms);
    };

    clearAll();
    setCelebrating(false);
    setCelebValue(0);
    setWinBeat('charge');

    if (!result) {
      setStepIdx(-1);
      completedResultRef.current = null;
      return () => {
        cancelled = true;
        clearAll();
      };
    }

    const steps = result.steps;
    if (!steps || steps.length === 0) {
      setStepIdx(-1);
      if (completedResultRef.current !== result) {
        completedResultRef.current = result;
        schedule(() => onDoneRef.current(), 0);
      }
      return () => {
        cancelled = true;
        clearAll();
      };
    }

    const finishSpin = () => {
      setCelebrating(false);
      if (completedResultRef.current !== result) {
        completedResultRef.current = result;
        onDoneRef.current();
      }
    };

    const runCelebration = () => {
      const tier = getCelebrationTier(result.totalMultiple);
      if (tier === 'none' || reducedMotionRef.current) {
        finishSpin();
        return;
      }
      const celebMs = Math.round(
        (tier === 'super' ? 2800 : 2400) * (turboRef.current ? 0.65 : 1)
      );
      setCelebrating(true);
      const startTime = performance.now();
      const target = result.totalMultiple;
      const countDur = Math.max(400, celebMs - 520);

      const tick = (now: number) => {
        if (cancelled) return;
        const p = Math.min(1, (now - startTime) / countDur);
        const eased = 1 - Math.pow(1 - p, 3);
        setCelebValue(Math.round(target * eased * 100) / 100);
        if (p < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(tick);
      schedule(finishSpin, celebMs);
    };

    const playStep = (idx: number) => {
      if (idx >= steps.length) {
        runCelebration();
        return;
      }
      const step = steps[idx];
      const dur = getStepDuration(step, turboRef.current, reducedMotionRef.current);
      setStepIdx(idx);
      setWinBeat('charge');

      if (step.event === 'win') {
        const chargeMs = Math.round(dur * 0.54);
        const blastMs = Math.max(120, dur - chargeMs);
        schedule(() => {
          setWinBeat('blast');
          schedule(() => playStep(idx + 1), blastMs);
        }, chargeMs);
      } else {
        schedule(() => playStep(idx + 1), dur);
      }
    };

    playStep(0);

    return () => {
      cancelled = true;
      clearAll();
    };
  }, [result]);

  // Never flash the final step before step 0 mounts!
  const activeStep: Step | null =
    result && result.steps.length > 0
      ? stepIdx >= 0 && stepIdx < result.steps.length
        ? result.steps[stepIdx]
        : result.steps[0]
      : null;

  const prevStep: Step | null =
    result && stepIdx > 0 && stepIdx - 1 < result.steps.length
      ? result.steps[stepIdx - 1]
      : null;

  const grid = activeStep ? activeStep.grid : IDLE_GRID;
  const multiplier = activeStep ? activeStep.multiplier : 1;
  const freeSpin = activeStep ? activeStep.freeSpin : null;
  const isFsMode = freeSpin !== null || activeStep?.event === 'fs_trigger';
  const isWinStep = activeStep?.event === 'win';
  const isInfectStep = activeStep?.event === 'infect';
  const isSurgeStep = activeStep?.event === 'surge';
  const isFsTrigger = activeStep?.event === 'fs_trigger';
  const isCascadeStep =
    (activeStep?.event === 'spin' || activeStep?.event === 'fs_spin') &&
    prevStep?.event === 'win';
  const isFreshDrop =
    (activeStep?.event === 'spin' || activeStep?.event === 'fs_spin') &&
    !isCascadeStep;

  const winCellSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeStep || activeStep.wins.length === 0) return set;
    for (const w of activeStep.wins) {
      for (const [c, r] of w.cells) set.add(`${c}:${r}`);
    }
    return set;
  }, [activeStep]);

  const infectTargetSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeStep?.infectionLinks) return set;
    for (const l of activeStep.infectionLinks) set.add(`${l.to[0]}:${l.to[1]}`);
    return set;
  }, [activeStep]);

  const infectSourceSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeStep?.infectionLinks) return set;
    for (const l of activeStep.infectionLinks) set.add(`${l.from[0]}:${l.from[1]}`);
    return set;
  }, [activeStep]);

  const surgeSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeStep?.addedCaps) return set;
    for (const [c, r] of activeStep.addedCaps) set.add(`${c}:${r}`);
    return set;
  }, [activeStep]);

  const revertSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeStep?.revertedCells) return set;
    for (const [c, r] of activeStep.revertedCells) set.add(`${c}:${r}`);
    return set;
  }, [activeStep]);

  const floatingCallouts = useMemo(() => {
    if (!isWinStep || !activeStep || activeStep.wins.length === 0) return [];
    const grouped = new Map<string, { sumC: number; sumR: number; n: number; mult: number }>();
    for (const w of activeStep.wins) {
      let sc = 0;
      let sr = 0;
      for (const [c, r] of w.cells) {
        sc += c;
        sr += r;
      }
      const key = `${w.symbolId}-${w.cells[0][0]}:${w.cells[0][1]}`;
      grouped.set(key, { sumC: sc, sumR: sr, n: w.cells.length, mult: w.multiple });
    }
    return Array.from(grouped.entries()).slice(0, 3).map(([key, v]) => ({
      key,
      leftPct: (v.sumC / v.n) * 20 + 10,
      topPct: (v.sumR / v.n) * 20 + 10,
      mult: v.mult,
      count: v.n,
    }));
  }, [activeStep, isWinStep]);

  const statusText = useMemo(() => {
    if (!activeStep) return 'Match 5+ connected symbols to win';
    if (isFsTrigger) {
      return `Free Spins Unlocked · ${activeStep.freeSpinsRemaining ?? 8} Spins`;
    }
    if (isSurgeStep) {
      return 'Spore Surge · Glow Cap sprouted';
    }
    if (isInfectStep) {
      const n = activeStep.infectionLinks?.length ?? 0;
      return `Spore Chain · ${n} ${n === 1 ? 'primate' : 'primates'} turned wild`;
    }
    if (isWinStep) {
      const stepW = activeStep.stepMultiple ?? 0;
      const rev = revertSet.size > 0 ? ' · Glow Cap blooms' : '';
      return `Cluster win +${formatMult(stepW)}${rev}`;
    }
    if (freeSpin !== null) {
      return `Free Spin ${freeSpin} · ${activeStep.freeSpinsRemaining ?? 0} left`;
    }
    if (result && stepIdx === result.steps.length - 1 && result.totalMultiple > 0) {
      return `Total win ${formatMult(result.totalMultiple)}`;
    }
    return 'Spore Chain active · 5x5 clusters';
  }, [activeStep, isFsTrigger, isSurgeStep, isInfectStep, isWinStep, revertSet.size, freeSpin, result, stepIdx]);

  const runningTotal = activeStep?.runningMultiple ?? 0;
  const celebTier = result ? getCelebrationTier(result.totalMultiple) : 'none';
  const showBoardPulse =
    !reducedMotion &&
    (isInfectStep || isSurgeStep || (isWinStep && winBeat === 'blast'));

  const chipW = 48;
  const activeMultIndex =
    MULT_STRIP_OFFSET + Math.max(0, Math.min(MULT_LADDER.length - 1, multiplier - 1));
  const trackTranslateX = reelWidth / 2 - (activeMultIndex * chipW + chipW / 2);

  return (
    <div className="sc-board-root" data-testid="spore-canopy-board">
      <style>{SC_STYLES}</style>
      <SharedSvgDefs />

      <div
        className={`sc-frame${isFsMode ? ' sc-fs-active' : ''}${showBoardPulse ? ' sc-pulse' : ''}`}
      >
        {/* Top Bar: Mode Pill + Looping Sliding Multiplier Reel */}
        <div className="sc-mult-bar">
          <div className="sc-mult-meta">
            {isFsMode ? (
              <span className="sc-badge sc-badge-fs" data-testid="board-fs-badge">
                {freeSpin !== null ? `FS ${freeSpin}` : 'FREE SPINS'}
                {typeof activeStep?.freeSpinsRemaining === 'number'
                  ? ` · ${activeStep.freeSpinsRemaining} LEFT`
                  : ''}
              </span>
            ) : (
              <span className="sc-badge sc-badge-step">5x5 · CLUSTERS</span>
            )}
          </div>

          <div
            ref={reelRef}
            className={`sc-mult-reel-wrap${isFsMode ? ' sc-fs-reel' : ''}`}
            data-testid="board-mult-badge"
            aria-label={`Multiplier ${multiplier}x`}
          >
            <div
              className="sc-mult-reel-track"
              style={{ transform: `translateX(${trackTranslateX}px)` }}
            >
              {MULT_REEL_STRIP.map((val, idx) => (
                <div
                  key={`${val}-${idx}`}
                  className={`sc-mult-chip${idx === activeMultIndex ? ' sc-mult-active' : ''}`}
                >
                  {val}×
                </div>
              ))}
            </div>
            <div key={`lens-${multiplier}`} className="sc-mult-lens sc-lens-glow" />
          </div>
        </div>

        {/* Main 5x5 Stage */}
        <div className={`sc-stage${isFsMode ? ' sc-stage-fs' : ''}`}>
          {!reducedMotion && (
            <div className="sc-ambient-layer" aria-hidden="true">
              {AMBIENT_SPORES.map((sp, i) => (
                <span
                  key={i}
                  className="sc-ambient-dot"
                  style={{
                    left: `${sp.x}%`,
                    width: sp.size,
                    height: sp.size,
                    background: sp.color,
                    animationDuration: `${isFsMode ? sp.dur * 0.78 : sp.dur}s`,
                    animationDelay: `${sp.delay}s`,
                  }}
                />
              ))}
            </div>
          )}

          {/* Stable-key 5x5 Grid (no DOM remount churn!) */}
          <div className="sc-grid">
            {Array.from({ length: ROWS }).map((_, r) =>
              Array.from({ length: COLS }).map((__, c) => {
                const key = `${c}:${r}`;
                const symId = grid[c]?.[r] ?? 'sc_spade';
                const prevSym = prevStep?.grid[c]?.[r];
                const isWin = isWinStep && winCellSet.has(key);
                const isDim = isWinStep && winCellSet.size > 0 && !isWin;
                const isInfectTarget = isInfectStep && infectTargetSet.has(key);
                const isInfectSource = isInfectStep && infectSourceSet.has(key);
                const isSurge = isSurgeStep && surgeSet.has(key);
                const isRevert = isWinStep && revertSet.has(key);
                const isBlast = isWin && winBeat === 'blast' && !isRevert;
                const isRevertMorph = isRevert && winBeat === 'blast';
                const shouldCascadeDrop = isCascadeStep && prevSym !== symId;

                const classes = ['sc-cell'];
                if ((c + r) % 2 === 1) classes.push('sc-cell-alt');
                if (isFreshDrop) classes.push('sc-drop');
                else if (shouldCascadeDrop) classes.push('sc-cascade-drop');
                if (isWin && winBeat === 'charge') classes.push('sc-win');
                if (isBlast) classes.push('sc-blast');
                if (isRevertMorph) classes.push('sc-revert-morph');
                if (isDim) classes.push('sc-dim');
                if (isInfectTarget) classes.push('sc-infect-target');
                if (isInfectSource) classes.push('sc-infect-source');
                if (isSurge) classes.push('sc-surge');
                if (isFsTrigger && symId === 'sc_lotus') classes.push('sc-scatter-excite');
                if (!isWin && !isBlast && !isInfectTarget && !isFreshDrop) {
                  if (symId === 'sc_cap' || symId === 'sc_troupe') classes.push('sc-alive-wild');
                  else if (symId === 'sc_lotus' && !isFsTrigger) classes.push('sc-alive-scatter');
                }

                const baseId = activeStep?.baseMonkeys?.[key];
                const delayMs =
                  !reducedMotion && isFreshDrop
                    ? c * 48 + (ROWS - 1 - r) * 20
                    : !reducedMotion && shouldCascadeDrop
                      ? c * 36 + (ROWS - 1 - r) * 16
                      : 0;
                const renderSym = isRevertMorph ? 'sc_cap' : symId;

                return (
                  <div
                    key={key}
                    className={classes.join(' ')}
                    style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
                    data-cell={key}
                    data-sym={renderSym}
                  >
                    <div className={`sc-cell-glow${isRevert ? ' sc-glow-lime' : ''}`} />
                    <div className="sc-cell-inner">
                      <SymbolSvg id={renderSym} baseId={baseId} />
                    </div>
                    {isRevert && <span className="sc-revert-tag">CAP</span>}
                  </div>
                );
              })
            )}
          </div>

          {/* Smooth Glowing SVG VFX Overlay */}
          <svg
            className="sc-overlay-svg"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* Spore Surge Beam + Soft Expanding Rings */}
            {isSurgeStep && activeStep?.addedCaps?.map(([c, r], idx) => {
              const cx = c * 20 + 10;
              const cy = r * 20 + 10;
              return (
                <g key={`surge-${stepIdx}-${idx}`}>
                  <rect
                    className="sc-surge-beam"
                    x={cx - 4.5}
                    y={0}
                    width={9}
                    height={cy + 4}
                    fill="url(#scBeamG)"
                  />
                  <circle
                    className="sc-blast-ring"
                    cx={cx}
                    cy={cy}
                    r={7.5}
                    fill="url(#scBlastFill)"
                    stroke="#fde047"
                    strokeWidth="1.6"
                  />
                </g>
              );
            })}

            {/* Spore Chain Plasma Arcs + Soft Bloom Rings */}
            {isInfectStep && activeStep?.infectionLinks?.map((link, i) => {
              const x1 = link.from[0] * 20 + 10;
              const y1 = link.from[1] * 20 + 10;
              const x2 = link.to[0] * 20 + 10;
              const y2 = link.to[1] * 20 + 10;
              const delay = `${i * 110}ms`;
              return (
                <g key={`arc-${stepIdx}-${i}`}>
                  <line
                    className="sc-link-glow"
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#e879f9"
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    opacity="0.65"
                    style={{ animationDelay: delay }}
                  />
                  <line
                    className="sc-link-core"
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#fef9c3"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    style={{ animationDelay: delay }}
                  />
                  <circle cx={x1} cy={y1} r="2.2" fill="#fde047" />
                  <circle
                    className="sc-blast-ring"
                    cx={x2}
                    cy={y2}
                    r={7}
                    fill="url(#scBlastFill)"
                    stroke="#fde047"
                    strokeWidth="1.5"
                    style={{ animationDelay: delay }}
                  />
                </g>
              );
            })}

            {/* Win Beat 2: Slow, Smooth Glowing Blast Rings & Radiant Orbs */}
            {isWinStep && winBeat === 'blast' && !reducedMotion && Array.from(winCellSet).map((key) => {
              const [cs, rs] = key.split(':');
              const cx = Number(cs) * 20 + 10;
              const cy = Number(rs) * 20 + 10;
              const isRev = revertSet.has(key);
              return (
                <g key={`blast-${stepIdx}-${key}`}>
                  <circle
                    className="sc-blast-ring"
                    cx={cx}
                    cy={cy}
                    r={8}
                    fill="url(#scBlastFill)"
                    stroke={isRev ? '#a3e635' : '#fde047'}
                    strokeWidth={isRev ? '2.2' : '1.6'}
                  />
                  {BLAST_ORBS.map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    const dist = isRev ? 11.5 : 10;
                    return (
                      <circle
                        key={deg}
                        className="sc-blast-orb"
                        cx={cx}
                        cy={cy}
                        r={isRev ? 1.55 : 1.3}
                        fill={isRev ? '#a3e635' : deg % 90 === 0 ? '#fef08a' : '#f0abfc'}
                        style={{
                          ['--dx' as string]: `${(Math.cos(rad) * dist).toFixed(1)}px`,
                          ['--dy' as string]: `${(Math.sin(rad) * dist).toFixed(1)}px`,
                        }}
                      />
                    );
                  })}
                </g>
              );
            })}
          </svg>

          {/* Smooth Floating Cluster Payout Callouts */}
          {isWinStep && floatingCallouts.map((pop) => (
            <div
              key={`pop-${stepIdx}-${pop.key}`}
              className="sc-float-win"
              style={{ left: `${pop.leftPct}%`, top: `${pop.topPct}%` }}
            >
              <div className="sc-float-val">+{formatMult(pop.mult)}</div>
              <div className="sc-float-sub">
                {pop.count} Cluster{multiplier > 1 ? ` · ${multiplier}×` : ''}
              </div>
            </div>
          ))}

          {/* Free Spins Portal Transition */}
          {isFsTrigger && (
            <div className="sc-banner" data-testid="board-fs-banner">
              {!reducedMotion && <div className="sc-banner-rays" />}
              <div className="sc-banner-card">
                <div className="sc-banner-title">Free Spins!</div>
                <div className="sc-banner-sub">
                  {activeStep?.freeSpinsRemaining ?? 8} Spins · Persistent Multiplier
                </div>
              </div>
            </div>
          )}

          {/* Big / Mega / Super Win Smooth Celebration */}
          {celebrating && celebTier !== 'none' && (
            <div className="sc-banner" data-testid="board-celebration-banner">
              <div className="sc-banner-rays" />
              <div className="sc-coin-layer" aria-hidden="true">
                {CELEBRATION_COINS.map((coin, i) => (
                  <span
                    key={i}
                    className="sc-coin"
                    style={{
                      left: `${coin.x}%`,
                      animationDuration: `${coin.dur}s`,
                      animationDelay: `${coin.d}s`,
                      ['--cs' as string]: coin.s,
                    }}
                  />
                ))}
              </div>
              <div className="sc-banner-card">
                <div className="sc-banner-title">
                  {celebTier === 'super'
                    ? 'Super Win!'
                    : celebTier === 'mega'
                      ? 'Mega Win!'
                      : 'Big Win!'}
                </div>
                <div className="sc-banner-amount">{formatMult(celebValue)}</div>
                <div className="sc-banner-sub">Total Spin Multiple</div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Status & Running Win Strip */}
        <div className="sc-win-strip">
          <span className="sc-win-label">{statusText}</span>
          <span
            key={`win-${stepIdx}-${runningTotal}`}
            className={`sc-win-val${isWinStep ? ' sc-val-pop' : ''}`}
            data-testid="board-win-total"
          >
            {runningTotal > 0 ? formatMult(runningTotal) : '0x'}
          </span>
        </div>
      </div>
    </div>
  );
}
