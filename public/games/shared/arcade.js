// Rules of Insane Arcade. The server runs them; the browser uses `move` to show your own steps at once.
// Places are measured in cells. A player is in the cell that holds the middle of their body.

export const DT = 1 / 60;
export const SEATS = 6;
const ticks = (seconds) => Math.round(seconds / DT);
export const FUSE = ticks(3);
export const BLAST = ticks(0.45);
export const FLY = ticks(0.35);
export const COUNTDOWN = ticks(3.5);
export const SHIELD = ticks(3);
const SAFE_AFTER_RIDE = ticks(1);
const FRONT = 0.5; // from the middle of a player to the front, in cells: against a wall you stand right in the middle of your cell
const BODY = 0.35; // and to each side; less, so an opening is easy to walk into
const EDGE = 1e-3; // so touching a wall does not count as being in it
export const TIDE = { start: 90, every: 6, warn: 3, island: 1, end: 20 }; // seconds; the island is 3 by 3 cells

export const COLORS = ['#ff5a5f', '#3fa7ff', '#ffd23f', '#4ccf6b', '#b57bff', '#ff9440'];
/** In a team game seats 0 to 2 play against seats 3 to 5, and everyone wears the colour of their team. */
export const TEAMS = [{ name: 'Red team', color: '#ff5a5f' }, { name: 'Blue team', color: '#3fa7ff' }];
export const MODES = { solo: { name: 'Solo', about: 'Every player for themselves' }, teams: { name: 'Teams', about: `${SEATS / 2} against ${SEATS / 2}` } };
export const teamOf = (seat) => (seat < SEATS / 2 ? 0 : 1);
export const colorOf = (seat, teams) => (teams ? TEAMS[teamOf(seat)].color : COLORS[seat]);
/** Do these two play together? Nobody is their own mate: your own bubble always gets you. */
export const mates = (w, a, b) => !!w.teams && a !== b && a >= 0 && b >= 0 && teamOf(a) === teamOf(b);
export const DIRS = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]; // still, up, right, down, left
export const LIMITS = { bubbles: 8, range: 9, skates: 5 };
export const MEGA_RANGE = 12;

/** How good the bots are: the lowest and highest skill, see arcade-bot.js. */
export const LEVELS = { easy: { name: 'Easy', skill: [0, 0.2] }, normal: { name: 'Normal', skill: [0.35, 0.65] }, hard: { name: 'Hard', skill: [0.85, 1] } };
export const EMOTES = ['😂', '😱', '😡', '👍'];

/** What can lie on the floor. The keys are also the letters in the grid. */
export const ITEMS = {
  b: { name: 'Extra bubble', about: 'Place one more bubble at a time', weight: 26 },
  r: { name: 'Bomb', about: 'Your bubbles burst one block further', weight: 26 },
  s: { name: 'Roller skates', about: 'Move faster', weight: 22 },
  g: { name: 'Gloves', about: 'Throw a bubble over one block', weight: 9 },
  t: { name: 'Slow turtle', about: 'A slow ride that takes one hit for you', weight: 9 },
  T: { name: 'Fast turtle', about: 'A fast ride that takes one hit for you', weight: 5 },
};
const DROP_CHANCE = 0.3;

/** The one item you bring along. It works once. */
export const POCKETS = {
  shield: { name: 'Shield', about: 'Nothing hurts you for 3 seconds' },
  dart: { name: 'Dart', about: 'Bursts the first bubble in front of you' },
  mega: { name: 'Mega bubble', about: `Drops a bubble that bursts ${MEGA_RANGE} blocks far` },
  turtle: { name: 'Turtle', about: 'Calls a turtle to ride, slow or fast' },
};

/**
 * Only the top left quarter of each map is written down; the rest mirrors it.
 * # wall   x block   ? maybe a block   . floor   % tall corn, which hides you   ^ > v < belts, which carry you
 */
export const MAPS = {
  town: {
    name: 'Toy Town', about: 'Straight streets between pillars', fill: 0.7,
    quarter: [
      '????????',
      '?#?#?#??',
      '????????',
      '?#?#?#?#',
      '????????',
      '?#?#?#?#',
      '????????',
      '???#?#?.',
    ],
  },
  forest: {
    name: 'Pine Forest', about: 'Crooked paths and many corners', fill: 0.68,
    quarter: [
      '?????????',
      '??#?#?#??',
      '?#????#??',
      '???#?#???',
      '?#?#????#',
      '????#?#??',
      '?##??#?#?',
      '????#????',
      '??#???#?.',
    ],
  },
  harbor: {
    name: 'Old Harbor', about: 'The biggest map, with storehouses', fill: 0.62,
    quarter: [
      '??????????',
      '??????????',
      '??##?##???',
      '??#????#??',
      '????xx?#??',
      '??#?xx????',
      '??#????#??',
      '???##?##??',
      '?????????#',
      '????#????.',
    ],
  },
  ice: {
    name: 'Ice Lake', about: 'Few walls, so long bursts reach far', fill: 0.48,
    quarter: [
      '?????????',
      '?????????',
      '??#??#???',
      '???????#?',
      '???#?????',
      '??#???#??',
      '?????#???',
      '???#?????',
      '???????#.',
    ],
  },
  candy: {
    name: 'Candy Shop', about: 'The smallest map, so rivals meet early', fill: 0.66,
    quarter: [
      '???????',
      '?##????',
      '?#???#?',
      '????#??',
      '???#???',
      '??#???#',
      '??????.',
    ],
  },
  corn: {
    name: 'Corn Field', about: 'Tall corn hides whoever stands in it', fill: 0.7,
    tip: 'Corn hides you until a rival is right beside you. It shakes when someone walks through.',
    quarter: [
      '?????????',
      '?#?#??#??',
      '??%%%????',
      '?#%%?#?#?',
      '??%???%%?',
      '???#?%%#?',
      '?#??%%%??',
      '???#%#???',
      '????????.',
    ],
  },
  factory: {
    name: 'Robo Factory', about: 'Belts carry along whoever stands on them', fill: 0.7,
    tip: 'Belts carry you along. Walk with them to go faster.',
    quarter: [
      '?????????',
      '?#?#?#???',
      '??>>>>v??',
      '?#?#?#v#?',
      '??????v??',
      '?#<<<?v#?',
      '???#??v??',
      '?#?#?#??#',
      '????<<<?.',
    ],
  },
  moon: {
    name: 'Moon Base', about: 'Rooms with narrow doors', fill: 0.62,
    quarter: [
      '?????????',
      '?????#???',
      '??#??#?#?',
      '?????????',
      '?????#??#',
      '?##?##???',
      '???????#?',
      '??#???#??',
      '????#???.',
    ],
  },
};
export const sizeOf = (map) => MAPS[map].quarter.length * 2 - 1;

const FLIP_X = { '<': '>', '>': '<' };
const FLIP_Y = { '^': 'v', v: '^' };
const BELTS = { '^': 1, '>': 2, v: 3, '<': 4 }; // as in DIRS
const BELT_SPEED = 1.5; // cells a second
const grounds = {};
/** What never changes during a game: '%' corn, '^>v<' belts, or '' for each cell. */
export function groundOf(map) {
  const { quarter } = MAPS[map];
  const size = sizeOf(map);
  const mid = (size - 1) / 2;
  grounds[map] ??= Array.from({ length: size * size }, (_, i) => {
    const x = i % size;
    const y = Math.floor(i / size);
    let c = quarter[Math.min(y, size - 1 - y)][Math.min(x, size - 1 - x)];
    if (x > mid) c = FLIP_X[c] ?? c;
    if (y > mid) c = FLIP_Y[c] ?? c;
    return c === '%' || BELTS[c] ? c : '';
  });
  return grounds[map];
}
const groundAt = (w, x, y) => (at(w, x, y) === '#' ? '' : groundOf(w.map)[y * w.size + x] ?? '');
/** The direction in which a belt in this cell runs, or 0. */
export const beltAt = (w, x, y) => BELTS[groundAt(w, x, y)] ?? 0;
/** Corn hides a player from everyone who is not right beside them. Whoever is out sees all. */
export function canSee(w, me, other) {
  if (!me?.alive || groundAt(w, ...cellOf(other)) !== '%') return true;
  return Math.hypot(me.x - other.x, me.y - other.y) < 1.6;
}
/** Seconds to walk one cell from here in this direction. */
export const secondsToCross = (w, p, x, y, dir) => {
  const belt = beltAt(w, x, y);
  return 1 / (speedOf(p) + (!belt || belt % 2 !== dir % 2 ? 0 : belt === dir ? BELT_SPEED : -BELT_SPEED));
};

/** Corners first, opposite ones next to each other, then the middle of the top and the bottom. */
export function spawnsOf(size) {
  const end = size - 1;
  const mid = end / 2;
  return [[0, 0], [end, end], [end, 0], [0, end], [mid, 0], [mid, end]];
}

export function createGrid(map, random = Math.random) {
  const { quarter, fill } = MAPS[map];
  const size = sizeOf(map);
  const spawns = spawnsOf(size);
  const fold = (n) => Math.min(n, size - 1 - n);
  return Array.from({ length: size * size }, (_, i) => {
    const x = i % size;
    const y = Math.floor(i / size);
    const kind = quarter[fold(y)][fold(x)];
    if (kind === '#' || kind === '.') return kind;
    if (kind === '%' || BELTS[kind]) return '.';
    if (spawns.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 2)) return '.'; // room to dodge the first bubble
    return kind === 'x' || random() < fill ? 'x' : '.';
  });
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** `pockets` has one entry per seat: the item it brings, or null for an empty seat. */
export function createWorld({ map, pockets, teams = false, random = Math.random }) {
  const size = sizeOf(map);
  const spawns = spawnsOf(size);
  // Alone everyone gets any place. A team starts together, at the top or at the bottom.
  const any = shuffle(spawns.slice(0, pockets.filter(Boolean).length), random);
  const sides = teams ? shuffle([spawns.filter(([, y]) => !y), spawns.filter(([, y]) => y)], random).map((side) => shuffle(side, random)) : [];
  const players = pockets.map((pocket, seat) => {
    if (!pocket) return null;
    const [x, y] = (teams ? sides[teamOf(seat)] : any).pop();
    return {
      alive: true, x, y, dir: 3, moving: false, bubbles: 1, range: 2, skates: 0, gloves: false, ride: '', pocket,
      shield: 0, safe: 0, by: -1, kos: 0, outAt: null, held: { bubble: 0, use: 0 },
    };
  });
  return { map, size, teams, random, tick: -COUNTDOWN, grid: createGrid(map, random), version: 1, players, bubbles: [], blasts: new Map(), nextId: 1, over: null };
}

export const seconds = (w) => w.tick * DT;
export const speedOf = (p) => (p.ride === 't' ? 3.2 : p.ride === 'T' ? 7.6 : 4 + p.skates * 0.55);
export const cellOf = (p) => [Math.round(p.x), Math.round(p.y)];
const inside = (w, x, y) => x >= 0 && y >= 0 && x < w.size && y < w.size;
export const at = (w, x, y) => (inside(w, x, y) ? w.grid[y * w.size + x] : '#');
const solid = (c) => c === '#' || c === 'x' || c === '~';
export const bubbleAt = (w, x, y) => w.bubbles.find((b) => b.x === x && b.y === y);

/** Can someone walk into this cell? A bubble you already stand on never holds you back. */
export function isFree(w, x, y) {
  if (solid(at(w, x, y))) return false;
  const b = bubbleAt(w, x, y);
  return !b || b.fly > 0;
}

/** How far the tide has come in: whole rings under water, and whether the next one is about to go. */
export function tideOf(t, size) {
  const last = (size - 1) / 2 - TIDE.island;
  const since = t - TIDE.start;
  if (since < 0) return { rings: 0, warn: false, last };
  const rings = Math.min(last, Math.floor(since / TIDE.every));
  return { rings, warn: rings < last && since % TIDE.every >= TIDE.every - TIDE.warn, last };
}
export const ringOf = (x, y, size) => Math.min(x, y, size - 1 - x, size - 1 - y);

/**
 * Goes up to `dist` along one axis and returns how far it got. Only stepping into a closed
 * cell is refused, so nobody gets stuck on a bubble that appears where they stand.
 */
function slide(w, p, axis, sign, dist) {
  const across = axis === 'x' ? 'y' : 'x';
  const open = (a, c) => (axis === 'x' ? isFree(w, a, c) : isFree(w, c, a));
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
  const open = (a, c) => (axis === 'x' ? isFree(w, a, c) : isFree(w, c, a));
  const here = Math.round(p[axis]);
  const line = Math.round(p[across]);
  const off = p[across] - line;
  let to = line;
  if (!open(here + sign, line)) {
    to = line + Math.sign(off);
    if (Math.abs(off) < 0.25 || !open(here, to) || !open(here + sign, to)) return;
  }
  const gap = to - p[across];
  if (gap) slide(w, p, across, Math.sign(gap), Math.min(dist, Math.abs(gap)));
}

/**
 * Walk one tick. `also` is a second direction held at the same time, for walking diagonally.
 * Whoever walks is led to the middle of the row or column, or to the diagonal through the
 * middle of the cells, without getting faster.
 */
export function move(w, p, dir, also = 0) {
  p.moving = dir > 0;
  const belt = beltAt(w, ...cellOf(p));
  if (belt) slide(w, p, belt % 2 ? 'y' : 'x', DIRS[belt][0] + DIRS[belt][1], BELT_SPEED * DT);
  if (!dir) return;
  p.dir = dir;
  const dist = speedOf(p) * DT;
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
    const done = go(d, Math.sqrt(far * far - aside * aside));
    if (done > tiny) centre(w, p, across, aside);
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

/** Every cell a bubble reaches, with the sides where the water goes on (1 up, 2 right, 4 down, 8 left). */
export function reach(w, bx, by, range) {
  const cells = [{ x: bx, y: by, sides: 15 }];
  for (let d = 1; d <= 4; d += 1) {
    const [dx, dy] = DIRS[d];
    const forward = 1 << (d - 1);
    const back = 1 << ((d + 1) % 4);
    for (let i = 1; i <= range; i += 1) {
      const x = bx + dx * i;
      const y = by + dy * i;
      const c = at(w, x, y);
      if (c === '#' || c === '~') {
        if (i > 1) cells.at(-1).sides = back; // the water ends against a wall
        break;
      }
      const last = c === 'x' || i === range;
      cells.push({ x, y, sides: last ? back : back | forward });
      if (last) break;
    }
  }
  return cells;
}

function change(w, i, c) {
  w.grid[i] = c;
  w.version += 1;
}

function drop(random) {
  if (random() >= DROP_CHANCE) return '.';
  const list = Object.entries(ITEMS);
  let n = random() * list.reduce((sum, [, item]) => sum + item.weight, 0);
  return (list.find(([, item]) => { n -= item.weight; return n < 0; }) ?? list[0])[0];
}

/** Bursts these bubbles and every bubble their water touches. */
function burst(w, first) {
  const popped = new Set(first);
  const hit = new Set();
  for (const b of popped) { // grows while it runs
    for (const { x, y, sides } of reach(w, b.x, b.y, b.range)) {
      const i = y * w.size + x;
      const old = w.blasts.get(i);
      w.blasts.set(i, { left: BLAST, sides: old?.left === BLAST ? old.sides | sides : sides, owners: new Set([b.owner, ...(old?.owners ?? [])]) }); // newest first
      hit.add(i);
      const other = bubbleAt(w, x, y);
      if (other && !other.fly) popped.add(other);
    }
  }
  w.bubbles = w.bubbles.filter((b) => !popped.has(b));
  for (const i of hit) if (w.grid[i] !== '.') change(w, i, w.grid[i] === 'x' ? drop(w.random) : '.');
}

const cap = (p, key) => { p[key] = Math.min(LIMITS[key], p[key] + 1); };
function pickUp(w, p) {
  const [x, y] = cellOf(p);
  const c = at(w, x, y);
  if (!ITEMS[c]) return;
  if (c === 'b') cap(p, 'bubbles');
  else if (c === 'r') cap(p, 'range');
  else if (c === 's') cap(p, 'skates');
  else if (c === 'g') p.gloves = true;
  else p.ride = c;
  change(w, y * w.size + x, '.');
}

function place(w, owner, range) {
  const [x, y] = cellOf(w.players[owner]);
  if (bubbleAt(w, x, y) || at(w, x, y) !== '.') return false;
  w.bubbles.push({ id: w.nextId, x, y, owner, range, fuse: FUSE, fly: 0, fx: x, fy: y });
  w.nextId += 1;
  return true;
}

export const canPlace = (w, seat) => {
  const p = w.players[seat];
  return !bubbleAt(w, ...cellOf(p)) && w.bubbles.filter((b) => b.owner === seat).length < p.bubbles;
};

/** With gloves: the bubble under you, or the one you push against, flies over one cell. */
function throwBubble(w, p) {
  const [x, y] = cellOf(p);
  const [dx, dy] = DIRS[p.dir];
  const b = bubbleAt(w, x, y) ?? (p.moving ? bubbleAt(w, x + dx, y + dy) : null);
  if (!b || b.fly) return false;
  const [tx, ty] = [b.x + dx * 2, b.y + dy * 2];
  if (solid(at(w, tx, ty)) || bubbleAt(w, tx, ty)) return false;
  Object.assign(b, { fx: b.x, fy: b.y, x: tx, y: ty, fly: FLY });
  return true;
}

function usePocket(w, p, seat) {
  let used = true;
  if (p.pocket === 'shield') p.shield = SHIELD;
  else if (p.pocket === 'turtle') p.ride = w.random() < 0.5 ? 't' : 'T';
  else if (p.pocket === 'mega') used = place(w, seat, MEGA_RANGE);
  else if (p.pocket === 'dart') {
    const [dx, dy] = DIRS[p.dir];
    let [x, y] = cellOf(p);
    let target;
    do { x += dx; y += dy; target = bubbleAt(w, x, y); } while (!target && !solid(at(w, x, y)));
    used = !!target && !target.fly;
    if (used) burst(w, [target]);
  }
  if (used) p.pocket = ''; // nothing happened? Then you keep it
}

function knockOut(w, p, by) {
  Object.assign(p, { alive: false, outAt: w.tick, by, ride: '', moving: false });
}

/**
 * One tick. Each input is { dir, also, bubble, use }, a list of them to catch up after a
 * delay, or null when nothing has arrived, which leaves that player where they are.
 */
export function step(w, inputs) {
  w.tick += 1;
  if (w.tick < 0) return;
  for (const [i, blast] of w.blasts) {
    blast.left -= 1;
    if (blast.left <= 0) w.blasts.delete(i);
  }

  w.players.forEach((p, seat) => {
    if (!p?.alive) return;
    p.shield = Math.max(0, p.shield - 1);
    p.safe = Math.max(0, p.safe - 1);
    for (const input of [inputs[seat] ?? []].flat()) {
      move(w, p, input.dir, input.also);
      pickUp(w, p);
      if (input.bubble && !p.held.bubble && !(p.gloves && throwBubble(w, p)) && canPlace(w, seat)) place(w, seat, p.range);
      if (input.use && !p.held.use && p.pocket) usePocket(w, p, seat);
      p.held = { bubble: input.bubble, use: input.use };
    }
  });

  for (const b of w.bubbles) {
    if (b.fly) b.fly -= 1; // the clock stops in the air
    else b.fuse -= 1;
  }
  const due = w.bubbles.filter((b) => b.fuse <= 0);
  if (due.length) burst(w, due);

  if (w.over === null) {
    // Look at everyone before anyone is out, so two players can go in the same moment.
    const hits = w.players.map((p) => p?.alive && w.blasts.get(Math.round(p.y) * w.size + Math.round(p.x)));
    hits.forEach((blast, seat) => {
      const p = w.players[seat];
      const by = blast && [...blast.owners].find((o) => !mates(w, o, seat)); // water from a mate is harmless
      if (by === undefined || by === false || p.shield || p.safe) return;
      if (p.ride) { Object.assign(p, { ride: '', safe: SAFE_AFTER_RIDE }); return; }
      knockOut(w, p, by);
      if (by !== seat) w.players[by].kos += 1;
    });
    flood(w);
    const { last } = tideOf(0, w.size);
    if (sidesLeft(w).size <= 1 || seconds(w) >= TIDE.start + last * TIDE.every + TIDE.end) w.over = w.tick;
  }
}

/** Who is still in: the seats, or in a team game the teams. */
export const sidesLeft = (w) => new Set(w.players.flatMap((p, seat) => (p?.alive ? [w.teams ? teamOf(seat) : seat] : [])));

function flood(w) {
  const { rings } = tideOf(seconds(w), w.size);
  if (!rings || w.grid[(rings - 1) * (w.size + 1)] === '~') return;
  for (let i = 0; i < w.grid.length; i += 1) {
    if (ringOf(i % w.size, Math.floor(i / w.size), w.size) < rings) w.grid[i] = '~';
  }
  w.version += 1;
  w.bubbles = w.bubbles.filter((b) => at(w, b.x, b.y) !== '~');
  for (const p of w.players) if (p?.alive && at(w, ...cellOf(p)) === '~') knockOut(w, p, -1);
}

/** Best first: who stayed in longest, then who knocked out more. Equal players share a place, and so does a team. */
export function ranking(w) {
  const all = w.players.flatMap((p, seat) => (p ? [{ seat, kos: p.kos, out: p.outAt ?? 1e7 }] : []));
  const list = all.map((o) => {
    const side = w.teams ? all.filter((m) => teamOf(m.seat) === teamOf(o.seat)) : [o];
    return { ...o, score: Math.max(...side.map((m) => m.out)) * 100 + side.reduce((sum, m) => sum + m.kos, 0) };
  });
  list.sort((a, b) => b.score - a.score || (w.teams ? teamOf(a.seat) - teamOf(b.seat) || b.kos - a.kos : 0));
  return list.map(({ seat, kos, score: s }) => ({ seat, kos, place: 1 + (w.teams ? Number(list[0].score > s) : list.filter((o) => o.score > s).length) }));
}

// ---------- over the wire ----------

const round = (n) => Math.round(n * 1e4) / 1e4;
export function pack(w) {
  return {
    tick: w.tick,
    over: w.over,
    players: w.players.map((p) => p && [
      p.alive ? 1 : 0, round(p.x), round(p.y), p.dir, p.moving ? 1 : 0, p.bubbles, p.range, p.skates, p.gloves ? 1 : 0, p.ride, p.pocket, p.shield, p.safe, p.by, p.kos,
    ]),
    bubbles: w.bubbles.map((b) => [b.id, b.x, b.y, b.owner, b.fuse, b.fly, b.fx, b.fy]),
    blasts: [...w.blasts].map(([i, b]) => [i, b.sides, b.left]),
  };
}
export function unpack(s) {
  return {
    tick: s.tick,
    over: s.over,
    players: s.players.map((p) => p && {
      alive: !!p[0], x: p[1], y: p[2], dir: p[3], moving: !!p[4], bubbles: p[5], range: p[6], skates: p[7], gloves: !!p[8], ride: p[9], pocket: p[10], shield: p[11], safe: p[12], by: p[13], kos: p[14],
    }),
    bubbles: s.bubbles.map(([id, x, y, owner, fuse, fly, fx, fy]) => ({ id, x, y, owner, fuse, fly, fx, fy })),
    blasts: s.blasts.map(([i, sides, left]) => ({ i, sides, left })),
  };
}
