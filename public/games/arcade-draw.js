// Paints Insane Arcade. Everything is drawn with code; one unit is one cell.
import { BLAST, COLORS, DIRS, FLY, FUSE, ITEMS, ringOf } from './shared/arcade.js';

const THEMES = {
  town: { floor: ['#f3dfb4', '#ecd3a0'], block: ['#f59a4c', '#d9722f', '#ffc27d'], wall: ['#7f8fb8', '#5b6a94', '#a9b6da'], kind: 'brick' },
  forest: { floor: ['#a5d873', '#98cf66'], block: ['#d9a45f', '#b07a3c', '#eec48a'], wall: ['#2f8f4e', '#226b3a', '#57b873'], kind: 'log' },
  harbor: { floor: ['#e0c391', '#d6b780'], block: ['#c98649', '#9c602d', '#e5aa6d'], wall: ['#5f7d8c', '#435c69', '#8aa8b6'], kind: 'crate' },
  ice: { floor: ['#d5effb', '#c4e6f7'], block: ['#c9dcee', '#9dbbd6', '#ffffff'], wall: ['#6db7ea', '#4590c8', '#a9dcfa'], kind: 'snow' },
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
};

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

function bubble(c, b, t) {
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
  ball(c, 0.42);
  disc(c, 0, 0.05, 0.12); fill(c, COLORS[b.owner]); // whose it is
  c.restore();
}

/** p: x, y, dir, moving, ride, shield, safe */
function person(c, p, seat, { t, mine, gone = 0 }) {
  const color = COLORS[seat];
  const stepping = p.moving ? Math.sin(t * 16) : 0;
  c.save();
  c.translate(p.x + 0.5, p.y + 0.5);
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
    c.scale(1.12, 1.12);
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
  if (p.shield) {
    disc(c, 0, -0.08, 0.56 + Math.sin(t * 10) * 0.02);
    fill(c, '#ffe46b40'); line(c, p.shield < 60 && Math.floor(t * 10) % 2 ? '#ffffff60' : '#ffd23f', 0.06);
  }
  c.restore();
}

function label(c, p, text, mine) {
  c.save();
  c.translate(p.x + 0.5, p.y - (p.ride ? 0.62 : 0.32));
  c.font = '700 0.34px system-ui, sans-serif';
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = 0.1;
  c.strokeStyle = '#0b1d3a';
  c.strokeText(text, 0, 0);
  c.fillStyle = mine ? '#ffe46b' : '#ffffff';
  c.fillText(text, 0, 0);
  c.restore();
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
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) { c.fillStyle = theme.floor[(x + y) % 2]; c.fillRect(x, y, 1.02, 1.02); }
    cached = { key, floor, sprites: sprites(theme, map, px) };
  }
  return cached;
}

/**
 * Paints the whole board with its top left corner at 0,0. `px` is how many real pixels one cell takes.
 * scene: map, size, grid, t, and in a game also bubbles, blasts, players, names, seat, gone, rings, warn
 */
export function drawBoard(c, scene, px) {
  const { map, size, grid, t = 0, bubbles = [], blasts = [], players = [], names = [], seat = -1, gone = [], rings = 0, warn = false } = scene;
  const art = look(map, size, px);
  c.drawImage(art.floor, 0, 0, size, size);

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
    }
  }
  for (const layer of WATER) for (const b of blasts) water(c, b.i % size, Math.floor(b.i / size), b.sides, b.left, t, layer);

  const rows = Array.from({ length: size }, () => []);
  for (const b of bubbles) rows[b.fly ? Math.max(b.y, b.fy) : b.y].push(() => bubble(c, b, t));
  players.forEach((p, i) => {
    if (p && (p.alive || gone[i] < 1)) rows[Math.max(0, Math.min(size - 1, Math.round(p.y)))].push(() => person(c, p, i, { t, mine: i === seat, gone: p.alive ? 0 : gone[i] }));
  });
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const art1 = art.sprites[grid[y * size + x]];
      if (!art1) continue;
      const lift = ITEMS[grid[y * size + x]] ? Math.sin(t * 4 + x + y) * 0.04 : 0;
      c.drawImage(art1, x, y - 0.75 + lift, 1, 1.75);
    }
    rows[y].forEach((draw) => draw());
  }
  players.forEach((p, i) => { if (p?.alive && names[i]) label(c, p, names[i], i === seat); });
}
