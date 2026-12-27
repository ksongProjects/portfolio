import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { startServer } from '../server.js';

let server;
before(async () => { server = await startServer({ port: 0 }); });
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

const isLobby = (m) => m.t === 'arcadeLobby';

test('bad messages do not hurt the server', async () => {
  const a = await client({ t: 'arcade' });
  await a.until(isLobby);
  for (const text of ['nope', 'null', '[]', '{"t":"act","n":"x"}', '{"t":"mode","mode":"zzz"}', '{"t":"arcadeQueue","mode":"toString"}']) a.ws.send(text);
  a.ws.send('{"t":"open","on":true}');
  assert.equal((await a.until((m) => isLobby(m) && m.open)).mode, 'solo');
  a.ws.close();
});

const isPlay = (m) => isLobby(m) && m.phase === 'play';

test('the demo is one map with easy bots and the first weapon, for one person', async () => {
  const a = await client({ t: 'arcade', demo: true, key: 'a-key-that-owns-everything' });
  const { code } = await a.until((m) => m.t === 'arcadeRoom');
  const { map, mode, open, players } = await a.until(isPlay);
  assert.deepEqual({ map, mode, open }, { map: 'town', mode: 'solo', open: false });
  assert.deepEqual(players.map((p) => p?.level), ['', 'easy', 'easy', 'easy', undefined, undefined]);
  assert.equal(players[0].gun, 'pistol');
  assert.equal(server.rooms.get(code).seats[0].profile, null);
  const b = await client({ t: 'arcadeJoin', code });
  assert.match((await b.until((m) => m.t === 'error')).message, /full/);
  for (const m of [{ t: 'chat', text: 'hi' }, { t: 'open', on: true }, { t: 'name', name: 'Zed' }]) a.ws.send(JSON.stringify(m));
  await a.until((m) => m.t === 'arcadeState');
  const room = server.rooms.get(code);
  room.world.over = room.world.tick - 1000;
  await a.until((m) => isLobby(m) && m.result);
  for (const m of [{ t: 'map', map: 'ice' }, { t: 'mode', mode: 'teams' }, { t: 'start' }]) a.ws.send(JSON.stringify(m));
  const next = await a.until(isPlay);
  assert.deepEqual([next.map, next.mode, next.open, next.players[0].name], ['town', 'solo', false, 'Player 1']);
  [a, b].forEach((x) => x.ws.close());
});

test('only the health check is served', async () => {
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.port}${path}`)).status;
  assert.equal(await get('/health'), 200);
  assert.equal(await get('/server.js'), 404);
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
  const x = await client({ t: 'arcade' });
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
