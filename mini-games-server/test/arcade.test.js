import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { createArcadeBot } from '../../public/games/shared/arcade-bot.js';
import {
  BLAST, COUNTDOWN, DT, FLY, FUSE, LEVELS, LIMITS, MAPS, POCKETS, SEATS, SHIELD, TIDE, at, beltAt, bubbleAt, canSee, createWorld, groundOf, move, pack, ranking, seconds, sizeOf, spawnsOf, speedOf, step, unpack,
} from '../../public/games/shared/arcade.js';
import { ArcadeRoom, cleanChat, readAct } from '../arcade-room.js';
import { startServer } from '../server.js';
import { seeded } from './seeded.js';

const still = { dir: 0, bubble: 0, use: 0 };
const run = (w, inputs, ticks) => { for (let i = 0; i < ticks; i += 1) step(w, inputs); };

/** An empty 21 by 21 floor without walls. Player 0 stands at 5,5 and player 1 far away. */
function field(pocket = 'shield') {
  const w = createWorld({ map: 'town', pockets: [pocket, 'shield'], random: seeded(3) });
  Object.assign(w, { size: 21, grid: Array(21 * 21).fill('.'), tick: 0 });
  Object.assign(w.players[0], { x: 5, y: 5 });
  Object.assign(w.players[1], { x: 18, y: 18 });
  return { w, p: w.players[0], q: w.players[1], put: (x, y, c) => { w.grid[y * w.size + x] = c; } };
}
const tap = (w, key, dir = 0) => { step(w, [{ ...still, dir, [key]: 1 }]); step(w, [still]); };

test('every map is square, mirrored and joined up, with room at every start', () => {
  for (const map of Object.keys(MAPS)) {
    const size = sizeOf(map);
    assert.ok(size >= 13 && size <= 19 && size % 2 === 1);
    MAPS[map].quarter.forEach((row) => assert.equal(row.length, MAPS[map].quarter.length, `${map}: ${row}`));
    for (let seed = 1; seed < 6; seed += 1) {
      const w = createWorld({ map, pockets: Array(SEATS).fill('shield'), random: seeded(seed) });
      assert.equal(w.grid.length, size * size);
      const seen = new Set([0]);
      for (const i of seen) {
        const [x, y] = [i % size, Math.floor(i / size)];
        for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (at(w, a, b) !== '#') seen.add(b * size + a);
      }
      assert.equal(seen.size, w.grid.filter((c) => c !== '#').length, `${map} has a closed off part`);
      for (const [x, y] of spawnsOf(size)) {
        assert.equal(at(w, x, y), '.');
        const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => at(w, x + dx, y + dy) === '.');
        assert.ok(ways.some(([dx]) => dx) && ways.some(([, dy]) => dy), `${map} ${x},${y}: no corner to hide behind`);
      }
    }
  }
});

test('corn hides players from afar, also from bots, and belts carry them', () => {
  const corn = createWorld({ map: 'corn', pockets: ['shield', 'shield'], random: seeded(1) });
  const [me, foe] = corn.players;
  Object.assign(foe, { x: 3, y: 2 });
  Object.assign(me, { x: 8, y: 2 });
  assert.equal(canSee(corn, me, foe), false);
  assert.equal(canSee(corn, me, { x: 8, y: 8 }), true);
  assert.equal(canSee(corn, { ...me, x: 4 }, foe), true, 'right beside it');
  assert.equal(canSee(corn, { ...me, alive: false }, foe), true, 'whoever is out sees all');

  for (const map of Object.keys(MAPS)) {
    const size = sizeOf(map);
    const ground = groundOf(map);
    const { grid } = createWorld({ map, pockets: ['shield', 'shield'], random: seeded(2) });
    ground.forEach((c, i) => {
      if (c) assert.equal(grid[i], '.', `${map}: something stands on ${c}`);
      const [x, y] = [i % size, Math.floor(i / size)];
      assert.equal({ '<': '>', '>': '<' }[c] ?? c, ground[y * size + size - 1 - x], `${map} ${x},${y}: not mirrored`);
      assert.equal({ '^': 'v', v: '^' }[c] ?? c, ground[(size - 1 - y) * size + x], `${map} ${x},${y}: not mirrored`);
    });
  }

  const w = createWorld({ map: 'factory', pockets: ['shield', 'shield'], random: seeded(1) });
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
  const places = (n) => createWorld({ map: 'ice', pockets: Array.from({ length: SEATS }, (_, i) => (i < n ? 'dart' : null)) }).players.filter(Boolean).map((p) => `${p.x},${p.y}`);
  assert.equal(new Set(places(SEATS)).size, SEATS);
  assert.ok(places(4).every((p) => ['0,0', '16,16', '16,0', '0,16'].includes(p)));
  assert.ok(['0,0,16,16', '16,16,0,0'].includes(places(2).join()));
});

test('a bubble bursts after 3 seconds, breaks the first block only and sets off other bubbles', () => {
  const { w, p, put } = field();
  put(7, 5, 'x');
  put(8, 5, 'x');
  put(5, 3, '#');
  p.range = 3;
  tap(w, 'bubble');
  assert.ok(bubbleAt(w, 5, 5));
  w.bubbles.push({ id: 99, x: 5, y: 8, owner: 1, range: 1, fuse: 9999, fly: 0, fx: 5, fy: 8 });
  Object.assign(p, { x: 12, y: 12 });
  run(w, [], FUSE - 3);
  assert.equal(w.blasts.size, 0);
  run(w, [], 2);
  assert.ok(w.blasts.size > 0);
  assert.notEqual(at(w, 7, 5), 'x');
  assert.equal(at(w, 8, 5), 'x');
  assert.equal(at(w, 5, 3), '#');
  assert.ok(!w.blasts.has(2 * w.size + 5), 'walls stop the water');
  assert.equal(w.bubbles.length, 0, 'the second bubble went off too');
  assert.ok(w.blasts.has(9 * w.size + 5));
  run(w, [], BLAST + 1);
  assert.equal(w.blasts.size, 0);
});

test('walking into items picks them up, and nothing grows past its limit', () => {
  const { w, p, put } = field();
  const slow = speedOf(p);
  [...'brsgT'].forEach((c, i) => put(6 + i, 5, c));
  run(w, [{ ...still, dir: 2 }], 120);
  assert.deepEqual([p.bubbles, p.range, p.skates, p.gloves, p.ride], [2, 3, 1, true, 'T']);
  assert.equal(at(w, 6, 5), '.');
  assert.ok(speedOf(p) > slow);
  p.ride = 't';
  assert.ok(speedOf(p) < slow);
  p.ride = '';
  for (let i = 0; i < 12; i += 1) for (const c of 'brs') { put(Math.round(p.x), Math.round(p.y), c); step(w, [still]); }
  for (const key of Object.keys(LIMITS)) assert.equal(p[key], LIMITS[key]);
});

test('gloves throw a bubble over one block; without them it stays', () => {
  const { w, p, put } = field();
  put(6, 5, 'x');
  p.dir = 2;
  tap(w, 'bubble');
  tap(w, 'bubble');
  assert.ok(bubbleAt(w, 5, 5));
  p.gloves = true;
  tap(w, 'bubble');
  run(w, [], FLY);
  assert.ok(bubbleAt(w, 7, 5));
  assert.equal(w.bubbles.length, 1);
  assert.equal(at(w, 6, 5), 'x');

  put(9, 5, '#'); // no room to land
  Object.assign(p, { x: 7, y: 5 });
  tap(w, 'bubble');
  assert.ok(bubbleAt(w, 7, 5));
});

test('a turtle takes one hit, a shield takes all, and a bare player is out', () => {
  const { w, p, q } = field();
  const soak = () => { w.bubbles.push({ id: 1, x: 5, y: 6, owner: 1, range: 2, fuse: 1, fly: 0, fx: 5, fy: 6 }); run(w, [], BLAST + 1); };
  p.ride = 't';
  soak();
  assert.deepEqual([p.alive, p.ride], [true, '']);
  run(w, [], 60);
  tap(w, 'use');
  assert.equal(p.pocket, '');
  soak();
  assert.ok(p.alive);
  run(w, [], SHIELD);
  soak();
  assert.deepEqual([p.alive, p.by, q.kos], [false, 1, 1]);
  assert.notEqual(w.over, null);
  assert.deepEqual(ranking(w).map((o) => [o.seat, o.place]), [[1, 1], [0, 2]]);
});

test('the item you bring works once', () => {
  const a = field('dart');
  a.p.dir = 2;
  tap(a.w, 'use');
  assert.equal(a.p.pocket, 'dart', 'nothing to hit, so it is kept');
  a.w.bubbles.push({ id: 1, x: 12, y: 5, owner: 1, range: 1, fuse: 999, fly: 0, fx: 12, fy: 5 });
  tap(a.w, 'use');
  assert.equal(a.w.bubbles.length, 0);
  assert.equal(a.p.pocket, '');

  const b = field('mega');
  tap(b.w, 'use');
  assert.ok(bubbleAt(b.w, 5, 5).range > LIMITS.range);
  const c = field('turtle');
  tap(c.w, 'use');
  assert.match(c.p.ride, /^[tT]$/);
});

test('bubbles block the way, but not for whoever stands on one; corners are easy to turn', () => {
  const { w, p, put } = field();
  tap(w, 'bubble');
  w.bubbles[0].fuse = 9999;
  run(w, [{ ...still, dir: 2 }], 60);
  assert.ok(p.x > 7);
  run(w, [{ ...still, dir: 4 }], 120);
  assert.ok(Math.abs(p.x - 6) < 0.01, `stops in the cell beside the bubble: ${p.x}`);

  put(9, 6, '#');
  Object.assign(p, { x: 8.4, y: 5 });
  run(w, [{ ...still, dir: 3 }], 60);
  assert.ok(p.x < 8.2 && p.y > 7);
});

test('two directions go diagonally, no faster, and along a wall one of them goes on', () => {
  const { w, p, put } = field();
  run(w, [{ ...still, dir: 1, also: 4 }], 30);
  assert.ok(Math.abs(p.x - p.y) < 1e-9 && p.x < 5);
  assert.ok(Math.abs(Math.hypot(5 - p.x, 5 - p.y) - speedOf(p) / 2) < 1e-6);

  for (let y = 0; y < w.size; y += 1) put(4, y, '#'); // a wall on the left must not stop the way up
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
    const w = createWorld({ map, pockets: ['shield', 'shield'], random });
    const p = w.players[0];
    p.skates = 5;
    let dir = 1;
    let also = 0;
    const seen = new Set();
    for (let i = 0; i < 6000; i += 1) {
      if (i % 25 === 0) { dir = 1 + Math.floor(random() * 4); also = Math.floor(random() * 5); }
      if (i % 60 === 0) w.grid = w.grid.map((c) => (c === 'x' && random() < 0.1 ? '.' : c));
      move(w, p, dir, also);
      for (const dx of [-0.34, 0.34]) for (const dy of [-0.34, 0.34]) assert.ok(!'#x'.includes(at(w, Math.round(p.x + dx), Math.round(p.y + dy))));
      seen.add(`${Math.round(p.x)},${Math.round(p.y)}`);
    }
    assert.ok(seen.size > 30, `${map}: got around ${seen.size} cells`);
  }
});

test('the tide comes in, drowns who stays outside, and the game always ends', () => {
  const { w, p, q } = field();
  Object.assign(q, { x: 10, y: 10 });
  Object.assign(p, { x: 0, y: 4, shield: 1e6 });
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
  const w = createWorld({ map: 'factory', pockets: Array(SEATS).fill('mega'), random: seeded(5) });
  const bots = w.players.map((_, i) => createArcadeBot(i / (SEATS - 1), seeded(i + 1)));
  while (seconds(w) < 15) step(w, bots.map((b, i) => b(w, i)));
  const copy = Object.assign(unpack(JSON.parse(JSON.stringify(pack(w)))), { size: w.size, grid: w.grid, map: w.map });
  w.players.forEach((p, i) => {
    for (let n = 0; n < 10; n += 1) { move(w, p, 1 + (i % 4), 1 + ((i + 1) % 4)); move(copy, copy.players[i], 1 + (i % 4), 1 + ((i + 1) % 4)); }
    assert.ok(Math.hypot(p.x - copy.players[i].x, p.y - copy.players[i].y) < 0.01);
  });
});

for (const map of Object.keys(MAPS)) {
  test(`six bots play whole games on ${map}`, () => {
    const pockets = Object.keys(POCKETS);
    const games = 5;
    let early = 0; // how many are still in after 30 seconds
    for (let seed = 1; seed <= games; seed += 1) {
      const random = seeded(seed);
      const w = createWorld({ map, pockets: Array.from({ length: SEATS }, (_, i) => pockets[i % 4]), random });
      const blocks = w.grid.filter((c) => c === 'x').length;
      const bots = w.players.map(() => createArcadeBot(0.25 + random() * 0.75, random));
      while (w.over === null) {
        step(w, bots.map((b, i) => b(w, i)));
        for (const p of w.players) if (p.alive) assert.ok(!'#x'.includes(at(w, Math.round(p.x), Math.round(p.y))));
        if (w.tick === 30 * 60) early += w.players.filter((p) => p.alive).length;
      }
      assert.ok(seconds(w) > 30 && seconds(w) < 200, `${seconds(w)}`);
      assert.ok(w.grid.filter((c) => c === 'x').length < blocks / 2);
    }
    assert.ok(early / games >= SEATS * 0.75, `bots fall too early: ${early / games}`);
  });
}

test('once every person is out, the bots finish the game quickly', () => {
  const sent = [];
  const room = new ArcadeRoom({ code: 'TEST', send: (_, m) => sent.push(m) });
  room.join({ close() {} }, {});
  room.bots.fill('normal', 1);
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
  for (const bad of [0, -1, SEATS, 1.5, '2', undefined]) slot(ann, bad); // Ann's own seat, and nonsense
  assert.equal(bots().length, 0);

  slot(ann, 1);
  room.join(bob, { name: 'Bob' });
  assert.deepEqual([bob.seat, news.players[1].bot], [2, true]); // an empty seat before a bot's
  slot(bob, 3); // not the host
  slot(ann, 2); // Bob's seat
  assert.equal(bots().length, 1);
  room.leave(bob);
  for (let i = 1; i < SEATS; i += 1) if (!news.players[i]) slot(ann, i);
  assert.equal(new Set(bots().map((p) => p.name)).size, SEATS - 1);
  room.join(bob, { name: 'Bob' });
  assert.equal(bots().length, SEATS - 2); // full of bots: one makes way
  room.leave(bob);
  slot(ann, bob.seat);

  const names = new Set();
  for (let i = 0; i < 6; i += 1) {
    const listed = bots().map((p) => p.name);
    assert.equal(listed.length, SEATS - 1); // they stay for the next game, with new names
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
  room.onMessage(ann, { t: 'slot', seat: 4 });
  room.start();
  room.join(bob, {});
  assert.equal(bob.seat, 4);
});

test('moves that arrive late all count once, and nobody walks faster by sending more', () => {
  const room = new ArcadeRoom({ code: 'TEST', send: () => {} });
  const ws = { close() {} };
  room.join(ws, {});
  room.bots.fill('normal', 1);
  room.start();
  Object.assign(room.world, { tick: 0, size: 21, grid: Array(21 * 21).fill('.') });
  const p = room.world.players[0];
  Object.assign(p, { x: 0, y: 0, shield: 1e6 });
  for (const bot of room.world.players.slice(1)) Object.assign(bot, { x: 20, y: 20 }); // or one may put a bubble in the way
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
  assert.deepEqual(readAct({ n: 2, d: 4, b: 3 }), { n: 2, input: { dir: 4, also: 0, bubble: 1, use: 1 } });
  assert.equal(readAct({ n: 2, d: 4, e: 1, b: 0 }).input.also, 1);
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

test('lobby: only the host picks map and bots, everyone picks an item and can chat', async () => {
  const ann = await player({ t: 'arcade', name: 'Ann', pocket: 'dart' });
  const { code } = (await ann.until((l) => l.arcadeRoom)).arcadeRoom;
  ann.say({ t: 'chat', text: 'anyone here?' });
  await ann.until((_, lines) => lines.some((l) => l.text === 'anyone here?'));
  const bob = await player({ t: 'arcadeJoin', code, name: 'Bob', pocket: 'nonsense' });
  await bob.until((l, lines) => l.arcadeLobby && lines.some((x) => x.name === 'Ann' && x.text === 'anyone here?')); // older lines too

  bob.say({ t: 'map', map: 'ice' });
  bob.say({ t: 'slot', seat: 3 });
  bob.say({ t: 'start' });
  bob.say({ t: 'pocket', pocket: 'mega' });
  bob.say({ t: 'chat', text: '<img src=x> yes' });
  await ann.until((l, lines) => l.arcadeLobby.players[1]?.pocket === 'mega' && lines.some((x) => x.name === 'Bob' && x.text === '<img src=x> yes'));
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
  assert.equal(bob.last.arcadeGrid.size, sizeOf('forest'));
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

test('six people play; a seventh is refused; a lost player comes back; the host seat moves on', async () => {
  const host = await player({ t: 'arcade' });
  const { code } = (await host.until((l) => l.arcadeRoom)).arcadeRoom;
  const others = await Promise.all(Array.from({ length: SEATS - 1 }, () => player({ t: 'arcadeJoin', code })));
  await host.until((l) => l.arcadeLobby?.players.every((p) => p && !p.bot));
  const seventh = await player({ t: 'arcadeJoin', code });
  assert.match((await seventh.until((l) => l.error)).error.message, /full/);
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
  [seventh, back, ...others].forEach((p) => p.ws.close());
});

test('after a game everyone is back in the lobby with a result and can start again', async () => {
  const a = await player({ t: 'arcade', name: 'Ann' });
  const { code } = (await a.until((l) => l.arcadeRoom)).arcadeRoom;
  for (let seat = 1; seat < SEATS; seat += 1) a.say({ t: 'slot', seat });
  a.say({ t: 'start' });
  await a.until((l) => l.arcadeState);
  const { world } = server.rooms.get(code);
  world.tick = 1;
  world.players.forEach((p, i) => { if (i) Object.assign(p, { alive: false, outAt: 1, by: 0 }); });
  const { result, phase, players } = (await a.until((l) => l.arcadeLobby.result)).arcadeLobby;
  assert.deepEqual([phase, result.winner, result.order[0].name, players[0].wins, result.order.length], ['lobby', 0, 'Ann', 1, SEATS]);
  a.say({ t: 'start' });
  await a.until((l) => l.arcadeLobby.phase === 'play' && l.arcadeState.tick < -COUNTDOWN / 2);
  a.ws.close();
});
