// The weapons and ammo of Puddle Kings, what they cost, and how players earn them.
// The server decides about gold and levels; the browser uses the same rules to show them.

export const HEARTS = 4;
export const MOST_SLOTS = 4; // the upgrades that the best weapons hold
export const FAIR_SLOTS = 2; // and no more than this against others
/** How good a weapon is. It says how many upgrades fit in, whether they are for the weapon itself or for its water. */
export const TIERS = {
  common: { name: 'Common', slots: 1, color: '#b9c6de' },
  uncommon: { name: 'Uncommon', slots: 2, color: '#6fdc8c' },
  rare: { name: 'Rare', slots: 3, color: '#5cb8ff' },
  legendary: { name: 'Legendary', slots: 4, color: '#ffb938' },
};

/**
 * range: cells, mag: shots before it reloads all of them at once, gap: seconds between two of those, reload: seconds from the last shot, flight: seconds in the air [at least, more per cell], splash: how far the water goes,
 * round: it fills the corners too, damage: hearts, drops: where its bombs come down, in cells short of the place you point at,
 * near: it cannot shoot closer than this, soft: the part of its damage that towers take,
 * roll: along the ground until it meets something, pierce: only looks different
 */
export const GUNS = {
  pistol: { tier: 'common', name: 'Splash Pistol', about: 'Two water bombs, one right after the other', level: 1, price: 0, range: 6, mag: 2, gap: 0.3, reload: 1.5, flight: [0.24, 0.04], splash: 1, damage: 1, drops: [0] },
  blaster: { tier: 'uncommon', name: 'Triple Blaster', about: 'Lobs three water bombs in a row', level: 3, price: 300, range: 7, mag: 1, gap: 0.4, reload: 1, flight: [0.22, 0.035], splash: 1, damage: 1, drops: [1.7, 0, -1.7] },
  bazooka: { tier: 'uncommon', name: 'Water Bazooka', about: 'Fires a rocket high up. A big splash that takes two hearts', level: 5, price: 900, range: 9, mag: 1, gap: 0.5, reload: 2.8, flight: [0.65, 0.0725], splash: 2, round: true, damage: 2, rocket: true, drops: [0] },
  rapid: { tier: 'rare', name: 'Rapid Squirter', about: 'Six quick squirts, but each wets one block only. Weak against towers', level: 6, price: 1300, range: 6, mag: 6, gap: 0.15, reload: 1.35, flight: [0.14, 0.028], splash: 0, damage: 1, soft: 0.5, drops: [0] },
  bowler: { tier: 'rare', name: 'Bomb Bowler', about: 'Rolls a heavy bomb through boxes until it meets someone', level: 7, price: 1700, range: 11, mag: 1, gap: 0.5, reload: 0.75, flight: [0, 0.04], splash: 1, damage: 2, roll: true, drops: [0] },
  mortar: { tier: 'legendary', name: 'Sky Mortar', about: 'Reaches right across the map. Not for close fights', level: 8, price: 2200, range: 13, near: 3, mag: 1, gap: 0.6, reload: 2.3, flight: [0.77, 0.067], splash: 2, round: true, damage: 2, pierce: true, drops: [0] },
};

/** The upgrades. They fit every weapon, and all that are in it work at the same time. `on`: what they change, the weapon or its water. */
export const AMMO = {
  quick: { on: 'weapon', name: 'Quick Loader', about: 'Reloads a third faster', level: 2, price: 120 },
  long: { on: 'weapon', name: 'Long Shot', about: 'Reaches 2 blocks further and flies faster', level: 2, price: 120 },
  ice: { on: 'water', name: 'Ice Water', about: 'Whoever gets wet is slow for 2.5 seconds', level: 3, price: 250 },
  bounce: { on: 'water', name: 'Bouncer', about: 'Bounces on 2 blocks and splashes again', level: 4, price: 400 },
  crush: { on: 'water', name: 'Box Breaker', about: 'Breaks even the toughest boxes sooner', level: 4, price: 350 },
  wide: { on: 'water', name: 'Big Splash', about: 'The water goes one block further, but reloading takes a little longer', level: 5, price: 500 },
  heart: { on: 'water', name: 'Second Wind', about: 'Every knockout gives you one heart back', level: 6, price: 700 },
  boots: { on: 'weapon', name: 'Spring Boots', about: 'You can dash again a third sooner', level: 3, price: 250 },
  twin: { on: 'weapon', name: 'Extra Round', about: 'One more shot before you reload', level: 7, price: 1200 },
  homing: { on: 'water', name: 'Homing Sensor', about: 'Your bombs follow the target you picked', level: 10, price: 4000 },
};
/** Only found between waves, see arcade-waves.js. They work like ammo, and you may find some of them more than once. */
export const PERKS = {
  power: { name: 'Heavy Water', about: 'Every hit takes one heart more' },
  wake: { name: 'Splash Dash', about: 'Your dash leaves a water bomb behind' },
};
export const STARTER = 'pistol';
export const isGun = (id) => typeof id === 'string' && Object.hasOwn(GUNS, id);
export const isAmmo = (id) => typeof id === 'string' && Object.hasOwn(AMMO, id);

/**
 * The passive traits of a hero: three paths, and each trait opens the next one on its path. Every level after the first gives one point.
 * They count in the story only. Against others and in the weekly challenge everybody is the same.
 */
export const PATHS = { runner: 'Runner', splasher: 'Splasher', collector: 'Collector' };
export const TRAITS = {
  feet: { path: 'runner', name: 'Light Feet', about: 'You walk a little faster', cost: 1 },
  breath: { path: 'runner', name: 'Deep Breath', about: 'You can dash again sooner', cost: 1, after: 'feet' },
  socks: { path: 'runner', name: 'Warm Socks', about: 'Ice slows you only half as long', cost: 2, after: 'breath' },
  slip: { path: 'runner', name: 'Slippery', about: 'After a hit nothing hurts you for longer', cost: 2, after: 'socks' },
  arm: { path: 'splasher', name: 'Strong Arm', about: 'Your weapon reaches one block further', cost: 1 },
  hands: { path: 'splasher', name: 'Quick Hands', about: 'You reload a little faster', cost: 1, after: 'arm' },
  breaker: { path: 'splasher', name: 'Box Kicker', about: 'Tough boxes break sooner', cost: 2, after: 'hands' },
  brave: { path: 'splasher', name: 'Big Heart', about: 'You have one heart more', cost: 2, after: 'breaker' },
  eye: { path: 'collector', name: 'Keen Eye', about: 'Boxes leave something behind more often', cost: 1 },
  pocket: { path: 'collector', name: 'Soap Bubble', about: 'You start in a bubble that stops one hit', cost: 1, after: 'eye' },
  stretch: { path: 'collector', name: 'Long Surprise', about: 'What you find lasts half as long again', cost: 2, after: 'pocket' },
  pockets: { path: 'collector', name: 'Big Gulp', about: 'A heart you find gives two back', cost: 2, after: 'stretch' },
};
export const isTrait = (id) => typeof id === 'string' && Object.hasOwn(TRAITS, id);
export const tierOf = (gun) => TIERS[GUNS[gun].tier];
/** How many upgrades fit into the weapon of this player. */
export const slotsOf = ({ gun }) => tierOf(gun).slots;

/** What a weapon does together with its ammo, and with the traits of who holds it. */
export function statsOf({ gun, ammo, traits = [] }) {
  const g = GUNS[gun];
  const knows = (id) => traits.includes(id);
  const n = (id) => ammo.filter((a) => a === id).length;
  const has = (id) => ammo.includes(id);
  return {
    ...g,
    range: g.range + 2 * n('long') + (knows('arm') ? 1 : 0),
    flight: g.flight.map((t) => t * 0.88 ** n('long')),
    mag: g.mag + n('twin'),
    reload: g.reload * 0.67 ** n('quick') * 1.2 ** n('wide') * (knows('hands') ? 0.88 : 1),
    splash: g.splash + n('wide'),
    damage: g.damage + n('power'),
    cold: has('ice'),
    hops: has('bounce') ? 1 : 0,
    crush: (has('crush') ? 1 : 0) + (knows('breaker') ? 1 : 0),
    heals: has('heart'),
    homing: has('homing'),
    wake: has('wake'),
    rest: 0.67 ** n('boots') * (knows('breath') ? 0.85 : 1), // the part of the time between two dashes that is left
  };
}

// ---------- levels, gold and the shop ----------

/** All the experience it takes to reach a level: 0, 100, 300, 600, 1000 and so on. */
export const xpFor = (level) => 50 * level * (level - 1);
export const levelOf = (xp) => Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2);

export const newProfile = () => ({ xp: 0, gold: 0, owned: [STARTER], gun: STARTER, ammo: [], traits: [], story: {}, found: {}, loads: {}, gems: 0, looks: [], hat: '', outfits: [], outfit: '' });
/** What a player brings into a game. Only the story takes the traits and more than two upgrades. */
export const kitOf = ({ gun, ammo, traits = [] }, story = false) => (story ? { gun, ammo, traits } : { gun, ammo: ammo.slice(0, FAIR_SLOTS) });

// ---------- traits ----------

/** The points that are not spent yet.
 * @param {{ xp: number, traits?: string[] }} profile */
export const pointsLeft = ({ xp, traits = [] }) => levelOf(xp) - 1 - traits.reduce((sum, id) => sum + TRAITS[id].cost, 0);
/** Why this cannot be learned: 'owned', 'before' (another one comes first), 'points', 'unknown', or '' when it can. */
export function whyNotLearn(profile, id) {
  if (!isTrait(id)) return 'unknown';
  if (profile.traits.includes(id)) return 'owned';
  if (TRAITS[id].after && !profile.traits.includes(TRAITS[id].after)) return 'before';
  return pointsLeft(profile) < TRAITS[id].cost ? 'points' : '';
}
export function learn(profile, id) {
  const no = whyNotLearn(profile, id);
  if (!no) profile.traits.push(id);
  return no;
}
/** All points back, for free. */
export function forget(profile) { profile.traits = []; }

// ---------- the shop ----------

/** Why this cannot be bought: 'owned', 'level', 'gold', 'unknown', or '' when it can. */
export function whyNot(profile, id) {
  const thing = isGun(id) ? GUNS[id] : isAmmo(id) ? AMMO[id] : null;
  if (!thing) return 'unknown';
  if (profile.owned.includes(id)) return 'owned';
  if (levelOf(profile.xp) < thing.level) return 'level';
  return profile.gold < thing.price ? 'gold' : '';
}

/** Takes another weapon in hand. Each one keeps its own upgrades in `loads`; a new one gets those of the last, as many as fit. */
function hold(profile, gun) {
  profile.loads = { ...profile.loads, [profile.gun]: [...profile.ammo] };
  profile.gun = gun;
  profile.ammo = (profile.loads[gun] ?? profile.ammo).slice(0, slotsOf(profile));
}

/** It is theirs now, and in use if there is a place for it. */
export function own(profile, id) {
  profile.owned.push(id);
  if (isGun(id)) hold(profile, id);
  else if (profile.ammo.length < slotsOf(profile)) profile.ammo.push(id);
}
/** Buys it and puts it to use. Returns why not, or ''. */
export function buy(profile, id) {
  const no = whyNot(profile, id);
  if (no) return no;
  profile.gold -= (GUNS[id] ?? AMMO[id]).price;
  own(profile, id);
  return '';
}

/** Takes a weapon, or puts an upgrade in or out. With all places full, the one that has been in for longest makes room. */
export function equip(profile, id) {
  if (!profile.owned.includes(id)) return false;
  if (isGun(id)) { if (id !== profile.gun) hold(profile, id); } else if (profile.ammo.includes(id)) profile.ammo = profile.ammo.filter((a) => a !== id);
  else profile.ammo = [...profile.ammo, id].slice(-slotsOf(profile));
  return true;
}

const SOLO = [100, 55, 30, 15]; // by place
const TEAM = { win: 80, draw: 40, lose: 25 };
const PER_KO = 10;
const PER_CHEST = 20; // for everyone in the team that opens it
const FULL_GAME = 30; // seconds; shorter games pay less, so nobody earns by losing quickly on purpose
/** What each opponent adds to the worth of a game, which is full when every seat of the other side is taken. */
export const WORTH = { person: 2, easy: 0.5, normal: 0.8, random: 0.8, hard: 1 };

const MOST_KOS = 5; // that pay: in most games everyone comes back, so there could be many

/**
 * What a game pays. `rivals` is the worth of everyone you played against, `most` what a full game has,
 * `share` the part of the game you were in for.
 */
export function rewardOf({ place, kos, teams = false, draw = false, rivals, most, seconds, share = 1, chests = 0 }) {
  kos = Math.min(kos, MOST_KOS);
  const base = teams ? (draw ? TEAM.draw : place === 1 ? TEAM.win : TEAM.lose) : SOLO[place - 1] ?? 0;
  const worth = Math.min(1, rivals / most) * Math.min(1, seconds / FULL_GAME) * Math.max(0, Math.min(1, share));
  return { gold: Math.round((base + kos * PER_KO + chests * PER_CHEST) * worth), xp: Math.round((base + 20 + kos * PER_KO) * worth) };
}
