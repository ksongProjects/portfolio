// Kart race rules. The server and every browser run this same code, so a browser can
// show your own steering at once and only needs small corrections from the server.
// Units: metres, seconds, radians. Heading 0 looks along +z; steer 1 is to the right.

export const DT = 1 / 60;
export const SEATS = 8;
export const LAPS = 3;
export const COUNTDOWN = 4; // seconds on the grid; the last three show 3, 2, 1
export const COLORS = ['#37d5ff', '#ff5a5a', '#ffd23f', '#6dea6a', '#c77dff', '#ff9447', '#ff7ac8', '#e8eefc'];

export const KART = {
  radius: 1.25,
  topSpeed: 35,
  boostSpeed: 47,
  pickUp: 0.85, // how fast it nears top speed
  boostPickUp: 4,
  brake: 38,
  reverse: 9,
  turn: 1.75,
  grip: 9,
  driftGrip: 3.4,
  driftTurn: 1.25,
  driftSteer: 0.95,
  driftMinSpeed: 15,
  fillTime: 2.3, // seconds of drifting that fill the tank once
  maxNitros: 2,
  nitroBoost: 2.2,
  roughSpeed: 15, // top speed off the road
  roughBoostSpeed: 26,
  roughDrag: 2.6,
  padBoost: 0.9,
  startBoost: 1.3,
  startWindow: 0.4,
  draftTime: 1,
  draftBoost: 0.8,
};

const POINTS = [
  [0, 0], [0, 70], [0, 140], [22, 200], [76, 226], [130, 200], [146, 150], [122, 104], [134, 58], [180, 42],
  [224, 72], [240, 128], [286, 164], [336, 138], [346, 80], [326, 15], [330, -50], [294, -100], [236, -104],
  [200, -64], [152, -44], [108, -76], [62, -110], [16, -92], [0, -48],
];
const STEP = 2;

export const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export const TRACK = buildTrack();

function buildTrack() {
  const at = (i) => POINTS[(i + POINTS.length) % POINTS.length];
  const fine = [];
  for (let i = 0; i < POINTS.length; i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let n = 0; n < 60; n += 1) {
      const t = n / 60;
      fine.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t
        + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  const total = fine.reduce((sum, p, i) => sum + Math.hypot(fine[(i + 1) % fine.length][0] - p[0], fine[(i + 1) % fine.length][1] - p[1]), 0);
  const count = Math.round(total / STEP);
  const step = total / count;
  const pts = [];
  let walked = 0;
  for (let i = 0; i < fine.length && pts.length < count; i += 1) {
    const p = fine[i];
    const q = fine[(i + 1) % fine.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    while (pts.length < count && pts.length * step <= walked + len) {
      const t = (pts.length * step - walked) / len;
      pts.push({ x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t });
    }
    walked += len;
  }
  pts.forEach((p, i) => {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    p.tx = (b.x - a.x) / len;
    p.tz = (b.z - a.z) / len;
    p.angle = Math.atan2(p.tx, p.tz);
    // Hills are only drawn. The rules are flat.
    const u = (i / count) * 2 * Math.PI;
    p.y = 5 * (1 - Math.cos(u)) + 2.5 * Math.sin(3 * u) * (1 - Math.cos(u)) * 0.5;
  });
  pts.forEach((p, i) => { // above 0 bends to the right
    p.bend = -wrap(pts[(i + 2) % count].angle - pts[(i - 2 + count) % count].angle) / (4 * step);
  });
  const near = (share) => Math.round(share * count);
  return {
    pts, count, step, length: total, half: 9, edge: 19, // half the road, and where the rough ends
    pads: [[0.075, 0], [0.31, -4], [0.31, 4], [0.565, 4], [0.635, -4], [0.93, 0]].map(([s, lat]) => ({ seg: near(s), lat, length: 4, half: 2.2 })),
  };
}

const point = (seg) => TRACK.pts[((seg % TRACK.count) + TRACK.count) % TRACK.count];

/** Where a kart is along and across the track. Only looks near its last place. */
function locate(k) {
  let best = k.seg;
  let bestDist = Infinity;
  for (let i = k.seg - 5; i <= k.seg + 5; i += 1) {
    const p = point(i);
    const dist = (k.x - p.x) ** 2 + (k.z - p.z) ** 2;
    if (dist < bestDist) { bestDist = dist; best = i; }
  }
  const p = point(best);
  return { seg: best, p, along: (k.x - p.x) * p.tx + (k.z - p.z) * p.tz, lat: (k.x - p.x) * -p.tz + (k.z - p.z) * p.tx };
}

/** Distance driven since the start line, in metres. */
export const progress = (k) => (k.lap * TRACK.count + k.seg) * TRACK.step + k.along;
export const offRoad = (k) => Math.abs(k.lat) > TRACK.half;
export const speedOf = (k) => Math.hypot(k.vx, k.vz);

export function createWorld() {
  const karts = Array.from({ length: SEATS }, (_, seat) => {
    const seg = TRACK.count - 4 - Math.floor(seat * 1.75);
    const p = point(seg);
    const lat = seat % 2 ? 3.2 : -3.2;
    return {
      x: p.x - p.tz * lat, z: p.z + p.tx * lat, h: p.angle, vx: 0, vz: 0,
      drift: 0, fuel: 0, nitros: 0, boost: 0, draft: 0, hit: 0, start: 0, held: 0,
      seg, lap: -1, along: 0, lat, finish: 0, steer: 0, gas: 0, brake: 0, slide: 0, nitro: 0, fired: 0,
    };
  });
  return { tick: 0, karts };
}

export const idle = () => ({ steer: 0, gas: 0, brake: 0, slide: 0, nitro: 0 });
export const raceTime = (w) => w.tick * DT - COUNTDOWN;

/** Moves everything one tick. Each kart remembers its last input, for when a new one is late. */
export function step(w, inputs) {
  w.tick += 1;
  const t = raceTime(w);
  w.karts.forEach((k, i) => {
    if (inputs[i]) Object.assign(k, inputs[i]);
    if (t <= 0) waitForStart(k, t);
    else drive(k);
  });
  if (t <= 0) return;
  bump(w.karts);
  draft(w.karts);
  for (const k of w.karts) keepOnTrack(k, t);
}

function waitForStart(k, t) {
  const pressed = k.gas || k.slide ? 1 + (k.slide ? 1 : 0) : 0;
  if (pressed > k.held) k.start = t > -KART.startWindow ? 1 : 0;
  k.held = pressed;
}

function drive(k) {
  if (k.start) { k.boost = KART.startBoost; k.start = 0; }
  k.hit = Math.max(0, k.hit - DT * 4);
  const fx = Math.sin(k.h);
  const fz = Math.cos(k.h);
  let speed = speedOf(k);
  const forward = k.vx * fx + k.vz * fz;
  const back = forward < -0.1;
  const rough = offRoad(k);

  // One press, one nitro.
  if (k.nitro && !k.fired && k.nitros > 0 && k.boost < 0.4) {
    k.nitros -= 1;
    k.boost = KART.nitroBoost;
  }
  k.fired = k.nitro;

  // Drifting on the road fills the tank. A full tank becomes a nitro.
  if (!k.drift && k.slide && Math.abs(k.steer) > 0.3 && speed > KART.driftMinSpeed && !back) {
    k.drift = Math.sign(k.steer);
  } else if (k.drift && (!k.slide || speed < KART.driftMinSpeed * 0.7)) {
    k.drift = 0;
  }
  let turn = k.steer * KART.turn * clamp(speed / 9, 0, 1) * (back ? -1 : 1);
  if (k.drift) {
    const inward = k.steer * k.drift;
    turn = k.drift * (KART.driftTurn + inward * KART.driftSteer);
    if (!rough) k.fuel += (DT / KART.fillTime) * (0.85 + 0.35 * inward);
    if (k.fuel >= 1) {
      if (k.nitros < KART.maxNitros) { k.nitros += 1; k.fuel -= 1; } else k.fuel = 1;
    }
  }
  k.h = wrap(k.h - turn * DT);

  k.boost = Math.max(0, k.boost - DT);
  const top = k.boost > 0
    ? (rough ? KART.roughBoostSpeed : KART.boostSpeed)
    : (rough ? KART.roughSpeed : KART.topSpeed * (k.drift ? 0.97 : 1)) * k.gas;
  let signed = back ? -speed : speed;
  if (k.brake && !k.boost) signed = Math.max(-KART.reverse, signed - (signed > 0 ? KART.brake : 14) * DT);
  else if (signed < top) signed += (top - signed) * (1 - Math.exp(-(k.boost > 0 ? KART.boostPickUp : KART.pickUp) * DT));
  else signed += (top - signed) * (1 - Math.exp(-(rough ? KART.roughDrag : k.gas ? 1.6 : 0.7) * DT));

  // The kart moves where it was going and turns into where it looks. A drift does so slowly.
  let way = speed > 0.5 ? Math.atan2(k.vx, k.vz) + (back ? Math.PI : 0) : k.h;
  way += wrap(k.h - way) * (1 - Math.exp(-(k.drift ? KART.driftGrip : KART.grip) * DT));
  k.vx = Math.sin(way) * signed;
  k.vz = Math.cos(way) * signed;
  k.x += k.vx * DT;
  k.z += k.vz * DT;
}

function bump(karts) {
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= KART.radius * 2) continue;
      if (dist < 0.01) { dx = 1; dz = 0; } else { dx /= dist; dz /= dist; }
      const push = (KART.radius * 2 - dist) / 2;
      a.x -= dx * push; a.z -= dz * push;
      b.x += dx * push; b.z += dz * push;
      const closing = (a.vx - b.vx) * dx + (a.vz - b.vz) * dz;
      if (closing <= 0) continue;
      const kick = closing * 0.85;
      a.vx -= dx * kick; a.vz -= dz * kick;
      b.vx += dx * kick; b.vz += dz * kick;
      if (closing > 3) a.hit = b.hit = Math.max(a.hit, b.hit, clamp(closing / 14, 0.25, 1));
    }
  }
}

/** Driving close behind someone fills a boost. */
function draft(karts) {
  for (const k of karts) {
    const speed = speedOf(k);
    const behind = speed > 22 && karts.some((o) => {
      if (o === k || speedOf(o) < 20) return false;
      const ahead = ((o.x - k.x) * k.vx + (o.z - k.z) * k.vz) / speed;
      const side = ((o.x - k.x) * k.vz - (o.z - k.z) * k.vx) / speed;
      return ahead > 2.5 && ahead < 13 && Math.abs(side) < 1.9;
    });
    k.draft = behind && !k.boost ? k.draft + DT : Math.max(0, k.draft - 2 * DT);
    if (k.draft >= KART.draftTime) { k.draft = 0; k.boost = Math.max(k.boost, KART.draftBoost); }
  }
}

function keepOnTrack(k, t) {
  let { seg, p, along, lat } = locate(k);
  const limit = TRACK.edge - KART.radius;
  if (Math.abs(lat) > limit) {
    const side = Math.sign(lat);
    const nx = -p.tz * side;
    const nz = p.tx * side;
    const over = Math.abs(lat) - limit;
    k.x -= nx * over;
    k.z -= nz * over;
    lat = side * limit;
    const out = k.vx * nx + k.vz * nz;
    if (out > 0) {
      const slow = 1 - clamp((out - 2) * 0.022, 0, 0.45);
      k.vx = (k.vx - nx * out * 1.25) * slow;
      k.vz = (k.vz - nz * out * 1.25) * slow;
      if (out > 7) k.drift = 0;
      if (out > 3) k.hit = Math.max(k.hit, clamp(out / 16, 0.25, 1));
    }
    const facing = wrap(p.angle - k.h);
    if (Math.abs(facing) < Math.PI / 2) k.h = wrap(k.h + facing * 4 * DT); // slide along, don't get stuck
  }
  const was = progress(k);
  if (seg >= TRACK.count) { seg -= TRACK.count; k.lap += 1; }
  if (seg < 0) { seg += TRACK.count; k.lap -= 1; }
  Object.assign(k, { seg, along, lat });

  const goal = LAPS * TRACK.length;
  const now = progress(k);
  if (!k.finish && now >= goal) k.finish = t - DT * clamp((now - goal) / Math.max(now - was, 0.001), 0, 1);

  for (const pad of TRACK.pads) {
    const ahead = (k.seg - pad.seg) * TRACK.step + k.along;
    if (ahead >= 0 && ahead <= pad.length && Math.abs(k.lat - pad.lat) < pad.half) k.boost = Math.max(k.boost, KART.padBoost);
  }
}

/** Seats from first to last. */
export function ranking(w) {
  return w.karts.map((_, i) => i).sort((a, b) => {
    const [x, y] = [w.karts[a], w.karts[b]];
    if (x.finish && y.finish) return x.finish - y.finish || a - b;
    if (x.finish || y.finish) return x.finish ? -1 : 1;
    return progress(y) - progress(x) || a - b;
  });
}

const FIELDS = ['x', 'z', 'h', 'vx', 'vz', 'drift', 'fuel', 'nitros', 'boost', 'draft', 'hit', 'start', 'held', 'seg', 'lap', 'along', 'lat', 'finish', 'steer', 'gas', 'brake', 'slide', 'nitro', 'fired'];
export const pack = (w) => w.karts.map((k) => FIELDS.map((f) => Math.round(k[f] * 1000) / 1000));
export const unpack = (tick, rows) => ({ tick, karts: rows.map((row) => Object.fromEntries(FIELDS.map((f, i) => [f, row[i]]))) });
