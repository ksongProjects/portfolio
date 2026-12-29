import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { seatsOf } from '../rules/arcade.js';
import { AMMO, AMMO_SLOTS, GUNS, STARTER, buy, equip, levelOf, newProfile, rewardOf, whyNot, xpFor } from '../rules/arcade-gear.js';
import { Profiles, createProfiles, showProfile } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { startServer } from '../server.js';

const KEY = 'a-key-for-the-tests-1';
const OTHER = 'a-key-for-the-tests-2';

test('levels need more experience each time', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(xpFor), [0, 100, 300, 600, 1000]);
  assert.deepEqual([0, 99, 100, 299, 300, 599, 600, 1000].map(levelOf), [1, 1, 2, 2, 3, 3, 4, 5]);
  for (let level = 1; level < 80; level += 1) assert.deepEqual([levelOf(xpFor(level)), levelOf(xpFor(level + 1) - 1)], [level, level]);
});

test('the shop asks for the level first, then for the gold, and sells everything once', () => {
  const p = newProfile();
  p.gold = 5000;
  assert.deepEqual([whyNot(p, 'bazooka'), whyNot(p, STARTER), whyNot(p, 'constructor'), whyNot(p, undefined)], ['level', 'owned', 'unknown', 'unknown']);
  p.xp = xpFor(GUNS.bazooka.level);
  p.gold = GUNS.bazooka.price - 1;
  assert.equal(buy(p, 'bazooka'), 'gold');
  p.gold += 1;
  assert.equal(buy(p, 'bazooka'), '');
  assert.deepEqual([p.gold, p.gun, buy(p, 'bazooka'), p.gold], [0, 'bazooka', 'owned', 0]);

  p.gold = 1e4;
  for (const id of ['quick', 'long', 'ice']) assert.equal(buy(p, id), '');
  assert.deepEqual(p.ammo, ['quick', 'long']); // the third is bought, but both places are taken
  assert.equal(equip(p, 'ice'), true);
  assert.deepEqual(p.ammo, ['long', 'ice']);
  equip(p, 'long');
  assert.deepEqual(p.ammo, ['ice']);
  assert.equal(equip(p, 'wide'), false, 'not bought');
  assert.equal(equip(p, STARTER) && p.gun, STARTER);
  assert.equal(AMMO_SLOTS, 2);
  assert.deepEqual([Object.keys(GUNS).length, Object.keys(AMMO).length], [6, 10]);
});

test('winning pays most; short, lonely and half games pay less', () => {
  const full = { kos: 0, rivals: 3, most: 3, seconds: 80 };
  const gold = (o) => rewardOf({ ...full, ...o }).gold;
  const byPlace = [1, 2, 3, 4].map((place) => gold({ place }));
  assert.deepEqual(byPlace, [...byPlace].sort((a, b) => b - a));
  assert.ok(byPlace[3] > 0);
  assert.ok(gold({ place: 2, teams: true, chests: 1 }) > gold({ place: 2, teams: true }));
  assert.ok(gold({ place: 1, kos: 3 }) > gold({ place: 1 }));
  assert.ok(gold({ place: 1, seconds: 5 }) < 20);
  assert.ok(gold({ place: 1, rivals: 0.5 }) < 20, 'one easy bot is not worth much');
  assert.equal(gold({ place: 1, rivals: 99 }), gold({ place: 1 }));
  assert.equal(gold({ place: 1, share: 0.5 }), 50);
  assert.ok(gold({ place: 1, teams: true, most: 3 }) > gold({ place: 1, teams: true, draw: true, most: 3 }));
  assert.ok(gold({ place: 1, teams: true, draw: true, most: 3 }) > gold({ place: 2, teams: true, most: 3 }));
});

test('a profile is shared by everyone with the key, kept while used, and never lost to a failing database', async () => {
  const rows = new Map();
  let broken = false;
  const store = { load: async (id) => { if (broken) throw new Error('no database'); return rows.get(id) ?? null; }, save: (row) => rows.set(row.id, row), waits: () => false, retry() {} };
  const all = new Profiles(store);
  const p = await all.get(KEY);
  assert.equal(await all.get(KEY), p);
  assert.notEqual(await all.get(OTHER), p);
  for (const bad of [undefined, null, 5, '', 'short', 'x'.repeat(65), 'has spaces in it all', {}]) assert.equal(await all.get(bad), null);
  assert.equal(rows.size, 0, 'looking leaves nothing behind');
  all.pay(p, { gold: 500, xp: 350 });
  assert.equal(all.change(p, { buy: 'blaster' }), '');
  assert.equal(all.change(p, { buy: 'bazooka' }), 'level');
  assert.equal(all.change(p, { equip: 'bazooka' }), 'unknown');
  assert.ok(![...rows.keys()].join().includes(KEY), 'only a fingerprint is stored');

  const later = Date.now() + 3_600_000;
  all.sweep(new Set([p.id]), later);
  assert.equal(await all.get(KEY), p);
  all.kept.get(p.id).usedAt = 0;
  all.sweep(new Set(), later);
  broken = true;
  await assert.rejects(all.get(KEY));
  broken = false;
  const back = await all.get(KEY);
  assert.notEqual(back, p);
  assert.deepEqual(showProfile(back), { xp: 350, gold: 200, owned: ['pistol', 'blaster'], gun: 'blaster', ammo: [], story: {}, found: {} });
});

test('gear that no longer exists is left out', async () => {
  const all = new Profiles({ load: async () => ({ xp: 10, gold: 5, owned: ['laser', 'ice', 'ice'], gun: 'laser', ammo: ['laser', 'ice', 'wide'] }), save() {}, waits: () => false, retry() {} });
  assert.deepEqual(showProfile(await all.get(KEY)), { xp: 10, gold: 5, owned: ['pistol', 'ice'], gun: 'pistol', ammo: ['ice'], story: {}, found: {} });
});

// ---------- in a room ----------

const settle = () => new Promise((ok) => { setTimeout(ok, 5); });
async function room(options = {}) {
  const profiles = createProfiles();
  const mail = [];
  const r = new ArcadeRoom({ code: 'TEST', profiles, send: (ws, m) => mail.push({ ws, ...m }), ...options });
  const join = async (key, more = {}) => { const ws = { close() {} }; r.join(ws, { key, ...more }); await settle(); return ws; };
  return { r, profiles, join, paid: (ws) => mail.filter((m) => m.t === 'arcadePay' && m.ws === ws), lobby: () => mail.findLast((m) => m.t === 'arcadeLobby') };
}
const out = (r, seat, by, tick) => { Object.assign(r.world.players[seat], { alive: false, outAt: tick, by }); };

test('players bring what they own, and everyone is paid once by their place', async () => {
  const { r, profiles, join, paid, lobby } = await room();
  const rich = await profiles.get(KEY);
  Object.assign(rich, { owned: ['pistol', 'bazooka', 'ice'], gun: 'bazooka', ammo: ['ice'], xp: 90 });
  const ann = await join(KEY);
  const bob = await join(OTHER);
  const eve = await join(undefined); // storage is off in this browser
  assert.deepEqual(lobby().players.slice(0, 3).map((p) => [p.gun, p.rank]), [['bazooka', 1], ['pistol', 1], ['pistol', 1]]);
  assert.ok(!JSON.stringify({ ...lobby(), ws: null }).includes(rich.id));
  for (let seat = 3; seat < seatsOf('solo'); seat += 1) r.bots[seat] = 'hard';
  r.start();
  assert.deepEqual([r.world.players[0].gun, r.world.players[0].ammo, r.world.players[1].gun], ['bazooka', ['ice'], 'pistol']);
  r.world.tick = 60 * 60;
  r.world.players[0].kos = 2;
  out(r, 1, 0, 2000);
  r.leave(bob); // out already, so they may go, and still get their gold
  const poor = await profiles.get(OTHER);
  const got = poor.gold;
  assert.ok(got > 0);
  for (let seat = 2; seat < seatsOf('solo'); seat += 1) out(r, seat, 0, 3000);
  r.finish();
  assert.equal(poor.gold, got, 'not twice');
  const [first, ...more] = paid(ann);
  assert.deepEqual([more.length, first.gold, first.before, first.level, first.profile.gold, rich.gold], [0, 120, 1, 2, 120, 120]);
  assert.equal(paid(eve).length, 0);
});

test('leaving while still in, playing against yourself and coming late do not pay off', async () => {
  const { r, profiles, join, paid } = await room();
  const me = await join(KEY);
  const alsoMe = await join(KEY);
  r.start();
  r.world.tick = 60 * 60;
  out(r, 1, 0, 100);
  r.finish();
  assert.deepEqual([paid(me)[0].gold, paid(alsoMe)[0].gold], [0, 0]);

  const guest = await join(OTHER);
  r.bots.fill('hard', 3, 4);
  r.start();
  r.world.tick = 60 * 60;
  r.leave(guest);
  assert.equal((await profiles.get(OTHER)).gold, 0);
  const late = await join('a-key-for-the-tests-3'); // takes over a bot in the last second
  for (let seat = 0; seat < seatsOf('solo'); seat += 1) if (seat !== late.seat) out(r, seat, late.seat, 3000);
  r.world.tick += 60;
  r.finish();
  assert.ok(paid(late)[0].gold < 5, `${paid(late)[0].gold}`);
});

// ---------- over the wire ----------

let server;
before(async () => { server = await startServer({ port: 0, allowedOrigins: ['http://game.test'] }); });
after(() => server.close());
const ask = (body, headers = {}) => fetch(`http://127.0.0.1:${server.port}/arcade/me`, { method: 'POST', headers: { origin: 'puddlekings://app', 'x-real-ip': '10.0.0.1', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('the shop over http: own gear, buying, and nothing for strangers', async () => {
  const first = await ask({ key: KEY });
  assert.deepEqual([first.status, first.headers.get('access-control-allow-origin'), await first.json()], [200, null, { ...newProfile(), no: '' }]);
  const p = await server.profiles.get(KEY);
  server.profiles.pay(p, { gold: 200, xp: 100 });
  assert.deepEqual(await (await ask({ key: KEY, buy: 'quick' })).json(), { xp: 100, gold: 80, owned: ['pistol', 'quick'], gun: 'pistol', ammo: ['quick'], story: {}, found: {}, no: '' });
  assert.equal((await (await ask({ key: KEY, buy: 'long' })).json()).no, 'gold');
  assert.deepEqual((await (await ask({ key: KEY, equip: 'quick' })).json()).ammo, []);
  for (const origin of ['http://elsewhere.test', 'http://game.test']) assert.equal((await ask({ key: KEY }, { origin })).status, 403); // no website has the shop, not even ours
  assert.deepEqual((await Promise.all(['{broken', 'null', '{}', { key: 'no' }].map((b) => ask(b, { 'x-real-ip': '10.0.0.2' })))).map((r) => r.status), [400, 400, 400, 400]);
  assert.equal((await ask({ key: KEY, more: 'x'.repeat(2000) }, { 'x-real-ip': '10.0.0.3' })).status, 413);
  const many = await Promise.all(Array.from({ length: 30 }, () => ask({ key: KEY }, { 'x-real-ip': '10.0.0.4' })));
  assert.ok(many.some((r) => r.status === 429) && many.some((r) => r.status === 200));
});
