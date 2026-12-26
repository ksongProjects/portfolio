import { KART, TRACK, speedOf, wrap } from './kart.js';

const at = (seg) => TRACK.pts[((seg % TRACK.count) + TRACK.count) % TRACK.count];

/** Drives one kart. `skill` from 0 to 1 sets how fast it dares to go and how well it drifts. */
export function createKartBot(skill = 0.5, random = Math.random) {
  const taste = (random() - 0.5) * 4; // each bot likes its own part of the road
  const early = random() < 0.25 + skill * 0.5;
  return (w, seat, t) => {
    const k = w.karts[seat];
    if (t <= 0) return { steer: 0, gas: early && t > -0.3 ? 1 : 0, brake: 0, slide: 0, nitro: 0 };
    const speed = speedOf(k);

    const mean = (from, to) => { let sum = 0; for (let i = from; i < to; i += 1) sum += at(k.seg + i).bend; return sum / (to - from); };
    const soon = mean(4, 14);
    const next = mean(8, 24);

    let lat = Math.max(-5.5, Math.min(5.5, next * 230 + taste));
    for (const pad of TRACK.pads) {
      const ahead = (pad.seg - k.seg + TRACK.count) % TRACK.count;
      if (ahead < 28 && Math.abs(pad.lat - k.lat) < 7) lat = pad.lat;
    }
    w.karts.forEach((o, i) => { // go round whoever is right in front
      if (i === seat) return;
      const ahead = (o.seg - k.seg) * TRACK.step;
      if (ahead > 0 && ahead < 9 && Math.abs(o.lat - k.lat) < 2.4 && speedOf(o) < speed + 1) lat = o.lat + (o.lat > 0 ? -3.4 : 3.4);
    });
    lat = Math.max(-6.5, Math.min(6.5, lat));

    const p = at(k.seg + Math.round(4 + speed * 0.2));
    const goal = Math.atan2(p.x - p.tz * lat - k.x, p.z + p.tx * lat - k.z);
    const way = speed > 3 ? Math.atan2(k.vx, k.vz) : k.h;
    const error = -wrap(goal - way); // above 0: go right
    let steer = Math.max(-1, Math.min(1, error * 3.2));
    let slide = 0;
    if (k.drift) {
      slide = Math.abs(soon) < 0.008 || error * k.drift < -0.16 ? 0 : 1;
    } else if (speed > 24 && Math.abs(soon) > 0.017 && error * soon > 0 && Math.abs(error) > 0.06) {
      slide = 1;
      steer = Math.sign(soon);
    }
    // Save nitros for straight road. A better bot waits for a longer stretch.
    let straight = 0;
    while (straight < 40 && Math.abs(at(k.seg + straight).bend) < 0.014) straight += 1;
    const nitro = k.nitros > 0 && !k.boost && !k.drift && !k.fired && Math.abs(k.lat) < TRACK.half
      && (straight > 8 + skill * 14 || (k.nitros === KART.maxNitros && straight > 8)) ? 1 : 0;
    return { steer, nitro, gas: 0.925 + skill * 0.075, brake: Math.abs(error) > 0.9 && speed > 20 ? 1 : 0, slide };
  };
}
