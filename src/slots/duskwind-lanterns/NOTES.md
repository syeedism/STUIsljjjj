# Duskwind Lanterns (`duskwind-lanterns`)

Original HourDrop Studio slot package: a 5x4, 1024-ways reel slot set over a dusk lake, where Sky Lantern wilds rise one row on every respin and grow their multiplier until they float away.

## 0. Studio defaults used
- Grid: `5x4` (`COLS = 5`, `ROWS = 4`), 1024 ways, left to right, 3 or more adjacent reels from reel 1.
- Target RTP `96%`, accepted range `95.5% to 96.5%`. Max win `MAX_WIN = 5000` (enforced in `math.ts`).
- Free spins cap `40`, all inside one `play(rng)` call. Respins cap `12` per spin.
- No packages beyond React, no network calls, no browser storage, no bonus buy, no fake near-misses. Every cell is an independent weighted draw.
- Board is React with inline SVG and CSS. It fits 320px to 900px, respects `prefers-reduced-motion`, clears its timers on change or unmount, and calls `onDone()` once per finished result.

## 1. Theme bible (locked first, in `theme.ts`)
- **Theme:** an original lantern festival at dusk. Paper kites, moths, cranes and koi drift over a mountain lake while sky lanterns rise.
- **Palette:** night `#0b0a24`, dusk `#231a4f`, frame `#120f33`, cells `#17123d` / `#1d1748`, lantern amber `#ffb84d` (accent), rose `#ff7aa2` (scatter and second accent), lake teal `#4fd1c5`.
- **Rim lighting:** one rig for every symbol. Warm amber key rim `#ffd89a` from the upper left (the lanterns), cool teal fill rim from the lower right (the lake). Shared gradient `dl-rim` in `MASTER_DEFS`.
- **Safe zones:** symbol art inside x/y 10 to 90 of the 100-unit box; lantern badge at the top right (x 64 to 96, y 4 to 26); frame padding 3%; a 44px HUD band above the reels.
- **Music:** 104 BPM, D major pentatonic (D E F# A B), D - Bm - G - A, one chord per bar. One eighth note is 288 ms and is the unit for every animation.

## 2. Plain-English rules
- Match 3 or more symbols on adjacent reels from the leftmost reel. Any position on a reel counts, so up to 1024 ways.
- **Sky Lantern** (`dl_lantern`) is wild for every paying symbol and lands only on reels 2 to 5, with a x1 badge.
- **Updraft respins:** after any spin or respin with a lantern showing, every lantern rises one row and its multiplier grows by 1 (up to x5). Lanterns already on the top row float away. Every other cell respins and can land new lanterns. This repeats until no lantern is left.
- **Lantern multipliers:** a way that passes through lanterns pays the sum of their multipliers (x2 and x3 on one way = x5). A way with no lantern pays x1.
- **Drift free spins:** 3, 4 or 5 Wind Chimes (`dl_chime`, at most one per reel) on a base spin award 8, 10 or 12 free spins. 3 or more chimes in free spins add 5 more, capped at 40. Lanterns land more often. Every lantern that floats away adds +1 to a drift multiplier on all wins, up to x10, and it never resets during the round.

## 3. Pay table (one way, multiples of the bet)

| Symbol | Tier | 3 reels | 4 reels | 5 reels | Base weight | Free weight |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Ember Kite (`dl_kite`) | High | 0.20 | 0.60 | 2.00 | 6 | 6 |
| Moon Moth (`dl_moth`) | High | 0.16 | 0.48 | 1.60 | 7 | 7 |
| Paper Crane (`dl_crane`) | High | 0.12 | 0.40 | 1.20 | 8 | 8 |
| River Koi (`dl_koi`) | High | 0.10 | 0.32 | 1.00 | 9 | 9 |
| Star Glyph (`dl_star`) | Low | 0.06 | 0.16 | 0.48 | 12 | 12 |
| Moon Glyph (`dl_moon`) | Low | 0.06 | 0.16 | 0.48 | 12 | 12 |
| Cloud Glyph (`dl_cloud`) | Low | 0.05 | 0.14 | 0.40 | 13 | 13 |
| Wave Glyph (`dl_wave`) | Low | 0.04 | 0.12 | 0.40 | 14 | 14 |
| Leaf Glyph (`dl_leaf`) | Low | 0.04 | 0.12 | 0.40 | 14 | 14 |
| Sky Lantern (`dl_lantern`) | Wild | — | — | — | 0.9 (respin 0.45) | 2.4 (respin 1.1) |
| Wind Chime (`dl_chime`) | Scatter | — | — | — | 2 | 0.8 |

Lantern weights apply on reels 2 to 5 only. Chimes are never drawn on respins.

## 4. Measured results
Command: `node --experimental-strip-types --test src/slots/duskwind-lanterns/math.test.ts` (or `npx tsx --test ...`). Seed `12345`, `16,000,000` spins.

```text
# {
#   spins: 16000000,
#   rtp: 0.9636040331223779,
#   error: 0.002259615885964301,
#   hitRate: 0.5145765,
#   freeSpinsEvery: 225.5109231853418,
#   best: 4123.08
# }
ok 1 - same random numbers give the same result
ok 2 - result is plain JSON with valid 5x4 grids and bounded free spins
ok 3 - a way through lanterns pays the sum of their multipliers
ok 4 - lanterns rise one row per respin, grow, and float off the top
ok 5 - free spins run inside play() and the drift multiplier never drops
ok 6 - RTP and max win
# pass 6
# fail 0
# duration_ms 79779.844407
```

- **RTP:** 96.36% ± 0.23% (one standard error). Four other seeds at 6,000,000 spins each gave 95.92%, 95.88%, 96.94% and 96.26%, so 24,000,000 spins in all average 96.25%.
- **Hit rate:** 51.5% (ways games win often, mostly small).
- **Free spins:** about 1 in 226 spins, worth about 30% of the RTP, averaging roughly 67x.
- **Volatility:** 4 of 5. Biggest win seen: 4,123x (cap 5,000x).

## 5. Graphics
- One master style sheet: `art.ts` holds `MASTER_DEFS` (rim lights, glows, body gradients) and every symbol drawn in a 100-unit box. The Board, the lobby poster and the sprite sheets all render from it.
- 96px readability is tested in `package.test.ts`: every symbol's key colour has at least 4.5:1 contrast with both cell colours, and no two symbols share a colour. Each symbol also has its own silhouette (kite diamond, moth wings, crane, fish, five glyph discs, lantern, chime).
- Sprite sheets in `sprites/`: `symbols.png` (96px cells), `symbols@2x.png`, `symbols.svg` and `symbols.json` (atlas, including lantern frames x1 to x5). Transparent alpha, no background. Rebuild with `node --experimental-strip-types src/slots/duskwind-lanterns/export-sprites.ts`, then render the PNGs from `symbols.svg`.
- Every looping animation moves only `transform` or `opacity` and lasts a whole number of beats or bars, so it holds 60fps and stays on the music grid.

## 6. Audio (`audio.ts`, composed in code)
- **Background score:** six instrumental stems on one 104 BPM clock in D major pentatonic: strings (detuned saws through a soft lowpass), warm bass, soft drums (kick, brushed snare, shaker), a koto-style pluck figure, a bamboo flute lead with vibrato (two 4-bar phrases that alternate) and a glass bell arpeggio. The mix follows the game: idle (strings, bass, pluck, flute, light drums), spin (full drums, a touch of bells), respin (bells up, flute down), free spins (everything).
- **Music on/off:** a "Music on / Music off" button in the board's top bar. Off silences the score and skips its notes; sound effects keep playing and the clock keeps time so spins stay on the beat. The choice lasts for the session. The studio's own mute button still silences everything.
- **Sound effects:** layered wooden reel stops (low thud, hollow knock pitched up the scale from reel 1 to 5, felt click), a paper-and-wind rustle on spin start, a warm glass bell when a lantern lands, a rising breath when lanterns climb, sparkles when they float away, two-bell wind chimes, a soft swell under every win glow, and a temple gong with a run of chimes for free spins.
- **Ascending win tiers:** marimba-style mallet runs. tier1 (any win, 3 notes), tier2 (2x+, 5 notes and sparkles), tier3 (10x+, 7 notes, sparkles and a string chord), tier4 (50x+, 10 notes, sparkles and a string chord). Each tier starts higher on the scale.
- **No clipping:** music runs through a music bus and the player's music switch, effects through their own bus, both into one compressor and a 0.8 master. Every voice has a fixed peak (see `HEADROOM`), and the test checks the loudest moment stays under full scale before the compressor.
- **Ducking:** the music drops to 45% under wins, 30% under the free spins trigger and 25% under a tier4 fanfare, then recovers.

## 6b. Glow effects (`Board.tsx`)
- **Wins:** each winning cell gets a halo in its symbol's colour that pulses once per beat, a white light sweep, and five sparks; a glowing trail draws through the best win, one cell per reel.
- **Lanterns:** every lantern casts a flickering pool of warm light over its neighbours, brighter as its multiplier grows.
- **Reels:** the frame glows amber during respins and rose for the whole free spins round.
- **Big wins:** slow turning light rays behind the count-up.
- All glow loops animate only `transform` or `opacity`. With reduced motion they hold still, and sparks and sweeps are off.

## 7. Handoff
- `manifest.json`: theme bible, timing, music states, ducking rules and every state trigger (spin start, reel stop, lantern land, rise, float, chime, win tiers, free spins, big win, idle) with its sound and visual.
- Server: `play(rng)` runs on the studio server through `evaluateServerGameRound`, the same as the other guide slots, so HourDrop's fairness numbers seed the spin and the Board only replays it.
