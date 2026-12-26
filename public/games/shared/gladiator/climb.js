// A whole climb: pick a weapon, fight, take a reward, choose a stair, and go on until you fall.
// The same seed and the same inputs always give the same climb, which is how the server checks it.
import { BEAST_NAMES, BOONS, BOSSES, FOES, HERO, NAMES, RARITY, REWARDS, SKILLS, TRAITS, WEAPONS } from './data.js';
import { Fight, statsOf } from './fight.js';
import { Luck, clamp } from './math.js';

const BOSS_EVERY = 5;

/** How the tower gets harder. It has no last floor. */
export function hardness(floor) {
  const n = floor - 1;
  return {
    hp: 2.3 + 0.19 * n + 0.007 * n * n + 0.0001 * n * n * n,
    dmg: 0.72 + 0.045 * n + 0.0005 * n * n,
    poise: 1.35 + 0.05 * n,
    tempo: Math.min(1.5, 0.88 + 0.02 * n),
    pause: Math.max(0.4, 0.85 - 0.02 * n),
  };
}
const SHARE = [{ hp: 1, dmg: 1 }, { hp: 0.66, dmg: 0.85 }, { hp: 0.52, dmg: 0.75 }, { hp: 0.44, dmg: 0.7 }];

export class Climb {
  constructor(seed) {
    this.seed = seed;
    this.luck = new Luck(seed);
    this.floor = 1; // where you are
    this.cleared = 0; // what counts on the leaderboard
    this.ticks = 0;
    this.fight = null;
    this.gate = null;
    this.queue = []; // rewards still to come
    this.news = null; // what you just got
    this.hero = { hp: HERO.hp, focus: 0, gold: 0, mercy: 0, weapon: { id: 'gladius', level: 0 }, skill: 'sand', boons: {} };
    this.phase = 'arm';
    this.cards = Object.keys(WEAPONS).filter((id) => WEAPONS[id].basic).map((id) => ({ type: 'weapon', id }));
  }

  get stats() { return statsOf(this.hero); }

  /** Differs as soon as two copies of a climb differ. */
  get sum() {
    const { x = 0, z = 0 } = this.fight?.me ?? {};
    return [this.hero.hp, x, z, this.ticks, this.hero.gold].reduce((sum, n) => Math.imul(sum ^ Math.round(n * 1024), 0x9e3779b1), this.luck.a);
  }

  /** One 60th of a second of fighting. Returns false if there is no fight. */
  step(frame) {
    if (this.phase !== 'fight') return false;
    this.ticks += 1;
    this.fight.step(frame);
    if (this.fight.done) this.endFight();
    return true;
  }

  /** A choice from a menu. Returns false if it cannot be made. */
  choose(kind, index = 0) {
    if (this.phase === 'fight' || this.phase === 'dead') return false;
    if (this.phase === 'shop') {
      if (kind === 'leave') { this.next(); return true; }
      return kind === 'pick' && this.buy(index);
    }
    const card = kind === 'pick' && this.cards[index];
    if (!card) return false;
    if (this.phase === 'gates') { this.enter(card); return true; }
    this.take(card);
    if (this.phase === 'arm') this.enter(this.makeGate('boon', false));
    else this.next();
    return true;
  }

  enter(gate) {
    this.gate = gate;
    this.cards = [];
    this.news = null;
    this.fight = new Fight({ hero: this.hero, specs: gate.foes, luck: this.luck });
    this.fight.crowded = this.floor > 14;
    this.phase = 'fight';
  }

  endFight() {
    const { fight, gate, hero, stats } = this;
    if (fight.over === 'dead') { this.phase = 'dead'; this.cards = []; return; }
    this.cleared = this.floor;
    const flair = 1 + fight.favour / 100 + (fight.untouched ? 0.25 : 0);
    const gold = Math.round((16 + 3 * this.floor) * flair * stats.gold * (gate.elite ? 1.5 : 1) * (gate.boss ? 2 : 1) * (gate.reward === 'purse' ? 2.6 : 1));
    hero.gold += gold;
    const before = hero.hp;
    hero.hp = Math.min(stats.maxHp, hero.hp + stats.maxHp * (gate.reward === 'healer' ? 0.55 : 0.1));
    this.news = { gold, healed: Math.round(hero.hp - before), untouched: fight.untouched, favour: Math.round(fight.favour) };
    this.queue = [];
    if (gate.elite || gate.boss) this.queue.push('boon');
    if (!['purse', 'healer'].includes(gate.reward)) this.queue.push(gate.reward);
    this.next();
  }

  next() {
    const reward = this.queue.shift();
    if (!reward) {
      this.floor += 1;
      this.phase = 'gates';
      this.cards = this.makeGates();
    } else if (reward === 'boon') {
      this.phase = 'boon';
      this.cards = this.dealBoons(3, (this.gate.boss ? 0.6 : this.gate.elite ? 0.3 : 0) + this.floor * 0.004);
    } else if (reward === 'armoury') {
      this.phase = 'armoury';
      this.cards = [...this.newWeapons(2), { type: 'sharpen' }];
    } else if (reward === 'trainer') {
      this.phase = 'trainer';
      this.cards = [...this.newSkills(2), { type: 'keep' }];
    } else {
      this.phase = 'shop';
      this.cards = this.stock();
    }
  }

  take(card) {
    const { hero } = this;
    if (card.type === 'weapon') hero.weapon = { id: card.id, level: hero.weapon.level };
    if (card.type === 'sharpen') hero.weapon.level += 1;
    if (card.type === 'skill') hero.skill = card.id;
    if (card.type === 'mercy') hero.mercy += 1;
    if (card.type === 'bread') hero.hp = Math.min(this.stats.maxHp, hero.hp + this.stats.maxHp * 0.35);
    if (card.type === 'boon') {
      const before = this.stats.maxHp;
      hero.boons[card.id] = (hero.boons[card.id] ?? 0) + RARITY[card.rarity].n;
      hero.hp += this.stats.maxHp - before;
    }
  }

  buy(index) {
    const item = this.cards[index];
    if (!item || item.sold || item.price > this.hero.gold) return false;
    this.hero.gold -= item.price;
    item.sold = true;
    this.take(item);
    return true;
  }

  dealBoons(count, better) {
    return this.luck.some(Object.keys(BOONS), count).map((id) => {
      const x = this.luck.next();
      return { type: 'boon', id, rarity: x < 0.06 + better * 0.4 ? 2 : x < 0.28 + better ? 1 : 0 };
    });
  }

  newWeapons(count) {
    const other = Object.keys(WEAPONS).filter((id) => id !== this.hero.weapon.id && (!WEAPONS[id].basic || this.floor < 4));
    return this.luck.some(other, count).map((id) => ({ type: 'weapon', id }));
  }

  newSkills(count) {
    return this.luck.some(Object.keys(SKILLS).filter((id) => id !== this.hero.skill), count).map((id) => ({ type: 'skill', id }));
  }

  stock() {
    const k = 1 + 0.045 * (this.floor - 1);
    const price = (n) => Math.round((n * k) / 5) * 5;
    const [weapon] = this.newWeapons(1);
    const [skill] = this.newSkills(1);
    return [
      { type: 'bread', price: price(28) },
      { type: 'sharpen', price: price(50 + 22 * this.hero.weapon.level) },
      { ...weapon, price: price(WEAPONS[weapon.id].price) },
      { ...skill, price: price(60) },
      ...this.dealBoons(2, 0.1).map((b) => ({ ...b, price: price([48, 75, 110][b.rarity]) })),
      ...(this.hero.mercy ? [] : [{ type: 'mercy', price: price(170) }]),
    ];
  }

  // ---------- stairs and fighters ----------

  makeGates() {
    const { floor, hero, luck } = this;
    if (floor % BOSS_EVERY === 0) return [this.makeGate('merchant', false)];
    const weights = {
      boon: 5, purse: 1.5, armoury: 2, trainer: floor > 2 ? 1.5 : 0,
      merchant: hero.gold >= 40 ? 2.5 : 0.5, healer: hero.hp < this.stats.maxHp * 0.75 ? 3 : 0,
    };
    const out = [];
    for (let n = 0; n < (floor < 3 ? 2 : 3); n += 1) {
      const left = Object.keys(REWARDS).filter((id) => weights[id] && !out.some((g) => g.reward === id));
      let x = luck.next() * left.reduce((sum, id) => sum + weights[id], 0);
      const reward = left.find((id) => { x -= weights[id]; return x <= 0; }) ?? left[0];
      out.push(this.makeGate(reward, floor > 3 && luck.next() < 0.25));
    }
    return out;
  }

  makeGate(reward, elite) {
    const { floor, luck } = this;
    const boss = floor % BOSS_EVERY === 0;
    if (boss) {
      const round = floor / BOSS_EVERY - 1;
      const id = BOSSES[round % BOSSES.length];
      const foes = [this.makeFoe(id, 1, clamp(Math.floor(round / 2), 0, 3))];
      return { type: 'gate', reward, elite: false, boss: true, foes };
    }
    const x = luck.next();
    const count = floor < 4 ? 1 : floor < 10 ? (x < 0.55 ? 1 : 2) : floor < 20 ? (x < 0.35 ? 1 : x < 0.8 ? 2 : 3) : (x < 0.2 ? 1 : x < 0.5 ? 2 : x < 0.85 ? 3 : 4);
    const open = Object.keys(FOES).filter((id) => !FOES[id].boss && FOES[id].from <= floor);
    // The newest school is the likeliest, so each of the first floors shows something new.
    const pick = () => (floor < 14 && luck.next() < 0.45 ? open.at(-1 - luck.int(Math.min(2, open.length))) : luck.pick(open));
    const foes = Array.from({ length: count }, () => {
      const traits = floor < 4 ? 0 : Math.floor(floor / 9) + (luck.next() < 0.35 ? 1 : 0) + (elite ? 1 : 0);
      return this.makeFoe(pick(), count, clamp(traits, 0, 3));
    });
    return { type: 'gate', reward, elite, boss: false, foes };
  }

  /** One fighter with a name, traits and a set of combos of his own. */
  makeFoe(id, count, traitCount) {
    const { floor, luck } = this;
    const def = FOES[id];
    const hard = hardness(floor);
    const share = SHARE[count - 1];
    const traits = luck.some(Object.keys(TRAITS).filter((t) => TRAITS[t].from <= floor), traitCount);
    const has = (t) => traits.includes(t);
    const long = has('tireless') ? 1 : 0;
    const combos = def.boss ? def.combos.slice() : luck.some(def.combos, 3);
    const steps = [...new Set(def.combos.flat())];
    // A combo nobody else has: known moves in a new order, longer the higher you are.
    if (floor > 2 && !def.boss) {
      const length = clamp(2 + Math.floor(floor / 9) + luck.int(2) + long, 2, 6);
      combos.push(Array.from({ length }, () => luck.pick(steps)));
    }
    if (long) combos.forEach((c, i) => { combos[i] = [...c, luck.pick(steps)]; });
    return {
      id, traits, combos, weak: def.weak,
      name: def.boss ? def.name : luck.pick(def.beast ? BEAST_NAMES : NAMES),
      hp: Math.round(def.hp * hard.hp * share.hp),
      dmg: hard.dmg * share.dmg * (has('cruel') ? 1.3 : 1),
      tempo: hard.tempo * (has('swift') ? 1.17 : 1),
      poise: def.poise * hard.poise * (has('stone') ? 1.5 : 1),
      pause: hard.pause * (long ? 0.7 : 1),
    };
  }
}
