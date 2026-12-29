// The little moving pictures of the help page: short scenes that the board itself paints, over and over.
// The app has a copy of this file and adds its own scenes.

/** Each picture shows this many cells of a board of 7 by 7. */
export const VIEW = { w: 6, h: 3.6 };
const SIZE = 7;
const SPLASH = 0.45; // seconds, as in the game

const part = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
export const hero = (x, y, dir, more = {}) => ({ x, y, dir, moving: false, alive: true, hearts: 4, most: 4, aim: null, gun: 'pistol', ...more });
export const FLOOR = '.'.repeat(SIZE * SIZE);
const put = (grid, cells, what) => { const all = [...grid]; for (const [x, y] of cells) all[y * SIZE + x] = what; return all.join(''); };
const PILLARS = put(FLOOR, [[1, 1], [3, 1], [5, 1]], '#');
/** A shot that leaves at `at` and flies for `time` seconds. */
export const fly = (t, at, time, shot) => (t >= at && t < at + time ? [{ id: 1, owner: 0, splash: 1, ...shot, left: (at + time - t) * 60, time: time * 60 }] : []);
/** The splash where a shot came down at `at`. */
export const wet = (t, at, x, y) => (t >= at && t < at + SPLASH ? [{ x, y, left: (at + SPLASH - t) * 60 }] : []);
const pop = (t, at, text, x, y, color) => (t >= at && t < at + 0.9 ? [{ text, x, y, color, age: t - at, life: 0.9 }] : []);
export const walk = (t, from, to, a, b) => ({ at: a + (b - a) * part(t, from, to), moving: t > from && t < to });

/** Per scene: its length and the moment that says the most, in seconds, and what it shows at a moment `t`. */
export const SCENES = {
  tap: {
    long: 3.2, still: 1.3,
    at(t) { // two in range; one tap for the yellow one
      const press = t > 0.7 && t < 0.95;
      return {
        grid: PILLARS, boxes: [[1, true], [2, false]], players: [hero(1, 3, 2, { aim: t > 0.7 && t < 1.3 ? 0 : null }), hero(5, 3, 4, { hearts: t < 1.4 ? 4 : 3 }), hero(4, 4, 4)], shots: fly(t, 0.95, 0.45, { fx: 1, fy: 3, x: 5, y: 3 }), splashes: wet(t, 1.4, 5, 3),
        effects: pop(t, 1.4, '-1', 5.5, 2.3, '#ff8b98'), hand: { press },
      };
    },
  },
  pick: {
    long: 3.4, still: 1.4,
    at(t) { // two in range; walking left picks the one on the left
      const walks = t > 0.8 && t < 1.6;
      const x = 3.6 - 0.6 * Math.max(0, Math.min(1, (t - 0.8) / 0.8));
      const left = t > 0.95 && t < 3.2;
      return { grid: PILLARS, boxes: left ? [[2, false], [1, true]] : [[1, false], [2, true]], players: [hero(x, 3, t > 0.8 ? 4 : 2, { moving: walks, aim: t > 2 && t < 2.5 ? Math.PI : null }), hero(1, 3, 2, { hearts: t < 2.45 ? 4 : 3 }), hero(5, 3, 4)], shots: fly(t, 2, 0.45, { fx: 3, fy: 3, x: 1, y: 3 }), splashes: wet(t, 2.45, 1, 3), hand: { press: t > 1.85 && t < 2.05, pull: walks ? -1 : 0 } };
    },
  },
  dash: {
    long: 3, still: 1.05,
    at(t) { // away from a ring at the last moment
      const step = walk(t, 0.95, 1.13, 2, 4.4);
      return { grid: PILLARS, players: [hero(step.at, 3, 2, { moving: step.moving, rush: step.moving ? 3 : 0, way: 10 }), hero(5, 4, 4, { aim: t < 0.8 ? -2.8 : null })], shots: fly(t, 0.2, 0.95, { owner: 1, fx: 5, fy: 4, x: 2, y: 3 }), splashes: wet(t, 1.15, 2, 3) };
    },
  },
  boxes: {
    long: 3.6, still: 1.3,
    at(t) {
      const step = walk(t, 1.4, 2.4, 1, 4);
      return {
        grid: put(put(PILLARS, [[4, 2], [5, 4], [2, 4]], 'x'), [[4, 3]], t < 0.9 ? 'x' : t < 2.2 ? 'b' : '.'), players: [hero(step.at, 3, 2, { moving: step.moving, aim: t < 0.8 ? 0 : null })],
        shots: fly(t, 0.3, 0.6, { fx: 1, fy: 3, x: 4, y: 3 }), splashes: wet(t, 0.9, 4, 3), effects: pop(t, 2.2, '+1', 4.5, 2.2, '#ffd23f'),
      };
    },
  },
  wall: {
    long: 3.2, still: 1.3,
    at(t) {
      const walls = t < 0.5 ? [] : [[3 * SIZE + 2, { owner: 0, hits: t < 1.7 ? 2 : 1 }]];
      return { grid: PILLARS, walls, players: [hero(1, 3, 2), hero(5, 3, 4, { aim: Math.PI })], shots: fly(t, 1, 0.7, { owner: 1, fx: 5, fy: 3, x: 2, y: 3 }), splashes: wet(t, 1.7, 2, 3) };
    },
  },
  roof: {
    long: 3.2, still: 1.3,
    at: (t) => ({
      grid: PILLARS, roofs: t < 0.5 || t > 1.7 ? [] : [[3 * SIZE + 2, { owner: 0, hits: 1 }]], players: [hero(2, 3, 2), hero(5, 3, 4, { aim: Math.PI })],
      shots: fly(t, 1, 0.7, { owner: 1, fx: 5, fy: 3, x: 2, y: 3 }), effects: t < 1.7 || t > 2.2 ? [] : [-2, -1, 0, 1, 2].map((n) => ({ x: 2.5, y: 2.8, vx: n * 1.3, vy: -2 + Math.abs(n) * 0.3, size: 0.16, color: n % 2 ? '#e8c37b' : '#7fd4ff', age: t - 1.7, life: 0.5 })),
    }),
  },
  turret: {
    long: 3.4, still: 1.25,
    at: (t) => ({
      grid: PILLARS, walls: t < 0.4 ? [] : [[3 * SIZE + 2, { owner: 0, hits: 2, turret: true }]], players: [hero(1, 3, 2), hero(5, 3, 4, { hearts: t < 1.6 ? 4 : t < 2.7 ? 3 : 2 })],
      shots: [...fly(t, 1, 0.6, { turret: true, fx: 2, fy: 3, x: 5, y: 3 }), ...fly(t, 2.1, 0.6, { turret: true, fx: 2, fy: 3, x: 5, y: 3 })], splashes: [...wet(t, 1.6, 5, 3), ...wet(t, 2.7, 5, 3)],
    }),
  },
  tide: {
    long: 3.8, still: 1.7,
    at(t) {
      const wide = t < 1.5 ? 1 : 2;
      const grid = [...FLOOR].map((c, i) => { const [x, y] = [i % SIZE, Math.floor(i / SIZE)]; return Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y) < wide ? '~' : c; }).join('');
      return { grid, rings: 1, warn: t < 1.5, players: [hero(3, 3, 3), hero(5, 3, 3, { alive: t < 1.5 })], gone: [0, part(t, 1.5, 2.4)], point: t > 2.4 };
    },
  },
};

/** The keys of a computer, or the round button of a phone, below what it does. */
function hand(c, { press = false, pull = 0 }, touch) {
  const ring = (r, fill, line, wide) => { c.beginPath(); c.arc(0, 0, r, 0, 2 * Math.PI); c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = wide; c.stroke(); };
  c.save();
  c.translate(2.3, 4.02);
  if (touch) {
    ring(0.5, '#0a142799', '#6ae0ff', 0.05);
    c.translate(pull * 0.25, 0);
    ring(0.25, press ? '#7fe8ff' : '#e4eefc', '#22304d', 0.05);
  } else if (pull) { // the arrow key that walks there
    c.beginPath(); c.roundRect(-0.28, -0.24, 0.56, 0.54, 0.12); c.fillStyle = '#33c3f2'; c.fill(); c.strokeStyle = '#22304d'; c.lineWidth = 0.06; c.stroke();
    c.beginPath(); c.moveTo(0.14, 0.03); c.lineTo(-0.14, 0.03); c.moveTo(-0.03, -0.08); c.lineTo(-0.14, 0.03); c.lineTo(-0.03, 0.14); c.stroke();
  } else {
    c.translate(0, press ? 0.06 : 0);
    c.beginPath(); c.roundRect(-0.95, -0.2, 1.9, 0.5, 0.12); c.fillStyle = press ? '#33c3f2' : '#f4f8ff'; c.fill(); c.strokeStyle = '#22304d'; c.lineWidth = 0.06; c.stroke();
  }
  c.restore();
}

/** Paints a scene at a moment, `width` pixels wide. `drawBoard` paints it, `splashOf` knows what gets wet. */
export function paintScene(c, scene, time, width, { drawBoard, lockOn, splashOf, touch, more = {} }) {
  const { grid, walls = [], roofs = [], players, shots = [], splashes = [], top = 0.95, hand: held, boxes = [], ...rest } = scene.at(time % scene.long);
  const world = { wide: SIZE, tall: SIZE, grid, walls: new Map(walls), roofs: new Map(roofs) };
  const blasts = splashes.flatMap(({ x, y, left }) => splashOf(world, { x, y, splash: 1 }).map((cell) => ({ i: cell.y * SIZE + cell.x, sides: cell.sides, left })));
  const px = width / VIEW.w;
  c.save();
  c.scale(px, px);
  c.translate(-0.5, -top);
  drawBoard(c, { effects: [], kicks: [], gone: [], rings: 0, warn: false, aim: null, plan: null, point: false, calm: false, loaded: 1, names: [], ...more, ...world, ...rest, t: time, seat: 0, players, shots, blasts }, px);
  for (const [who, picked] of boxes) lockOn(c, players[who], picked, time);
  if (held) hand(c, held, touch);
  c.restore();
}
