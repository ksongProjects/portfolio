// Which stages a week has, and what a run of one is worth. A stage is a stop as in arcade-tale.js, without a scene.
import { DT } from './arcade.js';
import { createTale } from './arcade-tale-run.js';
import { WORTH } from './arcade-weekly.js';
import { FIRST_FOE } from './arcade-wave-run.js';
import { kindOf } from './arcade-waves.js';

const DAY = 86_400_000;
const FIRST_MONDAY = 4 * DAY; // 5 January 1970
export const WEEK_MS = 7 * DAY;
/** Weeks begin on Monday at midnight UTC, for everybody at the same moment. */
export const weekOf = (now = Date.now()) => Math.floor((now - FIRST_MONDAY) / WEEK_MS);
export const weekEnds = (week) => FIRST_MONDAY + (week + 1) * WEEK_MS;
const NUMBER_ONE = weekOf(Date.UTC(2026, 11, 28)); // what the app calls week 1
export const numberOf = (week) => week - NUMBER_ONE + 1;

const s = (name, map, goal, waves, more = {}) => ({ name, map, goal, waves, ...more });
const clear = { kind: 'clear' };
const wind = (wave, lasts = 12) => ({ kind: 'wind', wave, after: 3, lasts });
const rain = (wave, lasts = 9) => ({ kind: 'rain', wave, after: 3, lasts });
const dark = (wave, lasts = 25) => ({ kind: 'dark', wave, after: 1, lasts });
const dry = (wave) => ({ kind: 'dry', wave, after: 4, lasts: 10 });

/** One stage of each row makes a route. The rows have lengths without a common divisor, so it takes 2520 weeks until a route comes again. */
export const ROWS = [
  [ // a warm-up
    s('Morning Drips', 'town', clear, ['drip*3', 'drip*3 popper', 'drip*3 popper*2']),
    s('Sticky Fingers', 'candy', clear, ['drip*2 snatcher', 'drip*3 snatcher', 'drip*2 popper snatcher*2']),
    s('Pine Needles', 'forest', clear, ['drip*3', 'sneak drip*2', 'sneak*2 drip*2']),
    s('Low Tide', 'shore', clear, ['drip*3', 'popper*3', 'drip*3 popper*2']),
    s('Cold Feet', 'ice', clear, ['drip*3', 'drip*2 frosty', 'drip*2 frosty*2']),
    s('Palace Guests', 'hall', clear, ['drip*3', 'drip*2 umbrella', 'drip*3 umbrella']),
  ],
  [ // something to do
    s('Bucket Run', 'harbor', { kind: 'fetch', n: 4, thing: 'bucket' }, ['drip*2', 'drip popper snatcher', 'popper drip*2 snatcher']),
    s('Squeaky Valves', 'factory', { kind: 'valves', n: 4, secs: 3.5 }, ['drip*2 popper', 'drip*2 popper*2', 'drip*2 popper*2 frosty']),
    s('Hum Along', 'forest', { kind: 'hold', secs: 32 }, ['drip*2 popper', 'drip*2 popper sneak', 'umbrella drip popper']),
    s('A Walk with Pebble', 'town', { kind: 'walk', who: 'pebble', n: 3 }, ['popper drip', 'drip popper', 'drip*2 popper']),
    s('Pump Breaker', 'works', { kind: 'smash', what: 'pump', n: 4 }, ['drip*2', 'drip*2 popper', 'drip mender popper']),
    s('Catch Them All', 'candy', { kind: 'hunt', n: 5, secs: 95 }, ['drip', 'drip popper']),
    s('Bottles in the Wind', 'market', { kind: 'fetch', n: 4, thing: 'bottle' }, ['cloudling drip', 'drip*2 snatcher', 'cloudling drip snatcher'], { events: [wind(1), wind(3)] }),
    s('Restless Ring', 'moon', { kind: 'hold', secs: 34, moves: 13 }, ['drip*2 popper', 'drip cloudling popper', 'drip*2 cloudling']),
    s('Lamp Lighter', 'cellar', { kind: 'valves', n: 4, secs: 3, thing: 'lamp' }, ['drip sneak', 'husk drip', 'husk sneak popper'], { events: [dark(1, 60)] }),
  ],
  [ // waves with a surprise
    s('Dry Spell', 'gate', clear, ['drip*3 popper', 'drip*3 frosty', 'drip*2 umbrella popper*2', 'tank drip*2'], { events: [dry(3)] }),
    s('Rain Check', 'square', clear, ['drip*4', 'drip*2 popper*3', 'frosty*2 drip*2', 'lobber drip*3'], { events: [rain(2), rain(4)] }),
    s('Gusty Market', 'market', clear, ['cloudling*2 drip', 'cloudling*2 popper*2', 'umbrella cloudling*2 drip', 'captain cloudling*3'], { events: [wind(2), wind(4)] }),
    s('Lights Out', 'works', clear, ['drip*4', 'sneak*2 drip*2', 'mender drip*3', 'lobber sneak*2 drip'], { events: [dark(2), dark(4)] }),
    s('Broken Sky', 'cloud', clear, ['cloudling*2 drip', 'drip*3 frosty', 'cloudling*3 popper', 'captain drip*3'], { floor: 'cloud' }),
    s('Grey Morning', 'grey', clear, ['husk*2', 'husk*2 popper*2', 'husk*2 mender', 'husk*3 captain']),
    s('Burst Tank', 'corn', clear, ['drip*3 sneak', 'sneak*2 popper*2', 'drip*2 frosty sneak', 'tank sneak*2'], { events: [{ kind: 'flood', wave: 2, after: 4 }] }),
  ],
  [ // harder things to do
    s('The Leaking Tub', 'cellar', { kind: 'guard', who: 'tub', hearts: 12 }, ['drip*3', 'husk drip*2 popper', 'husk*2 drip popper']),
    s('Nest Raid', 'hollow', { kind: 'smash', what: 'nest', n: 4 }, ['popper husk', 'husk popper*2', 'husk*2 popper']),
    s('Dry Harbor', 'harbor', { kind: 'valves', n: 5, secs: 4 }, ['drip*2 popper', 'umbrella drip popper', 'mender drip*2 popper', 'umbrella mender drip*2']),
    s('Storm Ring', 'storm', { kind: 'hold', secs: 40, moves: 16 }, ['cloudling drip popper', 'umbrella cloudling drip', 'captain drip*2 cloudling'], { events: [rain(1), rain(3)] }),
    s('Fountain Guard', 'square', { kind: 'guard', who: 'fountain', hearts: 12 }, ['drip*3 popper', 'husk*2 popper*2', 'captain drip*3']),
    s('Slippery Escort', 'ice', { kind: 'walk', who: 'twig', n: 4 }, ['popper drip', 'frosty popper', 'frosty drip popper']),
    s('Heavy Buckets', 'moon', { kind: 'fetch', n: 5, thing: 'bucket' }, ['frosty drip snatcher', 'frosty popper snatcher', 'umbrella frosty snatcher']),
    s('Cloud Chase', 'hall', { kind: 'hunt', n: 6, secs: 110 }, ['cloudling', 'cloudling drip', 'cloudling popper']),
  ],
  [ // the big one
    s('Baron Parch', 'moon', clear, ['boss^13'], { crowd: 4, stages: [{ at: 0.66, call: 'drip*2' }, { at: 0.33, call: 'popper*2 umbrella' }] }),
    s('Queen of Clouds', 'hall', clear, ['mirage^9'], { crowd: 4, stages: [{ at: 0.6, call: 'cloudling', event: { kind: 'wind', lasts: 10 } }, { at: 0.3, call: 'frosty' }] }),
    s('The Dry King', 'hollow', clear, ['king^12'], { crowd: 4, stages: [{ at: 0.6, call: 'husk' }, { at: 0.3, call: 'husk popper', event: { kind: 'dark', lasts: 12 } }] }),
    s('Double Trouble', 'forest', clear, ['twig^7 crumb^8'], { crowd: 4 }),
    s('Boss Parade', 'grey', clear, ['twig^6', 'crumb^7 popper*2', 'boss^9'], { crowd: 4 }),
  ],
];
const HARD = [0.8, 2, 3, 4, 4.4]; // what each row adds to everybody's hearts and skill

/** What everybody plays with this week, whatever they own. */
export const KITS = [
  { gun: 'blaster', ammo: [] }, { gun: 'pistol', ammo: ['twin'] }, { gun: 'bazooka', ammo: ['boots'] }, { gun: 'pistol', ammo: ['ice', 'quick'] },
  { gun: 'rapid', ammo: [] }, { gun: 'pistol', ammo: ['wide'] }, { gun: 'bowler', ammo: ['quick'] }, { gun: 'blaster', ammo: ['long'] },
  { gun: 'pistol', ammo: ['homing'] }, { gun: 'mortar', ammo: ['boots'] }, { gun: 'pistol', ammo: ['bounce', 'boots'] },
];
const pick = (list, week) => list[((week % list.length) + list.length) % list.length];
export const kitOf = (week) => pick(KITS, week);

export const stageFrom = (template, row, kit, week = 0) => ({
  crowd: 3, events: [], pals: [], says: [], stars: [], ...template, id: `w${week}-${row + 1}`, week, no: row + 1, chapter: 0, last: true, hard: HARD[row], lend: kit,
  picks: template.goal.kind === 'clear', // after every wave you pick a reward
});
/** The five stages of a week. */
export const routeOf = (week) => ROWS.map((row, i) => stageFrom(pick(row, week), i, kitOf(week), week));

/** Repeatable random numbers. */
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function createStage(stage, random = Math.random, duels = false) {
  const w = createTale(stage, { duels, late: false }, random); // the same for everybody, whatever their app knows
  w.wave.luck = seeded(stage.week * 10 + stage.no); // everybody is dealt the same rewards
  return w;
}

const SLOW = 240; // seconds; from here on a run gets nothing for being fast
const PER_HEART = 40; // what a lost heart costs
const BIG = ['boss', 'mirage', 'king', 'twig', 'crumb'];
/** How much of the goal is done, from 0 to 1. */
function partOf(w) {
  const { tale, stop, cleared } = w.wave;
  if (tale.won) return 1;
  if (stop.goal.kind === 'hold') return 1 - tale.left / tale.need;
  if (!['clear', 'guard'].includes(stop.goal.kind)) return tale.done / tale.need;
  const big = w.players.filter((p, i) => i >= FIRST_FOE && p && BIG.includes(kindOf(p)) && p.most);
  const here = stop.waves.length === 1 && big.length ? big.reduce((sum, p) => sum + 1 - (p.alive ? p.hearts : 0) / p.most, 0) / stop.waves[0].split(' ').length : 0;
  return Math.min(1, (cleared + here) / stop.waves.length);
}
/** What a run is worth: { points, parts, won, kos }. It never pays to wait for more of the gang. */
export function scoreOf(w) {
  const { tale: { won }, time, kos } = w.wave;
  const parts = {
    goal: Math.round(WORTH.goal * partOf(w)),
    fast: won ? Math.round(WORTH.fast * Math.max(0, 1 - (time * DT) / SLOW)) : 0,
    dry: won ? Math.max(0, WORTH.dry - PER_HEART * w.players[0].lost) : 0,
  };
  return { points: parts.goal + parts.fast + parts.dry, parts, won, kos };
}
/** Gold and experience for a run. The first win of a stage pays most. */
export const stagePay = ({ kos }, first) => ({ gold: Math.min(20, kos) + (first ? 40 : 0), xp: Math.min(30, kos) + (first ? 60 : 0) });
