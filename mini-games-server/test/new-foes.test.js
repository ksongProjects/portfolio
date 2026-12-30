// The six foes of version 1.8: what each of them does, and what older apps meet instead.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEW_FOES, KINDS, kindOf } from '../rules/arcade-waves.js';
import { NEW_GIANTS } from '../rules/arcade-giants.js';
import { hurt, isFloor, at } from '../rules/arcade.js';
import { bombAt } from '../rules/arcade-wave-run.js';
import { createTale, stepTale } from '../rules/arcade-tale-run.js';
import { ArcadeRoom } from '../arcade-room.js';
import { createProfiles } from '../arcade-profiles.js';
import { STOPS } from '../rules/arcade-tale.js';
import { seeded } from './seeded.js';

const STILL = { dir: 0, also: 0, aim: null, fire: 0 };
/** An empty town with one wave of these. */
function meet(waves, { foes = true, seed = 5 } = {}) {
  const w = createTale({ id: 'x', no: 1, chapter: 1, map: 'town', goal: { kind: 'waves' }, waves, stars: [], pals: [], events: [], stages: [], picks: false, crowd: 6, hard: 0 }, { foes, duels: true, grand: true }, seeded(seed));
  w.grid = w.grid.map((c) => (c === '#' ? '#' : '.'));
  w.boxes = [];
  w.players[0].hearts = w.players[0].most = 99;
  return w;
}
const gang = (w) => w.players.slice(3).filter((p) => p?.alive);
const run = (w, seconds, each) => { for (let i = 0; i < seconds * 60; i += 1) { stepTale(w, STILL); each?.(w); } };
const soak = (w, p, damage = 1) => { p.safe = 0; hurt(w, p.seat, { owner: 0, damage, cold: false, safe: 0 }); };
const until = (w, done, most = 30) => { for (let i = 0; i < most * 60 && !done(); i += 1) stepTale(w, STILL); assert.ok(done(), 'it never happened'); };

test('an app that does not know them meets others in their place', () => {
  for (const [id, old] of Object.entries(NEW_FOES)) {
    const w = meet([`${id}*2`], { foes: false });
    until(w, () => gang(w).length > 0);
    assert.equal(kindOf(gang(w)[0]), old);
  }
  assert.deepEqual(Object.keys(KINDS).slice(-10), [...Object.keys(NEW_FOES), ...NEW_GIANTS, 'pip', 'plug']); // at the end, because apps know them by number
});

test('the sponge soaks up the first hit and grows', () => {
  const w = meet(['sponge']);
  until(w, () => gang(w)[0] && !gang(w)[0].safe);
  const [p] = gang(w);
  const pace = p.pace;
  soak(w, p, 3);
  assert.ok(p.alive);
  run(w, 0.1);
  assert.deepEqual([p.hearts, p.cover], [3, 4]);
  assert.ok(p.pace < pace);
  soak(w, p); soak(w, p); soak(w, p);
  assert.ok(!p.alive);
});

test('the kite flies over walls, lands on the floor, and shoots only there', () => {
  const w = meet(['kite'], { seed: 8 });
  let over = 0;
  const seen = new Set();
  run(w, 40, () => {
    const [p] = gang(w);
    if (!p) return;
    if (!isFloor(at(w, Math.round(p.x), Math.round(p.y)))) over += 1;
    for (const s of w.shots) if (s.owner === p.seat && !seen.has(s.id)) { seen.add(s.id); assert.ok(isFloor(at(w, Math.round(s.fx), Math.round(s.fy)))); }
  });
  assert.ok(over > 0 && seen.size > 2, `${over} ${seen.size}`);
});

test('the mole cannot be hurt in the ground, and comes up on a free cell', () => {
  const w = meet(['mole']);
  until(w, () => gang(w)[0]);
  const [p] = gang(w);
  until(w, () => p.cover === 0);
  assert.ok(isFloor(at(w, Math.round(p.x), Math.round(p.y))));
  assert.ok(!p.flies);
  until(w, () => p.cover === 2);
  until(w, () => p.cover === 0);
});

test('the bucketeer gives the others a bubble', () => {
  const w = meet(['drip*2 bucketeer']);
  until(w, () => gang(w).some((p) => kindOf(p) === 'drip' && p.bubble), 60);
});

test('the siren draws you near while it sings', () => {
  const w = meet(['siren']);
  until(w, () => gang(w)[0]);
  const [p] = gang(w);
  const me = w.players[0];
  let nearer = 0;
  until(w, () => { const d = Math.hypot(p.x - me.x, p.y - me.y); if (p.cover === 4 && d < 6 && d > 1) nearer += 1; return nearer > 30; }, 60);
  const before = Math.hypot(p.x - me.x, p.y - me.y);
  assert.ok(before < 6);
});

test('a twin stands up again until both are down', () => {
  const w = meet(['twins*2']);
  until(w, () => gang(w).length === 2 && gang(w).every((p) => !p.safe));
  const wet = (p) => bombAt(w, 0, Math.round(p.x), Math.round(p.y), 1 / 60, 0, 9);
  wet(gang(w)[0]);
  until(w, () => gang(w).length === 1, 1);
  until(w, () => gang(w).length === 2, 8);
  until(w, () => gang(w).every((p) => !p.safe));
  assert.equal(w.wave.kos, 1);
  gang(w).forEach(wet);
  run(w, 6);
  assert.equal(gang(w).length, 0);
  assert.equal(w.wave.kos, 2); // the one who stood up again does not count twice
  assert.ok(w.wave.tale.won);
});

test('a room asks the app which foes it knows', async () => {
  for (const [v, there] of [[4, false], [5, true]]) {
    const profiles = createProfiles();
    const key = `a-key-for-the-foes-${v}`;
    const profile = await profiles.get(key);
    for (const stop of STOPS) { if (stop.id === 'd4') break; profile.story[stop.id] = 1; }
    const room = new ArcadeRoom({ code: 'FOES', profiles, send() {}, tale: 'd4' });
    room.join({}, { name: 'Pebble', key, v });
    await new Promise((done) => { setTimeout(done, 20); });
    assert.ok(room.world, `the stop is open for an app that says ${v}`);
    assert.equal(room.world.wave.stop.waves.join(' ').includes('kite'), there);
  }
});
