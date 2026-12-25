# Emberforge Coins (`emberforge-coins`)

Original HourDrop Studio slot package: a mountain foundry with 243 ways and a Forge Respins bonus on a board that grows from 5x3 to 5x6.

## 0. Studio defaults used
- Grid: 5x3, 243 ways from reel 1. Bonus board grows to 5x6 (30 cells).
- RTP held at 96.36%. Max win `MAX_WIN = 4000`. All respins inside one `play(rng)` call.
- No packages beyond React, no network calls, no browser storage, no bonus buy, no fake near-misses.
- Built on the shared kit in `src/slots/_kit`.

## 1. Theme bible (`theme.ts`)
- **Theme:** an original smithy inside a mountain: forge hammer, iron helm, oak shield and bellows, with five carved runestones.
- **Palette:** soot `#120806`, forge `#2a0f08`, frame `#1c0b06`, cells `#24100a` / `#2c140c`, molten `#ff8a1f` (accent), ember `#ff4d3d` (second accent), gold `#ffc94a`, steel `#9fb3c8`.
- **Rim lighting:** molten light `#ffb36b` from the forge below (lower left), cool steel fill from a high window (upper right). Shared gradient `ef-rim`.
- **Safe zones:** symbol art inside x/y 10 to 90; coin value at x 22 to 78, y 38 to 64; locked bonus rows shown as an iron grate.
- **Music:** 108 BPM, D harmonic minor, Dm - Bb - Gm - A.

## 2. Rules
- 243 ways: 3, 4 or 5 matching on adjacent reels from reel 1, paying the symbol's pay times the product of matches per reel. The Molten Wild lands on reels 2 to 4.
- **Forge Respins:** 6 or more Molten Coins lock and start 3 respins on the 5x3 board. Only empty open cells spin; any landing resets the respins to 3.
- Each empty cell, each respin: 8.27% coin, 2.23% anvil (a coin once every row is open), 0.45% crucible.
- **Coins:** 0.5× to 25× the bet. **Anvil:** carries a coin value and opens one more row above (up to 6 rows). **Crucible:** takes the value of every other token on the board at the moment it lands.
- **Full Forge:** filling all 30 cells of the 6-row board doubles the bonus. The bonus pays the sum of all tokens.

## 3. Pay table (one way, multiples of the bet)

| Symbol | 3 | 4 | 5 |
| --- | ---: | ---: | ---: |
| Forge Hammer | 2.0 | 6 | 20 |
| Iron Helm | 1.6 | 5 | 16 |
| Oak Shield | 1.2 | 4 | 12 |
| Bellows | 1.0 | 3 | 10 |
| Fire Rune, Stone Rune | 0.40 | 1.0 | 3.5 |
| Wind Rune, Wave Rune | 0.35 | 0.9 | 2.8 |
| Star Rune | 0.30 | 0.7 | 2.2 |

## 4. Measured results
Command: `node --experimental-strip-types src/slots/_kit/sim.ts emberforge-coins 20000000 12345` (the same run as the RTP test in `math.test.ts`: `node --experimental-strip-types --test src/slots/emberforge-coins/math.test.ts`).

```text
{
  "spins": 20000000,
  "rtp": 0.9635449650030408,
  "error": 0.0020789633380389077,
  "hitRate": 0.24211375,
  "featureEvery": 125.02031580131771,
  "featureShare": 0.5658564413735234,
  "best": 4000,
  "sd": 9.297406693169744
}
```

- **RTP:** 96.34% ± 0.09% (one standard error) over 100,000,000 spins on 8 seeds. Seed 12345 alone (20,000,000 spins, the RTP test's run) gave 96.35% ± 0.21%; the other seeds gave 96.04%, 96.30%, 96.40%, 96.61%, 96.52%, 96.35%, 96.16%.
- **Hit rate:** 24.21%.
- **Forge Respins:** about 1 in 125 spins, worth about 57% of the RTP, averaging roughly 68× the bet.
- **Volatility:** 3 of 5 (medium), from a standard deviation of 9.3× the bet per spin. Biggest win seen: 4,000× (cap 4,000×).

## 5. Graphics
- One master style sheet: `art.ts` holds `MASTER_DEFS` (rim lights, glows, body gradients) and every symbol drawn in a 100-unit box. The Board, the lobby poster (`src/slots/posterArt.ts`) and the sprite sheets all render from it.
- 96px readability is tested in `package.test.ts`: every symbol's key colour has at least 4.5:1 contrast with both cell colours, every symbol has its own key colour, and art stays inside the 100-unit box. Each symbol also has its own silhouette.
- Sprite sheets in `sprites/`: `symbols.png` (96px cells), `symbols@2x.png`, `symbols.svg` and `symbols.json` (atlas: 13 symbols plus every coin value, an anvil with a value and a crucible). Transparent alpha. Rebuild with `node --experimental-strip-types src/slots/emberforge-coins/export-assets.ts` (needs `rsvg-convert` or CairoSVG for the PNGs).
- Every looping animation moves only `transform` or `opacity` and lasts a whole number of beats or bars, so it holds 60fps and stays on the music grid.

## 6. Audio (`audio.ts`, on the shared engine `src/slots/_kit/score.ts`)
- **Background score:** six instrumental stems on one clock: low choir pad, pulsing bass, taiko drums with rim clacks, hammered dulcimer figure, horn lead and bell arpeggio. The mix follows the game: idle, spin, feature (tumbles or respins) and bonus.
- **Music on/off:** a "Music on / Music off" button in the board's top bar. Off silences the score only; sound effects keep playing and the clock keeps time so spins stay on the beat. One switch is shared by every slot on this engine and lasts for the session (nothing is stored). The studio's own mute still silences everything.
- **Sound effects:** a bellows pump and a rush of fire on spin start, stone reel stops, hot metal clinks with a hiss for coins, a hammer ringing on an anvil, a grate grinding open for a new row, molten metal pouring for a crucible, three hammer blows and a roaring forge for the bonus, and one clink per token as the bonus counts.
- **Ascending win tiers:** mallet runs that start higher on the scale and play more notes for each tier (3, 5, 7, 10 notes), with sparkles from tier2 and a string chord and low hit from tier3.
- **No clipping:** music runs through a music bus and the player's switch, effects through their own bus, both into one compressor and a 0.8 master. Every voice has a fixed peak (`SCORE.headroom`), and the package test checks the loudest moment stays under full scale before the compressor.
- **Ducking:** the music drops to 45% under wins, 30% under the feature trigger and 25% under a tier4 fanfare, then recovers.

## 6b. Glow effects (`Board.tsx`, shared pieces in `src/slots/_kit/fx.tsx`)
- Halos, sweeps and sparks on wins; tokens glow on the bonus board; the iron grate over the next row glows as it opens; a crucible rings red as it collects; ember frame glow for the bonus; embers rise and the forge mouth flickers in the backdrop.
- Big wins get slow turning light rays behind the count-up.
- With reduced motion the loops hold still, and sparks and sweeps are off.

## 7. Handoff
- `manifest.json`: theme bible, timing, music states, ducking rules and every state trigger with its sound cues and visual. The package test checks every cue in it exists in `audio.ts` and every cue has a trigger.
- Server: `play(rng)` runs on the studio server through `evaluateServerGameRound`, the same as the other guide slots, so HourDrop's fairness numbers seed the spin and the Board only replays it.

