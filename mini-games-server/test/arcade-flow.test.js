import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlow } from '../../public/games/arcade-flow.js';
import { DT, createWorld } from '../../public/games/shared/arcade.js';
import { seeded } from './seeded.js';

const SPEED = 4.8; // cells a second
/** Someone walks right at an even speed while the news arrives with `late(n)` ms of delay. Returns the speeds shown. */
function watch(late, { seconds = 12, warmUp = 4 } = {}) {
  const flow = createFlow();
  const world = createWorld({ map: 'ice', kits: [{ gun: 'pistol', ammo: [] }, { gun: 'pistol', ammo: [] }], random: seeded(1) });
  world.grid.fill('.');
  const news = [];
  let arrived = 0;
  for (let n = 0; n * 2 * DT < seconds; n += 1) {
    arrived = Math.max(arrived, n * 2 * DT * 1000 + 50 + late(n)); // news never overtakes older news
    const x = (n * 2 * DT * SPEED) % 14;
    news.push({ at: arrived, state: { ...world, tick: n * 2, over: null, players: [{ ...world.players[0], alive: true, moving: true, dir: 2, x, y: 5 }] } });
  }
  const speeds = [];
  let before = null; // jumping back to the left is not part of the walk
  for (let now = 0; now < seconds * 1000; now += 1000 / 120) {
    while (news.length && news[0].at <= now) { const { state, at } = news.shift(); flow.push(state, at); }
    const [p] = flow.players(now, 1 / 120);
    if (p && before && now > warmUp * 1000 && p.x > before.x - 0.5) speeds.push((p.x - before.x) * 120);
    before = p;
  }
  return { flow, off: speeds.filter((v) => Math.abs(v - SPEED) > SPEED * 0.3).length / speeds.length };
}

test('others walk evenly, whether the news comes evenly or not', () => {
  const calm = watch(() => 0);
  assert.ok(calm.off < 0.01, `calm: ${calm.off}`);
  assert.ok(calm.flow.delay < 50, `a good connection waits only ${calm.flow.delay} ms`);

  const random = seeded(3);
  const wobbly = watch(() => random() * 30);
  assert.ok(wobbly.off < 0.02, `wobbly: ${wobbly.off}`);
  assert.ok(wobbly.flow.delay > calm.flow.delay && wobbly.flow.delay < 90);

  const stuck = watch((n) => (n % 60 === 0 ? 110 : random() * 10)); // a hold-up every two seconds
  assert.ok(stuck.off < 0.06, `stuck: ${stuck.off}`);
});

test('a new game and the fast finish of the bots start or go on without waiting', () => {
  const flow = createFlow();
  const world = createWorld({ map: 'ice', kits: [{ gun: 'pistol', ammo: [] }, { gun: 'pistol', ammo: [] }], random: seeded(1) });
  const at = (tick, x) => ({ ...world, tick, players: [{ ...world.players[0], x }] });
  assert.deepEqual(flow.players(0, 0.01), []);
  for (let n = 0; n < 30; n += 1) flow.push(at(500 + n * 32, n / 10), 1000 + n * 33); // 16 times as fast
  assert.ok(Math.abs(flow.players(1000 + 29 * 33, 0.01)[0].x - 2.75) < 0.3);
  flow.push(at(-200, 7), 3000);
  assert.equal(flow.players(3001, 0.01)[0].x, 7);
});
