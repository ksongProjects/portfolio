// The weapons and ammo of Puddle Kings, what they cost, and how players earn them.
// The server decides about gold and levels; the browser uses the same rules to show them.

export const HEARTS = 4;
export const AMMO_SLOTS = 2;

/**
 * range: cells, reload: seconds, flight: seconds in the air [at least, more per cell], splash: how far the water goes,
 * round: it fills the corners too, damage: hearts, drops: where its bombs come down, in cells short of the place you point at,
 * near: it cannot shoot closer than this, soft: the part of its damage that walls and towers take,
 * roll: along the ground until it meets something, pierce: through a roof
 */
export const GUNS = {
  pistol: { name: 'Splash Pistol', about: 'Lobs one water bomb. Quick to reload', level: 1, price: 0, range: 6, reload: 0.95, flight: [0.32, 0.05], splash: 1, damage: 1, drops: [0] },
  blaster: { name: 'Triple Blaster', about: 'Lobs three water bombs in a row', level: 3, price: 300, range: 7, reload: 1.3, flight: [0.32, 0.05], splash: 1, damage: 1, drops: [1.7, 0, -1.7] },
  bazooka: { name: 'Water Bazooka', about: 'Fires a rocket high up. A big splash that takes two hearts', level: 5, price: 900, range: 9, reload: 2.7, flight: [0.55, 0.055], splash: 2, round: true, damage: 2, rocket: true, drops: [0] },
  rapid: { name: 'Rapid Squirter', about: 'Shoots all the time, but wets one block only. Weak against walls and towers', level: 6, price: 1300, range: 6, reload: 0.4, flight: [0.22, 0.04], splash: 0, damage: 1, soft: 0.5, drops: [0] },
  bowler: { name: 'Bomb Bowler', about: 'Rolls a heavy bomb through boxes and under roofs, until it meets someone', level: 7, price: 1700, range: 11, reload: 1.4, flight: [0, 0.075], splash: 1, damage: 2, roll: true, drops: [0] },
  mortar: { name: 'Sky Mortar', about: 'Reaches across the map and breaks through roofs. Not for close fights', level: 8, price: 2200, range: 13, near: 3, reload: 2.8, flight: [0.8, 0.06], splash: 2, round: true, damage: 2, pierce: true, drops: [0] },
};

/** What you load into it, two at a time. They work with every weapon. */
export const AMMO = {
  quick: { name: 'Quick Loader', about: 'Reloads a third faster', level: 2, price: 120 },
  long: { name: 'Long Shot', about: 'Reaches 2 blocks further and flies faster', level: 2, price: 120 },
  lucky: { name: 'Lucky Bricks', about: 'Every box you break leaves a brick', level: 3, price: 200 },
  ice: { name: 'Ice Water', about: 'Whoever gets wet is slow for 2.5 seconds', level: 3, price: 250 },
  bounce: { name: 'Bouncer', about: 'Bounces on 2 blocks and splashes again', level: 4, price: 400 },
  crush: { name: 'Wall Breaker', about: 'Hits boxes and walls one time more', level: 4, price: 350 },
  wide: { name: 'Big Splash', about: 'The water goes one block further', level: 5, price: 500 },
  heart: { name: 'Second Wind', about: 'Every knockout gives you one heart back', level: 6, price: 700 },
};
export const STARTER = 'pistol';
export const isGun = (id) => typeof id === 'string' && Object.hasOwn(GUNS, id);
export const isAmmo = (id) => typeof id === 'string' && Object.hasOwn(AMMO, id);

/** What a weapon does together with its ammo. */
export function statsOf({ gun, ammo }) {
  const g = GUNS[gun];
  const has = (id) => ammo.includes(id);
  return {
    ...g,
    range: g.range + (has('long') ? 2 : 0),
    flight: has('long') ? g.flight.map((n) => n * 0.88) : g.flight,
    reload: g.reload * (has('quick') ? 0.67 : 1),
    splash: g.splash + (has('wide') ? 1 : 0),
    cold: has('ice'),
    hops: has('bounce') ? 1 : 0,
    crush: has('crush') ? 1 : 0,
    lucky: has('lucky'),
    heals: has('heart'),
  };
}

// ---------- levels, gold and the shop ----------

/** All the experience it takes to reach a level: 0, 100, 300, 600, 1000 and so on. */
export const xpFor = (level) => 50 * level * (level - 1);
export const levelOf = (xp) => Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2);

export const newProfile = () => ({ xp: 0, gold: 0, owned: [STARTER], gun: STARTER, ammo: [], story: {} });

/** Why this cannot be bought: 'owned', 'level', 'gold', 'unknown', or '' when it can. */
export function whyNot(profile, id) {
  const thing = isGun(id) ? GUNS[id] : isAmmo(id) ? AMMO[id] : null;
  if (!thing) return 'unknown';
  if (profile.owned.includes(id)) return 'owned';
  if (levelOf(profile.xp) < thing.level) return 'level';
  return profile.gold < thing.price ? 'gold' : '';
}

/** Buys it and puts it to use, if there is a place for it. Returns why not, or ''. */
export function buy(profile, id) {
  const no = whyNot(profile, id);
  if (no) return no;
  profile.gold -= (GUNS[id] ?? AMMO[id]).price;
  profile.owned.push(id);
  if (isGun(id)) profile.gun = id;
  else if (profile.ammo.length < AMMO_SLOTS) profile.ammo.push(id);
  return '';
}

/** Takes a weapon, or loads or unloads ammo. With both places full, the ammo that was loaded first makes room. */
export function equip(profile, id) {
  if (!profile.owned.includes(id)) return false;
  if (isGun(id)) profile.gun = id;
  else if (profile.ammo.includes(id)) profile.ammo = profile.ammo.filter((a) => a !== id);
  else profile.ammo = [...profile.ammo, id].slice(-AMMO_SLOTS);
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
