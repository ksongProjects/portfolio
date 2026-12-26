import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { VERSION } from '../../public/games/shared/gladiator/data.js';
import { Climb } from '../../public/games/shared/gladiator/climb.js';
import { FRAMES_PER_MESSAGE, packFrames } from '../../public/games/shared/gladiator/log.js';
import { createBoard } from '../leaderboard.js';
import { startServer } from '../server.js';
import { createClimbBot } from './climb-bot.js';

let server;
const board = createBoard();
before(async () => { server = await startServer({ port: 0, board, climbKeepMs: 300 }); });
after(() => server.close());

async function client(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const seen = [];
  let wake = null;
  ws.on('message', (raw) => { seen.push(JSON.parse(raw)); wake?.(); });
  await new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail); });
  const send = (msg) => ws.send(JSON.stringify(msg));
  send(first);
  const until = async (t) => {
    const end = Date.now() + 5000;
    for (;;) {
      while (seen.length) { const msg = seen.shift(); if (msg.t === t) return msg; }
      assert.ok(Date.now() < end, `no ${t}`);
      await new Promise((ok) => { wake = ok; setTimeout(ok, 200); });
    }
  };
  return { ws, send, until };
}

/** Plays with a bot until a number of floors is cleared, and returns the messages. */
function play(seed, floors) {
  const climb = new Climb(seed);
  const bot = createClimbBot(4, 1);
  const messages = [];
  let at = 0;
  let frames = [];
  const flush = () => { if (frames.length) { messages.push({ t: 'climbLog', at, f: packFrames(frames) }); at += frames.length; frames = []; } };
  while (climb.cleared < floors && climb.phase !== 'dead') {
    if (climb.phase === 'fight') {
      const frame = bot.frame(climb.fight);
      climb.step(frame);
      climb.fight.events.length = 0;
      if (frames.push(frame) === FRAMES_PER_MESSAGE) flush();
    } else {
      flush();
      const c = bot.choice(climb);
      messages.push({ t: 'climbLog', at, c, s: climb.sum });
      at += 1;
      climb.choose(...c);
    }
  }
  flush();
  return { climb, messages };
}
/** The tests play faster than real time, so pretend that the climb began long ago. */
const backdate = () => { for (const ws of server.climbs.runs.values()) ws.startedAt -= 3_600_000; };
const hello = (name, player) => ({ t: 'climb', version: VERSION, name, player });

test('floors the server has seen fall go on the leaderboard', async () => {
  const a = await client(hello('Maximus <b>', 'key-a'));
  const { seed } = await a.until('climbRun');
  backdate();
  const { climb, messages } = play(seed, 2);
  messages.forEach(a.send);
  if (climb.cleared) {
    let ok;
    do ok = await a.until('climbOk'); while (ok.cleared < climb.cleared);
  }
  assert.ok(climb.cleared >= 1);
  a.send({ t: 'climbTop', player: 'key-a' });
  const { list } = await a.until('climbTop');
  const mine = list.find((c) => c.mine);
  assert.equal(mine.name, 'Maximus b');
  assert.equal(mine.floor, climb.cleared);
  assert.equal(JSON.stringify(list).includes('key-a'), false);
  a.ws.close();
});

test('a lost connection can carry on where the server stopped', async () => {
  const a = await client(hello('Verus', 'key-b'));
  const { seed, id } = await a.until('climbRun');
  backdate();
  const { messages } = play(seed, 1);
  messages.slice(0, 20).forEach(a.send);
  await new Promise((ok) => { setTimeout(ok, 100); });
  a.ws.close();
  const b = await client({ t: 'climbBack', id });
  const { got } = await b.until('climbRun');
  assert.equal(got, messages[20].at);
  messages.filter((m) => m.at >= got).forEach(b.send);
  assert.equal((await b.until('climbOk')).cleared, 1);
  b.ws.close();
  await new Promise((ok) => { setTimeout(ok, 500); });
  server.climbs.sweep();
  const c = await client({ t: 'climbBack', id });
  assert.equal((await c.until('climbNo')).why, 'gone');
  c.ws.close();
});

test('a climb that is too fast, made up or from another version does not count', async () => {
  const fast = await client(hello('Fast', 'key-c'));
  const { messages } = play((await fast.until('climbRun')).seed, 3);
  messages.forEach(fast.send);
  assert.equal((await fast.until('climbNo')).why, 'rules');
  const liar = await client(hello('Liar', 'key-d'));
  await liar.until('climbRun');
  liar.send({ t: 'climbLog', at: 0, c: ['pick', 0], s: 123 });
  assert.equal((await liar.until('climbNo')).why, 'rules');
  const old = await client({ ...hello('Old', 'key-e'), version: 0 });
  assert.equal((await old.until('climbNo')).why, 'version');
  const names = (await board.top('')).map((c) => c.name);
  assert.ok(!names.includes('Liar') && !names.includes('Old'));
  [fast, liar, old].forEach((x) => x.ws.close());
});

// Set TEST_DATABASE_URL to an empty Postgres with the migration to test the real thing as well.
for (const [name, url] of [['memory', null], ['database', process.env.TEST_DATABASE_URL]]) {
  test(`leaderboard in the ${name}: best climb per player, fastest first on a tie`, { skip: url === undefined }, async () => {
    const own = createBoard(url);
    const add = (n, player, floor, ticks) => own.save({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, player, name: player, floor, ticks, weapon: 'spear', version: 1 });
    add(1, 'ann', 4, 900);
    add(2, 'ann', 7, 5000);
    add(3, 'bob', 7, 4000);
    add(4, 'cid', 2, 100);
    add(4, 'cid', 3, 300);
    for (let i = 0; i < 12; i += 1) add(10 + i, `p${i}`, 20 + i, 100);
    if (url) while (own.waiting.size) await new Promise((ok) => { setTimeout(ok, 50); own.retry(); });
    const list = await own.top('ann');
    assert.equal(list.length, 11);
    assert.deepEqual(list[0], { place: 1, name: 'p11', floor: 31, ticks: 100, weapon: 'spear', mine: false });
    assert.deepEqual(list.at(-1), { place: 14, name: 'ann', floor: 7, ticks: 5000, weapon: 'spear', mine: true });
    assert.equal((await own.top('cid')).at(-1).floor, 3);
    await own.close();
  });
}
