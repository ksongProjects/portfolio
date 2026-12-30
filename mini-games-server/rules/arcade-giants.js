// The really big bosses in the story, and what they do to the whole place at once. The server moves these sweeps on, see arcade-duel.js,
// and the app draws them and knows from the same numbers where it is safe. All lengths are cells, all times seconds.

/** The sweeps: `wait` is how long you are warned, `middle` that the boss walks to the middle for it. `name` is called out and `about` says how to get out of it. */
export const MOVES = {
  waves: { name: 'The great wave!', about: 'It is as wide as the place. Run through a gap', wait: 1.5 },
  lanes: { name: 'Row by row!', about: 'Get off the red rows, again and again', wait: 1.3 },
  arms: { name: 'Turning jets!', about: 'Run around the boss, ahead of the water', wait: 1.9, middle: true },
  hoops: { name: 'Rolling rings!', about: 'Run around the boss to the opening', wait: 1.8, middle: true },
  flood: { name: 'Everything goes under!', about: 'Only the green places stay dry', wait: 2.8 },
};
/** Once it is over the boss is out of breath for so long, and every hit counts sooner. */
export const BREATH = { name: 'It is out of breath!', about: 'Now give it everything', lasts: 2.8 };
/** Which boss knows what, in turns. The other names are from arcade-duel.js. */
export const GIANTS = {
  boss: ['fan', 'lanes', 'rain', 'waves', 'ring', 'lanes', 'wall', 'waves'],
  mirage: ['stream', 'hoops', 'fan', 'arms', 'spiral', 'hoops', 'rain', 'arms'],
  king: ['fan', 'arms', 'wall', 'lanes', 'stream', 'flood'],
  thirst: ['ring', 'waves', 'snake', 'arms', 'rain', 'flood', 'spiral', 'hoops'],
  marshal: ['fan', 'lanes', 'stream', 'waves', 'ring', 'lanes'],
  undertow: ['snake', 'waves', 'ring', 'hoops', 'stream', 'waves'],
  maw: ['ring', 'flood', 'fan', 'arms', 'spiral', 'flood'],
  clockmaker: ['dial', 'arms', 'stream', 'hoops', 'dial', 'lanes'],
  leviathan: ['swell', 'waves', 'snake', 'flood', 'swell', 'waves'],
};
/** These come from the void, and only an app that can show them meets them. */
export const VOID_GIANTS = ['marshal', 'undertow', 'maw', 'clockmaker', 'leviathan'];
/** And of those, the ones that came with version 1.8. */
export const NEW_GIANTS = ['clockmaker', 'leviathan'];

const [GAP, THICK] = [1.35, 0.5]; // half of a gap, and half of a wall of water
export const OPENING = (r) => Math.max(0.42, 1.25 / Math.max(0.5, r)); // half of the opening of a ring, as an angle
const FLASH = 0.35; // so long the water stands in a row, or over everything
const JET = 0.42; // half of a jet
const turnOf = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));

/** Where the front of wave `i` is, on the way it goes: up and down it counts rows, else columns. */
export function frontOf(s, i, { wide, tall }) {
  const long = s.way % 2 ? tall : wide;
  const gone = s.v * (s.t - i * s.every) - 1.5;
  return s.way === 2 || s.way === 3 ? gone : long - 1 - gone;
}
/** Where the first jet points. It may turn back halfway, after it has stood still for a moment. */
export const angleAt = (s, t = s.t) => s.a + s.w * (t < 0 ? 0 : t < s.back ? t : t < s.back + 0.6 ? s.back : 2 * s.back + 0.6 - t);
/** Which part of `lanes` and `flood` is next, or being hit, and how long until it comes; below 0 it is there. */
export function beatOf(s) {
  const i = s.t < 0 ? 0 : Math.floor((s.t + s.every - FLASH) / s.every);
  return { i, left: i * s.every - s.t };
}
export const inLane = (s, i, x, y) => Math.floor(((s.axes[i] ? x : y) + 0.5) / 2) % 2 === (s.odd + i) % 2;
/** How long it takes from the first water to the last. */
export function lengthOf(s, { wide, tall }) {
  if (s.k === 'waves') return ((s.way % 2 ? tall : wide) + 3) / s.v + (s.at.length - 1) * s.every;
  if (s.k === 'hoops') return Math.hypot(wide, tall) / 1.7 / s.v + (s.at.length - 1) * s.every;
  if (s.k === 'arms') return s.long;
  return ((s.axes ?? s.at).length - 1) * s.every + FLASH;
}
/** Is somebody at x,y in the water of this sweep right now? */
export function soaks(s, x, y, size) {
  if (s.t < 0) return false;
  if (s.k === 'waves') return s.at.some((gaps, i) => Math.abs((s.way % 2 ? y : x) - frontOf(s, i, size)) < THICK && gaps.every((g) => Math.abs((s.way % 2 ? x : y) - g) > GAP));
  if (s.k === 'lanes' || s.k === 'flood') {
    const { i, left } = beatOf(s);
    if (left > 0 || i >= (s.axes ?? s.at).length) return false;
    return s.k === 'lanes' ? inLane(s, i, x, y) : s.at[i].every(([a, b]) => Math.hypot(x - a, y - b) > s.r);
  }
  const [dx, dy] = [x - s.x, y - s.y];
  const r = Math.hypot(dx, dy);
  const at = Math.atan2(dy, dx);
  if (s.k === 'arms') {
    const now = angleAt(s);
    for (let i = 0; i < s.n; i += 1) { const off = turnOf(at - now - (i / s.n) * 2 * Math.PI); if (off < Math.PI / 2 && r * Math.sin(off) < JET) return true; }
    return false;
  }
  if (s.k === 'hoops') return s.at.some((a, i) => Math.abs(r - s.v * (s.t - i * s.every)) < THICK - 0.05 && Math.min(turnOf(at - a), turnOf(at - a - Math.PI)) > OPENING(r));
  return false;
}

/** Makes one. `rage` goes from 0 to 1, `wet` is how many rings at the edge are under water, and `me` where the player is. */
export function newSweep(k, { x, y, me, rage, wet, random, wide, tall }) {
  const s = { k, t: -MOVES[k].wait };
  const more = Math.round(rage * 2);
  const [low, high] = [1 + wet, (long) => long - 2 - wet];
  const between = (a, b) => a + random() * (b - a);
  const near = (from, far, long) => Math.max(low, Math.min(high(long), from + between(-far, far)));
  if (k === 'waves') {
    const way = 1 + Math.floor(random() * 4);
    const long = way % 2 ? wide : tall; // of the wall itself
    let last = way % 2 ? me.x : me.y;
    const at = Array.from({ length: 2 + more }, () => {
      last = near(last, 5, long);
      const other = last < long / 2 ? last + long / 2 : last - long / 2;
      return way % 2 ? [last, near(other, 1, long)] : [last];
    });
    return { ...s, way, at, v: (way % 2 ? 3.3 : 4.4) + rage * 0.6, every: 2.1 - rage * 0.4 };
  }
  if (k === 'lanes') return { ...s, odd: Math.floor(random() * 2), axes: Array.from({ length: 4 + more }, (_, i) => (i % 3 === 2 ? 1 : 0)), every: 1.25 - rage * 0.25 };
  if (k === 'arms') {
    const n = rage > 0.55 ? 3 : 2;
    const w = (0.62 + rage * 0.2) * (random() < 0.5 ? 1 : -1);
    return { ...s, x, y, n, w, a: Math.atan2(me.y - y, me.x - x) - Math.sign(w) * (Math.PI / n) * 1.1, long: 7.5, back: rage > 0.3 ? 3.6 : 99 };
  }
  if (k === 'hoops') {
    let a = Math.atan2(me.y - y, me.x - x) + between(-1.2, 1.2);
    return { ...s, x, y, v: 3 + rage * 0.5, every: 1.9 - rage * 0.3, at: Array.from({ length: 3 + more }, () => { const now = a; a += between(0.5, 0.95) * (random() < 0.5 ? 1 : -1); return now; }) };
  }
  let from = me;
  const at = Array.from({ length: 1 + more }, () => {
    const one = [near(from.x, 5, wide), near(from.y, 4, tall)];
    from = { x: one[0], y: one[1] };
    return [one, [one[0] < wide / 2 ? between(wide * 0.62, high(wide)) : between(low, wide * 0.38), between(low, high(tall))]];
  });
  return { ...s, at, r: 1.5, every: 2.4 };
}

const tidy = (v) => (Array.isArray(v) ? v.map(tidy) : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
/** What the app hears of it. */
export const packSweep = (s) => Object.fromEntries(Object.entries(s).filter(([key]) => key !== 'by' && key !== 'lost').map(([key, v]) => [key, tidy(v)]));
