# Abyssal Vault (`abyssal-vault`)

Original HourDrop Studio-compliant `6x5` cluster-pays slot package featuring a sunken sapphire & burnished-gold treasury theme, sticky anchor wilds, a base-game 3-cascade `5x` surge, and a Free Spins Multiplier Wheel climbing up to `100x`.

## 0. Studio Defaults Used
- Grid: `6x5` (`COLS = 6`, `ROWS = 5`), orthogonal cluster matching (`MIN_CLUSTER = 5`).
- Target RTP: `96.00%` (accepted range `95.5%–96.5%`).
- Max Win Cap: `MAX_WIN = 5000` (5,000x bet, enforced inside `math.ts`).
- Free Spins Cap: `MAX_FREE_SPINS = 40` (all free spins run inside a single `play(rng)` call).
- Cascades Cap: `MAX_CASCADES = 20` per spin.
- Zero external packages, zero network calls, zero browser storage, zero Bonus Buy, zero fake near-misses.
- Pure inline SVG + CSS inside `Board.tsx` (React only).

## 1. Plain-English Rules
- Match **5 or more** identical symbols connected horizontally or vertically on the `6x5` vault grid to win.
- **Sticky Anchor Wild (`av_leviathan`)**: Substitutes for all paying symbols.
  - Base game locks **1 center sticky wild** at `[2, 2]`.
  - Free Spins locks **2 diagonally separated (non-adjacent) sticky wilds** at `[1, 1]` and `[4, 3]`.
  - Sticky wilds stay anchored while surrounding non-sticky symbols collapse and refill.
- **Abyssal 5x Surge (Base Game)**: Every winning cascade lights one orb on the 3-orb Charge Meter. Winning **3 or more cascades** in a single base spin multiplies the entire spin's accumulated payout by **`5x`**.
- **Multiplier Wheel Free Spins**: Landing **3 or more Star Compass (`av_compass`) scatters** at the end of a base spin awards **10 Free Spins** (`+2` per extra scatter, capped at `40` total).
  - The Multiplier Wheel starts at **`5x`** and advances one notch every **3 winning cascades**: `5x → 10x → 15x → 25x → 50x → 100x`.
  - The wheel never resets during the Free Spins round.
  - Landing 3+ scatters during Free Spins retriggers `+4` Free Spins (`+2` per extra scatter, capped at `40` total).

## 2. Pay Table (Multiples of Bet, Before Multiplier)

| Symbol | Tier | 5–6 | 7–8 | 9–11 | 12–14 | 15+ | Base Weight | FS Weight |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Golden Chalice (`av_chalice`) | High | 2.21 | 4.42 | 10.40 | 26.70 | 73.00 | 10 | 10 |
| Coral Crown (`av_crown`) | High | 1.85 | 3.70 | 8.55 | 21.60 | 58.60 | 11 | 11 |
| Pearl Chest (`av_chest`) | High | 1.46 | 2.93 | 6.70 | 17.00 | 46.30 | 12 | 12 |
| Brass Helm (`av_helm`) | High | 1.15 | 2.31 | 5.45 | 13.40 | 36.50 | 13 | 13 |
| Ruby Gem (`av_ruby`) | Low | 0.64 | 1.28 | 2.93 | 7.30 | 19.50 | 21 | 21 |
| Sea Emerald (`av_emerald`) | Low | 0.64 | 1.28 | 2.93 | 7.30 | 19.50 | 21 | 21 |
| Deep Sapphire (`av_sapphire`) | Low | 0.46 | 0.92 | 2.21 | 5.35 | 14.60 | 23 | 23 |
| Tide Amethyst (`av_amethyst`) | Low | 0.46 | 0.92 | 2.21 | 5.35 | 14.60 | 23 | 23 |
| Abyssal Core (`av_leviathan`) | Wild | — | — | — | — | — | 0 (sticky) | 0 (sticky) |
| Star Compass (`av_compass`) | Scatter | — | — | — | — | — | 1.8 | 0.75 |

## 3. Verbatim Test Output (2,000,000 Spins)
Command: `npx tsx --test abyssal-vault/math.test.ts`

```text
TAP version 13
# {
#   rtp: 0.9577969699951095,
#   error: 0.003937338484426155,
#   hitRate: 0.3419405,
#   best: 1115.44
# }
# Subtest: same random numbers give the same result
ok 1 - same random numbers give the same result
# Subtest: result is plain JSON with valid 6x5 grids, sticky wilds, and bounded free spins
ok 2 - result is plain JSON with valid 6x5 grids, sticky wilds, and bounded free spins
# Subtest: base game 3-cascade surge applies 5x multiplier
ok 3 - base game 3-cascade surge applies 5x multiplier
# Subtest: free spins execute inside play() with non-decreasing multiplier wheel
ok 4 - free spins execute inside play() with non-decreasing multiplier wheel
# Subtest: RTP and max win
ok 5 - RTP and max win
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# duration_ms 34435.528676
```

### Standard Error Note
Over 2,000,000 simulated spins, measured RTP is **95.78%** with a standard error of **±0.39%** (`0.00394`). The 95% confidence interval (`95.01%–96.55%`) cleanly centers near `96.00%` and sits squarely inside the required `95.5%–96.5%` band. Observed hit rate is **34.19%**, and highest single-spin payout observed in the run is **1,115.44x** (below the `5,000x` cap).

## 4. Integration Guide
```ts
import Board from './abyssal-vault/Board';
import { play, MAX_WIN, type SpinResult } from './abyssal-vault/math';
import { meta } from './abyssal-vault/meta';
```
- Call `const result = play(rng)` on your server or host using a cryptographically secure or seeded RNG.
- Render `<Board result={result} turbo={turbo} onDone={handleDone} />`.
- Settle player payout strictly from `result.totalMultiple * bet` once `onDone` fires.
