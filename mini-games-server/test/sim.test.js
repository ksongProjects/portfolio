import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match } from '../../public/games/shared/match.js';
import { TICK_RATE, createWorld, idleInput, step } from '../../public/games/shared/sim.js';
import { playBots } from './play-bots.js';
import { seeded } from './seeded.js';

test('recoil: bot matches always end with a winner, and neither seat is favoured', (t) => {
  const wins = [0, 0];
  const rounds = [];
  for (let seed = 1; seed <= 200; seed++) wins[playBots(seed, rounds).winner] += 1;
  const times = rounds.map((r) => r.t).sort((a, b) => a - b);
  t.diagnostic(`wins ${wins}, median round ${times[times.length >> 1].toFixed(1)} s, longest ${times.at(-1).toFixed(1)} s`);
  assert.ok(Math.min(...wins) > 65, `wins ${wins}`);
});

test('recoil: two idle players still get a winner', () => {
  const match = new Match(seeded(1));
  for (let i = 0; i < TICK_RATE * 60 * 20 && match.phase !== 'matchEnd'; i++) match.tick();
  assert.equal(match.phase, 'matchEnd');
});

test('recoil: a shot pushes you back and uses ammo', () => {
  const w = createWorld();
  const { x } = w.players[0];
  step(w, [{ ...idleInput(), press: true }, idleInput()]);
  assert.ok(w.players[0].x < x);
  assert.equal(w.players[0].ammo, 5);
});

test('recoil: a click shorter than one tick still shoots', () => {
  const match = new Match();
  match.setPhase('play');
  match.setInput(0, { aim: 0, held: true });
  match.setInput(0, { aim: 0, held: false });
  match.tick();
  assert.equal(match.world.bullets.length, 1);
});
