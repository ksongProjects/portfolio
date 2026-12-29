// Paints the demo of Puddle Kings. Everything is drawn with code; one unit is one cell.
import { BLAST, COLORS, DIRS, HEARTS, isBox, ringOf, splashOf } from './demo-rules.js';

const FONT = '"Sometype Mono", system-ui, sans-serif';

const THEME = { floor: ['#f3dfb4', '#ecd3a0'], block: ['#f59a4c', '#d9722f', '#ffc27d'], wall: ['#7f8fb8', '#5b6a94', '#a9b6da'] };
const INK = '#23304d';

function disc(c, x, y, rx, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
}
function fill(c, color) { c.fillStyle = color; c.fill(); }
function line(c, color, width) { c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function card(c, x, y, w, h, r, color) { c.beginPath(); c.roundRect(x, y, w, h, r); fill(c, color); }

// ---------- icons, drawn around 0,0 and about one unit wide ----------

function ball(c, r, tint = '#3fb4ff') {
  const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#f2fcff');
  g.addColorStop(0.45, '#9fdcff');
  g.addColorStop(1, tint);
  disc(c, 0, 0, r); fill(c, g); line(c, '#1c6fc0', r * 0.09);
  disc(c, -r * 0.36, -r * 0.42, r * 0.22, r * 0.14); fill(c, '#ffffffe0');
}

/** The pistol points to the right, with the grip at 0,0. */
function pistol(c) {
  card(c, -0.09, 0, 0.16, 0.26, 0.05, '#ffb52e'); line(c, INK, 0.035);
  card(c, -0.16, -0.15, 0.5, 0.19, 0.07, '#ff7a45'); line(c, INK, 0.035);
  card(c, 0.32, -0.12, 0.1, 0.12, 0.03, '#ffffff'); line(c, INK, 0.03);
  c.save(); c.translate(-0.02, -0.21); c.scale(0.42, 0.42); ball(c, 0.32); c.restore();
}
const ICONS = {
  dash: (c) => {
    c.beginPath(); for (const [y, x] of [[-0.2, -0.38], [-0.02, -0.46], [0.16, -0.38]]) { c.moveTo(x, y); c.lineTo(-0.16, y); } line(c, '#ffffff', 0.07);
    c.save(); c.translate(0.1, 0.04); c.scale(1.1, 1.1); c.beginPath(); c.moveTo(-0.16, -0.36); c.lineTo(0.06, -0.36); c.lineTo(0.06, -0.1); c.quadraticCurveTo(0.34, -0.08, 0.32, 0.14); c.lineTo(-0.16, 0.14); c.closePath(); line(c, INK, 0.1); fill(c, '#ffd23f'); c.beginPath(); c.moveTo(-0.17, 0.2); c.lineTo(0.33, 0.2); line(c, INK, 0.12); line(c, '#ffffff', 0.06); c.restore();
  },
  pistol: (c) => { c.rotate(-0.32); c.scale(1.18, 1.18); c.translate(-0.06, 0); pistol(c); },
  turret: (c) => { c.scale(0.86, 0.86); c.translate(-0.5, -0.3); turret(c, '#ffb52e', 2, 0); },
  wall: (c) => { c.scale(0.8, 0.8); c.translate(-0.5, -0.42); brickWall(c, '#ffb52e', 2); },
  roof: (c) => { c.scale(0.84, 0.84); c.translate(-0.5, 0.14); canopy(c, '#ffb52e'); },
  brick: (c) => { c.save(); c.scale(1.7, 1.7); c.translate(-0.5, -0.58); bricks(c); c.restore(); },
};

/** Fills a small canvas with one icon. */
export function drawIcon(canvas, icon) {
  const c = canvas.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (!icon) return;
  c.setTransform(canvas.width, 0, 0, canvas.height, canvas.width / 2, canvas.height / 2);
  ICONS[icon](c);
}

function heartShape(c, x, y) { c.beginPath(); c.moveTo(x, y + 0.1); c.bezierCurveTo(x - 0.2, y - 0.04, x - 0.1, y - 0.17, x, y - 0.06); c.bezierCurveTo(x + 0.1, y - 0.17, x + 0.2, y - 0.04, x, y + 0.1); c.closePath(); }
// ---------- what players build ----------

/** A few loose bricks to pick up. */
function bricks(c) {
  disc(c, 0.5, 0.76, 0.27, 0.09); fill(c, '#12305a40');
  for (const [x, y] of [[0.24, 0.56], [0.52, 0.58], [0.38, 0.4]]) {
    card(c, x, y, 0.27, 0.19, 0.04, '#b34b2c'); line(c, INK, 0.03);
    card(c, x + 0.02, y + 0.02, 0.23, 0.08, 0.03, '#f08a5c');
  }
}
/** Lower than a box, with a rail in the colour of its team. */
function brickWall(c, color, hits) {
  card(c, 0.03, -0.02, 0.94, 0.98, 0.08, '#8f3d25'); line(c, INK, 0.035);
  c.beginPath(); for (const y of [0.55, 0.75]) { c.moveTo(0.05, y); c.lineTo(0.95, y); }
  for (const [x, y] of [[0.35, 0.36], [0.7, 0.36], [0.2, 0.56], [0.52, 0.56], [0.82, 0.56], [0.35, 0.76], [0.7, 0.76]]) { c.moveTo(x, y); c.lineTo(x, y + 0.18); }
  line(c, '#e58a63', 0.035);
  card(c, 0.03, -0.02, 0.94, 0.38, 0.08, '#d9704a'); line(c, INK, 0.035);
  card(c, 0.13, 0.07, 0.74, 0.2, 0.06, color); line(c, INK, 0.03);
  if (hits < 2) cracks(c, 0.1, 2);
}
/** A water gun on a brick stand. */
function turret(c, color, hits, angle) {
  c.save(); c.translate(0, 0.28); c.scale(1, 0.72); brickWall(c, color, hits); c.restore();
  c.save(); c.translate(0.5, 0.1); c.rotate(angle); if (Math.cos(angle) < -0.01) c.scale(1, -1);
  card(c, 0.1, -0.08, 0.42, 0.16, 0.05, '#f4f8ff'); line(c, INK, 0.035);
  c.restore();
  disc(c, 0.5, 0.1, 0.25, 0.23); fill(c, color); line(c, INK, 0.045);
  disc(c, 0.44, 0.02, 0.08, 0.05); fill(c, '#ffffffb0');
}
/** A little roof on posts. */
function canopy(c, color) {
  c.beginPath(); for (const x of [0.12, 0.88]) { c.moveTo(x, -0.2); c.lineTo(x, 0.72); } line(c, INK, 0.12); line(c, '#c98649', 0.06);
  c.beginPath(); c.moveTo(0.16, -0.66); c.lineTo(0.84, -0.66); c.lineTo(1.02, -0.12); c.lineTo(-0.02, -0.12); c.closePath(); fill(c, color); line(c, INK, 0.05);
  c.beginPath(); for (const [a, b] of [[0.33, 0.24], [0.5, 0.5], [0.67, 0.76]]) { c.moveTo(a, -0.63); c.lineTo(b, -0.16); } line(c, '#ffffff99', 0.06);
  card(c, -0.03, -0.15, 1.06, 0.13, 0.04, '#e5aa6d'); line(c, INK, 0.035);
}
function cracks(c, y, count) {
  c.beginPath();
  if (count > 0) { c.moveTo(0.3, y - 0.08); c.lineTo(0.42, y + 0.1); c.lineTo(0.34, y + 0.24); c.lineTo(0.48, y + 0.46); }
  if (count > 1) { c.moveTo(0.78, y - 0.04); c.lineTo(0.64, y + 0.14); c.lineTo(0.74, y + 0.3); c.lineTo(0.62, y + 0.56); }
  line(c, INK, 0.05);
}

// ---------- board ----------

function box(c, [front, dark, top]) {
  card(c, 0.03, -0.22, 0.94, 1.19, 0.14, dark);
  card(c, 0.03, -0.22, 0.94, 1.06, 0.14, front);
  card(c, 0.03, -0.22, 0.94, 0.72, 0.14, top);
}

function brickBox(c, colors) {
  box(c, colors);
  c.beginPath(); c.moveTo(0.1, 0.02); c.lineTo(0.9, 0.02); c.moveTo(0.1, 0.25); c.lineTo(0.9, 0.25);
  c.moveTo(0.5, -0.16); c.lineTo(0.5, 0.02); c.moveTo(0.3, 0.02); c.lineTo(0.3, 0.25); c.moveTo(0.7, 0.02); c.lineTo(0.7, 0.25); c.moveTo(0.5, 0.25); c.lineTo(0.5, 0.45);
  line(c, colors[0], 0.05);
}
function pillar(c, colors) {
  box(c, colors);
  c.beginPath(); c.roundRect(0.2, -0.06, 0.6, 0.4, 0.08); fill(c, colors[0]);
  for (const [x, y] of [[0.13, -0.11], [0.87, -0.11], [0.13, 0.4], [0.87, 0.4]]) { disc(c, x, y, 0.035); fill(c, colors[1]); }
}

/** Blocks look the same everywhere, so each one is painted once and then copied. */
function sprites(px) {
  const paint = (draw) => {
    const s = document.createElement('canvas');
    s.width = Math.ceil(px);
    s.height = Math.ceil(px * 1.75);
    const c = s.getContext('2d');
    c.setTransform(px, 0, 0, px, 0, px * 0.75);
    draw(c);
    return s;
  };
  /** Iron bands show which boxes take three hits. */
  const tough = (broken) => (c) => {
    brickBox(c, THEME.block);
    c.beginPath(); c.roundRect(0.06, -0.19, 0.88, 0.66, 0.12); line(c, INK, 0.13); line(c, '#b9c6dd', 0.07);
    for (const [x, y] of [[0.1, -0.15], [0.9, -0.15], [0.1, 0.43], [0.9, 0.43]]) { disc(c, x, y, 0.07); fill(c, '#eef3fb'); line(c, INK, 0.03); }
    cracks(c, 0, broken);
  };
  return {
    x: paint((c) => brickBox(c, THEME.block)),
    3: paint(tough(0)),
    2: paint(tough(1)),
    1: paint(tough(2)),
    b: paint(bricks),
    '#': paint((c) => pillar(c, THEME.wall)),
  };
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

function shotShadow(c, s) {
  const k = partOf(s);
  if (k < 0) return;
  const { x, ground, y } = along(s, k);
  const r = Math.max(0.14, 0.3 - (ground - y) * 0.03);
  disc(c, x, ground + 0.2, r, r * 0.45); fill(c, '#12305a59');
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

const isTall = (c) => c === '#' || isBox(c);
/** Marks the cells that are about to get wet, on the floor or on top of a block. */
function wetSoon(c, scene, place, color, strong) {
  c.fillStyle = color;
  for (const { x, y } of splashOf(scene, place)) {
    const i = y * scene.wide + x;
    const lift = isBox(scene.grid[i]) ? 0.22 : scene.walls.has(i) ? 0.1 : 0;
    c.globalAlpha = strong * (x === place.x && y === place.y ? 1.3 : 1);
    c.beginPath(); c.roundRect(x + 0.07, y + 0.07 - lift, 0.86, 0.86, 0.18); c.fill();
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

/** p: x, y, dir, moving, armed, aim, safe */
const GROWN = 1.22; // on the board: a player is about as wide as a cell
const ANGLES = [Math.PI / 2, -Math.PI / 2, 0, Math.PI / 2, Math.PI]; // of DIRS
const facing = (a) => [2, 3, 4, 1][Math.round(((a + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2)) % 4];
function person(c, p, seat, { t, mine, gone = 0, size = 1, kick = 0, loaded = 1 }) {
  const color = COLORS[seat];
  const stepping = p.moving ? Math.sin(t * 16) : 0;
  const pointing = p.aim !== null && p.aim !== undefined;
  const angle = pointing ? p.aim : ANGLES[p.dir];
  c.save();
  c.translate(p.x + 0.5, p.y + 0.5 + 0.41 * (1 - size)); // grows from the feet
  c.scale(size, size);
  c.globalAlpha = 1 - gone;
  disc(c, 0, 0.36, 0.33, 0.12); fill(c, '#12305a50');
  if (mine) { // the ring fills up while the weapon reloads
    disc(c, 0, 0.36, 0.44, 0.18); line(c, loaded < 1 ? '#0b1d3a90' : '#ffffff', 0.06);
    if (loaded < 1) { c.beginPath(); c.ellipse(0, 0.36, 0.44, 0.18, 0, -Math.PI / 2, -Math.PI / 2 + loaded * 2 * Math.PI); line(c, '#6ae0ff', 0.07); }
  }
  if (p.safe && Math.floor(t * 12) % 2) c.globalAlpha *= 0.4;
  if (!p.rush) c.translate(0, -gone * 1.4);
  const [dx, dy] = DIRS[pointing ? facing(p.aim) : p.dir];
  const bob = -Math.abs(stepping) * 0.04;
  const arm = () => {
    if (!p.armed) return;
    c.save();
    c.translate(Math.cos(angle) * (0.24 - kick * 0.16), 0.12 + bob + Math.sin(angle) * (0.12 - kick * 0.1));
    c.rotate(angle);
    if (Math.cos(angle) < -0.01) c.scale(1, -1);
    c.rotate(-kick * 0.35);
    c.scale(0.86, 0.86);
    pistol(c);
    disc(c, 0, 0.06, 0.08); fill(c, '#ffffff'); line(c, INK, 0.035);
    c.restore();
  };
  for (const s of [-1, 1]) { disc(c, s * 0.12, 0.33 - Math.max(0, s * stepping) * 0.09, 0.11, 0.08); fill(c, INK); }
  if (dy < 0) arm();
  // body
  c.beginPath(); c.roundRect(-0.2, 0.0 + bob, 0.4, 0.3, 0.13); fill(c, color); line(c, INK, 0.04);
  for (const s of p.armed ? [dx > 0 ? -1 : 1] : [-1, 1]) { disc(c, s * 0.23, 0.13 + bob + s * stepping * 0.05, 0.07); fill(c, '#ffffff'); line(c, INK, 0.035); }
  // hood and face
  disc(c, 0, -0.22 + bob, 0.36, 0.33); fill(c, color); line(c, INK, 0.045);
  disc(c, 0, -0.55 + bob, 0.075); fill(c, '#ffffff'); line(c, INK, 0.035);
  if (dy >= 0) {
    disc(c, dx * 0.1, -0.17 + bob, 0.25, 0.21); fill(c, '#ffe6cc');
    for (const s of [-1, 1]) {
      disc(c, dx * 0.16 + s * 0.1, -0.18 + bob, 0.035, 0.06); fill(c, INK);
      disc(c, dx * 0.16 + s * 0.17, -0.09 + bob, 0.04, 0.025); fill(c, '#ff9c9c');
    }
  } else {
    c.beginPath(); c.arc(0, -0.2 + bob, 0.2, 0.25 * Math.PI, 0.75 * Math.PI); line(c, '#ffffff70', 0.04);
  }
  if (dy >= 0) { c.globalAlpha = 1 - gone; arm(); }
  c.restore();
}

/** The hearts above someone who has lost some. */
function hearts(c, p) {
  const w = 0.25;
  for (let i = 0; i < HEARTS; i += 1) {
    const x = p.x + 0.5 + (i - (HEARTS - 1) / 2) * w;
    const y = Math.max(-0.5, p.y - 0.42);
    heartShape(c, x, y);
    line(c, '#0b1d3a', 0.08); fill(c, i < p.hearts ? '#ff5a6e' : '#54607c');
  }
}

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
  line(c, INK, picked ? 0.19 : 0.14);
  line(c, picked ? '#ffd23f' : '#c9d3e6', picked ? 0.11 : 0.07);
  c.globalAlpha = 1;
}

/** One player for lists and results, on a canvas of its own. */
export function drawAvatar(canvas, seat) {
  const c = canvas.getContext('2d');
  const k = canvas.width / 1.12;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 2, 2);
  person(c, { x: 0.06, y: 0.14, dir: 3, moving: false }, seat, { t: 0, mine: false });
}

let cached = { key: '' };
function look(wide, tall, px) {
  const key = `${wide}:${tall}:${px}`;
  if (cached.key !== key) {
    const floor = document.createElement('canvas');
    Object.assign(floor, { width: Math.ceil(px * wide), height: Math.ceil(px * tall) });
    const c = floor.getContext('2d');
    c.scale(px, px);
    for (let y = 0; y < tall; y += 1) for (let x = 0; x < wide; x += 1) { c.fillStyle = THEME.floor[(x + y) % 2]; c.fillRect(x, y, 1.02, 1.02); }
    cached = { key, floor, sprites: sprites(px) };
  }
  return cached;
}

/** The board lies in a pit. Seen from the front, its back wall shows, and the first row stands before it. In cells. */
export const PIT = { top: 0.8, side: 0.16, bottom: 0.22 };
function pit(c, wide, tall) {
  const [, dark] = THEME.wall;
  c.fillStyle = dark; c.fillRect(-2, -2, wide + 4, tall + 4);
  c.fillStyle = '#050b1699'; c.fillRect(-2, -2, wide + 4, tall + 4);
  c.fillStyle = dark; c.fillRect(0, -PIT.top, wide, PIT.top);
  c.beginPath(); for (let x = 1; x < wide; x += 1) { c.moveTo(x, -PIT.top); c.lineTo(x, 0); } line(c, '#050b1640', 0.05);
  const shade = c.createLinearGradient(0, -PIT.top, 0, 0);
  shade.addColorStop(0, '#050b16d0');
  shade.addColorStop(1, '#050b1630');
  c.fillStyle = shade; c.fillRect(0, -PIT.top, wide, PIT.top);
}
function pitShade(c, wide, tall) {
  for (const [w, h] of [[0, 0.5], [0.3, 0]]) {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0a162e70');
    g.addColorStop(1, '#0a162e00');
    c.fillStyle = g; c.fillRect(0, 0, w || wide, h || tall);
  }
}

/**
 * Paints the whole board with its top left corner at 0,0. `px` is how many real pixels one cell takes.
 * scene: wide, tall, grid, walls, roofs, t, shots, blasts, players, names, seat, gone, rings, warn, effects,
 * the place `plan` where you would build, your own `aim`, `loaded` from 0 to 1, `kicks` of the weapons that just went off,
 * whether to `point` out your own player, and `calm` for less movement
 */
export function drawBoard(c, scene, px) {
  const { wide, tall, grid, t, shots, blasts, players, names, seat, gone, rings, warn, effects, aim, loaded, kicks, point, calm, walls, roofs, plan } = scene;
  const art = look(wide, tall, px);
  pit(c, wide, tall);
  c.drawImage(art.floor, 0, 0, wide, tall);
  pitShade(c, wide, tall);

  for (let i = 0; i < grid.length; i += 1) {
    const x = i % wide;
    const y = Math.floor(i / wide);
    if (grid[i] === '~') {
      c.fillStyle = (x + y) % 2 ? '#2b86d9' : '#2f8fe4';
      c.fillRect(x, y, 1.02, 1.02);
      c.beginPath(); c.moveTo(x + 0.2, y + 0.5 + Math.sin(t * 2 + x) * 0.1); c.quadraticCurveTo(x + 0.5, y + 0.3 + Math.sin(t * 2 + x) * 0.1, x + 0.8, y + 0.5 + Math.sin(t * 2 + x + 1) * 0.1); line(c, '#8fd0ff', 0.06);
    } else {
      // Walls cast a little shade, which makes the free paths easy to read.
      if (y > 0 && isTall(grid[i - wide]) && !isTall(grid[i])) { c.fillStyle = '#2b3a5a26'; c.fillRect(x, y, 1, 0.16); }
      if (warn && ringOf(x, y, scene) === rings) { c.fillStyle = `rgba(38, 128, 226, ${0.38 + Math.sin(t * 9) * 0.2})`; c.fillRect(x, y, 1.02, 1.02); }
    }
  }
  for (const layer of WATER) for (const b of blasts) water(c, b.i % wide, Math.floor(b.i / wide), b.sides, b.left, t, layer);

  for (const s of shots) wetSoon(c, scene, s, COLORS[s.owner], 0.12 + 0.3 * Math.max(0, partOf(s)));
  for (const s of shots) shotShadow(c, s);

  const rows = Array.from({ length: tall }, () => []);
  players.forEach((p, i) => {
    if (p?.alive && p.rush && !calm) { // a dash leaves pictures behind
      const [dx, dy] = [Math.floor(p.way / 5), p.way % 5].map((d) => DIRS[d]).reduce((a, b) => [a[0] + b[0], a[1] + b[1]]);
      for (const n of [2, 1]) rows[Math.max(0, Math.min(tall - 1, Math.round(p.y)))].push(() => person(c, { ...p, x: p.x - dx * n * 0.5, y: p.y - dy * n * 0.5, safe: 0, armed: true }, i, { t, gone: 0.45 + n * 0.2, size: GROWN }));
    }
    if (p && (p.alive || gone[i] < 1)) rows[Math.max(0, Math.min(tall - 1, Math.round(p.y)))].push(() => person(c, { ...p, armed: true }, i, { t, mine: i === seat, gone: p.alive ? 0 : gone[i], size: GROWN, kick: kicks[i] ?? 0, loaded }));
  });
  for (const [i, { owner, hits, turret: gun }] of walls) {
    const [x, y] = [i % wide, Math.floor(i / wide)];
    rows[y].unshift(() => {
      c.save(); c.translate(x, y);
      if (gun) {
        const last = shots.find((s) => s.turret && s.fx === x && s.fy === y);
        const foe = last ?? players.filter((p, n) => p?.alive && n !== owner).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
        turret(c, COLORS[owner], hits, foe ? Math.atan2(foe.y - y, foe.x - x) : 0);
      } else brickWall(c, COLORS[owner], hits);
      c.restore();
    });
  }
  for (let y = 0; y < tall; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      const block = art.sprites[grid[y * wide + x]];
      if (block) c.drawImage(block, x, y - 0.75, 1, 1.75);
    }
    rows[y].forEach((draw) => draw());
  }
  for (const [i, { owner }] of roofs) { // above everyone, but whoever is under it still shows
    const [x, y] = [i % wide, Math.floor(i / wide)];
    c.save();
    c.globalAlpha = players.some((p) => p?.alive && Math.hypot(p.x - x, p.y - y) < 0.8) ? 0.55 : 1;
    c.translate(x, y);
    canopy(c, COLORS[owner]);
    c.restore();
  }
  if (plan && !aim) {
    c.setLineDash([0.16, 0.12]);
    c.beginPath(); c.roundRect(plan.x + 0.08, plan.y + 0.08, 0.84, 0.84, 0.14); fill(c, '#ffffff26'); line(c, '#ffffffc0', 0.06);
    c.setLineDash([]);
  }
  if (aim && players[seat]?.alive) aiming(c, scene, players[seat], aim, COLORS[seat], calm ? 0 : t);
  for (const s of shots) mark(c, s, COLORS[s.owner]);
  for (const s of shots) shot(c, s, t);
  for (const e of effects) effect(c, e);
  players.forEach((p) => { if (p?.alive && p.hearts < p.most) hearts(c, p); });
  players.forEach((p, i) => { if (p?.alive && names[i]) label(c, p, names[i], false, wide); });
  if (point && players[seat]?.alive) pointer(c, players[seat], COLORS[seat], t, wide);
}
