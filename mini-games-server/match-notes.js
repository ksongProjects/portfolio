import { DT } from './rules/arcade.js';
import { levelOf } from './rules/arcade-gear.js';
import { kindOf } from './rules/arcade-waves.js';

const MOST = 20; // knockouts and rewards in one match
const tenth = (n) => Math.round(n * 10) / 10;

/** Who a player was knocked out by: a kind of enemy, a rival, their own water, or the cold water of the map. */
function foe(world, seat, by) {
  if (by < 0) return 'map';
  if (by === seat) return 'self';
  const p = world.players[by];
  return p?.kind ? kindOf(p) : 'rival';
}

/** Follows one player through one match, for the play data. Only for people who have agreed to it. */
export function createNotes(world, seat, profile) {
  const { gun, ammo, traits } = world.players[seat];
  const own = { gun, ammo: [...ammo], traits: [...traits ?? []], hat: profile.hat, outfit: profile.outfit, level: levelOf(profile.xp) };
  const count = { shots: 0, dashes: 0, emotes: 0, pauses: 0 };
  const outs = [];
  const picks = [];
  let alive = true;
  let gold = 0;
  let left = null; // how it stood when they left; they may still come back

  return {
    count: (what) => { count[what] += 1; },
    pick: (id) => { if (picks.length < MOST) picks.push(id); },
    paid: (more) => { gold += more; if (left) left.gold = gold; },
    /** After every tick. */
    watch(w) {
      const p = w.players[seat];
      if (alive && !p.alive && outs.length < MOST) outs.push([Math.round(w.tick * DT), foe(w, seat, p.by), tenth(p.x), tenth(p.y)]);
      alive = p.alive;
    },
    leave(w, result) { left = this.sum(w, 'quit', result); },
    back() { left = null; },
    get left() { return left; },
    /** `end`: 'end' or 'quit'. */
    sum(w, end, result = {}) {
      const p = w.players[seat];
      return {
        end, secs: Math.max(0, Math.round(w.tick * DT)), map: w.map, ...own, ...count, kos: w.wave?.kos ?? p.kos, lost: p.lost, gold, outs, picks,
        ...(w.wave && { wave: w.wave.n }), ...result,
      };
    },
  };
}
