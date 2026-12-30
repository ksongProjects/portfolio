import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO, newProfile } from '../rules/arcade-gear.js';
import { LOOKS, OUTFITS, dress } from '../rules/arcade-looks.js';
import { Profiles, createProfiles } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { REWARDS, claim, dailyPage, dayOf, joinDaily, readDaily, untilNext } from '../daily.js';
import { startServer } from '../server.js';

const DAY = 24 * 60 * 60_000;
const NOON = Date.parse('2027-01-05T12:00:00-07:00');
const [KEY, OTHER, THIRD] = ['k', 'o', 't'].map((c) => c.repeat(32));
const inMemory = () => { const rows = new Map(); return { rows, load: async (id) => rows.get(id) ?? null, save: (row) => rows.set(row.id, row), waits: () => false, retry() {}, remove: async (id) => rows.delete(id) }; };
const anew = () => ({ ...newProfile(), daily: readDaily() });
/** Comes on so many days, one after the other. Returns the moment after the last one. */
function come(p, days, from = NOON) { for (let i = 0; i < days; i += 1) assert.equal(claim(p, from + i * DAY).no, '', `day ${i + 1}`); return from + days * DAY; }
const sumOf = (what, list = REWARDS) => list.reduce((sum, r) => sum + (r[what] ?? 0), 0);

test('a day begins at 07:00 UTC, in winter and in summer', () => {
  for (const date of ['2027-01-05', '2027-03-14', '2027-07-05', '2027-11-07']) {
    const start = Date.parse(`${date}T07:00:00Z`);
    assert.equal(start, Date.parse(`${date}T00:00:00-07:00`));
    assert.equal(dayOf(start), dayOf(start - 1) + 1, date);
    assert.equal(dayOf(start + DAY - 1), dayOf(start), date);
    assert.deepEqual([untilNext(start - 1), untilNext(start)], [1, DAY]);
  }
});

test('one reward a day: again at 07:00 UTC, and not a moment before', () => {
  const p = anew();
  const start = Date.parse('2027-01-06T07:00:00Z');
  assert.deepEqual(claim(p, start - 1), { no: '', day: 1, got: { gold: 100, gems: 0 } });
  assert.deepEqual([claim(p, start - 1).no, p.gold, p.daily.count], ['later', 100, 1]);
  assert.deepEqual([dailyPage(p, start - 1).due, dailyPage(p, start).due], [false, true]);
  assert.deepEqual([claim(p, start).day, claim(p, start).no, claim(p, start + DAY - 1).no, p.gold], [2, 'later', 'later', 200]);
  assert.equal(claim(p, start - 5 * DAY).no, 'later', 'a clock that goes back pays nothing');
});

test('a missed day only puts the next reward off', () => {
  const p = anew();
  const after = come(p, 3);
  const later = after + 40 * DAY;
  assert.deepEqual((({ round, done, due }) => [round, done, due])(dailyPage(p, later)), [1, 3, true]);
  assert.deepEqual([claim(p, later).day, claim(p, later).no], [4, 'later'], 'and does not add up');
});

test('thirty days give everything in the table, and then a new round begins', () => {
  assert.equal(REWARDS.length, 30);
  for (const r of REWARDS) assert.equal(!!r.or, !!(r.gear || r.look || r.outfit), 'something else for whoever has it');
  assert.deepEqual(REWARDS.flatMap((r, i) => (r.outfit ? [[r.outfit, i + 1]] : [])), Object.entries(OUTFITS).map(([id, { day }]) => [id, day]));
  assert.ok(REWARDS.every((r) => (!r.gear || AMMO[r.gear]) && (!r.look || LOOKS[r.look])));

  const p = anew();
  const next = come(p, 29);
  assert.equal(claim(p, next).day, 30);
  assert.deepEqual([p.gold, p.gems], [sumOf('gold'), sumOf('gems')]);
  assert.deepEqual([p.gold, p.gems], [2660, 220]);
  assert.deepEqual([p.outfits, p.outfit, p.looks, p.hat, p.owned.slice(1)], [['rain', 'pool', 'frog', 'royal'], 'rain', ['straw'], 'straw', ['ice', 'wide', 'heart']]);

  const same = dailyPage(p, next);
  assert.deepEqual([same.round, same.done, same.due], [1, 30, false], 'the full page stays until midnight');
  const after = dailyPage(p, next + DAY);
  assert.deepEqual([after.round, after.done, after.due], [2, 0, true]);
  assert.ok(after.rewards.every((r) => !r.outfit && !r.gear && !r.look && (r.gold || r.gems)), 'nothing comes twice');

  come(p, 30, next + DAY);
  assert.equal(p.outfits.length, 4);
  assert.deepEqual([p.gold - sumOf('gold'), p.gems - sumOf('gems')], [sumOf('gold', after.rewards), sumOf('gems', after.rewards)], 'the page said what comes');
  assert.equal(p.gems - sumOf('gems'), 300);
  assert.equal(claim(p, next + 40 * DAY).day, 1);
});

test('who has the upgrade or the hat already gets gold for it', () => {
  const p = { ...anew(), owned: ['pistol', 'ice'], looks: ['straw'], hat: 'straw' };
  assert.deepEqual(dailyPage(p, NOON).rewards[4], { gold: 250, gems: 0 });
  const next = come(p, 4);
  assert.deepEqual([claim(p, next).got, p.owned], [{ gold: 250, gems: 0 }, ['pistol', 'ice']]);
  come(p, 4, next + DAY);
  assert.deepEqual(claim(p, next + 5 * DAY).got, { gold: 300, gems: 0 });
  assert.deepEqual(p.looks, ['straw']);
});

test('an outfit goes with every hat, and only what is theirs can be put on', () => {
  const p = { ...anew(), looks: ['party'], hat: 'party' };
  assert.deepEqual([dress(p, 'rain'), dress(p, 'constructor'), p.outfit], [false, false, '']);
  come(p, 10);
  assert.deepEqual([p.hat, p.outfit, dress(p, ''), p.outfit, dress(p, 'rain'), p.outfit], ['party', 'rain', true, '', true, 'rain']);
});

test('nonsense in the database is no attendance', async () => {
  const load = (row) => new Profiles({ load: async () => row, save() {} }).get(KEY);
  for (const daily of [undefined, null, 'x', {}, { count: -3, last: 'x' }, { count: 1.5 }]) assert.deepEqual((await load({ daily })).daily, { count: 0, last: 0 });
  assert.deepEqual((({ outfits, outfit }) => [outfits, outfit])(await load({ outfits: ['frog', 'frog', 'gone'], outfit: 'gone' })), [['frog'], '']);
  assert.deepEqual((({ outfits, outfit }) => [outfits, outfit])(await load(null)), [[], '']);
});

// ---------- a guest who signs in ----------

test('a guest who signs in keeps the calendar that got further, and no day pays twice', async () => {
  const all = new Profiles(inMemory());
  const [owner, guest] = await Promise.all([KEY, OTHER].map((k) => all.get(k)));
  come(owner, 9);
  come(guest, 4, NOON + 5 * DAY); // the last one on the same day
  const gems = owner.gems;
  await all.merge(guest.id, owner.id);
  assert.deepEqual([owner.daily.count, owner.gems, owner.outfits], [9, gems, ['rain']]);
  assert.equal(claim(owner, NOON + 8 * DAY).no, 'later', 'they have had the reward of today');
  assert.equal(claim(owner, NOON + 9 * DAY).day, 10);
  await all.merge(guest.id, owner.id);
  assert.deepEqual([owner.daily.count, owner.gems], [10, gems], 'the same sign-in tried again adds nothing');
});

test('a guest who came more often brings the days and what they paid', async () => {
  const all = new Profiles(inMemory());
  const [owner, guest] = await Promise.all([KEY, OTHER].map((k) => all.get(k)));
  come(owner, 3);
  come(guest, 14, NOON + 10 * DAY);
  await all.merge(guest.id, owner.id);
  assert.deepEqual([owner.daily, owner.gems], [guest.daily, sumOf('gems', REWARDS.slice(0, 14))]);
  assert.deepEqual([owner.outfits, owner.outfit, owner.owned], [['rain', 'pool'], 'rain', ['pistol', 'ice']]);
  assert.equal(claim(owner, NOON + 23 * DAY).no, 'later');
});

test('a new guest every day cannot fill up an account', async () => {
  const all = new Profiles(inMemory());
  const owner = await all.get(KEY);
  const now = come(owner, 9);
  owner.gems = 0;
  owner.gold = 0;
  for (let i = 0; i < 3; i += 1) {
    const guest = await all.get(String(i).repeat(32));
    come(guest, 9, now);
    await all.merge(guest.id, owner.id);
  }
  assert.deepEqual([owner.gems, owner.gold <= 250, owner.daily.count], [0, true, 9]);
});

test('today counts for the calendar that goes on', () => {
  assert.deepEqual(joinDaily({ count: 10, last: 5 }, { count: 1, last: 6 }), { count: 10, last: 5 }, 'the one day of the guest is in the ten, so today is still open');
  assert.deepEqual(joinDaily({ count: 2, last: 5 }, { count: 2, last: 6 }), { count: 2, last: 6 });
  assert.deepEqual(joinDaily({ count: 2, last: 6 }, { count: 2, last: 5 }), { count: 2, last: 6 });
});

// ---------- the server ----------

test('over http: the clock of the server counts, and two phones at once get one reward', async () => {
  let now = NOON;
  const profiles = createProfiles();
  const own = await startServer({ port: 0, profiles, clock: () => now });
  const ask = async (path, body, origin = 'puddlekings://app') => { const r = await fetch(`http://127.0.0.1:${own.port}/arcade/${path}`, { method: 'POST', headers: { origin }, body: JSON.stringify(body) }); return r.ok ? r.json() : r.status; };
  try {
    const page = await ask('daily', { key: KEY });
    assert.deepEqual([page.round, page.done, page.due, page.left, page.rewards.length, page.no, 'got' in page], [1, 0, true, 12 * 60 * 60_000, 30, '', false]);
    const both = await Promise.all([1, 2].map(() => ask('daily', { key: KEY, claim: true, now: NOON + 9 * DAY, day: 30, share: true })));
    assert.deepEqual(both.map((a) => a.no).sort(), ['', 'later']);
    const good = both.find((a) => !a.no);
    assert.deepEqual([good.got, good.me.gold, good.done, good.due], [{ gold: 100, gems: 0 }, 100, 1, false]);
    assert.deepEqual([(await ask('me', { key: KEY })).gold, (await profiles.get(KEY)).daily.count], [100, 1]);
    now += DAY;
    assert.equal((await ask('daily', { key: KEY, claim: 'true' })).due, true, 'only a real wish takes it');
    assert.equal((await ask('daily', { key: KEY, claim: true })).done, 2);
    assert.equal(own.stats.waiting.filter((e) => e.kind === 'daily').length, 1, 'only written down with their word');
    assert.deepEqual([await ask('daily', { key: 'no' }), await ask('daily', { key: KEY }, 'https://example.com')], [400, 403]);
  } finally { await own.close(); }
});

test('a guest who signs in on the way: over http, with the account of another phone', async () => {
  let now = NOON;
  const signIn = { ways: { google: ['x'] }, check: async () => 'person' };
  const own = await startServer({ port: 0, signIn, clock: () => now });
  const ask = async (path, body) => (await fetch(`http://127.0.0.1:${own.port}/arcade/${path}`, { method: 'POST', headers: { origin: 'puddlekings://app' }, body: JSON.stringify(body) })).json();
  try {
    for (let i = 0; i < 3; i += 1) { await ask('daily', { key: KEY, claim: true }); now += DAY; }
    assert.equal((await ask('account', { key: KEY, provider: 'google', token: 'x' })).no, '');
    assert.equal((await ask('daily', { key: KEY })).done, 3, 'the first sign-in changes nothing');
    assert.equal((await ask('daily', { key: OTHER, claim: true })).done, 1);
    assert.equal((await ask('daily', { key: KEY, claim: true })).done, 4);
    assert.equal((await ask('account', { key: OTHER, provider: 'google', token: 'x' })).no, '');
    const page = await ask('daily', { key: OTHER, claim: true });
    assert.deepEqual([page.no, page.done, page.due], ['later', 4, false]);
    assert.equal((await ask('me', { key: OTHER })).gems, 10);
  } finally { await own.close(); }
});

test('whoever deletes their data begins again', async () => {
  const own = await startServer({ port: 0, clock: () => NOON });
  const ask = async (path, body) => (await fetch(`http://127.0.0.1:${own.port}/arcade/${path}`, { method: 'POST', headers: { origin: 'puddlekings://app' }, body: JSON.stringify(body) })).json();
  try {
    assert.equal((await ask('daily', { key: THIRD, claim: true })).done, 1);
    await ask('account', { key: THIRD, remove: true });
    assert.deepEqual((({ done, due }) => [done, due])(await ask('daily', { key: THIRD })), [0, true]);
  } finally { await own.close(); }
});

test('everyone in the room sees the outfit, and a hat stays one that every app knows', async () => {
  const profiles = createProfiles();
  Object.assign(await profiles.get(KEY), { outfits: ['frog'], outfit: 'frog', looks: ['duck'], hat: 'duck' });
  const sent = [];
  const room = new ArcadeRoom({ code: 'ABCDE', profiles, send: (ws, msg) => sent.push(msg) });
  room.join({ close() {} }, { name: 'Ann', key: KEY });
  room.join({ close() {} }, { name: 'Bob' });
  await new Promise((done) => setTimeout(done, 20));
  const { players } = sent.findLast((m) => m.t === 'arcadeLobby');
  assert.deepEqual(players.slice(0, 3).map((o) => o && [o.hat, o.outfit]), [['duck', 'frog'], ['', ''], null]);
  assert.deepEqual(Object.keys(LOOKS), ['straw', 'party', 'duck', 'crystal', 'laurel'], 'app 1.4 and older cannot paint any other hat');
});

test('the attendance is kept in the database', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const [one, two] = [createProfiles(process.env.TEST_DATABASE_URL), createProfiles(process.env.TEST_DATABASE_URL)];
  const key = crypto.randomUUID();
  const p = await one.get(key);
  for (let i = 0; i < 7; i += 1) assert.equal(one.attend(p, NOON + i * DAY).no, '');
  await one.store.retry();
  const back = await two.get(key);
  assert.deepEqual([back.daily, back.outfits, back.outfit, two.attend(back, NOON + 6 * DAY).no], [p.daily, ['rain'], 'rain', 'later']);
  await two.remove(p.id);
  await Promise.all([one.store.close(), two.store.close()]);
});
