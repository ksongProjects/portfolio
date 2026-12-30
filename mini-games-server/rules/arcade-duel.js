// The duels with the big ones in Pebble's tale and the weekly challenge, like in an old arcade game: the place is swept
// clear, the boss keeps to its side and sends drops across in patterns, and you dodge them and shoot back.
// Drops (`bullets` of the wave) fly straight on, so the app only has to hear where they are and where they go.
import { DT, cellOf, change, hurt, isDrop, isFloor, lay, tideNow } from './arcade.js';
import { statsOf } from './arcade-gear.js';
import { BREATH, GIANTS, MOVES, lengthOf, newSweep, soaks } from './arcade-giants.js';

const ticks = (seconds) => Math.round(seconds / DT);
const HIT = 0.46; // cells between the middles; a little less than it looks
const SHOES = 0.35; // the part of the gifts that are Quick Shoes
const MOST = 90; // drops at the same time
const GIFT = ticks(13); // now and then something to find, because there are no boxes to break
const TOUGH = { twig: 1.3, crumb: 1.3, mirage: 1.7 }; // times the hearts of the boss, because it is easier to hit here; 2.2 for the really big ones
const HUGE = { mirage: 2.4, king: 4 }; // the same for the giants, else 3
const EACH_FRIEND = 0.35; // and so much more for everyone who helps you
const EACH_DAMAGE = 0.5; // and for every heart more that a hit of yours takes: a strong weapon still wins sooner, but not before the giant has shown what it can do
const TOUCH = 1.05; // cells; whoever runs into a giant gets hurt
const TAU = 2 * Math.PI;

const add = (w, p, angle, speed, { x = p.x, y = p.y, wait = 0.3 } = {}) => {
  if (w.wave.bullets.length < MOST) w.wave.bullets.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, wait: ticks(wait) });
};
const towards = (p, o) => Math.atan2(o.y - p.y, o.x - p.x);
/** Is this the tick `n` times in a row, `every` seconds apart? Says which one it is, or -1. */
const beat = (t, every, n) => (t % ticks(every) === 0 && t / ticks(every) < n ? t / ticks(every) : -1);

/**
 * What a boss can do. Each is asked every tick with `t`, the ticks since it began, and says when it is over.
 * `ahead` is the angle to the side of the player, and `rage` goes from 0 to 1 while the boss loses its hearts.
 */
export const PATTERNS = {
  /** Three fans towards you. The second one goes through the gaps of the others. */
  fan(w, p, t, { me, rage }) {
    const k = beat(t, 0.55, 3);
    const n = 5 + Math.round(rage * 2) - (k === 1 ? 1 : 0);
    if (k >= 0) for (let i = 0; i < n; i += 1) add(w, p, towards(p, me) + (i - (n - 1) / 2) * 0.27, 3.7 + rage);
    return t >= ticks(1.6);
  },
  /** A wall of water from top to bottom, with one way through that is never far from the last. */
  wall(w, p, t, { mind, me, ahead, rage }) {
    const k = beat(t, 1.7 - rage * 0.25, 2 + Math.round(rage));
    if (k >= 0) {
      const last = k ? mind.gap : Math.round(me.y);
      mind.gap = Math.max(1, Math.min(w.tall - 2, last + Math.round((w.random() * 2 - 1) * 4)));
      for (let y = 0; y < w.tall; y += 1) if (Math.abs(y - mind.gap) > 1) add(w, p, ahead, 3.3 + rage * 0.7, { y, wait: 0.55 });
    }
    return t >= ticks(4.6);
  },
  /** Rings that open around the boss, each turned a little against the last. */
  ring(w, p, t, { rage }) {
    const k = beat(t, 0.8, 3);
    const n = 13 + Math.round(rage * 3);
    if (k >= 0) for (let i = 0; i < n; i += 1) add(w, p, ((i + k * 0.5) / n) * TAU, 3.1 + rage * 0.6);
    return t >= ticks(2.4);
  },
  /** Two arms that turn around the boss. */
  spiral(w, p, t, { ahead, rage }) {
    const k = beat(t, 0.13, 22);
    if (k >= 0) for (const arm of [0, Math.PI]) add(w, p, ahead + arm + k * 0.3, 3 + rage * 0.6, { wait: 0.1 });
    return t >= ticks(3);
  },
  /** One after the other, right at you: keep walking. */
  stream(w, p, t, { me, rage }) {
    const k = beat(t, 0.2, 8 + Math.round(rage * 4));
    if (k >= 0) add(w, p, towards(p, me), 5, { wait: 0.15 });
    return t >= ticks(2.5);
  },
  /** A line that winds across like a snake. */
  snake(w, p, t, { mind, ahead, rage }) {
    if (!t) mind.turn = w.random() * TAU;
    const k = beat(t, 0.17, 20);
    const mid = (w.tall - 1) / 2;
    if (k >= 0) for (const half of [1, -1]) add(w, p, ahead, 3.9 + rage * 0.6, { y: mid + Math.sin(mind.turn + k * 0.42) * mid * 0.95 * half, wait: 0.2 });
    return t >= ticks(3.6);
  },
  /** Drops appear around the boss like the hours of a clock, one after the other, and at twelve all of them come. */
  dial(w, p, t, { me, rage }) {
    const [hour, strike] = [0.11, 1.65];
    const k = beat(t % ticks(2.4), hour, 12);
    if (k >= 0) {
      const a = (k / 12) * TAU - Math.PI / 2;
      const at = { x: p.x + Math.cos(a) * 2.3, y: Math.max(0, Math.min(w.tall - 1, p.y + Math.sin(a) * 2.3)) };
      add(w, p, towards(at, me), 4 + rage * 0.7, { ...at, wait: strike - k * hour });
    }
    return t >= ticks(4.8);
  },
  /** Drops rise from the lower edge and fall from the upper one, in turns, with room between them. */
  swell(w, p, t, { rage }) {
    const k = beat(t, 1.15 - rage * 0.2, 4);
    if (k >= 0) for (let x = k % 3; x < w.wide; x += 3) add(w, p, k % 2 ? Math.PI / 2 : -Math.PI / 2, 3 + rage * 0.6, { x, y: k % 2 ? 0 : w.tall - 1, wait: 0.7 });
    return t >= ticks(4.8);
  },
};
const BOOKS = {
  boss: ['fan', 'wall', 'rain', 'ring'], mirage: ['stream', 'spiral', 'fan', 'rain'], king: ['wall', 'fan', 'ring', 'stream'], thirst: ['ring', 'snake', 'rain', 'wall', 'spiral'],
  twig: ['stream', 'fan'], crumb: ['fan', 'rain'],
};
/** These also use their weapon. */
const SHOOTERS = new Set(['king', 'twig', 'crumb']);

/** The boss is there: everything that stands in the way goes. */
export function openDuel(w, seat, id) {
  const { wave } = w;
  const p = w.players[seat];
  const me = w.players[0];
  const huge = wave.grand && !!GIANTS[id];
  const friends = w.players.filter((o, i) => i > 0 && i < 3 && o?.alive).length;
  const times = huge ? (HUGE[id] ?? 3) * (1 + friends * EACH_FRIEND) * (1 + (statsOf(me).damage - 1) * EACH_DAMAGE) : TOUGH[id] ?? 2.2;
  Object.assign(p, { big: true, huge, hearts: Math.round(p.hearts * times), most: Math.round(p.most * times) });
  if (!wave.duel) {
    Object.assign(wave, { duel: true, bullets: [], sweep: null, gift: GIFT, side: me.x < (w.wide - 1) / 2 ? 1 : -1 });
    w.boxes = [];
    w.grid.forEach((c, i) => { if (!isFloor(c)) change(w, i, '.'); });
  }
  const mid = (w.tall - 1) / 2;
  const others = w.players.filter((o, i) => i !== seat && o?.alive && o.big).length;
  Object.assign(p, { x: wave.side > 0 ? w.wide - 4 : 3, y: others ? mid + 3 : mid });
  Object.assign(wave.minds[seat], { page: -1, rest: ticks(1.6 + others * 2), act: '', post: null });
}

/** What a boss does in a duel: it keeps to its side, and goes through its book with a rest after each pattern. */
export function duelMind(w, seat, mind, id, tricks) {
  const p = w.players[seat];
  const { wave } = w;
  const me = w.players[0];
  const rage = 1 - p.hearts / p.most;
  if (wave.sweep?.by === seat) return { dir: 0, also: 0, aim: { x: me.x, y: me.y }, fire: 0 }; // it stands still, and has to get its breath back afterwards
  const book = p.huge ? GIANTS[id] : BOOKS[id];
  if (MOVES[mind.act]) {
    const mid = { x: (w.wide - 1) / 2, y: (w.tall - 1) / 2 };
    mind.t += 1;
    if (!MOVES[mind.act].middle || Math.hypot(p.x - mid.x, p.y - mid.y) < 0.3 || mind.t > ticks(5)) {
      wave.sweep = { ...newSweep(mind.act, { x: p.x, y: p.y, me, rage, wet: tideNow(w).rings, random: w.random, wide: w.wide, tall: w.tall }), by: seat, lost: me.lost };
      Object.assign(mind, { act: '', post: null, rest: ticks(0.6) });
      return { dir: 0, also: 0, aim: { x: me.x, y: me.y }, fire: 0 };
    }
    mind.post = { ...mid, wet: 99 };
  } else if (mind.act) {
    const over = PATTERNS[mind.act] ? PATTERNS[mind.act](w, p, mind.t, { me, mind, rage, ahead: wave.side > 0 ? Math.PI : 0 }) : (tricks[mind.act](w, seat), true);
    mind.t += 1;
    if (over) Object.assign(mind, { act: '', rest: ticks((1.2 - rage * 0.5) * (w.players.filter((o) => o?.alive && o.big).length > 1 ? 1.9 : 1)) });
  } else if ((mind.rest = (mind.rest ?? ticks(1.5)) - 1) <= 0) {
    mind.page = ((mind.page ?? -1) + 1) % book.length;
    Object.assign(mind, { act: wave.sweep && MOVES[book[mind.page]] ? '' : book[mind.page], t: 0, post: null });
  }
  // While it rests it goes somewhere else on its side, and never into the tide.
  const tide = tideNow(w);
  const wet = tide.rings + (tide.warn ? 1 : 0);
  const low = Math.ceil(wet * 0.6);
  if (mind.post && (mind.post.wet ?? 0) < wet) mind.post = null;
  mind.post ??= { wet, x: (wave.side > 0 ? w.wide - 3 - wet : 2 + wet) - wave.side * Math.floor(w.random() * 4), y: 1 + low + Math.floor(w.random() * (w.tall - 2 - 2 * low)) };
  const still = { dir: 0, also: 0, aim: { x: me.x, y: me.y }, fire: 0 };
  const act = SHOOTERS.has(id) && !mind.act ? mind.bot(w, seat) : null;
  const [dx, dy] = [mind.post.x - p.x, mind.post.y - p.y];
  const across = Math.abs(dx) > 0.2 ? (dx > 0 ? 2 : 4) : 0;
  const along = Math.abs(dy) > 0.2 ? (dy > 0 ? 3 : 1) : 0;
  const walks = MOVES[mind.act] || mind.act === 'wall' || mind.act === 'snake' || !mind.act || wet; // else it stands, so the pattern has one middle
  return { ...still, ...(walks && { dir: across || along, also: across && along }), ...(act?.fire && { aim: act.aim, fire: 1 }) };
}

/** The big attack goes on. Whoever got through it without a scratch finds something, and the boss is out of breath. */
function runSweep(w) {
  const { wave } = w;
  const me = w.players[0];
  const s = wave.sweep;
  if (!w.players[s.by]?.alive) { wave.sweep = null; return; }
  s.t += DT;
  if (s.k === 'rest') { if (s.t >= BREATH.lasts) wave.sweep = null; return; }
  if (me.alive && !me.safe && soaks(s, me.x, me.y, w)) hurt(w, 0, { owner: s.by, damage: 1 });
  if (s.t < lengthOf(s, w)) return;
  if (me.lost === s.lost) wave.gift = 0;
  wave.sweep = { k: 'rest', t: 0, by: s.by };
  wave.side = me.x < (w.wide - 1) / 2 ? 1 : -1; // it goes on from the side where you are not
}

/** One tick of the duel: the drops fly, water washes them away, and they hurt. */
export function runDuel(w) {
  const { wave } = w;
  const me = w.players[0];
  if (wave.sweep) runSweep(w);
  if (me.alive && !me.safe) { const by = w.players.findIndex((p) => p?.alive && p.huge && Math.hypot(p.x - me.x, p.y - me.y) < TOUCH); if (by >= 0) hurt(w, 0, { owner: by, damage: 1 }); }
  wave.bullets = wave.bullets.filter((b) => {
    if (b.wait > 0) b.wait -= 1; else { b.x += b.vx * DT; b.y += b.vy * DT; }
    if (b.x < -0.7 || b.y < -0.7 || b.x > w.wide - 0.3 || b.y > w.tall - 0.3) return false;
    const [x, y] = cellOf(b);
    return !w.blasts.get(y * w.wide + x)?.wet.some((o) => o.owner >= 0 && o.owner < 3); // your own water washes them away
  });
  if (me.alive && !me.safe) {
    const i = wave.bullets.findIndex((b) => !b.wait && Math.hypot(b.x - me.x, b.y - me.y) < HIT);
    if (i >= 0) { wave.bullets.splice(i, 1); hurt(w, 0, { owner: w.players.findIndex((p) => p?.alive && p.big), damage: 1 }); }
  }
  wave.gift -= 1;
  if (wave.gift > 0) return;
  wave.gift = GIFT;
  const free = w.grid.flatMap((c, i) => ((i % w.wide - (w.wide - 1) / 2) * wave.side < -1 && c === '.' ? [i] : []));
  if (free.length && !w.grid.some(isDrop)) lay(w, free[Math.floor(w.random() * free.length)], w.late && !me.swift && w.random() < SHOES ? 's' : me.hearts < me.most ? 'h' : me.bubble ? 'p' : 'o');
}
