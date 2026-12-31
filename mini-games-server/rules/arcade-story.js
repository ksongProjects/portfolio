// The story of Puddle Kings: one person against the Dust Gang, level by level.
// The server decides who won and which stars it earned; the browser tells the story around it.
import { isCrown, isSiege, isTrip, ranking, seconds, sidesLeft, siegeLead, teamOf } from './arcade.js';

/**
 * Everyone who speaks or fights. `seat` gives them their colour and their side: you are 0, your friends are 1 and 2,
 * the gang is 3 to 5. `hat` is drawn on their head, see arcade-draw.js.
 */
export const CAST = {
  pebble: { name: 'Pebble', seat: 1 },
  granny: { name: 'Granny Gush', seat: 2, hat: 'crown' },
  crumb: { name: 'Crumb', seat: 3 },
  baron: { name: 'Baron Parch', seat: 4, hat: 'baron' },
  twig: { name: 'Twig', seat: 5 },
  dot: { name: 'Dot', seat: 2 }, // listens to the tale, and has questions
  mirage: { name: 'Mirage', seat: 4, kind: 'mirage' },
  thirst: { name: 'The Thirst', seat: 5, kind: 'thirst' },
  pip: { name: 'Pip', seat: 5, kind: 'pip' },
  plug: { name: 'Professor Plug', seat: 3, kind: 'plug' },
};

export const CHAPTERS = [{ id: 'dry', name: 'The Gang’s Version', about: 'The same days, told by the two who carried the buckets' }];

/**
 * map: where, which also decides the rules; foes and friends: who plays, how good they are ('easy', 'normal', 'hard'), what they carry
 * and how many hearts they have; gang: the foes do not hurt each other; until: seconds you must stay in;
 * lend: a weapon for this level instead of your own; stars: two more things to do besides winning;
 * trip: a long level beside the others, open once the level it names is won;
 * scene: what is said before, and after: once you have won, a list of lines as well.
 * Twig and Crumb tell all of this, so it may differ from what Pebble says in arcade-tale.js.
 */
export const STORY = [
  {
    id: 'dry-1', chapter: 'dry', name: 'First splash', map: 'town', goal: 'Knock out Twig',
    foes: { twig: { level: 'easy', hearts: 2 } },
    stars: [{ kind: 'fast', n: 60 }, { kind: 'safe', n: 1 }],
    scene: [
      ['crumb', 'Pebble is getting a blanket. Quick, sit down!'],
      ['twig', 'Now WE tell it. The way it really was.'],
      ['dot', 'But you were the THIEVES!'],
      ['twig', 'I was at the back, with the bucket. And then YOU came.'],
    ],
    after: [
      ['twig', 'I was not knocked out. I lay down.'],
      ['crumb', 'And your bucket had a hole. It dripped all the way down the street.'],
    ],
  },
  {
    id: 'dry-2', chapter: 'dry', name: 'Sticky fingers', map: 'candy', goal: 'Knock out Twig and Crumb',
    foes: { twig: { level: 'easy' }, crumb: { level: 'easy' } },
    stars: [{ kind: 'fast', n: 75 }, { kind: 'safe', n: 2 }],
    scene: [
      ['crumb', 'So I walked behind him with a mop.'],
      ['twig', 'But you followed us anyway. Into the candy shop.'],
      ['crumb', 'We both threw at you. I mostly hit Twig.'],
    ],
    after: [
      ['crumb', 'The boss had seen the drips, too. He asked who it was.'],
      ['twig', 'Everybody looked at Dusty. Dusty was not even there that day.'],
    ],
  },
  {
    id: 'dry-3', chapter: 'dry', name: 'Hide and squeak', map: 'corn', goal: 'Stay in for 45 seconds', until: 45, gang: true,
    foes: { twig: { level: 'easy', hearts: 2 }, crumb: { level: 'easy', hearts: 2 }, baron: { level: 'easy', name: 'Dusty', hat: '', hearts: 2 } },
    stars: [{ kind: 'safe', n: 2 }, { kind: 'kos', n: 1 }],
    scene: [
      ['crumb', 'So he sent all three of us into the corn, to catch you.'],
      ['twig', 'In tall corn nobody sees anybody. And we give up quickly.'],
    ],
    after: [
      ['twig', 'I saw your boots. I did not say anything.'],
      ['crumb', 'You SAW them?'],
      ['twig', 'They looked friendly.'],
    ],
  },
  {
    id: 'dry-4', chapter: 'dry', name: 'Thin ice', map: 'ice', goal: 'Knock out Twig and Crumb', lend: { gun: 'blaster', ammo: [] },
    foes: { twig: { level: 'easy', ammo: ['ice'] }, crumb: { level: 'normal', ammo: ['ice'] } },
    stars: [{ kind: 'fast', n: 75 }, { kind: 'safe', n: 2 }],
    scene: [
      ['crumb', 'But you got away. So we had to guard the lake, with ice water.'],
      ['crumb', 'It makes you slow. I tested it. By accident.'],
      ['twig', 'And you had Granny’s old Triple Blaster. That was not fair.'],
    ],
    after: [
      ['crumb', 'I came home with wet socks. The boss HATES wet socks.'],
      ['twig', 'So he sent us to the beach, until we were dry.'],
    ],
  },
  {
    id: 'dry-5', chapter: 'dry', name: 'The stolen crown', map: 'beach', goal: 'Hold the crown for 30 seconds',
    foes: { twig: { level: 'easy' }, crumb: { level: 'easy' } },
    stars: [{ kind: 'fast', n: 75 }, { kind: 'safe', n: 4 }],
    scene: [
      ['twig', 'And on the beach I found a crown. It suited me.'],
      ['granny', 'That is MINE! Whoever wears it for half a minute rules the water.'],
      ['crumb', 'So everybody wanted it. Even I wanted it.'],
    ],
    after: [
      ['twig', 'I was a king, for a moment. Then it slid over my eyes.'],
      ['twig', 'But a king would not have to carry buckets for anybody.'],
    ],
  },
  {
    id: 'dry-6', chapter: 'dry', name: 'Pump it down', map: 'factory', goal: 'Knock out the whole shift', lend: { gun: 'rapid', ammo: [] },
    foes: { twig: { level: 'easy' }, crumb: { level: 'easy' }, baron: { level: 'easy', name: 'Dusty', hat: '' } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 2 }],
    scene: [
      ['crumb', 'But we did have to. Back to the factory, to the belts.'],
      ['twig', 'There went all the puddles of our town. I knew some of them.'],
      ['crumb', 'And you had found the thing that never stops squirting.'],
    ],
    after: [
      ['crumb', 'The boss counted his barrels. One was always empty.'],
      ['twig', 'And Dusty got no lemonade for a week. I could not drink mine, either.'],
    ],
  },
  {
    id: 'dry-7', chapter: 'dry', name: 'Knock on the gate', map: 'castle', goal: 'Destroy their water tower',
    friends: { pebble: { level: 'easy' }, granny: { level: 'normal', gun: 'bazooka' } },
    foes: { crumb: { level: 'normal', gun: 'blaster' }, twig: { level: 'easy' }, baron: { level: 'easy', name: 'Dusty', hat: '' } },
    stars: [{ kind: 'fast', n: 150 }, { kind: 'safe', n: 6 }],
    scene: [
      ['crumb', 'Then all of you stood at our gate. With a BAZOOKA.'],
      ['baron', 'In my tower is every last drop. Nobody touches it!'],
      ['twig', 'I guarded it. A little.'],
    ],
    after: [
      ['twig', 'And it rained puddles. On the castle, on the boss, on us.'],
      ['crumb', 'You laughed. I had not heard that for a long time.'],
      ['crumb', 'But then he pulled us both into his rocket.'],
    ],
  },
  {
    id: 'dry-8', chapter: 'dry', name: 'The last drop', map: 'moon', goal: 'Knock out Baron Parch', boss: 'baron',
    foes: { baron: { level: 'easy', hearts: 8, gun: 'bazooka' } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 2 }],
    scene: [
      ['baron', 'Somebody left a trail. From Main Street to my castle. WHO?'],
      ['twig', 'Me.'],
      ['crumb', 'No. ME.'],
      ['baron', 'Then you BOTH carry the crystal from now on. And who let the wet boots in?'],
    ],
    after: [
      ['twig', 'I made that hole myself. I wanted somebody to come.'],
      ['crumb', 'I know. I had the mop. I left every second drop.'],
      ['dot', 'And Dusty?'],
      ['twig', 'Dusty gets my lemonade. Every evening.'],
      ['pebble', 'Here is the blanket. Did I miss anything?'],
    ],
  },
  {
    id: 'dry-pipe', chapter: 'dry', name: 'Down the drain', map: 'pipe', goal: 'Get out at the other end', trip: 'dry-1', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'easy', hearts: 2, name: 'Dusty', hat: '' }, twig: { level: 'easy', hearts: 3 } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 3 }],
    scene: [
      ['crumb', 'The buckets left town through the old pipe. We shut the gates behind us.'],
      ['twig', 'Nobody got past us. Well. Not past ALL of us.'],
      ['crumb', 'And I told you not to touch the valve. So you did.'],
    ],
    after: [
      ['twig', 'The water ran past me, and it hummed a little.'],
      ['twig', 'I had missed that. I did not tell anybody.'],
    ],
  },
  {
    id: 'dry-field', chapter: 'dry', name: 'Through the corn', map: 'field', goal: 'Get out at the other end', trip: 'dry-3', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'normal', hearts: 3, name: 'Dusty', hat: '' }, twig: { level: 'normal', hearts: 3 } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 3 }],
    scene: [
      ['twig', 'We hid the water in an old tank, in the middle of the corn.'],
      ['crumb', 'It was GRANNY’S tank. She knew where the tap was.'],
      ['twig', 'You turned it. Then everybody ran. We did, too.'],
    ],
    after: [
      ['crumb', 'The whole field went pop. And you gave us some of it.'],
      ['twig', 'Nobody had ever given us some of it.'],
    ],
  },
  {
    id: 'dry-night', chapter: 'dry', name: 'Night shift', map: 'night', goal: 'Get out at the other end', trip: 'dry-6', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'normal', hearts: 3, name: 'Dusty', hat: '' }, twig: { level: 'hard', hearts: 3, gun: 'blaster' } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 3 }],
    scene: [
      ['crumb', 'Because of the empty barrel we worked at night, too.'],
      ['crumb', 'And the belt always took my sandwich away.'],
      ['twig', 'Two valves, and the second lets ALL the water out. I said that very loudly.'],
    ],
    after: [
      ['twig', 'I told the boss that it had evaporated.'],
      ['crumb', 'All of it? In one night?'],
      ['twig', 'He does not know much about water.'],
    ],
  },
  {
    id: 'dry-metro', chapter: 'dry', name: 'Mind the gap', map: 'metro', goal: 'Get out at the other end', trip: 'dry-7', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'normal', hearts: 3, name: 'Dusty', hat: '' }, twig: { level: 'normal', hearts: 3 } },
    stars: [{ kind: 'fast', n: 110 }, { kind: 'safe', n: 3 }],
    scene: [
      ['crumb', 'Before the rocket left, we hid the rest in the old metro.'],
      ['twig', 'When the rails blink, stand still. The trains are ALWAYS on time.'],
      ['crumb', 'And again there were valves. The boss never learns.'],
    ],
    after: [
      ['crumb', 'Then there was nothing left to guard.'],
      ['twig', 'So we sat down and watched the trains swim. That was our best evening.'],
    ],
  },
];

/** Who plays in which seat: { name, hat, level, gun … }. */
export function rolesOf({ friends, foes }) {
  const roles = [];
  for (const [who, role] of Object.entries({ ...friends, ...foes })) roles[CAST[who].seat] = { ...CAST[who], ...role };
  return roles;
}

export const levelNo = (id) => STORY.findIndex((l) => l.id === id);
const ROAD = STORY.filter((l) => !l.trip); // one after the other; trips lie beside it
export const nextOf = (id) => { const n = ROAD.findIndex((l) => l.id === id); return n < 0 ? null : ROAD[n + 1] ?? null; };
/** The first level is open to everyone, and each other one after a win in the one before. `story` holds the stars: { id: 1 to 3 }. */
export function isOpen(story, id) {
  const trip = STORY[levelNo(id)]?.trip;
  const n = ROAD.findIndex((l) => l.id === id);
  return n === 0 || (story[trip ?? ROAD[n - 1]?.id] ?? 0) > 0;
}
export const starsIn = (story) => STORY.reduce((sum, { id }) => sum + (story[id] ?? 0), 0);
export const PER_STAR = { gold: 30, xp: 30 }; // the first time you earn it

/** Did the player in this seat win the level? Ask once the game is over. */
export function wonLevel(w, seat, { until }) {
  if (until) return !!w.players[seat]?.alive;
  if (isTrip(w.map)) return w.trip.done;
  if (isSiege(w.map)) return siegeLead(w) === teamOf(seat);
  if (isCrown(w.map)) { const best = ranking(w).filter((o) => o.place === 1); return best.length === 1 && best[0].seat === seat; }
  const left = sidesLeft(w);
  return left.size === 1 && left.has(seat);
}
const GOALS = {
  fast: { text: (n) => `Win within ${n} seconds`, done: (w, p, n) => seconds(w) <= n },
  safe: { text: (n) => `Lose ${n === 1 ? 'one heart' : `${n} hearts`} at most`, done: (w, p, n) => p.lost <= n },
  kos: { text: (n) => (n === 1 ? 'Knock someone out' : `Knock out ${n}`), done: (w, p, n) => p.kos >= n },
};
export const goalText = ({ kind, n }) => GOALS[kind].text(n);
/** What was done: winning first, then the two other stars. Without a win nothing counts. */
export function starsOf(w, seat, level) {
  const won = wonLevel(w, seat, level);
  return [won, ...level.stars.map(({ kind, n }) => won && GOALS[kind].done(w, w.players[seat], n))];
}
