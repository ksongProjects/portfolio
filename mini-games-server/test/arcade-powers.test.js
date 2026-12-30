import assert from 'node:assert/strict';
import test from 'node:test';
import { DASH, DT, burst, canDash, cellOf, createWorld, hurt, landings, move, pack, speedOf, step, unpack } from '../rules/arcade.js';
import { CLASSES, DEEP, HALF, OPEN_TRAITS, SECOND, TOP_LEVEL, TRAITS, classOf, kitOf, learn, levelOf, newProfile, pointsLeft, spentIn, statsOf, whyNotLearn, xpFor } from '../rules/arcade-gear.js';
import { gemsToLevel, levelUp } from '../rules/arcade-looks.js';
import { createTale } from '../rules/arcade-tale-run.js';
import { playStop } from './hero.js';

const ticks = (s) => Math.round(s / DT);
const placesOf = (cls) => Object.keys(TRAITS).filter((id) => TRAITS[id].cls === cls);

// ---------- levels and the tree ----------

test('levels go up to 60, and each gives a point', () => {
  assert.deepEqual([1, 2, 10, 11, 30, 60].map(xpFor), [0, 100, 4500, 5500, 24500, 54500]);
  for (let level = 1; level < TOP_LEVEL; level += 1) assert.deepEqual([levelOf(xpFor(level)), levelOf(xpFor(level + 1) - 1)], [level, level]);
  assert.deepEqual([levelOf(1e9), pointsLeft({ xp: 0 }), pointsLeft({ xp: 1e9 })], [60, 1, 60]);
  for (let xp = 0; xp < 1e5; xp += 50) assert.ok(levelOf(xp) >= Math.min(30, Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2)), `nobody is lower than before, with ${xp}`);
  const top = { ...newProfile(), xp: xpFor(TOP_LEVEL), gems: 1e6 };
  assert.deepEqual([gemsToLevel(top), levelUp(top, TOP_LEVEL + 1), top.gems], [0, 'unknown', 1e6]);
});

test('each class has 14 places that can all be reached, and the second mastery only late', () => {
  assert.equal(Object.keys(TRAITS).length, 68);
  for (const cls of Object.keys(CLASSES)) {
    assert.equal(placesOf(cls).length, 14, cls);
    const p = { ...newProfile(), xp: xpFor(30) };
    for (let more = true; more;) { more = false; for (const id of placesOf(cls)) if (!whyNotLearn(p, id)) { learn(p, id); more = true; } }
    assert.deepEqual([p.traits.length, spentIn(p.traits, cls), pointsLeft(p), classOf(p.traits)], [13, 19, 11, cls]);
    const other = placesOf(cls).find((id) => whyNotLearn(p, id) === 'one');
    p.xp = xpFor(SECOND) - 1;
    assert.equal(whyNotLearn(p, other), 'one');
    p.xp = xpFor(SECOND);
    assert.deepEqual([learn(p, other), p.traits.length], ['', 14]);
  }
  assert.equal(new Set(Object.values(TRAITS).filter((t) => t.big).map((t) => t.name)).size, 24, 'every special place is another one');
});

test('the first class is yours, and only the first half of the others is open', () => {
  const p = { ...newProfile(), xp: xpFor(30) };
  assert.deepEqual([whyNotLearn(p, 'tide1'), whyNotLearn(p, 'undertow')], ['before', 'class']);
  for (const id of ['feet', 'storm0', 'tide0', 'tide1', 'belly', 'tide5', 'tide6']) assert.equal(learn(p, id), '', id);
  assert.equal(classOf(p.traits), 'storm', 'open traits do not choose a class');
  assert.equal(whyNotLearn(p, 'undertow'), 'class');
  assert.ok(placesOf('tide').every((id) => TRAITS[id].col <= HALF || whyNotLearn(p, id) === 'class'));
  const one = { ...newProfile(), xp: xpFor(30) };
  for (const id of ['sharp0', 'sharp1', 'steady', 'sharp5', 'marked', 'sharp10']) learn(one, id);
  assert.ok(spentIn(one.traits, 'sharp') < DEEP);
  assert.equal(whyNotLearn(one, 'drop'), 'deep');
});

test('nothing of it counts against others', () => assert.equal(kitOf({ gun: 'pistol', ammo: [], traits: ['tide0', 'belly'] }).traits, undefined));

// ---------- what the places do ----------

/** The hero with these traits at one place, and somebody of the gang at another. */
function scene(traits, { apart = 2, hearts = 9, foes = 1 } = {}) {
  const seats = Array.from({ length: 3 + foes }, (_, i) => (i === 0 ? { gun: 'pistol', ammo: [], traits } : i < 3 ? null : { gun: 'pistol', ammo: [], hearts }));
  const w = createWorld({ map: 'town', kits: seats, random: () => 0.5 });
  w.grid.fill('.');
  Object.assign(w, { tick: 0, boxes: [], wave: { bullets: [] } });
  const [me] = w.players;
  Object.assign(me, { x: 5, y: 5 });
  const gang = w.players.slice(3);
  gang.forEach((f, i) => Object.assign(f, { kind: 1, pace: 0.7, x: 5 + apart, y: 5 + i }));
  const go = (n, input = { dir: 0 }) => { for (let i = 0; i < n; i += 1) step(w, w.players.map((_, seat) => (seat ? null : input))); };
  return { w, me, foe: gang[0], gang, go };
}
const hit = (s, more = {}) => hurt(s.w, s.foe.seat, { owner: 0, damage: 1, ...more });

test('small places add up', () => {
  const all = Object.keys(TRAITS).filter((id) => TRAITS[id].small);
  const [a, b] = [statsOf({ gun: 'pistol', ammo: [] }), statsOf({ gun: 'pistol', ammo: [], traits: all })];
  assert.equal(b.range, a.range + 2);
  assert.ok(b.reload < a.reload && b.flight[0] < a.flight[0] && b.rest < a.rest);
  const { me } = scene(['tide0', 'trick11']);
  assert.equal(me.hearts, 6);
  const [plain, quick] = [scene([]).me, scene(['trick0']).me];
  assert.ok(Math.abs(speedOf(quick) / speedOf(plain) - 1.08) < 1e-9);
});

test('Tidebreaker: belly flop, thick skin, undertow, second bubble, living fountain, unmoved', () => {
  let s = scene(['belly']);
  s.go(1, { dir: 2, dash: 1 });
  s.go(DASH.time + 8);
  assert.equal(s.foe.hearts, 8, 'the dash ends in a splash');
  assert.equal(s.me.lost, 0);

  s = scene(['skin']);
  for (let i = 0; i < 4; i += 1) hurt(s.w, 0, { owner: 3, damage: 1 });
  assert.equal(s.me.lost, 3);

  s = scene(['undertow'], { apart: 4 });
  burst(s.w, { owner: 0, x: 7, y: 5, splash: 1, damage: 1, fx: 5, fy: 5, hops: 0 });
  assert.ok(s.foe.x < 8.2, `${s.foe.x}`);
  s = scene(['undertow'], { apart: 4 });
  Object.assign(s.foe, { huge: true });
  burst(s.w, { owner: 0, x: 7, y: 5, splash: 1, damage: 1, fx: 5, fy: 5, hops: 0 });
  assert.equal(s.foe.x, 9, 'nobody pulls a giant');

  s = scene(['second']);
  s.go(ticks(19.9));
  assert.equal(s.me.bubble, 0);
  s.go(ticks(0.3));
  assert.equal(s.me.bubble, 1);

  s = scene(['fountain']);
  s.go(60);
  assert.equal(s.foe.hearts, 9);
  s.me.hearts = 1;
  s.go(20);
  assert.deepEqual([s.foe.hearts, s.me.hearts], [8, 1]);

  s = scene(['unmoved']);
  hurt(s.w, 0, { owner: 3, damage: 1, cold: true });
  assert.deepEqual([s.me.hearts, s.me.cold], [5, 0]);
  s.w.wave.gust = 2;
  const { x } = s.me;
  s.go(30);
  assert.equal(s.me.x, x);
});

test('Sharpshooter: steady hand, ricochet, marked, quick draw, one drop, double barrel', () => {
  const shot = (s, target = -1) => { s.go(1, { dir: 0, aim: { x: s.foe.x, y: s.foe.y }, fire: 1, target }); return s.w.shots.at(-1); };
  let s = scene(['steady']);
  assert.equal(shot(s).damage, 1);
  s.go(ticks(2));
  assert.equal(shot(s).damage, 2);

  s = scene(['ricochet'], { foes: 2 });
  hit(s);
  assert.deepEqual(s.gang.map((f) => f.hearts), [8, 8]);
  assert.equal(s.w.sparks.length, 1);
  s.foe.safe = s.gang[1].safe = 0;
  hit(s);
  assert.equal(s.gang[1].hearts, 8, 'not again within a second');

  s = scene(['marked'], { apart: 6 });
  s.me.mind.picked = 3;
  hit(s);
  assert.equal(s.foe.hearts, 7);
  s.foe.x = 7;
  hit(s);
  assert.equal(s.foe.hearts, 6, 'near it is one');

  s = scene(['draw'], { hearts: 1 });
  Object.assign(s.me, { rounds: 0, fill: 80, load: 80 });
  hit(s);
  assert.deepEqual([s.me.rounds, s.me.fill, s.me.load], [2, 0, 0]);

  s = scene(['drop']);
  const hearts = [];
  for (let i = 0; i < 4; i += 1) { Object.assign(s.me, { load: 0, fill: 0, rounds: 2 }); hearts.push(shot(s).damage); }
  assert.deepEqual(hearts, [1, 1, 1, 3]);

  s = scene(['double']);
  const two = landings(s.w, s.me, { x: 8, y: 5 });
  assert.deepEqual(two.map(({ x, y }) => [x, y]), [[8, 5], [8, 6]]);
});

test('Stormcaller: every third shot, chain lightning, black ice, static, hail, the cloud, absolute zero', () => {
  let s = scene(['storm0']);
  const cold = [];
  for (let i = 0; i < 3; i += 1) { Object.assign(s.me, { load: 0, fill: 0, rounds: 2 }); s.go(1, { dir: 0, aim: { x: 7, y: 5 }, fire: 1 }); cold.push(!!s.w.shots.at(-1).cold); }
  assert.deepEqual(cold, [false, false, true]);

  s = scene(['chain'], { foes: 3 });
  hit(s);
  assert.deepEqual(s.gang.map((f) => f.hearts), [8, 8, 8]);

  s = scene(['black']);
  burst(s.w, { owner: 0, x: 7, y: 5, splash: 1, damage: 1, fx: 5, fy: 5, hops: 0, cold: true });
  assert.equal(s.w.patches.length, 5);
  s.foe.cold = 0;
  s.foe.safe = 99;
  s.go(2);
  assert.ok(s.foe.cold > 0 && !s.me.cold);
  s.go(ticks(3));
  assert.equal(s.w.patches.length, 0);

  s = scene(['static']);
  s.go(ticks(3.1), { dir: 2 });
  s.go(1, { dir: 0, aim: { x: s.me.x - 3, y: 5 }, fire: 1 });
  assert.equal(s.w.shots.at(-1).splash, 2);

  s = scene(['hail'], { foes: 2, hearts: 1 });
  s.gang[1].hearts = 3;
  hit(s);
  s.go(30);
  assert.deepEqual([s.foe.alive, s.gang[1].hearts], [false, 2]);

  s = scene(['cloud']);
  s.go(40);
  assert.equal(s.foe.hearts, 8);
  assert.ok(s.foe.cold > 0);

  s = scene(['zero']);
  hit(s, { cold: true });
  assert.ok(s.foe.frozen > 0);
  const { x } = s.foe;
  for (let i = 0; i < 30; i += 1) step(s.w, [null, null, null, { dir: 2 }]);
  assert.equal(s.foe.x, x);
  for (let i = 0; i < 60; i += 1) step(s.w, [null, null, null, { dir: 2 }]);
  assert.ok(s.foe.x > x);
});

test('Trickster: slipstream, sticky fingers, afterimage, trapper, two boots, jackpot', () => {
  let s = scene(['stream']);
  const slow = speedOf(s.me);
  s.go(1, { dir: 4, dash: 1 });
  s.go(DASH.time + 2);
  assert.ok(Math.abs(speedOf(s.me) / slow - 1.4) < 1e-9);
  s.go(ticks(2.1), { dir: 0 });
  assert.equal(speedOf(s.me), slow);

  s = scene(['sticky']);
  s.me.hearts = 1;
  s.w.grid[4 * s.w.wide + 6] = 'h';
  s.w.lying.set(4 * s.w.wide + 6, 99);
  s.go(1);
  assert.equal(s.me.hearts, 2);

  s = scene(['copy']);
  s.go(1, { dir: 4, dash: 1 });
  assert.deepEqual(s.w.patches.map((o) => o.k), ['copy']);
  step(s.w, [null, null, null, { dir: 0, aim: { x: s.me.x, y: s.me.y }, fire: 1 }]);
  const o = s.w.shots.find((b) => b.owner === 3);
  assert.deepEqual([o.x, o.y], [5, 5], 'they shoot at the image');

  s = scene(['trap']);
  s.go(1, { dir: 4, dash: 1 });
  s.go(20);
  Object.assign(s.foe, { x: 5, y: 5 });
  s.go(1);
  assert.deepEqual([s.foe.hearts, s.foe.frozen > 0, s.w.patches.length], [8, true, 0]);

  s = scene(['boots']);
  const dash = () => { const ok = canDash(s.me); s.go(1, { dir: 2, dash: 1 }); s.go(DASH.time + 1); return ok; };
  assert.deepEqual([dash(), dash(), dash()], [true, true, false]);

  s = scene(['jackpot']);
  s.w.grid[5 * s.w.wide + 5] = 'o';
  s.w.lying.set(5 * s.w.wide + 5, 99);
  s.go(1);
  assert.equal(s.me.bubble, 2);
  for (const left of [1, 0]) { hurt(s.w, 0, { owner: 3, damage: 1 }); assert.deepEqual([s.me.bubble, s.me.lost], [left, 0]); }
});

// ---------- on the phone ----------

test('the phone knows the class too, and takes the same steps', () => {
  const all = Object.keys(TRAITS);
  const w = createTale('a1', { gun: 'pistol', ammo: [], traits: all });
  w.tick = 0;
  const s = { w, me: w.players[0] };
  for (let i = 0; i < DASH.time + 2; i += 1) step(w, w.players.map((_, seat) => (seat ? null : { dir: 4, dash: i ? 0 : 1 })));
  w.sparks = [{ k: 'bolt', x: 1, y: 1, tx: 2, ty: 2, left: 9 }];
  const seen = unpack(JSON.parse(JSON.stringify(pack(s.w))));
  const [p] = seen.players;
  assert.deepEqual([[...p.traits].sort(), statsOf(p), speedOf(p), p.swift, canDash(p)], [[...all].sort(), statsOf(s.me), speedOf(s.me), s.me.swift, canDash(s.me)]);
  assert.ok(seen.patches.length > 0 && seen.sparks.length > 0);
  Object.assign(seen, { grid: s.w.grid, wide: s.w.wide, tall: s.w.tall, map: s.w.map });
  const [x, y] = [s.me.x, s.me.y];
  p.x = x; p.y = y;
  for (let i = 0; i < 200; i += 1) { move(s.w, s.me, 2, 1, i === 30 ? 1 : 0); move({ ...seen, wave: s.w.wave }, p, 2, 1, i === 30 ? 1 : 0); }
  assert.deepEqual([p.x, p.y, p.wind], [s.me.x, s.me.y, s.me.wind]);
  const row = pack(createTale('a1', { traits: ['feet'] })).players[0];
  assert.equal(row.length, 29, 'without a class there is nothing more to send than before');
  assert.ok(OPEN_TRAITS.length === 12 && row[28] === 1);
});

test('long: whole classes play the story to its end', () => {
  for (const cls of Object.keys(CLASSES)) for (const mastery of [12, 13]) for (const id of ['a3', 'b5', 'c5']) {
    const own = placesOf(cls).filter((_, n) => n < 12 || n === mastery);
    const { w } = playStop(id, 5 + mastery, { kit: { duels: true, grand: true, traits: own } });
    assert.ok(w.over !== null && w.players.every((p) => !p || (Number.isFinite(p.x) && Number.isFinite(p.hearts) && p.hearts >= 0 === true || !p.alive)));
    assert.deepEqual(cellOf(w.players[0]).map(Number.isInteger), [true, true]);
  }
});
