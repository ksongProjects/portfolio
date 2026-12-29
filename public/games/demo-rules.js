// What the demo on the website needs to know of the rules: one map, one weapon, everyone alone.
// The server runs the game, see mini-games-server/rules. The page only walks your own steps at once and shows where a
// shot would go. The test demo-rules.test.js on the server compares both, so change them together.

export const DT = 1 / 60;
const ticks = (seconds) => Math.round(seconds / DT);
export const BLAST = ticks(0.45);
const WALK = 4.8; // cells a second
export const HEARTS = 4;
/** range: cells, mag: shots before it reloads all of them, gap: seconds between those, reload: seconds, flight: seconds in the air [at least, more per cell], splash: how far the water goes. */
export const PISTOL = { name: 'Splash Pistol', about: 'Two water bombs, one right after the other', range: 6, mag: 2, gap: 0.3, reload: 1.5, flight: [0.24, 0.04], splash: 1 };
/** A short run that no water hurts. time: ticks it takes, speed: cells a second, cool: ticks until the next. */
export const DASH = { time: ticks(0.18), speed: 14, cool: ticks(3), safe: ticks(0.25) };
/** Bricks lie where boxes broke. */
export const BRICKS = { most: 6 };
export const BUILDS = {
  wall: { name: 'Wall', cost: 1, hits: 2 },
  roof: { name: 'Roof', cost: 3, hits: 1 },
  turret: { name: 'Turret', cost: 5, hits: 2 },
};
const ARM = 2; // cells; how far away you can build
export const TIDE = { start: 90, every: 6, warn: 3, island: 1, end: 20 }; // seconds; the island is 3 by 3 cells

const FRONT = 0.5; // from the middle of a player to the front, in cells: against a wall you stand right in the middle of your cell
const BODY = 0.24; // and to each side; slim enough that openings feel wide and easy to enter
const EDGE = 1e-3; // so touching a wall does not count as being in it

export const COLORS = ['#ff5a5f', '#3fa7ff', '#ffd23f', '#4ccf6b'];
export const DIRS = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]; // still, up, right, down, left

// ---------- the board: # wall   x box   1 2 3 tough box   . floor   b brick   ~ water ----------

export const seconds = (w) => w.tick * DT;
const inside = (w, x, y) => x >= 0 && y >= 0 && x < w.wide && y < w.tall;
const at = (w, x, y) => (inside(w, x, y) ? w.grid[y * w.wide + x] : '#');
export const isBox = (c) => 'x123'.includes(c);
const wallAt = (w, x, y) => (inside(w, x, y) ? w.walls.get(y * w.wide + x) : undefined);
/** Can this player walk into this cell? Your own walls let you through. */
export function isFree(w, x, y, p) {
  if ('#x123~'.includes(at(w, x, y))) return false;
  const wall = wallAt(w, x, y);
  return !wall || wall.owner === p.seat;
}

/** How far the tide has come in: whole rings under water, and whether the next one is about to go. */
export function tideOf(t, wide) {
  const last = (wide - 1) / 2 - TIDE.island;
  const since = t - TIDE.start;
  if (since < 0) return { rings: 0, warn: false, last };
  const rings = Math.min(last, Math.floor(since / TIDE.every));
  return { rings, warn: rings < last && since % TIDE.every >= TIDE.every - TIDE.warn, last };
}
/** After how many rings a cell is under water. The water has further to go from the sides than from above and below, and comes in evenly. */
export function ringOf(x, y, { wide, tall }) {
  const steps = ((wide - 1) / 2 - TIDE.island) / ((tall - 1) / 2 - TIDE.island);
  return Math.min(x, wide - 1 - x, Math.ceil((Math.min(y, tall - 1 - y) + 1) * steps) - 1);
}

// ---------- walking ----------

/**
 * Goes up to `dist` along one axis and returns how far it got. Only stepping into a closed
 * cell is refused, so nobody ever gets stuck in one.
 */
function slide(w, p, axis, sign, dist) {
  const across = axis === 'x' ? 'y' : 'x';
  const open = (a, c) => (axis === 'x' ? isFree(w, a, c, p) : isFree(w, c, a, p));
  const from = p[axis];
  let most = dist;
  const next = Math.round(from + sign * (dist + FRONT - EDGE));
  if (next !== Math.round(from)) {
    const end = Math.round(p[across] + BODY - EDGE);
    for (let c = Math.round(p[across] - BODY + EDGE); c <= end; c += 1) {
      if (!open(next, c)) most = Math.max(0, Math.min(most, (next - from) * sign - 0.5 - FRONT));
    }
  }
  p[axis] = from + sign * most;
  return most;
}

/** Towards the middle of the cell along one axis. */
function centre(w, p, axis, most) {
  const off = Math.round(p[axis]) - p[axis];
  if (off) slide(w, p, axis, Math.sign(off), Math.min(Math.abs(off), most));
}

/** Stopped by a corner only? Then slip sideways towards the opening. */
function roundCorner(w, p, axis, sign, dist) {
  const across = axis === 'x' ? 'y' : 'x';
  const open = (a, c) => (axis === 'x' ? isFree(w, a, c, p) : isFree(w, c, a, p));
  const here = Math.round(p[axis]);
  const line = Math.round(p[across]);
  const off = p[across] - line;
  let to = line;
  if (!open(here + sign, line)) {
    const neg = open(here, line - 1) && open(here + sign, line - 1);
    const pos = open(here, line + 1) && open(here + sign, line + 1);
    if (neg && pos) {
      if (Math.abs(off) < 0.08) return;
      to = line + Math.sign(off);
    } else if (neg && off <= 0.35) to = line - 1;
    else if (pos && off >= -0.35) to = line + 1;
    else return;
  }
  const gap = to - p[across];
  if (gap) slide(w, p, across, Math.sign(gap), Math.min(dist, Math.abs(gap)));
}

/**
 * Walk one tick, or dash. `also` is a second direction held at the same time, for walking diagonally.
 * Whoever walks is led to the middle of the row or column, or to the diagonal through the
 * middle of the cells, without getting faster.
 */
export function move(w, p, dir, also = 0, dash = 0) {
  if (p.wind) p.wind -= 1;
  if (dash && !p.wind) Object.assign(p, { rush: DASH.time, way: (dir || p.dir) * 5 + (dir ? also : 0), wind: DASH.cool });
  const rushes = p.rush > 0;
  if (rushes) {
    p.rush -= 1;
    dir = Math.floor(p.way / 5);
    also = p.way % 5;
  }
  p.moving = dir > 0;
  if (!dir) return;
  p.dir = dir;
  const dist = (rushes ? DASH.speed : WALK) * DT;
  const axisOf = (d) => (d % 2 ? 'y' : 'x');
  const signOf = (d) => DIRS[d][0] + DIRS[d][1];
  const go = (d, far) => slide(w, p, axisOf(d), signOf(d), far);
  const corner = (d, far) => {
    const [x, y] = [p.x, p.y];
    roundCorner(w, p, axisOf(d), signOf(d), far);
    return p.x !== x || p.y !== y;
  };
  const tiny = 1e-6;
  /** Straight on, and a little sideways as long as that is needed. */
  const straight = (d, far) => {
    const across = axisOf(d) === 'x' ? 'y' : 'x';
    const aside = Math.min(Math.abs(Math.round(p[across]) - p[across]), far * 0.6);
    const want = Math.sqrt(far * far - aside * aside);
    const done = go(d, want);
    if (done >= want - tiny) centre(w, p, across, aside);
    else if (done > tiny) corner(d, far - done);
    else if (!corner(d, far)) centre(w, p, axisOf(d), far); // nowhere to go
    return done;
  };
  if (!also || also % 2 === dir % 2) { straight(dir, dist); return; }

  const part = dist * Math.SQRT1_2;
  const before = { x: p.x, y: p.y };
  const lean = signOf(dir) * signOf(also);
  const line = p.x - lean * p.y;
  const off = Math.round(line) - line;
  const fix = Math.min(Math.abs(off) / 2, part * 0.4) * Math.sign(off);
  const each = Math.sqrt(part * part - fix * fix);
  const a = go(dir, each);
  const b = go(also, each);
  if (a > tiny && b > tiny) {
    if (fix) { slide(w, p, 'x', Math.sign(fix), Math.abs(fix)); slide(w, p, 'y', -lean * Math.sign(fix), Math.abs(fix)); }
    return;
  }
  // One way is blocked: walk along the wall at full speed instead of stopping.
  Object.assign(p, before);
  if (a <= tiny && b <= tiny) { if (!corner(dir, dist)) corner(also, dist); } else straight(a > tiny ? dir : also, dist);
}

// ---------- shooting and building ----------

/** Every cell that a shot makes wet, with the sides where the water goes on (1 up, 2 right, 4 down, 8 left). */
export function splashOf(w, { x: bx, y: by, splash }) {
  const i = by * w.wide + bx;
  if (w.roofs.has(i)) return []; // it takes all of it
  if (w.walls.has(i)) return [{ x: bx, y: by, sides: 0 }];
  const cells = [{ x: bx, y: by, sides: 15 }];
  if (at(w, bx, by) === '~') return cells;
  for (let d = 1; d <= 4; d += 1) {
    const [dx, dy] = DIRS[d];
    const forward = 1 << (d - 1);
    const back = 1 << ((d + 1) % 4);
    for (let n = 1; n <= splash; n += 1) {
      const x = bx + dx * n;
      const y = by + dy * n;
      const c = at(w, x, y);
      if (c === '#' || c === '~') {
        if (n > 1) cells.at(-1).sides = back; // the water ends against a wall
        break;
      }
      const last = n === splash || isBox(c) || !!wallAt(w, x, y); // these stop the water
      cells.push({ x, y, sides: last ? back : back | forward });
      if (last) break;
    }
  }
  return cells;
}

/** Where the bomb of a player comes down when they point at `to`: { x, y, time in ticks }. It flies over walls but never lands on one. */
export function landingOf(w, p, to) {
  const { range, flight } = PISTOL;
  const far = Math.hypot(to.x - p.x, to.y - p.y);
  const [ux, uy] = far > 0.05 ? [(to.x - p.x) / far, (to.y - p.y) / far] : DIRS[p.dir];
  const within = (n, end) => Math.max(0, Math.min(end - 1, Math.round(n))); // pointing out of the map means its edge, not your own feet
  let [x, y] = [Math.round(p.x), Math.round(p.y)];
  for (let d = Math.min(far, range); d > 0; d -= 0.25) {
    const [cx, cy] = [within(p.x + ux * d, w.wide), within(p.y + uy * d, w.tall)];
    if (at(w, cx, cy) !== '#') { [x, y] = [cx, cy]; break; }
  }
  return { x, y, time: ticks(flight[0] + flight[1] * Math.hypot(x - p.x, y - p.y)) };
}
export const angleTo = (p, to) => Math.atan2(to.y - p.y, to.x - p.x);

/** The cell where this player would build when they point at `to`: there, or as near to it as they reach. Without a place: a wall or a turret ahead, a roof over themselves. */
export function buildCell(p, what, to) {
  if (!to) { const [dx, dy] = what === 'roof' ? DIRS[0] : DIRS[p.dir]; return [Math.round(p.x) + dx, Math.round(p.y) + dy]; }
  const far = Math.hypot(to.x - p.x, to.y - p.y);
  const k = Math.min(1, ARM / (far || 1));
  return [Math.round(p.x + (to.x - p.x) * k), Math.round(p.y + (to.y - p.y) * k)];
}
export function canBuild(w, seat, what, x, y) {
  const p = w.players[seat];
  const i = y * w.wide + x;
  if (!p.alive || p.bricks < BUILDS[what].cost || !'.b'.includes(at(w, x, y)) || w.walls.has(i)) return false;
  if (what === 'turret' && [...w.walls.values()].some((b) => b.turret && b.owner === seat)) return false;
  if (what === 'roof') return !w.roofs.has(i);
  return !w.players.some((o, n) => o?.alive && n !== seat && Math.round(o.x) === x && Math.round(o.y) === y);
}

// ---------- over the wire: what the server sends, see `pack` and `packBoard` there ----------

export function unpack(s) {
  return {
    tick: s.tick,
    over: s.over,
    players: s.players.map((p, seat) => p && { seat, alive: !!p[0], x: p[1], y: p[2], dir: p[3], moving: !!p[4], hearts: p[7], aim: p[8], load: p[9], safe: p[10], by: p[12], kos: p[13], bricks: p[14], most: p[16] ?? HEARTS, rounds: p[17] ?? 0, wind: p[19] ?? 0, rush: p[20] ?? 0, way: p[21] ?? 0 }),
    shots: s.shots.map(([id, owner, , fx, fy, x, y, left, time, splash, , , , turret]) => ({ id, owner, fx, fy, x, y, left, time, splash, turret: !!turret })),
    blasts: s.blasts.map(([i, sides, left]) => ({ i, sides, left })),
  };
}
const builds = (list) => new Map(list.map(([i, owner, hits, turret]) => [i, { owner, hits, ...(turret && { turret: true }) }]));
export const unpackBoard = ({ wide, tall, grid, walls, roofs }) => ({ wide, tall, grid, walls: builds(walls), roofs: builds(roofs) });
