import assert from 'node:assert/strict';
import { test } from 'node:test';
import WebSocket from 'ws';
import { DIRS, DT, MAPS, at, canSee, cellOf, isFloor, isFree, move, pack, unpack } from '../rules/arcade.js';
import { HEARTS, statsOf } from '../rules/arcade-gear.js';
import { CAST, STORY, goalText } from '../rules/arcade-story.js';
import { EVENTS, HOW, STOPS, TALE, afterOf, foundBefore, goalOf, nextStop, starsOfTale, stopOf, stopOpen } from '../rules/arcade-tale.js';
import { createTale, readWave, starsOfRun, stepTale } from '../rules/arcade-tale-run.js';
import { KINDS, cardOf, kindOf } from '../rules/arcade-waves.js';
import { enter, pickCard } from '../rules/arcade-wave-run.js';
import { createProfiles } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { startServer } from '../server.js';
import { playStop } from './hero.js';
import { seeded } from './seeded.js';

const KEY = 'a-key-for-pebbles-tale';
const soon = () => new Promise((done) => { setTimeout(done, 5); });
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const foes = (w, id) => w.players.filter((p, i) => i >= 3 && p?.alive && (!id || kindOf(p) === id));
/** A stop that has begun, without anybody of the gang, and nobody comes. */
function calm(id, kit, seed = 3) {
  const w = createTale(id, kit, seeded(seed));
  while (w.wave.phase !== 'fight') stepTale(w, null);
  w.wave.list = [];
  w.wave.next = 1e9;
  for (const p of foes(w)) if (!['pump', 'nest', 'runner'].includes(kindOf(p))) p.alive = false;
  w.wave.fired = new Set(w.wave.stop.events);
  return w;
}
const ENDS = new Set(['clear', 'guard']);
/** Keeps a stop going that would be over without a gang. */
const hold = (w) => { w.wave.list = [{ id: 'drip', hearts: 0 }]; w.wave.next = 1e9; };
const run = (w, seconds, input = null) => { for (let n = 0; n < seconds / DT && w.over === null; n += 1) { if (ENDS.has(w.wave.stop.goal.kind)) hold(w); stepTale(w, typeof input === 'function' ? input(w) : input); } };
const put = (w, id, x, y, more) => {
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (!'#~'.includes(at(w, x + dx, y + dy))) w.grid[(y + dy) * w.wide + x + dx] = '.';
  const seat = enter(w, id, { hard: 0, place: { x, y }, ...more });
  Object.assign(w.players[seat], { safe: 0 });
  w.wave.minds[seat].asleep = 0;
  return [w.players[seat], seat, w.wave.minds[seat]];
};
const wet = (w, p, owner = 0, damage = 1) => w.blasts.set(Math.round(p.y) * w.wide + Math.round(p.x), { left: 2, sides: 0, wet: [{ owner, damage, cold: false, spare: -1 }] });

test('the tale is long, and everybody and everything in it exists', () => {
  assert.equal(TALE.length, 5);
  assert.equal(STOPS.length, 48);
  assert.equal(new Set([...STOPS, ...STORY].map((s) => s.id)).size, STOPS.length + STORY.length);
  const people = (lines) => { for (const [who, text] of lines) { assert.ok(CAST[who], who); assert.ok(text.length > 3 && text.length < 420, text); } };
  for (const s of STOPS) {
    assert.ok(MAPS[s.map], s.map);
    people([...s.scene, ...afterOf(s), ...s.says]);
    for (const e of [...s.events, ...(s.stages ?? []).flatMap((x) => x.event ?? [])]) { assert.ok(EVENTS[e.kind], e.kind); for (const id of e.who ?? []) assert.ok(KINDS[id], id); }
    for (const e of s.events) assert.ok(e.wave <= s.waves.length, s.id);
    for (const text of [...s.waves, ...(s.stages ?? []).map((x) => x.call)]) for (const { id } of readWave(text)) assert.ok(KINDS[id], `${s.id} ${id}`);
    for (const g of s.stars) assert.ok(goalText(g));
    assert.ok(goalOf(s).length < 44 && !goalOf(s).includes('undefined'), goalOf(s));
    assert.ok(s.goal.kind === 'clear' || HOW[s.goal.kind] || s.goal.kind === 'stay');
    if (s.says.length) assert.equal(s.says.length, s.goal.n);
  }
});

test('stops open one after the other, and rewards last until the chapter ends', () => {
  assert.deepEqual([stopOpen({}, 'a1'), stopOpen({}, 'a2'), stopOpen({ a1: 1 }, 'a2'), stopOpen({ a10: 1 }, 'b1'), stopOpen({ a1: 3 }, 'nope')], [true, false, true, true, false]);
  assert.equal(nextStop('a10').id, 'b1');
  assert.deepEqual([nextStop('d10').id, nextStop('e8')], ['e1', null]);
  assert.deepEqual(foundBefore({ a1: 'twin', a2: 'life', a3: 'ice', b1: 'wide' }, 'a3'), ['twin', 'life']);
  assert.deepEqual(foundBefore({ a1: 'twin', b1: 'wide' }, 'b2'), ['wide']);
  assert.deepEqual([starsOfTale({ a1: 3, b1: 2, 'dry-1': 3 }), starsOfTale({ a1: 3, b1: 2 }, 1)], [5, 2]);
  const w = createTale('a4', { gun: 'bowler', ammo: ['ice'], found: ['life', 'twin', 'blaster'] }, seeded(1));
  assert.deepEqual([w.players[0].gun, w.players[0].ammo, w.players[0].most, w.players[0].hearts], ['blaster', ['ice', 'twin'], HEARTS + 1, HEARTS + 1]);
  assert.equal(createTale('c5', { gun: 'pistol', found: ['blaster'] }, seeded(1)).players[0].gun, 'bowler', 'that day you have Granny’s');
});

for (const chapter of TALE) {
  test(`long: every stop of ${chapter.name} can be won`, () => {
    for (const { id, no } of STOPS.filter((s) => chapter.stops.some((c) => c.id === s.id))) {
      const found = ['twin', 'quick', 'life', 'long', 'boots', 'bounce', 'ice', 'twin', 'life'].slice(0, no - 1);
      let won = null;
      for (let seed = 1; seed <= 12 && !won; seed += 1) {
        const game = playStop(id, seed, { kit: { found }, each: (w) => {
          assert.ok(w.players.length <= 24);
          if (w.tick % 15) return;
          for (const p of w.players) if (p?.alive) assert.ok(at(w, ...cellOf(p)) !== '#', `${id}: ${p.kind && kindOf(p)} in a wall`);
        } });
        if (game.won) won = game;
        else assert.ok(game.why && !game.stars.some(Boolean));
      }
      assert.ok(won, `${id} was never won`);
      assert.equal(won.stars[0], true);
      const { found: prize } = won.w.wave;
      if (stopOf(id).last) assert.equal(prize, ''); else assert.ok(cardOf(prize), `${id}: ${prize}`);
    }
  });
}

test('carrying: no shooting, the button puts it down, and a hit does too', () => {
  const w = calm('a2');
  const [me] = w.players;
  const { spots } = w.wave.tale;
  const bucket = spots[1];
  Object.assign(me, { x: bucket.x, y: bucket.y });
  run(w, 0.1);
  assert.deepEqual([w.wave.carries, bucket.by], [1, 0]);
  const shots = w.nextId;
  stepTale(w, { dir: 0, also: 0, aim: { x: me.x + 3, y: me.y }, fire: 1 });
  assert.deepEqual([w.wave.carries, bucket.by, w.nextId], [-1, -1, shots]);
  run(w, 4);
  assert.equal(w.wave.carries, -1, 'it stays down as long as you stand there');
  const { x } = me;
  me.x += 2;
  run(w, 0.1);
  me.x = x;
  run(w, 0.1);
  assert.equal(w.wave.carries, 1, 'who comes back takes it again');
  me.safe = 0;
  wet(w, me, 3);
  run(w, 0.1);
  assert.equal(w.wave.carries, -1);
  Object.assign(me, { x: spots[0].x, y: spots[0].y });
  run(w, 0.1);
  for (const s of spots.slice(1)) { Object.assign(me, { x: s.x, y: s.y }); run(w, 0.1); Object.assign(me, { x: spots[0].x, y: spots[0].y }); run(w, 0.1); }
  assert.deepEqual([w.wave.tale.won, w.wave.tale.done], [true, 4]);
});

test('a Snatcher takes a bucket away, loses it when soaked, and climbs over boxes; without one it empties your gun', () => {
  const w = calm('a2');
  const [me] = w.players;
  const bucket = w.wave.tale.spots[1];
  Object.assign(bucket, { x: 4, y: 0 });
  const [thief, seat] = put(w, 'snatcher', 6, 0);
  Object.assign(me, { safe: 1e6 });
  for (let n = 0; n < 600 && bucket.by !== seat; n += 1) stepTale(w, null);
  assert.equal(bucket.by, seat);
  run(w, 0.5);
  assert.ok(far(bucket, thief) < 0.1);
  wet(w, thief);
  run(w, 0.05);
  assert.deepEqual([thief.alive, bucket.by], [false, -1]);
  assert.ok(isFloor(at(w, bucket.x, bucket.y)));

  const street = calm('a1');
  const [you] = street.players;
  const [other, , mind] = put(street, 'snatcher', Math.round(you.x) + 2, Math.round(you.y));
  for (let n = 0; n < 400 && !mind.loot; n += 1) { hold(street); stepTale(street, null); }
  assert.equal(you.rounds, 0);
  wet(street, other);
  run(street, 0.05);
  assert.deepEqual([other.alive, you.rounds], [false, statsOf(you).mag], 'soaked in time you have it all back');
  assert.ok(isFree({ ...street, grid: street.grid.map(() => 'x') }, 1, 1, { climbs: true, seat: 5 }));
});

test('an umbrella stops what comes from the front, a Cloudling is safe while it puffs, a Sneak is hard to see', () => {
  const w = calm('a7');
  const [me] = w.players;
  const [p, , mind] = put(w, 'umbrella', 11, 5);
  const shoot = (from) => { Object.assign(me, { x: p.x + from, y: p.y, safe: 9 }); Object.assign(p, { safe: 0, hearts: 2 }); mind.open = 0; mind.face = 0; mind.bot = () => null; wet(w, p); stepTale(w, null); return p.hearts; };
  assert.equal(shoot(3), 2);
  assert.equal(shoot(-3), 1, 'from behind');
  mind.open = 60;
  Object.assign(me, { x: p.x + 3 });
  Object.assign(p, { safe: 0, hearts: 2 });
  wet(w, p);
  stepTale(w, null);
  assert.equal(p.hearts, 1, 'open while it throws');

  const [c, , puff] = put(w, 'cloudling', 11, 5);
  puff.bot = () => null;
  const seen = new Set();
  for (let n = 0; n < 500; n += 1) { me.safe = 9; stepTale(w, null); seen.add(c.cover); }
  assert.deepEqual([...seen].sort(), [0, 2]);

  const [s, seat, hide] = put(w, 'sneak', 11, 5);
  hide.bot = () => null;
  Object.assign(me, { x: 4, y: 5 });
  run(w, 0.1);
  const sent = unpack(JSON.parse(JSON.stringify(pack(w))));
  assert.equal(sent.players[seat].cover, 3);
  assert.equal(canSee(w, me, s), false);
  Object.assign(me, { x: s.x - 2, y: s.y });
  assert.equal(canSee(w, me, s), true, 'from close by');
});

test('Menders dry the others, a Captain makes them faster, and Husks drink what misses', () => {
  const w = calm('a8');
  const [me] = w.players;
  const [drip] = put(w, 'drip', 9, 5);
  put(w, 'mender', 10, 5);
  const quiet = () => { me.safe = 9; for (const m of w.wave.minds) if (m) m.bot = () => null; };
  quiet();
  for (let n = 0; n < 200; n += 1) { quiet(); stepTale(w, null); }
  assert.equal(drip.hearts, 2);
  const slow = drip.pace;
  const [captain] = put(w, 'captain', 11, 5);
  drip.walk = slow;
  run(w, 0.05);
  assert.ok(drip.pace > slow);
  captain.hearts = 1;
  wet(w, captain);
  run(w, 0.05);
  assert.ok(!captain.alive && w.wave.minds[drip.seat].asleep > 60 && drip.pace === slow);

  const [husk] = put(w, 'husk', 4, 5);
  husk.pace = 0;
  w.shots.push({ id: 9999, owner: 0, fx: 4, fy: 7, x: 4, y: 7, left: 1, time: 1, splash: 0, round: false, damage: 1, cold: false, hops: 0 });
  quiet();
  stepTale(w, null);
  assert.equal(husk.hearts, KINDS.husk.hearts + 1);
});

test('events: duds, wind that the app can work out itself, water with two ways across, friends, and edges that vanish', () => {
  const dry = calm('a1');
  const [me] = dry.players;
  dry.wave.event = { kind: 'dry', warn: 0, left: 600 };
  dry.shots.push({ id: 999, owner: 4, fx: 3, fy: 0, x: Math.round(me.x), y: Math.round(me.y), left: 3, time: 3, splash: 1, round: false, damage: 1, cold: false, hops: 0 });
  me.safe = 0;
  run(dry, 0.3);
  assert.deepEqual([me.lost, dry.shots.length], [0, 0]);

  const wind = calm('b3');
  wind.wave.gust = 2;
  const p = wind.players[0];
  Object.assign(p, { x: 8, y: 5 });
  for (let x = 6; x < 16; x += 1) wind.grid[5 * wind.wide + x] = '.';
  const theirs = unpack(JSON.parse(JSON.stringify(pack(wind))));
  const mine = { ...wind, players: theirs.players, wave: theirs.wave };
  const act = { dir: 0, also: 0, aim: null, fire: 0 };
  for (let n = 0; n < 60; n += 1) { stepTale(wind, act); move(mine, theirs.players[0], 0, 0, 0); }
  assert.ok(p.x > 8.8, `${p.x}`);
  assert.ok(Math.abs(p.x - theirs.players[0].x) < 0.03);

  const tank = playStop('a4', 5);
  const { w } = tank;
  assert.ok(w.grid.includes('~'));
  const reach = new Set([0]);
  for (const i of reach) for (const [dx, dy] of DIRS.slice(1)) { const [x, y] = [(i % w.wide) + dx, Math.floor(i / w.wide) + dy]; if (!'#~'.includes(at(w, x, y))) reach.add(y * w.wide + x); }
  assert.equal(reach.size, w.grid.filter((c) => !'#~'.includes(c)).length, 'both sides can be reached');

  const gate = createTale('a9', {}, seeded(2));
  gate.wave.n = 3;
  run(gate, 9);
  assert.deepEqual(gate.players.slice(1, 3).map((f) => f && kindOf(f)), ['pebble', 'granny']);
  assert.equal(gate.players[1].kind > 0 && gate.wave.tale.won, false);

  let tide = 0;
  playStop('c1', 4, { each: (x) => { tide = Math.max(tide, x.wave.tide); } });
  assert.ok(tide > 12);
});

test('goals: who is guarded must stay dry, who walks waits for you, and runaways get away in the end', () => {
  const guard = calm('b4');
  Object.assign(guard.players[1], { hearts: 1, safe: 0 });
  wet(guard, guard.players[1], 5);
  run(guard, 0.1);
  assert.deepEqual([guard.wave.tale.why, guard.wave.tale.won, guard.over !== null], ['friend', false, true]);

  const walk = calm('a5');
  const [me, pal] = walk.players;
  const from = { x: pal.x, y: pal.y };
  Object.assign(me, { x: 18, y: 10, safe: 1e6 });
  run(walk, 1);
  assert.deepEqual({ x: pal.x, y: pal.y }, from);
  run(walk, 60, (w) => { w.wave.list = []; Object.assign(w.players[0], { x: w.players[1].x, y: w.players[1].y }); return null; });
  assert.equal(walk.wave.tale.won, true);
  assert.equal(walk.wave.tale.done, 4);

  const hunt = calm('b9');
  Object.assign(hunt.players[0], { safe: 1e6 });
  run(hunt, 95, () => { hunt.players[0].safe = 9; return null; });
  assert.equal(hunt.wave.tale.why, 'late');

  const ring = calm('a7');
  run(ring, 5);
  assert.equal(ring.wave.tale.left, stopOf('a7').goal.secs);
  Object.assign(ring.players[0], { x: ring.wave.tale.spots[0].x, y: ring.wave.tale.spots[0].y });
  run(ring, 36, () => { ring.players[0].safe = 9; return null; });
  assert.equal(ring.wave.tale.won, true);
});

test('bosses: Mirage and her copies, the Dry King with your weapon, and the Thirst that must drink first', () => {
  const hall = createTale('b10', {}, seeded(3));
  for (let n = 0; n < 900 && !foes(hall, 'mirage').length; n += 1) stepTale(hall, null);
  assert.equal(foes(hall, 'copy').length, 1);
  const [her] = foes(hall, 'mirage');
  hall.players[0].safe = 1e6;
  her.hearts = Math.floor(her.most * 0.7);
  run(hall, 0.1);
  assert.ok(foes(hall, 'copy').length >= 2 && hall.wave.stage === 1);
  Object.assign(her, { hearts: 1, safe: 0 });
  wet(hall, her);
  stepTale(hall, null);
  assert.equal(foes(hall, 'copy').length, 0);

  const king = createTale('c10', { gun: 'bazooka', ammo: ['ice', 'homing'] }, seeded(3));
  for (let n = 0; n < 900 && !foes(king, 'king').length; n += 1) stepTale(king, null);
  assert.deepEqual([foes(king, 'king')[0].gun, foes(king, 'king')[0].ammo], ['bazooka', ['ice']]);

  const last = createTale('d10', {}, seeded(3));
  for (let n = 0; n < 900 && !foes(last, 'thirst').length; n += 1) stepTale(last, null);
  const [it] = foes(last, 'thirst');
  const full = it.hearts;
  const feed = () => { last.players[0].safe = 1e6; const [x, y] = cellOf(it); last.shots.push({ id: last.nextId += 1, owner: 0, fx: x, fy: y, x, y, left: 1, time: 1, splash: 1, round: false, damage: 1, cold: false, hops: 0 }); run(last, 0.6); };
  feed();
  assert.deepEqual([it.hearts, last.wave.tale.fed], [full, 1]);
  for (let n = 1; n < last.wave.stop.feed; n += 1) feed();
  assert.equal(it.cover, 0);
  feed();
  assert.ok(it.hearts < full);
});

async function join(tale, profiles = createProfiles(), key = KEY) {
  const got = [];
  const room = new ArcadeRoom({ code: 'TALE1', send: (ws, msg) => got.push(msg), profiles, tale });
  const ws = { close() {} };
  room.join(ws, { name: 'Mo', key });
  await soon();
  return { room, ws, got, last: (t) => got.findLast((m) => m.t === t) };
}
const finishRoom = (room) => { for (let n = 0; n < 400 && room.world; n += 1) room.tick(Date.now()); };
/** As if everything had been done, up to the reward. */
const beat = (room) => { const w = room.world; w.tick = 1; Object.assign(w.wave, { phase: 'fight', n: 3, list: [], next: 0 }); w.wave.fired = new Set(w.wave.stop.events); room.tick(Date.now()); };

test('a room for one stop: stars, the reward for the next stop, and pay only once for each star', async () => {
  const profiles = createProfiles();
  const first = await join('a1', profiles);
  assert.deepEqual([first.last('arcadeLobby').phase, first.last('arcadeLobby').tale, first.last('arcadeLobby').map], ['play', 'a1', 'town']);
  beat(first.room);
  assert.equal(first.room.world.wave.phase, 'pick');
  first.room.world.wave.cards = ['life', 'twin'];
  first.room.onMessage(first.ws, { t: 'pick', i: 1 });
  finishRoom(first.room);
  const { result } = first.last('arcadeLobby');
  assert.deepEqual([result.tale, result.done, result.found, result.fresh], ['a1', [true, true, true], 'twin', 3]);
  const profile = await profiles.get(KEY);
  assert.deepEqual([profile.story.a1, profile.found.a1, profile.gold], [3, 'twin', 90]);
  assert.equal(first.last('arcadePay').profile.found.a1, 'twin');

  const next = await join('a2', profiles);
  assert.deepEqual(next.room.world.players[0].ammo, ['twin']);
  const again = await join('a1', profiles);
  beat(again.room);
  finishRoom(again.room);
  assert.equal((await profiles.get(KEY)).gold, 90, 'the same stars pay nothing');

  const left = await join('a2', profiles);
  Object.assign(left.room.world.wave.tale, { won: true });
  left.room.leave(left.ws);
  assert.ok((await profiles.get(KEY)).story.a2 >= 1, 'who leaves before the reward keeps the stars');
});

test('losing keeps nothing, and a stop that is not open yet says so', async () => {
  const { room, last } = await join('a1');
  Object.assign(room.world.players[0], { hearts: 1, safe: 0, lost: 3 });
  room.world.tick = 1;
  wet(room.world, room.world.players[0], 4);
  finishRoom(room);
  assert.deepEqual([last('arcadeLobby').result.done, last('arcadeLobby').result.why], [[false, false, false], 'out']);
  const early = await join('b3');
  assert.match(early.last('error').message, /stop before/);
  assert.deepEqual(starsOfRun(createTale('a1', {}, seeded(1))), [false, false, false]);
  assert.equal(pickCard(createTale('a1', {}, seeded(1)), 0), false);
});

test('every loss in a row gives a heart more for the next try, three at most, and a win takes them away', async () => {
  const profiles = createProfiles();
  const lose = async (id) => {
    const { room, last } = await join(id, profiles);
    const { most } = room.world.players[0];
    Object.assign(room.world.players[0], { hearts: 1, safe: 0 });
    room.world.tick = 1;
    wet(room.world, room.world.players[0], 4);
    finishRoom(room);
    return [most - HEARTS, last('arcadeLobby').result.help];
  };
  assert.deepEqual([await lose('a1'), await lose('a1'), await lose('a1'), await lose('a1')], [[0, 1], [1, 2], [2, 3], [3, 3]]);
  const { room, last } = await join('a1', profiles);
  assert.equal(room.world.players[0].hearts, HEARTS + 3);
  beat(room);
  room.onMessage(room.seats[0].ws, { t: 'pick', i: 0 });
  finishRoom(room);
  assert.deepEqual([last('arcadeLobby').result.done[0], last('arcadeLobby').result.help], [true, 0]);
  assert.deepEqual([await lose('a2'), await lose('a1'), await lose('a2')], [[0, 1], [0, 1], [0, 1]], 'only in a row at the same stop');
});

test('where the gang goes on coming there is a heart to find once you are hurt, but not in the weekly challenge', () => {
  const heartsIn = (w, secs = 13) => { run(w, secs, () => { w.wave.list = []; w.wave.next = 1e9; return null; }); return w.grid.filter((c) => c === 'h').length; };
  const start = (hurt, id = 'a4') => { const w = calm(id); w.players[0].hearts -= hurt; return w; };
  const w = start(2);
  assert.equal(heartsIn(w), 1);
  const i = w.grid.indexOf('h');
  assert.ok(far({ x: i % w.wide, y: Math.floor(i / w.wide) }, w.players[0]) < 4.5);
  assert.equal(heartsIn(start(0)), 0, 'nobody needs one');
  assert.equal(heartsIn(start(2, stopOf('a4'))), 0, 'a stage of the week is not a stop by its name');
});

test('the app gets the tale, a website does not', async () => {
  const server = await startServer({ port: 0, allowedOrigins: ['https://site.test'] });
  const first = (origin) => new Promise((ok, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`, { origin });
    ws.on('open', () => ws.send(JSON.stringify({ t: 'arcade', tale: 'a1', demo: true })));
    ws.on('message', (raw) => { ok(JSON.parse(raw)); ws.close(); });
    ws.on('error', fail);
  });
  assert.equal((await first('https://site.test')).t, 'error');
  assert.equal((await first(undefined)).t, 'arcadeRoom');
  await server.close();
});
