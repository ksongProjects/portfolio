import { LOBBY_TRACK, TRACKS, actionOf, calm, firstKey, keyName, keysOf, options, store } from './arcade-options.js';
import { createFlow } from './arcade-flow.js';
import { onSettings, openSettings, openSheet, sheetOpen } from './arcade-settings.js';
import { hurryMusic, isMuted, nextMusic, play, playMusic, setMuted, wakeSound } from './arcade-sound.js';
import { EMOTE_SECONDS, PIT, TALK_SECONDS, debris, drawAvatar, drawBoard, drawIcon } from './arcade-draw.js';
import { askGear, onGear, playerKey, setGear, showGear, unlocked } from './arcade-shop.js';
import { AMMO, GUNS, HEARTS, STARTER, statsOf } from './shared/arcade-gear.js';
import { findServer } from './server-url.js';
import { inApp, storeButtons } from './stores.js';
import { createChapters } from './arcade-chapters.js';
import { CAST, STORY, rolesOf, wonLevel } from './shared/arcade-story.js';
import { BRICKS, BUILDS, CROWN, DIRS, DT, EMOTES, LEVELS, MAPS, MODES, SEATS, SIEGE, TEAMS, TIDE, angleTo, buildCell, canBuild, colorOf, comesBack, createGrid, isBox, isCrown, isSiege, landings, mapsFor, move, pointsOf, ranking, seatsOf, seconds, sidesLeft, siegeLead, sizeOf, teamOf, tideNow, tideOf, unpack, unpackBoard } from './shared/arcade.js';

// The site shows this page in a frame at /mini-games. Game links point there, not here.
const page = window.parent;
if (page === window) location.replace(`/mini-games${location.hash}`);

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const icon = (name, size = 96) => { const c = el('canvas', { width: size, height: size }); c.setAttribute('aria-hidden', 'true'); drawIcon(c, name); return c; };

const inTeams = () => lobby?.mode === 'teams';
const paint = (i) => colorOf(i, inTeams());
const avatar = (i, size = 64, teams = inTeams()) => { const c = el('canvas', { width: size, height: size, className: 'avatar' }); c.setAttribute('aria-hidden', 'true'); drawAvatar(c, i, teams, tale()?.roles[i]?.hat); return c; };
/** The level of the story we are in: what arcade-story.js says about it, and who plays in which seat. */
let taleNow = null;
function tale() {
  if (taleNow?.id !== lobby?.story) { const level = STORY.find((l) => l.id === lobby?.story); taleNow = level ? { ...level, roles: rolesOf(level) } : null; }
  return taleNow;
}

const WALK = ['up', 'left', 'down', 'right'];
const walkKeys = () => [0, 1].map((n) => WALK.map((a) => options.keys[a][n])).filter((set) => set.every(Boolean)).map((set) => set.map(keyName).join(' ')).join(' or ') || WALK.map(firstKey).join(' ');
const shortHelp = () => (touch ? 'Drag on the left to walk. Drag the round button to aim, let go to shoot\nBreak boxes for bricks, tap a button to build' : `${walkKeys()}: walk · hold the mouse button to aim, let go to shoot\nBreak boxes for bricks · right click builds a wall · ${keysOf('roof')} builds a roof`);
/** What each key or touch does, for the help page. */
const help = () => (touch
  ? [['Walk', 'Drag on the left'], ['Aim', 'Drag the round button'], ['Shoot', 'Let go'], ['Do not shoot', 'Back to the middle, then let go'], ['Wall', 'Tap: in front of you'], ['Roof', 'Tap: over yourself'], ['Turret', 'Tap: in front of you']]
  : [['Walk', `${walkKeys()}, two at once for diagonal`], ['Aim', `Hold the mouse button, or ${keysOf('fire')}, and point`], ['Shoot', 'Let go'], ['Do not shoot', 'Right click while you aim'], ['Wall', `Right click, or ${keysOf('wall')}`], ['Roof', keysOf('roof')], ['Turret', keysOf('turret')], ...(inApp ? [['Chat', keysOf('chat')], ['Emotes', EMOTES.map((_, i) => firstKey(`emote${i + 1}`)).join(' ')]] : [])]);

let ws = null;
let seat = -1;
let lobby = null;
let board = null; // { map, size, top, grid, walls, roofs } from the server
let game = null; // the newest state, with our own newest steps already added
const flow = createFlow(); // moves the others smoothly
let sent = 0;
let waiting = []; // our inputs that the server has not used yet
let stride = { x: 0, y: 0 }; // our newest step, so drawing can go smoothly between two ticks
const slip = { x: 0, y: 0 }; // where we are drawn minus where we are, fading out
let aim = null; // while we aim: { from: 'mouse', 'key' or 'pad', x, y in cells, or dx, dy from us }
let mouse = null; // where the mouse is on the page
let shotAt = -1e9; // when we last shot, because the server's news about it comes later
let kicks = []; // per seat: when their weapon last went off
let outSince = []; // when each player went out, for the little farewell
let effects = []; // see drawBoard
let emotes = []; // per seat: { text, at }
let shake = 0;
let towerHits = []; // per team: when their tower was last hit
let warnedAt = -1e9;
let crownAt = -1e9; // when we last said who has the crown

// ---------- screens ----------

let gameTrack = null;
function music() {
  const ours = options.track === 'random' ? gameTrack : options.track;
  if (!$('notice').hidden) playMusic(null);
  else if ($('game').hidden) { playMusic(options.lobbyMusic ? LOBBY_TRACK : null); nextMusic(ours); }
  else playMusic(ours);
}
function newTrack() {
  const others = Object.keys(TRACKS).filter((t) => t !== LOBBY_TRACK && t !== gameTrack);
  gameTrack = others[Math.floor(Math.random() * others.length)];
}
newTrack();

function show(id) {
  document.body.classList.toggle('alone', id === 'game' && !!tale()); // nobody to chat with in the story
  for (const s of ['front', 'story', 'scene', 'lobby', 'results', 'notice']) $(s).hidden = s !== id;
  $('game').hidden = id !== 'game';
  $('touch').hidden = !touch || id !== 'game';
  $('cabinet').hidden = id !== 'game';
  const spot = $(id).querySelector('.chatSpot'); // there is one chat, and it goes along
  if (spot && $('chat').parentElement !== spot) {
    const writing = id !== 'game' && document.activeElement === $('text');
    spot.append($('chat'));
    $('chat').classList.remove('open');
    if (writing) $('text').focus();
    toEnd();
  }
  music();
  askLive();
}

function notice(text, back = true) {
  $('noticeText').textContent = text;
  $('back').hidden = !back;
  show('notice');
}

/** Out of the room we are in, if any, without choosing what to show next. */
function quit() {
  const old = ws;
  ws = null;
  old?.close();
  seat = -1;
  lobby = board = game = null;
  keys.length = 0;
  endAim(false);
  hurryMusic(false);
  page.history.replaceState(page.history.state, '', page.location.pathname);
}
function leave() { quit(); show('front'); if (inApp) setTimeout(askGear, 400); } // whoever was out already is paid when they leave
$('back').onclick = leave;
$('quit').onclick = leave;
document.querySelectorAll('.leave').forEach((b) => { b.onclick = leave; });

/** The game alone on the whole screen. The browser's own Esc leaves it again. */
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(sideways, () => tell('This browser does not allow full screen'));
}
/** Phones let a page choose how it is held only in full screen, and an iPhone never does. */
const sideways = () => { if (touch) screen.orientation?.lock?.('landscape').catch(() => {}); };
$('turnIt').hidden = !document.fullscreenEnabled || !screen.orientation?.lock;
$('turnIt').onclick = () => { if (document.fullscreenElement) sideways(); else toggleFull(); };
document.querySelectorAll('.full').forEach((b) => { b.hidden = !document.fullscreenEnabled; b.onclick = () => { b.blur(); toggleFull(); }; });
addEventListener('fullscreenchange', () => {
  const on = !!document.fullscreenElement;
  document.querySelectorAll('.full').forEach((b) => { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); b.title = on ? 'Leave full screen' : 'Full screen'; });
});

// ---------- connection ----------

const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
const codeInLink = () => (page.location.hash.startsWith('#arcade-') ? page.location.hash.slice(8) : '');
const myName = () => store(localStorage, 'arcade:name') ?? '';

/** Into another room: { t: 'arcade' } makes one, 'arcadeJoin' takes one by its code and 'arcadeQueue' finds one. */
function enter(first) {
  wakeSound();
  quit();
  connect(first);
}

let attempt = 0;
async function connect(first) {
  attempt += 1;
  const mine = attempt;
  let url = null;
  try { url = await findServer(); } catch { /* handled below */ }
  if (mine !== attempt) return; // a newer click took over
  if (!url) { notice('The game server is not available right now.'); return; }
  const socket = new WebSocket(url);
  ws = socket;
  let refused = false;
  setTimeout(() => { if (ws === socket && !lobby && !refused) notice('Connecting…'); }, 600);
  socket.onopen = () => socket.send(JSON.stringify({ name: myName(), key: inApp ? playerKey() : undefined, ...first }));
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.t === 'arcadeState') onState(msg);
    else if (msg.t === 'arcadeGrid') board = unpackBoard(msg);
    else if (msg.t === 'arcadeRoom') {
      seat = msg.seat;
      sent = 0;
      waiting = [];
      store(sessionStorage, `arcade:${msg.code}`, msg.token);
      page.history.replaceState(page.history.state, '', `#arcade-${msg.code}`);
      $('link').value = page.location.href;
      window.focus();
    } else if (msg.t === 'arcadeLobby') onLobby(msg);
    else if (msg.t === 'arcadeChat') onChat(msg);
    else if (msg.t === 'arcadePay') onPay(msg);
    else if (msg.t === 'arcadeEmote') onEmote(msg);
    else if (msg.t === 'arcadeTyping') onTyping(msg);
    else if (msg.t === 'error') { refused = true; notice(msg.message); }
  };
  socket.onclose = (e) => {
    if (ws !== socket || refused) return;
    if (e.code === 4000) { notice('This game was opened in another window.'); return; }
    const code = codeInLink();
    if (!code || seat < 0) { notice('Could not reach the server.'); return; }
    if (lobby?.phase === 'play') big('Reconnecting…', true);
    else notice('Connection lost. Trying to get back in…', false);
    setTimeout(() => { if (ws === socket) connect({ t: 'arcadeJoin', code, token: store(sessionStorage, `arcade:${code}`) }); }, 800);
  };
}

// ---------- the front page: a quick match or a room ----------

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
$('queues').append(...Object.entries(MODES).map(([mode, { name, about }]) => {
  const teams = mode === 'teams';
  const faces = { solo: [2], crown: [3], teams: [0, 1, 3, 4] }[mode].map((i) => avatar(i, 112, teams));
  if (mode === 'crown') faces.push(icon('crown', 112));
  const b = el('button', {}, el('span', { className: 'faces' }, ...faces), el('b', { textContent: name }), el('span', { textContent: about }), el('small'));
  b.dataset.mode = mode;
  b.onclick = () => enter({ t: 'arcadeQueue', mode });
  return b;
}));
$('create').onclick = () => enter({ t: 'arcade', open: true });

document.body.classList.toggle('demo', !inApp);
if (!inApp) {
  $('demo').hidden = document.querySelector('.more').hidden = false;
  $('playDemo').onclick = () => enter({ t: 'arcade', demo: true });
  document.querySelectorAll('.stores').forEach((box) => box.append(...storeButtons()));
  $('fullGame').append(...['Online matches and rooms with friends', `${Object.keys(MODES).length} kinds of game: ${Object.values(MODES).map((m) => m.name).join(', ')}`, `${Object.keys(MAPS).length} maps, ${Object.keys(GUNS).length} weapons and ${Object.keys(AMMO).length} kinds of ammo`].map((textContent) => el('li', { textContent })));
  document.querySelector('.more span').textContent = `The phone game has ${Object.keys(MAPS).length} maps, ${Object.keys(GUNS).length} weapons, teams and your friends in it.`;
}

const LIVE_MS = 4000;
let liveTimer = null;
const wantsLive = () => inApp && !$('front').hidden || (!$('lobby').hidden && !!lobby?.queue);
/** Asks how busy it is, now and then, but only while that shows. */
async function askLive() {
  clearTimeout(liveTimer);
  if (!wantsLive()) return;
  liveTimer = setTimeout(askLive, LIVE_MS);
  if (document.hidden) return;
  let live = null;
  try {
    const url = await findServer();
    const res = await fetch(url.replace(/^ws/, 'http').replace(/ws$/, 'arcade'), { signal: AbortSignal.timeout(LIVE_MS) });
    if (res.ok) live = await res.json();
  } catch { /* shown below */ }
  showLive(live);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) askLive(); });

function showLive(live) {
  for (const p of document.querySelectorAll('.live')) {
    p.classList.toggle('off', !live);
    p.replaceChildren(...(live ? [el('span', { textContent: `${count(live.players, 'player')} online` }), el('span', { textContent: count(live.rooms, 'active room') })] : [el('span', { textContent: 'The game server does not answer. Trying again…' })]));
  }
  for (const b of $('queues').children) {
    const n = live?.waiting[b.dataset.mode] ?? 0;
    b.lastChild.textContent = n ? `${n} waiting now` : '';
  }
  const open = live?.open ?? [];
  when('rooms', JSON.stringify(open), (list) => list.replaceChildren(...(open.length ? open.map((r) => {
    const join = el('button', { textContent: 'Join', onclick: () => enter({ t: 'arcadeJoin', code: r.code }) });
    join.setAttribute('aria-label', `Join the room of ${r.host}`);
    const facts = [MODES[r.mode]?.name, MAPS[r.map]?.name ?? 'Surprise map', r.playing && 'Game is on'].filter(Boolean).join(' · ');
    return el('li', {}, el('div', {}, el('b', { textContent: `${r.host}’s room` }), el('small', { textContent: facts })), el('span', { textContent: `${r.people}/${seatsOf(r.mode)}`, title: `${r.people} of ${seatsOf(r.mode)} players` }), join);
  }) : [el('li', { className: 'none', textContent: 'No open rooms right now. Create one and invite friends.' })])));
}

let startsAt = 0; // when the queue starts, on our clock
function showQueue() {
  if ($('lobby').hidden || !lobby?.queue) return;
  const left = Math.max(0, startsAt - performance.now());
  setText($('queueClock').firstChild, String(Math.ceil(left / 1000)));
  $('queueClock').style.setProperty('--k', String(Math.min(1, left / 20_000)));
}
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
setInterval(showQueue, 200);

// ---------- lobby ----------

const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`; // six at most
const nameOf = (i) => lobby.players[i]?.name ?? `Player ${i + 1}`;

function radios(box, group, entries, picture, onPick) {
  box.append(...Object.entries(entries).map(([key, { name, about, tag }]) => {
    const input = el('input', { type: 'radio', name: group, value: key });
    input.onchange = () => onPick(key);
    return el('label', { title: about }, input, picture(key), el('span', {}, el('b', { textContent: name }), tag ? el('i', { textContent: tag }) : ''));
  }));
}
/** What a map looks like from above. */
function picture(map) {
  const c = el('canvas', { width: 300, height: 300 });
  c.setAttribute('aria-hidden', 'true');
  let n = 7;
  const dice = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; // the same picture every time
  const size = sizeOf(map);
  const ctx = c.getContext('2d');
  ctx.scale(300 / size, 300 / size);
  drawBoard(ctx, { map, size, grid: createGrid(map, dice) }, 300 / size);
  return c;
}
radios($('maps'), 'map', MAPS, picture, (map) => send({ t: 'map', map }));
const chapters = inApp ? createChapters({ show, enter, quit, picture }) : null;
$('anyMap').onchange = () => send({ t: 'map', map: 'random' });
const nameBox = el('input', { id: 'name', maxLength: 14, autocomplete: 'off', spellcheck: false, title: 'Change your name' });
nameBox.setAttribute('aria-label', 'Your name');
const cost = (what) => `${BUILDS[what].cost} ${BUILDS[what].cost === 1 ? 'brick' : 'bricks'}`;
const BUILD_HELP = { wall: { name: `Wall, ${cost('wall')}`, about: `Takes ${BUILDS.wall.hits} hits. Your team walks through` }, roof: { name: `Roof, ${cost('roof')}`, about: 'Stops one shot from above. Also fits on your tower' }, turret: { name: `Turret, ${cost('turret')}`, about: `Shoots at rivals by itself. Takes ${BUILDS.turret.hits} hits, one for each player` } };
$('guide').append(...Object.entries({ ...(inApp ? { ...GUNS, ...AMMO } : { [STARTER]: GUNS[STARTER] }), ...BUILD_HELP }).map(([key, { name, about }]) => el('li', {}, icon(key), el('span', {}, el('b', { textContent: name }), `${about}.`))));
document.querySelectorAll('.crew').forEach((crew) => crew.append(...[1, 0, 2].map((i) => avatar(i, 128))));
$('modes').append(...Object.entries(MODES).map(([mode, { name, about }]) => el('label', { title: about }, el('input', { type: 'radio', name: 'mode', value: mode, onchange: () => send({ t: 'mode', mode }) }), el('span', { textContent: name.split(' ')[0] }))));
$('swap').onclick = () => send({ t: 'team' });
$('openRoom').firstChild.onchange = (e) => send({ t: 'open', on: e.target.checked });

const saveName = (name) => { // the server cleans it and sends it back
  store(localStorage, 'arcade:name', name); nameBox.value = $('yourName').value = name; send({ t: 'name', name }); };
const buildButtons = [...document.querySelectorAll('[data-build]')];
for (const b of buildButtons) {
  const what = b.dataset.build;
  drawIcon(b.querySelector('canvas'), what);
  b.setAttribute('aria-label', `Build a ${what} for ${cost(what)}`);
  b.title = `${BUILD_HELP[what].name}. ${BUILD_HELP[what].about}`;
  b.onclick = () => { b.blur(); askBuild(what, false); };
}
drawIcon($('bricks').firstChild, 'brick');
/** Puts the chosen keys and switches everywhere they show. */
function useOptions() {
  $('keys').replaceChildren(...help().flatMap(([what, how]) => [el('dt', { textContent: what }), el('dd', { textContent: how })]));
  $('talk').querySelector('kbd').textContent = firstKey('chat');
  for (const b of buildButtons) b.querySelector('kbd').textContent = firstKey(b.dataset.build);
  EMOTES.forEach((_, i) => { $('emotes').children[i].querySelector('kbd').textContent = firstKey(`emote${i + 1}`); });
  $('text').placeholder = touch || !options.keys.chat.some(Boolean) ? 'Write a message' : `Write a message (${firstKey('chat')})`;
  document.body.classList.toggle('lefty', options.lefty);
  keys.length = 0;
}
onSettings((key) => { useOptions(); if (key === 'lobbyMusic') music(); }, music);
document.querySelectorAll('.openSettings').forEach((b) => { b.onclick = () => { b.blur(); keys.length = 0; $('yourName').value = lobby?.players[seat]?.name ?? myName(); openSettings(); }; });

const levelName = (level) => LEVELS[level]?.name ?? 'Random';
/** One card per seat. Your own holds your name to edit; the host can click those without a person. */
function showPlayers({ players, host: leader }, host) {
  const list = $('players');
  while (list.children.length < SEATS) list.append(el('li'));
  const size = seatsOf(lobby.mode);
  [...list.children].forEach((li, i) => { li.hidden = i >= size; });
  players.slice(0, size).forEach((p, i) => {
    const old = list.children[i];
    if (i === seat && old.contains(nameBox) && document.activeElement === nameBox) return; // do not take the name away while they write it
    if (host && (!p || p.bot)) { // the button stays the same one, so quick clicks all count
      const b = old.querySelector('.slot') ?? el('button', { className: 'slot', onclick: () => send({ t: 'slot', seat: i }) });
      b.replaceChildren(...(p ? [avatar(i, 112), el('span', { textContent: p.name }), el('small', { className: p.level, textContent: levelName(p.level) })] : [el('span', { textContent: '+ Bot' })]));
      b.setAttribute('aria-label', p ? `${p.name}, bot, ${levelName(p.level)}. Change level or remove` : `Add a bot to slot ${i + 1}`);
      old.className = p ? 'slotted' : 'slotted free';
      if (b.parentNode !== old) old.replaceChildren(b);
      return;
    }
    const li = el('li', { className: !p ? 'free' : i === seat ? 'me' : p.bot ? 'bot' : '' });
    li.style.setProperty('--color', paint(i));
    if (!p) { li.textContent = lobby.queue ? 'Searching…' : 'Free'; old.replaceWith(li); return; }
    li.append(avatar(i, 112), i === seat ? nameBox : el('span', { textContent: p.name, title: p.name }));
    if (i === seat) nameBox.value = p.name;
    const state = p.bot ? `Bot · ${levelName(p.level)}` : [i === leader && 'Host', p.ready && 'Ready ✓', p.wins && `${p.wins} ${p.wins === 1 ? 'win' : 'wins'}`].filter(Boolean).join(' · ');
    li.append(el('small', { className: p.ready ? 'yes' : '', textContent: state }));
    if (p.gun) { const c = icon(p.gun, 72); c.title = `Carries: ${GUNS[p.gun].name}`; li.append(c, el('i', { textContent: p.rank, title: `Level ${p.rank}` })); }
    old.replaceWith(li);
  });
}

function onLobby(msg) {
  const before = lobby;
  lobby = msg;
  const host = !msg.queue && msg.host === seat;
  if (msg.phase === 'play') {
    if (before?.phase !== 'play') {
      Object.assign(slip, { x: 0, y: 0 });
      game = null;
      flow.clear();
      waiting = [];
      endAim(false);
      shotAt = -1e9;
      kicks = [];
      $('pay').hidden = true;
      outSince = [];
      effects = [];
      emotes = [];
      talks = [];
      towerHits = [];
      warnedAt = crownAt = -1e9;
      buildWish = null;
      hurryMusic(false);
      tips = null;
      $('news').replaceChildren();
      document.activeElement?.blur(); // so Space aims instead of pressing a button
    }
    show('game');
    return;
  }

  if (msg.story) {
    if (before?.phase === 'play' && msg.result) { newTrack(); chapters?.end(msg.result); }
    return;
  }
  const fits = mapsFor(msg.mode);
  $('maps').classList.toggle('few', fits.length < 3);
  for (const label of $('maps').querySelectorAll('label')) label.hidden = !fits.includes(label.querySelector('input').value);
  for (const input of document.querySelectorAll('[name=map]')) { input.checked = input.value === msg.map; input.disabled = !host; }
  $('mapAbout').textContent = msg.map === 'random' ? 'A different map each game' : MAPS[msg.map].about;
  $('lobby').classList.toggle('queue', !!msg.queue);
  $('mapNote').textContent = host ? '' : `${nameOf(msg.host)} picks`;
  $('slotHelp').hidden = !host;
  $('players').classList.toggle('teams', inTeams());
  for (const input of document.querySelectorAll('[name=mode]')) { input.checked = input.value === msg.mode; input.disabled = !host; }
  $('openRoom').hidden = !host;
  $('openRoom').firstChild.checked = !!msg.open;
  $('swap').hidden = !inTeams();
  $('roomTools').hidden = !host && !inTeams();
  showPlayers(msg.queue ? { ...msg, host: -1 } : msg, host);

  const here = msg.players.flatMap((p, i) => (p ? [i] : []));
  if (msg.queue) {
    startsAt = performance.now() + (msg.left ?? 0);
    $('queueTitle').textContent = inTeams() ? 'Finding teams' : `Finding players for ${MODES[msg.mode].name}`;
    $('queueText').textContent = here.length === seatsOf(msg.mode) ? 'Everyone is here. Get ready!' : `${here.length} of ${seatsOf(msg.mode)} here. Bots take the empty places.`;
  }
  const enough = new Set(here.map((i) => (inTeams() ? teamOf(i) : i))).size > 1;
  $('start').hidden = !host;
  $('rematch').hidden = !host && !msg.queue;
  $('again').hidden = !!msg.queue;
  $('start').disabled = !enough;
  $('rematch').disabled = !enough && !msg.queue;
  $('start').textContent = enough ? 'Start game' : here.length > 1 ? 'Each team needs a player or bot' : 'Add a bot or invite a friend';
  document.querySelectorAll('.ready').forEach((b) => {
    const on = !!msg.players[seat]?.ready;
    b.hidden = host || (msg.queue && b.closest('#results') !== null);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? `Ready ✓ Waiting for ${msg.queue ? 'the others' : nameOf(msg.host)}` : msg.queue && here.length === 1 ? 'Start now with bots' : 'I am ready';
    b.onclick = () => send({ t: 'ready', on: !on });
  });

  if (before?.phase === 'play' && msg.result) {
    $('results').classList.remove('tale');
    newTrack();
    hurryMusic(false);
    const { winner, order, team = -1, teams } = msg.result;
    const mine = order.find((o) => o.seat === seat);
    const mySide = mine ? teamOf(seat) : -1;
    const steps = order.filter((o) => o.place === 1).length > 3 ? [] : order.slice(0, 3); // too many winners for three steps
    const kos = (o) => [o.points !== undefined && `${o.points} ${o.points === 1 ? 'second' : 'seconds'}`, o.kos && `${o.kos} ${o.kos === 1 ? 'knockout' : 'knockouts'}`].filter(Boolean).join(' · ');
    const entry = (o, className, ...children) => { const li = el('li', { className }, ...children); li.style.setProperty('--color', paint(o.seat)); return li; };
    $('podium').replaceChildren(...steps.map((o) => entry(o, `place${o.place}${o.seat === seat ? ' me' : ''}`, avatar(o.seat, 160), el('b', { textContent: o.name, title: o.name }), el('div', {}, el('strong', { textContent: o.place }), el('small', { textContent: kos(o) })))));
    $('resultList').replaceChildren(...order.slice(steps.length).map((o) => entry(o, o.seat === seat ? 'me' : '', `${o.place}. ${o.name}`, el('span', { textContent: kos(o) }))));
    $('resultTitle').textContent = teams ? (team < 0 ? 'It is a draw' : team === mySide ? 'Your team wins!' : `${TEAMS[team].name} wins`) : winner === seat ? 'You win!' : mine?.place > 1 ? `You came ${nth(mine.place)}` : winner < 0 ? 'It is a draw' : `${order[0].name} wins`;
    keys.length = 0;
    openFaces(false);
    play((teams ? team >= 0 && team === mySide : winner === seat) ? 'win' : 'lose');
    show('results');
  } else if (!before || $('results').hidden) show('lobby');
}
/** Gold and experience after a game. It arrives just before the results do. */
function onPay({ gold, xp, level, before, profile }) {
  const news = level > before ? unlocked(before, level) : [];
  $('payText').replaceChildren(`+${gold} gold · +${xp} XP`, ...(level > before ? [el('em', { textContent: `You are level ${level} now!${news.length ? ` New in the shop: ${news.join(' and ')}` : ''}` })] : []));
  $('pay').hidden = false;
  setGear(profile);
  if (gold) setTimeout(() => play('coins'), 900);
  if (level > before) setTimeout(() => play('level'), 1000);
}
onGear(() => { if (lobby?.phase === 'lobby' && !lobby.done) send({ t: 'kit' }); });
$('rematch').onclick = () => { play('start'); if (lobby?.queue) enter({ t: 'arcadeQueue', mode: lobby.mode }); else send({ t: 'start' }); };
$('again').onclick = () => { show('lobby'); toEnd(); };
$('start').onclick = () => { wakeSound(); play('start'); send({ t: 'start' }); };
nameBox.onchange = () => saveName(nameBox.value);
nameBox.onkeydown = (e) => { if (e.key === 'Enter') nameBox.blur(); };
document.querySelectorAll('.openHowto').forEach((b) => { b.onclick = () => { useOptions(); openSheet($('howto')); }; });
$('heartCount').textContent = HEARTS;
$('tideHelp').textContent = `After ${TIDE.start} seconds the tide comes in from the sides. When time is up, most knockouts wins.`;
$('siegeHelp').textContent = `Destroy the water tower of the other team. It has ${SIEGE.hearts} hearts. Whoever is knocked out comes back after ${SIEGE.back} seconds. After ${SIEGE.rush / 60} minutes towers lose double. Break the chest in the middle for bricks, and gold for your whole team.`;
$('crownHelp').textContent = `Get to the red carpet in the middle and stay there. The first to wear the crown for ${CROWN.points} seconds wins. You lose it when you leave or are knocked out, and come back after ${CROWN.back} seconds.`;
$('buildHelp').textContent = `You carry up to ${BRICKS.most}. Boxes with iron bands take three hits, and boxes grow back.`;
$('yourName').onchange = () => saveName($('yourName').value);
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied ✓'; } catch { $('link').hidden = false; $('link').select(); $('copy').textContent = 'Copy it below'; }
  setTimeout(() => { $('copy').textContent = 'Copy invite link'; }, 2000);
};

// ---------- chat ----------

const QUICK = ['Hi! 👋', 'Ready?', 'Nice one! 👏', 'Good game', 'One more?'];
const FRESH_MS = 9000; // how long a line stays on the board during a game
let lastLine = null; // lines of one person shortly after each other stay together
let talks = []; // per seat: { text, at }
const typing = new Map(); // seat: when we last heard that they write
const clock = (at) => (at ? new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

function toEnd() { $('lines').scrollTop = $('lines').scrollHeight; $('newer').hidden = true; }
const atEnd = () => $('lines').scrollHeight - $('lines').scrollTop - $('lines').clientHeight < 40;

function lineOf(l) {
  if (l.name === undefined) {
    lastLine = null;
    return el('li', { className: 'room', textContent: l.text, title: clock(l.at) });
  }
  const goesOn = lastLine?.seat === l.seat && lastLine.name === l.name && (l.at ?? 0) - (lastLine.at ?? 0) < 60_000;
  lastLine = l;
  const li = el('li', { className: `msg${l.seat === seat ? ' mine' : ''}${goesOn ? ' more' : ''}` },
    avatar(l.seat),
    el('b', {}, l.name, el('time', { textContent: clock(l.at) })),
    el('span', { textContent: l.text }));
  li.style.setProperty('--color', paint(l.seat));
  return li;
}

function onChat({ lines, all }) {
  const list = $('lines');
  const follow = all || atEnd(); // do not jump away from what someone reads
  if (all) { list.replaceChildren(); lastLine = null; }
  for (const l of lines) {
    const li = lineOf(l);
    if (all) li.classList.add('old');
    else setTimeout(() => li.classList.add('old'), FRESH_MS);
    list.append(li);
    if (l.seat === undefined || all) continue;
    typing.delete(l.seat);
    const letters = [...l.text];
    talks[l.seat] = { text: letters.length > 26 ? `${letters.slice(0, 25).join('')}…` : l.text, at: performance.now() };
    if (l.seat !== seat && options.messages) play('message');
  }
  while (list.children.length > 200) list.firstChild.remove();
  showTyping();
  if (follow || lines.some((l) => l.seat === seat)) toEnd();
  else $('newer').hidden = false;
}

function showTyping() {
  const now = performance.now();
  const names = [...typing].filter(([i, at]) => now - at < 3000 && lobby?.players[i]).map(([i]) => nameOf(i));
  $('typing').textContent = names.length > 2 ? 'Several people are writing…' : names.length ? `${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} writing…` : '';
}
function onTyping({ seat: who }) {
  typing.set(who, performance.now());
  showTyping();
  setTimeout(showTyping, 3100);
}

/** During a game the chat is only a few lines until you write. */
function openChat(open) {
  $('chat').classList.toggle('open', open);
  if (open) { keys.length = 0; $('text').focus(); } else if (document.activeElement === $('text')) $('text').blur();
  toEnd();
}
const say = (text) => { if (text.trim()) send({ t: 'chat', text }); };
let lastTyped = 0;
$('text').oninput = () => {
  const left = 140 - $('text').value.length;
  $('left140').textContent = left < 30 ? left : '';
  if (!$('text').value || performance.now() - lastTyped < 1500) return;
  lastTyped = performance.now();
  send({ t: 'typing' });
};
$('say').onsubmit = (e) => {
  e.preventDefault();
  say($('text').value);
  $('text').value = $('left140').textContent = '';
  lastTyped = 0;
  if (!$('game').hidden) openChat(false);
};
$('text').onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); openChat(false); } };
$('chat').addEventListener('focusout', (e) => { if (!$('game').hidden && !$('chat').contains(e.relatedTarget)) openChat(false); });
$('lines').onscroll = () => { if (atEnd()) $('newer').hidden = true; };
$('newer').onclick = toEnd;
$('talk').onclick = () => openChat(true);
$('quick').append(...QUICK.map((text) => { const b = el('button', { type: 'button', textContent: text }); b.onclick = () => { say(text); if (!$('game').hidden) openChat(false); }; return b; }));

// ---------- state ----------

/**
 * The server decides, but its news is always a little old. For our own player we take the
 * server's place and walk our newest steps again. The others are drawn slightly in the past.
 */
function onState(msg) {
  if (!board) return;
  const fresh = Object.assign(unpack(msg), board, { teams: inTeams(), at: performance.now() });
  const before = game;
  const drawn = before?.players[seat] && { x: before.players[seat].x + slip.x, y: before.players[seat].y + slip.y };
  game = fresh;
  waiting = waiting.filter((w) => w.n > msg.acks[seat]);
  const me = fresh.players[seat];
  if (me?.alive) {
    if (fresh.tick >= 0) for (const { input } of waiting) move(fresh, me, input.dir, input.also);
    if (drawn) Object.assign(slip, { x: drawn.x - me.x, y: drawn.y - me.y });
    if (Math.hypot(slip.x, slip.y) > 1.5) Object.assign(slip, { x: 0, y: 0 });
  }
  flow.push(fresh, fresh.at);
  if (before) notices(before, fresh);
}

const add = (e) => { if (effects.length < 260) effects.push({ age: 0, ...e }); };
/** Bits fly out of the middle of a cell. */
function scatter(x, y, colors, count, speed, life = 0.55) {
  if (!options.bits) return;
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.6);
    add({ x: x + 0.5, y: y + 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.6, size: 0.1 + Math.random() * 0.12, color: colors[i % colors.length], life: life * (0.7 + Math.random() * 0.5) });
  }
}
function tell(text) {
  const li = el('li', { textContent: text });
  $('news').append(li);
  while ($('news').children.length > 3) $('news').firstChild.remove();
  setTimeout(() => li.remove(), 5000);
}
function notices(a, b) {
  for (let i = 0; i < b.grid.length; i += 1) {
    if (isBox(a.grid[i]) && a.grid[i] !== b.grid[i] && b.grid[i] !== '~') scatter(i % b.size, Math.floor(i / b.size), debris(b.map), isBox(b.grid[i]) ? 3 : 7, 2.6);
  }
  const side = (x) => (x / (b.size - 1)) * 2 - 1; // where on the board, for the ears
  const known = new Set(a.shots.map((o) => o.id));
  const flying = new Set(b.shots.map((o) => o.id));
  const mine = b.players[seat];
  for (const o of b.shots) {
    if (known.has(o.id)) continue;
    if (o.hop) { play('bounce', side(o.fx)); continue; }
    if (o.owner === seat) continue; // seen and heard when we let go
    muzzle(o.turret ? -1 : o.owner, o.fx, o.fy, o, side(o.fx));
  }
  for (const o of a.shots) {
    if (flying.has(o.id)) continue; // still in the air, or else it has come down
    scatter(o.x, o.y, o.cold ? ['#d8f6ff', '#ffffff', '#8fd9ff'] : ['#7fd4ff', '#ffffff', '#2f9bff'], o.round ? 26 : 12, o.round ? 5.5 : 4);
    play('splash', side(o.x));
    if (mine?.alive && options.shake) shake = Math.max(shake, (o.round ? 8 : 4) - Math.hypot(mine.x - o.x, mine.y - o.y));
  }
  for (const list of ['walls', 'roofs']) {
    for (const i of new Set([...a[list].keys(), ...b[list].keys()])) {
      const [was, is] = [a[list].get(i)?.hits ?? 0, b[list].get(i)?.hits ?? 0];
      if (was === is || b.grid[i] === '~') continue;
      const [x, y] = [i % b.size, Math.floor(i / b.size)];
      scatter(x, y, is > was ? ['#ffffff', '#e8d9c4'] : ['#d9704a', '#8f3d25', '#f08a5c'], is ? 5 : 11, is > was ? 1.6 : 3);
      play(is > was ? 'build' : 'crack', side(x));
    }
  }
  if (a.chest !== b.chest) {
    const middle = (b.size - 1) / 2;
    if (!a.chest) { tell('A chest is in the middle!'); play('coins'); }
    else if (b.chest) { scatter(middle, middle, ['#ffd23f', '#c07a3e'], 5, 2.4); play('crack', 0); }
    else {
      scatter(middle, middle, ['#ffd23f', '#fff3b0', '#ffb52e'], 45, 6, 1.2);
      play('coins');
      const team = b.chests.findIndex((n, i) => n > a.chests[i]);
      if (team >= 0) tell(`${mine && team === teamOf(seat) ? 'Your team' : TEAMS[team].name} opened the chest!`);
    }
  }
  if (b.crown && b.crown.king !== a.crown.king) {
    const { king } = b.crown;
    if (king === seat || (king >= 0 && b.at - crownAt > 2500)) { crownAt = b.at; tell(king === seat ? 'You wear the crown!' : `${nameOf(king)} wears the crown`); play('crown'); }
  }
  b.cores?.forEach((core, team) => {
    const lost = a.cores[team].hearts - core.hearts;
    if (lost <= 0) return;
    towerHits[team] = b.at;
    const y = team === b.top ? 1 : b.size - 2;
    add({ x: b.size / 2, y: y - 0.6, text: `−${lost}`, color: '#ffffff', life: 0.9 });
    scatter((b.size - 1) / 2, y, ['#7fd4ff', '#ffffff', '#a3aec6'], core.hearts ? 8 : 60, core.hearts ? 3 : 8, core.hearts ? 0.55 : 1.4);
    play('tower', 0);
    if (!core.hearts && options.shake) shake = 14;
    if (mine && team === teamOf(seat) && b.at - warnedAt > 9000) { warnedAt = b.at; tell('Your tower is under attack!'); }
  });
  const old = a.players[seat];
  if (mine?.alive && old?.alive && mine.bricks > old.bricks) { play('brick'); add({ x: mine.x + 0.5, y: mine.y - 0.4, text: '+1 brick', color: '#ffc27d', life: 0.8 }); }
  if (mine?.alive && old && !old.alive) play('back');
  const broken = [...b.grid].findIndex((c, i) => isBox(a.grid[i]) && a.grid[i] !== c && c !== '~');
  if (broken >= 0) play('crack', side(broken % b.size));
  b.players.forEach((p, i) => {
    const old = a.players[i];
    if (!p || !old?.alive || p.alive) return;
    outSince[i] = b.at;
    scatter(old.x, old.y, [paint(i), '#ffffff'], 22, 4.5, 0.8);
    if (p.by === seat && i !== seat) add({ x: old.x + 0.5, y: old.y, text: 'Knockout!', color: '#ffd23f', life: 1.4 });
    if (i === seat) shake = options.shake ? 9 : 0;
    const text = p.by < 0 ? `The tide took ${nameOf(i)}` : p.by === i ? `${nameOf(i)} got their own water` : `${nameOf(p.by)} got ${nameOf(i)}`;
    tell(text);
    play(i === seat ? 'out' : 'knockout', i === seat ? 0 : side(old.x));
  });
  b.players.forEach((p, i) => {
    const lost = (a.players[i]?.hearts ?? 0) - (p?.hearts ?? 0);
    if (lost < 0 && p.alive && a.players[i].alive) { add({ x: p.x + 0.5, y: p.y - 0.4, text: '+1 ♥', color: '#8df0a7', life: 1 }); return; }
    if (!p?.alive || lost <= 0) return;
    add({ x: p.x + 0.5, y: p.y - 0.4, text: `−${lost} ♥`, color: i === seat ? '#ff8d9a' : '#ffffff', life: 1 });
    if (i !== seat) return;
    play('hit');
    if (options.shake) shake = Math.max(shake, 7);
  });
  if (mine?.alive && !mine.load && a.players[seat]?.load) play('ready');
}
/** A weapon goes off: a kick, a puff and a sound. */
function muzzle(who, x, y, { rocket, roll, pierce }, pan) {
  if (who >= 0) kicks[who] = performance.now(); // a turret has no hands
  scatter(x, y, ['#ffffff', '#bfe9ff'], rocket ? 9 : 4, 2, 0.35);
  play(rocket ? 'rocket' : roll ? 'roll' : pierce ? 'mortar' : 'launch', pan);
}

function onEmote({ seat: who, i }) {
  emotes[who] = { text: EMOTES[i], at: performance.now() };
  if (lobby?.phase === 'play') play('emote');
}
const openFaces = (open) => { $('emotes').classList.toggle('open', open); $('faces').setAttribute('aria-expanded', String(open)); };
$('faces').onclick = () => { openFaces(!$('emotes').classList.contains('open')); $('faces').blur(); };
$('emotes').append(...EMOTES.map((text, i) => {
  const b = el('button', { type: 'button' }, text, el('kbd', { textContent: i + 1 }));
  b.setAttribute('aria-label', `Show ${text} to everyone`);
  b.onclick = () => { send({ t: 'emote', i }); b.blur(); openFaces(false); };
  return b;
}));

const BUTTON = { wall: 2, roof: 3, turret: 4 }; // as the server knows them
let spare = 0;
const playing = () => lobby?.phase === 'play' && !!game;
function advance(dt) {
  const me = game?.players[seat];
  if (!playing() || !me?.alive) return;
  spare = Math.min(spare + dt, 0.1);
  while (spare >= DT) {
    spare -= DT;
    stride = { x: 0, y: 0 };
    if (waiting.length > 40) continue; // the connection is stuck, so wait for the server
    const input = readInput();
    sent += 1;
    waiting.push({ n: sent, input });
    send({ t: 'act', n: sent, d: input.dir, e: input.also, b: input.build ? BUTTON[input.build] : input.fire, ...(input.aim && { x: Math.round(input.aim.x * 100) / 100, y: Math.round(input.aim.y * 100) / 100 }) });
    if (game.tick >= 0 && game.over === null) {
      const { x, y } = me;
      move(game, me, input.dir, input.also);
      stride = { x: me.x - x, y: me.y - y };
    }
  }
}

// ---------- input ----------

const WAYS = { up: 1, right: 2, down: 3, left: 4 }; // as in DIRS
const keys = []; // held down, newest last: { code, what }
let shootTo = null; // where to shoot with the next move
let stick = null;
let buildWish = null; // what to build with the next move: { what, to }

/** The place under the mouse, in cells. */
const mousePoint = () => (mouse && view.px ? { x: (mouse.x * view.dpr - view.x) / view.px - 0.5, y: (mouse.y * view.dpr - view.y) / view.px - 0.5 } : null);
/** Builds where the mouse points, or without it a wall in front of us and a roof above. */
function askBuild(what, pointed = true) {
  const me = game?.players[seat];
  if (!me?.alive || game.tick < 0 || game.over !== null) return;
  const to = pointed ? mousePoint() : null;
  if (canBuild(game, seat, what, ...buildCell(me, what, to))) { buildWish = { what, to }; return; }
  play('empty');
  const why = me.bricks < BUILDS[what].cost ? `Needs ${cost(what)}` : what === 'turret' && [...game.walls.values()].some((b) => b.turret && b.owner === seat) ? 'One turret at a time' : 'No room here';
  add({ x: me.x + 0.5, y: me.y - 0.4, text: why, color: '#ffc27d', life: 1 });
}

/** Where we aim, in cells. */
function aimPoint() {
  const me = game?.players[seat];
  if (!aim || !me) return null;
  if (aim.from === 'pad') return aim.dx === undefined ? null : { x: me.x + aim.dx, y: me.y + aim.dy };
  if (mouse && view.px) return mousePoint();
  const [dx, dy] = DIRS[me.dir]; // no mouse: straight ahead
  return { x: me.x + dx * 5, y: me.y + dy * 5 };
}
const loadLeft = () => {
  const me = game?.players[seat];
  if (!me) return 0;
  const all = statsOf(me).reload / DT;
  const ours = all - (performance.now() - shotAt) / 1000 / DT; // by our own clock, until the server's news counts
  return Math.max(0, performance.now() - shotAt < 400 ? ours : me.load - (performance.now() - game.at) / 1000 / DT) / all;
};
function startAim(from) {
  if (aim || !game?.players[seat]?.alive || game.over !== null) return;
  aim = { from };
}
/** Lets go: shoots, or gives up the shot. */
function endAim(fire) {
  const to = aim && fire ? aimPoint() : null;
  const me = game?.players[seat];
  aim = null;
  if (!to || !me?.alive || game.tick < 0) return;
  shootTo = to;
  if (loadLeft() > 0.02) { if (loadLeft() * statsOf(me).reload > 0.25) play('empty'); return; }
  shotAt = performance.now();
  me.aim = angleTo(me, to);
  muzzle(seat, me.x, me.y, GUNS[me.gun], (me.x / (game.size - 1)) * 2 - 1);
}

function press(code, what) {
  if (what === 'fire') { startAim('key'); return; }
  if (BUILDS[what]) { askBuild(what); return; }
  if (!keys.some((k) => k.code === code)) keys.push({ code, what });
}
function release(code) {
  if (actionOf(code) === 'fire' && aim?.from === 'key') endAim(true);
  const i = keys.findIndex((k) => k.code === code);
  if (i >= 0) keys.splice(i, 1);
}

function toggleSound() { setMuted(!isMuted()); tell(isMuted() ? 'Sound off' : 'Sound on'); }
addEventListener('keydown', (e) => {
  wakeSound();
  if (e.metaKey || e.altKey || sheetOpen() || e.target.closest?.('input:not([type=radio]), select')) return;
  const action = actionOf(e.code);
  if (e.ctrlKey && !e.code.startsWith('Control')) return; // a shortcut of the browser
  const extra = !e.repeat;
  if (action === 'chat' && inApp && extra && !e.target.closest?.('button, summary, a')) {
    if ($('game').hidden) $('text').focus(); else openChat(true);
    e.preventDefault();
    return;
  }
  if ($('game').hidden || !action) return;
  if (action === 'full') { if (extra) toggleFull(); return; }
  if (action === 'sound') { if (extra) toggleSound(); return; }
  if (action.startsWith('emote')) { if (extra) send({ t: 'emote', i: Number(action.slice(5)) - 1 }); return; }
  if (action === 'chat') return;
  e.preventDefault();
  if (!e.repeat) press(e.code, WAYS[action] ?? action);
});
addEventListener('keyup', (e) => release(e.code));
// Whoever leaves while still in earns nothing, so ask first.
addEventListener('beforeunload', (e) => { if (ws && lobby?.phase === 'play' && (game?.players[seat]?.alive || (game && comesBack(game.map)))) e.preventDefault(); });
addEventListener('blur', () => { keys.length = 0; stick = null; endAim(false); $('stick').hidden = true; });

function readInput() {
  const held = keys.map((k) => k.what);
  // The newest direction, and with it the newest one across: that is a diagonal.
  const ways = stick ? stick.ways : held.filter((k) => typeof k === 'number').reverse();
  const dir = ways[0] ?? 0;
  const input = { dir, also: ways.find((k) => k % 2 !== dir % 2) ?? 0, aim: shootTo ?? aimPoint(), fire: shootTo ? 1 : 0, build: '' };
  if (!shootTo && buildWish) { Object.assign(input, { build: buildWish.what, aim: buildWish.to }); buildWish = null; }
  shootTo = null;
  return input;
}

const canvas = $('view');
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || $('game').hidden) return;
  mouse = { x: e.clientX, y: e.clientY };
  if (e.button === 2) { if (aim) endAim(false); else askBuild('wall'); return; }
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId); // so letting go beside the board counts too
  startAim('mouse');
});
// With a second button down there is only a move, not another pointerdown.
canvas.addEventListener('pointermove', (e) => { if (aim?.from === 'mouse' && e.buttons & 2) endAim(false); });
canvas.addEventListener('pointerup', (e) => { if (e.button === 0 && aim?.from === 'mouse') endAim(true); });
canvas.addEventListener('pointercancel', () => { if (aim?.from === 'mouse') endAim(false); });

// On a touch screen the round button is a second stick: the further you drag it, the further you shoot.
const pad = $('aimPad');
const PAD = 62; // pixels for the whole reach
let padId = null;
pad.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  wakeSound();
  if (padId !== null) return;
  padId = e.pointerId;
  pad.setPointerCapture(e.pointerId);
  startAim('pad');
});
pad.addEventListener('pointermove', (e) => {
  if (e.pointerId !== padId || aim?.from !== 'pad') return;
  const box = pad.getBoundingClientRect();
  const dx = e.clientX - box.x - box.width / 2;
  const dy = e.clientY - box.y - box.height / 2;
  const far = Math.hypot(dx, dy);
  const k = Math.min(1, PAD / (far || 1));
  pad.firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  const reach = far < 16 ? 0 : ((Math.min(1, far / PAD) * statsOf(game.players[seat]).range) / far);
  Object.assign(aim, reach ? { dx: dx * reach, dy: dy * reach } : { dx: undefined, dy: undefined });
});
for (const type of ['pointerup', 'pointercancel']) {
  pad.addEventListener(type, (e) => {
    if (e.pointerId !== padId) return;
    padId = null;
    pad.firstElementChild.style.transform = '';
    if (aim?.from === 'pad') endAim(type === 'pointerup');
  });
}
pad.addEventListener('contextmenu', (e) => e.preventDefault());

$('view').addEventListener('pointerdown', (e) => {
  wakeSound();
  if (e.pointerType === 'mouse' || $('touch').hidden || stick) return;
  $('view').setPointerCapture(e.pointerId);
  stick = { id: e.pointerId, x: e.clientX, y: e.clientY, ways: [] };
  $('stick').hidden = false;
  $('stick').style.left = `${e.clientX}px`;
  $('stick').style.top = `${e.clientY}px`;
  $('stick').firstElementChild.style.transform = '';
});
$('view').addEventListener('pointermove', (e) => {
  if (stick?.id !== e.pointerId) return;
  const dx = e.clientX - stick.x;
  const dy = e.clientY - stick.y;
  const far = Math.hypot(dx, dy);
  const ways = [dx > 0 ? 2 : 4, dy > 0 ? 3 : 1];
  if (Math.abs(dy) > Math.abs(dx)) ways.reverse();
  const slant = Math.min(Math.abs(dx), Math.abs(dy)) / far > 0.42; // 25 degrees or more off a straight line
  stick.ways = far < 14 ? [] : slant ? ways : ways.slice(0, 1);
  const k = Math.min(1, 44 / (far || 1));
  $('stick').firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
});
for (const type of ['pointerup', 'pointercancel']) {
  $('view').addEventListener(type, (e) => { if (stick?.id === e.pointerId) { stick = null; $('stick').hidden = true; } });
}
// ---------- text on top ----------

const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function big(text, small = false) { set('big', text); $('big').className = small ? 'small' : ''; }
/** Rebuilds a part of the page only when `key` changes. */
function when(id, key, build) {
  if ($(id).dataset.key === key) return;
  $(id).dataset.key = key;
  build($(id));
}

let tips = null; // for this game; null until its map is known
/** Tips are for the first few times only. */
function tipsFor(map) {
  const first = (key) => { const n = Number(store(localStorage, `arcade:told:${key}`)) || 0; store(localStorage, `arcade:told:${key}`, String(n + 1)); return n < 3; };
  if (tale()) return [tale().goal, first('keys') && shortHelp()].filter(Boolean).join('\n');
  return [isSiege(map) ? 'Destroy the tower of the other team!' : isCrown(map) ? 'Stand on the red carpet to wear the crown!' : '', MAPS[map].tip && first(map) && MAPS[map].tip, first('keys') && shortHelp()].filter(Boolean).join('\n');
}
let lastCount = null;
let lastLeft = null;
function updateText() {
  const t = seconds(game);
  const me = game.players[seat];
  const siege = isSiege(game.map);
  const crown = isCrown(game.map);
  const { until } = tale() ?? {};
  const hurryAt = until ? until : siege ? SIEGE.rush : crown ? CROWN.open : TIDE.start;
  const total = until ? until : siege ? SIEGE.time : crown ? CROWN.time : TIDE.start + tideOf(0, game.size).last * TIDE.every + TIDE.end;
  const target = t < hurryAt ? hurryAt : total;
  const left = Math.max(0, Math.ceil(target - Math.max(0, t)));
  set('clock', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  $('times').classList.toggle('soon', left <= 10 && t > 0);
  if (left <= 5 && left > 0 && t > 1 && lastLeft !== left) play('tick');
  lastLeft = left;
  hurryMusic((crown ? Math.max(...game.crown.points) * DT > CROWN.points - 10 || left < 20 : t > hurryAt) && game.over === null);
  set('phase', until ? 'Stay in' : t >= hurryAt ? 'Ends in' : siege ? 'Rush in' : crown ? 'Crown in' : 'Tide in');
  $('towers').hidden = !siege;
  if (siege) {
    when('towers', `${game.cores.map((core) => core.hearts)}/${me ? teamOf(seat) : ''}`, (box) => box.replaceChildren(...game.cores.map((core, team) => {
      const div = el('div', { className: 'tower' }, el('div', {}, el('span', { textContent: me && teamOf(seat) === team ? 'Your tower' : `${me ? 'Their' : TEAMS[team].name} tower` }), el('b', { textContent: core.hearts })), el('i'));
      div.style.setProperty('--color', TEAMS[team].color);
      div.style.setProperty('--hp', `${(100 * core.hearts) / SIEGE.hearts}%`);
      return div;
    })));
  }

  const faces = game.players.map((p, i) => (emotes[i] && performance.now() - emotes[i].at < EMOTE_SECONDS * 1000 ? emotes[i].text : ''));
  const score = (p, i) => (crown ? `${game.crown.king === i ? '👑 ' : ''}${pointsOf(game, i)}` : p.kos ? `${p.kos} KO` : '');
  when('fighters', game.players.map((p, i) => p && `${p.alive}${score(p, i)}${p.hearts}${nameOf(i)}${faces[i]}`).join(), (list) => {
    list.replaceChildren(...game.players.flatMap((p, i) => {
      if (!p) return [];
      const li = el('li', { className: `${i === seat ? 'me' : ''} ${p.alive ? '' : 'out'}` }, avatar(i), el('div', {}, el('span', { textContent: nameOf(i) }), el('small', { title: `${p.hearts} of ${p.most} hearts` })), el('b', { textContent: faces[i] || score(p, i), title: crown ? `${pointsOf(game, i)} of ${CROWN.points} seconds with the crown` : '' }));
      li.style.setProperty('--color', paint(i));
      li.style.setProperty('--hp', `${(100 * p.hearts) / p.most}%`);
      return [li];
    }));
  });
  $('mine').hidden = !me;
  if (me) {
    when('weapon', me.gun, (div) => {
      for (const c of [div.querySelector('canvas'), pad.querySelector('canvas')]) drawIcon(c, me.gun);
      div.querySelector('b').textContent = GUNS[me.gun].name;
    });
    when('loaded', me.ammo.join(), (list) => list.replaceChildren(...me.ammo.map((id) => el('li', { title: AMMO[id].about }, icon(id, 64), AMMO[id].name))));
    when('hearts', String(me.hearts), (box) => {
      box.replaceChildren(...Array.from({ length: HEARTS }, (_, i) => el('span', { textContent: '♥', className: i < me.hearts ? '' : 'gone' })));
      box.setAttribute('aria-label', `${me.hearts} of ${HEARTS} hearts`);
    });
    when('bricks', String(me.bricks), (p) => {
      p.lastChild.textContent = `${me.bricks} / ${BRICKS.most}`;
      p.title = 'Your bricks';
      for (const b of buildButtons) b.classList.toggle('short', me.bricks < BUILDS[b.dataset.build].cost);
    });
    const left = loadLeft();
    $('loadBar').classList.toggle('busy', left > 0);
    pad.classList.toggle('busy', left > 0);
    $('loadBar').firstChild.style.transform = `scaleX(${1 - left})`;
  }

  const count = Math.ceil(-t);
  if (ws?.readyState !== WebSocket.OPEN) big('Reconnecting…', true);
  else if (t < 0) {
    big(count <= 3 ? String(count) : 'Get ready', count > 3);
    if (count <= 3 && lastCount !== count) play('count');
  } else if (t < 0.9) {
    big('GO!');
    if (lastCount !== 0) play('go');
  } else if (game.over !== null && tale()) big(wonLevel(game, seat, tale()) ? 'Done!' : 'Out of luck', true);
  else if (game.over !== null) {
    const lead = siege ? siegeLead(game) : -1;
    const sides = siege ? (lead < 0 ? [] : [lead]) : crown ? ranking(game).filter((o) => o.place === 1).map((o) => o.seat) : [...sidesLeft(game)];
    const winner = () => (game.teams ? (me && teamOf(seat) === sides[0] ? 'Your team wins!' : `${TEAMS[sides[0]].name} wins`) : sides[0] === seat ? 'You win!' : `${nameOf(sides[0])} wins`);
    big(sides.length === 1 ? winner() : sides.length && !crown ? 'Time is up' : 'Draw', true);
  } else if (comesBack(game.map) && me && !me.alive) big(`Back in ${Math.max(1, Math.ceil(me.back * DT))}`, true);
  else if (me && !me.alive && performance.now() - (outSince[seat] ?? 0) > 2500 && !game.players.some((p, i) => p?.alive && !lobby.players[i]?.bot)) {
    big('Fast forward ▸▸', true);
  } else if (!until && t > hurryAt && t < hurryAt + 2.5) big(siege ? 'Rush! Towers lose double' : crown ? 'The crown is here!' : 'The tide is coming in!', true);
  else if (me && !me.alive && performance.now() - (outSince[seat] ?? 0) < 2500) big('You are out', true);
  else big('');
  lastCount = t < 0 ? count : 0;
  tips ??= tipsFor(game.map);
  set('tip', t < 0 && me ? tips : !me ? 'This game already started. You play in the next one.' : '');
}

// ---------- drawing ----------

const view = { x: 0, y: 0, px: 0, dpr: 1 }; // where the board is drawn, to find the cell under the mouse
const ctx = canvas.getContext('2d');
const PANEL = 188; // the width of each side of the frame
let framed = '';
/** Puts the frame and what is on it around the board. */
function frameAround(hole, dpr, layout) {
  const box = [hole.x, hole.y, hole.w, hole.h].map((v) => Math.round(v / dpr));
  const key = `${box}${layout}${innerWidth}`;
  if (framed === key) return;
  framed = key;
  for (const name of ['tight', 'flat']) document.body.classList.toggle(name, name === layout);
  document.body.style.setProperty('--side', layout === 'flat' ? `${box[0]}px` : '');
  ['--x', '--y', '--w', '--h'].forEach((name, i) => document.body.style.setProperty(name, `${box[i]}px`));
}
const eye = { x: 0, y: 0 };
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  advance(dt);
  const fade = Math.exp(-dt * 14);
  slip.x *= fade;
  slip.y *= fade;

  const dpr = Math.min(devicePixelRatio || 1, 2);
  const [w, h] = [Math.round(innerWidth * dpr), Math.round(innerHeight * dpr)];
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!playing() || !board) return;

  updateText();
  const { size } = game;
  const me = game.players[seat];
  // The whole board when it fits, or else a window that follows you. `area` is where it may be.
  const flat = touch && innerWidth > innerHeight && innerHeight < 560; // a phone on its side: thumbs on both sides of the board
  const roomy = flat || innerWidth - 2 * (PANEL + 16) >= size * 22;
  const thumbs = Math.max(150, Math.min(190, innerWidth * 0.21));
  const area = flat ? { x: thumbs, y: 8, w: innerWidth - 2 * thumbs, h: innerHeight - 16 } : roomy
    ? { x: PANEL + 16, y: 14, w: innerWidth - 2 * (PANEL + 16), h: innerHeight - 28 }
    : { x: 10, y: 92, w: innerWidth - 20, h: innerHeight - 92 - (touch ? 172 : 72) }; // thumbs need room below the board
  const across = size + 2 * PIT.side;
  const down = size + PIT.top + PIT.bottom;
  const fit = Math.min(area.w / across, area.h / down);
  const near = Math.min(area.w, area.h) / 11; // eleven blocks, when someone wants to be close
  const close = options.view === 'close' && near > fit && me?.alive;
  const follow = close || (fit < 20 && me?.alive);
  const px = Math.max(1, Math.floor((follow ? Math.max(flat ? 26 : 34, close ? near : fit) : fit) * dpr));
  const hole = { w: Math.min(area.w * dpr, across * px), h: Math.min(area.h * dpr, down * px) };
  hole.x = area.x * dpr + (area.w * dpr - hole.w) / 2;
  hole.y = area.y * dpr + (roomy ? (area.h * dpr - hole.h) / 2 : 0);
  frameAround(hole, dpr, flat ? 'flat' : roomy ? '' : 'tight');
  const place = (start, room, whole, before1, middle) => start + before1 * px + Math.min(0, Math.max(room - whole * px, room / 2 - (middle + 0.5 + before1) * px));

  const players = flow.players(now, dt);
  const rest = 1 - spare / DT; // the part of our newest step that is still to come
  if (me?.alive) players[seat] = { ...me, x: me.x + slip.x - stride.x * rest, y: me.y + slip.y - stride.y * rest };
  if (me) Object.assign(eye, { x: players[seat].x, y: players[seat].y });
  const since = Math.min(6, (now - game.at) / 1000 / DT); // ticks since the last news
  const shots = game.shots.map((s) => ({ ...s, left: s.left - since }));
  const to = me?.alive ? aimPoint() : null;
  if (to) players[seat] = { ...players[seat], aim: angleTo(players[seat], to) };
  const left = loadLeft();
  const stats = me && statsOf(me);
  const aimed = to && { range: stats.range, ready: left < 0.02, places: landings(game, { ...me, ...players[seat] }, to).map((l) => ({ ...l, splash: stats.splash, round: !!stats.round, rocket: !!stats.rocket, roll: !!stats.roll, pierce: !!stats.pierce, left: 0 })) };

  for (const e of effects) e.age += dt;
  effects = effects.filter((e) => e.age < e.life);
  shake *= Math.exp(-dt * 11);
  const jolt = () => (shake > 0.2 ? (Math.random() - 0.5) * shake * dpr : 0);

  ctx.save();
  ctx.beginPath(); ctx.roundRect(hole.x, hole.y, hole.w, hole.h, 10 * dpr); ctx.clip();
  Object.assign(view, { x: Math.round(place(hole.x, hole.w, across, PIT.side, eye.x)), y: Math.round(place(hole.y, hole.h, down, PIT.top, eye.y)), px, dpr });
  ctx.translate(view.x + Math.round(jolt()), view.y + Math.round(jolt()));
  ctx.scale(px, px);
  const { rings, warn } = tideNow(game);
  let plan = null; // where a wall would go, shown only while the mouse points close by
  if (!touch && me?.alive && me.bricks && !to && game.tick >= 0 && mousePoint()) {
    const [x, y] = buildCell(me, 'wall', mousePoint());
    const at = mousePoint();
    if (Math.hypot(at.x - me.x, at.y - me.y) < 3 && canBuild(game, seat, 'wall', x, y)) plan = { x, y };
  }
  const recent = (list, length) => list.map((e) => (e && now - e.at < length * 1000 ? { text: e.text, age: Math.max(0, now - e.at) / 1000 } : null));
  drawBoard(ctx, {
    calm,
    sunken: true,
    map: game.map, size, teams: game.teams, grid: board.grid, walls: board.walls, roofs: board.roofs, top: board.top, cores: game.cores, chest: game.chest, king: game.crown && seconds(game) >= CROWN.open ? game.crown.king : undefined, plan,
    shaken: [0, 1].map((team) => (calm ? 0 : Math.max(0, 1 - (now - (towerHits[team] ?? -1e9)) / 220))), t: now / 1000, shots, blasts: game.blasts, players, seat, rings, warn,
    effects,
    aim: aimed,
    loaded: 1 - left,
    kicks: kicks.map((at) => Math.max(0, 1 - (now - at) / 160)),
    emotes: recent(emotes, EMOTE_SECONDS),
    talks: options.speech ? recent(talks, TALK_SECONDS) : [],
    point: seconds(game) < 1.5,
    hats: tale()?.roles.map((r) => r.hat) ?? [],
    boss: tale()?.boss ? CAST[tale().boss].seat : -1,
    names: players.map((p, i) => (p && options.names && i !== seat && (!lobby.players[i]?.bot || tale()) ? nameOf(i) : '')), // bots and yourself need none
    gone: players.map((p, i) => (p?.alive ? 0 : Math.min(1, (now - (outSince[i] ?? -1e9)) / 900))),
  }, px);
  ctx.restore();
}

useOptions();
showGear();
if (page !== window) {
  requestAnimationFrame(frame);
  if (inApp) askGear();
  const code = codeInLink();
  const token = store(sessionStorage, `arcade:${code}`);
  if (code && (inApp || token)) connect({ t: 'arcadeJoin', code, token });
  else if (code) notice('This invitation is for the full game on phones. It is coming to the App Store and Google Play in 2027.');
  else show('front');
}
