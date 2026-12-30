// What the special places of the four classes do, see CLASSES in arcade-gear.js. Only the hero of the story has them: `powers` is set for nobody else.
// What the hero remembers for that is in `mind`, and it stays on the server. The phone gets to see `patches` on the floor and `sparks` in the air.
import { TRAITS, statsOf, sumOf } from './arcade-gear.js';

/** What this needs of arcade.js, which hands it in itself: two files that import each other are trouble. */
let at, cellOf, friends, hurt, slide, splashOf;
export function takeRules(rules) { ({ at, cellOf, friends, hurt, slide, splashOf } = rules); }

const ticks = (seconds) => Math.round(seconds * 60);
const STILL = ticks(1);
const WALKED = ticks(3);
const FAR = 5; // cells
const NEAR = 3;
const QUIET = ticks(20); // without a hit, until the bubble is back
const FROZEN = ticks(1);
const PULL = 0.9; // cells
const LASTS = { ice: ticks(3), trap: ticks(8), copy: ticks(2.5) };
const MOST_PATCHES = 40;
export const SWIFT = { pace: 1.4, time: ticks(2) };
/** Seconds between two times of the same thing. */
const EVERY = { ricochet: ticks(1), chain: ticks(3), hail: ticks(1), cloud: ticks(4), fountain: ticks(30), zero: ticks(2.5) };

export const hasPowers = (traits) => !!traits?.some((id) => TRAITS[id]?.cls);
const knows = (p, id) => p.traits.includes(id);
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const isGreat = (p) => !!(p.big || p.huge);
/** Can this be done again? Then it counts as done. */
function again(w, p, id) {
  if (w.tick < (p.mind[id] ?? -Infinity)) return false;
  p.mind[id] = w.tick + EVERY[id];
  return true;
}
export const newMind = () => ({ shots: 0, hits: 0, still: 0, walked: 0, quiet: 0, picked: -1 });

const foesNear = (w, seat, place, most, not = -1) => w.players
  .filter((o) => o?.alive && o.seat !== not && !o.safe && o.cover !== 2 && !friends(w, seat, o.seat) && far(o, place) <= most)
  .sort((a, b) => far(a, place) - far(b, place));

/** Water that comes down from above, a moment from now. It does nothing to the hero. */
function fall(w, p, x, y, tag, { splash = 1, wait = ticks(0.35), cold = false, round = true } = {}) {
  w.shots.push({ id: w.nextId, owner: p.seat, handless: true, rocket: false, roll: false, pierce: false, soft: 1, fx: x, fy: y, x, y, left: wait, time: wait, splash, round, damage: 1, cold, hops: 0, hop: false, spare: p.seat, extra: true, tag });
  w.nextId += 1;
}
function put(w, k, [x, y]) {
  const i = y * w.wide + x;
  w.patches = [...(w.patches ?? []).filter((o) => o.i !== i && !(k !== 'ice' && o.k === k)), { i, k, left: LASTS[k] }].slice(-MOST_PATCHES);
}
/** A Rain Dance: a drop on each of them. Is there anybody? */
export function rainOn(w, p) {
  const list = foesNear(w, p.seat, p, Infinity);
  for (const o of list) fall(w, p, ...cellOf(o), 'downpour', { wait: ticks(0.55), round: false });
  return !!list.length;
}
const spark = (w, k, a, b) => { (w.sparks ??= []).push({ k, x: a.x, y: a.y, tx: b.x, ty: b.y, left: ticks(0.25) }); };

// ---------- shooting ----------

/** What the next shot is like: `stats` with everything that is ready by now. */
export function loaded(p, stats, target) {
  const { mind } = p;
  mind.shots += 1;
  mind.picked = target;
  const better = { ...stats };
  if (knows(p, 'storm0') && mind.shots % 3 === 0) better.cold = true;
  if (knows(p, 'steady') && mind.still >= STILL) { better.damage += 1; mind.still = 0; }
  if (knows(p, 'static') && mind.walked >= WALKED) { better.splash += 1; mind.walked = 0; }
  if (knows(p, 'drop') && mind.shots % 4 === 0) better.damage += 2;
  return better;
}
/** They shoot at the image that a dash left behind, if they meant the hero. */
export function fooled(w, p, to) {
  const copy = w.patches?.find((o) => o.k === 'copy');
  const me = w.players[0];
  if (!copy || !me || friends(w, 0, p.seat) || far(to, me) > NEAR) return to;
  return { x: copy.i % w.wide, y: Math.floor(copy.i / w.wide), target: -1 };
}
/** A bomb of the hero has come down. */
export function landed(w, p, shot) {
  if (shot.cold && knows(p, 'black')) for (const { x, y } of splashOf(w, shot)) if (!'#~x123'.includes(at(w, x, y))) put(w, 'ice', [x, y]);
  if (!knows(p, 'undertow') || shot.extra) return;
  for (const o of foesNear(w, p.seat, shot, NEAR)) {
    if (isGreat(o) || !o.pace) continue; // these stand where they stand
    for (const axis of ['x', 'y']) { const way = shot[axis] - o[axis]; if (way) slide(w, o, axis, Math.sign(way), Math.min(PULL, Math.abs(way))); }
  }
}

// ---------- hits ----------

/** The hero hits somebody: how hard? */
export function harder(w, by, p, hit) {
  if (hit.extra) return hit;
  let { damage } = hit;
  const hunts = sumOf(by.traits).boss;
  if (hunts && isGreat(p) && w.random() < hunts / 3) damage += 1;
  if (knows(by, 'marked') && by.mind.picked === p.seat && far(by, p) >= FAR) damage += 1;
  return { ...hit, damage };
}
/** Somebody hits the hero. Does it do nothing this time? */
export function shrugs(p) {
  p.mind.quiet = 0;
  p.mind.hits += 1;
  return knows(p, 'skin') && p.mind.hits % 4 === 0;
}
/** After a hit of the hero. What comes of it does not go on and on: such a hit has `extra`. */
export function followUp(w, by, p, hit) {
  const { seat } = by;
  if (!p.alive) {
    if (knows(by, 'draw') && by.alive) Object.assign(by, { rounds: statsOf(by).mag, fill: 0, load: 0 });
    if (knows(by, 'hail') && !hit.extra && again(w, by, 'hail')) fall(w, by, ...cellOf(p), 'hail');
  } else if (hit.cold && knows(by, 'zero') && !isGreat(p) && !(p.thaws > w.tick)) Object.assign(p, { frozen: FROZEN, thaws: w.tick + EVERY.zero });
  if (hit.extra) return;
  const jump = (k, tag, list) => { for (const o of list) { spark(w, k, p, o); hurt(w, o.seat, { owner: seat, damage: 1, cold: false, extra: true, tag }); } };
  if (knows(by, 'ricochet')) { const [o] = foesNear(w, seat, p, NEAR, p.seat); if (o && again(w, by, 'ricochet')) jump('drop', 'ricochet', [o]); }
  if (knows(by, 'chain')) { const list = foesNear(w, seat, p, 4, p.seat).slice(0, 2); if (list.length && again(w, by, 'chain')) jump('bolt', 'chain', list); }
}

// ---------- dashes, and every tick ----------

export function dashed(w, p, from) {
  if (knows(p, 'copy')) put(w, 'copy', cellOf(from));
  if (knows(p, 'trap')) put(w, 'trap', cellOf(from));
}
/** `rushed`: a dash has just come to its end. */
export function tick(w, p, rushed) {
  const { mind } = p;
  if (p.moving) { mind.walked += 1; mind.still = 0; } else mind.still += 1;
  mind.quiet += 1;
  if (rushed && knows(p, 'belly')) fall(w, p, ...cellOf(p), 'belly', { wait: ticks(0.05) });
  if (knows(p, 'second') && !p.bubble && mind.quiet >= QUIET) { p.bubble = 1; mind.quiet = 0; }
  if (knows(p, 'fountain') && p.hearts === 1 && foesNear(w, p.seat, p, NEAR).length && again(w, p, 'fountain')) fall(w, p, ...cellOf(p), 'fountain', { splash: 3, wait: ticks(0.15) });
  if (knows(p, 'cloud')) { const [o] = foesNear(w, p.seat, p, 5); if (o && again(w, p, 'cloud')) fall(w, p, ...cellOf(o), 'cloud', { splash: 1, cold: true, round: false }); }
}
/** What lies on the floor, and who walks into it. */
export function patches(w, p) {
  if (w.sparks) w.sparks = w.sparks.filter((s) => (s.left -= 1) > 0);
  if (!w.patches) return;
  w.patches = w.patches.filter((o) => {
    o.left -= 1;
    if (o.left <= 0) return false;
    if (o.k === 'copy') return true;
    for (const f of w.players) {
      if (!f?.alive || friends(w, p.seat, f.seat)) continue;
      const [x, y] = cellOf(f);
      if (y * w.wide + x !== o.i) continue;
      if (o.k === 'ice') { f.cold = Math.max(f.cold, ticks(0.5)); continue; }
      if (f.safe || f.cover === 2) continue;
      if (!isGreat(f)) f.frozen = FROZEN;
      hurt(w, f.seat, { owner: p.seat, damage: 1, cold: false, extra: true, tag: 'trap' });
      return false;
    }
    return true;
  });
}
const PATCHES = ['ice', 'trap', 'copy'];
const SPARKS = ['drop', 'bolt'];
const near = (n) => Math.round(n * 100) / 100;
export const packPowers = (w) => ({
  ...(w.patches?.length && { patches: w.patches.map((o) => [o.i, PATCHES.indexOf(o.k), o.left]) }),
  ...(w.sparks?.length && { sparks: w.sparks.map((s) => [SPARKS.indexOf(s.k), near(s.x), near(s.y), near(s.tx), near(s.ty), s.left]) }),
});
export const unpackPowers = (s) => ({
  patches: (s.patches ?? []).map(([i, k, left]) => ({ i, k: PATCHES[k], left })),
  sparks: (s.sparks ?? []).map(([k, x, y, tx, ty, left]) => ({ k: SPARKS[k], x, y, tx, ty, left })),
});
