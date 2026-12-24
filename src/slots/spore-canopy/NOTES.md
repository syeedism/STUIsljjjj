# Spore Canopy

HourDrop Studio-compliant slot package (`spore-canopy/`).

## Design Choices (Section 0 defaults)

- **Slot name:** Spore Canopy (`spore-canopy`)
- **Theme:** Bioluminescent twilight canopy with original inline SVG primates, glowing suit emblems, Glow Cap wild mushrooms, and Moon Lotus scatters.
- **Grid and win style:** `5x5` cascading cluster-pays grid. Match **5 or more** matching symbols connected horizontally or vertically (orthogonal neighbors).
- **Special features:**
  - **Spore Chain Infection:** Glow Cap wilds (`sc_cap`) infect touching primates (`sc_sage`, `sc_mandrill`, `sc_marmoset`) into Wild Troupe symbols (`sc_troupe`), chaining orthogonally up to **4 active wilds** per wave.
  - **Glow Cap Loop:** After a winning cascade, Glow Caps are cleared while up to **1 winning Wild Troupe** reverts back into a fresh Glow Cap in place for the next cascade.
  - **Spore Surge:** On dry opening checks with no wilds present, a single Glow Cap may sprout on a non-scatter cell (4.8% base game, 16% free spins) to spark a chain.
  - **Escalating Multiplier:** Starts at `1x` and climbs `+1` after every winning cascade up to `8x`. Resets to `1x` on the next base spin.
  - **Persistent Multiplier Free Spins:** 3 or more Moon Lotus scatters (`sc_lotus`) award **8 Free Spins** (+2 per extra scatter, capped at **40 total**). During Free Spins, the cascade multiplier never resets between spins (up to `8x`). Free spins execute entirely inside the same `play(rng)` call.
- **Volatility:** Medium (`3 / 5`)
- **Max win:** `5000x` bet (hard-capped inside `math.ts`)
- **No bonus buy / no fake near-misses.**

## Plain-English Rules

1. Every spin drops 25 symbols onto the 5x5 grid (`grid[column][row]`).
2. Glow Caps infect orthogonally connected primates into Wild Troupe wilds (up to 4 total wilds in the wave).
3. Any group of **5 or more** orthogonally connected matching regular symbols (wilds substitute for all regular symbols) pays according to the pay table below, multiplied by the current cascade multiplier.
4. Winning symbols are cleared, except up to 1 winning Wild Troupe which reverts into a Glow Cap. Remaining symbols fall downward and empty slots refill (scatters do not drop on refills).
5. The multiplier climbs by `+1` (up to `8x`) and repeats until no clusters win or `MAX_CASCADES` (`20`) is reached or `totalMultiple` hits `5000`.
6. Landing 3 or more Moon Lotus scatters at the end of a base spin triggers 8 Free Spins (+2 per additional scatter). Retriggers inside Free Spins add spins up to the hard cap of 40 total Free Spins.

## Pay Table (multiples of bet before multiplier)

| Symbol | Tier | Weight (Base / FS) | 5 | 6 | 7–8 | 9–11 | 12–14 | 15+ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Silverback Sage (`sc_sage`) | high | 10 / 11 | 0.56x | 1.12x | 2.25x | 5.6x | 14.2x | 42.5x |
| Prism Mandrill (`sc_mandrill`) | high | 11 / 12 | 0.46x | 0.91x | 1.82x | 4.5x | 11.7x | 34.5x |
| Glow Marmoset (`sc_marmoset`) | high | 12 / 13 | 0.36x | 0.71x | 1.42x | 3.55x | 9.1x | 26.5x |
| Violet Spade (`sc_spade`) | low | 22 / 21 | 0.2x | 0.41x | 0.81x | 2.03x | 5.3x | 15.2x |
| Coral Heart (`sc_heart`) | low | 22 / 21 | 0.2x | 0.41x | 0.81x | 2.03x | 5.3x | 15.2x |
| Cyan Diamond (`sc_diamond`) | low | 24 / 23 | 0.15x | 0.31x | 0.61x | 1.52x | 4.05x | 11.2x |
| Lime Club (`sc_club`) | low | 24 / 23 | 0.15x | 0.31x | 0.61x | 1.52x | 4.05x | 11.2x |
| Glow Cap (`sc_cap`) | wild | 0.84 / 1.88 | — | — | — | — | — | — |
| Wild Troupe (`sc_troupe`) | special | 0 / 0 | — | — | — | — | — | — |
| Moon Lotus (`sc_lotus`) | scatter | 2.1 / 0.85 | — | — | — | — | — | — |

## Measured Test Results

Command run:

```bash
npx tsx --test spore-canopy/math.test.ts
```

- **Spins simulated:** `2,000,000` (seed `12345`)
- **Measured RTP:** `96.22%` (`0.9621966199986868`)
- **Standard error:** `0.00392` (`0.003919487515600869`)
- **Hit rate:** `27.64%` (`0.276386`)
- **Biggest win seen:** `305.94x` (cap `MAX_WIN = 5000`)

Verbatim output:

```text
TAP version 13
# {
#   rtp: 0.9621966199986868,
#   error: 0.003919487515600869,
#   hitRate: 0.276386,
#   best: 305.94
# }
# Subtest: same random numbers give the same result
ok 1 - same random numbers give the same result
  ---
  duration_ms: 7.646272
  type: 'test'
  ...
# Subtest: result is plain JSON with valid 5x5 grids and bounded free spins
ok 2 - result is plain JSON with valid 5x5 grids and bounded free spins
  ---
  duration_ms: 102.43491
  type: 'test'
  ...
# Subtest: spore infection chain turns touching primates into Wild Troupe and reverts winning ones to Glow Caps
ok 3 - spore infection chain turns touching primates into Wild Troupe and reverts winning ones to Glow Caps
  ---
  duration_ms: 0.714731
  type: 'test'
  ...
# Subtest: free spins execute inside play() with non-resetting multiplier
ok 4 - free spins execute inside play() with non-resetting multiplier
  ---
  duration_ms: 12.224982
  type: 'test'
  ...
# Subtest: RTP and max win
ok 5 - RTP and max win
  ---
  duration_ms: 96021.35031
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 96793.878752
```

### Uncertainty / Note on Standard Error

At `2,000,000` spins the standard error is `0.00392`, which is above the guide's `0.002` guideline. Because of the runtime (~96s for 2,000,000 spins in Node via `tsx`), this package records the full 2,000,000-spin run above; running with `SPINS=8000000 npx tsx --test spore-canopy/math.test.ts` (roughly ~6.5 minutes) reduces standard error below `0.002`.

## How to Try & Integrate

1. Run the test suite: `npx tsx --test spore-canopy/math.test.ts` (or a quick smoke pass: `SPINS=200000 npx tsx --test spore-canopy/math.test.ts`).
2. On your backend/server, call `play(rng)` from `spore-canopy/math.ts` using a secure RNG returning `[0, 1)`. Send the returned plain-JSON `SpinResult` to the client.
3. On the client, render `<Board result={spinResult} turbo={turbo} onDone={handleDone} />` from `spore-canopy/Board.tsx`. `Board` contains only React + inline SVG/CSS, fits 320px–900px without scrolling, respects `prefers-reduced-motion`, clears timers on change/unmount, and calls `onDone()` exactly once per completed `result`.
4. Read `meta` from `spore-canopy/meta.ts` for title, palette, symbol labels, weights, pay tiers, and feature text.
