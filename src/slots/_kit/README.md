# Slot kit (`src/slots/_kit`)

Shared building blocks for studio slot packages. Each slot still owns its theme bible, master style sheet, math, score and Board; the kit only removes the plumbing they would otherwise copy.

| File | What it gives a slot |
| --- | --- |
| `mathKit.ts` | `round4`, weighted `pick`, `clean` (drops undefined fields so results are plain JSON), the `seeded` test generator, `simulate` for RTP runs and `volatilityScore`. Pure functions, safe on the studio server. |
| `sim.ts` | RTP run from the command line: `node --experimental-strip-types src/slots/_kit/sim.ts <slot-id> [spins] [seed]`. |
| `score.ts` | `SlotScore`, a Web Audio engine for a six-stem score (pad, bass, drums, pluck, lead, arp) on one clock, with a mix per game state, ducking, a compressor, fixed voice peaks and an effects toolbox (`Fx`) for each slot's cues. Holds the one session-wide music on/off switch. |
| `fx.tsx` | Board pieces: keyframes and timings from the tempo (`kitCss`, `kitVars`), `useSequence` (timed replay with cancel and one `onDone`), `useScore`, `useReducedMotion`, `HudBar` with the music button, `Halo`, `Sparks`, `FrameGlow`, `Banner`, `BigWin`, `Glyph`, `MasterDefs`. |
| `theme.ts` | Contrast helpers for the 96px readability test, and the `WinTier` type. |
| `assets.ts` | `writeAssets` (sprite sheet SVG, PNG at 1x and 2x, JSON atlas) and `buildManifest` (the JSON state-trigger manifest). |
| `packageTests.ts` | Package checks every slot runs: art and meta match the math, readability, manifest matches the audio engine, score in key and in time, headroom, sprites. |

Slots on the kit: Reefline Rush, Frostvein Ways, Brassbell Vault, Emberforge Coins, Starfall Spire.
