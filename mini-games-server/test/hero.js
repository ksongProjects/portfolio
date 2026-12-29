// Somebody who plays a stop of the tale like a middling person: shoots like a bot, and walks to the goal unless water is about to land there.
import { DIRS, DT, at, cellOf, splashOf } from '../rules/arcade.js';
import { createArcadeBot } from '../rules/arcade-bot.js';
import { createTale, starsOfRun, stepTale } from '../rules/arcade-tale-run.js';
import { pickCard, wayTo } from '../rules/arcade-wave-run.js';
import { createStage, scoreOf } from '../rules/arcade-weekly-run.js';
import { kindOf } from '../rules/arcade-waves.js';
import { seeded } from './seeded.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = (list, p) => list.sort((a, b) => far(a, p) - far(b, p))[0];
const TARGETS = ['pump', 'nest', 'runner'];

/** Where the goal is right now, or nothing. */
function placeOf(w) {
  const [p, pal] = w.players;
  const { tale, stop, carries } = w.wave;
  const { spots } = tale;
  const goal = nearest(w.players.filter((o, i) => i >= 3 && o?.alive && TARGETS.includes(kindOf(o))), p);
  return {
    fetch: () => (carries >= 0 ? spots[0] : nearest(spots.slice(1).filter((s) => s.by === -1), p)),
    valves: () => nearest(spots.filter((s) => s.p < 1), p),
    hold: () => spots[0],
    walk: () => (far(pal, p) > 2 ? pal : spots[0]),
    guard: () => (far(spots[0], p) > 4 ? spots[0] : null),
    smash: () => (goal && far(goal, p) > 3.2 ? goal : null),
    hunt: () => (goal && far(goal, p) > 3.2 ? goal : null),
  }[stop.goal.kind]?.();
}

export function createHero(skill, random) {
  const bot = createArcadeBot(skill, random);
  const mind = {};
  return (w) => {
    const act = bot(w, 0);
    const p = w.players[0];
    const { stop: { goal: { kind } }, carries } = w.wave;
    const to = placeOf(w);
    const calm = (a) => (carries >= 0 && a ? { ...a, fire: 0 } : a); // the button would put it down
    if (!to || !act || act.dash) return calm(act);
    const danger = new Set([...w.blasts.keys(), ...w.shots.filter((s) => s.owner >= 3 || s.wild).flatMap((s) => splashOf(w, s).map((c) => c.y * w.wide + c.x))]);
    const [x, y] = cellOf(p);
    if (danger.has(y * w.wide + x)) return calm(act);
    if (kind === 'hold' && far(to, p) < 1.2) return act;
    if (kind === 'valves' && far(to, p) < 0.5) return { ...act, dir: 0 };
    const [dir, cx, cy] = wayTo(w, p, mind, to);
    if (danger.has(cy * w.wide + cx)) return calm({ ...act, dir: 0 });
    if (dir && 'x123'.includes(at(w, cx, cy)) && !p.load && carries < 0 && w.tick % 20 === 0) return { ...act, dir: 0, aim: { x: cx + DIRS[dir][0], y: cy + DIRS[dir][1] }, fire: 1 }; // a way through
    return calm({ ...act, dir });
  };
}

/** Plays one stop to its end. `each` sees the world after every tick. */
export function playStop(id, seed, { skill = 0.7, kit = {}, each } = {}) {
  const random = seeded(seed);
  const w = typeof id === 'string' ? createTale(id, kit, random) : createStage(id, random);
  const hero = createHero(skill, random);
  while (w.over === null) {
    stepTale(w, hero(w));
    each?.(w);
    if (w.wave.phase === 'pick') pickCard(w, Math.floor(random() * w.wave.cards.length));
  }
  return { w, won: w.wave.tale.won, score: scoreOf(w), why: w.wave.tale.why, seconds: w.wave.time * DT, stars: starsOfRun(w) };
}
