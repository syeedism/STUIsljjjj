# Starfall Spire (`starfall-spire`)

Original HourDrop Studio slot package: a 6x5 pay-anywhere game in an observatory on a crystal spire, with tumbles, nova multiplier stars and a free spins multiplier that keeps growing.

## 0. Studio defaults used
- Grid: 6x5, pays anywhere: 8 or more of a symbol anywhere on the board.
- RTP held at 96.36%. Max win `MAX_WIN = 5000`. Free spins cap 40, tumbles cap 30, all inside one `play(rng)` call.
- No packages beyond React, no network calls, no browser storage, no bonus buy, no fake near-misses.
- Built on the shared kit in `src/slots/_kit`. Same family of mechanics as other pay-anywhere tumble games, with an original theme, art, names and rules of its own.

## 1. Theme bible (`theme.ts`)
- **Theme:** an original night observatory: sunburst, ringed planet, brass telescope and crescent moon, with five cut-crystal shards (each with its own cut, so colour is never the only difference).
- **Palette:** void `#070818`, nebula `#1b1446`, frame `#0d0b2a`, cells `#14113a` / `#1a1648`, starlight `#ffd56b` (accent), nova pink `#ff5fd2` (second accent), cyan `#66e7ff`.
- **Rim lighting:** white-gold starlight `#fff4cc` from the upper left, magenta nebula fill from the lower right. Shared gradient `sf-rim`.
- **Safe zones:** symbol art inside x/y 10 to 90; nova value at x 24 to 76, y 38 to 64; 44px HUD band for free spins and the total multiplier.
- **Music:** 124 BPM, A natural minor, Am - F - C - G.

## 2. Rules
- 8 or more of a paying symbol anywhere pays (tiers 8-9, 10-11, 12+). Winning symbols burst, the rest fall, new ones fill from the top, and wins are counted again until none is left.
- **Nova stars** land with x2 to x100 and stay through the tumbles. When a spin's tumbles end with a win, every nova on the board is added up and multiplies that spin's win.
- **Astrolabe** scatter: 4, 5 or 6 anywhere pay 3×, 5× or 50× and 4 or more award 15 free spins; 3 or more in free spins add 5 (cap 40).
- **Free spins:** novas land more often. Every nova in a winning spin adds to one total multiplier that keeps growing for the whole round, and that total multiplies each winning spin that has novas.

## 3. Pay table (anywhere, multiples of the bet)

| Symbol | 8-9 | 10-11 | 12+ |
| --- | ---: | ---: | ---: |
| Sunburst | 15 | 40 | 80 |
| Ringed Planet | 4 | 15 | 40 |
| Brass Telescope | 3 | 8 | 25 |
| Crescent Moon | 2 | 3 | 18 |
| Rose Shard | 1.5 | 2.5 | 15 |
| Gold Shard | 1.2 | 2 | 12 |
| Green Shard | 0.8 | 1.5 | 8 |
| Blue Shard | 0.6 | 1.2 | 6 |
| Violet Shard | 0.4 | 1 | 3 |

## 4. Measured results
Command: `node --experimental-strip-types src/slots/_kit/sim.ts starfall-spire 20000000 12345` (the same run as the RTP test in `math.test.ts`: `node --experimental-strip-types --test src/slots/starfall-spire/math.test.ts`).

```text
{
  "spins": 20000000,
  "rtp": 0.9641911750010306,
  "error": 0.001951916131483082,
  "hitRate": 0.25389115,
  "featureEvery": 242.26860320036826,
  "featureShare": 0.34281936878300995,
  "best": 2119.6,
  "sd": 8.729234312749178
}
```

- **RTP:** 96.30% ± 0.09% (one standard error) over 100,000,000 spins on 5 seeds. Seed 12345 alone (20,000,000 spins, the RTP test's run) gave 96.42% ± 0.20%; the other seeds gave 96.23%, 96.13%, 96.32%, 96.40%.
- **Hit rate:** 25.39%.
- **Free spins:** about 1 in 242 spins, worth about 34% of the RTP, averaging roughly 80× the bet.
- **Volatility:** 3 of 5 (medium), from a standard deviation of 8.7× the bet per spin. Biggest win seen: 2,120× (cap 5,000×).

## 5. Graphics
- One master style sheet: `art.ts` holds `MASTER_DEFS` (rim lights, glows, body gradients) and every symbol drawn in a 100-unit box. The Board, the lobby poster (`src/slots/posterArt.ts`) and the sprite sheets all render from it.
- 96px readability is tested in `package.test.ts`: every symbol's key colour has at least 4.5:1 contrast with both cell colours, every symbol has its own key colour, and art stays inside the 100-unit box. Each symbol also has its own silhouette.
- Sprite sheets in `sprites/`: `symbols.png` (96px cells), `symbols@2x.png`, `symbols.svg` and `symbols.json` (atlas: 11 symbols plus the nova at every value). Transparent alpha. Rebuild with `node --experimental-strip-types src/slots/starfall-spire/export-assets.ts` (needs `rsvg-convert` or CairoSVG for the PNGs).
- Every looping animation moves only `transform` or `opacity` and lasts a whole number of beats or bars, so it holds 60fps and stays on the music grid.

## 6. Audio (`audio.ts`, on the shared engine `src/slots/_kit/score.ts`)
- **Background score:** six instrumental stems on one clock: wide synth pad, pulsing bass, light electronic drums, harp figure, soaring synth lead and synth arpeggio. The mix follows the game: idle, spin, feature (tumbles or respins) and bonus.
- **Music on/off:** a "Music on / Music off" button in the board's top bar. Off silences the score only; sound effects keep playing and the clock keeps time so spins stay on the beat. One switch is shared by every slot on this engine and lasts for the session (nothing is stored). The studio's own mute still silences everything.
- **Sound effects:** a rising filter sweep on spin start, glass reel stops, a bell for each nova that rings higher for bigger values, astrolabe chimes, crystals shattering on a burst, a falling whoosh per tumble, a charge-up and a burst of light when the novas multiply the win, and a deep gong with a cascade of bells for free spins.
- **Ascending win tiers:** mallet runs that start higher on the scale and play more notes for each tier (3, 5, 7, 10 notes), with sparkles from tier2 and a string chord and low hit from tier3.
- **No clipping:** music runs through a music bus and the player's switch, effects through their own bus, both into one compressor and a 0.8 master. Every voice has a fixed peak (`SCORE.headroom`), and the package test checks the loudest moment stays under full scale before the compressor.
- **Ducking:** the music drops to 45% under wins, 30% under the feature trigger and 25% under a tier4 fanfare, then recovers.

## 6b. Glow effects (`Board.tsx`, shared pieces in `src/slots/_kit/fx.tsx`)
- Halos, sweeps and sparks on wins; bursting crystals pop with a ripple ring; novas pulse together and a badge shows their sum, then the win times the multiplier; cyan frame glow during tumbles and pink for free spins; the nebula breathes and shooting stars cross the backdrop.
- Big wins get slow turning light rays behind the count-up.
- With reduced motion the loops hold still, and sparks and sweeps are off.

## 7. Handoff
- `manifest.json`: theme bible, timing, music states, ducking rules and every state trigger with its sound cues and visual. The package test checks every cue in it exists in `audio.ts` and every cue has a trigger.
- Server: `play(rng)` runs on the studio server through `evaluateServerGameRound`, the same as the other guide slots, so HourDrop's fairness numbers seed the spin and the Board only replays it.

