import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match } from '../../public/games/shared/match.js';
import { GAMES, createWorld, idleInput, step } from '../../public/games/shared/sim.js';
import { playBots, testGame } from './play-bots.js';
import { seeded } from './seeded.js';

for (const game of Object.keys(GAMES)) if (game !== 'trails') testGame(game); // trails.test.js runs beside this file

test('full duel: winner has three games', () => {
  const match = playBots('all', 7);
  assert.equal(match.gameScore[match.winner], 3);
});

test('recoil: a shot pushes you back and uses ammo', () => {
  const w = createWorld('recoil');
  const x = w.players[0].x;
  step(w, [{ ...idleInput(), press: true }, idleInput()]);
  assert.ok(w.players[0].x < x);
  assert.equal(w.players[0].ammo, 5);
});

test('sumo: a click shorter than one tick still dashes', () => {
  const match = new Match('sumo');
  match.setPhase('play');
  match.setInput(0, { aim: 0, held: true, mx: 0, my: 0 });
  match.setInput(0, { aim: 0, held: false, mx: 0, my: 0 });
  match.tick();
  assert.ok(match.world.players[0].vx > 200);
});

test('echo: ghosts repeat the earlier round', () => {
  const first = createWorld('echo', 0);
  const inputs = [{ ...idleInput(), my: -1 }, { ...idleInput(), my: 1 }];
  for (let i = 0; i < 60; i++) step(first, inputs);
  const recordings = first.frames.map((frames, seat) => ({ seat, frames }));
  const second = createWorld('echo', 1, recordings);
  for (let i = 0; i < 30; i++) step(second, [idleInput(), idleInput()]);
  assert.equal(second.ghosts.length, 2);
  assert.equal(second.ghosts[0].y, recordings[0].frames[29][1]);
  assert.ok(second.ghosts[0].y < 0);
});

test('deflect: a swing sends the ball to the rival, faster', () => {
  const w = createWorld('deflect');
  const { speed } = w.ball;
  w.ball.x = w.players[0].x + 60;
  step(w, [{ ...idleInput(), press: true }, idleInput()]);
  assert.equal(w.ball.target, 1);
  assert.ok(w.ball.speed > speed * 1.2);
});

test('light trails: snapshots add up to the whole trail', () => {
  const match = new Match('trails', seeded(1));
  match.setPhase('play');
  const got = [];
  for (let i = 0; i < 90; i++) {
    match.setInput(0, { aim: 1, held: false, mx: 0, my: 0 });
    match.tick();
    if (i % 2) continue;
    const { from, points } = match.snapshot().trails[0];
    assert.ok(got.length >= from);
    got.splice(from, Infinity, ...points);
  }
  assert.ok(got.length > 20);
  assert.deepEqual(got, match.world.players[0].trail);
});
