import assert from 'node:assert/strict';
import test from 'node:test';
import { ArcadeRoom } from '../arcade-room.js';
import { createProfiles } from '../arcade-profiles.js';
import { DT, pack, rangeOf, unpack } from '../rules/arcade.js';
import { statsOf } from '../rules/arcade-gear.js';
import { PATTERNS } from '../rules/arcade-duel.js';
import { createTale, stepTale } from '../rules/arcade-tale-run.js';
import { kindOf } from '../rules/arcade-waves.js';
import { createStage, routeOf } from '../rules/arcade-weekly-run.js';
import { seeded } from './seeded.js';

const run = (w, seconds, input = null) => { for (let i = 0; i < seconds / DT && w.over === null; i += 1) stepTale(w, input); };
const bosses = (w) => w.players.filter((p, i) => i >= 3 && p?.alive && p.big);
/** Until the boss of this stop stands there, and the hero cannot be hurt meanwhile. */
function meet(id, more = {}, seed = 3) {
  const w = createTale(id, { gun: 'pistol', ammo: [], duels: true, ...more }, seeded(seed));
  for (let i = 0; i < 40 / DT && !w.wave.duel; i += 1) stepTale(w, null);
  return w;
}

test('a boss sweeps the place clear, stands on the other side, and everybody shoots further', () => {
  for (const id of ['a10', 'b10', 'c10', 'd10']) {
    const w = meet(id);
    const [boss] = bosses(w);
    assert.ok(w.wave.duel && boss, id);
    assert.ok(w.grid.every((c) => c === '.'), id);
    assert.ok(Math.abs(boss.x - w.players[0].x) > w.wide / 2 - 1, id);
    assert.equal(rangeOf(w, w.players[0]), statsOf(w.players[0]).range + 5);
    assert.equal(rangeOf(w, boss), statsOf(boss).range);
  }
});

test('an app that cannot show it gets the fight as it was', () => {
  const w = meet('a10', { duels: false });
  assert.deepEqual([w.wave.duel, w.wave.bullets.length, bosses(w).length], [false, 0, 0]);
  assert.ok(w.grid.includes('#') && !('bullets' in pack(w)) && !('duel' in pack(w).wave));
});

test('its drops come in every pattern, fly straight on, and the app hears of them', () => {
  const w = meet('d10');
  const [boss] = bosses(w);
  const me = w.players[0];
  for (const [id, pattern] of Object.entries(PATTERNS)) {
    w.wave.bullets = [];
    const mind = {};
    let t = 0;
    while (!pattern(w, boss, t, { me, mind, rage: 1, ahead: Math.PI })) t += 1;
    assert.ok(w.wave.bullets.length >= 10 && t < 5 / DT, `${id}: ${w.wave.bullets.length}`);
    assert.ok(w.wave.bullets.every((b) => Math.hypot(b.vx, b.vy) < 5.2), id);
    if (id === 'wall') assert.ok(new Set(w.wave.bullets.map((b) => b.y)).size > 5 && w.wave.bullets.length <= 3 * (w.tall - 3) + 3, 'there is a way through');
  }
  w.wave.bullets = [{ x: 9, y: 4, vx: -3, vy: 0.5, wait: 0 }];
  const seen = unpack(JSON.parse(JSON.stringify(pack(w))));
  assert.deepEqual([seen.bullets, seen.wave.duel], [[{ x: 9, y: 4, vx: -3, vy: 0.5, wait: 0 }], 1]);
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(createTale('a1'))))).bullets, []);
});

test('a drop costs one heart, a dash goes through it, and your water washes it away', () => {
  const w = meet('a10');
  const [me] = w.players;
  bosses(w)[0].safe = 1e6;
  const drop = () => { w.wave.bullets = [{ x: me.x, y: me.y, vx: 0, vy: 0, wait: 0 }]; };
  Object.assign(w.wave.minds[w.players.findIndex((p) => p?.big)], { rest: 1e6 });
  me.safe = 0;
  const { hearts } = me;
  drop(); stepTale(w, null);
  assert.deepEqual([me.hearts, w.wave.bullets.length], [hearts - 1, 0]);
  me.safe = 0; me.wind = 0;
  drop(); stepTale(w, { dir: 2, also: 0, dash: 1, aim: null, fire: 0 });
  assert.equal(me.hearts, hearts - 1);
  me.safe = 0;
  w.wave.bullets = [{ x: 8, y: 5, vx: 0, vy: 0, wait: 0 }, { x: 8, y: 7, vx: 0, vy: 0, wait: 0 }];
  w.blasts.set(5 * w.wide + 8, { left: 9, sides: 0, wet: [{ owner: 0, damage: 1 }] });
  stepTale(w, null);
  assert.deepEqual(w.wave.bullets.map((b) => b.y), [7]);
});

test('when the boss falls its helpers run, and the stop is won', () => {
  const w = meet('a10');
  const [boss] = bosses(w);
  const me = w.players[0];
  boss.hearts = Math.floor(boss.most * 0.7);
  me.safe = 1e6;
  run(w, 4);
  assert.ok(w.players.some((p, i) => i >= 3 && p?.alive && kindOf(p) === 'drip'));
  Object.assign(boss, { hearts: 1, safe: 0 });
  w.blasts.set(Math.round(boss.y) * w.wide + Math.round(boss.x) + 1, { left: 9, sides: 0, wet: [{ owner: 0, damage: 1 }] }); // beside it is near enough
  run(w, 0.1);
  assert.deepEqual([w.wave.tale.won, w.over !== null, w.wave.duel, w.wave.bullets.length, w.wave.kos], [true, true, false, 0, 1]);
});

test('the weekly challenge has them too, and only for apps from version 2 on', async () => {
  const stage = Array.from({ length: 12 }, (_, week) => routeOf(week)).flat().find((s) => s.waves[0]?.startsWith('boss'));
  for (const duels of [true, false]) {
    const w = createStage(stage, seeded(1), duels);
    run(w, 8);
    assert.equal(w.wave.duel, duels);
  }
  for (const [v, duels] of [[2, true], [undefined, false], ['x', false]]) {
    const r = new ArcadeRoom({ code: 'TEST', profiles: createProfiles(), send() {}, tale: 'a1' });
    r.join({ close() {} }, { key: 'k'.repeat(20), v });
    await new Promise((ok) => { setTimeout(ok, 5); });
    assert.equal(r.world.wave.duels, duels);
  }
});
