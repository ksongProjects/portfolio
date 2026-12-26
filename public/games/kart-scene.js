import * as THREE from './vendor/three.js';
import { COLORS, KART, TRACK, offRoad, speedOf, wrap } from './shared/kart.js';

const { pts, count, step } = TRACK;
const at = (i) => pts[((i % count) + count) % count];
const PINK = '#ff3d9a';
const CYAN = '#2ee6ff';
const SKY = '#120a2e';
const rand = (a, b) => a + Math.random() * (b - a);

/** Height of the road under a kart. */
function ground(k) {
  const a = at(k.seg);
  const b = at(k.seg + (k.along >= 0 ? 1 : -1));
  return a.y + (b.y - a.y) * Math.min(1, Math.abs(k.along) / step);
}

function painted(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

/** A strip that follows the track between two distances from its middle line. */
function strip(from, to, lift, tile, material, low = lift) {
  const pos = new Float32Array((count + 1) * 6);
  const uv = new Float32Array((count + 1) * 4);
  const index = [];
  for (let i = 0; i <= count; i += 1) {
    const p = at(i);
    pos.set([p.x - p.tz * from, p.y + low, p.z + p.tx * from, p.x - p.tz * to, p.y + lift, p.z + p.tx * to], i * 6);
    const v = (i / count) * Math.round(TRACK.length / tile);
    uv.set([0, v, 1, v], i * 4);
    if (i < count) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return mesh;
}

const basic = (options) => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...options });

function buildTrack(scene) {
  const road = painted(512, 512, (c, w, h) => {
    c.fillStyle = '#23263c';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i += 1) {
      c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`;
      c.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    c.fillStyle = 'rgba(210,220,255,.42)';
    c.fillRect(w / 3 - 3, 0, 6, h * 0.45);
    c.fillRect((w * 2) / 3 - 3, 0, 6, h * 0.45);
    c.fillStyle = '#b9c0da'; // striped edge, so the end of the road is clear
    c.fillRect(0, 0, 16, h);
    c.fillRect(w - 16, 0, 16, h);
    c.fillStyle = '#e02963';
    for (let y = 0; y < h; y += h / 4) { c.fillRect(0, y, 16, h / 8); c.fillRect(w - 16, y, 16, h / 8); }
  }, true);
  const rough = painted(256, 256, (c, w, h) => {
    c.fillStyle = '#2b1c3f';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i += 1) {
      c.fillStyle = ['#3d2857', '#1f1430', '#4b3269'][i % 3];
      c.fillRect(Math.random() * w, Math.random() * h, 4, 4);
    }
  }, true);
  const { half, edge } = TRACK;
  scene.add(strip(-half, half, 0, 16, basic({ map: road })));
  const roughMaterial = basic({ map: rough });
  scene.add(strip(half, edge, -0.05, 10, roughMaterial), strip(-edge, -half, -0.05, 10, roughMaterial));
  // Glowing rails: cyan on the right, pink on the left.
  for (const [side, color] of [[1, CYAN], [-1, PINK]]) {
    scene.add(strip(side * edge, side * edge, 1.1, 10, basic({ color }), 0.8));
    scene.add(strip(side * edge, side * edge, 0.8, 10, basic({ color: '#0c0a1c' }), -3));
    scene.add(strip(side * (half + 0.05), side * (half + 0.3), 0.03, 10, basic({ color })));
  }

  // Start line and gate
  const checks = painted(256, 64, (c, w, h) => {
    for (let x = 0; x < 16; x += 1) for (let y = 0; y < 4; y += 1) { c.fillStyle = (x + y) % 2 ? '#b4bbd6' : '#10121e'; c.fillRect((x * w) / 16, (y * h) / 4, w / 16, h / 4); }
  });
  const flat = (seg, lat, w, l, material, lift = 0.04) => {
    const p = at(seg);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), material);
    m.rotation.order = 'YXZ';
    m.rotation.y = p.angle + Math.PI;
    m.rotation.x = -Math.PI / 2 - Math.atan2(at(seg + 1).y - p.y, step);
    m.position.set(p.x - p.tz * lat, p.y + lift, p.z + p.tx * lat);
    scene.add(m);
    return m;
  };
  flat(0, 0, half * 2, 3, basic({ map: checks }));
  const gate = (seg, color, banner) => {
    const p = at(seg);
    const g = new THREE.Group();
    const glow = basic({ color });
    const dark = new THREE.MeshStandardMaterial({ color: '#1b1d33', roughness: 0.6 });
    for (const x of [-half - 1.4, half + 1.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9, 0.9), dark);
      post.position.set(x, 4.5, 0);
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.25, 9, 1), glow);
      light.position.set(x - Math.sign(x) * 0.45, 4.5, 0);
      g.add(post, light);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 3.7, banner ? 2 : 0.5, 0.8), banner ? basic({ map: checks }) : glow);
    top.position.y = 9;
    g.add(top);
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.angle;
    scene.add(g);
  };
  gate(0, '#8f9cc9', true);
  [0.16, 0.33, 0.5, 0.66, 0.83].forEach((s, i) => gate(Math.round(s * count), i % 2 ? CYAN : PINK));

  // Arrow boards on the outside of sharp bends
  const arrow = painted(128, 128, (c, w, h) => {
    c.fillStyle = '#17132c';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 20;
    c.beginPath(); c.moveTo(40, 22); c.lineTo(88, 64); c.lineTo(40, 106); c.stroke();
  });
  const board = basic({ map: arrow });
  for (let i = 0; i < count; i += 7) {
    const p = at(i);
    if (Math.abs(p.bend) < 0.022) continue;
    const out = -Math.sign(p.bend) * (edge + 0.6);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), board);
    m.position.set(p.x - p.tz * out, p.y + 2.9, p.z + p.tx * out);
    m.rotation.y = p.angle + Math.PI; // faces whoever is coming
    if (p.bend < 0) m.scale.x = -1;
    scene.add(m);
  }

  const chevrons = painted(128, 256, (c, w, h) => {
    c.fillStyle = '#0b3340';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3dffd0';
    c.lineWidth = 22;
    for (let y = 0; y < h; y += 64) { c.beginPath(); c.moveTo(8, y + 58); c.lineTo(64, y + 14); c.lineTo(120, y + 58); c.stroke(); }
  }, true);
  const padMaterial = basic({ map: chevrons });
  for (const pad of TRACK.pads) {
    const p = flat(pad.seg + 1, pad.lat, pad.half * 2, pad.length + 1, padMaterial, 0.06);
    p.renderOrder = 1;
  }
  return { chevrons };
}

function buildCity(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 p;
      float hash(vec3 v){ return fract(sin(dot(v, vec3(12.98, 78.23, 37.71))) * 43758.54); }
      void main(){
        float h = max(p.y, 0.0);
        vec3 c = mix(vec3(0.30, 0.05, 0.28), vec3(0.03, 0.02, 0.10), smoothstep(0.0, 0.32, h));
        c = mix(c, vec3(0.004, 0.006, 0.03), smoothstep(0.25, 0.9, h));
        vec3 q = p * 150.0;
        vec3 cell = floor(q);
        float star = step(0.994, hash(cell)) * smoothstep(0.32, 0.0, length(fract(q) - 0.5)) * smoothstep(0.08, 0.35, h);
        c += star * (0.4 + 0.8 * hash(cell + 3.0));
        float moon = smoothstep(0.9965, 0.9972, dot(p, normalize(vec3(0.35, 0.30, 0.88))));
        c = mix(c, vec3(1.0, 0.72, 0.86) * 0.85, moon);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);

  const windows = painted(128, 256, (c, w, h) => {
    c.fillStyle = '#0d0b20';
    c.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 14) {
      for (let x = 6; x < w; x += 14) {
        if (Math.random() < 0.42) { c.fillStyle = ['#ffcf7a', '#7ad7ff', '#ff8bc6', '#584a8c'][Math.floor(Math.random() * 4)]; c.fillRect(x, y, 7, 8); }
      }
    }
  }, true);
  const spots = [];
  for (let tries = 0; tries < 2600 && spots.length < 230; tries += 1) {
    const x = rand(-330, 680);
    const z = rand(-440, 560);
    const w = rand(16, 34);
    if (pts.some((p, i) => i % 6 === 0 && Math.hypot(p.x - x, p.z - z) < TRACK.edge + w * 0.75 + 10)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < (s.w + w) * 0.62)) continue;
    spots.push({ x, z, w, h: rand(24, 60) + (Math.random() < 0.15 ? 50 : 0) });
  }
  const houses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: windows }), spots.length);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => {
    o.position.set(s.x, s.h / 2 - 32, s.z);
    o.scale.set(s.w, s.h, s.w);
    o.rotation.y = Math.floor(rand(0, 4)) * 0.4;
    o.updateMatrix();
    houses.setMatrixAt(i, o.matrix);
    houses.setColorAt(i, new THREE.Color().setHSL(rand(0.6, 0.9), 0.5, rand(0.55, 0.9)));
  });
  scene.add(houses);
  const floor = painted(128, 128, (c, w, h) => {
    c.fillStyle = '#0c0820';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#5b2a8a';
    c.lineWidth = 3;
    c.strokeRect(0, 0, w, h);
  }, true);
  floor.repeat.set(110, 110);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2200), new THREE.MeshBasicMaterial({ map: floor }));
  base.rotation.x = -Math.PI / 2;
  base.position.set(175, -32, 60);
  scene.add(base);
  return sky;
}

function buildKart(color) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25, emissive: color, emissiveIntensity: 0.12 });
  const dark = new THREE.MeshStandardMaterial({ color: '#191b28', roughness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#aab4cf', roughness: 0.25, metalness: 0.8 });
  const glow = new THREE.MeshBasicMaterial({ color });
  const box = (w, h, l, x, y, z, material, tilt = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), material);
    m.position.set(x, y, z);
    m.rotation.x = tilt;
    body.add(m);
    return m;
  };
  box(1.25, 0.26, 2.5, 0, 0.38, 0, dark);
  box(0.95, 0.3, 1.1, 0, 0.55, 0.85, paint, 0.16);
  box(1.6, 0.12, 0.42, 0, 0.36, 1.45, paint);
  box(0.32, 0.36, 1.35, 0.76, 0.5, -0.1, paint);
  box(0.32, 0.36, 1.35, -0.76, 0.5, -0.1, paint);
  box(0.05, 0.08, 1.35, 0.94, 0.5, -0.1, glow);
  box(0.05, 0.08, 1.35, -0.94, 0.5, -0.1, glow);
  box(0.8, 0.6, 0.55, 0, 0.75, -0.85, dark);
  box(1.65, 0.08, 0.45, 0, 1.22, -1.25, paint, -0.15);
  box(0.08, 0.5, 0.3, 0.6, 0.98, -1.2, dark);
  box(0.08, 0.5, 0.3, -0.6, 0.98, -1.2, dark);
  box(1.2, 0.09, 0.05, 0, 0.62, -1.3, new THREE.MeshBasicMaterial({ color: '#ff2a4a' }));
  box(0.5, 0.55, 0.36, 0, 0.98, -0.28, paint); // driver
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), new THREE.MeshStandardMaterial({ color: '#b9bfd8', roughness: 0.5 }));
  helmet.position.set(0, 1.47, -0.25);
  body.add(helmet);
  box(0.48, 0.16, 0.2, 0, 1.49, -0.02, new THREE.MeshStandardMaterial({ color: '#0a0d18', roughness: 0.1, metalness: 0.6 }));
  box(0.12, 0.1, 0.62, 0.28, 0.95, 0.05, paint, 0.35);
  box(0.12, 0.1, 0.62, -0.28, 0.95, 0.05, paint, 0.35);

  const tyre = new THREE.CylinderGeometry(0.36, 0.36, 0.34, 14);
  tyre.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.17, 0.17, 0.37, 8);
  hub.rotateZ(Math.PI / 2);
  const wheels = [[0.88, 0.95], [-0.88, 0.95], [0.92, -0.95], [-0.92, -0.95]].map(([x, z]) => {
    const holder = new THREE.Group();
    const spin = new THREE.Group();
    spin.add(new THREE.Mesh(tyre, dark), new THREE.Mesh(hub, chrome));
    holder.position.set(x, 0.36, z);
    holder.add(spin);
    root.add(holder);
    return { holder, spin };
  });

  const flameMaterial = new THREE.MeshBasicMaterial({ color: '#7fb8ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const cone = new THREE.ConeGeometry(0.2, 1, 10, 1, true);
  cone.translate(0, 0.5, 0);
  cone.rotateX(-Math.PI / 2);
  const flames = [-0.32, 0.32].map((x) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 10), chrome);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(x, 0.5, -1.4);
    const flame = new THREE.Mesh(cone, flameMaterial);
    flame.position.set(x, 0.5, -1.55);
    body.add(pipe, flame);
    return flame;
  });

  const soft = painted(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const under = (w, l, y, options) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, ...options }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    root.add(m);
    return m;
  };
  under(3, 3.9, 0.07, { color: '#000000', opacity: 0.75 });
  const halo = under(4.4, 5.2, 0.09, { color, opacity: 0.3, blending: THREE.AdditiveBlending });
  return { root, body, wheels, flames, flameMaterial, halo, tag: null, lean: 0, hop: 0, wasDrift: 0, spin: 0, last: null, show: { x: 0, z: 0, h: 0 } };
}

/** All loose light and dust, in one draw call. */
function buildParticles(scene, max = 1400) {
  const pos = new Float32Array(max * 3);
  const col = new Float32Array(max * 4);
  const size = new Float32Array(max);
  const items = Array.from({ length: max }, () => ({ life: 0 }));
  const g = new THREE.BufferGeometry();
  const attr = (name, array, n) => { const a = new THREE.BufferAttribute(array, n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const all = [attr('position', pos, 3), attr('tint', col, 4), attr('size', size, 1)];
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { scale: { value: 600 } },
    vertexShader: 'attribute vec4 tint; attribute float size; varying vec4 c; uniform float scale; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.0); c.a *= smoothstep(1.5, 5.0, -m.z); gl_PointSize = min(size * scale / -m.z, 90.0); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'varying vec4 c; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.15, d) * c.a; if (a < 0.01) discard; gl_FragColor = vec4(c.rgb, a); }',
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;
  const shade = new THREE.Color();
  return {
    material,
    add(x, y, z, vx, vy, vz, { life, size: s, color, fall = 0, grow = 0, alpha = 1 }) {
      shade.set(color);
      Object.assign(items[next], { x, y, z, vx, vy, vz, life, full: life, s, r: shade.r, g: shade.g, b: shade.b, fall, grow, alpha });
      next = (next + 1) % max;
    },
    update(dt) {
      items.forEach((p, i) => {
        if (p.life <= 0) { size[i] = 0; return; }
        p.life -= dt;
        p.vy -= p.fall * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const left = Math.max(0, p.life / p.full);
        pos.set([p.x, p.y, p.z], i * 3);
        col.set([p.r, p.g, p.b, left * p.alpha], i * 4);
        size[i] = p.s + p.grow * (1 - left);
      });
      all.forEach((a) => { a.needsUpdate = true; });
    },
  };
}

/** Dark tyre marks left by drifting. The oldest ones are used again. */
function buildMarks(scene, max = 900) {
  const pos = new Float32Array(max * 12);
  const index = [];
  for (let i = 0; i < max; i += 1) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  const g = new THREE.BufferGeometry();
  const a = new THREE.BufferAttribute(pos, 3);
  a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', a);
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, basic({ color: '#05050c', transparent: true, opacity: 0.55, depthWrite: false }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  let next = 0;
  return (p, q) => { // each is [x, y, z, sideX, sideZ]
    const w = 0.11;
    pos.set([p[0] - p[3] * w, p[1], p[2] - p[4] * w, p[0] + p[3] * w, p[1], p[2] + p[4] * w,
      q[0] - q[3] * w, q[1], q[2] - q[4] * w, q[0] + q[3] * w, q[1], q[2] + q[4] * w], next * 12);
    next = (next + 1) % max;
    a.needsUpdate = true;
  };
}

function nameTag(text, color) {
  const map = painted(256, 64, (c, w, h) => {
    c.font = '700 34px system-ui, sans-serif';
    const width = Math.min(w, c.measureText(text).width + 32);
    c.fillStyle = 'rgba(8,10,26,.72)';
    c.fillRect((w - width) / 2, 6, width, h - 12);
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 1, w - 16);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  s.scale.set(3.4, 0.85, 1);
  s.position.y = 2.5;
  return s;
}

export function createScene(canvas, { calm, light }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY, 90, 480);
  scene.background = new THREE.Color(SKY);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 1000);
  scene.add(camera);
  scene.add(new THREE.HemisphereLight('#a9c4ff', '#5a2a6e', 2.1));
  const sun = new THREE.DirectionalLight('#ffd6ec', 2.2);
  sun.position.set(80, 120, 160);
  scene.add(sun);

  const { chevrons } = buildTrack(scene);
  const sky = buildCity(scene);
  const karts = COLORS.map((color) => { const k = buildKart(color); scene.add(k.root); return k; });
  const particles = buildParticles(scene);
  const mark = buildMarks(scene);

  // Streaks past the camera while boosting
  const LINES = 70;
  const linePos = new Float32Array(LINES * 6);
  const lines = Array.from({ length: LINES }, () => ({ a: rand(0, 7), r: rand(2.2, 6), z: rand(-45, 0) }));
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const streaks = new THREE.LineSegments(lineGeometry, lineMaterial);
  streaks.frustumCulled = false;
  camera.add(streaks);

  let composer = null;
  let ratio = Math.min(devicePixelRatio, light ? 1.5 : 2);
  if (!light) {
    composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 0.62));
    composer.addPass(new THREE.OutputPass());
  }
  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(ratio);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    particles.material.uniforms.scale.value = h * ratio * 0.8;
  }
  addEventListener('resize', resize);
  resize();

  let camYaw = at(0).angle;
  let zoom = 0;
  let shake = 0;
  let clock = 0;
  let frames = 0;
  let slow = 0;
  const eye = new THREE.Vector3();

  /** If this computer cannot keep up, drop the glow first, then sharpness. */
  function keepUp(dt) {
    frames += 1;
    if (frames < 60 || document.hidden) return;
    slow = dt > 1 / 42 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow < 50) return;
    slow = 0;
    if (composer) composer = null;
    else if (ratio > 0.8) ratio = Math.max(0.75, ratio * 0.75);
    resize();
  }

  function dress(view, k, shown, dt, mine) {
    const speed = speedOf(k);
    const y = ground(k);
    const fx = Math.sin(shown.h);
    const fz = Math.cos(shown.h);
    const p = at(k.seg);
    const slope = Math.atan2(at(k.seg + 2).y - at(k.seg - 2).y, 4 * step) * (fx * p.tx + fz * p.tz);
    if (k.drift && !view.wasDrift) view.hop = 0.24;
    view.wasDrift = k.drift;
    view.hop = Math.max(0, view.hop - dt);
    const rough = offRoad(k);
    const shiver = rough && speed > 4 ? Math.sin(clock * 47 + view.show.x) * 0.05 : 0;
    view.show = shown;
    view.y = y;
    view.root.position.set(shown.x, y + Math.sin((view.hop / 0.24) * Math.PI) * 0.4 + shiver, shown.z);
    view.root.rotation.set(-slope, shown.h, 0, 'YXZ');
    view.lean += ((k.drift ? k.drift * 0.13 : 0) + k.steer * 0.06 * Math.min(1, speed / 20) - view.lean) * Math.min(1, dt * 10);
    view.body.rotation.set(k.boost > 0 ? -0.06 : 0, -k.drift * 0.16, view.lean);
    view.spin += (speed / 0.36) * dt;
    view.wheels.forEach(({ holder, spin }, i) => {
      spin.rotation.x = view.spin;
      if (i < 2) holder.rotation.y = -(k.drift ? -k.drift * 0.35 : k.steer * 0.4);
    });

    const nitro = Math.min(1, k.boost * 3);
    view.flames.forEach((f) => {
      const long = nitro ? (1.5 + Math.random() * 0.9) * nitro : k.gas ? 0.22 + Math.random() * 0.15 : 0;
      f.visible = long > 0;
      f.scale.set(1 + nitro * 0.5, 1 + nitro * 0.5, long || 0.01);
    });
    view.flameMaterial.color.set(nitro ? '#57a8ff' : '#ff9a4a');
    view.halo.material.opacity = 0.28 + nitro * 0.4;
    if (view.tag) view.tag.visible = !mine && camera.position.distanceTo(view.root.position) > 9;

    // Sparks, smoke, dust and marks from the back wheels
    const sides = [-1, 1];
    const amount = dt * 60;
    for (const s of sides) {
      const wx = shown.x - fx * 0.95 + -fz * s * 0.92;
      const wz = shown.z - fz * 0.95 + fx * s * 0.92;
      if (k.drift && !rough) {
        const color = k.nitros === KART.maxNitros && k.fuel >= 1 ? '#ffffff' : k.fuel > 0.75 ? '#d06bff' : k.fuel > 0.4 ? '#ffa02e' : '#46c8ff';
        for (let n = 0; n < 2; n += 1) {
          if (Math.random() < amount) particles.add(wx, y + 0.12, wz, k.vx * 0.35 + rand(-3, 3), rand(1.5, 5.5), k.vz * 0.35 + rand(-3, 3), { life: rand(0.15, 0.4), size: rand(0.12, 0.26), color, fall: 14 });
        }
        if (Math.random() < amount * 0.5) particles.add(wx, y + 0.2, wz, k.vx * 0.15 + rand(-1, 1), rand(0.4, 1.4), k.vz * 0.15 + rand(-1, 1), { life: rand(0.4, 0.8), size: 0.6, grow: 1.8, color: '#8d94b8', alpha: 0.13 });
      } else if (rough && speed > 5 && Math.random() < amount * 0.6) {
        particles.add(wx, y + 0.15, wz, rand(-2, 2), rand(1, 3.4), rand(-2, 2), { life: rand(0.3, 0.7), size: 0.5, grow: 1.2, color: '#9a63c9', alpha: 0.3, fall: 5 });
      }
    }
    if (nitro && Math.random() < amount * 0.9) {
      particles.add(shown.x - fx * 2.4, y + 0.5, shown.z - fz * 2.4, k.vx * 0.5 + rand(-1.5, 1.5), rand(-0.3, 1.2), k.vz * 0.5 + rand(-1.5, 1.5), { life: rand(0.2, 0.45), size: rand(0.3, 0.7), color: Math.random() < 0.6 ? '#4aa3ff' : '#c08bff', alpha: 0.7 });
    }
    if (k.hit > (view.hit ?? 0) + 0.15) {
      for (let n = 0; n < 16; n += 1) particles.add(shown.x + rand(-0.8, 0.8), y + 0.7, shown.z + rand(-0.8, 0.8), k.vx * 0.5 + rand(-6, 6), rand(1, 7), k.vz * 0.5 + rand(-6, 6), { life: rand(0.2, 0.5), size: 0.2, color: '#ffe08a', fall: 15 });
      if (mine) shake = Math.max(shake, k.hit);
    }
    view.hit = k.hit;

    const wheelMarks = sides.map((s) => [shown.x - fx * 0.95 - fz * s * 0.92, y + 0.035, shown.z - fz * 0.95 + fx * s * 0.92, fz, -fx]);
    if (k.drift && view.last && !rough) {
      const gap = Math.hypot(wheelMarks[0][0] - view.last[0][0], wheelMarks[0][2] - view.last[0][2]);
      if (gap > 0.7) { if (gap < 5) wheelMarks.forEach((m, i) => mark(view.last[i], m)); view.last = wheelMarks; }
    } else view.last = k.drift ? wheelMarks : null;
  }

  function follow(k, shown, dt) {
    const speed = speedOf(k);
    const moving = speed > 4 && k.vx * Math.sin(shown.h) + k.vz * Math.cos(shown.h) > 0;
    const way = moving ? shown.h + wrap(Math.atan2(k.vx, k.vz) - shown.h) * 0.45 : shown.h;
    camYaw = wrap(camYaw + wrap(way - camYaw) * (1 - Math.exp(-7 * dt)));
    zoom += ((k.boost > 0 ? 1 : 0) - zoom) * (1 - Math.exp(-(k.boost > 0 ? 7 : 2.5) * dt));
    shake = Math.max(0, shake - dt * 2.6);
    const y = ground(k);
    const back = 6.4 + (calm ? 0 : zoom * 0.7);
    const tall = innerWidth < innerHeight ? 1.35 : 1; // further away on an upright phone
    const jolt = calm ? 0 : shake * 0.3;
    camera.position.set(
      shown.x - Math.sin(camYaw) * back * tall + rand(-jolt, jolt),
      y + 3.05 * tall + rand(-jolt, jolt),
      shown.z - Math.cos(camYaw) * back * tall + rand(-jolt, jolt),
    );
    eye.set(shown.x + Math.sin(camYaw) * 6, y + 1.1, shown.z + Math.cos(camYaw) * 6);
    camera.lookAt(eye);
    const fov = 66 + (calm ? 0 : Math.min(1, speed / KART.topSpeed) * 6 + zoom * 13);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  return {
    setNames(names, mine) {
      karts.forEach((view, i) => {
        if (view.name === names[i]) return;
        view.name = names[i];
        if (view.tag) { view.root.remove(view.tag); view.tag.material.map.dispose(); view.tag.material.dispose(); }
        view.tag = nameTag(names[i], COLORS[i]);
        view.tag.visible = i !== mine;
        view.root.add(view.tag);
      });
    },
    confetti(seat) {
      const { show, y } = karts[seat];
      for (let i = 0; i < 160; i += 1) particles.add(show.x + rand(-3, 3), y + rand(1, 3), show.z + rand(-3, 3), rand(-9, 9) + Math.sin(show.h) * 18, rand(5, 14), rand(-9, 9) + Math.cos(show.h) * 18, { life: rand(1, 2.2), size: 0.28, color: COLORS[i % 8], fall: 9 });
    },
    /** `seat` is the kart to follow, or -1 to circle the grid. */
    draw(world, shown, seat, dt) {
      clock += dt;
      world.karts.forEach((k, i) => dress(karts[i], k, shown[i], dt, i === seat));
      if (seat >= 0) follow(world.karts[seat], shown[seat], dt);
      else {
        const p = at(-8);
        const a = calm ? 0.7 : clock * 0.16;
        camera.position.set(p.x + Math.sin(a) * 17, p.y + 6, p.z + Math.cos(a) * 17);
        camera.lookAt(p.x, p.y + 0.5, p.z);
        camYaw = p.angle;
      }
      sky.position.copy(camera.position);
      chevrons.offset.y = calm ? 0 : -clock * 1.6;
      particles.update(dt);
      const rush = calm || seat < 0 ? 0 : zoom;
      lineMaterial.opacity = rush * 0.42;
      streaks.visible = rush > 0.03;
      if (streaks.visible) {
        lines.forEach((l, i) => {
          l.z += dt * 95;
          if (l.z > 0) Object.assign(l, { z: rand(-50, -30), a: rand(0, 7), r: rand(2.2, 6) });
          const x = Math.cos(l.a) * l.r;
          const y = Math.sin(l.a) * l.r;
          linePos.set([x, y, l.z, x, y, l.z - 3.5], i * 6);
        });
        lineGeometry.attributes.position.needsUpdate = true;
      }
      if (composer) composer.render(dt);
      else renderer.render(scene, camera);
      keepUp(dt);
    },
  };
}
