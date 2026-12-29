// Paints the demo of Puddle Kings. Everything is drawn with code; one unit is one cell.
import { DEEP, bar, looking, place, render, tip } from './arcade-model.js';
import { BLAST, COLORS, DIRS, isBox, ringOf, splashOf } from './demo-rules.js';

const FONT = '"Sometype Mono", system-ui, sans-serif';

const THEME = { floor: ['#f3dfb4', '#ecd3a0'], block: ['#f59a4c', '#d9722f', '#ffc27d'], wall: ['#7f8fb8', '#5b6a94', '#a9b6da'] };
const INK = '#23304d';

function disc(c, x, y, rx, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
}
function fill(c, color) { c.fillStyle = color; c.fill(); }
/** Strokes `path`, or else what was drawn last. */
function line(c, color, width, path) { c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; if (path) c.stroke(path); else c.stroke(); }
function card(c, x, y, w, h, r, color) { c.beginPath(); c.roundRect(x, y, w, h, r); fill(c, color); }
/** A shape that can be painted more than once, a little higher or lower. */
function shape(draw) { const path = new Path2D(); draw(path); return path; }
/** Whole lines from a list of places for each. */
const lines = (...list) => shape((p) => { for (const [first, ...rest] of list) { p.moveTo(...first); for (const at of rest) p.lineTo(...at); } });
/** A picture of its own, `w` by `h` pixels. */
function picture(w, h, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.ceil(w)), height: Math.max(1, Math.ceil(h)) });
  draw(canvas.getContext('2d'));
  return canvas;
}

// ---------- light ----------
// One lamp hangs high above the middle of the far edge. So tops are bright, fronts get darker towards the floor, and every
// shadow falls towards you, and a little outwards on both sides. Whatever stands on the board uses what is here.

const SHADE = '#14213f';
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (list) => `#${list.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** Between two colours, `k` from 0 to 1. Both as #rrggbb. */
function mix(a, b, k) { const to = rgbOf(b); return hexOf(rgbOf(a).map((v, i) => v + (to[i] - v) * k)); }
const lit = (color, k) => mix(color, '#ffffff', k);
const dim = (color, k) => mix(color, SHADE, k);
/** Darker, but with its colour kept, so yellow does not turn grey. */
const deep = (color, k) => mix(hexOf(rgbOf(color).map((v) => v * (1 - k * 0.8))), SHADE, k * 0.28);
/** The side of something thick: yellow gets browner there, not greener. */
function shaded(color) { const [r, g, b] = rgbOf(color); return hexOf([r * 0.64, g * (r > b ? 0.54 : 0.64), b * 0.66]); }
/** How far to the side a shadow falls, for something one cell high. */
const leanOf = (scene, x) => ((x + 0.5) / scene.wide - 0.5) * 0.56;
/** Colours from top to bottom, between two heights. */
function fall(c, from, to, ...list) { const g = c.createLinearGradient(0, from, 0, to); list.forEach((color, i) => g.addColorStop(i / (list.length - 1), color)); return g; }

const kept = new Map(); // gradients that come back in every frame
function keep(key, make) {
  if (!kept.has(key)) kept.set(key, make());
  return kept.get(key);
}
/** A soft round shadow on the floor. */
function shadow(c, x, y, rx, ry, strong = 1) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  c.globalAlpha *= strong;
  disc(c, 0, 0, 1);
  fill(c, keep('shadow', () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `${SHADE}96`); g.addColorStop(0.55, `${SHADE}78`); g.addColorStop(1, `${SHADE}00`); return g; }));
  c.restore();
}
/** Fills `path` with a soft edge, `blur` wide. Every browser can blur a shadow, so the path itself stays out of sight. Takes time, so only for what is painted once. */
function soft(c, blur, color, path) {
  const { a: scale } = c.getTransform();
  const away = c.canvas.width * 2;
  c.save();
  Object.assign(c, { shadowColor: color, shadowBlur: 2 * blur * scale, shadowOffsetX: away, fillStyle: '#000000' });
  c.translate(-away / scale, 0);
  c.fill(path);
  c.restore();
}
/** Strokes a path a little lower or higher. */
function echo(c, dy, color, width, path) { c.translate(0, dy); line(c, color, width, path); c.translate(0, -dy); }
/** The path as a groove: its lower edge catches the light. */
function groove(c, path, color, width) { echo(c, width * 0.55, '#ffffff4d', width, path); line(c, color, width, path); }
/** The path as a thick cord. */
function cord(c, path, color, width) { echo(c, width * 0.55, shaded(color), width * 1.3, path); line(c, color, width * 1.3, path); echo(c, -width * 0.3, lit(color, 0.6), width * 0.35, path); }
/** The path as a thick piece of a toy: its lower edge shows, and the upper one catches the light. */
function raise(c, path, color, thick = 0.06) {
  c.fillStyle = shaded(color);
  for (const k of [1, 0.5]) { c.translate(0, thick * k); c.fill(path); c.translate(0, -thick * k); }
  c.fillStyle = lit(color, 0.06); c.fill(path);
  c.save(); c.clip(path); line(c, lit(color, 0.55), thick * 0.9, path); c.restore();
}
/** A field that lies deeper: its upper edge keeps the light out. */
function hollow(c, x, y, w, h, r, color) {
  card(c, x, y + 0.025, w, h, r, '#ffffff59');
  card(c, x, y, w, h, r, dim(color, 0.45));
  card(c, x, y + 0.045, w, h - 0.045, r, color);
}
function bolt(c, x, y, r, color) {
  disc(c, x, y + r * 0.45, r); fill(c, `${SHADE}66`);
  disc(c, x, y, r); fill(c, color);
  disc(c, x, y - r * 0.3, r * 0.5, r * 0.35); fill(c, '#ffffff99');
}
/** A knob that is lit from above. */
function dome(c, x, y, rx, ry, color) { disc(c, x, y, rx, ry); fill(c, fall(c, y - ry, y + ry, lit(color, 0.4), color, dim(color, 0.3))); }

// ---------- models, made of the same rounded blocks as the map ----------

const brick = (at, half, r, color, more) => ({ at, half, r, color, ...more });
const pole = (at, r, high, color, more) => ({ at, half: [r, high, r], r: [r, Math.min(high, 0.03)], color, fine: 2, ...more });
const globe = (at, r, color, more) => ({ at, half: [r, r, r], r: [r, r], color, rim: 0.25, fine: 2, ...more });
/** With the grip at 0,0,0, looking ahead. */
const PISTOL = [
  brick([0, -0.06, 0], [0.042, 0.1, 0.05], [0.03, 0.025], '#ffb52e'), brick([0, 0.07, 0.09], [0.07, 0.065, 0.19], [0.04, 0.03], '#ff7a45'),
  pole([0, 0.075, 0.32], 0.042, 0.06, '#f4f8ff', { turn: tip(Math.PI / 2), on: { top: (c) => { disc(c, 0, 0, 0.022); fill(c, '#24304f'); } } }), globe([0, 0.19, 0.05], 0.088, '#5cc4ff', { rim: 0.7 }),
];
const HEAD_TOP = 0.86; // where a crown goes
const CROWN = [
  pole([0, HEAD_TOP + 0.05, 0], 0.22, 0.065, '#ffc83a'), pole([0, HEAD_TOP + 0.117, 0], 0.17, 0.004, '#a87413', { rim: 0 }),
  ...[0, 1, 2, 3, 4, 5].map((n) => (n / 6) * Math.PI * 2).map((a) => brick([Math.sin(a) * 0.185, HEAD_TOP + 0.15, Math.cos(a) * 0.185], [0.022, 0.085, 0.022], [0.02, 0.02], '#ffd23f', { turn: tip(0, a), taper: [2.6, 0.4] })),
  ...[[-0.6, '#ff5a5f'], [0, '#3fa7ff'], [0.6, '#4ccf6b']].map(([a, color]) => globe([Math.sin(a) * 0.22, HEAD_TOP + 0.05, Math.cos(a) * 0.22], 0.036, color, { over: 0.1 })),
];

/** The face lies deeper than the hood, like the field in a wall. */
function faceOn(c, color, shut) {
  card(c, -0.232, -0.152, 0.464, 0.372, 0.13, lit(color, 0.42));
  card(c, -0.232, -0.166, 0.464, 0.372, 0.13, deep(color, 0.48));
  c.beginPath(); c.roundRect(-0.214, -0.122, 0.428, 0.314, 0.11); fill(c, keep('skin', () => fall(c, -0.122, 0.192, mix('#ffe2c4', '#c26a4a', 0.2), '#ffe2c4', lit('#ffe2c4', 0.25))));
  for (const s of [-1, 1]) {
    if (shut) card(c, s * 0.095 - 0.036, 0.04, 0.072, 0.02, 0.01, INK);
    else { card(c, s * 0.095 - 0.034, -0.032, 0.068, 0.138, 0.032, INK); card(c, s * 0.095 - 0.018, -0.018, 0.03, 0.042, 0.014, '#ffffff'); }
    card(c, s * 0.158 - 0.034, 0.106, 0.068, 0.036, 0.018, '#ff9a92');
  }
}
/** The parts of a person, each a model of its own, so that it can move by itself. */
const PARTS = {
  foot: () => [brick([0, 0.05, 0.02], [0.082, 0.05, 0.115], [0.055, 0.035], '#4a5b8f', { shade: 0.1 })],
  arm: (color, s) => [bar([s * 0.19, 0.29, 0], [s * 0.255, 0.2, 0.03], 0.055, color, { rim: 0.6 }), brick([s * 0.262, 0.155, 0.04], [0.058, 0.055, 0.06], [0.045, 0.04], '#ffffff')],
  body: (color) => [
    brick([0, 0.215, 0], [0.18, 0.135, 0.14], [0.085, 0.05], color, { taper: [0.22, 0.22], shade: 0.12, on: { front: (c) => { for (const y of [-0.01, 0.065]) bolt(c, 0, y, 0.021, '#ffffff'); } } }),
    pole([0, 0.215, -0.21], 0.105, 0.11, '#63c7ff'), pole([0, 0.335, -0.21], 0.05, 0.025, '#f4f8ff'), brick([0, 0.24, -0.13], [0.12, 0.03, 0.05], [0.03, 0.02], '#4d5f8f'), // the tank on their back
  ],
  /** The weapon with the hand and the arm that hold it. */
  gun: (color) => [...place(PISTOL, [-0.13, 0.17, 0.26]), bar([-0.19, 0.23, 0.06], [-0.14, 0.16, 0.22], 0.054, color, { rim: 0.6 }), brick([-0.13, 0.125, 0.26], [0.062, 0.055, 0.062], [0.045, 0.04], '#ffffff', { over: 0.05 })],
  head: (color, shut, crowned) => [
    brick([0, 0.6, -0.03], [0.325, 0.265, 0.255], [0.15, 0.07], color, { on: { back: (c) => groove(c, lines([[0, -0.2], [0, 0.2]]), deep(color, 0.3), 0.018) } }),
    brick([0, 0.6, 0.22], [0.345, 0.283, 0.07], [0.068, 0.05], lit(color, 0.16), { over: 0.02, on: { front: (c) => faceOn(c, color, shut) } }), // the hem of the hood is thick
    ...(crowned ? CROWN : [brick([0, HEAD_TOP + 0.075, -0.02], [0.085, 0.08, 0.085], [0.055, 0.05], '#ffffff')]),
  ],
};
/** The room each part needs around the place where they stand: x, y, width, height. */
const ROOM = { foot: [-0.18, -0.2, 0.36, 0.34], arm: [-0.38, -0.44, 0.76, 0.52], body: [-0.36, -0.46, 0.72, 0.68], gun: [-0.8, -0.74, 1.6, 1.14], head: [-0.46, -1, 0.92, 1.02] };

const WAYS = 24; // so many pictures for one turn around
const PLENTY = 700; // pictures to keep
const stamps = new Map();
let spare = 0; // so many milliseconds may still go into new pictures in this frame
let bench = null; // where a model is painted at twice its size
/** Paints a part of a person once for each size and way, and copies it from then on. `sharp` is how many pixels one unit takes, 0 to paint it right here. If a frame has painted enough, it takes a picture that is nearly the same. */
function part(c, name, way, sharp, ...more) {
  const angle = (way / WAYS) * 2 * Math.PI;
  const make = () => looking(PARTS[name](...more), name === 'head' ? headTurn(angle) : angle);
  if (!sharp) { render(c, make()); return; }
  const [x, y, w, h] = ROOM[name];
  const size = Math.max(8, Math.round(sharp));
  const key = (n) => `${name}${more}|${(n + WAYS) % WAYS}|${size}`;
  let stamp = stamps.get(key(way));
  if (stamp) { stamps.delete(key(way)); stamps.set(key(way), stamp); } // the first ones are those that nobody needed for the longest time
  else if (spare <= 0) for (const n of [1, -1, 2, -2, 3, -3]) stamp ??= stamps.get(key(way + n));
  if (!stamp) {
    if (stamps.size >= PLENTY) stamps.delete(stamps.keys().next().value);
    const began = performance.now();
    const [pw, ph] = [Math.ceil(w * size), Math.ceil(h * size)];
    bench ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (bench.canvas.width < pw * 2 || bench.canvas.height < ph * 2) Object.assign(bench.canvas, { width: Math.max(pw * 2, bench.canvas.width), height: Math.max(ph * 2, bench.canvas.height) });
    bench.setTransform(1, 0, 0, 1, 0, 0);
    bench.clearRect(0, 0, pw * 2, ph * 2);
    bench.setTransform(size * 2, 0, 0, size * 2, -x * size * 2, -y * size * 2);
    render(bench, make());
    stamp = picture(pw, ph, (p) => p.drawImage(bench.canvas, 0, 0, pw * 2, ph * 2, 0, 0, pw, ph)); // half the size, for smooth edges
    spare -= performance.now() - began;
    stamps.set(key(way), stamp);
  }
  c?.drawImage(stamp, x, y, stamp.width / size, stamp.height / size);
}
/** Everyone in every direction, straight ones first, without the parts that few frames need. */
const AHEAD = Array.from({ length: WAYS }, (_, n) => n).sort((a, b) => (a % 6) - (b % 6)).flatMap((way) => [['foot', way], ...COLORS.flatMap((color) => [['arm', way, color, 1], ['body', way, color], ['gun', way, color], ['head', way, color, false, false]])]);
/** Uses what is left of the time in this frame to paint pictures that will be needed soon, so nobody has to wait for them when they turn. */
function paintAhead(art, sharp) {
  while (spare > 0 && art.ahead < AHEAD.length) { const [name, way, ...more] = AHEAD[art.ahead]; part(null, name, way, sharp, ...more); art.ahead += 1; }
}

// ---------- icons, drawn around 0,0 and about one unit wide ----------

function ball(c, r, tint = '#3fb4ff') {
  disc(c, 0, 0, r); fill(c, keep(`ball${r}${tint}`, () => { const g = c.createRadialGradient(-r * 0.12, -r * 0.5, r * 0.1, 0, 0, r); g.addColorStop(0, '#f2fcff'); g.addColorStop(0.45, '#9fdcff'); g.addColorStop(1, tint); return g; }));
  line(c, '#4aa6ea', r * 0.06);
  disc(c, -r * 0.14, -r * 0.55, r * 0.3, r * 0.15); fill(c, '#ffffffe0');
  c.beginPath(); c.arc(0, 0, r * 0.72, 0.3 * Math.PI, 0.7 * Math.PI); line(c, '#ffffff70', r * 0.12);
}
const ICONS = {
  dash: (c) => {
    line(c, '#ffffff', 0.07, lines(...[[-0.2, -0.38], [-0.02, -0.46], [0.16, -0.38]].map(([y, x]) => [[x, y], [-0.16, y]])));
    c.translate(0.1, 0.04); c.scale(1.1, 1.1);
    raise(c, shape((p) => { p.moveTo(-0.16, -0.36); p.lineTo(0.06, -0.36); p.lineTo(0.06, -0.1); p.quadraticCurveTo(0.34, -0.08, 0.32, 0.14); p.lineTo(-0.16, 0.14); p.closePath(); }), '#ffd23f', 0.05);
    cord(c, lines([[-0.17, 0.2], [0.33, 0.2]]), '#e6edf8', 0.06);
  },
  pistol: (c) => { c.rotate(-0.32); render(c, looking(PISTOL, 0.3)); },
  crown: (c) => { c.translate(0, 0.17); render(c, looking(place(CROWN, [0, -HEAD_TOP, 0]), Math.PI / 2)); },
};

const boxes = new Map(); // where each picture is within what it draws: { x, y, size }
const done = new Map(); // finished ones, for each size
/** Draws a picture in the middle of its canvas, so that its longer side fills `part` of it. `draw` draws around 0, 0, about 1 large. */
function centred(canvas, id, portion, draw) {
  const { width, height } = canvas;
  const key = `${id}|${width}|${height}`;
  if (!boxes.has(id)) {
    const [size, k] = [256, 128]; // 2 large, so nothing is cut off
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext('2d', { willReadFrequently: true });
    c.setTransform(k, 0, 0, k, size / 2, size / 2);
    draw(c);
    const { data } = c.getImageData(0, 0, size, size);
    let [left, right, top, bottom] = [size, 0, size, 0];
    for (let i = 0; i < size * size; i += 1) {
      if (data[i * 4 + 3] < 90) continue; // a soft shadow does not count
      const [x, y] = [i % size, Math.floor(i / size)];
      left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
    boxes.set(id, { x: (left + right) / 2 / k - 1, y: (top + bottom) / 2 / k - 1, size: Math.max(right - left, bottom - top) / k });
  }
  if (!done.has(key)) {
    const { x, y, size } = boxes.get(id);
    const k = (Math.min(width, height) * 2 * portion) / size;
    const twice = picture(width * 2, height * 2, (c) => { c.setTransform(k, 0, 0, k, width - x * k, height - y * k); draw(c); }); // models get smooth edges from that
    done.set(key, picture(width, height, (c) => c.drawImage(twice, 0, 0, width, height)));
  }
  const c = canvas.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, width, height);
  c.drawImage(done.get(key), 0, 0);
}

/** Fills a small canvas with one icon. */
export function drawIcon(canvas, icon) { centred(canvas, icon, 0.94, ICONS[icon]); }

const heartAt = (x, y, k = 1) => shape((p) => { p.moveTo(x, y + 0.1 * k); p.bezierCurveTo(x - 0.2 * k, y - 0.04 * k, x - 0.1 * k, y - 0.17 * k, x, y - 0.06 * k); p.bezierCurveTo(x + 0.1 * k, y - 0.17 * k, x + 0.2 * k, y - 0.04 * k, x, y + 0.1 * k); p.closePath(); });

// ---------- board ----------

/** The body of a block: a bright top, and a front that gets darker towards the floor. */
function box(c, [front, dark, top]) {
  const whole = shape((p) => p.roundRect(0.03, -0.22, 0.94, 1.19, 0.14));
  c.fillStyle = fall(c, 0.42, 0.97, front, mix(front, dark, 0.55), dim(dark, 0.25)); c.fill(whole);
  c.save();
  c.clip(whole);
  const bend = c.createLinearGradient(0.03, 0, 0.97, 0); // both sides of a front bend away from you
  for (const [stop, color] of [[0, `${SHADE}4d`], [0.13, `${SHADE}00`], [0.87, `${SHADE}00`], [1, `${SHADE}4d`]]) bend.addColorStop(stop, color);
  c.fillStyle = bend; c.fillRect(0, 0.3, 1, 0.7);
  c.fillStyle = fall(c, 0.46, 0.62, `${SHADE}59`, `${SHADE}00`); c.fillRect(0, 0.46, 1, 0.16); // below the edge of the top
  c.restore();
  card(c, 0.03, -0.22, 0.94, 0.72, 0.14, lit(top, 0.7));
  c.beginPath(); c.roundRect(0.055, -0.19, 0.89, 0.67, 0.12); fill(c, fall(c, -0.2, 0.48, lit(top, 0.28), top, mix(top, front, 0.3)));
}
function brickBox(c, colors) {
  box(c, colors);
  groove(c, lines([[0.1, 0.02], [0.9, 0.02]], [[0.1, 0.25], [0.9, 0.25]], [[0.5, -0.15], [0.5, 0.02]], [[0.3, 0.02], [0.3, 0.25]], [[0.7, 0.02], [0.7, 0.25]], [[0.5, 0.25], [0.5, 0.42]]), colors[0], 0.045);
  groove(c, lines([[0.07, 0.72], [0.93, 0.72]], [[0.34, 0.56], [0.34, 0.72]], [[0.68, 0.56], [0.68, 0.72]], [[0.5, 0.72], [0.5, 0.88]]), dim(colors[1], 0.12), 0.035);
}
/** Iron bands show which boxes take three hits. */
function toughBox(c, colors, broken) {
  brickBox(c, colors);
  const band = shape((p) => p.roundRect(0.06, -0.19, 0.88, 0.66, 0.12));
  echo(c, 0.05, `${SHADE}66`, 0.13, band); line(c, INK, 0.13, band); line(c, fall(c, -0.19, 0.47, '#eef4ff', '#a9b7d2'), 0.075, band);
  for (const [x, y] of [[0.1, -0.15], [0.9, -0.15], [0.1, 0.43], [0.9, 0.43]]) { dome(c, x, y, 0.07, 0.07, '#d5deee'); line(c, INK, 0.03); }
  const cracks = [[[0.3, -0.08], [0.42, 0.1], [0.34, 0.24], [0.48, 0.46]], [[0.78, -0.04], [0.64, 0.14], [0.74, 0.3], [0.62, 0.56]]];
  groove(c, lines(...cracks.slice(0, broken)), INK, 0.05);
}
function pillar(c, colors) {
  box(c, colors);
  hollow(c, 0.2, -0.07, 0.6, 0.42, 0.08, colors[0]);
  for (const [x, y] of [[0.12, -0.11], [0.88, -0.11], [0.12, 0.38], [0.88, 0.38]]) bolt(c, x, y, 0.035, colors[1]);
  groove(c, lines([[0.07, 0.74], [0.93, 0.74]], [[0.36, 0.58], [0.36, 0.74]], [[0.64, 0.74], [0.64, 0.9]]), dim(colors[1], 0.2), 0.035);
}
function prize(c) {
  c.translate(0.5, 0.46); c.scale(0.78, 0.78);
  raise(c, heartAt(0, 0.04, 3.3), '#ff5a6e', 0.092);
  disc(c, -0.17, -0.11, 0.07, 0.05); fill(c, '#ffffffc0');
}

// You look down from above the middle of the screen. So the top of a block at the side is further out than its foot, and
// the side that faces the middle shows. `tilt` is how far the top moves out, in cells.
const TILT = 0.2;
const STEPS = 10; // so many pictures of a block for each half of the screen
/** Which picture of a block to take, from -STEPS to STEPS. */
const stepOf = (x, { wide, middle = wide / 2, half = wide / 2 }) => Math.round(Math.max(-1, Math.min(1, (x + 0.5 - middle) / half)) * STEPS);
/** A block with a top, a front and a side. `draw` paints it as seen from straight in front. */
function solid(c, draw, colors, tilt) {
  if (!tilt) { draw(c, colors); return; }
  const [front, dark, top] = colors;
  const s = Math.sign(tilt);
  const foot = tilt < 0 ? 0.97 : 0.03; // the side that faces the middle
  c.beginPath(); // lit by the lamp in the middle, so it is brighter than the front
  c.moveTo(foot + tilt + s * 0.1, -0.21); c.lineTo(foot + tilt, -0.1); c.lineTo(foot, 0.38); c.lineTo(foot, 0.86); c.lineTo(foot + s * 0.1, 0.97); c.lineTo(foot + tilt + s * 0.1, 0.5); c.closePath();
  fill(c, fall(c, -0.2, 0.97, mix(top, front, 0.35), mix(front, top, 0.15), mix(front, dark, 0.5), dark));
  c.save(); // the front leans out
  c.beginPath(); c.rect(-1, 0.495, 3, 1); c.clip();
  c.transform(1, 0, -tilt / 0.47, 1, (tilt * 0.97) / 0.47, 0);
  draw(c, colors);
  c.restore();
  c.save(); // and the top is moved as a whole
  c.beginPath(); c.rect(-1, -1, 3, 1.5); c.clip();
  c.translate(tilt, 0);
  draw(c, colors);
  c.restore();
}

const BLOCKS = {
  x: [brickBox, THEME.block],
  3: [(c, colors) => toughBox(c, colors, 0), THEME.block],
  2: [(c, colors) => toughBox(c, colors, 1), THEME.block],
  1: [(c, colors) => toughBox(c, colors, 2), THEME.block],
  '#': [pillar, THEME.wall],
};
/** Keeps what was made for a key, the newest `most` of them. */
function shelf(most) {
  const all = new Map();
  return (key, make) => {
    if (!all.has(key)) { if (all.size >= most) all.delete(all.keys().next().value); all.set(key, make()); }
    return all.get(key);
  };
}

/** All that is painted once for a board of this size, and then copied. */
function look(wide, tall, px) {
  const [rim, up] = [Math.ceil(px * 0.28), Math.ceil(px * 0.75)]; // room beside and above a cell in the picture of its block
  const art = { ahead: 0, px, rim: rim / px, up: up / px, ground: ground(wide, tall, px), blocks: shelf(200), rows: shelf(60), shades: shelf(8) };
  art.sprite = (sign, step) => art.blocks(`${sign}${step}`, () => picture(px + 2 * rim, px + up, (c) => {
    c.setTransform(px, 0, 0, px, rim, up);
    if (sign === 'h') prize(c); else solid(c, ...BLOCKS[sign], (step / STEPS) * TILT);
  }));
  return art;
}
const looks = shelf(3); // of the match, and of the pictures on the help page

/** Paints the blocks of one row, with its cells from 0,0 on. */
function blocks(c, art, signs, scene) {
  // From both ends to the middle, because each block hides a bit of the one further out.
  const { wide, middle = wide / 2 } = scene;
  const order = [...signs].map((_, x) => x).filter((x) => BLOCKS[signs[x]]).sort((a, b) => Math.abs(b + 0.5 - middle) - Math.abs(a + 0.5 - middle));
  for (const x of order) { const s = art.sprite(signs[x], stepOf(x, scene)); c.drawImage(s, x - art.rim, -art.up, s.width / art.px, s.height / art.px); }
}
/** One row, as a single picture as long as the board stands still. */
function row(c, art, y, scene) {
  const signs = scene.grid.slice(y * scene.wide, (y + 1) * scene.wide);
  c.translate(0, y);
  if (scene.middle !== undefined) blocks(c, art, signs, scene);
  else if (/[#x123]/.test(signs)) {
    const { px, rim, up } = art;
    const strip = art.rows(signs, () => picture((scene.wide + 2 * rim) * px, (1 + up) * px, (p) => { p.setTransform(px, 0, 0, px, Math.round(rim * px), Math.round(up * px)); blocks(p, art, signs, scene); }));
    c.drawImage(strip, -rim, -up, strip.width / px, strip.height / px);
  }
  c.translate(0, -y);
}

/** The board lies in a pit. Seen from the front, its back wall shows, and the first row stands before it. In cells. */
export const PIT = { top: 0.8, side: 0.16, bottom: 0.22 };
function pit(c, wide, tall) {
  const [, dark, light] = THEME.wall;
  c.fillStyle = dark; c.fillRect(-2, -2, wide + 4, tall + 4);
  c.fillStyle = '#050b1699'; c.fillRect(-2, -2, wide + 4, tall + 4);
  c.fillStyle = dark; c.fillRect(0, -PIT.top, wide, PIT.top);
  const seam = -PIT.top * 0.45;
  const columns = Array.from({ length: wide }, (_, x) => x);
  groove(c, lines([[0, seam], [wide, seam]], ...columns.map((x) => [[x + 0.5, -PIT.top], [x + 0.5, seam]]), ...columns.slice(1).map((x) => [[x, seam], [x, 0]])), dim(dark, 0.55), 0.045);
  c.fillStyle = fall(c, -PIT.top, 0, '#050b1626', '#050b16a6'); c.fillRect(0, -PIT.top, wide, PIT.top); // it stands with its back to the lamp
  c.globalAlpha = 0.55; c.fillStyle = light; c.fillRect(0, -PIT.top, wide, 0.07); // only its rim is lit
  c.fillStyle = light; c.fillRect(-0.05, tall, wide + 0.1, 0.04); // and the near one
  c.globalAlpha = 1;
}
/** The pit with its floor, and the light of the lamp on it. */
function ground(wide, tall, px) {
  const [side, top] = [Math.ceil(px * 0.5), Math.ceil(px * 1.2)];
  const image = picture(px * wide + 2 * side, px * tall + top + side, (c) => {
    c.setTransform(px, 0, 0, px, side, top);
    pit(c, wide, tall);
    for (let y = 0; y < tall; y += 1) for (let x = 0; x < wide; x += 1) {
      const color = THEME.floor[(x + y) % 2];
      c.save();
      c.translate(x, y);
      c.fillStyle = color; c.fillRect(0, 0, x < wide - 1 ? 1.02 : 1, y < tall - 1 ? 1.02 : 1);
      // Each tile has an edge that catches the light, and one that does not.
      c.fillStyle = lit(color, 0.45); c.fillRect(0, 0, 1, 0.03);
      c.fillStyle = dim(color, 0.13); c.fillRect(0, 0.97, 1, 0.03); c.fillRect(0.985, 0, 0.015, 1);
      if ((x * 7 + y * 13 + x * y) % 11 === 0) groove(c, lines([[0.26, 0.4], [0.44, 0.48], [0.54, 0.38], [0.74, 0.5]]), '#dcc08a', 0.035);
      c.restore();
    }
    const pool = c.createRadialGradient(wide / 2, tall * 0.12, 0, wide / 2, tall * 0.12, Math.hypot(wide / 2, tall) * 0.95); // brightest in the middle of the far edge
    for (const [stop, color] of [[0, '#ffffff33'], [0.38, '#ffffff0d'], [0.6, `${SHADE}0d`], [1, `${SHADE}4d`]]) pool.addColorStop(stop, color);
    c.fillStyle = pool; c.fillRect(0, 0, wide, tall);
    // The edges of the pit keep some of it out: a lot below the far one, a little on both sides.
    c.fillStyle = fall(c, 0, 0.6, `${SHADE}8c`, `${SHADE}40`, `${SHADE}00`); c.fillRect(0, 0, wide, 0.6);
    for (const [from, to] of [[0, 0.22], [wide, wide - 0.22]]) {
      const g = c.createLinearGradient(from, 0, to, 0); g.addColorStop(0, `${SHADE}59`); g.addColorStop(1, `${SHADE}00`);
      c.fillStyle = g; c.fillRect(Math.min(from, to), 0, 0.22, tall);
    }
  });
  return { image, x: -side / px, y: -top / px, w: image.width / px, h: image.height / px };
}

const FINE = 14; // pixels for one cell of shadow: it is soft, so that is plenty
/** The shadows of everything that stands on the floor. They only change when a block does, so they are painted then, and copied in every other frame. */
function shades(c, art, scene) {
  const { wide, tall, grid } = scene;
  const image = art.shades(grid, () => picture(wide * FINE, tall * FINE, (p) => {
    p.scale(FINE, FINE);
    const all = [...grid].map((sign, i) => ({ sign, x: i % wide, y: Math.floor(i / wide) }));
    const solids = all.filter(({ sign }) => BLOCKS[sign]);
    // All in one path, so shadows that meet do not get darker.
    soft(p, 0.055, `${SHADE}6b`, shape((s) => { for (const { x, y } of solids) { // the way from the foot of the block to the shadow of its top
      const [l, r, a, b, dx, dy] = [x + 0.05, x + 0.95, y + 0.36, y + 0.95, leanOf(scene, x), 0.36];
      s.moveTo(l, a); s.lineTo(r, a);
      for (const at of dx > 0 ? [[r + dx, a + dy], [r + dx, b + dy], [l + dx, b + dy], [l, b]] : [[r, b], [r + dx, b + dy], [l + dx, b + dy], [l + dx, a + dy]]) s.lineTo(...at);
      s.closePath();
    } }));
    // Close to the foot of things hardly any light gets in.
    soft(p, 0.075, `${SHADE}59`, shape((s) => { for (const { x, y } of solids) s.roundRect(x + 0.01, y + 0.3, 0.98, 0.7, 0.12); }));
    for (const { sign, x, y } of all) if (sign === 'h') soft(p, 0.06, `${SHADE}66`, shape((s) => s.ellipse(x + 0.5 + leanOf(scene, x) * 0.3, y + 0.86, 0.27, 0.11, 0, 0, Math.PI * 2)));
  }));
  c.drawImage(image, 0, 0, wide, tall);
}

/** A cell that the tide has taken. */
function sea(c, x, y, shore, t) {
  c.fillStyle = (x + y) % 2 ? '#2b86d9' : '#2f8fe4';
  c.fillRect(x, y, 1.02, 1.02);
  if (shore) { // the water lies deeper than the floor
    c.fillStyle = keep('lip', () => dim(THEME.floor[1], 0.5)); c.fillRect(x, y, 1.02, 0.14);
    c.translate(0, y); c.fillStyle = keep('bank', () => fall(c, 0.14, 0.5, `${SHADE}80`, `${SHADE}00`)); c.fillRect(x, 0.14, 1.02, 0.36); c.translate(0, -y);
    c.fillStyle = '#d8f3ff90'; c.fillRect(x, y + 0.14, 1.02, 0.035);
  }
  const up = Math.sin(t * 2 + x) * 0.1;
  c.beginPath(); c.moveTo(x + 0.2, y + 0.5 + up); c.quadraticCurveTo(x + 0.5, y + 0.3 + up, x + 0.8, y + 0.5 + Math.sin(t * 2 + x + 1) * 0.1); line(c, '#8fd0ff', 0.06);
}

const WATER = [[1, '#2f9bff'], [0.74, '#7fd4ff'], [0.4, '#f0fcff']];
/** One colour for all cells before the next, so no seams show between cells. */
function water(c, x, y, sides, left, t, [part, color]) {
  // Full at once, then thinner until it is gone.
  const w = part * (0.46 * Math.min(1, left / (BLAST * 0.55)) + Math.sin(t * 40) * 0.015);
  c.translate(x + 0.5, y + 0.5);
  c.fillStyle = color;
  for (let d = 1; d <= 4; d += 1) {
    if (!(sides & (1 << (d - 1)))) continue;
    const [dx, dy] = DIRS[d];
    if (dx) c.fillRect(dx > 0 ? 0 : -0.505, -w, 0.505, w * 2);
    else c.fillRect(-w, dy > 0 ? 0 : -0.505, w * 2, 0.505);
  }
  disc(c, 0, 0, sides === 15 ? w * 1.05 : w); c.fill();
  c.translate(-x - 0.5, -y - 0.5);
}

// ---------- what flies through the air ----------

const LIFT = 0.45; // the height at which a shot leaves the weapon
const arcOf = (s) => 0.7 + 0.24 * Math.hypot(s.x - s.fx, s.y - s.fy);
/** Where a shot shows after the part `k` of its way: on the ground, and lifted into the air. */
function along(s, k) {
  const x = s.fx + (s.x - s.fx) * k + 0.5;
  const ground = s.fy + (s.y - s.fy) * k + 0.5;
  return { x, ground, y: ground - Math.sin(k * Math.PI) * arcOf(s) - LIFT * (1 - k) };
}
const partOf = (s) => 1 - Math.max(0, s.left) / s.time;

/** The higher a shot flies, the wider and fainter its shadow. It stays below the shot, because it tells where it is. */
function shotShadow(c, scene, s) {
  const k = partOf(s);
  if (k < 0) return;
  const { x, ground: floor, y } = along(s, k);
  const high = Math.max(0, floor - y);
  const r = 0.34 + Math.min(0.14, high * 0.03);
  shadow(c, x + leanOf(scene, x - 0.5) * Math.min(1, high) * 0.4, floor + 0.24, r, r * 0.5, Math.max(0.6, 1.15 - high * 0.12));
}

function shot(c, s, t) {
  const k = partOf(s);
  if (k < 0) return;
  const { x, y } = along(s, k);
  for (let n = 1; n <= 4; n += 1) { // drops behind it
    const back = k - n * 0.05;
    if (back < 0) break;
    const p = along(s, back);
    disc(c, p.x + Math.sin(n * 9 + t * 20) * 0.05, p.y, 0.13 - n * 0.013); fill(c, n % 2 ? '#9fdcff' : '#ffffff');
  }
  c.save();
  c.translate(x, y);
  const wobble = Math.sin(t * 26 + s.id) * 0.09;
  c.scale(1 + wobble, 1 - wobble);
  ball(c, 0.27);
  disc(c, 0, 0.03, 0.09); fill(c, COLORS[s.owner]); // whose it is
  c.restore();
}

/** Marks the cells that are about to get wet, on the floor or on top of a block. */
function wetSoon(c, scene, place, color, strong) {
  c.fillStyle = color;
  for (const { x, y } of splashOf(scene, place)) {
    const i = y * scene.wide + x;
    const lift = isBox(scene.grid[i]) ? 0.22 : 0;
    c.globalAlpha = strong * (x === place.x && y === place.y ? 1.3 : 1);
    c.beginPath(); c.roundRect(x + 0.07 + (lift ? (stepOf(x, scene) / STEPS) * TILT : 0), y + 0.07 - lift, 0.86, 0.86, 0.18); c.fill();
  }
  c.globalAlpha = 1;
}
/** A ring that closes on the place where a shot comes down. */
function mark(c, s, color) {
  const k = Math.max(0, partOf(s));
  c.globalAlpha = 0.35 + 0.65 * k;
  disc(c, s.x + 0.5, s.y + 0.5, 0.3 + (1 - k) * 0.55, (0.3 + (1 - k) * 0.55) * 0.8); line(c, INK, 0.13); line(c, color, 0.07);
  c.globalAlpha = 1;
}

/** Your own aim: how far you reach, the way through the air, and what will get wet. aim: { range, place, ready } */
function aiming(c, scene, me, { range, place: p, ready }, color, t) {
  const tint = ready ? '#ffffff' : '#ffb3a8';
  c.setLineDash([0.16, 0.2]);
  c.lineDashOffset = 0;
  disc(c, me.x + 0.5, me.y + 0.5, range + 0.5); line(c, '#ffffff66', 0.05);
  c.setLineDash([]);
  wetSoon(c, scene, p, ready ? color : '#8a94ab', 0.36);
  const way = { ...p, fx: me.x, fy: me.y };
  const dots = Math.max(5, Math.round(arcOf(way) * 3));
  for (let n = 0; n < dots; n += 1) {
    const at = along(way, (n + (ready ? (t * 1.6) % 1 : 0.5)) / dots);
    disc(c, at.x, at.y, 0.085); fill(c, INK); disc(c, at.x, at.y, 0.055); fill(c, tint);
  }
  disc(c, p.x + 0.5, p.y + 0.5, 0.36, 0.29); line(c, INK, 0.14); line(c, tint, 0.07);
}

const GROWN = 1.22; // on the board: a player is about as wide as a cell
const ANGLES = [Math.PI / 2, -Math.PI / 2, 0, Math.PI / 2, Math.PI]; // of DIRS
const LEAN = 0.13; // people at the sides are seen a little from the middle, like the blocks
const FLOOR = 0.36; // where their feet are
/** People look at you a little, even when they walk to the side, so their face shows. */
function headTurn(angle) {
  const d = Math.atan2(Math.sin(angle - Math.PI / 2), Math.cos(angle - Math.PI / 2));
  return Math.PI / 2 + d * (0.66 + 0.34 * Math.abs(d / Math.PI) ** 3);
}
/** p: x, y, dir, moving, armed, crowned, aim, safe. `lean` is where the shadow falls, `tilt` how far they are from the middle, and `px` how many pixels a cell takes, 0 for a picture that is painted once. */
function person(c, p, seat, { t, mine, gone = 0, size = 1, kick = 0, loaded = 1, lean = 0, tilt = 0, px = 0 }) {
  const color = COLORS[seat];
  const sharp = px * size;
  const stepping = p.moving ? Math.sin(t * 16) : 0;
  const way = Math.round(((p.aim ?? ANGLES[p.dir]) / (2 * Math.PI)) * WAYS + 2 * WAYS) % WAYS;
  const angle = (way / WAYS) * 2 * Math.PI; // where they look, and where the weapon points
  c.save();
  c.translate(p.x + 0.5, p.y + 0.5 + 0.41 * (1 - size)); // grows from the feet
  c.scale(size, size);
  c.globalAlpha = 1 - gone;
  shadow(c, lean * 0.5, 0.47, 0.42, 0.23); shadow(c, 0, 0.38, 0.34, 0.15, 0.8);
  if (mine) { // the ring fills up while the weapon reloads
    disc(c, 0, 0.36, 0.44, 0.2); line(c, loaded < 1 ? '#0b1d3a90' : '#ffffff', 0.06);
    if (loaded < 1) { c.beginPath(); c.ellipse(0, 0.36, 0.44, 0.2, 0, -Math.PI / 2, -Math.PI / 2 + loaded * 2 * Math.PI); line(c, '#6ae0ff', 0.07); }
  }
  if (p.safe && Math.floor(t * 12) % 2) c.globalAlpha *= 0.4;
  c.transform(1, 0, -tilt * LEAN, 1, 0, FLOOR);
  if (!p.rush) c.translate(0, -gone * 1.4);
  const bob = p.moving ? -Math.abs(stepping) * 0.05 : Math.sin(t * 2.4 + seat) * 0.008; // steps, or breath
  const [fx, fy] = [Math.cos(angle), Math.sin(angle)]; // ahead, on the floor
  /** Paints a part that is moved: `out` to their left, `far` ahead and `up`. */
  const moved = (out, far, up, name, ...more) => { const [x, y] = [fy * out + fx * far, (-fx * out + fy * far) * DEEP + up]; c.translate(x, y); part(c, name, way, sharp, ...more); c.translate(-x, -y); };
  const foot = (s) => moved(s * 0.105, s * stepping * 0.12, -Math.max(0, s * stepping) * 0.06, 'foot');
  const arm = (s) => moved(0, -s * stepping * 0.09, bob, 'arm', color, s);
  const gun = () => { if (p.armed) moved(0, -kick * 0.12, bob, 'gun', color); };
  const arms = p.armed ? [1] : [1, -1];
  const near = (s) => -fx * s > -0.05; // on the side that you see
  foot(fx < 0 ? -1 : 1); foot(fx < 0 ? 1 : -1);
  for (const s of arms) if (!near(s)) arm(s);
  if (fy < -0.3) gun();
  moved(0, 0, bob, 'body', color);
  for (const s of arms) if (near(s)) arm(s);
  if (fy >= -0.3 && fy < 0.35) gun();
  moved(0, 0, bob * 1.35, 'head', color, (t * 0.9 + seat * 0.37) % 4 > 3.88, !!p.crowned); // they blink
  if (fy >= 0.35) gun();
  c.restore();
}

/** The hearts above someone who has lost some. */
function hearts(c, p) {
  c.save();
  c.translate(p.x + 0.5 - ((p.most + 1) / 2) * 0.25, Math.max(-0.5, p.y - 0.42));
  for (let i = 0; i < p.most; i += 1) {
    c.translate(0.25, 0);
    line(c, `${SHADE}b0`, 0.06, HEART); raise(c, HEART, i < p.hearts ? '#ff5a6e' : '#54607c', 0.024);
  }
  c.restore();
}
const HEART = heartAt(0, 0);

function label(c, p, text, mine, size) {
  c.save();
  c.font = `700 0.32px ${FONT}`;
  const half = c.measureText(text).width / 2;
  c.translate(Math.max(half, Math.min(size - half, p.x + 0.5)), Math.max(-0.3, p.y - (p.hearts < p.most ? 0.72 : 0.5))); // never outside the frame
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = 0.1;
  c.strokeStyle = '#0b1d3a';
  c.strokeText(text, 0, 0);
  c.fillStyle = mine ? '#ffe46b' : '#ffffff';
  c.fillText(text, 0, 0);
  c.restore();
}

/** Points out your own player at the start. */
function pointer(c, p, color, t, size) {
  c.save();
  c.translate(p.x + 0.5, p.y - 0.95 + Math.sin(t * 7) * 0.12);
  if (p.y < 2) { c.translate(0, 2.2); c.scale(1, -1); } // no room above: point up from below
  c.beginPath(); c.moveTo(0, 0.1); c.lineTo(-0.38, -0.36); c.lineTo(0.38, -0.36); c.closePath();
  line(c, '#0b1d3a', 0.22); fill(c, color);
  if (p.y < 2) c.scale(1, -1);
  const inwards = Math.max(0, 0.3 - p.x) - Math.max(0, p.x - (size - 1.3)); // not cut off at the edge
  words(c, 'YOU', inwards, p.y < 2 ? 1.05 : -0.55, 0.62, '#ffffff');
  c.restore();
}

function words(c, text, x, y, size, color) {
  c.font = `800 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.3;
  c.strokeStyle = '#0b1d3a';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}

/** Small things that fly about: { x, y, vx, vy, size, color } or { x, y, text }, with `age` and `life` in seconds. */
function effect(c, e) {
  const k = e.age / e.life;
  if (e.text) {
    c.globalAlpha = Math.min(1, (1 - k) * 3);
    words(c, e.text, e.x, e.y - k * 0.9, 0.4, e.color);
  } else {
    c.globalAlpha = 1 - k * k;
    c.fillStyle = e.color;
    const size = e.size * (1 - k * 0.5);
    c.fillRect(e.x + e.vx * e.age - size / 2, e.y + e.vy * e.age + 5 * e.age * e.age - size / 2, size, size);
  }
  c.globalAlpha = 1;
}
export const debris = THEME.block;

/** Four corners around someone in range: yellow around the one you aim at, grey around the others. `strong` is less while the weapon still loads. */
export function lockOn(c, { x, y }, picked, t, strong = 1) {
  const half = picked ? 0.62 + Math.sin(t * 7) * 0.03 : 0.56;
  const arm = picked ? 0.26 : 0.17;
  c.globalAlpha = picked ? strong : 0.8;
  c.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [cx, cy] = [x + 0.5 + sx * half, y + 0.42 + sy * half];
    c.moveTo(cx - sx * arm, cy); c.lineTo(cx, cy); c.lineTo(cx, cy - sy * arm);
  }
  line(c, '#0a1427', picked ? 0.19 : 0.14);
  line(c, picked ? '#ffd23f' : '#c9d3e6', picked ? 0.11 : 0.07);
  c.globalAlpha = 1;
}

/** One player for lists and results, on a canvas of its own. */
export function drawAvatar(canvas, seat, hat = '') {
  centred(canvas, `${seat}${hat}`, 0.9, (c) => person(c, { x: -0.5, y: -0.5, dir: 3, moving: false, crowned: hat === 'crown' }, seat, { t: 0, mine: false }));
}

/**
 * Paints the whole board with its top left corner at 0,0. `px` is how many real pixels one cell takes.
 * scene: wide, tall, grid, t, shots, blasts, players, names, seat, gone, rings, warn, effects,
 * your own `aim`, `loaded` from 0 to 1, `kicks` of the weapons that just went off,
 * whether to `point` out your own player, `calm` for less movement, whether to `prepare` pictures for later, and only while the board moves along with you
 * the `middle` of what is on screen and `half` of its width, in cells, because blocks are seen from there
 */
export function drawBoard(c, scene, px) {
  const { wide, tall, grid, t, shots, blasts, players, names, seat, gone, rings, warn, effects, aim, loaded, kicks, point, calm, prepare, middle = wide / 2, half = wide / 2 } = scene;
  spare = 2; // frames have to be in time
  const art = looks(`${wide}:${tall}:${px}`, () => look(wide, tall, px));
  const { image, x: left, y: top, w, h } = art.ground;
  c.drawImage(image, left, top, w, h);

  for (let i = 0; i < grid.length; i += 1) {
    const x = i % wide;
    const y = Math.floor(i / wide);
    if (grid[i] === '~') sea(c, x, y, y > 0 && grid[i - wide] !== '~', t);
    else if (warn && ringOf(x, y, scene) === rings) { c.fillStyle = `rgba(38, 128, 226, ${0.38 + Math.sin(t * 9) * 0.2})`; c.fillRect(x, y, 1.02, 1.02); }
  }
  shades(c, art, scene);
  for (const layer of WATER) for (const b of blasts) water(c, b.i % wide, Math.floor(b.i / wide), b.sides, b.left, t, layer);

  for (const s of shots) wetSoon(c, scene, s, COLORS[s.owner], 0.12 + 0.3 * Math.max(0, partOf(s)));
  for (const s of shots) shotShadow(c, scene, s);

  const rows = Array.from({ length: tall }, () => []);
  players.forEach((p, i) => {
    if (!p || !(p.alive || gone[i] < 1)) return;
    const list = rows[Math.max(0, Math.min(tall - 1, Math.round(p.y)))];
    const seen = { t, px, size: GROWN, lean: leanOf(scene, p.x), tilt: Math.max(-1, Math.min(1, (p.x + 0.5 - middle) / half)) };
    if (p.alive && p.rush && !calm) { // a dash leaves pictures behind
      const [dx, dy] = [Math.floor(p.way / 5), p.way % 5].map((d) => DIRS[d]).reduce((a, b) => [a[0] + b[0], a[1] + b[1]]);
      for (const n of [2, 1]) list.push(() => person(c, { ...p, x: p.x - dx * n * 0.5, y: p.y - dy * n * 0.5, safe: 0, armed: true }, i, { ...seen, gone: 0.45 + n * 0.2 }));
    }
    list.push(() => person(c, { ...p, armed: true }, i, { ...seen, mine: i === seat, gone: p.alive ? 0 : gone[i], kick: kicks[i] ?? 0, loaded }));
  });
  for (let y = 0; y < tall; y += 1) {
    row(c, art, y, scene);
    for (let x = 0; x < wide; x += 1) {
      if (grid[y * wide + x] !== 'h') continue;
      const s = art.sprite('h', 0);
      c.drawImage(s, x - art.rim, y - art.up - (calm ? 0 : Math.abs(Math.sin(t * 4 + x)) * 0.09), s.width / px, s.height / px);
    }
    rows[y].forEach((draw) => draw());
  }
  if (aim && players[seat]?.alive) aiming(c, scene, players[seat], aim, COLORS[seat], calm ? 0 : t);
  for (const s of shots) mark(c, s, COLORS[s.owner]);
  for (const s of shots) shot(c, s, t);
  for (const e of effects) effect(c, e);
  players.forEach((p) => { if (p?.alive && p.hearts < p.most) hearts(c, p); });
  players.forEach((p, i) => { if (p?.alive && names[i]) label(c, p, names[i], false, wide); });
  if (point && players[seat]?.alive) pointer(c, players[seat], COLORS[seat], t, wide);
  if (prepare) paintAhead(art, px * GROWN);
}
