// One fight of the army, from the first step to the last. The app plays it to show it, and the server plays it again to know that a score is true.
// Both have to come to exactly the same end, on every phone. So there is no clock and no Math.random in here, and only what every processor
// calculates alike: + - * / and Math.sqrt, but no sin, cos, atan2, pow, exp or hypot.
import { CREWS, FIELD, GROWS, HELPERS, ROLES, STARS, SWEEPS, UNITS, WARN, beingOf, combosOf, isBoss } from './arcade-army.js';

export const TPS = 20; // steps in a second
const LATE = 40; // seconds, after which every hit gets stronger, so no fight goes on for ever
const LAST = 75; // seconds, after which the void has held out. A boss gets more
const FOR_BOSS = 25;
const VEIL = 0.35; // how much a ray or a line may miss the middle of somebody
const ticks = (seconds) => Math.round(seconds * TPS);
const far = (a, b) => { const [x, y] = [a.x - b.x, a.y - b.y]; return Math.sqrt(x * x + y * y); };
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

/** Numbers from 0 to 1 that follow from a seed. `box.s` is where it is. */
export function dice(box) {
  box.s = (box.s + 0x6d2b79f5) | 0;
  let t = Math.imul(box.s ^ (box.s >>> 15), 1 | box.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Another seed that belongs to this one. */
export const seedOf = (seed, ...parts) => parts.reduce((s, p) => { const x = Math.imul(s ^ (p + 0x9e3779b9), 0x85ebca6b); return (x ^ (x >>> 13)) | 0; }, seed | 0);

const NONE = { dmg: 0, hp: 0, rate: 0, charge: 0, reach: 0, warm: 0, tough: 0, again: 0, splash: 0, ambush: 0, drums: 0, snack: 0, wall: 0, mix: 0, hero: 0, guard: 0, soak: 0, shield: 0, chill: 0, spark: 0, mend: 0, ready: 0, slayer: 0, dome: 0, feet: 0, suds: 0, grit: 0, care: 0, twice: 0 };
/** What the boons and the combos do for your side. */
export function modsOf(kinds, boons, all) {
  const mods = { ...NONE };
  for (const id of boons) for (const [key, v] of Object.entries(all[id]?.mods ?? {})) mods[key] += v;
  const worth = Object.fromEntries(combosOf(kinds).filter((c) => c.step).map(({ id, step }) => [id, (ROLES[id] ?? CREWS[id]).worth[step - 1]]));
  const add = (id, key, by = 100) => { if (worth[id]) mods[key] += worth[id] / by; };
  add('tank', 'guard'); add('damage', 'dmg'); add('support', 'charge');
  add('brigade', 'soak'); add('harbor', 'shield'); add('frost', 'chill'); add('storm', 'spark'); add('garden', 'mend'); add('workshop', 'ready');
  mods.dmg += mods.mix * new Set(kinds).size;
  return mods;
}

/**
 * Starts a fight. `mine`: [{ kind, star, level, x, y }], `foes`: [{ kind, x, y, power }], with places in cells, `mods` from `modsOf`, `spots` of the job, the `twist` of the round, and `rules` for its numbers, see RULES.
 * The world has `units`, `shots` in the air, `zones` on the floor, and `news`: what has just happened, only to show and to hear it. Whoever shows it empties it.
 */
export function createFight({ mine, foes, mods = NONE, spots = [], twist = 'calm', seed = 1, rules }) {
  const w = { rules, tick: 0, over: null, units: [], shots: [], zones: [], news: [], box: { s: seed | 0 }, mods: [mods, NONE], spots: spots.map((s) => ({ ...s, wait: ticks(3) })), twist, risen: 0, count: 0, boss: foes.some((f) => isBoss(f.kind)), order: null, rests: 0 };
  const best = mods.hero ? [...mine].sort((a, b) => b.star - a.star || UNITS[b.kind].cost - UNITS[a.kind].cost)[0] : null;
  for (const m of mine) add(w, 0, m.kind, m.x, m.y, { might: STARS[m.star - 1] * (1 + GROWS * (m.level - 1)) * (m === best ? 1 + mods.hero : 1), star: m.star, hero: m === best });
  for (const f of foes) add(w, 1, f.kind, f.x, f.y, { might: f.power, star: f.star ?? 1 });
  for (const u of w.units) {
    if (u.side === 0 && mods.shield) { u.shield = u.most * mods.shield; u.shielded = ticks(20); }
    if (u.side === 1 && mods.ambush) u.stun = ticks(mods.ambush);
    if (u.side === 1 && mods.splash) hurt(w, u, mods.splash * u.might, null);
  }
  return w;
}

function add(w, side, kind, x, y, { might = 1, star = 1, hero = false, maker = -1, part = 1 } = {}) {
  const k = beingOf(kind, w.rules);
  const mods = w.mods[side];
  const big = w.twist === 'giants' ? 1.6 : 1;
  const most = k.hp * might * (1 + mods.hp) * big;
  const u = {
    id: w.count, side, kind, star, might, maker, hero, helper: !!HELPERS[kind] || maker >= 0, x, y, r: 0.36 * (k.size ?? 1), hp: most * part, most, armor: k.armor, fly: !!k.fly, still: !!k.still,
    face: side ? -1 : 1, up: 0, // where they look: to the right or the left, and down or up
    cool: ticks(0.3) + (w.count % 5), waits: k.does.map((d) => Math.round(ticks(d.first) * (1 - Math.min(0.95, mods.ready)))), cast: null, foe: -1, hurtAt: -99, hits: 0, walks: false,
    stun: 0, slow: 0, slowBy: 0, haste: 0, hasteBy: 0, soak: 0, soakBy: 0, hush: 0, veil: ticks(k.veiled ?? 0), shield: 0, shielded: 0, plate: 0, plated: 0, safe: 0, back: 0, bait: -1, baited: 0, held: -1, gone: false, inside: false, fell: 0, born: w.tick, copied: false, again: false, once: false,
  };
  w.count += 1;
  w.units.push(u);
  return u;
}

// ---------- who is where ----------

const here = (u) => !u.gone && !u.inside;
const foesOf = (w, u) => w.units.filter((o) => o.side !== u.side && here(o) && !o.veil);
const matesOf = (w, u) => w.units.filter((o) => o.side === u.side && here(o));
const within = (list, at, r) => list.filter((o) => far(o, at) <= r + o.r);
/** The one with the lowest or the highest value. The first one wins a tie. */
function pick(list, value) { let [best, most] = [null, -Infinity]; for (const o of list) { const v = value(o); if (v > most) [best, most] = [o, v]; } return best; }
const nearest = (list, at) => pick(list, (o) => -far(o, at));
const backOf = (list, side) => pick(list, (o) => (side ? -o.x : o.x)); // farthest away from their enemies
const thick = (list, r) => pick(list, (o) => within(list, o, r).length); // where most of them stand
const say = (w, k, more) => { w.news.push({ k, ...more }); };

// ---------- what can happen to somebody ----------

const strong = (w, u) => u.might * (1 + w.mods[u.side].dmg);
const late = (w) => { const s = w.tick / TPS - LATE - (w.boss ? FOR_BOSS : 0); return s > 0 ? 1 + s * 0.08 : 1; };
/** `from` is null for what nobody did. `plain` hurts do not come back and leave nothing behind. */
function hurt(w, u, n, from, plain = false) {
  if (u.gone || u.safe > 0) return;
  let d = n * late(w) * (u.soak > 0 ? 1 + u.soakBy : 1) * 100 / (100 + u.armor + (u.plated > 0 ? u.plate : 0));
  const mods = w.mods[u.side];
  if (from && isBoss(u.kind)) d *= 1 + w.mods[from.side].slayer;
  d *= 1 - Math.min(0.75, mods.guard);
  if (mods.wall && UNITS[u.kind]?.role === 'tank') d *= 1 - mods.wall;
  if (from && !plain && u.back > 0 && here(from)) hurt(w, from, n * u.back, u, true);
  if (u.shield > 0) { const taken = Math.min(u.shield, d); u.shield -= taken; d -= taken; }
  u.hp -= d;
  u.hurtAt = w.tick;
  if (d >= 1) say(w, 'hurt', { id: u.id, n: Math.round(d) });
  if (u.hp <= 0) fall(w, u);
}
function heal(w, u, n) {
  if (u.gone || u.hp >= u.most) return;
  const more = Math.min(u.most - u.hp, n * (w.twist === 'dry' ? 0.5 : 1) * (1 + w.mods[u.side].care));
  u.hp += more;
  if (more >= 4) say(w, 'heal', { id: u.id, n: Math.round(more) });
}
/** Nobody can do anything while stunned. The big ones shake it off, and keep on with what they do. */
function stun(w, u, seconds) {
  const k = isBoss(u.kind) ? 0.25 : (1 - w.mods[u.side].tough) * (w.twist === 'ice' ? 1.5 : 1);
  u.stun = Math.max(u.stun, Math.round(ticks(seconds) * k));
  if (u.stun > 0 && !isBoss(u.kind)) drop(w, u);
}
function slow(w, u, by, seconds) { if (w.mods[u.side].warm) return; u.slowBy = u.slow > 0 ? Math.max(u.slowBy, by) : by; u.slow = Math.max(u.slow, ticks(seconds)); }
function soak(u, by, seconds) { u.soakBy = u.soak > 0 ? Math.max(u.soakBy, by) : by; u.soak = Math.max(u.soak, ticks(seconds)); }
/** Moves somebody by force. The big ones hardly move. */
function shove(u, dx, dy) { if (u.still || u.held >= 0) return; const k = isBoss(u.kind) ? 0.2 : 1; u.x = clamp(u.x + dx * k, 0, FIELD.wide - 1); u.y = clamp(u.y + dy * k, 0, FIELD.tall - 1); }
/** Away from a place. */
function away(u, at, by) { const d = far(u, at) || 1; shove(u, ((u.x - at.x) / d) * by, ((u.y - at.y) / d) * by); }
/** Lets go of whoever they hold, and stops what they do. */
function drop(w, u) {
  const { cast } = u;
  u.cast = null;
  if (!cast || cast.id === undefined) return;
  const o = w.units[cast.id];
  if (o.held === u.id) { o.held = -1; o.inside = false; }
}
/** What a special does to those it hits. */
function strike(w, u, o, d, k = 1) {
  if (d.dmg) hurt(w, o, d.dmg * strong(w, u) * k, u);
  if (d.dps) hurt(w, o, (d.dps * strong(w, u) * k) / 4, u, true); // whatever goes on hits four times in a second
  if (d.stun) stun(w, o, d.stun);
  if (d.slow) slow(w, o, d.slow, 1.5);
  const wet = Math.max(d.soak ?? 0, UNITS[u.kind] ? w.mods[u.side].soak : 0);
  if (wet) soak(o, wet, 3);
}

function fall(w, u) {
  if (u.gone) return;
  const mods = w.mods[u.side];
  if (u.side === 0 && !u.helper && w.risen < mods.again) { w.risen += 1; Object.assign(u, { hp: u.most * 0.5, safe: ticks(1), stun: 0 }); say(w, 'rise', { id: u.id }); return; }
  if (u.side === 1 && !u.helper && !isBoss(u.kind) && w.twist === 'eclipse' && w.risen >= 0 && (w.back ?? 0) < 2) { w.back = (w.back ?? 0) + 1; Object.assign(u, { hp: u.most * 0.4, safe: ticks(1), stun: ticks(1) }); say(w, 'rise', { id: u.id }); return; }
  drop(w, u);
  if (u.held >= 0) { const o = w.units[u.held]; if (o.cast?.id === u.id) o.cast = null; }
  Object.assign(u, { gone: true, hp: 0, fell: w.tick, inside: false, held: -1, shield: 0 });
  say(w, 'fall', { id: u.id });
  const { last } = beingOf(u.kind, w.rules);
  if (last?.do === 'burst') { say(w, 'nova', { id: u.id, x: u.x, y: u.y, r: last.r, look: 'burst' }); for (const o of within(foesOf(w, u), u, last.r)) strike(w, u, o, last); }
  if (last?.do === 'split') for (let i = 0; i < last.n; i += 1) add(w, u.side, last.kind, clamp(u.x + (i - 1) * 0.35, 0, FIELD.wide - 1), clamp(u.y + (i % 2 ? 0.5 : -0.3), 0, FIELD.tall - 1), { might: u.might * 0.7, maker: u.id });
  if (u.side === 1 && w.mods[0].snack) for (const o of w.units) if (o.side === 0 && here(o)) heal(w, o, o.most * w.mods[0].snack);
}

// ---------- what sweeps over the whole field, and how to get out of the way ----------

/** A safe place is a circle { x, y, r }, everything outside of one { x, y, r, out: true }, or some rows { row, r }. */
export const isSafe = (a, o) => (a.row !== undefined ? Math.abs(o.y - a.row) <= a.r : a.out ? far(a, o) >= a.r : far(a, o) <= a.r);
/** Where somebody has to go to be inside of a safe place, or null when they are. */
function wayIn(a, u) {
  if (a.row !== undefined) return Math.abs(u.y - a.row) <= a.r * 0.6 ? null : { x: u.x, y: clamp(a.row + (u.y > a.row ? 0.4 : -0.4) * a.r, 0, FIELD.tall - 1) };
  if (!a.out) return far(a, u) <= a.r * 0.72 ? null : a;
  if (far(a, u) >= a.r + 0.3) return null;
  const y = u.y - a.y;
  const x = Math.sqrt(Math.max(0, (a.r + 0.7) * (a.r + 0.7) - y * y));
  return { x: a.x - x >= 0 ? a.x - x : a.x + x, y: u.y };
}
/** The places that are safe from a sweep of `u`. */
function shelters(w, u, how, r) {
  const n = (most) => Math.floor(dice(w.box) * most);
  if (how === 'near') return [{ x: u.x, y: u.y, r }];
  if (how === 'far') return [{ x: u.x, y: u.y, r, out: true }];
  if (how === 'half') return [{ row: n(2) ? 1 : FIELD.tall - 2, r }];
  if (how === 'rows') { const first = n(3); return [{ row: first, r }, { row: first + 3 + n(FIELD.tall - 3 - first), r }]; }
  if (how === 'lee') return w.spots.filter((s) => s.k === 'rock').map((s) => { const d = far(s, u) || 1; return { x: clamp(s.x + ((s.x - u.x) / d) * (s.r + 1), 0.6, FIELD.wide - 1.6), y: clamp(s.y + ((s.y - u.y) / d) * (s.r + 1), 0.6, FIELD.tall - 1.6), r }; });
  return [1, 2].map((i) => ({ x: 1.5 + (i - 1) * 5 + dice(w.box) * 3, y: 1 + dice(w.box) * (FIELD.tall - 3), r }));
}
const sweepOf = (w) => w.zones.find((z) => z.sweep && z.delay > 0) ?? null;
/** So often you can send them off, and so long they stay there, in seconds. */
const [ORDER_WAIT, ORDER_LONG] = [4, 2.5];
export const canOrder = (w) => w.over === null && w.boss && w.rests <= 0;
/** Against a boss you can send your units somewhere: they drop what they do, and run. In a safe place everybody goes to where it is nearest for them. */
export function order(w, x, y) {
  if (!canOrder(w) || !(x >= 0 && x < FIELD.wide && y >= 0 && y < FIELD.tall)) return false;
  const danger = sweepOf(w);
  w.order = { x, y, left: Math.max(ticks(ORDER_LONG), danger ? danger.delay + 2 : 0), area: danger?.safe.find((a) => isSafe(a, { x, y })) ?? null };
  w.rests = Math.round(ticks(ORDER_WAIT) / (1 + w.mods[0].feet));
  for (const u of w.units) if (u.side === 0 && !u.gone && u.cast && !u.cast.moves) drop(w, u);
  say(w, 'order', { x, y });
  return true;
}
/** Where somebody of yours runs to now, or null. Without an order they only see it for themselves when it is nearly too late. */
function runsTo(w, u) {
  if (u.side || u.helper) return null;
  if (w.order) { const { area, x, y } = w.order; return area ? wayIn(area, u) : far(u, { x, y }) > 1.1 ? { x, y } : null; }
  const danger = sweepOf(w);
  if (!danger || danger.delay > ticks(0.4) || danger.safe.some((a) => isSafe(a, u))) return null;
  const ways = danger.safe.map((a) => wayIn(a, u)).filter(Boolean);
  return ways.length ? pick(ways, (p) => -far(p, u)) : null;
}

// ---------- specials ----------

/** Is `o` in front of somebody who looks along `way`? `wide` is the cosine of half of the angle. */
function ahead(u, o, way, reach, wide) {
  const [x, y] = [o.x - u.x, o.y - u.y];
  const d = Math.sqrt(x * x + y * y);
  return d <= reach + o.r && (d < 0.7 || (x * way.x + y * way.y) / d >= wide);
}
const wayTo = (u, o) => { const d = far(u, o) || 1; return { x: (o.x - u.x) / d, y: (o.y - u.y) / d }; };
/** Whom does a line hit that goes from somebody along `way`? */
const onLine = (list, u, way, reach, wide) => list.filter((o) => { const [x, y] = [o.x - u.x, o.y - u.y]; const along = x * way.x + y * way.y; return along > -0.3 && along <= reach && Math.abs(x * way.y - y * way.x) <= wide + o.r * VEIL; });
const lay = (w, u, zone) => { const z = { side: u.side, by: u.id, delay: 0, left: 0, age: 0, ...zone }; w.zones.push(z); return z; };
const channel = (w, u, d, more) => { u.cast = { d, left: ticks(d.long), most: ticks(d.long), ...more }; return true; };
const S45 = 0.7071067811865476;
const ROUND = [[1, 0], [S45, S45], [0, 1], [-S45, S45], [-1, 0], [-S45, -S45], [0, -1], [S45, -S45]];

/** How each special starts. False: nobody to use it on, so it waits. Those that go on are in STEPS below. */
const VERBS = {
  sweep(w, u, d) {
    if (!foesOf(w, u).length) return false;
    const { one, safe, r, part } = SWEEPS[d.id];
    const how = one ? one[Math.floor(dice(w.box) * one.length)] : safe;
    lay(w, u, { x: u.x, y: u.y, r: 0, sweep: d.id, safe: shelters(w, u, how, one ? r[how] : r), delay: ticks(WARN), wait: ticks(WARN), part, d, look: 'sweep' });
    say(w, 'sweep', { id: u.id, what: d.id });
    return channel(w, u, { do: 'sweep', long: WARN }, {});
  },
  cone(w, u, d) { const o = nearest(within(foesOf(w, u), u, d.reach), u); return o ? channel(w, u, d, { way: wayTo(u, o) }) : false; },
  taunt(w, u, d) {
    const near = within(foesOf(w, u), u, d.reach);
    if (!near.length) return false;
    for (const o of near) { strike(w, u, o, d); Object.assign(o, { bait: u.id, baited: ticks(d.long) }); }
    Object.assign(u, { plate: d.armor, plated: ticks(d.long) });
    say(w, 'nova', { id: u.id, x: u.x, y: u.y, r: d.reach, look: 'taunt' });
    return true;
  },
  heal(w, u, d) {
    const list = matesOf(w, u).filter((o) => o.hp < o.most * 0.97 && !HELPERS[o.kind]).sort((a, b) => a.hp / a.most - b.hp / b.most || a.id - b.id).slice(0, d.n);
    for (const o of list) { heal(w, o, d.heal * u.might); say(w, 'throw', { from: u.id, id: o.id, look: u.side ? 'tear' : 'towel' }); }
    return list.length > 0;
  },
  aura(w, u, d) { return u.still || within(foesOf(w, u), u, d.reach).length ? channel(w, u, d, { moves: true }) : false; },
  nova(w, u, d) {
    const near = within(foesOf(w, u), u, d.reach);
    if (!near.length) return false;
    for (const o of near) { strike(w, u, o, d); if (d.push) away(o, u, d.push); }
    say(w, 'nova', { id: u.id, x: u.x, y: u.y, r: d.reach, look: d.look });
    return true;
  },
  pull(w, u, d) {
    const o = pick(within(foesOf(w, u), u, d.far).filter((e) => !e.still && !isBoss(e.kind) && far(e, u) > 1.8), (e) => far(e, u));
    if (!o) { const near = nearest(within(foesOf(w, u), u, 5), u); if (!near) return false; strike(w, u, near, d); say(w, 'rope', { from: u.id, id: near.id, x: near.x, y: near.y }); return true; }
    const way = wayTo(u, o);
    say(w, 'rope', { from: u.id, id: o.id, x: o.x, y: o.y });
    drop(w, o);
    Object.assign(o, { x: clamp(u.x + way.x * 1.1, 0, FIELD.wide - 1), y: clamp(u.y + way.y * 1.1, 0, FIELD.tall - 1) });
    strike(w, u, o, d);
    return true;
  },
  rally(w, u, d) {
    if (!foesOf(w, u).some((o) => far(o, u) < 7)) return false;
    for (const o of d.reach ? within(matesOf(w, u), u, d.reach) : [u]) Object.assign(o, { hasteBy: o.haste > 0 ? Math.max(o.hasteBy, d.haste) : d.haste, haste: Math.max(o.haste, ticks(d.long)) });
    say(w, 'nova', { id: u.id, x: u.x, y: u.y, r: d.reach || 0.8, look: 'rally' });
    return true;
  },
  hold(w, u, d) {
    const o = nearest(within(foesOf(w, u), u, d.reach).filter((e) => e.held < 0), u);
    if (!o) return false;
    drop(w, o);
    if (!isBoss(o.kind)) o.held = u.id;
    return channel(w, u, d, { id: o.id });
  },
  swallow(w, u, d) {
    const o = nearest(within(foesOf(w, u), u, d.reach).filter((e) => e.held < 0 && !isBoss(e.kind) && !e.still), u);
    if (!o) return VERBS.nova(w, u, { reach: d.reach, dmg: d.dmg * 0.6, look: 'slam' });
    drop(w, o);
    Object.assign(o, { held: u.id, inside: true });
    say(w, 'gulp', { from: u.id, id: o.id });
    return channel(w, u, d, { id: o.id, moves: true });
  },
  shell(w, u, d) {
    if (u.hp > u.most * d.below || !within(foesOf(w, u), u, 6).length) return false;
    if (d.safe) u.safe = ticks(d.long);
    if (d.armor) Object.assign(u, { plate: d.armor, plated: ticks(d.long) });
    if (d.back) u.back = d.back;
    return channel(w, u, d, {});
  },
  pierce(w, u, d) {
    const list = foesOf(w, u);
    if (!within(list, u, d.reach).length) return false;
    const to = pick(within(list, u, d.reach), (o) => onLine(list, u, wayTo(u, o), d.reach, d.wide).length * 10 - far(o, u)); // through as many as possible
    const way = wayTo(u, to);
    for (const o of onLine(list, u, way, d.reach, d.wide)) strike(w, u, o, d);
    say(w, 'line', { id: u.id, x: u.x, y: u.y, dx: way.x * d.reach, dy: way.y * d.reach });
    return true;
  },
  leap(w, u, d) {
    const list = foesOf(w, u);
    const o = d.at === 'back' ? backOf(list, u.side) : d.at === 'weak' ? pick(list, (e) => -e.hp / e.most) : thick(list, 1.8);
    if (!o) return false;
    const way = wayTo(u, o);
    const long = Math.min(12, far(u, o) + (d.at === 'crowd' ? 1 : -0.6));
    const from = { x: u.x, y: u.y, r: u.r };
    for (const e of onLine(list, u, way, long + 0.4, d.wide)) {
      strike(w, u, e, d);
      if (d.push) { const side = (e.x - from.x) * way.y - (e.y - from.y) * way.x > 0 ? 1 : -1; shove(e, way.y * side * d.push * 0.7 + way.x * 0.4, -way.x * side * d.push * 0.7 + way.y * 0.4); }
    }
    if (u.gone) return true; // a shell gave it back
    u.x = clamp(u.x + way.x * long, 0, FIELD.wide - 1); u.y = clamp(u.y + way.y * long, 0, FIELD.tall - 1);
    u.foe = -1;
    say(w, 'dash', { id: u.id, x: from.x, y: from.y, tx: u.x, ty: u.y });
    return true;
  },
  chain(w, u, d) {
    let at = nearest(within(foesOf(w, u), u, 6), u);
    if (!at) return false;
    const hit = [];
    const points = [[u.x, u.y]];
    while (at && hit.length < d.n) {
      hit.push(at.id); points.push([at.x, at.y]);
      const next = at;
      strike(w, u, at, d, 1 - 0.08 * (hit.length - 1));
      at = nearest(within(foesOf(w, u).filter((o) => !hit.includes(o.id)), next, d.reach), next);
    }
    say(w, 'chain', { id: u.id, points });
    return true;
  },
  gust(w, u, d) {
    const to = nearest(within(foesOf(w, u), u, d.reach), u);
    if (!to) return false;
    const way = wayTo(u, to);
    for (const o of foesOf(w, u)) if (ahead(u, o, way, d.reach, d.wide)) { strike(w, u, o, d); const by = d.push < 0 ? -Math.min(-d.push, Math.max(0, far(o, u) - 0.9)) : d.push; shove(o, way.x * by, way.y * by); }
    w.shots = w.shots.filter((s) => s.side === u.side || !ahead(u, { x: s.x, y: s.y, r: 0 }, way, d.reach, d.wide));
    say(w, 'gust', { id: u.id, x: u.x, y: u.y, dx: way.x * d.reach, dy: way.y * d.reach, look: d.look });
    return true;
  },
  barrage(w, u, d) {
    const list = foesOf(w, u);
    if (!list.length) return false;
    for (let i = 0; i < d.n; i += 1) {
      const o = list[Math.floor(dice(w.box) * list.length)];
      lay(w, u, { x: clamp(o.x + (dice(w.box) - 0.5) * 1.2, 0, FIELD.wide - 1), y: clamp(o.y + (dice(w.box) - 0.5) * 1.2, 0, FIELD.tall - 1), r: d.r, delay: ticks(d.delay) + i * 3, wait: ticks(d.delay) + i * 3, d, look: 'bomb' });
    }
    return true;
  },
  bomb(w, u, d) {
    const o = thick(foesOf(w, u), d.r);
    if (!o) return false;
    lay(w, u, { x: o.x, y: o.y, r: d.r, delay: ticks(d.delay), wait: ticks(d.delay), d, look: 'bomb', big: true, from: [u.x, u.y] });
    return true;
  },
  zone(w, u, d) {
    const [foes, mates] = [foesOf(w, u), matesOf(w, u)];
    if (!foes.length) return false;
    const weak = mates.filter((o) => o.hp < o.most * 0.9 && !HELPERS[o.kind]);
    if (d.at !== 'crowd' && !weak.length) return false;
    const o = d.at === 'crowd' ? thick(foes, d.r) : d.at === 'friends' ? thick(weak, d.r) : pick(weak, (m) => 1 - m.hp / m.most);
    lay(w, u, { x: o.x, y: o.y, r: d.r, left: ticks(d.long), most: ticks(d.long), d, look: d.look });
    return true;
  },
  hole(w, u, d) {
    const o = thick(foesOf(w, u), 2.5);
    if (!o) return false;
    lay(w, u, { x: o.x, y: o.y, r: d.r, left: ticks(d.long), most: ticks(d.long), d, look: 'hole' });
    return true;
  },
  spin(w, u, d) { return within(foesOf(w, u), u, d.reach).length ? channel(w, u, d, { n: 0 }) : false; },
  shield(w, u, d) {
    const list = matesOf(w, u).filter((o) => !HELPERS[o.kind]).sort((a, b) => a.hp / a.most - b.hp / b.most || a.id - b.id).slice(0, d.n);
    if (!foesOf(w, u).some((o) => far(o, u) < 7)) return false;
    for (const o of list) Object.assign(o, { shield: o.shield + d.amount * u.might * (w.twist === 'dry' ? 0.5 : 1) * (1 + w.mods[u.side].care), shielded: ticks(d.long) });
    say(w, 'nova', { id: u.id, x: u.x, y: u.y, r: 0.9, look: 'shield' });
    return true;
  },
  summon(w, u, d) {
    const mine = w.units.filter((o) => o.maker === u.id && !o.gone);
    if (mine.length >= d.most) return false;
    for (let i = 0; i < d.n && mine.length + i < d.most; i += 1) {
      const way = u.side ? -1 : 1;
      const o = add(w, u.side, d.kind, clamp(u.x + way * (HELPERS[d.kind] ? 0.7 : 0.9), 0, FIELD.wide - 1), clamp(u.y + ((w.count % 3) - 1) * 0.9, 0, FIELD.tall - 1), { might: u.might * (HELPERS[d.kind] ? 1 : 0.7), star: u.star, maker: u.id });
      say(w, 'come', { id: o.id });
    }
    return true;
  },
  blink(w, u, d) {
    const o = backOf(foesOf(w, u), u.side);
    if (!o) return false;
    say(w, 'blink', { id: u.id, x: u.x, y: u.y });
    u.x = clamp(o.x + (u.side ? -0.9 : 0.9), 0, FIELD.wide - 1); u.y = o.y;
    Object.assign(u, { foe: o.id });
    strike(w, u, o, d);
    return true;
  },
  drain(w, u, d) { const o = nearest(within(foesOf(w, u), u, d.reach), u); return o ? channel(w, u, d, { id: o.id, free: true }) : false; },
  hush(w, u, d) {
    const near = within(foesOf(w, u), u, d.reach);
    if (!near.length) return false;
    for (const o of near) { o.hush = Math.max(o.hush, ticks(d.long)); drop(w, o); if (d.slow) slow(w, o, d.slow, d.long); if (d.dmg) hurt(w, o, d.dmg * strong(w, u), u); }
    say(w, 'nova', { id: u.id, x: u.x, y: u.y, r: d.reach, look: 'hush' });
    return true;
  },
  ray(w, u, d) { // along whole rows, where most of them stand
    const list = foesOf(w, u);
    if (!list.length) return false;
    const rows = [];
    for (let i = 0; i < (d.n ?? 1); i += 1) {
      const o = pick(list.filter((e) => rows.every((y) => Math.abs(y - e.y) > d.wide * 2)), (e) => list.filter((f) => Math.abs(f.y - e.y) <= d.wide).length);
      if (o) rows.push(o.y);
    }
    for (const y of rows) lay(w, u, { x: u.x, y, r: d.wide, row: true, delay: ticks(d.delay), wait: ticks(d.delay), d, look: 'ray' });
    return true;
  },
  devour(w, u, d) {
    const near = within(foesOf(w, u), u, d.reach);
    const o = pick(near.filter((e) => e.hp < e.most * d.below && !HELPERS[e.kind]), (e) => 1 - e.hp / e.most);
    if (!o) { const other = nearest(near, u); if (!other) return false; strike(w, u, other, { dmg: d.dmg }); say(w, 'gulp', { from: u.id, id: other.id }); return true; }
    say(w, 'gulp', { from: u.id, id: o.id, all: true });
    o.safe = 0; o.shield = 0; o.hp = 0;
    fall(w, o);
    if (o.gone) { u.might *= 1.06; heal(w, u, u.most * d.heal); }
    return true;
  },
  copy(w, u, d) {
    if (u.copied || u.helper || u.hp > u.most * d.below) return false;
    u.copied = true;
    const o = add(w, u.side, u.kind, u.x, clamp(u.y + (u.y > 3 ? -1 : 1), 0, FIELD.tall - 1), { might: u.might * d.part, maker: u.id });
    o.copied = true;
    say(w, 'come', { id: o.id });
    return true;
  },
};

/** What goes on for a while, once in every tick. `beat`: four times in a second. */
const STEPS = {
  sweep() {},
  cone(w, u, c, beat) { if (beat) for (const o of foesOf(w, u)) if (ahead(u, o, c.way, c.d.reach, c.d.wide)) strike(w, u, o, c.d); },
  aura(w, u, { d }, beat) {
    if (!beat) return;
    if (d.heal) for (const o of within(matesOf(w, u), u, d.reach)) if (o !== u) heal(w, o, (d.heal * u.might) / 4);
    if (d.dps) for (const o of within(foesOf(w, u), u, d.reach)) strike(w, u, o, d);
  },
  hold(w, u, c, beat) {
    const o = w.units[c.id];
    if (o.gone || (o.held !== u.id && !isBoss(o.kind))) { u.cast = null; return; }
    if (beat) strike(w, u, o, c.d);
  },
  swallow(w, u, c, beat) {
    const o = w.units[c.id];
    if (o.gone) { u.cast = null; return; }
    Object.assign(o, { x: u.x, y: u.y });
    if (beat) hurt(w, o, (c.d.dps * strong(w, u)) / 4, u, true);
    if (c.left > 1 || o.gone) return;
    const to = nearest(foesOf(w, u), u) ?? { x: u.x + (u.side ? -2 : 2), y: u.y };
    Object.assign(o, { held: -1, inside: false, x: to.x, y: to.y });
    say(w, 'spit', { from: u.id, id: o.id, x: to.x, y: to.y, r: c.d.r });
    for (const e of within(foesOf(w, u), to, c.d.r)) strike(w, u, e, { dmg: c.d.dmg, stun: 0.6 });
  },
  shell(w, u, { d, left }, beat) {
    if (d.heal && beat) heal(w, u, (u.most * d.heal) / (d.long * 4));
    if (left > 1) return;
    u.back = 0;
    if (d.then) { say(w, 'nova', { id: u.id, x: u.x, y: u.y, r: d.then.reach, look: 'ice' }); for (const o of within(foesOf(w, u), u, d.then.reach)) strike(w, u, o, d.then); }
  },
  spin(w, u, c) {
    if (c.left % 5) return;
    c.n += 1;
    const turn = c.n % 2; // straight, then slanting
    say(w, 'spin', { id: u.id, x: u.x, y: u.y, r: c.d.reach, turn });
    for (const [x, y] of ROUND.filter((_, i) => i % 2 === turn)) for (const o of onLine(foesOf(w, u), u, { x, y }, c.d.reach, 0.75)) strike(w, u, o, c.d, 0.62);
  },
  drain(w, u, c, beat) {
    const o = w.units[c.id];
    if (!here(o) || far(o, u) > c.d.reach + 1.2) { u.cast = null; return; }
    if (!beat) return;
    const before = o.hp;
    strike(w, u, o, c.d);
    heal(w, u, Math.max(0, before - o.hp));
  },
};

// ---------- one step ----------

const rateOf = (w, u) => (1 + (u.haste > 0 ? u.hasteBy : 0) + w.mods[u.side].rate + (w.mods[u.side].drums && w.tick < ticks(8) ? w.mods[u.side].drums : 0) + (w.twist === 'hurry' ? 0.45 : 0) + (u.hp < u.most * 0.5 ? w.mods[u.side].grit : 0)) * (u.slow > 0 ? 1 - u.slowBy * 0.6 : 1);
const paceOf = (w, u) => (u.slow > 0 ? 1 - u.slowBy : 1) * (w.twist === 'ice' ? 1.4 : 1) * (w.twist === 'tide' && !u.fly && (u.y < 1.5 || u.y > FIELD.tall - 2.5) ? 0.55 : 1) * (!u.fly && w.spots.some((s) => s.k === 'mud' && far(s, u) < s.r) ? 0.5 : 1) * (u.side ? 1 - w.mods[0].suds : 1);
function reachOf(w, u) {
  const { reach } = beingOf(u.kind, w.rules);
  if (reach < 2) return reach + (isBoss(u.kind) ? 0.3 : 0);
  return Math.min(reach + w.mods[u.side].reach, w.twist === 'fog' ? 3 : 99);
}

function walk(w, u, to, hurry = 1) {
  const d = far(u, to);
  if (d < 0.05 || u.still) return;
  let [x, y] = [(to.x - u.x) / d, (to.y - u.y) / d];
  if (!u.fly) for (const s of w.spots) { // around what is in the way
    if (s.k !== 'rock') continue;
    const [rx, ry] = [s.x - u.x, s.y - u.y];
    const along = rx * x + ry * y;
    if (along < 0 || along > Math.min(1.8, d)) continue;
    const side = rx * y - ry * x; // on which side of the way it is
    if (Math.abs(side) > s.r + u.r) continue;
    const turn = side > 0 || (side === 0 && u.id % 2) ? 1 : -1;
    const [tx, ty] = [-ry * turn, rx * turn];
    const long = Math.sqrt(tx * tx + ty * ty) || 1;
    [x, y] = [x * 0.35 + tx / long, y * 0.35 + ty / long];
    const n = Math.sqrt(x * x + y * y) || 1;
    [x, y] = [x / n, y / n];
  }
  const v = (Math.max(hurry > 1 ? 1.5 : 0, beingOf(u.kind, w.rules).speed) * paceOf(w, u) * hurry) / TPS;
  u.x += x * v; u.y += y * v;
  u.walks = true;
  look(u, { x: u.x + x, y: u.y + y });
}
function look(u, o) { const [x, y] = [o.x - u.x, o.y - u.y]; const d = Math.sqrt(x * x + y * y); if (d > 0.05) { u.face = x / d; u.up = y / d; } }

/** A plain hit has landed. */
function land(w, u, o, n) {
  hurt(w, o, n, u);
  const mods = w.mods[u.side];
  if (u.side || HELPERS[u.kind]) return;
  if (mods.chill) slow(w, o, mods.chill, 1.2);
  if (mods.spark) {
    u.hits += 1;
    if (u.hits % 4) return;
    const e = nearest(within(foesOf(w, u), o, 2.5).filter((f) => f !== o), o) ?? (o.gone ? null : o);
    if (e) { say(w, 'chain', { id: u.id, points: [[o.x, o.y], [e.x, e.y]] }); hurt(w, e, n * mods.spark, u, true); }
  }
}

function act(w, u, beat) {
  const k = beingOf(u.kind, w.rules);
  u.walks = false;
  for (const key of ['slow', 'haste', 'soak', 'hush', 'veil', 'plated', 'safe', 'baited', 'shielded']) if (u[key] > 0) u[key] -= 1;
  if (!u.shielded) u.shield = 0;
  if (u.inside || u.held >= 0) { if (w.units[u.held]?.gone) Object.assign(u, { held: -1, inside: false }); return; }
  if (u.stun > 0) { u.stun -= 1; return; }
  if (u.cast) {
    const { cast } = u;
    STEPS[cast.d.do](w, u, cast, beat);
    if (u.gone) return;
    if (u.cast) { cast.left -= 1; if (cast.left <= 0) drop(w, u); }
    if (u.cast && !cast.moves) { if (cast.id !== undefined) look(u, w.units[cast.id]); else if (cast.way) { u.face = cast.way.x; u.up = cast.way.y; } return; }
  } else if (!u.hush && !(w.order && runsTo(w, u))) {
    const pace = (1 + w.mods[u.side].charge) * (w.twist === 'charged' ? 1.6 : 1);
    for (let i = 0; i < k.does.length; i += 1) u.waits[i] -= pace;
    const n = k.does.findIndex((_, i) => u.waits[i] <= 0);
    if (n >= 0) {
      const d = k.does[n];
      if (VERBS[d.do](w, u, d)) {
        const twice = !HELPERS[u.kind] && d.do !== 'sweep' && !u.again && (w.twist === 'echo' || (w.mods[u.side].twice && !u.once));
        u.waits[n] = ticks(twice ? 1 : d.wait);
        if (twice) u.once = true;
        u.again = twice;
        if (!HELPERS[u.kind]) say(w, 'special', { id: u.id, look: d.do });
        if (u.gone || (u.cast && !u.cast.moves)) return;
      } else u.waits[n] = 5; // looks again in a moment
    }
  }
  const to = runsTo(w, u);
  if (to) { walk(w, u, to, 1.9 + w.mods[0].feet * 0.5); return; }
  if (!k.hit) return;
  // Whom to hit: whoever asks for it, or else whoever is nearest. They look around four times in a second.
  let o = u.baited > 0 ? w.units[u.bait] : w.units[u.foe];
  if (!o || !here(o) || o.veil || (beat && !(u.baited > 0) && far(o, u) > reachOf(w, u))) { o = nearest(foesOf(w, u), u); u.foe = o ? o.id : -1; }
  if (!o || !here(o)) return;
  const [d, reach] = [far(o, u) - o.r - u.r + 0.72, reachOf(w, u)];
  if (u.cool > 0) u.cool -= rateOf(w, u);
  if (d > reach) { if (u.side || !w.order) walk(w, u, o); return; }
  look(u, o);
  if (u.cool > 0) return;
  u.cool += ticks(k.every);
  u.veil = 0;
  const n = k.hit * strong(w, u);
  if (reach < 2 || k.reach < 2) { say(w, 'swing', { id: u.id, to: o.id }); land(w, u, o, n); return; }
  const time = Math.max(3, Math.round(d * 1.7));
  say(w, 'shoot', { id: u.id });
  w.shots.push({ by: u.id, side: u.side, to: o.id, fx: u.x, fy: u.y, x: o.x, y: o.y, left: time, time, n });
}

/** Keeps everyone out of each other, out of the rocks and on the field. */
function room(w) {
  const list = w.units.filter((u) => here(u));
  for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
    const [a, b] = [list[i], list[j]];
    if (a.fly !== b.fly) continue;
    const need = (a.r + b.r) * 0.95;
    let [x, y] = [b.x - a.x, b.y - a.y];
    const d2 = x * x + y * y;
    if (d2 >= need * need) continue;
    let d = Math.sqrt(d2);
    if (d < 0.01) [x, y, d] = [0, 1, 1];
    const by = (need - d) * 0.5;
    const [fa, fb] = [a.still ? 0 : isBoss(a.kind) ? 0.15 : 1, b.still ? 0 : isBoss(b.kind) ? 0.15 : 1];
    if (fa + fb === 0) continue;
    a.x -= (x / d) * by * fa; a.y -= (y / d) * by * fa;
    b.x += (x / d) * by * fb; b.y += (y / d) * by * fb;
  }
  for (const u of list) {
    if (!u.fly && !u.still) for (const s of w.spots) {
      if (s.k !== 'rock') continue;
      const d = far(u, s);
      const need = s.r + u.r * 0.8;
      if (d < need) { u.x = s.x + (d ? (u.x - s.x) / d : 0) * need; u.y = s.y + (d ? (u.y - s.y) / d : 1) * need; }
    }
    u.x = clamp(u.x, 0, FIELD.wide - 1); u.y = clamp(u.y, 0, FIELD.tall - 1);
  }
}

function spouts(w, at) { say(w, 'spout', { x: at.x, y: at.y, r: at.r }); for (const o of within(w.units.filter((u) => here(u) && !u.fly), at, at.r)) { hurt(w, o, isBoss(o.kind) ? 60 : o.most * 0.09, null); stun(w, o, 0.8); } }
/** The ground and the weather, for both sides alike. */
function weather(w, beat) {
  for (const s of w.spots) {
    if (s.k === 'geyser') { s.wait -= 1; if (s.wait <= 0) { s.wait = ticks(5); spouts(w, s); } continue; }
    if (s.k === 'rock' || s.k === 'mud') continue;
    for (const u of w.units) {
      if (!here(u) || u.fly || far(u, s) > s.r) continue;
      if (s.k === 'current') shove(u, s.dx / TPS, s.dy / TPS);
      else if (beat && s.k === 'spring') heal(w, u, u.most * (isBoss(u.kind) ? 0.001 : 0.0075));
      else if (beat && s.k === 'rift') hurt(w, u, u.most * (isBoss(u.kind) ? 0.001 : 0.008), null, true);
    }
  }
  const alive = () => w.units.filter(here);
  if (w.twist === 'drizzle' && beat) for (const u of alive()) heal(w, u, u.most * (isBoss(u.kind) ? 0.001 : 0.004));
  if (w.twist === 'ebb') for (const u of alive()) if (Math.abs(u.y - 3) > 0.7) shove(u, 0, (u.y > 3 ? -0.4 : 0.4) / TPS);
  if (w.twist === 'tock' && w.tick % ticks(5) === 0) {
    const right = (w.tick / ticks(5)) % 2 === 1;
    say(w, 'tock', { x: right ? 11.5 : 3.5, y: 3, right });
    for (const u of alive()) if (u.x >= 7.5 === right) stun(w, u, 1.2);
  }
  if (w.twist === 'gale') for (const u of alive()) if (!u.still && u.walks) u.x -= 0.5 / TPS;
  if (w.twist === 'thunder' && w.tick % ticks(2) === 0) {
    const list = alive();
    const o = list[Math.floor(dice(w.box) * list.length)];
    if (o) { say(w, 'bolt', { x: o.x, y: o.y }); hurt(w, o, isBoss(o.kind) ? 90 : o.most * 0.12, null); stun(w, o, 0.4); }
  }
  if (w.twist === 'geysers' && w.tick % ticks(2.5) === 0) spouts(w, { x: 1 + dice(w.box) * (FIELD.wide - 3), y: dice(w.box) * (FIELD.tall - 1), r: 1.1 });
  if (beat && w.mods[0].mend) for (const u of w.units) if (u.side === 0 && here(u) && !HELPERS[u.kind]) heal(w, u, (u.most * w.mods[0].mend) / 4);
}

function zones(w, beat) {
  for (const z of w.zones) {
    const u = w.units[z.by];
    z.age += 1;
    if (z.delay > 0) {
      z.delay -= 1;
      if (z.delay) continue;
      if (z.sweep) {
        if (u.gone) continue; // it cannot do that any more
        say(w, 'swept', { what: z.sweep, x: z.x, y: z.y });
        for (const o of foesOf(w, u)) if (!z.safe.some((a) => isSafe(a, o))) { hurt(w, o, o.most * z.part * (1 - w.mods[o.side].dome), u, true); stun(w, o, 0.5); }
        continue;
      }
      if (z.row) { say(w, 'ray', { y: z.y, r: z.r, side: z.side }); for (const o of foesOf(w, u)) if (Math.abs(o.y - z.y) <= z.r) strike(w, u, o, z.d); continue; }
      say(w, 'boom', { x: z.x, y: z.y, r: z.r, side: z.side, big: !!z.big });
      for (const o of within(foesOf(w, u), z, z.r)) strike(w, u, o, z.d);
      continue;
    }
    if (z.left <= 0) continue;
    z.left -= 1;
    const near = within(foesOf(w, u), z, z.r);
    if (z.look === 'hole') {
      for (const o of near) { const d = far(o, z); if (d > 0.3) shove(o, ((z.x - o.x) / d) * 0.09, ((z.y - o.y) / d) * 0.09); if (beat) strike(w, u, o, { dps: z.d.dps }); }
      if (!z.left) { say(w, 'boom', { x: z.x, y: z.y, r: z.r * 0.6, side: z.side, big: true }); for (const o of within(foesOf(w, u), z, z.r * 0.6)) strike(w, u, o, { dmg: z.d.dmg, stun: 0.6 }); }
      continue;
    }
    if (!beat) continue;
    if (z.d.dps || z.d.soak || z.d.slow) for (const o of near) strike(w, u, o, { dps: z.d.dps, soak: z.d.soak, slow: z.d.slow });
    if (z.d.heal) for (const o of within(matesOf(w, u), z, z.r)) heal(w, o, (z.d.heal * u.might) / 4);
  }
  w.zones = w.zones.filter((z) => z.delay > 0 || z.left > 0);
}

function shots(w) {
  for (const s of w.shots) {
    const o = w.units[s.to];
    if (here(o)) { s.x = o.x; s.y = o.y; }
    s.left -= 1;
    if (s.left > 0) continue;
    say(w, 'splash', { x: s.x, y: s.y, side: s.side });
    if (here(o)) land(w, w.units[s.by], o, s.n);
  }
  w.shots = w.shots.filter((s) => s.left > 0);
}

/** One twentieth of a second. */
export function stepFight(w) {
  if (w.over !== null) return;
  w.tick += 1;
  const beat = w.tick % 5 === 0;
  if (w.rests > 0) w.rests -= 1;
  if (w.order) { w.order.left -= 1; if (w.order.left <= 0) w.order = null; }
  weather(w, beat);
  zones(w, beat);
  for (let i = 0; i < w.units.length; i += 1) if (!w.units[i].gone) act(w, w.units[i], beat); // some may join meanwhile
  shots(w);
  room(w);
  const left = [0, 1].map((side) => w.units.some((u) => u.side === side && !u.gone && !u.helper));
  if (!left[1]) w.over = 0; else if (!left[0] || w.tick >= ticks(LAST + (w.boss ? FOR_BOSS : 0))) w.over = 1;
}
/** How many of yours still stand, without those that somebody brought. */
export const standing = (w) => w.units.filter((u) => u.side === 0 && !u.gone && !u.helper).length;
