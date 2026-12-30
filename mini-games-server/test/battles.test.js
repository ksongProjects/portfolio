import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRAITS } from '../rules/arcade-gear.js';
import { createAccounts } from '../accounts.js';
import { createProfiles, fingerprint } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { addBattle, battlesPage, joinBattles, kindOf, readBattles, shortId } from '../battles.js';
import { hurt } from '../rules/arcade.js';
import { startServer } from '../server.js';
import { createSignIn } from '../sign-in.js';
import { createWaveRecords } from '../wave-records.js';
import { Weekly } from '../weekly.js';

const [KEY, OTHER] = ['k', 'o'].map((c) => c.repeat(32));
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function roomOf(options = {}, key = KEY) {
  const profiles = options.profiles ?? createProfiles();
  const room = new ArcadeRoom({ code: 'TEST', send() {}, ...options, profiles });
  const ws = { close() {} };
  room.join(ws, { name: 'Ann', key, v: 3 });
  await wait(20);
  const run = (n) => { for (let i = 0; i < n; i += 1) room.tick(Date.now()); };
  return { room, ws, run, profiles, battles: async () => (await profiles.get(key)).battles };
}
/** A match of two, against a bot. */
async function duel(options) {
  const all = await roomOf(options);
  all.room.onMessage(all.ws, { t: 'slot', seat: 1 });
  all.room.onMessage(all.ws, { t: 'start' });
  for (const p of all.room.world.players) if (p) Object.assign(p, { hearts: 99, most: 99 }); // nobody is out by accident
  all.run(900); // the count down, and then more than ten seconds
  return all;
}
const out = (room, seat, by) => Object.assign(room.world.players[seat], { alive: false, hearts: 0, outAt: room.world.tick, by });

test('what is kept makes sense, whatever the database says', () => {
  const none = { games: {}, kos: 0, secs: 0, gold: 0, last: [] };
  for (const saved of [undefined, null, {}, { games: 3, last: 'x' }, { games: { solo: [-1, 2], toString: [1, 1] }, kos: '9', last: [null, { what: 'x' }, { what: 'tale/a1; drop' }, { what: 'other/a1' }] }]) assert.deepEqual(readBattles(saved), none);
  assert.deepEqual(readBattles({ games: { solo: [2, 5] } }).games, { solo: [2, 2] });
  assert.deepEqual(['queue/solo', 'room/teams', 'story/s1', 'tale/a1', 'weekly/3-1', 'army/reef'].map(kindOf), ['solo', 'teams', 'tale', 'tale', 'weekly', 'army']);
});

test('the list has the last twenty, the numbers have all, and a quick look does not count', () => {
  const b = readBattles();
  for (let i = 1; i <= 30; i += 1) assert.ok(addBattle(b, { what: 'queue/solo', at: i, secs: 60.7, kos: 2, gold: 5, won: i % 3 === 0, place: 1 }));
  assert.equal(addBattle(b, { what: 'queue/solo', at: 31, secs: 9.9, quit: true }), null);
  assert.ok(addBattle(b, { what: 'tale/a1', at: 32, secs: 10, quit: true }));
  assert.deepEqual([b.games, b.kos, b.secs, b.gold, b.last.length], [{ solo: [30, 10], tale: [1, 0] }, 60, 1810, 150, 20]);
  assert.deepEqual(b.last.slice(0, 2), [{ what: 'tale/a1', at: 32, secs: 10, kos: 0, gold: 0, quit: true }, { what: 'queue/solo', at: 30, secs: 60, kos: 2, gold: 5, place: 1, won: true }]);
  assert.deepEqual(readBattles(JSON.parse(JSON.stringify(b))), b);
  const page = battlesPage({ battles: b }, 1032);
  assert.deepEqual([page.last[0].ago, 'at' in page.last[0]], [1000, false]);
});

test('a match that is won, with what it paid', async () => {
  const { room, run, battles } = await duel();
  out(room, 1, 0);
  run(200);
  assert.equal(room.world, null);
  const { games, last: [m, ...more], gold } = await battles();
  assert.deepEqual([games, more.length], [{ solo: [1, 1] }, 0]);
  assert.deepEqual([m.what, m.won, m.place, m.of, m.quit], ['room/solo', true, 1, 2, undefined]);
  assert.ok(m.secs >= 10 && m.gold > 0 && m.gold === gold && Date.now() - m.at < 60_000);
});

test('whoever is out and leaves has played to the end, and whoever leaves before that has not', async () => {
  const lost = await duel();
  out(lost.room, 0, 1);
  lost.room.leave(lost.ws);
  lost.run(3000);
  lost.room.close();
  const { games, last: [m, ...more] } = await lost.battles();
  assert.deepEqual([games, m.won, m.quit, m.place, more.length], [{ solo: [1, 0] }, undefined, undefined, 2, 0]);

  const left = await duel();
  left.room.leave(left.ws);
  assert.equal((await left.battles()).last.length, 1, 'they see it at once');
  left.room.close();
  left.room.close();
  assert.deepEqual((await left.battles()).last.map(({ quit, won, gold }) => [quit, won, gold]), [[true, undefined, 0]]);
});

test('whoever comes back has not left', async () => {
  const { room, ws, run, battles } = await duel();
  const { token } = room.seats[0];
  room.leave(ws);
  assert.deepEqual((await battles()).games, { solo: [1, 0] });
  room.join({ close() {} }, { token, key: KEY, v: 3 });
  await wait(20);
  assert.deepEqual((({ games, kos, secs, last }) => [games, kos, secs, last])(await battles()), [{}, 0, 0, []]);
  out(room, 1, 0);
  run(200);
  assert.deepEqual((await battles()).last.map(({ quit, won }) => [quit, won]), [[undefined, true]]);
});

test('whoever takes over from a bot has played from then on', async () => {
  const { room, run, profiles } = await duel();
  room.join({ close() {} }, { name: 'Bob', key: OTHER, v: 3 });
  await wait(20);
  run(700);
  out(room, 1, 0);
  run(200);
  const [ann, bob] = await Promise.all([KEY, OTHER].map(async (key) => (await profiles.get(key)).battles.last[0]));
  assert.ok(ann.won && !bob.won && bob.place === 2);
  assert.ok(bob.secs >= 10 && bob.secs < ann.secs - 10, `${bob.secs} of ${ann.secs}`);
});

test('the details have everybody: what they carried and what they did', async () => {
  const { room, ws, run, profiles } = await duel();
  room.join({ close() {} }, { name: 'Bob', key: OTHER, v: 3 });
  await wait(20);
  Object.assign(await profiles.get(KEY), { hat: 'duck', xp: 500 });
  room.onMessage(ws, { t: 'act', n: 1, d: 0, a: 1 });
  run(30);
  room.onMessage(ws, { t: 'act', n: 2, d: 0, b: 1, x: 3, y: 3 });
  run(700);
  room.world.players[1].bubble = 0; // sometimes one is found on the way, and it would take the hit
  hurt(room.world, 1, { owner: 0, damage: 2 });
  out(room, 1, 0);
  run(200);
  const [ann, bob] = await Promise.all([KEY, OTHER].map(async (key) => (await profiles.get(key)).battles.last[0]));
  assert.deepEqual(ann.who.map(({ name, place, me, bot }) => [name, place, me, bot]), [['Ann', 1, true, undefined], ['Bob', 2, undefined, undefined]]);
  assert.deepEqual(bob.who.map((w) => w.me), [undefined, true]);
  const [a, b] = ann.who;
  assert.deepEqual([a.gun, a.hat, a.shots, a.dashes, a.outs, a.dealt >= 2, b.outs, b.lost >= 2, a.level > 1], ['pistol', 'duck', 1, 1, undefined, true, 1, true, true]);
  assert.ok(ann.map && ann.xp > 0);
  const page = battlesPage(await profiles.get(KEY), Date.now());
  assert.doesNotMatch(JSON.stringify(page), /"id"|"at"/, 'nobody hears who the others are');
  assert.ok(JSON.stringify(page).length < 1500);
});

test('whoever leaves a match early finds out how it ended', async () => {
  const { room, ws, run, battles } = await duel();
  room.join({ close() {} }, { name: 'Bob', key: OTHER, v: 3 });
  await wait(20);
  room.leave(ws);
  const [before] = (await battles()).last;
  assert.deepEqual([before.quit, before.who.map((w) => w.place)], [true, [undefined, undefined]]);
  run(50);
  out(room, 0, 1);
  run(200);
  const { games, last: [m, ...more] } = await battles();
  assert.deepEqual([games, m.quit, m.at, m.who.map((w) => [w.name, w.place, w.quit]), more.length], [{ solo: [1, 0] }, true, before.at, [['Bob', 1, undefined], ['Ann', 2, true]], 0]);
});

test('whoever is deleted is gone from the matches of the others too, and whoever signs in is still the same', async () => {
  const accounts = createAccounts();
  const profiles = createProfiles(undefined, accounts);
  const weekly = new Weekly({ accounts, profiles, records: createWaveRecords(), signIn: { check: async () => 'person' } });
  const { room, run, battles } = await duel({ profiles });
  room.join({ close() {} }, { name: 'Bob', key: OTHER, v: 3 });
  await wait(20);
  out(room, 1, 0);
  run(200);
  room.close();
  const first = 'f'.repeat(32);
  assert.equal(await weekly.join(first, { provider: 'google', token: 'x' }), '');
  assert.equal(await weekly.join(OTHER, { provider: 'google', token: 'x' }), '');
  assert.equal((await battles()).last[0].who[1].id, shortId(fingerprint(first)));
  await weekly.remove(OTHER);
  const [ann, bob] = (await battles()).last[0].who;
  assert.deepEqual([ann.name, bob.name, bob.id, bob.gun], ['Ann', undefined, undefined, 'pistol']);
});

test('a team game that nobody wins is a draw', async () => {
  const { room, ws, run, battles } = await roomOf({ mode: 'teams' });
  room.onMessage(ws, { t: 'slot', seat: 3 });
  room.onMessage(ws, { t: 'start' });
  run(900);
  room.world.over = room.world.tick;
  run(200);
  assert.deepEqual((({ what, draw, won, of }) => [what, draw, won, of])((await battles()).last[0]), ['room/teams', true, undefined, 2]);
});

test('a stop of the story: stars when it is done, also for whoever leaves right then', async () => {
  for (const leaves of [false, true]) {
    const { room, ws, run, battles } = await roomOf({ tale: 'a1' });
    run(900);
    Object.assign(room.world.wave.tale, { won: true });
    if (leaves) room.leave(ws); else { room.world.over = room.world.tick; run(200); }
    room.close();
    const { games, last: [m, ...more] } = await battles();
    assert.deepEqual([games, m.what, m.won, m.quit, more.length], [{ tale: [1, 1] }, 'tale/a1', true, undefined, 0]);
    assert.ok(m.stars >= 1 && m.gold > 0 && m.done[0] && m.who.length === 1 && m.who[0].me);
  }
});

test('a stage of the challenge, with its points and its gold', async () => {
  const accounts = createAccounts();
  const profiles = createProfiles(undefined, accounts);
  const weekly = new Weekly({ accounts, profiles, signIn: createSignIn() });
  const stage = weekly.stage(1);
  for (const leaves of [false, true]) {
    const { room, ws, run } = await roomOf({ stage, weekly, profiles });
    await wait(20);
    run(900);
    if (leaves) room.leave(ws);
    else { Object.assign(room.world.wave.tale, { won: true }); room.world.over = room.world.tick; run(200); }
    await wait(20);
    room.close();
  }
  const { games, last: [left, won, ...more] } = (await profiles.get(KEY)).battles;
  assert.deepEqual([games, more.length], [{ weekly: [2, 1] }, 0]);
  assert.match(won.what, /^weekly\/\d+-1$/);
  assert.ok(won.won && !won.quit && won.points >= 500 && won.parts.goal === 500 && won.gold > 0);
  assert.deepEqual([left.won, left.quit], [undefined, true]);
});

test('without a key, and in the demo of the website, nothing is written down', async () => {
  const demo = await roomOf({ demo: true });
  demo.run(900);
  demo.room.leave(demo.ws);
  demo.room.close();
  assert.deepEqual((await demo.battles()).last, []);
  const nobody = await roomOf({ tale: 'a1' }, '');
  nobody.run(900);
  nobody.room.leave(nobody.ws);
  nobody.room.close();
});

test('a guest who signs in brings their matches along, once', async () => {
  const profiles = createProfiles();
  const [guest, owner] = await Promise.all([profiles.load('guest'), profiles.load('owner')]);
  profiles.remember(guest, { what: 'queue/solo', secs: 60, kos: 1, won: true }, 5);
  profiles.remember(owner, { what: 'queue/solo', secs: 60, kos: 2 }, 9);
  profiles.remember(owner, { what: 'army/reef', secs: 60 }, 3);
  await profiles.merge('guest', 'owner');
  await profiles.merge('guest', 'owner');
  assert.deepEqual([owner.battles.games, owner.battles.kos, owner.battles.last.map((m) => m.at)], [{ solo: [2, 1], army: [1, 0] }, 3, [9, 5, 3]]);
  assert.deepEqual(joinBattles(readBattles(), readBattles()), readBattles());
});

test('over http: only with a key, never in the profile, and gone with the account', async () => {
  const profiles = createProfiles(undefined, createAccounts());
  const own = await startServer({ port: 0, profiles });
  const ask = async (path, body) => { const r = await fetch(`http://127.0.0.1:${own.port}/arcade/${path}`, { method: 'POST', headers: { origin: 'puddlekings://app' }, body: JSON.stringify(body) }); return r.ok ? r.json() : r.status; };
  try {
    const none = { games: {}, kos: 0, secs: 0, gold: 0, last: [] };
    assert.deepEqual([await ask('battles', {}), await ask('battles', { key: KEY })], [400, none]);
    profiles.remember(await profiles.get(KEY), { what: 'queue/crown', secs: 90, won: true, place: 1, of: 4 });
    const page = await ask('battles', { key: KEY });
    assert.deepEqual([page.games, page.last.length, page.last[0].ago < 5000], [{ crown: [1, 1] }, 1, true]);
    assert.equal('battles' in await ask('me', { key: KEY }), false);
    await ask('account', { key: KEY, remove: true });
    assert.deepEqual(await ask('battles', { key: KEY }), none);
  } finally { await own.close(); }
});

test('the matches are kept in the database', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const [one, two] = [createProfiles(process.env.TEST_DATABASE_URL), createProfiles(process.env.TEST_DATABASE_URL)];
  const key = crypto.randomUUID();
  const p = await one.get(key);
  assert.deepEqual(p.battles, readBattles());
  one.remember(p, { what: 'tale/a1', secs: 70.4, won: true, stars: 2, kos: 9, gold: 40 });
  await one.store.retry();
  const back = await two.get(key);
  assert.deepEqual(back.battles, p.battles);
  assert.equal(back.battles.last[0].stars, 2);
  const [gone, stays, here] = ['a', 'b', 'c'].map((c) => c + crypto.randomUUID().replaceAll('-', ''));
  one.remember(p, { what: 'queue/solo', secs: 70, who: [{ id: shortId(gone), name: 'Bob', kos: 3 }, { id: shortId(stays), name: 'Cat' }] });
  await one.store.retry();
  const own = await two.load(here); // in memory, and not in the database yet
  own.battles = readBattles({ last: [{ what: 'queue/solo', who: [{ id: shortId(gone), name: 'Bob' }] }] });
  await two.relabel(gone);
  await two.store.retry();
  assert.deepEqual(own.battles.last[0].who, [{}]);
  const fresh = createProfiles(process.env.TEST_DATABASE_URL);
  assert.deepEqual((await fresh.get(key)).battles.last.find((m) => m.what === 'queue/solo').who, [{ kos: 3 }, { id: shortId(stays), name: 'Cat' }]);
  await two.remove(here);
  await fresh.store.close();
  await two.remove(p.id);
  await Promise.all([one.store.close(), two.store.close()]);
});

test('a whole class with everything else a level 30 can learn stays in the list', () => {
  const battles = readBattles();
  const learned = Object.keys(TRAITS).slice(0, 28);
  const kept = addBattle(battles, { what: 'story/d1', won: true, secs: 60, kos: 1, gold: 1, at: 1, who: [{ seat: 0, me: true, name: 'Mo', gun: 'pistol', ammo: [], traits: learned }] });
  assert.deepEqual(kept.who[0].traits, learned);
});
