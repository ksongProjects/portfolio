import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGladiatorBot } from '../../public/games/shared/gladiator-bot.js';
import { ANSWERS, Fight, POWERS, RULES } from '../../public/games/shared/gladiator.js';
import { TICK_RATE } from '../../public/games/shared/sim.js';
import { seeded } from './seeded.js';

const NONE = { aim: 0, held: false, mx: 0, my: 0 };

/** A fight in progress, with the players at sword distance and facing each other. */
function facingOff(powers = [[], []]) {
  const fight = new Fight(seeded(1));
  fight.setPhase('play');
  fight.world.players.forEach((p, i) => { p.x = i ? 40 : -40; p.powers = powers[i]; });
  return fight;
}

function run(fight, seconds, a = {}, b = {}) {
  for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
    fight.setInput(0, { ...NONE, ...a });
    fight.setInput(1, { ...NONE, aim: Math.PI, ...b });
    fight.tick();
  }
}

function quick(fight, foe = {}) {
  run(fight, 0.05, { held: true }, foe);
  run(fight, 0.25, {}, foe);
}

test('a tap is a quick strike, a hold is a heavy strike', () => {
  const tap = facingOff();
  quick(tap);
  assert.equal(tap.world.players[1].hp, RULES.hp - RULES.quick.damage);
  const hold = facingOff();
  run(hold, 0.7, { held: true });
  assert.equal(hold.world.players[1].hp, RULES.hp - RULES.heavy.damage);
});

test('a raised shield stops a quick strike, a heavy strike breaks it', () => {
  const block = facingOff();
  run(block, 0.5, {}, { guard: true });
  quick(block, { guard: true });
  assert.equal(block.world.players[1].hp, RULES.hp);
  assert.equal(block.world.players[1].act, 'idle');
  const broken = facingOff();
  run(broken, 0.5, {}, { guard: true });
  run(broken, 0.62, { held: true }, { guard: true });
  assert.equal(broken.world.players[1].act, 'daze');
  assert.ok(broken.world.players[1].hp < RULES.hp);
});

test('a shield does not cover the back', () => {
  const fight = facingOff();
  fight.world.players[1].aim = 0;
  run(fight, 0.5, {}, { guard: true, aim: 0 });
  quick(fight, { guard: true, aim: 0 });
  assert.ok(fight.world.players[1].hp < RULES.hp);
});

test('a shield raised just in time parries and dazes the attacker', () => {
  const fight = facingOff();
  run(fight, 0.1, { held: true });
  run(fight, 0.15, {}, { guard: true });
  assert.equal(fight.world.players[1].hp, RULES.hp);
  assert.equal(fight.world.players[0].act, 'daze');
  assert.equal(fight.world.players[1].skill, 25);
});

test('a roll avoids a strike', () => {
  const fight = facingOff();
  run(fight, 0.12, { held: true });
  run(fight, 0.2, {}, { roll: true, my: 1 });
  assert.equal(fight.world.players[1].hp, RULES.hp);
});

test('chain hook pulls, heavy boots stop it', () => {
  for (const [powers, close] of [[[['hook'], []], true], [[['hook'], ['boots']], false]]) {
    const fight = facingOff(powers);
    fight.world.players[0].x = -200;
    fight.world.players[1].x = 100;
    run(fight, 1, { power: true });
    const [a, b] = fight.world.players;
    assert.equal(Math.abs(a.x - b.x) < 90, close);
  }
});

test('bull rush hurts the rusher if the rival has a spiked shield', () => {
  const fight = facingOff([['rush'], ['spikes']]);
  run(fight, 0.5, { power: true });
  assert.ok(fight.world.players[0].hp < RULES.hp);
});

test('an echo repeats an earlier strike', () => {
  const fight = facingOff([['echo'], []]);
  quick(fight);
  run(fight, 1);
  const before = fight.world.players[1].hp;
  fight.world.players[1].x = 40;
  fight.world.players[1].y = 0;
  run(fight, 1.5, { power: true });
  assert.ok(fight.world.players[1].hp < before);
});

test('picks: the fight stops, choices stay hidden, both picks end the pause early', () => {
  const fight = facingOff();
  fight.world.tick = RULES.picks[0] * TICK_RATE - 1;
  fight.tick();
  assert.equal(fight.phase, 'pick');
  const x = fight.world.players[0].x;
  run(fight, 0.5, { mx: 1 });
  assert.equal(fight.world.players[0].x, x);
  fight.pick(0, 0);
  const text = JSON.stringify({ ...fight.snapshot(), ...fight.privateFor(1) });
  assert.ok(!text.includes('"choice":"'));
  assert.equal(fight.privateFor(0).choice, fight.offers[0][0].id);
  fight.pick(1, 2);
  fight.tick();
  assert.equal(fight.phase, 'reveal');
  assert.deepEqual(fight.world.players.map((p) => p.powers.length), [1, 1]);
});

test('no pick in 5 seconds gives a random card', () => {
  const fight = facingOff();
  fight.startPick();
  run(fight, RULES.pickTime + 0.1);
  assert.equal(fight.phase, 'reveal');
  assert.ok(fight.world.players.every((p) => p.powers.length === 1));
});

test('one card answers a power the rival has, and a full skill bar buys new cards', () => {
  for (const [power, answer] of Object.entries(ANSWERS)) {
    const fight = facingOff([[], [power]]);
    fight.startPick();
    const cards = fight.offers[0];
    assert.equal(cards.find((c) => c.id === answer)?.answers, power);
    assert.equal(new Set(cards.map((c) => c.id)).size, 3);
    fight.reroll(0);
    assert.equal(fight.offers[0], cards);
    fight.world.players[0].skill = 100;
    fight.reroll(0);
    assert.ok(fight.offers[0].every((c) => !cards.some((old) => old.id === c.id)));
    assert.equal(fight.world.players[0].skill, 0);
  }
});

test('two idle players still get a winner', () => {
  const fight = new Fight(seeded(3));
  run(fight, 200);
  assert.equal(fight.phase, 'matchEnd');
  assert.ok([0, 1].includes(fight.winner));
});

test('bot fights end, seats are even, no power is far too strong or weak', (t) => {
  const wins = [0, 0];
  const times = [];
  const powers = Object.fromEntries(Object.keys(POWERS).map((id) => [id, [0, 0]]));
  for (let seed = 1; seed <= 1000; seed++) {
    const random = seeded(seed);
    const fight = new Fight(random);
    const bots = [createGladiatorBot(random), createGladiatorBot(random)];
    for (let i = 0; i < TICK_RATE * 200 && fight.phase !== 'matchEnd'; i++) {
      bots.forEach((bot, seat) => bot(fight, seat));
      fight.tick();
    }
    assert.equal(fight.phase, 'matchEnd', `seed ${seed}`);
    wins[fight.winner] += 1;
    times.push(fight.world.t);
    fight.world.players.forEach((p, seat) => p.powers.forEach((id) => {
      powers[id][0] += fight.winner === seat;
      powers[id][1] += 1;
    }));
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(times.length * q)].toFixed(0);
  t.diagnostic(`wins ${wins}; fight length 10% ${at(0.1)} s, median ${at(0.5)} s, 90% ${at(0.9)} s`);
  const rates = Object.entries(powers).map(([id, [won, all]]) => [id, won / all]);
  t.diagnostic(rates.map(([id, r]) => `${id} ${(r * 100).toFixed(0)}%`).join(', '));
  assert.ok(Math.min(...wins) > 430, `wins ${wins}`);
  for (const [id, rate] of rates) assert.ok(rate > 0.38 && rate < 0.62, `${id} ${rate}`);
});
