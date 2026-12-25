// Lobby poster art for the slots built on the shared kit: three hero symbols from each slot's master style sheet.
import * as reef from './reefline-rush/art.ts';
import * as frost from './frostvein-ways/art.ts';
import * as brass from './brassbell-vault/art.ts';
import * as ember from './emberforge-coins/art.ts';
import * as star from './starfall-spire/art.ts';

export interface KitPoster {
  defs: string;
  /** Left, centre (largest) and right symbols */
  picks: [string, string, string];
}

export const KIT_POSTERS: Record<string, KitPoster> = {
  'reefline-rush': { defs: reef.MASTER_DEFS, picks: [reef.SYMBOL_ART.rr_seahorse, reef.SYMBOL_ART.rr_turtle, reef.SYMBOL_ART.rr_pearl] },
  'frostvein-ways': { defs: frost.MASTER_DEFS, picks: [frost.SYMBOL_ART.fv_fox, frost.SYMBOL_ART.fv_owl, frost.SYMBOL_ART.fv_wild + frost.badgeMarkup(5)] },
  'brassbell-vault': { defs: brass.MASTER_DEFS, picks: [brass.coinMarkup(5), brass.SYMBOL_ART.bb_bell, brass.coinMarkup(200, 'MAJOR')] },
  'emberforge-coins': { defs: ember.MASTER_DEFS, picks: [ember.tokenMarkup('coin', 10), ember.SYMBOL_ART.ef_crucible, ember.SYMBOL_ART.ef_hammer] },
  'starfall-spire': { defs: star.MASTER_DEFS, picks: [star.SYMBOL_ART.sf_planet, star.novaMarkup(25), star.SYMBOL_ART.sf_sun] },
};
