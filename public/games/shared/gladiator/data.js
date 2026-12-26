// Everything a designer may want to change: weapons, skills, boons, fighters and their moves.
// Lengths are in metres and times in seconds.

/** Climbs from different versions cannot be compared or replayed. Raise this after any change to the rules. */
export const VERSION = 3;

export const HERO = {
  radius: 0.35, eye: 1.66, speed: 4.4, guardSpeed: 2.2, attackSpeed: 2.3,
  hp: 100, stamina: 100, regen: 36, guardRegen: 10, regenDelay: 0.5,
  parry: 0.18, parryRest: 0.28, guardArc: 1.15,
  dodge: { time: 0.32, safe: 0.26, speed: 8.4, cost: 22 },
  buffer: 0.2, focus: 100, combo: 0.75,
};

export const STATUS = {
  bleed: { name: 'Bleed', text: 'Five stacks burst for heavy damage' },
  poison: { name: 'Poison', text: 'Damage over time, and weaker blows' },
  burn: { name: 'Burn', text: 'Fast damage that also builds stagger' },
  cripple: { name: 'Cripple', text: 'Slower steps and slower attacks' },
};

// wind: from click to blow. reach: from your body to theirs. width: how forgiving your aim is.
// arc: a blow that misses every body part still lands on the body inside this angle.
export const WEAPONS = {
  gladius: {
    name: 'Gladius', kind: 'sword', shield: true, basic: true, text: 'Quick and even. Good at everything.',
    light: { dmg: 13, stagger: 9, wind: 0.13, recover: 0.24, cost: 9 }, heavy: { dmg: 32, stagger: 30, charge: 0.5, recover: 0.4, cost: 22 },
    reach: 2, width: 0.1, arc: 0.6, weak: 1.8, guard: 0.8, status: null, price: 60,
  },
  spear: {
    name: 'Hasta', kind: 'spear', shield: true, basic: true, text: 'Long reach. Punishes weak spots, but needs aim.',
    light: { dmg: 12, stagger: 7, wind: 0.17, recover: 0.27, cost: 9 }, heavy: { dmg: 34, stagger: 26, charge: 0.55, recover: 0.45, cost: 22 },
    reach: 2.9, width: 0.08, arc: 0.22, weak: 2.3, guard: 0.85, status: null, price: 60,
  },
  axe: {
    name: 'Securis', kind: 'axe', shield: true, basic: true, text: 'Slow and wide. Breaks a stance fast, and hard to miss with.',
    light: { dmg: 17, stagger: 15, wind: 0.22, recover: 0.33, cost: 13 }, heavy: { dmg: 40, stagger: 44, charge: 0.65, recover: 0.5, cost: 28 },
    reach: 2, width: 0.12, arc: 1.05, weak: 1.6, guard: 0.85, status: null, price: 60,
  },
  sicas: {
    name: 'Twin Sicae', kind: 'daggers', shield: false, text: 'Very fast. Every cut adds Bleed.',
    light: { dmg: 8, stagger: 5, wind: 0.08, recover: 0.14, cost: 6 }, heavy: { dmg: 26, stagger: 18, charge: 0.36, recover: 0.32, cost: 17 },
    reach: 1.7, width: 0.1, arc: 0.6, weak: 2, guard: 1.15, status: ['bleed', 1], price: 90,
  },
  trident: {
    name: 'Viper Trident', kind: 'trident', shield: false, text: 'Long, poisoned points.',
    light: { dmg: 13, stagger: 10, wind: 0.18, recover: 0.27, cost: 10 }, heavy: { dmg: 34, stagger: 30, charge: 0.55, recover: 0.42, cost: 23 },
    reach: 2.8, width: 0.16, arc: 0.3, weak: 1.9, guard: 1, status: ['poison', 1], price: 100,
  },
  brand: {
    name: 'Pitch Brand', kind: 'brand', shield: true, text: 'A burning blade. Sets people on fire.',
    light: { dmg: 13, stagger: 9, wind: 0.15, recover: 0.26, cost: 10 }, heavy: { dmg: 32, stagger: 30, charge: 0.52, recover: 0.42, cost: 23 },
    reach: 2, width: 0.1, arc: 0.65, weak: 1.7, guard: 0.85, status: ['burn', 1], price: 110,
  },
  falx: {
    name: 'Falx', kind: 'falx', shield: false, text: 'A two-handed hook. Heavy cuts and deep wounds.',
    light: { dmg: 20, stagger: 13, wind: 0.22, recover: 0.32, cost: 13 }, heavy: { dmg: 50, stagger: 40, charge: 0.62, recover: 0.48, cost: 28 },
    reach: 2.3, width: 0.12, arc: 0.85, weak: 1.8, guard: 1, status: ['bleed', 1], price: 120,
  },
  maul: {
    name: 'Maul', kind: 'hammer', shield: false, text: 'Crushes any stance and leaves them limping.',
    light: { dmg: 22, stagger: 24, wind: 0.29, recover: 0.4, cost: 17 }, heavy: { dmg: 54, stagger: 70, charge: 0.8, recover: 0.6, cost: 34 },
    reach: 2.1, width: 0.16, arc: 0.9, weak: 1.5, guard: 0.9, status: ['cripple', 1], price: 120,
  },
};

export const SKILLS = {
  sand: { name: 'Handful of Sand', cost: 35, text: 'Blinds your opponent and stops his attack.' },
  cry: { name: 'War Cry', cost: 40, text: 'Shakes and cripples your opponent.' },
  javelin: { name: 'Pilum', cost: 40, text: 'A thrown spear. Huge stagger, any distance.' },
  whirl: { name: 'Whirlwind', cost: 45, text: 'A full circle that cannot miss up close. Adds Bleed.' },
  lunge: { name: 'Viper Lunge', cost: 40, text: 'Leap at your target. Heavy damage and Poison.' },
  fire: { name: 'Greek Fire', cost: 50, text: 'A wide sheet of flame.' },
};

// Every boon can be taken again. `n` counts what you own: 1 for each common, 1.5 for a rare one, 2.2 for a legendary one.
export const BOONS = {
  iron: { name: 'Iron Body', text: (n) => `+${Math.round(18 * n)} health` },
  fury: { name: 'Fury', text: (n) => `+${Math.round(11 * n)}% damage` },
  lungs: { name: 'Deep Lungs', text: (n) => `+${Math.round(20 * n)}% stamina recovery` },
  eyes: { name: 'Hawk Eyes', text: (n) => `+${Math.round(22 * n)}% damage to weak spots` },
  siege: { name: 'Siege Arm', text: (n) => `+${Math.round(20 * n)}% stagger` },
  timing: { name: 'Calm Hands', text: (n) => `Parry window ${Math.round(25 * n)} ms longer` },
  riposte: { name: 'Riposte', text: (n) => `After a parry, your next blow deals +${Math.round(70 * n)}%` },
  momentum: { name: 'Momentum', text: (n) => `After a dodge, your next blow deals +${Math.round(40 * n)}%` },
  feet: { name: 'Light Feet', text: (n) => `Dodges cost ${Math.round(100 - 100 / (1 + 0.25 * n))}% less` },
  barbs: { name: 'Barbed Edge', text: (n) => `${Math.round(Math.min(1, 0.25 * n) * 100)}% chance to add Bleed` },
  venom: { name: 'Snake Oil', text: (n) => `Heavy blows poison, strength ${Math.round(n * 10) / 10}` },
  pitch: { name: 'Burning Shield', text: (n) => `Parries and blocks set attackers on fire, strength ${Math.round(n * 10) / 10}` },
  plague: { name: 'Plague', text: (n) => `Status damage +${Math.round(35 * n)}%` },
  leech: { name: 'Blood Drinker', text: (n) => `Executions heal ${Math.round(9 * n)}` },
  executioner: { name: 'Executioner', text: (n) => `Executions deal +${Math.round(35 * n)}%` },
  stand: { name: 'Last Stand', text: (n) => `Below a third of your health, +${Math.round(35 * n)}% damage` },
  focus: { name: 'Cold Blood', text: (n) => `+${Math.round(30 * n)}% focus for skills` },
  darling: { name: 'Crowd Darling', text: (n) => `+${Math.round(20 * n)}% gold` },
};
export const RARITY = [{ name: 'Common', n: 1 }, { name: 'Rare', n: 1.5 }, { name: 'Legendary', n: 2.2 }];

// ---------- fighters ----------

// kind 'white' can be blocked and parried. 'gold' breaks a block but can be parried. 'red' can only be dodged.
// lunge: metres the fighter leaps during the last moment. on: after a parry the combo goes on.
const move = (style, wind, reach, dmg, more = {}) => ({ style, wind, reach, dmg, arc: 0.7, kind: 'white', lunge: 0.7, recover: 0.7, ...more });

export const MOVES = {
  slashR: move('slashR', 0.62, 1.7, 11),
  slashL: move('slashL', 0.5, 1.7, 11),
  overhead: move('overhead', 0.85, 1.8, 18, { kind: 'gold', arc: 0.45, recover: 0.95 }),
  thrust: move('thrust', 0.58, 2.2, 13, { arc: 0.32, lunge: 1 }),
  bash: move('bash', 0.55, 1.4, 9, { lunge: 1.4 }),
  shieldrush: move('bash', 0.95, 1.6, 16, { kind: 'gold', lunge: 4.5, arc: 0.5, recover: 1 }),
  longthrust: move('thrust', 0.72, 3, 14, { arc: 0.24, lunge: 0.9 }),
  sweep: move('sweep', 0.8, 2.6, 14, { arc: 1.6, recover: 0.9 }),
  net: move('throw', 0.8, 11, 3, { shot: 'net', min: 3, recover: 0.6 }),
  arrow: move('shoot', 0.95, 30, 13, { shot: 'arrow', min: 3.5, recover: 0.35 }),
  volley: move('shoot', 1.2, 30, 9, { shot: 'arrow', count: 3, min: 3.5, recover: 0.8 }),
  javelin: move('throw', 0.95, 20, 15, { shot: 'spear', min: 4, recover: 0.7 }),
  hook: move('sweep', 0.66, 1.9, 13, { arc: 1.1 }),
  leap: move('overhead', 0.8, 1.7, 17, { kind: 'gold', lunge: 3.6, min: 2.5, recover: 0.9 }),
  cutR: move('slashR', 0.36, 1.6, 7, { on: true, lunge: 0.8, recover: 0.6 }),
  cutL: move('slashL', 0.34, 1.6, 7, { on: true, lunge: 0.8, recover: 0.6 }),
  cross: move('cross', 0.62, 1.7, 15, { kind: 'gold', recover: 1 }),
  jab: move('punchR', 0.3, 1.25, 6, { on: true, lunge: 0.8, recover: 0.5 }),
  hookpunch: move('punchL', 0.42, 1.25, 10, { lunge: 0.8 }),
  grab: move('grab', 0.85, 1.35, 20, { kind: 'red', lunge: 1.8, recover: 1.1 }),
  kick: move('kick', 0.5, 1.4, 8, { lunge: 0.9 }),
  hammer: move('overhead', 1.1, 2, 27, { kind: 'gold', arc: 0.5, recover: 1.25 }),
  quake: move('slam', 1.25, 1.8, 20, { kind: 'red', wave: 9, recover: 1.4 }),
  hammersweep: move('sweep', 1, 2.4, 22, { arc: 1.8, kind: 'gold', recover: 1.1 }),
  swipeR: move('swipeR', 0.45, 1.3, 9, { lunge: 1 }),
  swipeL: move('swipeL', 0.4, 1.3, 9, { lunge: 1 }),
  pounce: move('pounce', 0.85, 1.3, 19, { kind: 'red', lunge: 5, min: 2.5, arc: 0.6, recover: 1.2 }),
  bite: move('bite', 0.6, 1.2, 14, { kind: 'gold', lunge: 1.2 }),
};

// weak: the spot to aim at. r right, u up, f forward from the middle of the fighter, size its radius.
const BACK = { label: 'open back', r: 0, u: 1.25, f: -0.24, size: 0.2 };
const HEAD = (label) => ({ label, r: 0, u: 1.66, f: 0.02, size: 0.16, head: true });

export const FOES = {
  tiro: {
    name: 'Tiro', style: 'A recruit. Plain cuts with long pauses.', from: 1, hp: 62, poise: 46, speed: 2.6, keep: 2.9, rest: 1.5,
    weak: HEAD('bare head'), combos: [['slashR'], ['slashR', 'slashL'], ['overhead']],
  },
  murmillo: {
    name: 'Murmillo', style: 'Hides behind a great shield. Parry him or hit low.', from: 2, hp: 84, poise: 66, speed: 2.2, keep: 2.6, rest: 1.5, guard: true,
    weak: { label: 'left knee', r: -0.15, u: 0.48, f: 0.12, size: 0.17 }, combos: [['thrust'], ['bash', 'thrust'], ['shieldrush'], ['bash', 'slashR', 'overhead']],
  },
  retiarius: {
    name: 'Retiarius', style: 'Throws a net, then stabs from far away.', from: 3, hp: 66, poise: 44, speed: 3.4, keep: 4.6, rest: 1.3,
    weak: { label: 'bare ribs', r: -0.2, u: 1.2, f: 0.05, size: 0.17 }, combos: [['net', 'longthrust'], ['longthrust'], ['longthrust', 'longthrust'], ['sweep']],
  },
  thraex: {
    name: 'Thraex', style: 'A hooked blade that comes round the shield. Leaps.', from: 4, hp: 78, poise: 52, speed: 3.2, keep: 3, rest: 1.15,
    weak: { label: 'sword shoulder', r: 0.24, u: 1.46, f: 0, size: 0.16 }, combos: [['hook', 'slashL'], ['leap'], ['slashR', 'slashL', 'hook'], ['leap', 'hook']],
  },
  lion: {
    name: 'Nubian Lion', style: 'Circles, then pounces. A pounce cannot be blocked.', from: 5, beast: true, hp: 80, poise: 58, speed: 4.6, keep: 4.6, rest: 1.1, radius: 0.55,
    weak: { label: 'hind legs', r: 0, u: 0.75, f: -0.72, size: 0.3 }, combos: [['pounce'], ['swipeR', 'swipeL'], ['swipeR', 'swipeL', 'bite'], ['pounce', 'bite']],
  },
  hoplomachus: {
    name: 'Hoplomachus', style: 'A wall of bronze. Spear first, then the shield.', from: 6, hp: 96, poise: 64, speed: 2.5, keep: 3.8, rest: 1.2, guard: true,
    weak: { label: 'right thigh', r: 0.14, u: 0.78, f: 0.1, size: 0.16 }, combos: [['longthrust', 'longthrust'], ['javelin'], ['longthrust', 'bash'], ['sweep', 'longthrust']],
  },
  sagittarius: {
    name: 'Sagittarius', style: 'An archer. Parry arrows to send them back.', from: 7, hp: 56, poise: 34, speed: 3.3, keep: 9, rest: 1.2,
    weak: HEAD('forehead'), combos: [['arrow'], ['arrow', 'arrow'], ['volley'], ['kick']],
  },
  dimachaerus: {
    name: 'Dimachaerus', style: 'Two swords and no pause. Parry the whole storm.', from: 8, hp: 84, poise: 72, speed: 3.5, keep: 2.8, rest: 1.2,
    weak: { label: 'belly', r: 0, u: 1.02, f: 0.14, size: 0.16 }, combos: [['cutR', 'cutL', 'cutR', 'cross'], ['cutR', 'cutL', 'cross'], ['cutL', 'cutR', 'cutL', 'cutR', 'cross'], ['leap', 'cutL']],
  },
  cestus: {
    name: 'Cestus', style: 'Iron fists. Quick jabs that hide a grab.', from: 9, hp: 104, poise: 60, speed: 3.9, keep: 2.4, rest: 1,
    weak: HEAD('jaw'), combos: [['jab', 'jab', 'hookpunch'], ['jab', 'grab'], ['kick', 'jab', 'hookpunch'], ['jab', 'jab', 'jab', 'grab']],
  },
  secutor: {
    name: 'Secutor', style: 'The chaser. Never stops coming. Get behind him.', from: 11, hp: 118, poise: 78, speed: 4, keep: 2.4, rest: 0.75, guard: true,
    weak: BACK, combos: [['shieldrush', 'slashR'], ['slashR', 'slashL', 'thrust'], ['bash', 'overhead'], ['shieldrush', 'bash', 'overhead']],
  },
  brute: {
    name: 'Taurus', style: 'A bull-masked giant. Roll through the shock wave.', from: 12, hp: 175, poise: 110, speed: 2.2, keep: 3, rest: 1.4, size: 1.28, radius: 0.55,
    weak: { label: 'cracked knee', r: 0.16, u: 0.5, f: 0.12, size: 0.17 }, combos: [['hammer'], ['quake'], ['hammersweep', 'hammer'], ['hammersweep', 'quake']],
  },
  // One waits on every fifth floor.
  warden: {
    name: 'The Warden', style: 'Keeper of the lower gates. A hammer that shakes the sand.', boss: true, hp: 250, poise: 120, speed: 2.5, keep: 3, rest: 1.3, size: 1.22, radius: 0.5,
    weak: HEAD('cracked helmet'), combos: [['hammersweep'], ['hammer'], ['quake'], ['slashR', 'slashL', 'hammer']], angry: [['hammersweep', 'hammersweep', 'quake'], ['quake', 'hammer'], ['leap', 'quake']],
  },
  scorpion: {
    name: 'The Scorpion', style: 'Net, trident and venom, always just out of reach.', boss: true, venom: true, hp: 270, poise: 105, speed: 3.6, keep: 4.4, rest: 1.05, size: 1.08,
    weak: { label: 'scarred ribs', r: -0.2, u: 1.22, f: 0.05, size: 0.16 }, combos: [['net', 'longthrust', 'sweep'], ['longthrust', 'longthrust'], ['sweep', 'longthrust'], ['javelin']], angry: [['net', 'leap', 'sweep'], ['longthrust', 'longthrust', 'sweep', 'longthrust'], ['javelin', 'javelin', 'leap']],
  },
  tempest: {
    name: 'The Tempest', style: 'Two blades, one storm. The longest dance in the tower.', boss: true, hp: 300, poise: 130, speed: 3.9, keep: 2.8, rest: 1, size: 1.08,
    weak: { label: 'belly', r: 0, u: 1.05, f: 0.14, size: 0.15 }, combos: [['cutR', 'cutL', 'cutR', 'cutL', 'cross'], ['leap', 'cutL', 'cutR'], ['cutL', 'cutR', 'cross']], angry: [['cutR', 'cutL', 'cutR', 'cutL', 'cutR', 'cutL', 'cross'], ['leap', 'cross', 'leap'], ['cutR', 'cutL', 'grab']],
  },
  champion: {
    name: "The King's Champion", style: 'He knows every school, and guards a new weak spot in each phase.', boss: true, guard: true, hp: 350, poise: 145, speed: 3.6, keep: 3, rest: 0.95, size: 1.14, radius: 0.45,
    weak: HEAD('visor'), shifting: [HEAD('visor'), BACK, { label: 'left knee', r: -0.15, u: 0.48, f: 0.12, size: 0.17 }],
    combos: [['slashR', 'slashL', 'thrust'], ['shieldrush', 'hammersweep'], ['longthrust', 'bash', 'overhead'], ['javelin']], angry: [['cutR', 'cutL', 'cutR', 'grab'], ['shieldrush', 'quake'], ['leap', 'hook', 'cross'], ['javelin', 'leap', 'quake']],
  },
};
export const BOSSES = ['warden', 'scorpion', 'tempest', 'champion'];

export const TRAITS = {
  swift: { name: 'the Swift', text: 'Attacks faster', from: 4 },
  stone: { name: 'the Stone', text: 'Hard to stagger', from: 4 },
  cruel: { name: 'the Cruel', text: 'Hits much harder', from: 6 },
  liar: { name: 'the Liar', text: 'Delays blows to trick your parry', from: 5 },
  viper: { name: 'the Viper', text: 'Poisoned blade', from: 7 },
  burning: { name: 'the Burning', text: 'Blows set you on fire', from: 9 },
  leech: { name: 'the Leech', text: 'Heals when a blow lands', from: 8 },
  tireless: { name: 'the Tireless', text: 'Longer combos and short pauses', from: 6 },
};
export const NAMES = [
  'Cassius', 'Drusus', 'Varro', 'Titus', 'Felix', 'Priscus', 'Verus', 'Flamma', 'Spiculus', 'Tetraites', 'Hermes', 'Carpophorus',
  'Batiatus', 'Crixus', 'Oenomaus', 'Gannicus', 'Marcus', 'Severus', 'Rufus', 'Quintus', 'Nerva', 'Otho', 'Lucan', 'Corvus',
];
export const BEAST_NAMES = ['Nero', 'Umbra', 'Sekhmet', 'Aurum', 'Fames', 'Ignis', 'Ravager', 'Old Scar'];

// ---------- games of the king, and the gambler ----------

/** A fight with a twist. It pays double gold, and the gambler is always there. */
export const EVENTS = {
  coins: { name: 'Rain of coins', text: 'The crowd throws gold for every parry and every blow to a weak spot.', from: 3 },
  blood: { name: 'Blood games', text: 'Every blow hits 50% harder, yours and his.', from: 4 },
  mars: { name: 'Festival of Mars', text: 'He attacks almost without a pause, but has less health.', from: 4 },
  decree: { name: "The king's decree", text: 'No skills today, only steel.', from: 6 },
};

/** What you can bet on: always yourself. `pays` is what you get on top of
 * each coin you stake. `n` and `pays` are for a normal fight and for a boss. Set so that an average player about breaks
 * even. An `easy` one only asks you to do without something: it pays little and is never offered for blood. */
export const BETS = {
  untouched: { name: 'Not a scratch', text: () => 'Win without losing any health to a blow', pays: [1, 4] },
  swift: { name: 'Quick work', text: (n) => `Win within ${n} seconds`, n: [9, 20], pays: [1, 1.5] },
  parries: { name: 'Steel on steel', text: (n) => `Parry ${n} blows`, n: [2, 4], pays: [1.5, 1.5] },
  execution: { name: 'A clean end', text: () => 'End the fight with an execution', pays: [0.5, 2] },
  bare: { name: 'No tricks', text: () => 'Win without using your skill', pays: [0.25, 0.5], easy: true },
  steady: { name: 'Stand your ground', text: () => 'Win without a single dodge', pays: [0.25, 0.5], easy: true },
  roar: { name: 'Loved by the crowd', text: () => 'Have the crowd at three quarters when he falls', pays: [2] },
};

/** What waits behind the fight if you take that stair. */
export const REWARDS = {
  boon: { name: 'Favour of the gods', text: 'Choose one of three boons' },
  merchant: { name: 'Merchant', text: 'Spend your gold on weapons, skills and care' },
  healer: { name: 'Healer', text: 'Get 45% of your health back' },
  armoury: { name: 'Armoury', text: 'A new weapon, or a sharper one' },
  trainer: { name: 'Old master', text: 'Learn a skill' },
  purse: { name: 'Heavy purse', text: 'Much more gold' },
};
