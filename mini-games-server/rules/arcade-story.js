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

export const CHAPTERS = [{ id: 'dry', name: 'The Big Dry', about: 'Every puddle in town is gone, and somebody took them' }];

/**
 * map: where, which also decides the rules; foes and friends: who plays, how good they are ('easy', 'normal', 'hard'), what they carry
 * and how many hearts they have; gang: the foes do not hurt each other; until: seconds you must stay in;
 * lend: a weapon for this level instead of your own; stars: two more things to do besides winning;
 * trip: a long level beside the others, open once the level it names is won;
 * scene: what is said before, and after: once you have won.
 */
export const STORY = [
  {
    id: 'dry-1', chapter: 'dry', name: 'First splash', map: 'town', goal: 'Knock out Twig',
    foes: { twig: { level: 'easy', hearts: 2 } },
    stars: [{ kind: 'fast', n: 60 }, { kind: 'safe', n: 1 }],
    scene: [
      ['pebble', 'Come quick! The big puddle on Main Street is gone. So is the small one. So is my bath!'],
      ['twig', 'Nothing to see here. Just a perfectly normal dry town. Move along!'],
      ['pebble', 'That is one of the Dust Gang, and that bucket is full of OUR puddle. Get it back!'],
    ],
    after: ['twig', 'All right, all right! Take your puddle. The others will not be this easy.'],
  },
  {
    id: 'dry-2', chapter: 'dry', name: 'Sticky fingers', map: 'candy', goal: 'Knock out Twig and Crumb',
    foes: { twig: { level: 'easy' }, crumb: { level: 'easy' } },
    stars: [{ kind: 'fast', n: 75 }, { kind: 'safe', n: 2 }],
    scene: [
      ['crumb', 'No water, no lemonade. No lemonade, no fun. That is the plan, right?'],
      ['twig', 'I thought the plan was free candy?'],
      ['pebble', 'They argue about everything. Let them splash each other, and mind your own hearts.'],
    ],
    after: ['granny', 'Not bad, little drop. I was a Puddle King once. Come and see me at the corn field.'],
  },
  {
    id: 'dry-3', chapter: 'dry', name: 'Hide and squeak', map: 'corn', goal: 'Stay in for 45 seconds', until: 45, gang: true,
    foes: { twig: { level: 'easy', hearts: 2 }, crumb: { level: 'easy', hearts: 2 }, baron: { level: 'easy', name: 'Dusty', hat: '', hearts: 2 } },
    stars: [{ kind: 'safe', n: 2 }, { kind: 'kos', n: 1 }],
    scene: [
      ['granny', 'A Puddle King knows when to splash, and when to be very, very quiet.'],
      ['granny', 'Three of them are looking for you. Nobody sees you in tall corn. Stay in until they give up.'],
    ],
    after: ['granny', 'I almost lost you myself. Here, my old Triple Blaster. Bring it back dry. I mean wet.'],
  },
  {
    id: 'dry-4', chapter: 'dry', name: 'Thin ice', map: 'ice', goal: 'Knock out Twig and Crumb', lend: { gun: 'blaster', ammo: [] },
    foes: { twig: { level: 'easy', ammo: ['ice'] }, crumb: { level: 'normal', ammo: ['ice'] } },
    stars: [{ kind: 'fast', n: 75 }, { kind: 'safe', n: 2 }],
    scene: [
      ['pebble', 'The lake is frozen solid, so nobody can carry it away. They are trying to melt it!'],
      ['crumb', 'Stay back! We have ice water, and it makes you slow. Ask me how I know.'],
      ['granny', 'Three bombs in a row, little drop. Aim between them and let the splash do the work.'],
    ],
    after: ['crumb', 'My socks are wet. The boss will hear about this! He is at the beach, trying on crowns.'],
  },
  {
    id: 'dry-5', chapter: 'dry', name: 'The stolen crown', map: 'beach', goal: 'Hold the crown for 30 seconds',
    foes: { twig: { level: 'easy' }, crumb: { level: 'easy' } },
    stars: [{ kind: 'fast', n: 75 }, { kind: 'safe', n: 4 }],
    scene: [
      ['granny', 'My crown! Whoever wears it for half a minute rules the water. Those are the rules, I wrote them.'],
      ['twig', 'It is a bit big for me, but I look great.'],
      ['pebble', 'Get to the red carpet in the middle and stay there. If they get you, come right back.'],
    ],
    after: ['granny', 'It suits you. Keep it for now. The pipes from the beach all lead to that factory.'],
  },
  {
    id: 'dry-6', chapter: 'dry', name: 'Pump it down', map: 'factory', goal: 'Knock out the whole shift', lend: { gun: 'rapid', ammo: [] },
    foes: { twig: { level: 'easy' }, crumb: { level: 'easy' }, baron: { level: 'easy', name: 'Dusty', hat: '' } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 2 }],
    scene: [
      ['pebble', 'So this is where it goes! They pump our puddles into barrels and send them away.'],
      ['pebble', 'I found this in the store room. It never stops squirting, but it only wets one block. Mind the belts!'],
    ],
    after: ['twig', 'Honestly? I miss puddles too. The barrels go to the castle. You did not hear that from me.'],
  },
  {
    id: 'dry-7', chapter: 'dry', name: 'Knock on the gate', map: 'castle', goal: 'Destroy their water tower',
    friends: { pebble: { level: 'easy' }, granny: { level: 'normal', gun: 'bazooka' } },
    foes: { crumb: { level: 'normal', gun: 'blaster' }, twig: { level: 'easy' }, baron: { level: 'easy', name: 'Dusty', hat: '' } },
    stars: [{ kind: 'fast', n: 150 }, { kind: 'safe', n: 6 }],
    scene: [
      ['baron', 'Water is messy. Water is loud. In my kingdom everything will be neat, dry and beige.'],
      ['granny', 'Beige! Pebble, my bazooka. Today we all go together.'],
      ['pebble', 'Their tower holds every barrel. Break it, and look after ours!'],
    ],
    after: ['pebble', 'It is raining puddles! But the Baron got away in a rocket, with the very last drop.'],
  },
  {
    id: 'dry-8', chapter: 'dry', name: 'The last drop', map: 'moon', goal: 'Knock out Baron Parch', boss: 'baron',
    foes: { baron: { level: 'easy', hearts: 8, gun: 'bazooka' } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 2 }],
    scene: [
      ['baron', 'The Moon! Not one puddle in four billion years. Perfection.'],
      ['baron', 'And you walked in with wet boots. WET. BOOTS.'],
      ['pebble', 'He has eight hearts and a bazooka, but he reloads slowly. Dodge first, then splash!'],
    ],
    after: ['baron', 'Fine! Take the drop. But who do you think was buying all that water? Look up, little king.'],
  },
  {
    id: 'dry-pipe', chapter: 'dry', name: 'Down the drain', map: 'pipe', goal: 'Get out at the other end', trip: 'dry-1', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'easy', hearts: 2, name: 'Dusty', hat: '' }, twig: { level: 'easy', hearts: 3 } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 3 }],
    scene: [
      ['pebble', 'They sneak our water out through the old pipe under the town. It is a long way, so follow me with your eyes!'],
      ['twig', 'Shut the gates! Nobody gets past us. Well, not past all of us.'],
      ['pebble', 'Behind the second gate there is a big valve. Turn it, and then run. There is a LOT of water behind it.'],
    ],
    after: ['pebble', 'You outran a whole river! Now the pipe is full again, and the fountain works.'],
  },
  {
    id: 'dry-field', chapter: 'dry', name: 'Through the corn', map: 'field', goal: 'Get out at the other end', trip: 'dry-3', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'normal', hearts: 3, name: 'Dusty', hat: '' }, twig: { level: 'normal', hearts: 3 } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 3 }],
    scene: [
      ['granny', 'My old water tank stands in the middle of this field. It was empty for years, and now it is full. Guess with whose water!'],
      ['crumb', 'You will never find us in this corn. Twig, stop rustling!'],
      ['granny', 'Behind the gate, fight them or sneak past them, as you like. Then turn the tap and run. That tank is older than me.'],
    ],
    after: ['granny', 'The whole field watered in one go! There will be popcorn for everybody.'],
  },
  {
    id: 'dry-night', chapter: 'dry', name: 'Night shift', map: 'night', goal: 'Get out at the other end', trip: 'dry-6', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'normal', hearts: 3, name: 'Dusty', hat: '' }, twig: { level: 'hard', hearts: 3, gun: 'blaster' } },
    stars: [{ kind: 'fast', n: 90 }, { kind: 'safe', n: 3 }],
    scene: [
      ['pebble', 'The lights are out, but the belts still run. They fill barrels at night, when nobody looks!'],
      ['crumb', 'I hate the night shift. The belts always carry me away from my sandwich.'],
      ['pebble', 'There are two valves, one behind the other. The first opens the way. The second lets ALL the water out, so run!'],
    ],
    after: ['twig', 'The whole store room is empty. I will tell the boss it evaporated.'],
  },
  {
    id: 'dry-metro', chapter: 'dry', name: 'Mind the gap', map: 'metro', goal: 'Get out at the other end', trip: 'dry-7', gang: true,
    foes: { crumb: { level: 'easy', hearts: 2 }, baron: { level: 'normal', hearts: 3, name: 'Dusty', hat: '' }, twig: { level: 'normal', hearts: 3 } },
    stars: [{ kind: 'fast', n: 110 }, { kind: 'safe', n: 3 }],
    scene: [
      ['pebble', 'Under the castle lies the old metro. Nobody has bought a ticket for years, but the trains still run. On time!'],
      ['twig', 'We keep the water down here. The trains guard it better than we do.'],
      ['pebble', 'When the rails blink, wait. Then cross. There are two valves, and after the second one you RUN.'],
    ],
    after: ['pebble', 'The metro is full of water now. The trains still run on time. They just swim.'],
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
