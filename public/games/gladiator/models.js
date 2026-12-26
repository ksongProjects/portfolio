// Finished models from assets/manifest.json take the place of the built-in shapes, one slot at a time.
// ASSETS.md beside this file says what a model has to contain.
import * as THREE from '../vendor/three.js';
import { REACH, makeShield, makeWeapon } from './craft.js';
import { LOOKS, phaseOf, shine } from './people.js';

const ROOT = new URL('./assets/', import.meta.url);
let slots = {};
let loader = null;
const loading = new Map();

export async function readManifest() {
  try {
    const res = await fetch(new URL('manifest.json', ROOT));
    slots = (await res.json()).models ?? {};
  } catch { slots = {}; }
  return slots;
}
/** For the model viewer: shows a file without listing it in the manifest. */
export function tryModel(slot, entry) { slots[slot] = entry; loading.delete(slot); }
export const hasModel = (slot) => Object.hasOwn(slots, slot);

/** Loads a model once. Gives null if the slot is empty or its file is broken, so the game goes on without it. */
export function loadModel(slot) {
  if (!hasModel(slot)) return Promise.resolve(null);
  if (!loading.has(slot)) {
    loader ??= new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
    const info = slots[slot];
    loading.set(slot, loader.loadAsync(new URL(info.file, ROOT).href).then((gltf) => {
      gltf.scene.traverse((m) => { if (m.isMesh) { m.castShadow = slot !== 'arena'; m.receiveShadow = true; m.frustumCulled = !m.isSkinnedMesh; } });
      return { ...info, gltf };
    }).catch((error) => { console.error(`Gladiator model ${slot}:`, error); return null; }));
  }
  return loading.get(slot);
}

/** A still thing: a weapon, a shield, a hand, the arena. */
export async function loadThing(slot) {
  const model = await loadModel(slot);
  if (!model && slot.endsWith('.left')) { // a right hand can serve as the left one
    const right = await loadThing(slot.replace('.left', '.right'));
    if (right) right.children[0].scale.x *= -1;
    return right;
  }
  if (!model) return null;
  const g = new THREE.Group();
  const copy = model.gltf.scene.clone(true);
  copy.scale.multiplyScalar(model.scale ?? 1);
  g.add(copy);
  return g;
}

const LOOPS = new Set(['idle', 'walk', 'guard', 'broken', 'sit', 'judge', 'rest', 'aim']);

/** A living model. Its clips never run on their own clock: the rules say how far each one is. */
export class ModelActor {
  /** @param kit { right, left, shield } to put into his hands, unless the model brings its own weapons */
  constructor(model, kit) {
    this.root = new THREE.Group();
    this.body = THREE.cloneModel(model.gltf.scene);
    this.body.scale.multiplyScalar(model.scale ?? 1);
    this.root.add(this.body);
    this.hits = model.hits ?? {};
    this.mixer = new THREE.AnimationMixer(this.body);
    this.clips = new Map();
    for (const clip of model.gltf.animations) {
      const name = Object.entries(model.clips ?? {}).find(([, own]) => own === clip.name)?.[0] ?? clip.name;
      const action = this.mixer.clipAction(clip);
      action.play();
      action.paused = true;
      action.setEffectiveWeight(0);
      this.clips.set(name, { action, length: clip.duration, weight: 0 });
    }
    this.time = Math.random() * 5;
    this.tips = Object.fromEntries(['r', 'l'].map((s) => [s, [this.body.getObjectByName(`grip_${s}`), this.body.getObjectByName(`tip_${s}`)]]));
    let armed = false;
    this.body.traverse((m) => { armed ||= m.isMesh && /weapon|blade/i.test(m.name); });
    if (kit && !armed) this.arm(kit);
  }

  arm({ right, left, shield }) {
    const give = (node, slot, stand) => {
      if (!node) return;
      const scale = 1 / (node.getWorldScale(new THREE.Vector3()).x || 1); // rigs are often in centimetres
      const hold = (g) => {
        g.scale.setScalar(scale);
        g.traverse((m) => { m.name = slot; }); // so that it glows, see below
        node.add(g);
        this.shiny = null;
      };
      hold(stand);
      loadThing(slot).then((g) => { if (g) { stand.removeFromParent(); hold(g); } });
    };
    for (const [side, kind] of [['r', right], ['l', left]]) {
      const [grip, tip] = this.tips[side];
      if (!kind || !grip) continue;
      give(grip, `weapon.${kind}`, makeWeapon(kind));
      if (!tip) {
        const end = new THREE.Object3D();
        end.position.y = REACH[kind] / (grip.getWorldScale(new THREE.Vector3()).x || 1);
        grip.add(end);
        this.tips[side][1] = end;
      }
    }
    if (shield) give(this.body.getObjectByName('shield_l') ?? this.tips.l[0], `shield.${shield}`, makeShield(shield));
  }

  has(name) { return this.clips.has(name); }

  update(s, dt) {
    this.time += dt;
    const phase = s.phase ?? phaseOf(s);
    const speed = Math.hypot(s.right, s.forward);
    let name = s.idle ?? 'idle';
    let at = null;
    if (phase < 4 && this.has(s.style)) {
      name = s.style;
      // The blow sits at `hit` of the clip. Before it the clip follows the wind-up, after it the recovery.
      const hit = this.hits[name] ?? 0.5;
      at = phase <= 2 ? hit * (phase <= 1 ? phase * 0.8 : 0.8 + (phase - 1) * 0.2) : hit + (1 - hit) * ((phase - 2) / 2);
    } else if (['dead', 'reel', 'broken', 'hop'].includes(s.act) && this.has(s.act)) {
      name = s.act;
      if (!LOOPS.has(name)) at = Math.min(1, s.t / (name === 'dead' ? 1.1 : s.len || 0.5));
    } else if (speed > 0.4 && this.has('walk')) name = 'walk';
    else if (s.guard && this.has('guard')) name = 'guard';
    if (!this.has(name)) name = 'idle';
    const fade = 1 - Math.exp(-dt * 18);
    for (const [id, c] of this.clips) {
      c.weight += ((id === name ? 1 : 0) - c.weight) * fade;
      c.action.setEffectiveWeight(c.weight);
      if (id === name) {
        if (at !== null) c.action.time = Math.min(0.999, at) * c.length;
        else c.action.time = (c.action.time + dt * (id === 'walk' ? Math.min(2, speed / 1.6) * (s.forward < -0.3 ? -1 : 1) : 1) + c.length) % c.length;
      }
    }
    this.mixer.update(0);
  }

  edge(side = 'R') {
    const [grip, tip] = this.tips[side.toLowerCase()][1] ? this.tips[side.toLowerCase()] : this.tips.r;
    if (!tip) return null;
    this.root.updateMatrixWorld(true);
    const end = tip.getWorldPosition(new THREE.Vector3());
    const start = grip ? grip.getWorldPosition(new THREE.Vector3()).lerp(end, 0.35) : end.clone().add(new THREE.Vector3(0, -0.3, 0));
    return [start, end];
  }

  glow(color, amount) {
    const weapons = [];
    this.body.traverse((m) => { if (m.isMesh && /weapon|blade|shield/i.test(m.name)) weapons.push({ children: [m] }); });
    shine(this, weapons, color, amount);
  }

  dispose() { this.root.removeFromParent(); this.mixer.stopAllAction(); if (this.shiny) this.shiny.forEach((m) => m.dispose()); }
}

/**
 * Someone in the arena. Shows the built-in body until the model of the slot has arrived, if there is one.
 * @param make builds the stand-in
 * @param look what he carries, from LOOKS
 */
export class Actor {
  constructor(slot, make, look = LOOKS[slot.replace('foe.', '')]) {
    this.root = new THREE.Group();
    this.who = make();
    this.root.add(this.who.root);
    this.gone = false;
    if (hasModel(slot)) {
      loadModel(slot).then((model) => {
        if (!model || this.gone) return;
        this.who.dispose();
        this.root.updateMatrixWorld(true);
        this.who = new ModelActor(model, look);
        this.root.add(this.who.root);
      });
    }
  }

  update(s, dt) { this.who.update(s, dt); }

  edge(side) { return this.who.edge(side); }

  glow(color, amount) { this.who.glow(color, amount); }

  dispose() { this.gone = true; this.who.dispose(); this.root.removeFromParent(); }
}
