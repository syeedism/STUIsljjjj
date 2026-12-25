# Brassbell Vault (`brassbell-vault`)

Original HourDrop Studio slot package: a clocktower vault with 20 fixed lines and a Hold and Win bonus of brass coins, jackpots and a doubling bell.

## 0. Studio defaults used
- Grid: 5x3, 20 fixed lines paying left to right from reel 1.
- RTP held at 96.36%. Max win `MAX_WIN = 3000`. All respins inside one `play(rng)` call.
- No packages beyond React, no network calls, no browser storage, no bonus buy, no fake near-misses.
- Built on the shared kit in `src/slots/_kit`.

## 1. Theme bible (`theme.ts`)
- **Theme:** an original steam-age clocktower vault: pocket watch, copper padlock, gear pair and hourglass, with A to 10 engraved on walnut plates.
- **Palette:** walnut `#1a0f0a`, mahogany `#3a1f14`, frame `#24140d`, cells `#2c1a12` / `#331f15`, brass `#f2b84b` (accent), copper `#ff8a4c` (second accent), gauge teal `#4fd1c5`.
- **Rim lighting:** warm gaslight `#ffe2a8` from the upper left, teal gauge-glass fill from the lower right. Shared gradient `bb-rim`.
- **Safe zones:** symbol art inside x/y 10 to 90; coin value at x 22 to 78, y 38 to 64; 44px HUD band for respin lamps, then a 40px band of jackpot plaques.
- **Music:** 96 BPM, G major, G - Em - C - D, swung eighths.

## 2. Rules
- 20 fixed lines; 3, 4 or 5 of a kind from reel 1 pay as in the table (multiples of the total bet). The Clockwork Wild lands on reels 2 to 4 and stands in for every paying symbol. Coins break a line.
- **Hold and Win:** 6 or more Brass Coins on a spin lock in place and start 3 respins. Only empty cells spin; each has a 7.35% chance of a coin and a 0.35% chance of a Brass Bell. Any landing resets the respins to 3.
- **Coins:** 0.5×, 1×, 2×, 3×, 5×, 8×, 10×, 15× or 25× the bet, or a jackpot coin: Mini 20×, Minor 50×, Major 200×.
- **Brass Bell:** doubles every coin on the board (jackpots included) and fills a cell.
- **Grand:** filling all 15 cells adds 1,000× the bet. The bonus pays the sum of all coins.

## 3. Pay table (one line, multiples of the total bet)

| Symbol | 3 | 4 | 5 |
| --- | ---: | ---: | ---: |
| Pocket Watch | 5 | 20 | 80 |
| Copper Padlock | 4 | 15 | 60 |
| Gear Pair | 3 | 10 | 40 |
| Hourglass | 2.5 | 8 | 30 |
| A, K | 1.2 | 3 | 10 |
| Q | 1 | 2.5 | 8 |
| J, 10 | 0.8 | 2 | 6 |

## 4. Measured results
Command: `node --experimental-strip-types src/slots/_kit/sim.ts brassbell-vault 20000000 12345` (the same run as the RTP test in `math.test.ts`: `node --experimental-strip-types --test src/slots/brassbell-vault/math.test.ts`).

```text
{
  "spins": 20000000,
  "rtp": 0.9664085150058249,
  "error": 0.003165147640519994,
  "hitRate": 0.2134514,
  "featureEvery": 106.13401542127244,
  "featureShare": 0.49757865595492784,
  "best": 3000,
  "sd": 14.154970566051547
}
```

- **RTP:** 96.34% ± 0.14% (one standard error) over 100,000,000 spins on 5 seeds. Seed 12345 alone (20,000,000 spins, the RTP test's run) gave 96.64% ± 0.32%; the other seeds gave 96.26%, 96.38%, 96.26%, 96.14%.
- **Hit rate:** 21.35%.
- **Hold and Win:** about 1 in 106 spins, worth about 50% of the RTP, averaging roughly 51× the bet.
- **Volatility:** 4 of 5 (medium-high), from a standard deviation of 14.2× the bet per spin. Biggest win seen: 3,000× (cap 3,000×).

## 5. Graphics
- One master style sheet: `art.ts` holds `MASTER_DEFS` (rim lights, glows, body gradients) and every symbol drawn in a 100-unit box. The Board, the lobby poster (`src/slots/posterArt.ts`) and the sprite sheets all render from it.
- 96px readability is tested in `package.test.ts`: every symbol's key colour has at least 4.5:1 contrast with both cell colours, every symbol has its own key colour, and art stays inside the 100-unit box. Each symbol also has its own silhouette.
- Sprite sheets in `sprites/`: `symbols.png` (96px cells), `symbols@2x.png`, `symbols.svg` and `symbols.json` (atlas: 12 symbols plus every coin value and the three jackpot coins). Transparent alpha. Rebuild with `node --experimental-strip-types src/slots/brassbell-vault/export-assets.ts` (needs `rsvg-convert` or CairoSVG for the PNGs).
- Every looping animation moves only `transform` or `opacity` and lasts a whole number of beats or bars, so it holds 60fps and stays on the music grid.

## 6. Audio (`audio.ts`, on the shared engine `src/slots/_kit/score.ts`)
- **Background score:** six instrumental stems on one clock: harmonium pad, tuba bass, brushed drums with a tick-tock hat, music box figure, clarinet lead and glockenspiel arpeggio. The mix follows the game: idle, spin, feature (tumbles or respins) and bonus.
- **Music on/off:** a "Music on / Music off" button in the board's top bar. Off silences the score only; sound effects keep playing and the clock keeps time so spins stay on the beat. One switch is shared by every slot on this engine and lasts for the session (nothing is stored). The studio's own mute still silences everything.
- **Sound effects:** a ratchet winding up on spin start, metal reel stops pitched up the scale, coin clinks, a bright bell pair for jackpot coins, the brass bell ringing twice when it doubles the coins, a clock tick on each respin, a pluck when the respins reset, vault bolts and a bell tower for the bonus, one clink per coin as the bonus counts, and a full peal for the Grand.
- **Ascending win tiers:** mallet runs that start higher on the scale and play more notes for each tier (3, 5, 7, 10 notes), with sparkles from tier2 and a string chord and low hit from tier3.
- **No clipping:** music runs through a music bus and the player's switch, effects through their own bus, both into one compressor and a 0.8 master. Every voice has a fixed peak (`SCORE.headroom`), and the package test checks the loudest moment stays under full scale before the compressor.
- **Ducking:** the music drops to 45% under wins, 30% under the feature trigger and 25% under a tier4 fanfare, then recovers.

## 6b. Glow effects (`Board.tsx`, shared pieces in `src/slots/_kit/fx.tsx`)
- A glowing line drawn through each of the best four winning lines; halos, sweeps and sparks on winning cells; locked coins glow and empty cells go dark during the bonus; a copper ripple runs through every coin when a bell doubles them; jackpot plaques light up when their coin is counted; copper frame glow for the bonus.
- Big wins get slow turning light rays behind the count-up.
- With reduced motion the loops hold still, and sparks and sweeps are off.

## 7. Handoff
- `manifest.json`: theme bible, timing, music states, ducking rules and every state trigger with its sound cues and visual. The package test checks every cue in it exists in `audio.ts` and every cue has a trigger.
- Server: `play(rng)` runs on the studio server through `evaluateServerGameRound`, the same as the other guide slots, so HourDrop's fairness numbers seed the spin and the Board only replays it.

