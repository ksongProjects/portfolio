import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { DT, SEATS, TRIP, TRIPS, at, beltAt, canSee, cellsOf, createWorld, groundOf, isGate, isSiege, isTrip, mapOf, mapsFor, mates, pack, packBoard, partOf, seconds, sizeOf, step, tideNow, unpack, unpackBoard, wayOf } from '../rules/arcade.js';
import { AMMO, GUNS, HEARTS } from '../rules/arcade-gear.js';
import { CAST, CHAPTERS, PER_STAR, STORY, goalText, isOpen, nextOf, rolesOf, starsIn, starsOf, wonLevel } from '../rules/arcade-story.js';
import { createArcadeBot } from '../rules/arcade-bot.js';
import { createProfiles } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { seeded } from './seeded.js';

const KEY = 'a-key-for-the-story-1';
const soon = () => new Promise((done) => { setTimeout(done, 5); });

/** One person in a story room, and everything the server told them. */
async function enter(story, { profiles = createProfiles(), key = KEY } = {}) {
  const got = [];
  const room = new ArcadeRoom({ code: 'STORY', send: (ws, msg) => got.push(msg), profiles, story });
  const ws = { close() {} };
  assert.equal(room.join(ws, { name: 'Mo', key }), true);
  await soon();
  return { room, ws, got, profiles, last: (t) => got.filter((m) => m.t === t).at(-1) };
}
const foesOut = (world) => world.players.forEach((p, i) => { if (p && i) Object.assign(p, { alive: false, outAt: 1, hearts: 0 }); });
function playOut(room) { for (let n = 0; n < 200 && room.world; n += 1) room.tick(Date.now()); }

test('every level can be played: its map, people, weapons and words exist', () => {
  assert.equal(new Set(STORY.map((l) => l.id)).size, STORY.length);
  for (const l of STORY) {
    assert.ok(mapOf(l.map) && CHAPTERS.some((c) => c.id === l.chapter), l.id);
    assert.equal(l.stars.length, 2);
    for (const star of l.stars) assert.match(goalText(star), /\w/);
    assert.ok(l.scene.length);
    for (const [who, line] of [...l.scene, ...l.after]) assert.ok(CAST[who] && line.length < 130, `${l.id}: ${line}`);
    for (const who of Object.keys(l.foes)) assert.ok(CAST[who].seat >= SEATS / 2, 'the gang sits on its own side');
    for (const who of Object.keys(l.friends ?? {})) assert.ok(isSiege(l.map) && CAST[who].seat < SEATS / 2);
    for (const kit of [l.lend, ...Object.values({ ...l.foes, ...l.friends })]) {
      assert.ok(!kit?.gun || GUNS[kit.gun]);
      for (const id of kit?.ammo ?? []) assert.ok(AMMO[id]);
    }
  }
});

test('levels open one after the other', () => {
  const [one, two, three] = STORY;
  assert.deepEqual([isOpen({}, one.id), isOpen({}, two.id), isOpen({ [one.id]: 1 }, two.id), isOpen({ [one.id]: 3 }, three.id), isOpen({}, 'nothing')], [true, false, true, false, false]);
  assert.equal(nextOf(one.id), two);
  assert.equal(nextOf('dry-8'), null);
  const trips = STORY.filter((l) => l.trip);
  for (const trip of trips) assert.deepEqual([isOpen({}, trip.id), isOpen({ [trip.trip]: 1 }, trip.id), nextOf(trip.id)], [false, true, null], 'a trip lies beside the road');
  assert.ok(trips.length && STORY.every((l) => !nextOf(l.id)?.trip));
  assert.deepEqual(trips.map((l) => l.map).sort(), Object.keys(TRIPS).sort(), 'each long map has its level');
  assert.equal(starsIn({ [one.id]: 2, [two.id]: 3 }), 5);
});

test('a gang does not hurt each other, kits may bring more hearts, and `until` ends a game', () => {
  const kit = { gun: 'pistol', ammo: [] };
  const w = createWorld({ map: 'town', kits: [kit, null, null, kit, { ...kit, hearts: 8 }, null], gang: true, until: 2 });
  assert.deepEqual([mates(w, 3, 4), mates(w, 0, 3), mates(w, 0, 1), mates(w, 3, 3)], [true, false, false, false]);
  assert.deepEqual([w.players[0].hearts, w.players[4].hearts, unpack(pack(w)).players[4].most, unpack(pack(w)).players[0].most], [HEARTS, 8, 8, HEARTS]);
  const level = { until: 2, stars: [{ kind: 'safe', n: 0 }, { kind: 'kos', n: 1 }] };
  while (w.over === null) step(w, []);
  assert.ok(Math.abs(w.over * DT - 2) < 0.1);
  assert.equal(wonLevel(w, 0, level), true);
  assert.deepEqual(starsOf(w, 0, level), [true, true, false]);
  w.players[0].alive = false;
  assert.deepEqual(starsOf(w, 0, level), [false, false, false], 'no win, no stars');
});

test('a level starts at once with the people of the story, and nobody else gets in', async () => {
  const { room, last } = await enter('dry-1');
  assert.equal(room.phase, 'play');
  assert.deepEqual(room.world.players.map((p) => p?.hearts ?? 0), [HEARTS, 0, 0, 0, 0, 2]);
  assert.deepEqual([last('arcadeLobby').story, last('arcadeLobby').players[5].name], ['dry-1', 'Twig']);
  assert.equal(room.join({}, { name: 'Stranger' }), false);
});

test('winning gives stars and gold once, and opens the next level', async () => {
  const { room, last, profiles } = await enter('dry-1');
  const profile = await profiles.get(KEY);
  room.world.tick = 100;
  foesOut(room.world);
  playOut(room);
  assert.deepEqual(last('arcadeLobby').result, { story: 'dry-1', done: [true, true, true], fresh: 3 });
  assert.equal(profile.story['dry-1'], 3);
  assert.ok(profile.gold >= 3 * PER_STAR.gold);
  assert.equal(last('arcadePay').profile.story['dry-1'], 3);
  assert.equal(room.phase, 'lobby');
  room.leave(room.seats[0].ws);
  assert.equal(room.tick(Date.now()), false, 'a finished level is thrown away at once');

  const before = profile.gold;
  const again = await enter('dry-1', { profiles });
  again.room.world.tick = 100;
  again.room.world.players[0].lost = 3;
  foesOut(again.room.world);
  playOut(again.room);
  assert.deepEqual(again.last('arcadeLobby').result, { story: 'dry-1', done: [true, true, false], fresh: 0 });
  assert.equal(profile.story['dry-1'], 3, 'the best try counts');
  assert.ok(profile.gold - before < PER_STAR.gold);
  assert.equal((await enter('dry-2', { profiles })).room.phase, 'play');
});

const url = process.env.TEST_DATABASE_URL;
test('stars are kept in the database, together with the gold', { skip: !url }, async () => {
  const key = randomBytes(16).toString('hex');
  const one = createProfiles(url);
  const profile = await one.get(key);
  profile.story['dry-1'] = 2;
  profile.found.a1 = 'twin';
  one.pay(profile, { gold: 5, xp: 7 });
  await one.store.close();
  const two = createProfiles(url);
  const { story, gold, xp, found } = await two.get(key);
  assert.deepEqual({ story, gold, xp, found }, { story: { 'dry-1': 2 }, gold: 5, xp: 7, found: { a1: 'twin' } });
  await two.store.close();
});

test('losing ends the level soon and gives no stars', async () => {
  const { room, last, profiles } = await enter('dry-1');
  room.world.tick = 100;
  Object.assign(room.world.players[0], { alive: false, outAt: 100, hearts: 0 });
  playOut(room);
  assert.deepEqual(last('arcadeLobby').result.done, [false, false, false]);
  assert.deepEqual((await profiles.get(KEY)).story, {});
});

test('a level that is not open yet, and a broken database, are told', async () => {
  const early = await enter('dry-4');
  assert.match(early.last('error').message, /level before/);
  assert.equal(early.room.world, null);
  const broken = await enter('dry-1', { profiles: { get: async () => { throw new Error('no database'); } } });
  assert.match(broken.last('error').message, /could not be loaded/);
});

test('in the siege your friends play on your side, with the weapon the story gives them', async () => {
  const profiles = createProfiles();
  (await profiles.get(KEY)).story['dry-6'] = 1;
  const { room } = await enter('dry-7', { profiles });
  assert.equal(room.world.players.filter(Boolean).length, SEATS);
  assert.equal(room.world.players[CAST.granny.seat].gun, 'bazooka');
  assert.equal(mates(room.world, 0, CAST.granny.seat), true);
});

const pistol = (hearts) => ({ gun: 'pistol', ammo: [], ...(hearts && { hearts }) });
const still = { dir: 0, also: 0, aim: null, fire: 0 };
function trip(map = 'pipe') {
  const w = createWorld({ map, kits: [pistol(), null, null, pistol(1), pistol(2), pistol(3)], gang: true, random: seeded(4) });
  w.tick = 0;
  return w;
}
const run = (w, n) => { for (let i = 0; i < n; i += 1) step(w, [still]); };
const put = (w, p, i) => Object.assign(p, { x: i % w.wide, y: Math.floor(i / w.wide) });

test('a trip is long, can be walked from one end to the other, and is no map for a match', () => {
  for (const [map, { rows, gates, water }] of Object.entries(TRIPS)) {
    const { wide, tall } = sizeOf(map);
    assert.ok(tall === 11 && wide > 40 && rows.every((row) => row.length === wide), map);
    assert.ok(!['solo', 'crown', 'teams'].some((mode) => mapsFor(mode).includes(map)));
    assert.deepEqual(['S', 'a', 'b', 'c'].map((c) => cellsOf(map, c).length), [1, 1, 1, 1]);
    const valves = gates.map((_, n) => cellsOf(map, 'V').filter((i) => partOf(map, i % wide) === n));
    assert.deepEqual(valves.map((list) => list.length), gates.map((by) => (by === 'valve' ? 1 : 0)), 'each gate has its own valve in front of it');
    assert.equal(partOf(map, wide - 1), gates.length);
    // One part after the other: nothing leads around a gate, and boxes are all that is ever in the way.
    const walkable = (open) => {
      const seen = new Set(cellsOf(map, 'S'));
      for (const i of seen) for (const d of [1, -1, wide, -wide]) {
        const j = i + d;
        const c = Math.abs((i % wide) - (j % wide)) > 1 ? '#' : rows.join('')[j] ?? '#';
        if (c !== '#' && (c !== 'G' || partOf(map, j % wide) <= open)) seen.add(j);
      }
      return seen;
    };
    gates.forEach((by, n) => {
      const seen = walkable(n);
      assert.equal([...seen].some((i) => partOf(map, i % wide) > n), false, `${map}: a way around gate ${n}`);
      if (by === 'valve') assert.ok(seen.has(valves[n][0]));
    });
    assert.ok(water < valves.at(-1)[0] % wide, 'the water starts behind whoever turns the last valve');
    assert.ok(cellsOf(map, 'E').every((i) => walkable(gates.length).has(i)));
  }
});

test('gates open for who beats the gang and turns the valve, and the way out wins', () => {
  const w = trip();
  const [me] = w.players;
  const open = () => cellsOf('pipe', 'G').filter((i) => w.grid[i] === '.').length;
  assert.deepEqual([me.x, w.players[3].x < 19, w.players[5].x > 19, isGate('pipe', cellsOf('pipe', 'G')[0])], [0, true, true, true]);
  put(w, me, cellsOf('pipe', 'V')[0]);
  run(w, TRIP.valve + 5);
  assert.deepEqual([w.trip.open, w.trip.valve], [0, 0], 'the valve only turns once you are there');
  Object.assign(me, { hearts: 1 });
  w.players[3].alive = false;
  run(w, 2);
  assert.equal(open(), 0);
  w.players[4].alive = false;
  run(w, 2);
  assert.deepEqual([w.trip.open, open(), me.hearts], [1, 3, 1 + TRIP.rest]);
  assert.deepEqual(wayOf(w), cellsOf('pipe', 'V'));
  run(w, TRIP.valve - 10);
  assert.deepEqual([w.trip.open, w.trip.water, w.over], [1, -1, null]);
  const copy = Object.assign(unpack(JSON.parse(JSON.stringify(pack(w)))), unpackBoard(JSON.parse(JSON.stringify(packBoard(w)))));
  assert.deepEqual([copy.trip.open, copy.trip.valve, copy.trip.water, copy.trip.done, copy.wide], [1, w.trip.valve, -1, false, w.wide]);
  run(w, 12);
  assert.deepEqual([w.trip.open, open()], [2, 3], 'the first gate is under water by now');
  assert.ok(w.trip.water > 0);
  assert.deepEqual(wayOf(w), cellsOf('pipe', 'E'));
  put(w, me, cellsOf('pipe', 'E')[0]);
  step(w, [still]);
  assert.deepEqual([w.trip.done, w.over, wonLevel(w, 0, {}), wonLevel(trip(), 0, {})], [true, w.tick, true, false]);
});

test('the water follows, takes a heart, washes you on, and waits a moment', () => {
  const w = trip();
  const [me] = w.players;
  Object.assign(w.trip, { open: 2, water: 41 });
  for (const i of cellsOf('pipe', 'G')) w.grid[i] = '.';
  Object.assign(me, { x: 47, y: 5 });
  while (w.trip.water < 46.9) step(w, [still]);
  assert.deepEqual([me.hearts, me.alive, w.players[3].alive, w.players[5].alive], [HEARTS, true, false, false]);
  run(w, 5);
  assert.equal(me.hearts, HEARTS - 1);
  assert.ok(me.x > w.trip.water && w.grid[Math.round(me.y) * w.wide + Math.round(me.x)] !== '~');
  const { water } = w.trip;
  run(w, TRIP.hold - 10);
  assert.equal(w.trip.water, water);
  run(w, 60);
  assert.ok(w.trip.water > water);
  while (w.over === null && me.alive) step(w, [still]);
  assert.equal(me.alive, false, 'whoever never runs loses in the end');
  assert.equal(w.trip.done, false);
  const late = trip();
  late.tick = 200 / DT;
  assert.equal(tideNow(late).rings, 0, 'no tide');
  late.tick = TRIP.time / DT;
  step(late, [still]);
  assert.ok(late.over !== null && !wonLevel(late, 0, {}));
  assert.equal(beltAt(w, 41, 4), 2);
  assert.equal(at(w, 84, 0), '#');
});

test('in the long field the guards stand behind the first gate, corn hides them, and you may sneak past', () => {
  const w = trip('field');
  const [me, crumb, dusty, twig] = w.players.filter(Boolean);
  assert.deepEqual([crumb, dusty, twig].map((p) => partOf('field', p.x)), [0, 1, 1], 'one alone, then two');
  const corn = groundOf('field').findIndex((c, i) => c === '%' && partOf('field', i % w.wide) === 1);
  put(w, me, cellsOf('field', 'V')[0]);
  put(w, dusty, corn);
  assert.deepEqual([canSee(w, me, dusty), canSee(w, dusty, me)], [false, true]);
  put(w, me, corn + 1);
  assert.equal(canSee(w, me, dusty), true, 'right beside each other');
  crumb.alive = false;
  Object.assign(me, { safe: 1000 });
  put(w, me, cellsOf('field', 'V')[0]);
  run(w, TRIP.valve - 1);
  assert.deepEqual([w.trip.open, dusty.alive, twig.alive], [1, true, true]);
  run(w, 2);
  assert.equal(w.trip.open, 2, 'nobody has to be knocked out for the valve');
});

test('on the night shift each valve opens its own gate, and only the last one lets the water out', () => {
  const w = trip('night');
  const [me, ...gang] = w.players.filter(Boolean);
  assert.deepEqual(gang.map((p) => partOf('night', p.x)), [0, 1, 2], 'one in each part');
  const [first, second] = cellsOf('night', 'V').sort((a, b) => (a % w.wide) - (b % w.wide));
  const open = () => cellsOf('night', 'G').filter((i) => w.grid[i] === '.').map((i) => partOf('night', i % w.wide));
  Object.assign(me, { safe: 1000, hearts: 1 });
  gang[0].alive = false;
  run(w, 2);
  assert.deepEqual([w.trip.open, wayOf(w)], [1, [first]]);
  put(w, me, second);
  run(w, TRIP.valve + 5);
  assert.deepEqual([w.trip.open, w.trip.valve], [1, 0], 'not the second one first');
  put(w, me, first);
  me.hearts = 1;
  run(w, TRIP.valve + 1);
  assert.deepEqual([w.trip.open, w.trip.valve, w.trip.water, open().includes(3), me.hearts], [2, 0, -1, false, 1 + TRIP.rest]);
  assert.deepEqual(wayOf(w), [second]);
  run(w, TRIP.valve + 5);
  assert.deepEqual([w.trip.open, w.trip.valve], [2, 0], 'the first one is done');
  put(w, me, second);
  run(w, TRIP.valve + 1);
  assert.deepEqual([w.trip.open, open().includes(3), wayOf(w)], [3, true, cellsOf('night', 'E')]);
  assert.ok(w.trip.water > 0 && w.trip.water < me.x);
  const belts = (y) => [...Array(w.wide - me.x).keys()].map((x) => beltAt(w, me.x + x, y)).filter((d, n, all) => d && d !== all[n - 1]);
  assert.deepEqual([belts(5), belts(2)], [[4, 2], [2, 4]], 'against you in the middle, then at the sides');
});

for (const level of STORY.filter((l) => l.trip)) test(`long: a bot of some skill gets through "${level.name}" more often than not`, () => {
  let won = 0;
  for (let n = 0; n < 40; n += 1) {
    const random = seeded(60 + n * 31);
    const w = createWorld({ map: level.map, gang: true, random, kits: [pistol(), null, null, ...rolesOf(level).slice(3).map(({ gun = 'pistol', hearts }) => ({ gun, ammo: [], hearts }))] });
    const bots = w.players.map((p, i) => p && createArcadeBot(i ? { easy: 0.1, normal: 0.5, hard: 0.85 }[rolesOf(level)[i].level] : 0.75, random));
    while (w.over === null && w.players[0].alive) step(w, bots.map((b, i) => b?.(w, i)));
    if (wonLevel(w, 0, level)) { won += 1; assert.ok(seconds(w) > 25 && isTrip(w.map)); }
  }
  assert.ok(won > 20, `${won} of 40`);
});
