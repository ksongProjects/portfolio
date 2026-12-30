import { randomInt } from 'node:crypto';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { DT, MODES } from './rules/arcade.js';
import { levelOf } from './rules/arcade-gear.js';
import { levelNo } from './rules/arcade-story.js';
import { createProfiles, isKey, showProfile } from './arcade-profiles.js';
import { ArcadeRoom, cleanName } from './arcade-room.js';
import { createTowers, readRecord } from './towers.js';
import { createWaveRecords } from './wave-records.js';
import { createAccounts } from './accounts.js';
import { battlesPage } from './battles.js';
import { Chamber } from './chamber.js';
import { createBrowserSignIn, pageBack } from './browser-sign-in.js';
import { dailyPage } from './daily.js';
import { GIFTS, newsFor } from './news.js';
import { createSignIn } from './sign-in.js';
import { createStats } from './stats.js';
import { createStatsPage } from './stats-page.js';
import { createSupport } from './support.js';
import { Weekly } from './weekly.js';
import { Armies } from './army.js';
import { jobOf } from './rules/arcade-army.js';
import { stopOf } from './rules/arcade-tale.js';
import { VARIANTS } from './rules/arcade-waves.js';
import { KNOWS_LATE, forOld, oldMessage } from './old-apps.js';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes
const MAX_ROOMS = 100;
const MAX_LISTED = 20; // open rooms
const MAX_CONNECTIONS = 300;
const MAX_CONNECTIONS_PER_IP = 12;
const MAX_MESSAGES_PER_SECOND = 300; // a fast mouse sends about 60, plus one per key change
const MAX_TOKEN = 6000; // letters in a question with a token of Google or Apple
const MAX_LETTER = 7000; // letters in a message to us: 1000, and each may take six in JSON
const MAX_EVENTS = 32_000; // letters of play data at once
const MAX_RESULTS = 24_000; // letters of what was measured in the Hydrochamber
const MAX_JOB = 40_000; // letters of all that somebody did in a job of the army
const MAX_ASKS_PER_SECOND = 10; // for the shop and the records, from one address
/** How the phone app calls itself. A browser always tells the address of its page, so no website can pass as the app. */
const APP_ORIGIN = 'puddlekings://app';
const isApp = (origin) => origin === undefined || origin === APP_ORIGIN;
const MAX_WAITING_BYTES = 64 * 1024; // a slow connection skips snapshots instead of piling them up

export function startServer({ port = 4600, host = '127.0.0.1', allowedOrigins = [], pingMs = 10_000, accounts = createAccounts(), profiles = createProfiles(undefined, accounts), signIn = createSignIn(), publicUrl = '', clients = {}, clock = Date.now, towers = createTowers(), records = createWaveRecords(), support = createSupport(), stats = createStats(), statsPassword = '', gifts = [], queueMs } = {}) {
  const rooms = new Map();
  const browser = createBrowserSignIn({ signIn, publicUrl, clients, clock });
  const weekly = new Weekly({ accounts, profiles, records, signIn, stats, browser, clock });
  const armies = new Armies({ accounts, profiles, stats, signs: () => weekly.signs });
  const chamber = new Chamber({ profiles, stats, clock });
  const statsPage = createStatsPage({ stats, password: statsPassword, clock });
  const perIp = new Map();
  const asks = new Map(); // address: questions for the shop in this second

  const server = http.createServer((req, res) => {
    if (req.url === '/health') res.writeHead(200).end('ok');
    else if (req.url === '/arcade') res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(arcadeNow()));
    else if (req.url === '/arcade/me') answerPost(req, res, arcadeMe);
    else if (req.url === '/arcade/news') answerPost(req, res, news);
    else if (req.url === '/arcade/daily') answerPost(req, res, daily);
    else if (req.url === '/arcade/battles') answerPost(req, res, battles);
    else if (req.url === '/arcade/waves') answerPost(req, res, waveRecords);
    else if (req.url === '/arcade/weekly') answerPost(req, res, challenge);
    else if (req.url === '/arcade/army') answerPost(req, res, army);
    else if (req.url === '/arcade/account') answerPost(req, res, account);
    else if (req.url === '/arcade/support') answerPost(req, res, (wish) => support.write(wish, ipOf(req)));
    else if (req.url === '/arcade/sign-in/google' || req.url === '/arcade/sign-in/apple') signedIn(req, res, req.url.split('/').at(-1));
    else if (req.url === '/arcade/events') answerPost(req, res, events);
    else if (req.url === '/arcade/chamber') answerPost(req, res, (wish) => chamber.answer(wish));
    else if (/^\/stats(\?|$)/.test(req.url)) statsPage(req, res, ipOf(req));
    else if (req.url === '/gladiator') answerPost(req, res, gladiator);
    else res.writeHead(404).end('Not found');
  });

  /** What everyone may know: how busy it is, and the rooms that are open to all. Codes of the others stay secret. */
  function arcadeNow() {
    const busy = [...rooms.values()].filter((r) => r.people);
    const waiting = (mode) => busy.reduce((sum, r) => sum + (r.waitsFor(mode) ? r.people : 0), 0);
    return {
      players: busy.reduce((sum, r) => sum + r.people, 0),
      rooms: busy.length,
      waiting: Object.fromEntries(Object.keys(MODES).map((mode) => [mode, waiting(mode)])),
      open: busy.filter((r) => r.open && r.people < r.size).slice(0, MAX_LISTED)
        .map((r) => ({ code: r.code, host: r.nameOf(r.host), mode: r.mode, map: r.map, people: r.people, playing: r.phase === 'play' })),
    };
  }

  /** The gold and gear of one player, and the shop. POST { key } with a wish, see `change` of the profiles. */
  async function arcadeMe(wish) {
    const profile = await profiles.get(wish.key);
    if (!profile) return null;
    profiles.give(profile, gifts, clock());
    const no = profiles.change(profile, wish);
    if (wish.share === true) noteShop(profile, wish, no);
    return { ...showProfile(profile), no };
  }

  /** What somebody bought, took or learned, and what they wanted but could not have. */
  function noteShop(profile, wish, no) {
    const what = ['buy', 'equip', 'learn', 'look', 'wear', 'dress', 'level', 'forget'].find((key) => wish[key] !== undefined); // the same order as in `change`
    if (!what || no === 'unknown' || (what === 'forget' && wish.forget !== true)) return;
    stats.add(profile.id, 'shop', what === 'forget' ? what : `${what}/${wish[what] || 'none'}`, { no, by: wish.gems === true || what === 'level' ? 'gems' : 'gold', gold: profile.gold, gems: profile.gems, level: levelOf(profile.xp) });
  }

  /**
   * Play data of the app, only from players who have agreed to it: POST { key, share: true, terms, events: [{ kind, what, data, ago }] }, see stats.js. `terms` is the wording they agreed to.
   * With `share: false` everything about them there is deleted, and the Hydrochamber shuts. The app says it with every question and every match, so nothing is kept of an app that does not ask its players.
   */
  async function events({ key, share, terms, events: list }) {
    if (typeof share !== 'boolean') return null;
    const profile = await profiles.get(key);
    if (!profile) return null;
    if (share) { chamber.share(profile, terms); return { kept: stats.read(profile.id, list) }; }
    chamber.stop(profile);
    for (const room of rooms.values()) for (const s of room.seats) if (s.profile?.id === profile.id) Object.assign(s, { share: false, notes: null });
    await stats.forget(profile.id);
    return { kept: 0 };
  }

  /**
   * The army after the story, see army.js. POST { key } with one wish: `grow` or `rest` somebody, `start` a job, `end` it with { id, log }, or `lists` of a job.
   * Answers with the army, and `no` with why something did not work.
   */
  async function army({ key, name, share, grow, rest, start, rules, end, lists }) {
    const profile = await profiles.get(key);
    if (!profile) return null;
    if (jobOf(lists)) return armies.boards(profile, lists);
    if ([grow, rest, start, end].every((wish) => wish === undefined)) return { ...armies.page(profile), no: '' };
    if (!armies.isOpen(profile)) return { ...armies.page(profile), no: 'story' };
    if (start !== undefined) { const run = armies.start(profile, start, rules); return { ...armies.page(profile), no: run ? '' : 'locked', ...(run && { begins: run }) }; }
    if (end !== undefined) { const result = await armies.end(profile, end ?? {}, cleanName(name) || 'Player', share === true); return { ...armies.page(profile), no: result.no ?? '', ...(!result.no && { result }) }; }
    const no = grow !== undefined ? armies.grow(profile, grow) : armies.rest(profile, rest);
    if (share === true && grow !== undefined && no !== 'unknown') stats.add(profile.id, 'shop', `unit/${grow}`, { no, by: 'gold', gold: profile.gold, gems: profile.gems, level: profile.army.kinds[grow] ?? 0 });
    return { ...armies.page(profile), no };
  }

  /** What is new for this player. POST { key, language, version }, with the version of the app. */
  async function news({ key, language, version }) {
    const profile = await profiles.get(key);
    if (!profile) return null;
    profiles.give(profile, gifts, clock());
    return { news: newsFor(profile, language, clock(), version) };
  }

  /** The daily rewards, see daily.js. POST { key }, and with `claim: true` it takes the one of today. Answers with the page, `no` with why not, and what they `got` together with the profile. */
  async function daily({ key, claim, share }) {
    const profile = await profiles.get(key);
    if (!profile) return null;
    const now = clock();
    const { no, day, got } = claim === true ? profiles.attend(profile, now) : { no: '' };
    const page = dailyPage(profile, now);
    if (got && share === true) stats.add(profile.id, 'daily', `day/${day}`, { round: page.round });
    return { ...page, no, ...(got && { got, me: showProfile(profile) }) };
  }

  /** What this player has done so far, see battles.js. POST { key }. */
  async function battles({ key }) {
    const profile = await profiles.get(key);
    return profile && battlesPage(profile, Date.now());
  }

  /** The best runs of wave mode. POST { key, wave }. */
  async function waveRecords({ key, wave }) {
    if (!Object.hasOwn(VARIANTS, String(wave))) return null;
    const profile = await profiles.get(key);
    return { top: await records.top(profile?.id ?? '', wave) };
  }

  /** The weekly challenge: its stages, the lists, and the rank and account of this player. POST { key, name }: the lists show the name they have now. */
  async function challenge({ key, name }) {
    const player = await weekly.playerOf(key);
    const page = await weekly.page(player);
    const fresh = cleanName(name);
    if (!fresh || page.boards.ever.every((r) => !r.mine || r.name === fresh)) return page;
    await accounts.rename(player, fresh);
    return weekly.page(player);
  }

  /**
   * POST { key, begin: provider } answers with the `url` of the page to sign in on, and { key, ticket } with what came back from there.
   * { key, provider, token } is the way of older apps. { key, remove: true } deletes this player for good.
   * Answers like the challenge, with `no` if it did not work.
   */
  async function account({ key, begin, ticket, provider, token, remove }) {
    if (!isKey(key)) return null;
    const player = await weekly.playerOf(key);
    if ([...rooms.values()].some((r) => r.seats.some((s) => s.profile?.id === player)) || armies.ending.has(player)) return { ...await weekly.page(player), no: 'busy' }; // a game that ends now would bring them back
    if (begin) {
      const url = browser.begin(key, begin);
      return { ...await weekly.page(player), ...(url ? { no: '', url } : { no: 'token' }) };
    }
    let no = '';
    if (remove === true) await weekly.remove(key);
    else no = await weekly.join(key, { provider, token, ticket });
    return { ...await weekly.page(await weekly.playerOf(key)), no };
  }

  /** The browser comes here from the page of Google or Apple, with a form, and goes on to the app. */
  async function signedIn(req, res, provider) {
    const show = (status, address) => res.writeHead(status, {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    }).end(pageBack(address));
    const failed = 'puddlekings://signed-in?no=1';
    const ip = ipOf(req);
    asks.set(ip, (asks.get(ip) ?? 0) + 1);
    if (req.method !== 'POST') { show(405, failed); return; }
    if (asks.get(ip) > MAX_ASKS_PER_SECOND) { show(429, failed); return; }
    try {
      let text = '';
      for await (const part of req) {
        text += part;
        if (text.length > MAX_TOKEN) { show(413, failed); return; }
      }
      show(200, await browser.finish(provider, Object.fromEntries(new URLSearchParams(text))));
    } catch (error) {
      console.error(`${req.url}:`, error.message);
      show(503, failed);
    }
  }

  /** Records of the standalone game Gladiator. POST { player, tower } for the list, and with `climb` to save one first. */
  async function gladiator(wish) {
    const record = readRecord(wish);
    if (!record) return null;
    const { player, tower, climb } = record;
    if (climb) await towers.save(player, tower, climb);
    return { top: await towers.top(player, tower) };
  }

  /** Reads a small JSON question and answers with what `find` makes of it; null means it makes no sense. Only for apps and games, not for websites. */
  async function answerPost(req, res, find) {
    const answer = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    };
    const ip = ipOf(req);
    asks.set(ip, (asks.get(ip) ?? 0) + 1);
    if (!isApp(req.headers.origin)) { answer(403, {}); return; }
    if (req.method !== 'POST') { answer(405, {}); return; }
    if (asks.get(ip) > MAX_ASKS_PER_SECOND) { answer(429, {}); return; }
    try {
      let text = '';
      req.setEncoding('utf8'); // a letter may be split between two parts
      for await (const part of req) {
        text += part;
        if (text.length > ({ '/arcade/account': MAX_TOKEN, '/arcade/support': MAX_LETTER, '/arcade/events': MAX_EVENTS, '/arcade/army': MAX_JOB, '/arcade/chamber': MAX_RESULTS }[req.url] ?? 1024)) { answer(413, {}); return; }
      }
      let wish = null;
      try { wish = JSON.parse(text); } catch { /* no wish */ }
      const found = wish && typeof wish === 'object' ? await find(wish) : null;
      answer(found ? 200 : 400, (wish?.v >= KNOWS_LATE ? found : forOld(found)) ?? {});
    } catch (error) {
      console.error(`${req.url}:`, error.message);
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
      const { origin } = req.headers;
      if (allowedOrigins.length && !isApp(origin) && !allowedOrigins.includes(origin)) done(false, 403);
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
    ws.app = isApp(req.headers.origin);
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
      ws.party?.leave(ws);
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

  /** `arcade` opens a room, `arcadeJoin` enters one by its code, and `arcadeQueue` finds one. After that the room listens. */
  function onMessage(ws, msg) {
    if (ws.party) { ws.party.onMessage(ws, msg); return; }
    ws.v = Number(msg.v) || 0; // what their app can do
    // The website has the demo and nothing else, whatever a page asks for.
    if (!ws.app && !(msg.t === 'arcade' && msg.demo === true && !msg.story && !msg.wave && !msg.tale && !msg.stage) && !(msg.t === 'arcadeJoin' && rooms.get(String(msg.code))?.demo)) {
      if (String(msg.t).startsWith('arcade')) send(ws, { t: 'error', message: 'The full game is in the Puddle Kings app.' });
      return;
    }
    if (msg.t === 'arcadeQueue') {
      if (!Object.hasOwn(MODES, String(msg.mode))) return;
      const waiting = [...rooms.values()].filter((r) => r.waitsFor(msg.mode)).sort((a, b) => b.people - a.people)[0];
      (waiting ?? newRoom(ws, { mode: msg.mode, queue: true, queueMs }))?.join(ws, msg);
    } else if (msg.t === 'arcadeJoin') {
      const room = rooms.get(String(msg.code).toUpperCase());
      if (!room) send(ws, { t: 'error', message: 'This game does not exist any more.' });
      else if (!room.join(ws, msg)) send(ws, { t: 'error', message: room.done ? 'This game has ended.' : 'This game is full.' });
    } else if (msg.t === 'arcade') {
      const stage = weekly.stage(msg.stage);
      newRoom(ws, stage ? { stage, weekly } : stopOf(msg.tale) ? { tale: msg.tale } : levelNo(msg.story) >= 0 ? { story: msg.story } : Object.hasOwn(VARIANTS, String(msg.wave)) ? { wave: msg.wave, records } : msg.demo === true ? { demo: true } : { open: msg.open === true })?.join(ws, msg);
    }
  }

  function newRoom(ws, options) {
    if (rooms.size >= MAX_ROOMS) { // whoever is here goes before a room that only waits
      const [oldest] = [...rooms.values()].filter((r) => r.emptyAt !== null).sort((a, b) => a.emptyAt - b.emptyAt);
      oldest?.close();
      if (oldest) rooms.delete(oldest.code);
    }
    if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', message: 'The server is full. Try again in a minute.' }); return null; }
    const room = new ArcadeRoom({ code: newCode(), send, profiles, stats, ...options });
    rooms.set(room.code, room);
    return room;
  }

  let last = performance.now();
  let behind = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    behind = Math.min(behind + (now - last) / 1000, 0.25);
    last = now;
    while (behind >= DT) {
      behind -= DT;
      for (const room of rooms.values()) if (!room.tick(Date.now())) rooms.delete(room.code);
    }
  }, 5);
  const sweep = setInterval(() => {
    profiles.sweep(new Set([...rooms.values()].flatMap((r) => r.seats.flatMap((s) => s.profile?.id ?? []))));
    stats.sweep();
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
      profiles,
      stats,
      close: () => new Promise((done) => {
        for (const timer of [loop, sweep, resetCounts, pings]) clearInterval(timer);
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        server.close(done);
      }),
    }));
  });
}

/** Snapshots can be skipped for a slow connection, because a newer one follows. */
function send(ws, msg, canSkip = false) {
  if (canSkip && ws.bufferedAmount >= MAX_WAITING_BYTES) return;
  if (ws.readyState === 1) ws.send(JSON.stringify(ws.v >= KNOWS_LATE || !String(msg.t).startsWith('arcade') ? msg : oldMessage(msg)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = (text) => (text ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  const google = ids(process.env.GOOGLE_CLIENT_IDS);
  const accounts = createAccounts(process.env.DATABASE_URL);
  const { port } = await startServer({
    port: Number(process.env.PORT ?? 4600),
    host: process.env.HOST ?? '127.0.0.1',
    accounts,
    profiles: createProfiles(process.env.DATABASE_URL, accounts),
    signIn: createSignIn({ google, apple: ids(process.env.APPLE_CLIENT_IDS) }),
    publicUrl: process.env.PUBLIC_URL ?? (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : ''),
    clients: { google: google[0], apple: process.env.APPLE_SERVICE_ID?.trim() },
    towers: createTowers(process.env.DATABASE_URL),
    records: createWaveRecords(process.env.DATABASE_URL),
    support: createSupport({ key: process.env.RESEND_API_KEY?.trim(), to: process.env.SUPPORT_EMAIL?.trim(), from: process.env.SUPPORT_FROM?.trim() || undefined }),
    stats: createStats(process.env.DATABASE_URL),
    statsPassword: process.env.STATS_PASSWORD?.trim(),
    gifts: GIFTS,
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
  });
  console.log(`Mini games server is running on port ${port}`);
}
