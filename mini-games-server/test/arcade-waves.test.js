import assert from 'node:assert/strict';
import { test } from 'node:test';
import WebSocket from 'ws';
import { DT, isFree, pack, unpack } from '../rules/arcade.js';
import { GUNS, HEARTS } from '../rules/arcade-gear.js';
import { KINDS, VARIANTS, cardOf, kindOf } from '../rules/arcade-waves.js';
import { createWaves, dealCards, pickCard, recordOf, stepWaves, waveList, wavePay } from '../rules/arcade-wave-run.js';
import { createArcadeBot } from '../rules/arcade-bot.js';
import { createProfiles } from '../arcade-profiles.js';
import { ArcadeRoom, readAct } from '../arcade-room.js';
import { startServer } from '../server.js';
import { createWaveRecords } from '../wave-records.js';
import { seeded } from './seeded.js';

const KEY = 'a-key-for-the-waves-1';
const soon = () => new Promise((done) => { setTimeout(done, 5); });
const foes = (w) => w.players.filter((p, i) => i >= 3 && p?.alive);
/** Runs until `stop`, and knocks out whoever comes in, as if you had done it. */
function clear(w, stop, most = 20_000) {
  for (let n = 0; n < most && w.over === null && !stop(w); n += 1) {
    for (const p of foes(w)) Object.assign(p, { hearts: 1, safe: 0, asleep: 0 });
    Object.assign(w.players[0], { hearts: w.players[0].most, safe: 9 });
    for (const p of foes(w)) w.blasts.set(Math.round(p.y) * w.wide + Math.round(p.x), { left: 2, sides: 0, wet: [{ owner: 0, damage: 9, cold: false, spare: -1 }] });
    stepWaves(w, null);
  }
}

test('waves grow, bosses come when they should, and everybody named in them exists', () => {
  for (const [id, v] of Object.entries(VARIANTS)) {
    const size = (n) => { let sum = 0; for (let s = 0; s < 30; s += 1) sum += waveList(id, n, seeded(s)).reduce((a, k) => a + KINDS[k].cost, 0); return sum; };
    assert.ok(size(1) < size(4) && size(4) < size(12), id);
    for (let n = 1; n < 25; n += 1) {
      const list = waveList(id, n, seeded(n));
      assert.equal(list.includes('boss'), !!v.bosses && n % v.bosses === 0, `${id} ${n}`);
      assert.ok(list.length && list.every((k) => KINDS[k].from <= n));
    }
  }
  for (const k of Object.values(KINDS)) assert.ok(GUNS[k.gun]);
});

test('a run: wave, reward, next wave; the rewards add up and nothing hurts while you choose', () => {
  const w = createWaves('storm', seeded(5));
  const me = w.players[0];
  clear(w, () => w.wave.phase === 'pick');
  assert.deepEqual([w.wave.n, w.wave.cleared, w.wave.cards.length, new Set(w.wave.cards).size], [1, 1, 3, 3]);
  assert.ok(w.wave.kos >= 3 && w.wave.points >= 30);
  const sent = unpack(JSON.parse(JSON.stringify(pack(w))));
  assert.deepEqual([sent.wave.n, sent.wave.phase, sent.wave.cards, sent.wave.left], [1, 'pick', w.wave.cards, 0]);
  for (const id of w.wave.cards) assert.ok(cardOf(id).name && cardOf(id).about);
  for (const bad of [3, -1, 1.5, '0', undefined, null]) assert.equal(pickCard(w, bad), false);
  w.wave.cards = ['life', 'twin', 'blaster'];
  assert.equal(pickCard(w, 0), true);
  assert.deepEqual([me.most, w.wave.phase, w.wave.n], [HEARTS + 1, 'ready', 2]);
  assert.equal(pickCard(w, 0), false, 'one for each wave');
  clear(w, () => w.wave.phase === 'pick');
  w.wave.cards = ['twin'];
  pickCard(w, 0);
  stepWaves(w, null);
  assert.deepEqual([me.ammo, me.rounds], [['twin'], GUNS.pistol.mag + 1]);
  clear(w, () => w.wave.phase === 'pick');
  w.wave.cards = ['bowler'];
  pickCard(w, 0);
  assert.deepEqual([me.gun, me.ammo], ['bowler', ['twin']], 'another weapon keeps the ammo');
  clear(w, () => w.wave.phase === 'pick');
  clear(w, () => w.wave.phase !== 'pick');
  assert.equal(w.wave.n, 5, 'whoever does not choose gets the first one');
});

test('the strongest rewards come late, never two weapons at once, and the sensor comes for sure', () => {
  const w = createWaves('storm', seeded(9));
  const at = (n) => { w.wave.n = n; return Array.from({ length: 300 }, () => dealCards(w)); };
  assert.ok(at(1).flat().every((id) => !['homing', 'power', 'mortar', 'wide'].includes(id)));
  for (const cards of at(8)) assert.ok(cards.filter((id) => GUNS[id]).length <= 1);
  assert.ok(at(8).flat().includes('homing'));
  assert.ok(at(10).every((cards) => cards[0] === 'homing'));
  w.players[0].ammo = ['homing', 'twin', 'twin', 'twin'];
  assert.ok(at(10).flat().every((id) => id !== 'homing' && id !== 'twin'), 'not more often than allowed');
});

test('a popper comes for you and bursts, knocked out in time it does not', () => {
  for (const early of [false, true]) {
    const w = createWaves('storm', seeded(2));
    const me = w.players[0];
    clear(w, () => w.wave.phase === 'fight');
    w.wave.list = ['popper'];
    let fused = false;
    for (let n = 0; n < 60 * 40 && w.wave.phase === 'fight' && me.lost === 0; n += 1) {
      stepWaves(w, null);
      const [p] = foes(w);
      if (p?.fuse && !fused) { fused = true; if (early) w.blasts.set(Math.round(p.y) * w.wide + Math.round(p.x), { left: 2, sides: 0, wet: [{ owner: 0, damage: 1, cold: false, spare: -1 }] }); }
    }
    assert.ok(fused, 'it found its way');
    assert.equal(me.lost, early ? 0 : 1);
    assert.equal(w.wave.kos, early ? 1 : 0, 'one that bursts by itself is no knockout');
  }
});

test('long: bots play every variant to its end, and nobody stands in a wall', () => {
  for (const variant of Object.keys(VARIANTS)) for (const seed of [1, 2]) {
    const random = seeded(seed);
    const w = createWaves(variant, random);
    const bot = createArcadeBot(0.6, random);
    while (w.over === null && w.wave.n < 12) {
      stepWaves(w, bot(w, 0));
      if (w.wave.phase === 'pick') pickCard(w, Math.floor(random() * 3));
      if (w.tick % 10 === 0) for (const p of w.players) if (p?.alive) assert.ok(isFree(w, Math.round(p.x), Math.round(p.y), p) || w.grid[Math.round(p.y) * w.wide + Math.round(p.x)] !== '#', `${p.kind && kindOf(p)}`);
      assert.ok(w.players.length <= 24);
    }
    const { points, wave, kos, ticks } = recordOf(w);
    assert.ok(points > 0 && kos > 0 && ticks > 0 && wave >= 0);
    if (VARIANTS[variant].most) assert.ok(ticks * DT <= VARIANTS[variant].most + 1);
  }
});

async function enter(wave, { profiles = createProfiles(), records = createWaveRecords(), key = KEY, name = 'Mo' } = {}) {
  const got = [];
  const room = new ArcadeRoom({ code: 'WAVES', send: (ws, msg) => got.push(msg), profiles, records, wave });
  const ws = { close() {} };
  assert.equal(room.join(ws, { name, key }), true);
  await soon();
  return { room, ws, got, profiles, records, last: (t) => got.findLast((m) => m.t === t) };
}
const lose = (room) => { Object.assign(room.world.players[0], { hearts: 1, safe: 0 }); room.world.tick = Math.max(0, room.world.tick); const p = room.world.players[0]; for (let n = 0; n < 400 && room.world; n += 1) { if (p.alive) { p.safe = 0; p.alive = false; } room.tick(Date.now()); } };

test('a room for one run: it starts at once, takes the picks, pays, and keeps the best run', async () => {
  const profiles = createProfiles();
  const records = createWaveRecords();
  for (const [points, best] of [[120, 120], [80, 120], [300, 300]]) {
    const { room, ws, last } = await enter('storm', { profiles, records });
    assert.deepEqual([last('arcadeLobby').phase, last('arcadeLobby').wave, last('arcadeLobby').players.filter(Boolean).length], ['play', 'storm', 1]);
    assert.equal(room.join({ close() {} }, { key: 'another-key-for-waves' }), false, 'nobody else gets in');
    Object.assign(room.world.wave, { phase: 'pick', left: 900, cards: ['life', 'twin', 'boots'], points, cleared: 3, kos: 7 });
    room.onMessage(ws, { t: 'pick', i: 1 });
    assert.deepEqual(room.world.players[0].ammo, ['twin']);
    lose(room);
    await soon();
    const { result } = last('arcadeLobby');
    assert.deepEqual([result.wave, result.points, result.kos, result.gun], [3, points, 7, 'pistol']);
    assert.equal(last('arcadePay').gold, wavePay({ wave: 3, kos: 7 }).gold);
    assert.deepEqual(last('arcadeRecords').top, [{ place: 1, name: 'Mo', points: best, wave: 3, kos: 7, gun: 'pistol', mine: true }]);
    assert.equal(room.done, true);
  }
});

test('whoever leaves in the middle keeps the points they had', async () => {
  const { room, ws, records } = await enter('boss');
  Object.assign(room.world.wave, { points: 50, cleared: 1 });
  room.leave(ws);
  await soon();
  assert.equal((await records.top('', 'boss'))[0].points, 50);
});

test('without a key a run plays, but is not on the list', async () => {
  const { room, records, last } = await enter('rush', { key: null });
  room.world.wave.points = 90;
  lose(room);
  await soon();
  assert.deepEqual([last('arcadeRecords').top, last('arcadePay')], [[], undefined]);
  assert.deepEqual(await records.top('', 'rush'), []);
});

for (const url of [undefined, process.env.TEST_DATABASE_URL]) {
  test(`${url ? 'the database' : 'the memory'} keeps the best run of each player`, { skip: url === undefined ? false : !url }, async () => {
    const records = createWaveRecords(url);
    const run = { name: 'Ann', points: 100, wave: 4, kos: 20, ticks: 5000, gun: 'pistol', ammo: ['twin'] };
    const me = `t${Math.random()}`;
    await records.save(me, 'storm', run);
    await records.save(me, 'storm', { ...run, points: 90 });
    await records.save(me, 'storm', { ...run, points: 140, name: 'Anne' });
    await records.save(`${me}b`, 'storm', { ...run, points: 140 });
    await records.save(`${me}b`, 'rush', { ...run, points: 900 });
    const mine = (await records.top(me, 'storm')).find((r) => r.mine);
    assert.deepEqual([mine.name, mine.points, mine.wave], ['Anne', 140, 4]);
    if (!url) {
      for (let i = 0; i < 14; i += 1) await records.save(`p${i}`, 'storm', { ...run, points: 200 + i });
      assert.deepEqual((await records.top(me, 'storm')).map((r) => r.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15]);
    }
    await records.close();
  });
}

test('the app can ask for the list, a website cannot, and gets no waves either', async () => {
  const server = await startServer({ port: 0, allowedOrigins: ['https://site.test'] });
  const ask = (body, headers) => fetch(`http://127.0.0.1:${server.port}/arcade/waves`, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.deepEqual(await (await ask({ key: KEY, wave: 'storm' })).json(), { top: [] });
  assert.deepEqual([(await ask({ key: KEY, wave: 'toString' })).status, (await ask({ wave: 'storm' }, { origin: 'https://site.test' })).status], [400, 403]);
  const first = (origin) => new Promise((ok, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`, { origin });
    ws.on('open', () => ws.send(JSON.stringify({ t: 'arcade', wave: 'storm', demo: true })));
    ws.on('message', (raw) => { ok(JSON.parse(raw)); ws.close(); });
    ws.on('error', fail);
  });
  assert.equal((await first('https://site.test')).t, 'error');
  assert.equal((await first(undefined)).t, 'arcadeRoom');
  await server.close();
});

test('a message may carry a dash and the rival you picked', () => {
  const { input } = readAct({ n: 1, d: 2, a: 1, g: 4, b: 1, x: 3, y: 4 });
  assert.deepEqual([input.dash, input.target, input.fire], [1, 4, 1]);
  for (const g of ['4', 1.5, -3, 1e9, null]) assert.equal(readAct({ n: 1, d: 0, g }).input.target, -1);
  assert.equal(readAct({ n: 1, d: 0, a: true }).input.dash, 0);
});
