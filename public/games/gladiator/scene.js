// Puts the arena, everyone in it and the camera on the screen. It only looks at the rules and never changes them.
import * as THREE from '../vendor/three.js';
import { ARENA, DT, partsOf, posture } from '../shared/gladiator/fight.js';
import { HERO } from '../shared/gladiator/data.js';
import { KING, WALL, buildArena } from './arena.js';
import { box, fuse, makeShield, makeWeapon, mesh, mix, rand, rod, turned } from './craft.js';
import { KIND_COLOR, Particles, Stains, Trail, makeSign } from './effects.js';
import { Hands } from './hands.js';
import { Actor, loadThing } from './models.js';
import { Lion, Person } from './people.js';
import { LOOKS } from './people.js';
import { MOVES_OF } from './poses.js';

const FOV = 74;
const still = { act: 'idle', t: 0, len: 0, right: 0, forward: 0 };

function makeStall() {
  const g = new THREE.Group();
  g.add(mesh(box(2.2, 0.08, 0.8), 'wood', [0, 0.92, 0]), mesh(box(2.3, 0.7, 0.03), 'red', [0, 0.55, 0.42]));
  for (const [x, z] of [[-1, -0.3], [1, -0.3], [-1, 0.3], [1, 0.3]]) g.add(mesh(rod(0.04, 0.04, 0.92, 6), 'wood', [x, 0.46, z]));
  for (const x of [-1.15, 1.15]) g.add(mesh(rod(0.035, 0.035, 2.5, 6), 'wood', [x, 1.25, -0.35]));
  for (let i = 0; i < 8; i += 1) g.add(mesh(box(0.3, 0.03, 1.5), i % 2 ? 'linen' : 'red', [-1.05 + i * 0.3, 2.42, 0.1], [0.28, 0, 0]));
  for (const [x, z, s] of [[-1.7, 0.1, 0.55], [-1.6, -0.5, 0.7], [1.7, 0, 0.6]]) g.add(mesh(box(s, s, s), 'wood', [x, s / 2, z], [0, rand(0, 1), 0]));
  for (const x of [-0.85, -0.6]) g.add(mesh(turned([[0, 0], [0.05, 0.02], [0.1, 0.14], [0.045, 0.27], [0.055, 0.32]], 14), 'oldBronze', [x, 0.96, 0.1]));
  for (const [i, kind] of ['sword', 'axe', 'sica', 'dagger'].entries()) { const w = makeWeapon(kind); w.position.set(-0.3 + i * 0.27, 1, 0.22); w.rotation.set(-Math.PI / 2, 0, 0.2); g.add(w); }
  const shield = makeShield('round');
  shield.position.set(1.75, 0.95, 0.35);
  shield.rotation.x = -0.35;
  g.add(shield);
  return fuse(g);
}

export function createScene(canvas, { calm, light }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: light, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 600);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const arena = buildArena(scene, renderer, { light });
  loadThing('arena').then((model) => {
    if (!model) return;
    arena.model.visible = false;
    scene.getObjectByName('crowd').visible = !model.getObjectByName('crowd'); // it may bring its own
    scene.add(model);
  });
  const particles = new Particles(scene);
  const stains = new Stains(scene);
  const hands = new Hands(camera);
  const myTrail = new Trail(camera, '#cfe2ff');

  // The king and his guards
  const king = new Actor('king', () => new Person('king'));
  king.root.position.copy(arena.throne);
  king.root.scale.setScalar(1.5);
  scene.add(king.root);
  const guards = [-1, 1].map((s) => {
    const g = new Actor('guard', () => new Person('praetorian'), LOOKS.praetorian);
    g.root.position.set(s * 2.1, KING.y, KING.z + 0.6);
    g.root.scale.setScalar(1.15);
    scene.add(g.root);
    return g;
  });
  let verdict = null; // 'up' or 'down'
  let verdictAt = 0;

  // The merchant and the gambler wait out of sight until you visit them.
  const market = new THREE.Group();
  const merchant = new Actor('merchant', () => new Person('merchant'));
  merchant.root.position.set(0, 0, -0.75);
  const gambler = new Actor('gambler', () => new Person('gambler'));
  gambler.root.position.copy(merchant.root.position);
  market.add(merchant.root, gambler.root, makeStall());
  market.position.set(0, 0, 2);
  market.visible = false;
  scene.add(market);

  const me = { actor: null, trail: null, kit: '' }; // your body in third person
  let foes = [];
  let shots = new Map();
  const rings = Array.from({ length: 4 }, () => {
    const m = mesh(new THREE.TorusGeometry(1, 0.09, 6, 64), new THREE.MeshBasicMaterial({ color: '#ff6a3a', transparent: true, depthWrite: false }), [0, 0.12, 0], [Math.PI / 2, 0, 0]);
    m.visible = false;
    scene.add(m);
    return m;
  });
  let shake = 0;
  let kick = 0;
  let time = 0;
  let joy = 0.3;
  let last = { yaw: 0, pitch: 0 };
  let roll = 0;

  // ---------- size and speed ----------

  let composer = null;
  let ratio = Math.min(devicePixelRatio, light ? 1.25 : 2);
  if (!light) {
    const size = new THREE.Vector2(innerWidth, innerHeight);
    composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new THREE.RenderPass(scene, camera));
    composer.addPass(new THREE.UnrealBloomPass(size, 0.22, 0.5, 1));
    composer.addPass(new THREE.OutputPass());
  }
  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    composer?.setPixelRatio(ratio);
    composer?.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? FOV + 12 : FOV;
    camera.updateProjectionMatrix();
    particles.scale.value = (innerHeight * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  addEventListener('resize', resize);
  resize();
  /** If the computer cannot keep up: fewer pixels, then no glow and smooth edges, then fewer pixels again. */
  let slow = 0;
  let quality = 1; // 0 low, 1 follows the speed of the computer, 2 high
  const best = ratio;
  const glow = composer;
  function setQuality(q) {
    quality = q;
    slow = 0;
    composer = q ? glow : null;
    ratio = q ? best : Math.min(0.75, best);
    resize();
  }
  function adapt(dt) {
    if (quality !== 1) return;
    if (dt > 0.09) return; // a page in the background, not a slow computer
    slow = dt > 1 / 45 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow < 50 || (ratio <= 0.6 && !composer)) return;
    slow = 0;
    if (ratio <= 0.8 && composer) composer = null; else ratio = Math.max(0.6, ratio * 0.82);
    resize();
  }

  // ---------- fighters ----------

  function clearFoes() {
    for (const f of foes) { f.actor.dispose(); f.trail.dispose(); f.trailL.dispose(); f.weak.removeFromParent(); f.warn.forEach((s) => s.removeFromParent()); }
    for (const s of shots.values()) s.removeFromParent();
    foes = [];
    shots = new Map();
  }

  function enterFight(fight) {
    clearFoes();
    stains.clear();
    verdict = null;
    foes = fight.foes.map((e) => {
      const actor = new Actor(e.def.beast ? 'lion' : `foe.${e.id}`, () => (e.def.beast ? new Lion() : new Person(e.id)));
      actor.root.scale.setScalar(e.size);
      scene.add(actor.root);
      const weak = makeSign('weak', '#ffc53d');
      const warn = ['white', 'gold', 'red'].map((kind) => makeSign(kind, KIND_COLOR[kind]));
      scene.add(weak, ...warn);
      return { e, actor, trail: new Trail(scene, '#ffffff'), trailL: new Trail(scene, '#ffffff'), weak, warn, flash: 0 };
    });
  }

  function drawFoe(f, alpha, dt) {
    const { e, actor } = f;
    const x = mix(e.px, e.x, alpha);
    const z = mix(e.pz, e.z, alpha);
    actor.root.position.set(x, 0, z);
    actor.root.rotation.y = e.yaw + Math.PI;
    const t = e.t + alpha * DT;
    const s = Math.sin(e.yaw);
    const c = Math.cos(e.yaw);
    const sliding = e.act === 'reel' || e.act === 'dead' || e.act === 'broken' || e.act === 'recover';
    actor.update({
      act: e.act, t, len: e.len, style: e.move?.style, ...posture(e), guard: e.guarding,
      right: sliding ? 0 : e.vx * c - e.vz * s, forward: sliding ? 0 : -e.vx * s - e.vz * c,
    }, dt);

    const winding = e.alive && e.act === 'wind';
    const left = winding ? Math.max(0, e.len - t) : 1;
    const cutting = (winding && left < 0.1 && !e.move.shot) || (e.act === 'recover' && t < 0.12 && !e.move?.shot);
    const edge = cutting || winding ? actor.edge() : null;
    f.trail.update(cutting ? edge : null, dt, KIND_COLOR[e.move?.kind ?? 'white']);
    const both = cutting && ['cross', 'slashL', 'swipeL'].includes(e.move.style);
    f.trailL.update(both ? actor.edge('L') : null, dt, KIND_COLOR[e.move?.kind ?? 'white']);

    // The sign shrinks onto the weapon and closes at the moment of the blow.
    f.warn.forEach((w, i) => { w.visible = winding && ['white', 'gold', 'red'][i] === e.move.kind && left < 0.55; });
    if (winding && edge) {
      const w = f.warn[['white', 'gold', 'red'].indexOf(e.move.kind)];
      w.position.copy(edge[1]).lerp(edge[0], 0.5);
      const near = left < 0.16;
      w.scale.setScalar((0.28 + left * 1.9) * Math.max(0.7, camera.position.distanceTo(w.position) / 4));
      w.material.opacity = near ? 1 : 0.55;
    }
    f.flash = Math.max(0, f.flash - dt * 7);
    const heat = winding ? Math.max(0, 1 - left / 0.5) * (e.move.kind === 'white' ? 0.5 : 1.5) : 0;
    actor.glow(winding ? KIND_COLOR[e.move.kind] : '#000000', heat);

    const spot = partsOf(e).at(-1);
    f.weak.visible = e.alive && e.act !== 'enter';
    if (f.weak.visible) {
      f.weak.position.set(spot.x - e.x + x, spot.y, spot.z - e.z + z);
      const way = camera.position.clone().sub(f.weak.position).normalize();
      f.weak.position.addScaledVector(way, spot.size + 0.12);
      const pulse = 0.5 + 0.5 * Math.sin(time * 4 + e.i);
      f.weak.scale.setScalar(0.15 + pulse * 0.03 + (e.act === 'broken' ? 0.05 : 0));
      f.weak.material.opacity = 0.7 + pulse * 0.3;
    }

    if (e.alive && !calm) {
      if (e.burn > 0 && Math.random() < dt * 30) particles.burst(x, rand(0.5, 1.6) * e.size, z, { count: 1, color: Math.random() < 0.5 ? '#ff8a2a' : '#ffd25a', speed: 0.3, up: 1.6, size: 0.12, life: 0.5, fall: -1, spread: 0.25, glow: 2.2 });
      if (e.poison > 0 && Math.random() < dt * 9) particles.burst(x, rand(0.8, 1.6) * e.size, z, { count: 1, color: '#7fd34a', speed: 0.15, up: 0.6, size: 0.07, life: 0.8, fall: -0.3, spread: 0.3 });
      if (e.bleed > 0 && Math.random() < dt * 3 * e.bleed) particles.burst(x, 1.1 * e.size, z, { count: 1, color: '#7c0a08', speed: 0.3, up: 0, size: 0.05, life: 0.8, spread: 0.25 });
      if (Math.hypot(e.vx, e.vz) > 2.4 && Math.random() < dt * 14) particles.burst(x, 0.06, z, { count: 1, color: '#c9a878', speed: 0.5, up: 0.4, size: 0.2, life: 0.7, fall: 0.6, spread: 0.2, glow: 0.7 });
    }
  }

  // ---------- you ----------

  /** Your attack as a phase, see attackPose. */
  function phaseOfMe(m, t) {
    if (m.act === 'wind') return Math.min(1, t / m.len);
    if (m.act === 'charge') return 1;
    if (m.act === 'swing') return t < 0.05 ? 1 + t / 0.05 : 2 + ((t - 0.05) / 0.08) * 0.5;
    if (m.act === 'recover') return 2.5 + Math.min(1, t / m.len) * 1.5;
    return 4;
  }

  function drawMe(fight, look, alpha, dt, third, steady) {
    const { me: m, stats } = fight;
    const x = mix(m.px, m.x, alpha);
    const z = mix(m.pz, m.z, alpha);
    const t = m.t + alpha * DT;
    const moves = MOVES_OF[stats.weapon.kind];
    const ahead = m.act === 'wind' || m.act === 'charge'; // the blow counts up when it lands
    const n = ahead ? (m.comboT > HERO.combo ? 0 : m.combo % 3) : (m.combo + 2) % 3;
    const heavy = m.act === 'charge' || ((m.act === 'swing' || m.act === 'recover') && m.blow === 'heavy');
    const style = m.act === 'leap' ? 'thrust' : moves[heavy ? 3 : n];
    const phase = m.act === 'leap' ? 2 : phaseOfMe(m, t);
    const c = Math.cos(look.yaw);
    const s = Math.sin(look.yaw);
    const speed = Math.hypot(m.vx, m.vz);
    const turnX = look.yaw - last.yaw;
    const turnY = look.pitch - last.pitch;
    last = { ...look };
    const twoHanded = !stats.weapon.shield;
    const idle = m.guard ? (twoHanded ? 'cross' : 'guard') : { hurt: 'hurt', dodge: 'dodge', skill: 'skill' }[m.act] ?? (speed > 3 ? 'run' : 'idle');
    const side = (m.vx * c - m.vz * s) / HERO.dodge.speed;
    roll = mix(roll, steady ? 0 : m.act === 'dodge' ? -side * 0.1 : -side * 0.025, 1 - Math.exp(-dt * 14));
    shake = steady ? 0 : shake * Math.exp(-9 * dt);
    kick = steady ? 0 : kick * Math.exp(-11 * dt);
    const j = () => (Math.random() - 0.5) * shake;
    const bob = steady ? 0 : Math.abs(Math.sin(time * 7.4)) * 0.035 * Math.min(1, speed / 4) * (m.act === 'dodge' ? 0 : 1);
    const dead = fight.over === 'dead' ? Math.min(1, m.t / 0.9) ** 2 : 0;
    const eye = HERO.eye - (m.act === 'dodge' ? Math.sin(Math.min(1, t / m.len) * Math.PI) * 0.42 : 0) + bob;

    hands.root.visible = !third && !dead;
    myTrail.mesh.visible = false;
    if (third && !dead) {
      const back = 3;
      const at = new THREE.Vector3(x + c * 1.1 + s * back, eye + 0.72 - look.pitch * 1.1, z - s * 1.1 + c * back);
      const far = Math.hypot(at.x, at.z);
      if (far > WALL - 0.35) { at.x *= (WALL - 0.35) / far; at.z *= (WALL - 0.35) / far; }
      at.y = Math.max(0.35, at.y);
      camera.position.copy(at);
      camera.rotation.set(look.pitch - 0.1 + j() - kick * 0.4, look.yaw + j(), roll * 0.5);
    } else {
      camera.position.set(x, mix(eye, 0.32, dead), z);
      camera.rotation.set(mix(look.pitch, 0.42, dead) + j() - kick, look.yaw + j(), roll + dead * 1.1);
    }

    if (third || dead) {
      if (me.kit !== stats.weapon.kind) {
        me.actor?.dispose();
        me.trail?.dispose();
        me.kit = stats.weapon.kind;
        const look3 = { ...LOOKS.player, ...bodyKit(stats.weapon) };
        me.actor = new Actor('player', () => new Person(look3), look3);
        me.trail = new Trail(scene, '#cfe2ff');
        scene.add(me.actor.root);
      }
      me.actor.root.visible = third;
      me.actor.root.position.set(x, 0, z);
      me.actor.root.rotation.y = look.yaw + Math.PI;
      me.actor.update({ act: m.act, t, len: m.len, style, phase, lean: 0, drop: 0, right: m.vx * c - m.vz * s, forward: -m.vx * s - m.vz * c, guard: m.guard }, dt);
      me.trail.update(third && m.act === 'swing' ? me.actor.edge(style === 'slashL' ? 'L' : 'R') : null, dt);
    } else if (me.actor) { me.actor.root.visible = false; me.trail.update(null, dt); }
    if (!third) {
      hands.hold(stats.weapon);
      hands.update({ act: m.act, t, phase, style, idle, speed, turnX, turnY }, dt);
      const ready = m.act === 'charge' ? Math.min(1, t / m.len) : 0;
      hands.glow(m.riposte > 0 ? '#ffd98a' : '#ffe9c4', m.riposte > 0 ? 0.3 : ready ** 3 * 0.45);
      myTrail.update(m.act === 'swing' || (m.act === 'recover' && t < 0.05) ? hands.edge(style) : null, dt);
    }
  }

  function bodyKit(weapon) {
    const kits = { daggers: { right: 'dagger', left: 'dagger' }, brand: { right: 'brand' } };
    return { right: weapon.kind, ...kits[weapon.kind], shield: weapon.shield ? 'round' : null, two: ['trident', 'falx', 'hammer'].includes(weapon.kind) };
  }

  function drawShots(fight, alpha) {
    const seen = new Set();
    for (const s of fight.shots) {
      seen.add(s.id);
      let g = shots.get(s.id);
      if (!g) {
        g = new THREE.Group();
        if (s.type === 'net') for (let i = 0; i < 9; i += 1) g.add(mesh(new THREE.TorusGeometry(0.1 + i * 0.075, 0.009, 4, 18), 'linen', [0, 0, i * 0.03], [0, 0, i]));
        else {
          const w = s.type === 'spear' ? makeWeapon('spear') : fuse(new THREE.Group().add(mesh(rod(0.009, 0.009, 0.75, 6), 'wood'), mesh(new THREE.ConeGeometry(0.02, 0.08, 6), 'iron', [0, 0.4, 0]), mesh(box(0.05, 0.12, 0.004), 'red', [0, -0.32, 0]), mesh(box(0.004, 0.12, 0.05), 'red', [0, -0.32, 0])));
          w.rotation.x = Math.PI / 2;
          g.add(w);
        }
        scene.add(g);
        shots.set(s.id, g);
      }
      g.position.set(s.x + s.vx * DT * alpha, s.y, s.z + s.vz * DT * alpha);
      g.rotation.set(0, Math.atan2(s.vx, s.vz), s.type === 'net' ? time * 9 : 0);
    }
    for (const [id, g] of shots) if (!seen.has(id)) { g.removeFromParent(); g.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); shots.delete(id); }
    rings.forEach((r, i) => {
      const w = fight.waves[i];
      r.visible = !!w;
      if (!w) return;
      const size = w.r + 9 * DT * alpha;
      r.position.set(w.x, 0.12, w.z);
      r.scale.set(size, size, 1 + (1 - w.r / w.max) * 3);
      r.material.opacity = Math.min(1, (w.max - w.r) / 3);
      if (!calm) for (let n = 0; n < 3; n += 1) { const a = rand(0, 7); particles.burst(w.x + Math.cos(a) * size, 0.05, w.z + Math.sin(a) * size, { count: 1, color: '#c9a26c', speed: 0.7, up: 2, size: 0.2, life: 0.5, fall: 6, glow: 0.8 }); }
    });
  }

  // ---------- what happens ----------

  function event(e, fight) {
    const foe = foes[e.id];
    const few = calm ? 0.3 : 1;
    if (e.k === 'hit') {
      if (foe) foe.flash = 1;
      const blood = !e.status || e.status === 'bleed';
      if (blood) {
        particles.burst(e.x, e.y, e.z, { count: (e.execute ? 60 : e.weak || e.heavy ? 26 : 12) * few, color: '#8a0d0a', speed: e.execute ? 4.5 : 2.6, up: 1.2, size: 0.055, life: 0.8 });
        if (e.heavy || e.weak || Math.random() < 0.3) stains.add(e.x + rand(-0.5, 0.5), e.z + rand(-0.5, 0.5), e.execute ? 1.6 : 0.8);
      }
      if (!e.status) { shake = Math.max(shake, e.execute ? 0.07 : e.heavy ? 0.035 : 0.012); kick += e.heavy ? 0.03 : 0.008; }
      if (e.weak) particles.burst(e.x, e.y, e.z, { count: 12 * few, color: '#ffcf80', speed: 3.4, size: 0.04, life: 0.35, glow: 2.6 });
    }
    if (e.k === 'clank') { particles.burst(e.x, e.y, e.z, { count: 14 * few, color: '#ffd690', speed: 3.5, size: 0.028, life: 0.35, glow: 3 }); shake = Math.max(shake, 0.012); }
    if (e.k === 'parry' || e.k === 'block') {
      const { me: m } = fight;
      const way = new THREE.Vector3(e.x - m.x, 0, e.z - m.z).setLength(0.75);
      const good = e.k === 'parry';
      particles.burst(m.x + way.x, 1.42, m.z + way.z, { count: (good ? 46 : 12) * few, color: good ? '#ffdf9a' : '#ffc27a', speed: good ? 5 : 2.6, size: 0.032, life: good ? 0.5 : 0.3, glow: 3.4 });
      shake = Math.max(shake, good ? 0.045 : 0.02);
    }
    if (e.k === 'hurt') { shake = Math.max(shake, 0.05 + e.n * 0.0012); kick -= 0.05; }
    if (e.k === 'blow' && e.wave) { shake = Math.max(shake, 0.09); particles.burst(e.x, 0.1, e.z, { count: 70 * few, color: '#b8935f', speed: 5, up: 2.4, size: 0.26, life: 1, fall: 5, glow: 0.8 }); }
    if (e.k === 'broken') particles.burst(e.x, 1.7, e.z, { count: 30 * few, color: '#ffe2a0', speed: 3, size: 0.045, life: 0.7, fall: 3, glow: 2.4 });
    if (e.k === 'kill') { stains.add(e.x, e.z, 2.4); particles.burst(e.x, 0.2, e.z, { count: 26 * few, color: '#c2a070', speed: 1.8, up: 0.6, size: 0.24, life: 1.1, fall: 1.4, glow: 0.8 }); }
    if (e.k === 'dodge') particles.burst(fight.me.x, 0.06, fight.me.z, { count: 10 * few, color: '#c9a878', speed: 1.4, up: 0.5, size: 0.2, life: 0.7, fall: 1, glow: 0.8 });
    if (e.k === 'skill') skillShow(e.id, fight, few);
    if (e.k === 'won' || e.k === 'dead') { verdict = e.k === 'won' ? 'up' : 'down'; verdictAt = time; }
  }

  function skillShow(id, { me: m }, few) {
    const [fx, fz] = [-Math.sin(m.yaw), -Math.cos(m.yaw)];
    const fan = (n, far, o) => { for (let i = 0; i < n * few; i += 1) { const a = rand(-0.75, 0.75); const d = rand(0.6, far); const [x, z] = [fx * Math.cos(a) - fz * Math.sin(a), fz * Math.cos(a) + fx * Math.sin(a)]; particles.burst(m.x + x * d, rand(0.4, 1.7), m.z + z * d, { count: 1, ...o }); } };
    if (id === 'sand') fan(80, 4, { color: '#d9b988', speed: 0.8, up: 0.3, size: 0.17, life: 0.9, fall: 1.4, glow: 0.9 });
    if (id === 'fire') fan(130, 6, { color: Math.random() < 0.5 ? '#ff7a1e' : '#ffc04a', speed: 1.2, up: 1.4, size: 0.28, life: 0.75, fall: -1.5, glow: 2.6 });
    if (id === 'cry' || id === 'whirl') for (let i = 0; i < 60 * few; i += 1) { const a = (i / 60) * 6.3; particles.burst(m.x + Math.sin(a) * 1.4, id === 'cry' ? 0.2 : 1.1, m.z + Math.cos(a) * 1.4, { count: 1, color: id === 'cry' ? '#e0c79a' : '#dfe9ff', speed: 3, up: 0.3, size: 0.1, life: 0.45, fall: 1, glow: 1.6 }); }
    if (id === 'javelin') for (let d = 1; d < 14; d += 0.35) particles.burst(m.x + fx * d, 1.5, m.z + fz * d, { count: 1, color: '#fff0cf', speed: 0.12, up: 0, size: 0.06, life: 0.35, fall: 0, glow: 2 });
    shake = Math.max(shake, 0.03);
  }

  // ---------- each frame ----------

  function drawKing(dt, watching) {
    const up = verdict && time - verdictAt > 0.7;
    const s = { ...still, idle: up ? 'judge' : 'sit' };
    king.update(s, dt);
    king.root.position.z = arena.throne.z + (up ? 0.55 : 0);
    // His head follows whoever he watches.
    const head = king.who.bones?.head;
    if (head && watching) head.rotation.y = Math.max(-0.9, Math.min(0.9, Math.atan2(watching.x - king.root.position.x, watching.z - king.root.position.z)));
    const thumb = king.who.bones?.haR;
    if (thumb) {
      if (!king.thumb) { king.thumb = mesh(rod(0.016, 0.019, 0.11, 8), 'skinPale', [0, 0.06, 0]); thumb.add(king.thumb); }
      king.thumb.visible = !!up;
      if (up && verdict === 'down') thumb.rotateX(Math.PI);
    }
    guards.forEach((g) => g.update({ ...still, idle: 'spearRest' }, dt));
  }

  /**
   * @param view { fight, alpha, look, third, steady, place } place: 'fight', 'menu', 'shop', 'bet' or 'title'
   */
  function draw({ fight, alpha, look, third, steady = false, place, favour }, dt) {
    time += dt;
    joy = mix(joy, place === 'fight' && fight ? (fight.over === 'won' ? 1 : fight.over === 'dead' ? 0.75 : fight.favour / 100) : favour, 1 - Math.exp(-dt * 4));
    arena.update(time, dt, joy);
    market.visible = place === 'shop' || place === 'bet';
    merchant.root.visible = place === 'shop';
    gambler.root.visible = place === 'bet';
    if (market.visible) (place === 'bet' ? gambler : merchant).update({ ...still, idle: 'rest' }, dt);
    if (place === 'fight' && fight) {
      drawMe(fight, look, alpha, dt, third, steady || calm);
      for (const f of foes) drawFoe(f, alpha, dt);
      drawShots(fight, alpha);
    } else {
      hands.root.visible = false;
      myTrail.mesh.visible = false;
      if (me.actor) me.actor.root.visible = false;
      rings.forEach((r) => { r.visible = false; });
      const wide = camera.aspect > 1.2;
      if (market.visible) {
        camera.position.set(wide ? 1 : 0.2, 1.62, 5.1);
        camera.lookAt(wide ? 1.05 : 0.2, wide ? 1.25 : 0.7, 1.4);
      } else if (place === 'title') {
        const a = calm ? 0.35 : time * 0.045 + 0.35;
        camera.position.set(Math.sin(a) * 11.5, 3.1, Math.cos(a) * 11.5);
        camera.lookAt(-Math.sin(a) * 6, 5.4, -Math.cos(a) * 6);
      } else {
        const a = calm ? 0 : Math.sin(time * 0.13) * 0.2;
        camera.position.set(Math.sin(a) * 8, 1.9, Math.cos(a) * 8);
        camera.lookAt(0, 4, -WALL);
      }
    }
    if (!calm && Math.random() < dt * 14) { // dust in the light
      const a = rand(0, 7);
      particles.burst(Math.cos(a) * rand(0, ARENA), rand(0.4, 4), Math.sin(a) * rand(0, ARENA), { count: 1, color: '#ffe3b0', speed: 0.12, up: 0.03, size: 0.022, life: 5, fall: 0.01, glow: 0.8 });
    }
    drawKing(dt, place === 'fight' ? fight?.me : null);
    particles.update(dt);
    if (composer) composer.render();
    else renderer.render(scene, camera);
    adapt(dt);
  }

  const spot = new THREE.Vector3();
  return {
    draw, event, enterFight, clearFoes, resize, setQuality,
    setFloor: (floor) => arena.setFloor(floor),
    /** Where a place in the arena is on the screen, or null if it is behind you. */
    screenOf(x, y, z) {
      spot.set(x, y, z).project(camera);
      return spot.z > 1 ? null : [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
    },
    info: () => ({ ratio, ...renderer.info.render, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
    three: { scene, camera, renderer },
  };
}
