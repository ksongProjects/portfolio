import { randomBytes, randomInt } from 'node:crypto';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createMiniBot } from '../public/games/shared/bot.js';
import { createGladiatorBot } from '../public/games/shared/gladiator-bot.js';
import { Fight } from '../public/games/shared/gladiator.js';
import { ArcadeRoom } from './arcade-room.js';
import { KartRoom } from './kart-room.js';
import { MODES, Match } from '../public/games/shared/match.js';
import { DT } from '../public/games/shared/sim.js';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes
const MAX_ROOMS = 100;
const MAX_CONNECTIONS = 300;
const MAX_CONNECTIONS_PER_IP = 12;
const MAX_MESSAGES_PER_SECOND = 300; // a fast mouse sends about 60, plus one per key change
const MAX_WAITING_BYTES = 64 * 1024; // a slow connection skips snapshots instead of piling them up
// Rooms for up to eight. `kart` opens one and `kartJoin` enters it.
const PARTIES = { kart: { Room: KartRoom, word: 'race' }, arcade: { Room: ArcadeRoom, word: 'game' } };
const isParty = (room) => Object.values(PARTIES).some(({ Room }) => room instanceof Room);
const newMatch = (mode) => (mode === 'gladiator' ? new Fight() : new Match(mode));

export function startServer({ port = 4600, host = '127.0.0.1', graceMs = 10_000, allowedOrigins = [], pingMs = 10_000 } = {}) {
  const rooms = new Map();

  const perIp = new Map();

  const server = http.createServer((req, res) => {
    if (req.url === '/health') res.writeHead(200).end('ok');
    else res.writeHead(404).end('Not found');
  });

  // The host's proxy sets x-real-ip. Without a proxy the socket address is the player.
  const ipOf = (req) => req.headers['x-real-ip'] ?? req.socket.remoteAddress;

  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 1024,
    verifyClient: ({ req }, done) => {
      if (allowedOrigins.length && !allowedOrigins.includes(req.headers.origin)) done(false, 403);
      else if (wss.clients.size >= MAX_CONNECTIONS) done(false, 503);
      else if ((perIp.get(ipOf(req)) ?? 0) >= MAX_CONNECTIONS_PER_IP) done(false, 429);
      else done(true);
    },
  });
  wss.on('error', () => {}); // the http server reports the same error
  wss.on('connection', (ws, req) => {
    const ip = ipOf(req);
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    ws.alive = true;
    ws.messages = 0;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => ws.terminate());
    ws.on('message', (raw) => {
      ws.messages += 1;
      if (ws.messages > MAX_MESSAGES_PER_SECOND) { ws.terminate(); return; }
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg && typeof msg === 'object') onMessage(ws, msg);
    });
    ws.on('close', () => {
      const left = perIp.get(ip) - 1;
      if (left > 0) perIp.set(ip, left);
      else perIp.delete(ip);
      onClose(ws);
    });
  });

  const resetCounts = setInterval(() => { for (const ws of wss.clients) ws.messages = 0; }, 1000);
  // A player whose network vanished never says goodbye, so ask now and then.
  const pings = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, pingMs);

  function onMessage(ws, msg) {
    if (ws.party) { ws.party.onMessage(ws, msg); return; }
    const name = String(msg.t).replace(/Join$/, '');
    if (Object.hasOwn(PARTIES, name) && !ws.room) {
      const { Room, word } = PARTIES[name];
      if (msg.t !== name) {
        const room = rooms.get(String(msg.code).toUpperCase());
        if (!(room instanceof Room)) send(ws, { t: 'error', message: `This ${word} does not exist any more.` });
        else if (!room.join(ws, msg)) send(ws, { t: 'error', message: `This ${word} is full.` });
        return;
      }
      if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', message: 'The server is full. Try again in a minute.' }); return; }
      const room = new Room({ code: newCode(), solo: msg.solo === true, send });
      rooms.set(room.code, room);
      room.join(ws, msg);
    } else if (msg.t === 'create' && !ws.room) {
      if (msg.mode !== 'gladiator' && !MODES.includes(msg.mode)) return;
      if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', message: 'The server is full. Try again in a minute.' }); return; }
      const room = {
        code: newCode(), mode: msg.mode, seats: [newSeat(), newSeat()], match: null,
        again: [false, false], hold: 0, ticks: 0,
      };
      rooms.set(room.code, room);
      if (msg.bot === true) {
        room.seats[1].bot = room.mode === 'gladiator' ? createGladiatorBot() : createMiniBot();
        room.match = newMatch(room.mode);
      }
      sit(ws, room, 0);
    } else if (msg.t === 'join' && !ws.room) {
      const room = rooms.get(String(msg.code).toUpperCase());
      if (!room || isParty(room)) { send(ws, { t: 'error', message: 'This match does not exist any more.' }); return; }
      let seat = room.seats.findIndex((s) => s.token === msg.token);
      if (seat < 0) seat = room.seats.findIndex((s) => !s.bot && !s.taken);
      if (seat < 0) { send(ws, { t: 'error', message: 'This match already has two players.' }); return; }
      sit(ws, room, seat);
      if (!room.match && room.seats.every((s) => s.taken)) room.match = newMatch(room.mode);
    } else if (msg.t === 'input' && ws.room?.match) {
      const input = readInput(msg);
      if (input) ws.room.match.setInput(ws.seat, input);
    } else if (msg.t === 'pick' && Number.isInteger(msg.index)) {
      ws.room?.match?.pick?.(ws.seat, msg.index);
    } else if (msg.t === 'reroll') {
      ws.room?.match?.reroll?.(ws.seat);
    } else if (msg.t === 'again' && ws.room?.match?.phase === 'matchEnd') {
      const { room } = ws;
      room.again[ws.seat] = true;
      if (room.seats.every((s, i) => s.bot || (s.ws && room.again[i]))) {
        room.match = newMatch(room.mode);
        room.again = [false, false];
      }
    }
  }

  function sit(ws, room, index) {
    const seat = room.seats[index];
    const old = seat.ws;
    const returning = seat.taken;
    Object.assign(seat, { ws, taken: true, leftAt: null });
    ws.room = room;
    ws.seat = index;
    if (old && old !== ws) old.close(4000, 'Opened in another window');
    if (returning && room.match) room.hold = Math.round(1.5 / DT); // time to get ready again
    send(ws, { t: 'room', code: room.code, seat: index, token: seat.token, mode: room.mode, bot: !!room.seats[1].bot });
  }

  function onClose(ws) {
    if (ws.party) { ws.party.leave(ws); return; }
    const seat = ws.room?.seats[ws.seat];
    if (!seat || seat.ws !== ws) return;
    seat.ws = null;
    seat.leftAt = Date.now();
    ws.room.again[ws.seat] = false;
    ws.room.match?.setInput(ws.seat, { aim: 0, held: false, mx: 0, my: 0 });
  }

  function tickRoom(room, now) {
    if (isParty(room)) {
      if (!room.tick(now)) rooms.delete(room.code);
      return;
    }
    const { match, seats } = room;
    const gone = seats.map((s) => s.leftAt !== null && now - s.leftAt >= graceMs);
    if (seats.every((s, i) => s.bot || !s.taken || gone[i])) { rooms.delete(room.code); return; }
    if (!match) return;
    seats.forEach((_, i) => { if (gone[i]) match.forfeit(i); });

    const away = seats.findIndex((s) => s.leftAt !== null);
    if (away < 0 || match.phase === 'matchEnd') {
      if (room.hold > 0) room.hold -= 1;
      else {
        seats.forEach((s, i) => {
          s.bot?.(match, i);
        });
        match.tick();
      }
    }

    room.ticks += 1;
    if (room.ticks % 2) return; // 30 snapshots a second
    const state = {
      t: 'state', ...match.snapshot(), hold: room.hold > 0, again: room.again, away,
      awayLeft: away < 0 ? 0 : Math.max(0, Math.ceil((graceMs - (now - seats[away].leftAt)) / 1000)),
    };
    seats.forEach((s, i) => { if (s.ws) send(s.ws, { ...state, ...match.privateFor?.(i) }, true); });
  }

  let last = performance.now();
  let behind = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    behind = Math.min(behind + (now - last) / 1000, 0.25);
    last = now;
    while (behind >= DT) {
      behind -= DT;
      for (const room of rooms.values()) tickRoom(room, Date.now());
    }
  }, 5);

  function newCode() {
    let code;
    do code = Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    while (rooms.has(code));
    return code;
  }

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({
      port: server.address().port,
      rooms,
      close: () => new Promise((done) => {
        for (const timer of [loop, resetCounts, pings]) clearInterval(timer);
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        server.close(done);
      }),
    }));
  });
}

const newSeat = () => ({ token: randomBytes(16).toString('hex'), ws: null, taken: false, leftAt: null, bot: null });

/** Snapshots can be skipped for a slow connection, because a newer one follows. */
function send(ws, msg, canSkip = false) {
  if (canSkip && ws.bufferedAmount >= MAX_WAITING_BYTES) return;
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

/** Never trust the browser: keep only sane numbers. */
export function readInput({ aim, held, mx, my, guard, roll, power }) {
  if (![aim, mx, my].every(Number.isFinite)) return null;
  const clamp = (n) => Math.max(-1, Math.min(1, n));
  return { aim: aim % (2 * Math.PI), held: held === true, mx: clamp(mx), my: clamp(my), guard: guard === true, roll: roll === true, power: power === true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await startServer({
    port: Number(process.env.PORT ?? 4600),
    host: process.env.HOST ?? '127.0.0.1',
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
  });
  console.log(`Mini games server is running on port ${port}`);
}
