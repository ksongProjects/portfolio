import assert from 'node:assert/strict';
import test from 'node:test';

import { GUNS, TRAITS, statsOf } from '../rules/arcade-gear.js';
import { pack, unpack } from '../rules/arcade.js';
import { DISTANCES, DUMMIES, cleanBuild, createChamber, kitFor, measure, measuring, newBuild, partsOf, pointsIn, readMeter, stepChamber, whyNotTrait, withAmmo, withFind, withGun, withTrait } from '../rules/arcade-chamber.js';
import { seeded } from './seeded.js';

const near = (a, b, off) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);
const build = (more = {}) => cleanBuild({ ...newBuild(), ...more });
const shot = (w, more = {}) => ({ dir: 0, also: 0, dash: 0, aim: { x: w.players[3].x, y: w.players[3].y }, target: 3, fire: 1, ...more });

test('a build is always one that is possible in the game', () => {
  assert.deepEqual(cleanBuild(null), newBuild());
  assert.deepEqual(cleanBuild({ gun: 'cannon', ammo: ['ice', 'ice', 'nothing', 'quick'], finds: { power: 9, wake: -1, shoes: 'x' }, traits: 'feet', low: 1 }), { gun: 'pistol', ammo: ['ice'], traits: [], finds: { power: 2, wake: 0, downpour: 0, shoes: 0 }, low: false });
  assert.deepEqual(cleanBuild({ gun: 'mortar', traits: ['socks', 'breath', 'feet', 'zero'] }).traits, ['feet', 'breath', 'socks']); // in any order, and nothing without what comes before it
  const all = cleanBuild({ traits: Object.keys(TRAITS) });
  assert.ok(pointsIn(all) >= 0);
  assert.deepEqual(cleanBuild(JSON.parse(JSON.stringify(all))), all);
});

test('upgrades, finds and traits go in and out', () => {
  let b = build({ gun: 'blaster', ammo: ['ice', 'quick'] });
  assert.deepEqual(withAmmo(b, 'wide').ammo, ['quick', 'wide']); // two places
  assert.deepEqual(withAmmo(b, 'ice').ammo, ['quick']);
  assert.deepEqual(withGun(b, 'pistol').ammo, ['ice']); // one
  b = withFind(withFind(b, 'power'), 'power');
  assert.equal(b.finds.power, 2);
  assert.equal(withFind(b, 'power').finds.power, 0);
  assert.equal(statsOf(kitFor(b)).damage, 3);
  b = withTrait(withTrait(b, 'arm'), 'hands');
  assert.equal(whyNotTrait(b, 'brave'), 'before');
  assert.deepEqual(withTrait(b, 'brave').traits, ['arm', 'hands']);
  assert.deepEqual(withTrait(b, 'arm').traits, []); // what needs it goes too
  assert.deepEqual(partsOf(b).map((p) => p.id), ['ice', 'quick', 'power']);
});

test('dummies have the hearts of the real ones, and come back when all of them are soaked', () => {
  const hearts = (dummy, more) => createChamber({ build: build(more), dummy }).players.slice(3).map((p) => p.hearts);
  assert.deepEqual(hearts('still'), [4]);
  assert.deepEqual(hearts('crowd'), [1, 1, 1, 1, 1]);
  assert.deepEqual(hearts('giant'), [36]);
  assert.deepEqual(hearts('giant', { gun: 'bazooka' }), [54]); // as in a duel
  const w = createChamber({ build: build({ gun: 'bowler' }), dummy: 'still', random: seeded(1) });
  let out = 0;
  for (let n = 0; n < 600; n += 1) { stepChamber(w, shot(w)); if (!w.players[3].alive) out += 1; }
  assert.ok(out > 60);
  const { soak, soaks } = readMeter(w);
  assert.ok(soaks >= 2 && soak > GUNS.bowler.reload - 0.1 && soak < GUNS.bowler.reload + 0.4); // two hits
  assert.equal(w.over, null); // it never ends by itself
});

test('nothing here hurts you, and the app can show all of it', () => {
  for (const dummy of Object.keys(DUMMIES)) {
    const w = createChamber({ build: build({ gun: 'mortar', ammo: ['wide', 'homing', 'cluster', 'ice'] }), dummy });
    const [me] = w.players;
    for (let n = 0; n < 200; n += 1) stepChamber(w, shot(w, { aim: { x: me.x, y: me.y }, target: -1, dash: 1, dir: 1 }));
    assert.equal(me.hearts, me.most);
    const seen = unpack(JSON.parse(JSON.stringify(pack(w))));
    assert.equal(seen.players.length, w.players.length);
    assert.equal(seen.wave.duel, dummy === 'giant' ? 2 : undefined);
  }
});

test('the meter counts what really happens', () => {
  const w = createChamber({ build: build(), dummy: 'still', random: seeded(1) });
  stepChamber(w, shot(w));
  for (let n = 0; n < 59; n += 1) stepChamber(w, null);
  const one = readMeter(w);
  assert.deepEqual([one.seconds, one.dps, one.hit, one.burst, one.from], [1, 1, 1, 0.5, { direct: 1 }]);
  stepChamber(w, shot(w, { aim: { x: 2, y: 2 }, target: -1 }));
  for (let n = 0; n < 60; n += 1) stepChamber(w, null);
  assert.equal(readMeter(w).hit, 0.5);
});

test('by hand only the time counts in which somebody shoots', () => {
  const w = createChamber({ build: build(), dummy: 'giant', distance: 'near' });
  const [me] = w.players;
  const wait = (n) => { for (let i = 0; i < n; i += 1) stepChamber(w, null); };
  wait(600);
  assert.equal(readMeter(w).seconds, 0);
  stepChamber(w, { dir: 0, also: 0, dash: 0, aim: { x: me.x + 3, y: me.y }, target: 3, fire: 1 });
  wait(60);
  near(readMeter(w).seconds, 1, 0.05);
  wait(1200);
  assert.ok(readMeter(w).seconds < 6); // the last hit, and a little more
});

test('a measurement comes out the same every time, and fits the table of the weapon', () => {
  const setting = { build: build(), dummy: 'still', distance: 'near' };
  const a = measure(setting);
  assert.deepEqual(measure(setting), a);
  near(a.rate, 2 / (0.3 + 1.5), 0.05); // two shots, then it loads
  assert.ok(a.soak > 4 && a.soak < 7);
  assert.equal(a.hearts, 4);
  assert.ok(a.dps > 0 && a.dps < 1 && a.burst >= a.dps);
  assert.equal(measure({ ...setting, distance: 'far' }).reach, false);
  assert.equal(measure({ ...setting, distance: 'far' }).soak, null);
  const steps = [...measuring({ ...setting, quick: true })];
  assert.ok(steps.length > 20 && steps.every((n, i) => n >= 0 && n <= 1 && n >= (steps[i - 1] ?? 0)));
});

test('what a build is good at shows in the result', () => {
  const get = (more, dummy = 'crowd', style = 'move') => measure({ build: build(more), dummy, distance: 'near', style });
  const plain = get({});
  assert.equal(plain.slow, 0);
  assert.ok(get({ ammo: ['ice'] }, 'still').slow > 0.5);
  assert.ok(get({ finds: { wake: 1 } }).from.wake > 0);
  assert.ok(get({ finds: { downpour: 2 } }).from.downpour > 0);
  assert.ok(get({ ammo: ['quick'] }).rate > plain.rate);
  const storm = get({ traits: Object.keys(TRAITS).filter((id) => TRAITS[id].cls === 'storm') });
  for (const id of ['chain', 'hail', 'cloud']) assert.ok(storm.from[id] > 0, id);
  assert.ok(storm.dps > plain.dps);
  const tide = Object.keys(TRAITS).filter((id) => TRAITS[id].cls === 'tide');
  assert.ok(get({ traits: tide }).from.belly > 0);
  assert.ok(!get({ traits: tide }).from.fountain && get({ traits: tide, low: true }).from.fountain > 0); // only with one heart left
});

test('Extra Round never makes a heavy weapon weaker, and the bowler is not far ahead of the others', () => {
  const dps = (gun, ...ammo) => measure({ build: build({ gun, ammo }), dummy: 'still', distance: 'middle', quick: true }).dps;
  const plain = Object.fromEntries(['bazooka', 'mortar', 'bowler'].map((gun) => [gun, dps(gun)]));
  for (const gun of Object.keys(plain)) assert.ok(dps(gun, 'twin') > plain[gun] * 1.1, gun); // the second bomb comes down when they can get wet again
  assert.ok(plain.bowler < plain.mortar * 1.4, `${plain.bowler} and ${plain.mortar}`);
});

test('long: every weapon can be measured on every dummy', () => {
  for (const gun of Object.keys(GUNS)) for (const dummy of Object.keys(DUMMIES)) for (const distance of Object.keys(DISTANCES)) for (const style of ['stand', 'move']) {
    const r = measure({ build: build({ gun }), dummy, distance, style });
    if (!r.reach) continue;
    const where = `${gun} ${dummy} ${distance} ${style}`;
    assert.ok(r.soak > 0 || distance === 'far', where); // some only reach it while they dash in
    near(Object.values(r.from).reduce((a, b) => a + b, 0), 1, 0.05);
    assert.ok(r.hit > 0 && r.hit <= 1 && r.dps > 0 && r.slow === 0, where);
  }
});
