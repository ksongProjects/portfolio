import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { botKit, createArcadeBot } from '../rules/arcade-bot.js';
import {
  DASH, CHEST, CROWN, isCrown, pointsOf, seatsOf,  BLAST, BRICKS, BUILDS, COLD, COUNTDOWN, DT, LEVELS, MAPS, SAFE, SEATS, TIDE, at, beltAt, canSee, createWorld, groundOf, isBox, isFlooded, isGate, isSiege, landings, mapsFor, move, pack, packBoard, ranking, reach, seconds, sidesLeft, sizeOf, spawnsOf, speedOf, splashOf, step, surpriseCells, surpriseNow, surpriseOf, teamOf, tideNow, towerAt, unpack, unpackBoard, SIEGE,
} from '../rules/arcade.js';
import { AMMO, GUNS, HEARTS, statsOf } from '../rules/arcade-gear.js';
import { ArcadeRoom, cleanChat, readAct } from '../arcade-room.js';
import { startServer } from '../server.js';
import { seeded } from './seeded.js';

const still = { dir: 0, also: 0, aim: null, fire: 0 };
const run = (w, inputs, ticks) => { for (let i = 0; i < ticks; i += 1) step(w, inputs); };
const kit = (gun = 'pistol', ...ammo) => ({ gun, ammo });
const two = () => [kit(), kit()];
const six = () => Array.from({ length: SEATS }, () => kit());
const four = () => six().slice(0, seatsOf('solo'));
const SOLO = seatsOf('solo');

/** An empty 21 by 21 floor without walls. Player 0 stands at 5,5 and player 1 far away. */
function field(mine = kit()) {
  const w = createWorld({ map: 'town', kits: [mine, kit()], random: seeded(3) });
  Object.assign(w, { wide: 21, tall: 21, grid: Array(21 * 21).fill('.'), tick: 0 });
  Object.assign(w.players[0], { x: 5, y: 5 });
  Object.assign(w.players[1], { x: 18, y: 18 });
  return { w, p: w.players[0], q: w.players[1], put: (x, y, c) => { w.grid[y * w.wide + x] = c; } };
}
const shootAt = (w, x, y) => step(w, [{ ...still, aim: { x, y }, fire: 1 }]);
const wetCells = (w) => [...w.blasts.keys()].map((i) => `${i % w.wide},${Math.floor(i / w.wide)}`).sort();
/** Until everything in the air has come down. */
const land = (w) => { for (let i = 0; w.shots.length && i < 600; i += 1) step(w, []); };
const splashOn = (w, x, y, owner, extra = {}) => { w.shots.push({ id: 900 + w.tick, owner, fx: x, fy: y, x, y, left: 1, time: 1, splash: 1, round: false, damage: 1, cold: false, hops: 0, ...extra }); step(w, []); };

test('every map is wide, fits on a phone, is mirrored and joined up, with room at every start', () => {
  for (const map of Object.keys(MAPS)) {
    const { wide, tall } = sizeOf(map);
    assert.ok(tall === 11 && wide >= 17 && wide <= 21 && wide % 2 === 1);
    MAPS[map].quarter.forEach((row) => assert.equal(row.length * 2 - 1, wide, `${map}: ${row}`));
    for (let seed = 1; seed < 6; seed += 1) {
      const w = createWorld({ map, kits: isSiege(map) ? six() : four(), random: seeded(seed) });
      assert.equal(w.grid.length, wide * tall);
      const closed = (c) => '#C'.includes(c);
      const seen = new Set([0]);
      for (const i of seen) {
        const [x, y] = [i % wide, Math.floor(i / wide)];
        for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (!closed(at(w, a, b))) seen.add(b * wide + a);
      }
      assert.equal(seen.size, w.grid.filter((c) => !closed(c)).length, `${map} has a closed off part`);
      for (const [x, y] of spawnsOf(map)) {
        assert.equal(at(w, x, y), '.');
        const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => at(w, x + dx, y + dy) === '.');
        assert.ok(ways.some(([dx]) => dx) && ways.some(([, dy]) => dy), `${map} ${x},${y}: no corner to hide behind`);
      }
    }
  }
});

test('corn hides players from afar, also from bots, and belts carry them', () => {
  const corn = createWorld({ map: 'corn', kits: two(), random: seeded(1) });
  const [me, foe] = corn.players;
  Object.assign(foe, { x: 3, y: 2 });
  Object.assign(me, { x: 8, y: 2 });
  assert.equal(canSee(corn, me, foe), false);
  assert.equal(canSee(corn, me, { x: 8, y: 8 }), true);
  assert.equal(canSee(corn, { ...me, x: 4 }, foe), true, 'right beside it');
  assert.equal(canSee(corn, { ...me, alive: false }, foe), true, 'whoever is out sees all');

  for (const map of Object.keys(MAPS)) {
    const { wide, tall } = sizeOf(map);
    const ground = groundOf(map);
    const { grid } = createWorld({ map, kits: two(), random: seeded(2) });
    ground.forEach((c, i) => {
      if (c) assert.equal(grid[i], '.', `${map}: something stands on ${c}`);
      const [x, y] = [i % wide, Math.floor(i / wide)];
      assert.equal({ '<': '>', '>': '<' }[c] ?? c, ground[y * wide + wide - 1 - x], `${map} ${x},${y}: not mirrored`);
      assert.equal({ '^': 'v', v: '^' }[c] ?? c, ground[(tall - 1 - y) * wide + x], `${map} ${x},${y}: not mirrored`);
    });
  }

  const w = createWorld({ map: 'factory', kits: two(), random: seeded(1) });
  w.tick = 0;
  const p = w.players[0];
  Object.assign(p, { x: 2, y: 2 });
  assert.equal(beltAt(w, 2, 2), 2);
  run(w, [still], 60);
  assert.ok(Math.abs(p.x - 3.5) < 0.05 && p.y === 2, `carried to ${p.x},${p.y}`);
  const travel = (dir) => { Object.assign(p, { x: 3, y: 2 }); run(w, [{ ...still, dir }], 15); return Math.abs(p.x - 3); };
  assert.ok(travel(2) > speedOf(p) * 15 * DT + 0.2);
  assert.ok(travel(4) < speedOf(p) * 15 * DT - 0.2);
  Object.assign(p, { x: 2, y: 2 });
  run(w, [], 30);
  assert.equal(p.x, 2, 'without news from a player nothing moves them, so the browser can predict it');
});

test('players start in different corners, and two players in opposite ones', () => {
  const places = (n) => createWorld({ map: 'ice', kits: Array.from({ length: SOLO }, (_, i) => (i < n ? kit() : null)) }).players.filter(Boolean).map((p) => `${p.x},${p.y}`);
  assert.equal(new Set(places(SOLO)).size, SOLO);
  assert.ok(places(4).every((p) => ['0,0', '18,10', '18,0', '0,10'].includes(p)));
  assert.ok(['0,0,18,10', '18,10,0,0'].includes(places(2).join()));
});

/** A match on this map without boxes, just before the surprise comes the so many-th time, with everyone out of its way. */
function before1st(map, n = 0) {
  const teams = isSiege(map);
  const w = createWorld({ map, teams, kits: teams ? six() : four(), random: seeded(5) });
  w.grid = w.grid.map((c) => (isBox(c) ? '.' : c));
  w.boxes = [];
  const { first, every } = MAPS[map].surprise;
  w.tick = Math.round((first + n * every) / DT) - 2;
  return w;
}
const spot = (w, i) => ({ x: i % w.wide, y: Math.floor(i / w.wide) });

test('a map warns before it changes, keeps free of starts, towers and the hill, and is done before the tide', () => {
  for (const [map, { surprise }] of Object.entries(MAPS)) {
    if (!surprise) { assert.equal(surpriseOf(map, 50), null); continue; }
    const { first, every, lasts, kind, cells = [] } = surprise;
    assert.ok(lasts < every);
    assert.equal(surpriseOf(map, first - 4).warn, false);
    assert.deepEqual([surpriseOf(map, first - 2).warn, surpriseOf(map, first - 2).on, surpriseOf(map, first - 2).round], [true, false, 0]);
    assert.deepEqual([surpriseOf(map, first + 1).on, surpriseOf(map, first + 1).round], [true, 0]);
    assert.equal(surpriseOf(map, first + lasts + 0.1).on, false);
    assert.equal(surpriseOf(map, first + every + 1).round, 1);
    if (!isSiege(map) && !isCrown(map) && kind !== 'belts') for (let t = TIDE.start; t < TIDE.start + 60; t += 1) assert.equal(surpriseOf(map, t), null);
    const { wide, tall } = sizeOf(map);
    const w = createWorld({ map, teams: isSiege(map), kits: isSiege(map) ? six() : four(), random: seeded(5) });
    cells.forEach((_, n) => {
      for (const i of surpriseCells(map, n)) {
        const { x, y } = spot(w, i);
        assert.ok(!'#C'.includes(w.grid[i]), `${map} ${x},${y}`);
        assert.ok(kind !== 'gates' || w.grid[i] === '.', `${map}: a gate stands open at first`);
        assert.ok(spawnsOf(map).every(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) >= 2), `${map} ${x},${y} is too near a start`);
        assert.ok(surpriseCells(map, n).has(y * wide + wide - 1 - x) && surpriseCells(map, n).has((tall - 1 - y) * wide + x), 'the same for all sides');
        if (isCrown(map)) assert.ok(Math.abs(x - (wide - 1) / 2) > 1 || Math.abs(y - (tall - 1) / 2) > 1);
      }
    });
  }
});

test('a flood takes a heart now and then from whoever stays in it, and then it is dry', () => {
  const w = before1st('harbor');
  const [p, q] = w.players;
  const cells = [...surpriseCells('harbor', 0)].filter((i) => w.grid[i] === '.');
  Object.assign(p, spot(w, cells[0]));
  run(w, [], 1);
  assert.equal(p.hearts, HEARTS);
  run(w, [], 3);
  assert.ok(isFlooded(w, cells[0]));
  assert.deepEqual([p.hearts, q.hearts], [HEARTS - 1, HEARTS]);
  run(w, [], 60);
  assert.equal(p.hearts, HEARTS - 1, 'time to walk out');
  run(w, [], 6 / DT);
  assert.equal(p.hearts, HEARTS - 3);
  assert.equal(isFlooded(w, cells[0]), false);
  Object.assign(p, { hearts: 1, safe: 0 });
  w.tick = Math.round((25 + 28) / DT);
  run(w, [], 2);
  assert.deepEqual([p.alive, p.by], [false, -1]);
});

test('ice breaks: boxes and walls sink, whoever stands there climbs out and loses one heart, and it freezes again', () => {
  for (const map of ['ice', 'frost']) {
    const w = before1st(map);
    const [i, j, k] = surpriseCells(map, 0);
    const [p] = w.players;
    Object.assign(p, spot(w, i));
    w.grid[j] = '3';
    w.walls.set(k, { owner: 1, hits: 2 });
    run(w, [], 3);
    assert.deepEqual([w.grid[i], w.grid[j], w.grid[k], w.walls.size], ['~', '~', '~', 0]);
    assert.equal(p.hearts, HEARTS - 1);
    const here = Math.round(p.y) * w.wide + Math.round(p.x);
    assert.equal(w.grid[here], '.');
    run(w, [], 4 / DT);
    assert.equal(p.hearts, HEARTS - 1);
    run(w, [], 5 / DT);
    for (const n of surpriseCells(map, 0)) assert.equal(w.grid[n], '.');
    assert.ok(!w.grid.includes('~'));
  }
});

test('belts turn around, and back again', () => {
  const w = before1st('factory');
  assert.equal(beltAt(w, 4, 2), 2);
  run(w, [], 4);
  assert.equal(beltAt(w, 4, 2), 4);
  const [p] = w.players;
  Object.assign(p, { x: 5, y: 2 });
  run(w, [still], 30);
  assert.ok(p.x < 4.5, 'carried the other way');
  w.tick = Math.round(41 / DT);
  assert.equal(beltAt(w, 4, 2), 2);
});

test('gates shut like walls but never on somebody, and open again', () => {
  for (const map of ['castle', 'palace']) {
    const w = before1st(map);
    const [i, j] = surpriseCells(map, 0);
    const [p] = w.players;
    assert.ok(isGate(map, i));
    Object.assign(p, spot(w, i));
    w.walls.set(j, { owner: 1, hits: 2 });
    run(w, [], 4);
    assert.deepEqual([w.grid[i], w.grid[j], w.walls.size], ['.', '#', 0]);
    Object.assign(p, { x: p.home[0], y: p.home[1] });
    run(w, [], 2);
    assert.equal(w.grid[i], '#');
    run(w, [], 10 / DT);
    assert.deepEqual([w.grid[i], w.grid[j]], ['.', '.']);
  }
  const w = before1st('palace', 1); // the other two doors
  run(w, [], 4);
  assert.deepEqual([w.grid[5 * w.wide + 6], w.grid[2 * w.wide + 9]], ['#', '.']);
});

test('bots mostly get out of the way of a surprise', () => {
  let [stood, took] = [0, 0];
  for (const map of ['harbor', 'ice', 'frost']) {
    for (let n = 0; n < 6; n += 1) {
      const random = seeded(40 + n);
      const teams = isSiege(map);
      const kits = (teams ? six() : four());
      const w = createWorld({ map, teams, kits, random });
      const bots = kits.map(() => createArcadeBot(0.8, random));
      while (w.over === null && seconds(w) < 60) {
        const s = surpriseNow(w);
        const starts = s && !s.on && s.next < DT * 1.5;
        const was = w.players.map((p) => p.hearts);
        if (starts) stood += w.players.filter((p) => p.alive).length;
        step(w, bots.map((b, i) => b(w, i)));
        if (starts) { step(w, bots.map((b, i) => b(w, i))); took += w.players.filter((p, i) => p.hearts < was[i]).length; }
      }
    }
  }
  assert.ok(stood > 60 && took < stood * 0.12, `${took} of ${stood} got wet`);
});

test('a shot flies over blocks, comes down where you point, breaks the first block each way and sets the wall free', () => {
  const { w, p, put } = field();
  put(7, 5, 'x');
  put(9, 5, 'x');
  put(9, 6, 'x');
  put(9, 4, '#');
  w.random = () => 0.99; // no bricks this time
  shootAt(w, 9, 5);
  assert.equal(w.shots.length, 1);
  assert.ok(p.load > 0 && Math.abs(p.aim) < 1e-9);
  assert.equal(at(w, 9, 5), 'x', 'still in the air');
  land(w);
  assert.deepEqual([at(w, 7, 5), at(w, 9, 5), at(w, 9, 6), at(w, 9, 4)], ['x', '.', '.', '#']);
  assert.deepEqual(wetCells(w), ['10,5', '8,5', '9,5', '9,6']);
  run(w, [], BLAST + 1);
  assert.equal(w.blasts.size, 0);
});

test('nobody shoots further than their weapon reaches, on a wall, or out of the map', () => {
  const { w, p, put } = field();
  const end = (x, y) => landings(w, p, { x, y }).map((l) => [l.x, l.y]);
  assert.deepEqual(end(20, 5), [[5 + GUNS.pistol.range, 5]]);
  assert.deepEqual(end(5, -9), [[5, 0]]);
  Object.assign(p, { x: 5, y: 0 });
  assert.deepEqual(end(1, -4), [[1, 0]], 'along the edge, never on your own feet');
  Object.assign(p, { x: 5, y: 5 });
  put(8, 5, '#');
  assert.deepEqual(end(8, 5), [[7, 5]]);
  assert.deepEqual(end(9, 5), [[9, 5]], 'over the wall');
  p.dir = 2;
  assert.deepEqual(end(5, 5), [[5, 5]]);
});

test('a weapon has to reload; a shot asked for just before it is ready still comes', () => {
  const { w, p } = field();
  shootAt(w, 9, 5);
  assert.deepEqual([p.rounds, p.load], [1, Math.round(GUNS.pistol.gap / DT)], 'one more is ready in a moment');
  run(w, [], p.load);
  shootAt(w, 5, 8);
  assert.deepEqual([p.rounds, p.load, w.shots.length], [0, Math.round(GUNS.pistol.reload / DT), 2], 'then it is empty');
  const { load } = p;
  shootAt(w, 9, 5);
  assert.equal(w.shots.length, 2);
  run(w, [], load - 11); // the wish from right after the shot is forgotten by now
  assert.equal(w.shots.length, 0);
  shootAt(w, 5, 9);
  assert.equal(w.shots.length, 0);
  run(w, [], 12);
  assert.deepEqual(w.shots.map((s) => [s.x, s.y]), [[5, 9]]);
  assert.equal(p.rounds, 1, 'both came back together');
  run(w, [], Math.round(GUNS.pistol.reload / DT));
  assert.equal(p.rounds, 2, 'a half empty one fills up too');
});

test('a dash is quick, cannot be steered, stops at walls, keeps you dry, and takes a while to come back', () => {
  const { w, p, put } = field();
  const go = (input) => step(w, [{ ...still, ...input }]);
  go({ dir: 2, dash: 1 });
  run(w, [{ ...still, dir: 4 }], DASH.time - 1);
  const far = p.x - 5;
  assert.ok(far > 2 && far < 3, `${far}`);
  assert.equal(p.rush, 0);
  go({ dir: 4 });
  assert.ok(p.x - 5 < far, 'then you walk where you want again');
  go({ dir: 3, dash: 1 });
  assert.equal(p.rush, 0, 'not again so soon');
  run(w, [still], DASH.cool);
  Object.assign(p, { x: 5, y: 5, dir: 1 });
  put(5, 3, '#');
  go({ dash: 1 });
  run(w, [still], DASH.time);
  assert.ok(Math.abs(p.y - 4) < 0.01 && p.x === 5, 'ahead, up to the wall');

  const boots = field(kit('pistol', 'boots'));
  step(boots.w, [{ ...still, dir: 2, dash: 1 }]);
  assert.ok(boots.p.wind < DASH.cool * 0.7);

  const dry = field();
  splashOn(dry.w, 5, 5, 1);
  assert.equal(dry.p.hearts, HEARTS - 1);
  const wet = field();
  wet.w.shots.push({ id: 1, owner: 1, fx: 5, fy: 5, x: 5, y: 5, left: 3, time: 3, splash: 1, round: false, damage: 1, cold: false, hops: 0 });
  step(wet.w, [{ ...still, dir: 2, dash: 1 }]);
  run(wet.w, [still], BLAST);
  assert.equal(wet.p.hearts, HEARTS, 'out of the water before it can hurt');
});

test('the page walks a dash like the server, from what it was sent', () => {
  const { w, p } = field(kit('pistol', 'boots'));
  for (let n = 0; n < 40; n += 1) {
    const page = unpack(JSON.parse(JSON.stringify(pack(w)))).players[0];
    const view = { ...w, players: w.players.map((o, i) => (i ? o : { ...page, x: o.x, y: o.y })) };
    const input = { ...still, dir: n < 20 ? 2 : 3, also: n % 7 ? 0 : 1, dash: n === 3 ? 1 : 0 };
    move(view, view.players[0], input.dir, input.also, input.dash);
    step(w, [input]);
    assert.deepEqual([view.players[0].x, view.players[0].y, view.players[0].rush, view.players[0].wind], [p.x, p.y, p.rush, p.wind], `tick ${n}`);
  }
});

test('a sensor follows the picked rival, or the one closest to where it goes, but never through the last moment', () => {
  const chase = (ammo, target, input = { dir: 3 }) => {
    const { w, q } = field(kit('bazooka', ...ammo));
    Object.assign(q, { x: 11, y: 5 });
    step(w, [{ ...still, aim: { x: 11, y: 5 }, target, fire: 1 }]);
    const { id } = w.shots[0];
    let last = null;
    while (w.shots.some((s) => s.id === id)) { last = { ...w.shots[0] }; step(w, [null, { ...still, ...input }]); }
    return { last, q };
  };
  assert.equal(chase([], 1).last.y, 5);
  const { last, q } = chase(['homing'], 1);
  assert.ok(last.y > 5 && last.y <= Math.round(q.y), `${last.y}, they are at ${q.y}`);
  assert.equal(chase(['homing'], -1).last.y, last.y, 'without a pick: the one it flies at');
  assert.equal(chase(['homing'], 40).last.y, last.y);
  assert.equal(chase(['homing'], 0).last.y, last.y, 'never yourself');
  const { w } = field(kit('pistol', 'homing'));
  step(w, [{ ...still, aim: { x: 9, y: 5 }, fire: 1 }]);
  assert.equal(w.shots[0].target, undefined, 'nobody is near');
  const seen = unpack(JSON.parse(JSON.stringify(pack(w))));
  assert.equal(seen.shots[0].target, -1);
});

test('each weapon splashes in its own way, and each ammo changes it', () => {
  const splash = (...k) => { const { w } = field(kit(...k)); shootAt(w, 10, 5); const n = w.shots.length; land(w); return { n, cells: w.blasts.size }; };
  assert.deepEqual(splash('pistol'), { n: 1, cells: 5 });
  assert.equal(splash('blaster').n, 3);
  assert.deepEqual(splash('bazooka'), { n: 1, cells: 13 }); // nine and four more
  assert.deepEqual(splash('pistol', 'wide'), { n: 1, cells: 9 });
  const plain = statsOf(kit());
  assert.ok(statsOf(kit('pistol', 'quick')).reload < plain.reload);
  assert.ok(statsOf(kit('pistol', 'long')).range > plain.range);

  const { w } = field(kit('pistol', 'bounce'));
  shootAt(w, 9, 5);
  const first = w.shots[0].id;
  while (w.shots[0]?.id === first) step(w, []);
  assert.deepEqual(w.shots.map((s) => [s.x, s.y, s.hop, s.hops]), [[11, 5, true, 0]]);
  land(w);
  assert.ok(w.blasts.has(5 * w.wide + 12));
  assert.equal(w.shots.length, 0, 'it bounces once');
  for (const id of [...Object.keys(GUNS), ...Object.keys(AMMO)]) assert.ok((GUNS[id] ?? AMMO[id]).about.length > 10);
});

test('the corners of a round splash join up, and walls keep them dry', () => {
  const { w, put } = field();
  const cells = reach(w, 5, 5, { splash: 2, round: true });
  const sides = (x, y) => cells.find((c) => c.x === x && c.y === y)?.sides;
  assert.equal(sides(4, 4), 2 | 4); // right and down
  assert.equal(sides(5, 4), 15);
  put(5, 4, '#');
  put(4, 5, '#');
  const less = reach(w, 5, 5, { splash: 2, round: true }).map((c) => `${c.x},${c.y}`);
  assert.ok(!less.includes('4,4') && !less.includes('5,3') && less.includes('6,4'));
});

test('water takes hearts, then leaves you alone for a moment, and the last heart is out', () => {
  const { w, p, q } = field();
  splashOn(w, 5, 6, 1);
  assert.deepEqual([p.hearts, p.alive], [HEARTS - 1, true]);
  splashOn(w, 5, 6, 1);
  assert.equal(p.hearts, HEARTS - 1, 'safe right after a hit');
  run(w, [], SAFE);
  const quick = speedOf(p);
  splashOn(w, 5, 5, 1, { cold: true });
  assert.ok(p.hearts === HEARTS - 2 && speedOf(p) < quick);
  run(w, [], COLD);
  assert.equal(speedOf(p), quick);
  splashOn(w, 5, 5, 0, { damage: 2 });
  assert.deepEqual([p.alive, p.by, p.hearts, q.kos], [false, 0, 0, 0], 'your own water gets you too');
  assert.notEqual(w.over, null);
  assert.deepEqual(ranking(w).map((o) => [o.seat, o.place]), [[1, 1], [0, 2]]);

  const other = field();
  other.p.hearts = 1;
  splashOn(other.w, 5, 5, 1);
  assert.deepEqual([other.p.alive, other.p.by, other.q.kos], [false, 1, 1]);
});

test('two directions go diagonally, no faster, and along a wall one of them goes on', () => {
  const { w, p, put } = field();
  run(w, [{ ...still, dir: 1, also: 4 }], 30);
  assert.ok(Math.abs(p.x - p.y) < 1e-9 && p.x < 5);
  assert.ok(Math.abs(Math.hypot(5 - p.x, 5 - p.y) - speedOf(p) / 2) < 1e-6);

  for (let y = 0; y < w.tall; y += 1) put(4, y, '#'); // a wall on the left must not stop the way up
  Object.assign(p, { x: 5, y: 15 });
  run(w, [{ ...still, dir: 4, also: 1 }], 60);
  assert.ok(p.y < 11.2, `${p.y}`);
  assert.ok(p.x > 4.8);

  put(4, 8, '.'); // and the first opening is taken
  run(w, [{ ...still, dir: 4, also: 1 }], 90);
  assert.ok(p.x < 3.5, `went through: ${p.x}, ${p.y}`);
});

test('whoever walks is led to the middle of the cells, no faster than before', () => {
  const { w, p, put } = field();
  const walk = (dir, also, ticks) => {
    for (let i = 0; i < ticks; i += 1) {
      const [x, y] = [p.x, p.y];
      move(w, p, dir, also);
      assert.ok(Math.hypot(p.x - x, p.y - y) <= speedOf(p) / 60 + 1e-9);
    }
  };
  Object.assign(p, { x: 5, y: 5.45 });
  walk(2, 0, 20);
  assert.ok(Math.abs(p.y - 5) < 1e-9 && p.x > 6, `straight: ${p.x}, ${p.y}`);
  Object.assign(p, { x: 5.3, y: 5 });
  walk(2, 3, 30);
  assert.ok(Math.abs(p.x - p.y) < 1e-9 && p.x > 6, `diagonal: ${p.x}, ${p.y}`);

  put(12, 5, '#');
  Object.assign(p, { x: 10, y: 5.2 });
  walk(2, 0, 60);
  assert.deepEqual([p.x, p.y].map((v) => Math.round(v * 1e6) / 1e6), [11, 5]); // against a wall: right in the middle
});

test('pushing in any directions never ends inside a wall or outside the map', () => {
  const random = seeded(8);
  for (const map of Object.keys(MAPS)) {
    const w = createWorld({ map, kits: two(), random });
    const p = w.players[0];
    let dir = 1;
    let also = 0;
    const seen = new Set();
    for (let i = 0; i < 6000; i += 1) {
      if (i % 25 === 0) { dir = 1 + Math.floor(random() * 4); also = Math.floor(random() * 5); }
      if (i % 60 === 0) w.grid = w.grid.map((c) => (c === 'x' && random() < 0.1 ? '.' : c));
      move(w, p, dir, also);
      for (const dx of [-0.23, 0.23]) for (const dy of [-0.23, 0.23]) assert.ok(!'#x'.includes(at(w, Math.round(p.x + dx), Math.round(p.y + dy))));
      seen.add(`${Math.round(p.x)},${Math.round(p.y)}`);
    }
    assert.ok(seen.size > 20, `${map}: got around ${seen.size} cells`);
  }
});

test('walking into a boulder corner glides cleanly around into an adjacent opening', () => {
  // Single open lane beside a wall corner: glides around even from dead center of the corner tile
  const { w, p, put } = field();
  put(6, 4, '#');
  put(6, 5, '#');
  Object.assign(p, { x: 5, y: 5 });
  run(w, [{ ...still, dir: 2 }], 40);
  assert.ok(p.x > 6.5 && Math.abs(p.y - 6) < 0.1, `single-side corner glide: ${p.x}, ${p.y}`);

  // Standalone pillar with both sides open: slight offset (>= 0.08) glides around it
  const b = field();
  b.put(6, 5, '#');
  Object.assign(b.p, { x: 5, y: 5.12 });
  run(b.w, [{ ...still, dir: 2 }], 40);
  assert.ok(b.p.x > 6.5 && Math.abs(b.p.y - 6) < 0.1, `pillar glide: ${b.p.x}, ${b.p.y}`);
});

test('the tide comes in, drowns who stays outside, and the game always ends', () => {
  const { w, p, q } = field();
  Object.assign(q, { x: 10, y: 10 });
  Object.assign(p, { x: 0, y: 4, safe: 1e6 });
  w.tick = TIDE.start * 60;
  run(w, [], TIDE.every * 60 + 1);
  assert.equal(at(w, 0, 0), '~');
  assert.deepEqual([p.alive, p.by], [false, -1]);

  const other = field().w;
  Object.assign(other.players[0], { x: 10, y: 10, kos: 2 });
  Object.assign(other.players[1], { x: 11, y: 10 });
  while (other.over === null && seconds(other) < 400) step(other, []);
  assert.ok(seconds(other) < 260);
  assert.equal(ranking(other)[1].place, 2, 'more knockouts win');
});

test('a packed world plays on like the first', () => {
  const kits = [kit('bazooka', 'wide', 'ice'), kit('blaster', 'bounce'), kit('bowler', 'crush'), kit('mortar', 'quick', 'long')];
  const w = createWorld({ map: 'factory', kits, random: seeded(5) });
  const bots = w.players.map((_, i) => createArcadeBot(i / (SOLO - 1), seeded(i + 1)));
  while (seconds(w) < 9 || !w.shots.length) step(w, bots.map((b, i) => b(w, i)));
  const copy = Object.assign(unpack(JSON.parse(JSON.stringify(pack(w)))), unpackBoard(JSON.parse(JSON.stringify(packBoard(w)))));
  const sent = new Map([...w.walls].map(([i, { load, ...wall }]) => [i, wall])); // when a turret shoots next stays on the server
  assert.deepEqual([copy.walls, copy.roofs, copy.players.map((p) => p.bricks)], [sent, w.roofs, w.players.map((p) => p.bricks)]);
  copy.grid = [...copy.grid];
  assert.deepEqual(copy.players.map(({ gun, ammo }) => ({ gun, ammo })), kits);
  copy.shots.forEach((s, i) => assert.deepEqual([reach(copy, s.x, s.y, s), s.left, s.rocket], [reach(w, w.shots[i].x, w.shots[i].y, w.shots[i]), w.shots[i].left, w.shots[i].rocket]));
  w.players.forEach((p, i) => {
    for (let n = 0; n < 10; n += 1) { move(w, p, 1 + (i % 4), 1 + ((i + 1) % 4)); move(copy, copy.players[i], 1 + (i % 4), 1 + ((i + 1) % 4)); }
    assert.ok(Math.hypot(p.x - copy.players[i].x, p.y - copy.players[i].y) < 0.01);
  });
});

test('better bots bring more, and hit more', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const [weak, strong] = [botKit(0.1, seeded(seed)), botKit(1, seeded(seed))];
    assert.deepEqual(weak, kit());
    assert.ok(GUNS[strong.gun] && new Set(strong.ammo).size === 2 && strong.ammo.every((a) => AMMO[a]));
  }
  let better = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const random = seeded(seed);
    const w = createWorld({ map: 'ice', kits: two(), random });
    const bots = [createArcadeBot(1, random), createArcadeBot(0.1, random)];
    while (w.over === null) step(w, bots.map((b, i) => b(w, i)));
    better += ranking(w)[0].seat === 0 ? 1 : 0;
  }
  assert.ok(better >= 9, `the strong bot won ${better} of 12`);
});

for (const map of Object.keys(MAPS)) {
  test(`bots play whole games on ${map}`, () => {
    const seats = isSiege(map) ? SEATS : SOLO;
    const games = 5;
    let early = 0; // how many are still in after 12 seconds
    for (let seed = 1; seed <= games; seed += 1) {
      const random = seeded(seed);
      const skills = Array.from({ length: seats }, () => random());
      const w = createWorld({ map, teams: isSiege(map), kits: skills.map((s) => botKit(s, random)), random });
      const blocks = w.grid.filter((c) => c === 'x').length;
      const bots = skills.map((s) => createArcadeBot(s, random));
      while (w.over === null) {
        step(w, bots.map((b, i) => b(w, i)));
        for (const p of w.players) if (p.alive) assert.ok(!'#x'.includes(at(w, Math.round(p.x), Math.round(p.y))));
        if (w.tick === 12 * 60) early += w.players.filter((p) => p.alive).length;
      }
      assert.ok(seconds(w) > 10 && seconds(w) < 200, `${seconds(w)}`);
      assert.ok(w.grid.filter((c) => c === 'x').length < blocks * (isCrown(map) ? 1 : 0.8)); // there they fight over the middle
    }
    assert.ok(early / games >= seats * 0.65, `bots fall too early: ${early / games}`);
  });
}

test('once every person is out, the bots finish the game quickly', () => {
  const sent = [];
  const room = new ArcadeRoom({ code: 'TEST', send: (_, m) => sent.push(m) });
  room.join({ close() {} }, {});
  room.bots.fill('normal', 1, SOLO);
  room.start();
  room.world.tick = 0;
  Object.assign(room.world.players[0], { alive: false, outAt: 0, by: 0 });
  let ticks = 0;
  while (room.world && ticks < 60 * 20) { room.tick(Date.now()); ticks += 1; }
  assert.ok(ticks <= 60 * 14.5, `took ${ticks / 60} s`);
  assert.equal(room.result.order.at(-1).seat, 0);
});

test('the host adds bots by slot, goes through their levels, and they make way for people', () => {
  let news;
  const room = new ArcadeRoom({ code: 'TEST', send: (_, m) => { if (m.t === 'arcadeLobby') news = m; } });
  const [ann, bob] = [{ close() {} }, { close() {} }];
  const slot = (ws, seat) => room.onMessage(ws, { t: 'slot', seat });
  const bots = () => news.players.filter((p) => p?.bot);
  room.join(ann, { name: 'Ann' });
  assert.equal(news.players.filter(Boolean).length, 1);
  room.onMessage(ann, { t: 'start' });
  assert.equal(news.phase, 'lobby'); // nobody to play against
  const seen = [];
  for (let i = 0; i < 5; i += 1) { slot(ann, 3); seen.push(news.players[3]?.level ?? null); }
  assert.deepEqual(seen, [...Object.keys(LEVELS), 'random', null]);
  for (const bad of [0, -1, SOLO, SEATS, 1.5, '2', undefined]) slot(ann, bad); // Ann's own seat, and nonsense
  assert.equal(bots().length, 0);

  slot(ann, 1);
  room.join(bob, { name: 'Bob' });
  assert.deepEqual([bob.seat, news.players[1].bot], [2, true]); // an empty seat before a bot's
  slot(bob, 3); // not the host
  slot(ann, 2); // Bob's seat
  assert.equal(bots().length, 1);
  room.leave(bob);
  for (let i = 1; i < SOLO; i += 1) if (!news.players[i]) slot(ann, i);
  assert.equal(new Set(bots().map((p) => p.name)).size, SOLO - 1);
  room.join(bob, { name: 'Bob' });
  assert.equal(bots().length, SOLO - 2); // full of bots: one makes way
  room.leave(bob);
  slot(ann, bob.seat);

  const names = new Set();
  for (let i = 0; i < 6; i += 1) {
    const listed = bots().map((p) => p.name);
    assert.equal(listed.length, SOLO - 1); // they stay for the next game, with new names
    room.onMessage(ann, { t: 'start' });
    slot(ann, 1); // not during a game
    assert.deepEqual(bots().map((p) => p.name), listed);
    room.finish();
    assert.deepEqual(news.result.order.filter((o) => o.seat !== 0).map((o) => o.name).sort(), [...listed].sort());
    names.add(listed.join());
  }
  assert.ok(names.size > 3);
});

test('whoever opens the link during a game plays on for a bot', () => {
  const room = new ArcadeRoom({ code: 'TEST', send: () => {} });
  const [ann, bob] = [{ close() {} }, { close() {} }];
  room.join(ann, {});
  room.onMessage(ann, { t: 'slot', seat: 3 });
  room.start();
  room.join(bob, {});
  assert.equal(bob.seat, 3);
});

test('moves that arrive late all count once, and nobody walks faster by sending more', () => {
  const room = new ArcadeRoom({ code: 'TEST', send: () => {} });
  const ws = { close() {} };
  room.join(ws, {});
  room.bots.fill('normal', 1, SOLO);
  room.start();
  Object.assign(room.world, { tick: 0, wide: 21, tall: 21, grid: Array(21 * 21).fill('.') });
  const p = room.world.players[0];
  Object.assign(p, { x: 0, y: 0, safe: 1e6 });
  let n = 0;
  const say = (count) => { for (let i = 0; i < count; i += 1) { n += 1; room.onMessage(ws, { t: 'act', n, d: 2, b: 0 }); } };
  const tick = (count) => { for (let i = 0; i < count; i += 1) room.tick(Date.now()); };
  const far = (moves) => moves * speedOf(p) / 60;
  tick(10); // nothing arrives
  assert.equal(p.x, 0);
  say(10); // then all at once
  tick(5);
  assert.ok(Math.abs(p.x - far(10)) < 1e-6, `${p.x}`);
  assert.equal(room.seats[0].ack, 10);
  const start = p.x;
  for (let i = 0; i < 60; i += 1) { say(3); tick(1); }
  assert.ok(p.x - start <= far(60 + 15) + 1e-6, `${p.x - start}`);
});

test('chat and moves are cleaned', () => {
  assert.equal(cleanChat('  hi\n\u0000there\u202e  <b>you</b> '), 'hi there <b>you</b>');
  assert.equal(cleanChat(' \n '), '');
  assert.equal(cleanChat({}), '');
  assert.equal([...cleanChat('😀'.repeat(300))].length, 140);
  assert.equal(readAct({ n: 1, d: 5, b: 0 }), null);
  assert.equal(readAct({ n: 1, d: 1.5, b: 0 }), null);
  assert.equal(readAct({ n: -1, d: 1, b: 0 }), null);
  assert.equal(readAct({ n: 1, d: 1, e: 9, b: 0 }), null);
  assert.deepEqual(readAct({ n: 2, d: 4, b: 1, x: 3.5, y: 2 }), { n: 2, input: { dir: 4, also: 0, dash: 0, aim: { x: 3.5, y: 2 }, target: -1, fire: 1, build: '' } });
  assert.deepEqual([2, 3, 4, 5, 'wall'].map((b) => readAct({ n: 2, d: 0, b, x: 1, y: 1 }).input).map((i) => [i.build, i.fire]), [['wall', 0], ['roof', 0], ['turret', 0], ['', 0], ['', 0]]);
  for (const bad of [{}, { x: 1 }, { x: '1', y: 2 }, { x: 1e9, y: 0 }, { x: null, y: null }]) assert.deepEqual(readAct({ n: 2, d: 0, b: 1, ...bad }).input, { dir: 0, also: 0, dash: 0, aim: null, target: -1, fire: 0, build: '' });
  assert.equal(readAct({ n: 2, d: 4, e: 1, b: 0 }).input.also, 1);
});

// ---------- building and Core Siege ----------

const buildAt = (w, build, x, y, seat = 0) => step(w, Object.assign([], { [seat]: { ...still, build, aim: x === undefined ? null : { x, y } } }));

test('boxes leave bricks, which you pick up until your hands are full', () => {
  const { w, p, put } = field();
  put(9, 5, 'x');
  w.random = () => 0;
  splashOn(w, 9, 5, 1);
  assert.equal(at(w, 9, 5), 'b');
  p.bricks = 0;
  Object.assign(p, { x: 9, y: 5 });
  step(w, []);
  assert.deepEqual([p.bricks, at(w, 9, 5)], [1, '.']);
  put(9, 5, 'b');
  p.bricks = BRICKS.most;
  step(w, []);
  assert.deepEqual([p.bricks, at(w, 9, 5)], [BRICKS.most, 'b']);
});

test('a tough box takes three hits, and a rocket counts double', () => {
  const { w, put } = field();
  for (const [damages, after] of [[[1], '2'], [[1, 1], '1'], [[1, 1, 1], '.'], [[2], '1'], [[2, 2], '.']]) {
    put(12, 12, '3');
    w.random = () => 0.99;
    for (const damage of damages) splashOn(w, 12, 12, 1, { damage });
    assert.equal(at(w, 12, 12), after);
  }
});

test('a wall costs a brick, stops rivals and water, lets its own side through and breaks after two hits', () => {
  const { w, p, q } = field();
  p.bricks = 2;
  buildAt(w, 'wall', 6, 5);
  assert.deepEqual([p.bricks, w.walls.get(5 * w.wide + 6)], [1, { owner: 0, hits: BUILDS.wall.hits }]);
  buildAt(w, 'wall', 6, 5);
  assert.equal(p.bricks, 1, 'one is there already');
  Object.assign(q, { x: 8, y: 5 });
  run(w, [null, { ...still, dir: 4 }], 60);
  assert.equal(Math.round(q.x), 7, 'a rival stops in front of it');
  Object.assign(q, { x: 18, y: 18 });
  run(w, [{ ...still, dir: 2 }], 60);
  assert.ok(p.x > 7, 'its owner walks through');
  Object.assign(p, { x: 3, y: 12 });
  assert.ok(!splashOf(w, { x: 7, y: 5, splash: 2 }).some((c) => c.x < 6), 'no water behind it');
  splashOn(w, 7, 5, 0);
  assert.equal(w.walls.size, 1, 'your own water does not harm it');
  splashOn(w, 7, 5, 1);
  splashOn(w, 7, 5, 1);
  assert.equal(w.walls.size, 0);
});

test('nobody builds on a rival, on a box, too far away or without bricks', () => {
  const { w, p, q, put } = field();
  p.bricks = 6;
  Object.assign(q, { x: 6, y: 5 });
  put(5, 6, 'x');
  buildAt(w, 'wall', 6, 5);
  buildAt(w, 'wall', 5, 6);
  buildAt(w, 'roof', 5, 6);
  assert.deepEqual([w.walls.size, w.roofs.size, p.bricks], [0, 0, 6]);
  buildAt(w, 'wall', 5, 0); // as near to it as the arm reaches
  assert.deepEqual([...w.walls.keys()], [3 * w.wide + 5]);
  p.bricks = BUILDS.roof.cost - 1;
  buildAt(w, 'roof');
  assert.equal(w.roofs.size, 0);
});

test('a roof takes one whole shot from above, but not water from the side', () => {
  const { w, p } = field();
  p.bricks = 3;
  buildAt(w, 'roof'); // over yourself
  assert.deepEqual([p.bricks, [...w.roofs.keys()]], [0, [5 * w.wide + 5]]);
  splashOn(w, 5, 5, 1);
  assert.deepEqual([w.roofs.size, p.hearts, w.blasts.size], [0, HEARTS, 0]);
  p.bricks = 3;
  buildAt(w, 'roof');
  splashOn(w, 6, 5, 1);
  assert.deepEqual([w.roofs.size, p.hearts], [1, HEARTS - 1]);
});

/** A siege after the countdown, with nobody near the middle. */
function siege(map = 'castle') {
  const w = createWorld({ map, teams: true, kits: six(), random: seeded(4) });
  w.tick = 0;
  return w;
}
const towerCell = (w, team) => { const i = w.grid.findIndex((c, n) => c === 'C' && towerAt(w, n % w.wide, Math.floor(n / w.wide)) === team); return [i % w.wide, Math.floor(i / w.wide)]; };

test('solo and team games have their own maps, and each team starts at its own tower', () => {
  assert.ok(mapsFor('teams').length === 4 && mapsFor('teams').every(isSiege) && mapsFor('crown').length === 2);
  assert.deepEqual(['solo', 'crown', 'teams'].flatMap(mapsFor).sort(), Object.keys(MAPS).sort());
  for (const map of mapsFor('teams')) {
    for (let seed = 1; seed < 9; seed += 1) {
      const w = createWorld({ map, teams: true, kits: six(), random: seeded(seed) });
      w.players.forEach((p, seat) => assert.equal(p.x < w.wide / 2, w.left === teamOf(seat)));
      w.grid.forEach((c, i) => assert.equal(c, w.grid[Math.floor(i / w.wide) * w.wide + w.wide - 1 - (i % w.wide)], 'the same for both teams'));
    }
  }
});

test('only rivals harm a tower, a rush doubles it, and the team whose tower falls loses', () => {
  const w = siege();
  const [x, y] = towerCell(w, 1);
  splashOn(w, x, y, 4);
  assert.equal(w.cores[1].hearts, SIEGE.hearts, 'their own team');
  splashOn(w, x, y, 0);
  splashOn(w, x, y, 0);
  assert.equal(w.cores[1].hearts, SIEGE.hearts - 1, 'three bombs of one shot count once');
  run(w, [], 30);
  w.tick = Math.round(SIEGE.rush / DT);
  splashOn(w, x, y, 0, { damage: 2 });
  assert.equal(w.cores[1].hearts, SIEGE.hearts - 5);
  run(w, [], 30);
  w.cores[1].hearts = 1;
  splashOn(w, x, y, 0);
  assert.equal(w.over, w.tick);
  assert.deepEqual([...sidesLeft(w)], [0]);
  assert.deepEqual(ranking(w).map((o) => [teamOf(o.seat), o.place]), [[0, 1], [0, 1], [0, 1], [1, 2], [1, 2], [1, 2]]);
});

test('a roof on your own tower takes a shot, and nobody can put one on the other', () => {
  const w = siege();
  const [x, y] = towerCell(w, 0);
  const near = [y - 1, y + 1].find((n) => '.b'.includes(at(w, x, n)));
  for (const seat of [0, 3]) Object.assign(w.players[seat], { bricks: 3, x: seat ? x + 1 : x, y: near });
  buildAt(w, 'roof', x, y, 3);
  assert.equal(w.roofs.size, 0);
  buildAt(w, 'roof', x, y, 0);
  assert.equal(w.roofs.size, 1);
  splashOn(w, x, y, 3);
  assert.deepEqual([w.roofs.size, w.cores[0].hearts], [0, SIEGE.hearts]);
});

test('in a siege you come back at your tower, there is no tide, and time decides by hearts', () => {
  const w = siege('volcano');
  const p = w.players[0];
  const { home } = p;
  Object.assign(p, { x: 9, y: 9, hearts: 1, bricks: 6 });
  splashOn(w, 9, 9, 3);
  assert.deepEqual([p.alive, w.players[3].kos, w.over], [false, 1, null]);
  for (const seat of [1, 2]) Object.assign(w.players[seat], { alive: false, back: 9999 }); // a whole team out does not end it
  run(w, [], Math.round(SIEGE.back / DT) + 1);
  assert.deepEqual([p.alive, p.hearts, p.bricks, [p.x, p.y]], [true, HEARTS, BRICKS.start, home]);
  assert.ok(p.safe > 0);
  w.tick = Math.round(SIEGE.time / DT) - 3;
  assert.equal(tideNow(w).rings, 0);
  w.cores[0].hearts -= 1;
  run(w, [], 5);
  assert.ok(w.over !== null && !w.grid.includes('~'));
  assert.deepEqual([...new Set(ranking(w).filter((o) => o.place === 1).map((o) => teamOf(o.seat)))], [1]);
});

test('a rolling bomb smashes boxes, goes under a roof and stops at a rival; a mortar needs distance and breaks roofs', () => {
  const { w, p, q: foe, put } = field(kit('bowler'));
  w.random = () => 0.99;
  put(7, 5, 'x');
  Object.assign(foe, { x: 9, y: 5, hearts: HEARTS });
  w.roofs.set(5 * w.wide + 9, { owner: foe.seat, hits: 1 });
  shootAt(w, 12, 5);
  land(w);
  assert.deepEqual([at(w, 7, 5), foe.hearts, w.roofs.size, p.hearts], ['.', HEARTS - 2, 1, HEARTS]);
  put(7, 5, '3');
  run(w, [], 200);
  assert.equal(landings(w, p, { x: 12, y: 5 })[0].x, 7, 'iron bands stop it');

  const m = field(kit('mortar'));
  assert.equal(landings(m.w, m.p, { x: 6, y: 5 })[0].x, 5 + GUNS.mortar.near);
  Object.assign(m.q, { x: 11, y: 5 });
  m.w.roofs.set(5 * m.w.wide + 11, { owner: m.q.seat, hits: 1 });
  shootAt(m.w, 11, 5);
  land(m.w);
  assert.deepEqual([m.w.roofs.size, m.q.hearts], [0, HEARTS - 2]);
});

test('a rapid shot is weak against walls, Wall Breaker is strong, Lucky Bricks always finds one, Second Wind heals', () => {
  const hit = (...gear) => {
    const { w } = field(kit(...gear));
    const i = 5 * w.wide + 8;
    w.walls.set(i, { owner: 1, hits: 2 });
    shootAt(w, 8, 5);
    land(w);
    return w.walls.get(i)?.hits ?? 0;
  };
  assert.deepEqual([hit('rapid'), hit('pistol'), hit('pistol', 'crush')], [1.5, 1, 0]);
  const { w, p, q: foe, put } = field(kit('pistol', 'lucky', 'heart'));
  w.random = () => 0.99;
  put(8, 5, 'x');
  shootAt(w, 8, 5);
  land(w);
  assert.equal(at(w, 8, 5), 'b');
  Object.assign(p, { hearts: 2 });
  Object.assign(foe, { x: 5, y: 8, hearts: 1 });
  splashOn(w, 5, 8, p.seat);
  assert.deepEqual([foe.alive, p.hearts], [false, 3]);
});

test('a turret shoots at rivals nearby, everyone has one, and it goes with its builder', () => {
  const { w, p, q: foe } = field();
  p.bricks = BRICKS.most;
  buildAt(w, 'turret', 6, 5);
  assert.deepEqual([w.walls.size, p.bricks], [1, BRICKS.most - BUILDS.turret.cost]);
  p.bricks = BRICKS.most;
  buildAt(w, 'turret', 5, 6);
  assert.equal(w.walls.size, 1, 'one at a time');
  run(w, [], 120);
  assert.equal(w.shots.length, 0, 'nobody near');
  Object.assign(foe, { x: 9, y: 5, hearts: HEARTS });
  run(w, [], 60);
  assert.deepEqual([foe.hearts, p.hearts], [HEARTS - 1, HEARTS]);
  Object.assign(p, { hearts: 1 });
  splashOn(w, p.x, p.y, foe.seat);
  assert.deepEqual([p.alive, w.walls.size], [false, 0]);
});

test('the chest pays the team that opens it, and comes back', () => {
  const w = siege();
  const [mx, my] = [(w.wide - 1) / 2, (w.tall - 1) / 2];
  w.tick = Math.round(CHEST.first / DT) + 1;
  run(w, [], 2);
  assert.deepEqual([at(w, mx, my), w.chest], ['T', CHEST.hits]);
  w.players[3].bricks = 1;
  for (let i = 0; i < CHEST.hits; i += 1) splashOn(w, mx, my, 3);
  assert.deepEqual([at(w, mx, my), w.chest, w.chests, w.players[3].bricks], ['.', 0, [0, 1], 1 + CHEST.bricks]);
  run(w, [], 60);
  assert.equal(w.chest, 0);
  w.tick = Math.round((CHEST.first + CHEST.every) / DT) + 1;
  run(w, [], 2);
  assert.equal(w.chest, CHEST.hits);
});

test('on Crown Hill the first in the middle is king until they leave, and enough seconds win', () => {
  const w = createWorld({ map: 'palace', kits: four(), random: seeded(3) });
  const [mx, my] = [(w.wide - 1) / 2, (w.tall - 1) / 2];
  const [p, q] = w.players;
  w.tick = 0;
  Object.assign(p, { x: mx, y: my });
  run(w, [], 60);
  assert.deepEqual([w.crown.king, pointsOf(w, 0)], [-1, 0], 'not open yet');
  w.tick = Math.round(CROWN.open / DT);
  run(w, [], 60);
  Object.assign(q, { x: mx + 1, y: my });
  run(w, [], 60);
  assert.deepEqual([w.crown.king, pointsOf(w, 0), pointsOf(w, 1)], [0, 2, 0], 'who comes later has to push them out');
  Object.assign(p, { hearts: 1, safe: 0 });
  splashOn(w, mx - 1, my, 1);
  assert.deepEqual([p.alive, w.crown.king, w.over], [false, 1, null]);
  run(w, [], Math.round(CROWN.back / DT) + 1);
  assert.deepEqual([p.alive, [p.x, p.y]], [true, p.home]);
  w.crown.points[1] = Math.round(CROWN.points / DT) - 1;
  run(w, [], 2);
  assert.notEqual(w.over, null);
  assert.deepEqual([ranking(w)[0].seat, ranking(w)[0].place, ranking(w)[0].points], [1, 1, CROWN.points]);
  assert.deepEqual(unpack(pack(w)).crown, w.crown);
});

test('boxes grow back, but never on someone, on a wall, or beyond their share', () => {
  const w = createWorld({ map: 'town', kits: four(), random: seeded(2) });
  w.tick = 0;
  for (const p of w.players) p.safe = 1e9;
  for (const i of w.boxes) w.grid[i] = '.';
  const kept = w.boxes.find((i) => !w.players.some((p) => Math.hypot(p.x - (i % w.wide), p.y - Math.floor(i / w.wide)) < 3));
  w.walls.set(kept, { owner: 0, hits: 2 });
  run(w, [], Math.round(80 / DT));
  const grown = w.boxes.filter((i) => isBox(w.grid[i]));
  assert.ok(grown.length >= Math.floor(w.boxes.length * 0.5) && grown.length <= w.boxes.length * 0.6 + 1);
  assert.ok(!isBox(w.grid[kept]));
  for (const p of w.players) assert.ok(grown.every((i) => Math.hypot(p.x - (i % w.wide), p.y - Math.floor(i / w.wide)) >= 2.5));
});

test('bots win and lose a siege, and neither end of the map is better', () => {
  let left = 0;
  const games = 16;
  for (let n = 0; n < games; n += 1) {
    const random = seeded(500 + n * 7919);
    const half = [0, 1, 2].map(() => 0.4 + random() * 0.6);
    const kits = half.map((k) => botKit(k, random));
    const w = createWorld({ map: mapsFor('teams')[n % 4], teams: true, kits: [...kits, ...kits], random });
    const bots = [...half, ...half].map((k) => createArcadeBot(k, random));
    while (w.over === null) step(w, bots.map((b, i) => b(w, i)));
    assert.ok(seconds(w) > 40 && w.cores.some((c) => c.hearts < SIEGE.hearts));
    if (ranking(w)[0].place === 1 && teamOf(ranking(w)[0].seat) === w.left) left += 1;
  }
  assert.ok(left >= 2 && left <= games - 2, `${left} of ${games} from the left`);
});

// ---------- the room ----------

let server;
before(async () => { server = await startServer({ port: 0 }); });
after(() => server.close());

async function player(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const last = {};
  const lines = [];
  const waiting = new Set();
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    last[m.t] = m;
    if (m.t === 'arcadeChat') { if (m.all) lines.length = 0; lines.push(...m.lines); }
    waiting.forEach((f) => f());
  });
  await new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail); });
  const say = (m) => ws.send(JSON.stringify(m));
  say(first);
  const until = (check) => new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`Timed out: ${check}`)), 5000);
    const f = () => { if (check(last, lines)) { clearTimeout(timer); waiting.delete(f); ok(last); } };
    waiting.add(f);
    f();
  });
  return { ws, last, lines, say, until };
}

test('lobby: only the host picks map and bots, everyone can chat', async () => {
  const ann = await player({ t: 'arcade', name: 'Ann' });
  const { code } = (await ann.until((l) => l.arcadeRoom)).arcadeRoom;
  ann.say({ t: 'chat', text: 'anyone here?' });
  await ann.until((_, lines) => lines.some((l) => l.text === 'anyone here?'));
  const bob = await player({ t: 'arcadeJoin', code, name: 'Bob', key: 'nonsense' });
  await bob.until((l, lines) => l.arcadeLobby && lines.some((x) => x.name === 'Ann' && x.text === 'anyone here?')); // older lines too

  bob.say({ t: 'map', map: 'ice' });
  bob.say({ t: 'slot', seat: 3 });
  bob.say({ t: 'start' });
  bob.say({ t: 'chat', text: '<img src=x> yes' });
  await ann.until((l, lines) => l.arcadeLobby.players[1]?.gun === 'pistol' && lines.some((x) => x.name === 'Bob' && x.text === '<img src=x> yes'));
  assert.deepEqual([ann.last.arcadeLobby.map, ann.last.arcadeLobby.players.filter(Boolean).length, ann.last.arcadeLobby.phase], ['town', 2, 'lobby']);

  ann.say({ t: 'map', map: 'constructor' });
  ann.say({ t: 'map', map: 'forest' });
  await bob.until((l) => l.arcadeLobby.map === 'forest' && l.arcadeLobby.players.filter(Boolean).length === 2);

  for (let i = 0; i < 8; i += 1) bob.say({ t: 'chat', text: `spam ${i}` });
  await bob.until((_, lines) => lines.some((l) => /too fast/.test(l.text)));
  assert.ok(!ann.lines.some((l) => l.text === 'spam 7'));

  ann.say({ t: 'start' });
  await bob.until((l) => l.arcadeState && l.arcadeGrid && l.arcadeLobby.phase === 'play');
  assert.equal(bob.last.arcadeState.players.filter(Boolean).length, 2);
  assert.deepEqual([bob.last.arcadeGrid.wide, bob.last.arcadeGrid.tall], Object.values(sizeOf('forest')));
  [ann, bob].forEach((p) => p.ws.close());
});

test('players say they are ready, others see who is typing, and lines carry a time', async () => {
  const ann = await player({ t: 'arcade', name: 'Ann' });
  const { code } = (await ann.until((l) => l.arcadeRoom)).arcadeRoom;
  const bob = await player({ t: 'arcadeJoin', code, name: 'Bob' });
  await bob.until((l) => l.arcadeLobby);
  bob.say({ t: 'typing' });
  bob.say({ t: 'ready', on: true });
  await ann.until((l) => l.arcadeTyping?.seat === 1 && l.arcadeLobby.players[1]?.ready);
  assert.equal(bob.last.arcadeTyping, undefined);
  bob.say({ t: 'ready', on: 'no' });
  await ann.until((l) => l.arcadeLobby.players[1].ready === false);
  bob.say({ t: 'ready', on: true });
  bob.say({ t: 'chat', text: 'go' });
  await ann.until((_, lines) => lines.some((l) => l.text === 'go'));
  assert.ok(Math.abs(ann.lines.at(-1).at - Date.now()) < 5000);
  ann.say({ t: 'start' });
  await ann.until((l) => l.arcadeLobby.phase === 'play' && l.arcadeLobby.players[1].ready === false);
  [ann, bob].forEach((p) => p.ws.close());
});

test('a random map and emotes', async () => {
  const ann = await player({ t: 'arcade', name: 'Ann' });
  const { code } = (await ann.until((l) => l.arcadeRoom)).arcadeRoom;
  const bob = await player({ t: 'arcadeJoin', code });
  await bob.until((l) => l.arcadeLobby);
  ann.say({ t: 'emote', i: 0 }); // no game yet
  ann.say({ t: 'map', map: 'random' });
  await bob.until((l) => l.arcadeLobby.map === 'random');
  ann.say({ t: 'start' });
  await bob.until((l) => l.arcadeState);
  assert.ok(Object.hasOwn(MAPS, bob.last.arcadeGrid.map));
  assert.equal(bob.last.arcadeEmote, undefined);
  ann.say({ t: 'emote', i: 9 });
  ann.say({ t: 'emote', i: 2 });
  ann.say({ t: 'emote', i: 3 }); // too soon after the last one
  ann.say({ t: 'chat', text: 'done' });
  await bob.until((_, lines) => lines.some((l) => l.text === 'done'));
  assert.deepEqual(bob.last.arcadeEmote, { t: 'arcadeEmote', seat: 0, i: 2 });
  [ann, bob].forEach((p) => p.ws.close());
});

test('four people play; a fifth is refused; a lost player comes back; the host seat moves on', async () => {
  const host = await player({ t: 'arcade' });
  const { code } = (await host.until((l) => l.arcadeRoom)).arcadeRoom;
  const others = await Promise.all(Array.from({ length: SOLO - 1 }, () => player({ t: 'arcadeJoin', code })));
  await host.until((l) => l.arcadeLobby?.players.slice(0, SOLO).every((p) => p && !p.bot));
  const fifth = await player({ t: 'arcadeJoin', code });
  assert.match((await fifth.until((l) => l.error)).error.message, /full/);
  host.say({ t: 'start' });
  await Promise.all(others.map((p) => p.until((l) => l.arcadeState)));

  const mine = others[2].last.arcadeRoom;
  others[2].say({ t: 'act', n: 7, d: 2, b: 1 });
  await others[2].until((l) => l.arcadeState.acks[mine.seat] === 7);
  others[2].ws.close();
  await host.until((l) => l.arcadeLobby.players[mine.seat].bot);
  const back = await player({ t: 'arcadeJoin', code, token: mine.token });
  assert.equal((await back.until((l) => l.arcadeGrid && l.arcadeState)).arcadeRoom.seat, mine.seat);

  const first = host.last.arcadeLobby.host;
  host.ws.close();
  await back.until((l) => l.arcadeLobby.host !== first);
  [fifth, back, ...others].forEach((p) => p.ws.close());
});

test('after a game everyone is back in the lobby with a result and can start again', async () => {
  const a = await player({ t: 'arcade', name: 'Ann' });
  const { code } = (await a.until((l) => l.arcadeRoom)).arcadeRoom;
  for (let seat = 1; seat < SOLO; seat += 1) a.say({ t: 'slot', seat });
  a.say({ t: 'start' });
  await a.until((l) => l.arcadeState);
  const { world } = server.rooms.get(code);
  world.tick = 1;
  world.players.forEach((p, i) => { if (i && p) Object.assign(p, { alive: false, outAt: 1, by: 0 }); });
  const { result, phase, players } = (await a.until((l) => l.arcadeLobby.result)).arcadeLobby;
  assert.deepEqual([phase, result.winner, result.order[0].name, players[0].wins, result.order.length], ['lobby', 0, 'Ann', 1, SOLO]);
  a.say({ t: 'start' });
  await a.until((l) => l.arcadeLobby.phase === 'play' && l.arcadeState.tick < -COUNTDOWN / 2);
  a.ws.close();
});
