import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { startServer } from '../server.js';
import { createTowers, readRecord } from '../towers.js';

const climb = (more) => ({ id: randomUUID(), name: 'Ferro', floor: 3, ticks: 9000, weapon: 'gladius', version: 7, ...more });
const key = (n) => `player-key-number-${n}`;

/** The same rules hold in memory and, if there is one for tests, in a real database. */
for (const [where, url] of [['in memory', undefined], ['in the database', process.env.TEST_DATABASE_URL]]) {
  test(`the best climb of each player counts, ${where}`, { skip: where === 'in the database' && !url }, async () => {
    const towers = createTowers(url);
    const tower = `t${[...randomUUID()].filter((c) => /[a-f]/.test(c)).join('').slice(0, 15)}`;
    const long = climb({ floor: 1, ticks: 4000 });
    await towers.save('ann', tower, long);
    await towers.save('ann', tower, { ...long, floor: 5, ticks: 20_000 }); // the same climb, further up
    await towers.save('ann', tower, { ...long, floor: 2, ticks: 5000 }); // an old message that came late
    await towers.save('bob', tower, { ...long, floor: 9 }); // not theirs
    await towers.save('bob', tower, climb({ name: 'Bo', floor: 5, ticks: 18_000 }));
    await towers.save('cid', tower, climb({ name: 'Cid', floor: 4, ticks: 100 }));
    await towers.save('cid', `${tower}x`, climb({ floor: 5, ticks: 100 }));
    const top = await towers.top('cid', tower);
    assert.deepEqual(top.map((c) => [c.place, c.name, c.floor, c.ticks, c.mine]), [[1, 'Bo', 5, 18_000, false], [2, 'Ferro', 5, 20_000, false], [3, 'Cid', 4, 100, true]]);
    for (let i = 0; i < 12; i += 1) await towers.save(`p${i}`, tower, climb({ floor: 6, ticks: 7000 + i }));
    assert.deepEqual((await towers.top('cid', tower)).map((c) => c.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15]);
    await towers.close();
  });
}

test('a record that makes no sense is refused', () => {
  const ok = { player: key(1), tower: 'iron', climb: climb() };
  assert.equal(readRecord(ok).climb.floor, 3);
  assert.notEqual(readRecord(ok).player, key(1));
  assert.equal(readRecord({ ...ok, climb: climb({ name: '<b>Max</b>' }) }).climb.name, 'bMaxb');
  assert.equal(readRecord({ ...ok, climb: climb({ name: 7 }) }).climb.name, 'Gladiator');
  assert.equal(readRecord({ player: key(1), tower: 'iron' }).climb, null);
  for (const bad of [{ player: 'short' }, { player: 5 }, { tower: 'Iron Tower' }, { climb: null }]) assert.equal(readRecord({ ...ok, ...bad }), null, JSON.stringify(bad));
  for (const bad of [{ id: 'x' }, { floor: 0 }, { floor: 2.5 }, { floor: 1001, ticks: 1e6 }, { ticks: 3 }, { ticks: '9000' }, { weapon: 'a b' }, { version: 0 }]) assert.equal(readRecord({ ...ok, climb: climb(bad) }), null, JSON.stringify(bad));
});

test('the game saves over HTTP, without the address of a site', async () => {
  const server = await startServer({ port: 0, allowedOrigins: ['https://site.test'] });
  const ask = (body, headers) => fetch(`http://127.0.0.1:${server.port}/gladiator`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const saved = await ask({ player: key(1), tower: 'sand', climb: climb() });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { top: [{ place: 1, name: 'Ferro', floor: 3, ticks: 9000, weapon: 'gladius', mine: true }] });
  assert.equal((await (await ask({ player: key(2), tower: 'sand' })).json()).top[0].mine, false);
  assert.equal((await ask('nonsense')).status, 400);
  assert.equal((await ask('null')).status, 400);
  assert.equal((await ask({ player: key(1), tower: 'sand' }, { origin: 'https://other.test' })).status, 403);
  assert.equal((await fetch(`http://127.0.0.1:${server.port}/arcade/me`, { method: 'POST', body: '{}' })).status, 403);
  await server.close();
});
