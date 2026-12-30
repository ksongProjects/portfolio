// Wave mode: one player against more and more of the Dust Gang. After every wave you pick one of three rewards,
// so you build your own hero as you go. Everyone starts with the same pistol, which keeps the list of records fair.
// Here is what the app shows of it; how a run goes is in arcade-wave-run.js, on the server only.
import { AMMO, GUNS, PERKS } from './arcade-gear.js';

/** Goes up when a change makes old records unfair. Each season has a list of its own. */
export const SEASON = 1;

/**
 * The ways to play it. map: where, most: seconds of fighting before it ends, or 0 for no end, bosses: a boss comes in every wave with this number,
 * crowd: how much bigger the waves are, fast: they come in faster.
 */
export const VARIANTS = {
  storm: { name: 'Endless Storm', about: 'Wave after wave. How far do you get?', map: 'town', most: 0, bosses: 5, crowd: 1, fast: 1 },
  rush: { name: 'Three-Minute Rush', about: 'Big quick waves against the clock', map: 'candy', most: 180, bosses: 0, crowd: 1.3, fast: 2 },
  boss: { name: 'Boss Parade', about: 'A boss in every wave, two rewards at first', map: 'ice', most: 0, bosses: 1, crowd: 0.45, fast: 1 },
};

/**
 * Who comes. rest: seconds between two of its shots, cost: how much of a wave it takes up, from: the first wave with it, skill: how good, pace: how fast it walks, points: what a knockout is worth.
 * A `popper` has no weapon: it runs at you and bursts. A `boss` also lets it rain.
 */
export const KINDS = {
  drip: { name: 'Drip', gun: 'pistol', ammo: [], hearts: 1, cost: 1, from: 1, skill: 0.05, rest: 2.6, pace: 0.7, points: 10 },
  popper: { name: 'Popper', gun: 'pistol', ammo: [], hearts: 1, cost: 1, from: 2, skill: 0, pace: 0.92, points: 15 },
  frosty: { name: 'Frosty', gun: 'pistol', ammo: ['ice'], hearts: 2, cost: 2, from: 4, skill: 0.25, rest: 2.6, pace: 0.75, points: 25 },
  lobber: { name: 'Lobber', gun: 'mortar', ammo: [], hearts: 1, cost: 2, from: 5, skill: 0.2, rest: 3.6, pace: 0.6, points: 25 },
  tank: { name: 'Tank', gun: 'bazooka', ammo: [], hearts: 4, cost: 4, from: 7, skill: 0.3, rest: 3.4, pace: 0.55, points: 50 },
  boss: { name: 'Baron Parch', gun: 'blaster', ammo: [], hearts: 4, cost: 0, from: 1, skill: 0.25, pace: 0.7, points: 150 },
  // From here on they are only in the story, see arcade-tale.js.
  snatcher: { name: 'Snatcher', gun: 'pistol', ammo: [], hearts: 1, skill: 0, pace: 0.86, points: 20, climbs: true },
  sneak: { name: 'Sneak', gun: 'pistol', ammo: [], hearts: 1, skill: 0.2, rest: 3, pace: 0.7, points: 25 },
  umbrella: { name: 'Umbrella', gun: 'pistol', ammo: [], hearts: 2, skill: 0.2, rest: 3.4, pace: 0.55, points: 35 },
  mender: { name: 'Mender', gun: 'pistol', ammo: [], hearts: 1, skill: 0, pace: 0.7, points: 30 },
  captain: { name: 'Captain', gun: 'blaster', ammo: [], hearts: 3, skill: 0.3, rest: 3, pace: 0.7, points: 60 },
  cloudling: { name: 'Cloudling', gun: 'pistol', ammo: [], hearts: 1, skill: 0.25, rest: 3, pace: 0.7, points: 25, climbs: true },
  husk: { name: 'Husk', gun: 'pistol', ammo: [], hearts: 1, skill: 0.15, rest: 3.2, pace: 0.65, points: 30 },
  runner: { name: 'Runaway', gun: 'pistol', ammo: [], hearts: 2, skill: 0, pace: 0.92, points: 40, climbs: true },
  pump: { name: 'Pump', gun: 'pistol', ammo: [], hearts: 3, skill: 0, pace: 0, points: 40 },
  nest: { name: 'Nest', gun: 'pistol', ammo: [], hearts: 4, skill: 0, pace: 0, points: 40 },
  twig: { name: 'Twig', gun: 'pistol', ammo: [], hearts: 6, skill: 0.35, rest: 2, pace: 0.85, points: 100 },
  crumb: { name: 'Crumb', gun: 'blaster', ammo: [], hearts: 7, skill: 0.3, rest: 2.8, pace: 0.65, points: 100 },
  mirage: { name: 'Mirage', gun: 'pistol', ammo: ['ice'], hearts: 12, skill: 0.5, rest: 2, pace: 0.85, points: 200 },
  copy: { name: 'Mirage', gun: 'pistol', ammo: [], hearts: 1, skill: 0.1, rest: 3.6, pace: 0.8, points: 5 },
  king: { name: 'The Dry King', gun: 'pistol', ammo: [], hearts: 12, skill: 0.3, rest: 3, pace: 0.75, points: 250 },
  thirst: { name: 'The Thirst', gun: 'mortar', ammo: [], hearts: 14, skill: 0.3, rest: 4, pace: 0.5, points: 400 },
  pebble: { name: 'Pebble', gun: 'pistol', ammo: [], hearts: 6, skill: 0.4, rest: 1.6, pace: 0.8, points: 0 },
  granny: { name: 'Granny Gush', gun: 'bowler', ammo: [], hearts: 6, skill: 0.7, rest: 1.8, pace: 0.75, points: 0 },
  baron: { name: 'Baron Parch', gun: 'blaster', ammo: [], hearts: 9, skill: 0.6, rest: 2, pace: 0.7, points: 0 },
  fountain: { name: 'The Fountain', gun: 'pistol', ammo: [], hearts: 10, skill: 0, pace: 0, points: 0 },
  // The giants from the void, see arcade-giants.js. New ones always go at the end, because apps know them by their number.
  marshal: { name: 'The Rust Marshal', gun: 'pistol', ammo: [], hearts: 12, skill: 0.3, rest: 3, pace: 0.8, points: 300 },
  undertow: { name: 'Old Undertow', gun: 'pistol', ammo: [], hearts: 12, skill: 0.3, rest: 3, pace: 0.65, points: 300 },
  maw: { name: 'The Maw', gun: 'pistol', ammo: [], hearts: 12, skill: 0.3, rest: 3, pace: 0.65, points: 300 },
  // Since version 1.8, and only for apps that know them, see NEW_FOES.
  sponge: { name: 'Sponge', gun: 'pistol', ammo: [], hearts: 1, skill: 0.2, rest: 3, pace: 0.7, points: 35 },
  kite: { name: 'Kite', gun: 'pistol', ammo: [], hearts: 1, skill: 0.2, rest: 2.4, pace: 0.8, points: 35, flies: true },
  mole: { name: 'Mole', gun: 'pistol', ammo: [], hearts: 2, skill: 0.25, rest: 2.4, pace: 0.8, points: 35 },
  bucketeer: { name: 'Bucketeer', gun: 'pistol', ammo: [], hearts: 1, skill: 0, pace: 0.65, points: 35 },
  siren: { name: 'Siren', gun: 'pistol', ammo: [], hearts: 2, skill: 0.25, rest: 3, pace: 0.6, points: 45 },
  twins: { name: 'Twins', gun: 'pistol', ammo: [], hearts: 1, skill: 0.25, rest: 2.8, pace: 0.8, points: 25 },
  clockmaker: { name: 'The Clockmaker', gun: 'pistol', ammo: [], hearts: 12, skill: 0.3, rest: 3, pace: 0.7, points: 300 },
  leviathan: { name: 'The Leviathan', gun: 'pistol', ammo: [], hearts: 12, skill: 0.3, rest: 3, pace: 0.6, points: 300 },
  // The friends of chapter 5, which only apps from version 1.9 on have.
  pip: { name: 'Pip', gun: 'rapid', ammo: [], hearts: 6, skill: 0.4, rest: 1.8, pace: 0.8, points: 0 },
  plug: { name: 'Professor Plug', gun: 'mortar', ammo: [], hearts: 7, skill: 0.5, rest: 2.2, pace: 0.75, points: 0 },
};
/** What comes instead of them where the app does not know them yet. */
export const NEW_FOES = { sponge: 'husk', kite: 'cloudling', mole: 'sneak', bucketeer: 'mender', siren: 'frosty', twins: 'drip' };
/** Everyone who can come in the endless modes. */
export const GANG_IDS = Object.keys(KINDS).filter((id) => KINDS[id].from);
export const kindOf = (p) => Object.keys(KINDS)[p.kind - 1];

/** Rewards that are neither a weapon nor ammo. */
export const TREATS = {
  life: { name: 'Bigger Heart', about: 'One heart more, for the rest of this run' },
  bath: { name: 'Hot Bath', about: 'All your hearts are full again' },
};
/** What a card shows: { name, about }. */
export const cardOf = (id) => GUNS[id] ?? AMMO[id] ?? PERKS[id] ?? TREATS[id];
