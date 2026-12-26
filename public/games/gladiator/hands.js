// What you see of yourself in first person: two arms, a weapon and a shield, fixed to the camera.
import * as THREE from '../vendor/three.js';
import { PLAYER_KIT, REACH, fuse, makeShield, makeWeapon, mesh, mix, turned } from './craft.js';
import { loadThing } from './models.js';
import { V, attackPose, blend, drop, limb, point, shine } from './people.js';
import { HANDS } from './poses.js';

const eye = ([r, u, f]) => V(r, u, -f);
const flip = ([r, u, f]) => [-r, u, f];
const TWO_HANDS = ['trident', 'falx', 'hammer'];

function arm() {
  const fore = new THREE.Group();
  fore.add(mesh(limb('fore'), 'skin'));
  for (let i = 0; i < 6; i += 1) fore.add(mesh(turned([[0.055 - i * 0.0025, 0], [0.059 - i * 0.0025, 0.022], [0.05 - i * 0.0025, 0.042]], 16), i % 2 ? 'leather' : 'oldBronze', [0, 0.02 + i * 0.034, 0]));
  const hand = new THREE.Group();
  hand.add(mesh(limb('hand'), 'skin', [0, 0, 0], [0, 0, 0], [0.95, 1.1, 0.85]));
  // Fingers around the grip
  for (let i = 0; i < 4; i += 1) hand.add(mesh(new THREE.TorusGeometry(0.03, 0.0125, 8, 14, 4.4), 'skin', [0, 0.032 - i * 0.022, -0.012], [Math.PI / 2, 0, 0.6]));
  hand.add(mesh(new THREE.CapsuleGeometry(0.0125, 0.04, 4, 8), 'skin', [-0.026, 0.05, -0.02], [0.5, 0, -0.5]));
  return [fuse(fore), fuse(hand)];
}

export class Hands {
  constructor(camera) {
    this.root = new THREE.Group();
    camera.add(this.root);
    [this.foreR, this.handR] = arm();
    [this.foreL, this.handL] = arm();
    for (const [slot, key] of [['forearm.right', 'foreR'], ['hand.right', 'handR'], ['forearm.left', 'foreL'], ['hand.left', 'handL']]) {
      this.root.add(this[key]);
      loadThing(slot).then((g) => { if (g) { this[key].removeFromParent(); this[key] = g; this.root.add(g); } });
    }
    this.pose = HANDS.menu;
    this.from = this.pose;
    this.last = { act: '', t: 0 };
    this.sway = { x: 0, y: 0 };
    this.time = 0;
    this.kit = '';
  }

  /** @param weapon an entry of WEAPONS */
  hold(weapon) {
    if (this.kit === weapon.kind) return;
    this.kit = weapon.kind;
    for (const old of [this.right, this.left, this.shield]) if (old) { old.removeFromParent(); drop(old); }
    this.shiny = null;
    const [right, left] = PLAYER_KIT[weapon.kind];
    this.far = REACH[right];
    this.right = this.thing(`weapon.${right}`, makeWeapon(right), (g) => { this.right = g; });
    this.left = left ? this.thing(`weapon.${left}`, makeWeapon(left), (g) => { this.left = g; }) : null;
    this.shield = weapon.shield ? this.thing('shield.round', makeShield('round'), (g) => { this.shield = g; }) : null;
    this.two = TWO_HANDS.includes(weapon.kind);
  }

  /** Shows the built-in shape at once and swaps it when the model has loaded. */
  thing(slot, stand, swap) {
    const { kit } = this;
    this.root.add(stand);
    loadThing(slot).then((g) => {
      if (!g || this.kit !== kit) return;
      stand.removeFromParent();
      this.root.add(g);
      swap(g);
    });
    return stand;
  }

  /** @param s { act, t, phase, style, idle, speed, turnX, turnY } */
  update(s, dt) {
    this.time += dt * (1 + s.speed * 1.35);
    if (s.act !== this.last.act || s.t < this.last.t) this.from = this.pose;
    this.last = { act: s.act, t: s.t };
    let set = HANDS[s.style];
    if (this.left && s.style === 'slashL') {
      const swap = (p) => ({ rh: flip(p.lh), rd: flip(p.ld), lh: flip(p.rh), ld: flip(p.rd) });
      set = this.leftSet ??= Object.fromEntries(Object.entries(HANDS.slashR).map(([k, p]) => [k, swap(p)]));
    }
    const rest = HANDS[s.idle] ?? HANDS.idle;
    if (set && s.phase < 4) this.pose = attackPose(set, this.from, rest, s.phase);
    else this.pose = blend(this.pose, rest, 1 - Math.exp(-dt * (s.idle === 'guard' || s.idle === 'cross' ? 30 : 13)));

    const ease = 1 - Math.exp(-dt * 10);
    this.sway.x = mix(this.sway.x, Math.max(-0.05, Math.min(0.05, s.turnX * 0.6)), ease);
    this.sway.y = mix(this.sway.y, Math.max(-0.05, Math.min(0.05, s.turnY * 0.6)), ease);
    const walk = Math.min(1, s.speed / 4);
    this.root.position.set(this.sway.x + Math.sin(this.time * 2.2) * 0.012 * walk, -this.sway.y + Math.abs(Math.cos(this.time * 2.2)) * 0.014 * walk + Math.sin(this.time * 1.4) * 0.003, 0);

    const p = this.pose;
    const right = eye(p.rh);
    const dirR = eye(p.rd).normalize();
    const left = this.two ? right.clone().addScaledVector(dirR, -0.24) : eye(p.lh);
    const dirL = this.two ? dirR.clone() : eye(p.ld).normalize();
    const back = V(0, 0, 1);
    point(this.foreR, right.clone().add(V(0.13, -0.24, 0.2).setLength(0.27)), right, back);
    point(this.handR, right, right.clone().add(dirR), back);
    point(this.right, right, right.clone().add(dirR), V(1, 0, 0.35));
    point(this.foreL, left.clone().add(V(-0.13, -0.24, 0.2).setLength(0.27)), left, back);
    point(this.handL, left, left.clone().add(this.shield ? V(0, 1, 0) : dirL), back);
    if (this.left) point(this.left, left, left.clone().add(dirL), V(1, 0, -0.35));
    if (this.shield) {
      const at = left.clone().addScaledVector(dirL, 0.06);
      point(this.shield, at, at.clone().add(V(0, 1, 0)), dirL);
    }
  }

  /** The cutting part of the blade, in camera space. */
  edge(style) {
    const w = this.left && style === 'slashL' ? this.left : this.right;
    this.root.updateMatrix();
    w.updateMatrix();
    return [0.3, 1].map((k) => V(0, this.far * k, 0).applyMatrix4(w.matrix).applyMatrix4(this.root.matrix));
  }

  glow(color, amount) { shine(this, [this.right, this.left], color, amount); }
}
