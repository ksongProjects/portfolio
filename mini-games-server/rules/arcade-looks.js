// What players of Puddle Kings wear, and what crystals buy. Hats and outfits change nothing in a match but how you look.
// The server decides about crystals; the app uses the same rules to show them.
import { GUNS, AMMO, TOP_LEVEL, buy, levelOf, whyNot, xpFor } from './arcade-gear.js';

// ---------- crystals ----------

/** The packs in the shop. `more` of the crystals come on top. The stores say what one costs, and until they do nobody can buy any. */
export const PACKS = [
  { id: 'few', name: 'A few', gems: 80, more: 0 }, { id: 'handful', name: 'A handful', gems: 450, more: 50 }, { id: 'bag', name: 'A bag', gems: 950, more: 150 },
  { id: 'chest', name: 'A chest', gems: 2000, more: 400 }, { id: 'full', name: 'A full chest', gems: 5200, more: 1200 },
];
const GOLD_PER_GEM = 10;
const XP_PER_GEM = 5;
/** What a weapon or an upgrade costs in crystals. */
export const gemsOf = (id) => Math.ceil((GUNS[id] ?? AMMO[id])?.price / GOLD_PER_GEM);
/** Like `whyNot`, for whoever pays with crystals: 'gems' when there are too few. The level counts all the same. */
export function whyNotGems(profile, id) {
  const no = whyNot(profile, id);
  if (no && no !== 'gold') return no;
  return profile.gems < gemsOf(id) ? 'gems' : '';
}
export function buyWithGems(profile, id) {
  const no = whyNotGems(profile, id);
  if (no) return no;
  const { gold } = profile;
  profile.gold = Infinity; // it goes the usual way, but nobody takes the gold
  buy(profile, id);
  profile.gold = gold;
  profile.gems -= gemsOf(id);
  return '';
}
/** The crystals for the rest of the way to the next level. At the highest there is none. */
export const gemsToLevel = ({ xp }) => levelOf(xp) >= TOP_LEVEL ? 0 : Math.ceil((xpFor(levelOf(xp) + 1) - xp) / XP_PER_GEM);
/** `to` is the level they saw on the button, so that a second tap does not buy another one. */
export function levelUp(profile, to) {
  if (to !== levelOf(profile.xp) + 1 || to > TOP_LEVEL) return 'unknown';
  const price = gemsToLevel(profile);
  if (profile.gems < price) return 'gems';
  profile.gems -= price;
  profile.xp = xpFor(to);
  return '';
}

// ---------- hats ----------

/** Each costs `gold` or `gems`, or comes with the first `win` against a boss. The golden crown is for Crown Hill alone: there it says who is king. */
export const LOOKS = {
  straw: { name: 'Straw Hat', gold: 1500 },
  party: { name: 'Party Hat', gems: 120 },
  duck: { name: 'Rubber Duck', gems: 250 },
  crystal: { name: 'Crystal Crown', gems: 600 },
  laurel: { name: 'Laurel Wreath', win: true },
};
export const isLook = (id) => typeof id === 'string' && Object.hasOwn(LOOKS, id);
/** The stops of the tale that end with a boss. */
export const DUELS = ['a10', 'b10', 'c10', 'd7', 'd10'];
export const hasLook = ({ looks, story }, id) => isLook(id) && (LOOKS[id].win ? DUELS.some((stop) => story[stop] >= 1) : looks.includes(id));
/** Why this hat cannot be bought: 'owned', 'win', 'gold', 'gems', 'unknown', or '' when it can. */
export function whyNotLook(profile, id) {
  if (!isLook(id)) return 'unknown';
  if (hasLook(profile, id)) return 'owned';
  const { gold, gems, win } = LOOKS[id];
  if (win) return 'win';
  if (gold) return profile.gold < gold ? 'gold' : '';
  return profile.gems < gems ? 'gems' : '';
}
/** Buys a hat and puts it on. */
export function buyLook(profile, id) {
  const no = whyNotLook(profile, id);
  if (no) return no;
  const { gold = 0, gems = 0 } = LOOKS[id];
  profile.gold -= gold;
  profile.gems -= gems;
  profile.looks.push(id);
  profile.hat = id;
  return '';
}
/** Puts a hat on; '' takes it off. */
export function wear(profile, id) {
  if (id !== '' && !hasLook(profile, id)) return false;
  profile.hat = id;
  return true;
}

// ---------- outfits ----------

/** Clothes besides the hat, so both can be worn at once. They only come as the daily reward of this `day`. An app that does not know one shows the player without it. */
export const OUTFITS = {
  rain: { name: 'Rain Gear', day: 7 },
  pool: { name: 'Pool Party', day: 14 },
  frog: { name: 'Frog Suit', day: 21 },
  royal: { name: 'Royal Cape', day: 30 },
};
export const isOutfit = (id) => typeof id === 'string' && Object.hasOwn(OUTFITS, id);
export const hasOutfit = ({ outfits }, id) => isOutfit(id) && outfits.includes(id);
/** Puts an outfit on; '' takes it off. */
export function dress(profile, id) {
  if (id !== '' && !hasOutfit(profile, id)) return false;
  profile.outfit = id;
  return true;
}
