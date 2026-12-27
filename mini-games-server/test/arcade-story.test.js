import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { DT, MAPS, SEATS, createWorld, isSiege, mates, pack, step, unpack } from '../../public/games/shared/arcade.js';
import { AMMO, GUNS, HEARTS } from '../../public/games/shared/arcade-gear.js';
import { CAST, CHAPTERS, PER_STAR, STORY, goalText, isOpen, nextOf, starsIn, starsOf, wonLevel } from '../../public/games/shared/arcade-story.js';
import { createProfiles } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';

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
    assert.ok(MAPS[l.map] && CHAPTERS.some((c) => c.id === l.chapter), l.id);
    assert.equal(l.stars.length, 2);
    for (const star of l.stars) assert.match(goalText(star), /\w/);
    assert.ok(l.scene.length);
    for (const [who, line] of [...l.scene, l.after]) assert.ok(CAST[who] && line.length < 130, `${l.id}: ${line}`);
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
  assert.equal(nextOf(STORY.at(-1).id), null);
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
  one.pay(profile, { gold: 5, xp: 7 });
  await one.store.close();
  const two = createProfiles(url);
  const { story, gold, xp } = await two.get(key);
  assert.deepEqual({ story, gold, xp }, { story: { 'dry-1': 2 }, gold: 5, xp: 7 });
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
