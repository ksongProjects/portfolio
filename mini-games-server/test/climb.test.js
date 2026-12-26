import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Climb } from '../../public/games/shared/gladiator/climb.js';
import { BETS, BOONS, BOSSES, FOES, MOVES, WEAPONS } from '../../public/games/shared/gladiator/data.js';
import { ARENA, BUTTON, DT, Fight, partsOf } from '../../public/games/shared/gladiator/fight.js';
import { FRAMES_PER_MESSAGE, Replay, makeFrame, packFrames, unpackFrames } from '../../public/games/shared/gladiator/log.js';
import { Luck, atan2, cos, sin } from '../../public/games/shared/gladiator/math.js';
import { createClimbBot } from './climb-bot.js';

const NOTHING = [0, 0, 0, 0, 0];

/** A fight against one fighter who stands at blade distance and waits. */
function duel({ id = 'tiro', weapon = 'gladius', boons = {}, skill = 'sand', gap = 1.7, foe = {}, hero = {} } = {}) {
  const me = { hp: 100, focus: 100, gold: 0, mercy: 0, weapon: { id: weapon, level: 0 }, skill, boons, ...hero };
  const def = FOES[id];
  const spec = { id, name: 'Test', traits: [], combos: def.combos, weak: def.weak, hp: 1000, dmg: 1, tempo: 1, poise: 1000, pause: 1, ...foe };
  const fight = new Fight({ hero: me, specs: [spec], luck: new Luck(1) });
  const [e] = fight.foes;
  Object.assign(fight.me, { x: 0, z: gap });
  Object.assign(e, { x: 0, z: 0, act: 'idle', len: 0, rest: 99, side: 0, sideT: 99 });
  e.def = { ...def, keep: gap };
  return { fight, e, me: fight.me, hero: me };
}
/** Runs for some seconds with the same input. */
function run(fight, seconds, input = {}) {
  const frame = makeFrame({ yaw: 0, pitch: 0, right: 0, forward: 0, buttons: 0, ...input });
  const events = [];
  for (let i = 0; i < Math.round(seconds / DT); i += 1) { fight.step(frame); events.push(...fight.events.splice(0)); }
  return events;
}
const start = (fight, e, name, len) => { e.combo = [name]; e.step = 0; e.token = true; fight.begin(e, 1); if (len) e.len = len; };
const pitchTo = (y, gap) => atan2(y - 1.66, gap);

test('own sine and arctangent are right', () => {
  for (let x = -20; x < 20; x += 0.013) {
    assert.ok(Math.abs(sin(x) - Math.sin(x)) < 1e-6);
    assert.ok(Math.abs(cos(x) - Math.cos(x)) < 1e-6);
    assert.ok(Math.abs(atan2(Math.sin(x), Math.cos(x)) - Math.atan2(Math.sin(x), Math.cos(x))) < 1e-6);
  }
});

test('the rules only use maths that is the same in every browser', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const file of ['math', 'data', 'fight', 'climb', 'log']) {
    const code = (await readFile(new URL(`../../public/games/shared/gladiator/${file}.js`, import.meta.url), 'utf8')).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /Math\.(sin|cos|tan|atan|atan2|exp|log|pow|hypot|random|cbrt)\b|\*\*|Date|performance/, file);
  }
});

test('data: every combo uses known moves, and every weak spot can be reached', () => {
  for (const [id, def] of Object.entries(FOES)) {
    for (const combo of [...def.combos, ...(def.angry ?? [])]) for (const name of combo) assert.ok(MOVES[name], `${id}: ${name}`);
    const { fight, e } = duel({ id });
    fight.me.z = 1.6 + e.radius;
    const behind = e.weak.f < -0.1;
    if (behind) fight.me.z *= -1;
    const weak = partsOf(e).at(-1);
    const yaw = atan2(-(weak.x - fight.me.x), -(weak.z - fight.me.z));
    const pitch = pitchTo(weak.y, Math.hypot(weak.x - fight.me.x, weak.z - fight.me.z));
    e.yaw = Math.PI;
    e.act = 'recover'; e.len = 99; e.t = 98.9;
    const hits = [...run(fight, 0.05, { yaw, pitch, buttons: BUTTON.attack }), ...run(fight, 0.3, { yaw, pitch })].filter((x) => x.k === 'hit');
    assert.equal(hits[0]?.weak, true, `${id} ${e.weak.label}`);
  }
});

test('a tap is a light blow, a hold is a heavy one', () => {
  const tap = duel();
  run(tap.fight, 0.05, { buttons: BUTTON.attack });
  const light = run(tap.fight, 0.4).find((x) => x.k === 'hit');
  assert.equal(light.heavy, false);
  const hold = duel();
  run(hold.fight, 0.8, { buttons: BUTTON.attack });
  const heavy = run(hold.fight, 0.4).find((x) => x.k === 'hit');
  assert.equal(heavy.heavy, true);
  assert.ok(heavy.n > light.n * 1.8);
});

test('a blow out of reach does nothing', () => {
  const { fight } = duel({ gap: 5 });
  run(fight, 0.05, { buttons: BUTTON.attack });
  assert.ok(!run(fight, 0.5).some((x) => x.k === 'hit'));
});

test('block costs stamina, parry staggers, a gold blow breaks a block, a red one ignores it', () => {
  const answer = (name, guardFrom, guardFor) => {
    const d = duel();
    start(d.fight, d.e, name, 0.5);
    return { ...d, events: [...run(d.fight, guardFrom), ...run(d.fight, guardFor, { buttons: BUTTON.guard }), ...run(d.fight, 0.1)] };
  };
  const block = answer('slashR', 0.05, 0.6);
  assert.ok(block.events.some((x) => x.k === 'block'));
  assert.equal(block.hero.hp, 100);
  assert.ok(block.me.stamina < 100);
  const parry = answer('slashR', 0.4, 0.2);
  assert.ok(parry.events.some((x) => x.k === 'parry'));
  assert.ok(parry.e.stagger > 20);
  assert.equal(parry.e.act, 'reel');
  const gold = answer('overhead', 0.05, 0.6);
  assert.equal(gold.events.find((x) => x.k === 'hurt').broke, true);
  assert.ok(answer('overhead', 0.4, 0.2).events.some((x) => x.k === 'parry'));
  assert.ok(answer('grab', 0.4, 0.2).events.some((x) => x.k === 'hurt'));
});

test('a dodge avoids any blow, a blow from behind goes past the guard', () => {
  const d = duel();
  start(d.fight, d.e, 'grab', 0.5);
  const events = [...run(d.fight, 0.38), ...run(d.fight, 0.3, { buttons: BUTTON.dodge, right: 1 })];
  assert.ok(events.some((x) => x.k === 'evade'));
  assert.equal(d.hero.hp, 100);
  const back = duel();
  start(back.fight, back.e, 'slashR', 0.5);
  assert.ok(run(back.fight, 0.6, { yaw: Math.PI, buttons: BUTTON.guard }).some((x) => x.k === 'hurt'));
});

test('every blow of a fast combo can be parried', () => {
  const { fight, e, hero } = duel({ id: 'dimachaerus' });
  e.combo = ['cutR', 'cutL', 'cutR', 'cross'];
  e.step = 0;
  fight.begin(e, 1);
  let parries = 0;
  for (let i = 0; i < 240; i += 1) {
    const soon = e.act === 'wind' && e.len - e.t < 0.1;
    fight.step([0, 0, 0, 0, soon ? BUTTON.guard : 0]);
    parries += fight.events.splice(0).filter((x) => x.k === 'parry').length;
  }
  assert.equal(parries, 4);
  assert.equal(hero.hp, 100);
});

test('a full stagger bar brings a fighter to his knees, and a heavy blow then executes', () => {
  const { fight, e } = duel({ foe: { poise: 20 } });
  run(fight, 0.8, { buttons: BUTTON.attack });
  assert.ok(run(fight, 0.3).some((x) => x.k === 'broken'));
  assert.equal(e.act, 'broken');
  run(fight, 0.3);
  run(fight, 0.8, { buttons: BUTTON.attack });
  assert.ok(run(fight, 0.3).some((x) => x.execute));
});

test('a raised shield stops blows from the front, but not low ones', () => {
  const hit = (pitch) => {
    const { fight } = duel({ id: 'murmillo' });
    run(fight, 0.5);
    run(fight, 0.05, { pitch, buttons: BUTTON.attack });
    return run(fight, 0.3, { pitch }).find((x) => ['hit', 'clank'].includes(x.k)).k;
  };
  assert.equal(hit(pitchTo(1.3, 1.7)), 'clank');
  assert.equal(hit(pitchTo(0.4, 1.7)), 'hit');
});

test('statuses: bleed bursts, poison and burn hurt over time, cripple slows', () => {
  const { fight, e } = duel();
  fight.afflict(e, 'bleed', 5);
  assert.ok(fight.events.splice(0).some((x) => x.status === 'bleed'));
  const { hp } = e;
  fight.afflict(e, 'poison', 2);
  fight.afflict(e, 'burn', 2);
  const seen = run(fight, 2).filter((x) => x.k === 'hit').map((x) => x.status);
  assert.ok(seen.includes('poison') && seen.includes('burn'));
  assert.ok(e.hp < hp);
  fight.afflict(e, 'cripple', 1);
  assert.ok(e.cripple > 0);
});

test('a parried arrow flies back', () => {
  const { fight, e } = duel({ id: 'sagittarius', gap: 8 });
  start(fight, e, 'arrow', 0.1);
  let back = false;
  for (let i = 0; i < 120 && !back; i += 1) {
    const s = fight.shots[0];
    fight.step([0, 0, 0, 0, s && Math.hypot(s.x - fight.me.x, s.z - fight.me.z) < 2.2 ? BUTTON.guard : 0]);
    back = fight.events.splice(0).some((x) => x.k === 'hit');
  }
  assert.ok(back);
  assert.equal(fight.hero.hp, 100);
});

test('every skill does something and costs focus', () => {
  for (const skill of ['sand', 'cry', 'javelin', 'whirl', 'lunge', 'fire']) {
    const { fight, e, hero } = duel({ skill });
    run(fight, 0.1, { buttons: BUTTON.skill, pitch: pitchTo(1.2, 1.7) });
    assert.ok(hero.focus < 100, skill);
    assert.ok(e.hp < 1000 || e.stagger > 0, skill);
  }
});

test('no boon or weapon breaks the numbers', () => {
  for (const boon of Object.keys(BOONS)) {
    const { fight } = duel({ boons: { [boon]: 9 } });
    run(fight, 0.8, { buttons: BUTTON.attack });
    assert.ok(Object.values(fight.stats).every((v) => typeof v !== 'number' || Number.isFinite(v)), boon);
    assert.ok(BOONS[boon].text(1).length > 5);
  }
  assert.equal(Object.values(WEAPONS).filter((w) => w.basic).length, 3);
});

/** Plays a climb and gives every message a browser would send. */
function record(seed, skill, maxFloor = Infinity) {
  const climb = new Climb(seed);
  const bot = createClimbBot(seed, skill);
  const messages = [];
  let frames = [];
  let count = 0;
  const flush = () => {
    if (!frames.length) return;
    messages.push({ t: 'climbLog', at: count, f: packFrames(frames) });
    count += frames.length;
    frames = [];
  };
  const floors = [];
  while (climb.phase !== 'dead' && climb.cleared < maxFloor) {
    if (climb.phase === 'fight') {
      const { fight } = climb;
      const frame = bot.frame(fight);
      climb.step(frame);
      fight.events.length = 0;
      frames.push(frame);
      if (frames.length === FRAMES_PER_MESSAGE) flush();
      for (const p of [fight.me, ...fight.foes]) assert.ok(Math.hypot(p.x, p.z) < ARENA + 0.01 && Number.isFinite(p.yaw));
      assert.ok(fight.time < 600, 'a fight does not end');
    } else {
      if (climb.phase === 'gates') floors.push(...climb.cards);
      flush();
      const choice = bot.choice(climb);
      messages.push({ t: 'climbLog', at: count, c: choice, s: climb.sum });
      count += 1;
      assert.ok(climb.choose(...choice), climb.phase);
    }
  }
  flush();
  return { climb, messages, floors };
}

test('a replay from the messages gives exactly the same climb', () => {
  for (const seed of [11, 12, 13]) {
    const { climb, messages } = record(seed, 0.8);
    const replay = new Replay(new Climb(seed));
    for (const msg of messages) assert.ok(replay.add(JSON.parse(JSON.stringify(msg))));
    assert.equal(replay.climb.sum, climb.sum);
    assert.equal(replay.climb.cleared, climb.cleared);
    assert.equal(replay.climb.phase, 'dead');
    assert.ok(messages.every((m) => JSON.stringify(m).length < 1000), 'fits the server limit');
  }
});

test('a changed input or choice is noticed', () => {
  const { messages } = record(5, 0.8, 4);
  const cheat = (change) => {
    const copy = structuredClone(messages);
    change(copy);
    const replay = new Replay(new Climb(5));
    copy.forEach((m) => replay.add(m));
    return replay.bad;
  };
  assert.equal(cheat(() => {}), false);
  assert.equal(cheat((list) => { list.find((m) => m.f).f[2] += 1; }), true);
  assert.equal(cheat((list) => { list[0].c = ['pick', 7]; }), true);
  assert.equal(cheat((list) => { list.filter((m) => m.f)[1].f = [1e9, 0, 0]; }), true);
});

test('bad frames are refused', () => {
  for (const list of [null, [], [1, 2], [0, 0, 1e9], [-1, 0, 0], [0, 40000, 0], [0.5, 0, 0], ['0', 0, 0], Array(300).fill(0)]) assert.equal(unpackFrames(list), null);
  const frames = [[65535, -100, 8, -8, 15], [0, 100, 0, 0, 0]];
  assert.deepEqual(unpackFrames(packFrames(frames)), frames);
});

test('better players climb higher, and nobody climbs for ever', (t) => {
  const median = (skill) => Array.from({ length: 15 }, (_, i) => record(i + 100, skill).climb.cleared).sort((a, b) => a - b)[7];
  const [beginner, good, expert] = [0, 0.6, 1].map(median);
  t.diagnostic(`median floors: beginner ${beginner}, good ${good}, expert ${expert}`);
  assert.ok(beginner >= 2 && beginner < good && good < expert && expert < 60);
});

test('the tower: a boss on every fifth floor, different rewards on every stair, new schools over time', () => {
  const { floors } = record(100, 1);
  assert.ok(floors.every((g) => g.foes.length === 1), 'every fight is a duel');
  assert.ok(floors.some((g) => g.boss && BOSSES.includes(g.foes[0].id)));
  assert.ok(new Set(floors.flatMap((g) => g.foes.map((e) => e.id))).size > 6);
  for (const g of floors) for (const e of g.foes) for (const combo of e.combos) assert.ok(combo.every((name) => MOVES[name]));
});

test('an idle player falls on the first floor', () => {
  const climb = new Climb(1);
  climb.choose('pick', 0);
  for (let i = 0; i < 60 * 300 && climb.phase === 'fight'; i += 1) { climb.step(NOTHING); climb.fight.events.length = 0; }
  assert.equal(climb.phase, 'dead');
  assert.equal(climb.cleared, 0);
});

test('the shop takes gold once, and never more than you have', () => {
  const climb = new Climb(3);
  climb.gate = { boss: false, elite: false };
  climb.queue = ['merchant'];
  climb.next();
  assert.equal(climb.phase, 'shop');
  assert.equal(climb.choose('pick', 1), false);
  climb.hero.gold = 60;
  assert.equal(climb.choose('pick', 1), true);
  assert.equal(climb.hero.weapon.level, 1);
  assert.equal(climb.choose('pick', 1), false);
  assert.ok(climb.hero.gold >= 0);
  assert.equal(climb.choose('leave'), true);
  assert.equal(climb.phase, 'gates');
});

test('the gambler: takes the stake, pays a won bet and keeps a lost one', () => {
  const meet = (id, stake = 40) => {
    const climb = new Climb(3);
    climb.hero.gold = 60;
    const gate = climb.makeGate('purse', false, 'coins');
    assert.equal(gate.gambler, true);
    climb.phase = 'gates';
    climb.cards = [gate];
    climb.choose('pick', 0);
    assert.equal(climb.phase, 'bet');
    assert.equal(climb.cards.length, 3);
    climb.cards[0] = { type: 'bet', id, n: 2, stake, win: 100, blood: !stake };
    assert.equal(climb.choose('pick', 0), true);
    assert.equal(climb.phase, 'fight');
    assert.equal(climb.hero.gold, 60 - stake);
    return climb;
  };
  const win = (climb, deeds) => {
    const { fight } = climb;
    Object.assign(fight.deeds, deeds);
    const before = climb.hero.gold;
    fight.wound(fight.foes[0], 1e9, { execute: deeds.executed });
    while (climb.phase === 'fight') climb.step(NOTHING);
    return climb.hero.gold - before - climb.news.gold;
  };
  assert.equal(win(meet('execution'), { executed: true }), 100);
  assert.equal(win(meet('execution'), {}), 0);
  assert.equal(win(meet('steady'), { dodges: 1 }), 0);
  assert.equal(win(meet('swift'), {}), 100);

  const lost = meet('parries', 0);
  win(lost, { parries: 1 });
  assert.equal(lost.hero.hp, 80, 'blood is paid in health');
  const won = meet('parries', 0);
  win(won, { parries: 2 });
  assert.equal(won.phase, 'boon');
  assert.ok(won.cards.every((c) => c.rarity > 0), 'blood wins nothing common');
});

test('no bet: the fight starts all the same, and before a boss the gambler always waits', () => {
  const climb = new Climb(3);
  climb.floor = 5;
  climb.cards = climb.makeGates();
  climb.phase = 'gates';
  climb.choose('pick', 0);
  assert.equal(climb.phase, 'bet');
  assert.equal(climb.cards.length, 1, 'without gold only blood');
  assert.equal(climb.cards[0].blood, true);
  assert.ok(!BETS[climb.cards[0].id].easy, 'blood is never free');
  assert.equal(climb.choose('pick', 1), false);
  assert.equal(climb.choose('leave'), true);
  assert.equal(climb.phase, 'fight');
});

test('games of the king change the fight', () => {
  const climb = new Climb(3);
  const fight = (event) => { climb.hero.focus = 100; climb.enter(climb.makeGate('boon', false, event)); return climb.fight; };
  assert.equal(fight('blood').stats.dmg, 1.5 * fight(null).stats.dmg);
  const quiet = fight('decree');
  quiet.useSkill();
  assert.equal(climb.hero.focus, 100);
  const rain = fight('coins');
  rain.shower(4);
  assert.equal(rain.coins, 4);
  fight(null).shower(4);
  assert.equal(climb.fight.coins, 0);
});

export { record };
