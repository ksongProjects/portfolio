import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { createKartBot } from '../../public/games/shared/kart-bot.js';
import { KART, LAPS, SEATS, TRACK, createWorld, idle, offRoad, pack, raceTime, ranking, speedOf, step, unpack } from '../../public/games/shared/kart.js';
import { cleanName, readDrive } from '../kart-room.js';
import { startServer } from '../server.js';
import { seeded } from './seeded.js';

const go = { ...idle(), gas: 1 };

/** A world with one kart that is already racing on the first straight. */
function alone() {
  const w = createWorld();
  w.karts = [w.karts[0]];
  while (raceTime(w) < 5) step(w, [go]);
  return { w, k: w.karts[0] };
}

test('eight bots finish a full race, close together', () => {
  const random = seeded(4);
  for (let race = 0; race < 4; race += 1) {
    const w = createWorld();
    const bots = w.karts.map((_, i) => createKartBot(i / 7, random));
    while (raceTime(w) < 200 && !w.karts.every((k) => k.finish)) step(w, bots.map((b, i) => b(w, i, raceTime(w))));
    const order = ranking(w).map((i) => w.karts[i]);
    assert.ok(order.every((k) => k.finish && k.lap >= LAPS), 'everyone finishes');
    assert.ok(order[0].finish > 90 && order[0].finish < 125, `winner takes ${order[0].finish}`);
    assert.ok(order[7].finish - order[0].finish < 30);
    order.forEach((k, i) => assert.ok(!i || k.finish >= order[i - 1].finish));
  }
});

test('nobody moves before the start; pressing at the right moment gives a boost', () => {
  const early = createWorld();
  const x = early.karts[0].x;
  while (raceTime(early) < -0.01) step(early, [go]);
  assert.equal(early.karts[0].x, x);
  for (let i = 0; i < 5; i += 1) step(early, [go]);
  assert.equal(early.karts[0].boost, 0);

  const good = createWorld();
  while (raceTime(good) < 0.05) step(good, [raceTime(good) > -0.2 ? go : idle()]);
  assert.ok(good.karts[0].boost > 1);
});

test('drifting stores at most two nitros and one press uses one', () => {
  const { w, k } = alone();
  for (let i = 0; i < 60 * 9; i += 1) {
    step(w, [{ ...go, steer: -0.4, slide: 1 }]);
    Object.assign(k, { x: TRACK.pts[20].x, z: TRACK.pts[20].z, seg: 20 }); // stay on the road while spinning
  }
  assert.equal(k.nitros, KART.maxNitros);
  assert.equal(k.fuel, 1);
  Object.assign(k, { drift: 0, h: TRACK.pts[20].angle });
  for (let i = 0; i < 60; i += 1) step(w, [{ ...go, nitro: 1 }]);
  assert.equal(k.nitros, 1);
  assert.ok(speedOf(k) > KART.topSpeed + 5);
});

test('off the road a kart is slow, fills no tank and cannot get far away', () => {
  const { w, k } = alone();
  for (let i = 0; i < 90; i += 1) step(w, [{ ...go, steer: 0.35 }]);
  for (let i = 0; i < 60; i += 1) step(w, [go]);
  assert.ok(offRoad(k));
  assert.ok(speedOf(k) < KART.roughSpeed + 2, `${speedOf(k)}`);
  const { fuel } = k;
  for (let i = 0; i < 120; i += 1) step(w, [{ ...go, steer: 1, slide: 1 }]);
  assert.ok(!offRoad(k) || k.fuel === fuel);
  assert.ok(Math.abs(k.lat) <= TRACK.edge);
});

test('driving backwards over the line gives no lap', () => {
  const w = createWorld();
  w.karts = [w.karts[0]];
  while (raceTime(w) < 0) step(w, [idle()]);
  w.karts[0].h += Math.PI;
  for (let i = 0; i < 300; i += 1) step(w, [go]);
  assert.ok(w.karts[0].lap <= -1);
});

test('a packed world plays on exactly like the first, close enough to predict', () => {
  const w = createWorld();
  const bots = w.karts.map((_, i) => createKartBot(i / 7, seeded(9)));
  while (raceTime(w) < 20) step(w, bots.map((b, i) => b(w, i, raceTime(w))));
  const copy = unpack(w.tick, pack(w));
  for (let i = 0; i < 12; i += 1) { step(w, []); step(copy, []); }
  w.karts.forEach((k, i) => assert.ok(Math.hypot(k.x - copy.karts[i].x, k.z - copy.karts[i].z) < 0.1));
});

test('names and driving messages are cleaned', () => {
  assert.equal(cleanName('  <b>Zoë 7</b> and a long tail '), 'bZoë 7b and a');
  assert.equal(cleanName(5), '');
  assert.equal(readDrive({ n: 1, s: 'x', b: 1 }), null);
  assert.equal(readDrive({ n: -1, s: 0, b: 1 }), null);
  assert.deepEqual(readDrive({ n: 3, s: 9, b: 9 }), { n: 3, input: { steer: 1, gas: 1, brake: 0, slide: 0, nitro: 1 } });
});

let server;
before(async () => { server = await startServer({ port: 0 }); });
after(() => server.close());

async function racer(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const last = {};
  const waiting = new Set();
  ws.on('message', (raw) => { const m = JSON.parse(raw); last[m.t] = m; waiting.forEach((f) => f()); });
  await new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail); });
  const say = (m) => ws.send(JSON.stringify(m));
  say(first);
  const until = (check) => new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`Timed out: ${check}`)), 7000);
    const f = () => { if (check(last)) { clearTimeout(timer); waiting.delete(f); ok(last); } };
    waiting.add(f);
    f();
  });
  return { ws, last, say, until };
}

test('eight people race in one room; a ninth is refused; a lost player gets the kart back', async () => {
  const host = await racer({ t: 'kart', name: 'Ann' });
  const { code } = (await host.until((l) => l.kartRoom)).kartRoom;
  const others = await Promise.all(Array.from({ length: SEATS - 1 }, () => racer({ t: 'kartJoin', code })));
  await host.until((l) => l.kartLobby?.players.every((p) => !p.bot));
  const ninth = await racer({ t: 'kartJoin', code });
  assert.match((await ninth.until((l) => l.error)).error.message, /full/);

  others[0].say({ t: 'name', name: 'Bob' });
  await host.until((l) => l.kartLobby.players[1].name === 'Bob');
  others[0].say({ t: 'start' }); // only the host may start
  host.say({ t: 'start' });
  await Promise.all([host, ...others].map((p) => p.until((l) => l.kartState && l.kartLobby.phase === 'race')));

  const mine = others[3].last.kartRoom;
  others[3].say({ t: 'drive', n: 41, s: 0, b: 1 });
  await others[3].until((l) => l.kartState.acks[mine.seat] === 41);
  others[3].ws.close();
  await host.until((l) => l.kartLobby.players[mine.seat].bot);
  const back = await racer({ t: 'kartJoin', code, token: mine.token });
  assert.equal((await back.until((l) => l.kartRoom)).kartRoom.seat, mine.seat);

  host.ws.close(); // someone else becomes host
  await others[0].until((l) => l.kartLobby.host === 1);
  [ninth, back, ...others].forEach((p) => p.ws.close());
});

test('a solo race starts at once and nobody else can join it', async () => {
  const a = await racer({ t: 'kart', solo: true });
  await a.until((l) => l.kartState && l.kartLobby.phase === 'race');
  const b = await racer({ t: 'kartJoin', code: a.last.kartRoom.code });
  assert.match((await b.until((l) => l.error)).error.message, /full/);
  [a, b].forEach((p) => p.ws.close());
});

test('the race ends with an order for all eight', async () => {
  const a = await racer({ t: 'kart', solo: true });
  await a.until((l) => l.kartState);
  const room = server.rooms.get(a.last.kartRoom.code);
  Object.assign(room.world, { tick: 60 * 60 });
  room.world.karts.forEach((k, i) => { k.lap = 2; k.seg = TRACK.count - 1 - i; Object.assign(k, TRACK.pts[k.seg], { h: TRACK.pts[k.seg].angle, vx: 0, vz: 0 }); });
  a.say({ t: 'drive', n: 1, s: 0, b: 1 });
  const { order } = (await a.until((l) => l.kartLobby.phase === 'done')).kartLobby;
  assert.equal(new Set(order.map((o) => o.seat)).size, SEATS);
  assert.ok(order[0].time > 0);
  a.ws.close();
});
