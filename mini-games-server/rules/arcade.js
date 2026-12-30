// Rules of Puddle Kings. The server runs them; the browser uses `move` to show your own steps at once.
// Places are measured in cells. A player is in the cell that holds the middle of their body.
import { GUNS, AMMO, HEARTS, LATE, OPEN_TRAITS, PERKS, TRAITS, statsOf, sumOf } from './arcade-gear.js';
import { SWIFT, dashed, followUp, fooled, harder, hasPowers, landed, rainOn, loaded, newMind, packPowers, patches, shrugs, takeRules, tick as tickPowers, unpackPowers } from './arcade-powers.js';
import { packSweep } from './arcade-giants.js';

export const DT = 1 / 60;
export const SEATS = 6;
const ticks = (seconds) => Math.round(seconds / DT);
export const BLAST = ticks(0.45);
export const COUNTDOWN = ticks(3.5);
export const SAFE = ticks(1.1); // after a hit nothing hurts for a moment
const KIND_SAFE = ticks(0.5); // the ones that come in waves recover sooner, but the same water never hits twice
const BIG_SAFE = ticks(0.75); // a boss in a duel
const WEARY = ticks(0.35); // and while it is out of breath
export const COLD = ticks(3);
const HOP = { cells: 2, time: ticks(0.4) };
const SMALL = { least: 2, time: ticks(0.3) }; // the small ones of a Splitter come down just outside of the water, and at least so many cells away
const MOST_CHARGE = ticks(5); // it is full long before that
const LASH = 2.2; // cells; a lash reaches no further to the sides than this, however long it is
const WHIRL = { near: 0.5, pull: 0.4 }; // cells around the water, and how far it takes them
const DANCE = ticks(10); // between two times of rain
const STAGGER = ticks(0.09); // between the bombs of one shot
const EARLY = ticks(0.25); // a shot asked for this long before the weapon is ready still counts
const WALK = 3; // cells a second
const DUEL_PACE = 1.4; // and so many times faster against a boss, where the drops come from everywhere
/** A dash: how long it takes, how fast it goes in cells a second, and how long until the next one. No water hurts you meanwhile. */
export const DASH = { time: ticks(0.18), speed: 14, cool: ticks(3), safe: ticks(0.25) };
/** A bomb with a sensor follows its target this fast, in cells a second for each size of splash, until just before it comes down. A dash shakes it off. */
const HOMING = { speed: [2.3, 1.9, 0.7], lock: ticks(0.18), find: 3 };

/** What may lie where a box broke, by its sign on the grid: how likely it is, and what it does. */
export const DROPS = {
  h: { name: 'Heart', chance: 0.12 }, // one heart back
  p: { name: 'Surprise', chance: 0.07 }, // some ammo for a while
  o: { name: 'Bubble', chance: 0.05 }, // stops the next hit
  l: { name: 'Extra life', chance: 0.015 }, // stand up again instead of being out
  s: { name: 'Quick Shoes', chance: 0.05, late: true }, // faster for a while. `late`: older apps do not know it
};
const DROP_TIME = ticks(12); // then it is gone
const PERK_TIME = ticks(15);
const SHOES = ticks(8);
const SURPRISES = ['quick', 'long', 'ice', 'bounce', 'wide', 'power'];
const GROW = { every: ticks(1.5), upTo: 0.6, away: 2.5 }; // boxes come back, up to this part of them, and never right beside someone
const TOUGH = 0.12; // the part of the boxes that takes three hits
/** Core Siege: hearts of a tower, seconds until you are back, how long it lasts, and from when on towers lose double. */
export const SIEGE = { hearts: 60, back: 5, time: 180, rush: 120 };
/** A chest full of gold in the middle, for the team that breaks it open. */
export const CHEST = { first: 35, every: 50, hits: 8 };
/** Crown Hill: seconds until the crown is there, seconds you must hold it, until you are back, and how long it lasts. */
export const CROWN = { open: 6, points: 30, back: 4, time: 150 };
const TOWER_SAFE = ticks(0.2); // so the three bombs of one blaster shot count once
const BACK_SAFE = ticks(2);
const WARN = 3; // seconds before a map changes
const SOAK = ticks(2); // whoever stays in a flood loses a heart this often

const FRONT = 0.5; // from the middle of a player to the front, in cells: against a wall you stand right in the middle of your cell
const BODY = 0.24; // and to each side; slim enough that openings feel wide and easy to enter
const EDGE = 1e-3; // so touching a wall does not count as being in it
export const TIDE = { start: 90, every: 6, warn: 3, island: 1, end: 20 }; // seconds; the island is 3 by 3 cells

export const COLORS = ['#ff5a5f', '#3fa7ff', '#ffd23f', '#4ccf6b', '#b57bff', '#ff9440'];
/** In a team game seats 0 to 2 play against seats 3 to 5. */
export const TEAMS = [{ name: 'Red team', color: '#ff5a5f' }, { name: 'Blue team', color: '#3fa7ff' }];
/** Alone it is one against one against one against one. In a team game everyone wears the colour of their team. */
export const MODES = {
  solo: { name: 'Solo', about: 'Last one standing', seats: 4 },
  crown: { name: 'Crown Hill', about: 'Hold the crown to win', seats: 4 },
  teams: { name: 'Teams', about: 'Core Siege: destroy their tower', seats: SEATS },
};
export const seatsOf = (mode) => MODES[mode].seats;
export const teamOf = (seat) => (seat < SEATS / 2 ? 0 : 1);
export const colorOf = (seat, teams) => (teams ? TEAMS[teamOf(seat)].color : COLORS[seat]);
/** Do these two play together? Nobody is their own mate: your own water always gets you. */
export const mates = (w, a, b) => a !== b && a >= 0 && b >= 0 && teamOf(a) === teamOf(b) && !!(w.teams || w.wave || (w.gang && teamOf(a) === 1));
export const DIRS = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]; // still, up, right, down, left

/** How good the bots are: the lowest and highest skill, see arcade-bot.js. */
export const LEVELS = { easy: { name: 'Easy', skill: [0, 0.2] }, normal: { name: 'Normal', skill: [0.35, 0.65] }, hard: { name: 'Hard', skill: [0.85, 1] } };
export const EMOTES = ['😂', '😱', '😡', '👍'];

/**
 * Every map is wide and eleven cells tall, so all of it fits on a phone on its side, with big cells.
 * Only the top left quarter of each map is written down; the rest mirrors it.
 * # wall   x box   3 tough box   ? maybe a box   . floor   % tall corn, which hides you   ^ > v < belts, which carry you
 * Only on maps for Core Siege: C tower   S where a player starts and comes back
 * Maps for Crown Hill keep the 3 by 3 cells in the middle free.
 * Some maps have a `surprise`, which comes at `first` seconds, again `every` so many and `lasts` a while:
 * flood (the middle is under water), belts (they run the other way), ice (it breaks), gates (they shut),
 * train (one runs through these rows, to the right in the upper half and to the left below) and wind (it blows the `ways` in turns).
 * `beam`: it is dark, and a light goes around in so many seconds.
 * `cells` says where, one list for each time, over and over; also only for the top left quarter.
 * A `tale` map is only for the story, and `look` is the map whose picture it borrows.
 */
const row = (y, long) => Array.from({ length: long }, (_, x) => [x, y]);
export const MAPS = {
  town: {
    name: 'Toy Town', about: 'Wide streets around plaza cover', fill: 0.5,
    quarter: [
      '....?..?..',
      '..x##.....',
      '...##..?.?',
      '......##..',
      '.?.x....?.',
      '....?...x.',
    ],
  },
  forest: {
    name: 'Pine Forest', about: 'Crooked paths and many corners', fill: 0.5,
    quarter: [
      '??????????',
      '??#?#?#?#?',
      '?#????#???',
      '???#?#???#',
      '?#?#????#?',
      '????#?#??.',
    ],
  },
  harbor: {
    name: 'Old Harbor', about: 'The middle floods and dries again', fill: 0.46,
    tip: 'Now and then the middle floods. Get out when it blinks.',
    surprise: { kind: 'flood', first: 25, every: 28, lasts: 6, cells: [[[6, 3], [7, 3], [8, 3], [10, 3], [7, 4], [8, 4], [9, 4], [6, 5], [7, 5], [9, 5], [10, 5]]] },
    quarter: [
      '???????????',
      '??##?##???#',
      '??#xxx#????',
      '?????????#?',
      '??##?##???#',
      '????????#?.',
    ],
  },
  ice: {
    name: 'Ice Lake', about: 'Thin ice that breaks and freezes again', fill: 0.36,
    tip: 'Ice breaks where you see cracks. Boxes sink too.',
    surprise: { kind: 'ice', first: 22, every: 24, lasts: 8, cells: [[[4, 0], [4, 1], [5, 2], [6, 4], [6, 5]], [[3, 2], [4, 2], [5, 2], [7, 3], [8, 3], [9, 3]]] },
    quarter: [
      '??????????',
      '??#???#???',
      '?????????#',
      '?#??#?????',
      '???????#??',
      '??#??#???.',
    ],
  },
  candy: {
    name: 'Candy Shop', about: 'The smallest map, so rivals meet early', fill: 0.49,
    quarter: [
      '?????????',
      '?##??#???',
      '?#????#?#',
      '????#????',
      '??#???#??',
      '?#??#???.',
    ],
  },
  corn: {
    name: 'Corn Field', about: 'Tall corn hides whoever stands in it', fill: 0.46,
    tip: 'Corn hides you until a rival is right beside you. It shakes when someone walks through.',
    quarter: [
      '??????????',
      '?#?#??#??#',
      '??%%??????',
      '?#%%?#?.%?',
      '????#?%%#?',
      '??#?.?%??.',
    ],
  },
  factory: {
    name: 'Robo Factory', about: 'Belts carry you, and change direction', fill: 0.52,
    tip: 'Belts carry you along. When they blink they turn around.',
    surprise: { kind: 'belts', first: 20, every: 40, lasts: 20 },
    quarter: [
      '??????????',
      '?#?#?#?#??',
      '??>>>>>v??',
      '?#?#?#?v#?',
      '???????v??',
      '?#<<<<<??.',
    ],
  },
  moon: {
    name: 'Moon Base', about: 'Rooms with narrow doors', fill: 0.46,
    quarter: [
      '??????????',
      '??##?##?#?',
      '?????#????',
      '??#????#?#',
      '?##?#??#??',
      '????#????.',
    ],
  },
  castle: {
    name: 'Castle Yard', about: 'Gates shut the lane in the middle', fill: 0.55, siege: true,
    tip: 'Gates in the middle lane open and shut.',
    surprise: { kind: 'gates', first: 20, every: 24, lasts: 10, cells: [[[8, 5]]] },
    quarter: [
      '....?.x.?.?',
      '.....?.x?.?',
      '....S..?.x.',
      '......?##.?',
      '.CCC...##x?',
      '.CCC.S.?.?.',
    ],
  },
  volcano: {
    name: 'Volcano Keep', about: 'Belts carry you to the middle', fill: 0.6, siege: true,
    tip: 'Belts carry you to the middle. When they blink they turn around.',
    surprise: { kind: 'belts', first: 20, every: 40, lasts: 20 },
    quarter: [
      '....x#?x?.?',
      '.....>>>>v?',
      '....S.#x#v?',
      '.....?x?#v?',
      '.CCC..x?xv?',
      '.CCC.S.#x..',
    ],
  },
  jungle: {
    name: 'Jungle Ruins', about: 'Tall grass hides whoever sneaks by', fill: 0.55, siege: true,
    tip: 'Tall grass hides you from afar.',
    quarter: [
      '...x?%%x.?x',
      '..?.?%%#?xx',
      '....S.x.%%?',
      '.....#xx%%#',
      '.CCC..?xx?.',
      '.CCC.S%%#..',
    ],
  },
  frost: {
    name: 'Frost Fort', about: 'Thin ice breaks open new ways', fill: 0.55, siege: true,
    tip: 'Ice breaks where you see cracks. Boxes sink too.',
    surprise: { kind: 'ice', first: 25, every: 30, lasts: 8, cells: [[[7, 0], [7, 1], [7, 2], [7, 3], [7, 4]], [[8, 2], [8, 3], [8, 4], [8, 5]]] },
    quarter: [
      '....x?#x?.x',
      '...?.?#x?x#',
      '....S.x?x?.',
      '.....?#?x#x',
      '.CCC..#xx?x',
      '.CCC.S3.x..',
    ],
  },
  palace: {
    name: 'Royal Palace', about: 'Four doors lead to the crown', fill: 0.5, crown: true,
    tip: 'The doors to the crown shut two at a time.',
    surprise: { kind: 'gates', first: 14, every: 20, lasts: 10, cells: [[[9, 2]], [[6, 5]]] },
    quarter: [
      '..?x?.??.?',
      '.#?#?#?x.?',
      '?.x?.?###.',
      'x#?#.?#...',
      '?.?.#?#...',
      '.?x?.?....',
    ],
  },
  beach: {
    name: 'Sandcastle Bay', about: 'The crown lies in the open', fill: 0.5, crown: true,
    quarter: [
      '....?..?..',
      '...##.....',
      '..x##..?.?',
      '.....x....',
      '.?........',
      '..##..3...',
    ],
  },
  shore: {
    name: 'The Shore', about: 'Sand, and nowhere to hide', fill: 0.42, tale: true, look: 'beach',
    quarter: [
      '....?..?...',
      '..##...x...',
      '..x..?..##.',
      '.?...##....',
      '....x....?.',
      '..#..?.....',
    ],
  },
  gate: {
    name: 'The Castle Gate', about: 'Broken walls before a big door', fill: 0.45, tale: true, look: 'castle',
    quarter: [
      '.....x..##',
      '..#..?..##',
      '..#.?.x..?',
      '.....##...',
      '.?x...?.x.',
      '...#......',
    ],
  },
  works: {
    name: 'The Pump Works', about: 'The factory at night', fill: 0.46, tale: true, look: 'night',
    quarter: [
      '....?..?..',
      '.##?>>>>v.',
      '.#..?..?v?',
      '..?.##..v.',
      '.<<<<..?..',
      '...?.#..?.',
    ],
  },
  cloud: {
    name: 'Cloud Nine', about: 'The floor is cloud', fill: 0.34, tale: true,
    quarter: [
      '.....?....',
      '..#....?..',
      '...?..#...',
      '.?...x....',
      '..#.....?.',
      '....?.#...',
    ],
  },
  market: {
    name: 'The Wind Market', about: 'Stalls in the wind', fill: 0.5, tale: true, look: 'cloud',
    quarter: [
      '....?...?..',
      '.##..##..?.',
      '.?...x...##',
      '...#...?...',
      '.?.##..##..',
      '....?......',
    ],
  },
  storm: {
    name: 'The Thunder Post', about: 'Dark clouds, all around', fill: 0.4, tale: true,
    quarter: [
      '...?....?.',
      '..##..?...',
      '....x..##.',
      '.?.#......',
      '...#..?.x.',
      '.?......#.',
    ],
  },
  hall: {
    name: 'The Hall of Nimbus', about: 'Pillars and long echoes', fill: 0.35, tale: true, look: 'palace',
    quarter: [
      '....?....?.',
      '..#...#...#',
      '...?.....?.',
      '..#...#....',
      '....x...?..',
      '..#...#....',
    ],
  },
  hollow: {
    name: 'The Hollow', about: 'Where the water used to be', fill: 0.42, tale: true,
    quarter: [
      '....?..#...',
      '..#...?#..?',
      '.##.?......',
      '....x..##..',
      '.?.......?.',
      '..##.?.....',
    ],
  },
  cellar: {
    name: 'The Cellar', about: 'Low and narrow, with one way round', fill: 0.4, tale: true, look: 'hollow',
    quarter: [
      '...?..?..',
      '.##.##..?',
      '.#....#..',
      '..?.x....',
      '.#...?...',
      '.##......',
    ],
  },
  grey: {
    name: 'Grey Town', about: 'Main Street without its colors', fill: 0.42, tale: true,
    quarter: [
      '....?..?..',
      '..x##.....',
      '...##..?.?',
      '......##..',
      '.?.x....?.',
      '....?.....',
    ],
  },
  square: {
    name: 'Fountain Square', about: 'Where it all began', fill: 0.36, tale: true, look: 'town',
    quarter: [
      '.....?...?.',
      '..##.....#.',
      '..#...?....',
      '....?....x.',
      '.x....#....',
      '....?......',
    ],
  },
  // Since version 1.8, and only for apps that know them.
  lighthouse: {
    name: 'The Lighthouse', about: 'You see what the light shows you', fill: 0.4, tale: true, beam: 9,
    quarter: [
      '....?..?...',
      '.##..?...#.',
      '..#...#....',
      '.?...?#..?.',
      '...x.....?.',
      '.?..#..?..#',
    ],
  },
  attic: {
    name: 'The Toy Attic', about: 'Toy trains run through', fill: 0.5, tale: true,
    surprise: { kind: 'train', first: 14, every: 13, lasts: 2.6, cells: [row(2, 10), row(5, 10)] },
    quarter: [
      '....?..?..',
      '.##..##.?.',
      '..........',
      '.#?.##..#.',
      '.?..?...?.',
      '..........',
    ],
  },
  marsh: {
    name: 'The Marsh', about: 'Lily pads that sink', fill: 0.4, tale: true,
    surprise: { kind: 'ice', first: 18, every: 20, lasts: 7, cells: [[[4, 1], [5, 1], [4, 2], [5, 2], [8, 2], [9, 2], [8, 3]], [[6, 0], [7, 2], [3, 4], [3, 5], [7, 4], [7, 5], [6, 5]]] },
    quarter: [
      '.....?...?.',
      '..#....#...',
      '...?.......',
      '.?...#...?.',
      '....?...#..',
      '..#......?.',
    ],
  },
  clockwork: {
    name: 'The Clockwork', about: 'Wheels that carry you around', fill: 0.45, tale: true,
    surprise: { kind: 'belts', first: 16, every: 26, lasts: 13 },
    quarter: [
      '....?...?..',
      '.>>>>v.#...',
      '.^.#.v...?.',
      '.^...v.#..x',
      '.^<<<<...?.',
      '...?.....#.',
    ],
  },
  station: {
    name: 'The Sky Station', about: 'The wind blows from everywhere', fill: 0.38, tale: true,
    surprise: { kind: 'wind', first: 12, every: 16, lasts: 8, ways: [2, 3, 4, 1] },
    quarter: [
      '...?..?...',
      '..#...#...',
      '.....?..?.',
      '.?.##.....',
      '..?....#..',
      '....?.....',
    ],
  },
  // For the Hydrochamber, see arcade-chamber.js. Nothing stands in it, so nothing gets between a weapon and its dummy.
  silo: {
    name: 'The Hydrochamber', about: 'An empty silo, only for testing', fill: 0, tale: true, look: 'station',
    quarter: [
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
    ],
  },
};
/**
 * Long maps, only for the story: several screens from left to right, always eleven cells tall, and all of it written down.
 * Besides the signs above:   S you   a b c where the gang waits (seats 3 to 5)   G gate   V valve   E the way out
 * `gates` tells what opens each of them, from left to right: the last of the gang in front of it, or the valve in front of it.
 * With the last gate the water comes, from the column `water` on, and follows you to the end.
 * A `surprise` of the kind train has `columns` here: trains cross the way, down in even columns and up in the others.
 */
export const TRIPS = {
  pipe: {
    name: 'The Old Pipe', about: 'A long way under the town', fill: 0.5, gates: ['foes', 'valve'], water: 26,
    rows: [
      '....?........?.....#.....?.......?.....########........####.........####........#####',
      '.......x........?..#.............x.....####.........?....##.............?.......#####',
      '.....##........a...#....##....##.......###......x........##...x.....?..x........?####',
      '...?.##...?........#....##....##..?....##..........................................##',
      '...........##...x..G........?..........G.>>>>>....##......>>>>>....<<<<<.........?.EE',
      'S....?.....##......G..?..........c.....G.>>>>>....##......>>>>>....<<<<<....##.....EE',
      '...........##...x..G........?..........G.>>>>>....##......>>>>>....<<<<<.........?.EE',
      '...?.##...?........#....##........?....##..........................................##',
      '.....##........b...#....##.....##......###......x........##...x.....?..x........?####',
      '.......x........?..#........x......V...####.........?....##.............?.......#####',
      '....?........?.....#.....?.............########........####.........####........#####',
    ],
  },
  field: {
    name: 'The Long Field', about: 'Corn as far as you can see', fill: 0.46, gates: ['foes', 'valve'], water: 40,
    rows: [
      '....?..%%%....?..%%%..#..%%%%%%%%..%%%%%%%%%%%%....####.........###......%%%.......####...####',
      '......%%%%%..x...%%%%.#..%%%%%%%%%%%%%%%%%%%%%%%...###..........###.....%%%%%......###.....###',
      '..##..%%%%..##...%%%..#.....%%%%..##..%%%%..%%%%...#....%%......###.....%%%%........x.......##',
      '..##........##........#...........##.....?..%%%...x#...%%%%.....###......%%...###...?........#',
      '.......?..%%......x...G.....##..............x......G......##....##x..........?###..##.......EE',
      'S........%%%...a......G..?..##...%%%..b.........V..G......##....x.x...........###..##..%%...EE',
      '.......?..%%......x...G.....##...%%%........x......G......##..........###..........##.......EE',
      '..##.........##......?#............##...?.....c...x#...%%%%...........###..%%.......?........#',
      '..##...%%....##..%%...#..%%%%......##..%%%%%.......#....%%............###.%%%%......x.......##',
      '......%%%%......%%%%..#..%%%%%%%..%%%%%%%%%%%%%....###.....%%%........###.%%%%%....###.....###',
      '....?..%%%%...?..%%...#...%%%%%%%%%%%%%%%%%%%%.....####.....%%%.......###..%%......####...####',
    ],
  },
  night: {
    name: 'The Night Shift', about: 'The factory after dark', fill: 0.46, gates: ['foes', 'valve', 'valve'], water: 52,
    rows: [
      '....?.?......?..?......#.?........?...?....?..###..?....?...?.######......?####..?..#################',
      '.......>>>>>>......x...#..^^....vv.......x..V.###..>>>>>>......####.........##.......##.......#######',
      '..##...>>>>>>...##...?.#..^^.##.vv...##....##.###.##..x.##..?.####..>>>>>>>..#..x.?....<<<<<<<....###',
      '..##..##.##.##..##..x..#.#^^.##.vv#..##..?.##..##.##....##....###...>>>>>>>....##......<<<<<<<.....##',
      '.......<<<<<<....x.....G..^^....vv........x.....G...?......x....G...#######....##..x...#######.....EE',
      'S......<<<<<<.......a..G..^^.x..vv.....?....b...G.......x...c...G..<<<<<<<<.......x....>>>>>>>.....EE',
      '.......<<<<<<...x......G..^^....vv........x.....G...?......x....G...#######....##..x...#######.....EE',
      '..##..##.##.##..##..x..#.#^^.##.vv#..##..?.##..##.##....##....###...>>>>>>>....##......<<<<<<<.....##',
      '..##...>>>>>>...##...?.#..^^.##.vv...##....##.###.##..x.##..?.####..>>>>>>>..#..?.x....<<<<<<<....###',
      '.......>>>>>>......x...#..^^....vv.......x....###.....<<<<<<.V.####.........##.......##.......#######',
      '....?.?......?..?......#.?........?...?....?..###..?....?.....######?......####..?..#################',
    ],
  },
  metro: {
    name: 'The Flooded Metro', about: 'Trains cross your way', fill: 0.48, gates: ['foes', 'valve', 'valve'], water: 54,
    surprise: { kind: 'train', first: 7, every: 5, lasts: 2, columns: [[9, 29, 36, 60, 76, 91], [16, 37, 53, 84]] },
    rows: [
      '....?.............?...#...?....?..........V....#..?............?.....#..##........#...........######',
      '............##......?.#..........b......#......#........##........?..#..##.....x..#...........######',
      '....##......##........#..##.......?.....#.?....#........##...........#..##........#....##.....######',
      '....##......?......#..#........##.......#...#..#..#.....?......###...#.................##....x....##',
      '.......?.....?.....#..G........##...........#..G..#......c?..........G........##..................EE',
      'S...........?.a.......G..?.......?.....?.?..#..G........##......?.?..G........##.x......x.........EE',
      '.......?.....?.....#..G........##...........#..G..#.......?..........G........##..................EE',
      '....##......?......#..#........##.......#...#..#..#......?.....###...#.................##....x....##',
      '....##......##........#..##.......?.....#.?....#........##...........#..##........#....##.....######',
      '............##......?.#.................#......#........##...........#..##.....x..#...........######',
      '....?.............?...#...?....?...............#..?..............V...#..##........#...........######',
    ],
  },
};
/** How long a trip may take and how long you turn a valve, how fast the water comes, and from how many cells ahead on it hurries, by how much for each.
 * Every gate gives you `rest` hearts back. */
export const TRIP = { time: 240, valve: ticks(2), speed: 1.7, near: 5, hurry: 0.35, hold: ticks(1.2), rest: 2 };
export const isTrip = (map) => !!TRIPS[map];
export const mapOf = (map) => MAPS[map] ?? TRIPS[map];
export const isSiege = (map) => !!MAPS[map]?.siege;
export const isCrown = (map) => !!MAPS[map]?.crown;
/** Do players come back after a knockout? Then there is no tide either. */
export const comesBack = (map) => isSiege(map) || isCrown(map);
const hasTide = (map) => !comesBack(map) && !isTrip(map);
export const modeOf = (map) => (MAPS[map]?.tale ? 'tale' : isSiege(map) ? 'teams' : isCrown(map) ? 'crown' : 'solo');
export const mapsFor = (mode) => Object.keys(MAPS).filter((m) => modeOf(m) === mode);
/** How many cells a map is wide and tall. */
export const sizeOf = (map) => (isTrip(map)
  ? { wide: TRIPS[map].rows[0].length, tall: TRIPS[map].rows.length }
  : { wide: MAPS[map].quarter[0].length * 2 - 1, tall: MAPS[map].quarter.length * 2 - 1 });
/** What the map says about a cell. */
function signAt(map, x, y, { wide, tall }) {
  if (isTrip(map)) return TRIPS[map].rows[y][x];
  return MAPS[map].quarter[Math.min(y, tall - 1 - y)][Math.min(x, wide - 1 - x)];
}
const signs = {};
/** All cells with this sign on a trip, as numbers. */
export function cellsOf(map, sign) {
  if (!isTrip(map)) return [];
  return signs[map + sign] ??= [...TRIPS[map].rows.join('')].flatMap((c, i) => (c === sign ? [i] : []));
}
/** The columns with the gates, and in which part of the trip a column lies. */
const gateColumns = (map) => [...new Set(cellsOf(map, 'G').map((i) => i % sizeOf(map).wide))].sort((a, b) => a - b);
export const partOf = (map, x) => gateColumns(map).filter((c) => c <= x).length;

/**
 * What the map is up to at this moment: { kind, round, on, warn }, or null on a quiet map. Everyone can work it out from the time.
 * `round` counts how often it has come, or the one that is next while it is not `on`. `next` is the seconds until that changes.
 */
export function surpriseOf(map, t) {
  const s = mapOf(map)?.surprise;
  if (!s) return null;
  const since = t - s.first;
  const n = Math.max(-1, Math.floor(since / s.every));
  const into = since - n * s.every;
  const last = comesBack(map) || s.kind === 'belts' || isTrip(map) || MAPS[map].tale ? Infinity : TIDE.start; // over before the tide comes in
  const ends = (k) => s.first + k * s.every + s.lasts <= last;
  if (n >= 0 && into < s.lasts && ends(n)) return { kind: s.kind, round: n, on: true, next: s.lasts - into, warn: s.kind === 'belts' && s.lasts - into <= WARN };
  const next = s.every - into;
  return ends(n + 1) ? { kind: s.kind, round: n + 1, on: false, next, warn: next <= WARN } : null;
}
export const surpriseNow = (w) => surpriseOf(w.map, (w.tick ?? 0) * DT);
const places = {};
/** The cells of a surprise the so many-th time. */
export function surpriseCells(map, n) {
  const { cells: lists, columns } = mapOf(map)?.surprise ?? {};
  if (!lists && !columns) return NOWHERE;
  const { wide, tall } = sizeOf(map);
  if (columns) { // a long map is not mirrored
    places[map] ??= columns.map((list) => new Set(list.flatMap((x) => Array.from({ length: tall }, (_, y) => y * wide + x))));
    return places[map][n % columns.length];
  }
  places[map] ??= lists.map((list) => new Set(list.flatMap(([x, y]) => [y, tall - 1 - y].flatMap((cy) => [cy * wide + x, cy * wide + wide - 1 - x]))));
  return places[map][n % lists.length];
}
const NOWHERE = new Set();
/** Is this cell a gate, open or shut? */
export const isGate = (map, i) => (isTrip(map) ? cellsOf(map, 'G').includes(i) : MAPS[map].surprise?.kind === 'gates' && MAPS[map].surprise.cells.some((_, n) => surpriseCells(map, n).has(i)));
/** Is this cell under water for a while? You can walk there, but it costs hearts. */
export function isFlooded(w, i) {
  const s = surpriseNow(w);
  return s?.kind === 'flood' && s.on && surpriseCells(w.map, s.round).has(i);
}

export const TRAIN = 4; // cells, how long it is
/** All trains that run now: through the row or, with `down`, the column `line`, where the front is, and which way they go. */
export function trainsIn(w) {
  const s = surpriseNow(w);
  if (s?.kind !== 'train' || !s.on) return [];
  const { lasts, columns } = mapOf(w.map).surprise;
  const down = !!columns;
  const long = down ? w.tall : w.wide;
  const gone = (1 - s.next / lasts) * (long + TRAIN + 1) - 1;
  const lines = down ? columns[s.round % columns.length] : [...surpriseCells(w.map, s.round)].filter((i) => i % w.wide === 0).map((i) => i / w.wide);
  return lines.map((line) => { const way = (down ? line % 2 === 0 : line <= (w.tall - 1) / 2) ? 1 : -1; return { down, line, way, front: way > 0 ? gone : long - 1 - gone }; });
}
export const trainIn = (w, line) => trainsIn(w).find((o) => o.line === line) ?? null;
/** Is somebody at x,y in front of its wheels? */
const runsOver = (w, { x, y }) => trainsIn(w).some((o) => {
  const behind = (o.front - (o.down ? y : x)) * o.way;
  return Math.round(o.down ? x : y) === o.line && behind > -0.6 && behind < TRAIN - 0.4;
});
/** Where the wind blows, as in DIRS, or 0. */
export function gustOf(w) {
  if (w.wave?.gust) return w.wave.gust;
  const s = surpriseNow(w);
  return s?.kind === 'wind' && s.on ? MAPS[w.map].surprise.ways[s.round % 4] : 0;
}

const FLIP_X = { '<': '>', '>': '<' };
const FLIP_Y = { '^': 'v', v: '^' };
const BELTS = { '^': 1, '>': 2, v: 3, '<': 4 }; // as in DIRS
const BELT_SPEED = 1.5; // cells a second
const GUST = 1.1; // and this fast the wind carries you
const grounds = {};
/** What never changes during a game: '%' corn, '^>v<' belts, or '' for each cell. */
export function groundOf(map) {
  const { wide, tall } = sizeOf(map);
  grounds[map] ??= Array.from({ length: wide * tall }, (_, i) => {
    const x = i % wide;
    const y = Math.floor(i / wide);
    let c = signAt(map, x, y, { wide, tall });
    if (!isTrip(map) && x > (wide - 1) / 2) c = FLIP_X[c] ?? c;
    if (!isTrip(map) && y > (tall - 1) / 2) c = FLIP_Y[c] ?? c;
    return c === '%' || BELTS[c] ? c : '';
  });
  return grounds[map];
}
const groundAt = (w, x, y) => (at(w, x, y) === '#' ? '' : groundOf(w.map)[y * w.wide + x] ?? '');
/** The direction in which a belt in this cell runs, or 0. */
export const beltAt = (w, x, y) => {
  const belt = BELTS[groundAt(w, x, y)] ?? 0;
  return belt && surpriseNow(w)?.on ? ((belt + 1) % 4) + 1 : belt; // the other way around
};
/** Corn hides a player from everyone who is not right beside them. Whoever is out sees all. */
export function canSee(w, me, other) {
  if (me?.alive && other.cover === 3 && Math.hypot(me.x - other.x, me.y - other.y) >= 2.3) return false;
  if (!me?.alive || groundAt(w, ...cellOf(other)) !== '%') return true;
  return Math.hypot(me.x - other.x, me.y - other.y) < 1.6;
}
/** Seconds to walk one cell from here in this direction. */
export const secondsToCross = (w, p, x, y, dir) => {
  const belt = beltAt(w, x, y);
  return 1 / (speedOf(p, w) + (!belt || belt % 2 !== dir % 2 ? 0 : belt === dir ? BELT_SPEED : -BELT_SPEED));
};

/** The corners, opposite ones next to each other. For Core Siege: three at each tower. */
export function spawnsOf(map) {
  const { wide, tall } = sizeOf(map);
  const [right, bottom] = [wide - 1, tall - 1];
  if (isTrip(map)) return [...'Sabc'].flatMap((c) => cellsOf(map, c).map((i) => [i % wide, Math.floor(i / wide)]));
  if (!isSiege(map)) return [[0, 0], [right, bottom], [right, 0], [0, bottom]];
  const list = [];
  MAPS[map].quarter.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'S') for (const sy of new Set([y, bottom - y])) list.push([x, sy], [right - x, sy]); }));
  return list;
}

export function createGrid(map, random = Math.random) {
  const { fill } = mapOf(map);
  const { wide, tall } = sizeOf(map);
  const spawns = spawnsOf(map);
  const grid = [];
  for (let i = 0; i < wide * tall; i += 1) {
    const x = i % wide;
    const y = Math.floor(i / wide);
    const kind = signAt(map, x, y, { wide, tall });
    if (isSiege(map) && x > wide - 1 - x) grid.push(grid[y * wide + wide - 1 - x]); // the same for both teams
    else if ('#G'.includes(kind)) grid.push('#'); // gates are shut at first
    else if ('.C3'.includes(kind)) grid.push(kind);
    else if (!'?x'.includes(kind) || spawns.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 2)) grid.push('.'); // room to dodge the first shot
    else grid.push(kind === 'x' || random() < fill ? (random() < TOUGH ? '3' : 'x') : '.');
  }
  return grid;
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * `load` is the time until the next shot, `rounds` how many are left, and `fill` the time until all of them are back.
 * `rush` is the rest of a dash, `way` where it goes, and `wind` the time until the next one.
 */
export const newPlayer = (kit, seat, x, y) => ({
  seat, home: [x, y], alive: true, x, y, dir: 3, moving: false, gun: kit.gun, ammo: [...kit.ammo], traits: [...kit.traits ?? []], hearts: heartsOf(kit), most: heartsOf(kit), lost: 0, dealt: 0, aim: null, wish: null,
  load: 0, fill: 0, charge: 0, rounds: statsOf(kit).mag, rush: 0, way: 0, wind: 0, safe: 0, cold: 0, by: -1, kos: 0, outAt: null, back: 0,
  swift: 0, ...(hasPowers(kit.traits) && { powers: true, mind: newMind() }), // `swift` is how long they are faster
  lives: 0, bubble: kit.traits?.includes('pocket') ? 1 : 0, perk: null, // from boxes, see DROPS; `perk` is { id, left } while its ammo is loaded
});

const heartsOf = ({ hearts = HEARTS, traits }) => hearts + (traits?.includes('brave') ? 1 : 0) + (traits?.includes('unmoved') ? 2 : 0) + sumOf(traits).heart;
const knows = (p, id) => !!p.traits?.includes(id); // a trait, see TRAITS

/** `kits` has one entry per seat: { gun, ammo }, and in the story also `traits`, or null for an empty seat. */
/** For the story: in a `gang` the seats of team 1 stand together, `until` ends the game after so many seconds, and a kit may bring its own `hearts`. `drops` says what boxes may leave behind. Without `late` there is nothing in it that older apps do not know. */
export function createWorld({ map, kits, teams = false, gang = false, until = 0, late = true, drops = Object.keys(DROPS).filter((sign) => late || !DROPS[sign].late).join(''), random = Math.random }) {
  const { wide, tall } = sizeOf(map);
  const spawns = spawnsOf(map);
  const mid = (wide - 1) / 2;
  // Alone everyone gets any place. A team starts together, at the left or at the right.
  const any = shuffle(spawns.slice(0, kits.filter(Boolean).length), random);
  const sides = teams ? shuffle([spawns.filter(([x]) => x < mid), spawns.filter(([x]) => x > mid)], random).map((side) => shuffle(side, random)) : [];
  const players = kits.map((kit, seat) => {
    if (!kit) return null;
    const [x, y] = isTrip(map) ? spawns[Math.max(0, seat - 2)] : (teams ? sides[teamOf(seat)] : any).pop();
    return newPlayer(kit, seat, x, y);
  });
  const grid = createGrid(map, random);
  return {
    map, wide, tall, teams, gang, until, late, drops, random, tick: -COUNTDOWN, grid, version: 1, players, shots: [], blasts: new Map(), nextId: 1, over: null,
    lying: new Map(), // by cell: how long what a box left stays there
    boxes: grid.flatMap((c, i) => (isBox(c) ? [i] : [])), // where they can come back
    crown: isCrown(map) ? { king: -1, points: players.map(() => 0) } : null, // points in ticks
    trip: isTrip(map) ? { open: 0, valve: 0, water: -1, hold: 0, done: false } : null, // gates open, ticks at the valve, how far the water is
    chest: 0, // hits until it opens, while there is one
    chestAt: 0, // when the next one may come
    chests: [0, 0], // opened by each team
    cores: isSiege(map) ? [0, 1].map(() => ({ hearts: SIEGE.hearts, safe: 0 })) : null,
    left: players.findIndex((p) => p && p.x < mid) < SEATS / 2 ? 0 : 1, // the team at the left
  };
}

const safeFor = (p) => Math.round(SAFE * (knows(p, 'slip') ? 1.5 : 1) * 1.25 ** sumOf(p.traits).calm);
const coldFor = (p) => (knows(p, 'unmoved') ? 0 : Math.round(COLD * (knows(p, 'socks') ? 0.5 : 1) * 0.67 ** sumOf(p.traits).dry));
export const seconds = (w) => w.tick * DT;
/** Against a boss everybody shoots further, see arcade-duel.js. */
export const rangeOf = (w, p) => statsOf(p).range + (w.wave?.duel && !p.kind ? (GUNS[p.gun].fan ? 3 : 5) : 0);
/** In cells a second. Without the world it is the speed outside of a duel. */
export const speedOf = (p, w) => WALK * (w?.wave?.duel && !p.kind ? DUEL_PACE : 1) * (p.pace ?? 1) * (knows(p, 'feet') ? 1.08 : 1) * 1.08 ** sumOf(p.traits).pace * (p.swift ? SWIFT.pace : 1) * (p.cold ? 0.55 : 1);
export const cellOf = (p) => [Math.round(p.x), Math.round(p.y)];
const inside = (w, x, y) => x >= 0 && y >= 0 && x < w.wide && y < w.tall;
export const at = (w, x, y) => (inside(w, x, y) ? w.grid[y * w.wide + x] : '#');
const solid = (c) => '#x123~CT'.includes(c);
export const isBox = (c) => 'x123'.includes(c);
export const isDrop = (c) => Object.hasOwn(DROPS, c);
/** Nothing in the way, and no water. */
export const isFloor = (c) => c === '.' || isDrop(c);
/** On the same side: yourself and your mates. */
export const friends = (w, a, b) => a === b || mates(w, a, b);
/** The team whose tower stands in this cell, or -1. */
export const towerAt = (w, x, y) => (at(w, x, y) !== 'C' ? -1 : x < w.wide / 2 ? w.left : 1 - w.left);

/** Can this player walk into this cell? Some of the gang climb over boxes. */
export function isFree(w, x, y, p) {
  if (p?.flies) return inside(w, x, y);
  const sign = at(w, x, y);
  return !solid(sign) || (!!p?.climbs && isBox(sign));
}

/** The tide now. There is none where players come back, and none on a trip. */
export const tideNow = (w) => (w.wave?.tide ? tideOf(TIDE.start + w.wave.tide, w.wide) : hasTide(w.map) && !w.wave ? tideOf(seconds(w), w.wide) : { rings: 0, warn: false, last: 0 });
/** How far the tide has come in: whole rings under water, and whether the next one is about to go. */
export function tideOf(t, wide) {
  const last = (wide - 1) / 2 - TIDE.island;
  const since = t - TIDE.start;
  if (since < 0) return { rings: 0, warn: false, last };
  const rings = Math.min(last, Math.floor(since / TIDE.every));
  return { rings, warn: rings < last && since % TIDE.every >= TIDE.every - TIDE.warn, last };
}
/** After how many rings a cell is under water. The water has further to go from the sides than from above and below, and comes in evenly. */
export function ringOf(x, y, { wide, tall }) {
  const steps = ((wide - 1) / 2 - TIDE.island) / ((tall - 1) / 2 - TIDE.island);
  return Math.min(x, wide - 1 - x, Math.ceil((Math.min(y, tall - 1 - y) + 1) * steps) - 1);
}

/**
 * Goes up to `dist` along one axis and returns how far it got. Only stepping into a closed
 * cell is refused, so nobody ever gets stuck in one.
 */
export function slide(w, p, axis, sign, dist) {
  const across = axis === 'x' ? 'y' : 'x';
  const open = (a, c) => (axis === 'x' ? isFree(w, a, c, p) : isFree(w, c, a, p));
  const from = p[axis];
  let most = dist;
  const next = Math.round(from + sign * (dist + FRONT - EDGE));
  if (next !== Math.round(from)) {
    const end = Math.round(p[across] + BODY - EDGE);
    for (let c = Math.round(p[across] - BODY + EDGE); c <= end; c += 1) {
      if (!open(next, c)) most = Math.max(0, Math.min(most, (next - from) * sign - 0.5 - FRONT));
    }
  }
  p[axis] = from + sign * most;
  return most;
}

/** Towards the middle of the cell along one axis. */
function centre(w, p, axis, most) {
  const off = Math.round(p[axis]) - p[axis];
  if (off) slide(w, p, axis, Math.sign(off), Math.min(Math.abs(off), most));
}

/** Stopped by a corner only? Then slip sideways towards the opening. */
function roundCorner(w, p, axis, sign, dist) {
  const across = axis === 'x' ? 'y' : 'x';
  const open = (a, c) => (axis === 'x' ? isFree(w, a, c, p) : isFree(w, c, a, p));
  const here = Math.round(p[axis]);
  const line = Math.round(p[across]);
  const off = p[across] - line;
  let to = line;
  if (!open(here + sign, line)) {
    const neg = open(here, line - 1) && open(here + sign, line - 1);
    const pos = open(here, line + 1) && open(here + sign, line + 1);
    if (neg && pos) {
      if (Math.abs(off) < 0.08) return;
      to = line + Math.sign(off);
    } else if (neg && off <= 0.35) to = line - 1;
    else if (pos && off >= -0.35) to = line + 1;
    else return;
  }
  const gap = to - p[across];
  if (gap) slide(w, p, across, Math.sign(gap), Math.min(dist, Math.abs(gap)));
}

/** How long a dash takes to come back, and whether there is one now. With two boots a second one is ready while the first comes back. */
export const dashRest = (p) => Math.round(DASH.cool * statsOf(p).rest);
export const canDash = (p) => (knows(p, 'boots') ? !p.rush && p.wind <= dashRest(p) : !p.wind);

/**
 * Walk one tick. `also` is a second direction held at the same time, for walking diagonally.
 * Whoever walks is led to the middle of the row or column, or to the diagonal through the
 * middle of the cells, without getting faster. A `dash` goes there too, or else ahead, and cannot be steered.
 */
export function move(w, p, dir, also = 0, dash = 0) {
  if (p.wind) p.wind -= 1;
  if (p.swift) p.swift -= 1;
  if (dash && canDash(p)) Object.assign(p, { rush: DASH.time, way: (dir || p.dir) * 5 + (dir ? also : 0), wind: p.wind + dashRest(p), ...(knows(p, 'stream') && { swift: Math.max(p.swift ?? 0, DASH.time + SWIFT.time) }) });
  const rushes = p.rush > 0;
  if (rushes) {
    p.rush -= 1;
    dir = Math.floor(p.way / 5);
    also = p.way % 5;
  }
  p.moving = dir > 0;
  const belt = beltAt(w, ...cellOf(p));
  if (belt) slide(w, p, belt % 2 ? 'y' : 'x', DIRS[belt][0] + DIRS[belt][1], BELT_SPEED * DT);
  const gust = gustOf(w);
  if (gust && !rushes && !knows(p, 'unmoved')) slide(w, p, gust % 2 ? 'y' : 'x', DIRS[gust][0] + DIRS[gust][1], GUST * DT);
  if (!dir) return;
  p.dir = dir;
  const dist = (rushes ? DASH.speed : speedOf(p, w)) * DT;
  const axisOf = (d) => (d % 2 ? 'y' : 'x');
  const signOf = (d) => DIRS[d][0] + DIRS[d][1];
  const go = (d, far) => slide(w, p, axisOf(d), signOf(d), far);
  const corner = (d, far) => {
    const [x, y] = [p.x, p.y];
    roundCorner(w, p, axisOf(d), signOf(d), far);
    return p.x !== x || p.y !== y;
  };
  const tiny = 1e-6;
  /** Straight on, and a little sideways as long as that is needed. */
  const straight = (d, far) => {
    const across = axisOf(d) === 'x' ? 'y' : 'x';
    const aside = Math.min(Math.abs(Math.round(p[across]) - p[across]), far * 0.6);
    const want = Math.sqrt(far * far - aside * aside);
    const done = go(d, want);
    if (done >= want - tiny) centre(w, p, across, aside);
    else if (done > tiny) corner(d, far - done);
    else if (!corner(d, far)) centre(w, p, axisOf(d), far); // nowhere to go
    return done;
  };
  if (!also || also % 2 === dir % 2) { straight(dir, dist); return; }

  const part = dist * Math.SQRT1_2;
  const before = { x: p.x, y: p.y };
  const lean = signOf(dir) * signOf(also);
  const line = p.x - lean * p.y;
  const off = Math.round(line) - line;
  const fix = Math.min(Math.abs(off) / 2, part * 0.4) * Math.sign(off);
  const each = Math.sqrt(part * part - fix * fix);
  const a = go(dir, each);
  const b = go(also, each);
  if (a > tiny && b > tiny) {
    if (fix) { slide(w, p, 'x', Math.sign(fix), Math.abs(fix)); slide(w, p, 'y', -lean * Math.sign(fix), Math.abs(fix)); }
    return;
  }
  // One way is blocked: walk along the wall at full speed instead of stopping.
  Object.assign(p, before);
  if (a <= tiny && b <= tiny) { if (!corner(dir, dist)) corner(also, dist); } else straight(a > tiny ? dir : also, dist);
}

const bitOf = (dx, dy) => 1 << (DIRS.findIndex(([x, y]) => x === dx && y === dy) - 1);

/** Every cell the water reaches, with the sides where it goes on (1 up, 2 right, 4 down, 8 left). A round splash fills the corners too. */
export function reach(w, bx, by, { splash, round = false }) {
  const cells = [{ x: bx, y: by, sides: 15 }];
  if (at(w, bx, by) === '~') return cells;
  for (let d = 1; d <= 4; d += 1) {
    const [dx, dy] = DIRS[d];
    const forward = 1 << (d - 1);
    const back = 1 << ((d + 1) % 4);
    for (let i = 1; i <= splash; i += 1) {
      const x = bx + dx * i;
      const y = by + dy * i;
      const c = at(w, x, y);
      if (c === '#' || c === '~') {
        if (i > 1) cells.at(-1).sides = back; // the water ends against a wall
        break;
      }
      const last = i === splash || solid(c); // these stop the water
      cells.push({ x, y, sides: last ? back : back | forward });
      if (last) break;
    }
  }
  if (!round) return cells;
  const wet = (x, y) => cells.find((c) => c.x === x && c.y === y);
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      const beside = [wet(bx + dx, by), wet(bx, by + dy)].filter((o) => o && !solid(at(w, o.x, o.y)));
      if ('#~'.includes(at(w, bx + dx, by + dy)) || !beside.length) continue;
      const corner = { x: bx + dx, y: by + dy, sides: 0 };
      for (const c of beside) {
        corner.sides |= bitOf(c.x - corner.x, c.y - corner.y);
        c.sides |= bitOf(corner.x - c.x, corner.y - c.y);
      }
      cells.push(corner);
    }
  }
  return cells;
}

/** A lash of water: every cell in front of fx, fy as far as x, y, that nothing hides. Not the cell it comes from. */
function lash(w, { fx, fy, x: tx, y: ty, splash }) {
  const long = Math.hypot(tx - fx, ty - fy) || 1;
  const [ux, uy] = [(tx - fx) / long, (ty - fy) / long];
  const [ox, oy] = [Math.round(fx), Math.round(fy)];
  const far = long + splash + 0.3;
  const cells = new Map();
  for (let y = Math.max(0, Math.floor(fy - far)); y <= Math.min(w.tall - 1, Math.ceil(fy + far)); y += 1) {
    for (let x = Math.max(0, Math.floor(fx - far)); x <= Math.min(w.wide - 1, Math.ceil(fx + far)); x += 1) {
      const [dx, dy] = [x - fx, y - fy];
      const away = Math.hypot(dx, dy);
      if ((x === ox && y === oy) || '#~'.includes(at(w, x, y)) || away > far || dx * ux + dy * uy < away * 0.5 || Math.abs(dx * uy - dy * ux) > LASH) continue;
      let open = true;
      for (let d = 0.25; d < away && open; d += 0.25) {
        const [cx, cy] = [Math.round(fx + (dx * d) / away), Math.round(fy + (dy * d) / away)];
        open = (cx === x && cy === y) || (cx === ox && cy === oy) || !solid(at(w, cx, cy));
      }
      if (open) cells.set(y * w.wide + x, { x, y, sides: 0 });
    }
  }
  for (const c of cells.values()) for (let d = 1; d <= 4; d += 1) { const [cx, cy] = [c.x + DIRS[d][0], c.y + DIRS[d][1]]; if (cx >= 0 && cx < w.wide && cells.has(cy * w.wide + cx)) c.sides |= 1 << (d - 1); }
  return [...cells.values()];
}
/** What gets wet when a shot comes down at x, y. A lash also needs to know where it comes from: fx, fy. */
export const splashOf = (w, shot) => (shot.fan ? lash(w, shot) : reach(w, shot.x, shot.y, shot));

// ---------- shooting ----------

/** Along a line from x, y: the furthest cell up to `far` where a bomb can come down. It flies over walls but never lands on one. */
function landing(w, x, y, ux, uy, far) {
  const within = (n, end) => Math.max(0, Math.min(end - 1, Math.round(n))); // pointing out of the map means its edge, not your own feet
  for (let d = far; d > 0; d -= 0.25) {
    const [cx, cy] = [within(x + ux * d, w.wide), within(y + uy * d, w.tall)];
    if (at(w, cx, cy) !== '#') return [cx, cy];
  }
  return [Math.round(x), Math.round(y)];
}

/** Does this box give way to one shot? */
const breaks = (c, { damage, crush = 0 }) => isBox(c) && (Number(c) || 1) <= damage + crush;
/** How far a bomb rolls: through boxes, up to a wall, into a tower or what rivals built, or to the end of its reach. */
function rollEnd(w, p, ux, uy, far) {
  const stats = statsOf(p);
  let end = cellOf(p);
  for (let d = 0.25; d <= far; d += 0.25) {
    const next = [Math.round(p.x + ux * d), Math.round(p.y + uy * d)];
    if ('#~'.includes(at(w, ...next))) break;
    end = next;
    if (!isFree(w, ...next, p) && !breaks(at(w, ...next), stats)) break;
  }
  return end;
}

/** Where the bombs of a player come down when they point at `to`: { x, y, time, wait }, times in ticks. */
export function landings(w, p, to) {
  const { near = 0, drops, flight, roll, pair, fan } = statsOf(p);
  const range = rangeOf(w, p);
  const far = Math.hypot(to.x - p.x, to.y - p.y);
  const [ux, uy] = far > 0.05 ? [(to.x - p.x) / far, (to.y - p.y) / far] : DIRS[p.dir];
  if (fan) return [[ux, uy], ...(pair ? [[-uy, ux]] : [])].map(([x, y]) => ({ x: Math.round(p.x + x * range), y: Math.round(p.y + y * range), time: ticks(flight[0]), wait: 0 })); // the second barrel lashes to the side
  const list = [];
  for (const before of drops) {
    const [x, y] = roll ? rollEnd(w, p, ux, uy, range) : landing(w, p.x, p.y, ux, uy, Math.max(near, Math.min(far, range) - before));
    if (list.some((l) => l.x === x && l.y === y)) continue; // so close that they would fall on each other
    list.push({ x, y, time: ticks(flight[0] + flight[1] * Math.hypot(x - p.x, y - p.y)), wait: list.length * STAGGER });
    if (!pair) continue;
    const [bx, by] = [Math.round(x - uy * 1.2), Math.round(y + ux * 1.2)]; // the second barrel
    if (at(w, bx, by) !== '#' && !list.some((l) => l.x === bx && l.y === by)) list.push({ ...list.at(-1), x: bx, y: by });
  }
  return list;
}
export const angleTo = (p, to) => Math.atan2(to.y - p.y, to.x - p.x);

/** Whom a bomb with a sensor follows: the rival its owner picked, or else the one closest to where it goes. */
function targetOf(w, seat, to) {
  const near = (o) => Math.hypot(o.x - to.x, o.y - to.y);
  const fits = (o) => o?.alive && !friends(w, seat, o.seat) && canSee(w, w.players[seat], o);
  if (fits(w.players[to.target])) return to.target;
  return w.players.filter((o) => fits(o) && near(o) < HOMING.find).sort((a, b) => near(a) - near(b))[0]?.seat ?? -1;
}

function shoot(w, seat, to) {
  const p = w.players[seat];
  const { rocket = false, roll = false, pierce = false, fan = false, geyser = false, soft = 1, splash, round = false, damage, cold, hops, crush, reload, gap, homing, cluster, whirl } = p.powers ? loaded(p, statsOf(p), to.target) : statsOf(p);
  p.rounds -= 1;
  p.fill = ticks(reload);
  p.load = p.rounds > 0 ? ticks(gap) : p.fill;
  p.aim = angleTo(p, to);
  const target = homing ? targetOf(w, seat, to) : -1;
  const pull = w.watch?.shot(seat); // only in the Hydrochamber somebody counts along
  for (const { x, y, time, wait } of landings(w, p, to)) {
    w.shots.push({ id: w.nextId, owner: seat, rocket, roll, pierce, soft, fx: p.x, fy: p.y, x, y, left: time + wait, time, splash, round, damage, cold, hops, crush, hop: false, cluster, whirl, ...(fan && { fan, spare: seat }), ...(geyser && { geyser }), ...(target >= 0 && { target, gx: x, gy: y }), ...(pull && { pull }) });
    w.nextId += 1;
  }
  p.charge = 0;
}
/** A bomb with a sensor turns towards its target. */
function follow(w, s) {
  const o = w.players[s.target];
  if (!(s.target >= 0) || (s.left <= HOMING.lock && !s.roll) || !o?.alive) return;
  const far = Math.hypot(o.x - s.gx, o.y - s.gy);
  const k = Math.min(1, ((HOMING.speed[s.splash] ?? HOMING.speed.at(-1)) * DT) / (far || 1));
  s.gx += (o.x - s.gx) * k;
  s.gy += (o.y - s.gy) * k;
  const [x, y] = [Math.round(s.gx), Math.round(s.gy)];
  if (at(w, x, y) !== '#') Object.assign(s, { x, y });
}

/** Where a bouncing bomb comes down the second time, or null if it has nowhere to go. */
export function hopOf(w, { fx, fy, x, y, hops }) {
  const far = Math.hypot(x - fx, y - fy);
  if (!hops || far < 0.5) return null;
  const [cx, cy] = landing(w, x, y, (x - fx) / far, (y - fy) / far, HOP.cells);
  return cx === x && cy === y ? null : { x: cx, y: cy, time: HOP.time };
}

/** The bombs that come out of one when it is down: it bounces on, and with a Splitter two small ones jump to its sides. `tag` says where water comes from that is not the shot itself. */
export function afterOf(w, shot) {
  const { x, y, fx, fy } = shot;
  const list = [];
  const jump = (to, more) => list.push({ ...shot, fx: x, fy: y, x: to.x, y: to.y, left: HOP.time, time: HOP.time, hop: true, roll: false, cluster: false, ...more });
  const on = hopOf(w, shot);
  if (on) jump(on, { tag: 'bounce', hops: shot.hops - 1, ...(shot.target >= 0 && { gx: on.x, gy: on.y }) });
  const far = Math.hypot(x - fx, y - fy);
  if (!shot.cluster || far < 0.5) return list;
  for (const side of [-1, 1]) {
    const [cx, cy] = landing(w, x, y, (-(y - fy) / far) * side, ((x - fx) / far) * side, Math.max(SMALL.least, shot.splash + 1));
    if (cx !== x || cy !== y) jump({ x: cx, y: cy }, { tag: 'cluster', left: SMALL.time, time: SMALL.time, hops: 0, splash: 0, round: false, damage: Math.max(1, shot.damage - 1), rocket: false, pierce: false, fan: false, geyser: false, target: -1, whirl: false });
  }
  return list;
}
/** The splash takes everyone near along to its middle. */
function suckIn(w, { owner, x, y, fx, fy, splash, fan }) {
  const [mx, my] = fan ? [(fx + x) / 2, (fy + y) / 2] : [x, y];
  for (const o of w.players) {
    if (!o?.alive || o.safe || o.big || o.huge || o.cover === 2 || (o.kind && !o.pace) || knows(o, 'unmoved') || friends(w, owner, o.seat) || Math.hypot(o.x - mx, o.y - my) > splash + WHIRL.near) continue;
    for (const [axis, to] of [['x', mx], ['y', my]]) if (o[axis] !== to) slide(w, o, axis, Math.sign(to - o[axis]), Math.min(WHIRL.pull, Math.abs(to - o[axis])));
  }
}

export function change(w, i, c) {
  w.grid[i] = c;
  w.version += 1;
}

function hitBox(w, i, { damage, crush = 0 }) {
  const left = (Number(w.grid[i]) || 1) - damage - crush; // a plain box is an x
  const drop = left > 0 ? '' : dropOf(w, crush);
  change(w, i, left > 0 ? String(left) : drop || '.');
  if (drop) w.lying.set(i, DROP_TIME);
}
function dropOf(w, crush) {
  let luck = w.random() / Math.max(...w.players.map((p) => (p ? (knows(p, 'eye') ? 1.35 : 1) * 1.2 ** sumOf(p.traits).luck : 1))) / (crush ? 2 : 1);
  for (const sign of w.drops) {
    if (sign === 'l' && comesBack(w.map)) continue; // everyone stands up again there anyway
    if ((luck -= DROPS[sign].chance) < 0) return sign;
  }
  return '';
}
/** Whoever walks over something takes it, unless it is of no use to them. The gang of the story leaves it alone. */
export const wantsDrop = (p, sign) => !p.kind && (sign === 'h' ? p.hearts < p.most : sign === 'o' ? !p.bubble : sign === 'l' ? !p.lives : sign === 's' ? !(p.swift > SWIFT.time) : sign === 'p' && !p.perk);
function pickUp(w, p) {
  const [mx, my] = cellOf(p);
  if (knows(p, 'sticky')) for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) take(w, p, mx + dx, my + dy);
  else take(w, p, mx, my);
}
/** How much longer what they find lasts. */
const longer = (p) => (knows(p, 'stretch') ? 1.5 : 1) * 1.25 ** sumOf(p.traits).last;
function take(w, p, x, y) {
  const twice = knows(p, 'jackpot') ? 2 : 1;
  const sign = at(w, x, y);
  if (!isDrop(sign) || !wantsDrop(p, sign)) return;
  if (sign === 'h') p.hearts = Math.min(p.most, p.hearts + (knows(p, 'pockets') ? 2 : 1) * twice);
  if (sign === 'o') p.bubble = twice;
  if (sign === 'l') p.lives = twice;
  if (sign === 's') p.swift = Math.round(SHOES * longer(p) * twice);
  if (sign === 'p') {
    const fresh = SURPRISES.filter((id) => !p.ammo.includes(id));
    p.perk = { id: fresh[Math.floor(w.random() * fresh.length)] ?? 'power', left: Math.round(PERK_TIME * longer(p) * twice) };
    p.ammo.push(p.perk.id);
  }
  change(w, y * w.wide + x, '.');
}
/** What is loaded, without what lasts only a moment. */
export const ownAmmo = ({ ammo, perk }) => ammo.filter((_, i) => !perk || i !== ammo.lastIndexOf(perk.id));
function endPerk(p) {
  if (!p.perk) return;
  p.ammo = ownAmmo(p);
  p.perk = null;
}
function clearDrops(w) {
  for (const [i, left] of w.lying) {
    if (left > 1 && isDrop(w.grid[i])) { w.lying.set(i, left - 1); continue; }
    w.lying.delete(i);
    if (isDrop(w.grid[i])) change(w, i, '.');
  }
}
export const inRush = (w) => isSiege(w.map) && seconds(w) >= SIEGE.rush;
function hitTower(w, team, damage) {
  const core = w.cores?.[team];
  if (!core || core.safe || w.over !== null) return;
  core.hearts = Math.max(0, core.hearts - damage * (inRush(w) ? 2 : 1));
  core.safe = TOWER_SAFE;
}

function hitChest(w, i, { owner, damage }) {
  w.chest = Math.max(0, w.chest - damage);
  if (w.chest) return;
  change(w, i, '.');
  w.chests[teamOf(owner)] += 1;
}
/** The chest comes back after a while, as soon as nobody stands there. */
function placeChest(w) {
  const since = seconds(w) - CHEST.first;
  const i = (w.grid.length - 1) / 2;
  if (!isSiege(w.map) || since < 0 || w.chest || since < w.chestAt) return;
  const [x, y] = [i % w.wide, Math.floor(i / w.wide)];
  if (w.players.some((p) => p?.alive && Math.hypot(p.x - x, p.y - y) < 1)) return;
  w.chest = CHEST.hits;
  w.chestAt = since + CHEST.every;
  change(w, i, 'T');
}

/** A bomb comes down: water everywhere, boxes break, and it may bounce on. */
export function burst(w, shot) {
  const { owner, damage, soft = 1, cold } = shot;
  const cells = splashOf(w, shot);
  if (w.players[owner]?.powers) landed(w, w.players[owner], shot);
  if (shot.whirl && w.over === null) suckIn(w, shot);
  const next = afterOf(w, shot);
  const towers = new Set();
  for (const { x, y, sides } of cells) {
    const i = y * w.wide + x;
    const old = w.blasts.get(i);
    w.blasts.set(i, { left: BLAST, sides: old?.left === BLAST ? old.sides | sides : sides, wet: [{ owner, damage, cold, spare: shot.spare ?? -1, ...(shot.wild && { wild: true }), ...(shot.extra && { extra: true }), ...(w.watch && { from: shot }) }, ...(old?.wet ?? [])] }); // newest first
    if (isBox(w.grid[i])) hitBox(w, i, shot);
    else if (w.grid[i] === 'T') hitChest(w, i, shot);
    const team = towerAt(w, x, y);
    if (team >= 0 && team !== teamOf(owner)) towers.add(team);
  }
  for (const team of towers) hitTower(w, team, damage * soft);
  for (const s of next) { w.shots.push({ ...s, id: w.nextId }); w.nextId += 1; }
}

/** Now and then a box comes back where one was, so there is always something to hide behind. */
function growBox(w) {
  if (w.tick % GROW.every || tideNow(w).rings || w.trip) return;
  if (w.boxes.filter((i) => isBox(w.grid[i])).length >= w.boxes.length * GROW.upTo) return;
  const free = w.boxes.filter((i) => w.grid[i] === '.' && !w.players.some((p) => p?.alive && Math.hypot(p.x - (i % w.wide), p.y - Math.floor(i / w.wide)) < GROW.away));
  if (free.length) change(w, free[Math.floor(w.random() * free.length)], 'x');
}

/** Whoever has an extra life gets up with half of their hearts. */
function standsUp(p) {
  if (!p.lives) return false;
  Object.assign(p, { lives: p.lives - 1, hearts: Math.ceil(p.most / 2), safe: BACK_SAFE });
  return true;
}
function knockOut(w, p, by) {
  endPerk(p);
  p.bubble = 0;
  p.lost += Math.max(0, p.hearts);
  Object.assign(p, { alive: false, outAt: w.tick, by, hearts: 0, wish: null, moving: false, aim: null, back: isSiege(w.map) ? ticks(SIEGE.back) : isCrown(w.map) ? ticks(CROWN.back) : 0 });
}

/** Whoever was knocked out starts again at their own place. */
function comeBack(w, p) {
  p.back -= 1;
  if (p.back > 0) return;
  const [x, y] = p.home;
  Object.assign(p, { alive: true, x, y, dir: 3, hearts: p.most, load: 0, fill: 0, charge: 0, rounds: statsOf(p).mag, rush: 0, wind: 0, cold: 0, safe: BACK_SAFE, outAt: null, back: 0 });
}

/** Where a rolling bomb is now. */
export const rollAt = ({ fx, fy, gx, gy, x: cx, y: cy, left, time }) => { const [x, y] = [gx ?? cx, gy ?? cy]; const k = 1 - Math.max(0, left) / time; return { x: fx + (x - fx) * k, y: fy + (y - fy) * k }; };
/** A rolling bomb smashes boxes, and stops early at a rival, or at a tough box. */
function meets(w, s) {
  const now = rollAt(s);
  const [x, y] = cellOf(now);
  if (isBox(at(w, x, y))) hitBox(w, y * w.wide + x, s);
  const foe = w.players.some((p, seat) => p?.alive && !friends(w, s.owner, seat) && Math.hypot(p.x - now.x, p.y - now.y) < 0.6);
  if (!foe && isFree(w, x, y, w.players[s.owner])) return false;
  Object.assign(s, { x, y });
  return true;
}

/** Is this player on the 3 by 3 cells in the middle? */
export const onHill = (w, p) => Math.max(Math.abs(Math.round(p.x) - (w.wide - 1) / 2), Math.abs(Math.round(p.y) - (w.tall - 1) / 2)) <= 1;
/** The first on the hill wears the crown until they leave it or are knocked out. Every second of that is a point. */
function crownThem(w) {
  if (seconds(w) < CROWN.open) return;
  const there = w.players.filter((p) => p?.alive && onHill(w, p));
  if (!there.some((p) => p.seat === w.crown.king)) w.crown.king = there.length ? there[Math.floor(w.random() * there.length)].seat : -1;
  if (w.crown.king >= 0) w.crown.points[w.crown.king] += 1;
}
export const pointsOf = (w, seat) => Math.floor(w.crown.points[seat] * DT + 1e-6);

/** Nothing hurts during a dash, and some boots leave a bomb behind. */
function startDash(w, p, from) {
  p.safe = Math.max(p.safe, DASH.safe);
  if (p.powers) dashed(w, p, from);
  if (!statsOf(p).wake || w.over !== null) return;
  const [x, y] = cellOf(from);
  w.shots.push({ id: w.nextId, owner: p.seat, handless: true, rocket: false, roll: false, pierce: false, soft: 1, fx: x, fy: y, x, y, left: ticks(0.35), time: ticks(0.35), splash: 1, round: true, damage: statsOf(p).damage, cold: false, hops: 0, hop: false, spare: p.seat, tag: 'wake' });
  w.nextId += 1;
}

/**
 * Some of the gang in the story are covered: 1 has an umbrella in front, 2 cannot be hurt at all right now, and 3 is only hard to see.
 * What counts for the umbrella is where the one who shot stands.
 */
function covers(w, p, { owner }) {
  if (p.cover !== 1) return p.cover === 2;
  const by = w.players[owner];
  if (!by) return false;
  const [dx, dy] = p.aim === null ? DIRS[p.dir] : [Math.cos(p.aim), Math.sin(p.aim)];
  return (by.x - p.x) * dx + (by.y - p.y) * dy > Math.hypot(by.x - p.x, by.y - p.y) * 0.25;
}

/** The cells where water reaches this player: their own, and for a boss as big as in a duel also those beside it. A giant has all nine. */
function under(w, p) {
  const [x, y] = cellOf(p);
  if (p.huge) return [-1, 0, 1].flatMap((dy) => [-1, 0, 1].flatMap((dx) => (inside(w, x + dx, y + dy) ? [(y + dy) * w.wide + x + dx] : [])));
  return p.big ? DIRS.flatMap(([dx, dy]) => (inside(w, x + dx, y + dy) ? [(y + dy) * w.wide + x + dx] : [])) : [y * w.wide + x];
}
/** Somebody loses hearts: `hit` is { owner, damage, cold, safe }. */
export function hurt(w, seat, hit) {
  const p = w.players[seat];
  const hero = hit.owner !== seat && w.players[hit.owner]?.powers ? w.players[hit.owner] : null;
  if (hero) hit = harder(w, hero, p, hit);
  if (p.powers && shrugs(p)) { p.safe = safeFor(p); return; }
  if (p.bubble) { Object.assign(p, { bubble: p.bubble - 1, safe: safeFor(p) }); return; }
  lose(w, p, hit);
  if (hero) followUp(w, hero, p, hit);
}
function lose(w, p, hit) {
  const { seat } = p;
  const took = Math.min(p.hearts, hit.damage);
  p.lost += took;
  w.watch?.hit(p, hit, took);
  if (hit.owner !== seat && w.players[hit.owner]) w.players[hit.owner].dealt += took;
  p.hearts -= hit.damage;
  p.safe = hit.safe ?? (p.big ? (w.wave?.sweep?.k === 'rest' ? WEARY : BIG_SAFE) : p.kind ? KIND_SAFE : safeFor(p));
  if (hit.cold) p.cold = Math.round(coldFor(p) * 1.3 ** sumOf(w.players[hit.owner]?.traits).cold);
  if (p.hearts > 0 || standsUp(p)) return;
  knockOut(w, p, hit.owner);
  if (hit.owner === seat || hit.owner < 0) return;
  const by = w.players[hit.owner];
  if (!by) return;
  by.kos += 1;
  if (by.alive && by.hearts > 0 && statsOf(by).heals) by.hearts = Math.min(by.most, by.hearts + 1);
}
takeRules({ at, cellOf, friends, hurt, slide, splashOf });
/** Puts something to find on the floor. */
export function lay(w, i, sign) { change(w, i, sign); w.lying.set(i, DROP_TIME); }

/**
 * One tick. Each input is { dir, also, dash, aim, target, fire }, a list of them to catch up after a delay, or null
 * when nothing has arrived, which leaves that player where they are. `aim` is the place they point at,
 * if any, and `target` the seat they picked.
 */
export function step(w, inputs) {
  w.tick += 1;
  if (w.tick < 0) return;
  for (const [i, blast] of w.blasts) {
    blast.left -= 1;
    if (blast.left <= 0) w.blasts.delete(i);
  }

  w.players.forEach((p, seat) => {
    if (p?.back && w.over === null) comeBack(w, p);
    if (!p?.alive) return;
    for (const key of ['safe', 'cold', 'load']) p[key] = Math.max(0, p[key] - 1);
    if (p.fill > 0 && (p.fill -= 1) === 0) p.rounds = statsOf(p).mag;
    if (GUNS[p.gun].charge && !p.load && p.charge < MOST_CHARGE) p.charge += 1;
    if (p.frozen) { p.frozen -= 1; p.moving = false; p.wish = null; return; }
    const rushes = p.rush > 0;
    for (const { dir, also, dash = 0, aim, target = -1, fire } of [inputs[seat] ?? []].flat()) {
      const from = { x: p.x, y: p.y, wind: p.wind };
      move(w, p, dir, also, dash);
      if (p.wind > from.wind) startDash(w, p, from);
      p.aim = aim ? angleTo(p, aim) : null;
      if (aim && fire) p.wish = { x: aim.x, y: aim.y, target, left: EARLY };
    }
    if (p.powers && w.over === null) tickPowers(w, p, rushes && !p.rush);
    pickUp(w, p);
    const dances = p.ammo.length && w.over === null ? statsOf(p).rains : 0;
    if (dances) { // it rains as soon as somebody is there
      p.dance = (p.dance ?? 0) + 1;
      if (p.dance >= DANCE / dances && rainOn(w, p)) p.dance = 0;
    }
    if (p.perk && (p.perk.left -= 1) <= 0) endPerk(p);
    if (!p.wish || w.over !== null) return;
    if (!p.load) { shoot(w, seat, p.kind && w.patches ? fooled(w, p, p.wish) : p.wish); p.wish = null; } else if ((p.wish.left -= 1) <= 0) p.wish = null;
  });

  for (const core of w.cores ?? []) core.safe = Math.max(0, core.safe - 1);
  const flying = w.shots;
  w.shots = [];
  for (const s of flying) {
    s.left -= 1;
    follow(w, s);
    if (s.left > 0 && !(s.roll && meets(w, s))) w.shots.push(s); else burst(w, s);
  }

  if (w.over === null) {
    const hero = w.players.find((p) => p?.powers);
    if (hero) patches(w, hero);
    // Look at everyone before anyone is out, so two players can go in the same moment.
    const hits = w.players.map((p, seat) => {
      if (!p?.alive || p.safe) return null;
      const wet = under(w, p).flatMap((i) => w.blasts.get(i)?.wet ?? []).filter((o) => (o.wild || !mates(w, o.owner, seat)) && o.spare !== seat && !covers(w, p, o)); // water from a mate is harmless
      if (wet.length) return wet.reduce((a, b) => (b.damage > a.damage ? b : a));
      if (runsOver(w, p) && !p.flies) return { owner: -1, damage: 1, safe: SAFE };
      return isFlooded(w, Math.round(p.y) * w.wide + Math.round(p.x)) ? { owner: -1, damage: 1, safe: SOAK } : null;
    });
    hits.forEach((hit, seat) => { if (hit && w.players[seat].alive) hurt(w, seat, hit); }); // one hit may jump on to somebody else
    flood(w);
    changeMap(w);
    growBox(w);
    clearDrops(w);
    placeChest(w);
    if (w.crown) crownThem(w);
    if (w.trip) travel(w);
    const end = w.until ? w.until : w.trip ? TRIP.time : isSiege(w.map) ? SIEGE.time : w.crown ? CROWN.time : TIDE.start + tideOf(0, w.wide).last * TIDE.every + TIDE.end;
    const won = w.trip ? w.trip.done : w.crown ? w.players.some((p, seat) => p && pointsOf(w, seat) >= CROWN.points) : sidesLeft(w).size <= 1;
    if (!w.wave && (won || seconds(w) >= end)) w.over = w.tick; // waves end when arcade-waves.js says so
  }
}

/** Who is still in: the seats, or in a team game the teams. In Core Siege: those whose tower stands. */
export const sidesLeft = (w) => new Set(isSiege(w.map)
  ? w.cores.flatMap((core, team) => (core.hearts > 0 ? [team] : []))
  : w.players.flatMap((p, seat) => (p?.alive ? [w.teams ? teamOf(seat) : seat] : [])));

/** The team that is ahead in Core Siege: more hearts on its tower, then more knockouts. -1 when they are even. */
export function siegeLead(w) {
  const score = [0, 1].map((team) => w.cores[team].hearts * 1000 + w.players.reduce((sum, p, seat) => sum + (p && teamOf(seat) === team ? p.kos : 0), 0));
  return score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
}

function flood(w) {
  const { rings } = tideNow(w);
  if (!rings || w.grid[((w.tall - 1) / 2) * w.wide + rings - 1] === '~') return; // this ring is in already
  for (let i = 0; i < w.grid.length; i += 1) {
    if (ringOf(i % w.wide, Math.floor(i / w.wide), w) < rings) w.grid[i] = '~';
  }
  w.version += 1;
  for (const p of w.players) if (p?.alive && at(w, ...cellOf(p)) === '~') { if (w.wave) fallIn(w, p); else knockOut(w, p, -1); }
}

/** Clears a cell and puts something else there. */
function become(w, i, c) {
  change(w, i, c);
}
/** Gates shut like walls, but never on anybody. Ice breaks into open water, and freezes again. */
function changeMap(w) {
  const s = surpriseNow(w);
  const kind = mapOf(w.map).surprise?.kind;
  if ((kind !== 'gates' && kind !== 'ice') || tideNow(w).rings) return;
  const shut = kind === 'gates' ? '#' : '~';
  const now = s?.on ? surpriseCells(w.map, s.round) : NOWHERE;
  mapOf(w.map).surprise.cells.forEach((_, n) => { for (const i of surpriseCells(w.map, n)) if (w.grid[i] === shut && !now.has(i)) change(w, i, '.'); });
  for (const i of now) {
    if (w.grid[i] === shut || (kind === 'gates' && w.players.some((p) => p?.alive && Math.hypot(p.x - (i % w.wide), p.y - Math.floor(i / w.wide)) < 1))) continue;
    become(w, i, shut);
  }
  if (kind === 'ice') for (const p of w.players) if (p?.alive && at(w, ...cellOf(p)) === '~') fallIn(w, p);
}
/** Into the cold water: that costs a heart, and you climb out at the nearest free cell. */
export function fallIn(w, p) {
  if (p.flies) return;
  if (!p.safe) {
    p.lost += 1;
    p.hearts -= 1;
    Object.assign(p, { safe: safeFor(p), cold: w.trip ? 0 : coldFor(p) }); // nobody runs from the water with cold feet
    if (p.hearts <= 0 && !standsUp(p)) { knockOut(w, p, -1); return; }
  }
  const far = (i) => Math.hypot(p.x - (i % w.wide), p.y - Math.floor(i / w.wide));
  const free = w.grid.flatMap((c, i) => (isFree(w, i % w.wide, Math.floor(i / w.wide), p) ? [i] : []));
  if (!free.length) return;
  const i = free.reduce((a, b) => (far(b) < far(a) ? b : a));
  Object.assign(p, { x: i % w.wide, y: Math.floor(i / w.wide) });
}

/** Where to go now on a trip: a list of cells, or none while the gang has to be knocked out first. */
export function wayOf(w) {
  const { open } = w.trip;
  const by = TRIPS[w.map].gates[open];
  if (by === 'foes') return [];
  return by === 'valve' ? signs[`${w.map}V${open}`] ??= cellsOf(w.map, 'V').filter((i) => partOf(w.map, i % w.wide) === open) : cellsOf(w.map, 'E');
}
/** A trip: gates open one after the other, a valve is turned by standing on it, and with the last gate the water comes. */
function travel(w) {
  const t = w.trip;
  const { gates, water } = TRIPS[w.map];
  const [me] = w.players;
  const on = (i, far) => me.alive && Math.hypot(me.x - (i % w.wide), me.y - Math.floor(i / w.wide)) < far;
  const by = gates[t.open];
  if (by === 'valve' && on(wayOf(w)[0], 0.8)) t.valve += 1;
  if (by === 'foes' ? !w.players.some((p, seat) => p?.alive && seat && partOf(w.map, p.home[0]) === t.open) : by && t.valve >= TRIP.valve) {
    const column = gateColumns(w.map)[t.open];
    for (const i of cellsOf(w.map, 'G')) if (i % w.wide === column) change(w, i, '.');
    t.open += 1;
    t.valve = 0; // for the next one
    if (me.alive) me.hearts = Math.min(me.most, me.hearts + TRIP.rest);
    if (t.open === gates.length) t.water = water;
  }
  if (t.water >= 0) {
    if (t.hold) t.hold -= 1; else t.water += (TRIP.speed + Math.max(0, me.x - t.water - TRIP.near) * TRIP.hurry) * DT;
    for (let i = 0; i < w.grid.length; i += 1) if (i % w.wide <= t.water && w.grid[i] !== '~') become(w, i, '~');
    for (const p of w.players) if (p?.alive && at(w, ...cellOf(p)) === '~') { if (p === me) { fallIn(w, p); t.hold = TRIP.hold; } else knockOut(w, p, -1); }
  }
  if (cellsOf(w.map, 'E').some((i) => on(i, 0.7))) t.done = true;
}

/** Best first: who held the crown longest, or stayed in longest, then who knocked out more. Equal players share a place, and so does a team. */
export function ranking(w) {
  if (isSiege(w.map)) {
    const lead = siegeLead(w);
    return w.players.flatMap((p, seat) => (p ? [{ seat, kos: p.kos, place: lead < 0 || teamOf(seat) === lead ? 1 : 2 }] : [])).sort((a, b) => a.place - b.place || teamOf(a.seat) - teamOf(b.seat) || b.kos - a.kos);
  }
  if (w.crown) {
    const list = w.players.flatMap((p, seat) => (p ? [{ seat, kos: p.kos, points: pointsOf(w, seat) }] : [])).sort((a, b) => b.points - a.points || b.kos - a.kos);
    return list.map((o) => ({ ...o, place: 1 + list.filter((q) => q.points > o.points || (q.points === o.points && q.kos > o.kos)).length }));
  }
  const all = w.players.flatMap((p, seat) => (p ? [{ seat, kos: p.kos, out: p.outAt ?? 1e7 }] : []));
  const list = all.map((o) => {
    const side = w.teams ? all.filter((m) => teamOf(m.seat) === teamOf(o.seat)) : [o];
    return { ...o, score: Math.max(...side.map((m) => m.out)) * 100 + side.reduce((sum, m) => sum + m.kos, 0) };
  });
  list.sort((a, b) => b.score - a.score || (w.teams ? teamOf(a.seat) - teamOf(b.seat) || b.kos - a.kos : 0));
  return list.map(({ seat, kos, score: s }) => ({ seat, kos, place: 1 + (w.teams ? Number(list[0].score > s) : list.filter((o) => o.score > s).length) }));
}

// ---------- over the wire ----------

const round = (n) => Math.round(n * 1e4) / 1e4;
const lateLast = (ids, late) => [...ids.filter((id) => !late.includes(id)), ...late]; // older apps count on the numbers of the others
export const GUN_IDS = lateLast(Object.keys(GUNS), LATE.guns);
export const AMMO_IDS = lateLast([...Object.keys(AMMO), ...Object.keys(PERKS)], LATE.ammo).toSpliced(2, 0, 'lucky'); // an ammo that is gone: older apps still count it
const KINDS = ['rocket', 'roll', 'pierce', 'fan', 'geyser']; // or none of them
const TRAIT_IDS = Object.keys(TRAITS);
/** One bit for each of the open traits. Those of a class are a list of their own, because older apps do not know them. */
const packTraits = (p) => (p.traits ?? []).reduce((sum, id) => sum + (OPEN_TRAITS.includes(id) ? 2 ** TRAIT_IDS.indexOf(id) : 0), 0);
/** What few players have, at the end of their list. */
function packExtras(p) {
  const traits = packTraits(p);
  const charge = GUNS[p.gun].charge ? p.charge : 0;
  const more = p.powers || p.swift || charge;
  const found = p.lives || p.bubble || p.perk || traits || more;
  return [...(p.kind || found ? [p.kind ?? 0, p.fuse ?? 0, p.cover ?? 0] : []), ...(found ? [p.lives, p.bubble, p.perk?.left ?? 0] : []), ...(traits || more ? [traits] : []), ...(more ? [p.traits.flatMap((id) => (OPEN_TRAITS.includes(id) ? [] : [TRAIT_IDS.indexOf(id)])), p.swift] : []), ...(charge ? [charge] : [])];
}
export function pack(w) {
  return {
    tick: w.tick,
    over: w.over,
    players: w.players.map((p) => p && [
      p.alive ? 1 : 0, round(p.x), round(p.y), p.dir, p.moving ? 1 : 0, GUN_IDS.indexOf(p.gun), p.ammo.map((a) => AMMO_IDS.indexOf(a)), p.hearts, p.aim === null ? null : Math.round(p.aim * 100) / 100, p.load, p.safe, p.cold, p.by, p.kos, 0, p.back, p.most, p.rounds, p.fill, p.wind, p.rush, p.way, ...packExtras(p),
    ]),
    cores: w.cores?.map((core) => core.hearts) ?? null,
    crown: w.crown && [w.crown.king, ...w.crown.points],
    trip: w.trip && [w.trip.open, w.trip.valve, round(w.trip.water), w.trip.done ? 1 : 0],
    chest: w.chest,
    chests: w.chests,
    shots: w.shots.map((s) => [s.id, s.owner, KINDS.findIndex((kind) => s[kind]), round(s.fx), round(s.fy), s.x, s.y, s.left, s.time, s.splash, s.round ? 1 : 0, s.cold ? 1 : 0, s.hop ? 1 : 0, s.handless ? 1 : 0, ...(s.target >= 0 ? [round(s.gx), round(s.gy), s.target] : [])]),
    wave: w.wave ? packWave(w) : null,
    ...packPowers(w),
    ...(w.wave?.bullets?.length && { bullets: w.wave.bullets.map((b) => [Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.vx * 100), Math.round(b.vy * 100), b.wait]) }),
    blasts: [...w.blasts].map(([i, b]) => [i, b.sides, b.left, b.wet[0].cold ? 1 : 0]),
  };
}
export function unpack(s) {
  return {
    tick: s.tick,
    over: s.over,
    ...unpackPowers(s),
    players: s.players.map((p, seat) => p && {
      seat,
      alive: !!p[0], x: p[1], y: p[2], dir: p[3], moving: !!p[4], gun: GUN_IDS[p[5]], ammo: p[6].map((a) => AMMO_IDS[a]), hearts: p[7], aim: p[8], load: p[9], safe: p[10], cold: p[11], by: p[12], kos: p[13], back: p[15], most: p[16] ?? HEARTS, rounds: p[17] ?? 1, fill: p[18] ?? 0, wind: p[19] ?? 0, rush: p[20] ?? 0, way: p[21] ?? 0, kind: p[22], fuse: p[23] ?? 0, cover: p[24] ?? 0, lives: p[25] ?? 0, bubble: p[26] ?? 0, perk: p[27] ?? 0, traits: [...(p[28] ? OPEN_TRAITS.filter((_, i) => p[28] & (1 << i)) : []), ...(p[29] ?? []).map((i) => TRAIT_IDS[i])], swift: p[30] ?? 0, charge: p[31] ?? 0,
    }),
    cores: s.cores?.map((hearts) => ({ hearts })) ?? null,
    crown: s.crown && { king: s.crown[0], points: s.crown.slice(1) },
    trip: s.trip ? { open: s.trip[0], valve: s.trip[1], water: s.trip[2], done: !!s.trip[3] } : null,
    chest: s.chest,
    chests: s.chests,
    shots: s.shots.map(([id, owner, kind, fx, fy, x, y, left, time, splash, wide, cold, hop, handless, gx, gy, target = -1]) => ({ id, owner, rocket: kind === 0, roll: kind === 1, pierce: kind === 2, fan: kind === 3, geyser: kind === 4, fx, fy, x, y, left, time, splash, round: !!wide, cold: !!cold, hop: !!hop, handless: !!handless, gx, gy, target })),
    wave: s.wave ?? null,
    bullets: (s.bullets ?? []).map(([x, y, vx, vy, wait]) => ({ x: x / 100, y: y / 100, vx: vx / 100, vy: vy / 100, wait })), // cells, and cells a second
    blasts: s.blasts.map(([i, sides, left, cold]) => ({ i, sides, left, cold: !!cold })),
  };
}
/** Which wave it is, how many are still to come or standing, and the rewards to choose from. */
const packWave = ({ wave: v, players }) => ({ variant: v.variant, n: v.n, phase: v.phase, left: v.list.length + players.filter((p, seat) => p?.alive && teamOf(seat) === 1).length, cards: v.cards, cleared: v.cleared, kos: v.kos, points: v.points, time: v.time, ...(v.gust && { gust: v.gust }), ...(v.tide && { tide: v.tide }), ...(v.tale && { tale: v.tale }), ...(v.duel && { duel: v.grand ? 2 : 1 }), ...(v.sweep && { sweep: packSweep(v.sweep) }) });
/** What only changes now and then: the grid. Older apps still expect lists of what players built, and a number of bricks for each player above. */
export const packBoard = (w) => ({ map: w.map, wide: w.wide, tall: w.tall, left: w.left, grid: w.grid.join(''), walls: [], roofs: [] });
export const unpackBoard = ({ map, wide, tall, left, grid }) => ({ map, wide, tall, left, grid });
