// Whom you aim at and where a shot goes, as in the app but only for the one weapon of the demo. Every rival in range is a target,
// you pick one of them, and the game does the rest. With nobody in range a shot goes at what you face.
// It works on what the page knows. The server still decides what a shot does.
import { BLAST, DIRS, DT, PISTOL, isBox, isFree, landingOf, splashOf } from './demo-rules.js';

const LEAD = 0.4; // the part of their way we aim ahead: all of it only hits who never turns, none of it only who stands still
const AHEAD = 0.7; // the cosine of 45 degrees: this far to the side still counts as in front of us
const WAY = 0.5; // and of 60 degrees: this far beside where you walk someone may still be meant
const KEEP = 1.2; // cells; the one you picked may get this much further away before the pick is lost
const STILL = { x: 0, y: 0 };
const NEAR = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]; // the splash goes one cell far

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const cellAt = (w, p) => Math.round(p.y) * w.wide + Math.round(p.x);
const timeTo = (p, to) => PISTOL.flight[0] + PISTOL.flight[1] * Math.min(PISTOL.range, far(p, to));
/** How much somewhere lies in the direction we face: 1 straight ahead, -1 behind us. */
const front = (p, to) => ((to.x - p.x) * DIRS[p.dir][0] + (to.y - p.y) * DIRS[p.dir][1]) / (far(p, to) || 1);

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
  return reachOf(w, p, goal, ownWay(w, p, own, time));
}
/** Everyone you could pick now, the nearest first: { id, x, y }. `last` is who was picked before. */
export function targetsOf(w, seat, last = -1) {
  const p = w.players[seat];
  const most = PISTOL.range + PISTOL.splash + 0.3;
  return w.players.flatMap((foe, i) => (foe?.alive && i !== seat && far(p, foe) <= most + (i === last ? KEEP : 0) ? [{ id: i, x: foe.x, y: foe.y }] : [])).sort((a, b) => far(p, a) - far(p, b));
}
/** The pick stays as long as it can. Otherwise it is the nearest one. */
export const pickOf = (list, last) => (list.find((o) => o.id === last) ?? list[0])?.id ?? -1;

/**
 * You walk towards `x`, `y`, and that is how you aim: the pick goes to the best one that way. It stays when it is that way too,
 * or when nobody is, so you can walk away from whom you shoot at. With `again` it goes to the next one that way.
 */
export function walkPick(list, p, last, x, y, again = false) {
  const long = Math.hypot(x, y) || 1;
  const meant = (o) => ((o.x - p.x) * x + (o.y - p.y) * y) / ((far(p, o) || 1) * long);
  const worth = (o) => meant(o) - far(p, o) * 0.04;
  const there = list.filter((o) => meant(o) > WAY).sort((a, b) => worth(b) - worth(a));
  const now = there.findIndex((o) => o.id === last);
  if (!there.length || (now >= 0 && !again)) return last;
  return there[(now + 1) % there.length].id;
}

/** Where to shoot to hit the pick, or null when that would come back to us. `paces` has the speed of every seat in cells a second. */
export const shotOn = (w, seat, id, paces = []) => (w.players[id]?.alive ? shotAt(w, w.players[seat], w.players[id], paces[id] ?? STILL, paces[seat] ?? STILL) : null);

/** With nobody to pick: a box or wall we face, or just ahead, or to another side when we face the edge. Null: every shot would come back to us. */
export function shotAhead(w, seat, paces = []) {
  const p = w.players[seat];
  const own = paces[seat] ?? STILL;
  const things = [];
  for (let i = 0; i < w.grid.length; i += 1) {
    const spot = { x: i % w.wide, y: Math.floor(i / w.wide) };
    const wall = w.walls.get(i);
    if ((isBox(w.grid[i]) || (wall && wall.owner !== seat)) && far(p, spot) <= PISTOL.range + PISTOL.splash && front(p, spot) > AHEAD) things.push({ spot, cost: far(p, spot) * (2 - front(p, spot)) });
  }
  for (const { spot } of things.sort((a, b) => a.cost - b.cost)) {
    const to = reachOf(w, p, spot, ownWay(w, p, own, timeTo(p, spot)));
    if (to) return to;
  }
  for (const dir of [p.dir, 1, 2, 3, 4]) {
    let close = null;
    for (let n = PISTOL.splash + 1; n <= PISTOL.range; n += 0.5) {
      const to = { x: p.x + DIRS[dir][0] * n, y: p.y + DIRS[dir][1] * n };
      const wet = wetBy(w, p, to);
      const way = ownWay(w, p, own, timeTo(p, to));
      if (!way.some((i) => wet.has(i))) return to;
      if (!wet.has(way[0]) && !wet.has(way[1])) close ??= to;
    }
    if (close) return close;
  }
  return null;
}
