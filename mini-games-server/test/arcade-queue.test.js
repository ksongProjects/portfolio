import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { botKit, createArcadeBot } from '../../public/games/shared/arcade-bot.js';
import { isSiege, BLAST, SEATS, createWorld, mapsFor, mates, ranking, seatsOf, sidesLeft, step, teamOf } from '../../public/games/shared/arcade.js';
import { ArcadeRoom, QUEUE_MS } from '../arcade-room.js';
import { startServer } from '../server.js';
import { seeded } from './seeded.js';

// ---------- the rules of a team game ----------

const full = (teams, map = teams ? 'castle' : 'town', seed = 3) => createWorld({ map, teams, kits: Array.from({ length: seatsOf(teams ? 'teams' : 'solo') }, () => ({ gun: 'pistol', ammo: [] })), random: seeded(seed) });

test('a team starts together, at the top or at the bottom', () => {
  const tops = new Set();
  for (let seed = 1; seed < 12; seed += 1) {
    const { players, size } = full(true, 'castle', seed);
    const rows = players.map((p) => p.y < size / 2);
    assert.deepEqual([new Set(rows.slice(0, 3)).size, new Set(rows.slice(3)).size], [1, 1]);
    assert.notEqual(rows[0], rows[3]);
    assert.equal(new Set(players.map((p) => `${p.x},${p.y}`)).size, SEATS);
    tops.add(rows[0]);
  }
  assert.equal(tops.size, 2);
});

test('water from a mate is harmless; your own and that of the other team is not', () => {
  const soak = (teams, ...owners) => {
    const w = full(teams);
    Object.assign(w, { map: 'town', cores: null, size: 21, grid: Array(21 * 21).fill('.'), tick: 0 }); // so that nobody comes back
    w.players.forEach((p, i) => Object.assign(p, { x: i * 3, y: 20 }));
    Object.assign(w.players[0], { x: 5, y: 5, hearts: 1 });
    owners.forEach((owner, n) => w.shots.push({ id: n, x: 5, y: 6 - 2 * n, owner, splash: 2, left: 1, time: 1, fx: 5, fy: 6, damage: 1, cold: false, hops: 0 }));
    for (let i = 0; i < BLAST + 1; i += 1) step(w, []);
    return [w.players[0].alive, w.players[0].by, w.players.map((p) => p.kos).join('')];
  };
  assert.deepEqual(soak(true, 1), [true, -1, '000000']);
  assert.deepEqual(soak(false, 1), [false, 1, '0100']);
  assert.deepEqual(soak(true, 4), [false, 4, '000010']);
  assert.deepEqual(soak(true, 0), [false, 0, '000000']);
  assert.deepEqual(soak(true, 4, 1), [false, 4, '000010'], 'a mate does not wash the danger away');
  assert.deepEqual(soak(true, 1, 4), [false, 4, '000010']);
  assert.equal(mates({ teams: false }, 0, 1), false);
});

test('the game ends with the last team, and a team shares its place', () => {
  const w = Object.assign(full(true), { map: 'town', cores: null });
  w.tick = 100;
  [3, 4].forEach((i) => Object.assign(w.players[i], { alive: false, outAt: 50 }));
  step(w, []);
  assert.equal(w.over, null);
  Object.assign(w.players[0], { alive: false, outAt: 60 });
  Object.assign(w.players[5], { alive: false, outAt: 101 });
  step(w, []);
  assert.notEqual(w.over, null);
  assert.deepEqual([...sidesLeft(w)], [0]);
  assert.deepEqual(ranking(w).map((o) => [o.seat, o.place]).sort(), [[0, 1], [1, 1], [2, 1], [3, 2], [4, 2], [5, 2]]);
  // Time is up with both teams in: the knockouts of the whole team count.
  const v = Object.assign(full(true), { map: 'town', cores: null });
  v.players[0].kos = 2;
  [3, 4, 5].forEach((i) => { v.players[i].kos = 1; });
  assert.deepEqual(ranking(v).filter((o) => o.place === 1).map((o) => teamOf(o.seat)), [1, 1, 1]);
});

for (const map of mapsFor('teams')) {
  test(`two teams of bots play to the end on ${map}`, () => {
    const random = seeded(11);
    const w = createWorld({ map, teams: true, kits: Array.from({ length: SEATS }, () => botKit(0.8, random)), random });
    const bots = w.players.map(() => createArcadeBot(0.8, random));
    while (w.over === null && w.tick < 60 * 260) step(w, bots.map((b, i) => b(w, i)));
    assert.notEqual(w.over, null);
    w.players.forEach((p, i) => { if (!p.alive && p.by >= 0) assert.ok(!mates(w, p.by, i)); });
  });
}

// ---------- rooms ----------

const seat = () => ({ close() {} });
function room(options) {
  const news = {};
  const r = new ArcadeRoom({ code: 'TEST', send: (_, m) => { news[m.t] = m; }, ...options });
  return { r, news };
}

test('teams in a room: the host picks them, people change sides, and one side alone cannot start', () => {
  const { r, news } = room({});
  const [ann, bob, cat] = [seat(), seat(), seat()];
  r.join(ann, { name: 'Ann' });
  r.onMessage(ann, { t: 'team' }); // no teams yet
  assert.equal(ann.seat, 0);
  r.join(bob, { name: 'Bob' });
  r.onMessage(bob, { t: 'mode', mode: 'teams' }); // not the host
  for (const mode of ['nonsense', 'constructor', undefined]) r.onMessage(ann, { t: 'mode', mode });
  assert.equal(news.arcadeLobby.mode, 'solo');
  r.onMessage(ann, { t: 'mode', mode: 'teams' });
  assert.equal(news.arcadeLobby.mode, 'teams');
  r.onMessage(ann, { t: 'start' }); // both are red
  assert.equal(r.phase, 'lobby');
  const { token } = r.seats[1];
  r.onMessage(bob, { t: 'team' });
  assert.deepEqual([bob.seat, r.seats[3].token, r.seats[1].token, news.arcadeRoom.seat], [3, token, null, 3]);
  r.join(cat, { name: 'Cat' });
  assert.equal(cat.seat, 1); // the first free one, as both teams have one
  r.leave(cat);
  for (const i of [1, 2, 4, 5]) r.onMessage(ann, { t: 'slot', seat: i });
  const bot = r.nameOf(1);
  r.onMessage(bob, { t: 'team' }); // full of bots: change places with one
  assert.deepEqual([bob.seat, r.bots[3], r.nameOf(3), r.nameOf(1)], [1, 'easy', bot, 'Bob']);
  r.onMessage(ann, { t: 'start' });
  assert.equal(r.world.teams, true);
  assert.ok(isSiege(r.world.map));
  r.world.cores[1].hearts = 0;
  r.finish();
  assert.deepEqual([news.arcadeLobby.result.team, news.arcadeLobby.result.winner, r.seats[0].wins, r.seats[1].wins], [0, -1, 1, 1]);
  assert.equal(r.done, false);
});

test('a queue spreads people over the teams, starts by itself with bots, and takes nobody in afterwards', () => {
  const { r, news } = room({ queue: true, mode: 'teams' });
  const [ann, bob, cat] = [seat(), seat(), seat()];
  r.join(ann, { name: 'Ann' });
  const first = r.startsAt;
  assert.ok(Math.abs(first - Date.now() - QUEUE_MS) < 100 && news.arcadeLobby.left > QUEUE_MS - 100);
  r.join(bob, { name: 'Bob' });
  assert.deepEqual([ann, bob].map((s) => teamOf(s.seat)), [0, 1]);
  assert.equal(r.startsAt, first, 'nobody waits longer because others come');
  for (const t of ['start', 'team']) r.onMessage(ann, { t });
  r.onMessage(ann, { t: 'map', map: 'ice' });
  r.onMessage(ann, { t: 'open', on: true });
  r.onMessage(ann, { t: 'slot', seat: 5 });
  assert.deepEqual([r.phase, r.map, r.open, r.bots[5]], ['lobby', 'random', false, null]);
  r.tick(first - 1);
  assert.equal(r.phase, 'lobby');
  r.tick(first);
  assert.deepEqual([r.phase, r.world.players.filter(Boolean).length, r.waitsFor('teams')], ['play', SEATS, false]);
  r.finish();
  assert.deepEqual([r.done, r.waitsFor('teams'), r.join(cat, {})], [true, false, false]);
  r.onMessage(ann, { t: 'ready', on: true });
  r.onMessage(bob, { t: 'ready', on: true });
  assert.equal(r.phase, 'lobby');
});

test('a queue starts at once when all are ready, soon when it is full, and waits anew once empty', () => {
  const { r } = room({ queue: true });
  const all = Array.from({ length: seatsOf('solo') }, seat);
  r.join(all[0], {});
  r.leave(all[0]);
  assert.equal(r.startsAt, null);
  r.tick(Date.now() + 25_000);
  assert.equal(r.phase, 'lobby');
  all.forEach((s) => r.join(s, {}));
  assert.ok(r.startsAt - Date.now() < 3100);
  assert.equal(r.waitsFor('solo'), false);
  all.forEach((s, i) => { assert.equal(r.phase, 'lobby', `${i}`); r.onMessage(s, { t: 'ready', on: true }); });
  assert.equal(r.phase, 'play');
});

test('only a team game has six seats: people move down when it shrinks, bots go, and more than four cannot', () => {
  const { r, news } = room({});
  const all = Array.from({ length: 5 }, seat);
  r.join(all[0], { name: 'Ann' });
  r.onMessage(all[0], { t: 'slot', seat: 4 }); // no such seat alone
  assert.equal(r.bots[4], null);
  r.onMessage(all[0], { t: 'mode', mode: 'teams' });
  all.slice(1).forEach((s) => r.join(s, {}));
  r.onMessage(all[0], { t: 'mode', mode: 'crown' });
  assert.deepEqual([r.mode, r.people], ['teams', 5]);
  assert.match(news.arcadeChat.lines[0].text, /up to 4/);
  const last = all.find((s) => s.seat === 4);
  const { token } = r.seats[4];
  r.leave(all.find((s) => s.seat === 1));
  r.onMessage(all[0], { t: 'slot', seat: 5 });
  r.onMessage(all[0], { t: 'mode', mode: 'crown' });
  assert.deepEqual([r.mode, last.seat, r.seats[1].token, r.bots[5]], ['crown', 1, token, null]);
  assert.ok(mapsFor('crown').includes(r.map));
  assert.equal(r.join(seat(), {}), false, 'four is full');
  r.onMessage(all[0], { t: 'start' });
  assert.deepEqual([r.phase, r.world.players.filter(Boolean).length, !!r.world.crown], ['play', 4, true]);
});

// ---------- over the wire ----------

let server;
before(async () => { server = await startServer({ port: 0, queueMs: 400 }); });
after(() => server.close());

async function player(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const last = {};
  const waiting = new Set();
  ws.on('message', (raw) => { const m = JSON.parse(raw); last[m.t] = m; waiting.forEach((f) => f()); });
  await new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail); });
  const say = (m) => ws.send(JSON.stringify(m));
  say(first);
  const until = (check) => new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`Timed out: ${check}`)), 5000);
    const f = () => { if (check(last)) { clearTimeout(timer); waiting.delete(f); ok(last); } };
    waiting.add(f);
    f();
  });
  return { ws, last, say, until };
}
const now = async () => (await fetch(`http://127.0.0.1:${server.port}/arcade`)).json();
const settled = async (check) => { for (let i = 0; i < 100; i += 1) { const n = await now(); if (check(n)) return n; await new Promise((ok) => { setTimeout(ok, 20); }); } throw new Error(`Never: ${check}`); };

test('strangers meet in the queue of their choice, and the numbers follow', async () => {
  assert.deepEqual(await now(), { players: 0, rooms: 0, waiting: { solo: 0, crown: 0, teams: 0 }, open: [] });
  const [a, b, c] = await Promise.all(['solo', 'solo', 'teams'].map((mode) => player({ t: 'arcadeQueue', mode, name: mode })));
  await Promise.all([a, b, c].map((p) => p.until((l) => l.arcadeRoom)));
  assert.equal(a.last.arcadeRoom.code, b.last.arcadeRoom.code);
  assert.notEqual(a.last.arcadeRoom.code, c.last.arcadeRoom.code);
  assert.deepEqual(await now(), { players: 3, rooms: 2, waiting: { solo: 2, crown: 0, teams: 1 }, open: [] });
  await Promise.all([a, b, c].map((p) => p.until((l) => l.arcadeState)));
  assert.equal(c.last.arcadeLobby.mode, 'teams');
  assert.deepEqual((await now()).waiting, { solo: 0, crown: 0, teams: 0 });
  const late = await player({ t: 'arcadeQueue', mode: 'solo' });
  assert.notEqual((await late.until((l) => l.arcadeRoom)).arcadeRoom.code, a.last.arcadeRoom.code);
  const bad = await player({ t: 'arcadeQueue', mode: 'constructor' });
  bad.say({ t: 'arcadeQueue' });
  [a, b, c, late, bad].forEach((p) => p.ws.close());
  await settled((n) => n.players === 0 && n.rooms === 0);
});

test('only rooms open to all are listed, with a place free, and anyone can join them', async () => {
  const quiet = await player({ t: 'arcade', name: 'Quiet' });
  const host = await player({ t: 'arcade', name: 'Host', open: true });
  await Promise.all([quiet, host].map((p) => p.until((l) => l.arcadeLobby)));
  const { code } = host.last.arcadeRoom;
  const { open, rooms } = await now();
  assert.deepEqual([rooms, open], [2, [{ code, host: 'Host', mode: 'solo', map: 'town', people: 1, playing: false }]]);
  const guest = await player({ t: 'arcadeJoin', code: open[0].code });
  await guest.until((l) => l.arcadeLobby);
  guest.say({ t: 'open', on: false }); // not the host
  host.say({ t: 'mode', mode: 'teams' });
  await settled((n) => n.open[0]?.people === 2 && n.open[0].mode === 'teams');
  host.say({ t: 'open', on: false });
  await settled((n) => n.open.length === 0);
  host.say({ t: 'open', on: true });
  const more = await Promise.all(Array.from({ length: SEATS - 2 }, () => player({ t: 'arcadeJoin', code })));
  await settled((n) => n.players === SEATS + 1 && n.open.length === 0); // full
  [quiet, host, guest, ...more].forEach((p) => p.ws.close());
});
