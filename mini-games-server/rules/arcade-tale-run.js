// How a stop of Pebble's tale goes, see arcade-tale.js for all of them. It runs in the same world as wave mode,
// with a goal besides the waves, things that happen in the middle, and friends in the two seats beside you.
import { BLAST, DIRS, DT, TIDE, at, cellOf, change, createWorld, fallIn, isBox, isFloor, isFree, lay, newPlayer, seatsOf, slide, step } from './arcade.js';
import { STARTER, statsOf } from './arcade-gear.js';
import { KINDS, NEW_FOES, kindOf } from './arcade-waves.js';
import { FIRST_FOE, PICK, READY, bombAt, dealCards, enter, pickCard, popper, rain, ticks, wayTo } from './arcade-wave-run.js';
import { createArcadeBot, distances } from './arcade-bot.js';
import { stopOf } from './arcade-tale.js';
import { duelMind, openDuel, runDuel } from './arcade-duel.js';
import { NEW_GIANTS, VOID_GIANTS } from './arcade-giants.js';

const KIND_IDS = Object.keys(KINDS);
const TOO_LONG = ticks(360); // nobody is that patient
const AGAIN = ticks(2.5); // where the gang goes on coming, this long between two waves
const NEAR = 0.75; // cells; close enough to take something
const TALK = ticks(2.5); // who has lost their captain stands around this long
const AWAY = ticks(9); // a friend who got soaked is back after this
const HEART = ticks(12); // where the gang goes on coming nothing else dries you, so this long after a hit there is a heart to find
const HOLE = ticks(4.5); // a hole in the cloud
const HOLES = 26; // at most, in cells
const PULL = 1.2; // cells a second, towards a siren that sings
const UP = ticks(4.5); // one of the twins stands up again after this
const STILL = { dir: 0, also: 0, aim: null, fire: 0 };
const BOSSES = new Set(['boss', 'mirage', 'king', 'thirst', 'twig', 'crumb', ...VOID_GIANTS]);
/** They count as the goal, not as part of a wave. */
const GOALS = new Set(['pump', 'nest', 'runner']);

const knows = (p, id) => !!p.traits?.includes(id);
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const list = (text) => text.split(' ').flatMap((word) => { const [, id, hearts, n] = /^(\w+)(?:\^(\d+))?(?:\*(\d+))?$/.exec(word); return Array.from({ length: Number(n ?? 1) }, () => ({ id, hearts: Number(hearts ?? 0) })); });
export const readWave = list;
/** The same wave with foes that every app knows. */
const withoutNew = (text) => text.replace(/[a-z]+/g, (id) => NEW_FOES[id] ?? id);
/** How much is added to everybody's hearts and skill, more with every stop. */
const hardOf = (s) => s.hard ?? s.chapter * 1.6 + s.no * 0.4;

// ---------- places ----------

const spotAt = (w, i) => ({ x: i % w.wide, y: Math.floor(i / w.wide) });
/** Takes the boxes away around a place, for good. */
function clearRound(w, { x, y }, r = 1) {
  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      if (!isBox(at(w, x + dx, y + dy))) continue;
      const i = (y + dy) * w.wide + x + dx;
      change(w, i, '.');
      w.boxes = w.boxes.filter((b) => b !== i);
    }
  }
}
/** `n` places far from each other and from the ones given, with a little luck. Never in a dead end, and out of corn and off belts where possible. */
function places(w, n, from, { room = 5, middle = false } = {}) {
  const cells = w.grid.flatMap((c, i) => {
    if (c === '#' || c === '~') return [];
    const p = spotAt(w, i);
    let open = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (at(w, p.x + dx, p.y + dy) !== '#') open += 1;
    if (open < room || (middle && (Math.abs(p.x - (w.wide - 1) / 2) > w.wide / 4 || Math.abs(p.y - (w.tall - 1) / 2) > w.tall / 4))) return [];
    return [p];
  });
  const got = [];
  for (let k = 0; k < n; k += 1) {
    const worth = (c) => Math.min(14, ...[...from, ...got].map((o) => far(c, o))) + w.random() * 3;
    let [best, most] = [cells[0], -1];
    for (const c of cells) { const v = worth(c); if (v > most) { best = c; most = v; } }
    got.push(best);
  }
  return got;
}

// ---------- the start ----------

/** Hearts more for somebody who has lost a stop so often in a row. */
export const helpAfter = (losses) => Math.min(3, losses);
/** `kit` is { gun, ammo, traits, found, duels, grand, help }: your own gear and traits, what you found on the way here, whether your app can show a duel with a boss, and whether it can show the giants and their sweeps (`grand`), and hearts more for this try (`help`). `id` may also be a stop of its own, as in the weekly challenge. */
export function createTale(id, kit = {}, random = Math.random) {
  let stop = typeof id === 'string' ? stopOf(id) : id;
  if (!kit.grand) stop = { ...stop, waves: stop.waves.filter((text) => !VOID_GIANTS.some((giant) => text.startsWith(giant))) };
  if (!kit.foes) stop = { ...stop, waves: stop.waves.filter((text) => !NEW_GIANTS.some((giant) => text.startsWith(giant))).map(withoutNew), stages: stop.stages?.map((s) => (s.call ? { ...s, call: withoutNew(s.call) } : s)) };
  const { goal } = stop;
  const own = { gun: STARTER, ammo: [], ...kit, ...stop.lend };
  const w = createWorld({ map: stop.map, kits: Array.from({ length: seatsOf('solo') }, (_, i) => (i ? null : { gun: own.gun, ammo: own.ammo, traits: own.traits })), random, late: kit.late ?? true });
  w.players.length = FIRST_FOE;
  const me = w.players[0];
  for (const f of kit.found ?? []) {
    if (f === 'life') { me.most += 1; me.hearts += 1; } else if (KINDS[f] || f === 'bath') continue; else if (f in GUN_IDS) { if (!stop.lend) me.gun = f; } else me.ammo.push(f);
  }
  const spare = kit.help ?? 0;
  Object.assign(me, { most: me.most + spare, hearts: me.hearts + spare, rounds: statsOf(me).mag });
  const tale = { stop: stop.id, done: 0, need: 1, left: 0, spots: [], event: null, won: false, why: '' };
  w.wave = {
    variant: 'tale', tale, stop, hard: hardOf(stop), n: 1, phase: 'ready', left: READY, list: [], next: 0, cards: [], picks: 0, cleared: 0, kos: 0, points: 0, time: 0, minds: [],
    duels: !!kit.duels, grand: !!kit.duels && !!kit.grand, duel: false, bullets: [], sweep: null,
    found: '', since: 0, fired: new Set(), stage: 0, holes: new Map(), wait: 0, gust: 0, tide: 0, carries: -1, back: [], fed: 0, naps: [], heart: HEART, gentle: typeof id === 'string', // the weekly challenge stays as it is, for the lists
  };
  const start = { x: me.x, y: me.y };
  if (goal.kind === 'fetch') {
    tale.need = goal.n;
    w.boxes = []; // none grows back, so the way home stays open
    tale.spots = [{ k: 'home', ...start }, ...places(w, goal.n, [start]).map((p) => ({ k: goal.thing, ...p, by: -1 }))];
  } else if (goal.kind === 'valves') {
    tale.need = goal.n;
    tale.spots = places(w, goal.n, [start]).map((p) => ({ k: goal.thing ?? 'valve', ...p, p: 0 }));
  } else if (goal.kind === 'hold') {
    Object.assign(tale, { need: goal.secs, left: goal.secs });
    const [p] = places(w, 1, [start], { room: 7, middle: true });
    tale.spots = [{ k: 'ring', ...p, p: 0 }];
  } else if (goal.kind === 'walk') {
    tale.need = goal.n;
    const [p] = places(w, 1, [start], { room: 4 });
    tale.spots = [{ k: 'flag', ...p }];
    friend(w, 1, goal.who, { x: start.x + 1, y: start.y }, goal.hearts);
  } else if (goal.kind === 'guard') {
    const [p] = places(w, 1, [start], { room: 7, middle: true });
    clearRound(w, p);
    friend(w, 1, goal.who === 'tub' ? 'fountain' : goal.who, p, goal.hearts);
    tale.spots = [{ k: goal.who === 'tub' || goal.who === 'fountain' ? goal.who : 'friend', ...p }];
  } else if (goal.kind === 'smash') {
    tale.need = goal.n;
    for (const p of places(w, goal.n, [start])) { clearRound(w, p); enter(w, goal.what, { hard: 0, place: p }); }
  } else if (goal.kind === 'hunt') {
    Object.assign(tale, { need: goal.n, left: goal.secs });
    for (const p of places(w, 2, [start])) enter(w, 'runner', { hard: 0, place: p }); // two at a time
  } else if (goal.kind === 'stay') Object.assign(tale, { need: goal.secs, left: goal.secs });
  else tale.need = stop.waves.length;
  for (const s of tale.spots) clearRound(w, s);
  for (const id2 of stop.pals) help(w, id2);
  return w;
}
const GUN_IDS = Object.fromEntries(['pistol', 'blaster', 'bazooka', 'rapid', 'bowler', 'mortar', 'whip', 'faithful'].map((g) => [g, 1]));

/** Someone on your side, in a seat of their own. */
function friend(w, seat, id, place, hearts = KINDS[id].hearts) {
  const { gun, ammo, pace, skill } = KINDS[id];
  w.players[seat] = Object.assign(newPlayer({ gun, ammo, hearts }, seat, place.x, place.y), { kind: 1 + KIND_IDS.indexOf(id), pace, ...(w.wave.stop.goal.kind === 'walk' && seat === 1 && { climbs: true }) });
  w.wave.minds[seat] = { bot: createArcadeBot(skill, w.random), asleep: 0 };
}
/** They come in beside you, if there is a seat. */
function help(w, id) {
  const seat = [1, 2].find((s) => !w.players[s]);
  if (!seat) return;
  const me = w.players[0];
  friend(w, seat, id, roomNear(w, me));
}
/** The free cell nearest to somebody, but not theirs. */
function roomNear(w, p) {
  const cells = w.grid.flatMap((c, i) => (c === '.' ? [spotAt(w, i)] : [])).filter((c) => !w.players.some((o) => o?.alive && far(o, c) < 0.9));
  return cells.length ? cells.reduce((a, b) => (far(b, p) < far(a, p) ? b : a)) : { x: Math.round(p.x), y: Math.round(p.y) };
}

// ---------- the gang ----------

const alive = (w, seat) => (w.players[seat]?.alive ? w.players[seat] : null);
/** Whom they want: what you have to guard, or else whoever is nearest on your side. */
function preyOf(w, p) {
  const { kind } = w.wave.stop.goal;
  if (kind === 'guard' && alive(w, 1)) return w.players[1];
  return [0, 1, 2].flatMap((s) => alive(w, s) ?? []).reduce((a, b) => (!a || far(b, p) < far(a, p) ? b : a), null) ?? w.players[0];
}
/** Gone, without a knockout: they ran, or the stop is over. */
function vanish(w, p) { Object.assign(p, { alive: false, outAt: w.tick, by: -1, hearts: 0, moving: false, fuse: 0, wish: null, aim: null }); }
const turn = (from, to, most) => { const d = ((to - from + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; return from + Math.max(-most, Math.min(most, d)); };

/** The corner furthest away from you. */
const wayOut = (w) => {
  const me = w.players[0];
  return [[0, 0], [w.wide - 1, 0], [0, w.tall - 1], [w.wide - 1, w.tall - 1]].map(([x, y]) => ({ x, y })).filter((c) => at(w, c.x, c.y) !== '#').reduce((a, b) => (far(b, me) > far(a, me) ? b : a));
};
function putDown(w, spot, p) {
  const near = w.grid.flatMap((c, i) => (c === '.' ? [spotAt(w, i)] : [])).reduce((a, b) => (!a || far(b, p) < far(a, p) ? b : a), null);
  Object.assign(spot, near ?? { x: Math.round(p.x), y: Math.round(p.y) }, { by: -1 });
}

/** Tricks of the big ones. `mind.trick` counts down to the next. */
const TRICKS = {
  rain(w, seat) { rain(w, seat); },
  ring(w, seat) {
    const p = w.players[seat];
    for (let k = 0; k < 10; k += 1) {
      const a = (k * Math.PI) / 5;
      const [x, y] = [Math.round(p.x + Math.cos(a) * 2.6), Math.round(p.y + Math.sin(a) * 2.6)];
      if (at(w, x, y) !== '#') bombAt(w, seat, x, y, 1.1, 0);
    }
  },
  line(w, seat) {
    const p = w.players[seat];
    const me = preyOf(w, p);
    const long = far(p, me) || 1;
    for (let k = 1; k <= 8; k += 1) {
      const [x, y] = [Math.round(p.x + ((me.x - p.x) / long) * k * 1.3), Math.round(p.y + ((me.y - p.y) / long) * k * 1.3)];
      if (at(w, x, y) !== '#') bombAt(w, seat, x, y, 0.75 + k * 0.1, 1);
    }
  },
};
const BOOK = { boss: ['rain'], mirage: ['line', 'rain'], king: ['line', 'ring'], thirst: ['ring', 'line', 'rain'], twig: ['line'], crumb: ['rain'] };
function tricks(w, seat, mind, id) {
  mind.trick = (mind.trick ?? ticks(3.5)) - 1;
  if (mind.trick > 0) return;
  const book = BOOK[id];
  mind.page = ((mind.page ?? -1) + 1) % book.length;
  TRICKS[book[mind.page]](w, seat);
  mind.trick = ticks(4.2 + w.random() * 2);
}
/** Mirage and her copies change places. */
function split(w, seat, n) {
  const p = w.players[seat];
  const cells = places(w, n + 1, [w.players[0]], { room: 5 }).map((c) => { clearRound(w, c, 0); return c; });
  const own = cells.splice(Math.floor(w.random() * cells.length), 1)[0];
  Object.assign(p, { x: own.x, y: own.y, safe: ticks(1), load: ticks(1.2) });
  for (const c of cells) enter(w, 'copy', { hard: 0, place: c });
}

/** Straight there, for those who fly or dig: the direction, or 0 when they are there. */
function straight(p, to) {
  const [dx, dy] = [to.x - p.x, to.y - p.y];
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.12) return 0;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 2 : 4;
  return dy > 0 ? 3 : 1;
}
/** A dry free cell so far from somebody, where nobody stands. */
function perch(w, p, me, least, most) {
  const free = w.grid.flatMap((c, i) => (isFloor(c) ? [spotAt(w, i)] : [])).filter((c) => !w.players.some((o) => o !== p && o?.alive && far(o, c) < 1.2));
  const good = free.filter((c) => far(c, me) >= least && far(c, me) <= most);
  return good.length ? good[Math.floor(w.random() * good.length)] : free.sort((a, b) => far(a, me) - far(b, me))[0] ?? { x: Math.round(p.x), y: Math.round(p.y) };
}

const MINDS = {
  popper: (w, seat, mind) => popper(w, seat, mind, preyOf(w, w.players[seat])),
  snatcher(w, seat, mind) {
    const p = w.players[seat];
    const me = w.players[0];
    const { spots } = w.wave.tale;
    if (mind.loot) {
      mind.out ??= wayOut(w);
      if (far(p, mind.out) > 0.4) return { ...STILL, dir: wayTo(w, p, mind, mind.out)[0] };
      if (mind.loot.spot) { putDown(w, mind.loot.spot, p); mind.loot = mind.out = null; mind.full = ticks(5); return null; }
      vanish(w, p);
      return null;
    }
    mind.full = (mind.full ?? 0) - 1;
    const thing = mind.full > 0 ? null : spots.filter((s) => s.by === -1 && far(s, mind.lair ??= wayOut(w)) > 3).sort((a, b) => far(a, p) - far(b, p))[0];
    if (thing && far(thing, p) < NEAR) { thing.by = seat; mind.loot = { spot: thing }; return null; }
    if (!thing && far(me, p) < 0.95 && !me.safe && mind.full <= 0) {
      Object.assign(me, { rounds: 0, fill: Math.ceil(statsOf(me).reload / DT) }); // with nothing else to take it empties the hero's gun
      mind.loot = {};
      return null;
    }
    return { ...STILL, dir: wayTo(w, p, mind, thing ?? me)[0] };
  },
  sneak(w, seat, mind) {
    const p = w.players[seat];
    const act = mind.bot(w, seat);
    if (act?.fire || p.safe || p.cold) mind.seen = ticks(1.1);
    mind.seen = (mind.seen ?? 0) - 1;
    p.cover = mind.seen > 0 || w.blasts.has(Math.round(p.y) * w.wide + Math.round(p.x)) ? 0 : 3;
    return act;
  },
  umbrella(w, seat, mind) {
    const p = w.players[seat];
    const act = mind.bot(w, seat) ?? STILL;
    if (act.fire) mind.open = ticks(1);
    mind.open = (mind.open ?? 0) - 1;
    p.cover = mind.open > 0 ? 0 : 1;
    const prey = preyOf(w, p);
    mind.face = turn(mind.face ?? Math.PI / 2, Math.atan2(prey.y - p.y, prey.x - p.x), (Math.PI / 2.6) * DT); // slowly: walk around it, or dash
    return act.fire ? act : { ...act, aim: { x: p.x + Math.cos(mind.face), y: p.y + Math.sin(mind.face) }, fire: 0 };
  },
  mender(w, seat, mind) {
    const p = w.players[seat];
    mind.towel = (mind.towel ?? ticks(2.5)) - 1;
    if (mind.towel <= 0) {
      const hurt = w.players.filter((o, i) => i >= FIRST_FOE && i !== seat && o?.alive && far(o, p) < 4.5 && o.hearts < KINDS[kindOf(o)].hearts + 1 && !BOSSES.has(kindOf(o)) && !GOALS.has(kindOf(o)))
        .sort((a, b) => a.hearts - b.hearts)[0];
      if (hurt) { hurt.hearts += 1; hurt.most = Math.max(hurt.most, hurt.hearts); }
      mind.towel = ticks(hurt ? 4 : 0.5);
    }
    return { ...(mind.bot(w, seat) ?? STILL), aim: null, fire: 0 };
  },
  cloudling(w, seat, mind) {
    const p = w.players[seat];
    mind.puff = (mind.puff ?? ticks(1 + w.random() * 3)) - 1;
    if (mind.puff <= -ticks(1.7)) mind.puff = ticks(2.6);
    p.cover = mind.puff <= 0 ? 2 : 0;
    const act = mind.bot(w, seat);
    return act && p.cover ? { ...act, fire: 0 } : act;
  },
  sponge(w, seat, mind) { // the first hit makes it big, see `came` for the bubble
    const p = w.players[seat];
    if (!p.bubble && !mind.full) { mind.full = true; Object.assign(p, { hearts: 3, most: 3, cover: 4, walk: p.walk * 0.55, safe: ticks(0.5) }); }
    return mind.bot(w, seat);
  },
  kite(w, seat, mind) { // over everything in a straight line, down for a shot, and up again
    const p = w.players[seat];
    const prey = preyOf(w, p);
    if (!mind.perch || (mind.stay === undefined && !isFloor(at(w, mind.perch.x, mind.perch.y)))) Object.assign(mind, { perch: perch(w, p, prey, 2, 4), stay: undefined });
    const dir = mind.stay === undefined ? straight(p, mind.perch) : 0;
    if (dir) return { ...STILL, dir };
    mind.stay = (mind.stay ?? ticks(1.9)) - 1;
    if (mind.stay <= 0) mind.perch = null;
    return mind.stay < ticks(1.4) ? { ...STILL, aim: { x: prey.x, y: prey.y }, fire: 1 } : STILL;
  },
  mole(w, seat, mind) { // nothing reaches it down there; the ground shakes before it comes up
    const p = w.players[seat];
    const prey = preyOf(w, p);
    if (mind.out > 0) {
      mind.out -= 1;
      if (!mind.out) mind.perch = null;
      return mind.out < ticks(2.3) ? { ...STILL, aim: { x: prey.x, y: prey.y }, fire: 1 } : STILL;
    }
    if (!mind.perch || !isFloor(at(w, mind.perch.x, mind.perch.y))) Object.assign(mind, { perch: perch(w, p, prey, 2.2, 4), shake: ticks(1) });
    Object.assign(p, { cover: 2, flies: true });
    const dir = straight(p, mind.perch);
    if (dir) return { ...STILL, dir };
    mind.shake -= 1;
    if (mind.shake <= 0) { mind.out = ticks(3.2); Object.assign(p, { cover: 0, flies: false }); }
    return STILL;
  },
  bucketeer(w, seat, mind) { // a bubble for whoever beside it has none
    const p = w.players[seat];
    mind.pour = (mind.pour ?? ticks(2)) - 1;
    if (mind.pour <= 0) {
      const dry = w.players.filter((o, i) => i >= FIRST_FOE && i !== seat && o?.alive && !o.bubble && far(o, p) < 4.5 && !BOSSES.has(kindOf(o)) && !GOALS.has(kindOf(o)) && !['bucketeer', 'sponge'].includes(kindOf(o)))
        .sort((a, b) => far(a, p) - far(b, p))[0];
      if (dry) dry.bubble = 1;
      mind.pour = ticks(dry ? 5 : 0.5);
    }
    return { ...(mind.bot(w, seat) ?? STILL), aim: null, fire: 0 };
  },
  siren(w, seat, mind) { // stands still and sings, and that draws you near
    const p = w.players[seat];
    const prey = preyOf(w, p);
    mind.song = (mind.song ?? ticks(2.5)) - 1;
    if (mind.song <= -ticks(1.8)) mind.song = ticks(5);
    p.cover = mind.song <= 0 ? 4 : 0;
    if (!p.cover) return mind.bot(w, seat);
    if (far(p, prey) < 6 && far(p, prey) > 1 && !prey.rush && !knows(prey, 'unmoved')) {
      const long = far(p, prey);
      for (const axis of ['x', 'y']) { const way = p[axis] - prey[axis]; if (way) slide(w, prey, axis, Math.sign(way), (Math.abs(way) / long) * PULL * DT); }
    }
    return STILL;
  },
  twins: (w, seat, mind) => mind.bot(w, seat), // see `gone` and `wakeUp`
  runner(w, seat, mind) {
    const p = w.players[seat];
    const me = w.players[0];
    const [mx, my] = cellOf(me);
    const goal = my * w.wide + mx;
    if (mind.goal !== goal || mind.version !== w.version) Object.assign(mind, { goal, version: w.version, far: distances(w, p, (i) => i === goal) });
    const [x, y] = cellOf(p);
    if (Math.hypot(p.x - x, p.y - y) > 0.12 && mind.dir) return { ...STILL, dir: mind.dir };
    if (mind.far[y * w.wide + x] > 9) { mind.dir = 0; return STILL; } // far enough, it looks around
    const away = (cx, cy) => Math.min(12, mind.far[cy * w.wide + cx]) + [1, 2, 3, 4].filter((d) => isFree(w, cx + DIRS[d][0], cy + DIRS[d][1], p)).length * 0.6 + w.random() * 0.8;
    const ways = [1, 2, 3, 4].map((d) => [d, x + DIRS[d][0], y + DIRS[d][1]]).filter(([, cx, cy]) => isFree(w, cx, cy, p)).map(([d, cx, cy]) => [d, away(cx, cy)]);
    mind.dir = ways.sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    return { ...STILL, dir: mind.dir };
  },
  pump(w, seat, mind) {
    const p = w.players[seat];
    const me = preyOf(w, p);
    mind.spit = (mind.spit ?? ticks(2 + w.random() * 3)) - 1;
    if (mind.spit <= 0) {
      if (far(me, p) < 5) bombAt(w, seat, ...cellOf(me), 1.2, 1);
      mind.spit = ticks(6.5 + w.random() * 2);
    }
    return STILL;
  },
  nest: (w, seat, mind) => MINDS.pump(w, seat, mind),
  fountain: () => STILL,
  copy: (w, seat, mind) => mind.bot(w, seat),
};
for (const id of BOSSES) MINDS[id] = (w, seat, mind) => { if (seat < FIRST_FOE) return mind.bot(w, seat); if (w.wave.duel) return duelMind(w, seat, mind, id, TRICKS); tricks(w, seat, mind, id); return mind.bot(w, seat); };

function think(w, seat) {
  const p = w.players[seat];
  const mind = w.wave.minds[seat];
  if (mind.quarrel) return STILL;
  if (mind.asleep > 0) { mind.asleep -= 1; return null; }
  const { goal } = w.wave.stop;
  if (seat === 1 && goal.kind === 'walk') { // step by step, beside you
    if (far(p, w.players[0]) > 3.6 || w.players.some((o, i) => i >= FIRST_FOE && o?.alive && far(o, p) < 2.6)) return STILL; // nor when the gang is close
    const flag = w.wave.tale.spots[0];
    return { ...STILL, dir: wayTo(w, p, mind, flag)[0] };
  }
  if (seat === 1 && goal.kind === 'guard') return STILL;
  const id = kindOf(p);
  return MINDS[id] ? MINDS[id](w, seat, mind) : mind.bot(w, seat);
}

// ---------- what happens in the middle ----------

/** Water across the map from top to bottom, with two ways left over. */
function river(w) {
  const mid = (w.wide - 1) / 2;
  const rows = Array.from({ length: w.tall }, (_, y) => y).filter((y) => at(w, mid, y) !== '#' && at(w, mid - 1, y) !== '#' && at(w, mid + 1, y) !== '#');
  const gaps = new Set([rows[Math.floor(rows.length * 0.2)], rows[Math.floor(rows.length * 0.8)]]);
  return Array.from({ length: w.tall }, (_, y) => y).filter((y) => !gaps.has(y) && at(w, mid, y) !== '#').map((y) => y * w.wide + mid);
}
const EVENT = {
  flood: { warn: ticks(3), begin: (w, e) => { e.cells = river(w); }, on(w, e) {
    for (const i of e.cells) change(w, i, '~');
    w.boxes = w.boxes.filter((i) => !e.cells.includes(i));
    for (const p of w.players) if (p?.alive && at(w, ...cellOf(p)) === '~') fallIn(w, p);
  } },
  wind: { on(w, e) { w.wave.gust = e.way ?? 2; }, off(w) { w.wave.gust = 0; } },
  rain: { run(w, e) {
    if (e.left % ticks(0.42)) return;
    const me = w.players[0];
    const near = w.random() < 0.45;
    const [x, y] = near ? cellOf(me).map((v) => v + Math.floor(w.random() * 5) - 2) : [Math.floor(w.random() * w.wide), Math.floor(w.random() * w.tall)];
    if (at(w, x, y) !== '#') bombAt(w, FIRST_FOE, x, y, 1.15, 1, 1, { wild: true });
  } },
  dry: { run(w) { // what the gang throws comes down as a puff of dust
    w.shots = w.shots.filter((s) => s.owner < FIRST_FOE || s.left > 1);
  } },
  quarrel: {
    begin(w, e) {
      const [a] = places(w, 1, [w.players[0]], { room: 6, middle: true });
      clearRound(w, a);
      const b = [[4, 0], [3, 0], [-4, 0], [-3, 0], [0, 3], [0, -3], [2, 0], [-2, 0]].map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy })).find((c) => at(w, c.x, c.y) !== '#') ?? roomNear(w, a);
      clearRound(w, b);
      ['twig', 'crumb'].forEach((id, k) => { friend(w, k + 1, id, [a, b][k]); w.players[k + 1].cover = 2; w.wave.minds[k + 1].quarrel = true; });
      e.pair = [a, b];
    },
    run(w, e) {
      if (e.left % ticks(0.6)) return;
      const k = (e.left / ticks(0.6)) % 2;
      const [from, to] = [w.players[k + 1], w.players[2 - k]];
      if (!from?.alive || !to?.alive) return;
      const [x, y] = [to.x + Math.floor(w.random() * 3) - 1, to.y + Math.floor(w.random() * 3) - 1];
      from.aim = Math.atan2(to.y - from.y, to.x - from.x);
      if (at(w, x, y) !== '#') bombAt(w, k + 1, x, y, 0.8, 1, 1, { wild: true, handless: false, fx: from.x, fy: from.y });
    },
    off(w) { for (const s of [1, 2]) if (w.players[s]) vanish(w, w.players[s]); w.wave.leave = w.tick + ticks(1); },
  },
  help: { on(w, e) { for (const id of e.who) help(w, id); } },
  drink: { run(w, e) { w.wave.tide = Math.min(w.wave.tide + DT, e.rings * TIDE.every + 1); }, stays: true },
  hum: { on(w) {
    const me = w.players[0];
    me.ammo.push('wake', 'quick', 'boots', 'power');
    Object.assign(me, { hearts: me.most, load: 0, fill: 1, safe: ticks(1.5), wind: 0 });
  } },
  dark: {},
};
const SHOWN = ticks(4); // what happens once is told this long
function begin(w, e) {
  const { wave } = w;
  const type = EVENT[e.kind];
  if (wave.event) finish(w);
  wave.event = { ...e, warn: type.warn ?? 0, left: e.lasts ? ticks(e.lasts) : SHOWN };
  type.begin?.(w, wave.event);
  if (!type.warn) type.on?.(w, wave.event);
}
function finish(w) {
  const { wave } = w;
  EVENT[wave.event.kind].off?.(w, wave.event);
  if (EVENT[wave.event.kind].stays) wave.drinks = wave.event;
  wave.event = null;
}
function runEvents(w) {
  const { wave } = w;
  for (const e of wave.stop.events) {
    if (wave.fired.has(e) || e.wave > wave.n || (e.wave === wave.n && wave.since < ticks(e.after))) continue;
    wave.fired.add(e);
    begin(w, e);
  }
  if (wave.drinks) EVENT.drink.run(w, wave.drinks);
  const e = wave.event;
  if (!e) return;
  const type = EVENT[e.kind];
  if (e.warn > 0) { e.warn -= 1; if (!e.warn) type.on?.(w, e); return; }
  type.run?.(w, e);
  e.left -= 1;
  if (e.left <= 0) finish(w);
}
/** The bosses call for help and change the place when they have lost a part of their hearts. */
function runStages(w) {
  const { wave } = w;
  const s = wave.stop.stages?.[wave.stage];
  if (!s) return;
  const seat = w.players.findIndex((p, i) => i >= FIRST_FOE && p?.alive && BOSSES.has(kindOf(p)));
  if (seat < 0 || w.players[seat].hearts > w.players[seat].most * s.at) return;
  wave.stage += 1;
  wave.list.push(...list(s.call));
  wave.next = ticks(0.6);
  if (s.event) begin(w, s.event);
  if (kindOf(w.players[seat]) === 'mirage') split(w, seat, (wave.gentle ? 1 : 2) + wave.stage);
}

/** The cloud breaks where water comes down, but never right beside anybody. */
function breakCloud(w) {
  const { holes, tale } = w.wave;
  for (const [i, until] of holes) if (w.tick >= until) { holes.delete(i); if (w.grid[i] === '~') change(w, i, '.'); }
  for (const [i, b] of w.blasts) {
    if (b.left !== BLAST - 1 || holes.size >= HOLES || w.grid[i] !== '.') continue;
    const p = spotAt(w, i);
    if (w.players.some((o) => o?.alive && far(o, p) < 1.7) || tale.spots.some((s) => far(s, p) < 1.5)) continue;
    holes.set(i, w.tick + HOLE);
    change(w, i, '~');
  }
}

// ---------- the goal ----------

/** With both hands full nobody shoots: the button puts down what you carry. */
function hands(w, input) {
  const { wave } = w;
  if (wave.carries < 0) return input;
  const spot = wave.tale.spots[wave.carries];
  const me = w.players[0];
  const acts = [input ?? []].flat();
  if (acts.some((a) => a.fire)) drop(w, spot, Infinity); else if (me.lost > wave.lost) drop(w, spot, w.tick + ticks(2));
  return acts.map((a) => ({ ...a, fire: 0 }));
}
/** It stays down until you step away from it, or for a moment if a hit made you drop it. */
function drop(w, spot, until) {
  putDown(w, spot, w.players[0]);
  Object.assign(w.wave, { carries: -1, left0: spot, until0: until });
}
function count(w, say = true) {
  const { wave } = w;
  wave.tale.done += 1;
  if (say) wave.tale.said = wave.tale.done;
}
/** A heart to find, near enough to see it and too far to just stand there. */
function findHeart(w) {
  const { wave } = w;
  const me = w.players[0];
  if (!wave.gentle || !goesOn(wave.stop) || me.hearts >= me.most) { wave.heart = Math.max(wave.heart, HEART / 2); return; }
  wave.heart -= 1;
  if (wave.heart > 0 || w.grid.includes('h')) return;
  const cells = w.grid.flatMap((c, i) => (c === '.' && !wave.tale.spots.some((s) => far(s, spotAt(w, i)) < 1) ? [i] : []));
  const good = cells.filter((i) => { const d = far(spotAt(w, i), me); return d > 1.5 && d < 4.5; });
  if (!good.length) return;
  lay(w, good[Math.floor(w.random() * good.length)], 'h');
  wave.heart = HEART;
}
const RUN = {
  fetch(w) {
    const { wave } = w;
    const { tale } = wave;
    const me = w.players[0];
    const [home, ...things] = tale.spots;
    if (wave.left0 && (far(wave.left0, me) > 1.1 || w.tick >= wave.until0)) wave.left0 = null;
    if (wave.carries >= 0) {
      const spot = tale.spots[wave.carries];
      Object.assign(spot, { x: me.x, y: me.y });
      if (far(me, home) < 1) {
        Object.assign(spot, { by: -2, x: home.x, y: home.y });
        wave.carries = -1;
        count(w);
        if (wave.n < wave.stop.waves.length) nextWave(w);
      }
    } else {
      const i = things.findIndex((s) => s.by === -1 && s !== wave.left0 && far(s, me) < NEAR);
      if (i >= 0) { things[i].by = 0; wave.carries = i + 1; wave.lost = me.lost; }
    }
    for (const s of things) if (s.by >= FIRST_FOE) Object.assign(s, { x: w.players[s.by].x, y: w.players[s.by].y });
    return tale.done >= tale.need;
  },
  valves(w) {
    const { tale, stop } = w.wave;
    const me = w.players[0];
    for (const s of tale.spots) {
      if (s.p >= 1 || far(s, me) > 0.95) continue;
      s.p = Math.min(1, s.p + 1 / ticks(stop.goal.secs));
      if (s.p < 1) continue;
      count(w);
      const id = stop.goal.joins?.[tale.done - 1];
      if (id) help(w, id);
      if (w.wave.n < stop.waves.length) nextWave(w);
    }
    return tale.done >= tale.need;
  },
  hold(w) {
    const { tale, stop, time } = w.wave;
    const [ring] = tale.spots;
    if (far(ring, w.players[0]) < 1.75) { tale.left = Math.max(0, tale.left - DT); ring.p = 1 - tale.left / tale.need; }
    if (stop.goal.moves && time % ticks(stop.goal.moves) === 0) {
      const [p] = places(w, 1, [ring], { room: 7 });
      clearRound(w, p);
      Object.assign(ring, p);
    }
    return tale.left <= 0;
  },
  stay(w) { const { tale } = w.wave; tale.left = Math.max(0, tale.left - DT); return tale.left <= 0; },
  walk(w) {
    const { tale, stop } = w.wave;
    const [flag] = tale.spots;
    if (!alive(w, 1) || far(w.players[1], flag) >= 0.6) return false;
    count(w);
    if (tale.done >= tale.need) return true;
    const [p] = places(w, 1, [flag], { room: 4 });
    clearRound(w, p);
    Object.assign(flag, p);
    if (w.wave.n < stop.waves.length) nextWave(w);
    return false;
  },
  smash: (w) => tally(w),
  hunt(w) {
    const { tale } = w.wave;
    tale.left = Math.max(0, tale.left - DT);
    const there = w.players.filter((p, i) => i >= FIRST_FOE && p?.alive && kindOf(p) === 'runner').length;
    if (tale.done < tale.need && there < Math.min(2, tale.need - tale.done)) enter(w, 'runner', { hard: 0 });
    return tale.done >= tale.need;
  },
};
function tally(w) {
  const { tale, stop } = w.wave;
  const id = stop.goal.what;
  tale.done = tale.need - w.players.filter((p, i) => i >= FIRST_FOE && p?.alive && kindOf(p) === id).length;
  return tale.done >= tale.need;
}
const goesOn = (stop) => !!RUN[stop.goal.kind];
const mustLive = (stop) => ['walk', 'guard'].includes(stop.goal.kind);

function nextWave(w) {
  const { wave } = w;
  wave.n = Math.min(wave.n + 1, wave.stop.waves.length);
  Object.assign(wave, { list: list(wave.stop.waves[wave.n - 1]), since: 0, next: Math.max(wave.next, ticks(1)) });
}

function win(w) {
  const { wave } = w;
  const { tale, stop } = wave;
  if (wave.event) finish(w);
  Object.assign(tale, { won: true, event: null });
  Object.assign(wave, { list: [], drinks: null, gust: 0, cleared: stop.waves.length });
  w.shots = [];
  Object.assign(wave, { duel: false, bullets: [], sweep: null });
  w.players.forEach((p, seat) => { if (seat >= FIRST_FOE && p?.alive) vanish(w, p); });
  if (stop.last) { w.over = w.tick; return; }
  Object.assign(wave, { phase: 'pick', left: PICK, cards: dealCards(w, stop.no + stop.chapter).filter((id) => id !== 'bath') });
  if (!wave.cards.length) w.over = w.tick;
}
function lose(w, why) { w.wave.tale.why = why; w.over = w.tick; }

/** Someone of the gang has just been soaked, or anybody else. */
function gone(w, p, seat) {
  const { wave } = w;
  const id = kindOf(p);
  const mind = wave.minds[seat];
  if (mind?.loot) {
    if (mind.loot.spot) putDown(w, mind.loot.spot, p);
    else if (p.by >= 0 && w.players[0].fill) Object.assign(w.players[0], { rounds: statsOf(w.players[0]).mag, fill: 0 });
    mind.loot = null;
  }
  if (id === 'captain' && p.by >= 0) {
    if (!w.players.some((o, i) => i !== seat && i >= FIRST_FOE && o?.alive && kindOf(o) === 'captain')) for (const [i, o] of w.players.entries()) if (i >= FIRST_FOE && o?.alive && !BOSSES.has(kindOf(o))) wave.minds[i].asleep = TALK;
  }
  if (id === 'mirage') w.players.forEach((o, i) => { if (i >= FIRST_FOE && o?.alive && kindOf(o) === 'copy') vanish(w, o); });
  if (id === 'runner') count(w);
  if (id === 'twins' && p.by >= 0) wave.naps.push({ at: w.tick + UP, x: Math.round(p.x), y: Math.round(p.y) });
  if (p.by === 0 && !mind?.again) { wave.kos += 1; wave.points += KINDS[id].points; }
}
/** One of the twins stands up again, as long as there is another one. */
function wakeUp(w) {
  const { wave } = w;
  if (!wave.naps.length) return;
  if (!w.players.some((p, i) => i >= FIRST_FOE && p?.alive && kindOf(p) === 'twins')) { wave.naps = []; return; }
  for (const nap of wave.naps.filter((n) => w.tick >= n.at)) {
    if (!isFloor(at(w, nap.x, nap.y)) || w.players.some((p) => p?.alive && far(p, nap) < 0.9)) continue; // it waits until there is room
    wave.naps.splice(wave.naps.indexOf(nap), 1);
    const seat = enter(w, 'twins', { hard: 0, place: nap });
    if (seat !== false) { came(w, seat, 'twins'); wave.minds[seat].again = true; }
  }
}

/** The Thirst drinks what is thrown at it, until it is full. Husks drink what hits nobody. */
function drinkUp(w, falling, hearts) {
  if (!falling.length) return;
  const { wave } = w;
  const hit = w.players.some((p, i) => i >= FIRST_FOE && p && p.hearts < hearts[i]);
  for (const s of falling) {
    for (const [i, p] of w.players.entries()) {
      if (i < FIRST_FOE || !p?.alive) continue;
      const id = kindOf(p);
      if (id === 'thirst' && p.cover === 2 && far(p, s) < 2.4 + s.splash) {
        wave.fed += 1;
        Object.assign(wave.tale, { fed: wave.fed, feed: wave.stop.feed });
        if (wave.fed >= wave.stop.feed) { Object.assign(p, { cover: 0, pace: 0.32 }); wave.minds[i].asleep = ticks(3); Object.assign(wave.tale, { fed: 0, feed: 0 }); }
      } else if (id === 'husk' && !hit && far(p, s) < 2.2 && p.hearts < (wave.gentle ? 2 : 3)) { p.hearts += 1; p.most = Math.max(p.most, p.hearts); return; }
    }
  }
}

function came(w, seat, id) {
  const { wave } = w;
  const p = w.players[seat];
  const me = w.players[0];
  p.walk = p.pace;
  if (id === 'sponge') p.bubble = 1;
  if (id === 'mole') Object.assign(p, { cover: 2, flies: true });
  if (id === 'king') Object.assign(p, { gun: me.gun, ammo: me.ammo.filter((a) => !['homing', 'power', 'quick', 'twin', 'downpour'].includes(a)) }); // your own weapon
  if (id === 'thirst') Object.assign(p, { cover: 2 });
  if (id === 'mirage') split(w, seat, wave.gentle ? 1 : 2);
  if (wave.duels && BOSSES.has(id)) openDuel(w, seat, id);
}

/** One tick of a stop. */
export function stepTale(w, input) {
  const { wave } = w;
  const { stop, tale } = wave;
  const runs = w.over === null && w.tick >= 0;
  if (runs) input = hands(w, input);
  const inputs = w.players.map((p, seat) => (seat === 0 ? input : p?.alive && runs && wave.phase !== 'pick' ? think(w, seat) : null));
  const stood = w.players.map((p) => !!p?.alive);
  const fills = w.players.map((p) => p?.fill);
  const hearts = w.players.map((p) => p?.hearts ?? 0);
  const falling = w.shots.filter((s) => s.owner < FIRST_FOE && !s.wild && s.left <= 1);
  step(w, inputs);
  if (w.over !== null || w.tick < 0) return;
  const captain = w.players.some((p, i) => i >= FIRST_FOE && p?.alive && kindOf(p) === 'captain');
  w.players.forEach((p, seat) => {
    if (!seat || !p) return;
    const id = kindOf(p);
    const { rest } = KINDS[id];
    if (rest && p.fill > fills[seat]) p.load = p.fill = Math.round(ticks(rest) * (captain && seat >= FIRST_FOE ? 0.75 : 1));
    if (seat >= FIRST_FOE && p.walk && id !== 'thirst') p.pace = p.walk * (captain && id !== 'captain' ? 1.3 : 1);
    if (stood[seat] && !p.alive) { gone(w, p, seat); if (seat < FIRST_FOE && !mustLive(stop)) wave.back[seat] = w.tick + AWAY; }
  });
  if (wave.phase === 'done') { w.over = w.tick; return; }
  const me = w.players[0];
  if (wave.phase === 'pick') {
    me.safe = Math.max(me.safe, 2);
    wave.left -= 1;
    if (wave.left <= 0) { if (tale.won) Object.assign(wave, { phase: 'done', found: wave.cards[0] }); else pickCard(w, 0); }
    return;
  }
  drinkUp(w, falling, hearts);
  wakeUp(w);
  if (stop.floor === 'cloud') breakCloud(w);
  if (wave.leave && w.tick >= wave.leave) { w.players[1] = w.players[2] = null; wave.leave = 0; }
  wave.back.forEach((when, seat) => { // friends come back with a towel around their neck
    if (!when || w.tick < when) return;
    wave.back[seat] = 0;
    friend(w, seat, kindOf(w.players[seat]), roomNear(w, me));
  });
  wave.time += 1;
  if (wave.duel) {
    const foes = w.players.filter((p, seat) => seat >= FIRST_FOE && p?.alive);
    if (foes.some((p) => p.big) || wave.list.some((o) => BOSSES.has(o.id))) runDuel(w);
    else { // it is beaten, so everybody who came to help runs away
      Object.assign(wave, { duel: false, bullets: [], sweep: null, list: [] });
      for (const p of foes) vanish(w, p);
    }
  }
  runEvents(w);
  tale.event = wave.event ? { kind: wave.event.kind, left: wave.event.left, warn: wave.event.warn, ...(wave.event.warn && { cells: wave.event.cells }) } : null;
  if (!me.alive) { lose(w, 'out'); return; }
  if (mustLive(stop) && !w.players[1].alive) { lose(w, 'friend'); return; }

  if (RUN[stop.goal.kind]?.(w)) { win(w); return; }
  if (stop.goal.kind === 'hunt' && tale.left <= 0) { lose(w, 'late'); return; }
  if (wave.time > TOO_LONG) { lose(w, 'late'); return; }

  if (wave.phase === 'ready') {
    wave.left -= 1;
    if (!goesOn(stop)) me.safe = Math.max(me.safe, 2);
    if (wave.left <= 0) Object.assign(wave, { phase: 'fight', list: stop.waves.length ? list(stop.waves[wave.n - 1]) : [], next: 0, since: 0 });
    return;
  }
  wave.since += 1;
  findHeart(w);
  runStages(w);
  const there = w.players.filter((p, i) => i >= FIRST_FOE && p?.alive && !GOALS.has(kindOf(p)) && kindOf(p) !== 'copy').length;
  wave.next -= 1;
  if (wave.list.length) {
    if (there < stop.crowd + (goesOn(stop) ? 0 : 1) && wave.next <= 0) {
      const [{ id, hearts: own }] = wave.list;
      const seat = enter(w, id, { hard: BOSSES.has(id) ? 0 : wave.hard, hearts: own });
      if (seat !== false) { wave.list.shift(); came(w, seat, id); }
      wave.next = ticks(there < 2 ? 0.5 : 1.6);
    }
    return;
  }
  if (there) return;
  if (goesOn(stop)) { if (stop.waves.length) { nextWave(w); wave.next = AGAIN; } return; }
  tale.done = wave.cleared = wave.n;
  if (wave.n >= stop.waves.length) { win(w); return; }
  w.shots = w.shots.filter((s) => s.owner < FIRST_FOE);
  me.hearts = Math.min(me.most, me.hearts + 1);
  if (mustLive(stop)) w.players[1].hearts = Math.min(w.players[1].most, w.players[1].hearts + 2);
  if (stop.picks) Object.assign(wave, { phase: 'pick', left: PICK, cards: dealCards(w) });
  else Object.assign(wave, { phase: 'ready', n: wave.n + 1, left: READY, since: 0 });
}

/** Which stars this was worth: done, and the two other goals. */
export function starsOfRun(w) {
  const { wave } = w;
  const { won } = wave.tale;
  const p = w.players[0];
  const DONE = { fast: (n) => wave.time * DT <= n, safe: (n) => p.lost <= n, kos: (n) => wave.kos >= n };
  return [won, ...wave.stop.stars.map(({ kind, n }) => won && DONE[kind](n))];
}
