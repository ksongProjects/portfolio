import { randomBytes, randomInt } from 'node:crypto';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createBot } from '../public/games/shared/bot.js';
import { Match } from '../public/games/shared/match.js';
import { DT } from '../public/games/shared/sim.js';
import { MODES, SEATS } from '../public/games/shared/arcade.js';
import { createProfiles, showProfile } from './arcade-profiles.js';
import { ArcadeRoom } from './arcade-room.js';
import { Climbs } from './climbs.js';
import { KartRoom } from './kart-room.js';
import { createBoard } from './leaderboard.js';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes
const MAX_ROOMS = 100;
const MAX_LISTED = 20; // open rooms
const MAX_CONNECTIONS = 300;
const MAX_CONNECTIONS_PER_IP = 12;
const MAX_MESSAGES_PER_SECOND = 300; // a fast mouse sends about 60, plus one per key change
const MAX_ASKS_PER_SECOND = 10; // for the shop, from one address
const MAX_WAITING_BYTES = 64 * 1024; // a slow connection skips snapshots instead of piling them up
// Rooms for up to eight. `kart` opens one and `kartJoin` enters it.
const PARTIES = { kart: { Room: KartRoom, word: 'race' }, arcade: { Room: ArcadeRoom, word: 'game' } };
const isParty = (room) => Object.values(PARTIES).some(({ Room }) => room instanceof Room);

export function startServer({ port = 4600, host = '127.0.0.1', graceMs = 10_000, allowedOrigins = [], pingMs = 10_000, board = createBoard(), profiles = createProfiles(), climbKeepMs, queueMs } = {}) {
  const rooms = new Map();
  const climbs = new Climbs({ board, send, keepMs: climbKeepMs });

  const perIp = new Map();
  const asks = new Map(); // address: questions for the shop in this second

  const server = http.createServer((req, res) => {
    if (req.url === '/health') res.writeHead(200).end('ok');
    else if (req.url === '/arcade') res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }).end(JSON.stringify(arcadeNow()));
    else if (req.url === '/arcade/me') arcadeMe(req, res);
    else res.writeHead(404).end('Not found');
  });

  /** What everyone may know: how busy it is, and the rooms that are open to all. Codes of the others stay secret. */
  function arcadeNow() {
    const busy = [...rooms.values()].filter((r) => r instanceof ArcadeRoom && r.people);
    const waiting = (mode) => busy.reduce((sum, r) => sum + (r.waitsFor(mode) ? r.people : 0), 0);
    return {
      players: busy.reduce((sum, r) => sum + r.people, 0),
      rooms: busy.length,
      waiting: Object.fromEntries(Object.keys(MODES).map((mode) => [mode, waiting(mode)])),
      open: busy.filter((r) => r.open && r.people < SEATS).slice(0, MAX_LISTED)
        .map((r) => ({ code: r.code, host: r.nameOf(r.host), mode: r.mode, map: r.map, people: r.people, playing: r.phase === 'play' })),
    };
  }

  /** The gold and gear of one player, and the shop. POST { key } with `buy` or `equip`. */
  async function arcadeMe(req, res) {
    const { origin } = req.headers;
    const answer = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': origin ?? '*', vary: 'origin', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    };
    const ip = ipOf(req);
    asks.set(ip, (asks.get(ip) ?? 0) + 1);
    if (allowedOrigins.length && !allowedOrigins.includes(origin)) { answer(403, {}); return; }
    if (req.method !== 'POST') { answer(405, {}); return; }
    if (asks.get(ip) > MAX_ASKS_PER_SECOND) { answer(429, {}); return; }
    try {
      let text = '';
      for await (const part of req) {
        text += part;
        if (text.length > 1024) { answer(413, {}); return; }
      }
      let wish = null;
      try { wish = JSON.parse(text); } catch { /* no wish */ }
      const profile = wish && await profiles.get(wish.key);
      if (!profile) { answer(400, {}); return; }
      const no = profiles.change(profile, wish);
      answer(200, { ...showProfile(profile), no });
    } catch (error) {
      console.error('Arcade players:', error.message);
      answer(503, {});
    }
  }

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

  const resetCounts = setInterval(() => { asks.clear(); for (const ws of wss.clients) ws.messages = 0; }, 1000);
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
    if (climbs.onMessage(ws, msg)) return;
    if (msg.t === 'arcadeQueue' && !ws.room) {
      if (!Object.hasOwn(MODES, String(msg.mode))) return;
      const waiting = [...rooms.values()].filter((r) => r instanceof ArcadeRoom && r.waitsFor(msg.mode)).sort((a, b) => b.people - a.people)[0];
      (waiting ?? newParty(ArcadeRoom, ws, { profiles, mode: msg.mode, queue: true, queueMs }))?.join(ws, msg);
      return;
    }
    const name = String(msg.t).replace(/Join$/, '');
    if (Object.hasOwn(PARTIES, name) && !ws.room) {
      const { Room, word } = PARTIES[name];
      if (msg.t !== name) {
        const room = rooms.get(String(msg.code).toUpperCase());
        if (!(room instanceof Room)) send(ws, { t: 'error', message: `This ${word} does not exist any more.` });
        else if (!room.join(ws, msg)) send(ws, { t: 'error', message: room.done ? `This ${word} has ended.` : `This ${word} is full.` });
        return;
      }
      newParty(Room, ws, { profiles, solo: msg.solo === true, open: msg.open === true })?.join(ws, msg);
    } else if (msg.t === 'create' && !ws.room) {
      if (msg.mode !== 'recoil') return;
      if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', message: 'The server is full. Try again in a minute.' }); return; }
      const room = {
        code: newCode(), seats: [newSeat(), newSeat()], match: null,
        again: [false, false], hold: 0, ticks: 0,
      };
      rooms.set(room.code, room);
      if (msg.bot === true) {
        room.seats[1].bot = createBot();
        room.match = new Match();
      }
      sit(ws, room, 0);
    } else if (msg.t === 'join' && !ws.room) {
      const room = rooms.get(String(msg.code).toUpperCase());
      if (!room || isParty(room)) { send(ws, { t: 'error', message: 'This match does not exist any more.' }); return; }
      let seat = room.seats.findIndex((s) => s.token === msg.token);
      if (seat < 0) seat = room.seats.findIndex((s) => !s.bot && !s.taken);
      if (seat < 0) { send(ws, { t: 'error', message: 'This match already has two players.' }); return; }
      sit(ws, room, seat);
      if (!room.match && room.seats.every((s) => s.taken)) room.match = new Match();
    } else if (msg.t === 'input' && ws.room?.match) {
      const input = readInput(msg);
      if (input) ws.room.match.setInput(ws.seat, input);
    } else if (msg.t === 'again' && ws.room?.match?.phase === 'matchEnd') {
      const { room } = ws;
      room.again[ws.seat] = true;
      if (room.seats.every((s, i) => s.bot || (s.ws && room.again[i]))) {
        room.match = new Match();
        room.again = [false, false];
      }
    }
  }

  function newParty(Room, ws, options) {
    if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', message: 'The server is full. Try again in a minute.' }); return null; }
    const room = new Room({ code: newCode(), send, ...options });
    rooms.set(room.code, room);
    return room;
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
    send(ws, { t: 'room', code: room.code, seat: index, token: seat.token, bot: !!room.seats[1].bot });
  }

  function onClose(ws) {
    climbs.leave(ws);
    if (ws.party) { ws.party.leave(ws); return; }
    const seat = ws.room?.seats[ws.seat];
    if (!seat || seat.ws !== ws) return;
    seat.ws = null;
    seat.leftAt = Date.now();
    ws.room.again[ws.seat] = false;
    ws.room.match?.setInput(ws.seat, { aim: 0, held: false });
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
          if (s.bot && match.phase === 'play') match.setInput(i, s.bot(match.world, i));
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
    seats.forEach((s) => { if (s.ws) send(s.ws, state, true); });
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
  const sweep = setInterval(() => {
    climbs.sweep();
    profiles.sweep(new Set([...rooms.values()].flatMap((r) => (r instanceof ArcadeRoom ? r.seats.flatMap((s) => s.profile?.id ?? []) : []))));
  }, 5000);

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
      climbs,
      profiles,
      close: () => new Promise((done) => {
        for (const timer of [loop, sweep, resetCounts, pings]) clearInterval(timer);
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
export function readInput({ aim, held }) {
  return Number.isFinite(aim) ? { aim: aim % (2 * Math.PI), held: held === true } : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await startServer({
    port: Number(process.env.PORT ?? 4600),
    host: process.env.HOST ?? '127.0.0.1',
    board: createBoard(process.env.DATABASE_URL),
    profiles: createProfiles(process.env.DATABASE_URL),
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
  });
  console.log(`Mini games server is running on port ${port}`);
}
