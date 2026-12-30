// What came after version 1.6.0: Quick Shoes, Splitter, Whirl, Rain Dance, the Hose Whip and Old Faithful, and what older apps get to see of them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ArcadeRoom } from '../arcade-room.js';
import { KNOWS_LATE, forOld, oldBoard, oldState } from '../old-apps.js';
import { GUNS, LATE, statsOf } from '../rules/arcade-gear.js';
import { AMMO_IDS, DROPS, GUN_IDS, afterOf, createWorld, landings, lay, pack, packBoard, speedOf, splashOf, step, unpack } from '../rules/arcade.js';
import { STOPS } from '../rules/arcade-tale.js';
import { createTale } from '../rules/arcade-tale-run.js';
import { createWaves, dealCards, enter } from '../rules/arcade-wave-run.js';
import { seeded } from './seeded.js';

/** An empty field with everyone in the middle row, `places` apart. */
function field(kits, xs, more = {}) {
  const w = createWorld({ map: 'town', kits, random: seeded(3), ...more });
  w.grid = w.grid.map(() => '.');
  w.boxes = [];
  w.tick = 0;
  xs.forEach((x, i) => Object.assign(w.players[i], { x, y: 5, load: 0 }));
  return w;
}
const kit = (gun = 'pistol', ...ammo) => ({ gun, ammo });
const idle = (w) => w.players.map(() => null);
const run = (w, n, inputs = idle(w)) => { for (let i = 0; i < n; i += 1) step(w, i ? idle(w) : inputs); };
const fire = (x, y) => ({ dir: 0, also: 0, aim: { x, y }, fire: 1 });
const cell = (w, x, y) => y * w.wide + x;

test('the numbers on the wire stay what older apps know', () => {
  assert.deepEqual(GUN_IDS.slice(0, 6), ['pistol', 'blaster', 'bazooka', 'rapid', 'bowler', 'mortar']);
  assert.deepEqual(AMMO_IDS.slice(0, 13), ['quick', 'long', 'lucky', 'ice', 'bounce', 'crush', 'wide', 'heart', 'boots', 'twin', 'homing', 'power', 'wake']);
  assert.deepEqual([...GUN_IDS.slice(6), ...AMMO_IDS.slice(13)], [...LATE.guns, ...LATE.ammo]);
});

test('Quick Shoes make you faster for 8 seconds, and the phone knows it', () => {
  const w = field([kit(), kit()], [3, 10]);
  const [p] = w.players;
  const before = speedOf(p, w);
  lay(w, cell(w, 3, 5), 's');
  run(w, 1);
  assert.ok(Math.abs(speedOf(p, w) / before - 1.4) < 1e-9);
  assert.equal(w.grid[cell(w, 3, 5)], '.');
  const seen = unpack(JSON.parse(JSON.stringify(pack(w)))).players[0];
  assert.equal(seen.swift, p.swift);
  assert.equal(speedOf(seen, w), speedOf(p, w));
  for (let i = 0; i < 60 * 8 + 1; i += 1) step(w, [{ dir: 0, also: 0 }, null]);
  assert.equal(speedOf(p, w), before);
});

test('a Splitter sends two small ones to the sides', () => {
  const w = field([kit('pistol', 'cluster'), kit()], [3, 10]);
  run(w, 1, [fire(6, 5), null]);
  while (!w.shots[0].hop) step(w, idle(w));
  assert.deepEqual(w.shots.map((s) => [s.x, s.y, s.splash, s.damage]).sort((a, b) => a[1] - b[1]), [[6, 3, 0, 1], [6, 7, 0, 1]]);
  run(w, 60);
  assert.equal(w.shots.length, 0, 'and that is the end of it');
});

test('Splitter and Bouncer work together', () => {
  const w = field([kit('pistol', 'cluster', 'bounce'), kit()], [3, 10]);
  assert.equal(afterOf(w, { ...statsOf(w.players[0]), fx: 3, fy: 5, x: 6, y: 5 }).length, 3);
});

test('a Whirl pulls rivals into the water, but not its owner', () => {
  const w = field([kit('pistol', 'whirl'), kit()], [3, 8.4]);
  w.players[1].y = 5;
  run(w, 1, [fire(7, 5), null]);
  const [me, foe] = w.players;
  run(w, 40);
  assert.ok(foe.x < 8.4, 'pulled');
  assert.equal(foe.hearts, foe.most - 1);
  assert.equal(me.x, 3);
});

test('a Hose Whip wets all in front, nobody behind and never its owner', () => {
  const w = field([kit('whip'), kit(), kit(), kit()], [6, 8, 7, 4]);
  w.players[2].y = 6;
  run(w, 1, [fire(9, 5), null, null, null]);
  run(w, 20);
  assert.deepEqual(w.players.map((p) => p.most - p.hearts), [0, 2, 2, 0]);
});

test('a box hides what is behind it from the whip', () => {
  const w = field([kit('whip'), kit()], [6, 9]);
  w.grid[cell(w, 7, 5)] = 'x';
  const [l] = landings(w, w.players[0], { x: 9, y: 5 });
  const wet = splashOf(w, { ...statsOf(w.players[0]), fx: 6, fy: 5, ...l });
  assert.ok(wet.some((c) => c.x === 7 && c.y === 5), 'the box gets wet');
  assert.ok(!wet.some((c) => c.x === 8 && c.y === 5));
});

test('the phone sees the same lash as the server', () => {
  const w = field([kit('whip'), kit()], [6.31234567, 9]);
  run(w, 1, [fire(9, 6.2), null]);
  const seen = unpack(JSON.parse(JSON.stringify(pack(w))));
  assert.equal(seen.shots[0].fan, true);
  assert.deepEqual(splashOf(w, seen.shots[0]), splashOf(w, w.shots[0]));
});

test('Old Faithful gets bigger while it fills', () => {
  const w = field([kit('faithful'), kit()], [3, 10]);
  const [p] = w.players;
  const now = () => { const { splash, round, damage, full } = statsOf(p); return { splash, round, damage, full }; };
  assert.deepEqual(now(), { splash: 1, round: false, damage: 1, full: 0 });
  run(w, 70);
  assert.equal(now().damage, 2);
  run(w, 70);
  assert.deepEqual(now(), { splash: 2, round: true, damage: GUNS.faithful.damage, full: 1 });
  assert.equal(unpack(JSON.parse(JSON.stringify(pack(w)))).players[0].charge, p.charge);
  run(w, 1, [fire(7, 5), null]);
  assert.equal(w.shots[0].damage, GUNS.faithful.damage);
  assert.equal(now().full, 0, 'and starts again');
  assert.equal(statsOf({ gun: 'faithful', ammo: [] }).damage, GUNS.faithful.damage, 'the shop shows a full one');
});

test('a Rain Dance rains on all of them every 10 seconds', () => {
  const w = createWaves('storm', seeded(4));
  w.tick = 0;
  w.players[0].ammo.push('downpour');
  Object.assign(w.wave, { phase: 'fight', list: [] });
  for (let i = 0; i < 3; i += 1) enter(w, 'drip');
  for (const p of w.players.slice(3)) p.safe = 0;
  let drops = 0;
  const ids = new Set();
  for (let i = 0; i < 60 * 11; i += 1) { step(w, []); for (const s of w.shots) if (!ids.has(s.id)) { ids.add(s.id); drops += 1; } }
  assert.equal(drops, 3);
});

test('what older apps do not know is neither dealt nor found', () => {
  const fresh = new Set();
  const old = new Set();
  for (let n = 0; n < 300; n += 1) {
    for (const [late, set] of [[true, fresh], [false, old]]) {
      const w = createWaves('storm', seeded(n), late);
      for (const id of dealCards(w, 9)) set.add(id);
      assert.equal(w.drops.includes('s'), late);
    }
  }
  const all = [...LATE.guns, ...LATE.ammo];
  assert.ok(all.every((id) => fresh.has(id)));
  assert.ok(!all.some((id) => old.has(id)));
  assert.equal(createTale(STOPS[0].id, { late: false }).drops, 'hpol');
  assert.ok(DROPS.s.late);
});

test('older apps get something alike', () => {
  const w = field([kit('whip', 'cluster', 'quick'), kit('faithful', 'whirl')], [6, 9]);
  lay(w, 40, 's');
  const seen = unpack(oldState(JSON.parse(JSON.stringify(pack(w)))));
  assert.deepEqual(seen.players.map((p) => [p.gun, p.ammo]), [['pistol', ['quick']], ['mortar', []]]);
  assert.ok(!oldBoard(packBoard(w)).grid.includes('s'));
  assert.deepEqual(forOld({ name: 'whip', owned: ['pistol', 'whip', 'whirl'], gun: 'whip', found: { '1-2': 'downpour', '1-3': 'quick' }, list: [{ gun: 'faithful' }], none: null }),
    { name: 'whip', owned: ['pistol'], gun: 'pistol', found: { '1-3': 'quick' }, list: [{ gun: 'mortar' }], none: null });
});

test('a room looks at what the apps in it know', () => {
  const socket = () => ({ readyState: 1, close() {} });
  const drops = (...versions) => {
    const room = new ArcadeRoom({ code: 'ABCD', send() {} });
    for (const v of versions) room.join(socket(), { v });
    room.start();
    return { drops: room.world.drops, guns: room.world.players.filter((p, i) => p && !room.seats[i].ws).map((p) => p.gun) };
  };
  assert.ok(drops(KNOWS_LATE, KNOWS_LATE).drops.includes('s'));
  for (let i = 0; i < 40; i += 1) {
    const mixed = drops(KNOWS_LATE, 3);
    assert.ok(!mixed.drops.includes('s'));
    assert.ok(!mixed.guns.some((gun) => LATE.guns.includes(gun)));
  }
});
