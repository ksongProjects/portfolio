// A simple practice rival for Recoil. It plays through the same inputs as a person.
import { RECOIL, zoneRadius } from './sim.js';

export function createBot(random = Math.random) {
  let next = 0;
  let last = 0;
  let error = 0;

  return function think(w, seat) {
    if (w.t < last) next = 0; // a new round began
    last = w.t;
    const me = w.players[seat];
    const foe = w.players[1 - seat];
    const lead = Math.hypot(foe.x - me.x, foe.y - me.y) / RECOIL.bulletSpeed;
    const input = { aim: Math.atan2(foe.y + foe.vy * lead - me.y, foe.x + foe.vx * lead - me.x) + error, held: false };
    if (w.t > next) {
      input.held = true;
      next = w.t + 0.35 + random() * 0.6;
      error = (random() - 0.5) * 0.4;
    }
    // Shoot outwards to fly back in.
    if (Math.hypot(me.x, me.y) > zoneRadius(w.t) - 80) input.aim = Math.atan2(me.y, me.x);
    return input;
  };
}
