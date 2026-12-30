// What the maps of version 1.8 do.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DT, MAPS, TRAIN, createWorld, gustOf, step, surpriseCells, trainIn } from '../rules/arcade.js';
import { seeded } from './seeded.js';

/** Just before the surprise comes the so many-th time, without boxes. */
function before(map, n = 0) {
  const w = createWorld({ map, kits: Array.from({ length: 4 }, () => ({ gun: 'pistol', ammo: [] })), random: seeded(5) });
  w.grid = w.grid.map((c) => ('x123'.includes(c) ? '.' : c));
  w.boxes = [];
  w.tick = Math.round((MAPS[map].surprise.first + n * MAPS[map].surprise.every) / DT) - 2;
  return w;
}
const run = (w, seconds, each) => { for (let i = 0; i < seconds / DT; i += 1) { step(w, w.players.map(() => ({ dir: 0, also: 0, aim: null, fire: 0 }))); each?.(w); } };

test('a train takes a heart from whoever is on its row, once, and nobody else', () => {
  const w = before('attic');
  const [on, off, late] = w.players;
  Object.assign(on, { x: 9, y: 2 }); Object.assign(off, { x: 9, y: 1 }); Object.assign(late, { x: 0, y: 5 });
  let seen = 0;
  run(w, MAPS.attic.surprise.lasts + 0.5, () => { const it = trainIn(w, 2); if (it) { seen += 1; assert.equal(it.way, 1); if (it.front < on.x - 0.7) assert.equal(on.hearts, on.most, 'not before it is there'); } });
  assert.ok(seen > 100);
  assert.deepEqual([on.most - on.hearts, off.most - off.hearts, late.most - late.hearts], [1, 0, 0]);
  assert.equal(trainIn(w, 2), null, 'it is gone');
  assert.ok(TRAIN < w.wide / 2);
  const next = before('attic', 1);
  run(next, 0.5);
  assert.ok(trainIn(next, 5) && !trainIn(next, 2), 'the next one takes another row');
  const down = before('attic');
  run(down, 0.5);
  assert.equal(trainIn(down, 8).way, -1);
});

test('the wind of the Sky Station carries everyone, another way each time', () => {
  const ways = [0, 1, 2, 3].map((n) => { const w = before('station', n); assert.equal(gustOf(w), 0); run(w, 0.2); return gustOf(w); });
  assert.deepEqual([...ways].sort(), [1, 2, 3, 4]);
  const w = before('station');
  const p = w.players[0];
  Object.assign(p, { x: 0, y: 0 });
  run(w, 1);
  assert.ok(p.x > 0.8 && p.y === 0, `${p.x}`);
});

test('lily pads sink with whoever stands on them, and the wheels of the Clockwork carry you around', () => {
  const w = before('marsh');
  const [i] = surpriseCells('marsh', 0);
  Object.assign(w.players[0], { x: i % w.wide, y: Math.floor(i / w.wide) });
  run(w, 0.1);
  assert.equal(w.grid[i], '~');
  assert.equal(w.players[0].hearts, w.players[0].most - 1);
  const c = createWorld({ map: 'clockwork', kits: Array.from({ length: 4 }, () => ({ gun: 'pistol', ammo: [] })), random: seeded(5) });
  c.tick = 0;
  const p = c.players[0];
  Object.assign(p, { x: 1, y: 1 });
  const been = new Set();
  run(c, 9.8, () => been.add(`${Math.round(p.x)},${Math.round(p.y)}`));
  for (const corner of ['5,1', '5,4', '1,4']) assert.ok(been.has(corner), `${corner}: ${[...been].join(' ')}`);
});
