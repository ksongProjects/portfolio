// People and lions built from simple shapes. They stand in until real models are listed in assets/manifest.json.
import * as THREE from '../vendor/three.js';
import { REACH, ball, box, fuse, makeShield, makeWeapon, material, mesh, mix, rand, rod, sculpt, smooth, turned } from './craft.js';
import { ATTACKS, POSES } from './poses.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** From [right, up, forward] to model space, which looks along +z with its right side at -x. */
const place = ([r, u, f]) => V(-r, u, f);

// Bone lengths of a 1.8 m person
const THIGH = 0.44;
const SHIN = 0.42;
const UPPER = 0.3;
const FORE = 0.27;

// ---------- bodies ----------

const limbs = new Map(); // the same muscles serve everyone
export function limb(name) {
  if (!limbs.has(name)) {
    limbs.set(name, {
      upper: () => sculpt(turned([[0.03, -0.03], [0.055, 0], [0.06, 0.05], [0.053, 0.16], [0.044, 0.26], [0.042, 0.31]], 16), [[0, 0.14, 0.05, 0.06, 0.017], [0, 0.17, -0.05, 0.07, 0.012], [0, 0.02, 0, 0.06, 0.012]]),
      fore: () => sculpt(turned([[0.042, -0.02], [0.047, 0.04], [0.045, 0.09], [0.034, 0.2], [0.028, 0.27]], 14), [[0.03, 0.06, 0.02, 0.05, 0.008]]),
      thigh: () => sculpt(turned([[0.05, -0.05], [0.088, 0], [0.09, 0.07], [0.076, 0.22], [0.058, 0.37], [0.054, 0.46]], 18), [[0, 0.2, 0.08, 0.11, 0.014], [0.03, 0.36, 0.05, 0.05, 0.008]]),
      shin: () => sculpt(turned([[0.05, -0.02], [0.054, 0.04], [0.054, 0.12], [0.04, 0.28], [0.032, 0.42]], 16), [[0, 0.12, -0.05, 0.08, 0.02], [0, 0, 0.05, 0.04, 0.008]]),
      hand: () => sculpt(ball(0.045, 12, 10), [[0.03, -0.01, 0.03, 0.025, 0.014]]),
      foot: () => sculpt(ball(0.06, 14, 10), []),
      torso: () => {
        const g = turned([[0.05, -0.06], [0.135, -0.03], [0.142, 0.04], [0.135, 0.13], [0.15, 0.24], [0.178, 0.36], [0.188, 0.43], [0.17, 0.5], [0.105, 0.55], [0.062, 0.58], [0.056, 0.64]], 30);
        sculpt(g, [
          [0.08, 0.4, 0.17, 0.075, 0.03], [-0.08, 0.4, 0.17, 0.075, 0.03], // chest
          [0.18, 0.46, 0, 0.08, 0.035], [-0.18, 0.46, 0, 0.08, 0.035], // shoulders
          ...[0.05, 0.13, 0.21].flatMap((y) => [[0.035, y, 0.15, 0.03, 0.011], [-0.035, y, 0.15, 0.03, 0.011]]), // belly
          [0, 0.3, 0.17, 0.03, -0.016], [0.12, 0.34, -0.12, 0.09, 0.018], [-0.12, 0.34, -0.12, 0.09, 0.018], [0, 0.3, -0.16, 0.03, -0.014],
        ]);
        return g.scale(1, 1, 0.68);
      },
      head: () => sculpt(ball(0.1, 26, 20).scale(0.86, 1.18, 1), [
        [0, -0.01, 0.105, 0.016, 0.028], [0, -0.09, 0.07, 0.035, 0.018], [0, 0.028, 0.095, 0.05, 0.008], [0.035, 0.008, 0.09, 0.016, -0.012], [-0.035, 0.008, 0.09, 0.016, -0.012],
        [0.05, -0.05, 0.06, 0.03, 0.006], [-0.05, -0.05, 0.06, 0.03, 0.006], [0.085, 0, 0, 0.018, 0.016], [-0.085, 0, 0, 0.018, 0.016], [0, -0.045, 0.095, 0.014, 0.008],
      ]),
      pelvis: () => ball(0.15, 18, 12).scale(1, 0.72, 0.78),
    }[name]());
  }
  return limbs.get(name);
}

const HELMETS = {
  none: (g, look) => {
    g.add(mesh(sculpt(ball(0.106, 20, 14).scale(0.9, 1.12, 1.02), [[0, 0, 0.1, 0.09, -0.04], [0, -0.1, 0.03, 0.09, -0.05]]), 'hair', [0, 0.02, -0.012]));
    if (look.beard) g.add(mesh(ball(0.05, 12, 8), 'hair', [0, -0.09, 0.055], [0, 0, 0], [1.1, 0.9, 0.8]));
  },
  bald: (g) => g.add(mesh(ball(0.05, 12, 8), 'hair', [0, -0.09, 0.055], [0, 0, 0], [1.1, 0.8, 0.8])),
  murmillo: (g, look) => {
    const metal = look.metal ?? 'bronze';
    dome(g, metal);
    g.add(mesh(turned([[0.12, 0], [0.2, -0.015], [0.205, -0.005], [0.12, 0.02]], 28), metal, [0, 0.03, 0]));
    mask(g, metal);
    const fin = new THREE.Shape();
    fin.moveTo(-0.15, 0); fin.quadraticCurveTo(-0.17, 0.2, 0, 0.21); fin.quadraticCurveTo(0.16, 0.2, 0.17, 0.04); fin.quadraticCurveTo(0, 0.13, -0.15, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }), metal, [0.007, 0.06, 0], [0, -Math.PI / 2, 0]));
    if (look.plume) g.add(mesh(sculpt(box(0.03, 0.09, 0.3), []), look.plume, [0, 0.27, -0.01]));
  },
  thraex: (g, look) => {
    HELMETS.murmillo(g, { ...look, plume: null });
    g.add(mesh(new THREE.ConeGeometry(0.02, 0.09, 8), look.metal ?? 'bronze', [0, 0.25, 0.14], [1.9, 0, 0]), mesh(ball(0.028), look.metal ?? 'bronze', [0, 0.25, 0.1]));
    for (const s of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.02, 0.24, 6), 'white', [s * 0.12, 0.2, -0.02], [-0.25, 0, s * 0.15]));
  },
  egg: (g, look) => {
    dome(g, look.metal ?? 'iron');
    g.add(mesh(ball(0.122, 22, 14), look.metal ?? 'iron', [0, -0.02, 0.012], [0, 0, 0], [0.92, 1.15, 1]), mesh(box(0.012, 0.045, 0.21), look.metal ?? 'iron', [0, 0.14, 0]));
    for (const s of [-1, 1]) g.add(mesh(ball(0.016, 10, 8), 'pupil', [s * 0.04, 0.01, 0.118]));
  },
  cap: (g) => g.add(mesh(turned([[0, 0.2], [0.05, 0.14], [0.1, 0.05], [0.112, 0]], 18), 'oldBronze', [0, 0.03, -0.005])),
  bull: (g) => {
    dome(g, 'dark');
    g.add(mesh(ball(0.12, 18, 12), 'dark', [0, -0.02, 0.03], [0, 0, 0], [0.95, 1.05, 1]), mesh(ball(0.07, 14, 10), 'dark', [0, -0.055, 0.125], [0, 0, 0], [1, 0.8, 0.9]), mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 14), 'gold', [0, -0.095, 0.185]));
    for (const s of [-1, 1]) {
      g.add(mesh(ball(0.014, 8, 6), 'ember', [s * 0.045, 0.025, 0.135]));
      g.add(mesh(new THREE.TorusGeometry(0.13, 0.024, 8, 14, 1.5), 'bone', [s * 0.115, 0.2, 0.02], [0, 0, s > 0 ? -1.75 : Math.PI + 0.25]));
      g.add(mesh(new THREE.ConeGeometry(0.024, 0.1, 8), 'bone', [s * 0.235, 0.255, 0.02], [0, 0, s * 0.1]));
    }
  },
  wing: (g, look) => {
    dome(g, look.metal);
    mask(g, look.metal);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i += 1) g.add(mesh(ball(0.03, 8, 6), look.metal, [s * (0.125 + i * 0.012), 0.1 + i * 0.035, -0.02 - i * 0.03], [-0.7, 0, s * -0.2], [0.25, 2.4 - i * 0.2, 0.7]));
  },
  laurel: (g) => {
    HELMETS.none(g, { beard: true });
    for (let i = 0; i < 18; i += 1) { const a = (i / 18) * Math.PI * 2; g.add(mesh(ball(0.02, 6, 4), 'gold', [Math.sin(a) * 0.105, 0.06 + Math.abs(Math.cos(a)) * 0.01, Math.cos(a) * 0.118 - 0.01], [0.5, a, 0.6], [0.5, 1.6, 0.4])); }
  },
};
function dome(g, metal) { g.add(mesh(new THREE.SphereGeometry(0.122, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), metal, [0, 0.03, 0], [0, 0, 0], [0.95, 1.05, 1.02])); }
function mask(g, metal) {
  // A visor with round eye grids and a neck guard.
  g.add(mesh(new THREE.CylinderGeometry(0.119, 0.105, 0.15, 22, 1, true, -1.45, 2.9), metal, [0, -0.045, 0.006]), mesh(new THREE.CylinderGeometry(0.119, 0.14, 0.13, 18, 1, true, 1.6, 3.08), metal, [0, -0.035, -0.004]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 14), 'pupil', [s * 0.045, 0, 0.114], [Math.PI / 2, 0, s * -0.4]), mesh(new THREE.TorusGeometry(0.031, 0.005, 6, 16), metal, [s * 0.045, 0, 0.117], [0, s * 0.4, 0]));
  g.add(mesh(box(0.01, 0.13, 0.01), metal, [0, -0.045, 0.126]));
}

/**
 * What each school wears. right, left: weapons; shield replaces the left one. two: both hands on the weapon.
 * manica: padded sword arm. greaves: which shins are covered.
 */
export const LOOKS = {
  tiro: { right: 'sword', shield: 'buckler', helmet: 'none', cloth: 'linen' },
  murmillo: { right: 'sword', shield: 'scutum', helmet: 'murmillo', plume: 'red', cloth: 'red', manica: true, greaves: 'l' },
  retiarius: { right: 'trident', left: 'net', helmet: 'none', beard: true, cloth: 'blue', galerus: true, manicaLeft: true, skin: 'skinDark' },
  thraex: { right: 'sica', shield: 'square', helmet: 'thraex', cloth: 'red', manica: true, greaves: 'lr' },
  hoplomachus: { right: 'spear', shield: 'round', helmet: 'murmillo', plume: 'blue', metal: 'oldBronze', cloth: 'blue', manica: true, greaves: 'lr' },
  sagittarius: { left: 'bow', helmet: 'cap', cloth: 'linen', chest: 'leather', manicaLeft: true },
  dimachaerus: { right: 'sword', left: 'sword', helmet: 'wing', metal: 'iron', cloth: 'linen', manica: true, manicaLeft: true, greaves: 'lr' },
  cestus: { right: 'fist', left: 'fist', helmet: 'bald', cloth: 'red', skin: 'skinDark', bulk: 1.12 },
  secutor: { right: 'sword', shield: 'scutum', helmet: 'egg', cloth: 'linen', manica: true, greaves: 'l', bulk: 1.05 },
  brute: { right: 'hammer', two: true, helmet: 'bull', cloth: 'fur', fur: true, skin: 'skinPale', bulk: 1.22, greaves: 'lr', metal: 'dark' },
  warden: { right: 'hammer', two: true, helmet: 'murmillo', plume: 'red', metal: 'dark', cloth: 'red', chest: 'dark', cape: 'red', greaves: 'lr', manica: true, bulk: 1.15 },
  scorpion: { right: 'trident', left: 'net', helmet: 'thraex', metal: 'dark', cloth: 'purple', galerus: true, manica: true, manicaLeft: true, greaves: 'lr', skin: 'skinDark' },
  tempest: { right: 'sword', left: 'sword', helmet: 'wing', metal: 'gold', cloth: 'blue', chest: 'iron', cape: 'blue', greaves: 'lr' },
  champion: { right: 'sword', shield: 'royal', helmet: 'murmillo', plume: 'purple', metal: 'gold', cloth: 'purple', chest: 'gold', cape: 'purple', greaves: 'lr', manica: true, bulk: 1.08 },
  king: { helmet: 'laurel', robe: 'white', sash: 'purple', bulk: 1.1 },
  praetorian: { right: 'spear', shield: 'round', helmet: 'murmillo', plume: 'purple', metal: 'gold', cloth: 'purple', chest: 'gold', cape: 'purple', greaves: 'lr' },
  merchant: { helmet: 'none', beard: true, robe: 'linen', sash: 'red', skin: 'skin' },
  gambler: { helmet: 'none', robe: 'purple', sash: 'gold', skin: 'skin' },
  player: { cloth: 'red', manica: true, greaves: 'lr', helmet: 'murmillo', plume: 'red', metal: 'oldBronze', chest: 'leather' },
};

const BONES = ['pelvis', 'chest', 'head', 'uaR', 'uaL', 'faR', 'faL', 'haR', 'haL', 'thR', 'thL', 'shR', 'shL', 'ftR', 'ftL'];

function buildBody(look) {
  const bones = Object.fromEntries(BONES.map((id) => [id, new THREE.Group()]));
  const skin = look.skin ?? 'skin';
  const metal = look.metal ?? 'bronze';
  const wear = (id, ...parts) => bones[id].add(...parts);
  wear('chest', mesh(limb('torso'), skin));
  wear('pelvis', mesh(limb('pelvis'), look.robe ?? skin));
  wear('head', mesh(limb('head'), skin));
  for (const s of [-1, 1]) wear('head', mesh(ball(0.013, 10, 8), 'eye', [s * 0.034, 0.01, 0.083]), mesh(ball(0.0075, 8, 6), 'pupil', [s * 0.034, 0.01, 0.093]));
  if (HELMETS[look.helmet]) HELMETS[look.helmet](bones.head, look);
  for (const side of ['R', 'L']) {
    wear(`ua${side}`, mesh(limb('upper'), skin));
    wear(`fa${side}`, mesh(limb('fore'), skin));
    wear(`ha${side}`, mesh(limb('hand'), skin));
    wear(`th${side}`, mesh(limb('thigh'), skin));
    wear(`sh${side}`, mesh(limb('shin'), skin));
    wear(`ft${side}`, mesh(limb('foot'), 'leather', [0, -0.035, 0.05], [0, 0, 0], [0.75, 0.55, 1.95]), mesh(rod(0.04, 0.045, 0.07, 10), 'leather', [0, 0.01, 0]));
    for (let i = 0; i < 3; i += 1) wear(`sh${side}`, mesh(new THREE.TorusGeometry(0.041 - i * -0.004, 0.005, 5, 14), 'leather', [0, 0.38 - i * 0.055, 0], [Math.PI / 2 + (i % 2 ? 0.25 : -0.25), 0, 0]));
    if (look[side === 'R' ? 'manica' : 'manicaLeft']) {
      for (let i = 0; i < 6; i += 1) wear(`ua${side}`, mesh(turned([[0.07 - i * 0.003, 0], [0.074 - i * 0.003, 0.03], [0.062 - i * 0.003, 0.055]], 14), i % 2 ? 'linen' : 'leather', [0, i * 0.045 - 0.01, 0]));
      for (let i = 0; i < 6; i += 1) wear(`fa${side}`, mesh(turned([[0.056 - i * 0.003, 0], [0.06 - i * 0.003, 0.025], [0.05 - i * 0.003, 0.05]], 14), i % 2 ? 'linen' : 'leather', [0, i * 0.04 - 0.01, 0]));
    } else wear(`fa${side}`, mesh(turned([[0.041, 0], [0.043, 0.01], [0.037, 0.075], [0.034, 0.08]], 14), 'leather', [0, 0.16, 0]));
    if (look.greaves?.includes(side.toLowerCase())) {
      wear(`sh${side}`, mesh(sculpt(new THREE.CylinderGeometry(0.062, 0.043, 0.42, 16, 6, true, -1.7, 3.4), [[0, 0.17, 0.06, 0.05, 0.016]]), metal, [0, 0.17, 0.006], [Math.PI, Math.PI, 0]));
    }
  }
  if (look.galerus) wear('chest', mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 16, 1, true, 0.4, 2.3), metal, [0.12, 0.53, 0], [0, 0, -0.25]));
  if (look.chest) {
    const plate = limb('torso').clone().scale(1.07, 1, 1.12);
    wear('chest', mesh(plate, look.chest));
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; wear('pelvis', mesh(box(0.05, 0.2, 0.012), look.chest === 'leather' ? 'leather' : 'red', [Math.sin(a) * 0.165, -0.13, Math.cos(a) * 0.13], [Math.cos(a) * -0.12, a, 0])); }
  }
  if (look.robe) {
    wear('chest', mesh(limb('torso').clone().scale(1.13, 1, 1.25), look.robe));
    wear('chest', mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 26), look.sash ?? 'gold', [0, 0.28, 0.01], [Math.PI / 2, 0.75, 0], [1, 0.72, 1]));
    for (const side of ['R', 'L']) wear(`ua${side}`, mesh(turned([[0.075, -0.02], [0.085, 0.1], [0.1, 0.24]], 14), look.robe));
    wear('pelvis', mesh(turned([[0.165, 0.1], [0.19, -0.1], [0.25, -0.5], [0.29, -0.84]], 22), look.robe, [0, 0, 0], [0, 0, 0], [1, 1, 0.85]));
  } else {
    // Loincloth and a wide belt
    const skirt = turned([[0.155, 0.04], [0.175, -0.08], [0.2, -0.25]], 26);
    const p = skirt.attributes.position;
    for (let i = 0; i < p.count; i += 1) { const a = Math.atan2(p.getX(i), p.getZ(i)); const k = 1 + Math.sin(a * 9) * 0.035 * (p.getY(i) < 0 ? 1 : 0); p.setXYZ(i, p.getX(i) * k, p.getY(i) - Math.cos(a) * 0.03 * (p.getY(i) < -0.2 ? 1 : 0), p.getZ(i) * k * 0.85); }
    skirt.computeVertexNormals();
    wear('pelvis', mesh(skirt, look.cloth ?? 'linen'), mesh(turned([[0.155, 0], [0.165, 0.02], [0.165, 0.09], [0.152, 0.11]], 26), look.fur ? 'leather' : metal, [0, 0.015, 0], [0, 0, 0], [1, 1, 0.8]), mesh(ball(0.035, 12, 8), 'gold', [0, 0.07, 0.125], [0, 0, 0], [1, 1, 0.4]));
  }
  if (look.fur) wear('chest', mesh(sculpt(turned([[0.12, 0.56], [0.23, 0.47], [0.24, 0.38], [0.2, 0.33]], 26), Array.from({ length: 30 }, () => [rand(-0.24, 0.24), rand(0.33, 0.56), rand(-0.2, 0.2), 0.03, 0.03])), 'fur', [0, 0, 0], [0, 0, 0], [1, 1, 0.8]));
  Object.values(bones).forEach(fuse);
  return bones;
}

// ---------- joints ----------

const X = V();
const Y = V();
const Z = V();
const M = new THREE.Matrix4();
/** Puts a bone at `from`, pointing its +y at `to` and its +z roughly along `front`. */
export function point(bone, from, to, front, length) {
  bone.position.copy(from);
  Y.subVectors(to, from);
  const long = Y.length() || 1;
  Y.divideScalar(long);
  Z.copy(front).addScaledVector(Y, -front.dot(Y));
  if (Z.lengthSq() < 1e-6) Z.set(Y.y, -Y.x, 0.01);
  Z.normalize();
  X.crossVectors(Y, Z);
  bone.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  if (length) bone.scale.y = long / length;
}

/** Where the elbow or knee goes, given both ends. */
function bendJoint(a, b, upper, lower, toward) {
  const dir = b.clone().sub(a);
  const far = Math.min(dir.length(), (upper + lower) * 0.999) || 0.001;
  dir.normalize();
  const along = (upper * upper - lower * lower + far * far) / (2 * far);
  const out = toward.clone().addScaledVector(dir, -toward.dot(dir)).normalize();
  const joint = a.clone().addScaledVector(dir, along).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - along * along)));
  const end = a.clone().addScaledVector(dir, far);
  return [joint, end];
}

const NUMBERS = ['twist', 'bend', 'drop', 'wide', 'stagger', 'kick', 'look', 'sit'];
const PLACES = ['rh', 'rd', 'lh', 'ld'];
export const blend = (a, b, k) => {
  const out = {};
  for (const n of NUMBERS) out[n] = mix(a[n] ?? 0, b[n] ?? 0, k);
  for (const p of PLACES) out[p] = a[p].map((v, i) => mix(v, b[p][i], k));
  return out;
};
const flip = ([r, u, f]) => [-r, u, f];
const mirrored = (p) => ({ ...p, rh: flip(p.lh), rd: flip(p.ld), lh: flip(p.rh), ld: flip(p.rd), twist: -p.twist });

/** Where in an attack a fighter is: 0 to 1 drawing back, to 2 the blow, to 3 carried through, to 4 at rest again. */
export function attackPose(set, from, rest, phase) {
  if (phase <= 1) return blend(from, set.w, smooth(phase));
  if (phase <= 2) return blend(set.w, set.h, (phase - 1) ** 1.6);
  if (phase <= 3) return blend(set.h, set.f, 1 - (3 - phase) ** 2);
  return blend(set.f, rest, smooth(phase - 3));
}
const SNAP = 0.11; // seconds the weapon needs from fully drawn to the blow

/** From the rules' state to a phase of the attack. */
export function phaseOf(s) {
  if (s.act === 'wind') { const ready = Math.max(0.05, s.len - SNAP); return s.t < ready ? s.t / ready : 1 + Math.min(1, (s.t - ready) / (s.len - ready)); }
  if (s.act === 'recover') { const k = Math.min(1, s.t / s.len); return k < 0.3 ? 2 + k / 0.3 : 3 + (k - 0.3) / 0.7; }
  return 4;
}

export class Person {
  /** @param look a name from LOOKS or the look itself */
  constructor(look) {
    this.look = typeof look === 'string' ? LOOKS[look] : look;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.bones = buildBody(this.look);
    this.body.add(...Object.values(this.bones));
    this.pose = structuredClone(POSES.idle);
    this.from = this.pose;
    this.last = { act: '', t: 0 };
    this.walk = rand(0, 6);
    this.pace = 0;
    this.time = rand(0, 9);
    this.weapons = {};
    this.hold(this.look);
    if (this.look.cape) this.addCape();
  }

  hold({ right, left, shield, two }) {
    this.hot = this.hotShield = null;
    for (const [side, kind] of [['R', right], ['L', left]]) {
      this.weapons[side]?.removeFromParent();
      this.weapons[side] = kind ? makeWeapon(kind) : null;
      if (kind) this.body.add(this.weapons[side]);
    }
    this.kinds = { right, left };
    this.shield?.removeFromParent();
    this.shield = shield ? makeShield(shield) : null;
    if (shield) this.body.add(this.shield);
    this.two = two;
  }

  addCape() {
    const g = new THREE.PlaneGeometry(0.52, 1.15, 6, 10);
    g.translate(0, -0.575, 0);
    this.cape = mesh(g, material(this.look.cape));
    this.cape.castShadow = true;
    this.capeRest = g.attributes.position.array.slice();
    this.body.add(this.cape);
  }

  /**
   * @param s { act, t, len, style, lean, drop, right, forward, guard, idle, phase } from the rules
   * right, forward: walking speed in metres a second. phase: see attackPose.
   */
  update(s, dt) {
    this.time += dt;
    if (s.act !== this.last.act || s.t < this.last.t) this.from = this.pose;
    this.last = { act: s.act, t: s.t };
    this.striking = s.style;
    const bulk = this.look.bulk ?? 1;
    const dual = !!this.kinds.left && !['net', 'bow'].includes(this.kinds.left);
    let set = ATTACKS[s.style];
    if (dual && s.style === 'slashL') set = this.leftSet ??= Object.fromEntries(Object.entries(ATTACKS.slashR).map(([k, p]) => [k, mirrored(p)]));
    const rest = POSES[s.idle] ?? (s.guard ? (this.shield ? POSES.guard : POSES.cross) : this.kinds.left === 'bow' ? POSES.aim : POSES.idle);

    const phase = s.phase ?? phaseOf(s);
    if (set && phase < 4) this.pose = attackPose(set, this.from, rest, phase);
    else {
      const goal = { broken: POSES.broken, reel: POSES.reel, hurt: POSES.reel, dead: POSES.dead, hop: POSES.hop, dodge: POSES.hop, leap: ATTACKS.thrust.h }[s.act] ?? rest;
      this.pose = blend(this.pose, goal, 1 - Math.exp(-dt * (s.act === 'reel' || s.act === 'hurt' ? 22 : 12)));
    }

    const p = this.pose;
    const breath = Math.sin(this.time * 1.9) * 0.006;
    const speed = Math.hypot(s.right, s.forward);
    this.pace = mix(this.pace, Math.min(1, speed / 2.2), 1 - Math.exp(-dt * 10));
    this.walk += dt * (4 + speed * 2.1);
    const sit = p.sit ?? 0;
    const drop = p.drop + (s.drop ?? 0) + sit * 0.42 + Math.abs(Math.sin(this.walk)) * 0.03 * this.pace;
    const lean = p.bend + (s.lean ?? 0) + (speed > 0.3 ? (s.forward / 14) * this.pace : 0);

    // Middle of the body
    const hip = V(0, 0.95 - drop, sit * -0.12);
    const turn = (v, twist = p.twist) => v.applyAxisAngle(X.set(0, 1, 0), twist).applyAxisAngle(X.set(1, 0, 0), lean);
    const spine = (x, y, z, twist) => turn(V(x, y, z), twist).add(hip);
    const front = turn(V(0, 0, 1));
    const b = this.bones;
    point(b.pelvis, hip, hip.clone().add(turn(V(0, 1, 0), 0)), turn(V(0, 0, 1), p.twist * 0.35));
    const waist = spine(0, 0.04, 0);
    point(b.chest, waist, spine(0, 0.6, 0), front);
    b.chest.scale.set(bulk, 1 + breath, bulk);
    const neck = spine(0, 0.61, 0);
    const head = neck.clone().add(turn(V(0, 0.105, 0.02), 0));
    b.head.position.copy(head);
    b.head.rotation.set(lean * 0.35 - p.look * 0.6, p.twist * 0.1, 0);

    // Arms. The hands follow the lean, not the twist, so the blade goes where the rules say.
    const reach = (at) => { const v = place(at); v.y -= 0.95; return v.applyAxisAngle(X.set(1, 0, 0), lean).add(hip); };
    const aim = (d) => place(d).normalize().applyAxisAngle(X.set(1, 0, 0), lean);
    const hands = { R: reach(p.rh), L: reach(p.lh) };
    hands.R.y += breath * 2;
    hands.L.y += breath * 2;
    const dirs = { R: aim(p.rd), L: aim(p.ld) };
    if (this.two) hands.L = hands.R.clone().addScaledVector(dirs.R, 0.3);
    if (this.kinds.left === 'bow' && s.act === 'wind') hands.R.lerp(hands.L, 0.55 * (1 - Math.min(1, s.t / s.len)));
    for (const [side, sign] of [['R', -1], ['L', 1]]) {
      const shoulder = spine(sign * 0.195 * bulk, 0.47, 0);
      const [elbow, hand] = bendJoint(shoulder, hands[side], UPPER, FORE, V(sign * 0.75, -0.8, -0.35));
      point(b[`ua${side}`], shoulder, elbow, front, UPPER);
      point(b[`fa${side}`], elbow, hand, dirs[side], FORE);
      b[`ua${side}`].scale.x = b[`ua${side}`].scale.z = bulk;
      b[`fa${side}`].scale.x = b[`fa${side}`].scale.z = bulk;
      point(b[`ha${side}`], hand, hand.clone().add(dirs[side]), front);
      hands[side] = hand;
      const w = this.weapons[side];
      if (w) {
        point(w, hand, hand.clone().add(dirs[side]), side === 'L' && this.kinds.left === 'bow' ? V(0, 1, 0) : V(1, 0, 0));
        if (this.kinds.left === 'bow' && side === 'L') point(w, hand, hand.clone().add(V(0, 1, 0)), dirs.L);
      }
    }
    if (this.shield) {
      const out = dirs.L;
      point(this.shield, hands.L.clone().addScaledVector(out, 0.07), hands.L.clone().addScaledVector(out, 0.07).add(V(0, 1, 0)).addScaledVector(out, -out.y), out);
    }

    // Legs: each foot travels with the walk, and the knees follow.
    for (const [side, sign, half] of [['R', -1, 0], ['L', 1, Math.PI]]) {
      const phase = this.walk + half;
      const stride = 0.27 * this.pace;
      const goF = speed > 0.05 ? s.forward / speed : 0;
      const goR = speed > 0.05 ? s.right / speed : 0;
      const step = Math.sin(phase) * stride;
      const foot = V(sign * (p.wide * bulk) - goR * step, 0.09 + Math.max(0, Math.cos(phase)) * 0.12 * this.pace, sign * p.stagger * (1 - this.pace * 0.7) + goF * step);
      if (sit) foot.lerp(V(sign * 0.17, 0.09, 0.36), sit);
      if (side === 'R' && p.kick > 0) foot.lerp(V(-0.05, 0.98, 0.82), p.kick);
      const top = hip.clone().add(turn(V(sign * 0.092, -0.03, 0), p.twist * 0.35));
      const [knee, end] = bendJoint(top, foot, THIGH, SHIN, V(sign * 0.22, 0.15, 1));
      point(b[`th${side}`], top, knee, V(0, 0, 1), THIGH);
      point(b[`sh${side}`], knee, end, V(0, 0, 1), SHIN);
      b[`th${side}`].scale.x = b[`th${side}`].scale.z = bulk;
      b[`ft${side}`].position.copy(end);
      b[`ft${side}`].rotation.set(side === 'R' ? -p.kick * 1.2 : 0, sign * 0.25, 0);
    }

    // Falls on the back, and stays there.
    const down = s.act === 'dead' ? Math.min(1, s.t / 0.75) ** 2 : 0;
    this.body.rotation.x = -down * 1.5;
    this.body.position.set(0, down * 0.12, down * 0.55);
    if (this.cape) this.wave(spine(0, 0.55, -0.15), speed, lean);
  }

  wave(top, speed, lean) {
    const { position } = this.cape.geometry.attributes;
    this.cape.position.copy(top);
    this.cape.rotation.set(Math.min(1.1, 0.12 + speed * 0.13) + lean * 0.4, this.pose.twist * 0.6, 0);
    for (let i = 0; i < position.count; i += 1) {
      const y = this.capeRest[i * 3 + 1];
      const x = this.capeRest[i * 3];
      position.setX(i, x * (1 - y * 0.35));
      position.setZ(i, -Math.sin(this.time * 3.4 + y * 4 + x * 5) * 0.05 * -y * (1 + speed * 0.4) - Math.cos(x * 5) * 0.05);
    }
    position.needsUpdate = true;
    this.cape.geometry.computeVertexNormals();
  }

  /** Two points on the weapon in world space, for its trail: near the hand and at the tip. */
  edge(side = 'R') {
    if (this.striking === 'bash' && this.shield) { this.root.updateMatrixWorld(true); return [[0, -0.2, 0.1], [0, 0.2, 0.1]].map((p) => this.shield.localToWorld(V(...p))); }
    const w = this.weapons[side] ?? this.weapons.R ?? this.shield;
    if (!w) return null;
    const far = REACH[side === 'L' ? this.kinds.left : this.kinds.right] ?? 0.3;
    this.root.updateMatrixWorld(true);
    return [w.localToWorld(V(0, far * 0.35, 0)), w.localToWorld(V(0, far, 0))];
  }

  /** Lights up what is about to strike: the shield for a push with it, else the weapons. */
  glow(color, amount) {
    const bash = this.striking === 'bash';
    shine(this.hot ??= {}, [this.weapons.R, this.weapons.L], color, bash ? 0 : amount);
    if (this.shield) shine(this.hotShield ??= {}, [this.shield], color, bash ? amount * 0.4 : 0);
  }

  dispose() { this.root.removeFromParent(); drop(this.root); }
}

/** Lights up a weapon to warn you. It gets its own copy of the material the first time. */
export function shine(owner, things, color, amount) {
  if (!owner.shiny) {
    if (!amount) return;
    owner.shiny = things.filter(Boolean).flatMap((g) => g.children).filter((m) => m.material.emissive).map((m) => { m.material = m.material.clone(); m.userData.own = true; return m.material; });
  }
  for (const m of owner.shiny) { if (amount) m.emissive.set(color); m.emissiveIntensity = amount; }
}
/** Frees shapes made for one person only. Shared materials stay. */
export function drop(root) {
  root.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); if (m.userData.own) m.material.dispose(); } });
}

// ---------- the lion ----------

export class Lion {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.time = rand(0, 9);
    this.walk = 0;
    this.pace = 0;
    this.state = { crouch: 0, reach: 0, pawR: 0, pawL: 0, jaw: 0, pitch: 0, high: 0 };
    const part = (...m) => { const g = new THREE.Group(); g.add(...m); this.body.add(g); return fuse(g); };
    this.trunk = part(
      mesh(sculpt(ball(0.27, 26, 18).scale(0.86, 0.98, 2.2), [[0, 0.2, 0.42, 0.2, 0.05], [0, -0.22, -0.3, 0.25, -0.07], [0.2, 0, 0.36, 0.17, 0.04], [-0.2, 0, 0.36, 0.17, 0.04], [0.17, 0.02, -0.42, 0.18, 0.05], [-0.17, 0.02, -0.42, 0.18, 0.05]]), 'lion'),
    );
    const tufts = Array.from({ length: 80 }, () => { const a = rand(0, 7); const b = rand(-1.2, 1.2); return [Math.cos(a) * Math.cos(b) * 0.3, Math.sin(a) * Math.cos(b) * 0.33, Math.sin(b) * 0.2, 0.05, 0.055]; });
    this.mane = part(mesh(sculpt(ball(0.29, 40, 28).scale(1, 1.12, 0.72), tufts), 'mane'));
    this.head = part(
      mesh(sculpt(ball(0.15, 24, 18).scale(0.95, 0.95, 1.05), [[0, -0.02, 0.16, 0.06, 0.05], [0, 0.07, 0.12, 0.07, 0.015], [0.06, 0.035, 0.13, 0.025, -0.02], [-0.06, 0.035, 0.13, 0.025, -0.02]]), 'lion'),
      mesh(ball(0.075, 16, 12), 'lion', [0, -0.045, 0.17], [0, 0, 0], [1, 0.72, 1.1]), mesh(ball(0.028, 10, 8), 'pupil', [0, -0.005, 0.247], [0, 0, 0], [1.2, 0.8, 0.7]),
      ...[-1, 1].flatMap((s) => [mesh(ball(0.017, 10, 8), 'gold', [s * 0.062, 0.045, 0.135]), mesh(ball(0.009, 8, 6), 'pupil', [s * 0.063, 0.045, 0.149]), mesh(ball(0.045, 10, 8), 'lion', [s * 0.12, 0.13, 0.02], [0, 0, 0], [0.9, 1, 0.4]), mesh(new THREE.ConeGeometry(0.009, 0.045, 6), 'bone', [s * 0.03, -0.095, 0.205], [Math.PI, 0, 0])]),
    );
    this.jaw = part(mesh(ball(0.06, 14, 10), 'lion', [0, -0.02, 0.09], [0, 0, 0], [0.95, 0.45, 1.35]), mesh(ball(0.05, 12, 8), 'red', [0, 0.002, 0.09], [0, 0, 0], [0.8, 0.3, 1.2]), ...[-1, 1].map((s) => mesh(new THREE.ConeGeometry(0.008, 0.038, 6), 'bone', [s * 0.026, 0.025, 0.145])));
    this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, f]) => ({
      x, f,
      top: part(mesh(sculpt(turned([[0.05, -0.06], [0.1, 0], [0.09, 0.12], [0.06, 0.3], [0.05, 0.36]], 14), [[0, 0.06, f * 0.05, 0.12, 0.02]]), 'lion')),
      low: part(mesh(turned([[0.052, -0.02], [0.05, 0.1], [0.04, 0.28], [0.045, 0.36]], 12), 'lion')),
      paw: part(mesh(ball(0.075, 14, 10), 'lion', [0, 0, 0.035], [0, 0, 0], [0.95, 0.62, 1.3]), ...[-0.04, 0, 0.04].map((c) => mesh(new THREE.ConeGeometry(0.008, 0.035, 5), 'dark', [c, -0.012, 0.135], [1.7, 0, 0]))),
    }));
    this.tail = Array.from({ length: 7 }, (_, i) => part(mesh(rod(0.018, 0.022, 0.15, 8), i === 6 ? 'mane' : 'lion', [0, 0.07, 0], [0, 0, 0], i === 6 ? [2.2, 1, 2.2] : [1, 1, 1])));
  }

  update(s, dt) {
    this.time += dt;
    const speed = Math.hypot(s.right, s.forward);
    this.pace = mix(this.pace, Math.min(1, speed / 2.5), 1 - Math.exp(-dt * 9));
    this.walk += dt * (3 + speed * 2.3);
    const phase = phaseOf(s);
    const back = phase <= 1 ? phase : Math.max(0, 2 - phase); // how far drawn back
    const out = phase <= 1 ? 0 : phase <= 2 ? phase - 1 : Math.max(0, 1 - (phase - 2) / 1.6);
    const goal = { crouch: 0, reach: 0, pawR: 0, pawL: 0, jaw: Math.max(0, Math.sin(this.time * 0.7) - 0.8), pitch: 0, high: 0 };
    if (s.act === 'wind' || s.act === 'recover') {
      if (s.style === 'pounce') Object.assign(goal, { crouch: back * 0.26, reach: back * -0.18 + out * 0.3, pawR: out, pawL: out, jaw: out, pitch: back * 0.12 - out * 0.3, high: out * 0.35 * (phase < 2.2 ? 1 : 0) });
      if (s.style === 'swipeR') Object.assign(goal, { pawR: out * 1.1 - back * 0.45, crouch: 0.05, pitch: -0.14 * (back + out), jaw: out * 0.6 });
      if (s.style === 'swipeL') Object.assign(goal, { pawL: out * 1.1 - back * 0.45, crouch: 0.05, pitch: -0.14 * (back + out), jaw: out * 0.6 });
      if (s.style === 'bite') Object.assign(goal, { reach: out * 0.35 - back * 0.15, jaw: back + (phase < 2 ? 1 : 0) * out, crouch: back * 0.12 });
    }
    if (s.act === 'broken') Object.assign(goal, { crouch: 0.32, pitch: 0.18, jaw: 0.4 });
    if (s.act === 'reel') Object.assign(goal, { reach: -0.15, pitch: -0.2, jaw: 1 });
    const now = this.state;
    const k = 1 - Math.exp(-dt * (s.act === 'wind' ? 40 : 14));
    for (const key of Object.keys(goal)) now[key] = mix(now[key], goal[key], k);

    const y = 0.8 - now.crouch + now.high + Math.sin(this.time * 2) * 0.006 - Math.abs(Math.sin(this.walk)) * 0.02 * this.pace;
    this.trunk.position.set(0, y, now.reach * 0.5);
    this.trunk.rotation.x = now.pitch;
    const spine = (x, u, z) => V(x, u, z).applyAxisAngle(X.set(1, 0, 0), now.pitch).add(this.trunk.position);
    this.mane.position.copy(spine(0, 0.13, 0.58));
    this.mane.rotation.x = now.pitch - 0.2;
    this.head.position.copy(spine(0, 0.16, 0.76 + now.reach * 0.4));
    this.head.rotation.set(now.pitch * 0.4 - now.jaw * 0.22, Math.sin(this.time * 0.8) * 0.06, 0);
    this.jaw.position.copy(this.head.position).add(V(0, -0.07, 0.06));
    this.jaw.rotation.x = 0.05 + now.jaw * 0.55;
    this.legs.forEach((leg, i) => {
      const ph = this.walk + (i === 0 || i === 3 ? 0 : Math.PI);
      const goF = speed > 0.05 ? s.forward / speed : 0;
      const goR = speed > 0.05 ? s.right / speed : 0;
      const step = Math.sin(ph) * 0.3 * this.pace;
      const hip = spine(leg.x * 0.17, -0.02, leg.f * 0.44);
      const foot = V(leg.x * 0.17 - goR * step, 0.05 + Math.max(0, Math.cos(ph)) * 0.13 * this.pace + now.high * 0.8, leg.f * 0.46 + goF * step);
      const paw = leg.f > 0 ? (leg.x < 0 ? now.pawR : now.pawL) : 0;
      if (paw > 0) foot.lerp(V(leg.x * 0.02, y + 0.12, 1.05 + now.reach), paw);
      else if (paw < 0) foot.lerp(V(leg.x * 0.38, y + 0.1, 0.5), -paw * 1.6);
      const [knee, end] = bendJoint(hip, foot, 0.36, 0.36, V(0, 0, leg.f > 0 ? -1 : 1));
      point(leg.top, hip, knee, V(0, 0, 1), 0.36);
      point(leg.low, knee, end, V(0, 0, 1), 0.36);
      leg.paw.position.copy(end);
    });
    let at = spine(0, 0.12, -0.56);
    let a = -0.4;
    this.tail.forEach((t, i) => {
      a += i < 3 ? -0.28 : 0.3;
      const next = at.clone().add(V(Math.sin(this.time * 2.2 - i * 0.6) * 0.045 * i, Math.sin(a) * 0.14, -Math.cos(a) * 0.14));
      point(t, at, next, V(1, 0, 0));
      at = next;
    });
    const down = s.act === 'dead' ? Math.min(1, s.t / 0.6) : 0;
    this.body.rotation.z = down * 1.45;
    this.body.position.y = down * 0.08;
  }

  edge() {
    this.root.updateMatrixWorld(true);
    const { paw } = this.legs[this.state.pawL > this.state.pawR ? 1 : 0];
    return [paw.localToWorld(V(-0.06, 0, 0.1)), paw.localToWorld(V(0.06, 0, 0.16))];
  }

  glow(color, amount) { shine(this, [this.head, ...this.legs.slice(0, 2).map((l) => l.paw)], color, amount); }

  dispose() { this.root.removeFromParent(); drop(this.root); }
}
