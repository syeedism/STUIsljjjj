// Slots delivered as self-contained packages (meta, math, Board). math decides the whole spin; Board only replays it.
import { meta as spore } from './spore-canopy/meta.ts';
import { play as playSpore } from './spore-canopy/math.ts';
import { meta as abyssal } from './abyssal-vault/meta.ts';
import { play as playAbyssal } from './abyssal-vault/math.ts';
import { meta as duskwind } from './duskwind-lanterns/meta.ts';
import { play as playDuskwind } from './duskwind-lanterns/math.ts';

export const GUIDE_SLOT_IDS = ['spore-canopy', 'abyssal-vault', 'duskwind-lanterns'] as const;
export type GuideSlotId = (typeof GUIDE_SLOT_IDS)[number];

export const GUIDE_META = { 'spore-canopy': spore, 'abyssal-vault': abyssal, 'duskwind-lanterns': duskwind };
export const GUIDE_MATH = { 'spore-canopy': playSpore, 'abyssal-vault': playAbyssal, 'duskwind-lanterns': playDuskwind };

export const isGuideSlot = (id: string | null | undefined): id is GuideSlotId =>
  (GUIDE_SLOT_IDS as readonly string[]).includes(String(id));
