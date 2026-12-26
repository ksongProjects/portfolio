// Gladiator: sword and shield combat with timed power picks.
// Units: the arena is centred on (0, 0). Time is in seconds, angles in radians.
import { DT, round1, round2 } from './sim.js';

export const RULES = {
  radius: 26,
  arena: 430,
  hp: 270,
  speed: 230,
  guardSpeed: 110,
  stamina: 100,
  staminaRegen: 30,
  guardRegen: 8,
  regenDelay: 0.6,
  quick: { damage: 6, cost: 16, wind: 0.16, recover: 0.22, reach: 82, arc: 0.87, push: 220, daze: 0.18, skill: 10 },
  heavy: { damage: 14, cost: 32, wind: 0.5, recover: 0.45, reach: 96, arc: 0.79, push: 420, daze: 0.35, skill: 18 },
  swing: 0.1,
  guardArc: 1.13,
  guardTurn: 4.2,
  attackTurn: 3.2,
  blockCost: 12,
  blockedRecover: 0.42,
  brokenDaze: 0.7,
  brokenDamage: 0.35,
  parryWindow: 0.16,
  parryRest: 0.35,
  parryDaze: 0.9,
  roll: { time: 0.32, speed: 560, cost: 28 },
  buffer: 0.15,
  picks: [20, 45, 70],
  pickTime: 5,
  zone: { from: 100, to: 130, burn: 12 },
};

export const POWERS = {
  hook: { name: 'Chain Hook', text: 'Pull your rival to you', active: true, cooldown: 8 },
  rush: { name: 'Bull Rush', text: 'Charge, and slam them into walls', active: true, cooldown: 8 },
  echo: { name: 'Echo', text: 'A ghost repeats your last 3 seconds', active: true, cooldown: 10 },
  glass: { name: 'Glass Blade', text: '40% more damage, but shield breaks in one hit' },
  blood: { name: 'Blood Debt', text: 'Hits heal you, but max health drops' },
  boots: { name: 'Heavy Boots', text: "Can't be pulled, half knockback, shorter roll" },
  spikes: { name: 'Spiked Shield', text: 'Blocks and rushes hurt your attacker' },
  hands: { name: 'Quick Hands', text: 'Faster strikes, a little less damage' },
  eater: { name: 'Ghost Eater', text: 'Heal from parries and killed ghosts' },
  poison: { name: 'Poison Edge', text: 'Hits poison and stop healing' },
};

/** Rival's power -> the card that answers it. */
export const ANSWERS = { hook: 'boots', rush: 'spikes', glass: 'hands', echo: 'eater', blood: 'poison', hands: 'spikes', spikes: 'hook' };

const TAU = Math.PI * 2;
export const angleDiff = (a, b) => {
  const d = (((a - b) % TAU) + TAU) % TAU;
  return d > Math.PI ? d - TAU : d;
};
const has = (p, id) => p.powers.includes(id);
const activeOf = (p) => p.powers.find((id) => POWERS[id].active);
const maxHp = (p) => RULES.hp * (has(p, 'blood') ? 0.8 : 1);

export function fightZone(t) {
  const { from, to } = RULES.zone;
  return RULES.arena * Math.max(0, Math.min(1, 1 - (t - from) / (to - from)));
}

const idle = () => ({ aim: 0, held: false, mx: 0, my: 0, guard: false, press: false, roll: false, power: false, rollDown: false, powerDown: false });

export function createArena() {
  return {
    tick: 0, t: 0, events: [], bolts: [], nextBolt: 1, result: null,
    ghosts: [0, 1].map((seat) => ({ seat, alive: false, frames: [], i: 0, x: 0, y: 0, aim: 0, swing: 0, kind: 'quick', landed: false })),
    players: [0, 1].map((seat) => ({
      x: seat ? 230 : -230, y: 0, kx: 0, ky: 0, wx: 0, wy: 0, aim: seat ? Math.PI : 0,
      hp: RULES.hp, stamina: RULES.stamina, sinceSpend: 9, alive: true,
      act: 'idle', actT: 0, actLen: 0, kind: 'quick', landed: false, dir: 0,
      guard: false, guardT: 0, sinceGuard: 9, canParry: false,
      wantAttack: 0, wantRoll: 0, powers: [], cool: 0, slam: 0, poison: 0, burning: false,
      skill: 0, sinceBlock: 9, blockWorth: 1, history: [],
    })),
  };
}

function setAct(p, act, len) {
  p.act = act;
  p.actT = 0;
  p.actLen = len;
}

function daze(p, len) {
  if (p.act === 'daze' && p.actLen - p.actT > len) return;
  setAct(p, 'daze', len);
  p.guard = false;
}

function spend(p, cost) {
  p.stamina = Math.max(0, p.stamina - cost);
  p.sinceSpend = 0;
}

function heal(p, amount) {
  if (p.poison <= 0) p.hp = Math.min(maxHp(p), p.hp + amount);
}

const gainSkill = (p, amount) => { p.skill = Math.min(100, p.skill + amount); };

function hurt(w, seat, amount) {
  const p = w.players[seat];
  const by = w.players[1 - seat];
  p.hp -= amount;
  if (has(by, 'blood')) heal(by, amount * 0.4);
  if (has(by, 'poison')) p.poison = 4;
  w.events.push({ k: 'hurt', x: round1(p.x), y: round1(p.y), s: seat, n: Math.max(1, Math.round(amount)) });
}

function push(p, angle, speed) {
  const k = has(p, 'boots') ? 0.5 : 1;
  p.kx += Math.cos(angle) * speed * k;
  p.ky += Math.sin(angle) * speed * k;
}

const facing = (p, x, y) => p.guard && Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.aim)) < RULES.guardArc;
const parrying = (p) => p.act === 'idle' && p.canParry && p.guardT <= RULES.parryWindow;

function reaches(from, to, kind) {
  const { reach, arc } = RULES[kind];
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  if (dist - RULES.radius > reach) return false;
  return dist < RULES.radius || Math.abs(angleDiff(Math.atan2(to.y - from.y, to.x - from.x), from.aim)) < arc;
}

function parry(w, seat) {
  const p = w.players[seat];
  p.stamina = Math.min(RULES.stamina, p.stamina + 20);
  gainSkill(p, 25);
  if (has(p, 'eater')) heal(p, 10);
  w.events.push({ k: 'parry', x: round1(p.x), y: round1(p.y), s: seat });
}

/** A sword that reached its target. `from` is the attacker or their ghost. */
function landHit(w, seat, kind, from, isGhost) {
  const g = RULES[kind];
  const me = w.players[seat];
  const foe = w.players[1 - seat];
  const angle = Math.atan2(foe.y - from.y, foe.x - from.x);
  let damage = g.damage * (has(me, 'glass') ? 1.4 : 1) * (has(me, 'hands') ? 0.8 : 1) * (isGhost ? 0.8 : 1);

  if (facing(foe, from.x, from.y)) {
    if (parrying(foe)) {
      parry(w, 1 - seat);
      if (isGhost) from.alive = false;
      else daze(me, RULES.parryDaze);
      return;
    }
    const strong = kind === 'quick' && !has(foe, 'glass') && foe.stamina > RULES.blockCost;
    if (strong) {
      spend(foe, RULES.blockCost);
      foe.blockWorth = foe.sinceBlock > 3 ? 1 : foe.blockWorth / 2; // no farming weak hits
      foe.sinceBlock = 0;
      gainSkill(foe, 8 * foe.blockWorth);
      push(foe, angle, 90);
      if (!isGhost) {
        setAct(me, 'recover', RULES.blockedRecover);
        if (has(foe, 'spikes')) hurt(w, seat, 3);
      }
      w.events.push({ k: 'block', x: round1(foe.x), y: round1(foe.y), s: 1 - seat });
      return;
    }
    if (!has(foe, 'glass')) damage *= RULES.brokenDamage;
    daze(foe, RULES.brokenDaze);
    w.events.push({ k: 'break', x: round1(foe.x), y: round1(foe.y), s: 1 - seat });
  } else {
    daze(foe, g.daze);
  }
  push(foe, angle, g.push);
  gainSkill(me, g.skill * (isGhost ? 0.5 : 1));
  hurt(w, 1 - seat, damage);
}

export function stepArena(w, inputs) {
  if (w.result !== null) return;
  w.players.forEach((p, i) => control(w, p, i, inputs[i]));
  w.players.forEach((p, i) => travel(w, p, i));
  separateBodies(w);
  swords(w);
  rushes(w);
  bolts(w);

  const zone = fightZone(w.t + DT);
  for (const p of w.players) {
    p.burning = Math.hypot(p.x, p.y) > zone || zone === 0;
    if (p.burning) p.hp -= RULES.zone.burn * DT;
    if (p.poison > 0) { p.poison -= DT; p.hp -= DT; }
  }
  w.tick += 1;
  w.t = w.tick * DT;

  const [a, b] = w.players;
  if (a.hp <= 0 || b.hp <= 0) {
    w.result = a.hp === b.hp ? 'draw' : a.hp > b.hp ? 0 : 1;
    w.players.forEach((p, i) => {
      if (w.result === 'draw' || w.result === i) return;
      p.alive = false;
      w.events.push({ k: 'death', x: round1(p.x), y: round1(p.y), s: i });
    });
  }
}

function control(w, p, seat, input) {
  const R = RULES;
  p.actT += DT;
  p.sinceSpend += DT;
  p.sinceBlock += DT;
  p.cool = Math.max(0, p.cool - DT);
  p.slam = Math.max(0, p.slam - DT);
  p.wantAttack = input.press ? R.buffer : Math.max(0, p.wantAttack - DT);
  p.wantRoll = input.roll ? R.buffer : Math.max(0, p.wantRoll - DT);
  p.wx = 0;
  p.wy = 0;

  const pace = has(p, 'hands') ? 0.7 : 1;
  const done = p.actT >= p.actLen;
  if (p.act === 'wind' && done) {
    // Still holding after the quick wind-up: it becomes a heavy strike.
    if (input.held && p.stamina >= R.heavy.cost) {
      p.kind = 'heavy';
      setAct(p, 'heavy', (R.heavy.wind - R.quick.wind) * pace);
    } else swing(w, p, seat);
  } else if (p.act === 'heavy' && done) swing(w, p, seat);
  else if (p.act === 'swing' && done) setAct(p, 'recover', R[p.kind].recover * pace);
  else if (p.act === 'throw' && done) {
    w.bolts.push({ id: w.nextBolt++, s: seat, x: p.x, y: p.y, dx: Math.cos(p.aim), dy: Math.sin(p.aim), far: 0 });
    setAct(p, 'recover', 0.2);
  } else if (p.act === 'pull' && done) daze(p, 0.35);
  else if (p.act !== 'idle' && done) setAct(p, 'idle', 0);

  const turning = p.guard ? R.guardTurn : ['wind', 'heavy', 'throw'].includes(p.act) ? R.attackTurn : Infinity;
  if (p.act === 'idle' || turning !== Infinity) {
    const d = angleDiff(input.aim, p.aim);
    p.aim += Math.sign(d) * Math.min(Math.abs(d), turning * DT);
  }

  if (p.act === 'idle') {
    const len = Math.max(1, Math.hypot(input.mx, input.my));
    const power = activeOf(p);
    if (p.wantRoll > 0 && p.stamina >= R.roll.cost) {
      p.wantRoll = 0;
      spend(p, R.roll.cost);
      p.dir = input.mx || input.my ? Math.atan2(input.my, input.mx) : p.aim + Math.PI;
      setAct(p, 'roll', R.roll.time * (has(p, 'boots') ? 0.7 : 1));
      w.events.push({ k: 'roll', x: round1(p.x), y: round1(p.y), s: seat });
    } else if (input.power && power && p.cool === 0) {
      usePower(w, p, seat, power);
    } else if (p.wantAttack > 0 && p.stamina >= R.quick.cost) {
      p.wantAttack = 0;
      p.kind = 'quick';
      setAct(p, 'wind', R.quick.wind * pace);
    } else {
      const speed = input.guard && p.stamina > 0 ? R.guardSpeed : R.speed;
      p.wx = (input.mx / len) * speed;
      p.wy = (input.my / len) * speed;
    }
  } else if (p.act === 'wind' || p.act === 'heavy') {
    const len = Math.max(1, Math.hypot(input.mx, input.my));
    p.wx = (input.mx / len) * R.guardSpeed;
    p.wy = (input.my / len) * R.guardSpeed;
  }

  const guard = (p.act === 'idle' && input.guard && p.stamina > 0) || p.act === 'rush';
  if (guard && !p.guard) {
    p.canParry = p.act === 'idle' && p.sinceGuard >= R.parryRest;
    p.guardT = 0;
  }
  p.guard = guard;
  if (guard) { p.guardT += DT; p.sinceGuard = 0; } else p.sinceGuard += DT;

  if (p.sinceSpend >= R.regenDelay || guard) {
    p.stamina = Math.min(R.stamina, p.stamina + (guard ? R.guardRegen : R.staminaRegen) * DT);
  }
  const mark = p.act === 'swing' && p.actT === 0 ? (p.kind === 'heavy' ? 2 : 1) : 0;
  p.history.push([p.x, p.y, p.aim, mark]);
  if (p.history.length > 180) p.history.shift();
}

function swing(w, p, seat) {
  spend(p, RULES[p.kind].cost);
  p.landed = false;
  setAct(p, 'swing', RULES.swing);
  push(p, p.aim, p.kind === 'heavy' ? 260 : 150);
  w.events.push({ k: p.kind, x: round1(p.x), y: round1(p.y), s: seat });
}

function usePower(w, p, seat, power) {
  p.cool = POWERS[power].cooldown;
  if (power === 'hook') setAct(p, 'throw', 0.2);
  if (power === 'rush') {
    p.dir = p.aim;
    p.landed = false;
    setAct(p, 'rush', 0.45);
  }
  if (power === 'echo') {
    const [x, y, aim] = p.history[0];
    Object.assign(w.ghosts[seat], { alive: true, frames: p.history.slice(), i: 0, x, y, aim, swing: 0 });
  }
  w.events.push({ k: power, x: round1(p.x), y: round1(p.y), s: seat });
}

function travel(w, p, seat) {
  const foe = w.players[1 - seat];
  let vx = p.wx + p.kx;
  let vy = p.wy + p.ky;
  if (p.act === 'roll' || p.act === 'rush') {
    const speed = p.act === 'roll' ? RULES.roll.speed : 620;
    vx = Math.cos(p.dir) * speed;
    vy = Math.sin(p.dir) * speed;
  } else if (p.act === 'pull') {
    const d = Math.hypot(foe.x - p.x, foe.y - p.y) || 1;
    const speed = Math.max(0, Math.min(1500, (d - 66) / DT));
    vx = ((foe.x - p.x) / d) * speed;
    vy = ((foe.y - p.y) / d) * speed;
  }
  p.x += vx * DT;
  p.y += vy * DT;
  const fade = Math.exp(-6 * DT);
  p.kx *= fade;
  p.ky *= fade;

  const max = RULES.arena - RULES.radius;
  const d = Math.hypot(p.x, p.y);
  if (d <= max) return;
  p.x *= max / d;
  p.y *= max / d;
  if (p.slam > 0) {
    p.slam = 0;
    daze(p, 0.7);
    hurt(w, seat, 8);
    w.events.push({ k: 'slam', x: round1(p.x), y: round1(p.y), s: seat });
  } else if (p.act === 'rush') {
    daze(p, 0.7);
    w.events.push({ k: 'slam', x: round1(p.x), y: round1(p.y), s: seat });
  }
}

function separateBodies(w) {
  const [a, b] = w.players;
  if (a.act === 'roll' || b.act === 'roll') return; // you can roll behind a shield
  const min = RULES.radius * 2;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  if (d >= min) return;
  if (d === 0) { dx = 1; dy = 0; d = 1; }
  const k = (min - d) / 2 / d;
  a.x -= dx * k; a.y -= dy * k;
  b.x += dx * k; b.y += dy * k;
}

function swords(w) {
  const hits = [];
  // Find every hit first, so two swords in the same tick both count.
  w.players.forEach((p, seat) => {
    if (p.act !== 'swing' || p.landed) return;
    const foe = w.players[1 - seat];
    const ghost = w.ghosts[1 - seat];
    if (ghost.alive && reaches(p, ghost, p.kind)) {
      ghost.alive = false;
      if (has(p, 'eater')) heal(p, 25);
      w.events.push({ k: 'ghost', x: round1(ghost.x), y: round1(ghost.y), s: 1 - seat });
    }
    if (foe.act !== 'roll' && reaches(p, foe, p.kind)) {
      p.landed = true;
      hits.push([seat, p.kind, p, false]);
    }
  });
  w.ghosts.forEach((g, seat) => {
    if (!g.alive) return;
    const frame = g.frames[g.i++];
    if (!frame) { g.alive = false; return; }
    [g.x, g.y, g.aim] = frame;
    g.swing = Math.max(0, g.swing - DT);
    if (frame[3]) {
      Object.assign(g, { swing: RULES.swing, kind: frame[3] === 2 ? 'heavy' : 'quick', landed: false });
    }
    const foe = w.players[1 - seat];
    if (g.swing > 0 && !g.landed && foe.act !== 'roll' && reaches(g, foe, g.kind)) {
      g.landed = true;
      hits.push([seat, g.kind, g, true]);
    }
  });
  for (const hit of hits) landHit(w, ...hit);
}

function rushes(w) {
  w.players.forEach((p, seat) => {
    const foe = w.players[1 - seat];
    if (p.act !== 'rush' || p.landed || foe.act === 'roll') return;
    if (Math.hypot(foe.x - p.x, foe.y - p.y) > RULES.radius * 2 + 6) return;
    p.landed = true;
    if (facing(foe, p.x, p.y) && parrying(foe)) {
      parry(w, 1 - seat);
      daze(p, RULES.parryDaze);
      return;
    }
    const spiked = has(foe, 'spikes');
    push(foe, p.dir, spiked ? 400 : 850);
    foe.slam = 0.4;
    daze(foe, 0.3);
    hurt(w, 1 - seat, 6);
    if (spiked) { hurt(w, seat, 8); daze(p, 0.4); } else setAct(p, 'recover', 0.25);
    w.events.push({ k: 'slam', x: round1(foe.x), y: round1(foe.y), s: 1 - seat });
  });
}

function bolts(w) {
  w.bolts = w.bolts.filter((b) => {
    const step = 900 * DT;
    b.x += b.dx * step;
    b.y += b.dy * step;
    b.far += step;
    const owner = w.players[b.s];
    const foe = w.players[1 - b.s];
    if (b.far > 440 || Math.hypot(b.x, b.y) > RULES.arena) return false;
    if (foe.act === 'roll' || Math.hypot(b.x - foe.x, b.y - foe.y) > RULES.radius + 12) return true;
    if (facing(foe, b.x, b.y) && parrying(foe)) {
      parry(w, 1 - b.s);
      setAct(owner, 'pull', 0.3);
      owner.guard = false;
      return false;
    }
    hurt(w, 1 - b.s, 5);
    if (!has(foe, 'boots')) {
      setAct(foe, 'pull', 0.3);
      foe.guard = false;
    }
    return false;
  });
}

const SECONDS = { intro: 6, reveal: 2, fallen: 1.6 };

/** One fight. Has the same outside shape as Match, so the server can run either. */
export class Fight {
  constructor(random = Math.random) {
    this.random = random;
    this.world = createArena();
    this.inputs = [idle(), idle()];
    this.events = [];
    this.pickNumber = 0;
    this.choices = [null, null];
    this.offers = [[], []];
    this.winner = null;
    this.forfeited = false;
    this.coin = false;
    this.setPhase('intro');
  }

  setPhase(phase, seconds = SECONDS[phase] ?? 0) {
    this.phase = phase;
    this.timer = seconds;
  }

  /** Remembers presses until the next tick, so a very quick tap still counts. */
  setInput(seat, { aim, held, mx, my, guard = false, roll = false, power = false }) {
    const input = this.inputs[seat];
    if (held && !input.held) input.press = true;
    if (roll && !input.rollDown) input.roll = true;
    if (power && !input.powerDown) input.power = true;
    Object.assign(input, { aim, held, mx, my, guard, rollDown: roll, powerDown: power });
  }

  tick() {
    if (this.phase === 'play') {
      const w = this.world;
      stepArena(w, this.inputs);
      this.events.push(...w.events.splice(0));
      if (w.result !== null) {
        this.coin = w.result === 'draw';
        this.winner = this.coin ? (this.random() < 0.5 ? 0 : 1) : w.result;
        this.setPhase('fallen');
      } else if (w.t >= RULES.picks[this.pickNumber]) this.startPick();
    } else if (this.phase !== 'matchEnd') {
      this.timer -= DT;
      if (this.phase === 'pick' && (this.timer <= 0 || this.choices.every(Boolean))) this.endPick();
      else if (this.timer <= 0) this.setPhase(this.phase === 'fallen' ? 'matchEnd' : 'play');
    }
    for (const input of this.inputs) input.press = input.roll = input.power = false;
  }

  startPick() {
    this.pickNumber += 1;
    this.choices = [null, null];
    this.offers = [0, 1].map((seat) => this.deal(seat));
    this.setPhase('pick', RULES.pickTime);
  }

  /** Three cards. One answers a power the rival already has, if such a card is left. */
  deal(seat, not = []) {
    const mine = this.world.players[seat].powers;
    const theirs = this.world.players[1 - seat].powers;
    const free = this.shuffle(Object.keys(POWERS).filter((id) => !mine.includes(id) && !not.includes(id)));
    const answers = (id) => theirs.find((power) => ANSWERS[power] === id) ?? null;
    const counter = free.find(answers);
    const cards = counter ? [counter, ...free.filter((id) => id !== counter)] : free;
    return this.shuffle(cards.slice(0, 3)).map((id) => ({ id, answers: answers(id) }));
  }

  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  pick(seat, index) {
    if (this.phase !== 'pick' || this.choices[seat]) return;
    this.choices[seat] = this.offers[seat][index]?.id ?? null;
  }

  /** A full skill bar buys three new cards. */
  reroll(seat) {
    const p = this.world.players[seat];
    if (this.phase !== 'pick' || this.choices[seat] || p.skill < 100) return;
    p.skill = 0;
    this.offers[seat] = this.deal(seat, this.offers[seat].map((card) => card.id));
  }

  endPick() {
    this.choices.forEach((choice, seat) => {
      const cards = this.offers[seat];
      const id = choice ?? cards[Math.floor(this.random() * cards.length)].id;
      this.choices[seat] = id;
      const p = this.world.players[seat];
      if (POWERS[id].active) {
        p.powers = p.powers.filter((other) => !POWERS[other].active); // one active power at a time
        p.cool = 0;
      }
      p.powers.push(id);
      p.hp = Math.min(p.hp, maxHp(p));
    });
    this.setPhase('reveal');
  }

  forfeit(seat) {
    if (this.phase === 'matchEnd') return;
    if (this.phase !== 'fallen') {
      this.forfeited = true;
      this.winner = 1 - seat;
    }
    this.setPhase('matchEnd');
  }

  snapshot() {
    const w = this.world;
    return {
      game: 'gladiator',
      phase: this.phase,
      timer: round2(Math.max(0, this.timer)),
      clock: round1(w.t),
      pickNumber: this.pickNumber,
      picked: this.choices.map(Boolean),
      reveal: this.phase === 'reveal' ? this.choices : null, // picks stay hidden until both are in
      winner: this.winner,
      coin: this.coin,
      forfeited: this.forfeited,
      events: this.events.splice(0),
      zone: round1(fightZone(w.t)),
      players: w.players.map((p) => ({
        x: round1(p.x), y: round1(p.y), aim: round2(p.aim), alive: p.alive,
        hp: round1(Math.max(0, p.hp)), maxHp: maxHp(p), stamina: Math.round(p.stamina), skill: Math.round(p.skill),
        act: p.act, k: p.actLen ? round2(Math.min(1, p.actT / p.actLen)) : 0, kind: p.kind, long: p.actLen >= 0.5,
        guard: p.guard, powers: p.powers, active: activeOf(p) ?? null,
        ready: activeOf(p) ? round2(1 - p.cool / POWERS[activeOf(p)].cooldown) : 0,
        poison: p.poison > 0, burning: p.burning,
      })),
      ghosts: w.ghosts.map((g) => ({ s: g.seat, x: round1(g.x), y: round1(g.y), aim: round2(g.aim), alive: g.alive, swing: round2(g.swing / RULES.swing) })),
      bullets: w.bolts.map((b) => ({ id: b.id, s: b.s, x: round1(b.x), y: round1(b.y) })),
    };
  }

  /** Only this player may see this. */
  privateFor(seat) {
    return this.phase === 'pick' ? { cards: this.offers[seat], choice: this.choices[seat] } : {};
  }
}
