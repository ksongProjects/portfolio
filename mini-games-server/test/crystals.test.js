import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STARTER, levelOf, newProfile, xpFor } from '../rules/arcade-gear.js';
import { DUELS, LOOKS, PACKS, buyLook, buyWithGems, gemsOf, gemsToLevel, hasLook, levelUp, wear, whyNotGems, whyNotLook } from '../rules/arcade-looks.js';
import { stopOf } from '../rules/arcade-tale.js';
import { Profiles, createProfiles, showProfile } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { GIFTS, newsFor } from '../news.js';
import { startServer } from '../server.js';

const [KEY, OTHER, THIRD] = ['k', 'o', 't'].map((c) => c.repeat(32));
const [ALPHA, CRYSTALS] = GIFTS;
const inMemory = () => { const rows = new Map(); return { rows, load: async (id) => rows.get(id) ?? null, save: (row) => rows.set(row.id, row), waits: () => false, retry() {}, remove: async (id) => rows.delete(id) }; };

test('crystals buy gear instead of gold, but not before its level', () => {
  const p = { ...newProfile(), gems: 100, gold: 7 };
  assert.deepEqual([gemsOf('quick'), gemsOf('bazooka')], [12, 90]);
  assert.deepEqual([buyWithGems(p, 'quick'), buyWithGems(p, 'nothing'), buyWithGems(p, 'constructor')], ['level', 'unknown', 'unknown']);
  p.xp = xpFor(5);
  assert.deepEqual([buyWithGems(p, 'bazooka'), p.gems, p.gold, p.gun], ['', 10, 7, 'bazooka']);
  assert.deepEqual([buyWithGems(p, 'bazooka'), whyNotGems(p, 'quick'), p.gems, p.gold], ['owned', 'gems', 10, 7]);
  p.gems = 12;
  assert.deepEqual([buyWithGems(p, 'quick'), p.gems, p.ammo], ['', 0, ['quick']]);
});

test('crystals buy the rest of the way to the next level, and a second tap buys nothing', () => {
  const p = { ...newProfile(), gems: 60 };
  assert.deepEqual([gemsToLevel(p), levelUp(p, 2), levelOf(p.xp), p.gems], [20, '', 2, 40]);
  assert.deepEqual([levelUp(p, 2), levelUp(p, 4), levelUp(p, '3'), p.gems], ['unknown', 'unknown', 'unknown', 40]);
  p.xp += 101; // half of the way is done, and a little
  assert.equal(gemsToLevel(p), 20);
  assert.deepEqual([levelUp(p, 3), p.xp, p.gems], ['', xpFor(3), 20]);
  assert.deepEqual([levelUp(p, 4), p.xp, p.gems], ['gems', xpFor(3), 20]);
});

test('hats: for gold, for crystals, or for a win against a boss', () => {
  const p = { ...newProfile(), gold: 1500, gems: 130 };
  assert.deepEqual([buyLook(p, 'straw'), p.gold, p.gems, p.hat], ['', 0, 130, 'straw']);
  assert.deepEqual([buyLook(p, 'party'), p.gems, p.hat, p.looks], ['', 10, 'party', ['straw', 'party']]);
  assert.deepEqual([buyLook(p, 'party'), buyLook(p, 'duck'), buyLook(p, 'laurel'), buyLook(p, 'toString'), p.gems], ['owned', 'gems', 'win', 'unknown', 10]);
  assert.deepEqual([wear(p, 'duck'), wear(p, 'laurel'), wear(p, 'crown'), wear(p, 'straw'), p.hat], [false, false, false, true, 'straw']);
  p.story = { a10: 1 };
  assert.deepEqual([hasLook(p, 'laurel'), whyNotLook(p, 'laurel'), wear(p, 'laurel'), wear(p, ''), p.hat], [true, 'owned', true, true, '']);
  for (const id of DUELS) assert.match(stopOf(id).waves.join(' '), /boss|mirage|king|thirst/, id);
  for (const { gold, gems, win } of Object.values(LOOKS)) assert.equal([gold, gems, win].filter(Boolean).length, 1);
  assert.ok(PACKS.every((pack, i) => pack.more < pack.gems && (!i || pack.gems > PACKS[i - 1].gems)));
});

test('gifts come once, also after a restart, and the one of the test day only on that day', async () => {
  const store = inMemory();
  const all = new Profiles(store);
  const p = await all.get(KEY);
  all.give(p, [ALPHA], ALPHA.until);
  assert.deepEqual([p.gold, store.rows.size], [0, 0], 'too late');
  all.give(p, GIFTS, ALPHA.until - 1);
  all.give(p, GIFTS, ALPHA.until - 1);
  assert.deepEqual([p.gold, p.gems, p.xp], [10_000, 500, 0]);
  const again = new Profiles(store);
  const back = await again.get(KEY);
  again.give(back, GIFTS, ALPHA.until - 1);
  assert.deepEqual([back.gold, back.gems, 'gifts' in showProfile(back)], [10_000, 500, false]);
  const late = await again.get(OTHER);
  again.give(late, GIFTS, ALPHA.until + 1e12);
  assert.deepEqual([late.gold, late.gems], [0, 500], 'crystals are for everyone, whenever they come');
});

test('signing in keeps every crystal that was paid for, and counts a gift once', async () => {
  const all = new Profiles(inMemory());
  const [owner, guest, third] = await Promise.all([KEY, OTHER, THIRD].map((k) => all.get(k)));
  for (const p of [owner, guest]) all.give(p, GIFTS, ALPHA.until - 1);
  Object.assign(owner, { gold: 300, gems: 40, looks: ['party'], hat: 'party' });
  Object.assign(guest, { gems: 500 + 450, looks: ['duck'], hat: 'duck' });
  await all.merge(guest.id, owner.id);
  assert.deepEqual([owner.gold, owner.gems, owner.looks, owner.hat], [300, 490, ['party', 'duck'], 'party']);
  await all.merge(guest.id, owner.id);
  assert.deepEqual([owner.gems, guest.gems], [490, 0], 'the same sign-in tried again adds nothing');
  await all.merge(owner.id, third.id); // this one had no gift yet, so it comes along and stays the only one
  all.give(third, GIFTS, ALPHA.until - 1);
  assert.deepEqual([third.gems, third.gold], [490, 300]);
});

test('hats that do not exist or are not theirs are left out', async () => {
  const load = (row) => new Profiles({ load: async () => row, save() {} }).get(KEY);
  assert.deepEqual((({ looks, hat }) => [looks, hat])(await load({ looks: ['duck', 'duck', 'gone'], hat: 'gone' })), [['duck'], '']);
  assert.equal((await load({ hat: 'party' })).hat, '');
  assert.equal((await load({ hat: 'laurel', story: { b10: 2 } })).hat, 'laurel');
});

test('the news over http, in the language of the app', async () => {
  const now = ALPHA.until - 1000;
  const own = await startServer({ port: 0, gifts: GIFTS, clock: () => now });
  const ask = async (path, body) => { const r = await fetch(`http://127.0.0.1:${own.port}/arcade/${path}`, { method: 'POST', headers: { origin: 'puddlekings://app' }, body: JSON.stringify(body) }); return r.ok ? r.json() : r.status; };
  try {
    const { news } = await ask('news', { key: KEY, language: 'fr' });
    assert.deepEqual(news.map((n) => n.id), ['crystals-500', 'alpha-2026-12-29', 'week-1']);
    assert.deepEqual([news[0].gems, news[1].gold, news[0].title], [500, 10_000, 'Les cristaux arrivent !']);
    assert.ok(news[2].ago > 0 && news[2].ago < 7 * 86_400_000);
    assert.equal((await ask('news', { key: KEY, language: 'constructor' })).news[2].title, 'New weekly challenge');
    assert.equal(await ask('news', { key: 'no' }), 400);
    const me = await ask('me', { key: KEY });
    assert.deepEqual([me.gold, me.gems, me.looks, me.hat], [10_000, 500, [], '']);
    const bought = await ask('me', { key: KEY, look: 'duck' });
    assert.deepEqual([bought.no, bought.gems, bought.hat], ['', 250, 'duck']);
    const up = await ask('me', { key: KEY, level: 2 });
    assert.deepEqual([up.no, up.gems, levelOf(up.xp)], ['', 230, 2]);
    assert.deepEqual([(await ask('me', { key: KEY, buy: 'quick', gems: true })).gems, (await ask('me', { key: KEY, wear: '' })).hat], [218, '']);
  } finally { await own.close(); }
});

test('every news has a title and a text in every language', () => {
  const profile = { gifts: GIFTS.map((g) => g.id) };
  const all = ['en', 'fr', 'es', 'zh', 'ko', 'ja'].map((language) => newsFor(profile, language, ALPHA.until, '1.5.0'));
  for (const list of all) for (const n of list) assert.ok(n.title && n.text && n.icon && n.go);
  assert.equal(new Set(all.map((list) => JSON.stringify(list))).size, all.length);
});

test('only an app that has something new hears about it', () => {
  const ids = (version) => newsFor({ gifts: [] }, 'en', ALPHA.until, version).map((n) => n.id).filter((id) => !id.startsWith('week'));
  assert.deepEqual([undefined, '', 'x', '1.3.0', '1.4.9', '1.5.0', '1.6.1', '1.7.0', '1.8.0', '1.9.0', '1.10.0', '1.12.0', '2.0.0'].map((v) => ids(v).length), [0, 0, 0, 0, 0, 2, 2, 3, 4, 5, 6, 6, 6]);
});

test('everyone in the room sees the hat', async () => {
  const profiles = createProfiles();
  const p = await profiles.get(KEY);
  Object.assign(p, { looks: ['duck'], hat: 'duck' });
  const sent = [];
  const room = new ArcadeRoom({ code: 'ABCDE', profiles, send: (ws, msg) => sent.push(msg) });
  room.join({ close() {} }, { name: 'Ann', key: KEY });
  room.join({ close() {} }, { name: 'Bob' });
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual(sent.findLast((m) => m.t === 'arcadeLobby').players.slice(0, 3).map((o) => o && o.hat), ['duck', '', null]);
});

test('crystals and hats are kept in the database', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const [one, two] = [createProfiles(process.env.TEST_DATABASE_URL), createProfiles(process.env.TEST_DATABASE_URL)];
  const key = crypto.randomUUID();
  const p = await one.get(key);
  one.give(p, GIFTS, 0);
  assert.equal(one.change(p, { look: 'duck' }), '');
  await one.store.retry();
  const { gems, looks, hat, gifts, gun } = await two.get(key);
  assert.deepEqual([gems, looks, hat, gifts, gun], [250, ['duck'], 'duck', GIFTS.map((g) => g.id), STARTER]);
  await two.remove(p.id);
  await Promise.all([one.store.close(), two.store.close()]);
});
