import { DT, BUTTON } from '../../public/games/shared/gladiator/fight.js';
import { makeFrame } from '../../public/games/shared/gladiator/log.js';
import { atan2 } from '../../public/games/shared/gladiator/math.js';
import { HERO, SKILLS } from '../../public/games/shared/gladiator/data.js';
import { seeded } from './seeded.js';

/**
 * Plays a climb the way a person might. skill 0 is a beginner, 1 an expert: it sets how often a blow is
 * answered at all, how well the answer is timed and how often weak spots are found.
 */
export function createClimbBot(seed, skill) {
  const random = seeded(seed);
  let plan = null;
  let charge = 0;
  let tap = 0;

  const frame = (fight) => {
    const { me, foes, hero, shots, waves } = fight;
    const alive = foes.filter((e) => e.alive);
    const near = (list) => list.slice().sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    const threat = alive.find((e) => e.act === 'wind');
    const target = alive.find((e) => e.act === 'broken') ?? threat ?? near(alive) ?? { x: 0, z: 0, yaw: 0, size: 1, weak: { u: 1.2 } };
    const gap = Math.hypot(target.x - me.x, target.z - me.z);
    let yaw = atan2(-(target.x - me.x), -(target.z - me.z));
    let buttons = 0;
    let forward = 0;
    let right = 0;

    const shot = shots.find((s) => !s.mine);
    const wave = waves.find((w) => !w.landed);
    let left = Infinity;
    let kind = 'white';
    let key = null;
    if (threat && !threat.move.shot) { left = threat.len - threat.t; kind = threat.move.kind; key = `${threat.i}:${threat.step}:${Math.round((fight.time - threat.t) * 30)}`; }
    if (shot) { left = (Math.hypot(shot.x - me.x, shot.z - me.z) - 0.6) / Math.hypot(shot.vx, shot.vz); kind = 'white'; key = `s${shot.id}`; yaw = atan2(shot.vx, shot.vz); }
    if (wave) { left = (Math.hypot(wave.x - me.x, wave.z - me.z) - wave.r) / 9; kind = 'red'; key = `w${wave.x}`; if (left < 0) key = null; }

    if (key && plan?.key !== key) {
      plan = { key, answers: random() < 0.45 + 0.54 * skill, lead: 0.02 + 0.13 * random() + (random() - 0.5) * 0.3 * (1 - skill), dodge: kind === 'red' || random() > 0.4 + 0.6 * skill };
    }
    if (key && left < 0.45) {
      charge = 0;
      if (plan.answers) {
        if (plan.dodge && left < plan.lead + 0.05) { buttons |= BUTTON.dodge; right = 1; } else if (!plan.dodge && left < plan.lead) buttons |= BUTTON.guard;
      }
      return makeFrame({ yaw, pitch: 0, right, forward, buttons });
    }

    const reach = fight.stats.weapon.reach + 0.6;
    if (gap > reach) forward = 1;
    else if (me.stamina > 25) {
      const broken = target.act === 'broken';
      if (broken || charge > 0) {
        charge = me.act === 'swing' ? 0 : charge + DT;
        if (charge < fight.stats.weapon.heavy.charge + fight.stats.weapon.light.wind + 0.1) buttons |= BUTTON.attack; else charge = 0;
      } else { tap = (tap + 1) % 8; if (tap < 4) buttons |= BUTTON.attack; }
      if (hero.focus >= (SKILLS[hero.skill]?.cost ?? 999)) buttons |= BUTTON.skill;
    }
    const high = random() < 0.25 + skill * 0.6 ? target.weak.u * target.size : 1.2;
    return makeFrame({ yaw, pitch: atan2(high - HERO.eye, Math.max(0.6, gap)), right, forward, buttons });
  };

  const choice = (climb) => {
    if (climb.phase === 'shop') {
      const i = climb.cards.findIndex((c) => !c.sold && c.price <= climb.hero.gold && (c.type !== 'bread' || climb.hero.hp < climb.stats.maxHp * 0.7) && c.type !== 'weapon' && c.type !== 'skill');
      return i < 0 ? ['leave'] : ['pick', i];
    }
    if (climb.phase === 'bet' && random() < 0.4) return ['leave'];
    if (climb.phase === 'gates' && climb.hero.hp < climb.stats.maxHp * 0.5) {
      const i = climb.cards.findIndex((g) => g.reward === 'healer');
      if (i >= 0) return ['pick', i];
    }
    return ['pick', Math.floor(random() * climb.cards.length)];
  };
  return { frame, choice };
}
