// Where a shot goes, as in the app but only for the one weapon of the demo. You aim towards a rival, by facing them or with a drag,
// and the game does the rest.
// It works on what the page knows. The server still decides what a shot does.
import { BLAST, DIRS, DT, PISTOL, isBox, isFree, landingOf, splashOf } from './demo-rules.js';

const LEAD = 0.4; // the part of their way we aim ahead: all of it only hits who never turns, none of it only who stands still
const FAVOR = 0.85; // the rival we aimed at before counts as this much nearer
const AHEAD = 0.7; // the cosine of 45 degrees: this far to the side still counts as in front of us
const HOLD = 0.57; // and of 55 degrees: this far for the rival we aimed at before, so the box around them does not flicker
const ALONG = 0.94; // the cosine of 20 degrees: a drag that points this close to a rival means that rival, however far it goes
const PULL = 1.4; // cells; a drag that ends this close to a rival means that rival
const STILL = { x: 0, y: 0 };
const NEAR = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]; // the splash goes one cell far

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const cellAt = (w, p) => Math.round(p.y) * w.wide + Math.round(p.x);
const timeTo = (p, to) => PISTOL.flight[0] + PISTOL.flight[1] * Math.min(PISTOL.range, far(p, to));
/** How much somewhere lies in the direction we face: 1 straight ahead, -1 behind us. */
const front = (p, to) => ((to.x - p.x) * DIRS[p.dir][0] + (to.y - p.y) * DIRS[p.dir][1]) / (far(p, to) || 1);

/** How much two places lie in the same direction from us: 1 for the very same. */
const along = (p, a, b) => ((a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y)) / (far(p, a) * far(p, b) || 1);

/** Where someone is after so many seconds if they walk on like that, `v` in cells a second. Walls stop them. */
function later(w, p, v, seconds) {
  const on = { ...p };
  const steps = Math.ceil(seconds / 0.05);
  for (let n = 0; n < steps; n += 1) {
    for (const axis of ['x', 'y']) {
      const next = { ...on, [axis]: on[axis] + (v[axis] * seconds) / steps };
      if (isFree(w, Math.round(next.x), Math.round(next.y), p)) on[axis] = next[axis];
    }
  }
  return on;
}
/** The cells we are in from now until the water of a shot is gone again, if we walk on: the first two matter most. */
const ownWay = (w, p, v, time) => [0, time, time + (BLAST * DT) / 2, time + BLAST * DT].map((t) => cellAt(w, later(w, p, v, t)));
const wetBy = (w, p, to) => new Set(splashOf(w, { ...landingOf(w, p, to), splash: PISTOL.splash }).map((c) => c.y * w.wide + c.x));

/** A place to shoot at that gets `goal` wet and stays off our own way. If that is not possible, we have to stop in time. Null: not even then. */
function reachOf(w, p, goal, own) {
  let close = null;
  for (const [dx, dy] of NEAR) {
    const to = { x: goal.x + dx, y: goal.y + dy };
    const wet = wetBy(w, p, to);
    if (!wet.has(cellAt(w, goal)) || wet.has(own[0])) continue;
    if (!own.some((i) => wet.has(i))) return to;
    if (!wet.has(own[1])) close ??= to;
  }
  return close;
}
/** The shot that hits this rival where they will be when it comes down, or null. */
function shotAt(w, p, foe, v, own) {
  let goal = foe;
  for (let n = 0; n < 2; n += 1) goal = later(w, foe, v, timeTo(p, goal) * LEAD);
  const time = timeTo(p, goal);
  if (foe.safe * DT > time + BLAST * DT) return null; // the water is gone before it can hurt them
  const to = reachOf(w, p, goal, ownWay(w, p, own, time));
  return to && { to, goal };
}
/** The rivals in reach, the nearest first, but rather the one it was before. */
function rivals(w, seat, last) {
  const p = w.players[seat];
  const cost = (o) => far(p, o.foe) * (o.seat === last ? FAVOR : 1);
  return w.players.map((foe, i) => ({ foe, seat: i })).filter(({ foe, seat: i }) => foe?.alive && i !== seat && far(p, foe) < PISTOL.range + PISTOL.splash + 2).sort((a, b) => cost(a) - cost(b));
}

/**
 * What a tap shoots at: { to, foe }. Only what we face counts: a rival first, then a box or wall, or just there.
 * Null: every shot would come back to us.
 * `paces` has the speed of every seat in cells a second, `last` is the seat it was before.
 */
export function tapAt(w, seat, paces = [], last = -1) {
  const p = w.players[seat];
  const own = paces[seat] ?? STILL;
  for (const { foe, seat: i } of rivals(w, seat, last)) {
    if (front(p, foe) < (i === last ? HOLD : AHEAD)) continue;
    const shot = shotAt(w, p, foe, paces[i] ?? STILL, own);
    if (shot) return { to: shot.to, foe: i };
  }
  const things = [];
  for (let i = 0; i < w.grid.length; i += 1) {
    const spot = { x: i % w.wide, y: Math.floor(i / w.wide) };
    const wall = w.walls.get(i);
    if ((isBox(w.grid[i]) || (wall && wall.owner !== seat)) && far(p, spot) <= PISTOL.range + PISTOL.splash && front(p, spot) > AHEAD) things.push({ spot, cost: far(p, spot) * (2 - front(p, spot)) });
  }
  for (const { spot } of things.sort((a, b) => a.cost - b.cost)) {
    const to = reachOf(w, p, spot, ownWay(w, p, own, timeTo(p, spot)));
    if (to) return { to, foe: -1 };
  }
  let close = null;
  for (let n = PISTOL.splash + 1; n <= PISTOL.range; n += 0.5) {
    const to = { x: p.x + DIRS[p.dir][0] * n, y: p.y + DIRS[p.dir][1] * n };
    const wet = wetBy(w, p, to);
    const way = ownWay(w, p, own, timeTo(p, to));
    if (!way.some((i) => wet.has(i))) return { to, foe: -1 };
    if (!wet.has(way[0]) && !wet.has(way[1])) close ??= { to, foe: -1 };
  }
  return close;
}

/** Where a drag shoots at that points at `to`: at the rival in that direction or close to it, or else just there. */
export function dragAt(w, seat, to, paces = []) {
  const p = w.players[seat];
  for (const { foe, seat: i } of rivals(w, seat, -1).sort((a, b) => far(a.foe, to) - far(b.foe, to))) {
    const shot = shotAt(w, p, foe, paces[i] ?? STILL, paces[seat] ?? STILL);
    if (shot && (along(p, to, foe) > ALONG || Math.min(far(to, foe), far(to, shot.goal)) < PULL)) return { to: shot.to, foe: i };
  }
  return { to, foe: -1 };
}
