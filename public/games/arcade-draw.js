// Paints Insane Arcade. Everything is drawn with code; one unit is one cell.
import { BLAST, DIRS, FLY, FUSE, ITEMS, beltAt, canSee, colorOf, groundOf, mates, ringOf } from './shared/arcade.js';

const FONT = '"Sometype Mono", system-ui, sans-serif';

const THEMES = {
  town: { floor: ['#f3dfb4', '#ecd3a0'], block: ['#f59a4c', '#d9722f', '#ffc27d'], wall: ['#7f8fb8', '#5b6a94', '#a9b6da'], kind: 'brick' },
  forest: { floor: ['#a5d873', '#98cf66'], block: ['#d9a45f', '#b07a3c', '#eec48a'], wall: ['#2f8f4e', '#226b3a', '#57b873'], kind: 'log' },
  harbor: { floor: ['#e0c391', '#d6b780'], block: ['#c98649', '#9c602d', '#e5aa6d'], wall: ['#5f7d8c', '#435c69', '#8aa8b6'], kind: 'crate' },
  ice: { floor: ['#d5effb', '#c4e6f7'], block: ['#c9dcee', '#9dbbd6', '#ffffff'], wall: ['#6db7ea', '#4590c8', '#a9dcfa'], kind: 'snow' },
  candy: { floor: ['#ffe3ee', '#ffd3e4'], block: ['#ff7fae', '#d94f86', '#ffb3cf'], wall: ['#8b5a3c', '#643d27', '#b98058'], kind: 'sweet' },
  corn: { floor: ['#d9b36c', '#cfa75f'], block: ['#f2d04c', '#c79c22', '#ffe88c'], wall: ['#c4473a', '#8f2e25', '#e0705f'], kind: 'hay' },
  factory: { floor: ['#b9c2cf', '#adb7c6'], block: ['#3fae9a', '#287e6f', '#7ad6c4'], wall: ['#56607a', '#3b435a', '#7f8aa6'], kind: 'barrel' },
  moon: { floor: ['#7f86ad', '#767da3'], block: ['#b9a7e8', '#8571c0', '#dccfff'], wall: ['#dfe6f2', '#97a3bd', '#ffffff'], kind: 'rock' },
};
const INK = '#23304d';

function disc(c, x, y, rx, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
}
function fill(c, color) { c.fillStyle = color; c.fill(); }
function line(c, color, width) { c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function card(c, x, y, w, h, r, color) { c.beginPath(); c.roundRect(x, y, w, h, r); fill(c, color); }

// ---------- icons, drawn around 0,0 and about one unit wide ----------

function turtle(c, fast) {
  const [shell, dark, skin] = fast ? ['#ff6b5e', '#c73a33', '#ffd9a0'] : ['#4fbf67', '#2f8a46', '#d6ec9a'];
  for (const [x, y] of [[-0.26, 0.24], [0.2, 0.24]]) { disc(c, x, y, 0.1, 0.08); fill(c, skin); line(c, INK, 0.03); }
  disc(c, 0.37, 0.0, 0.14, 0.13); fill(c, skin); line(c, INK, 0.035);
  c.beginPath(); c.arc(-0.04, 0.17, 0.33, Math.PI, 0); c.closePath(); fill(c, shell); line(c, INK, 0.035);
  c.beginPath(); c.moveTo(-0.17, 0.17); c.lineTo(-0.13, -0.05); c.lineTo(0.05, -0.05); c.lineTo(0.09, 0.17); line(c, dark, 0.04);
  disc(c, 0.41, -0.03, 0.025, 0.035); fill(c, INK);
  if (fast) { c.beginPath(); for (const y of [-0.12, 0.03]) { c.moveTo(-0.48, y); c.lineTo(-0.38, y); } line(c, '#ffffff', 0.05); }
}

function ball(c, r, tint = '#3fb4ff') {
  const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#f2fcff');
  g.addColorStop(0.45, '#9fdcff');
  g.addColorStop(1, tint);
  disc(c, 0, 0, r); fill(c, g); line(c, '#1c6fc0', r * 0.09);
  disc(c, -r * 0.36, -r * 0.42, r * 0.22, r * 0.14); fill(c, '#ffffffe0');
}

const ICONS = {
  b: (c) => { ball(c, 0.3); c.beginPath(); c.moveTo(0.26, 0.12); c.lineTo(0.26, 0.4); c.moveTo(0.12, 0.26); c.lineTo(0.4, 0.26); line(c, '#fff', 0.17); line(c, '#1f9d4d', 0.09); },
  r: (c) => {
    disc(c, -0.03, 0.07, 0.27); fill(c, '#2c3550'); line(c, INK, 0.03);
    disc(c, -0.13, -0.03, 0.07, 0.05); fill(c, '#ffffffb0');
    c.beginPath(); c.moveTo(0.13, -0.16); c.quadraticCurveTo(0.2, -0.34, 0.31, -0.27); line(c, '#8a6236', 0.06);
    disc(c, 0.33, -0.27, 0.1); fill(c, '#ff9a2e'); disc(c, 0.33, -0.27, 0.05); fill(c, '#fff2a8');
  },
  s: (c) => {
    c.beginPath(); c.moveTo(-0.24, -0.34); c.lineTo(0.04, -0.34); c.lineTo(0.06, -0.08); c.quadraticCurveTo(0.34, -0.04, 0.34, 0.16); c.lineTo(-0.24, 0.16); c.closePath();
    fill(c, '#ff5f8f'); line(c, INK, 0.035);
    c.beginPath(); c.moveTo(-0.22, -0.22); c.lineTo(0.03, -0.22); line(c, '#fff', 0.07);
    for (const x of [-0.15, 0.22]) { disc(c, x, 0.27, 0.1); fill(c, '#ffd23f'); line(c, INK, 0.035); }
  },
  g: (c) => {
    c.beginPath(); c.roundRect(-0.26, -0.3, 0.44, 0.42, 0.16); fill(c, '#ffb52e'); line(c, INK, 0.035);
    disc(c, 0.22, -0.02, 0.11, 0.13); fill(c, '#ffb52e'); line(c, INK, 0.035);
    card(c, -0.22, 0.14, 0.36, 0.18, 0.05, '#ffffff'); line(c, INK, 0.035);
    c.beginPath(); for (const x of [-0.11, 0.03]) { c.moveTo(x, -0.26); c.lineTo(x, -0.12); } line(c, '#c97f0c', 0.035);
  },
  t: (c) => turtle(c, false),
  T: (c) => turtle(c, true),
  shield: (c) => {
    c.beginPath(); c.moveTo(0, -0.38); c.quadraticCurveTo(0.18, -0.26, 0.33, -0.26); c.quadraticCurveTo(0.33, 0.2, 0, 0.38); c.quadraticCurveTo(-0.33, 0.2, -0.33, -0.26); c.quadraticCurveTo(-0.18, -0.26, 0, -0.38);
    fill(c, '#ffd23f'); line(c, INK, 0.04);
    c.beginPath(); c.moveTo(-0.13, 0.0); c.lineTo(-0.03, 0.12); c.lineTo(0.15, -0.12); line(c, '#fff', 0.09);
  },
  dart: (c) => {
    c.beginPath(); c.moveTo(-0.24, 0.24); c.lineTo(0.18, -0.18); line(c, INK, 0.11); line(c, '#ff5a5f', 0.06);
    c.beginPath(); c.moveTo(0.36, -0.36); c.lineTo(0.22, -0.08); c.lineTo(0.08, -0.22); c.closePath(); fill(c, '#dfe8f5'); line(c, INK, 0.035);
    c.beginPath(); c.moveTo(-0.16, 0.16); c.lineTo(-0.2, 0.37); c.lineTo(-0.37, 0.37); c.lineTo(-0.37, 0.2); c.closePath(); fill(c, '#3fa7ff'); line(c, INK, 0.035);
  },
  mega: (c) => {
    ball(c, 0.32, '#7b5cff');
    c.beginPath(); for (let i = 0; i < 4; i += 1) { const a = i * Math.PI / 2; c.moveTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38); c.lineTo(Math.cos(a) * 0.46, Math.sin(a) * 0.46); } line(c, '#cbbcff', 0.08);
  },
  turtle: (c) => turtle(c, false),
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

// ---------- board ----------

function box(c, [front, dark, top]) {
  card(c, 0.03, -0.22, 0.94, 1.19, 0.14, dark);
  card(c, 0.03, -0.22, 0.94, 1.06, 0.14, front);
  card(c, 0.03, -0.22, 0.94, 0.72, 0.14, top);
}

const BLOCKS = {
  brick(c, colors) {
    box(c, colors);
    c.beginPath(); c.moveTo(0.1, 0.02); c.lineTo(0.9, 0.02); c.moveTo(0.1, 0.25); c.lineTo(0.9, 0.25);
    c.moveTo(0.5, -0.16); c.lineTo(0.5, 0.02); c.moveTo(0.3, 0.02); c.lineTo(0.3, 0.25); c.moveTo(0.7, 0.02); c.lineTo(0.7, 0.25); c.moveTo(0.5, 0.25); c.lineTo(0.5, 0.45);
    line(c, colors[0], 0.05);
  },
  log(c, colors) {
    box(c, colors);
    disc(c, 0.5, 0.14, 0.3, 0.24); line(c, colors[0], 0.06);
    disc(c, 0.5, 0.14, 0.13, 0.1); line(c, colors[0], 0.06);
  },
  crate(c, colors) {
    box(c, colors);
    c.beginPath(); c.moveTo(0.16, -0.1); c.lineTo(0.84, 0.38); c.moveTo(0.84, -0.1); c.lineTo(0.16, 0.38); line(c, colors[0], 0.09);
    c.beginPath(); c.roundRect(0.1, -0.15, 0.8, 0.58, 0.05); line(c, colors[0], 0.07);
  },
  snow(c, colors) {
    box(c, colors);
    disc(c, 0.32, 0.05, 0.1, 0.06); fill(c, '#dcebf7'); disc(c, 0.66, 0.26, 0.13, 0.07); fill(c, '#dcebf7');
  },
  sweet(c, colors) {
    box(c, colors);
    c.save();
    c.beginPath(); c.roundRect(0.03, -0.22, 0.94, 0.72, 0.14); c.clip();
    c.beginPath(); for (const x of [-0.1, 0.3, 0.7, 1.1]) { c.moveTo(x, 0.55); c.lineTo(x + 0.4, -0.27); } line(c, '#fff4f9', 0.13);
    c.restore();
  },
  hay(c, colors) {
    box(c, colors);
    c.beginPath(); for (const [x, y] of [[0.14, -0.08], [0.42, 0.02], [0.62, -0.1], [0.2, 0.22], [0.5, 0.3], [0.74, 0.16]]) { c.moveTo(x, y); c.lineTo(x + 0.13, y + 0.05); } line(c, colors[0], 0.05);
    c.beginPath(); for (const x of [0.3, 0.7]) { c.moveTo(x, -0.2); c.lineTo(x, 0.84); } line(c, '#b5572e', 0.06);
  },
  barrel(c, colors) {
    box(c, colors);
    disc(c, 0.5, 0.14, 0.33, 0.25); fill(c, colors[0]); line(c, colors[1], 0.05);
    disc(c, 0.62, 0.08, 0.07, 0.05); fill(c, colors[1]);
    c.beginPath(); c.moveTo(0.08, 0.68); c.lineTo(0.92, 0.68); line(c, colors[1], 0.06);
  },
  rock(c, colors) {
    box(c, colors);
    c.beginPath(); c.moveTo(0.5, -0.12); c.lineTo(0.74, 0.1); c.lineTo(0.6, 0.4); c.lineTo(0.38, 0.4); c.lineTo(0.26, 0.1); c.closePath(); fill(c, '#8ff0ff'); line(c, colors[0], 0.05);
    c.beginPath(); c.moveTo(0.28, 0.1); c.lineTo(0.72, 0.1); c.moveTo(0.5, -0.1); c.lineTo(0.5, 0.38); line(c, '#ffffffb0', 0.035);
  },
};

const WALLS = {
  town(c, colors) {
    box(c, colors);
    c.beginPath(); c.roundRect(0.2, -0.06, 0.6, 0.4, 0.08); fill(c, colors[0]);
    for (const [x, y] of [[0.13, -0.11], [0.87, -0.11], [0.13, 0.4], [0.87, 0.4]]) { disc(c, x, y, 0.035); fill(c, colors[1]); }
  },
  forest(c, colors) {
    c.translate(0.5, 0.86); c.scale(0.94, 0.78); c.translate(-0.5, -0.86); // low enough to see what lies behind
    disc(c, 0.5, 0.82, 0.42, 0.15); fill(c, '#1f4a2a55');
    card(c, 0.38, 0.45, 0.24, 0.42, 0.06, '#8a5a34');
    for (const [y, r] of [[0.32, 0.5], [0.0, 0.41], [-0.28, 0.29]]) {
      c.beginPath(); c.moveTo(0.5, y - r * 1.05); c.quadraticCurveTo(0.5 + r * 0.5, y, 0.5 + r, y + 0.27); c.quadraticCurveTo(0.5, y + 0.45, 0.5 - r, y + 0.27); c.quadraticCurveTo(0.5 - r * 0.5, y, 0.5, y - r * 1.05);
      fill(c, colors[1]);
      c.beginPath(); c.moveTo(0.5, y - r * 1.05); c.quadraticCurveTo(0.5 + r * 0.3, y, 0.5 + r * 0.45, y + 0.3); c.quadraticCurveTo(0.5, y + 0.4, 0.5 - r, y + 0.25); c.quadraticCurveTo(0.5 - r * 0.5, y, 0.5, y - r * 1.05);
      fill(c, colors[0]);
      c.beginPath(); c.moveTo(0.46, y - r * 0.7); c.quadraticCurveTo(0.42, y - 0.05, 0.36 - r * 0.2, y + 0.12); line(c, colors[2], 0.05);
    }
  },
  harbor(c, colors) {
    box(c, colors);
    c.beginPath(); for (const x of [0.22, 0.41, 0.6, 0.79]) { c.moveTo(x, -0.12); c.lineTo(x, 0.4); } line(c, colors[0], 0.06);
    c.beginPath(); for (const x of [0.22, 0.41, 0.6, 0.79]) { c.moveTo(x, 0.6); c.lineTo(x, 0.78); } line(c, colors[1], 0.06);
  },
  ice(c, colors) {
    box(c, colors);
    c.beginPath(); c.moveTo(0.2, 0.3); c.lineTo(0.5, -0.1); c.moveTo(0.42, 0.36); c.lineTo(0.62, 0.1); line(c, '#ffffffc0', 0.07);
  },
  candy(c, colors) { // a biscuit with icing
    box(c, colors);
    c.beginPath(); c.roundRect(0.1, -0.16, 0.8, 0.58, 0.2); fill(c, '#fff6ea');
    [[0.28, 0, '#3fa7ff'], [0.56, -0.05, '#4ccf6b'], [0.75, 0.13, '#ff5a5f'], [0.4, 0.25, '#ffb52e'], [0.64, 0.3, '#b57bff']].forEach(([x, y, color], i) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.08, y + (i % 2 ? 0.06 : -0.06)); line(c, color, 0.06); });
  },
  corn(c, colors) { // a small barn
    box(c, colors);
    c.beginPath(); c.roundRect(0.12, -0.13, 0.76, 0.54, 0.05); line(c, '#ffffffd0', 0.05);
    c.beginPath(); c.moveTo(0.16, -0.09); c.lineTo(0.84, 0.37); c.moveTo(0.84, -0.09); c.lineTo(0.16, 0.37); line(c, '#ffffffd0', 0.05);
  },
  factory(c, colors) {
    box(c, colors);
    c.save();
    c.beginPath(); c.roundRect(0.03, 0.6, 0.94, 0.22, 0.05); c.clip();
    c.fillStyle = '#ffd23f'; c.fillRect(0, 0.6, 1, 0.22);
    c.beginPath(); for (const x of [0, 0.3, 0.6, 0.9]) { c.moveTo(x, 0.86); c.lineTo(x + 0.2, 0.56); } line(c, '#2c3550', 0.09);
    c.restore();
    disc(c, 0.5, 0.13, 0.24, 0.2); fill(c, colors[1]);
    disc(c, 0.5, 0.13, 0.13, 0.11); fill(c, '#ff7a45');
  },
  moon(c, colors) {
    box(c, colors);
    c.beginPath(); c.roundRect(0.16, -0.1, 0.68, 0.46, 0.1); fill(c, '#3b4a78');
    c.beginPath(); c.moveTo(0.3, 0.2); c.lineTo(0.48, 0); line(c, '#9fd0ff', 0.06);
    disc(c, 0.5, 0.7, 0.06); fill(c, '#ff6b5e');
  },
};

/** Small things on the ground, so each map feels like a place. They never look like items. */
const DETAILS = {
  candy: (c, n) => { c.beginPath(); c.moveTo(0.3, 0.3); c.lineTo(0.42, 0.36); line(c, ['#ff9cc0', '#9fd4ff', '#ffd98a'][n % 3], 0.07); c.beginPath(); c.moveTo(0.64, 0.7); c.lineTo(0.7, 0.6); line(c, ['#b9ecc3', '#ff9cc0', '#d6bcff'][n % 3], 0.07); },
  corn: (c) => { c.beginPath(); for (const x of [0.3, 0.46, 0.6]) { c.moveTo(x, 0.7); c.lineTo(x + 0.08, 0.5); } line(c, '#b98d45', 0.05); },
  factory: (c) => { for (const [x, y] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) { disc(c, x, y, 0.04); fill(c, '#8b95a6'); } },
  moon: (c, n) => { const r = 0.14 + (n % 3) * 0.06; disc(c, 0.5, 0.52, r, r * 0.75); fill(c, '#666d94'); disc(c, 0.5, 0.56, r * 0.85, r * 0.55); fill(c, '#7177a0'); },
};

function stalks(c) {
  for (const [x, y, h] of [[0.16, 0.8, 0.9], [0.5, 0.78, 1.0], [0.84, 0.8, 0.9], [0.32, 0.98, 1.0], [0.68, 0.98, 1.0]]) {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h); line(c, '#3f8f3a', 0.07);
    c.beginPath(); c.moveTo(x, y - h * 0.2); c.quadraticCurveTo(x - 0.16, y - h * 0.5, x - 0.2, y - h * 0.32); c.moveTo(x, y - h * 0.35); c.quadraticCurveTo(x + 0.16, y - h * 0.7, x + 0.2, y - h * 0.5); line(c, '#5cb54d', 0.08);
    c.beginPath(); c.ellipse(x, y - h * 0.82, 0.075, 0.16, 0, 0, Math.PI * 2); fill(c, '#ffcf3d'); line(c, '#c98f16', 0.03);
  }
}

/** Blocks look the same everywhere, so each one is painted once and then copied. */
function sprites(theme, map, px) {
  const paint = (draw) => {
    const s = document.createElement('canvas');
    s.width = Math.ceil(px);
    s.height = Math.ceil(px * 1.75);
    const c = s.getContext('2d');
    c.setTransform(px, 0, 0, px, 0, px * 0.75);
    draw(c);
    return s;
  };
  return {
    x: paint((c) => BLOCKS[theme.kind](c, theme.block)),
    '#': paint((c) => WALLS[map](c, theme.wall)),
    corn: paint(stalks),
    ...Object.fromEntries(Object.keys(ITEMS).map((k) => [k, paint((c) => {
      c.translate(0.5, 0.45);
      card(c, -0.42, -0.42, 0.84, 0.84, 0.2, '#fffbe9'); line(c, '#f0a81c', 0.06); // square, so nobody takes one for a live bubble
      c.scale(0.84, 0.84);
      ICONS[k](c);
    })])),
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

function bubble(c, b, t, teams) {
  const high = b.fly ? Math.sin((1 - b.fly / FLY) * Math.PI) : 0;
  const k = b.fly ? 1 - b.fly / FLY : 1;
  const x = b.fx + (b.x - b.fx) * k + 0.5;
  const y = b.fy + (b.y - b.fy) * k + 0.5;
  const hurry = b.fuse < 45 ? 0.05 * Math.sin(t * 38) : 0;
  const wobble = Math.sin(t * 7 + b.id) * 0.03;
  disc(c, x, y + 0.36, 0.34 - high * 0.1, 0.11); fill(c, '#12305a40');
  c.save();
  c.translate(x, y + 0.02 - high * 0.9);
  const grow = 0.86 + 0.14 * Math.min(1, (FUSE - b.fuse) / 8) + hurry;
  c.scale(grow * (1 + wobble), grow * (1 - wobble));
  ball(c, 0.42, b.fuse < 45 && Math.sin(t * 38) > 0 ? '#ff4d5e' : undefined); // red flashes: about to burst
  disc(c, 0, 0.05, 0.12); fill(c, colorOf(b.owner, teams)); // whose it is
  c.restore();
}

/** p: x, y, dir, moving, ride, shield, safe */
const GROWN = 1.22; // on the board: a player is about as wide as a cell
const TUFTS = ['#ffffff', '#ffd23f', INK]; // tells team mates apart
function person(c, p, seat, { t, mine, teams, gone = 0, size = 1 }) {
  const color = colorOf(seat, teams);
  const stepping = p.moving ? Math.sin(t * 16) : 0;
  c.save();
  c.translate(p.x + 0.5, p.y + 0.5 + 0.41 * (1 - size)); // grows from the feet
  c.scale(size, size);
  c.globalAlpha = 1 - gone;
  disc(c, 0, 0.36, 0.33, 0.12); fill(c, '#12305a50');
  if (mine) { disc(c, 0, 0.36, 0.42, 0.17); line(c, '#ffffff', 0.05); }
  if (p.safe && Math.floor(t * 12) % 2) c.globalAlpha *= 0.4;
  c.translate(0, -gone * 1.4);
  const [dx, dy] = DIRS[p.dir];
  if (p.ride) {
    c.save();
    c.translate(0, 0.16 + Math.abs(stepping) * 0.03);
    if (dx < 0) c.scale(-1, 1);
    c.scale(0.94, 0.94);
    ICONS[p.ride](c);
    c.restore();
    c.translate(0, -0.3);
  } else {
    for (const s of [-1, 1]) { disc(c, s * 0.12, 0.33 - Math.max(0, s * stepping) * 0.09, 0.11, 0.08); fill(c, INK); }
  }
  const bob = -Math.abs(stepping) * 0.04;
  // body
  c.beginPath(); c.roundRect(-0.2, 0.0 + bob, 0.4, 0.3, 0.13); fill(c, color); line(c, INK, 0.04);
  for (const s of [-1, 1]) { disc(c, s * 0.23, 0.13 + bob + s * stepping * 0.05, 0.07); fill(c, '#ffffff'); line(c, INK, 0.035); }
  // hood and face
  disc(c, 0, -0.22 + bob, 0.36, 0.33); fill(c, color); line(c, INK, 0.045);
  disc(c, 0, -0.55 + bob, 0.075); fill(c, TUFTS[teams ? seat % 3 : 0]); line(c, INK, 0.035);
  if (dy >= 0) {
    disc(c, dx * 0.1, -0.17 + bob, 0.25, 0.21); fill(c, '#ffe6cc');
    for (const s of [-1, 1]) {
      disc(c, dx * 0.16 + s * 0.1, -0.18 + bob, 0.035, 0.06); fill(c, INK);
      disc(c, dx * 0.16 + s * 0.17, -0.09 + bob, 0.04, 0.025); fill(c, '#ff9c9c');
    }
  } else {
    c.beginPath(); c.arc(0, -0.2 + bob, 0.2, 0.25 * Math.PI, 0.75 * Math.PI); line(c, '#ffffff70', 0.04);
  }
  if (p.shield) {
    disc(c, 0, -0.08, 0.56 + Math.sin(t * 10) * 0.02);
    fill(c, '#ffe46b40'); line(c, p.shield < 60 && Math.floor(t * 10) % 2 ? '#ffffff60' : '#ffd23f', 0.06);
  }
  c.restore();
}

function label(c, p, text, mine, size) {
  c.save();
  c.font = `700 0.32px ${FONT}`;
  const half = c.measureText(text).width / 2;
  c.translate(Math.max(half, Math.min(size - half, p.x + 0.5)), Math.max(-0.3, p.y - (p.ride ? 0.85 : 0.5))); // never outside the frame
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

function emote(c, p, { text, age }) {
  c.save();
  c.translate(p.x + 0.5 + (p.x < 1 ? 0.85 : -0.85), p.y - 0.25 - (p.ride ? 0.3 : 0));
  const grow = Math.min(1, age * 8) * Math.min(1, (EMOTE_SECONDS - age) * 6);
  c.scale(grow, grow);
  disc(c, 0, 0, 0.5); fill(c, '#ffffff'); line(c, INK, 0.05);
  c.font = `0.62px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = INK;
  c.fillText(text, 0, 0.04);
  c.restore();
}
export const EMOTE_SECONDS = 1.8;

/** What someone says, above their head. */
function speech(c, p, { text, age }, size) {
  c.save();
  c.font = `600 0.36px ${FONT}`;
  const w = c.measureText(text).width + 0.4;
  const left = Math.max(0, Math.min(size - w, p.x + 0.5 - w / 2));
  const below = p.y < 1; // no room above in the first row
  const y = below ? p.y + 1.25 : p.y - (p.ride ? 1.8 : 1.5);
  const [tip, edge] = below ? [y - 0.2, y + 0.06] : [y + 0.74, y + 0.5];
  c.globalAlpha = Math.min(1, age * 8, (TALK_SECONDS - age) * 3);
  c.beginPath(); c.moveTo(p.x + 0.36, edge); c.lineTo(p.x + 0.5, tip); c.lineTo(p.x + 0.64, edge); c.closePath(); fill(c, '#ffffff'); line(c, INK, 0.05);
  c.beginPath(); c.roundRect(left, y, w, 0.56, 0.2); fill(c, '#ffffff'); line(c, INK, 0.05);
  c.beginPath(); c.moveTo(p.x + 0.38, edge); c.lineTo(p.x + 0.62, edge); line(c, '#ffffff', 0.09);
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillStyle = INK;
  c.fillText(text, left + 0.2, y + 0.3);
  c.restore();
}
export const TALK_SECONDS = 4;

/** Arrows that run along with a belt. */
function arrows(c, x, y, dir, t) {
  const [dx, dy] = DIRS[dir];
  c.save();
  c.translate(x + 0.5, y + 0.5);
  c.rotate(Math.atan2(dy, dx));
  for (const part of [0, 0.5]) {
    const s = (t * 1.5 + part) % 1;
    c.globalAlpha = Math.sin(s * Math.PI);
    c.beginPath(); c.moveTo(s - 0.6, -0.18); c.lineTo(s - 0.42, 0); c.lineTo(s - 0.6, 0.18); line(c, '#c9d2e6', 0.08);
  }
  c.restore();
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
export const debris = (map) => THEMES[map].block;

/** One player for lists and results, on a canvas of its own. */
export function drawAvatar(canvas, seat, teams = false) {
  const c = canvas.getContext('2d');
  const k = canvas.width / 1.12;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 2, 2);
  person(c, { x: 0.06, y: 0.14, dir: 3, moving: false }, seat, { t: 0, mine: false, teams });
}

let cached = { key: '' };
function look(map, size, px) {
  const key = `${map}:${size}:${px}`;
  if (cached.key !== key) {
    const theme = THEMES[map];
    const floor = document.createElement('canvas');
    floor.width = floor.height = Math.ceil(px * size);
    const c = floor.getContext('2d');
    c.scale(px, px);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
      c.fillStyle = theme.floor[(x + y) % 2];
      c.fillRect(x, y, 1.02, 1.02);
      const n = (x * 7 + y * 13 + x * y) % 11;
      const belt = beltAt({ map, size, grid: [] }, x, y);
      c.save();
      c.translate(x, y);
      if (belt) {
        if (belt % 2 === 0) { c.translate(0.5, 0.5); c.rotate(Math.PI / 2); c.translate(-0.5, -0.5); }
        c.fillStyle = '#4a5268'; c.fillRect(0.06, -0.01, 0.88, 1.03);
        c.fillStyle = '#ffd23f'; c.fillRect(0.06, -0.01, 0.07, 1.03); c.fillRect(0.87, -0.01, 0.07, 1.03);
      } else if (n < 3) DETAILS[map]?.(c, n);
      c.restore();
    }
    cached = { key, floor, sprites: sprites(theme, map, px) };
  }
  return cached;
}

/** The board lies in a pit. Seen from the front, its back wall shows, and the first row stands before it. In cells. */
export const PIT = { top: 0.8, side: 0.16, bottom: 0.22 };
function pit(c, map, size) {
  const [, dark] = THEMES[map].wall;
  c.fillStyle = dark; c.fillRect(-2, -2, size + 4, size + 4);
  c.fillStyle = '#050b1699'; c.fillRect(-2, -2, size + 4, size + 4);
  c.fillStyle = dark; c.fillRect(0, -PIT.top, size, PIT.top);
  c.beginPath(); for (let x = 1; x < size; x += 1) { c.moveTo(x, -PIT.top); c.lineTo(x, 0); } line(c, '#050b1640', 0.05);
  const shade = c.createLinearGradient(0, -PIT.top, 0, 0);
  shade.addColorStop(0, '#050b16d0');
  shade.addColorStop(1, '#050b1630');
  c.fillStyle = shade; c.fillRect(0, -PIT.top, size, PIT.top);
}
function pitShade(c, size) {
  for (const [w, h] of [[0, 0.5], [0.3, 0]]) {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0a162e70');
    g.addColorStop(1, '#0a162e00');
    c.fillStyle = g; c.fillRect(0, 0, w || size, h || size);
  }
}

/**
 * Paints the whole board with its top left corner at 0,0. `px` is how many real pixels one cell takes.
 * scene: map, size, grid, t, and in a game also teams, bubbles, blasts, players, names, seat, gone, rings, warn,
 * effects, emotes, talks, whether to point out your own player,
 * `calm` for less movement, and `sunken` to show the pit around it
 */
export function drawBoard(c, scene, px) {
  const { map, size, grid, teams = false, t = 0, bubbles = [], blasts = [], players = [], names = [], seat = -1, gone = [], rings = 0, warn = false, effects = [], emotes = [], talks = [], point = false, calm = false, sunken = false } = scene;
  const ground = groundOf(map);
  const seen = players.map((p, i) => !!p && (mates(scene, i, seat) || canSee(scene, players[seat], p)));
  const art = look(map, size, px);
  if (sunken) pit(c, map, size);
  c.drawImage(art.floor, 0, 0, size, size);
  if (sunken) pitShade(c, size);

  for (let i = 0; i < grid.length; i += 1) {
    const x = i % size;
    const y = Math.floor(i / size);
    if (grid[i] === '~') {
      c.fillStyle = (x + y) % 2 ? '#2b86d9' : '#2f8fe4';
      c.fillRect(x, y, 1.02, 1.02);
      c.beginPath(); c.moveTo(x + 0.2, y + 0.5 + Math.sin(t * 2 + x) * 0.1); c.quadraticCurveTo(x + 0.5, y + 0.3 + Math.sin(t * 2 + x) * 0.1, x + 0.8, y + 0.5 + Math.sin(t * 2 + x + 1) * 0.1); line(c, '#8fd0ff', 0.06);
    } else {
      // Walls cast a little shade, which makes the free paths easy to read.
      if (y > 0 && 'x#'.includes(grid[i - size]) && !'x#'.includes(grid[i])) { c.fillStyle = '#2b3a5a26'; c.fillRect(x, y, 1, 0.16); }
      if (warn && ringOf(x, y, size) === rings) { c.fillStyle = `rgba(38, 128, 226, ${0.38 + Math.sin(t * 9) * 0.2})`; c.fillRect(x, y, 1.02, 1.02); }
      const belt = beltAt(scene, x, y);
      if (belt) arrows(c, x, y, belt, calm ? 0.25 : t);
    }
  }
  for (const layer of WATER) for (const b of blasts) water(c, b.i % size, Math.floor(b.i / size), b.sides, b.left, t, layer);

  const rows = Array.from({ length: size }, () => []);
  for (const b of bubbles) rows[b.fly ? Math.max(b.y, b.fy) : b.y].push(() => bubble(c, b, t, teams));
  players.forEach((p, i) => {
    if (p && seen[i] && (p.alive || gone[i] < 1)) rows[Math.max(0, Math.min(size - 1, Math.round(p.y)))].push(() => person(c, p, i, { t, teams, mine: i === seat, gone: p.alive ? 0 : gone[i], size: GROWN }));
  });
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const art1 = art.sprites[grid[y * size + x]];
      if (!art1) continue;
      const lift = ITEMS[grid[y * size + x]] ? Math.sin(t * 4 + x + y) * 0.04 : 0;
      c.drawImage(art1, x, y - 0.75 + lift, 1, 1.75);
    }
    rows[y].forEach((draw) => draw());
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      if (ground[i] !== '%' || grid[i] === '~') continue;
      // Corn shakes for everybody, but only shows what is in it when that must be seen.
      const shaken = players.some((p) => p?.alive && p.moving && Math.round(p.x) === x && Math.round(p.y) === y);
      const clear = blasts.some((b) => b.i === i) || bubbles.some((b) => b.x === x && b.y === y) || players.some((p, n) => seen[n] && p.alive && Math.hypot(p.x - x, p.y - y) < 0.9);
      c.globalAlpha = clear ? 0.45 : 1;
      c.drawImage(art.sprites.corn, x + (shaken ? Math.sin(t * 30) * 0.05 : 0), y - 0.75, 1, 1.75);
      c.globalAlpha = 1;
    }
  }
  for (const e of effects) effect(c, e);
  players.forEach((p, i) => { if (p?.alive && seen[i] && names[i] && !talks[i] && !(point && i === seat)) label(c, p, names[i], i === seat, size); });
  players.forEach((p, i) => { if (p?.alive && seen[i] && emotes[i]) emote(c, p, emotes[i]); });
  players.forEach((p, i) => { if (p?.alive && seen[i] && talks[i]) speech(c, p, talks[i], size); });
  if (point && players[seat]?.alive) pointer(c, players[seat], colorOf(seat, teams), t, size);
}
