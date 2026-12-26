// Tools for building things without image or model files: painted textures, materials, body shapes, weapons.
import * as THREE from '../vendor/three.js';

export const rand = (a, b) => a + Math.random() * (b - a);
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };

export function painted(w, h, draw, { repeat = null, color = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c);
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat); }
  return map;
}

/** Cloudy grey noise that repeats without a seam, from 0 to 1. */
export function noiseField(size, cells, layers = 4) {
  const out = new Float32Array(size * size);
  let strength = 0.5;
  for (let l = 0; l < layers; l += 1) {
    const n = cells * 2 ** l;
    const grid = Float32Array.from({ length: n * n }, Math.random);
    for (let y = 0; y < size; y += 1) {
      const gy = (y / size) * n;
      const y0 = Math.floor(gy);
      const ky = smooth(gy - y0);
      for (let x = 0; x < size; x += 1) {
        const gx = (x / size) * n;
        const x0 = Math.floor(gx);
        const kx = smooth(gx - x0);
        const at = (i, j) => grid[(j % n) * n + (i % n)];
        out[y * size + x] += strength * mix(mix(at(x0, y0), at(x0 + 1, y0), kx), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), kx), ky);
      }
    }
    strength /= 2;
  }
  return out;
}

export function paintNoise(ctx, w, h, field, size, low, high, contrast = 1) {
  const img = ctx.createImageData(w, h);
  const a = new THREE.Color(low).convertLinearToSRGB();
  const b = new THREE.Color(high).convertLinearToSRGB();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const n = field[Math.floor((y / h) * size) * size + Math.floor((x / w) * size)];
      const k = Math.max(0, Math.min(1, (n - 0.47) * contrast * 2 + 0.5 + rand(-0.05, 0.05)));
      const i = (y * w + x) * 4;
      img.data[i] = mix(a.r, b.r, k) * 255;
      img.data[i + 1] = mix(a.g, b.g, k) * 255;
      img.data[i + 2] = mix(a.b, b.b, k) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

let grain = null;
/** A fine bump for skin, metal and leather, so nothing looks like plastic. */
function grainMap() {
  grain ??= painted(256, 256, (c, w, h) => paintNoise(c, w, h, noiseField(256, 12), 256, '#444444', '#cccccc', 1.6), { repeat: [2, 2], color: false });
  return grain;
}

const kept = new Map();
/** One material for each look, shared by everyone who wears it. */
export function material(name, own = {}) {
  const looks = {
    skin: { color: '#a8694a', roughness: 0.62, bumpScale: 0.6 },
    skinDark: { color: '#5d3826', roughness: 0.56, bumpScale: 0.6 },
    skinPale: { color: '#c08e6e', roughness: 0.64, bumpScale: 0.6 },
    hair: { color: '#1d130d', roughness: 0.95, bumpScale: 3 },
    bronze: { color: '#b5803f', roughness: 0.36, metalness: 1, bumpScale: 1.2 },
    oldBronze: { color: '#7f6238', roughness: 0.52, metalness: 1, bumpScale: 1.8 },
    gold: { color: '#e3b04e', roughness: 0.24, metalness: 1, bumpScale: 0.6 },
    iron: { color: '#a3a6ab', roughness: 0.34, metalness: 1, bumpScale: 1.2 },
    dark: { color: '#3b3d42', roughness: 0.46, metalness: 0.9, bumpScale: 1.4 },
    leather: { color: '#4e2f1b', roughness: 0.78, bumpScale: 2 },
    wood: { color: '#6b4527', roughness: 0.82, bumpScale: 2.4 },
    red: { color: '#7d1713', roughness: 0.92, bumpScale: 1.6 },
    blue: { color: '#22466b', roughness: 0.92, bumpScale: 1.6 },
    purple: { color: '#451a57', roughness: 0.85, bumpScale: 1.4 },
    linen: { color: '#b8a88a', roughness: 0.96, bumpScale: 1.6 },
    white: { color: '#d8d0c0', roughness: 0.9, bumpScale: 1.4 },
    fur: { color: '#3a271a', roughness: 1, bumpScale: 5 },
    lion: { color: '#a5763f', roughness: 0.9, bumpScale: 2 },
    mane: { color: '#4b2a13', roughness: 1, bumpScale: 5 },
    bone: { color: '#d9cba8', roughness: 0.55, bumpScale: 0.8 },
    eye: { color: '#f0e8da', roughness: 0.25 },
    pupil: { color: '#100a06', roughness: 0.15 },
    ember: { color: '#201008', roughness: 0.6, emissive: '#ff6a1a', emissiveIntensity: 2.6 },
  };
  if (!kept.has(name)) kept.set(name, new THREE.MeshStandardMaterial({ bumpMap: grainMap(), side: THREE.DoubleSide, ...looks[name], ...own }));
  return kept.get(name);
}

// ---------- shapes ----------

export function mesh(geometry, look, at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, typeof look === 'string' ? material(look) : look);
  m.position.set(...at);
  m.rotation.set(...turn);
  m.scale.set(...scale);
  return m;
}
/** A round shape from [radius, height] pairs. */
export const turned = (profile, segments = 20, from = 0, length = Math.PI * 2) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments, from, length);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
export const rod = (top, bottom, h, segments = 12) => new THREE.CylinderGeometry(top, bottom, h, segments);

/** Pushes soft lumps out of a surface: muscles, brows, noses. Each lump is [x, y, z, radius, height]. */
export function sculpt(geometry, lumps) {
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    let push = 0;
    for (const [lx, ly, lz, r, h] of lumps) push += h * Math.exp(-((x - lx) ** 2 + (y - ly) ** 2 + (z - lz) ** 2) / (r * r));
    p.setXYZ(i, x + n.getX(i) * push, y + n.getY(i) * push, z + n.getZ(i) * push);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Turns a group of many small meshes into one mesh for each material. */
export function fuse(group) {
  group.updateMatrixWorld(true);
  const base = group.matrixWorld.clone().invert();
  const by = new Map();
  group.traverse((m) => {
    if (!m.isMesh) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g = g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(base, m.matrixWorld));
    if (!by.has(m.material)) by.set(m.material, []);
    by.get(m.material).push(g);
  });
  group.clear();
  for (const [look, list] of by) {
    const m = new THREE.Mesh(THREE.mergeGeometries(list), look);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

// ---------- weapons: the grip is at the middle, the blade points along +y, the flat side looks along z ----------

function blade(length, width, thick, { tip = 0.18, waist = 0, curve = 0 } = {}) {
  // A flat diamond along a line, so both edges catch the light.
  const rows = 14;
  const pos = [];
  const uv = [];
  const index = [];
  for (let i = 0; i <= rows; i += 1) {
    const k = i / rows;
    const y = k * length;
    const point = k > 1 - tip ? (1 - k) / tip : 1;
    const w = width * (1 - waist * Math.sin(k * Math.PI)) * Math.min(1, point ** 0.8);
    const x = curve * k * k;
    pos.push(x - w, y, 0, x, y, thick * Math.min(1, point + 0.1), x + w, y, 0, x, y, -thick * Math.min(1, point + 0.1));
    uv.push(0, k, 0.5, k, 1, k, 0.5, k);
    if (i < rows) for (let s = 0; s < 4; s += 1) { const a = i * 4 + s; const b = i * 4 + ((s + 1) % 4); index.push(a, b, a + 4, b, b + 4, a + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

const hilt = (g, metal = 'bronze') => g.add(
  mesh(rod(0.017, 0.02, 0.13), 'leather'), mesh(ball(0.028), metal, [0, -0.085, 0]), mesh(box(0.12, 0.025, 0.045), metal, [0, 0.075, 0]),
);
const shaft = (g, from, to, r = 0.017) => g.add(mesh(rod(r, r, to - from), 'wood', [0, (to + from) / 2, 0]));

const WEAPON_SHAPES = {
  sword(g) { hilt(g); g.add(mesh(blade(0.56, 0.032, 0.008, { waist: 0.18 }), 'iron', [0, 0.085, 0])); },
  dagger(g) { hilt(g); g.add(mesh(blade(0.36, 0.024, 0.007, { curve: 0.08 }), 'iron', [0, 0.085, 0])); },
  sica(g) { hilt(g); g.add(mesh(blade(0.5, 0.027, 0.007, { curve: 0.17 }), 'iron', [0, 0.085, 0])); },
  brand(g) { hilt(g, 'dark'); g.add(mesh(blade(0.58, 0.034, 0.009, { waist: 0.1 }), 'ember', [0, 0.085, 0])); },
  spear(g) { shaft(g, -0.75, 0.95); g.add(mesh(blade(0.27, 0.034, 0.011, { tip: 0.6 }), 'iron', [0, 0.95, 0]), mesh(rod(0.014, 0.026, 0.09), 'bronze', [0, 0.94, 0]), mesh(rod(0.02, 0.004, 0.09), 'iron', [0, -0.78, 0])); },
  axe(g) {
    shaft(g, -0.16, 0.62, 0.018);
    const s = new THREE.Shape();
    s.moveTo(0, -0.05); s.quadraticCurveTo(0.1, -0.06, 0.17, -0.15); s.quadraticCurveTo(0.23, 0, 0.17, 0.13); s.quadraticCurveTo(0.1, 0.05, 0, 0.05); s.lineTo(-0.06, 0.03); s.lineTo(-0.06, -0.03);
    g.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 }), 'iron', [0, 0.54, -0.008]));
  },
  trident(g) {
    shaft(g, -0.75, 0.86);
    g.add(mesh(box(0.2, 0.03, 0.022), 'iron', [0, 0.87, 0]), mesh(blade(0.32, 0.016, 0.01, { tip: 0.4 }), 'iron', [0, 0.87, 0]));
    for (const x of [-0.09, 0.09]) g.add(mesh(blade(0.27, 0.014, 0.009, { tip: 0.4 }), 'iron', [x, 0.87, 0]));
  },
  falx(g) { shaft(g, -0.28, 0.32, 0.019); g.add(mesh(rod(0.024, 0.024, 0.06), 'bronze', [0, 0.32, 0]), mesh(blade(0.66, 0.034, 0.009, { curve: 0.3 }), 'iron', [0, 0.33, 0])); },
  hammer(g) {
    shaft(g, -0.3, 0.75, 0.022);
    g.add(mesh(box(0.34, 0.17, 0.17), 'dark', [0, 0.76, 0]), mesh(box(0.05, 0.2, 0.2), 'iron', [0.17, 0.76, 0]), mesh(box(0.05, 0.2, 0.2), 'iron', [-0.17, 0.76, 0]), mesh(rod(0.03, 0.03, 0.24), 'bronze', [0, 0.76, 0]));
  },
  bow(g) {
    const arc = new THREE.TorusGeometry(0.62, 0.014, 6, 24, 1.9);
    g.add(mesh(arc, 'wood', [0, 0, -0.5], [0, Math.PI / 2, -0.95 + Math.PI / 2 - Math.PI / 2]), mesh(rod(0.022, 0.022, 0.16), 'leather', [0, 0, 0.12]));
  },
  net(g) {
    const rope = material('linen');
    for (let i = 0; i < 7; i += 1) g.add(mesh(new THREE.TorusGeometry(rand(0.05, 0.13), 0.006, 4, 12), rope, [rand(-0.05, 0.05), rand(-0.3, -0.02), rand(-0.05, 0.05)], [rand(0, 3), rand(0, 3), 0]));
  },
  fist(g) { g.add(mesh(new THREE.TorusGeometry(0.045, 0.018, 6, 14), 'leather', [0, 0.02, 0], [Math.PI / 2, 0, 0])); for (const x of [-0.03, 0, 0.03]) g.add(mesh(new THREE.ConeGeometry(0.012, 0.035, 6), 'iron', [x, 0.05, 0.035], [1, 0, 0])); },
};
export const REACH = { sword: 0.64, dagger: 0.44, sica: 0.58, brand: 0.66, spear: 1.2, axe: 0.62, trident: 1.18, falx: 0.95, hammer: 0.8, bow: 0.3, net: 0.1, fist: 0.08 };
/** What the player's weapons look like: right hand, left hand. */
export const PLAYER_KIT = {
  sword: ['sword'], spear: ['spear'], axe: ['axe'], daggers: ['dagger', 'dagger'], trident: ['trident'], brand: ['brand'], falx: ['falx'], hammer: ['hammer'],
};

export function makeWeapon(kind) {
  const g = new THREE.Group();
  WEAPON_SHAPES[kind](g);
  return fuse(g);
}

/** Shields look along +z, with the grip at the middle. */
export function makeShield(kind) {
  const g = new THREE.Group();
  if (kind === 'scutum') {
    const face = painted(256, 384, (c, w, h) => {
      c.fillStyle = '#6d1512'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c8973f'; c.lineWidth = 12; c.strokeRect(10, 10, w - 20, h - 20);
      c.translate(w / 2, h / 2);
      c.fillStyle = '#c8973f';
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        c.save(); c.scale(sx, sy);
        for (let i = 0; i < 4; i += 1) { c.beginPath(); c.ellipse(34 + i * 13, 34 + i * 26, 8, 36, -0.6 - i * 0.12, 0, 7); c.fill(); }
        c.restore();
      }
      for (let i = 0; i < 70; i += 1) { c.strokeStyle = `rgba(20,8,4,${rand(0.1, 0.5)})`; c.lineWidth = rand(0.5, 2.5); const x = rand(-128, 128); const y = rand(-192, 192); c.beginPath(); c.moveTo(x, y); c.lineTo(x + rand(-34, 34), y + rand(-34, 34)); c.stroke(); }
    });
    const curve = new THREE.CylinderGeometry(0.5, 0.5, 0.98, 18, 1, true, -0.66, 1.32);
    g.add(mesh(curve, new THREE.MeshStandardMaterial({ map: face, roughness: 0.6, side: THREE.DoubleSide }), [0, -0.05, -0.42]));
    for (const y of [-0.54, 0.44]) g.add(mesh(new THREE.TorusGeometry(0.5, 0.012, 6, 18, 1.32), 'bronze', [0, y, -0.42], [Math.PI / 2, 0, Math.PI / 2 - 0.66]));
    g.add(mesh(ball(0.085), 'bronze', [0, -0.05, 0.08], [0, 0, 0], [1, 1, 0.75]));
  } else if (kind === 'square') {
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.52, 14, 1, true, -0.5, 1), 'red', [0, 0, -0.44]), mesh(box(0.5, 0.03, 0.05), 'bronze', [0, 0.26, 0]), mesh(box(0.5, 0.03, 0.05), 'bronze', [0, -0.26, 0]), mesh(ball(0.07), 'bronze', [0, 0, 0.06]));
  } else {
    const gold = kind === 'royal';
    const r = kind === 'round' || gold ? 0.36 : 0.27;
    const look = gold ? 'gold' : kind === 'round' ? 'oldBronze' : 'wood';
    const dish = turned([[0, 0.09], [r * 0.45, 0.08], [r * 0.85, 0.035], [r, 0]], 28);
    g.add(mesh(dish, look, [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.TorusGeometry(r, 0.016, 8, 32), gold ? 'purple' : 'bronze'), mesh(ball(0.06), gold ? 'gold' : 'bronze', [0, 0, 0.09]));
    if (kind !== 'buckler') g.add(mesh(new THREE.TorusGeometry(r * 0.62, 0.01, 6, 28), gold ? 'iron' : 'bronze', [0, 0, 0.062]));
  }
  return fuse(g);
}
