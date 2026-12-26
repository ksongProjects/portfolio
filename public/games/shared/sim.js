// Rules and physics of Recoil. No network or drawing code here:
// the server runs it, the tests run it, and the client only reads constants.
// Units: the arena is centred on (0, 0). Time is in seconds.

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

export const RECOIL = {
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
  bounce: 0.8,
  maxSpeed: 900,
  bulletSpeed: 950,
  zone: { start: 640, from: 20, to: 55 },
  zoneGrace: 1,
  pillars: [[0, 0, 70], [0, -270, 45], [0, 270, 45]],
};

const BULLET_RADIUS = 8;

export const idleInput = () => ({ aim: 0, held: false, press: false });

/** The safe area shrinks to nothing, so every round has to end. */
export function zoneRadius(t) {
  const { start, from, to } = RECOIL.zone;
  if (t <= from) return start;
  return Math.max(0, start * (1 - (t - from) / (to - from)));
}

export function createWorld() {
  const players = [0, 1].map((seat) => ({
    x: seat ? 300 : -300, y: 0, vx: 0, vy: 0, aim: seat ? Math.PI : 0,
    hp: RECOIL.hp, ammo: RECOIL.ammo, sinceShot: 99, cooldown: 0, outside: 0, alive: true,
  }));
  return {
    tick: 0, t: 0, players, bullets: [], nextBullet: 1, events: [],
    result: null, // null while playing, then 0, 1 or 'draw'
  };
}

export function step(w, inputs) {
  if (w.result !== null) return;
  w.players.forEach((p, i) => control(w, p, i, inputs[i]));
  bump(w);
  stepBullets(w);

  const r = zoneRadius(w.t + DT);
  w.players.forEach((p, i) => {
    if (Math.hypot(p.x, p.y) <= r && r > 0) { p.outside = 0; return; }
    p.outside += DT;
    if (p.outside >= RECOIL.zoneGrace) {
      p.outside = 0;
      damage(w, i);
    }
  });

  w.tick += 1;
  w.t = w.tick * DT;
  const [a, b] = w.players;
  if (!a.alive && !b.alive) w.result = 'draw';
  else if (!a.alive) w.result = 1;
  else if (!b.alive) w.result = 0;
}

function control(w, p, seat, input) {
  const g = RECOIL;
  p.aim = input.aim;
  p.cooldown = Math.max(0, p.cooldown - DT);
  p.sinceShot += DT;
  if (p.ammo < g.ammo && p.sinceShot >= g.reload) {
    p.ammo = g.ammo;
    w.events.push({ k: 'reload', x: p.x, y: p.y, s: seat });
  }
  if (input.press && p.cooldown === 0 && p.ammo > 0) {
    p.cooldown = g.fireGap;
    p.sinceShot = 0;
    p.ammo -= 1;
    shoot(w, seat, p);
    p.vx -= Math.cos(p.aim) * g.kick;
    p.vy -= Math.sin(p.aim) * g.kick;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > g.maxSpeed) { p.vx *= g.maxSpeed / speed; p.vy *= g.maxSpeed / speed; }
  }
  const f = Math.exp(-g.friction * DT);
  p.vx *= f;
  p.vy *= f;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  collideArena(p);
}

/** Pushes two overlapping players apart. Equal weights swap speed. */
function bump({ players: [a, b] }) {
  const min = RECOIL.radius * 2;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  if (d >= min) return;
  if (d === 0) { dx = 1; dy = 0; d = 1; }
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return;
  a.vx -= nx * closing; a.vy -= ny * closing;
  b.vx += nx * closing; b.vy += ny * closing;
}

function shoot(w, seat, { x, y, aim }) {
  const dx = Math.cos(aim);
  const dy = Math.sin(aim);
  w.bullets.push({
    id: w.nextBullet++, s: seat,
    x: x + dx * RECOIL.radius, y: y + dy * RECOIL.radius,
    vx: dx * RECOIL.bulletSpeed, vy: dy * RECOIL.bulletSpeed,
  });
  w.events.push({ k: 'shot', x, y, s: seat });
}

function damage(w, seat) {
  const p = w.players[seat];
  p.hp -= 1;
  if (p.hp <= 0) p.alive = false;
  w.events.push({ k: p.alive ? 'hit' : 'kill', x: p.x, y: p.y, s: seat });
}

function stepBullets(w) {
  const g = RECOIL;
  w.bullets = w.bullets.filter((b) => {
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    if (Math.abs(b.x) > g.half || Math.abs(b.y) > g.half) return false;
    if (g.pillars.some(([x, y, r]) => Math.hypot(b.x - x, b.y - y) < r + BULLET_RADIUS)) return false;
    const foe = 1 - b.s;
    const p = w.players[foe];
    if (!p.alive || Math.hypot(b.x - p.x, b.y - p.y) >= g.radius + BULLET_RADIUS) return true;
    p.vx += b.vx * 0.25;
    p.vy += b.vy * 0.25;
    damage(w, foe);
    return false;
  });
}

function collideArena(p) {
  const { half, radius, bounce, pillars } = RECOIL;
  const max = half - radius;
  for (const [pos, vel] of [['x', 'vx'], ['y', 'vy']]) {
    if (Math.abs(p[pos]) > max) {
      p[pos] = Math.sign(p[pos]) * max;
      if (p[pos] * p[vel] > 0) p[vel] *= -bounce;
    }
  }
  for (const [x, y, r] of pillars) {
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const min = r + radius;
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
