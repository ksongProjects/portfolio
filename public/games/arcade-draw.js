// Paints Puddle Kings. Everything is drawn with code; one unit is one cell.
import { BLAST, CHEST, COLD, DIRS, SEATS, SIEGE, beltAt, canSee, colorOf, groundOf, isBox, isCrown, isSiege, mates, ringOf, splashOf } from './shared/arcade.js';
import { HEARTS } from './shared/arcade-gear.js';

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
  castle: { floor: ['#b5d67e', '#a9cc71'], block: ['#cf9150', '#9d6630', '#e8b377'], wall: ['#8f9bb3', '#626e8a', '#bcc6d9'], kind: 'crate' },
  volcano: { floor: ['#8a7480', '#806a77'], block: ['#e07a4a', '#a34a2a', '#f7a878'], wall: ['#4c4152', '#2f2735', '#6d6074'], kind: 'rock', gem: '#ffd23f' },
  jungle: { floor: ['#86b85c', '#7bad53'], block: ['#c79a5b', '#8f6735', '#e3bd84'], wall: ['#7c8a6b', '#525f46', '#a4b18f'], kind: 'log' },
  frost: { floor: ['#dcebf5', '#cde0ee'], block: ['#a8c6e4', '#6f95bd', '#e4f1fc'], wall: ['#5f7fa8', '#3f5a7d', '#8fb0d6'], kind: 'crate' },
  palace: { floor: ['#e9dcf5', '#dccbed'], block: ['#d8a13a', '#a37320', '#f3cc74'], wall: ['#8d6bb8', '#5f4388', '#b797dc'], kind: 'crate' },
  beach: { floor: ['#f7e3a9', '#f0d894'], block: ['#e89a6b', '#b96c40', '#ffc49b'], wall: ['#4fb3a5', '#318376', '#86dccf'], kind: 'brick' },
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

function ball(c, r, tint = '#3fb4ff') {
  const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#f2fcff');
  g.addColorStop(0.45, '#9fdcff');
  g.addColorStop(1, tint);
  disc(c, 0, 0, r); fill(c, g); line(c, '#1c6fc0', r * 0.09);
  disc(c, -r * 0.36, -r * 0.42, r * 0.22, r * 0.14); fill(c, '#ffffffe0');
}

/** A water rocket that flies to the right, about one unit long. */
function rocket(c, flame = 0) {
  if (flame) { c.beginPath(); c.moveTo(-0.3, -0.1); c.quadraticCurveTo(-0.62 - flame * 0.2, 0, -0.3, 0.1); c.closePath(); fill(c, '#dff6ff'); line(c, '#59c1ff', 0.05); }
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(-0.32, s * 0.08); c.lineTo(-0.42, s * 0.27); c.lineTo(-0.1, s * 0.12); c.closePath(); fill(c, '#ffd23f'); line(c, INK, 0.035); }
  c.beginPath(); c.moveTo(-0.32, -0.14); c.lineTo(0.12, -0.14); c.quadraticCurveTo(0.36, -0.1, 0.44, 0); c.quadraticCurveTo(0.36, 0.1, 0.12, 0.14); c.lineTo(-0.32, 0.14); c.closePath(); fill(c, '#3fb4ff'); line(c, INK, 0.04);
  c.beginPath(); c.moveTo(0.14, -0.14); c.quadraticCurveTo(0.36, -0.1, 0.44, 0); c.quadraticCurveTo(0.36, 0.1, 0.14, 0.14); c.closePath(); fill(c, '#ff5a5f'); line(c, INK, 0.035);
  c.beginPath(); c.moveTo(-0.24, -0.06); c.lineTo(0.06, -0.06); line(c, '#ffffffc0', 0.05);
}

/** The weapons point to the right, with the grip at 0,0. */
const GUN_ART = {
  pistol(c) {
    card(c, -0.09, 0, 0.16, 0.26, 0.05, '#ffb52e'); line(c, INK, 0.035);
    card(c, -0.16, -0.15, 0.5, 0.19, 0.07, '#ff7a45'); line(c, INK, 0.035);
    card(c, 0.32, -0.12, 0.1, 0.12, 0.03, '#ffffff'); line(c, INK, 0.03);
    c.save(); c.translate(-0.02, -0.21); c.scale(0.42, 0.42); ball(c, 0.32); c.restore();
  },
  blaster(c) {
    card(c, -0.09, 0, 0.15, 0.24, 0.05, '#4a5b86'); line(c, INK, 0.035);
    card(c, -0.3, -0.18, 0.5, 0.24, 0.08, '#4ccf6b'); line(c, INK, 0.035);
    for (const y of [-0.2, -0.1, 0]) { card(c, 0.18, y - 0.035, 0.3, 0.075, 0.03, '#f4f8ff'); line(c, INK, 0.028); }
    for (const x of [-0.2, -0.05, 0.1]) { disc(c, x, -0.06, 0.05); fill(c, '#bff0ff'); line(c, INK, 0.022); }
  },
  rapid(c) {
    card(c, -0.07, 0, 0.14, 0.24, 0.05, '#ffb52e'); line(c, INK, 0.035);
    disc(c, -0.02, 0.1, 0.13); fill(c, '#59c1ff'); line(c, INK, 0.035);
    card(c, -0.32, -0.17, 0.5, 0.2, 0.07, '#ff5fa8'); line(c, INK, 0.035);
    card(c, 0.16, -0.13, 0.34, 0.1, 0.03, '#f4f8ff'); line(c, INK, 0.03);
    c.beginPath(); for (const x of [0.24, 0.32, 0.4]) { c.moveTo(x, -0.12); c.lineTo(x, -0.04); } line(c, INK, 0.025);
  },
  bowler(c) {
    card(c, -0.07, 0.02, 0.14, 0.22, 0.04, '#4a5b86'); line(c, INK, 0.035);
    card(c, -0.4, -0.2, 0.6, 0.28, 0.1, '#e8633a'); line(c, INK, 0.04);
    c.beginPath(); c.moveTo(-0.3, -0.12); c.lineTo(0.05, -0.12); line(c, '#ffffff90', 0.045);
    disc(c, 0.3, -0.05, 0.2); fill(c, '#3c4a6e'); line(c, INK, 0.04); disc(c, 0.24, -0.12, 0.05); fill(c, '#ffffffc0');
  },
  mortar(c) {
    card(c, -0.06, 0.04, 0.14, 0.22, 0.04, '#4a5b86'); line(c, INK, 0.035);
    card(c, -0.38, -0.24, 0.62, 0.32, 0.12, '#3d8f6b'); line(c, INK, 0.04);
    card(c, 0.2, -0.28, 0.16, 0.4, 0.05, '#ffd23f'); line(c, INK, 0.04);
    c.beginPath(); for (const x of [-0.22, -0.06, 0.1]) { c.moveTo(x, -0.22); c.lineTo(x, 0.06); } line(c, '#ffffff66', 0.05);
  },
  bazooka(c) {
    card(c, -0.05, 0.02, 0.13, 0.24, 0.04, '#4a5b86'); line(c, INK, 0.035);
    card(c, -0.48, -0.2, 0.84, 0.27, 0.1, '#8b6bff'); line(c, INK, 0.04);
    c.beginPath(); c.moveTo(0.32, -0.25); c.lineTo(0.5, -0.3); c.lineTo(0.5, 0.17); c.lineTo(0.32, 0.11); c.closePath(); fill(c, '#ffd23f'); line(c, INK, 0.04);
    c.beginPath(); c.moveTo(-0.36, -0.12); c.lineTo(0.18, -0.12); line(c, '#ffffff90', 0.045);
    card(c, -0.54, -0.16, 0.1, 0.19, 0.03, '#ffd23f'); line(c, INK, 0.035);
  },
};
const turned = (gun, scale, y) => (c) => { c.rotate(-0.32); c.scale(scale, scale); c.translate(-0.06, y); GUN_ART[gun](c); };

const ICONS = {
  pistol: turned('pistol', 1.18, 0),
  blaster: turned('blaster', 0.98, 0.02),
  bazooka: turned('bazooka', 0.86, 0.08),
  rapid: turned('rapid', 0.98, 0.02),
  bowler: turned('bowler', 0.98, 0.04),
  mortar: turned('mortar', 1.02, 0.05),
  lucky: (c) => { c.save(); c.translate(0, 0.04); c.scale(1.5, 1.5); c.translate(-0.5, -0.58); bricks(c); c.restore(); star(c, 0.24, -0.26, 0.17); },
  crush: (c) => { c.save(); c.translate(-0.06, 0.06); c.scale(0.72, 0.72); c.translate(-0.5, -0.42); brickWall(c, '#8fa0c4', 1); c.restore(); star(c, 0.26, -0.24, 0.2); },
  heart: (c) => { c.save(); c.translate(0, 0.06); c.scale(2.9, 2.9); heartShape(c, 0, 0); line(c, INK, 0.05); fill(c, '#ff5a6e'); c.restore(); c.beginPath(); c.moveTo(0.24, 0.12); c.lineTo(0.24, 0.4); c.moveTo(0.1, 0.26); c.lineTo(0.38, 0.26); line(c, INK, 0.17); line(c, '#8df0a7', 0.1); },
  turret: (c) => { c.scale(0.86, 0.86); c.translate(-0.5, -0.3); turret(c, '#ffb52e', 2, 0); },
  crown: (c) => { c.scale(1.5, 1.5); crown(c); },
  quick: (c) => { // a drop with speed lines
    c.beginPath(); for (const [y, x] of [[-0.14, -0.26], [0.03, -0.42], [0.2, -0.3]]) { c.moveTo(x, y); c.lineTo(-0.08, y); } line(c, '#ffd23f', 0.08);
    c.save(); c.translate(0.14, 0.02); ball(c, 0.25); c.restore();
  },
  long: (c) => {
    c.setLineDash([0.02, 0.13]); c.beginPath(); c.moveTo(-0.38, 0.28); c.quadraticCurveTo(-0.02, -0.52, 0.26, 0.1); line(c, '#ffffff', 0.08); c.setLineDash([]);
    disc(c, 0.28, 0.24, 0.17, 0.09); line(c, '#ff5a5f', 0.07);
    c.save(); c.translate(-0.34, 0.22); ball(c, 0.12); c.restore();
  },
  ice: (c) => {
    c.beginPath(); for (let i = 0; i < 3; i += 1) { const a = i * Math.PI / 3 + Math.PI / 6; for (const s of [-1, 1]) { const [x, y] = [Math.cos(a) * s, Math.sin(a) * s]; c.moveTo(0, 0); c.lineTo(x * 0.38, y * 0.38); for (const t of [-1, 1]) { c.moveTo(x * 0.24, y * 0.24); c.lineTo(x * 0.34 - y * t * 0.11, y * 0.34 + x * t * 0.11); } } }
    line(c, '#1c6fc0', 0.13); line(c, '#d8f6ff', 0.07);
  },
  bounce: (c) => {
    c.setLineDash([0.02, 0.12]); c.beginPath(); c.moveTo(-0.4, -0.18); c.quadraticCurveTo(-0.22, -0.26, -0.12, 0.26); c.quadraticCurveTo(0.06, -0.36, 0.22, -0.04); line(c, '#ffffff', 0.07); c.setLineDash([]);
    c.beginPath(); c.moveTo(-0.3, 0.34); c.lineTo(0.38, 0.34); line(c, '#6fe08c', 0.08);
    c.save(); c.translate(0.25, 0.06); ball(c, 0.16); c.restore();
  },
  wide: (c) => {
    c.save(); ball(c, 0.19); c.restore();
    c.beginPath(); for (let i = 0; i < 4; i += 1) { const a = i * Math.PI / 2; const [x, y] = [Math.cos(a), Math.sin(a)]; c.moveTo(x * 0.26, y * 0.26); c.lineTo(x * 0.42, y * 0.42); c.moveTo(x * 0.33 - y * 0.09, y * 0.33 + x * 0.09); c.lineTo(x * 0.42, y * 0.42); c.lineTo(x * 0.33 + y * 0.09, y * 0.33 - x * 0.09); }
    line(c, INK, 0.12); line(c, '#ffd23f', 0.07);
  },
  wall: (c) => { c.scale(0.8, 0.8); c.translate(-0.5, -0.42); brickWall(c, '#ffb52e', 2); },
  roof: (c) => { c.scale(0.84, 0.84); c.translate(-0.5, 0.14); canopy(c, '#ffb52e'); },
  brick: (c) => { c.save(); c.scale(1.7, 1.7); c.translate(-0.5, -0.58); bricks(c); c.restore(); },
  coin: (c) => { disc(c, 0, 0.03, 0.36); fill(c, '#b9780c'); disc(c, 0, -0.02, 0.36); fill(c, '#ffd23f'); line(c, INK, 0.04); disc(c, 0, -0.02, 0.24); line(c, '#e39a14', 0.05); c.beginPath(); c.moveTo(-0.2, -0.16); c.quadraticCurveTo(-0.12, -0.27, 0, -0.28); line(c, '#fff6c9', 0.06); },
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

function star(c, x, y, r) {
  c.beginPath(); for (let i = 0; i < 10; i += 1) { const a = (i * Math.PI) / 5 - Math.PI / 2; const k = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } c.closePath(); line(c, INK, 0.07); fill(c, '#ffd23f');
}
function heartShape(c, x, y) { c.beginPath(); c.moveTo(x, y + 0.1); c.bezierCurveTo(x - 0.2, y - 0.04, x - 0.1, y - 0.17, x, y - 0.06); c.bezierCurveTo(x + 0.1, y - 0.17, x + 0.2, y - 0.04, x, y + 0.1); c.closePath(); }
/** Around 0,0, about half a cell wide. */
function crown(c) {
  c.beginPath(); c.moveTo(-0.26, 0.16); c.lineTo(-0.3, -0.14); c.lineTo(-0.14, 0); c.lineTo(0, -0.22); c.lineTo(0.14, 0); c.lineTo(0.3, -0.14); c.lineTo(0.26, 0.16); c.closePath(); line(c, INK, 0.08); fill(c, '#ffd23f');
  for (const [x, color] of [[-0.14, '#ff5a5f'], [0, '#3fa7ff'], [0.14, '#4ccf6b']]) { disc(c, x, 0.08, 0.035); fill(c, color); }
}
/** The chest in the middle of a siege. The more it is hit, the more light comes out. */
function chest(c, hits, t) {
  const open = 1 - hits / CHEST.hits;
  disc(c, 0.5, 0.42, 0.62 + Math.sin(t * 3) * 0.05); fill(c, '#ffe46b38');
  disc(c, 0.5, 0.86, 0.46, 0.13); fill(c, '#12305a50');
  card(c, 0.06, 0.26, 0.88, 0.6, 0.08, '#9a5a2c'); line(c, INK, 0.045);
  if (open) { c.fillStyle = '#fff3b0'; c.fillRect(0.1, 0.24 - open * 0.14, 0.8, 0.06 + open * 0.14); }
  c.save(); c.translate(0, -open * 0.16);
  c.beginPath(); c.moveTo(0.04, 0.3); c.lineTo(0.04, 0.08); c.quadraticCurveTo(0.08, -0.2, 0.5, -0.2); c.quadraticCurveTo(0.92, -0.2, 0.96, 0.08); c.lineTo(0.96, 0.3); c.closePath(); fill(c, '#c07a3e'); line(c, INK, 0.045);
  for (const x of [0.2, 0.72]) card(c, x, -0.16, 0.08, 0.45, 0.02, '#ffd23f');
  c.restore();
  for (const x of [0.2, 0.72]) card(c, x, 0.32, 0.08, 0.52, 0.02, '#ffd23f');
  card(c, 0.4, 0.22, 0.2, 0.24, 0.05, '#ffd23f'); line(c, INK, 0.035); disc(c, 0.5, 0.34, 0.035); fill(c, INK);
}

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

/** The water tower of a team, three cells wide and two deep. The water in it shows its hearts. 0,0 is the middle of its front edge. */
function tower(c, color, hearts, t, shaken, numbers) {
  const left = Math.max(0, hearts / SIEGE.hearts);
  c.translate(shaken ? Math.sin(t * 60) * 0.05 * shaken : 0, 0);
  disc(c, 0, -0.1, 1.6, 0.3); fill(c, '#12305a50');
  card(c, -1.46, -1.1, 2.92, 1.06, 0.16, '#59637f'); line(c, INK, 0.05);
  card(c, -1.46, -1.1, 2.92, 0.62, 0.16, '#a3aec6');
  c.beginPath(); for (const x of [-0.9, -0.3, 0.3, 0.9]) { c.moveTo(x, -0.44); c.lineTo(x, -0.1); } line(c, '#8791ad', 0.05);
  const tank = () => { c.beginPath(); c.roundRect(-1.08, -2.2, 2.16, 1.6, 0.26); };
  tank(); fill(c, '#1d3157');
  c.save(); tank(); c.clip();
  const top = -0.6 - 1.5 * left;
  if (left) {
    c.beginPath(); c.moveTo(-1.1, -0.5); for (let x = -1.1; x <= 1.12; x += 0.2) c.lineTo(x, top + Math.sin(x * 5 + t * 3) * 0.035); c.lineTo(1.1, -0.5); c.closePath(); fill(c, '#3fa9ff');
    for (let i = 0; i < 4; i += 1) { const y = -0.65 - ((t * 0.25 + i * 0.27) % 1) * 1.5 * left; disc(c, -0.75 + i * 0.5, y, 0.05); fill(c, '#bfe9ff'); }
  }
  c.fillStyle = '#ffffff30'; c.fillRect(-0.92, -2.2, 0.2, 1.6);
  c.restore();
  tank(); line(c, INK, 0.06);
  for (const x of [-1.08, 0.96]) { card(c, x, -2.2, 0.12, 1.6, 0.05, '#e6ecf7'); line(c, INK, 0.03); }
  c.beginPath(); c.moveTo(-1.26, -2.12); c.quadraticCurveTo(0, -3.1, 1.26, -2.12); c.closePath(); fill(c, color); line(c, INK, 0.06);
  c.beginPath(); c.moveTo(-0.8, -2.28); c.quadraticCurveTo(-0.5, -2.46, -0.1, -2.5); line(c, '#ffffff90', 0.07);
  if (numbers) words(c, String(hearts), 0, -1.1, 0.72, '#ffffff');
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
    c.beginPath(); c.moveTo(0.5, -0.12); c.lineTo(0.74, 0.1); c.lineTo(0.6, 0.4); c.lineTo(0.38, 0.4); c.lineTo(0.26, 0.1); c.closePath(); fill(c, colors[3] ?? '#8ff0ff'); line(c, colors[0], 0.05);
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
  castle(c, colors) { // battlements
    box(c, colors);
    c.beginPath(); c.roundRect(0.2, -0.06, 0.6, 0.4, 0.06); fill(c, colors[0]);
    for (const x of [0.03, 0.375, 0.72]) { card(c, x, -0.32, 0.25, 0.22, 0.05, colors[2]); line(c, colors[1], 0.03); }
    c.beginPath(); c.moveTo(0.08, 0.66); c.lineTo(0.92, 0.66); c.moveTo(0.35, 0.52); c.lineTo(0.35, 0.66); c.moveTo(0.65, 0.66); c.lineTo(0.65, 0.8); line(c, colors[1], 0.04);
  },
  volcano(c, colors) { // lava shows through the rock
    box(c, colors);
    c.beginPath(); c.moveTo(0.16, 0.06); c.lineTo(0.4, 0.16); c.lineTo(0.52, -0.02); c.lineTo(0.84, 0.12); c.moveTo(0.4, 0.16); c.lineTo(0.5, 0.42); c.lineTo(0.44, 0.8); line(c, '#ff5a2e', 0.1); line(c, '#ffd23f', 0.04);
  },
  jungle(c, colors) { // an old stone with moss
    box(c, colors);
    disc(c, 0.5, 0.14, 0.24, 0.2); line(c, colors[1], 0.06); disc(c, 0.5, 0.14, 0.08, 0.07); fill(c, colors[1]);
    c.beginPath(); c.moveTo(0.04, -0.06); c.quadraticCurveTo(0.12, 0.16, 0.2, -0.08); c.quadraticCurveTo(0.3, 0.06, 0.4, -0.18); c.lineTo(0.12, -0.21); c.closePath(); fill(c, '#5cb54d');
    c.beginPath(); c.moveTo(0.8, 0.48); c.lineTo(0.78, 0.74); c.moveTo(0.9, 0.46); c.lineTo(0.9, 0.64); line(c, '#5cb54d', 0.06);
  },
  frost(c, colors) {
    box(c, colors);
    c.beginPath(); c.moveTo(0.03, 0.1); c.lineTo(0.03, -0.1); c.quadraticCurveTo(0.03, -0.26, 0.2, -0.26); c.lineTo(0.8, -0.26); c.quadraticCurveTo(0.97, -0.26, 0.97, -0.1); c.lineTo(0.97, 0.1); c.quadraticCurveTo(0.8, 0.26, 0.64, 0.12); c.quadraticCurveTo(0.46, 0.3, 0.32, 0.13); c.quadraticCurveTo(0.16, 0.24, 0.03, 0.1); fill(c, '#ffffff');
    c.beginPath(); c.moveTo(0.08, 0.66); c.lineTo(0.92, 0.66); c.moveTo(0.5, 0.5); c.lineTo(0.5, 0.66); line(c, colors[1], 0.04);
  },
  palace(c, colors) {
    box(c, colors);
    c.beginPath(); c.roundRect(0.13, -0.12, 0.74, 0.52, 0.08); line(c, '#ffd23f', 0.05);
    c.beginPath(); c.moveTo(0.5, -0.02); c.lineTo(0.64, 0.14); c.lineTo(0.5, 0.3); c.lineTo(0.36, 0.14); c.closePath(); fill(c, '#ffd23f');
  },
  beach(c, colors) { // a parasol from above
    box(c, colors);
    for (let i = 0; i < 8; i += 1) { c.beginPath(); c.moveTo(0.5, 0.13); c.ellipse(0.5, 0.13, 0.36, 0.28, 0, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4); c.closePath(); fill(c, i % 2 ? '#ffffff' : '#ff6b6b'); }
    disc(c, 0.5, 0.13, 0.05); fill(c, INK);
  },
};

/** Small things on the ground, so each map feels like a place. Never in the way of what matters. */
const DETAILS = {
  candy: (c, n) => { c.beginPath(); c.moveTo(0.3, 0.3); c.lineTo(0.42, 0.36); line(c, ['#ff9cc0', '#9fd4ff', '#ffd98a'][n % 3], 0.07); c.beginPath(); c.moveTo(0.64, 0.7); c.lineTo(0.7, 0.6); line(c, ['#b9ecc3', '#ff9cc0', '#d6bcff'][n % 3], 0.07); },
  corn: (c) => { c.beginPath(); for (const x of [0.3, 0.46, 0.6]) { c.moveTo(x, 0.7); c.lineTo(x + 0.08, 0.5); } line(c, '#b98d45', 0.05); },
  jungle: (c) => { c.beginPath(); for (const x of [0.3, 0.46, 0.6]) { c.moveTo(x, 0.7); c.lineTo(x + 0.06, 0.52); } line(c, '#639443', 0.05); },
  beach: (c, n) => { disc(c, 0.4, 0.5, 0.07, 0.05); fill(c, ['#ffffff', '#ffb3a8', '#e0c68a'][n % 3]); },
  factory: (c) => { for (const [x, y] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) { disc(c, x, y, 0.04); fill(c, '#8b95a6'); } },
  moon: (c, n) => { const r = 0.14 + (n % 3) * 0.06; disc(c, 0.5, 0.52, r, r * 0.75); fill(c, '#666d94'); disc(c, 0.5, 0.56, r * 0.85, r * 0.55); fill(c, '#7177a0'); },
};

/** Jungle grass, as high as corn. */
function grass(c) {
  c.beginPath(); for (const [x, lean, h] of [[0.12, -0.08, 0.9], [0.3, 0.06, 1.1], [0.46, -0.05, 1.0], [0.62, 0.08, 1.15], [0.78, -0.04, 0.95], [0.92, 0.06, 0.9]]) { c.moveTo(x, 0.98); c.quadraticCurveTo(x, 0.98 - h * 0.6, x + lean * 2, 0.98 - h); }
  line(c, '#2f6f35', 0.15); line(c, '#4fa04a', 0.08);
}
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
  const block = [...theme.block, theme.gem];
  /** Iron bands show which boxes take three hits. */
  const tough = (broken) => (c) => {
    BLOCKS[theme.kind](c, block);
    c.beginPath(); c.roundRect(0.06, -0.19, 0.88, 0.66, 0.12); line(c, INK, 0.13); line(c, '#b9c6dd', 0.07);
    for (const [x, y] of [[0.1, -0.15], [0.9, -0.15], [0.1, 0.43], [0.9, 0.43]]) { disc(c, x, y, 0.07); fill(c, '#eef3fb'); line(c, INK, 0.03); }
    cracks(c, 0, broken);
  };
  return {
    x: paint((c) => BLOCKS[theme.kind](c, block)),
    3: paint(tough(0)),
    2: paint(tough(1)),
    1: paint(tough(2)),
    b: paint(bricks),
    '#': paint((c) => WALLS[map](c, theme.wall)),
    corn: paint(map === 'jungle' ? grass : stalks),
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
const arcOf = (s) => (s.roll ? 0 : s.pierce ? 3 + 0.38 * Math.hypot(s.x - s.fx, s.y - s.fy) : s.rocket ? 1.9 + 0.3 * Math.hypot(s.x - s.fx, s.y - s.fy) : 0.7 + 0.24 * Math.hypot(s.x - s.fx, s.y - s.fy));
/** Where a shot shows after the part `k` of its way: on the ground, and lifted into the air. */
function along(s, k) {
  const x = s.fx + (s.x - s.fx) * k + 0.5;
  const ground = s.fy + (s.y - s.fy) * k + 0.5;
  return { x, ground, y: ground - Math.sin(k * Math.PI) * arcOf(s) - (s.hop || s.roll ? 0 : LIFT * (1 - k)) };
}
const partOf = (s) => 1 - Math.max(0, s.left) / s.time;

function shotShadow(c, s) {
  const k = partOf(s);
  if (k < 0) return;
  const { x, ground, y } = along(s, k);
  const r = Math.max(0.14, 0.3 - (ground - y) * 0.03);
  disc(c, x, ground + 0.2, r, r * 0.45); fill(c, '#12305a59');
}

function shot(c, s, t, teams) {
  const k = partOf(s);
  if (k < 0) return; // one of three, still in the barrel
  const { x, y } = along(s, k);
  const color = s.cold ? '#d8f6ff' : '#9fdcff';
  for (let n = 1; n <= (s.rocket ? 7 : 4); n += 1) { // drops behind it
    const back = k - n * (s.rocket ? 0.035 : 0.05);
    if (back < 0) break;
    const p = along(s, back);
    disc(c, p.x + Math.sin(n * 9 + t * 20) * 0.05, p.y, 0.13 - n * 0.013); fill(c, n % 2 ? color : '#ffffff');
  }
  c.save();
  c.translate(x, y);
  if (s.rocket) {
    const next = along(s, Math.min(1, k + 0.02));
    const last = along(s, Math.max(0, k - 0.02));
    c.rotate(Math.atan2(next.y - last.y, next.x - last.x));
    rocket(c, 0.6 + Math.sin(t * 50) * 0.4);
    disc(c, -0.08, 0.02, 0.08); fill(c, colorOf(s.owner, teams)); line(c, INK, 0.025);
  } else if (s.roll) {
    c.rotate(k * Math.hypot(s.x - s.fx, s.y - s.fy) * 2.6 * (s.x < s.fx ? -1 : 1));
    ball(c, 0.36, s.cold ? '#8fd9ff' : '#2a6fd0'); disc(c, 0, 0, 0.13); fill(c, colorOf(s.owner, teams)); line(c, INK, 0.035);
    for (const a of [0, 2.1, 4.2]) { disc(c, Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.045); fill(c, INK); }
  } else if (s.pierce) {
    c.scale(1.25, 1.25); ball(c, 0.32, s.cold ? '#8fd9ff' : '#2a6fd0');
    for (let i = 0; i < 6; i += 1) { const a = i * Math.PI / 3 + t * 3; disc(c, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.05); fill(c, '#ffd23f'); line(c, INK, 0.025); }
    disc(c, 0, 0.02, 0.11); fill(c, colorOf(s.owner, teams));
  } else {
    const wobble = Math.sin(t * 26 + s.id) * 0.09;
    c.scale(1 + wobble, 1 - wobble);
    ball(c, 0.27, s.cold ? '#8fd9ff' : undefined);
    disc(c, 0, 0.03, 0.09); fill(c, colorOf(s.owner, teams)); // whose it is
  }
  c.restore();
}

const isTall = (c) => c === '#' || c === 'T' || isBox(c);
/** Marks the cells that are about to get wet, on the floor or on top of a block. */
function wetSoon(c, scene, place, color, strong) {
  c.fillStyle = color;
  for (const { x, y } of splashOf(scene, place)) {
    const i = y * scene.size + x;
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

/** Your own aim: how far you reach, the way through the air, and what will get wet. aim: { range, places, ready } */
function aiming(c, scene, me, { range, places, ready }, color, t) {
  const tint = ready ? '#ffffff' : '#ffb3a8';
  c.setLineDash([0.16, 0.2]);
  c.lineDashOffset = 0;
  disc(c, me.x + 0.5, me.y + 0.5, range + 0.5); line(c, '#ffffff66', 0.05);
  c.setLineDash([]);
  for (const p of places) {
    wetSoon(c, scene, p, ready ? color : '#8a94ab', 0.36);
    const way = { ...p, fx: me.x, fy: me.y };
    const dots = Math.max(5, Math.round(p.roll ? Math.hypot(p.x - me.x, p.y - me.y) * 2 : arcOf(way) * 3));
    for (let n = 0; n < dots; n += 1) {
      const at = along(way, (n + (ready ? (t * 1.6) % 1 : 0.5)) / dots);
      disc(c, at.x, at.y, 0.085); fill(c, INK); disc(c, at.x, at.y, 0.055); fill(c, tint);
    }
    disc(c, p.x + 0.5, p.y + 0.5, 0.36, 0.29); line(c, INK, 0.14); line(c, tint, 0.07);
  }
}

/** p: x, y, dir, moving, gun, aim, safe, cold */
const GROWN = 1.22; // on the board: a player is about as wide as a cell
const TUFTS = ['#ffffff', '#ffd23f', INK]; // tells team mates apart
const ANGLES = [Math.PI / 2, -Math.PI / 2, 0, Math.PI / 2, Math.PI]; // of DIRS
const facing = (a) => [2, 3, 4, 1][Math.round(((a + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2)) % 4];
function person(c, p, seat, { t, mine, teams, gone = 0, size = 1, kick = 0, loaded = 1 }) {
  const color = colorOf(seat, teams);
  const stepping = p.moving ? Math.sin(t * (p.cold ? 9 : 16)) : 0;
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
  c.translate(0, -gone * 1.4);
  const [dx, dy] = DIRS[pointing ? facing(p.aim) : p.dir];
  const bob = -Math.abs(stepping) * 0.04;
  const arm = () => {
    if (!p.gun) return;
    c.save();
    c.translate(Math.cos(angle) * (0.24 - kick * 0.16), 0.12 + bob + Math.sin(angle) * (0.12 - kick * 0.1));
    c.rotate(angle);
    if (Math.cos(angle) < -0.01) c.scale(1, -1);
    c.rotate(-kick * 0.35);
    c.scale(0.86, 0.86);
    GUN_ART[p.gun](c);
    disc(c, 0, 0.06, 0.08); fill(c, '#ffffff'); line(c, INK, 0.035);
    c.restore();
  };
  for (const s of [-1, 1]) { disc(c, s * 0.12, 0.33 - Math.max(0, s * stepping) * 0.09, 0.11, 0.08); fill(c, INK); }
  if (dy < 0) arm();
  // body
  c.beginPath(); c.roundRect(-0.2, 0.0 + bob, 0.4, 0.3, 0.13); fill(c, color); line(c, INK, 0.04);
  for (const s of p.gun ? [dx > 0 ? -1 : 1] : [-1, 1]) { disc(c, s * 0.23, 0.13 + bob + s * stepping * 0.05, 0.07); fill(c, '#ffffff'); line(c, INK, 0.035); }
  // hood and face
  disc(c, 0, -0.22 + bob, 0.36, 0.33); fill(c, color); line(c, INK, 0.045);
  if (!p.hat) { disc(c, 0, -0.55 + bob, 0.075); fill(c, TUFTS[teams ? seat % 3 : 0]); line(c, INK, 0.035); }
  if (dy >= 0) {
    disc(c, dx * 0.1, -0.17 + bob, 0.25, 0.21); fill(c, '#ffe6cc');
    for (const s of [-1, 1]) {
      disc(c, dx * 0.16 + s * 0.1, -0.18 + bob, 0.035, 0.06); fill(c, INK);
      disc(c, dx * 0.16 + s * 0.17, -0.09 + bob, 0.04, 0.025); fill(c, '#ff9c9c');
    }
  } else {
    c.beginPath(); c.arc(0, -0.2 + bob, 0.2, 0.25 * Math.PI, 0.75 * Math.PI); line(c, '#ffffff70', 0.04);
  }
  if (p.hat === 'crown') { c.save(); c.translate(0, -0.56 + bob); c.scale(0.8, 0.8); crown(c); c.restore(); }
  if (p.hat === 'baron') { // a top hat, and a moustache to go with it
    disc(c, 0, -0.47 + bob, 0.36, 0.08); fill(c, '#2b2333'); line(c, INK, 0.035);
    c.beginPath(); c.roundRect(-0.22, -0.86 + bob, 0.44, 0.4, 0.05); fill(c, '#2b2333'); line(c, INK, 0.035);
    c.fillStyle = '#e0a93f'; c.fillRect(-0.205, -0.58 + bob, 0.41, 0.08);
    if (dy >= 0) { c.beginPath(); for (const s of [-1, 1]) { c.moveTo(dx * 0.16, -0.1 + bob); c.quadraticCurveTo(dx * 0.16 + s * 0.12, -0.14 + bob, dx * 0.16 + s * 0.2, -0.02 + bob); } line(c, '#4a2c1a', 0.06); }
  }
  if (p.cold) { // icy until it wears off
    c.globalAlpha *= Math.min(0.55, (p.cold / COLD) * 1.4);
    disc(c, 0, -0.22 + bob, 0.37, 0.34); fill(c, '#a5e8ff');
    c.beginPath(); for (const x of [-0.2, 0, 0.2]) { c.moveTo(x, 0.02 + bob); c.lineTo(x, 0.14 + bob); } line(c, '#e9fbff', 0.07);
  }
  if (dy >= 0) { c.globalAlpha = 1 - gone; arm(); }
  c.restore();
}

/** The hearts above someone who has lost some. */
function hearts(c, p) {
  if (p.most > HEARTS) { // too many to draw them one by one
    const y = Math.max(-0.5, p.y - (p.king ? 0.8 : 0.62));
    card(c, p.x - 0.3, y, 1.6, 0.24, 0.1, '#0b1d3a');
    card(c, p.x - 0.25, y + 0.05, Math.max(0.1, 1.5 * p.hearts / p.most), 0.14, 0.07, '#ff5a6e');
    return;
  }
  const w = 0.25;
  for (let i = 0; i < HEARTS; i += 1) {
    const x = p.x + 0.5 + (i - (HEARTS - 1) / 2) * w;
    const y = Math.max(-0.5, p.y - (p.king ? 0.78 : 0.42));
    heartShape(c, x, y);
    line(c, '#0b1d3a', 0.08); fill(c, i < p.hearts ? '#ff5a6e' : '#54607c');
  }
}

function label(c, p, text, mine, size) {
  c.save();
  c.font = `700 0.32px ${FONT}`;
  const half = c.measureText(text).width / 2;
  c.translate(Math.max(half, Math.min(size - half, p.x + 0.5)), Math.max(-0.3, p.y - (p.hat ? 0.9 : p.hearts < p.most ? 0.72 : 0.5))); // never outside the frame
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
  c.translate(p.x + 0.5 + (p.x < 1 ? 0.85 : -0.85), p.y - 0.25);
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
  const y = below ? p.y + 1.25 : p.y - 1.5;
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
/** `hat`: 'crown' or 'baron', for people of the story. They stand a little lower, so it fits. */
export function drawAvatar(canvas, seat, teams = false, hat = '') {
  const c = canvas.getContext('2d');
  const k = canvas.width / (hat ? 1.4 : 1.12);
  c.setTransform(k, 0, 0, k, 0, 0);
  c.clearRect(0, 0, 2, 2);
  person(c, { x: hat ? 0.2 : 0.06, y: hat ? 0.42 : 0.14, dir: 3, moving: false, hat }, seat, { t: 0, mine: false, teams });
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
 * scene: map, size, grid, t, and in a game also teams, shots, blasts, players, names, seat, gone, rings, warn,
 * the `walls`, `roofs` and `cores` of the towers, the `chest`, the seat of the `king` (-1 for a free crown), how much those are `shaken`, the place `plan` where you would build,
 * your own `aim`, `loaded` from 0 to 1, `kicks` of the weapons that just went off,
 * effects, emotes, talks, whether to point out your own player,
 * `calm` for less movement, and `sunken` to show the pit around it
 */
export function drawBoard(c, given, px) {
  const scene = { walls: new Map(), roofs: new Map(), top: 0, ...given };
  const { map, size, grid, teams = false, t = 0, shots = [], blasts = [], players = [], names = [], seat = -1, gone = [], rings = 0, warn = false, effects = [], emotes = [], talks = [], aim = null, loaded = 1, kicks = [], point = false, calm = false, sunken = false, walls, roofs, cores = null, chest: chestHits = 0, king, shaken = [], plan = null, top, hats = [], boss = -1 } = scene;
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
      if (y > 0 && isTall(grid[i - size]) && !isTall(grid[i])) { c.fillStyle = '#2b3a5a26'; c.fillRect(x, y, 1, 0.16); }
      if (warn && ringOf(x, y, size) === rings) { c.fillStyle = `rgba(38, 128, 226, ${0.38 + Math.sin(t * 9) * 0.2})`; c.fillRect(x, y, 1.02, 1.02); }
      const belt = beltAt(scene, x, y);
      if (belt) arrows(c, x, y, belt, calm ? 0.25 : t);
    }
  }
  if (isCrown(map)) { // the hill: a golden carpet
    const m = (size - 1) / 2 - 1;
    card(c, m + 0.05, m + 0.05, 2.9, 2.9, 0.22, '#d9a520'); card(c, m + 0.16, m + 0.16, 2.68, 2.68, 0.16, '#b3263f');
    c.beginPath(); c.roundRect(m + 0.32, m + 0.32, 2.36, 2.36, 0.12); line(c, '#ffd23f', 0.05);
  }
  for (const layer of WATER) for (const b of blasts) water(c, b.i % size, Math.floor(b.i / size), b.sides, b.left, t, layer);

  for (const s of shots) wetSoon(c, scene, s, colorOf(s.owner, teams), 0.12 + 0.3 * Math.max(0, partOf(s)));
  for (const s of shots) shotShadow(c, s);

  const rows = Array.from({ length: size }, () => []);
  players.forEach((p, i) => {
    if (p && seen[i] && (p.alive || gone[i] < 1)) rows[Math.max(0, Math.min(size - 1, Math.round(p.y)))].push(() => person(c, { ...p, hat: hats[i] }, i, { t, teams, mine: i === seat, gone: p.alive ? 0 : gone[i], size: i === boss ? GROWN * 1.45 : GROWN, kick: kicks[i] ?? 0, loaded }));
  });
  for (const [i, { owner, hits, turret: gun }] of walls) {
    const [x, y] = [i % size, Math.floor(i / size)];
    rows[y].unshift(() => {
      c.save(); c.translate(x, y);
      if (gun) {
        const last = shots.find((s) => s.turret && s.fx === x && s.fy === y);
        const foe = last ?? players.filter((p, n) => p?.alive && seen[n] && n !== owner && !mates(scene, n, owner)).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
        turret(c, colorOf(owner, teams), hits, foe ? Math.atan2(foe.y - y, foe.x - x) : 0);
      } else brickWall(c, colorOf(owner, teams), hits);
      c.restore();
    });
  }
  if (chestHits) rows[(size - 1) / 2].unshift(() => { c.save(); c.translate((size - 1) / 2, (size - 1) / 2); chest(c, chestHits, calm ? 0 : t); c.restore(); });
  if (isSiege(map)) {
    for (const team of [0, 1]) {
      const row = team === top ? 2 : size - 2; // where its front stands
      const behind = players.some((p, i) => p?.alive && seen[i] && Math.abs(p.x - (size - 1) / 2) < 1.9 && Math.abs(p.y - row + 2) < 0.6); // nobody hides there
      rows[row].unshift(() => { c.save(); c.translate(size / 2, row + 1); c.globalAlpha = behind ? 0.55 : 1; tower(c, colorOf(team * (SEATS / 2), true), cores ? cores[team].hearts : SIEGE.hearts, calm ? 0 : t, shaken[team] ?? 0, !!cores); c.restore(); });
    }
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const art1 = art.sprites[grid[y * size + x]];
      if (!art1) continue;
      c.drawImage(art1, x, y - 0.75, 1, 1.75);
    }
    rows[y].forEach((draw) => draw());
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      if (ground[i] !== '%' || grid[i] === '~') continue;
      // Corn shakes for everybody, but only shows what is in it when that must be seen.
      const shaken = players.some((p) => p?.alive && p.moving && Math.round(p.x) === x && Math.round(p.y) === y);
      const clear = blasts.some((b) => b.i === i) || players.some((p, n) => seen[n] && p.alive && Math.hypot(p.x - x, p.y - y) < 0.9);
      c.globalAlpha = clear ? 0.45 : 1;
      c.drawImage(art.sprites.corn, x + (shaken ? Math.sin(t * 30) * 0.05 : 0), y - 0.75, 1, 1.75);
      c.globalAlpha = 1;
    }
  }
  for (const [i, { owner }] of roofs) { // above everyone, but whoever is under it still shows
    const [x, y] = [i % size, Math.floor(i / size)];
    c.save();
    c.globalAlpha = players.some((p, n) => p?.alive && seen[n] && Math.hypot(p.x - x, p.y - y) < 0.8) ? 0.55 : 1;
    c.translate(x, y - (grid[i] === 'C' ? 0.55 : 0));
    canopy(c, colorOf(owner, teams));
    c.restore();
  }
  if (isCrown(map) && king !== undefined) { // on the head of its king, or waiting in the middle
    const p = players[king];
    c.save();
    if (p?.alive) { c.translate(p.x + 0.5, p.y - 0.28); c.scale(1.15, 1.15); } else { c.translate(size / 2, size / 2 - 0.2 + (calm ? 0 : Math.sin(t * 3) * 0.1)); c.scale(1.8, 1.8); }
    crown(c);
    c.restore();
  }
  if (plan && !aim) {
    c.setLineDash([0.16, 0.12]);
    c.beginPath(); c.roundRect(plan.x + 0.08, plan.y + 0.08, 0.84, 0.84, 0.14); fill(c, '#ffffff26'); line(c, '#ffffffc0', 0.06);
    c.setLineDash([]);
  }
  if (aim && players[seat]?.alive) aiming(c, scene, players[seat], aim, colorOf(seat, teams), calm ? 0 : t);
  for (const s of shots) mark(c, s, colorOf(s.owner, teams));
  for (const s of shots) shot(c, s, t, teams);
  for (const e of effects) effect(c, e);
  players.forEach((p, i) => { if (p?.alive && seen[i] && p.hearts < p.most) hearts(c, { ...p, king: i === king }); });
  players.forEach((p, i) => { if (p?.alive && seen[i] && names[i] && !talks[i] && !(point && i === seat)) label(c, p, names[i], i === seat, size); });
  players.forEach((p, i) => { if (p?.alive && seen[i] && emotes[i]) emote(c, p, emotes[i]); });
  players.forEach((p, i) => { if (p?.alive && seen[i] && talks[i]) speech(c, p, talks[i], size); });
  if (point && players[seat]?.alive) pointer(c, players[seat], colorOf(seat, teams), t, size);
}
