import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { readInput, startServer } from '../server.js';

let server;
before(async () => { server = await startServer({ port: 0, graceMs: 300 }); });
after(() => server.close());

async function client(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const seen = [];
  const waiting = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw);
    seen.push(msg);
    waiting.splice(0).forEach((check) => check());
  });
  await new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail); });
  ws.send(JSON.stringify(first));
  return {
    ws,
    /** Waits for a message that arrives from now on, or is still unread. */
    until: (match) => new Promise((ok, fail) => {
      const timer = setTimeout(() => fail(new Error('No matching message')), 5000);
      const check = () => {
        while (seen.length) {
          const msg = seen.shift();
          if (match(msg)) { clearTimeout(timer); ok(msg); return; }
        }
        waiting.push(check);
      };
      check();
    }),
  };
}

const isRoom = (m) => m.t === 'room';
const isState = (m) => m.t === 'state';

test('two players join by code, a third is refused', async () => {
  const a = await client({ t: 'create', mode: 'all' });
  const { code } = await a.until(isRoom);
  const b = await client({ t: 'join', code });
  assert.equal((await b.until(isRoom)).seat, 1);
  assert.equal((await a.until(isState)).phase, 'intro');
  await b.until(isState);
  const c = await client({ t: 'join', code });
  assert.match((await c.until((m) => m.t === 'error')).message, /two players/);
  [a, b, c].forEach((x) => x.ws.close());
});

test('a player who returns in time keeps the seat; one who does not loses', async () => {
  const a = await client({ t: 'create', mode: 'sumo' });
  const { code } = await a.until(isRoom);
  const b = await client({ t: 'join', code });
  const { token } = await b.until(isRoom);
  await a.until(isState);
  b.ws.close();
  await a.until((m) => m.away === 1);
  const back = await client({ t: 'join', code, token });
  assert.equal((await back.until(isRoom)).seat, 1);
  await a.until((m) => m.away === -1);
  back.ws.close();
  const end = await a.until((m) => m.phase === 'matchEnd');
  assert.equal(end.winner, 0);
  assert.equal(end.forfeited, true);
  a.ws.close();
});

test('bad messages do not hurt the server', async () => {
  const a = await client({ t: 'create', mode: 'recoil', bot: true });
  await a.until(isState);
  for (const text of ['nope', 'null', '[]', '{"t":"input","aim":"x"}', '{"t":"create","mode":"zzz"}']) a.ws.send(text);
  await a.until(isState);
  a.ws.close();
  assert.equal(readInput({ aim: NaN, mx: 0, my: 0 }), null);
  assert.equal(readInput({ aim: 0, held: true, mx: 99, my: 0 }).mx, 1);
});

test('only the health check is served', async () => {
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.port}${path}`)).status;
  assert.equal(await get('/health'), 200);
  assert.equal(await get('/server.js'), 404);
});

test('gladiator: each player sees only their own cards', async () => {
  const a = await client({ t: 'create', mode: 'gladiator' });
  const { code } = await a.until(isRoom);
  const b = await client({ t: 'join', code });
  await b.until(isState);
  const fight = server.rooms.get(code).match;
  fight.startPick();
  const seen = await a.until((m) => m.phase === 'pick');
  assert.deepEqual(seen.cards, fight.offers[0]);
  assert.equal(seen.offers, undefined);
  a.ws.send('{"t":"pick","index":1}');
  assert.equal((await a.until((m) => m.choice)).choice, fight.offers[0][1].id);
  assert.equal((await b.until((m) => m.picked?.[0])).choice, null);
  b.ws.send('{"t":"pick","index":0}');
  assert.equal((await b.until((m) => m.phase === 'reveal')).reveal.length, 2);
  [a, b].forEach((x) => x.ws.close());
});

const refusal = (port, options) => new Promise((ok) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, options);
  ws.on('unexpected-response', (_, res) => { ok(res.statusCode); ws.terminate(); });
  ws.on('error', () => {});
  ws.on('open', () => { ok('open'); ws.close(); });
});

test('only the allowed site may connect', async () => {
  const strict = await startServer({ port: 0, allowedOrigins: ['https://site.test'] });
  assert.equal(await refusal(strict.port, { origin: 'https://other.test' }), 403);
  assert.equal(await refusal(strict.port, {}), 403);
  assert.equal(await refusal(strict.port, { origin: 'https://site.test' }), 'open');
  await strict.close();
});

test('one address cannot take every connection', async () => {
  const own = await startServer({ port: 0 });
  const headers = { 'x-real-ip': '203.0.113.7' };
  const open = await Promise.all(Array.from({ length: 12 }, () => new Promise((ok) => {
    const ws = new WebSocket(`ws://127.0.0.1:${own.port}/ws`, { headers });
    ws.on('open', () => ok(ws));
  })));
  assert.equal(await refusal(own.port, { headers }), 429);
  assert.equal(await refusal(own.port, { headers: { 'x-real-ip': '203.0.113.8' } }), 'open');
  open[0].close();
  await new Promise((ok) => { open[0].on('close', ok); });
  await new Promise((ok) => { setTimeout(ok, 50); });
  assert.equal(await refusal(own.port, { headers }), 'open');
  await own.close();
});

test('a flood of messages ends the connection', async () => {
  const x = await client({ t: 'create', mode: 'sumo' });
  const closed = new Promise((ok) => { x.ws.on('close', ok); });
  for (let i = 0; i < 700; i += 1) x.ws.send('{}');
  await closed;
});

test('a player whose network vanished is dropped', async () => {
  const own = await startServer({ port: 0, pingMs: 60 });
  const ws = new WebSocket(`ws://127.0.0.1:${own.port}/ws`, { autoPong: false });
  await new Promise((ok) => { ws.on('close', ok); });
  await own.close();
});
