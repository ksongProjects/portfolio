import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createAccounts } from '../accounts.js';
import { createProfiles } from '../arcade-profiles.js';
import { startServer } from '../server.js';
import { createStats } from '../stats.js';
import { FIRST, RULES, UNITS, growPrice, joinPrice } from '../rules/arcade-army.js';
import { act, createRun } from '../rules/arcade-army-run.js';
import { playJob } from './recruit.js';

const url = process.env.TEST_DATABASE_URL;
const KEY = 'a-key-for-the-army-x';

async function open(t, more = {}) {
  const accounts = createAccounts();
  const profiles = createProfiles(undefined, accounts);
  const stats = createStats();
  const server = await startServer({ port: 0, allowedOrigins: ['https://game.test'], accounts, profiles, stats, ...more });
  t.after(() => server.close());
  let next = 0;
  const ask = async (body, key = KEY) => { next = Math.max(next + 110, Date.now()); await new Promise((done) => { setTimeout(done, next - Date.now()); }); /* no more than some questions in a second */ const res = await fetch(`http://127.0.0.1:${server.port}/arcade/army`, { method: 'POST', body: JSON.stringify({ key, name: 'Mo', ...body }) }); return { status: res.status, ...await res.json() }; };
  const hero = async (key = KEY, gold = 5000) => { const p = await profiles.get(key); Object.assign(p, { gold, story: { d10: 1 } }); return p; };
  return { ask, hero, accounts, profiles, stats };
}
/** Plays until a job is won, as an app would: with the seed of the server. An app up to 1.5.1 has no `rules`, and knows only the first numbers. */
async function win(ask, key, rules = RULES) {
  for (let n = 0; ; n += 1) {
    assert.ok(n < 20);
    const { begins } = await ask({ start: 'cay', ...(rules && { rules }) }, key);
    assert.equal(begins.rules, rules || 1);
    const { run } = playJob('cay', begins.seed, begins.army, undefined, true, begins.rules);
    if (run.won) return { run, begins, answer: await ask({ end: { id: begins.id, log: run.log } }, key) };
  }
}

test('long: the army opens after the story, and grows with gold', async (t) => {
  const { ask, hero } = await open(t);
  assert.deepEqual([(await ask({})).open, (await ask({ start: 'cay' })).no, (await ask({ grow: 'crab' })).no], [false, 'story', 'story']);
  await hero(KEY, joinPrice('crab') + growPrice('hoser', 1));
  const page = await ask({});
  assert.deepEqual([page.open, Object.keys(page.army.kinds), page.run], [true, FIRST, null]);
  assert.equal((await ask({ grow: 'crab' })).army.kinds.crab, 1);
  const grown = await ask({ grow: 'hoser' });
  assert.deepEqual([grown.army.kinds.hoser, grown.gold, grown.no], [2, 0, '']);
  assert.deepEqual([(await ask({ grow: 'hoser' })).no, (await ask({ grow: 'toString' })).no], ['gold', 'unknown']);
  assert.deepEqual([(await ask({ rest: 'hoser' })).army.rests, (await ask({ rest: 'medic' })).no], [['hoser'], 'few'], 'eight come along at least');
});

for (const [who, rules] of [['a new', RULES], ['an old', 0]]) test(`a job of ${who} app is played again by the server, pays once, and is on the lists`, async (t) => {
  const { ask, hero, stats } = await open(t);
  const profile = await hero();
  assert.equal((await ask({ start: 'crown' })).no, 'locked');
  const { run, begins, answer } = await win(ask, undefined, rules);
  const { result } = answer;
  assert.deepEqual([result.won, result.points, result.ticks, result.rounds, result.first, result.gift, answer.run], [true, run.points, run.ticks, 5, true, 'cocoa', null]);
  assert.deepEqual([answer.gold, answer.army.kinds.cocoa, answer.army.won], [5000 + result.pay.gold, 1, { cay: 1 }]);
  assert.equal((await ask({ end: { id: begins.id, log: run.log } })).no, 'unknown', 'it does not count twice');
  assert.equal(profile.battles.games.army[1], 1);
  assert.deepEqual((({ what, won, rounds, points, gold }) => [what, won, rounds, points, gold])(profile.battles.last[0]), ['army/cay', true, 5, run.points, result.pay.gold]);
  assert.ok(profile.battles.last[0].units.length > 0 && profile.battles.last[0].units.every((u) => UNITS[u.kind] && u.star && u.level));
  const lists = await ask({ lists: 'cay' });
  assert.deepEqual([lists.points.map((r) => [r.place, r.name, r.points, r.mine]), lists.time.map((r) => r.points), lists.best.points], [[[1, 'Mo', run.points, true]], [run.ticks], run.points]);
  assert.ok(!stats.waiting.length, 'nobody has agreed to play data');
  assert.equal((await ask({ start: 'mango' })).no, '', 'the next isle is open');
  assert.equal(profile.army.run.job, 'mango');
});

test('long: what somebody made up counts for nothing', async (t) => {
  const { ask, hero } = await open(t);
  await hero();
  const { begins } = await ask({ start: 'cay' });
  for (const log of [[['fight']], [['buy', 99]], 'win', [['settle']], [['__proto__']], undefined]) assert.equal((await ask({ end: { id: begins.id, log } })).no, 'wrong');
  assert.equal((await ask({ end: { id: 'x', log: [] } })).no, 'unknown');
  assert.equal((await ask({ end: null })).no, 'unknown');
  const other = createRun({ job: 'cay', seed: begins.seed, army: { ...begins.army, crab: 5 } }); // somebody who is not there
  act(other, 'leave');
  const { result, no } = await ask({ end: { id: begins.id, log: other.log } });
  assert.deepEqual([no, result.points, result.pay], ['', 0, { gold: 0, xp: 0 }]);
  assert.deepEqual((await ask({ lists: 'cay' })).points, [], 'a job without a round won is on no list');
  assert.equal((await ask({ end: { id: begins.id, log: Array(9000).fill(['cards']) } })).status, 413);
});

for (const [where, at] of [['memory', undefined], ...(url ? [['database', url]] : [])]) {
  test(`${where}: lists, a second phone, and somebody who wants to be forgotten`, async () => {
    const accounts = createAccounts(at);
    const profiles = createProfiles(at, accounts);
    const [a, b, c] = ['a', 'b', 'c'].map((n) => `${n}-${randomUUID()}`);
    const job = `job-${randomUUID().slice(0, 8)}`;
    await accounts.saveArmyRun(a, job, { name: 'Ann', points: 700, rounds: 5, ticks: 900 });
    await accounts.saveArmyRun(a, job, { name: 'Ann', points: 500, rounds: 5, ticks: 600 });
    await accounts.saveArmyRun(b, job, { name: 'Bo', points: 900, rounds: 3, ticks: null });
    await accounts.saveArmyRun(c, job, { name: 'Cy', points: 700, rounds: 5, ticks: 800 });
    const names = async (player, by, signed = false) => (await accounts.armyBoard(player, job, by, signed)).map((r) => [r.place, r.name, r.points, r.mine, !!r.guest]);
    assert.deepEqual(await names(c, 'points'), [[1, 'Bo', 900, false, false], [2, 'Ann', 700, false, false], [3, 'Cy', 700, true, false]]);
    assert.deepEqual(await names(b, 'ticks'), [[1, 'Ann', 600, false, false], [2, 'Cy', 800, false, false]], 'only who has won has a time');
    assert.deepEqual(await accounts.armyBest(b, job), { points: 900, rounds: 3, ticks: null });
    assert.equal(await accounts.armyBest('nobody', job), null);
    await accounts.bind(`acc-${a}`, 'google', a);
    assert.deepEqual(await names(c, 'points', true), [[1, 'Ann', 700, false, false], [2, 'Cy', 700, true, true]], 'without an account they only see where they would be');
    await accounts.moveRuns(b, a);
    assert.deepEqual([await accounts.armyBest(a, job), await accounts.armyBest(b, job)], [{ points: 900, rounds: 5, ticks: 600 }, null]);
    await accounts.rename(a, 'Anna');
    assert.equal((await names(a, 'points'))[0][1], 'Anna');

    const [guest, owner] = await Promise.all([profiles.load(b), profiles.load(a)]);
    Object.assign(guest.army, { kinds: { ...guest.army.kinds, crab: 2, hoser: 1 }, won: { cay: 2 } });
    Object.assign(owner.army.kinds, { hoser: 4 });
    owner.army.won = { cay: 1, mango: 1 };
    await profiles.merge(b, a);
    assert.deepEqual([owner.army.kinds.crab, owner.army.kinds.hoser, owner.army.won], [2, 4, { cay: 2, mango: 1 }]);
    if (at) { await profiles.store.retry(); const fresh = createProfiles(at, accounts); assert.deepEqual((await fresh.load(a)).army, owner.army); await fresh.store.close(); }
    for (const p of [a, b, c]) { await accounts.forget(p); await profiles.remove(p); }
    assert.deepEqual(await names(a, 'points'), []);
    await accounts.close(); await profiles.store.close();
  });
}

test('an army only keeps what there is', async () => {
  const profiles = createProfiles();
  profiles.store.rows.set('x', { army: { kinds: { hoser: 99, dragon: 3, crab: 0 }, rests: ['dragon'], won: { cay: 2, atlantis: 1 }, run: { id: 'r', job: 'atlantis', seed: 1, army: {} } } });
  const { army } = await profiles.load('x');
  assert.deepEqual([army.kinds.hoser, army.kinds.dragon, army.kinds.crab, army.rests, army.won, army.run], [5, undefined, undefined, [], { cay: 2 }, null]);
  assert.ok(Object.keys(army.kinds).every((id) => UNITS[id]));
});
