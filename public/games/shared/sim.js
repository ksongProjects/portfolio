// Rules and physics of the three games. No network or drawing code here:
// the server runs it, the tests run it, and the client only reads constants.
// Units: the arena is centred on (0, 0). Time is in seconds.

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

export const GAMES = {
  recoil: {
    name: 'Recoil',
    rules: 'Your gun is your engine: every shot throws you backwards. Hit your rival 3 times.',
    controls: 'Aim with the mouse, click to shoot. Hold fire for 1.2 s to reload.',
    touch: 'Touch to aim and shoot. Hold fire for 1.2 s to reload.',
    roundsToWin: 2,
    half: 450,
    radius: 26,
    hp: 3,
    ammo: 6,
    reload: 1.2,
    fireGap: 0.16,
    kick: 330,
    friction: 0.9,
    maxSpeed: 900,
    bulletSpeed: 950,
    zone: { start: 640, from: 20, to: 55 },
    zoneGrace: 1,
    pillars: [[0, 0, 70], [0, -270, 45], [0, 270, 45]],
  },
  sumo: {
    name: 'Sumo Dash',
    rules: 'Knock your rival off the platform. It keeps shrinking.',
    controls: 'Aim with the mouse. Hold to charge, release to dash.',
    touch: 'Drag to aim and charge. Let go to dash.',
    roundsToWin: 2,
    radius: 34,
    chargeTime: 0.9,
    dashMin: 300,
    dashExtra: 800,
    recover: 0.45,
    friction: 2.2,
    chargeFriction: 5,
    zone: { start: 400, from: 5, to: 45 },
    pillars: [],
  },
  echo: {
    name: 'Echo',
    rules: 'One hit kills. Every past round comes back as ghosts that repeat what you both did.',
    controls: 'Move with WASD, aim with the mouse, click to shoot.',
    touch: 'Left side: drag to move. Right side: touch to aim and shoot.',
    roundsToWin: 3,
    half: 450,
    radius: 22,
    speed: 300,
    fireGap: 0.45,
    bulletSpeed: 620,
    zone: { start: 640, from: 15, to: 40 },
    zoneGrace: 1,
    pillars: [[-180, -180, 50], [180, -180, 50], [-180, 180, 50], [180, 180, 50]],
    moves: true,
  },
  deflect: {
    name: 'Deflect',
    rules: 'The ball hunts you. Hit it back before it touches you. It gets faster every time.',
    controls: 'Move with WASD, aim with the mouse, click to swing. Late swings hit harder.',
    touch: 'Left side: drag to move. Right side: touch to aim and swing.',
    roundsToWin: 3,
    half: 450,
    radius: 24,
    speed: 300,
    swing: 0.16,
    swingGap: 0.5,
    reach: 95,
    sharp: 0.06,
    ball: { radius: 16, speed: 340, growth: 1.02, hit: 1.08, sharpHit: 1.22 },
    pillars: [],
    moves: true,
  },
  trails: {
    name: 'Light Trails',
    rules: 'You never stop, and you leave a wall behind you. Make your rival crash.',
    controls: 'Steer towards the mouse. Hold click to boost.',
    touch: 'Touch where you want to go. Add a second finger to boost.',
    roundsToWin: 3,
    half: 450,
    radius: 9,
    speed: 210,
    growth: 4,
    turn: 4,
    boost: 1.7,
    boostTime: 1.5,
    gap: 8,
    pillars: [],
  },
};

const BULLET_RADIUS = 8;

export const idleInput = () => ({ aim: 0, held: false, press: false, mx: 0, my: 0 });

/** The safe area shrinks to nothing, so every round has to end. */
export function zoneRadius(game, t) {
  if (!GAMES[game].zone) return 640; // reaches past the corners: no danger area
  const { start, from, to } = GAMES[game].zone;
  if (t <= from) return start;
  return Math.max(0, start * (1 - (t - from) / (to - from)));
}

/** @param recordings Echo only: [{ seat, frames: [[x, y, aim, fired], ...] }] */
export function createWorld(game, round = 0, recordings = []) {
  const g = GAMES[game];
  const dist = game === 'sumo' ? 220 : game === 'echo' ? 360 : 300;
  // Echo turns the start points each round, so nobody starts on top of a ghost.
  const turn = game === 'echo' ? round * ((2 * Math.PI) / 5) : 0;
  const players = [0, 1].map((seat) => {
    const a = turn + (seat === 0 ? Math.PI : 0);
    return {
      x: Math.cos(a) * dist, y: Math.sin(a) * dist, vx: 0, vy: 0, aim: a + Math.PI,
      hp: g.hp ?? 1, ammo: g.ammo ?? 0, sinceShot: 99, cooldown: 0,
      charging: false, charge: 0, dash: 0, outside: 0, alive: true,
      swing: 0, energy: 1, trail: [],
    };
  });
  return {
    game, tick: 0, t: 0, players, bullets: [], nextBullet: 1, events: [],
    ghosts: recordings.map((r) => {
      const [x, y, aim] = r.frames[0];
      return { seat: r.seat, frames: r.frames, x, y, aim, alive: true };
    }),
    frames: [[], []],
    // Deflect: the ball starts in the middle and hunts each player first in turn.
    ball: game === 'deflect' ? { x: 0, y: 0, vx: 0, vy: 0, target: round % 2, speed: GAMES.deflect.ball.speed } : null,
    result: null, // null while playing, then 0, 1 or 'draw'
  };
}

export function step(w, inputs) {
  if (w.result !== null) return;
  w.players.forEach((p, i) => { p.aim = inputs[i].aim; });
  if (w.game === 'sumo') stepSumo(w, inputs);
  else if (w.game === 'deflect') stepDeflect(w, inputs);
  else if (w.game === 'trails') stepTrails(w, inputs);
  else stepShooter(w, inputs);
  w.tick += 1;
  w.t = w.tick * DT;
  const [a, b] = w.players;
  if (!a.alive && !b.alive) w.result = 'draw';
  else if (!a.alive) w.result = 1;
  else if (!b.alive) w.result = 0;
}

function move(p, friction) {
  const f = Math.exp(-friction * DT);
  p.vx *= f;
  p.vy *= f;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
}

function stepSumo(w, inputs) {
  const g = GAMES.sumo;
  w.players.forEach((p, i) => {
    const input = inputs[i];
    p.cooldown = Math.max(0, p.cooldown - DT);
    p.dash = Math.max(0, p.dash - DT);
    if (!p.charging && p.cooldown === 0 && (input.press || input.held)) {
      p.charging = true;
      p.charge = 0;
    }
    if (p.charging) {
      p.charge = Math.min(1, p.charge + DT / g.chargeTime);
      if (!input.held) {
        const power = g.dashMin + g.dashExtra * p.charge;
        p.vx += Math.cos(p.aim) * power;
        p.vy += Math.sin(p.aim) * power;
        p.charging = false;
        p.charge = 0;
        p.cooldown = g.recover;
        p.dash = 0.5;
        w.events.push({ k: 'dash', x: p.x, y: p.y, s: i });
      }
    }
    move(p, p.charging ? g.chargeFriction : g.friction);
  });

  const [a, b] = w.players;
  const hit = separate(a, b, g.radius * 2);
  if (hit) {
    const closing = (a.vx - b.vx) * hit.nx + (a.vy - b.vy) * hit.ny;
    if (closing > 0) {
      // Equal weights swap speed. A dash hits harder, and charging leaves you open.
      const taken = (me, other) => (other.dash > 0 ? 1.2 : 1) * (me.charging ? 1.3 : 1);
      const ka = closing * taken(a, b);
      const kb = closing * taken(b, a);
      a.vx -= hit.nx * ka; a.vy -= hit.ny * ka;
      b.vx += hit.nx * kb; b.vy += hit.ny * kb;
      w.events.push({ k: 'bump', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.round(closing) });
    }
  }

  const r = zoneRadius('sumo', w.t + DT);
  w.players.forEach((p, i) => {
    if (Math.hypot(p.x, p.y) > r || r === 0) {
      p.alive = false;
      w.events.push({ k: 'fall', x: p.x, y: p.y, s: i });
    }
  });
}

/** Pushes two overlapping circles apart. Returns the direction from a to b. */
function separate(a, b, min) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  if (d >= min) return null;
  if (d === 0) { dx = 1; dy = 0; d = 1; }
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  return { nx, ny };
}

function walk(p, input, speed) {
  const len = Math.max(1, Math.hypot(input.mx, input.my));
  const ease = 1 - Math.exp(-18 * DT);
  p.vx += ((input.mx / len) * speed - p.vx) * ease;
  p.vy += ((input.my / len) * speed - p.vy) * ease;
}

const turnBy = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

function stepDeflect(w, inputs) {
  const g = GAMES.deflect;
  const { ball } = w;
  w.players.forEach((p, i) => {
    p.cooldown = Math.max(0, p.cooldown - DT);
    p.swing = Math.max(0, p.swing - DT);
    if (inputs[i].press && p.cooldown === 0) {
      p.swing = g.swing;
      p.cooldown = g.swingGap;
      w.events.push({ k: 'swing', x: p.x, y: p.y, s: i });
    }
    walk(p, inputs[i], g.speed);
    move(p, 0);
    collideArena(p, g, 0);
  });
  separate(w.players[0], w.players[1], g.radius * 2);

  const seat = ball.target;
  const p = w.players[seat];
  ball.speed *= g.ball.growth ** DT;
  const wanted = Math.atan2(p.y - ball.y, p.x - ball.x);
  const now = ball.vx || ball.vy ? Math.atan2(ball.vy, ball.vx) : wanted;
  const turn = (ball.speed / 110) * DT; // faster balls also turn faster, so nobody can just run
  const d = turnBy(now, wanted);
  const a = now + Math.sign(d) * Math.min(Math.abs(d), turn);
  ball.vx = Math.cos(a) * ball.speed;
  ball.vy = Math.sin(a) * ball.speed;
  // Small steps, so a very fast ball cannot jump over a player.
  const steps = Math.ceil((ball.speed * DT) / 12);
  for (let n = 0; n < steps; n++) {
    ball.x += (ball.vx * DT) / steps;
    ball.y += (ball.vy * DT) / steps;
    const dist = Math.hypot(ball.x - p.x, ball.y - p.y);
    if (p.swing > 0 && dist < g.reach) {
      const sharp = g.swing - p.swing <= g.sharp;
      ball.speed *= sharp ? g.ball.sharpHit : g.ball.hit;
      ball.vx = Math.cos(p.aim) * ball.speed;
      ball.vy = Math.sin(p.aim) * ball.speed;
      ball.target = 1 - seat;
      p.swing = 0;
      w.events.push({ k: sharp ? 'sharp' : 'deflect', x: ball.x, y: ball.y, s: seat });
      return;
    }
    if (dist < g.radius + g.ball.radius) {
      damage(w, seat);
      return;
    }
  }
}

function stepTrails(w, inputs) {
  const g = GAMES.trails;
  const touch = (g.radius + 3) ** 2;
  w.players.forEach((p, i) => {
    p.dir ??= Math.atan2(-p.y, -p.x);
    const d = turnBy(p.dir, inputs[i].aim);
    p.dir += Math.sign(d) * Math.min(Math.abs(d), g.turn * DT);
    p.aim = p.dir;
    const boost = inputs[i].held && p.energy > 0;
    p.energy = boost ? Math.max(0, p.energy - DT / g.boostTime) : Math.min(1, p.energy + DT / 6);
    const speed = (g.speed + g.growth * w.t) * (boost ? g.boost : 1);
    p.x += Math.cos(p.dir) * speed * DT;
    p.y += Math.sin(p.dir) * speed * DT;
    const end = p.trail.at(-1);
    if (!end || Math.hypot(p.x - end[0], p.y - end[1]) >= g.gap) p.trail.push([Math.round(p.x), Math.round(p.y)]);
  });
  w.players.forEach((p, i) => {
    const wall = Math.max(Math.abs(p.x), Math.abs(p.y)) > g.half - g.radius;
    const crash = w.players.some((o, n) => {
      const end = n === i ? o.trail.length - 5 : o.trail.length; // you always touch your newest points
      for (let k = 0; k < end; k++) {
        const dx = o.trail[k][0] - p.x;
        const dy = o.trail[k][1] - p.y;
        if (dx * dx + dy * dy < touch) return true;
      }
      return false;
    });
    if (!wall && !crash) return;
    p.alive = false;
    w.events.push({ k: 'kill', x: p.x, y: p.y, s: i });
  });
}

function stepShooter(w, inputs) {
  const g = GAMES[w.game];
  const recoil = w.game === 'recoil';

  w.players.forEach((p, i) => {
    const input = inputs[i];
    p.cooldown = Math.max(0, p.cooldown - DT);
    p.sinceShot += DT;
    if (recoil && p.ammo < g.ammo && p.sinceShot >= g.reload) {
      p.ammo = g.ammo;
      w.events.push({ k: 'reload', x: p.x, y: p.y, s: i });
    }

    if (!recoil) walk(p, input, g.speed);

    const fired = input.press && p.cooldown === 0 && (!recoil || p.ammo > 0);
    if (fired) {
      p.cooldown = g.fireGap;
      p.sinceShot = 0;
      shoot(w, i, p.x, p.y, p.aim);
      if (recoil) {
        p.ammo -= 1;
        p.vx -= Math.cos(p.aim) * g.kick;
        p.vy -= Math.sin(p.aim) * g.kick;
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > g.maxSpeed) { p.vx *= g.maxSpeed / speed; p.vy *= g.maxSpeed / speed; }
      }
    }
    if (!recoil) w.frames[i].push([round1(p.x), round1(p.y), round2(p.aim), fired ? 1 : 0]);

    move(p, recoil ? g.friction : 0);
    collideArena(p, g, recoil ? 0.8 : 0);
  });

  const [a, b] = w.players;
  const hit = separate(a, b, g.radius * 2);
  if (hit && recoil) {
    const closing = (a.vx - b.vx) * hit.nx + (a.vy - b.vy) * hit.ny;
    if (closing > 0) {
      a.vx -= hit.nx * closing; a.vy -= hit.ny * closing;
      b.vx += hit.nx * closing; b.vy += hit.ny * closing;
    }
  }

  for (const ghost of w.ghosts) {
    if (!ghost.alive) continue;
    const frame = ghost.frames[w.tick];
    if (!frame) { ghost.alive = false; continue; }
    [ghost.x, ghost.y, ghost.aim] = frame;
    if (frame[3]) shoot(w, ghost.seat, ghost.x, ghost.y, ghost.aim, true);
  }

  stepBullets(w, g);

  const r = zoneRadius(w.game, w.t + DT);
  w.players.forEach((p, i) => {
    if (Math.hypot(p.x, p.y) <= r && r > 0) { p.outside = 0; return; }
    p.outside += DT;
    if (p.outside >= g.zoneGrace) {
      p.outside = 0;
      damage(w, i);
    }
  });
}

function shoot(w, seat, x, y, aim, ghost = false) {
  const g = GAMES[w.game];
  const dx = Math.cos(aim);
  const dy = Math.sin(aim);
  w.bullets.push({
    id: w.nextBullet++, s: seat, ghost,
    x: x + dx * g.radius, y: y + dy * g.radius,
    vx: dx * g.bulletSpeed, vy: dy * g.bulletSpeed,
  });
  w.events.push({ k: 'shot', x, y, s: seat });
}

function damage(w, seat) {
  const p = w.players[seat];
  p.hp -= 1;
  if (p.hp <= 0) p.alive = false;
  w.events.push({ k: p.alive ? 'hit' : 'kill', x: p.x, y: p.y, s: seat });
}

function stepBullets(w, g) {
  w.bullets = w.bullets.filter((b) => {
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    if (Math.abs(b.x) > g.half || Math.abs(b.y) > g.half) return false;
    if (g.pillars.some(([x, y, r]) => Math.hypot(b.x - x, b.y - y) < r + BULLET_RADIUS)) return false;

    const reach = g.radius + BULLET_RADIUS;
    const enemy = 1 - b.s;
    const p = w.players[enemy];
    if (p.alive && Math.hypot(b.x - p.x, b.y - p.y) < reach) {
      p.vx += b.vx * 0.25;
      p.vy += b.vy * 0.25;
      damage(w, enemy);
      return false;
    }
    const ghost = w.ghosts.find((o) => o.alive && o.seat === enemy && Math.hypot(b.x - o.x, b.y - o.y) < reach);
    if (ghost) {
      ghost.alive = false;
      w.events.push({ k: 'ghost', x: ghost.x, y: ghost.y, s: enemy });
      return false;
    }
    return true;
  });
}

function collideArena(p, g, bounce) {
  const max = g.half - g.radius;
  for (const [pos, vel] of [['x', 'vx'], ['y', 'vy']]) {
    if (Math.abs(p[pos]) > max) {
      p[pos] = Math.sign(p[pos]) * max;
      if (p[pos] * p[vel] > 0) p[vel] *= -bounce;
    }
  }
  for (const [x, y, r] of g.pillars) {
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const min = r + g.radius;
    if (d >= min) continue;
    const nx = dx / d;
    const ny = dy / d;
    p.x = x + nx * min;
    p.y = y + ny * min;
    const into = p.vx * nx + p.vy * ny;
    if (into < 0) {
      p.vx -= (1 + bounce) * into * nx;
      p.vy -= (1 + bounce) * into * ny;
    }
  }
}

export const round1 = (n) => Math.round(n * 10) / 10;
export const round2 = (n) => Math.round(n * 100) / 100;
