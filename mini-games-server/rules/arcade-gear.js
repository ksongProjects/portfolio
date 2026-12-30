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
 * range: cells, mag: shots before it reloads all of them at once, gap: seconds between two of those (a weapon with one shot needs it for Extra Round. Where one hit takes two hearts it is a little longer than nothing hurts after a hit, or the second would be wasted), reload: seconds from the last shot, flight: seconds in the air [at least, more per cell], splash: how far the water goes,
 * round: it fills the corners too, damage: hearts, drops: where its bombs come down, in cells short of the place you point at,
 * near: it cannot shoot closer than this, soft: the part of its damage that towers take,
 * roll: along the ground until it meets something, pierce: only looks different,
 * fan: no bomb but a lash of water that wets every cell in front of you up to its reach, and never you,
 * charge: seconds it goes on filling after it has loaded. The numbers here are those of a full one, `weak` has what a shot before that is like.
 */
export const GUNS = {
  pistol: { tier: 'common', name: 'Splash Pistol', about: 'Two water bombs, one right after the other', level: 1, price: 0, range: 6, mag: 2, gap: 0.3, reload: 1.5, flight: [0.24, 0.04], splash: 1, damage: 1, drops: [0] },
  blaster: { tier: 'uncommon', name: 'Triple Blaster', about: 'Lobs three water bombs in a row', level: 3, price: 300, range: 7, mag: 1, gap: 0.4, reload: 1, flight: [0.22, 0.035], splash: 1, damage: 1, drops: [1.7, 0, -1.7] },
  bazooka: { tier: 'uncommon', name: 'Water Bazooka', about: 'Fires a rocket high up. A big splash that takes two hearts', level: 5, price: 900, range: 9, mag: 1, gap: 1.2, reload: 2.8, flight: [0.65, 0.0725], splash: 2, round: true, damage: 2, rocket: true, drops: [0] },
  rapid: { tier: 'rare', name: 'Rapid Squirter', about: 'Six quick squirts, but each wets one block only. Weak against towers', level: 6, price: 1300, range: 6, mag: 6, gap: 0.15, reload: 1.35, flight: [0.14, 0.028], splash: 0, damage: 1, soft: 0.5, drops: [0] },
  bowler: { tier: 'rare', name: 'Bomb Bowler', about: 'Rolls a heavy bomb through boxes until it meets someone', level: 7, price: 1700, range: 11, mag: 1, gap: 1.2, reload: 1.8, flight: [0, 0.036], splash: 1, damage: 2, roll: true, drops: [0] },
  whip: { tier: 'rare', name: 'Hose Whip', about: 'One lash wets everyone in front of you, but you have to be close', level: 9, price: 2000, range: 3, mag: 1, gap: 0.4, reload: 1.3, flight: [0.2, 0], splash: 0, damage: 2, fan: true, drops: [0] },
  mortar: { tier: 'legendary', name: 'Sky Mortar', about: 'Reaches very far, but cannot shoot closer than 3 blocks', level: 8, price: 2200, range: 13, near: 3, mag: 1, gap: 1.2, reload: 2.3, flight: [0.77, 0.067], splash: 2, round: true, damage: 2, pierce: true, drops: [0] },
  faithful: { tier: 'legendary', name: 'Old Faithful', about: 'A geyser shoots up right under them. The longer you let it fill, the bigger it gets', level: 12, price: 5000, range: 9, mag: 1, gap: 0.5, reload: 1.6, flight: [0.8, 0], splash: 2, round: true, damage: 3, geyser: true, charge: 2.2, weak: [{ splash: 1, round: false, damage: 1 }, { splash: 1, round: true, damage: 2 }], drops: [0] },
};

/** The upgrades. They fit every weapon, and all that are in it work at the same time. `on`: what they change, the weapon or its water. */
export const AMMO = {
  quick: { on: 'weapon', name: 'Quick Loader', about: 'Reloads a third faster', level: 2, price: 120 },
  long: { on: 'weapon', name: 'Long Shot', about: 'Reaches 2 blocks further and flies faster', level: 2, price: 120 },
  ice: { on: 'water', name: 'Ice Water', about: 'Whoever gets wet is slow for 3 seconds', level: 3, price: 250 },
  bounce: { on: 'water', name: 'Bouncer', about: 'Bounces on 2 blocks and splashes again', level: 4, price: 400 },
  crush: { on: 'water', name: 'Box Breaker', about: 'Breaks even the toughest boxes sooner, and finds twice as much in them', level: 4, price: 350 },
  wide: { on: 'water', name: 'Big Splash', about: 'The water goes one block further, but reloading takes a little longer', level: 5, price: 500 },
  heart: { on: 'water', name: 'Second Wind', about: 'Every knockout gives you one heart back', level: 6, price: 700 },
  boots: { on: 'weapon', name: 'Spring Boots', about: 'You can dash again in half the time', level: 3, price: 250 },
  twin: { on: 'weapon', name: 'Extra Round', about: 'One more shot before you reload', level: 7, price: 1200 },
  cluster: { on: 'water', name: 'Splitter', about: 'Two small bombs jump out of every bomb, one to each side', level: 6, price: 900 },
  whirl: { on: 'water', name: 'Whirl', about: 'The splash pulls everyone near into its middle', level: 9, price: 1600 },
  homing: { on: 'water', name: 'Homing Sensor', about: 'Your bombs follow the target you picked', level: 10, price: 4000 },
};
/** Only found between waves, see arcade-waves.js. They work like ammo, and you may find some of them more than once. */
export const PERKS = {
  power: { name: 'Heavy Water', about: 'Every hit takes one heart more' },
  wake: { name: 'Splash Dash', about: 'Your dash leaves a water bomb behind' },
  downpour: { name: 'Rain Dance', about: 'Every 10 seconds it rains on all of them' },
};
/** What came after version 1.6.0 of the app. Older ones do not know it, see old-apps.js on the server. Whatever is new goes to the end of these. */
export const LATE = { guns: ['whip', 'faithful'], ammo: ['cluster', 'whirl', 'downpour'] };
export const STARTER = 'pistol';
export const isGun = (id) => typeof id === 'string' && Object.hasOwn(GUNS, id);
export const isAmmo = (id) => typeof id === 'string' && Object.hasOwn(AMMO, id);

/**
 * The passive traits of a hero. Every level gives one point, the first one too. Three short paths are open to everybody, and each trait opens the next one on its path.
 * Around them are four classes, see CLASSES below.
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
  stretch: { path: 'collector', name: 'Long Surprise', about: 'What you find lasts 50% longer', cost: 2, after: 'pocket' },
  pockets: { path: 'collector', name: 'Big Gulp', about: 'A heart you find gives two back', cost: 2, after: 'stretch' },
};
/** Older apps know only these. The others go to the phone on their own, see showProfile and packExtras. */
export const OPEN_TRAITS = Object.keys(TRAITS);

/** The class of a hero is the first one they learn something of. Of the others only the first half is open. */
export const CLASSES = {
  tide: { name: 'Tidebreaker', about: 'Right in the middle of it: hearts, bubbles and splashes close by', color: '#59c1ff' },
  sharp: { name: 'Sharpshooter', about: 'From far away: reach, a steady hand and one big hit', color: '#ffb938' },
  storm: { name: 'Stormcaller', about: 'With the weather itself: ice, lightning and hail', color: '#b48cff' },
  trick: { name: 'Trickster', about: 'Never where they aim: speed, dashes and good finds', color: '#6fdc8c' },
};
/** The small places, which are in several classes. What they add up to is in `sumOf`. */
const SMALL = {
  heart: { name: 'Stout Heart', about: 'You have one heart more' },
  pace: { name: 'Quick Step', about: 'You walk 8% faster' },
  load: { name: 'Nimble Fingers', about: 'You reload 8% faster' },
  far: { name: 'Long Arm', about: 'Your weapon reaches one block further' },
  fly: { name: 'Tailwind', about: 'Your bombs fly 12% faster' },
  dash: { name: 'Fresh Breath', about: 'You can dash again 12% sooner' },
  calm: { name: 'Cool Head', about: 'After a hit nothing hurts you for 25% longer' },
  dry: { name: 'Dry Feet', about: 'Ice slows you for a third less time' },
  cold: { name: 'Deep Cold', about: 'Whoever you chill stays cold for 30% longer' },
  boss: { name: 'Giant Hunter', about: 'One in three hits on a boss takes one heart more' },
  luck: { name: 'Lucky Hand', about: 'Boxes leave something behind 20% more often' },
  last: { name: 'Good Catch', about: 'What you find lasts 25% longer' },
};
/** The special places, and in the end two masteries, of which you can have one, and both from level SECOND on. What they do is in arcade-powers.js. */
const SPECIAL = {
  belly: { name: 'Belly Flop', about: 'Your dash ends in a splash' },
  skin: { name: 'Thick Skin', about: 'Every fourth hit does nothing to you' },
  undertow: { name: 'Undertow', about: 'Your splash pulls everyone near into it' },
  second: { name: 'Second Bubble', about: 'After 20 seconds without a hit you get a bubble' },
  fountain: { name: 'Living Fountain', about: 'With one heart left you splash in all directions, once every 30 seconds' },
  unmoved: { name: 'Unmoved', about: 'You have two hearts more, and neither ice nor wind slows or pushes you' },
  steady: { name: 'Steady Hand', about: 'Stand still for a second, and the next shot takes one heart more' },
  ricochet: { name: 'Ricochet', about: 'A hit jumps on to somebody near, once a second' },
  marked: { name: 'Marked', about: 'From 5 blocks away you take one heart more from the target you picked' },
  draw: { name: 'Quick Draw', about: 'A knockout reloads your weapon at once' },
  drop: { name: 'One Drop', about: 'Every fourth shot takes two hearts more' },
  double: { name: 'Double Barrel', about: 'You shoot two bombs side by side' },
  chain: { name: 'Chain Lightning', about: 'Every 3 seconds a hit sends lightning to two others near' },
  black: { name: 'Black Ice', about: 'Your cold water leaves ice on the ground. It chills whoever walks there' },
  static: { name: 'Static', about: 'Walk for 3 seconds, and the next splash goes one block further' },
  hail: { name: 'Hail', about: 'A knockout brings hail down around it' },
  cloud: { name: 'Eye of the Storm', about: 'A cloud follows you. Every 4 seconds it strikes somebody near' },
  zero: { name: 'Absolute Zero', about: 'Your cold water freezes them solid for a second' },
  stream: { name: 'Slipstream', about: 'After a dash you are 40% faster for 2 seconds' },
  sticky: { name: 'Sticky Fingers', about: 'What lies one block away comes to you' },
  copy: { name: 'Afterimage', about: 'Your dash leaves an image behind, and they shoot at it' },
  trap: { name: 'Trapper', about: 'Your dash leaves a trap behind. It holds one of them and takes a heart' },
  boots: { name: 'Two Boots', about: 'You can dash twice in a row' },
  jackpot: { name: 'Jackpot', about: 'Everything you find works twice' },
};
/** What is where in a class: column, row, and after which of the others (one of them is enough). */
const LAYOUT = [[0, 1, []], [1, 0, [0]], [1, 2, [0]], [2, 0, [1]], [2, 2, [2]], [3, 0, [3]], [3, 1, [3, 4]], [3, 2, [4]], [4, 0, [5, 6]], [4, 2, [6, 7]], [5, 0, [8]], [5, 2, [9]], [6, 0, [10, 11]], [6, 2, [10, 11]]];
const COLUMNS = {
  tide: ['heart', 'calm', 'pace', 'belly', 'skin', 'dash', 'last', 'dry', 'undertow', 'second', 'load', 'boss', 'fountain', 'unmoved'],
  sharp: ['far', 'load', 'fly', 'steady', 'ricochet', 'far', 'pace', 'boss', 'marked', 'draw', 'load', 'dash', 'drop', 'double'],
  storm: ['chill', 'load', 'pace', 'chain', 'black', 'fly', 'cold', 'boss', 'static', 'hail', 'load', 'dash', 'cloud', 'zero'],
  trick: ['pace', 'dash', 'luck', 'stream', 'sticky', 'pace', 'calm', 'last', 'copy', 'trap', 'load', 'heart', 'boots', 'jackpot'],
};
export const HALF = 3; // the last column that is open to other classes
export const DEEP = 12; // so many points in a class before its masteries open
const idAt = (cls, n) => (SPECIAL[COLUMNS[cls][n]] ? COLUMNS[cls][n] : `${cls}${n}`);
for (const cls of Object.keys(CLASSES)) {
  LAYOUT.forEach(([col, row, after], n) => {
    const what = COLUMNS[cls][n];
    const last = col === 6;
    const words = n === 0 ? { name: CLASSES[cls].name, about: SMALL[what]?.about ?? 'Every third shot is ice cold' } : SMALL[what] ?? SPECIAL[what];
    TRAITS[idAt(cls, n)] = { cls, col, row, ...words, cost: last ? 3 : SPECIAL[what] ? 2 : 1, afters: after.map((k) => idAt(cls, k)), ...(!SPECIAL[what] && { small: what }), ...(SPECIAL[what] && { big: true }), ...(last && { mastery: true }) };
  });
}
const NOTHING = Object.fromEntries(Object.keys(SMALL).map((id) => [id, 0]));
const sums = new WeakMap(); // by list of traits; it only grows, so its length says if it has changed
/** How often each of the small places is in this list. */
export function sumOf(traits) {
  if (!traits?.length) return NOTHING;
  const known = sums.get(traits);
  if (known?.n === traits.length) return known.sum;
  const sum = { ...NOTHING };
  for (const id of traits) if (TRAITS[id]?.small in sum) sum[TRAITS[id].small] += 1;
  sums.set(traits, { n: traits.length, sum });
  return sum;
}
/** The class of this hero, or '' before they have one. */
export const classOf = (traits = []) => TRAITS[traits.find((id) => TRAITS[id]?.cls)]?.cls ?? '';
export const isTrait = (id) => typeof id === 'string' && Object.hasOwn(TRAITS, id);
export const tierOf = (gun) => TIERS[GUNS[gun].tier];
/** How many upgrades fit into the weapon of this player. */
export const slotsOf = ({ gun }) => tierOf(gun).slots;

/** What a weapon does together with its ammo, and with the traits of who holds it. `charge` is for how many ticks it has been filling; without it a weapon that fills is full. */
export function statsOf({ gun, ammo, traits = [], charge }) {
  let g = GUNS[gun];
  const knows = (id) => traits.includes(id);
  const n = (id) => ammo.filter((a) => a === id).length;
  const has = (id) => ammo.includes(id);
  const small = sumOf(traits);
  // How long it loads. Six quick squirts that all go further would be too much, so there it takes twice as long.
  const slow = 0.67 ** n('quick') * (g.mag > 3 ? 2.1 : 1.2) ** n('wide') * (knows('hands') ? 0.88 : 1) * 0.92 ** small.load;
  const full = g.charge && charge !== undefined ? Math.min(1, charge / Math.round(g.charge * slow * 60)) : 1;
  if (full < 1) g = { ...g, ...g.weak[Math.floor(full * g.weak.length)] };
  return {
    ...g,
    range: g.range + 2 * n('long') + (knows('arm') ? 1 : 0) + small.far,
    flight: g.flight.map((t) => t * 0.88 ** (n('long') + small.fly)),
    mag: g.mag + n('twin'),
    reload: g.reload * slow,
    charge: (g.charge ?? 0) * slow,
    full, // from 0 to 1
    splash: g.splash + n('wide'),
    damage: g.damage + n('power'),
    cold: has('ice'),
    hops: has('bounce') ? 1 : 0,
    crush: (has('crush') ? 1 : 0) + (knows('breaker') ? 1 : 0),
    heals: has('heart'),
    homing: has('homing'),
    cluster: has('cluster'),
    whirl: has('whirl'),
    rains: n('downpour'),
    wake: has('wake'),
    pair: knows('double'),
    rest: 0.5 ** n('boots') * (knows('breath') ? 0.85 : 1) * 0.88 ** small.dash, // the part of the time between two dashes that is left
  };
}

// ---------- levels, gold and the shop ----------

export const TOP_LEVEL = 60;
export const SECOND = 45; // from this level on there is room for the other mastery of your class, too
const EVEN = 10; // from this level on each one takes the same
const EACH = 1000;
/** All the experience it takes to reach a level: 0, 100, 300, 600, 1000 and so on up to level 10, and then 1000 for each. */
export const xpFor = (level) => 50 * Math.min(level, EVEN) * (Math.min(level, EVEN) - 1) + EACH * Math.max(0, level - EVEN);
export const levelOf = (xp) => (xp >= xpFor(EVEN) ? Math.min(TOP_LEVEL, EVEN + Math.floor((xp - xpFor(EVEN)) / EACH)) : Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2));

export const newProfile = () => ({ xp: 0, gold: 0, owned: [STARTER], gun: STARTER, ammo: [], traits: [], story: {}, found: {}, loads: {}, gems: 0, looks: [], hat: '', outfits: [], outfit: '' });
/** What a player brings into a game. Only the story takes the traits and more than two upgrades. */
export const kitOf = ({ gun, ammo, traits = [] }, story = false) => (story ? { gun, ammo, traits } : { gun, ammo: ammo.slice(0, FAIR_SLOTS) });

// ---------- traits ----------

/** The points that are not spent yet.
 * @param {{ xp: number, traits?: string[] }} profile */
export const pointsLeft = ({ xp, traits = [] }) => levelOf(xp) - traits.reduce((sum, id) => sum + TRAITS[id].cost, 0);
/** The points spent in one class. */
export const spentIn = (traits, cls) => traits.reduce((sum, id) => sum + (TRAITS[id].cls === cls ? TRAITS[id].cost : 0), 0);
/** Why this cannot be learned: 'owned', 'before' (another one comes first), 'class' (it belongs to another class), 'one' (you have the other mastery, and are below level SECOND), 'deep' (too few points in this class), 'points', 'unknown', or '' when it can. */
export function whyNotLearn(profile, id) {
  if (!isTrait(id)) return 'unknown';
  if (profile.traits.includes(id)) return 'owned';
  const { cls, col, after, afters, mastery } = TRAITS[id];
  const knows = (o) => profile.traits.includes(o);
  if (cls && col > HALF && classOf(profile.traits) !== cls) return 'class';
  if (mastery && levelOf(profile.xp) < SECOND && profile.traits.some((o) => TRAITS[o].cls === cls && TRAITS[o].mastery)) return 'one';
  if ((after && !knows(after)) || (afters?.length && !afters.some(knows))) return 'before';
  if (mastery && spentIn(profile.traits, cls) < DEEP) return 'deep';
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
