import { createBot } from '../../public/games/shared/bot.js';
import { Match } from '../../public/games/shared/match.js';
import { TICK_RATE } from '../../public/games/shared/sim.js';
import { seeded } from './seeded.js';

export function playBots(seed, stats) {
  const random = seeded(seed);
  const match = new Match(random);
  const bots = [createBot(random), createBot(random)];
  for (let i = 0; i < TICK_RATE * 60 * 20; i++) {
    const playing = match.phase === 'play';
    if (playing) bots.forEach((bot, seat) => match.setInput(seat, bot(match.world, seat)));
    match.tick();
    if (playing && match.phase === 'roundEnd') stats?.push({ t: match.world.t, last: match.last });
    if (match.phase === 'matchEnd') return match;
  }
  throw new Error(`The match did not finish (seed ${seed})`);
}
