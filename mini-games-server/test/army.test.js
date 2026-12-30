import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BEINGS, BENCH, BOONS, BOSSES, CREWS, FIELD, FIRST, HELPERS, JOBS, LEAST, ROLES, RULES, SWEEPS, TWISTS, UNITS, VOID, WARN, bossIn, cleanArmy, combosOf, goesOut, isOpen, newArmy, placesIn, toggleRest } from '../rules/arcade-army.js';
import { TPS, canOrder, createFight, dice, isSafe, modsOf, order, stepFight } from '../rules/arcade-army-fight.js';
import { act, again, createRun, foesIn, payFor, replay, roundsWon, settle, twistIn } from '../rules/arcade-army-run.js';
import { playJob } from './recruit.js';

const ALL = Object.fromEntries(Object.keys(UNITS).map((id) => [id, 3]));
const played = (steps) => { let s = steps.next(); while (!s.done) s = steps.next(); return s.value; };
const fight = (w) => { while (w.over === null) stepFight(w); return w; };
const one = (kind, x, y, more) => ({ kind, x, y, star: 1, level: 1, ...more });

test('29 units: eight or more for each role, five in each crew but the workshop, and each has a special', () => {
  assert.equal(Object.keys(UNITS).length, 29);
  assert.deepEqual(Object.keys(ROLES).map((role) => Object.values(UNITS).filter((u) => u.role === role).length), [10, 10, 9]);
  assert.deepEqual(Object.keys(CREWS).map((crew) => Object.values(UNITS).filter((u) => u.crew === crew).length), [5, 5, 5, 5, 5, 4]);
  for (const [id, u] of Object.entries(UNITS)) assert.equal(u.does.length, 1, id);
  assert.equal(FIRST.length, LEAST);
});

test('places go 1, 3, 5, 7, 8 and stay at 8', () => assert.deepEqual([1, 2, 3, 4, 5, 6, 15].map(placesIn), [1, 3, 5, 7, 8, 8, 8]));

test('bosses come in every fifth round of a raid and in every third of a siege', () => {
  const when = (job) => Array.from({ length: job.rounds }, (_, i) => i + 1).filter((r) => bossIn(job, r));
  for (const job of JOBS) {
    assert.deepEqual(when(job), { 5: [], 10: [5, 10], 15: [3, 6, 9, 12, 15] }[job.rounds]);
    for (const id of [...job.foes, ...(job.bosses ?? [])]) assert.ok(VOID[id] ?? BOSSES[id], id);
    for (const id of job.twists) assert.ok(TWISTS[id], id);
    assert.ok(UNITS[job.gift]);
    assert.equal(new Set(job.bosses).size, job.bosses?.length ?? 0);
  }
});

test('the void brings as many as you may place, and nobody stands on somebody else', () => {
  for (const job of JOBS) for (let seed = 1; seed < 8; seed += 1) {
    const run = createRun({ job: job.id, seed, army: ALL, rules: RULES });
    for (let round = 1; round <= job.rounds; round += 1) {
      const foes = foesIn(run, round);
      if (!bossIn(job, round)) assert.equal(foes.length, placesIn(round));
      assert.equal(new Set(foes.map((f) => `${f.x},${f.y}`)).size, foes.length);
      assert.ok(foes.every((f) => f.x >= FIELD.wide - FIELD.mine && f.x < FIELD.wide && f.y >= 0 && f.y < FIELD.tall));
      if (round > 1) assert.notEqual(twistIn(run, round), twistIn(run, round - 1));
    }
  }
});

test('a fight has nothing in it that two phones could calculate differently', () => {
  for (const file of ['arcade-army-fight.js', 'arcade-army-run.js']) {
    const code = readFileSync(new URL(`../rules/${file}`, import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /Math\.(?!(sqrt|abs|min|max|floor|ceil|round|imul)\b)\w+|\*\*|Date|performance/, file);
  }
});

test('numbers from a seed are the same every time, and spread evenly', () => {
  const list = (s) => { const box = { s }; return Array.from({ length: 4000 }, () => dice(box)); };
  assert.deepEqual(list(5), list(5));
  assert.notDeepEqual(list(5), list(6));
  assert.ok(Math.abs(list(9).reduce((a, b) => a + b) / 4000 - 0.5) < 0.02);
});

test('every special does something in a fight, for both sides', () => {
  const seen = new Set();
  for (const kind of [...Object.keys(UNITS), ...Object.keys(VOID), ...Object.keys(BOSSES)]) {
    const mine = Object.hasOwn(UNITS, kind) ? [one(kind, 5, 3, { star: 3 }), one('hydrant', 5, 2), one('hoser', 3, 4)] : ['hydrant', 'hoser', 'medic', 'boiler', 'turtle', 'icicle'].map((k, i) => one(k, 5 - (i % 3), 1 + i % 6, { star: 2 }));
    const foes = Object.hasOwn(UNITS, kind) ? [1, 2, 3, 4, 5].map((y) => ({ kind: y % 2 ? 'gnawer' : 'hulk', x: 10, y, power: 1.2 })) : [{ kind, x: 11, y: 3, power: 1 }, { kind: 'hulk', x: 10, y: 2, power: 1 }];
    const w = createFight({ mine, foes, seed: 3 });
    while (w.over === null) { stepFight(w); for (const n of w.news.splice(0)) if (n.k === 'special' && w.units[n.id].kind === kind) seen.add(`${kind} ${n.look}`); }
    for (const { do: what } of BEINGS[kind].does) assert.ok(seen.has(`${kind} ${what}`), `${kind} never does ${what}`);
  }
});

test('long: nobody gets lost: places, health and numbers stay in their bounds in whole jobs', () => {
  for (const [i, job] of JOBS.entries()) playJob(job.id, 40 + i, ALL, (w) => {
    if (w.tick % 7) return;
    for (const u of w.units) {
      assert.ok(Number.isFinite(u.x + u.y + u.hp + u.shield), u.kind);
      if (!u.gone) assert.ok(u.x >= 0 && u.x <= FIELD.wide - 1 && u.y >= 0 && u.y <= FIELD.tall - 1 && u.hp > 0 && u.hp <= u.most + 1e-6, `${u.kind} ${u.x} ${u.y} ${u.hp}`);
      if (u.held >= 0) assert.ok(!w.units[u.held].gone || u.gone, `${u.kind} is held by nobody`);
    }
  });
});

test('a fight always ends, also between two who cannot hurt each other much', () => {
  const w = fight(createFight({ mine: [one('turtle', 5, 3, { star: 3 }), one('medic', 1, 3, { star: 3 }), one('cocoa', 1, 2, { star: 3 })], foes: [{ kind: 'warden', x: 10, y: 3, power: 3 }, { kind: 'weeper', x: 13, y: 3, power: 3 }], seed: 1 }));
  assert.ok(w.tick <= 100 * TPS);
});

test('each kind counts once for a combo, and the steps work', () => {
  assert.deepEqual(combosOf(['hoser', 'hoser', 'hoser']).find((c) => c.id === 'brigade'), { id: 'brigade', n: 1, step: 0, next: 2 });
  const tanks = Object.keys(UNITS).filter((id) => UNITS[id].role === 'tank').slice(0, 8);
  assert.deepEqual(combosOf(tanks)[0], { id: 'tank', n: 8, step: 4, next: 8 });
  assert.equal(modsOf(tanks, [], BOONS).guard, 0.34);
  assert.equal(modsOf(['hoser', 'hydrant'], ['bombs', 'bombs'], BOONS).dmg, 0.28);
  assert.equal(modsOf(['hoser', 'hydrant'], [], BOONS).soak, 0.15);
});

test('three of a kind become one with a star more, and two sold at the price of all', () => {
  const run = createRun({ job: 'cay', seed: 1, army: ALL, rules: RULES });
  run.buckets = 50;
  for (let i = 0; i < 9; i += 1) { run.cards[0] = 'hoser'; assert.ok(act(run, 'buy', 0)); }
  assert.deepEqual(run.units.map(({ kind, star }) => [kind, star]), [['hoser', 3]]);
  assert.ok(run.units[0].x >= 0);
  assert.equal(run.buckets, 41);
  assert.ok(act(run, 'sell', run.units[0].id));
  assert.equal(run.buckets, 50);
});

test('nobody can place too many, or stand where they may not', () => {
  const run = createRun({ job: 'cay', seed: 1, army: ALL, rules: RULES });
  run.buckets = 50;
  for (const kind of ['hoser', 'medic', 'turtle']) { run.cards[0] = kind; act(run, 'buy', 0); }
  assert.equal(run.units.filter((u) => u.x >= 0).length, 1);
  const [on, off] = [run.units.find((u) => u.x >= 0), run.units.find((u) => u.x < 0)];
  assert.equal(act(run, 'move', off.id, 0, 0), false);
  assert.equal(act(run, 'move', on.id, FIELD.mine, 0), false);
  assert.equal(act(run, 'move', on.id, -1, BENCH), false);
  assert.ok(act(run, 'move', off.id, on.x, on.y)); // they swap
  assert.equal(on.x, -1);
  for (const bad of [['buy', 'length'], ['buy', 9], ['take', 0], ['toString'], ['constructor'], ['move', off.id, 0.5, 1], ['buy', NaN], ['sell', '__proto__']]) assert.equal(act(run, ...bad), false, String(bad));
});

test('long: the server comes to the same end as the phone, for every job', () => {
  for (const [i, { id }] of JOBS.entries()) {
    const { run } = playJob(id, 100 + i, ALL);
    const again = played(replay({ job: id, seed: 100 + i, army: ALL, rules: RULES }, JSON.parse(JSON.stringify(run.log))));
    for (const key of ['points', 'ticks', 'won', 'round', 'hearts', 'buckets', 'boons']) assert.deepEqual(again[key], run[key], `${id} ${key}`);
  }
});

test('whoever makes something up gets nothing', () => {
  const { run } = playJob('cay', 5, ALL);
  const how = { job: 'cay', seed: 5, army: ALL, rules: RULES };
  assert.ok(played(replay(how, run.log)));
  assert.equal(played(replay(how, run.log.slice(0, -3))), null, 'not over yet');
  assert.equal(played(replay(how, [['buy', 7], ...run.log])), null);
  assert.equal(played(replay({ ...how, seed: 6 }, run.log)), null, 'another seed');
  assert.equal(played(replay(how, 'nope')), null);
  assert.equal(played(replay(how, [null])), null);
  assert.equal(played(replay({ ...how, army: { hoser: 1 } }, run.log)), null);
});

test('a lost round costs a heart and comes again, and going home keeps what was won', () => {
  const run = createRun({ job: 'cay', seed: 2, army: ALL, rules: RULES });
  run.cards[0] = 'medic'; act(run, 'buy', 0); act(run, 'fight');
  while (run.fight.over === null) { for (const u of run.fight.units) if (u.side === 0) u.hp = Math.min(u.hp, 1); stepFight(run.fight); }
  const foes = JSON.stringify(foesIn(run));
  settle(run);
  assert.deepEqual([run.last.won, run.hearts, run.round, run.phase], [false, 1, 1, 'place']);
  assert.equal(JSON.stringify(foesIn(run)), foes);
  act(run, 'leave');
  assert.deepEqual([run.phase, run.won, roundsWon(run), payFor(run, true).gold], ['over', false, 0, 0]);
});

test('long: jobs get harder: whoever has just begun wins the first one mostly and the last one hardly ever, and it gets better with a grown army', () => {
  const start = Object.fromEntries(FIRST.map((id) => [id, 1]));
  const grown = Object.fromEntries(Object.keys(UNITS).map((id) => [id, 5]));
  const wins = (job, army) => Array.from({ length: 16 }, (_, s) => playJob(job, (s + 1) * 7919, army).run.won).filter(Boolean).length;
  assert.ok(wins('cay', start) >= 11);
  assert.ok(wins('voidfall', start) <= 4);
  assert.ok(wins('voidfall', grown) >= 4);
  assert.ok(wins('kettle', grown) > wins('kettle', start));
});

test('the army at home: who rests, what opens, and nothing made up', () => {
  const army = newArmy();
  assert.equal(toggleRest(army, 'hoser'), false, 'too few would come along');
  army.kinds.crab = 1;
  assert.ok(toggleRest(army, 'hoser'));
  assert.equal(goesOut(army).hoser, undefined);
  assert.ok(isOpen(army, 'cay') && !isOpen(army, 'mango') && !isOpen(army, 'nope'));
  army.won.cay = 1;
  assert.ok(isOpen(army, 'mango'));
  assert.deepEqual(cleanArmy({ kinds: { crab: 99, nobody: 3, toString: 2 }, won: { cay: 2, x: 1 }, rests: ['hoser', 'x'] }), { kinds: { ...newArmy().kinds, crab: 5 }, rests: ['hoser'], won: { cay: 2 } });
});

test('the texts say the same numbers as the rules', () => {
  const NUMBERS = { 'every 6 seconds': 6, 'every 4 seconds': 4 };
  for (const [id, u] of Object.entries(UNITS)) {
    for (const [words, n] of Object.entries(NUMBERS)) if (u.about.includes(words)) assert.equal(u.does[0].wait, n, id);
    const long = /for (\d) seconds/.exec(u.about)?.[1];
    if (long) assert.equal(u.does[0].long, Number(long), id);
  }
  assert.ok(Object.keys(HELPERS).every((id) => BEINGS[id].name));
});

const SQUAD = ['hydrant', 'hoser', 'medic', 'boiler', 'turtle', 'icicle', 'gust', 'cocoa'].map((k, i) => one(k, 5 - (i % 3), i % 7, { star: 3, level: 5 }));
/** Runs until a boss has warned of a sweep, and gives everybody plenty of health. */
function warned(boss, job, seed = 3) {
  const w = createFight({ mine: SQUAD, foes: [{ kind: boss, x: 12, y: 3, power: 3 }], spots: JOBS.find((j) => j.id === job).spots, seed });
  let danger = null;
  while (!danger) { assert.equal(w.over, null); for (const u of w.units) u.hp = u.most; stepFight(w); danger = w.zones.find((z) => z.sweep); }
  return { w, danger };
}

test('every boss sweeps over the whole field, and there is a way to be safe from it', () => {
  const jobs = JOBS.flatMap((j) => (j.bosses ?? []).map((boss) => [boss, j.id]));
  assert.deepEqual([...new Set(jobs.map(([b]) => b))].sort(), Object.keys(BOSSES).sort());
  for (const [boss, job] of jobs) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { w, danger } = warned(boss, job, seed);
    assert.ok(SWEEPS[danger.sweep] && danger.safe.length, boss);
    const cells = Array.from({ length: FIELD.wide * FIELD.tall }, (_, i) => ({ x: i % FIELD.wide, y: Math.floor(i / FIELD.wide) }));
    const free = cells.filter((c) => danger.safe.some((a) => isSafe(a, c)));
    assert.ok(free.length >= 4 && free.length < cells.length * 0.75, `${boss} ${job} ${free.length}`);
    const mine = w.units.filter((u) => u.side === 0 && !u.helper);
    const to = free.sort((a, b) => mine.reduce((s, u) => s + Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y), 0))[0];
    assert.ok(order(w, to.x, to.y));
    while (danger.delay > 1) { for (const u of mine) if (!u.gone) u.hp = u.most; stepFight(w); }
    const out = mine.filter((u) => !u.gone && !u.inside && u.held < 0 && !danger.safe.some((a) => isSafe(a, u)));
    assert.ok(out.length <= 3, `${boss} in ${job}: ${out.map((u) => u.kind)} did not make it`);
  }
});

test('whoever stays where they are is hit hard, and an umbrella helps', () => {
  const loss = (dome) => {
    const { w, danger } = warned('eclipse', 'crown');
    w.mods[0] = { ...w.mods[0], dome };
    while (danger.delay > 1) stepFight(w);
    const u = w.units.find((o) => o.side === 0 && !o.gone);
    Object.assign(u, { x: 2, y: [0, 1, 2, 3, 4, 5, 6].find((y) => !danger.safe.some((a) => isSafe(a, { x: 2, y }))), hp: u.most, shield: 0, safe: 0, plated: 0, held: -1, inside: false });
    stepFight(w);
    return 1 - u.hp / u.most;
  };
  assert.ok(loss(0) > 0.45);
  assert.ok(loss(0.5) < loss(0) * 0.65);
  assert.ok(WARN >= 2.5, 'time enough to see it and to tap');
});

test('orders are only for bosses, need a rest, and are a part of what the server plays again', () => {
  const small = createFight({ mine: [one('hoser', 5, 3)], foes: [{ kind: 'mote', x: 10, y: 3, power: 1 }] });
  assert.equal(canOrder(small), false);
  assert.equal(order(small, 1, 1), false);
  const { w } = warned('maw', 'stormwell');
  assert.equal(order(w, 99, 1), false);
  assert.equal(order(w, NaN, 1), false);
  assert.ok(order(w, 0, 3));
  assert.equal(order(w, 0, 4), false, 'too soon');
  for (let i = 0; i < 4 * TPS && w.over === null; i += 1) stepFight(w);
  assert.ok(w.over !== null || order(w, 0, 4));
  const { run } = playJob('stormwell', 21, ALL);
  assert.ok(run.log.some(([what]) => what === 'go'));
  const how = { job: 'stormwell', seed: 21, army: ALL, rules: RULES };
  assert.equal(played(replay(how, run.log)).points, run.points);
  const late = run.log.map((m) => (m[0] === 'go' ? ['go', 5000, m[2], m[3]] : m));
  assert.equal(played(replay(how, late)), null, 'an order when nobody fought');
});

test('a boss leaves two things behind, and one of them is grand', () => {
  const seen = [];
  playJob('stormwell', 21, ALL, (w, run) => { if (!seen.includes(run)) seen.push(run); });
  const [run] = seen;
  assert.ok(run.won && run.boons.length === 10, String(run.boons));
  assert.equal(run.boons.filter((id) => BOONS[id].grand).length, 1);
});

test('a job goes on where it was, also when the app was closed in the middle of a fight', () => {
  const how = { job: 'stormwell', seed: 21, army: ALL, rules: RULES };
  const { run } = playJob(how.job, how.seed, how.army);
  for (const [i, [what]] of run.log.entries()) if (what === 'fight') {
    const part = played(again(how, run.log.slice(0, i + 1)));
    assert.notEqual(part.phase, 'fight');
    assert.deepEqual(part.log, run.log.slice(0, i + 1));
  }
  assert.equal(played(again(how, run.log)).points, run.points);
});

test('an app that does not know the newest things never meets them', () => {
  const army = { ...newArmy(), kinds: Object.fromEntries(Object.keys(UNITS).map((id) => [id, 1])) };
  const fresh = [...Object.keys(UNITS), ...Object.keys(BOONS)].filter((id) => (UNITS[id] ?? BOONS[id]).since === RULES);
  assert.equal(fresh.length, 11);
  assert.ok(!Object.keys(goesOut(army, 2)).some((id) => fresh.includes(id)));
  assert.equal(Object.keys(goesOut(army)).length, 29);
  army.rests = Object.keys(UNITS).slice(4, 24); // only four of those left that an older app knows
  assert.ok(Object.keys(goesOut(army, 2)).length >= LEAST);
  for (let seed = 1; seed < 12; seed += 1) playJob('stormwell', seed, goesOut(army, 2), (w, run) => { for (const id of [...run.boons, ...(run.finds ?? []), ...run.units.map((u) => u.kind)]) assert.ok(!fresh.includes(id), id); }, true, 2);
});

test('an echo and a clock spring bring a special twice', () => {
  const times = (twist, twice) => {
    const w = createFight({ mine: [one('turtle', 5, 3, { star: 3 })], foes: [{ kind: 'hulk', x: 8, y: 3, power: 9 }], twist, mods: { ...modsOf([], [], BOONS), twice } });
    const at = [];
    while (w.tick < 20 * TPS && w.over === null) { w.units[0].hp = w.units[0].most; stepFight(w); for (const n of w.news.splice(0)) if (n.k === 'special' && n.id === 0) at.push(w.tick / TPS); }
    return at;
  };
  const [plain, echo, spring] = [times('calm', 0), times('echo', 0), times('calm', 1)];
  assert.ok(plain[1] - plain[0] > 8);
  assert.ok(echo[1] - echo[0] < 5 && echo[2] - echo[1] > 8);
  assert.ok(spring[1] - spring[0] < 5 && spring[2] - spring[1] > 8);
});

test('time stands still on one side after the other', () => {
  const w = createFight({ mine: [one('obelisk', 2, 3)].map((m) => ({ ...m, kind: 'hydrant' })), foes: [{ kind: 'obelisk', x: 13, y: 3, power: 5 }], twist: 'tock' });
  const stunned = [];
  while (w.tick < 11 * TPS && w.over === null) { for (const u of w.units) u.hp = u.most; w.units[0].x = 2; stepFight(w); if (w.tick % (5 * TPS) === 1 && w.tick > 1) stunned.push(w.units.map((u) => u.stun > 0)); w.news.length = 0; }
  assert.deepEqual(stunned, [[false, true], [true, false]]);
});
