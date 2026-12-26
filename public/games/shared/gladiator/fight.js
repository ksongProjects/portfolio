// One fight on the sand: you against one or more fighters. Runs in the browser for instant answers
// and again on the server, which checks the climb. No drawing, no clock, no Math.random here.
import { FOES, HERO, MOVES, SKILLS, WEAPONS } from './data.js';
import { TAU, ahead, angleDiff, aside, clamp, cos, dist, sin, yawTo } from './math.js';

export const DT = 1 / 60;
export const ARENA = 14.5;
export const BUTTON = { attack: 1, guard: 2, dodge: 4, skill: 8 };
export const ANGLES = 65536; // steps in a full turn, as sent to the server
const BROKEN = 3.4; // seconds a fighter stays on his knees
const GRAVITY = 9;

/** What your boons and weapon add up to. */
export function statsOf(hero) {
  const b = (id) => hero.boons[id] ?? 0;
  const weapon = WEAPONS[hero.weapon.id];
  return {
    weapon,
    maxHp: HERO.hp + Math.round(18 * b('iron')),
    dmg: (1 + 0.15 * hero.weapon.level) * (1 + 0.11 * b('fury')),
    regen: HERO.regen * (1 + 0.2 * b('lungs')),
    weak: weapon.weak * (1 + 0.22 * b('eyes')),
    stagger: 1 + 0.2 * b('siege'),
    parry: HERO.parry + 0.025 * b('timing'),
    riposte: 1.2 + 0.7 * b('riposte'),
    momentum: 1 + 0.4 * b('momentum'),
    dodgeCost: HERO.dodge.cost / (1 + 0.25 * b('feet')),
    bleedChance: Math.min(1, 0.25 * b('barbs')),
    venom: b('venom'),
    pitch: b('pitch'),
    plague: 1 + 0.35 * b('plague'),
    leech: 9 * b('leech'),
    execute: 1 + 0.35 * b('executioner'),
    stand: 0.35 * b('stand'),
    focus: 1 + 0.3 * b('focus'),
    gold: 1 + 0.2 * b('darling'),
  };
}

/** How far a fighter leans forward (radians) and sinks (metres). Drawing and hitting use the same numbers. */
export function posture(e) {
  const k = e.len > 0 ? Math.min(1, e.t / e.len) : 1;
  if (e.act === 'broken') { const down = Math.min(1, e.t * 5) * Math.min(1, (e.len - e.t) * 4); return { lean: 0.3 * down, drop: 0.5 * down }; }
  if (e.act === 'recover') return { lean: 0.32 * (1 - k), drop: 0.08 * (1 - k) };
  if (e.act === 'reel') return { lean: -0.28 * (1 - k), drop: 0 };
  if (e.act === 'wind') return { lean: -0.1 * k, drop: 0.05 * k };
  return { lean: 0, drop: 0 };
}

const HUMAN = [
  { part: 'head', r: 0, u: 1.66, f: 0.02, size: 0.17 },
  { part: 'body', r: 0, u: 1.38, f: 0, size: 0.27 },
  { part: 'body', r: 0, u: 1.05, f: 0, size: 0.27 },
  { part: 'legs', r: 0, u: 0.65, f: 0, size: 0.25 },
  { part: 'legs', r: 0, u: 0.28, f: 0, size: 0.24 },
];
const BEAST = [
  { part: 'head', r: 0, u: 0.95, f: 0.85, size: 0.3 },
  { part: 'body', r: 0, u: 0.8, f: 0.35, size: 0.38 },
  { part: 'body', r: 0, u: 0.75, f: -0.25, size: 0.36 },
];

/** The spheres a blade can touch, in world space. The weak spot comes last. */
export function partsOf(e) {
  const [fx, fz] = ahead(e.yaw);
  const [rx, rz] = aside(e.yaw);
  const { lean, drop } = posture(e);
  const { weak } = e;
  const list = [...(e.def.beast ? BEAST : HUMAN), { part: 'weak', r: weak.r, u: weak.u, f: weak.f, size: weak.size }];
  return list.map((p) => {
    const high = p.u * e.size;
    const f = p.f * e.size + lean * high * 0.9;
    const r = p.r * e.size;
    return { part: p.part, x: e.x + rx * r + fx * f, y: Math.max(0.15, high - drop * Math.min(1, high)), z: e.z + rz * r + fz * f, size: p.size * e.size };
  });
}

export const aimDirection = (yaw, pitch) => { const c = cos(pitch); return [-sin(yaw) * c, sin(pitch), -cos(yaw) * c]; };

/** Fighters stay this far from your skin, so that in first person you still see their arms. */
const ROOM = 0.55;

export class Fight {
  /** @param specs [{ id, name, hp, dmg, tempo, poise, traits, combos, weak }] */
  constructor({ hero, specs, luck }) {
    this.hero = hero;
    this.stats = statsOf(hero);
    this.luck = luck;
    this.tick = 0;
    this.time = 0;
    this.events = [];
    this.shots = [];
    this.waves = [];
    this.nextShot = 1;
    this.favour = 35; // what the crowd thinks of you, 0 to 100
    this.over = null; // 'won' or 'dead'
    this.ending = 0;
    this.untouched = true;
    this.me = {
      x: 0, z: 9.5, vx: 0, vz: 0, px: 0, pz: 0, yaw: 0, pitch: 0, stamina: HERO.stamina, sinceSpend: 9, last: 0,
      act: 'idle', t: 0, len: 0, blow: 'light', power: 0, landed: false, combo: 0, comboT: 0,
      wantAttack: 0, wantDodge: 0, guard: false, guardT: 0, sinceGuard: 9, canParry: false, dx: 0, dz: 0, dodged: false,
      riposte: 0, momentum: 0, rhythm: 0, rooted: 0, poison: 0, burn: 0, flash: 0,
    };
    this.foes = specs.map((spec, i) => this.enter(spec, i, specs.length));
  }

  enter(spec, i, count) {
    const def = FOES[spec.id];
    const a = (i - (count - 1) / 2) * 0.55;
    return {
      ...spec, i, def, x: sin(a) * 9, z: 1 - cos(a) * 6, px: 0, pz: 0, vx: 0, vz: 0, yaw: PI_BACK,
      maxHp: spec.hp, size: def.size ?? 1, radius: def.radius ?? 0.4, stagger: 0, sinceHurt: 9, phase: 0,
      act: 'enter', t: 0, len: 1.6 + i * 0.35, combo: [], step: 0, move: null, hold: 0, rest: 0.4 + i * 0.7, token: false, chase: 0,
      side: i % 2 ? 1 : -1, sideT: 1, pressure: 0, guarding: false, alive: true, hurtT: 9,
      bleed: 0, poison: 0, poisonT: 0, burn: 0, cripple: 0, blind: 0,
    };
  }

  say(k, more) { this.events.push({ k, ...more }); }

  cheer(n) { this.favour = clamp(this.favour + n, 0, 100); }

  /** @param frame [yaw, pitch, right, forward, buttons], all whole numbers */
  step(frame) {
    this.tick += 1;
    this.time = this.tick * DT;
    const me = this.me;
    me.px = me.x; me.pz = me.z;
    for (const e of this.foes) { e.px = e.x; e.pz = e.z; }
    if (this.over !== 'dead') this.stepMe(frame);
    for (const e of this.foes) this.stepFoe(e);
    this.collide();
    this.stepShots();
    this.stepWaves();
    this.stepStatus();
    this.favour = Math.max(0, this.favour - 0.9 * DT);
    if (this.over) this.ending += DT;
  }

  get done() { return this.over && this.ending > (this.over === 'won' ? 2.6 : 2.4); }

  // ---------- you ----------

  setMe(act, len) { Object.assign(this.me, { act, len, t: 0 }); }

  spend(cost) {
    this.me.stamina = Math.max(0, this.me.stamina - cost);
    this.me.sinceSpend = 0;
  }

  gainFocus(n) { this.hero.focus = Math.min(HERO.focus, this.hero.focus + n * this.stats.focus); }

  stepMe([yaw, pitch, right, forward, buttons]) {
    const { me, stats } = this;
    const { weapon } = stats;
    const held = (b) => (buttons & b) !== 0;
    const pressed = (b) => held(b) && (me.last & b) === 0;
    me.yaw = (yaw * TAU) / ANGLES;
    me.pitch = (pitch * TAU) / ANGLES;
    me.wantAttack = pressed(BUTTON.attack) ? HERO.buffer : Math.max(0, me.wantAttack - DT);
    me.wantDodge = pressed(BUTTON.dodge) ? HERO.buffer : Math.max(0, me.wantDodge - DT);
    const wantSkill = pressed(BUTTON.skill);
    const wantGuard = pressed(BUTTON.guard);
    me.last = buttons;
    me.t += DT;
    me.sinceSpend += DT;
    me.rooted = Math.max(0, me.rooted - DT);
    me.riposte = Math.max(0, me.riposte - DT);
    me.momentum = Math.max(0, me.momentum - DT);
    me.rhythm = Math.max(0, me.rhythm - DT);
    me.comboT += DT;
    if (me.comboT > HERO.combo) me.combo = 0;

    const done = me.t >= me.len;
    if (me.act === 'wind' && done) {
      if (held(BUTTON.attack)) this.setMe('charge', weapon.heavy.charge);
      else this.swing('light', 1);
    } else if (me.act === 'charge') {
      if (!held(BUTTON.attack)) this.swing(me.t < me.len * 0.45 ? 'light' : 'heavy', clamp(me.t / me.len, 0.5, 1));
    } else if (me.act === 'swing') {
      if (!me.landed && me.t >= 0.05) { me.landed = true; this.land(); }
      if (done) this.setMe('recover', weapon[me.blow].recover);
    } else if (me.act !== 'idle' && done) this.setMe('idle', 0);

    // Guard and dodge cut short anything but the blow itself, so you can always answer.
    const free = me.act === 'idle' || me.act === 'wind' || me.act === 'charge' || (me.act === 'recover' && me.t > me.len * 0.35);
    const len = Math.max(8, dist(right, forward));
    const [fx, fz] = ahead(me.yaw);
    const [rx, rz] = aside(me.yaw);
    const wx = (rx * right + fx * forward) / len;
    const wz = (rz * right + fz * forward) / len;

    if (free && me.wantDodge > 0 && me.stamina > 4 && me.rooted <= 0) {
      me.wantDodge = 0;
      this.spend(stats.dodgeCost);
      const still = right === 0 && forward === 0;
      me.dx = still ? -fx : wx / dist(wx, wz);
      me.dz = still ? -fz : wz / dist(wx, wz);
      me.dodged = false;
      this.setMe('dodge', HERO.dodge.time);
      this.say('dodge');
    } else if (free && wantGuard && me.act !== 'idle') this.setMe('idle', 0);
    else if (me.act === 'idle' && wantSkill) this.useSkill();
    else if (me.act === 'idle' && me.wantAttack > 0 && !held(BUTTON.guard) && me.stamina > 1) {
      me.wantAttack = 0;
      this.setMe('wind', weapon.light.wind);
    }

    const guard = me.act === 'idle' && held(BUTTON.guard);
    if (guard && !me.guard) { me.canParry = me.sinceGuard >= HERO.parryRest || me.rhythm > 0; me.guardT = 0; }
    me.guard = guard;
    if (guard) { me.guardT += DT; me.sinceGuard = 0; } else me.sinceGuard += DT;
    if (me.sinceSpend >= HERO.regenDelay || guard) me.stamina = Math.min(HERO.stamina, me.stamina + (guard ? HERO.guardRegen : stats.regen) * DT);

    if (me.act === 'dodge') { me.vx = me.dx * HERO.dodge.speed; me.vz = me.dz * HERO.dodge.speed; }
    else if (me.act !== 'leap') {
      const pace = me.rooted > 0 ? 0 : me.act === 'hurt' ? 1 : guard ? HERO.guardSpeed : me.act === 'idle' ? HERO.speed : HERO.attackSpeed;
      me.vx += (wx * pace - me.vx) * 0.24;
      me.vz += (wz * pace - me.vz) * 0.24;
    }
    me.x += me.vx * DT;
    me.z += me.vz * DT;
  }

  swing(blow, power) {
    const { me } = this;
    Object.assign(me, { blow, power, landed: false });
    this.spend(this.stats.weapon[blow].cost);
    this.setMe('swing', 0.13);
    me.combo = me.comboT > HERO.combo ? 1 : (me.combo % 3) + 1;
    me.comboT = 0;
    this.say('swing', { heavy: blow === 'heavy' });
  }

  land() {
    const { me, stats } = this;
    const { weapon } = stats;
    const g = weapon[me.blow];
    const heavy = me.blow === 'heavy';
    const finish = !heavy && me.combo === 3 ? 1.35 : 1;
    this.strike({
      dmg: g.dmg * me.power * finish, stagger: g.stagger * me.power * finish, heavy, reach: weapon.reach + (heavy ? 0.25 : 0), arc: weapon.arc, width: weapon.width,
      status: weapon.status && [weapon.status[0], weapon.status[1] * (heavy ? 2 : 1)], blade: true,
    });
  }

  /** Your eye looks along a line. The first body part on it takes the blow, and others inside the arc are grazed. */
  strike(blow) {
    const { me } = this;
    const eye = [me.x, HERO.eye, me.z];
    const dir = aimDirection(me.yaw, me.pitch);
    let best = null;
    const near = [];
    for (const e of this.foes) {
      if (!e.alive) continue;
      const gap = dist(e.x - me.x, e.z - me.z) - e.radius - HERO.radius;
      if (gap > blow.reach) continue;
      const off = Math.abs(angleDiff(yawTo(e.x - me.x, e.z - me.z), me.yaw));
      if (off > PI_HALF && !blow.around) continue;
      const hit = touch(eye, dir, partsOf(e), blow.reach + 1.1, blow.width ?? 0.1);
      if (hit && (!best || hit.at < best.at)) best = { ...hit, e };
      if (blow.around || off < blow.arc + 0.25 / (gap + 0.6)) near.push([gap, e]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1].i - b[1].i);
    if (!best && near.length && !blow.exact) best = { e: near[0][1], part: 'body' };
    if (best) this.hurtFoe(best.e, best.part, blow);
    if (blow.arc > 0.5 || blow.around) {
      for (const [, e] of near) if (e !== best?.e) this.hurtFoe(e, 'body', { ...blow, dmg: blow.dmg * (blow.around ? 1 : 0.6), stagger: blow.stagger * (blow.around ? 1 : 0.6) });
    }
    return best?.e ?? null;
  }

  bonus() {
    const { hero, me, stats } = this;
    let k = stats.dmg;
    if (me.riposte > 0) { k *= stats.riposte; me.riposte = 0; }
    if (me.momentum > 0) { k *= stats.momentum; me.momentum = 0; }
    if (hero.hp < stats.maxHp / 3) k *= 1 + stats.stand;
    return k;
  }

  hurtFoe(e, part, blow) {
    const { stats, luck } = this;
    const [at] = partsOf(e).filter((p) => p.part === part);
    const where = { id: e.i, x: at.x, y: at.y, z: at.z };
    const front = Math.abs(angleDiff(yawTo(this.me.x - e.x, this.me.z - e.z), e.yaw)) < 1.2;
    if (e.guarding && front && part !== 'weak' && part !== 'legs' && !blow.pierce) {
      e.stagger += blow.stagger * stats.stagger * (blow.heavy ? 0.8 : 0.35);
      e.sinceHurt = 0;
      this.say('clank', where);
      this.checkStagger(e);
      return;
    }
    const weak = part === 'weak';
    const broken = e.act === 'broken';
    const execute = broken && blow.heavy && blow.blade;
    let dmg = blow.dmg * this.bonus() * (weak ? stats.weak : part === 'head' ? 1.2 : 1) * (broken ? 1.5 : 1);
    if (execute) dmg = (dmg + e.maxHp * (e.def.boss ? 0.1 : 0.24)) * stats.execute;
    e.stagger += blow.stagger * stats.stagger * (weak ? 1.7 : 1);
    if (blow.status) this.afflict(e, ...blow.status);
    if (blow.blade && stats.bleedChance > 0 && luck.next() < stats.bleedChance) this.afflict(e, 'bleed', 1);
    if (blow.blade && blow.heavy && stats.venom) this.afflict(e, 'poison', stats.venom);
    this.wound(e, dmg, { ...where, part, weak, heavy: blow.heavy, execute });
    this.gainFocus(weak ? 8 : 3);
    this.cheer(execute ? 16 : weak ? 4 : 1);
    if (execute && stats.leech) this.heal(stats.leech);
    if (!e.alive) return;
    const [bx, bz] = ahead(this.me.yaw);
    const shove = (blow.heavy ? 3.6 : 1.4) / e.size;
    e.vx += bx * shove;
    e.vz += bz * shove;
    if (execute) { this.setFoe(e, 'reel', 0.9); e.stagger = 0; return; }
    // A heavy blow or a weak spot stops an attack that has only just begun.
    if (e.act === 'wind' && e.t < e.len * 0.4 && (weak || blow.heavy) && !(e.def.boss && !blow.heavy)) { this.say('stop', where); this.reel(e, 0.5); }
    this.checkStagger(e);
    // Nobody stands still for a rain of blows: he springs back and answers at once.
    if (e.act === 'idle' || e.act === 'close') {
      e.pressure += 1;
      if (e.pressure > 1) {
        e.pressure = 0;
        e.token = false;
        e.rest = 0.1;
        this.setFoe(e, 'hop', 0.3);
        this.say('hop', { id: e.i });
      }
    }
  }

  wound(e, amount, info = {}) {
    e.hp -= amount;
    e.sinceHurt = 0;
    e.hurtT = 0;
    this.say('hit', { id: e.i, n: Math.max(1, Math.round(amount)), ...info });
    if (e.hp > 0) {
      const phase = e.def.boss ? (e.hp < e.maxHp / 3 ? 2 : e.hp < e.maxHp * 0.62 ? 1 : 0) : 0;
      if (phase > e.phase) {
        e.phase = phase;
        e.weak = e.def.shifting?.[phase] ?? e.weak;
        if (phase === 1) e.combos = [...e.combos, ...e.def.angry];
        e.tempo *= 1.08;
        this.say('rage', { id: e.i });
      }
      return;
    }
    e.hp = 0;
    e.alive = false;
    e.token = false;
    e.guarding = false;
    this.setFoe(e, 'dead', 1);
    this.cheer(14);
    this.say('kill', { id: e.i, x: e.x, z: e.z });
    if (!this.over && this.foes.every((o) => !o.alive)) { this.over = 'won'; this.say('won'); }
  }

  shake(e, n) {
    e.stagger += n * this.stats.stagger;
    e.sinceHurt = 0;
    this.checkStagger(e);
  }

  checkStagger(e) {
    if (e.stagger < e.poise || e.act === 'broken' || !e.alive) return;
    e.stagger = 0;
    e.token = false;
    e.guarding = false;
    this.setFoe(e, 'broken', BROKEN);
    this.cheer(8);
    this.say('broken', { id: e.i, x: e.x, z: e.z });
  }

  afflict(e, status, n) {
    const { stats } = this;
    if (status === 'bleed') {
      e.bleed += n;
      if (e.bleed >= 5) {
        e.bleed -= 5;
        e.stagger += 14 * stats.stagger;
        this.wound(e, (14 + e.maxHp * (e.def.boss ? 0.035 : 0.08)) * stats.plague, { status, x: e.x, y: 1.2, z: e.z });
      }
    }
    if (status === 'poison') { e.poison = Math.min(8, e.poison + n); e.poisonT = 5; }
    if (status === 'burn') e.burn = Math.min(6, e.burn + 1.6 * n);
    if (status === 'cripple') e.cripple = Math.min(6, e.cripple + 2.5 * n);
  }

  heal(n) {
    const got = Math.min(n, this.stats.maxHp - this.hero.hp);
    if (got <= 0) return;
    this.hero.hp += got;
    this.say('heal', { n: Math.round(got) });
  }

  useSkill() {
    const { hero, me } = this;
    const skill = SKILLS[hero.skill];
    if (!skill || hero.focus < skill.cost) { this.say('noFocus'); return; }
    hero.focus -= skill.cost;
    this.say('skill', { id: hero.skill });
    this.cheer(3);
    const [fx, fz] = ahead(me.yaw);
    const cone = (far, arc) => this.foes.filter((e) => e.alive && dist(e.x - me.x, e.z - me.z) < far + e.radius
      && Math.abs(angleDiff(yawTo(e.x - me.x, e.z - me.z), me.yaw)) < arc);
    const base = this.stats.weapon.light.dmg * 0.5 + 8;
    this.setMe('skill', 0.35);
    if (hero.skill === 'sand') {
      for (const e of cone(4.5, 0.8)) { e.blind = 2.6; this.reel(e, 0.9); this.shake(e, 8); }
    } else if (hero.skill === 'cry') {
      for (const e of cone(7, 4)) { this.afflict(e, 'cripple', 2); if (e.act === 'wind') this.reel(e, 0.6); this.shake(e, 28); }
    } else if (hero.skill === 'javelin') {
      this.strike({ dmg: base * 2.4, stagger: 42, heavy: true, reach: 40, arc: 0.12, width: 0.16, pierce: true });
    } else if (hero.skill === 'whirl') {
      this.strike({ dmg: base * 1.9, stagger: 20, reach: 2.7, arc: 4, around: true, exact: true, status: ['bleed', 2], pierce: true });
    } else if (hero.skill === 'lunge') {
      this.setMe('leap', 0.26);
      const target = cone(7, 0.6).sort((a, b) => dist(a.x - me.x, a.z - me.z) - dist(b.x - me.x, b.z - me.z) || a.i - b.i)[0];
      const far = target ? Math.max(0, dist(target.x - me.x, target.z - me.z) - 1.3) : 4;
      const [dx, dz] = target ? ahead(yawTo(target.x - me.x, target.z - me.z)) : [fx, fz];
      me.vx = (dx * far) / 0.26;
      me.vz = (dz * far) / 0.26;
      if (target) this.hurtFoe(target, 'body', { dmg: base * 2.2, stagger: 26, heavy: true, status: ['poison', 3], pierce: true });
    } else if (hero.skill === 'fire') {
      for (const e of cone(6, 0.75)) { this.afflict(e, 'burn', 3); this.hurtFoe(e, 'body', { dmg: base, stagger: 12, pierce: true }); }
    }
  }

  /** A blow that reached you. Returns what came of it. */
  hurtMe(e, blow, x, z) {
    const { me, hero, stats } = this;
    if (this.over) return 'miss';
    if ((me.act === 'dodge' && me.t < HERO.dodge.safe) || me.act === 'leap') {
      if (!me.dodged) {
        me.dodged = true;
        if (stats.momentum > 1) me.momentum = 1.6;
        this.gainFocus(6);
        this.cheer(3);
        this.say('evade');
      }
      return 'dodge';
    }
    const facing = Math.abs(angleDiff(yawTo(x - me.x, z - me.z), me.yaw)) < HERO.guardArc;
    let dmg = blow.dmg;
    let broke = false;
    if (me.guard && facing && blow.kind !== 'red') {
      if (me.canParry && me.guardT <= stats.parry) {
        me.stamina = Math.min(HERO.stamina, me.stamina + 18);
        me.riposte = 1.8;
        me.rhythm = 0.7; // no rest needed before the next parry, so a fast combo can be parried blow by blow
        this.gainFocus(20);
        this.cheer(6);
        this.say('parry', { x, z, id: e?.i });
        if (stats.pitch && e) this.afflict(e, 'burn', stats.pitch);
        return 'parry';
      }
      const cost = dmg * stats.weapon.guard * (blow.kind === 'gold' ? 2 : 1);
      if (blow.kind !== 'gold' && me.stamina > cost) {
        this.spend(cost);
        this.say('block', { x, z });
        if (stats.pitch && e) this.afflict(e, 'burn', stats.pitch * 0.5);
        return 'block';
      }
      this.spend(cost);
      dmg *= 0.55;
      broke = true;
    }
    hero.hp -= dmg;
    this.untouched = false;
    me.guard = false;
    this.setMe('hurt', broke ? 0.65 : 0.26);
    const [bx, bz] = ahead(yawTo(me.x - x, me.z - z));
    me.vx += bx * 4;
    me.vz += bz * 4;
    if (blow.status === 'poison') me.poison = 4;
    if (blow.status === 'burn') me.burn = 2.5;
    if (blow.root) me.rooted = 1.5;
    this.cheer(-7);
    this.say('hurt', { n: Math.round(dmg), x, z, broke });
    this.checkMe();
    return 'hit';
  }

  checkMe() {
    if (this.hero.hp > 0 || this.over) return;
    if (this.hero.mercy > 0) {
      this.hero.mercy -= 1;
      this.hero.hp = Math.round(this.stats.maxHp * 0.4);
      Object.assign(this.me, { poison: 0, burn: 0, rooted: 0 });
      this.say('mercy');
      return;
    }
    this.hero.hp = 0;
    this.over = 'dead';
    this.me.guard = false;
    this.setMe('dead', 1);
    this.say('dead');
  }

  // ---------- fighters ----------

  setFoe(e, act, len) { Object.assign(e, { act, len, t: 0 }); }

  /** Knocked out of whatever he was doing. */
  reel(e, len) {
    if (e.act === 'broken' || !e.alive) return;
    e.token = false;
    e.rest = Math.max(e.rest, 0.5);
    this.setFoe(e, 'reel', len);
  }

  stepFoe(e) {
    e.t += DT;
    e.sinceHurt += DT;
    e.hurtT += DT;
    if (!e.alive || this.over === 'dead') { e.vx *= 0.88; e.vz *= 0.88; if (e.act !== 'dead') e.act = 'idle'; e.guarding = false; e.x += e.vx * DT; e.z += e.vz * DT; return; }
    if (e.sinceHurt > 2.5 && e.act !== 'broken') e.stagger = Math.max(0, e.stagger - e.poise * 0.1 * DT);
    const { me, luck } = this;
    const lame = e.cripple > 0 ? 0.7 : 1;
    const tempo = e.tempo * (e.cripple > 0 ? 0.82 : 1);
    const dx = me.x - e.x;
    const dz = me.z - e.z;
    const far = dist(dx, dz);
    const gap = far - e.radius - HERO.radius;
    const want = yawTo(dx, dz);
    const turn = (rate) => { const d = angleDiff(want, e.yaw); e.yaw += clamp(d, -rate * DT, rate * DT); };
    let wx = 0;
    let wz = 0;
    const done = e.t >= e.len;
    e.guarding = !!e.def.guard && (e.act === 'idle' || e.act === 'close') && e.hurtT > 0.4;

    if (e.act === 'enter') {
      turn(6);
      if (done) this.setFoe(e, 'idle', 0);
    } else if (e.act === 'idle') {
      turn(5);
      e.rest -= DT * tempo;
      e.sideT -= DT;
      if (e.sideT <= 0) { e.sideT = luck.between(1.2, 2.8); if (luck.next() < 0.5) e.side = -e.side; }
      const waiting = this.foes.some((o) => o !== e && o.token) ? 1.6 : 0;
      const keep = e.def.keep + waiting;
      const near = clamp((far - keep) * 1.2, -1, 1);
      const pace = e.def.speed * (Math.abs(near) > 0.9 ? 0.85 : 0.5) * lame;
      wx = ((dx / far) * near + (-dz / far) * e.side * (1 - Math.abs(near) * 0.6)) * pace;
      wz = ((dz / far) * near + (dx / far) * e.side * (1 - Math.abs(near) * 0.6)) * pace;
      const busy = this.foes.filter((o) => o.token).length;
      if (e.rest <= 0 && e.blind <= 0 && busy < this.attackers()) {
        const fits = e.combos.filter((c) => gap >= (MOVES[c[0]].min ?? 0) - 0.5);
        e.combo = luck.pick(fits.length ? fits : e.combos);
        e.step = 0;
        e.token = true;
        e.chase = 0;
        this.setFoe(e, 'close', 0);
      }
    } else if (e.act === 'hop') {
      turn(6);
      wx = (-dx / far) * 7;
      wz = (-dz / far) * 7;
      if (done) this.setFoe(e, 'idle', 0);
    } else if (e.act === 'close') {
      turn(6);
      e.chase += DT;
      const m = MOVES[e.combo[0]];
      const ready = m.shot ? gap <= m.reach : gap <= m.reach * 0.75 + m.lunge;
      if (ready) this.begin(e, tempo);
      else if (e.chase > 3.5) { e.token = false; e.rest = 0.5; this.setFoe(e, 'idle', 0); }
      else { wx = (dx / far) * e.def.speed * lame; wz = (dz / far) * e.def.speed * lame; }
    } else if (e.act === 'wind') {
      const left = e.len - e.t;
      if (left > 0.13) turn(e.move.shot ? 8 : 5.5);
      const leap = 0.24;
      if (left < leap && e.move.lunge && gap > 0.45) {
        const [fx, fz] = ahead(e.yaw);
        const speed = Math.min(e.move.lunge / leap, (gap - 0.35) / Math.max(DT, left));
        e.vx = fx * speed;
        e.vz = fz * speed;
        e.lunging = true;
      } else e.lunging = false;
      if (done) { e.lunging = false; this.blow(e, gap, want, tempo); }
    } else if (done) {
      if (e.act === 'recover') { e.token = false; e.rest = e.def.rest * luck.between(0.55, 1.35) * e.pause; }
      if (e.act === 'broken') e.rest = 0.25;
      this.setFoe(e, 'idle', 0);
    }

    if (!e.lunging) {
      const ease = e.act === 'hop' ? 0.4 : e.act === 'idle' || e.act === 'close' ? 0.16 : 0.12;
      e.vx += (wx - e.vx) * ease;
      e.vz += (wz - e.vz) * ease;
    }
    e.x += e.vx * DT;
    e.z += e.vz * DT;
  }

  /** How many may attack at the same moment. */
  attackers() { return this.foes.length > 2 && this.crowded ? 2 : 1; }

  begin(e, tempo) {
    e.move = MOVES[e.combo[e.step]];
    // Later blows of a combo follow quickly, but never faster than a person can answer.
    let wind = e.move.wind * (e.step ? 0.8 : 1);
    if (e.traits.includes('liar') && this.luck.next() < 0.4) wind += 0.34;
    this.setFoe(e, 'wind', Math.max(e.move.on ? 0.27 : 0.34, wind / tempo));
    this.say('wind', { id: e.i, kind: e.move.kind });
  }

  blow(e, gap, want, tempo) {
    const m = e.move;
    const { luck } = this;
    let result = 'miss';
    const power = e.dmg * (e.poison > 0 ? 0.85 : 1);
    const trait = e.traits.includes('viper') || e.def.venom ? 'poison' : e.traits.includes('burning') ? 'burn' : null;
    const blow = { dmg: m.dmg * power, kind: m.kind, status: trait };
    if (m.shot) {
      const count = m.count ?? 1;
      for (let n = 0; n < count; n += 1) {
        const a = e.yaw + (n - (count - 1) / 2) * 0.16 + (m.shot === 'net' ? 0 : luck.between(-0.015, 0.015));
        const [fx, fz] = ahead(a);
        const speed = { arrow: 21, spear: 17, net: 13 }[m.shot];
        this.shots.push({ id: this.nextShot++, type: m.shot, owner: e.i, x: e.x + fx * 0.6, y: 1.4 * e.size, z: e.z + fz * 0.6, vx: fx * speed, vz: fz * speed, vy: 0, life: 1.6, mine: false, blow: { ...blow, root: m.shot === 'net', status: m.shot === 'net' ? null : trait } });
      }
    } else {
      const off = Math.abs(angleDiff(want, e.yaw));
      if (gap <= m.reach * (0.8 + 0.2 * e.size) && off <= m.arc + 0.2 / (gap + 0.5)) result = this.hurtMe(e, blow, e.x, e.z);
      else if (gap <= m.reach + 1.5 && this.me.act === 'dodge' && this.me.t < HERO.dodge.safe) result = this.hurtMe(e, blow, e.x, e.z); // rolled clean out of the way
    }
    if (m.wave) this.waves.push({ x: e.x, z: e.z, r: 0.5, max: m.wave, blow: { ...blow, dmg: blow.dmg * 0.8 }, landed: result === 'hit', owner: e.i });
    this.say('blow', { id: e.i, style: m.style, x: e.x, z: e.z, wave: !!m.wave, shot: m.shot });
    if (result === 'hit' && e.traits.includes('leech')) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.06);
    const next = e.step + 1 < e.combo.length;
    if (result === 'parry') {
      this.shake(e, m.kind === 'gold' ? 40 : m.on ? 16 : 28);
      if (e.act === 'broken') return;
      if (!(m.on && next)) { this.reel(e, m.kind === 'gold' ? 1.1 : 0.8); return; }
    }
    if (next && !(m.shot === 'net' && result === 'miss' && this.foes.length > 3)) {
      e.step += 1;
      this.begin(e, tempo);
    } else this.setFoe(e, 'recover', m.recover / tempo);
  }

  // ---------- the rest of the sand ----------

  collide() {
    const { me } = this;
    const all = this.foes.filter((e) => e.alive);
    const apart = (a, b, min, share) => {
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      let d = dist(dx, dz);
      if (d >= min) return;
      if (d < 0.001) { dx = 1; dz = 0; d = 1; }
      const k = (min - d) / d;
      a.x -= dx * k * share; a.z -= dz * k * share;
      b.x += dx * k * (1 - share); b.z += dz * k * (1 - share);
    };
    all.forEach((e, i) => {
      for (const o of all.slice(i + 1)) apart(e, o, e.radius + o.radius + 0.25, 0.5);
      if (me.act !== 'dodge') apart(me, e, HERO.radius + e.radius + ROOM, 0.7); // you can roll past a fighter
    });
    for (const p of [me, ...this.foes]) { // bodies stay inside too
      const max = ARENA - (p.radius ?? HERO.radius);
      const d = dist(p.x, p.z);
      if (d > max) { p.x *= max / d; p.z *= max / d; }
    }
  }

  stepShots() {
    const { me } = this;
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * DT;
      s.z += s.vz * DT;
      if (s.type !== 'arrow') { s.vy -= GRAVITY * 0.12 * DT; s.y = Math.max(0.6, s.y + s.vy * DT); }
      s.life -= DT;
      if (s.life <= 0 || dist(s.x, s.z) > ARENA + 0.8) return false;
      if (s.mine) {
        const e = this.foes.find((o) => o.alive && dist(o.x - s.x, o.z - s.z) < o.radius + 0.35);
        if (!e) return true;
        this.hurtFoe(e, 'body', { dmg: 22, stagger: 34, heavy: true, pierce: true });
        return false;
      }
      if (dist(me.x - s.x, me.z - s.z) > HERO.radius + (s.type === 'net' ? 0.5 : 0.25)) return true;
      const e = this.foes[s.owner];
      const result = this.hurtMe(null, s.blow, me.x - s.vx, me.z - s.vz);
      if (result === 'dodge' || result === 'miss') return true;
      if (result !== 'parry') return false;
      if (s.type === 'net') return false;
      const [fx, fz] = ahead(e.alive ? yawTo(e.x - s.x, e.z - s.z) : me.yaw);
      Object.assign(s, { mine: true, vx: fx * 26, vz: fz * 26, vy: 0, life: 1.6 });
      return true;
    });
  }

  stepWaves() {
    const { me } = this;
    this.waves = this.waves.filter((w) => {
      w.r += 9 * DT;
      const d = dist(me.x - w.x, me.z - w.z);
      if (!w.landed && Math.abs(d - w.r) < 0.35) {
        const result = this.hurtMe(this.foes[w.owner], w.blow, w.x, w.z);
        if (result === 'hit') w.landed = true;
      }
      return w.r < w.max;
    });
  }

  stepStatus() {
    const { me, hero, stats } = this;
    const second = this.tick % 30 === 0; // twice a second, so the numbers stay readable
    for (const e of this.foes) {
      if (!e.alive) continue;
      e.cripple = Math.max(0, e.cripple - DT);
      e.blind = Math.max(0, e.blind - DT);
      e.burn = Math.max(0, e.burn - DT);
      e.poisonT -= DT;
      if (e.poisonT <= 0) e.poison = 0;
      if (!second) continue;
      if (e.burn > 0) {
        e.stagger += 2.2;
        this.wound(e, (3.2 + e.maxHp * 0.004) * stats.plague, { status: 'burn', x: e.x, y: 1.3, z: e.z });
        if (e.alive) this.checkStagger(e);
      }
      if (e.alive && e.poison > 0) this.wound(e, (0.9 + e.maxHp * 0.0022) * e.poison * stats.plague, { status: 'poison', x: e.x, y: 1.3, z: e.z });
    }
    if (this.over) return;
    me.poison = Math.max(0, me.poison - DT);
    me.burn = Math.max(0, me.burn - DT);
    if (second && (me.poison > 0 || me.burn > 0)) {
      hero.hp -= (me.poison > 0 ? 1.1 : 0) + (me.burn > 0 ? 2 : 0);
      this.say('sick', { burn: me.burn > 0 });
      this.checkMe();
    }
  }
}

const PI_BACK = Math.PI; // fighters come in facing you
const PI_HALF = Math.PI / 2;

/** The first sphere on a line. The weak spot wins if it is not hidden behind the body. */
function touch(eye, dir, parts, far, width) {
  let best = null;
  let weak = null;
  for (const p of parts) {
    const cx = p.x - eye[0];
    const cy = p.y - eye[1];
    const cz = p.z - eye[2];
    const at = clamp(cx * dir[0] + cy * dir[1] + cz * dir[2], 0, far);
    const dx = cx - dir[0] * at;
    const dy = cy - dir[1] * at;
    const dz = cz - dir[2] * at;
    const r = p.size + width;
    if (dx * dx + dy * dy + dz * dz > r * r) continue;
    if (p.part === 'weak') weak = { at, part: 'weak' };
    else if (!best || at < best.at) best = { at, part: p.part };
  }
  if (weak && (!best || weak.at < best.at + 0.12)) return weak;
  return best;
}
