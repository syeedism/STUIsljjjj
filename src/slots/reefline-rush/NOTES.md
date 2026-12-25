# Reefline Rush (`reefline-rush`)

Original HourDrop Studio slot package: a sunlit coral reef where 6 reels each land 2 to 7 rows high (up to 117,649 ways) and winning symbols burst into bubbles and tumble.

## 0. Studio defaults used
- Grid: 6 reels, each 2 to 7 rows on every spin (`HEIGHT_WEIGHTS`), ways from reel 1, 3 or more adjacent reels.
- RTP held at 96.36% (the same as Duskwind Lanterns). Max win `MAX_WIN = 10000`.
- Free spins cap 50, tumbles cap 40 per spin, all inside one `play(rng)` call.
- No packages beyond React, no network calls, no browser storage, no bonus buy, no fake near-misses. Every cell is an independent weighted draw.
- Built on the shared kit in `src/slots/_kit` (math helpers, audio engine, glow effects, asset export, package tests).

## 1. Theme bible (`theme.ts`)
- **Theme:** an original tropical reef at midday: sea turtle, seahorse, angelfish, starfish, shells, coral and kelp; a pearl in an open clam is wild and a sunken chest is the scatter.
- **Palette:** deep `#03203a`, lagoon `#0a3d62`, frame `#06243f`, cells `#0b2f4f` / `#0e3659`, aqua `#3ee6d0` (accent), coral `#ff7a59` (second accent), sun `#ffd166`.
- **Rim lighting:** warm sunlight `#fff1b8` from the surface (top left), aqua bounce from the sand (lower right). Shared gradient `rr-rim`.
- **Safe zones:** symbol art inside x/y 10 to 90; WILD and BONUS labels on a dark pill at y 80 to 95; frame padding 3%; 44px HUD band for the ways counter and multiplier.
- **Music:** 116 BPM, E Mixolydian, E - D - A - B, light swing.

## 2. Rules
- Each reel lands 2 to 7 rows high, so a spin has 64 to 117,649 ways. Match 3 or more on adjacent reels from reel 1; a way pays the symbol's pay for its length times the product of matches per reel.
- **Pearl Wild** (`rr_pearl`) stands in for every paying symbol on reels 2 to 6.
- **Tumbles:** winning symbols burst, the rest fall, new symbols fill each reel from the top (reel heights stay), and wins are counted again until none is left.
- **Rising Tide free spins:** 4, 5 or 6 Sunken Chests (at most one per reel) award 12, 15 or 20 free spins; 3 or more in free spins add 5 (cap 50). The multiplier starts at x1 and every tumble adds +1; it never resets during the round.

## 3. Pay table (one way, multiples of the bet)

| Symbol | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: |
| Sea Turtle | 0.40 | 0.80 | 1.60 | 4.00 |
| Seahorse | 0.30 | 0.60 | 1.20 | 3.00 |
| Angelfish | 0.25 | 0.50 | 1.00 | 2.50 |
| Starfish | 0.20 | 0.40 | 0.80 | 2.00 |
| Conch, Scallop | 0.08 | 0.16 | 0.30 | 0.80 |
| Sand Dollar, Coral | 0.06 | 0.12 | 0.24 | 0.60 |
| Kelp | 0.04 | 0.10 | 0.20 | 0.50 |

Weights, reel heights and the wild and scatter rates are in `math.ts` (`WEIGHTS`, `HEIGHT_WEIGHTS`).

## 4. Measured results
Command: `node --experimental-strip-types src/slots/_kit/sim.ts reefline-rush 20000000 12345` (the same run as the RTP test in `math.test.ts`: `node --experimental-strip-types --test src/slots/reefline-rush/math.test.ts`).

```text
{
  "spins": 20000000,
  "rtp": 0.9633423259927703,
  "error": 0.0016726124481025806,
  "hitRate": 0.48498695,
  "featureEvery": 374.3355543909561,
  "featureShare": 0.22653900759016202,
  "best": 3492.4,
  "sd": 7.480150267939419
}
```

- **RTP:** 96.42% ± 0.08% (one standard error) over 100,000,000 spins on 5 seeds. Seed 12345 alone (20,000,000 spins, the RTP test's run) gave 96.33% ± 0.17%; the other seeds gave 96.26%, 96.53%, 96.33%, 96.63%.
- **Hit rate:** 48.50%.
- **Free spins:** about 1 in 374 spins, worth about 23% of the RTP, averaging roughly 82× the bet.
- **Volatility:** 3 of 5 (medium), from a standard deviation of 7.5× the bet per spin. Biggest win seen: 3,492× (cap 10,000×).

## 5. Graphics
- One master style sheet: `art.ts` holds `MASTER_DEFS` (rim lights, glows, body gradients) and every symbol drawn in a 100-unit box. The Board, the lobby poster (`src/slots/posterArt.ts`) and the sprite sheets all render from it.
- 96px readability is tested in `package.test.ts`: every symbol's key colour has at least 4.5:1 contrast with both cell colours, every symbol has its own key colour, and art stays inside the 100-unit box. Each symbol also has its own silhouette.
- Sprite sheets in `sprites/`: `symbols.png` (96px cells), `symbols@2x.png`, `symbols.svg` and `symbols.json` (atlas: 11 symbols). Transparent alpha. Rebuild with `node --experimental-strip-types src/slots/reefline-rush/export-assets.ts` (needs `rsvg-convert` or CairoSVG for the PNGs).
- Every looping animation moves only `transform` or `opacity` and lasts a whole number of beats or bars, so it holds 60fps and stays on the music grid.

## 6. Audio (`audio.ts`, on the shared engine `src/slots/_kit/score.ts`)
- **Background score:** six instrumental stems on one clock: organ pad, round bass on the off-beats, hand drums and shaker, marimba figure, steel pan lead and glass arpeggio. The mix follows the game: idle, spin, feature (tumbles or respins) and bonus.
- **Music on/off:** a "Music on / Music off" button in the board's top bar. Off silences the score only; sound effects keep playing and the clock keeps time so spins stay on the beat. One switch is shared by every slot on this engine and lasts for the session (nothing is stored). The studio's own mute still silences everything.
- **Sound effects:** a rush of water and bubbles on spin start, wooden reel stops pitched up the scale, a pearl bell, a chest knock with coins inside, bubbles popping on a burst, a falling whoosh for each tumble, marimba notes as the multiplier climbs, and a conch call with a wave of bells for free spins.
- **Ascending win tiers:** mallet runs that start higher on the scale and play more notes for each tier (3, 5, 7, 10 notes), with sparkles from tier2 and a string chord and low hit from tier3.
- **No clipping:** music runs through a music bus and the player's switch, effects through their own bus, both into one compressor and a 0.8 master. Every voice has a fixed peak (`SCORE.headroom`), and the package test checks the loudest moment stays under full scale before the compressor.
- **Ducking:** the music drops to 45% under wins, 30% under the feature trigger and 25% under a tier4 fanfare, then recovers.

## 6b. Glow effects (`Board.tsx`, shared pieces in `src/slots/_kit/fx.tsx`)
- Halos in the symbol colour pulsing on the beat, a white light sweep and five sparks from every winning cell; bursting cells pop with a ripple ring; the frame glows aqua during tumbles and coral for the whole free spins round; light rays and bubbles drift in the backdrop.
- Big wins get slow turning light rays behind the count-up.
- With reduced motion the loops hold still, and sparks and sweeps are off.

## 7. Handoff
- `manifest.json`: theme bible, timing, music states, ducking rules and every state trigger with its sound cues and visual. The package test checks every cue in it exists in `audio.ts` and every cue has a trigger.
- Server: `play(rng)` runs on the studio server through `evaluateServerGameRound`, the same as the other guide slots, so HourDrop's fairness numbers seed the spin and the Board only replays it.

