import { BLAST, BRICKS, BUILDS, DASH, DIRS, DT, TIDE, at, canBuild, canSee, cellOf, comesBack, friends, hopOf, inRush, isBox, isCrown, isFree, isSiege, landings, mates, onHill, partOf, ringOf, rollAt, seconds, secondsToCross, speedOf, splashOf, surpriseCells, surpriseNow, teamOf, tideOf, towerAt, wayOf } from './arcade.js';
import { AMMO, AMMO_SLOTS, GUNS, STARTER, statsOf } from './arcade-gear.js';

const MARGIN = 0.12; // seconds kept free before and after a splash
const TIDE_AHEAD = 5; // seconds before the water comes that a bot starts to leave
const FAR = 14; // steps; a bot does not plan further than this

/** What a bot of this skill brings along. */
export function botKit(skill, random = Math.random) {
  const some = (list) => list[Math.floor(random() * list.length)];
  const ammo = Object.keys(AMMO);
  const kit = { gun: skill < 0.3 ? STARTER : some(Object.keys(GUNS)), ammo: [] };
  while (kit.ammo.length < Math.min(AMMO_SLOTS, Math.floor(skill * 2.4))) kit.ammo.push(ammo.splice(Math.floor(random() * ammo.length), 1)[0]);
  return kit;
}

/** For each cell: when water first comes and when it is gone, in seconds from now. */
function dangers(w, seat) {
  const from = new Float32Array(w.grid.length).fill(Infinity);
  const to = new Float32Array(w.grid.length).fill(-Infinity);
  const mark = (i, a, b) => { from[i] = Math.min(from[i], a); to[i] = Math.max(to[i], b); };
  const splash = (x, y, shot, t) => { for (const c of splashOf(w, { ...shot, x, y })) mark(c.y * w.wide + c.x, t, t + BLAST * DT); };
  for (const s of w.shots) {
    if (mates(w, s.owner, seat)) continue;
    splash(s.x, s.y, s, s.left * DT);
    if (s.roll) { // it bursts at the first one it meets, so its whole way is dangerous
      for (let left = s.left; left > 0; left -= 3) {
        const now = rollAt({ ...s, left });
        mark(Math.round(now.y) * w.wide + Math.round(now.x), 0, (s.left - left) * DT + 0.2);
      }
    }
    const on = hopOf(w, s);
    if (on) splash(on.x, on.y, s, (s.left + on.time) * DT);
  }
  for (const [i, blast] of w.blasts) if (blast.wet.some((o) => !mates(w, o.owner, seat))) mark(i, 0, blast.left * DT);
  const s = surpriseNow(w);
  if (s && (s.on || s.warn) && (s.kind === 'flood' || s.kind === 'ice')) for (const i of surpriseCells(w.map, s.round)) mark(i, s.on ? 0 : s.next, s.on ? s.next : Infinity);
  const { last } = tideOf(0, w.wide);
  const now = seconds(w);
  if (now > TIDE.start - TIDE_AHEAD && !comesBack(w.map) && !w.trip && !w.wave) {
    for (let i = 0; i < from.length; i += 1) {
      const ring = ringOf(i % w.wide, Math.floor(i / w.wide), w);
      const comes = TIDE.start + (ring + 1) * TIDE.every - now;
      if (ring < last && comes < TIDE_AHEAD) mark(i, comes, Infinity);
    }
  }
  return { from, to };
}

/** The four ways in any order. With a fixed one, bots would always dodge the same way, which is forward for one team only. */
function anyOrder(random) {
  const ways = [1, 2, 3, 4];
  for (let i = 3; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [ways[i], ways[j]] = [ways[j], ways[i]]; }
  return ways;
}

/** Every cell the player can walk to without getting wet on the way, nearest first. */
function walk(w, p, { from, to }, ways) {
  const [sx, sy] = cellOf(p);
  const start = sy * w.wide + sx;
  const steps = new Map([[start, { i: start, x: sx, y: sy, n: 0, t: 0, back: null }]]);
  for (const here of steps.values()) { // grows while it runs
    if (here.n >= FAR) break;
    for (const d of ways) {
      const perCell = secondsToCross(w, p, here.x, here.y, d);
      const t = here.t + perCell;
      const x = here.x + DIRS[d][0];
      const y = here.y + DIRS[d][1];
      const i = y * w.wide + x;
      if (steps.has(i) || !isFree(w, x, y, p)) continue;
      if (t + perCell / 2 + MARGIN > from[i] && t - perCell / 2 - MARGIN < to[i]) continue;
      steps.set(i, { i, x, y, n: here.n + 1, t, back: here });
    }
  }
  return [...steps.values()];
}

/** For each cell how far it is from there to a cell where `isGoal`, with a detour for each box or wall that has to be shot away. */
export function distances(w, p, isGoal) {
  const far = new Float32Array(w.grid.length).fill(Infinity);
  const rounds = [[]]; // cells by distance
  for (let i = 0; i < far.length; i += 1) if (isGoal(i)) { far[i] = 0; rounds[0].push(i); }
  for (let n = 0; n < rounds.length; n += 1) {
    for (const i of rounds[n] ?? []) {
      if (far[i] < n) continue;
      for (let d = 1; d <= 4; d += 1) {
        const x = (i % w.wide) + DIRS[d][0];
        const y = Math.floor(i / w.wide) + DIRS[d][1];
        if ('#~CT'.includes(at(w, x, y))) continue;
        const next = n + (isFree(w, x, y, p) ? 1 : 5);
        const j = y * w.wide + x;
        if (next < far[j]) { far[j] = next; (rounds[next] ??= []).push(j); }
      }
    }
  }
  return far;
}

function pathTo(goal) {
  const path = [];
  for (let s = goal; s.back; s = s.back) path.unshift([s.x, s.y]);
  return path;
}

/**
 * `skill` from 0 to 1. A weak bot notices water late, waits before it shoots and misses more.
 * A strong one shoots at where its rival is going to be. In Core Siege one bot of each team guards the tower,
 * and on Crown Hill all of them want to be in the middle. Without `dashes` it only walks.
 */
export function createArcadeBot(skill, random = Math.random, dashes = true) {
  let path = [];
  let wait = Math.floor(random() * 10);
  let rest = 40 + random() * 60; // ticks until it wants to shoot
  let target = null; // where it points, and for how long still before it lets go
  let judged = 0; // the newest shot it has thought about dashing away from
  const seen = new Map(); // where everyone was a moment ago

  /** Would this shot get the player itself wet? */
  const risky = (w, p, to) => {
    const stats = statsOf(p);
    const [x, y] = cellOf(p);
    return landings(w, p, to).some((l) => {
      const on = hopOf(w, { fx: p.x, fy: p.y, x: l.x, y: l.y, hops: stats.hops });
      return [l, on].some((o) => o && splashOf(w, { ...stats, x: o.x, y: o.y }).some((c) => Math.abs(c.x - x) + Math.abs(c.y - y) < 1));
    });
  };

  /** Does a shot get there? One that rolls may meet something before. */
  const gets = (w, p, to) => !statsOf(p).roll || landings(w, p, to).some((l) => Math.hypot(l.x - p.x, l.y - p.y) > Math.hypot(to.x - p.x, to.y - p.y) - 1);

  let route = null; // where players come back: how far every cell is from where this bot wants to go
  const guards = (w, seat) => seat % 3 === 0 && !inRush(w);
  const towerOf = (w, team) => ({ x: team === w.left ? 2 : w.wide - 3, y: (w.tall - 1) / 2 });

  function pickTarget(w, seat, foes) {
    const p = w.players[seat];
    const stats = statsOf(p);
    if (isSiege(w.map)) {
      const tower = towerOf(w, 1 - teamOf(seat));
      const close = foes.some(({ f }) => Math.hypot(f.x - p.x, f.y - p.y) < stats.range);
      if (Math.hypot(tower.x - p.x, tower.y - p.y) < stats.range && random() < (close ? 0.25 : 0.85)) {
        const to = { x: tower.x + random() * 2 - 1, y: tower.y + random() * 2 - 1 };
        if (!risky(w, p, to) && gets(w, p, to)) return to;
      }
      const middle = { x: (w.wide - 1) / 2, y: (w.tall - 1) / 2 };
      if (w.chest && Math.hypot(middle.x - p.x, middle.y - p.y) < stats.range && random() < 0.3 && !risky(w, p, middle)) return middle;
    }
    const near = foes.filter(({ f }) => !f.safe && Math.hypot(f.x - p.x, f.y - p.y) < stats.range + 1 && Math.hypot(f.x - p.x, f.y - p.y) > (stats.near ?? (stats.roll ? 3.2 : 0)) - 1 && gets(w, p, f));
    if (near.length) {
      const { f, vx, vy } = near.reduce((a, b) => (Math.hypot(b.f.x - p.x, b.f.y - p.y) < Math.hypot(a.f.x - p.x, a.f.y - p.y) ? b : a));
      const flight = stats.flight[0] + stats.flight[1] * Math.hypot(f.x - p.x, f.y - p.y);
      const off = () => (random() + random() - 1) * (0.4 + (1 - skill) * 2.6);
      const lead = skill * flight * (0.3 + random() * 0.7); // they may turn, so not always all the way
      const to = { x: f.x + vx * lead + off(), y: f.y + vy * lead + off() };
      return risky(w, p, to) ? null : { ...to, target: f.seat };
    }
    if (route) { // what stands in the way?
      let [x, y] = cellOf(p);
      const ways = anyOrder(random).map((d) => DIRS[d]);
      for (let n = 0; n < 6; n += 1) {
        const [nx, ny] = ways.map(([dx, dy]) => [x + dx, y + dy]).reduce((a, b) => (at(w, ...b) !== '#' && route[b[1] * w.wide + b[0]] < (at(w, ...a) === '#' ? Infinity : route[a[1] * w.wide + a[0]]) ? b : a));
        [x, y] = [nx, ny];
        if (at(w, x, y) === '#') break;
        if (!isFree(w, x, y, p)) return risky(w, p, { x, y }) || towerAt(w, x, y) >= 0 ? null : { x, y };
      }
      return null;
    }
    // Nobody to hit: make way towards the nearest one.
    if (!foes.length) return null;
    const { f } = foes.reduce((a, b) => (Math.hypot(b.f.x - p.x, b.f.y - p.y) < Math.hypot(a.f.x - p.x, a.f.y - p.y) ? b : a));
    let best = null;
    let least = Infinity;
    for (let i = 0; i < w.grid.length; i += 1) {
      const wall = w.walls.get(i);
      if (!isBox(w.grid[i]) && (!wall || friends(w, wall.owner, seat))) continue;
      const to = { x: i % w.wide, y: Math.floor(i / w.wide) };
      const mine = Math.hypot(to.x - p.x, to.y - p.y);
      const cost = mine + Math.hypot(to.x - f.x, to.y - f.y);
      if (mine > 1.5 && mine < stats.range && cost < least && !risky(w, p, to)) { least = cost; best = to; }
    }
    return best;
  }

  function think(w, seat, foes, lost) {
    const p = w.players[seat];
    const [x, y] = cellOf(p);
    const here = y * w.wide + x;
    const danger = dangers(w, seat);
    const cells = walk(w, p, danger, anyOrder(random));
    path = [];
    if (danger.from[here] < Infinity) {
      const safe = cells.find((c) => danger.from[c.i] === Infinity);
      path = pathTo(safe ?? cells.reduce((a, c) => (danger.from[c.i] > danger.from[a.i] ? c : a)));
      return;
    }
    // Close enough to shoot, but not closer, and never long in one place.
    const { range } = statsOf(p);
    const late = w.trip || w.wave ? 0 : seconds(w) > TIDE.start - 15 ? 1.2 : 0.05;
    const wants = (c) => (w.grid[c.i] === 'b' && p.bricks < BRICKS.most ? 2.5 : 0);
    route = null;
    if (isCrown(w.map)) route = distances(w, p, (i) => onHill(w, { x: i % w.wide, y: Math.floor(i / w.wide) }) && '.b'.includes(w.grid[i]));
    if (w.trip && !teamOf(seat) && wayOf(w).length) route = distances(w, p, (i) => wayOf(w).includes(i));
    if (isSiege(w.map)) {
      const guard = guards(w, seat);
      const tower = towerOf(w, guard ? teamOf(seat) : 1 - teamOf(seat));
      const near = guard ? 4 : range * 0.8;
      const prey = !guard && seat % 3 === 1 ? foes.map(({ f }) => f).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] : null;
      const place = prey ?? tower;
      route = distances(w, p, (i) => Math.hypot((i % w.wide) - place.x, Math.floor(i / w.wide) - place.y) < near && '.b'.includes(w.grid[i]));
    }
    const like = (c) => {
      if (route) {
        const close = Math.min(9, ...foes.map(({ f }) => Math.hypot(f.x - c.x, f.y - c.y)));
        return -route[c.i] * 1.2 - Math.max(0, 3.5 - close) * (w.crown ? 0.4 : 1.5) - c.n * 0.1 + wants(c) + random() * 2.5;
      }
      const far = Math.min(...(foes.length ? foes.map(({ f }) => f) : lost).map((f) => Math.hypot(f.x - c.x, f.y - c.y)));
      return -(foes.length ? Math.abs(far - range * 0.65) : lost.length ? far : 0) - c.n * 0.2 + Math.min(late * ringOf(c.x, c.y, w), 9) + wants(c) + random() * 2.5;
    };
    let best = null;
    let most = -Infinity;
    for (const c of cells) {
      if (danger.from[c.i] < Infinity) continue;
      const value = like(c);
      if (value > most) { most = value; best = c; }
    }
    if (best) path = pathTo(best);
  }

  /** A roof against a shot that is about to land on us, a wall between us and a rival, and now and then a roof on our own tower. */
  function pickBuild(w, seat, foes) {
    const p = w.players[seat];
    if (!p.bricks || random() > skill) return null;
    const [x, y] = cellOf(p);
    const wish = (build, to) => (canBuild(w, seat, build, to.x, to.y) ? { build, aim: to } : null);
    if (p.bricks >= BUILDS.roof.cost) {
      if (w.shots.some((o) => o.x === x && o.y === y && o.left < 20 && !mates(w, o.owner, seat))) return wish('roof', { x, y });
      if (w.teams && random() < 0.05) {
        for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (Math.hypot(dx, dy) <= 2 && towerAt(w, x + dx, y + dy) === teamOf(seat) && random() < 0.4) return wish('roof', { x: x + dx, y: y + dy });
      }
    }
    if (p.bricks >= BUILDS.turret.cost && random() < 0.1) {
      const [dx, dy] = DIRS[1 + Math.floor(random() * 4)];
      const turret = wish('turret', { x: x + dx, y: y + dy });
      if (turret) return turret;
    }
    if (random() > 0.05) return null;
    const near = foes.map(({ f }) => [f.x - p.x, f.y - p.y]).filter(([dx, dy]) => { const far = Math.hypot(dx, dy); return far > 3 && far < 8; })[0];
    if (!near) return null;
    const flat = Math.abs(near[0]) > Math.abs(near[1]);
    return wish('wall', { x: x + (flat ? Math.sign(near[0]) : 0), y: y + (flat ? 0 : Math.sign(near[1])) });
  }

  /** Too late to walk away? Then dash, if it can and is good enough to see it in time. Returns the way, or 0. */
  function pickDash(w, seat) {
    const p = w.players[seat];
    if (!dashes || p.wind || p.rush || p.kind) return 0;
    const [x, y] = cellOf(p);
    for (const s of w.shots) {
      if (s.id <= judged || mates(w, s.owner, seat)) continue;
      const near = s.roll ? Math.hypot(rollAt(s).x - p.x, rollAt(s).y - p.y) < 1.6 : s.left <= 9;
      if (!near) continue;
      const wet = splashOf(w, s);
      if (!s.roll && !wet.some((c) => c.x === x && c.y === y)) continue;
      judged = s.id;
      if (random() > 0.1 + skill * 0.7) continue;
      const far = (DASH.speed * DASH.time * DT) | 0;
      const ways = anyOrder(random).filter((d) => Array.from({ length: far }, (_, n) => [x + DIRS[d][0] * (n + 1), y + DIRS[d][1] * (n + 1)]).every(([cx, cy]) => isFree(w, cx, cy, p)));
      const dry = ways.find((d) => !wet.some((c) => c.x === x + DIRS[d][0] * far && c.y === y + DIRS[d][1] * far));
      if (dry) return dry;
    }
    return 0;
  }

  /** Behind a gate nobody cares about you. */
  const elsewhere = (w, p, f) => !!w.trip && partOf(w.map, p.x) !== partOf(w.map, f.x);

  return (w, seat) => {
    const p = w.players[seat];
    if (!p?.alive || w.tick < 0) return null;
    const foes = w.players.flatMap((f, i) => {
      if (!f?.alive || i === seat || elsewhere(w, p, f)) return [];
      if (!mates(w, i, seat) && !canSee(w, p, f)) { if (!seen.has(i)) seen.set(i, { x: f.x, y: f.y }); return []; } // it remembers where they were
      const old = seen.get(i) ?? f;
      const pace = speedOf(f) / Math.max(speedOf(f), Math.hypot(f.x - old.x, f.y - old.y) / DT);
      seen.set(i, { x: f.x, y: f.y });
      return mates(w, i, seat) ? [] : [{ f, vx: ((f.x - old.x) / DT) * pace, vy: ((f.y - old.y) / DT) * pace }];
    });
    wait -= 1;
    if (wait <= 0) {
      wait = Math.round(4 + (1 - skill) * 18 + random() * 6);
      // Nobody in sight? Then look where the nearest one went into the corn.
      const lost = foes.length ? [] : w.players.flatMap((f, i) => (f?.alive && i !== seat && !mates(w, i, seat) && seen.has(i) ? [seen.get(i)] : []));
      think(w, seat, foes, lost);
    }

    let aim = null;
    let fire = 0;
    if (target) {
      aim = { x: target.x, y: target.y, target: target.target ?? -1 };
      target.left -= 1;
      if (target.left <= 0) { fire = risky(w, p, aim) ? 0 : 1; target = null; /* it walked on since it chose this */ rest = p.rounds > 1 ? ((1 - skill) * 30 + random() * 14) * (statsOf(p).mag > 3 ? 0.2 : 1) : ((1 - skill) * 70 + random() * 40) * Math.min(1, statsOf(p).reload); }
    } else if (!p.load && (rest -= 1) <= 0) {
      const to = pickTarget(w, seat, foes);
      if (to) target = { ...to, left: statsOf(p).mag > 3 && p.rounds < statsOf(p).mag ? 2 : 4 + (1 - skill) * 10 };
      else rest = 12;
    }
    const plan = !fire && w.tick % 6 === seat ? pickBuild(w, seat, foes) : null;
    const act = { also: 0, aim, target: aim?.target ?? -1, fire, ...plan };
    const away = pickDash(w, seat);
    if (away) { path = []; wait = 0; return { dir: away, dash: 1, ...act }; }

    // Go right to the middle of each cell: at the edge, one small step back is a step into the water.
    const [x, y] = cellOf(p);
    const ox = p.x - x;
    const oy = p.y - y;
    const centred = Math.abs(ox) < 0.08 && Math.abs(oy) < 0.08;
    const towards = Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? 4 : 2) : oy > 0 ? 1 : 3;
    if (centred && path.length && path[0][0] === x && path[0][1] === y) path.shift();
    const next = path[0] ?? [x, y];
    if (next[0] === x && next[1] === y) return { dir: centred ? 0 : towards, ...act };
    const dir = DIRS.findIndex(([dx, dy], d) => d && x + dx === next[0] && y + dy === next[1]);
    if (dir > 0) return { dir, ...act };
    path = []; // knocked off the path
    wait = 0;
    return { dir: 0, ...act };
  };
}
