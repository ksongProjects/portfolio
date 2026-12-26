import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBot } from '../../public/games/shared/bot.js';
import { Match } from '../../public/games/shared/match.js';
import { TICK_RATE } from '../../public/games/shared/sim.js';
import { seeded } from './seeded.js';

export function playBots(mode, seed, stats) {
  const random = seeded(seed);
  const match = new Match(mode, random);
  const bots = [createBot(random), createBot(random)];
  for (let i = 0; i < TICK_RATE * 60 * 20; i++) {
    const playing = match.phase === 'play';
    if (playing) bots.forEach((bot, seat) => match.setInput(seat, bot(match.world, seat)));
    match.tick();
    if (playing && match.phase === 'roundEnd') stats?.push({ t: match.world.t, last: match.last });
    if (match.phase === 'matchEnd') return match;
  }
  throw new Error(`${mode} did not finish (seed ${seed})`);
}

/** The checks every mini game has to pass. */
export function testGame(game) {
  test(`${game}: bot matches always end with a winner, and neither seat is favoured`, (t) => {
    const wins = [0, 0];
    const rounds = [];
    for (let seed = 1; seed <= 200; seed++) wins[playBots(game, seed, rounds).winner] += 1;
    const times = rounds.map((r) => r.t).sort((a, b) => a - b);
    t.diagnostic(`wins ${wins}, median round ${times[times.length >> 1].toFixed(1)} s, longest ${times.at(-1).toFixed(1)} s, draws ${rounds.filter((r) => r.last === 'draw').length}/${rounds.length}`);
    assert.ok(Math.min(...wins) > 65, `wins ${wins}`);
  });

  test(`${game}: two idle players still get a winner`, () => {
    const match = new Match(game, seeded(1));
    for (let i = 0; i < TICK_RATE * 60 * 20 && match.phase !== 'matchEnd'; i++) match.tick();
    assert.equal(match.phase, 'matchEnd');
  });
}
