import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SpinResult, Step } from './math';

export interface BoardProps {
  result: SpinResult | null;
  turbo: boolean;
  onDone: () => void;
}

const COLS = 6;
const ROWS = 5;
const WHEEL_VALUES = [5, 10, 15, 25, 50, 100] as const;
const WHEEL_COLORS = ['#0c4a6e', '#155e75', '#0e7490', '#b45309', '#c2410c', '#991b1b'] as const;
const BLAST_ORBS = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const AMBIENT_BUBBLES = [
  { x: 10, size: 7, dur: 11.5, delay: 0.4 },
  { x: 28, size: 5, dur: 13.2, delay: 2.8 },
  { x: 47, size: 8, dur: 12.1, delay: 1.1 },
  { x: 68, size: 6, dur: 14.0, delay: 3.6 },
  { x: 86, size: 7, dur: 10.8, delay: 0.9 },
] as const;

const CELEBRATION_COINS = [
  { x: 11, d: 0.0, s: 0.95, dur: 2.25 },
  { x: 24, d: 0.3, s: 1.05, dur: 2.45 },
  { x: 38, d: 0.14, s: 0.85, dur: 2.15 },
  { x: 52, d: 0.42, s: 1.1, dur: 2.55 },
  { x: 66, d: 0.18, s: 0.95, dur: 2.3 },
  { x: 80, d: 0.48, s: 0.9, dur: 2.2 },
  { x: 91, d: 0.65, s: 0.85, dur: 2.1 },
] as const;

const IDLE_GRID: string[][] = [
  ['av_sapphire', 'av_chalice', 'av_ruby', 'av_compass', 'av_amethyst'],
  ['av_emerald', 'av_helm', 'av_sapphire', 'av_crown', 'av_ruby'],
  ['av_ruby', 'av_chest', 'av_leviathan', 'av_emerald', 'av_chalice'],
  ['av_amethyst', 'av_crown', 'av_helm', 'av_compass', 'av_sapphire'],
  ['av_compass', 'av_ruby', 'av_emerald', 'av_chest', 'av_amethyst'],
  ['av_sapphire', 'av_emerald', 'av_chalice', 'av_ruby', 'av_helm'],
];

const IDLE_STICKY = new Set<string>(['2-2']);

const AV_STYLES = `
.av-board-root {
  width: 100%;
  max-width: 610px;
  min-width: 280px;
  margin: 0 auto;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #f8fafc;
  user-select: none;
  box-sizing: border-box;
}
.av-board-root *, .av-board-root *::before, .av-board-root *::after {
  box-sizing: border-box;
}
.av-defs {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
}
.av-frame {
  position: relative;
  border-radius: 20px;
  padding: 10px;
  background: linear-gradient(165deg, #0a2948 0%, #041326 52%, #07203a 100%);
  border: 1.5px solid rgba(56, 189, 248, 0.52);
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(186, 230, 253, 0.18);
  overflow: hidden;
  transition: border-color 480ms ease;
}
.av-frame.av-fs-active {
  border-color: rgba(251, 191, 36, 0.9);
  background: linear-gradient(165deg, #0e3252 0%, #05162b 52%, #1a2436 100%);
}
.av-frame.av-surge-active {
  border-color: rgba(253, 224, 71, 0.96);
}
.av-frame.av-pulse {
  animation: avFrameBreath 720ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Top HUD: Charge Meter + Status + Multiplier Wheel */
.av-hud {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  padding: 6px 10px;
  border-radius: 14px;
  background: rgba(3, 14, 28, 0.82);
  border: 1px solid rgba(56, 189, 248, 0.25);
}
.av-charge-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.av-charge-label {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(125, 211, 252, 0.85);
  white-space: nowrap;
}
.av-orbs {
  display: flex;
  align-items: center;
  gap: 6px;
}
.av-orb {
  position: relative;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 35%, #163a5c 0%, #081c30 85%);
  border: 1.5px solid rgba(56, 189, 248, 0.32);
  overflow: hidden;
  transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1), border-color 360ms ease;
}
.av-orb::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(circle at 35% 30%, #fef08a 0%, #22d3ee 58%, #0284c7 100%);
  opacity: 0;
  transform: scale(0.4);
  transition: opacity 420ms ease, transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}
.av-orb.av-orb-lit {
  border-color: #fde047;
  transform: scale(1.1);
}
.av-orb.av-orb-lit::after {
  opacity: 1;
  transform: scale(1);
}
.av-orb.av-orb-gold::after {
  background: radial-gradient(circle at 35% 30%, #ffffff 0%, #fde047 50%, #f59e0b 100%);
}
.av-charge-tag {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.06em;
  color: #fde047;
  margin-left: 2px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.av-hud-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  flex: 1;
  text-align: center;
}
.av-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  line-height: 1.15;
  white-space: nowrap;
}
.av-badge-base {
  background: rgba(8, 30, 56, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.42);
  color: #bae6fd;
  font-variant-numeric: tabular-nums;
}
.av-badge-fs {
  background: linear-gradient(135deg, #0284c7 0%, #0ea5e9 55%, #f59e0b 100%);
  border: 1px solid #fef08a;
  color: #03101d;
}
.av-badge-surge {
  background: linear-gradient(135deg, #f59e0b 0%, #fde047 100%);
  border: 1px solid #ffffff;
  color: #1c1002;
}
.av-hud-running {
  font-size: 12px;
  font-weight: 900;
  color: #fde047;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* Inline SVG Multiplier Wheel */
.av-wheel-wrap {
  position: relative;
  width: 58px;
  height: 58px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.av-wheel-rotator {
  width: 58px;
  height: 58px;
  transform-origin: center center;
  transition: transform 980ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.av-wheel-pointer {
  position: absolute;
  top: -3px;
  left: 50%;
  transform: translateX(-50%);
  width: 0;
  height: 0;
  border-left: 5px solid transparent;
  border-right: 5px solid transparent;
  border-top: 8px solid #fde047;
  z-index: 3;
}
.av-wheel-hub {
  position: absolute;
  inset: 17px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 30%, #0f385f 0%, #031122 100%);
  border: 1.5px solid #fbbf24;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 900;
  color: #fef08a;
  font-variant-numeric: tabular-nums;
  z-index: 2;
  pointer-events: none;
}
.av-wheel-wrap.av-wheel-flash .av-wheel-hub {
  animation: avHubPulse 760ms ease both;
}

/* Stage + 6x5 Grid */
.av-stage {
  position: relative;
  border-radius: 14px;
  padding: 5px;
  background: linear-gradient(180deg, rgba(2, 12, 24, 0.94) 0%, rgba(5, 22, 42, 0.96) 100%);
  border: 1px solid rgba(56, 189, 248, 0.28);
  overflow: hidden;
  contain: layout paint;
}
.av-bubbles {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}
.av-bubble {
  position: absolute;
  bottom: -14px;
  border-radius: 999px;
  border: 1px solid rgba(125, 211, 252, 0.32);
  background: radial-gradient(circle at 30% 30%, rgba(224, 242, 254, 0.26) 0%, rgba(34, 211, 238, 0.04) 70%);
  animation: avBubbleRise var(--av-dur, 12s) linear infinite;
  animation-delay: var(--av-delay, 0s);
  opacity: 0;
  will-change: transform, opacity;
}
.av-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  grid-template-rows: repeat(5, minmax(0, 1fr));
  gap: 5px;
  aspect-ratio: 6 / 5;
  width: 100%;
}

/* Cell + GPU-only Glow Backing Layer */
.av-cell {
  position: relative;
  border-radius: 11px;
  background: linear-gradient(180deg, #092440 0%, #06182c 100%);
  border: 1px solid rgba(56, 189, 248, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  transform: translateZ(0);
}
.av-cell.av-cell-alt {
  background: linear-gradient(180deg, #0c2c4d 0%, #081e36 100%);
}
.av-cell.av-cell-sticky {
  border-color: rgba(34, 211, 238, 0.72);
  background: radial-gradient(circle at 50% 50%, rgba(14, 116, 144, 0.42) 0%, #071e36 85%);
}
.av-cell-glow {
  position: absolute;
  inset: -4px;
  border-radius: 14px;
  background: radial-gradient(circle at 50% 50%, rgba(254, 240, 138, 0.72) 0%, rgba(34, 211, 238, 0.42) 48%, rgba(34, 211, 238, 0) 76%);
  opacity: 0;
  pointer-events: none;
  z-index: 0;
  will-change: opacity, transform;
}
.av-cell-glow.av-glow-scatter {
  background: radial-gradient(circle at 50% 50%, rgba(254, 240, 138, 0.9) 0%, rgba(251, 191, 36, 0.48) 52%, rgba(251, 191, 36, 0) 78%);
}
.av-cell-glow.av-glow-sticky {
  opacity: 0.42;
  background: radial-gradient(circle at 50% 50%, rgba(34, 211, 238, 0.5) 0%, rgba(14, 165, 233, 0.16) 58%, rgba(14, 165, 233, 0) 78%);
  animation: avStickyBreath 3.2s ease-in-out infinite;
}

.av-sym-wrap {
  position: relative;
  z-index: 2;
  width: 86%;
  height: 86%;
  display: flex;
  align-items: center;
  justify-content: center;
  will-change: transform, opacity;
}
.av-sym-svg {
  width: 100%;
  height: 100%;
  display: block;
}

/* Sticky anchor brass clasps */
.av-clasp {
  position: absolute;
  width: 7px;
  height: 7px;
  border-radius: 2px;
  border: 1.5px solid #fbbf24;
  pointer-events: none;
  z-index: 3;
}
.av-clasp-tl { top: 2px; left: 2px; border-right: 0; border-bottom: 0; }
.av-clasp-tr { top: 2px; right: 2px; border-left: 0; border-bottom: 0; }
.av-clasp-bl { bottom: 2px; left: 2px; border-right: 0; border-top: 0; }
.av-clasp-br { bottom: 2px; right: 2px; border-left: 0; border-top: 0; }

/* Landing drop */
.av-sym-drop {
  animation: avDropIn var(--av-drop-dur, 640ms) cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: var(--av-drop-delay, 0ms);
}
.av-turbo .av-sym-drop {
  animation-duration: 210ms;
  animation-delay: 0ms;
}

/* Two-beat slow glowing win blast (transform & opacity only!) */
.av-cell.av-cell-win .av-cell-glow {
  animation: avGlowChargeBlast var(--av-win-dur, 1480ms) cubic-bezier(0.22, 1, 0.36, 1) both;
}
.av-cell.av-cell-win .av-sym-wrap {
  animation: avSymChargeBlast var(--av-win-dur, 1480ms) cubic-bezier(0.22, 1, 0.36, 1) both;
}
.av-cell.av-cell-win.av-cell-sticky .av-sym-wrap {
  animation: avStickyWinPulse var(--av-win-dur, 1480ms) cubic-bezier(0.22, 1, 0.36, 1) both;
}
.av-turbo .av-cell.av-cell-win .av-cell-glow,
.av-turbo .av-cell.av-cell-win .av-sym-wrap {
  animation-duration: 420ms;
}

/* Scatter trigger glow */
.av-cell.av-cell-scatter .av-cell-glow {
  animation: avScatterGlow 1600ms ease-in-out infinite;
}
.av-cell.av-cell-scatter .av-sym-wrap {
  animation: avScatterPop 950ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Expanding soft blast ring & orbs */
.av-blast-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 4;
}
.av-blast-ring {
  position: absolute;
  inset: 8%;
  border-radius: 999px;
  border: 2px solid rgba(254, 240, 138, 0.92);
  opacity: 0;
  animation: avBlastRing var(--av-win-dur, 1480ms) cubic-bezier(0.16, 1, 0.3, 1) both;
  will-change: transform, opacity;
}
.av-blast-orb {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 6px;
  height: 6px;
  margin: -3px 0 0 -3px;
  border-radius: 999px;
  background: radial-gradient(circle, #ffffff 0%, #fde047 55%, #22d3ee 100%);
  opacity: 0;
  animation: avBlastOrb var(--av-win-dur, 1480ms) cubic-bezier(0.16, 1, 0.3, 1) both;
  will-change: transform, opacity;
}
.av-turbo .av-blast-ring,
.av-turbo .av-blast-orb {
  animation-duration: 420ms;
}

/* Floating step win badge */
.av-win-pop {
  position: absolute;
  left: 50%;
  top: 42%;
  transform: translate(-50%, -50%);
  z-index: 6;
  padding: 6px 16px;
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(6, 26, 48, 0.94) 0%, rgba(12, 48, 78, 0.94) 100%);
  border: 1.5px solid #fde047;
  color: #fef08a;
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  pointer-events: none;
  animation: avWinPopFloat var(--av-win-dur, 1480ms) cubic-bezier(0.22, 1, 0.36, 1) both;
  will-change: transform, opacity;
}
.av-win-pop.av-pop-surge {
  background: linear-gradient(135deg, #b45309 0%, #f59e0b 55%, #fde047 100%);
  border-color: #ffffff;
  color: #09131f;
  font-size: 20px;
}

/* Surge beam sweep overlay */
.av-surge-overlay {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 50%, rgba(254, 240, 138, 0.3) 0%, rgba(34, 211, 238, 0.14) 55%, rgba(3, 13, 26, 0) 80%);
  animation: avOverlayFade 1400ms ease both;
}
.av-surge-banner {
  padding: 12px 24px;
  border-radius: 18px;
  background: linear-gradient(135deg, #082f49 0%, #0e7490 45%, #d97706 100%);
  border: 2px solid #fef08a;
  text-align: center;
  animation: avBannerPop 1400ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.av-surge-banner-title {
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #e0f2fe;
}
.av-surge-banner-val {
  font-size: 32px;
  font-weight: 900;
  line-height: 1.05;
  color: #fef08a;
  font-variant-numeric: tabular-nums;
}

/* Big Win Celebration Coins */
.av-celebration {
  position: absolute;
  inset: 0;
  z-index: 8;
  pointer-events: none;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 50%, rgba(251, 191, 36, 0.24) 0%, rgba(3, 13, 26, 0.55) 75%);
  animation: avCelebrationFade 2200ms ease both;
}
.av-coin {
  position: absolute;
  top: -28px;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: radial-gradient(circle at 35% 30%, #fffbeb 0%, #fde047 45%, #d97706 90%);
  border: 1.5px solid #fef08a;
  animation: avCoinFall var(--av-dur, 2.2s) linear both;
  animation-delay: var(--av-delay, 0s);
  will-change: transform, opacity;
}
.av-celebration-card {
  position: relative;
  z-index: 2;
  padding: 14px 28px;
  border-radius: 20px;
  background: linear-gradient(160deg, rgba(6, 26, 48, 0.96) 0%, rgba(14, 52, 82, 0.96) 100%);
  border: 2px solid #fde047;
  text-align: center;
}
.av-celebration-tier {
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #7dd3fc;
}
.av-celebration-mult {
  font-size: 34px;
  font-weight: 900;
  color: #fef08a;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

/* Slow ambient wheel spin inside sticky wild */
.av-wild-ring {
  transform-origin: 50px 50px;
  animation: avSlowSpin 9s linear infinite;
}

/* Status ribbon beneath stage */
.av-footer-strip {
  margin-top: 7px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: rgba(186, 230, 253, 0.8);
  padding: 0 2px;
}
.av-footer-strip strong {
  color: #fde047;
  font-variant-numeric: tabular-nums;
}

/* GPU-only Keyframes */
@keyframes avDropIn {
  0% { transform: translateY(-28px) scale(0.92); opacity: 0; }
  68% { transform: translateY(3px) scale(1.02); opacity: 1; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}
@keyframes avGlowChargeBlast {
  0% { opacity: 0; transform: scale(0.75); }
  38% { opacity: 0.95; transform: scale(1.08); }
  62% { opacity: 1; transform: scale(1.18); }
  100% { opacity: 0; transform: scale(1.38); }
}
@keyframes avSymChargeBlast {
  0% { transform: scale(1); opacity: 1; }
  36% { transform: scale(1.14); opacity: 1; }
  58% { transform: scale(1.22); opacity: 0.96; }
  100% { transform: scale(0.28); opacity: 0; }
}
@keyframes avStickyWinPulse {
  0% { transform: scale(1); opacity: 1; }
  42% { transform: scale(1.16); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes avStickyBreath {
  0%, 100% { opacity: 0.34; transform: scale(0.96); }
  50% { opacity: 0.62; transform: scale(1.06); }
}
@keyframes avBlastRing {
  0%, 40% { opacity: 0; transform: scale(0.5); }
  56% { opacity: 0.92; transform: scale(0.88); }
  100% { opacity: 0; transform: scale(1.55); }
}
@keyframes avBlastOrb {
  0%, 42% { opacity: 0; transform: rotate(var(--av-ang)) translateX(4px) scale(0.6); }
  58% { opacity: 1; transform: rotate(var(--av-ang)) translateX(18px) scale(1.15); }
  100% { opacity: 0; transform: rotate(var(--av-ang)) translateX(42px) scale(0.25); }
}
@keyframes avScatterGlow {
  0%, 100% { opacity: 0.55; transform: scale(0.94); }
  50% { opacity: 1; transform: scale(1.14); }
}
@keyframes avScatterPop {
  0% { transform: scale(1); }
  40% { transform: scale(1.18); }
  100% { transform: scale(1.05); }
}
@keyframes avWinPopFloat {
  0% { opacity: 0; transform: translate(-50%, -35%) scale(0.75); }
  22% { opacity: 1; transform: translate(-50%, -52%) scale(1.06); }
  78% { opacity: 1; transform: translate(-50%, -64%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -82%) scale(0.9); }
}
@keyframes avFrameBreath {
  0% { transform: scale(1); }
  40% { transform: scale(1.012); }
  100% { transform: scale(1); }
}
@keyframes avHubPulse {
  0% { transform: scale(1); }
  45% { transform: scale(1.22); }
  100% { transform: scale(1); }
}
@keyframes avOverlayFade {
  0% { opacity: 0; }
  18% { opacity: 1; }
  80% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes avBannerPop {
  0% { transform: scale(0.7); opacity: 0; }
  22% { transform: scale(1.06); opacity: 1; }
  78% { transform: scale(1); opacity: 1; }
  100% { transform: scale(1.08); opacity: 0; }
}
@keyframes avCelebrationFade {
  0% { opacity: 0; }
  12% { opacity: 1; }
  84% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes avCoinFall {
  0% { transform: translateY(0) scale(var(--av-s, 1)) rotate(0deg); opacity: 0; }
  12% { opacity: 1; }
  88% { opacity: 1; }
  100% { transform: translateY(380px) scale(var(--av-s, 1)) rotate(460deg); opacity: 0; }
}
@keyframes avBubbleRise {
  0% { transform: translateY(0) translateX(0); opacity: 0; }
  15% { opacity: 0.65; }
  50% { transform: translateY(-190px) translateX(6px); opacity: 0.5; }
  100% { transform: translateY(-380px) translateX(-4px); opacity: 0; }
}
@keyframes avSlowSpin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .av-board-root *, .av-board-root *::before, .av-board-root *::after {
    animation-duration: 1ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 1ms !important;
  }
}

@media (max-width: 420px) {
  .av-frame { padding: 7px; border-radius: 16px; }
  .av-hud { padding: 5px 7px; gap: 6px; }
  .av-grid { gap: 3.5px; }
  .av-cell { border-radius: 8px; }
  .av-orb { width: 14px; height: 14px; }
  .av-wheel-wrap, .av-wheel-rotator { width: 48px; height: 48px; }
  .av-wheel-hub { inset: 14px; font-size: 9px; }
  .av-charge-label { font-size: 8px; }
}
`;

const SymbolSvg = React.memo(function SymbolSvg({ id }: { id: string }) {
  switch (id) {
    case 'av_chalice':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Golden Chalice">
          <ellipse cx="50" cy="84" rx="26" ry="7" fill="url(#avGold)" stroke="#fef08a" strokeWidth="2" />
          <rect x="43" y="57" width="14" height="25" rx="4" fill="url(#avGoldDark)" stroke="#fde047" strokeWidth="1.5" />
          <path d="M24 22 H76 L70 52 C68 62 60 66 50 66 C40 66 32 62 30 52 Z" fill="url(#avGold)" stroke="#fef08a" strokeWidth="2.5" />
          <ellipse cx="50" cy="22" rx="26" ry="6" fill="#fef08a" opacity="0.88" />
          <ellipse cx="50" cy="22" rx="20" ry="3.5" fill="#78350f" />
          <path d="M50 32 L57 44 L50 56 L43 44 Z" fill="url(#avRuby)" stroke="#fecdd3" strokeWidth="1.5" />
          <circle cx="38" cy="34" r="3" fill="#ffffff" opacity="0.65" />
        </svg>
      );
    case 'av_crown':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Coral Crown">
          <path d="M16 68 L14 34 L34 48 L50 20 L66 48 L86 34 L84 68 Z" fill="url(#avCoral)" stroke="#fde047" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="16" y="64" width="68" height="14" rx="5" fill="url(#avGold)" stroke="#fef08a" strokeWidth="2" />
          <circle cx="50" cy="20" r="5" fill="#fef08a" />
          <circle cx="15" cy="33" r="4.2" fill="#7dd3fc" />
          <circle cx="85" cy="33" r="4.2" fill="#7dd3fc" />
          <circle cx="34" cy="71" r="4" fill="#22d3ee" />
          <circle cx="50" cy="71" r="4.5" fill="#fb7185" />
          <circle cx="66" cy="71" r="4" fill="#22d3ee" />
        </svg>
      );
    case 'av_chest':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Pearl Chest">
          <path d="M16 48 C16 26 30 22 50 22 C70 22 84 26 84 48 Z" fill="url(#avChestWood)" stroke="#fbbf24" strokeWidth="2.5" />
          <rect x="14" y="46" width="72" height="34" rx="6" fill="url(#avChestWood)" stroke="#fbbf24" strokeWidth="2.5" />
          <rect x="28" y="23" width="8" height="57" fill="url(#avGold)" />
          <rect x="64" y="23" width="8" height="57" fill="url(#avGold)" />
          <rect x="14" y="45" width="72" height="6" fill="url(#avGold)" />
          <circle cx="50" cy="52" r="9" fill="url(#avGold)" stroke="#fef08a" strokeWidth="2" />
          <circle cx="50" cy="51" r="4.2" fill="#e0f2fe" />
        </svg>
      );
    case 'av_helm':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Brass Helm">
          <path d="M22 76 L78 76 L72 64 L28 64 Z" fill="url(#avGoldDark)" stroke="#fde047" strokeWidth="2" />
          <circle cx="50" cy="46" r="28" fill="url(#avBrass)" stroke="#fef08a" strokeWidth="2.5" />
          <circle cx="50" cy="46" r="16" fill="url(#avCyan)" stroke="#fbbf24" strokeWidth="3" />
          <path d="M35 46 H65 M50 31 V61" stroke="#fef08a" strokeWidth="2.5" opacity="0.85" />
          <circle cx="43" cy="39" r="3.5" fill="#ffffff" opacity="0.7" />
          <circle cx="24" cy="46" r="4" fill="#fbbf24" />
          <circle cx="76" cy="46" r="4" fill="#fbbf24" />
        </svg>
      );
    case 'av_ruby':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Ruby Gem">
          <polygon points="32,16 68,16 86,36 86,64 68,84 32,84 14,64 14,36" fill="url(#avRuby)" stroke="#fecdd3" strokeWidth="2.5" />
          <polygon points="36,26 64,26 74,40 74,60 64,74 36,74 26,60 26,40" fill="#fb7185" opacity="0.35" />
          <polygon points="36,26 50,16 64,26 50,42" fill="#ffe4e6" opacity="0.55" />
        </svg>
      );
    case 'av_emerald':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Sea Emerald">
          <polygon points="50,14 82,32 82,68 50,86 18,68 18,32" fill="url(#avEmerald)" stroke="#a7f3d0" strokeWidth="2.5" />
          <polygon points="50,26 70,38 70,62 50,74 30,62 30,38" fill="#6ee7b7" opacity="0.3" />
          <polygon points="50,14 68,36 50,44 32,36" fill="#ecfdf5" opacity="0.5" />
        </svg>
      );
    case 'av_sapphire':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Deep Sapphire">
          <polygon points="50,12 82,50 50,88 18,50" fill="url(#avSapphire)" stroke="#bae6fd" strokeWidth="2.5" />
          <polygon points="50,25 69,50 50,75 31,50" fill="#7dd3fc" opacity="0.35" />
          <polygon points="50,12 66,42 50,48 34,42" fill="#e0f2fe" opacity="0.6" />
        </svg>
      );
    case 'av_amethyst':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Tide Amethyst">
          <polygon points="50,15 80,38 68,82 32,82 20,38" fill="url(#avAmethyst)" stroke="#e9d5ff" strokeWidth="2.5" />
          <polygon points="50,28 66,42 60,72 40,72 34,42" fill="#d8b4fe" opacity="0.35" />
          <polygon points="50,15 64,38 50,44 36,38" fill="#faf5ff" opacity="0.55" />
        </svg>
      );
    case 'av_leviathan':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Abyssal Core Wild">
          <circle cx="50" cy="50" r="42" fill="#05213a" stroke="#22d3ee" strokeWidth="3.5" />
          <g className="av-wild-ring">
            <circle cx="50" cy="50" r="35" fill="none" stroke="#fde047" strokeWidth="2.5" strokeDasharray="10 8" />
          </g>
          <circle cx="50" cy="50" r="24" fill="url(#avCyan)" stroke="#e0f2fe" strokeWidth="2" />
          <path d="M50 28 L57 43 L72 50 L57 57 L50 72 L43 57 L28 50 L43 43 Z" fill="#fef08a" stroke="#083344" strokeWidth="1.5" />
          <rect x="20" y="69" width="60" height="19" rx="7" fill="#082f49" stroke="#fde047" strokeWidth="2" />
          <text x="50" y="82.5" textAnchor="middle" fill="#fef08a" fontSize="13.5" fontWeight="900" letterSpacing="1.2">
            WILD
          </text>
        </svg>
      );
    case 'av_compass':
      return (
        <svg viewBox="0 0 100 100" className="av-sym-svg" aria-label="Star Compass Scatter">
          <circle cx="50" cy="48" r="36" fill="#07223d" stroke="url(#avGold)" strokeWidth="4" />
          <polygon points="50,12 58,40 86,48 58,56 50,84 42,56 14,48 42,40" fill="url(#avGold)" stroke="#fef08a" strokeWidth="1.5" />
          <polygon points="50,24 55,45 76,48 55,51 50,72 45,51 24,48 45,45" fill="url(#avCyan)" />
          <circle cx="50" cy="48" r="6" fill="#ffffff" />
          <rect x="12" y="72" width="76" height="19" rx="8" fill="#b45309" stroke="#fef08a" strokeWidth="1.8" />
          <text x="50" y="85" textAnchor="middle" fill="#fffbeb" fontSize="10.8" fontWeight="900" letterSpacing="0.8">
            SCATTER
          </text>
        </svg>
      );
    default:
      return null;
  }
});

function formatMult(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}×` : `${rounded.toFixed(2)}×`;
}

function stepDuration(step: Step, turbo: boolean, reduced: boolean): number {
  if (reduced) return 90;
  switch (step.event) {
    case 'land':
      return turbo ? 220 : 720;
    case 'win':
      return turbo ? 420 : 1480;
    case 'surge':
      return turbo ? 400 : 1400;
    case 'wheel':
      return turbo ? 380 : 1320;
    case 'fs_trigger':
      return turbo ? 460 : 1850;
    case 'fs_retrigger':
      return turbo ? 420 : 1500;
    case 'fs_end':
      return turbo ? 320 : 1150;
    case 'cap':
      return turbo ? 450 : 1650;
    default:
      return turbo ? 260 : 750;
  }
}

function wheelSectorPath(idx: number, total: number, r = 46): string {
  const start = ((idx * 360) / total - 90 - 180 / total) * (Math.PI / 180);
  const end = (((idx + 1) * 360) / total - 90 - 180 / total) * (Math.PI / 180);
  const x1 = 50 + r * Math.cos(start);
  const y1 = 50 + r * Math.sin(start);
  const x2 = 50 + r * Math.cos(end);
  const y2 = 50 + r * Math.sin(end);
  return `M50 50 L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

export default function Board({ result, turbo, onDone }: BoardProps) {
  const [stepIdx, setStepIdx] = useState<number>(-1);
  const [showCelebration, setShowCelebration] = useState<boolean>(false);

  // Refs prevent turbo toggles from ever restarting an in-flight spin!
  const turboRef = useRef<boolean>(turbo);
  const onDoneRef = useRef<() => void>(onDone);
  const reducedRef = useRef<boolean>(false);

  useEffect(() => {
    turboRef.current = turbo;
  }, [turbo]);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedRef.current = e.matches;
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Single sequential step timer driven strictly by `result` identity
  useEffect(() => {
    setShowCelebration(false);
    if (!result || result.steps.length === 0) {
      setStepIdx(-1);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const advance = (idx: number) => {
      if (cancelled) return;
      setStepIdx(idx);
      const step = result.steps[idx];
      const dur = stepDuration(step, turboRef.current, reducedRef.current);

      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (idx + 1 < result.steps.length) {
          advance(idx + 1);
        } else if (result.totalMultiple >= 15 && !reducedRef.current) {
          setShowCelebration(true);
          timerId = window.setTimeout(() => {
            if (cancelled) return;
            setShowCelebration(false);
            onDoneRef.current();
          }, turboRef.current ? 750 : 2100);
        } else {
          onDoneRef.current();
        }
      }, dur);
    };

    advance(0);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [result]);

  // Never flash the final step when result exists and stepIdx is still -1
  const activeStep: Step | null =
    result && result.steps.length > 0
      ? stepIdx >= 0
        ? result.steps[Math.min(stepIdx, result.steps.length - 1)]
        : result.steps[0]
      : null;

  const grid = activeStep ? activeStep.grid : IDLE_GRID;
  const isFreeSpin = activeStep ? activeStep.freeSpin !== null : false;
  const isSurge = activeStep?.event === 'surge';
  const isWheel = activeStep?.event === 'wheel';
  const isWin = activeStep?.event === 'win';
  const isLand = activeStep?.event === 'land';
  const isTrigger = activeStep?.event === 'fs_trigger' || activeStep?.event === 'fs_retrigger';
  const chargeOrbs = activeStep ? activeStep.chargeOrbs : 0;
  const wheelIndex = activeStep ? activeStep.wheelIndex : 0;
  const displayMult = activeStep ? activeStep.multiplier : 1;

  const stickySet = useMemo(() => {
    if (!activeStep) return IDLE_STICKY;
    const set = new Set<string>();
    for (let i = 0; i < activeStep.stickyWilds.length; i++) {
      const [c, r] = activeStep.stickyWilds[i];
      set.add(`${c}-${r}`);
    }
    return set;
  }, [activeStep]);

  const winSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeStep?.winCells) return set;
    for (let i = 0; i < activeStep.winCells.length; i++) {
      const [c, r] = activeStep.winCells[i];
      set.add(`${c}-${r}`);
    }
    return set;
  }, [activeStep]);

  const scatterSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeStep?.scatterCells) return set;
    for (let i = 0; i < activeStep.scatterCells.length; i++) {
      const [c, r] = activeStep.scatterCells[i];
      set.add(`${c}-${r}`);
    }
    return set;
  }, [activeStep]);

  const wheelRotation = -wheelIndex * (360 / WHEEL_VALUES.length);

  const celebrationTier =
    result && result.totalMultiple >= 50
      ? 'SUPER WIN'
      : result && result.totalMultiple >= 25
        ? 'MEGA WIN'
        : 'BIG WIN';

  const statusLabel = (() => {
    if (!activeStep) return '6×5 Vault Ready';
    if (activeStep.event === 'fs_trigger') return `${activeStep.fsAwarded ?? 10} Free Spins`;
    if (activeStep.event === 'fs_retrigger') return `+${activeStep.fsAwarded ?? 4} Spins`;
    if (activeStep.event === 'surge') return '5× Surge!';
    if (activeStep.event === 'wheel') return `Wheel ${activeStep.multiplier}×`;
    if (activeStep.event === 'cap') return 'Max Win Cap';
    if (activeStep.event === 'fs_end') return 'Bonus Complete';
    if (isFreeSpin) return `FS ${activeStep.freeSpin}/${activeStep.freeSpinsTotal}`;
    return 'Base Vault';
  })();

  return (
    <div className={`av-board-root${turbo ? ' av-turbo' : ''}`}>
      <style>{AV_STYLES}</style>

      {/* Single shared SVG gradient defs (no nested SVGs) */}
      <svg className="av-defs" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="avGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="avGoldDark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
          <linearGradient id="avBrass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="45%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
          <linearGradient id="avChestWood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#92400e" />
            <stop offset="100%" stopColor="#451a03" />
          </linearGradient>
          <linearGradient id="avCoral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="55%" stopColor="#f43f5e" />
            <stop offset="100%" stopColor="#9f1239" />
          </linearGradient>
          <linearGradient id="avRuby" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="55%" stopColor="#e11d48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
          <linearGradient id="avEmerald" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="55%" stopColor="#059669" />
            <stop offset="100%" stopColor="#064e3b" />
          </linearGradient>
          <linearGradient id="avSapphire" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="55%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </linearGradient>
          <linearGradient id="avAmethyst" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c084fc" />
            <stop offset="55%" stopColor="#9333ea" />
            <stop offset="100%" stopColor="#581c87" />
          </linearGradient>
          <radialGradient id="avCyan" cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="45%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#0369a1" />
          </radialGradient>
        </defs>
      </svg>

      <div
        className={`av-frame${isFreeSpin ? ' av-fs-active' : ''}${isSurge ? ' av-surge-active' : ''}${isWin || isSurge ? ' av-pulse' : ''}`}
      >
        {/* Top HUD: Charge Meter + Status + Multiplier Wheel */}
        <div className="av-hud">
          <div className="av-charge-group">
            <span className="av-charge-label">
              {isFreeSpin ? 'Wheel Charge' : '5× Surge Charge'}
            </span>
            <div className="av-orbs">
              {[0, 1, 2].map((orbIdx) => {
                const lit = orbIdx < chargeOrbs || isSurge;
                return (
                  <span
                    key={orbIdx}
                    className={`av-orb${lit ? ' av-orb-lit' : ''}${isSurge || (isFreeSpin && chargeOrbs === 3) ? ' av-orb-gold' : ''}`}
                  />
                );
              })}
              <span className="av-charge-tag">{Math.min(3, chargeOrbs)}/3</span>
            </div>
          </div>

          <div className="av-hud-center">
            <span
              className={`av-badge${
                isSurge ? ' av-badge-surge' : isFreeSpin ? ' av-badge-fs' : ' av-badge-base'
              }`}
            >
              {statusLabel}
            </span>
            <span className="av-hud-running">
              {activeStep && activeStep.runningMultiple > 0
                ? formatMult(activeStep.runningMultiple)
                : '0.00×'}
            </span>
          </div>

          <div
            className={`av-wheel-wrap${isWheel || isSurge ? ' av-wheel-flash' : ''}`}
            aria-label={`Multiplier wheel at ${displayMult}x`}
          >
            <div className="av-wheel-pointer" />
            <div
              className="av-wheel-rotator"
              style={{ transform: `rotate(${wheelRotation}deg)` }}
            >
              <svg viewBox="0 0 100 100" className="av-sym-svg">
                <circle cx="50" cy="50" r="48" fill="#041326" stroke="#fbbf24" strokeWidth="2.5" />
                {WHEEL_VALUES.map((val, idx) => {
                  const angle = (idx * 360) / WHEEL_VALUES.length;
                  const rad = ((angle - 90) * Math.PI) / 180;
                  const tx = 50 + 34 * Math.cos(rad);
                  const ty = 50 + 34 * Math.sin(rad);
                  return (
                    <g key={val}>
                      <path
                        d={wheelSectorPath(idx, WHEEL_VALUES.length)}
                        fill={WHEEL_COLORS[idx]}
                        stroke="#fbbf24"
                        strokeWidth="1"
                      />
                      <text
                        x={tx}
                        y={ty}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#fef9c3"
                        fontSize="11"
                        fontWeight="900"
                        transform={`rotate(${angle}, ${tx}, ${ty})`}
                      >
                        {val}×
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="av-wheel-hub">{displayMult}×</div>
          </div>
        </div>

        {/* 6x5 Stage */}
        <div className="av-stage">
          <div className="av-bubbles" aria-hidden="true">
            {AMBIENT_BUBBLES.map((b, i) => (
              <span
                key={i}
                className="av-bubble"
                style={{
                  left: `${b.x}%`,
                  width: `${b.size}px`,
                  height: `${b.size}px`,
                  ['--av-dur' as string]: `${b.dur}s`,
                  ['--av-delay' as string]: `${b.delay}s`,
                }}
              />
            ))}
          </div>

          <div className="av-grid" data-testid="av-grid">
            {Array.from({ length: ROWS }).map((_, r) =>
              Array.from({ length: COLS }).map((__, c) => {
                const key = `${c}-${r}`;
                const symId = grid[c]?.[r] ?? 'av_sapphire';
                const isCellSticky = stickySet.has(key);
                const isCellWin = isWin && winSet.has(key);
                const isCellScatter = isTrigger && scatterSet.has(key);
                const isAlt = (c + r) % 2 === 1;

                const cellClasses = [
                  'av-cell',
                  isAlt ? 'av-cell-alt' : '',
                  isCellSticky ? 'av-cell-sticky' : '',
                  isCellWin ? 'av-cell-win' : '',
                  isCellScatter ? 'av-cell-scatter' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                const glowClasses = [
                  'av-cell-glow',
                  isCellScatter ? 'av-glow-scatter' : '',
                  isCellSticky && !isCellWin ? 'av-glow-sticky' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                const dropDelay = isLand && !isCellSticky ? c * 38 + (ROWS - 1 - r) * 18 : 0;

                return (
                  <div key={key} className={cellClasses}>
                    <div
                      key={isCellWin ? `${stepIdx}-win-g` : isCellScatter ? `${stepIdx}-scat-g` : 'steady-g'}
                      className={glowClasses}
                    />
                    {isCellSticky && (
                      <>
                        <span className="av-clasp av-clasp-tl" aria-hidden="true" />
                        <span className="av-clasp av-clasp-tr" aria-hidden="true" />
                        <span className="av-clasp av-clasp-bl" aria-hidden="true" />
                        <span className="av-clasp av-clasp-br" aria-hidden="true" />
                      </>
                    )}
                    <div
                      key={isLand && !isCellSticky ? `${stepIdx}-drop` : isCellWin ? `${stepIdx}-win` : 'steady'}
                      className={`av-sym-wrap${isLand && !isCellSticky ? ' av-sym-drop' : ''}`}
                      style={
                        isLand && !isCellSticky
                          ? ({ ['--av-drop-delay' as string]: `${dropDelay}ms` } as React.CSSProperties)
                          : undefined
                      }
                    >
                      <SymbolSvg id={symId} />
                    </div>
                    {isCellWin && !isCellSticky && (
                      <div key={`${stepIdx}-blast`} className="av-blast-layer" aria-hidden="true">
                        <span className="av-blast-ring" />
                        {BLAST_ORBS.map((ang) => (
                          <span
                            key={ang}
                            className="av-blast-orb"
                            style={{ ['--av-ang' as string]: `${ang}deg` } as React.CSSProperties}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Floating Step Win Callout */}
          {isWin && activeStep && activeStep.stepMultiple > 0 && (
            <div key={`pop-${stepIdx}`} className="av-win-pop">
              +{formatMult(activeStep.stepMultiple)}
            </div>
          )}

          {/* Base 5x Surge Overlay */}
          {isSurge && activeStep && (
            <div key={`surge-${stepIdx}`} className="av-surge-overlay">
              <div className="av-surge-banner">
                <div className="av-surge-banner-title">Abyssal Surge</div>
                <div className="av-surge-banner-val">5× BONUS</div>
              </div>
            </div>
          )}

          {/* Wheel Upgrade Overlay */}
          {isWheel && activeStep && (
            <div key={`wheel-${stepIdx}`} className="av-surge-overlay">
              <div className="av-surge-banner">
                <div className="av-surge-banner-title">Wheel Upgraded</div>
                <div className="av-surge-banner-val">{activeStep.multiplier}×</div>
              </div>
            </div>
          )}

          {/* Free Spins Trigger Overlay */}
          {isTrigger && activeStep && (
            <div key={`trig-${stepIdx}`} className="av-surge-overlay">
              <div className="av-surge-banner">
                <div className="av-surge-banner-title">
                  {activeStep.event === 'fs_retrigger' ? 'Retrigger' : 'Free Spins Unlocked'}
                </div>
                <div className="av-surge-banner-val">
                  +{activeStep.fsAwarded ?? 10} SPINS
                </div>
              </div>
            </div>
          )}

          {/* Big/Mega/Super Win Celebration */}
          {showCelebration && result && (
            <div className="av-celebration" aria-hidden="true">
              {CELEBRATION_COINS.map((coin, i) => (
                <span
                  key={i}
                  className="av-coin"
                  style={
                    {
                      left: `${coin.x}%`,
                      ['--av-delay' as string]: `${coin.d}s`,
                      ['--av-s' as string]: coin.s,
                      ['--av-dur' as string]: `${coin.dur}s`,
                    } as React.CSSProperties
                  }
                />
              ))}
              <div className="av-celebration-card">
                <div className="av-celebration-tier">{celebrationTier}</div>
                <div className="av-celebration-mult">{formatMult(result.totalMultiple)}</div>
              </div>
            </div>
          )}
        </div>

        <div className="av-footer-strip">
          <span>{isFreeSpin ? 'Twin Sticky Wilds Locked' : 'Center Sticky Wild Locked'}</span>
          <span>
            Wheel: <strong>5×–100×</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
