// Apps up to version 1.6.0 do not know the weapons, upgrades and finds in LATE, and would stop at a picture they do not have.
// Newer ones say `v: 4` or more with everything they ask. For the others the server leaves out what they do not know, or puts something alike in its place.
import { AMMO_IDS, GUN_IDS } from './rules/arcade.js';
import { LATE } from './rules/arcade-gear.js';

export const KNOWS_LATE = 4;
/** From here on an app knows the six foes in NEW_FOES. For the others `createTale` lets others come instead. */
export const KNOWS_FOES = 5;
const ALIKE = { whip: 'pistol', faithful: 'mortar' };
const isLate = (id) => LATE.guns.includes(id) || LATE.ammo.includes(id);

/** The same answer without what an old app does not know. */
export function forOld(value) {
  if (Array.isArray(value)) return value.filter((v) => !isLate(v)).map(forOld);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).flatMap(([key, v]) => {
    if (key === 'name') return [[key, v]]; // people may call themselves whatever they like
    if (typeof v === 'string' && ALIKE[v]) return [[key, ALIKE[v]]];
    return isLate(v) || isLate(key) ? [] : [[key, forOld(v)]];
  }));
}

const guns = GUN_IDS.map((id, i) => (ALIKE[id] ? GUN_IDS.indexOf(ALIKE[id]) : i));
const firstLate = AMMO_IDS.length - LATE.ammo.length;
/** The same for a state from `pack`, where weapons and upgrades are numbers. */
export const oldState = (state) => ({
  ...state,
  players: state.players.map((p) => p && p.with(5, guns[p[5]]).with(6, p[6].filter((a) => a < firstLate))),
});
/** And for the board: Quick Shoes look like a surprise. */
export const oldBoard = (board) => ({ ...board, grid: board.grid.replaceAll('s', 'p') });
/** Any message of a room. */
export const oldMessage = (msg) => (msg.t === 'arcadeState' ? oldState(msg) : msg.t === 'arcadeGrid' ? oldBoard(msg) : forOld(msg));
