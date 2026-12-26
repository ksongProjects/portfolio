// A simple practice rival. It plays through the same inputs as a person.
import { GAMES, zoneRadius } from './sim.js';

/** Plays a whole match: the server calls this every tick. */
export function createMiniBot(random) {
  const think = createBot(random);
  return (match, seat) => {
    if (match.phase === 'play') match.setInput(seat, think(match.world, seat));
  };
}

export function createBot(random = Math.random) {
  let next = 0;
  let last = 0;
  let error = 0;
  let strafe = 1;
  let power = 0.6;
  let boost = false;

  return function think(w, seat) {
    if (w.t < last) next = 0; // a new round began
    last = w.t;
    const me = w.players[seat];
    const foe = w.players[1 - seat];
    const dist = Math.hypot(foe.x - me.x, foe.y - me.y);
    const outward = Math.atan2(me.y, me.x);
    const fromCentre = Math.hypot(me.x, me.y);
    const zone = zoneRadius(w.game, w.t);
    const input = { aim: 0, held: false, mx: 0, my: 0 };

    if (w.game === 'deflect') {
      const { ball } = w;
      const time = Math.hypot(ball.x - me.x, ball.y - me.y) / ball.speed;
      input.aim = Math.atan2(foe.y - me.y, foe.x - me.x) + error * 3;
      input.mx = Math.cos(outward + Math.PI * (fromCentre > 300 ? 1 : 0.5 * strafe));
      input.my = Math.sin(outward + Math.PI * (fromCentre > 300 ? 1 : 0.5 * strafe));
      if (ball.target === seat && time < power * 0.35 && w.t > next) {
        input.held = true;
        next = w.t + 0.15;
        power = 0.4 + random() * 0.65;
        error = (random() - 0.5) * 0.4;
        if (random() < 0.4) strafe = -strafe;
      }
      return input;
    }

    if (w.game === 'trails') {
      // Look along a few directions and take the one with the most room.
      const half = GAMES.trails.half - 14;
      const dir = me.dir ?? me.aim;
      // Where the rival is about to be, and a coarse grid of the trails close by.
      const ahead = { x: foe.x + Math.cos(foe.dir ?? foe.aim) * 50, y: foe.y + Math.sin(foe.dir ?? foe.aim) * 50 };
      const cells = new Set();
      const cell = (x, y) => Math.round(x / 14) * 1000 + Math.round(y / 14);
      const room = (a) => {
        for (let far = 24; far < 260; far += 12) {
          const x = me.x + Math.cos(a) * far;
          const y = me.y + Math.sin(a) * far;
          if (Math.abs(x) > half || Math.abs(y) > half) return far;
          if (Math.hypot(x - ahead.x, y - ahead.y) < 45) return far;
          if (cells.has(cell(x, y))) return far;
        }
        return 260;
      };
      if (w.t > next) {
        next = w.t + 0.08 + random() * 0.08;
        for (const [x, y] of [...me.trail.slice(0, -5), ...foe.trail]) {
          if (Math.abs(x - me.x) > 275 || Math.abs(y - me.y) > 275) continue;
          for (const [dx, dy] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) cells.add(cell(x + dx, y + dy));
        }
        const toFoe = Math.atan2(foe.y - me.y, foe.x - me.x);
        let best = -Infinity;
        for (const turn of [0, 0.35, -0.35, 0.8, -0.8, 1.5, -1.5]) {
          const score = room(dir + turn) + Math.cos(dir + turn - toFoe) * 25 + random() * 30;
          if (score > best) { best = score; error = dir + turn; }
        }
        boost = me.energy > 0.5 && dist < 300 && room(dir) > 240;
      }
      input.aim = error;
      input.held = boost;
      return input;
    }

    if (w.game === 'sumo') {
      const inDanger = fromCentre > zone - 90;
      input.aim = inDanger ? outward + Math.PI : Math.atan2(foe.y - me.y, foe.x - me.x) + error;
      const want = inDanger ? 0.15 : power;
      input.held = w.t > next && me.charge < want;
      if (me.charging && !input.held) {
        next = w.t + 0.5 + random() * 0.5;
        power = 0.3 + random() * 0.5;
        error = (random() - 0.5) * 0.35;
      }
      return input;
    }

    const lead = dist / GAMES[w.game].bulletSpeed;
    input.aim = Math.atan2(foe.y + foe.vy * lead - me.y, foe.x + foe.vx * lead - me.x) + error;
    if (w.t > next) {
      input.held = true;
      next = w.t + 0.35 + random() * 0.6;
      error = (random() - 0.5) * (w.game === 'echo' ? 0.7 : 0.4);
      if (random() < 0.4) strafe = -strafe;
    }

    const leaving = fromCentre > zone - 80;
    if (w.game === 'recoil') {
      if (leaving) input.aim = outward; // shoot outwards to fly back in
    } else {
      const toFoe = Math.atan2(foe.y - me.y, foe.x - me.x);
      const dir = leaving ? outward + Math.PI : toFoe + strafe * (dist < 260 ? 2 : 1.2);
      input.mx = Math.cos(dir);
      input.my = Math.sin(dir);
    }
    return input;
  };
}
