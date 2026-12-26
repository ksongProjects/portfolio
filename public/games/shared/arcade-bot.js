import { BLAST, DIRS, DT, FUSE, ITEMS, MEGA_RANGE, TIDE, at, canPlace, canSee, cellOf, mates, reach, ringOf, seconds, secondsToCross, tideOf } from './arcade.js';

const MARGIN = 0.12; // seconds kept free before and after a burst
const TIDE_AHEAD = 5; // seconds before the water comes that a bot starts to leave
const FAR = 22; // steps; a bot does not plan further than this

/** For each cell: when water first comes and when it is gone, in seconds from now. */
function dangers(w, extra = null) {
  const from = new Float32Array(w.size * w.size).fill(Infinity);
  const to = new Float32Array(w.size * w.size).fill(-Infinity);
  const mark = (i, a, b) => { from[i] = Math.min(from[i], a); to[i] = Math.max(to[i], b); };
  const bubbles = [...w.bubbles, ...(extra ? [extra] : [])].map((b) => ({ b, t: (b.fuse + b.fly) * DT, cells: reach(w, b.x, b.y, b.range) }));
  // A bubble goes off as soon as the water of an earlier one touches it.
  while (bubbles.length) {
    const next = bubbles.reduce((a, b) => (b.t < a.t ? b : a));
    bubbles.splice(bubbles.indexOf(next), 1);
    for (const { x, y } of next.cells) {
      mark(y * w.size + x, next.t, next.t + BLAST * DT);
      for (const o of bubbles) if (o.b.x === x && o.b.y === y) o.t = next.t;
    }
  }
  for (const [i, blast] of w.blasts) mark(i, 0, blast.left * DT);
  const { last } = tideOf(0, w.size);
  const now = seconds(w);
  if (now > TIDE.start) {
    for (let i = 0; i < from.length; i += 1) {
      const ring = ringOf(i % w.size, Math.floor(i / w.size), w.size);
      const comes = TIDE.start + (ring + 1) * TIDE.every - now;
      if (ring < last && comes < TIDE_AHEAD) mark(i, comes, Infinity);
    }
  }
  return { from, to };
}

/** Every cell the player can walk to without getting wet on the way, nearest first. */
function walk(w, p, { from, to }) {
  const [sx, sy] = cellOf(p);
  const start = sy * w.size + sx;
  const bubbles = new Set(w.bubbles.map((b) => b.y * w.size + b.x));
  const steps = new Map([[start, { i: start, x: sx, y: sy, n: 0, t: 0, back: null }]]);
  for (const here of steps.values()) { // grows while it runs
    if (here.n >= FAR) break;
    for (let d = 1; d <= 4; d += 1) {
      const perCell = secondsToCross(w, p, here.x, here.y, d);
      const t = here.t + perCell;
      const x = here.x + DIRS[d][0];
      const y = here.y + DIRS[d][1];
      const i = y * w.size + x;
      const c = at(w, x, y);
      if (c === '#' || c === 'x' || c === '~' || steps.has(i) || bubbles.has(i)) continue;
      if (t + perCell / 2 + MARGIN > from[i] && t - perCell / 2 - MARGIN < to[i]) continue;
      steps.set(i, { i, x, y, n: here.n + 1, t, back: here });
    }
  }
  return [...steps.values()];
}

function pathTo(goal) {
  const path = [];
  for (let s = goal; s.back; s = s.back) path.unshift([s.x, s.y]);
  return path;
}

/**
 * `skill` from 0 to 1. A weak bot thinks less often, leaves its rivals alone and sometimes
 * forgets to check its way out. A strong one goes after its rivals.
 */
export function createArcadeBot(skill, random = Math.random) {
  let path = [];
  let wait = Math.floor(random() * 10);
  let presses = { bubble: 0, use: 0 };
  const hunts = skill < 0.3 ? 0 : 1 + skill * 4;
  const slips = 0.08 * (1 - skill) ** 2;

  function think(w, seat) {
    const p = w.players[seat];
    const [x, y] = cellOf(p);
    const here = y * w.size + x;
    const danger = dangers(w);
    const cells = walk(w, p, danger);
    path = [];

    if (danger.from[here] < Infinity) {
      const safe = cells.find((c) => danger.from[c.i] === Infinity);
      if (safe) path = pathTo(safe);
      else {
        if (danger.from[here] < 0.35 && !p.shield && (p.pocket === 'shield' || p.pocket === 'turtle')) presses.use = 1;
        path = pathTo(cells.reduce((a, c) => (danger.from[c.i] > danger.from[a.i] ? c : a)));
      }
      return;
    }

    const foes = w.players.flatMap((f, i) => (f?.alive && i !== seat && !mates(w, i, seat) && canSee(w, p, f) ? [cellOf(f)] : []));
    const foeCells = new Set(foes.map(([fx, fy]) => fy * w.size + fx));
    const worth = (cx, cy) => {
      let blocks = 0;
      let foe = 0;
      for (let d = 1; d <= 4; d += 1) {
        const [dx, dy] = DIRS[d];
        for (let n = 1; n <= p.range; n += 1) {
          const c = at(w, cx + dx * n, cy + dy * n);
          if (c === '#' || c === '~') break;
          if (c === 'x') { blocks += 1; break; }
          if (c !== '.') blocks -= 1; // do not wash items away
          if (foeCells.has((cy + dy * n) * w.size + cx + dx * n)) foe = 1;
        }
      }
      return Math.max(0, blocks) + foe * hunts;
    };
    const escapes = (range) => {
      const after = dangers(w, { x, y, range, fuse: FUSE, fly: 0 });
      return walk(w, p, after).some((c) => after.from[c.i] === Infinity);
    };

    if (canPlace(w, seat) && worth(x, y) > 0 && (escapes(p.range) || random() < slips)) {
      const near = foes.some(([fx, fy]) => Math.abs(fx - x) + Math.abs(fy - y) < 6);
      if (p.pocket === 'mega' && near && at(w, x, y) === '.' && escapes(MEGA_RANGE)) presses.use = 1;
      else presses.bubble = 1;
      wait = 1; // look for cover at once
      return;
    }
    if (p.pocket === 'turtle' && seconds(w) > 20 && !p.ride) presses.use = 1;

    const late = seconds(w) > TIDE.start - 20 ? 0.3 : 0; // time to move to the middle
    let best = null;
    let most = 0;
    for (const c of cells) {
      if (danger.from[c.i] < Infinity) continue;
      const value = ((ITEMS[w.grid[c.i]] ? 3 : worth(c.x, c.y)) * (1 + late * ringOf(c.x, c.y, w.size))) / (c.n + 2.5);
      if (value > most) { most = value; best = c; }
    }
    if (!best && foes.length) { // nothing useful in sight: go towards the nearest rival
      const far = (c) => Math.min(...foes.map(([fx, fy]) => Math.abs(fx - c.x) + Math.abs(fy - c.y)));
      best = cells.reduce((a, c) => (danger.from[c.i] === Infinity && far(c) < far(a) ? c : a));
    }
    if (best) path = pathTo(best);
  }

  return (w, seat) => {
    const p = w.players[seat];
    if (!p?.alive || w.tick < 0) return null;
    presses = { bubble: 0, use: 0 };
    const [x, y] = cellOf(p);
    wait -= 1;
    if (wait <= 0) {
      wait = Math.round(4 + (1 - skill) * 20 + random() * 6);
      think(w, seat);
    }
    // Go right to the middle of each cell: at the edge, one small step back is a step into the water.
    const ox = p.x - x;
    const oy = p.y - y;
    const centred = Math.abs(ox) < 0.08 && Math.abs(oy) < 0.08;
    const towards = Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? 4 : 2) : oy > 0 ? 1 : 3;
    if (centred && path.length && path[0][0] === x && path[0][1] === y) path.shift();
    const next = path[0] ?? [x, y];
    if (next[0] === x && next[1] === y) return { dir: centred ? 0 : towards, ...presses };
    const dir = DIRS.findIndex(([dx, dy], d) => d && x + dx === next[0] && y + dy === next[1]);
    if (dir > 0) return { dir, ...presses };
    path = []; // knocked off the path
    wait = 0;
    return { dir: 0, ...presses };
  };
}
