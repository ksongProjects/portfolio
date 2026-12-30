// The Hydrochamber: a silo in which any weapon with any upgrades, traits and finds can be tried on dummies, and measured.
// It runs on the phone with the rules of every match, and what is measured is what really happens there: `watch` of the world hears of every
// shot and of every heart that is lost. The dummies never shoot, so nothing here says how well a build protects you.
// The server only takes the results, and only from who agreed to that, see chamber.js there.
import { DT, canDash, cellOf, createWorld, landings, newPlayer, rangeOf, splashOf, step } from './arcade.js';
import { STARTER, TOP_LEVEL, isAmmo, isGun, isTrait, learn, pointsLeft, slotsOf, statsOf, whyNotLearn, xpFor } from './arcade-gear.js';
import { SWIFT } from './arcade-powers.js';
import { KINDS } from './arcade-waves.js';

/** Goes up when results cannot be compared with older ones any more. */
export const CHAMBER = 2;
/** The wording of the question that opens the Hydrochamber. With another one everybody is asked again. */
export const CHAMBER_TERMS = '2026-12-30';

const ticks = (seconds) => Math.round(seconds / DT);
const FIRST = 3; // the seat of the first dummy: from here on they play against you
const FULL = ticks(5); // a weapon that fills is full long before that

/** Who stands there. hearts and how long nothing hurts them are those of the real ones. */
export const DUMMIES = {
  still: { name: 'Player, standing', about: 'Four hearts, and after a hit nothing hurts for a moment' },
  walker: { name: 'Player, walking', about: 'The same, but always on the move' },
  crowd: { name: 'Small foes', about: 'Five Drips with one heart each, close together' },
  giant: { name: 'Giant', about: 'The Rust Marshal. It gets more hearts against stronger weapons, and you shoot further, as in the story' },
};
/** How far away, in cells. */
export const DISTANCES = { near: { name: 'Near', cells: 3 }, middle: { name: 'Middle', cells: 5 }, far: { name: 'Far', cells: 9 } };
/** What the robot does while it measures. */
export const STYLES = { stand: { name: 'Stand still' }, move: { name: 'Walk and dash' } };
/** What lies in boxes or comes between waves, and how often you can have it. */
export const FINDS = { power: 2, wake: 1, downpour: 2, shoes: 1 };

const DRIPS = [[0, 0], [0, -1], [0, 1], [-1, -2], [-1, 2]]; // in a bow, so all of them are about as far away

// ---------- builds ----------

export const newBuild = () => ({ gun: STARTER, ammo: [], traits: [], finds: { power: 0, wake: 0, downpour: 0, shoes: 0 }, low: false });
const heroOf = (traits) => ({ xp: xpFor(TOP_LEVEL), traits });
/** Those of a list that can really be learned together at the highest level, in an order in which that works. */
function learned(list) {
  const hero = heroOf([]);
  let left = [...new Set(list)].filter(isTrait);
  for (let n = -1; n !== hero.traits.length;) {
    n = hero.traits.length;
    left = left.filter((id) => learn(hero, id) !== '');
  }
  return hero.traits;
}
/** Whatever comes in: a build that is possible in the game. */
export function cleanBuild(build) {
  const { gun, ammo, traits, finds, low } = build && typeof build === 'object' ? build : {};
  const own = isGun(gun) ? gun : STARTER;
  return {
    gun: own,
    ammo: [...new Set(Array.isArray(ammo) ? ammo.slice(0, 20) : [])].filter(isAmmo).slice(0, slotsOf({ gun: own })),
    traits: learned(Array.isArray(traits) ? traits.slice(0, 100) : []),
    finds: Object.fromEntries(Object.entries(FINDS).map(([id, most]) => [id, Math.max(0, Math.min(most, Math.floor(Number(finds?.[id])) || 0))])),
    low: low === true,
  };
}
/** Another weapon keeps the upgrades, as many as fit. */
export const withGun = (build, gun) => cleanBuild({ ...build, gun });
/** In or out. With all places full, the one that has been in for longest makes room. */
export const withAmmo = (build, id) => ({ ...build, ammo: build.ammo.includes(id) ? build.ammo.filter((a) => a !== id) : [...build.ammo, id].slice(-slotsOf(build)) });
/** One more of it, and after the last one none. */
export const withFind = (build, id) => ({ ...build, finds: { ...build.finds, [id]: (build.finds[id] + 1) % (FINDS[id] + 1) } });
/** Learned, or forgotten again together with everything that needs it. */
export function withTrait(build, id) {
  if (build.traits.includes(id)) return { ...build, traits: learned(build.traits.filter((o) => o !== id)) };
  const hero = heroOf([...build.traits]);
  learn(hero, id);
  return { ...build, traits: hero.traits };
}
/** Why a trait cannot be learned here, as in `whyNotLearn`, and the points that are left. */
export const whyNotTrait = (build, id) => whyNotLearn(heroOf(build.traits), id);
export const pointsIn = (build) => pointsLeft(heroOf(build.traits));
/** What the hero of this build brings along. */
export const kitFor = ({ gun, ammo, traits, finds }) => ({ gun, traits: [...traits], ammo: [...ammo, ...['power', 'wake', 'downpour'].flatMap((id) => Array(finds[id]).fill(id))] });

const SHOWS = ['belly', 'undertow', 'steady', 'ricochet', 'marked', 'draw', 'drop', 'double', 'chain', 'black', 'static', 'hail', 'cloud', 'zero', 'trap', 'fountain'];
/** The parts of a build that can change a result, each with the build that lacks only this: { kind, id, without }. */
export function partsOf(build) {
  const list = build.ammo.filter((id) => !['crush', 'heart'].includes(id)).map((id) => ({ kind: 'ammo', id, without: { ...build, ammo: build.ammo.filter((a) => a !== id) } }));
  for (const id of ['power', 'wake', 'downpour']) if (build.finds[id]) list.push({ kind: 'find', id, without: { ...build, finds: { ...build.finds, [id]: 0 } } });
  for (const id of build.traits) if (SHOWS.includes(id)) list.push({ kind: 'trait', id, without: { ...build, traits: build.traits.filter((o) => o !== id) } }); // only this one, not what comes after it
  return list;
}

// ---------- the room ----------

/** How long nothing hurts one of them after a hit: so long it also stays away before the next one comes. */
const BACK = { still: ticks(1.1), walker: ticks(1.1), crowd: ticks(0.5), giant: ticks(0.75) };
const PAUSE = ticks(1.5); // before all of them are back
const LONGEST = ticks(4);
const RESTS = ticks(4); // no shot and no hit for so long: you are doing something else

function place(w) {
  const { dummy, cells, home } = w.chamber;
  const [x, y] = [home.x + cells, home.y];
  const add = (kit, dx = 0, dy = 0, more = {}) => w.players.push(Object.assign(newPlayer(kit, w.players.length, x + dx, y + dy), { dir: 4 }, more));
  const kind = (id) => ({ kind: 1 + Object.keys(KINDS).indexOf(id), pace: KINDS[id].pace });
  if (dummy === 'crowd') DRIPS.forEach(([dx, dy], n) => add(KINDS.drip, dx, dy, { ...kind('drip'), turn: n * 20 }));
  else if (dummy === 'giant') {
    const hearts = Math.round(KINDS.marshal.hearts * 3 * (1 + (statsOf(w.players[0]).damage - 1) * 0.5)); // as in openDuel
    add({ ...KINDS.marshal, hearts }, 0, 0, { ...kind('marshal'), big: true, huge: true });
  } else add({ gun: STARTER, ammo: [] });
}

/** `stream`: each dummy is back as soon as it can be, instead of all together. */
export function createChamber({ build, dummy = 'still', distance = 'near', stream = false, random = Math.random }) {
  const w = createWorld({ map: 'silo', kits: [kitFor(build), null, null], random, drops: '' });
  const [me] = w.players;
  const { cells } = DISTANCES[distance];
  const home = { x: (w.wide - 1) / 2 - Math.ceil(cells / 2), y: (w.tall - 1) / 2 };
  Object.assign(me, home, { home: [home.x, home.y], dir: 2, charge: FULL, bubble: 0 });
  Object.assign(w, {
    tick: 0, boxes: [], chamber: { build, dummy, distance, cells, home, stream, since: -1, out: -1 },
    wave: { variant: 'chamber', n: 1, phase: 'fight', list: [], cards: [], cleared: 0, kos: 0, points: 0, time: 0, minds: [], bullets: [], sweep: null, duel: dummy === 'giant', grand: dummy === 'giant' },
  });
  place(w);
  resetMeter(w);
  w.watch = { shot: () => pulled(w), hit: (p, hit, took) => wetted(w, p, hit, took) };
  return w;
}

/** All of them are there again, with all their hearts. */
function refill(w, p) {
  Object.assign(p, { alive: true, x: p.home[0], y: p.home[1], dir: 4, hearts: p.most, safe: 0, cold: 0, frozen: 0, thaws: 0, outAt: null, back: 0, came: w.tick });
}
/** Where a dummy walks now. */
function steps(w, p) {
  const { dummy } = w.chamber;
  const [x, y] = p.home;
  const goal = { x, y };
  if (dummy === 'walker') goal.y = y + (p.up ? -3 : 3);
  if (dummy === 'crowd') goal.y = y + (Math.floor((w.tick + p.turn) / 50) % 2 ? 0.7 : -0.7);
  const [dx, dy] = [goal.x - p.x, goal.y - p.y];
  if (dummy === 'walker' && Math.abs(dy) < 0.1) p.up = !p.up;
  const across = Math.abs(dx) > 0.1 ? (dx > 0 ? 2 : 4) : 0; // a splash that pulls has moved it
  const along = Math.abs(dy) > 0.1 ? (dy > 0 ? 3 : 1) : 0;
  return dummy === 'giant' ? null : { dir: along || across, also: along ? across : 0 };
}

/** One tick. Your own water does nothing to you here. */
export function stepChamber(w, input) {
  const { chamber } = w;
  const [me] = w.players;
  me.safe = Math.max(me.safe, 2);
  me.hearts = chamber.build.low ? 1 : me.most;
  if (chamber.build.finds.shoes) me.swift = SWIFT.time;
  step(w, w.players.map((p, seat) => (seat === 0 ? input : p?.alive ? steps(w, p) : null)));
  w.wave.time += 1;
  const { meter } = chamber;
  const dummies = w.players.slice(FIRST);
  if (chamber.stream || (chamber.out < 0 && w.tick - meter.last <= RESTS)) { // by hand only the time counts in which you shoot and somebody is there
    meter.ticks += 1;
    if (dummies.some((p) => p.alive && (p.cold || p.frozen))) meter.slow += 1;
  }
  if (chamber.stream) {
    for (const p of dummies) if (!p.alive && w.tick - p.outAt >= BACK[chamber.dummy]) refill(w, p);
    return;
  }
  if (dummies.some((p) => p.alive)) return;
  if (chamber.out < 0) {
    chamber.out = w.tick;
    if (chamber.since >= 0) meter.soaks.push(w.tick - chamber.since);
  }
  const waited = w.tick - chamber.out;
  if (waited < PAUSE || (waited < LONGEST && (w.shots.length || w.blasts.size))) return;
  dummies.forEach((p) => refill(w, p));
  Object.assign(chamber, { since: -1, out: -1 });
}

// ---------- counting ----------

export function resetMeter(w) {
  w.chamber.meter = { ticks: 0, pulls: 0, hits: new Set(), damage: 0, by: {}, log: [], slow: 0, soaks: [], tanks: [], last: -Infinity };
}
function pulled(w) {
  const { chamber } = w;
  const { meter } = chamber;
  const [me] = w.players;
  meter.last = w.tick;
  meter.pulls += 1;
  if (me.rounds === statsOf(me).mag - 1) meter.tanks.push([w.tick, meter.pulls]); // the first one of a full tank
  if (chamber.since < 0 && chamber.out < 0) chamber.since = w.tick;
  return meter.pulls;
}
/** Where the water of a hit came from: 'direct', 'splash', or what made it. */
function wayOf(p, { tag, from }) {
  if (tag || from?.tag) return tag ?? from.tag;
  if (!from || from.fan) return 'direct';
  const [dx, dy] = [Math.abs(from.x - p.x), Math.abs(from.y - p.y)];
  return (p.huge ? Math.max(dx, dy) <= 1.5 : Math.hypot(dx, dy) < 0.75) ? 'direct' : 'splash';
}
function wetted(w, p, hit, took) {
  if (p.seat < FIRST) return;
  const { chamber } = w;
  const { meter } = chamber;
  if (chamber.since < 0) chamber.since = w.tick;
  meter.last = w.tick;
  const way = wayOf(p, hit);
  meter.by[way] = (meter.by[way] ?? 0) + took;
  meter.damage += took;
  meter.log.push([w.tick, took]);
  if (hit.from?.pull) meter.hits.add(hit.from.pull);
}
const WINDOW = ticks(2);
/** The most hearts in any two seconds. */
function best(log) {
  let [most, sum, k] = [0, 0, 0];
  for (const [tick, took] of log) {
    sum += took;
    while (log[k][0] <= tick - WINDOW) { sum -= log[k][1]; k += 1; }
    most = Math.max(most, sum);
  }
  return most;
}
const short = (n) => Math.round(n * 100) / 100;
/** What the meter says: hearts a second over all the time and in the best two seconds, the part of the shots that hit, hearts for a full tank, the part of the time somebody was slow, and where the hearts came `from`. */
export function readMeter(w) {
  const { meter } = w.chamber;
  const { mag } = statsOf(w.players[0]);
  const { ticks: time, pulls, damage, soaks, tanks } = meter;
  const [a, b] = [tanks[0], tanks.at(-1)];
  return {
    seconds: short(time * DT),
    soak: soaks.length ? short((soaks.reduce((sum, t) => sum + t, 0) / soaks.length) * DT) : null,
    soaks: soaks.length,
    rate: b && b[0] > a[0] ? short((b[1] - a[1]) / ((b[0] - a[0]) * DT)) : null,
    dps: time ? short(damage / (time * DT)) : 0,
    burst: short(best(meter.log) / 2),
    hit: pulls ? short(meter.hits.size / pulls) : 0,
    tank: pulls ? short((damage / pulls) * mag) : 0,
    slow: time ? short(meter.slow / time) : 0,
    from: Object.fromEntries(Object.entries(meter.by).sort((x, y) => y[1] - x[1]).map(([id, n]) => [id, short(n / damage)])),
  };
}

// ---------- the robot ----------

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const LEAD = 0.4; // as much as the app aims ahead, see aim.js there
const LOOK = 10; // ticks, to see which way somebody is walking before the first shot
const AWAY = 0.3; // seconds; a held button does not shoot before this at somebody whom nothing hurts yet

/** Does the same as a thumb that stays on the big button. */
function newRobot({ style, idle = false }) {
  const mind = { pick: -1, trail: [], up: false, dashes: 0 };
  /** Where to shoot so that they get wet and we do not. */
  const spotFor = (w, me, foe) => {
    const stats = { ...statsOf(me), range: rangeOf(w, me) };
    const then = mind.trail[0]?.[foe.seat];
    const time = mind.trail.length * DT;
    const v = then && time > 0.05 ? { x: (foe.x - then.x) / time, y: (foe.y - then.y) / time } : { x: 0, y: 0 };
    if (stats.homing || Math.hypot(v.x, v.y) > 12) Object.assign(v, { x: 0, y: 0 });
    let goal = foe;
    for (let n = 0; n < 2; n += 1) {
      const flies = (stats.flight[0] + stats.flight[1] * Math.min(stats.range, far(me, goal))) * LEAD;
      goal = { x: foe.x + v.x * flies, y: foe.y + v.y * flies };
    }
    const way = far(me, goal) || 1;
    const [ux, uy] = [(goal.x - me.x) / way, (goal.y - me.y) / way];
    const wets = (to, p) => { const [cx, cy] = cellOf(p); return landings(w, me, to).some((l) => splashOf(w, { ...stats, fx: me.x, fy: me.y, x: l.x, y: l.y }).some((c) => c.x === cx && c.y === cy)); };
    if (!stats.fan && !stats.roll) for (let n = 0; n <= Math.min(3, stats.splash); n += 0.5) {
      const to = { x: goal.x + ux * n, y: goal.y + uy * n };
      if (wets(to, goal) && !wets(to, me)) return to;
    }
    return goal;
  };
  return (w) => {
    const [me] = w.players;
    const { home } = w.chamber;
    const input = { dir: 0, also: 0, dash: 0, aim: null, target: -1, fire: 0 };
    if (style === 'move') { // up and down, and now and then a dash in and a dash out again
      const goesIn = mind.dashes % 2 === 0;
      const soon = !goesIn && me.wind < ticks(0.9);
      const x = soon ? home.x + 2 : home.x;
      const y = home.y + (mind.up ? -2 : 2);
      if (Math.abs(y - me.y) < 0.15) mind.up = !mind.up;
      const across = Math.abs(x - me.x) > 0.15 ? (x > me.x ? 2 : 4) : 0;
      Object.assign(input, { dir: y > me.y ? 3 : 1, also: across });
      if (canDash(me) && !me.rush && (goesIn || !across)) { Object.assign(input, { dir: goesIn ? 2 : 4, also: 0, dash: 1 }); mind.dashes += 1; }
    }
    const stats = statsOf(me);
    const reach = rangeOf(w, me) + Math.min(1, stats.splash) + 0.3;
    const list = w.players.filter((p) => p?.alive && p.seat >= FIRST && w.tick - (p.came ?? 0) >= LOOK && far(me, p) <= reach);
    const foe = list.find((p) => p.seat === mind.pick) ?? list.sort((a, b) => far(me, a) - far(me, b))[0];
    mind.pick = foe?.seat ?? -1;
    const ready = !me.load && stats.full >= 1;
    if (idle && ready) Object.assign(input, { aim: { x: me.x + 5, y: me.y }, fire: 1 });
    else if (ready && foe && foe.safe * DT < stats.flight[0] + stats.flight[1] * far(me, foe) + AWAY) Object.assign(input, { aim: spotFor(w, me, foe), target: foe.seat, fire: 1 });
    mind.trail.push(w.players.map((p) => p && { x: p.x, y: p.y }));
    if (mind.trail.length > LOOK) mind.trail.shift();
    return input;
  };
}

/** Repeatable random numbers: the same build always gets the same result. */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROUNDS = 5; // how often it soaks them from a full tank
const ENOUGH = ticks(60); // or fewer, when they take that long together
const TOO_LONG = ticks(150); // and for the first time it may take so long
const STREAM = ticks(60);
const FREE = ticks(12);
const PIECE = 60; // ticks between two times of saying how far it is

/**
 * Measures a build the same way every time. A generator, so the phone can draw in between: it hands out how far it is, from 0 to 1, and returns the result.
 * First from a full tank until all are soaked, again and again. Then a minute on dummies that come back at once, reloading included. Then shooting at nobody, for the pace alone.
 * `soak` is null when it did not get there, and `reach` false when nobody was close enough to shoot at. `quick` leaves out all but the second part.
 */
export function* measuring({ build, dummy, distance, style = 'stand', quick = false }) {
  const setting = { build, dummy, distance };
  const whole = ENOUGH + STREAM + FREE;
  let done = 0;
  const run = function* run(w, robot, most, over = () => false) {
    for (let n = 0; n < most && !over(); n += 1) {
      stepChamber(w, robot(w));
      if (n % PIECE === PIECE - 1) yield Math.min(1, quick ? n / STREAM : (done + n) / whole);
    }
    done = Math.min(whole, done + (most === TOO_LONG ? ENOUGH : most));
  };
  const result = { hearts: 0, reach: false, soak: null, rate: null, dps: 0, burst: 0, hit: 0, tank: 0, slow: 0, from: {} };
  const stream = createChamber({ ...setting, stream: true, random: dice(7) });
  result.hearts = stream.players.slice(FIRST).reduce((sum, p) => sum + p.hearts, 0);
  if (!quick) {
    const w = createChamber({ ...setting, random: dice(5) });
    const { meter } = w.chamber;
    let known = 0;
    yield* run(w, newRobot({ style }), TOO_LONG, () => {
      if (known && w.tick >= ENOUGH) return true;
      if (meter.soaks.length > known) { // the next round starts from a full tank again
        const [me] = w.players;
        if (w.chamber.out >= 0) return meter.soaks.length >= ROUNDS;
        known = meter.soaks.length;
        Object.assign(me, { load: 0, fill: 0, rounds: statsOf(me).mag, charge: FULL });
      }
      return false;
    });
    result.soak = readMeter(w).soak;
  }
  yield* run(stream, newRobot({ style }), STREAM);
  const { dps, burst, hit, tank, slow, from } = readMeter(stream);
  Object.assign(result, { dps, burst, hit, tank, slow, from, reach: stream.chamber.meter.pulls > 0 });
  if (!quick) {
    const w = createChamber({ ...setting, dummy: 'still', random: dice(9) });
    w.players.length = FIRST;
    yield* run(w, newRobot({ style: 'stand', idle: true }), FREE);
    result.rate = readMeter(w).rate;
  }
  return result;
}
/** The same in one go. */
export function measure(setting) {
  const run = measuring(setting);
  for (;;) { const { done, value } = run.next(); if (done) return value; }
}
