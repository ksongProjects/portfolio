import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProfiles } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';

/** A room with one player in it. The story needs a moment to read what they own. */
async function roomOf(options) {
  const room = new ArcadeRoom({ code: 'TEST', profiles: createProfiles(), send() {}, ...options });
  const ws = { close() {} };
  room.join(ws, { name: 'Ann', key: 'k'.repeat(32), v: 2 });
  await new Promise((done) => setTimeout(done, 30));
  const run = (n, now = Date.now()) => { for (let i = 0; i < n; i += 1) assert.equal(room.tick(now), true); return room.world.tick; };
  return { room, ws, run };
}

test('alone, the match stands still while a page is open', async () => {
  const { room, ws, run } = await roomOf({ tale: 'a1' });
  const before = run(30);
  room.onMessage(ws, { t: 'act', n: 1, d: 2, b: 0 });
  room.onMessage(ws, { t: 'pause', on: true });
  assert.equal(run(200), before);
  assert.deepEqual([room.seats[0].queue.length, room.peopleOut], [0, 0]);
  room.onMessage(ws, { t: 'pause', on: false });
  assert.equal(run(30), before + 30);
});

test('a pause ends by itself after a long time, and when the player comes back on a new connection', async () => {
  const { room, ws, run } = await roomOf({ tale: 'a1' });
  const before = run(5);
  room.onMessage(ws, { t: 'pause', on: true });
  assert.equal(run(1, Date.now() + 29 * 60_000), before);
  assert.equal(run(1, Date.now() + 31 * 60_000), before + 1);
  room.onMessage(ws, { t: 'pause', on: true });
  const { token } = room.seats[0];
  room.leave(ws);
  assert.equal(room.join({ close() {} }, { token, key: 'k'.repeat(32), v: 2 }), true);
  assert.equal(run(1), before + 2);
});

test('nobody can stop a match with others', async () => {
  const { room, ws, run } = await roomOf({});
  room.join({ close() {} }, { name: 'Bob' });
  room.onMessage(ws, { t: 'start' });
  assert.ok(room.world);
  const before = run(5);
  room.onMessage(ws, { t: 'pause', on: true });
  assert.equal(run(20), before + 20);
});
