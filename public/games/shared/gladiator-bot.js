// Practice gladiator. Uses the same inputs and cards as a person, with human-like delays.
import { angleDiff, fightZone } from './gladiator.js';

export function createGladiatorBot(random = Math.random) {
  let think = 0; // time of the next decision
  let plan = {};
  let heldUntil = 0;
  let pickAt = null;
  let side = 1;

  return function drive(fight, seat) {
    if (fight.phase === 'pick') {
      pickAt ??= fight.timer - 1 - random() * 2;
      if (fight.timer <= pickAt) {
        const cards = fight.offers[seat];
        const answer = cards.findIndex((card) => card.answers);
        fight.pick(seat, answer >= 0 && random() < 0.5 ? answer : Math.floor(random() * cards.length));
      }
      return;
    }
    pickAt = null;
    if (fight.phase !== 'play') return;

    const w = fight.world;
    const me = w.players[seat];
    const foe = w.players[1 - seat];
    const dist = Math.hypot(foe.x - me.x, foe.y - me.y);
    const toFoe = Math.atan2(foe.y - me.y, foe.x - me.x);
    const near = dist < 112;

    if (w.t >= think) {
      think = w.t + 0.16 + random() * 0.2;
      plan = { move: 'close', guard: false };
      if (random() < 0.15) side = -side;
      const luck = random();
      if (me.stamina < 30) plan.move = 'away';
      else if (near && foe.act === 'daze') plan.attack = foe.actLen > 0.5 && luck < 0.6 ? 'heavy' : 'quick';
      else if (near && foe.act === 'heavy') Object.assign(plan, luck < 0.4 ? { roll: true } : luck < 0.6 ? { guard: true } : { attack: 'quick' });
      else if (near && foe.act === 'wind' && luck < 0.45) plan.guard = true;
      else if (near && foe.guard) Object.assign(plan, luck < 0.5 ? { attack: 'heavy' } : { move: 'circle' });
      else if (near) Object.assign(plan, luck < 0.42 ? { attack: 'quick' } : luck < 0.54 ? { attack: 'heavy' } : luck < 0.75 ? { guard: true } : { move: 'circle' });
      else if (dist < 200) Object.assign(plan, luck < 0.3 ? { guard: true } : luck < 0.5 ? { move: 'circle' } : {});
      const active = me.powers.find((id) => ['hook', 'rush', 'echo'].includes(id));
      if (active && luck > 0.6) {
        const range = { hook: [130, 380], rush: [70, 260], echo: [0, 200] }[active];
        plan.power = dist > range[0] && dist < range[1];
      }
      if (plan.attack) heldUntil = w.t + (plan.attack === 'heavy' ? 0.3 : 0.05);
    }

    const fromCentre = Math.hypot(me.x, me.y);
    let dir = toFoe + { close: 0, circle: side * 1.5, away: Math.PI + side * 0.6 }[plan.move];
    if (fromCentre > fightZone(w.t) - 50) dir = Math.atan2(-me.y, -me.x);
    const stop = plan.move === 'close' && dist < 80;
    fight.setInput(seat, {
      aim: toFoe + angleDiff(Math.sin(w.t * 3 + seat) * 0.15, 0),
      held: w.t < heldUntil,
      guard: plan.guard,
      roll: !!plan.roll,
      power: !!plan.power,
      mx: stop ? 0 : Math.cos(dir),
      my: stop ? 0 : Math.sin(dir),
    });
    plan.roll = false;
    plan.power = false;
  };
}
