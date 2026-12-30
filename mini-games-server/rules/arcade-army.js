// The army: after the story the Everdrop is back in the fountain of Puddleton, and you help the small isles against what came out of the void.
// This file has who and what there is. How a fight goes is in arcade-army-fight.js, and how a job goes from round to round in arcade-army-run.js.
// Times are in seconds, distances in cells.

/** The arena. You place units in the first columns, and the void comes from the other side. */
export const FIELD = { wide: 16, tall: 7, mine: 6 };
/** How many units fight in each round, on both sides. From round 5 on every place is open. */
export const PLACES = [1, 3, 5, 7, 8];
export const placesIn = (round) => PLACES[Math.min(round, PLACES.length) - 1];
export const BENCH = 7;
/** What one, two and three stars are worth. Three of a kind become one with a star more. */
export const STARS = [1, 1.8, 3.1];
export const MOST_LEVEL = 5;
/** What a level at home adds to hearts and splash. */
export const GROWS = 0.08;

export const ROLES = {
  tank: { name: 'Tanker', about: 'Everyone takes less damage', steps: [2, 4, 6, 8], worth: [6, 13, 22, 34] },
  damage: { name: 'Damage dealer', about: 'Everyone deals more damage', steps: [2, 4, 6, 8], worth: [10, 22, 38, 60] },
  support: { name: 'Supporter', about: 'Specials come sooner', steps: [2, 4, 6, 8], worth: [12, 26, 44, 70] },
};
export const CREWS = {
  brigade: { name: 'Fire Brigade', color: '#ff6a4d', about: 'Specials soak: whoever is hit takes more damage for 3 seconds', steps: [2, 4], worth: [15, 32] },
  harbor: { name: 'Harbor Crew', color: '#3f8fe0', about: 'Everyone starts with a shield worth part of their health', steps: [2, 4], worth: [14, 30] },
  frost: { name: 'Frost Club', color: '#8fdcff', about: 'Every hit slows the enemy for a moment', steps: [2, 4], worth: [16, 34] },
  storm: { name: 'Storm Watch', color: '#a78bff', about: 'Every fourth hit sends a spark to somebody near', steps: [2, 4], worth: [90, 200] },
  garden: { name: 'Garden Club', color: '#6fd06f', about: 'Everyone gets a little health back every second', steps: [2, 4], worth: [1.2, 2.6] },
  workshop: { name: 'Workshop', color: '#ffb52e', about: 'Specials are partly ready when the fight starts', steps: [2, 4], worth: [40, 80] },
};

/**
 * Your units. `cost`: buckets in a job, hp and hit: at one star, every: seconds between two hits, reach: how far they hit, speed: cells in a second, armor: 100 halves the damage,
 * `does`: the special, see VERBS in arcade-army-fight.js. `wait` is the time between two of them, and `first` when the first one comes.
 */
export const UNITS = {
  hoser: { name: 'Hoser', role: 'damage', crew: 'brigade', cost: 1, hp: 430, hit: 34, every: 0.9, reach: 3, speed: 1.5, armor: 5, about: 'Sprays a cone of water for 2 seconds, every 6 seconds', does: [{ do: 'cone', wait: 6, first: 2, long: 2, reach: 3.4, wide: 0.86, dps: 115 }] },
  hydrant: { name: 'Hydrant', role: 'tank', crew: 'brigade', cost: 1, hp: 860, hit: 34, every: 1.1, reach: 1.1, speed: 1.2, armor: 35, about: 'Bursts open: everyone near has to fight it, and gets wet', does: [{ do: 'taunt', wait: 7, first: 1.5, long: 2.5, reach: 2.6, dmg: 60, armor: 40 }] },
  medic: { name: 'Towel Medic', role: 'support', crew: 'brigade', cost: 1, hp: 420, hit: 20, every: 1, reach: 3.5, speed: 1.4, armor: 5, about: 'Throws a warm towel to the friend who needs it most, every 4 seconds', does: [{ do: 'heal', wait: 4, first: 3, n: 1, heal: 190 }] },
  boiler: { name: 'Boiler', role: 'tank', crew: 'brigade', cost: 3, hp: 1150, hit: 46, every: 1.2, reach: 1.1, speed: 1.1, armor: 40, about: 'Lets off steam for 4 seconds: it scalds and slows everyone around', does: [{ do: 'aura', wait: 8, first: 2, long: 4, reach: 2.2, dps: 85, slow: 0.35, look: 'steam' }] },
  anchor: { name: 'Anchor', role: 'tank', crew: 'harbor', cost: 2, hp: 960, hit: 44, every: 1.3, reach: 1.3, speed: 1.2, armor: 35, about: 'Swings the anchor around and stuns everyone it hits', does: [{ do: 'nova', wait: 7, first: 2.5, reach: 2, dmg: 120, stun: 1.2, look: 'slam' }] },
  harpoon: { name: 'Harpooner', role: 'damage', crew: 'harbor', cost: 2, hp: 470, hit: 56, every: 1.1, reach: 4.5, speed: 1.3, armor: 5, about: 'Pulls the farthest enemy over to your side', does: [{ do: 'pull', wait: 7, first: 1.5, far: 11, dmg: 190, stun: 1.2 }] },
  bosun: { name: 'Bosun', role: 'support', crew: 'harbor', cost: 2, hp: 600, hit: 34, every: 1, reach: 3.5, speed: 1.4, armor: 10, about: 'Blows the whistle: friends near hit much faster for 4 seconds', does: [{ do: 'rally', wait: 8, first: 2, long: 4, reach: 3.5, haste: 0.75 }] },
  crab: { name: 'Crab Captain', role: 'tank', crew: 'harbor', cost: 3, hp: 1180, hit: 68, every: 1.1, reach: 1.2, speed: 1.4, armor: 45, about: 'Grabs somebody with both claws and does not let go for 3 seconds', does: [{ do: 'hold', wait: 7, first: 1.5, long: 3, reach: 1.7, dps: 130 }] },
  snowman: { name: 'Snowman', role: 'tank', crew: 'frost', cost: 1, hp: 820, hit: 34, every: 1.2, reach: 1.1, speed: 1.1, armor: 25, about: 'Turns to ice for 2 seconds. Nothing hurts it then, and it heals', does: [{ do: 'shell', wait: 9, first: 4, long: 2, below: 0.75, heal: 0.24, safe: true, look: 'ice', then: { reach: 2, dmg: 70, slow: 0.4 } }] },
  icicle: { name: 'Icicle', role: 'damage', crew: 'frost', cost: 2, hp: 400, hit: 56, every: 1.1, reach: 5.5, speed: 1.2, armor: 0, about: 'Fires an icicle through everyone in a line', does: [{ do: 'pierce', wait: 6, first: 3, reach: 11, wide: 0.55, dmg: 205, slow: 0.35 }] },
  cocoa: { name: 'Cocoa', role: 'support', crew: 'frost', cost: 1, hp: 450, hit: 20, every: 1, reach: 3, speed: 1.4, armor: 5, about: 'Serves hot chocolate: friends around get health back for 4 seconds', does: [{ do: 'zone', wait: 8, first: 3.5, at: 'friends', r: 2.2, long: 4, heal: 34, look: 'cocoa' }] },
  skater: { name: 'Skater', role: 'damage', crew: 'frost', cost: 3, hp: 680, hit: 72, every: 0.7, reach: 1.2, speed: 2.4, armor: 15, about: 'Slides right through them to whoever stands farthest back', does: [{ do: 'leap', wait: 6, first: 0.8, at: 'back', dmg: 250, wide: 0.8, slow: 0.4 }] },
  thunder: { name: 'Thunderhead', role: 'damage', crew: 'storm', cost: 3, hp: 540, hit: 56, every: 1, reach: 4.5, speed: 1.3, armor: 5, about: 'Lightning jumps from one to the next, up to 6 of them', does: [{ do: 'chain', wait: 6, first: 2.5, n: 6, reach: 3, dmg: 135, stun: 0.4 }] },
  cloudlet: { name: 'Cloudlet', role: 'support', crew: 'storm', cost: 2, hp: 430, hit: 28, every: 1, reach: 4, speed: 1.5, armor: 0, fly: true, about: 'Rains where it is worst: friends heal, and enemies get soaked', does: [{ do: 'zone', wait: 7, first: 3, at: 'hurt', r: 1.9, long: 5, heal: 40, soak: 0.25, look: 'rain' }] },
  gust: { name: 'Gust', role: 'support', crew: 'storm', cost: 1, hp: 480, hit: 32, every: 1, reach: 3.5, speed: 1.5, armor: 5, about: 'Blows everyone in front away, and what they have shot too', does: [{ do: 'gust', wait: 7, first: 3, reach: 3.6, wide: 0.5, push: 2.4, dmg: 75, stun: 0.9 }] },
  rainmaker: { name: 'Rainmaker', role: 'damage', crew: 'storm', cost: 2, hp: 420, hit: 42, every: 1.1, reach: 5, speed: 1.2, armor: 0, about: 'Lets 7 water bombs fall out of the sky', does: [{ do: 'barrage', wait: 7, first: 3, n: 7, r: 1.1, dmg: 68, delay: 0.8 }] },
  gardener: { name: 'Gardener', role: 'support', crew: 'garden', cost: 2, hp: 620, hit: 32, every: 1, reach: 3, speed: 1.4, armor: 10, about: 'Plants a flower. Friends near it get health back while it stands', does: [{ do: 'summon', wait: 8, first: 1.5, kind: 'flower', n: 1, most: 2 }] },
  frog: { name: 'Big Frog', role: 'tank', crew: 'garden', cost: 2, hp: 980, hit: 42, every: 1.2, reach: 1.3, speed: 1.4, armor: 25, about: 'Swallows somebody, and spits them out at the others', does: [{ do: 'swallow', wait: 8, first: 2, long: 2, reach: 2.4, dps: 60, dmg: 150, r: 1.6 }] },
  turtle: { name: 'Old Turtle', role: 'tank', crew: 'garden', cost: 1, hp: 920, hit: 30, every: 1.3, reach: 1.1, speed: 0.9, armor: 40, about: 'Hides in its shell for 3 seconds, and half of every hit goes back', does: [{ do: 'shell', wait: 8, first: 2, long: 3, below: 1, armor: 80, back: 0.5, look: 'shell' }] },
  sprinkler: { name: 'Sprinkler', role: 'damage', crew: 'garden', cost: 1, hp: 480, hit: 40, every: 0.9, reach: 3.5, speed: 1.2, armor: 5, about: 'Turns around and splashes in every direction for 2 seconds', does: [{ do: 'spin', wait: 6, first: 2, long: 2, reach: 3.2, dmg: 88 }] },
  bubbler: { name: 'Bubbler', role: 'support', crew: 'workshop', cost: 3, hp: 580, hit: 34, every: 1, reach: 4, speed: 1.4, armor: 10, about: 'Puts the 3 weakest friends into bubbles that take a lot', does: [{ do: 'shield', wait: 7, first: 1.5, n: 3, amount: 260, long: 6 }] },
  tinker: { name: 'Tinker', role: 'support', crew: 'workshop', cost: 3, hp: 660, hit: 34, every: 1, reach: 3.5, speed: 1.3, armor: 10, about: 'Builds rubber ducks that shoot, 3 at most', does: [{ do: 'summon', wait: 5, first: 1, kind: 'duck', n: 1, most: 3 }] },
  tub: { name: 'Tub Tank', role: 'tank', crew: 'workshop', cost: 2, hp: 930, hit: 46, every: 1.2, reach: 1.2, speed: 1.6, armor: 30, about: 'Rolls through the crowd and knocks everyone aside', does: [{ do: 'leap', wait: 7, first: 0.6, at: 'crowd', dmg: 110, wide: 1.1, push: 1.4, stun: 0.9 }] },
  bombardier: { name: 'Bombardier', role: 'damage', crew: 'workshop', cost: 1, hp: 380, hit: 36, every: 1.4, reach: 6, speed: 1.1, armor: 0, about: 'Drops one very big bomb where most of them stand', does: [{ do: 'bomb', wait: 7, first: 2.5, r: 1.8, dmg: 145, delay: 1 }] },
  whip: { name: 'Whipcracker', since: 3, role: 'damage', crew: 'brigade', cost: 2, hp: 600, hit: 54, every: 0.9, reach: 1.6, speed: 1.8, armor: 12, about: 'Cracks the hose: it hits everyone in front and pulls them closer', does: [{ do: 'gust', wait: 6, first: 1.2, reach: 3, wide: 0.4, push: -1.4, dmg: 150, stun: 0.5, look: 'whip' }] },
  gull: { name: 'Gull', since: 3, role: 'damage', crew: 'harbor', cost: 1, hp: 560, hit: 46, every: 0.9, reach: 4, speed: 2, armor: 0, fly: true, about: 'Dives at whoever has the least health left', does: [{ do: 'leap', wait: 5, first: 2.5, at: 'weak', dmg: 190, wide: 0.6 }] },
  walrus: { name: 'Walrus', since: 3, role: 'tank', crew: 'frost', cost: 3, hp: 1170, hit: 54, every: 1.3, reach: 1.3, speed: 1.1, armor: 40, about: 'Bellows: everyone near is slow and cannot use a special for 3 seconds', does: [{ do: 'hush', wait: 7, first: 1.8, reach: 3, long: 3, dmg: 70, slow: 0.35 }] },
  twister: { name: 'Twister', since: 3, role: 'tank', crew: 'storm', cost: 2, hp: 940, hit: 42, every: 1.2, reach: 1.2, speed: 1.3, armor: 28, about: 'Spins up a whirlwind that sweeps them together and ends with a bang', does: [{ do: 'hole', wait: 8, first: 2, r: 2.6, long: 2, dps: 26, dmg: 95 }] },
  bees: { name: 'Beekeeper', since: 3, role: 'support', crew: 'garden', cost: 3, hp: 600, hit: 34, every: 1, reach: 3.5, speed: 1.3, armor: 10, about: 'Sends out bees that sting, 4 at most', does: [{ do: 'summon', wait: 6, first: 1, kind: 'bee', n: 2, most: 4 }] },
};
/** With whom everybody starts. */
export const FIRST = ['hoser', 'hydrant', 'medic', 'snowman', 'gust', 'turtle', 'sprinkler', 'bombardier'];
/** So many kinds come along at least. */
export const LEAST = 8;

/** Who is only there because somebody brought them. They do not count when it is decided who has won. */
export const HELPERS = {
  flower: { name: 'Flower', hp: 260, hit: 0, every: 1, reach: 0, speed: 0, armor: 0, still: true, does: [{ do: 'aura', wait: 1, first: 0.2, long: 1, reach: 2.2, heal: 34, look: 'petals' }] },
  duck: { name: 'Rubber duck', hp: 240, hit: 34, every: 0.8, reach: 4.5, speed: 0, armor: 0, still: true, does: [] },
  bee: { name: 'Bee', hp: 150, hit: 24, every: 0.7, reach: 1.1, speed: 2.6, armor: 0, size: 0.6, fly: true, does: [] },
};

/** What came out of the void. `tier`: how early it comes. */
export const VOID = {
  mote: { name: 'Mote', tier: 1, hp: 330, hit: 26, every: 0.8, reach: 1, speed: 2, armor: 0, size: 0.72, about: 'Small and quick, and never alone', does: [] },
  gnawer: { name: 'Gnawer', tier: 1, hp: 520, hit: 44, every: 0.8, reach: 1.1, speed: 1.9, armor: 10, about: 'Bites faster and faster', does: [{ do: 'rally', wait: 6, first: 2, long: 3, reach: 0, haste: 0.7 }] },
  spitter: { name: 'Spitter', tier: 1, hp: 420, hit: 40, every: 1.1, reach: 4.5, speed: 1.2, armor: 0, about: 'Leaves a dark puddle under your units', does: [{ do: 'zone', wait: 7, first: 2.5, at: 'crowd', r: 1.4, long: 4, dps: 48, look: 'void' }] },
  hulk: { name: 'Hulk', tier: 1, hp: 980, hit: 46, every: 1.4, reach: 1.3, speed: 0.95, armor: 35, size: 1.35, about: 'Slams the ground and stuns everyone near', does: [{ do: 'nova', wait: 7, first: 3, reach: 1.9, dmg: 90, stun: 0.9, look: 'slam' }] },
  burster: { name: 'Burster', tier: 1, hp: 380, hit: 24, every: 1, reach: 1, speed: 2.3, armor: 0, size: 0.9, about: 'Blows up when it falls', does: [], last: { do: 'burst', r: 1.7, dmg: 150 } },
  wisp: { name: 'Wisp', tier: 2, hp: 430, hit: 56, every: 0.9, reach: 1.2, speed: 1.9, armor: 0, fly: true, size: 0.85, about: 'Vanishes, and comes back behind you', does: [{ do: 'blink', wait: 7, first: 1, dmg: 110 }] },
  weeper: { name: 'Weeper', tier: 2, hp: 500, hit: 24, every: 1.1, reach: 3.5, speed: 1.2, armor: 5, about: 'Its tears give the others health back', does: [{ do: 'heal', wait: 4, first: 3, n: 2, heal: 130 }] },
  splitter: { name: 'Splitter', tier: 2, hp: 680, hit: 38, every: 1, reach: 1.1, speed: 1.4, armor: 10, size: 1.1, about: 'Falls apart into three Motes', does: [], last: { do: 'split', kind: 'mote', n: 3 } },
  leech: { name: 'Leech', tier: 2, hp: 640, hit: 34, every: 1, reach: 2.5, speed: 1.4, armor: 10, about: 'Drinks health from the one it holds on to', does: [{ do: 'drain', wait: 6, first: 2, long: 3, reach: 3.6, dps: 75 }] },
  angler: { name: 'Angler', tier: 2, hp: 660, hit: 44, every: 1.1, reach: 1.3, speed: 1.2, armor: 20, about: 'Lures the one farthest back over to itself', does: [{ do: 'pull', wait: 8, first: 2, far: 13, dmg: 90, stun: 1 }] },
  shade: { name: 'Shade', tier: 2, hp: 460, hit: 76, every: 0.9, reach: 1.1, speed: 1.8, armor: 0, about: 'Nobody can aim at it for the first 4 seconds', veiled: 4, does: [] },
  howler: { name: 'Howler', tier: 3, hp: 620, hit: 36, every: 1.1, reach: 3, speed: 1.3, armor: 10, about: 'Its howl keeps your specials away for 3 seconds', does: [{ do: 'hush', wait: 8, first: 2.5, reach: 4, long: 3, dmg: 40 }] },
  obelisk: { name: 'Obelisk', tier: 3, hp: 900, hit: 0, every: 1, reach: 0, speed: 0, armor: 40, still: true, size: 1.25, about: 'Does not move. Its ray goes through your whole row', does: [{ do: 'ray', wait: 4.5, first: 2, wide: 0.7, dmg: 170, delay: 1.1 }] },
  warden: { name: 'Warden', tier: 3, hp: 820, hit: 34, every: 1.2, reach: 1.3, speed: 1.1, armor: 35, size: 1.15, about: 'Gives the others shields', does: [{ do: 'shield', wait: 7, first: 1.5, n: 3, amount: 190, long: 6 }] },
  brood: { name: 'Brood', tier: 3, hp: 860, hit: 20, every: 1.3, reach: 1.2, speed: 0.7, armor: 15, size: 1.3, about: 'Brings up more Motes until it falls', does: [{ do: 'summon', wait: 5, first: 1.5, kind: 'mote', n: 1, most: 4 }] },
  echo: { name: 'Echo', tier: 3, hp: 560, hit: 54, every: 0.9, reach: 3.5, speed: 1.4, armor: 5, about: 'Makes a copy of itself when it is hurt', does: [{ do: 'copy', wait: 1, first: 0, below: 0.6, part: 0.6 }] },
};

/** The big ones. `hp` and `hit` are for the first round a boss can come in, and grow with the round like those of all others. */
export const BOSSES = {
  maw: { name: 'The Maw', hp: 5950, hit: 80, every: 1.3, reach: 1.7, speed: 1, armor: 25, size: 2.1, about: 'Eats whoever is weak, and grows from it', does: [{ do: 'sweep', wait: 13, first: 6, id: 'maw' }, { do: 'devour', wait: 7, first: 4, reach: 3, below: 0.35, dmg: 150, heal: 0.08 }, { do: 'nova', wait: 6, first: 2.5, reach: 2.6, dmg: 110, push: 1.4, look: 'slam' }] },
  marshal: { name: 'The Rust Marshal', hp: 5600, hit: 70, every: 1.1, reach: 1.7, speed: 1.4, armor: 40, size: 1.9, about: 'Charges through your lines and drives its army on', does: [{ do: 'sweep', wait: 13, first: 6, id: 'charge' }, { do: 'leap', wait: 8, first: 1.5, at: 'back', dmg: 130, wide: 1.2, push: 1.2, stun: 0.7 }, { do: 'rally', wait: 9, first: 4, long: 4, reach: 9, haste: 0.4 }] },
  choir: { name: 'The Choir', hp: 5200, hit: 46, every: 0.8, reach: 5, speed: 0.8, armor: 15, size: 2, about: 'Three voices: one heals, one calls Wisps, one makes yours silent', does: [{ do: 'sweep', wait: 13, first: 6, id: 'chord' }, { do: 'heal', wait: 6, first: 4, n: 4, heal: 110 }, { do: 'summon', wait: 8, first: 2, kind: 'wisp', n: 1, most: 3 }, { do: 'hush', wait: 10, first: 6, reach: 7, long: 2.5, dmg: 30 }] },
  undertow: { name: 'Old Undertow', hp: 6100, hit: 60, every: 1.2, reach: 2.2, speed: 0.9, armor: 25, size: 2.1, about: 'Opens a hole that pulls all of yours together', does: [{ do: 'sweep', wait: 13, first: 6, id: 'wave' }, { do: 'hole', wait: 9, first: 3, at: 'crowd', r: 4, long: 2.5, dps: 26, dmg: 120 }, { do: 'gust', wait: 8, first: 6.5, reach: 6, wide: 0.4, push: 3, dmg: 60, stun: 0.6 }] },
  winter: { name: 'The Long Winter', hp: 3500, hit: 46, every: 1.1, reach: 4, speed: 0.9, armor: 25, size: 2, about: 'Freezes the ground, and whoever stands on it too long', does: [{ do: 'sweep', wait: 13, first: 6, id: 'blizzard' }, { do: 'zone', wait: 6, first: 2, at: 'crowd', r: 2.4, long: 5, dps: 24, slow: 0.4, look: 'frost' }, { do: 'barrage', wait: 7, first: 4, n: 6, r: 1, dmg: 75, delay: 0.9, stun: 0.4 }] },
  weaver: { name: 'The Weaver', hp: 5400, hit: 52, every: 1, reach: 4.5, speed: 1, armor: 20, size: 2, about: 'Pulls you into its web, one after the other, and breeds', does: [{ do: 'sweep', wait: 13, first: 6, id: 'web' }, { do: 'pull', wait: 5, first: 2, far: 16, dmg: 80, stun: 1.6 }, { do: 'summon', wait: 7, first: 3, kind: 'mote', n: 2, most: 6 }] },
  eclipse: { name: 'The Eclipse', hp: 5400, hit: 54, every: 1.2, reach: 6, speed: 0.6, armor: 25, size: 2.1, fly: true, about: 'Burns whole rows with black light', does: [{ do: 'sweep', wait: 13, first: 6, id: 'black' }, { do: 'ray', wait: 5, first: 2, wide: 0.75, n: 2, dmg: 145, delay: 1.2 }, { do: 'hush', wait: 11, first: 5, reach: 16, long: 2, dmg: 0 }] },
  unmaker: { name: 'The Unmaker', hp: 6850, hit: 76, every: 1, reach: 5, speed: 0.9, armor: 30, size: 2.4, about: 'Everything the void can do, one after the other', does: [{ do: 'sweep', wait: 13, first: 5, id: 'end' }, { do: 'hole', wait: 13, first: 3, at: 'crowd', r: 4.5, long: 2.5, dps: 26, dmg: 120 }, { do: 'ray', wait: 7, first: 6, wide: 0.75, n: 3, dmg: 150, delay: 1.2 }, { do: 'devour', wait: 9, first: 8, reach: 5, below: 0.3, dmg: 110, heal: 0.05 }, { do: 'summon', wait: 9, first: 5, kind: 'shade', n: 1, most: 3 }] },
  clockmaker: { name: 'The Clockmaker', hp: 5500, hit: 62, every: 1.2, reach: 1.9, speed: 0.9, armor: 35, size: 2.1, about: 'Stops time for whoever stands close, and lets its gears rain down', does: [{ do: 'sweep', wait: 13, first: 6, id: 'strike' }, { do: 'nova', wait: 8, first: 3, reach: 3.2, dmg: 80, stun: 1.3, look: 'hush' }, { do: 'barrage', wait: 7, first: 4.5, n: 6, r: 1, dmg: 80, delay: 0.9 }] },
  leviathan: { name: 'The Leviathan', hp: 6900, hit: 74, every: 1.3, reach: 2.3, speed: 0.8, armor: 25, size: 2.3, about: 'Swallows whoever is closest, and spits them at the others', does: [{ do: 'sweep', wait: 13, first: 6, id: 'yawn' }, { do: 'swallow', wait: 8, first: 3, long: 2, reach: 3, dps: 60, dmg: 130, r: 1.8 }, { do: 'gust', wait: 9, first: 5.5, reach: 6, wide: 0.4, push: 3, dmg: 60, stun: 0.6 }] },
};
/**
 * What the big ones do to the whole field at once. You are warned for WARN seconds, and somewhere it is safe: there you send your units, see `order` in arcade-army-fight.js.
 * `part`: how much of their health it takes from everyone else. `safe`: 'rows' two of them, 'half' the upper or the lower side, 'lee' behind the rocks, 'spots' two circles,
 * 'near' close to the boss, 'far' away from it. With `one` it is another one of these each time.
 */
export const WARN = 3;
export const SWEEPS = {
  maw: { name: 'The Big Gulp', about: 'Get far away from it!', safe: 'far', r: 5.5, part: 0.95 },
  charge: { name: 'Charge of the Rust', about: 'Stand in the free rows!', safe: 'rows', r: 0.75, part: 0.85 },
  chord: { name: 'The Last Chord', about: 'It is only quiet close to them!', safe: 'near', r: 3, part: 0.85 },
  wave: { name: 'The Great Wave', about: 'Hide behind the rocks!', safe: 'lee', r: 1.5, part: 0.95 },
  blizzard: { name: 'Whiteout', about: 'Stand by the fires!', safe: 'spots', r: 1.6, part: 0.85 },
  web: { name: 'The Big Web', about: 'Go to the free side!', safe: 'half', r: 1.7, part: 0.85 },
  black: { name: 'Black Noon', about: 'Stand in the free rows!', safe: 'rows', r: 0.75, part: 0.9 },
  strike: { name: 'The Last Stroke', about: 'Go where the light is!', one: ['near', 'far', 'half'], r: { near: 3, far: 5.5, half: 1.7 }, part: 0.9 },
  yawn: { name: 'The Big Yawn', about: 'Climb onto the sandbanks!', safe: 'spots', r: 1.6, part: 0.9 },
  end: { name: 'The End of Everything', about: 'Go where the light is!', one: ['lee', 'near', 'rows', 'spots'], r: { lee: 1.5, near: 3, rows: 0.75, spots: 1.6 }, part: 0.95 },
};
export const BEINGS = { ...UNITS, ...HELPERS, ...VOID, ...BOSSES };

/**
 * The numbers were balanced once more. A phone and the server have to play a job with the same ones, so each job says which it began with:
 * 3 with everything here, 2 (version 1.6 to 1.9) without what says `since: 3`, and none for the first ones, which older apps still have.
 * Isles, bosses and weather need no such mark: an older app does not know the isles where they are.
 */
export const RULES = 3;
const change = (kind, what, does) => ({ ...UNITS[kind], ...what, does: UNITS[kind].does.map((d) => ({ ...d, ...does })) });
const FIRST_UNITS = {
  thunder: change('thunder', { hit: 62 }, { dmg: 210 }), harpoon: change('harpoon', { hit: 64 }, { dmg: 240 }), rainmaker: change('rainmaker', {}, { dmg: 80 }),
  tub: change('tub', { hp: 1020 }), crab: change('crab', { hp: 1250 }), sprinkler: change('sprinkler', { hp: 410, hit: 34 }, { dmg: 70 }), bosun: change('bosun', { hp: 520 }, { haste: 0.6 }),
  gardener: change('gardener', { hp: 500, hit: 24 }), tinker: change('tinker', { hp: 560 }, { wait: 6 }), skater: change('skater', { hp: 620 }, { dmg: 210 }),
};
export const beingOf = (kind, rules = RULES) => (rules < 2 && FIRST_UNITS[kind]) || BEINGS[kind];
const known = (all, rules) => Object.fromEntries(Object.entries(all).filter(([, { since = 1 }]) => since <= rules));
/** What the boons do, by the numbers of a job. */
export const boonsOf = (rules = RULES) => (rules < 2 ? { ...known(BOONS, rules), hero: { mods: { hero: 0.6 } }, helmets: { mods: { tough: 0.5 } }, hoses: { mods: { reach: 1 } }, socks: { mods: { warm: 1 } } } : known(BOONS, rules));
export const isBoss = (kind) => Object.hasOwn(BOSSES, kind);

/** What is special about a round, for both sides. The first round of a job is always calm. */
export const TWISTS = {
  calm: { name: 'Calm weather', about: 'Nothing special', icon: '☀' },
  tide: { name: 'High tide', about: 'The two upper and lower rows are under water, and everyone there is slow', icon: '≈' },
  fog: { name: 'Thick fog', about: 'Nobody hits further than 3 blocks', icon: '▒' },
  gale: { name: 'Storm wind', about: 'The wind pushes everyone back towards your side', icon: '↞' },
  thunder: { name: 'Thunder', about: 'Lightning strikes somebody every 2 seconds', icon: 'ϟ' },
  drizzle: { name: 'Warm rain', about: 'Everyone gets health back all the time', icon: '☂' },
  ice: { name: 'Black ice', about: 'Everyone moves faster, and stays stunned longer', icon: '❄' },
  dry: { name: 'Dry air', about: 'Healing and shields are only worth half', icon: '○' },
  charged: { name: 'Charged air', about: 'All specials come much sooner', icon: '✦' },
  giants: { name: 'Big day', about: 'Everyone is bigger and has much more health', icon: '▲' },
  hurry: { name: 'Double time', about: 'Everyone hits much faster', icon: '»' },
  eclipse: { name: 'Black sun', about: 'The first two of the void that fall stand up again', icon: '●' },
  geysers: { name: 'Geysers', about: 'Water shoots out of the ground, now here, now there', icon: '♨' },
  ebb: { name: 'Low tide', about: 'The sea draws back, and pulls everyone towards the middle', icon: '≋' },
  echo: { name: 'Echo', about: 'Every special comes twice', icon: '∞' },
  tock: { name: 'Stopping clock', about: 'Every 5 seconds time stands still for a moment, first on the right side, then on the left', icon: '◷' },
};

/** What you can find after a round. One of three, and it stays until the job is over. */
export const BOONS = {
  bombs: { name: 'Bigger bombs', about: 'Your units deal 14% more damage', mods: { dmg: 0.14 }, most: 3 },
  coats: { name: 'Thick coats', about: 'Your units have 16% more health', mods: { hp: 0.16 }, most: 3 },
  hands: { name: 'Quick fingers', about: 'Your units hit 14% faster', mods: { rate: 0.14 }, most: 3 },
  batteries: { name: 'Full batteries', about: 'Your specials come 16% sooner', mods: { charge: 0.16 }, most: 3 },
  hoses: { name: 'Longer hoses', about: 'Whoever hits from afar reaches one block further, and all deal 6% more damage', mods: { reach: 1, dmg: 0.06 }, most: 1 },
  socks: { name: 'Dry socks', about: 'Nothing makes your units slow any more, and they hit 8% faster', mods: { warm: 1, rate: 0.08 }, most: 1 },
  helmets: { name: 'Helmets', about: 'Your units are stunned half as long, and have 8% more health', mods: { tough: 0.5, hp: 0.08 }, most: 1 },
  wind: { name: 'Fresh start', about: 'Your first unit that falls stands up again with half its health', mods: { again: 1 }, most: 2 },
  welcome: { name: 'Warm welcome', about: 'Every fight starts with a splash on everyone of the void', mods: { splash: 90 }, most: 2 },
  ambush: { name: 'Ambush', about: 'The void stands still for the first 2 seconds', mods: { ambush: 2 }, most: 1 },
  drums: { name: 'Drums', about: 'Your units hit 40% faster in the first 8 seconds', mods: { drums: 0.4 }, most: 1 },
  snack: { name: 'Snack break', about: 'When one of the void falls, all of yours get 5% health back', mods: { snack: 0.05 }, most: 2 },
  front: { name: 'Shield wall', about: 'Tankers take 18% less damage', mods: { wall: 0.18 }, most: 1 },
  team: { name: 'Good mix', about: '3% more damage for every different kind you place', mods: { mix: 0.03 }, most: 1 },
  hero: { name: 'Hero of the day', about: 'Your unit with the most stars gets 30% more health and damage', mods: { hero: 0.3 }, most: 1 },
  piggy: { name: 'Piggy bank', about: '2 more buckets after every round', mods: { income: 2 }, most: 2 },
  bargain: { name: 'Regular customer', about: 'New cards are free once in every round', mods: { free: 1 }, most: 1 },
  heart: { name: 'Spare heart', about: 'One more try', gives: 'heart', most: 1 },
  bucketful: { name: 'Full truck', about: '6 buckets, right now', gives: 'buckets', most: 3 },
  recruit: { name: 'New friend', about: 'A unit worth 3 buckets joins you for free', gives: 'unit', most: 2 },
  wrap: { name: 'Bubble wrap', since: 3, about: 'Your units start every fight with a shield worth 12% of their health', mods: { shield: 0.12 }, most: 2 },
  suds: { name: 'Soap on the floor', since: 3, about: 'The void walks 40% slower, and your units deal 7% more damage', mods: { suds: 0.4, dmg: 0.07 }, most: 1 },
  grit: { name: 'Now more than ever', since: 3, about: 'Your units hit 50% faster while they have less than half their health', mods: { grit: 0.5 }, most: 2 },
  care: { name: 'Fluffy towels', since: 3, about: 'Everything that heals or shields your units is worth 35% more', mods: { care: 0.35 }, most: 2 },
  // Only a boss leaves these behind.
  deluge: { name: 'Deluge', about: 'Your units deal 30% more damage', mods: { dmg: 0.3 }, most: 1, grand: true },
  keel: { name: 'Iron keel', about: 'Your units have 35% more health', mods: { hp: 0.35 }, most: 1, grand: true },
  tempest: { name: 'Eye of the storm', about: 'Your specials come 35% sooner', mods: { charge: 0.35 }, most: 1, grand: true },
  slayer: { name: 'Giant killer', about: '45% more damage to bosses', mods: { slayer: 0.45 }, most: 1, grand: true },
  umbrella: { name: 'Big umbrella', about: 'What sweeps over the whole field hurts half as much', mods: { dome: 0.5 }, most: 1, grand: true },
  feet: { name: 'Quick feet', about: 'You can send your units off twice as often, and they run faster', mods: { feet: 1 }, most: 1, grand: true },
  spring: { name: 'Clock spring', since: 3, about: 'The first special of each of your units comes twice', mods: { twice: 1 }, most: 1, grand: true },
  scales: { name: 'Old scales', since: 3, about: 'Your units take 24% less damage', mods: { guard: 0.24 }, most: 1, grand: true },
};

/**
 * The isles that ask for help. `rounds`: 5 for a patrol, 10 for a raid with a boss in every fifth round, 15 for a siege with one in every third. `power`: how strong the void is there.
 * `look`: how the ground looks. `spots`: what stands or happens there. rock: nobody gets through, geyser: throws up whoever stands on it, spring: heals, mud: slow, rift: hurts, and
 * current: carries along by dx, dy cells in a second. `gift`: who joins you the first time you win.
 */
export const JOBS = [
  { id: 'cay', name: 'Lantern Cay', rounds: 5, power: 0.95, look: 'beach', about: 'Fishermen hid in the lighthouse. Something in the sand keeps the boats ashore', foes: ['mote', 'gnawer', 'spitter', 'hulk'], twists: ['drizzle', 'tide', 'hurry'], gift: 'cocoa', spots: [{ k: 'rock', x: 7.5, y: 1, r: 0.55 }, { k: 'rock', x: 7.5, y: 5, r: 0.55 }, { k: 'spring', x: 7.5, y: 3, r: 1.1 }] },
  { id: 'mango', name: 'Mango Ridge', rounds: 5, power: 1.12, look: 'jungle', about: 'The harvest is ripe, and nobody dares to go into the trees', foes: ['mote', 'gnawer', 'burster', 'spitter', 'splitter'], twists: ['fog', 'drizzle', 'geysers', 'charged'], gift: 'bosun', spots: [{ k: 'rock', x: 7, y: 2, r: 0.55 }, { k: 'rock', x: 8, y: 4, r: 0.55 }, { k: 'rock', x: 7, y: 6, r: 0.55 }, { k: 'mud', x: 10, y: 1, r: 1.3 }, { k: 'mud', x: 5, y: 5, r: 1.3 }] },
  { id: 'saltpan', name: 'Saltpan Atoll', rounds: 5, power: 1.16, look: 'corn', about: 'They took the pumps. Without them the wells give nothing but salt', foes: ['gnawer', 'hulk', 'leech', 'weeper', 'burster'], twists: ['dry', 'gale', 'giants', 'thunder'], gift: 'icicle', spots: [{ k: 'geyser', x: 7.5, y: 1.5, r: 1.1 }, { k: 'geyser', x: 7.5, y: 4.5, r: 1.1 }, { k: 'rock', x: 6.5, y: 3, r: 0.55 }, { k: 'rock', x: 8.5, y: 3, r: 0.55 }] },
  { id: 'frostfin', name: 'Frostfin', rounds: 5, power: 1.12, look: 'frost', about: 'The school is snowed in, and the snow has eyes', foes: ['hulk', 'wisp', 'weeper', 'shade', 'spitter', 'angler'], twists: ['ice', 'fog', 'eclipse', 'tide'], gift: 'cloudlet', spots: [{ k: 'rock', x: 7.5, y: 3, r: 0.6 }, { k: 'rock', x: 6, y: 0, r: 0.55 }, { k: 'rock', x: 9, y: 6, r: 0.55 }, { k: 'spring', x: 9, y: 1, r: 1 }, { k: 'spring', x: 6, y: 5, r: 1 }] },
  { id: 'kettle', name: 'Kettle Key', rounds: 5, power: 1.22, look: 'volcano', about: 'The mountain is awake, and so is what lives below it', foes: ['burster', 'splitter', 'leech', 'howler', 'obelisk', 'warden', 'angler'], twists: ['geysers', 'charged', 'eclipse', 'giants', 'dry'], gift: 'frog', spots: [{ k: 'geyser', x: 6, y: 3, r: 1.2 }, { k: 'geyser', x: 9, y: 3, r: 1.2 }, { k: 'rift', x: 7.5, y: 0.5, r: 1.2 }, { k: 'rift', x: 7.5, y: 5.5, r: 1.2 }] },
  { id: 'stormwell', name: 'Stormwell', rounds: 10, power: 1.04, look: 'storm', bosses: ['maw', 'marshal'], after: 'saltpan', about: 'Two generals of the void share one harbor. Take it back from both', foes: ['mote', 'gnawer', 'hulk', 'wisp', 'weeper', 'burster', 'shade', 'splitter', 'warden'], twists: ['thunder', 'gale', 'charged', 'tide', 'hurry', 'fog'], gift: 'thunder', spots: [{ k: 'rock', x: 6.5, y: 1.5, r: 0.55 }, { k: 'rock', x: 8.5, y: 4.5, r: 0.55 }, { k: 'current', x: 7.5, y: 3, r: 1.4, dx: -0.5, dy: 0 }] },
  { id: 'canopy', name: 'Canopy Sound', rounds: 10, power: 1.02, look: 'forest', bosses: ['weaver', 'undertow'], after: 'kettle', about: 'The whole forest hums at night. It used to be the birds', foes: ['spitter', 'splitter', 'angler', 'leech', 'brood', 'howler', 'shade', 'echo', 'hulk'], twists: ['drizzle', 'fog', 'geysers', 'eclipse', 'dry', 'giants'], gift: 'crab', spots: [{ k: 'rock', x: 6, y: 2, r: 0.55 }, { k: 'rock', x: 9, y: 2, r: 0.55 }, { k: 'rock', x: 6, y: 4, r: 0.55 }, { k: 'rock', x: 9, y: 4, r: 0.55 }, { k: 'mud', x: 7.5, y: 3, r: 1.2 }] },
  { id: 'crown', name: 'The Sunken Crown', rounds: 15, power: 0.92, look: 'palace', bosses: ['maw', 'choir', 'marshal', 'winter', 'eclipse'], after: 'stormwell', about: 'Five of them sit around the table of a drowned king', foes: ['mote', 'gnawer', 'hulk', 'spitter', 'wisp', 'weeper', 'warden', 'howler', 'obelisk', 'shade', 'echo'], twists: ['tide', 'giants', 'charged', 'ice', 'thunder', 'hurry', 'eclipse'], gift: 'bubbler', spots: [{ k: 'rock', x: 7.5, y: 1, r: 0.6 }, { k: 'rock', x: 7.5, y: 5, r: 0.6 }, { k: 'current', x: 5.5, y: 3, r: 1.2, dx: 0, dy: 0.6 }, { k: 'current', x: 9.5, y: 3, r: 1.2, dx: 0, dy: -0.6 }] },
  { id: 'voidfall', name: 'Voidfall', rounds: 15, power: 0.96, look: 'hollow', bosses: ['weaver', 'undertow', 'eclipse', 'winter', 'unmaker'], after: 'crown', about: 'The isle that is not on any map. Here the void came through', foes: ['burster', 'splitter', 'leech', 'angler', 'shade', 'howler', 'obelisk', 'warden', 'brood', 'echo', 'wisp', 'hulk'], twists: ['eclipse', 'dry', 'gale', 'geysers', 'fog', 'thunder', 'giants', 'charged'], gift: 'tinker', spots: [{ k: 'rift', x: 7.5, y: 3, r: 1.5 }, { k: 'rock', x: 6, y: 0.5, r: 0.55 }, { k: 'rock', x: 9, y: 5.5, r: 0.55 }, { k: 'spring', x: 6, y: 5.5, r: 1 }, { k: 'spring', x: 9, y: 0.5, r: 1 }] },
  { id: 'cog', name: 'Cogwheel Key', rounds: 5, power: 1.37, look: 'clockwork', after: 'kettle', about: 'The clock under the sea has stopped, and its gears washed ashore. Some of them still turn', foes: ['gnawer', 'splitter', 'warden', 'leech', 'echo', 'hulk', 'obelisk'], twists: ['tock', 'echo', 'hurry', 'charged', 'ebb'], gift: 'twister', spots: [{ k: 'rock', x: 7.5, y: 3, r: 0.6 }, { k: 'current', x: 7.5, y: 1, r: 1.2, dx: 0.7, dy: 0 }, { k: 'current', x: 7.5, y: 5, r: 1.2, dx: -0.7, dy: 0 }] },
  { id: 'slumber', name: 'Slumber Reef', rounds: 10, power: 1.12, look: 'shore', bosses: ['clockmaker', 'leviathan'], after: 'cog', about: 'Something very large sleeps here, and somebody keeps winding up an alarm clock', foes: ['mote', 'spitter', 'angler', 'weeper', 'wisp', 'leech', 'howler', 'brood', 'hulk'], twists: ['ebb', 'fog', 'echo', 'tide', 'tock', 'drizzle'], gift: 'walrus', spots: [{ k: 'rock', x: 6.5, y: 0.5, r: 0.55 }, { k: 'rock', x: 8.5, y: 5.5, r: 0.55 }, { k: 'spring', x: 8.5, y: 1, r: 1 }, { k: 'spring', x: 6.5, y: 5, r: 1 }] },
];
export const jobOf = (id) => JOBS.find((j) => j.id === id) ?? null;
/** What a job is called for its length. */
export const LENGTHS = { 5: { name: 'Patrol' }, 10: { name: 'Raid' }, 15: { name: 'Siege' } };
/** Does a boss come in this round? Which one, or null. */
export function bossIn(job, round) {
  const step = job.rounds === 10 ? 5 : job.rounds === 15 ? 3 : 0;
  return step && round % step === 0 ? job.bosses[round / step - 1] : null;
}
/** So often you may lose a round. */
export const heartsFor = (job) => ({ 5: 2, 10: 3, 15: 4 })[job.rounds];

// ---------- at home ----------

/** The stop of the tale that has to be won before the army opens. */
export const LAST_STOP = 'd10';
/** `kinds`: the level of everyone who has joined, `rests`: who stays at home, `won`: how often each job was done. */
export const newArmy = () => ({ kinds: Object.fromEntries(FIRST.map((id) => [id, 1])), rests: [], won: {} });
export const isUnit = (id) => typeof id === 'string' && Object.hasOwn(UNITS, id);
/** Gold for somebody new, and for the next level of somebody you have. */
export const joinPrice = (id) => ({ 1: 200, 2: 400, 3: 700 })[UNITS[id].cost];
export const growPrice = (id, level) => (level >= MOST_LEVEL ? 0 : { 1: 100, 2: 150, 3: 220 }[UNITS[id].cost] * level);
/** Why somebody cannot join or grow now, or ''. */
export function whyNotGrow(army, gold, id) {
  if (!isUnit(id)) return 'unknown';
  const level = army.kinds[id] ?? 0;
  if (level >= MOST_LEVEL) return 'top';
  return gold < (level ? growPrice(id, level) : joinPrice(id)) ? 'gold' : '';
}
/** Who comes along on a job, with their levels. An older app, with fewer `rules`, does not know everybody. */
export function goesOut(army, rules = RULES) {
  const those = (rests) => Object.fromEntries(Object.keys(UNITS).filter((id) => army.kinds[id] && (UNITS[id].since ?? 1) <= rules && !rests.includes(id)).map((id) => [id, army.kinds[id]]));
  const list = those(army.rests);
  return Object.keys(list).length < LEAST ? those([]) : list;
}
/** Somebody stays at home from now on, or comes along again. Says if that is possible. */
export function toggleRest(army, id) {
  if (!isUnit(id) || !army.kinds[id]) return false;
  if (army.rests.includes(id)) army.rests = army.rests.filter((r) => r !== id);
  else if (Object.keys(goesOut(army)).length <= LEAST) return false;
  else army.rests = [...army.rests, id];
  return true;
}
/** A job opens after the one it names, or else after the one before it. */
export function isOpen(army, id) {
  const n = JOBS.findIndex((j) => j.id === id);
  if (n < 0) return false;
  const first = JOBS[n].after ?? JOBS[n - 1]?.id;
  return !first || army.won[first] > 0;
}
/** Leaves out what does not exist any more. */
export function cleanArmy(saved) {
  const army = newArmy();
  for (const [id, level] of Object.entries(saved?.kinds ?? {})) if (isUnit(id) && level >= 1) army.kinds[id] = Math.min(MOST_LEVEL, Math.floor(level));
  for (const id of saved?.rests ?? []) toggleRest(army, id);
  for (const { id } of JOBS) if (saved?.won?.[id] >= 1) army.won[id] = Math.floor(saved.won[id]);
  return army;
}

/** The combos of units that stand on the field: [{ id, n, step, next }], the ones that work first. Each kind counts once. */
export function combosOf(kinds) {
  const different = [...new Set(kinds)].filter(isUnit);
  const count = (key, id) => different.filter((kind) => UNITS[kind][key] === id).length;
  return [...Object.keys(CREWS).map((id) => [id, CREWS[id], count('crew', id)]), ...Object.keys(ROLES).map((id) => [id, ROLES[id], count('role', id)])]
    .filter(([, , n]) => n)
    .map(([id, { steps }, n]) => { const step = steps.filter((s) => n >= s).length; return { id, n, step, next: steps[step] ?? steps.at(-1) }; })
    .sort((a, b) => b.step - a.step || b.n - a.n);
}
