import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import WebSocket from 'ws';
import { MAPS } from '../rules/arcade.js';
import { AMMO, GUNS, newProfile } from '../rules/arcade-gear.js';
import { EVENTS, goalOf } from '../rules/arcade-tale.js';
import { readWave, stepTale } from '../rules/arcade-tale-run.js';
import { KINDS } from '../rules/arcade-waves.js';
import { pickCard } from '../rules/arcade-wave-run.js';
import { RANKS, STAGE_MOST, rankAfter, rankOf } from '../rules/arcade-weekly.js';
import { KITS, ROWS, createStage, kitOf, numberOf, routeOf, scoreOf, stageFrom, weekEnds, weekOf } from '../rules/arcade-weekly-run.js';
import { createAccounts } from '../accounts.js';
import { createProfiles, fingerprint } from '../arcade-profiles.js';
import { ArcadeRoom } from '../arcade-room.js';
import { startServer } from '../server.js';
import { createBrowserSignIn } from '../browser-sign-in.js';
import { createSignIn } from '../sign-in.js';
import { createWaveRecords } from '../wave-records.js';
import { Weekly } from '../weekly.js';
import { playStop } from './hero.js';
import { seeded } from './seeded.js';

const MONDAY = Date.UTC(2026, 11, 28);
const KEY = 'a-key-for-the-challenge';
const OTHER = 'a-key-of-another-phone';
const soon = (ms = 20) => new Promise((done) => { setTimeout(done, ms); });

test('a week begins on Monday for everybody, and its route stays the same', () => {
  const week = weekOf(MONDAY);
  assert.deepEqual([weekOf(MONDAY - 1), weekOf(MONDAY + 7 * 86_400_000 - 1), weekEnds(week), numberOf(week)], [week - 1, week, MONDAY + 7 * 86_400_000, 1]);
  assert.deepEqual(routeOf(week), routeOf(week));
  const names = (w) => routeOf(w).map((s) => s.name);
  for (let n = 0; n < 60; n += 1) {
    assert.ok(names(week + n).every((name, i) => name !== names(week + n + 1)[i]), 'the next week is all new');
    assert.notDeepEqual(kitOf(week + n), kitOf(week + n + 1));
  }
  assert.equal(new Set(Array.from({ length: 2520 }, (_, n) => names(n).join())).size, 2520);
});

test('everything in the stages exists', () => {
  for (const kit of KITS) { assert.ok(GUNS[kit.gun]); for (const id of kit.ammo) assert.ok(AMMO[id]); }
  const all = ROWS.flat();
  assert.equal(new Set(all.map((s) => s.name)).size, all.length);
  ROWS.forEach((row, i) => row.forEach((t) => {
    const s = stageFrom(t, i, KITS[0]);
    assert.ok(MAPS[s.map] && !MAPS[s.map].teams && s.name.length < 24, s.name);
    assert.ok(goalOf(s) && !goalOf(s).includes('undefined'), goalOf(s));
    for (const e of [...s.events, ...(s.stages ?? []).flatMap((x) => x.event ?? [])]) assert.ok(EVENTS[e.kind]);
    for (const e of s.events) assert.ok(e.wave <= s.waves.length);
    for (const text of [...s.waves, ...(s.stages ?? []).map((x) => x.call)]) for (const { id } of readWave(text)) assert.ok(KINDS[id], id);
  }));
});

test('long: every stage can be won, and is worth between 500 and 1000 points then', () => {
  ROWS.forEach((row, i) => row.forEach((t) => {
    let won = false;
    for (let seed = 0; seed < 14 && !won; seed += 1) {
      const { score } = playStop(stageFrom(t, i, KITS[seed % KITS.length], seed), seed * 7 + i, { skill: 0.75 });
      assert.ok(score.points >= 0 && score.points <= STAGE_MOST && (score.won ? score.points >= 500 : score.parts.goal <= 500 && !score.parts.fast && !score.parts.dry), t.name);
      won = score.won;
    }
    assert.ok(won, t.name);
  }));
});

test('after every wave but the last you pick a reward, and everybody is dealt the same', () => {
  const stage = stageFrom(ROWS[0][0], 0, KITS[0], 5);
  const dealt = [1, 2].map((seed) => {
    const w = createStage(stage, seeded(seed));
    const seen = [];
    while (w.over === null) {
      stepTale(w, null);
      const { wave } = w;
      w.players[0].safe = 9;
      if (wave.phase === 'fight') { wave.list = []; w.players.forEach((p, i) => { if (i >= 3 && p) p.alive = false; }); }
      if (wave.phase === 'pick') { seen.push([...wave.cards]); pickCard(w, 0); }
    }
    assert.ok(w.wave.tale.won && w.wave.n === 3);
    return seen;
  });
  assert.equal(dealt[0].length, 2);
  assert.deepEqual(dealt[0], dealt[1]);
});

test('fewer hearts lost and less time give more points, and a lost run counts what was done', () => {
  const w = createStage(stageFrom(ROWS[1][0], 1, KITS[0]), seeded(1));
  const { wave } = w;
  wave.tale.done = 2;
  assert.deepEqual(scoreOf(w).parts, { goal: 250, fast: 0, dry: 0 });
  Object.assign(wave.tale, { done: 4, won: true });
  wave.time = 60 * 60;
  assert.deepEqual(scoreOf(w).parts, { goal: 500, fast: 225, dry: 200 });
  w.players[0].lost = 2;
  wave.time = 60 * 9999;
  assert.deepEqual(scoreOf(w).parts, { goal: 500, fast: 0, dry: 120 });
  w.players[0].lost = 50;
  assert.equal(scoreOf(w).points, 500);
  const guard = createStage(stageFrom(ROWS[3][4], 3, KITS[0]), seeded(1));
  Object.assign(guard.wave, { cleared: 2 });
  assert.equal(scoreOf(guard).points, 333);
});

test('ranks go up with the points', () => {
  assert.ok(RANKS.every((r, i) => !i || r.from > RANKS[i - 1].from));
  assert.deepEqual([0, 999, 1000, 9_999_999].map((p) => rankOf(p).id), ['droplet', 'droplet', 'puddle', 'king']);
  assert.deepEqual([rankAfter(0).id, rankAfter(1000).id, rankAfter(9_999_999)], ['puddle', 'brook', undefined]);
});

// ---------- signing in ----------

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const wrong = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };
const b64 = (it) => Buffer.from(JSON.stringify(it)).toString('base64url');
function token(body = {}, { head = {}, key = pair.privateKey } = {}) {
  const text = `${b64({ alg: 'RS256', kid: 'k1', ...head })}.${b64({ iss: 'https://accounts.google.com', aud: 'our-app', sub: 'person-1', iat: Date.now() / 1000, exp: Date.now() / 1000 + 600, ...body })}`;
  return `${text}.${createSign('RSA-SHA256').update(text).sign(key, 'base64url')}`;
}
const signInHere = (more) => createSignIn({ google: ['our-app'], apple: ['our.bundle'] }, { ask: async () => [jwk], ...more });

test('only a fresh token, made for this app and signed by the provider, is good', async () => {
  const signIn = signInHere();
  assert.equal(await signIn.check('google', token()), 'person-1');
  assert.equal(await signIn.check('apple', token({ iss: 'https://appleid.apple.com', aud: 'our.bundle' })), 'person-1');
  const past = Date.now() / 1000 - 3600;
  const [head, , sign] = token().split('.');
  const bad = {
    'another app': token({ aud: 'their-app' }), 'another issuer': token({ iss: 'https://evil.test' }), 'too old': token({ exp: past }), 'no end': token({ exp: undefined }), 'from the future': token({ iat: Date.now() / 1000 + 3600 }),
    'no person': token({ sub: '' }), 'another key': token({}, { key: wrong.privateKey }), 'unknown key': token({}, { head: { kid: 'k2' } }), unsigned: token({}, { head: { alg: 'none' } }), 'signed with a public secret': token({}, { head: { alg: 'HS256' } }),
    changed: `${head}.${b64({ iss: 'https://accounts.google.com', aud: 'our-app', sub: 'person-2', exp: Date.now() / 1000 + 600 })}.${sign}`, 'no signature': token().split('.').slice(0, 2).join('.'), rubbish: 'a.b.c', number: 5, nothing: undefined,
  };
  for (const [why, it] of Object.entries(bad)) assert.equal(await signIn.check('google', it), null, why);
  assert.equal(await signIn.check('apple', token()), null, 'a token of Google is none of Apple');
  assert.equal(await signIn.check('constructor', token()), null);
  assert.equal(await createSignIn().check('google', token()), null, 'off without ids');
  assert.deepEqual([createSignIn().ways, signIn.ways], [{ google: null, apple: false }, { google: 'our-app', apple: true }]);
});

test('keys are asked for once an hour, and an unknown key does not make us ask all the time', async () => {
  let asked = 0;
  let now = Date.now();
  const signIn = signInHere({ ask: async () => { asked += 1; return [jwk]; }, clock: () => now });
  for (let i = 0; i < 5; i += 1) { await signIn.check('google', token()); await signIn.check('google', token({}, { head: { kid: 'x' } })); }
  assert.equal(asked, 1);
  now += 61_000;
  await signIn.check('google', token({}, { head: { kid: 'x' } }));
  assert.equal(asked, 2);
});

// ---------- the lists and accounts, in memory and in a database ----------

const DATABASE = process.env.TEST_DATABASE_URL;
for (const url of DATABASE ? [undefined, DATABASE] : [undefined]) {
  const where = url ? 'the database' : 'the memory';
  const make = (signIn = signInHere()) => {
    const accounts = createAccounts(url);
    const profiles = createProfiles(url, accounts);
    const records = createWaveRecords(url);
    return { accounts, profiles, records, weekly: new Weekly({ accounts, profiles, records, signIn, clock: () => MONDAY + 5 }), close: () => Promise.all([accounts.close(), profiles.store.close(), records.close()]) };
  };
  const tag = () => Math.random().toString(36).slice(2).padEnd(18, 'x');

  test(`${where} keeps the best of each stage, and the lists add them up`, async () => {
    const { accounts, close } = make();
    const [a, b, c] = [tag(), tag(), tag()];
    const week = 100_000 + Math.floor(Math.random() * 1e6); // nobody else is in it
    const run = (player, stage, points, won = true, name = 'Ann', w = week) => accounts.saveRun(player, w, stage, { name, points, won });
    await run(a, 1, 600);
    await run(a, 1, 300, false, 'Anne');
    await run(a, 2, 700, false);
    await run(a, 2, 100, true, 'Anna');
    await run(a, 1, 50, false, 'Anna', week - 1);
    await run(b, 1, 1000, true, 'Bo');
    await run(b, 2, 300, true, 'Bo');
    await run(c, 1, 900, true, 'Cy');
    await run(c, 2, 0, false, 'Cy');
    assert.deepEqual(await accounts.runsOf(a, week), [{ stage: 1, points: 600, won: true }, { stage: 2, points: 700, won: true }]);
    assert.equal(await accounts.total(a), 1350);
    await accounts.rename(b, 'Bob');
    assert.equal((await accounts.board(b, week, false)).find((r) => r.mine).name, 'Bob');
    await accounts.rename(b, 'Bo');
    assert.equal(await accounts.total('nobody'), 0);
    const row = (place, name, points, total, mine = false, more = {}) => ({ place, name, points, total, mine, ...more });
    assert.deepEqual(await accounts.board(a, week, false), [row(1, 'Anna', 1300, 1350, true), row(2, 'Bo', 1300, 1300), row(3, 'Cy', 900, 900)], 'on a tie the earlier one');
    await accounts.bind(`g-${b}`, 'google', b);
    await accounts.bind(`g-${c}`, 'google', c);
    assert.deepEqual(await accounts.board(a, week, true), [row(1, 'Anna', 1300, 1350, true, { guest: true }), row(1, 'Bo', 1300, 1300), row(2, 'Cy', 900, 900)], 'a guest takes no place');
    assert.deepEqual((await accounts.board('', week, true)).map((r) => r.name), ['Bo', 'Cy']);
    assert.ok((await accounts.board(a, null, false)).some((r) => r.mine && r.points === 1350));
    for (const p of [a, b, c]) await accounts.forget(p);
    assert.deepEqual(await accounts.board('', week, false), []);
    await close();
  });

  test(`${where}: a list shows fifty, and you`, async () => {
    const { accounts, close } = make();
    const week = 100_000 + Math.floor(Math.random() * 1e6);
    const them = Array.from({ length: 55 }, tag);
    await Promise.all(them.map((p, i) => accounts.saveRun(p, week, 1, { name: `P${i}`, points: 900 - i, won: true })));
    const list = await accounts.board(them[53], week, false);
    assert.deepEqual([list.length, list[49].place, list[50].place, list[50].mine], [51, 50, 54, true]);
    for (const p of them) await accounts.forget(p);
    await close();
  });

  test(`${where}: signing in on a second phone leads to the same player, and nothing is lost`, async () => {
    const { accounts, profiles, weekly, close } = make();
    const [phone, second, third] = [tag(), tag(), tag()];
    const sub = tag();
    const it = { provider: 'google', token: token({ sub }) };
    const week = weekOf(MONDAY);
    const first = await profiles.get(phone);
    Object.assign(first, { gold: 500, xp: 900, story: { a1: 3 }, owned: ['pistol', 'quick'] });
    profiles.save(first);
    await accounts.saveRun(first.id, week, 1, { name: 'Ann', points: 700, won: true });
    assert.equal(await weekly.join(phone, it), '');
    assert.equal(await weekly.join(phone, it), '', 'twice does no harm');
    assert.equal(await weekly.join(phone, { provider: 'google', token: token({ sub: `${sub}2` }) }), 'other');

    const guest = await profiles.get(second);
    Object.assign(guest, { gold: 650, xp: 20, story: { a1: 1, a2: 2 }, owned: ['pistol', 'boots'] });
    profiles.save(guest);
    await accounts.saveRun(guest.id, week, 1, { name: 'Ann', points: 400, won: true });
    await accounts.saveRun(guest.id, week, 2, { name: 'Ann', points: 300, won: false });
    assert.equal(await weekly.join(second, it), '');
    const same = await profiles.get(second);
    assert.equal(same.id, first.id);
    assert.deepEqual([same.gold, same.xp, same.story, [...same.owned].sort()], [650, 900, { a1: 3, a2: 2 }, ['boots', 'pistol', 'quick']]);
    assert.equal(await accounts.total(first.id), 1000);
    assert.equal(await accounts.total(guest.id), 0);

    // after a restart too
    const again = make();
    if (url) { await profiles.store.retry(); const p = await again.profiles.get(second); assert.deepEqual([p.id, p.gold], [first.id, 650]); }
    await again.close();

    assert.equal(await weekly.join(third, { provider: 'google', token: token({ sub: `${sub}3` }) }), '');
    const page = await weekly.page(first.id);
    assert.deepEqual([page.account.providers, page.total, page.points, page.stages.map((s) => s.open)], [['google'], 1000, 1000, [true, true, false, false, false]]);

    await weekly.remove(second);
    for (const key of [phone, second]) { const p = await profiles.get(key); assert.deepEqual([p.gold, p.xp, p.story, p.id], [newProfile().gold, 0, {}, fingerprint(key)]); }
    assert.equal(await accounts.total(first.id), 0);
    assert.equal(await weekly.join(phone, { provider: 'google', token: 'x.y.z' }), 'token');
    assert.deepEqual(await accounts.providersOf(fingerprint(phone)), []);
    for (const key of [phone, second, third]) await weekly.remove(key);
    await close();
  });
}

// ---------- a room and the server ----------

async function enter(weekly, no, key = KEY) {
  const sent = [];
  const room = new ArcadeRoom({ code: 'WEEKS', send: (ws, msg) => sent.push(structuredClone(msg)), profiles: weekly.profiles, stage: weekly.stage(no), weekly });
  const ws = { close() {} };
  room.join(ws, { name: 'Mo', key });
  await soon();
  return { room, ws, last: (t) => sent.filter((m) => m.t === t).at(-1) };
}
function memory(signIn = createSignIn()) {
  const accounts = createAccounts();
  return new Weekly({ accounts, profiles: createProfiles(undefined, accounts), records: createWaveRecords(), signIn, clock: () => MONDAY + 5 });
}
const finish = async (room, won) => {
  const { wave } = room.world;
  if (won) Object.assign(wave.tale, { won: true });
  else Object.assign(wave.tale, { why: 'out' });
  room.world.tick = Math.max(room.world.tick, 0);
  room.world.over = room.world.tick;
  for (let i = 0; i < 400 && room.world; i += 1) room.tick(Date.now());
  await soon();
};

test('a stage is played, saved and paid, and opens the next one', async () => {
  const weekly = memory();
  const early = await enter(weekly, 2);
  assert.match(early.last('error').message, /stage before/);
  const { room, last } = await enter(weekly, 1);
  assert.deepEqual([last('arcadeLobby').phase, last('arcadeLobby').stage.no, last('arcadeLobby').tale], ['play', 1, undefined]);
  assert.equal(room.world.players[0].gun, kitOf(weekOf(MONDAY)).gun);
  await finish(room, true);
  const { result } = last('arcadeLobby');
  assert.deepEqual([result.stage, result.won, result.week, result.points], [1, true, 1, result.parts.goal + result.parts.fast + result.parts.dry]);
  assert.equal(last('arcadePay').gold, 40);
  const { page } = last('arcadeWeekly');
  assert.deepEqual([page.points, page.total, page.stages[1].open, page.boards.week], [result.points, result.points, true, [{ place: 1, name: 'Mo', points: result.points, total: result.points, mine: true }]]);
  assert.equal(room.done, true);

  const again = await enter(weekly, 1);
  await finish(again.room, true);
  assert.equal(again.last('arcadePay').gold, 0, 'the first win pays only once');
  const next = await enter(weekly, 2);
  assert.equal(next.last('arcadeLobby').phase, 'play');
  next.room.world.wave.tale.done = next.room.world.wave.tale.need / 2;
  next.room.leave(next.ws);
  await soon();
  assert.equal((await weekly.accounts.runsOf(fingerprint(KEY), weekOf(MONDAY)))[1].points, 250, 'who leaves keeps the points so far');
  assert.equal((await enter(weekly, 3)).last('error') !== undefined, true);
});

test('without a key a stage can be played, but nothing is kept', async () => {
  const weekly = memory();
  const { room, last } = await enter(weekly, 1, null);
  await finish(room, true);
  assert.deepEqual([last('arcadePay'), last('arcadeWeekly').page.total, last('arcadeWeekly').page.boards.ever], [undefined, 0, []]);
});

test('long: the app can ask for the challenge and sign in, a website cannot', async (t) => {
  const accounts = createAccounts();
  const server = await startServer({ port: 0, allowedOrigins: ['https://site.test'], accounts, profiles: createProfiles(undefined, accounts), signIn: signInHere() });
  t.after(() => server.close());
  const ask = (path, body, headers) => fetch(`http://127.0.0.1:${server.port}/arcade/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  const page = await (await ask('weekly', { key: KEY })).json();
  assert.equal(page.stages.length, 5);
  assert.ok(page.left > 0 && page.stages.every((s) => s.goal && MAPS[s.map]));
  assert.deepEqual(page.account, { providers: [], ways: { google: 'our-app', apple: true }, browser: [] });
  assert.equal((await ask('weekly', {})).status, 200, 'a stranger may look');
  for (const path of ['weekly', 'account']) assert.equal((await ask(path, { key: KEY }, { origin: 'https://site.test' })).status, 403);
  assert.equal((await ask('account', { key: 'short', remove: true })).status, 400);
  assert.equal((await ask('account', { key: KEY, provider: 'google', token: 'x'.repeat(7000) })).status, 413);
  assert.equal((await (await ask('account', { key: KEY, provider: 'google', token: 'no' })).json()).no, 'token');
  assert.deepEqual((await (await ask('account', { key: KEY, provider: 'google', token: token() })).json()).account.providers, ['google']);
  assert.deepEqual((await (await ask('account', { key: OTHER, provider: 'google', token: token() })).json()).no, '');

  const open = (origin) => new Promise((ok, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`, { origin });
    ws.on('open', () => ws.send(JSON.stringify({ t: 'arcade', stage: 1, demo: true, key: OTHER })));
    ws.on('message', (raw) => { const msg = JSON.parse(raw); if (msg.t === 'error' || (msg.t === 'arcadeLobby' && msg.phase === 'play')) ok([msg, ws]); });
    ws.on('error', fail);
  });
  const [no, site] = await open('https://site.test');
  assert.equal(no.t, 'error');
  site.close();
  const [yes, app] = await open(undefined);
  assert.equal(yes.stage.no, 1);
  assert.equal((await (await ask('account', { key: KEY, remove: true })).json()).no, 'busy', 'not in the middle of a game');
  app.close();
  await soon(1100); // only ten questions a second
  server.rooms.clear();
  const gone = await (await ask('account', { key: KEY, remove: true })).json();
  assert.deepEqual([gone.no, gone.account.providers], ['', []]);
});

// ---------- signing in with the browser ----------

const WEB = { publicUrl: 'https://play.test/', clients: { google: 'our-web', apple: 'our.service' } };
/** Begins with this key and answers like Google does. */
function through(browser, key, body = {}) {
  const url = new URL(browser.begin(key, 'google'));
  const { state, nonce } = Object.fromEntries(url.searchParams);
  return browser.finish('google', { state, id_token: token({ aud: 'our-web', nonce, ...body }) });
}
const ticketOf = (address) => /^puddlekings:\/\/signed-in\?ticket=([\w-]+)$/.exec(address)?.[1];

test('the browser goes to the page of the provider, with nothing about the player in the address', () => {
  const browser = createBrowserSignIn({ signIn: signInHere(), ...WEB });
  assert.deepEqual(browser.ways, ['google', 'apple']);
  const url = new URL(browser.begin(KEY, 'google'));
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  const { state, nonce, ...rest } = Object.fromEntries(url.searchParams);
  assert.deepEqual(rest, { response_type: 'id_token', scope: 'openid', prompt: 'select_account', client_id: 'our-web', redirect_uri: 'https://play.test/arcade/sign-in/google', response_mode: 'form_post' });
  assert.ok(state.length >= 32 && nonce.length >= 32 && state !== nonce);
  assert.ok(![KEY, fingerprint(KEY)].some((it) => url.href.includes(it)));
  assert.equal(new URL(browser.begin(KEY, 'apple')).searchParams.get('client_id'), 'our.service');
  assert.equal(browser.begin(KEY, 'constructor'), null);
  for (const less of [{}, { publicUrl: 'http://play.test' }, { clients: {} }]) assert.deepEqual(createBrowserSignIn({ signIn: signInHere(), ...(Object.keys(less).length ? { ...WEB, ...less } : {}) }).ways, []);
});

test('a ticket is good once, for a moment, and only for the phone that began', async () => {
  let now = 1000;
  const browser = createBrowserSignIn({ signIn: signInHere(), ...WEB, clock: () => now });
  const ticket = ticketOf(await through(browser, KEY));
  assert.deepEqual(browser.redeem(KEY, ticket), { provider: 'google', sub: 'person-1' });
  assert.equal(browser.redeem(KEY, ticket), null, 'only once');
  const stolen = ticketOf(await through(browser, KEY));
  assert.equal(browser.redeem(OTHER, stolen), null, 'not on another phone');
  assert.equal(browser.redeem(KEY, stolen), null, 'and then it is gone');
  const late = ticketOf(await through(browser, KEY));
  now += 3 * 60_000;
  assert.equal(browser.redeem(KEY, late), null, 'too late');
  for (const no of [undefined, 'x', {}]) assert.equal(browser.redeem(KEY, no), null);
});

test('only the answer to our own question makes a ticket', async () => {
  let now = 1000;
  const browser = createBrowserSignIn({ signIn: signInHere(), ...WEB, clock: () => now });
  const no = 'puddlekings://signed-in?no=1';
  assert.equal(await through(browser, KEY, { nonce: 'another' }), no, 'a token from another sign-in');
  assert.equal(await through(browser, KEY, { nonce: undefined }), no, 'a token without our question');
  assert.equal(await through(browser, KEY, { aud: 'our-app' }), no, 'a token for another client');
  assert.equal(await browser.finish('google', { state: 'made-up', id_token: token({ aud: 'our-web' }) }), no);
  assert.equal(await browser.finish('google', {}), no);
  const begin = () => Object.fromEntries(new URL(browser.begin(KEY, 'google')).searchParams);
  assert.equal(await browser.finish('google', { state: begin().state, error: 'access_denied' }), no, 'they changed their mind');
  const twice = begin();
  const good = { state: twice.state, id_token: token({ aud: 'our-web', nonce: twice.nonce }) };
  assert.equal(await browser.finish('apple', good), no, 'the wrong provider');
  assert.equal(await browser.finish('google', good), no, 'an answer counts only once');
  const slow = begin();
  now += 11 * 60_000;
  assert.equal(await browser.finish('google', { state: slow.state, id_token: token({ aud: 'our-web', nonce: slow.nonce }) }), no, 'too late');
});

test('the app signs in through the browser, from the first question to the account', async (t) => {
  const accounts = createAccounts();
  const server = await startServer({ port: 0, accounts, profiles: createProfiles(undefined, accounts), signIn: signInHere(), ...WEB });
  t.after(() => server.close());
  const account = async (body) => (await fetch(`http://127.0.0.1:${server.port}/arcade/account`, { method: 'POST', body: JSON.stringify({ key: KEY, ...body }) })).json();
  const answer = (body, more) => fetch(`http://127.0.0.1:${server.port}/arcade/sign-in/google`, { method: 'POST', headers: { origin: 'https://accounts.google.com' }, body: new URLSearchParams(body), ...more });
  const begun = await account({ begin: 'google' });
  assert.deepEqual([begun.no, begun.account.browser, begun.account.providers], ['', ['google', 'apple'], []]);
  const { state, nonce } = Object.fromEntries(new URL(begun.url).searchParams);
  const res = await answer({ state, id_token: token({ aud: 'our-web', nonce }) });
  const html = await res.text();
  assert.deepEqual([res.status, res.headers.get('cache-control'), res.headers.get('referrer-policy')], [200, 'no-store', 'no-referrer']);
  const ticket = /puddlekings:\/\/signed-in\?ticket=([\w-]+)/.exec(html)[1];
  assert.equal((await account({ key: OTHER, ticket: 'made-up' })).no, 'token');
  assert.deepEqual((await account({ ticket })).account.providers, ['google']);
  assert.equal((await account({ ticket })).no, 'token');
  assert.equal((await account({ begin: 'nobody' })).no, 'token');
  const bad = await (await answer({ state: '"><script>', id_token: '<b>' })).text();
  assert.ok(bad.includes('signed-in?no=1') && !bad.includes('script'), 'nothing of the answer is shown');
  assert.equal((await answer(undefined, { method: 'GET', body: undefined })).status, 405);
});
