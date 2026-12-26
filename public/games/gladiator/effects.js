// Sparks, blood, dust, blade trails and warning signs.
import * as THREE from '../vendor/three.js';
import { painted, rand } from './craft.js';

const MAX = 700;

export class Particles {
  constructor(scene) {
    this.list = [];
    this.pos = new Float32Array(MAX * 3);
    this.look = new Float32Array(MAX * 4); // colour and strength
    this.size = new Float32Array(MAX);
    const g = new THREE.BufferGeometry();
    for (const [name, array, n] of [['position', this.pos, 3], ['look', this.look, 4], ['size', this.size, 1]]) g.setAttribute(name, new THREE.BufferAttribute(array, n).setUsage(THREE.DynamicDrawUsage));
    this.scale = { value: 500 };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { scale: this.scale },
      vertexShader: 'attribute vec4 look; attribute float size; uniform float scale; varying vec4 c; void main() { c = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(1.3, -p.z); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec4 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(c.rgb, c.a * (1.0 - d * d)); }',
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  /** @param o { count, color, speed, up, size, life, fall, glow } */
  burst(x, y, z, { count = 12, color = '#ffffff', speed = 3, up = 1, size = 0.05, life = 0.6, fall = 9, spread = 0.05, glow = 1 }) {
    const c = new THREE.Color(color).multiplyScalar(glow);
    for (let i = 0; i < count && this.list.length < MAX; i += 1) {
      const a = rand(0, Math.PI * 2);
      const v = speed * rand(0.25, 1);
      this.list.push({
        x: x + rand(-spread, spread), y: y + rand(-spread, spread), z: z + rand(-spread, spread), vx: Math.cos(a) * v, vy: rand(-0.3, 1) * speed * 0.6 + up, vz: Math.sin(a) * v,
        r: c.r, g: c.g, b: c.b, size: size * rand(0.5, 1.4), life: life * rand(0.6, 1.2), age: 0, fall,
      });
    }
  }

  update(dt) {
    this.list = this.list.filter((p) => { p.age += dt; return p.age < p.life; });
    this.list.forEach((p, i) => {
      p.vy -= p.fall * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02 && p.fall > 1) { p.y = 0.02; p.vx *= 0.3; p.vz *= 0.3; p.vy = 0; }
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.look.set([p.r, p.g, p.b, Math.min(1, (1 - p.age / p.life) * 1.6)], i * 4);
      this.size[i] = p.size;
    });
    const { geometry } = this.points;
    geometry.setDrawRange(0, this.list.length);
    for (const a of Object.values(geometry.attributes)) a.needsUpdate = true;
  }
}

const FINE = 5; // steps drawn between two frames
/** A ribbon behind a blade. */
export class Trail {
  constructor(parent, color) {
    this.max = 12;
    this.points = [];
    const size = this.max * FINE;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(size * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(size * 2), 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(Array.from({ length: size - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float fade; varying float f; void main() { f = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float f; uniform vec3 color; void main() { gl_FragColor = vec4(color * f * f * 0.55, 1.0); }',
    }));
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  /** @param edge [near the hand, tip], or null while the blade is not cutting */
  update(edge, dt, color) {
    for (const p of this.points) p.age += dt;
    this.points = this.points.filter((p) => p.age < 0.17);
    if (edge) this.points.unshift({ a: edge[0].clone(), b: edge[1].clone(), age: 0 });
    this.points.length = Math.min(this.points.length, this.max);
    this.mesh.visible = this.points.length > 1;
    if (!this.mesh.visible) return;
    if (color) this.mesh.material.uniforms.color.value.set(color);
    // A blow lasts only a few frames, so draw a curve through them, not straight lines.
    const { position, fade } = this.mesh.geometry.attributes;
    const { points } = this;
    const at = (key, i, k) => {
      const [p0, p1, p2, p3] = [i - 1, i, i + 1, i + 2].map((n) => points[Math.max(0, Math.min(points.length - 1, n))][key]);
      const w = [-0.5 * k ** 3 + k * k - 0.5 * k, 1.5 * k ** 3 - 2.5 * k * k + 1, -1.5 * k ** 3 + 2 * k * k + 0.5 * k, 0.5 * k ** 3 - 0.5 * k * k];
      return ['x', 'y', 'z'].map((c) => p0[c] * w[0] + p1[c] * w[1] + p2[c] * w[2] + p3[c] * w[3]);
    };
    const count = (points.length - 1) * FINE + 1;
    for (let n = 0; n < count; n += 1) {
      const i = Math.min(points.length - 2, Math.floor(n / FINE));
      const k = n / FINE - i;
      const f = 1 - (points[i].age * (1 - k) + points[i + 1].age * k) / 0.17;
      position.setXYZ(n * 2, ...at('a', i, k));
      position.setXYZ(n * 2 + 1, ...at('b', i, k));
      fade.setX(n * 2, 0);
      fade.setX(n * 2 + 1, f);
    }
    this.mesh.geometry.setDrawRange(0, (count - 1) * 6);
    position.needsUpdate = true;
    fade.needsUpdate = true;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export const KIND_COLOR = { white: '#ffffff', gold: '#ffb52e', red: '#ff3524' };

const signs = {};
/** Signs differ in shape as well as colour: a ring can be parried, a square breaks blocks, a cross must be dodged. */
function sign(kind) {
  signs[kind] ??= painted(128, 128, (c) => {
    c.translate(64, 64);
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    if (kind === 'white') c.arc(0, 0, 46, 0, 7);
    else if (kind === 'gold') { c.rotate(Math.PI / 4); c.rect(-34, -34, 68, 68); } else if (kind === 'red') { c.moveTo(-36, -36); c.lineTo(36, 36); c.moveTo(36, -36); c.lineTo(-36, 36); } else { c.moveTo(0, -42); c.lineTo(27, 0); c.lineTo(0, 42); c.lineTo(-27, 0); c.closePath(); }
    // A dark edge keeps it readable on bright sand and skin.
    c.strokeStyle = 'rgba(20,8,2,.75)'; c.lineWidth = 17; c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 9; c.stroke();
  });
  return signs[kind];
}
export function makeSign(kind, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sign(kind), color, transparent: true, depthWrite: false, depthTest: kind === 'weak', toneMapped: false, fog: false }));
  s.renderOrder = 5;
  s.visible = false;
  return s;
}

/** Blood that stays on the sand until the next floor. */
export class Stains {
  constructor(scene) {
    const map = painted(256, 256, (c) => {
      for (let i = 0; i < 40; i += 1) { const a = rand(0, 7); const d = rand(0, 1) ** 1.7 * 105; c.fillStyle = `rgba(70,8,4,${rand(0.25, 0.7)})`; c.beginPath(); c.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, rand(3, 34 - d * 0.25), rand(3, 26 - d * 0.2), a, 0, 7); c.fill(); }
    });
    this.look = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    this.shape = new THREE.PlaneGeometry(1, 1);
    this.list = [];
    this.scene = scene;
  }

  add(x, z, size) {
    const m = this.list.length < 30 ? new THREE.Mesh(this.shape, this.look) : this.list.shift();
    m.receiveShadow = true;
    m.rotation.set(-Math.PI / 2, 0, rand(0, 7));
    m.position.set(x, 0.012 + this.list.length * 0.0004, z);
    m.scale.setScalar(size * rand(0.7, 1.3));
    this.scene.add(m);
    this.list.push(m);
  }

  clear() { this.list.forEach((m) => m.removeFromParent()); this.list = []; }
}
