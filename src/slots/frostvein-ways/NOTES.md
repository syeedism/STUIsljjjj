# Frostvein Ways (`frostvein-ways`)

Original HourDrop Studio slot package: an aurora glacier where 6 reels each land 2 to 7 rows high (up to 117,649 ways), ice wilds multiply each other, and reels only grow during free spins.

## 0. Studio defaults used
- Grid: 6 reels, each 2 to 7 rows on every spin, ways from reel 1, 3 or more adjacent reels. No tumbles.
- RTP held at 96.36%. Max win `MAX_WIN = 5000`. Free spins cap 40, all inside one `play(rng)` call.
- No packages beyond React, no network calls, no browser storage, no bonus buy, no fake near-misses.
- Built on the shared kit in `src/slots/_kit`.

## 1. Theme bible (`theme.ts`)
- **Theme:** an original night glacier under the aurora: low-poly snow owl, ember fox, frost elk and ice hare cut from ice, with shard, snowflake, rune, pine and moon tiles.
- **Palette:** night `#06122b`, ice `#0d2a4d`, frame `#081a36`, cells `#0c2244` / `#102a52`, aurora green `#5cffc2` (accent), violet `#b18cff` (second accent), frost `#bfe9ff`.
- **Rim lighting:** cold moonlight `#e6f4ff` from the upper right, aurora green fill from the lower left. Shared gradient `fv-rim`.
- **Safe zones:** symbol art inside x/y 10 to 90; wild multiplier badge at x 62 to 96, y 4 to 26; frame padding 3%; 44px HUD band.
- **Music:** 84 BPM, B natural minor, Bm - G - D - A.

## 2. Rules
- Each reel lands 2 to 7 rows high (64 to 117,649 ways). Match 3 or more on adjacent reels from reel 1.
- **Ice Wild** (`fv_wild`) lands on reels 2 to 5 with x2 (60%), x3 (30%) or x5 (10%). A way through several wilds multiplies them together, so x3 and x5 on one way pay x15. The sum over all ways is exact: the product, reel by reel, of (matching symbols + the wilds' multipliers).
- **Glacier Climb free spins:** 3, 4, 5 or 6 Aurora Shards (one per reel at most) award 8, 10, 12 or 15 free spins; 3 or more in free spins add 4 (cap 40). Reels start at the triggering spin's heights and each free spin a reel can only keep or raise its height, so the ways climb. Wilds land more often.

## 3. Pay table (one way, multiples of the bet)

| Symbol | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: |
| Snow Owl | 0.50 | 1.00 | 2.00 | 5.00 |
| Ember Fox | 0.40 | 0.80 | 1.60 | 4.00 |
| Frost Elk | 0.30 | 0.60 | 1.20 | 3.00 |
| Ice Hare | 0.25 | 0.50 | 1.00 | 2.50 |
| Ice Shard, Snowflake | 0.10 | 0.20 | 0.40 | 1.00 |
| Frost Rune | 0.08 | 0.16 | 0.32 | 0.80 |
| Pine, Moon | 0.06 | 0.12 | 0.25 | 0.60 |

## 4. Measured results
Command: `node --experimental-strip-types src/slots/_kit/sim.ts frostvein-ways 20000000 12345` (the same run as the RTP test in `math.test.ts`: `node --experimental-strip-types --test src/slots/frostvein-ways/math.test.ts`).

```text
{
  "spins": 20000000,
  "rtp": 0.965284186992865,
  "error": 0.0017780120562800469,
  "hitRate": 0.4786741,
  "featureEvery": 350.48980950878854,
  "featureShare": 0.22305251282603983,
  "best": 5000,
  "sd": 7.951511645312733
}
```

- **RTP:** 96.37% ± 0.08% (one standard error) over 100,000,000 spins on 5 seeds. Seed 12345 alone (20,000,000 spins, the RTP test's run) gave 96.53% ± 0.18%; the other seeds gave 96.15%, 96.26%, 96.45%, 96.46%.
- **Hit rate:** 47.87%.
- **Free spins:** about 1 in 350 spins, worth about 22% of the RTP, averaging roughly 75× the bet.
- **Volatility:** 3 of 5 (medium), from a standard deviation of 8.0× the bet per spin. Biggest win seen: 5,000× (cap 5,000×).

## 5. Graphics
- One master style sheet: `art.ts` holds `MASTER_DEFS` (rim lights, glows, body gradients) and every symbol drawn in a 100-unit box. The Board, the lobby poster (`src/slots/posterArt.ts`) and the sprite sheets all render from it.
- 96px readability is tested in `package.test.ts`: every symbol's key colour has at least 4.5:1 contrast with both cell colours, every symbol has its own key colour, and art stays inside the 100-unit box. Each symbol also has its own silhouette.
- Sprite sheets in `sprites/`: `symbols.png` (96px cells), `symbols@2x.png`, `symbols.svg` and `symbols.json` (atlas: 11 symbols plus the wild with x2, x3 and x5 badges). Transparent alpha. Rebuild with `node --experimental-strip-types src/slots/frostvein-ways/export-assets.ts` (needs `rsvg-convert` or CairoSVG for the PNGs).
- Every looping animation moves only `transform` or `opacity` and lasts a whole number of beats or bars, so it holds 60fps and stays on the music grid.

## 6. Audio (`audio.ts`, on the shared engine `src/slots/_kit/score.ts`)
- **Background score:** six instrumental stems on one clock: glass pad, bowed cello bass, frame drum with jingles, celesta figure, airy whistle lead and crystal bell arpeggio. The mix follows the game: idle, spin, feature (tumbles or respins) and bonus.
- **Music on/off:** a "Music on / Music off" button in the board's top bar. Off silences the score only; sound effects keep playing and the clock keeps time so spins stay on the beat. One switch is shared by every slot on this engine and lasts for the session (nothing is stored). The studio's own mute still silences everything.
- **Sound effects:** a cold gust and ice shimmer on spin start, glass reel stops pitched up the scale, ice cracking when a wild lands with a bell that rings higher for x3 and x5, an aurora swell for each shard, a rising crystal glide when a reel grows, and a low bowed swell under a cascade of bells for free spins.
- **Ascending win tiers:** mallet runs that start higher on the scale and play more notes for each tier (3, 5, 7, 10 notes), with sparkles from tier2 and a string chord and low hit from tier3.
- **No clipping:** music runs through a music bus and the player's switch, effects through their own bus, both into one compressor and a 0.8 master. Every voice has a fixed peak (`SCORE.headroom`), and the package test checks the loudest moment stays under full scale before the compressor.
- **Ducking:** the music drops to 45% under wins, 30% under the feature trigger and 25% under a tier4 fanfare, then recovers.

## 6b. Glow effects (`Board.tsx`, shared pieces in `src/slots/_kit/fx.tsx`)
- Halos pulsing on the beat, light sweeps and sparks on wins; wilds glow with their multiplier badge; a reel glows aurora green as it grows; violet frame glow for free spins; aurora bands shimmer and snow falls in the backdrop.
- Big wins get slow turning light rays behind the count-up.
- With reduced motion the loops hold still, and sparks and sweeps are off.

## 7. Handoff
- `manifest.json`: theme bible, timing, music states, ducking rules and every state trigger with its sound cues and visual. The package test checks every cue in it exists in `audio.ts` and every cue has a trigger.
- Server: `play(rng)` runs on the studio server through `evaluateServerGameRound`, the same as the other guide slots, so HourDrop's fairness numbers seed the spin and the Board only replays it.

