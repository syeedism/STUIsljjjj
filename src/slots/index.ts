// Slots delivered as self-contained packages (meta, math, Board). math decides the whole spin; Board only replays it.
import { meta as spore } from './spore-canopy/meta.ts';
import { play as playSpore } from './spore-canopy/math.ts';
import { meta as abyssal } from './abyssal-vault/meta.ts';
import { play as playAbyssal } from './abyssal-vault/math.ts';
import { meta as duskwind } from './duskwind-lanterns/meta.ts';
import { play as playDuskwind } from './duskwind-lanterns/math.ts';
import { meta as reefline } from './reefline-rush/meta.ts';
import { play as playReefline } from './reefline-rush/math.ts';
import { meta as frostvein } from './frostvein-ways/meta.ts';
import { play as playFrostvein } from './frostvein-ways/math.ts';
import { meta as brassbell } from './brassbell-vault/meta.ts';
import { play as playBrassbell } from './brassbell-vault/math.ts';
import { meta as emberforge } from './emberforge-coins/meta.ts';
import { play as playEmberforge } from './emberforge-coins/math.ts';
import { meta as starfall } from './starfall-spire/meta.ts';
import { play as playStarfall } from './starfall-spire/math.ts';

export const GUIDE_SLOT_IDS = ['spore-canopy', 'abyssal-vault', 'duskwind-lanterns', 'reefline-rush', 'frostvein-ways', 'brassbell-vault', 'emberforge-coins', 'starfall-spire'] as const;
export type GuideSlotId = (typeof GUIDE_SLOT_IDS)[number];

export const GUIDE_META = { 'spore-canopy': spore, 'abyssal-vault': abyssal, 'duskwind-lanterns': duskwind, 'reefline-rush': reefline, 'frostvein-ways': frostvein, 'brassbell-vault': brassbell, 'emberforge-coins': emberforge, 'starfall-spire': starfall };
export const GUIDE_MATH = { 'spore-canopy': playSpore, 'abyssal-vault': playAbyssal, 'duskwind-lanterns': playDuskwind, 'reefline-rush': playReefline, 'frostvein-ways': playFrostvein, 'brassbell-vault': playBrassbell, 'emberforge-coins': playEmberforge, 'starfall-spire': playStarfall };

export const isGuideSlot = (id: string | null | undefined): id is GuideSlotId =>
  (GUIDE_SLOT_IDS as readonly string[]).includes(String(id));
