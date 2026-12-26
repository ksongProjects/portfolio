// The Colosseum: sand, walls, seats, crowd, the king's box, sky and light. Metres; the king sits towards -z.
import * as THREE from '../vendor/three.js';
import { box, mesh, mix, material, noiseField, painted, paintNoise, rand, rod, ball, turned, fuse } from './craft.js';

export const WALL = 15.2; // radius of the inner wall
const PODIUM = 3.5; // height of the wall
export const KING = new THREE.Vector3(0, PODIUM + 0.9, -WALL - 3);
const TIERS = [{ rows: 7, gap: 1.5 }, { rows: 9, gap: 2 }, { rows: 8, gap: 0 }];
const DEPTH = 0.95;
const RISE = 0.62;
const AISLES = 16;

// Five floors share one light. The tower turns through these for ever.
const SKIES = [
  { name: 'morning', sun: [0.5, 0.62, 0.45], light: '#fff0d6', power: 3.6, top: '#2f6fb8', low: '#cfe0ea', ground: '#b39a74', fill: 0.9, fog: '#cdbfa4', cloud: 0.35, exposure: 0.86 },
  { name: 'golden hour', sun: [-0.72, 0.3, 0.35], light: '#ffb765', power: 4, top: '#38507e', low: '#f0b27a', ground: '#a87a4e', fill: 0.75, fog: '#d29b68', cloud: 0.45, exposure: 0.92 },
  { name: 'storm', sun: [0.2, 0.8, -0.3], light: '#c3cfdd', power: 1.7, top: '#39434f', low: '#7d8890', ground: '#6f675b', fill: 1.1, fog: '#7a7f80', cloud: 0.95, exposure: 0.95 },
  { name: 'dusk', sun: [0.75, 0.16, -0.5], light: '#ff7a48', power: 2.8, top: '#1c1f4a', low: '#d0607a', ground: '#6b4650', fill: 0.7, fog: '#7d4a56', cloud: 0.5, exposure: 1, fire: 0.7 },
  { name: 'night', sun: [-0.35, 0.7, 0.4], light: '#8fa9e0', power: 1.2, top: '#060a18', low: '#1b2743', ground: '#3a3130', fill: 0.42, fog: '#161a26', cloud: 0.4, exposure: 1.15, fire: 1, stars: 1 },
  { name: 'blood moon', sun: [0.3, 0.55, -0.6], light: '#ff5a3c', power: 1.9, top: '#14040a', low: '#5a1418', ground: '#40201c', fill: 0.5, fog: '#35110f', cloud: 0.7, exposure: 1.1, fire: 1, stars: 0.5 },
];
export const skyOf = (floor) => SKIES[Math.floor((floor - 1) / 5) % SKIES.length];

function makeSky() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, light: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, cloud: { value: 0 }, stars: { value: 0 }, time: { value: 0 } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 d; uniform vec3 top, low, light, sun; uniform float cloud, stars, time;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main() {
        vec3 v = normalize(d);
        float h = max(v.y, 0.0);
        vec3 c = mix(low, top, pow(h, 0.55));
        float s = max(dot(v, normalize(sun)), 0.0);
        c += light * (pow(s, 1800.0) * 14.0 + pow(s, 60.0) * 0.35 + pow(s, 6.0) * 0.14);
        if (stars > 0.0) { vec2 g = v.xz / (v.y + 0.3) * 90.0; float r = hash(floor(g)); c += stars * step(0.985, r) * smoothstep(0.45, 0.0, length(fract(g) - 0.5)) * (0.4 + r); }
        vec2 p = v.xz / (h + 0.18) * 1.6 + time * 0.006;
        float n = smoothstep(0.78 - cloud * 0.55, 1.05 - cloud * 0.35, fbm(p) + 0.12);
        vec3 lit = mix(low * 0.75, mix(low, light, 0.45) * 1.05, smoothstep(0.35, 0.75, fbm(p + sun.xz * 0.22)));
        c = mix(c, lit, n * smoothstep(0.02, 0.22, h) * 0.9);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

function stoneMaps() {
  const field = noiseField(256, 6, 5);
  const draw = (low, high, line) => (c, w, h) => {
    paintNoise(c, w, h, field, 256, low, high, 1.5);
    for (let row = 0; row < 6; row += 1) {
      for (let i = 0; i < 4; i += 1) {
        const x = ((i + (row % 2) / 2) * w) / 4;
        const y = (row * h) / 6;
        c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,210' : '40,25,12'},${rand(0, 0.12)})`;
        c.fillRect(x, y, w / 4, h / 6);
        c.fillStyle = line;
        c.fillRect(x, y, 3, h / 6);
      }
      c.fillStyle = line;
      c.fillRect(0, (row * h) / 6, w, 3);
    }
    for (let i = 0; i < 260; i += 1) { c.fillStyle = `rgba(35,22,12,${rand(0.1, 0.45)})`; c.beginPath(); c.ellipse(rand(0, w), rand(0, h), rand(1, 7), rand(0.7, 2), 0, 0, 7); c.fill(); }
  };
  return {
    map: painted(512, 512, draw('#8d7658', '#cbb893', 'rgba(50,34,20,.55)'), { repeat: [1, 1] }),
    bumpMap: painted(512, 512, draw('#777777', '#dddddd', 'rgba(0,0,0,.9)'), { repeat: [1, 1], color: false }),
  };
}

/** Sets how often a texture repeats without touching other users of it. */
function tiled(maps, x, y, own = {}) {
  const copy = (t) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
  return new THREE.MeshStandardMaterial({ map: copy(maps.map), bumpMap: copy(maps.bumpMap), bumpScale: 3, roughness: 0.94, side: THREE.DoubleSide, ...own });
}

function buildSand() {
  const field = noiseField(256, 4, 6);
  const paint = (low, high, marks) => (c, w, h) => {
    paintNoise(c, w, h, field, 256, low, high, 1.3);
    if (marks) {
      for (let i = 0; i < 900; i += 1) { // footprints and scuffs
        c.strokeStyle = `rgba(${Math.random() < 0.5 ? '70,45,25' : '240,215,170'},${rand(0.04, 0.16)})`;
        c.lineWidth = rand(1, 4);
        const x = rand(0, w); const y = rand(0, h); const a = rand(0, 7);
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14, x + Math.cos(a + 0.6) * rand(12, 34), y + Math.sin(a + 0.6) * rand(12, 34)); c.stroke();
      }
      for (let i = 0; i < 16; i += 1) { // old blood
        const x = rand(w * 0.15, w * 0.85); const y = rand(h * 0.15, h * 0.85);
        for (let n = 0; n < 14; n += 1) { c.fillStyle = `rgba(74,18,10,${rand(0.03, 0.13)})`; c.beginPath(); c.ellipse(x + rand(-24, 24), y + rand(-24, 24), rand(3, 20), rand(3, 14), rand(0, 3), 0, 7); c.fill(); }
      }
    }
  };
  const look = new THREE.MeshStandardMaterial({
    map: painted(1024, 1024, paint('#a07a4c', '#d3af78', true)),
    bumpMap: painted(512, 512, paint('#555555', '#dddddd', false), { repeat: [7, 7], color: false }), bumpScale: 5, roughness: 1,
  });
  const floor = mesh(new THREE.CircleGeometry(WALL + 0.1, 96), look, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  floor.receiveShadow = true;
  return floor;
}

function buildBowl(group) {
  const stone = stoneMaps();
  const wall = tiled(stone, 26, 1.1);
  const podium = mesh(new THREE.CylinderGeometry(WALL, WALL, PODIUM, 128, 1, true), wall, [0, PODIUM / 2, 0]);
  const band = painted(64, 256, (c, w, h) => {
    c.fillStyle = '#6b1a14'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#c59a4a'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14);
    c.strokeStyle = '#c59a4a'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 190); c.lineTo(0, 70); c.lineTo(46, 70); c.lineTo(46, 150); c.lineTo(23, 150); c.lineTo(23, 110); c.stroke();
    c.beginPath(); c.moveTo(0, 190); c.lineTo(64, 190); c.stroke();
  }, { repeat: [150, 1] });
  group.add(podium,
    mesh(new THREE.CylinderGeometry(WALL - 0.03, WALL - 0.03, 0.42, 128, 1, true), new THREE.MeshStandardMaterial({ map: band, roughness: 0.8, side: THREE.DoubleSide }), [0, PODIUM - 0.62, 0]),
    mesh(turned([[WALL - 0.16, PODIUM - 0.2], [WALL - 0.22, PODIUM], [WALL - 0.16, PODIUM + 0.14], [WALL + 1.6, PODIUM + 0.14]], 128), tiled(stone, 40, 0.3)),
    mesh(turned([[WALL - 0.02, 0], [WALL - 0.16, 0.02], [WALL - 0.14, 0.4], [WALL - 0.02, 0.5]], 128), tiled(stone, 40, 0.2)));
  // A bronze rail keeps the lions out of the front row.
  for (const y of [0.5, 0.85]) group.add(mesh(new THREE.TorusGeometry(WALL + 0.1, 0.03, 6, 128), 'oldBronze', [0, PODIUM + y, 0], [Math.PI / 2, 0, 0]));
  const posts = new THREE.InstancedMesh(rod(0.03, 0.03, 0.8, 6), material('oldBronze'), 96);
  const spot = new THREE.Object3D();
  for (let i = 0; i < 96; i += 1) { const a = (i / 96) * Math.PI * 2; spot.position.set(Math.cos(a) * (WALL + 0.1), PODIUM + 0.5, Math.sin(a) * (WALL + 0.1)); spot.updateMatrix(); posts.setMatrixAt(i, spot.matrix); }
  group.add(posts);

  // Rows of seats, seen as steps.
  const seats = [];
  const profile = [[WALL + 1.6, PODIUM + 0.14]];
  let r = WALL + 1.6;
  let y = PODIUM + 0.14;
  for (const { rows, gap } of TIERS) {
    for (let i = 0; i < rows; i += 1) {
      y += RISE;
      profile.push([r, y], [r + DEPTH, y]);
      seats.push([r + 0.42, y]);
      r += DEPTH;
    }
    if (gap) { y += gap; profile.push([r, y], [r + 1.3, y]); r += 1.3; }
  }
  const steps = turned(profile, 128).toNonIndexed();
  steps.computeVertexNormals();
  group.add(mesh(steps, tiled(stone, 60, 9, { color: '#d8ccb4' })));

  // Stairs between the blocks and dark doorways under each upper tier.
  const dark = new THREE.MeshBasicMaterial({ color: '#0d0906' });
  const stair = tiled(stone, 1, 6, { color: '#f1e6cf' });
  let from = WALL + 1.6;
  let height = PODIUM + 0.14;
  for (const { rows, gap } of TIERS) {
    const run = rows * DEPTH;
    const up = rows * RISE;
    for (let i = 0; i < AISLES; i += 1) {
      const a = ((i + 0.5) / AISLES) * Math.PI * 2;
      const g = new THREE.Group();
      g.rotation.y = -a;
      g.add(mesh(new THREE.PlaneGeometry(Math.hypot(run, up), 1), stair, [from + run / 2, height + up / 2 + 0.34, 0], [-Math.PI / 2, -Math.atan2(up, run), 0]));
      if (gap) {
        const d = new THREE.Shape();
        d.moveTo(-0.6, 0); d.lineTo(-0.6, 1.1); d.absarc(0, 1.1, 0.6, Math.PI, 0, true); d.lineTo(0.6, 0);
        g.add(mesh(new THREE.ExtrudeGeometry(d, { depth: 0.02, bevelEnabled: false, curveSegments: 10 }), dark, [from + run - 0.04, height + up, 0], [0, -Math.PI / 2, 0]));
      }
      group.add(g);
    }
    from += run + (gap ? 1.3 : 0);
    height += up + gap;
  }

  // The gallery on top: arches all the way round, and masts for the sun sails.
  const count = 72;
  const wide = (2 * Math.PI * r) / count;
  const arch = new THREE.Shape();
  arch.moveTo(-wide / 2, 0); arch.lineTo(-wide / 2, 6.6); arch.lineTo(wide / 2, 6.6); arch.lineTo(wide / 2, 0); arch.lineTo(wide * 0.3, 0);
  arch.lineTo(wide * 0.3, 3.6); arch.absarc(0, 3.6, wide * 0.3, 0, Math.PI, false); arch.lineTo(-wide * 0.3, 0);
  const archShape = new THREE.ExtrudeGeometry(arch, { depth: 1.1, bevelEnabled: false, curveSegments: 10 });
  const arches = new THREE.InstancedMesh(archShape, tiled(stone, 0.22, 0.22), count);
  const columns = new THREE.InstancedMesh(turned([[0.42, 0], [0.42, 0.25], [0.3, 0.35], [0.26, 5.4], [0.3, 5.5], [0.44, 5.9], [0.44, 6.1]], 12), tiled(stone, 1, 2, { color: '#efe5d2' }), count);
  const masts = new THREE.InstancedMesh(rod(0.06, 0.1, 9, 6), material('wood'), count);
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    spot.rotation.set(0, -a - Math.PI / 2, 0);
    spot.position.set(Math.cos(a) * r, y, Math.sin(a) * r); spot.updateMatrix(); arches.setMatrixAt(i, spot.matrix);
    const b = a + Math.PI / count;
    spot.position.set(Math.cos(b) * (r - 0.35), y, Math.sin(b) * (r - 0.35)); spot.updateMatrix(); columns.setMatrixAt(i, spot.matrix);
    spot.position.set(Math.cos(b) * (r + 0.5), y + 9.5, Math.sin(b) * (r + 0.5)); spot.updateMatrix(); masts.setMatrixAt(i, spot.matrix);
  }
  group.add(arches, columns, masts,
    mesh(turned([[r - 0.6, y + 6.6], [r - 0.8, y + 6.8], [r - 0.8, y + 7.3], [r + 1.6, y + 7.4], [r + 1.6, y]], 96), tiled(stone, 60, 1)),
    mesh(new THREE.CylinderGeometry(r + 1.2, r + 1.2, 7, 96, 1, true), dark, [0, y + 3.4, 0]));

  // Sun sails, striped, reaching in from the masts.
  const cloth = painted(256, 64, (c, w, h) => { for (let i = 0; i < 8; i += 1) { c.fillStyle = i % 2 ? '#7a1e18' : '#cdb88c'; c.fillRect((i * w) / 8, 0, w / 8 + 1, h); } }, { repeat: [1, 1] });
  const sail = new THREE.MeshStandardMaterial({ map: cloth, roughness: 1, side: THREE.DoubleSide, emissive: '#5a3a22', emissiveIntensity: 0.25 });
  for (let i = 0; i < 24; i += 1) {
    if (i % 6 === 2) continue; // gaps for the sun
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 0.94) / 24) * Math.PI * 2;
    const rows = 7;
    const pos = [];
    const uv = [];
    const index = [];
    for (let n = 0; n <= rows; n += 1) {
      const k = n / rows;
      const d = mix(r + 0.4, r - 14, k);
      const top = y + 13 - k * 3.4 - Math.sin(k * Math.PI) * 1.6;
      for (const [m, a] of [a0, (a0 + a1) / 2, a1].entries()) { pos.push(Math.cos(a) * d, top - (m === 1 ? 0.5 : 0), Math.sin(a) * d); uv.push(m / 2, k); }
      if (n < rows) for (let m = 0; m < 2; m += 1) { const p = n * 3 + m; index.push(p, p + 1, p + 3, p + 1, p + 4, p + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    g.computeVertexNormals();
    group.add(mesh(g, sail));
  }
  return seats;
}

/** Barred gates in the wall. Fighters come from under the king; you come from the other side. */
function buildGates(group) {
  const dark = new THREE.MeshBasicMaterial({ color: '#070504' });
  for (const [i, a] of [-Math.PI / 2, Math.PI / 2, 0, Math.PI].entries()) {
    const w = i < 2 ? 1.5 : 1;
    const g = new THREE.Group();
    const hole = new THREE.Shape();
    hole.moveTo(-w, 0); hole.lineTo(-w, 1.5); hole.absarc(0, 1.5, w, Math.PI, 0, true); hole.lineTo(w, 0);
    const frame = new THREE.Shape();
    const o = w + 0.32;
    frame.moveTo(-o, 0); frame.lineTo(-o, 1.5); frame.absarc(0, 1.5, o, Math.PI, 0, true); frame.lineTo(o, 0); frame.lineTo(w, 0); frame.lineTo(w, 1.5); frame.absarc(0, 1.5, w, 0, Math.PI, false); frame.lineTo(-w, 0);
    const trim = new THREE.Group();
    trim.add(mesh(new THREE.ExtrudeGeometry(frame, { depth: 0.36, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 16 }), 'linen', [0, 0, -0.1]));
    for (let x = -w + 0.2; x < w; x += 0.3) trim.add(mesh(rod(0.03, 0.03, 1.45 + Math.sqrt(w * w - x * x), 6), 'dark', [x, (1.45 + Math.sqrt(w * w - x * x)) / 2, 0.08]));
    for (const y of [0.6, 1.3]) trim.add(mesh(box(w * 2, 0.06, 0.05), 'dark', [0, y, 0.08]));
    fuse(trim);
    g.add(mesh(new THREE.ExtrudeGeometry(hole, { depth: 0.02, bevelEnabled: false, curveSegments: 16 }), dark, [0, 0, 0.02]), trim);
    g.position.set(Math.cos(a) * (WALL - 0.12), 0, Math.sin(a) * (WALL - 0.12));
    g.rotation.y = -a - Math.PI / 2;
    group.add(g);
  }
  const flag = painted(128, 320, (c, w, h) => {
    c.fillStyle = '#74130f'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h - 40); c.lineTo(w / 2, h); c.lineTo(0, h - 40); c.fill();
    c.strokeStyle = '#cfa04a'; c.lineWidth = 7; c.stroke();
    c.fillStyle = '#cfa04a';
    c.beginPath(); c.arc(w / 2, 96, 26, 0, 7); c.fill();
    c.fillStyle = '#74130f'; c.beginPath(); c.arc(w / 2, 96, 18, 0, 7); c.fill();
    c.fillStyle = '#cfa04a';
    for (const s of [-1, 1]) for (let i = 0; i < 6; i += 1) { c.beginPath(); c.ellipse(w / 2 + s * (12 + i * 6), 190 - i * 14, 5, 17, s * 0.7, 0, 7); c.fill(); }
    c.fillRect(w / 2 - 3, 130, 6, 90);
  });
  const cloth = new THREE.MeshStandardMaterial({ map: flag, roughness: 0.95, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 });
  const flags = [];
  for (let i = 0; i < 16; i += 1) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const f = new THREE.Group();
    f.add(mesh(new THREE.PlaneGeometry(0.95, 2.3, 1, 6), cloth, [0, -1.15, 0]), mesh(rod(0.025, 0.025, 1.15, 6), 'bronze', [0, 0, 0], [0, 0, Math.PI / 2]));
    f.position.set(Math.cos(a) * (WALL - 0.22), PODIUM - 0.8, Math.sin(a) * (WALL - 0.22));
    f.rotation.y = -a - Math.PI / 2;
    group.add(f);
    flags.push(f);
  }
  return flags;
}

function buildCrowd(group, seats, share) {
  // One small person: body, head, and arms that go up when the crowd is happy.
  const parts = [];
  const add = (g, tint, lift) => {
    const flat = g.index ? g.toNonIndexed() : g;
    const n = flat.attributes.position.count;
    flat.deleteAttribute('uv');
    flat.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n).fill(tint), 1));
    flat.setAttribute('lift', new THREE.BufferAttribute(new Float32Array(n).fill(lift), 1));
    parts.push(flat);
  };
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  add(at(new THREE.CylinderGeometry(0.15, 0.24, 0.62, 6), 0, 0.33, 0), 0, 0);
  add(at(new THREE.SphereGeometry(0.115, 7, 6), 0, 0.78, 0), 1, 0);
  add(at(new THREE.SphereGeometry(0.122, 6, 4, 0, 6.3, 0, 1.4), 0, 0.8, -0.015), 2, 0);
  for (const x of [-0.21, 0.21]) add(at(new THREE.CylinderGeometry(0.035, 0.045, 0.44, 4), x, 0.42, 0.05), 1, x < 0 ? -1 : 1);
  const person = THREE.mergeGeometries(parts);

  const places = [];
  for (const [r, y] of seats) {
    const n = Math.floor((2 * Math.PI * r) / 0.62);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const aisle = Math.abs((((a / (Math.PI * 2)) * AISLES) % 1) - 0.5) * ((2 * Math.PI * r) / AISLES);
      const box = r < WALL + 6.4 && Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.27; // the king's place
      if (aisle > 0.75 && !box && Math.random() < share) places.push([a + rand(-0.006, 0.006), r, y]);
    }
  }
  const uniforms = { time: { value: 0 }, joy: { value: 0.3 } };
  const look = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  look.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute float tint, lift; attribute vec3 cloth, face; attribute float seed; uniform float time, joy; varying vec3 vTint;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        float wild = clamp(joy * 1.7 - seed * 0.9, 0.0, 1.0);
        float beat = sin(time * (5.0 + seed * 5.0) + seed * 40.0);
        if (lift != 0.0) { // turn the arm up around the shoulder
          float a = wild * (2.6 + beat * 0.3);
          vec3 p = transformed - vec3(lift * 0.18, 0.6, 0.0);
          transformed = vec3(lift * 0.18, 0.6, 0.0) + vec3(p.x + lift * sin(a) * 0.08, p.y * cos(a), p.z + p.y * -sin(a) * 0.25);
        }
        transformed.y += wild * max(0.0, beat) * 0.16 + sin(time * 1.3 + seed * 30.0) * 0.012;
        transformed.x += sin(time * 0.9 + seed * 50.0) * 0.02;
        vTint = tint < 0.5 ? cloth : tint < 1.5 ? face : face * 0.18;`);
    shader.fragmentShader = `varying vec3 vTint;\n${shader.fragmentShader}`.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;');
  };
  const crowd = new THREE.InstancedMesh(person, look, places.length);
  const spot = new THREE.Object3D();
  const cloth = new Float32Array(places.length * 3);
  const face = new Float32Array(places.length * 3);
  const seed = new Float32Array(places.length);
  const cloths = ['#c9bda2', '#b7a685', '#d8d0bf', '#8d6f4c', '#7d2a20', '#3d5570', '#6c6a3a', '#a4643a', '#5b4a5e', '#cfc4a8'].map((c) => new THREE.Color(c));
  const faces = ['#b07a56', '#9a6544', '#c49070', '#6e4630'].map((c) => new THREE.Color(c));
  places.forEach(([a, r, y], i) => {
    spot.position.set(Math.cos(a) * r, y + rand(-0.05, 0.03), Math.sin(a) * r);
    spot.rotation.y = -a - Math.PI / 2 + rand(-0.25, 0.25);
    spot.scale.setScalar(rand(0.98, 1.22));
    spot.updateMatrix();
    crowd.setMatrixAt(i, spot.matrix);
    cloths[Math.floor(Math.random() * cloths.length)].clone().multiplyScalar(rand(0.7, 1.05)).toArray(cloth, i * 3);
    faces[Math.floor(Math.random() * faces.length)].toArray(face, i * 3);
    seed[i] = Math.random();
  });
  person.setAttribute('cloth', new THREE.InstancedBufferAttribute(cloth, 3));
  person.setAttribute('face', new THREE.InstancedBufferAttribute(face, 3));
  person.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 1));
  crowd.name = 'crowd';
  crowd.frustumCulled = false;
  group.add(crowd);
  return uniforms;
}

function buildKingsBox(group) {
  const g = new THREE.Group();
  const [w, d] = [7, 4.6];
  const base = KING.y - 0.9;
  const add = (...m) => g.add(...m);
  add(mesh(box(w, 0.3, d), 'white', [0, base + 0.75, -d / 2 + 0.6]), mesh(box(w, 1.2, 0.3), 'white', [0, base + 0.1, 0.72]));
  for (let x = -w / 2 + 0.2; x <= w / 2; x += 0.44) add(mesh(turned([[0.09, 0], [0.05, 0.12], [0.1, 0.36], [0.05, 0.62], [0.09, 0.72]], 8), 'white', [x, base + 0.9, 0.62]));
  add(mesh(box(w + 0.1, 0.12, 0.3), 'gold', [0, base + 1.66, 0.62]));
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) for (const z of [0.4, -d + 1]) {
    add(mesh(turned([[0.3, 0], [0.3, 0.15], [0.21, 0.25], [0.17, 3.5], [0.2, 3.6], [0.33, 3.95], [0.33, 4.05]], 16), 'white', [x, base + 0.9, z]), mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 16), 'gold', [x, base + 4.5, z], [Math.PI / 2, 0, 0]));
  }
  // Canopy with a gabled front
  const roof = new THREE.Shape();
  roof.moveTo(-w / 2 - 0.2, 0); roof.lineTo(0, 1.35); roof.lineTo(w / 2 + 0.2, 0);
  add(mesh(new THREE.ExtrudeGeometry(roof, { depth: d - 0.2, bevelEnabled: false }), 'purple', [0, base + 5.2, -d + 0.8]), mesh(box(w + 0.6, 0.28, d + 0.1), 'white', [0, base + 5.08, -d / 2 + 0.65]), mesh(box(w + 0.7, 0.1, d + 0.2), 'gold', [0, base + 5.24, -d / 2 + 0.65]));
  add(mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 24), 'gold', [0, base + 5.72, 0.66]), mesh(ball(0.16), 'gold', [0, base + 5.72, 0.66]), mesh(ball(0.14), 'gold', [0, base + 6.65, 0.6]));
  // Drapes, a carpet over the edge, and the throne
  for (const s of [-1, 1]) for (let i = 0; i < 5; i += 1) add(mesh(rod(0.1, 0.13, 3.9, 8), 'purple', [s * (w / 2 - 0.62 - i * 0.16), base + 3, -d + 1.1 + (i % 2) * 0.1]));
  add(mesh(box(w - 1, 4, 0.08), 'red', [0, base + 2.9, -d + 0.85]), mesh(box(2.1, 1.5, 0.05), 'purple', [0, base + 0.95, 0.9]), mesh(box(2.1, 0.09, 0.07), 'gold', [0, base + 0.2, 0.9]));
  // The throne stands on steps, or nobody on the sand could see the king over the rail.
  for (let i = 0; i < 4; i += 1) add(mesh(box(2.9 - i * 0.3, 0.22, 2.3 - i * 0.28), i % 2 ? 'white' : 'red', [0, base + 1 + i * 0.22, -1.25]));
  const seat = base + 1.77;
  add(mesh(box(1.15, 0.62, 0.95), 'gold', [0, seat + 0.31, -1.4]), mesh(box(1, 0.1, 0.8), 'purple', [0, seat + 0.66, -1.36]), mesh(box(1.15, 1.95, 0.16), 'gold', [0, seat + 1.2, -1.86]), mesh(box(0.86, 1.4, 0.04), 'purple', [0, seat + 1.25, -1.76]));
  for (const s of [-1, 1]) add(mesh(box(0.14, 0.12, 0.85), 'gold', [s * 0.56, seat + 0.98, -1.4]), mesh(ball(0.11), 'gold', [s * 0.56, seat + 1.04, -0.96]), mesh(ball(0.13), 'gold', [s * 0.5, seat + 2.25, -1.86]));
  fuse(g);
  g.position.set(0, 0, KING.z + 1.4);
  group.add(g);
  return new THREE.Vector3(0, seat, KING.z + 1.4 - 1.25);
}

function flameMap() {
  return painted(64, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h * 0.7, 2, w / 2, h * 0.62, h * 0.52);
    g.addColorStop(0, 'rgba(255,244,200,1)'); g.addColorStop(0.25, 'rgba(255,190,80,.9)'); g.addColorStop(0.6, 'rgba(255,90,20,.4)'); g.addColorStop(1, 'rgba(255,40,0,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(w / 2, 0); c.quadraticCurveTo(w, h * 0.55, w * 0.8, h * 0.85); c.quadraticCurveTo(w / 2, h * 1.08, w * 0.2, h * 0.85); c.quadraticCurveTo(0, h * 0.55, w / 2, 0); c.fill();
  });
}

function buildFires(group) {
  const look = new THREE.SpriteMaterial({ map: flameMap(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: '#ffb060' });
  const fires = [];
  for (let i = 0; i < 8; i += 1) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const [x, z] = [Math.cos(a) * (WALL + 0.75), Math.sin(a) * (WALL + 0.75)];
    group.add(mesh(turned([[0.05, 0], [0.09, 0.1], [0.05, 0.7], [0.32, 1.05], [0.36, 1.15], [0.28, 1.1]], 14), 'oldBronze', [x, PODIUM + 0.1, z]));
    const flame = new THREE.Sprite(look);
    flame.position.set(x, PODIUM + 1.75, z);
    group.add(flame);
    const lamp = i % 2 ? new THREE.PointLight('#ff8a3c', 0, 26, 1.6) : null;
    if (lamp) { lamp.position.set(x * 0.93, PODIUM + 1.9, z * 0.93); group.add(lamp); }
    fires.push({ flame, lamp, seed: rand(0, 9) });
  }
  return fires;
}

export function buildArena(scene, renderer, { light }) {
  const group = new THREE.Group();
  const model = new THREE.Group(); // everything that a finished Colosseum model would replace
  group.add(model);
  scene.add(group);
  const sand = buildSand();
  group.add(sand);
  const seats = buildBowl(model);
  const flags = buildGates(model);
  const crowd = buildCrowd(group, seats, light ? 0.45 : 0.86);
  const throne = buildKingsBox(model);
  const fires = buildFires(group);
  model.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });

  const skyLook = makeSky();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), skyLook);
  dome.frustumCulled = false;
  scene.add(dome);
  const sun = new THREE.DirectionalLight('#fff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(light ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 110 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const fill = new THREE.HemisphereLight('#fff', '#888', 1);
  scene.add(sun, sun.target, fill);
  scene.fog = new THREE.Fog('#fff', 20, 150);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let around = null;
  let theme = null;

  return {
    model, sand, throne,
    /** Sets sky and light for a floor. */
    setFloor(floor) {
      const next = skyOf(floor);
      if (next === theme) return;
      theme = next;
      const u = skyLook.uniforms;
      u.top.value.set(theme.top); u.low.value.set(theme.low); u.light.value.set(theme.light); u.sun.value.set(...theme.sun);
      u.cloud.value = theme.cloud; u.stars.value = theme.stars ?? 0;
      sun.color.set(theme.light); sun.intensity = theme.power;
      sun.position.set(...theme.sun).normalize().multiplyScalar(60);
      fill.color.set(theme.low); fill.groundColor.set(theme.ground); fill.intensity = theme.fill;
      scene.fog.color.set(theme.fog);
      renderer.toneMappingExposure = theme.exposure;
      // Reflections: the same sky over sand-coloured ground.
      const small = new THREE.Scene();
      const copy = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyLook);
      small.add(copy, mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.ground).multiplyScalar(0.55) }), [0, -2, 0], [-Math.PI / 2, 0, 0]));
      const old = around;
      around = pmrem.fromScene(small, 0.03, 0.1, 100);
      scene.environment = around.texture;
      scene.environmentIntensity = theme.fill * 0.62;
      old?.dispose();
    },
    /** @param joy 0 to 1: how much the crowd likes you */
    update(time, dt, joy) {
      skyLook.uniforms.time.value = time;
      crowd.time.value = time;
      crowd.joy.value += (joy - crowd.joy.value) * Math.min(1, dt * 3);
      flags.forEach((f, i) => { f.children[0].rotation.x = Math.sin(time * 1.4 + i * 2.1) * 0.05 + 0.03; });
      const burn = 0.35 + (theme?.fire ?? 0) * 0.65;
      for (const { flame, lamp, seed } of fires) {
        const flick = 1 + Math.sin(time * 11 + seed * 7) * 0.09 + Math.sin(time * 23 + seed * 3) * 0.07;
        flame.scale.set(0.85 * burn, 1.6 * flick * burn, 1);
        if (lamp) lamp.intensity = (theme?.fire ?? 0) * 95 * flick;
      }
    },
  };
}
