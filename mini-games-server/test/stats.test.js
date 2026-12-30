import assert from 'node:assert/strict';
import { test } from 'node:test';
import WebSocket from 'ws';
import { createAccounts } from '../accounts.js';
import { createProfiles, fingerprint } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { startServer } from '../server.js';
import { createStats, readEvent } from '../stats.js';

const KEY = 'k'.repeat(32);
const ID = fingerprint(KEY);
const PASSWORD = 'a password for this test only';
const DATABASE = process.env.TEST_DATABASE_URL;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function roomOf(options, more = {}) {
  const stats = createStats();
  const room = new ArcadeRoom({ code: 'TEST', profiles: createProfiles(), stats, send() {}, ...options });
  const ws = { close() {} };
  room.join(ws, { name: 'Ann', key: KEY, v: 2, share: true, ...more });
  await wait(20);
  const run = (n) => { for (let i = 0; i < n; i += 1) room.tick(Date.now()); };
  return { stats, room, ws, run, seen: () => stats.waiting.map(({ kind, what, data, player }) => ({ kind, what, data, player })) };
}

test('without the word of the player nothing is written down', async () => {
  for (const share of [undefined, false, 1, 'true']) {
    const { room, ws, run, seen } = await roomOf({ tale: 'a1' }, { share });
    run(400);
    room.leave(ws);
    room.close();
    assert.deepEqual(seen(), []);
  }
  const { room, ws, run, seen } = await roomOf({ demo: true });
  run(400);
  room.leave(ws);
  room.close();
  assert.deepEqual(seen(), []);
});

test('a stop of the tale: how it went, and where and by whom they were knocked out', async () => {
  const { room, run, seen, ws } = await roomOf({ tale: 'a1' });
  run(300);
  room.onMessage(ws, { t: 'act', n: 1, d: 0, b: 1, x: 3, y: 3 });
  run(2);
  room.onMessage(ws, { t: 'pause', on: true });
  room.onMessage(ws, { t: 'pause', on: false });
  const { world } = room;
  Object.assign(world.players[0], { hearts: 0, alive: false, by: -1 });
  run(200);
  assert.equal(room.world, null);
  const [e] = seen();
  assert.deepEqual([e.kind, e.what, e.player], ['match', 'tale/a1', ID]);
  const { end, won, stars, why, gun, ammo, shots, pauses, outs, level, map, secs } = e.data;
  assert.deepEqual({ end, won, stars, why, gun, ammo, shots, pauses, level }, { end: 'end', won: false, stars: 0, why: 'out', gun: 'pistol', ammo: [], shots: 1, pauses: 1, level: 1 });
  assert.ok(map && secs > 0);
  assert.deepEqual([outs.length, outs[0][1]], [1, 'map']);
  assert.equal(seen().length, 1);
  assert.doesNotMatch(JSON.stringify(seen()), /Ann|kkkk/); // no name and no key
});

test('who comes back has not left, and who does not has', async () => {
  const { room, ws, run, seen } = await roomOf({ tale: 'a1' });
  run(200);
  const { token } = room.seats[0];
  room.leave(ws);
  assert.deepEqual(seen(), []);
  const again = { close() {} };
  room.join(again, { token, key: KEY, v: 2, share: true });
  run(100);
  room.leave(again);
  assert.equal(room.tick(Date.now() + 60_000), false);
  const [e, ...rest] = seen();
  assert.deepEqual([e.data.end, e.data.won, rest.length], ['quit', false, 0]);
});

test('a custom game with bots, and a wait in the queue', async () => {
  const { room, ws, run, seen } = await roomOf({});
  room.onMessage(ws, { t: 'slot', seat: 1 });
  room.onMessage(ws, { t: 'start' });
  run(200);
  Object.assign(room.world.players[1], { alive: false, hearts: 0, outAt: 100, by: 0 });
  run(200);
  assert.equal(room.world, null);
  const [{ what, data }] = seen();
  assert.deepEqual([what, data.won, data.place, data.people, data.bots, data.end], ['room/solo', true, 1, 1, 1, 'end']);
  assert.ok(data.gold > 0);

  const queue = await roomOf({ queue: true });
  queue.room.leave(queue.ws);
  assert.deepEqual(queue.seen().map((e) => [e.kind, e.what, e.data.got]), [['wait', 'queue/solo', false]]);
});

test('waves keep how far they got and what they picked', async () => {
  const { room, ws, run, seen } = await roomOf({ wave: 'storm' });
  run(50);
  Object.assign(room.world.wave, { phase: 'pick', cards: ['power', 'ice'], left: 100 });
  room.onMessage(ws, { t: 'pick', i: 1 });
  room.onMessage(ws, { t: 'pick', i: 0 });
  room.leave(ws);
  room.close();
  const [{ what, data }] = seen();
  assert.deepEqual([what, data.picks, data.end, data.won], ['waves/storm', ['ice'], 'quit', undefined]);
});

test('the app can only say what is on the list', () => {
  assert.equal(readEvent({ kind: 'match', what: 'tale/a1' }), null);
  assert.equal(readEvent({ kind: 'constructor', what: 'x' }), null);
  assert.equal(readEvent({ kind: 'page', what: 'me@example.com' }), null);
  assert.equal(readEvent({ kind: 'page', what: { a: 1 } }), null);
  assert.deepEqual(readEvent({ kind: 'page', what: 'shop', data: { secs: 12.34, name: 'Ann' }, ago: -5 }), { kind: 'page', what: 'shop', data: { secs: 12.3 }, ago: 0 });
  assert.deepEqual(readEvent({ kind: 'page', what: 'shop', data: { secs: 1e99 } }).data, { secs: 86_400 });
  assert.equal(readEvent({ kind: 'error', what: 'TypeError', data: { text: `no @ ${'x'.repeat(500)}` } }).data.text, `no  ${'x'.repeat(196)}`);
  assert.deepEqual(readEvent({ kind: 'set', what: 'auto', data: { to: true } }).data, { to: true });
});

async function serve(more = {}) {
  const server = await startServer({ port: 0, statsPassword: PASSWORD, ...more });
  const post = async (path, body) => { const res = await fetch(`http://127.0.0.1:${server.port}/arcade/${path}`, { method: 'POST', body: JSON.stringify(body) }); return res.ok ? res.json() : res.status; };
  const page = (password, query = '') => fetch(`http://127.0.0.1:${server.port}/stats${query}`, { headers: password === undefined ? {} : { authorization: `Basic ${Buffer.from(`me:${password}`).toString('base64')}` } });
  return { server, post, page, rows: () => [...server.stats.store.rows, ...server.stats.waiting] };
}

test('events of the app and the shop, and turning it off deletes them', async () => {
  const { server, post, rows } = await serve();
  try {
    assert.equal(await post('events', { key: KEY, events: [{ kind: 'page', what: 'shop' }] }), 400); // they have not agreed
    assert.equal(await post('events', { key: 'no', share: true, events: [] }), 400);
    assert.deepEqual(await post('events', { key: KEY, share: true, events: [{ kind: 'page', what: 'shop', data: { secs: 3 }, ago: 5000 }, { kind: 'nope' }, null] }), { kept: 1 });
    assert.ok(Date.now() - rows()[0].at >= 5000);
    await post('me', { key: KEY, buy: 'bowler' }); // without a word about it
    await post('me', { key: KEY, buy: 'x"><b>', share: true });
    await post('me', { key: KEY, equip: 'pistol', look: '<script>', share: true });
    await post('me', { key: KEY, buy: 'quick', share: true });
    assert.deepEqual(rows().map((e) => [e.kind, e.what, e.data.no]), [['page', 'shop', undefined], ['shop', 'equip/pistol', ''], ['shop', 'buy/quick', 'level']]);

    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
    await new Promise((ok) => { ws.on('open', ok); });
    ws.send(JSON.stringify({ t: 'arcade', tale: 'a1', key: KEY, v: 2, share: true }));
    await wait(100);
    assert.ok([...server.rooms.values()][0].seats[0].notes);
    assert.deepEqual(await post('events', { key: KEY, share: false }), { kept: 0 });
    ws.close();
    await wait(50);
    for (const room of server.rooms.values()) room.close();
    assert.deepEqual(rows(), []);
  } finally { await server.close(); }
});

test('deleting the account deletes the play data, and another player keeps theirs', async () => {
  const { server, post, rows } = await serve();
  const other = 'o'.repeat(32);
  try {
    for (const key of [KEY, other]) await post('events', { key, share: true, events: [{ kind: 'page', what: 'shop' }] });
    await server.stats.save();
    await post('events', { key: KEY, share: true, events: [{ kind: 'page', what: 'front' }] });
    await post('account', { key: KEY, remove: true });
    assert.deepEqual(rows().map((e) => e.player), [fingerprint(other)]);
  } finally { await server.close(); }
});

test('long: the stats page needs the password, and does not let anyone guess', async () => {
  const { server, page } = await serve();
  try {
    const first = await page();
    assert.equal(first.status, 401);
    assert.match(first.headers.get('www-authenticate'), /^Basic/);
    assert.equal((await page('wrong')).status, 401);
    assert.equal((await page(PASSWORD)).status, 200);
    for (let i = 0; i < 9; i += 1) await page('wrong');
    await wait(1000);
    assert.equal((await page(PASSWORD)).status, 429);
  } finally { await server.close(); }
  for (const statsPassword of [undefined, '', 'short']) {
    const own = await serve({ statsPassword });
    try { assert.equal((await own.page(statsPassword ?? '')).status, 404); } finally { await own.server.close(); }
  }
});

test('one player cannot fill the database, and a database that is away does not stop the game', async () => {
  const stats = createStats();
  for (let i = 0; i < 4000; i += 1) stats.add('a', 'page', 'shop');
  stats.add('b', 'page', 'shop');
  assert.equal(stats.waiting.length, 3001);
  stats.store.save = async () => { throw new Error('away'); };
  await stats.sweep();
  assert.equal(stats.waiting.length, 3001);
  await stats.forget('a');
  assert.deepEqual(stats.waiting.map((e) => e.player), ['b']);
});

test('in the database: saved, moved, deleted, added up and shown', { skip: !DATABASE }, async () => {
  let now = Date.parse('2027-02-01T20:00:00Z');
  const stats = createStats(DATABASE, () => now);
  const { sql } = stats.store;
  await stats.store.ready();
  await sql`truncate arcade_events, arcade_event_days`;
  try {
    const match = (won, more) => ({ won, end: won === null ? 'quit' : 'end', secs: 60, gun: 'pistol', ammo: ['ice'], traits: [], hat: '', picks: [], outs: won ? [] : [[30, 'drip', 1, 2]], lost: 1, why: won ? '' : 'out', ...more });
    for (const [player, won] of [['p1', false], ['p1', false], ['p1', true], ['p2', false]]) stats.add(player, 'match', 'tale/a3', match(won));
    stats.add('p2', 'match', 'waves/storm', { ...match(undefined), end: 'quit', wave: 7 });
    stats.read('p1', [{ kind: 'open', what: 'start', data: { phone: 'Pixel 8', os: 'android 16', version: '1.4.0', language: 'en' } }, { kind: 'smooth', what: 'tale', data: { fps: 58, low: 40, phone: 'Pixel 8', version: '1.4.0' } }, { kind: 'error', what: 'TypeError', data: { text: '<img src=x>' } }, { kind: 'clip', what: 'sky', data: { skipped: true, secs: 2 } }, { kind: 'set', what: 'auto', data: { to: true } }, { kind: 'page', what: 'shop', data: { secs: 30 } }, { kind: 'wish', what: 'buy/bowler', data: { no: 'gold' } }]);
    stats.add('p1', 'shop', 'buy/bowler', { no: 'gold' });
    stats.add('p1', 'wait', 'queue/solo', { secs: 9, got: true });
    stats.add('guest', 'page', '<b>', { secs: 1 });
    stats.add('p1', 'army', 'cay/won', { rounds: 5, secs: 80, team: 'hoser medic' });
    stats.add('p2', 'army', 'cay/lost', { rounds: 3, secs: 40, team: 'hoser' });
    await stats.move('guest', 'p2');
    now += 86_400_000 * 1.5;
    stats.add('p1', 'match', 'tale/a4', match(true));

    const r = await stats.report(7);
    assert.deepEqual([r.sums.players, r.sums.fresh, r.sums.matches, r.sums.visits, r.sums.played], [2, 2, 6, 1, 360]);
    assert.deepEqual([r.levels[0].name, r.levels[0].tries, r.levels[0].wins, r.levels[0].players, r.levels[0].winners, r.levels[0].why], ['tale/a3', 4, 1, 2, 1, 'out']);
    assert.equal(r.days.reduce((sum, d) => sum + d.matches, 0), 6);
    assert.deepEqual([r.back[0].after, r.back[0].players, r.back[0].back], [1, 2, 1]);
    assert.deepEqual(r.foes, [{ name: 'drip', count: 4, players: 2 }]);
    assert.equal(r.waves[0].best, 7);
    assert.equal(r.shop[0].poor, 2);
    assert.deepEqual(r.jobs, [{ name: 'cay', tries: 2, players: 2, won: 0.5, rounds: 4, secs: 60 }]);
    assert.deepEqual(r.units, [{ name: 'hoser', tries: 2, players: 2, won: 0.5 }, { name: 'medic', tries: 1, players: 1, won: 1 }]);
    assert.equal(r.pages.find((p) => p.name === '<b>').players, 1);

    await stats.sweep();
    const [all] = await sql`select count, players, wins from arcade_event_days where kind = '' and what = ''`;
    assert.deepEqual({ ...all }, { count: 17, players: 2, wins: 1 });
    await stats.forget('p1');
    assert.deepEqual((await sql`select distinct player from arcade_events`).map((e) => e.player), ['p2']);

    const own = await startServer({ port: 0, stats, statsPassword: PASSWORD });
    try {
      const res = await fetch(`http://127.0.0.1:${own.port}/stats?days=30`, { headers: { authorization: `Basic ${Buffer.from(`x:${PASSWORD}`).toString('base64')}` } });
      const text = await res.text();
      assert.equal(res.status, 200);
      assert.match(text, /Story 1-3/);
      assert.match(text, /days=30" aria-current/);
      assert.match(text, /Players per day/);
      assert.match(text, /Lantern Cay/);
      assert.match(text, /<td>Hoser/);
      assert.doesNotMatch(text, /<b>:|<img|<td><b>/);
    } finally { await own.close(); }

    now += 86_400_000 * 91;
    await stats.sweep();
    assert.equal((await sql`select count(*)::int as n from arcade_events`)[0].n, 0);
    assert.ok((await sql`select count(*)::int as n from arcade_event_days`)[0].n > 3);
  } finally { await stats.close(); }
});

test('signing in takes the play data along', async () => {
  const stats = createStats();
  const accounts = createAccounts();
  const { Weekly } = await import('../weekly.js');
  const weekly = new Weekly({ accounts, stats, profiles: createProfiles(undefined, accounts), records: {}, signIn: { ways: {}, check: async () => 'sub' } });
  await weekly.join(KEY, { provider: 'google', token: 'x' });
  const guest = 'g'.repeat(32);
  stats.add(fingerprint(guest), 'page', 'shop');
  await weekly.join(guest, { provider: 'google', token: 'x' });
  assert.deepEqual(stats.store.rows.map((e) => e.player), [ID]);
});
