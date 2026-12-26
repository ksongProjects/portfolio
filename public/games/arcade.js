import { LOBBY_TRACK, TRACKS, actionOf, calm, firstKey, keyName, keysOf, options, store } from './arcade-options.js';
import { createFlow } from './arcade-flow.js';
import { onSettings, openSettings, openSheet, sheetOpen } from './arcade-settings.js';
import { hurryMusic, isMuted, nextMusic, play, playMusic, setMuted, wakeSound } from './arcade-sound.js';
import { EMOTE_SECONDS, PIT, TALK_SECONDS, debris, drawAvatar, drawBoard, drawIcon } from './arcade-draw.js';
import { findServer } from './server-url.js';
import { DT, EMOTES, FUSE, ITEMS, LEVELS, LIMITS, MAPS, MODES, POCKETS, SEATS, TEAMS, TIDE, canPlace, cellOf, colorOf, createGrid, move, seconds, sidesLeft, sizeOf, teamOf, tideOf, unpack } from './shared/arcade.js';

// The site shows this page in a frame at /mini-games. Game links point there, not here.
const page = window.parent;
if (page === window) location.replace(`/mini-games${location.hash}`);

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const icon = (name, size = 96) => { const c = el('canvas', { width: size, height: size }); c.setAttribute('aria-hidden', 'true'); drawIcon(c, name); return c; };

const inTeams = () => lobby?.mode === 'teams';
const paint = (i) => colorOf(i, inTeams());
const avatar = (i, size = 64, teams = inTeams()) => { const c = el('canvas', { width: size, height: size, className: 'avatar' }); c.setAttribute('aria-hidden', 'true'); drawAvatar(c, i, teams); return c; };

const WALK = ['up', 'left', 'down', 'right'];
const walkKeys = () => [0, 1].map((n) => WALK.map((a) => options.keys[a][n])).filter((set) => set.every(Boolean)).map((set) => set.map(keyName).join(' ')).join(' or ') || WALK.map(firstKey).join(' ');
const shortHelp = () => (touch ? 'Drag on the left to walk' : `${walkKeys()}: walk · ${keysOf('bubble')}: bubble · ${keysOf('use')}: item`);
/** What each key or touch does, for the help page. */
const help = () => (touch
  ? [['Walk', 'Drag on the left'], ['Bubble', 'The big button'], ['Your item', 'The round button beside it']]
  : [['Walk', `${walkKeys()}, two at once for diagonal`], ['Bubble', keysOf('bubble')], ['Your item', keysOf('use')], ['Chat', keysOf('chat')], ['Emotes', EMOTES.map((_, i) => firstKey(`emote${i + 1}`)).join(' ')]])
  .concat([['Throw', 'With gloves: bubble again, on a bubble or against one']]);

let ws = null;
let seat = -1;
let lobby = null;
let board = null; // { map, size, grid } from the server
let game = null; // the newest state, with our own newest steps already added
const flow = createFlow(); // moves the others smoothly
let sent = 0;
let waiting = []; // our inputs that the server has not used yet
let stride = { x: 0, y: 0 }; // our newest step, so drawing can go smoothly between two ticks
const slip = { x: 0, y: 0 }; // where we are drawn minus where we are, fading out
let guess = null; // our own new bubble, shown before the server confirms it
let outSince = []; // when each player went out, for the little farewell
let effects = []; // see drawBoard
let emotes = []; // per seat: { text, at }
let shake = 0;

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
  for (const s of ['front', 'lobby', 'results', 'notice']) $(s).hidden = s !== id;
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
  hurryMusic(false);
  page.history.replaceState(page.history.state, '', page.location.pathname);
}
function leave() { quit(); show('front'); }
$('toGames').onclick = () => location.replace('./index.html');
$('back').onclick = leave;
$('quit').onclick = leave;
document.querySelectorAll('.leave').forEach((b) => { b.onclick = leave; });

/** The game alone on the whole screen. The browser's own Esc leaves it again. */
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => tell('This browser does not allow full screen'));
}
document.querySelectorAll('.full').forEach((b) => { b.hidden = !document.fullscreenEnabled; b.onclick = () => { b.blur(); toggleFull(); }; });
addEventListener('fullscreenchange', () => {
  const on = !!document.fullscreenElement;
  document.querySelectorAll('.full').forEach((b) => { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); b.title = on ? 'Leave full screen' : 'Full screen'; });
  // Alone on the screen, Left Ctrl with W can walk instead of closing the tab, in browsers that offer it.
  if (on) navigator.keyboard?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'ControlLeft']).catch(() => {});
  else navigator.keyboard?.unlock?.();
});

// ---------- connection ----------

const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
const codeInLink = () => (page.location.hash.startsWith('#arcade-') ? page.location.hash.slice(8) : '');
const myName = () => store(localStorage, 'arcade:name') ?? store(localStorage, 'kart:name') ?? '';
const myPocket = () => { const p = store(localStorage, 'arcade:pocket'); return Object.hasOwn(POCKETS, p) ? p : 'shield'; };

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
  socket.onopen = () => socket.send(JSON.stringify({ name: myName(), pocket: myPocket(), ...first }));
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.t === 'arcadeState') onState(msg);
    else if (msg.t === 'arcadeGrid') board = msg;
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
  const b = el('button', {}, el('span', { className: 'faces' }, ...(teams ? [0, 1, 3, 4] : [2]).map((i) => avatar(i, 112, teams))), el('b', { textContent: name }), el('span', { textContent: about }), el('small'));
  b.dataset.mode = mode;
  b.onclick = () => enter({ t: 'arcadeQueue', mode });
  return b;
}));
$('create').onclick = () => enter({ t: 'arcade', open: true });

const LIVE_MS = 4000;
let liveTimer = null;
const wantsLive = () => !$('front').hidden || (!$('lobby').hidden && !!lobby?.queue);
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
    return el('li', {}, el('div', {}, el('b', { textContent: `${r.host}’s room` }), el('small', { textContent: facts })), el('span', { textContent: `${r.people}/${SEATS}`, title: `${r.people} of ${SEATS} players` }), join);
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
radios($('maps'), 'map', MAPS, (map) => {
  const c = el('canvas', { width: 300, height: 300 });
  c.setAttribute('aria-hidden', 'true');
  let n = 7;
  const dice = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; // the same picture every time
  const size = sizeOf(map);
  const ctx = c.getContext('2d');
  ctx.scale(300 / size, 300 / size);
  drawBoard(ctx, { map, size, grid: createGrid(map, dice) }, 300 / size);
  return c;
}, (map) => send({ t: 'map', map }));
radios($('pockets'), 'pocket', POCKETS, (key) => icon(key), (pocket) => { store(localStorage, 'arcade:pocket', pocket); send({ t: 'pocket', pocket }); aboutPocket(); });
const aboutPocket = () => { $('pocketAbout').textContent = `${POCKETS[myPocket()].about}.`; };
aboutPocket();
$('anyMap').onchange = () => send({ t: 'map', map: 'random' });
$('pockets').querySelector(`[value=${myPocket()}]`).checked = true;
const nameBox = el('input', { id: 'name', maxLength: 14, autocomplete: 'off', spellcheck: false, title: 'Change your name' });
nameBox.setAttribute('aria-label', 'Your name');
$('guide').append(...Object.entries(ITEMS).map(([key, { name, about }]) => el('li', {}, icon(key), el('span', {}, el('b', { textContent: name }), about))));
document.querySelectorAll('.crew').forEach((crew) => crew.append(...[1, 0, 2].map((i) => avatar(i, 128))));
$('modes').append(...Object.entries(MODES).map(([mode, { name, about }]) => el('label', { title: about }, el('input', { type: 'radio', name: 'mode', value: mode, onchange: () => send({ t: 'mode', mode }) }), el('span', { textContent: name }))));
$('swap').onclick = () => send({ t: 'team' });
$('openRoom').firstChild.onchange = (e) => send({ t: 'open', on: e.target.checked });

const saveName = (name) => { // the server cleans it and sends it back
  store(localStorage, 'arcade:name', name); nameBox.value = $('yourName').value = name; send({ t: 'name', name }); };
/** Puts the chosen keys and switches everywhere they show. */
function useOptions() {
  $('keys').replaceChildren(...help().flatMap(([what, how]) => [el('dt', { textContent: what }), el('dd', { textContent: how })]));
  $('pocketNow').querySelector('kbd').textContent = firstKey('use');
  $('talk').querySelector('kbd').textContent = firstKey('chat');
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
  players.forEach((p, i) => {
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
    if (p.pocket && i !== seat) { const c = icon(p.pocket, 56); c.title = `Brings: ${POCKETS[p.pocket].name}`; li.append(c); }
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
      guess = null;
      outSince = [];
      effects = [];
      emotes = [];
      talks = [];
      hurryMusic(false);
      tips = null;
      $('news').replaceChildren();
      document.activeElement?.blur(); // so Space places bubbles instead of pressing a button
    }
    show('game');
    return;
  }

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
    $('queueTitle').textContent = inTeams() ? 'Finding teams' : 'Finding players';
    $('queueText').textContent = here.length === SEATS ? 'Everyone is here. Get ready!' : `${here.length} of ${SEATS} here. Bots take the empty places.`;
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
    newTrack();
    hurryMusic(false);
    const { winner, order, team = -1, teams } = msg.result;
    const mine = order.find((o) => o.seat === seat);
    const mySide = mine ? teamOf(seat) : -1;
    const steps = order.filter((o) => o.place === 1).length > 3 ? [] : order.slice(0, 3); // too many winners for three steps
    const kos = (o) => (o.kos ? `${o.kos} ${o.kos === 1 ? 'knockout' : 'knockouts'}` : '');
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
$('rematch').onclick = () => { play('start'); if (lobby?.queue) enter({ t: 'arcadeQueue', mode: lobby.mode }); else send({ t: 'start' }); };
$('again').onclick = () => { show('lobby'); toEnd(); };
$('start').onclick = () => { wakeSound(); play('start'); send({ t: 'start' }); };
nameBox.onchange = () => saveName(nameBox.value);
nameBox.onkeydown = (e) => { if (e.key === 'Enter') nameBox.blur(); };
document.querySelectorAll('.openHowto').forEach((b) => { b.onclick = () => { useOptions(); openSheet($('howto')); }; });
$('tideHelp').textContent = `After ${TIDE.start} seconds the tide comes in from the sides. When time is up, most knockouts wins.`;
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
  const fresh = Object.assign(unpack(msg), { size: board.size, map: board.map, grid: board.grid, teams: inTeams(), at: performance.now() });
  const before = game;
  const drawn = before?.players[seat] && { x: before.players[seat].x + slip.x, y: before.players[seat].y + slip.y };
  game = fresh;
  waiting = waiting.filter((w) => w.n > msg.acks[seat]);
  const me = fresh.players[seat];
  if (guess && (fresh.bubbles.some((b) => b.x === guess.x && b.y === guess.y) || fresh.at - guess.at > 500)) guess = null;
  if (guess) fresh.bubbles.push({ ...guess, fuse: FUSE - (fresh.at - guess.at) / 1000 / DT }); // it already blocks the way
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
const GAINS = { bubbles: '+1 bubble', range: '+1 reach', skates: 'Faster!', gloves: 'Gloves!', t: 'Slow turtle', T: 'Fast turtle!' };

function notices(a, b) {
  for (let i = 0; i < b.grid.length; i += 1) {
    if (a.grid[i] === 'x' && b.grid[i] !== 'x' && b.grid[i] !== '~') scatter(i % b.size, Math.floor(i / b.size), debris(b.map), 7, 2.6);
  }
  for (const o of b.blasts) {
    if (o.sides !== 15 || a.blasts.some((p) => p.i === o.i && p.left >= o.left)) continue;
    const [x, y] = [o.i % b.size, Math.floor(o.i / b.size)];
    scatter(x, y, ['#7fd4ff', '#ffffff', '#2f9bff'], 12, 4);
    const mine = b.players[seat];
    if (mine?.alive && options.shake) shake = Math.max(shake, 5 - Math.hypot(mine.x - x, mine.y - y));
  }
  const known = new Set(a.bubbles.map((o) => o.id));
  const side = (x) => (x / (b.size - 1)) * 2 - 1; // where on the board, for the ears
  const placed = b.bubbles.find((o) => !known.has(o.id) && o.owner !== seat);
  if (placed) play('place', side(placed.x));
  const thrown = b.bubbles.find((o) => o.fly && !a.bubbles.find((p) => p.id === o.id)?.fly);
  if (thrown) play('throw', side(thrown.x));
  const fresh = b.blasts.find((o) => !a.blasts.some((p) => p.i === o.i && p.left >= o.left));
  if (fresh) play('splash', side(fresh.i % b.size));
  const broken = [...b.grid].findIndex((c, i) => a.grid[i] === 'x' && c !== 'x' && c !== '~');
  if (broken >= 0) play('crack', side(broken % b.size));
  b.players.forEach((p, i) => {
    const old = a.players[i];
    if (!p || !old?.alive || p.alive) return;
    outSince[i] = b.at;
    scatter(old.x, old.y, [paint(i), '#ffffff'], 22, 4.5, 0.8);
    if (p.by === seat && i !== seat) add({ x: old.x + 0.5, y: old.y, text: 'Knockout!', color: '#ffd23f', life: 1.4 });
    if (i === seat) shake = options.shake ? 9 : 0;
    const text = p.by < 0 ? `The tide took ${nameOf(i)}` : p.by === i ? `${nameOf(i)} burst their own bubble` : `${nameOf(p.by)} got ${nameOf(i)}`;
    tell(text);
    play(i === seat ? 'out' : 'knockout', i === seat ? 0 : side(old.x));
  });
  const me = b.players[seat];
  const old = a.players[seat];
  if (!me?.alive || !old) return;
  const gains = ['bubbles', 'range', 'skates', 'gloves'].filter((k) => me[k] > old[k]).map((k) => GAINS[k]);
  if (me.ride && me.ride !== old.ride) gains.push(GAINS[me.ride]);
  gains.forEach((text, n) => add({ x: me.x + 0.5, y: me.y - 0.3 - n * 0.45, text, color: '#ffe46b', life: 1.2 }));
  if (old.ride && !me.ride) play('hit');
  else if (me.shield && !old.shield) play('shield');
  else if (['bubbles', 'range', 'skates', 'gloves', 'ride'].some((k) => me[k] !== old[k])) play('pick');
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
    send({ t: 'act', n: sent, d: input.dir, e: input.also, b: input.bubble | (input.use << 1) });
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
const tapped = new Set(); // pressed since the last tick, so a very quick tap still counts
let stick = null;

function press(code, what) {
  if (!keys.some((k) => k.code === code)) keys.push({ code, what });
  document.querySelector(`[data-key="${what}"]`)?.classList.add('down');
  if (what === 'use') $('pocketNow').classList.add('down');
  if (typeof what !== 'string') return;
  tapped.add(what);
  const me = game?.players[seat];
  if (what !== 'bubble' || !me?.alive || game.tick < 0 || guess || !canPlace(game, seat)) return;
  const [x, y] = cellOf(me);
  if (me.gloves && me.moving && nextTo(me, x, y)) return; // that press throws
  guess = { id: 0, x, y, fx: x, fy: y, owner: seat, fuse: FUSE, fly: 0, at: performance.now() };
  game.bubbles.push(guess);
  play('place', (x / (game.size - 1)) * 2 - 1);
}
const nextTo = (me, x, y) => game.bubbles.some((b) => Math.abs(b.x - x) + Math.abs(b.y - y) === 1);
function release(code) {
  const i = keys.findIndex((k) => k.code === code);
  if (i < 0) return;
  const [{ what }] = keys.splice(i, 1);
  document.querySelector(`[data-key="${what}"]`)?.classList.remove('down');
  if (what === 'use') $('pocketNow').classList.remove('down');
}

function toggleSound() { setMuted(!isMuted()); tell(isMuted() ? 'Sound off' : 'Sound on'); }
addEventListener('keydown', (e) => {
  wakeSound();
  if (e.metaKey || e.altKey || sheetOpen() || e.target.closest?.('input:not([type=radio]), select')) return;
  const action = actionOf(e.code);
  const extra = !e.repeat && !(e.ctrlKey && !e.code.startsWith('Control')); // Ctrl may be held to use an item
  if (action === 'chat' && extra && !e.target.closest?.('button, summary, a')) {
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
// Left Ctrl with W is the browser's own shortcut for closing the tab. No page can turn it off, so ask first.
addEventListener('beforeunload', (e) => { if (ws && lobby?.phase === 'play' && game?.players[seat]?.alive) e.preventDefault(); });
addEventListener('blur', () => { keys.length = 0; stick = null; $('stick').hidden = true; });

function readInput() {
  const held = keys.map((k) => k.what);
  // The newest direction, and with it the newest one across: that is a diagonal.
  const ways = stick ? stick.ways : held.filter((k) => typeof k === 'number').reverse();
  const dir = ways[0] ?? 0;
  const input = {
    dir,
    also: ways.find((k) => k % 2 !== dir % 2) ?? 0,
    bubble: held.includes('bubble') || tapped.has('bubble') ? 1 : 0,
    use: held.includes('use') || tapped.has('use') ? 1 : 0,
  };
  tapped.clear();
  return input;
}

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
for (const b of document.querySelectorAll('[data-key]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); wakeSound(); b.setPointerCapture(e.pointerId); press(b.dataset.key, b.dataset.key); });
  for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => release(b.dataset.key));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------- text on top ----------

const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function big(text, small = false) { set('big', text); $('big').className = small ? 'small' : ''; }
const STATS = [
  ['b', 'Bubbles', (p) => p.bubbles], ['r', 'Reach', (p) => p.range], ['s', 'Skates', (p) => p.skates],
  ['g', 'Gloves', (p) => (p.gloves ? 1 : 0)], ['t', 'Slow turtle', (p) => (p.ride === 't' ? 1 : 0)], ['T', 'Fast turtle', (p) => (p.ride === 'T' ? 1 : 0)],
];
$('stats').append(...STATS.map(([key, name]) => el('li', { title: name }, icon(key, 64), el('span'))));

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
  return [MAPS[map].tip && first(map) && MAPS[map].tip, first('keys') && shortHelp()].filter(Boolean).join('\n');
}
let lastCount = null;
let lastLeft = null;
function updateText() {
  const t = seconds(game);
  const me = game.players[seat];
  const tide = tideOf(t, game.size);
  const total = TIDE.start + tide.last * TIDE.every + TIDE.end;
  const target = t < TIDE.start ? TIDE.start : total;
  const left = Math.max(0, Math.ceil(target - Math.max(0, t)));
  set('clock', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  $('times').classList.toggle('soon', left <= 10 && t > 0);
  if (left <= 5 && left > 0 && t > 1 && lastLeft !== left) play('tick');
  lastLeft = left;
  hurryMusic(t > TIDE.start && game.over === null);
  set('phase', t < TIDE.start ? 'Tide in' : 'Ends in');

  const faces = game.players.map((p, i) => (emotes[i] && performance.now() - emotes[i].at < EMOTE_SECONDS * 1000 ? emotes[i].text : ''));
  when('fighters', game.players.map((p, i) => p && `${p.alive}${p.kos}${nameOf(i)}${faces[i]}`).join(), (list) => {
    list.replaceChildren(...game.players.flatMap((p, i) => {
      if (!p) return [];
      const li = el('li', { className: `${i === seat ? 'me' : ''} ${p.alive ? '' : 'out'}` }, avatar(i), el('span', { textContent: nameOf(i) }), el('b', { textContent: faces[i] || (p.kos ? `${p.kos} KO` : '') }));
      li.style.setProperty('--color', paint(i));
      return [li];
    }));
  });
  $('mine').hidden = !me;
  if (me) {
    when('stats', STATS.map(([, , count]) => count(me)).join(), (list) => STATS.forEach(([key, name, count], n) => {
      const li = list.children[n];
      const value = count(me);
      const most = { b: LIMITS.bubbles, r: LIMITS.range, s: LIMITS.skates }[key];
      li.hidden = !value; // only what you have
      li.setAttribute('aria-label', `${name}: ${value}`);
      li.lastChild.textContent = !most ? '' : value >= most ? 'max' : value;
    }));
    when('pocketNow', me.pocket, (div) => {
      if (me.pocket) for (const c of [div.querySelector('canvas'), $('useIcon')]) drawIcon(c, me.pocket);
      $('useIcon').parentElement.disabled = !me.pocket;
      div.classList.toggle('used', !me.pocket);
      div.querySelector('b').textContent = me.pocket ? POCKETS[me.pocket].name : 'Used';
    });
  }

  const count = Math.ceil(-t);
  if (ws?.readyState !== WebSocket.OPEN) big('Reconnecting…', true);
  else if (t < 0) {
    big(count <= 3 ? String(count) : 'Get ready', count > 3);
    if (count <= 3 && lastCount !== count) play('count');
  } else if (t < 0.9) {
    big('GO!');
    if (lastCount !== 0) play('go');
  } else if (game.over !== null) {
    const sides = [...sidesLeft(game)];
    const winner = () => (game.teams ? (me && teamOf(seat) === sides[0] ? 'Your team wins!' : `${TEAMS[sides[0]].name} wins`) : me?.alive ? 'You win!' : `${nameOf(sides[0])} wins`);
    big(sides.length === 1 ? winner() : sides.length ? 'Time is up' : 'Draw', true);
  } else if (me && !me.alive && performance.now() - (outSince[seat] ?? 0) > 2500 && !game.players.some((p, i) => p?.alive && !lobby.players[i]?.bot)) {
    big('Fast forward ▸▸', true);
  } else if (t > TIDE.start && t < TIDE.start + 2.5) big('The tide is coming in!', true);
  else if (me && !me.alive && performance.now() - (outSince[seat] ?? 0) < 2500) big('You are out', true);
  else big('');
  lastCount = t < 0 ? count : 0;
  tips ??= tipsFor(game.map);
  set('tip', t < 0 && me ? tips : !me ? 'This game already started. You play in the next one.' : '');
}

// ---------- drawing ----------

const canvas = $('view');
const ctx = canvas.getContext('2d');
const PANEL = 188; // the width of each side of the frame
let framed = '';
/** Puts the frame and what is on it around the board. */
function frameAround(hole, dpr, roomy) {
  const box = [hole.x, hole.y, hole.w, hole.h].map((v) => Math.round(v / dpr));
  if (framed === `${box}${roomy}`) return;
  framed = `${box}${roomy}`;
  document.body.classList.toggle('tight', !roomy);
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
  const roomy = innerWidth - 2 * (PANEL + 16) >= size * 22;
  const area = roomy
    ? { x: PANEL + 16, y: 14, w: innerWidth - 2 * (PANEL + 16), h: innerHeight - 28 }
    : { x: 10, y: 92, w: innerWidth - 20, h: innerHeight - 92 - (touch ? 156 : 72) }; // thumbs need room below the board
  const across = size + 2 * PIT.side;
  const down = size + PIT.top + PIT.bottom;
  const fit = Math.min(area.w / across, area.h / down);
  const near = Math.min(area.w, area.h) / 11; // eleven blocks, when someone wants to be close
  const close = options.view === 'close' && near > fit && me?.alive;
  const follow = close || (fit < 20 && me?.alive);
  const px = Math.max(1, Math.floor((follow ? Math.max(34, close ? near : fit) : fit) * dpr));
  const hole = { w: Math.min(area.w * dpr, across * px), h: Math.min(area.h * dpr, down * px) };
  hole.x = area.x * dpr + (area.w * dpr - hole.w) / 2;
  hole.y = area.y * dpr + (roomy ? (area.h * dpr - hole.h) / 2 : 0);
  frameAround(hole, dpr, roomy);
  const place = (start, room, whole, before1, middle) => start + before1 * px + Math.min(0, Math.max(room - whole * px, room / 2 - (middle + 0.5 + before1) * px));

  const players = flow.players(now, dt);
  const rest = 1 - spare / DT; // the part of our newest step that is still to come
  if (me?.alive) players[seat] = { ...me, x: me.x + slip.x - stride.x * rest, y: me.y + slip.y - stride.y * rest };
  if (me) Object.assign(eye, { x: players[seat].x, y: players[seat].y });
  const since = Math.min(6, (now - game.at) / 1000 / DT); // ticks since the last news
  const bubbles = game.bubbles.map((b) => (b.fly ? { ...b, fly: Math.max(0.01, b.fly - since) } : { ...b, fuse: b.fuse - since }));

  for (const e of effects) e.age += dt;
  effects = effects.filter((e) => e.age < e.life);
  shake *= Math.exp(-dt * 11);
  const jolt = () => (shake > 0.2 ? (Math.random() - 0.5) * shake * dpr : 0);

  ctx.save();
  ctx.beginPath(); ctx.roundRect(hole.x, hole.y, hole.w, hole.h, 10 * dpr); ctx.clip();
  ctx.translate(Math.round(place(hole.x, hole.w, across, PIT.side, eye.x) + jolt()), Math.round(place(hole.y, hole.h, down, PIT.top, eye.y) + jolt()));
  ctx.scale(px, px);
  const { rings, warn } = tideOf(seconds(game), size);
  const recent = (list, length) => list.map((e) => (e && now - e.at < length * 1000 ? { text: e.text, age: Math.max(0, now - e.at) / 1000 } : null));
  drawBoard(ctx, {
    calm,
    sunken: true,
    map: game.map, size, teams: game.teams, grid: board.grid, t: now / 1000, bubbles, blasts: game.blasts, players, seat, rings, warn,
    effects,
    emotes: recent(emotes, EMOTE_SECONDS),
    talks: options.speech ? recent(talks, TALK_SECONDS) : [],
    point: seconds(game) < 1.5,
    names: players.map((p, i) => (p && options.names && i !== seat && !lobby.players[i]?.bot ? nameOf(i) : '')), // bots and yourself need none
    gone: players.map((p, i) => (p?.alive ? 0 : Math.min(1, (now - (outSince[i] ?? -1e9)) / 900))),
  }, px);
  ctx.restore();
}

useOptions();
if (page !== window) {
  requestAnimationFrame(frame);
  const code = codeInLink();
  if (code) connect({ t: 'arcadeJoin', code, token: store(sessionStorage, `arcade:${code}`) });
  else show('front');
}
