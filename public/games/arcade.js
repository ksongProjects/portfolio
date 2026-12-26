import { drawBoard, drawIcon } from './arcade-draw.js';
import { findServer } from './server-url.js';
import { COLORS, DT, FUSE, ITEMS, LIMITS, MAPS, POCKETS, SEATS, TIDE, canPlace, cellOf, createGrid, move, seconds, sizeOf, tideOf, unpack } from './shared/arcade.js';

// The site shows this page in a frame at /mini-games. Game links point there, not here.
const page = window.parent;
if (page === window) location.replace(`/mini-games${location.hash}`);

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const store = (area, key, value) => { try { if (value === undefined) return area.getItem(key); area.setItem(key, value); } catch { /* storage may be off */ } return null; };
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const icon = (name, size = 96) => { const c = el('canvas', { width: size, height: size }); c.setAttribute('aria-hidden', 'true'); drawIcon(c, name); return c; };

const CONTROLS = touch
  ? 'Drag on the left to walk, diagonally too. Bubble places a bubble that bursts after 3 seconds. The round button beside it uses the item you brought.'
  : 'Walk with the arrow keys or W A S D. Hold two for diagonal. Space places a bubble that bursts after 3 seconds. Left Ctrl or E uses the item you brought.';
const GLOVES = 'With gloves, press the bubble button again while you stand on a bubble or push against one to throw it.';

let ws = null;
let seat = -1;
let solo = false;
let lobby = null;
let board = null; // { map, size, grid } from the server
let game = null; // the newest state, with our own newest steps already added
let snaps = []; // [{ at, players }] to move the others smoothly
let sent = 0;
let waiting = []; // our inputs that the server has not used yet
let stride = { x: 0, y: 0 }; // our newest step, so drawing can go smoothly between two ticks
const slip = { x: 0, y: 0 }; // where we are drawn minus where we are, fading out
let guess = null; // our own new bubble, shown before the server confirms it
let outSince = []; // when each player went out, for the little farewell

// ---------- screens ----------

function show(id) {
  for (const s of ['lobby', 'results', 'notice']) $(s).hidden = s !== id;
  $('game').hidden = id !== 'game';
  $('touch').hidden = !touch || id !== 'game';
}

function notice(text, back = true) {
  $('noticeText').textContent = text;
  $('back').hidden = !back;
  show('notice');
}

function leave() {
  const old = ws;
  ws = null;
  old?.close();
  page.history.replaceState(page.history.state, '', page.location.pathname);
  location.replace('./index.html');
}
$('back').onclick = leave;
$('quit').onclick = leave;
document.querySelectorAll('.leave').forEach((b) => { b.onclick = leave; });

// ---------- connection ----------

const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
const codeInLink = () => (page.location.hash.startsWith('#arcade-') ? page.location.hash.slice(8) : '');
const myName = () => store(localStorage, 'arcade:name') ?? store(localStorage, 'kart:name') ?? '';
const myPocket = () => { const p = store(localStorage, 'arcade:pocket'); return Object.hasOwn(POCKETS, p) ? p : 'shield'; };

async function connect(first) {
  let url = null;
  try { url = await findServer(); } catch { /* handled below */ }
  if (!url) { notice('The game server is not available right now.'); return; }
  const socket = new WebSocket(url);
  ws = socket;
  let refused = false;
  socket.onopen = () => socket.send(JSON.stringify({ name: myName(), pocket: myPocket(), ...first }));
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.t === 'arcadeState') onState(msg);
    else if (msg.t === 'arcadeGrid') board = msg;
    else if (msg.t === 'arcadeRoom') {
      ({ seat, solo } = msg);
      sent = 0;
      waiting = [];
      store(sessionStorage, `arcade:${msg.code}`, msg.token);
      page.history.replaceState(page.history.state, '', `#arcade-${msg.code}`);
      $('link').value = page.location.href;
      $('invite').hidden = $('chat').hidden = solo;
      window.focus();
    } else if (msg.t === 'arcadeLobby') onLobby(msg);
    else if (msg.t === 'arcadeChat') onChat(msg);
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

// ---------- lobby ----------

const nameOf = (i) => lobby.players[i]?.name ?? `Player ${i + 1}`;

function radios(box, group, entries, picture, onPick) {
  box.append(...Object.entries(entries).map(([key, { name, about }]) => {
    const input = el('input', { type: 'radio', name: group, value: key });
    input.onchange = () => onPick(key);
    return el('label', {}, input, picture(key), el('span', {}, el('b', { textContent: name }), about));
  }));
}
const sized = Object.entries(MAPS).map(([map, { name, about }]) => [map, { name, about: `${sizeOf(map)} by ${sizeOf(map)}. ${about}` }]);
radios($('maps'), 'map', Object.fromEntries(sized), (map) => {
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
radios($('pockets'), 'pocket', POCKETS, (key) => icon(key), (pocket) => { store(localStorage, 'arcade:pocket', pocket); send({ t: 'pocket', pocket }); });
$('pockets').querySelector(`[value=${myPocket()}]`).checked = true;
$('bots').append(...Array.from({ length: SEATS }, (_, n) => new Option(String(n), String(n))));
$('bots').onchange = () => send({ t: 'bots', bots: Number($('bots').value) });
$('guide').append(...Object.entries(ITEMS).map(([key, { name, about }]) => el('li', {}, icon(key), el('span', {}, el('b', { textContent: name }), about))));
$('keys').textContent = `${CONTROLS} ${GLOVES} After ${TIDE.start} seconds the tide comes in from the sides. When time runs out, most knockouts wins.`;

function onLobby(msg) {
  const before = lobby;
  lobby = msg;
  const host = msg.host === seat;
  if (msg.phase === 'play') {
    if (before?.phase !== 'play') {
      Object.assign(slip, { x: 0, y: 0 });
      game = null;
      snaps = [];
      waiting = [];
      guess = null;
      outSince = [];
      $('news').replaceChildren();
      document.activeElement?.blur(); // so Space places bubbles instead of pressing a button
    }
    show('game');
    return;
  }

  for (const input of document.querySelectorAll('[name=map]')) { input.checked = input.value === msg.map; input.disabled = !host; }
  $('mapNote').textContent = host ? '' : `${nameOf(msg.host)} picks the map`;
  $('bots').value = String(msg.bots);
  $('bots').disabled = !host;
  $('players').replaceChildren(...msg.players.map((p, i) => {
    const li = el('li', { className: !p ? 'free' : p.bot ? 'bot' : '' }, el('span', { textContent: p ? p.name : 'Free' }));
    li.style.setProperty('--color', COLORS[i]);
    const note = [i === seat && 'you', i === msg.host && !solo && 'host', p?.wins && `${p.wins} ${p.wins === 1 ? 'win' : 'wins'}`].filter(Boolean).join(', ');
    if (note) li.append(el('small', { textContent: note }));
    return li;
  }));
  const enough = msg.players.filter(Boolean).length > 1;
  $('start').hidden = !host;
  $('start').disabled = !enough;
  $('waitHost').textContent = !host ? `Waiting for ${nameOf(msg.host)} to start the game.` : enough ? '' : 'You need at least one friend or bot.';

  if (before?.phase === 'play' && msg.result) {
    const { winner, order } = msg.result;
    $('resultTitle').textContent = winner < 0 ? 'It is a draw' : winner === seat ? 'You win!' : `${order[0].name} wins`;
    $('resultList').replaceChildren(...order.map((o) => {
      const li = el('li', { className: o.seat === seat ? 'me' : '' }, `${o.place}. ${o.name}`, el('span', { textContent: `${o.kos} ${o.kos === 1 ? 'knockout' : 'knockouts'}` }));
      li.style.setProperty('--color', COLORS[o.seat]);
      return li;
    }));
    keys.length = 0;
    if (winner === seat) tune([523, 659, 784, 1047]);
    show('results');
  } else if ($('results').hidden) show('lobby');
}
$('again').onclick = () => { show('lobby'); toEnd(); };
$('start').onclick = () => { wakeSound(); send({ t: 'start' }); };
$('name').value = myName();
$('name').onchange = () => { store(localStorage, 'arcade:name', $('name').value); send({ t: 'name', name: $('name').value }); };
$('copy').onclick = async () => {
  $('link').select();
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Press Ctrl+C'; }
  setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2000);
};

function toEnd() { $('lines').scrollTop = $('lines').scrollHeight; }
function onChat({ lines, all }) {
  const list = $('lines');
  const follow = all || list.scrollHeight - list.scrollTop - list.clientHeight < 40; // do not jump away from what someone reads
  if (all) list.replaceChildren();
  list.append(...lines.map((l) => {
    if (l.name === undefined) return el('li', { className: 'room', textContent: l.text });
    const name = el('b', { textContent: l.name });
    name.style.setProperty('--color', COLORS[l.seat]);
    return el('li', {}, name, ` ${l.text}`);
  }));
  while (list.children.length > 200) list.firstChild.remove();
  if (follow) toEnd();
}
$('say').onsubmit = (e) => {
  e.preventDefault();
  if ($('text').value.trim()) send({ t: 'chat', text: $('text').value });
  $('text').value = '';
};

// ---------- state ----------

/**
 * The server decides, but its news is always a little old. For our own player we take the
 * server's place and walk our newest steps again. The others are drawn slightly in the past.
 */
function onState(msg) {
  if (!board) return;
  const fresh = Object.assign(unpack(msg), { size: board.size, map: board.map, grid: board.grid, at: performance.now() });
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
  snaps.push({ at: fresh.at, players: fresh.players });
  if (snaps.length > 8) snaps.shift();
  if (before) notices(before, fresh);
}

function notices(a, b) {
  const known = new Set(a.bubbles.map((o) => o.id));
  if (b.bubbles.some((o) => !known.has(o.id) && o.owner !== seat)) beep(300, 180, 0.08, 0.05);
  if (b.bubbles.some((o) => o.fly && !a.bubbles.find((p) => p.id === o.id)?.fly)) beep(300, 900, 0.2, 0.08);
  if (b.blasts.some((o) => !a.blasts.some((p) => p.i === o.i && p.left >= o.left))) splash();
  b.players.forEach((p, i) => {
    const old = a.players[i];
    if (!p || !old?.alive || p.alive) return;
    outSince[i] = b.at;
    const text = p.by < 0 ? `The tide took ${nameOf(i)}` : p.by === i ? `${nameOf(i)} burst their own bubble` : `${nameOf(p.by)} got ${nameOf(i)}`;
    const li = el('li', { textContent: text });
    $('news').append(li);
    while ($('news').children.length > 4) $('news').firstChild.remove();
    setTimeout(() => li.remove(), 6000);
    beep(700, 120, 0.4, i === seat ? 0.2 : 0.08);
  });
  const me = b.players[seat];
  const old = a.players[seat];
  if (!me?.alive || !old) return;
  if (old.ride && !me.ride) beep(500, 90, 0.3, 0.16);
  else if (me.shield && !old.shield) tune([500, 750]);
  else if (['bubbles', 'range', 'skates', 'gloves', 'ride'].some((k) => me[k] !== old[k])) tune([780, 1170]);
}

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

const KEYS = {
  KeyW: 1, ArrowUp: 1, KeyD: 2, ArrowRight: 2, KeyS: 3, ArrowDown: 3, KeyA: 4, ArrowLeft: 4,
  Space: 'bubble', ControlLeft: 'use', KeyE: 'use',
};
const keys = []; // held down, newest last
const tapped = new Set(); // pressed since the last tick, so a very quick tap still counts
let stick = null;

function press(code, what) {
  if (!keys.includes(code)) keys.push(code);
  if (typeof what !== 'string') return;
  tapped.add(what);
  const me = game?.players[seat];
  if (what !== 'bubble' || !me?.alive || game.tick < 0 || guess || !canPlace(game, seat)) return;
  const [x, y] = cellOf(me);
  if (me.gloves && me.moving && nextTo(me, x, y)) return; // that press throws
  guess = { id: 0, x, y, fx: x, fy: y, owner: seat, fuse: FUSE, fly: 0, at: performance.now() };
  game.bubbles.push(guess);
  beep(260, 420, 0.1, 0.12);
}
const nextTo = (me, x, y) => game.bubbles.some((b) => Math.abs(b.x - x) + Math.abs(b.y - y) === 1);
function release(code) { const i = keys.indexOf(code); if (i >= 0) keys.splice(i, 1); }

addEventListener('keydown', (e) => {
  wakeSound();
  if ($('game').hidden || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey) toggleSound();
  if (!KEYS[e.code]) return;
  e.preventDefault();
  if (!e.repeat) press(e.code, KEYS[e.code]);
});
addEventListener('keyup', (e) => release(e.code));
// Left Ctrl with W is the browser's own shortcut for closing the tab. No page can turn it off, so ask first.
addEventListener('beforeunload', (e) => { if (ws && lobby?.phase === 'play' && game?.players[seat]?.alive) e.preventDefault(); });
addEventListener('blur', () => { keys.length = 0; stick = null; $('stick').hidden = true; });

function readInput() {
  const held = keys.map((k) => KEYS[k] ?? k);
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

// ---------- sound ----------

let audio = null;
let muted = store(localStorage, 'arcade:mute') === '1';
function wakeSound() {
  if (!audio) {
    const c = new AudioContext();
    const out = c.createGain();
    out.gain.value = muted ? 0 : 1;
    out.connect(c.destination);
    const noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    audio = { c, out, noise };
  }
  audio.c.resume();
}
function toggleSound() {
  muted = !muted;
  store(localStorage, 'arcade:mute', muted ? '1' : '0');
  if (audio) audio.out.gain.value = muted ? 0 : 1;
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', String(muted));
}
$('mute').onclick = () => { toggleSound(); $('mute').blur(); };
if (muted) { muted = false; toggleSound(); }

function beep(from, to, length, volume = 0.12) {
  if (audio?.c.state !== 'running') return;
  const o = audio.c.createOscillator();
  const g = audio.c.createGain();
  const t = audio.c.currentTime;
  o.type = 'triangle';
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(audio.out);
  o.start(t);
  o.stop(t + length);
}
const tune = (notes) => notes.forEach((f, i) => setTimeout(() => beep(f, f, 0.16, 0.12), i * 90));
let lastSplash = 0;
function splash() {
  if (audio?.c.state !== 'running' || audio.c.currentTime - lastSplash < 0.07) return;
  const t = audio.c.currentTime;
  lastSplash = t;
  const src = audio.c.createBufferSource();
  const filter = audio.c.createBiquadFilter();
  const g = audio.c.createGain();
  src.buffer = audio.noise;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2600, t);
  filter.frequency.exponentialRampToValueAtTime(300, t + 0.35);
  g.gain.setValueAtTime(0.16, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  src.connect(filter).connect(g).connect(audio.out);
  src.start(t);
  beep(220, 60, 0.22, 0.12);
}

// ---------- text on top ----------

const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function big(text, small = false) { set('big', text); $('big').className = small ? 'small' : ''; }
const STATS = [
  ['b', 'Bubbles', (p) => p.bubbles], ['r', 'Reach', (p) => p.range], ['s', 'Skates', (p) => p.skates],
  ['g', 'Gloves', (p) => (p.gloves ? 1 : 0)], ['t', 'Slow turtle', (p) => (p.ride === 't' ? 1 : 0)], ['T', 'Fast turtle', (p) => (p.ride === 'T' ? 1 : 0)],
];
$('stats').append(...STATS.map(([key]) => el('li', {}, icon(key, 64), el('span'))));

/** Rebuilds a part of the page only when `key` changes. */
function when(id, key, build) {
  if ($(id).dataset.key === key) return;
  $(id).dataset.key = key;
  build($(id));
}

let lastCount = null;
function updateText() {
  const t = seconds(game);
  const me = game.players[seat];
  const alive = game.players.filter((p) => p?.alive);
  const tide = tideOf(t, game.size);
  const total = TIDE.start + tide.last * TIDE.every + TIDE.end;
  const target = t < TIDE.start ? TIDE.start : total;
  const left = Math.max(0, Math.ceil(target - Math.max(0, t)));
  set('clock', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  set('phase', t < TIDE.start ? `${alive.length} left` : tide.rings < tide.last ? 'The tide is coming in' : 'Last island');

  when('fighters', game.players.map((p, i) => p && `${p.alive}${p.kos}${nameOf(i)}`).join(), (list) => {
    list.replaceChildren(...game.players.flatMap((p, i) => {
      if (!p) return [];
      const li = el('li', { className: `${i === seat ? 'me' : ''} ${p.alive ? '' : 'out'}` }, el('span', { textContent: nameOf(i) }), el('b', { textContent: p.kos ? `${p.kos} KO` : '' }));
      li.style.setProperty('--color', COLORS[i]);
      return [li];
    }));
  });
  $('own').hidden = !me;
  if (me) {
    when('stats', STATS.map(([, , count]) => count(me)).join(), (list) => STATS.forEach(([key, name, count], n) => {
      const li = list.children[n];
      const value = count(me);
      const most = { b: LIMITS.bubbles, r: LIMITS.range, s: LIMITS.skates }[key];
      li.className = value ? '' : 'off';
      li.title = name;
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
    if (count <= 3 && lastCount !== count) beep(440, 440, 0.18);
  } else if (t < 0.9) {
    big('GO!');
    if (lastCount !== 0) beep(880, 880, 0.5);
  } else if (game.over !== null) {
    big(alive.length === 1 ? (me?.alive ? 'You win!' : `${nameOf(game.players.indexOf(alive[0]))} wins`) : alive.length ? 'Time is up' : 'Draw', true);
  } else if (t > TIDE.start && t < TIDE.start + 2.5) big('The tide is coming in!', true);
  else if (me && !me.alive && performance.now() - (outSince[seat] ?? 0) < 2500) big('You are out', true);
  else big('');
  lastCount = t < 0 ? count : 0;
  set('tip', t < 0 && me ? CONTROLS : !me ? 'This game already started. You play in the next one.' : '');
}

// ---------- drawing ----------

const canvas = $('view');
const ctx = canvas.getContext('2d');
const DELAY = 70; // ms behind the server for everyone else

function others(now) {
  const at = now - DELAY;
  let i = snaps.length - 1;
  while (i > 0 && snaps[i].at > at) i -= 1;
  const a = snaps[i];
  const b = snaps[i + 1] ?? a;
  const k = Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at || 1)));
  return b.players.map((q, n) => {
    const p = a.players[n];
    return q && p ? { ...q, x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k } : q;
  });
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
  // The whole board when it fits, or else a window that follows you.
  const roomy = innerWidth - 2 * 208 >= size * 22;
  document.body.classList.toggle('tight', !roomy);
  const top = roomy ? 80 : 100; // names above the first row stay clear of the clock
  const space = { w: innerWidth - (roomy ? 2 * 208 : 0), h: innerHeight - top - (touch && !roomy ? 150 : 12) }; // thumbs need room below the board
  const fit = Math.min(space.w, space.h) / size;
  const follow = fit < 22 && me?.alive;
  const px = Math.max(1, Math.floor((follow ? Math.max(34, fit) : fit) * dpr));
  const place = (room, start, middle) => {
    const spare1 = room * dpr - size * px;
    if (spare1 >= 0) return start * dpr + spare1 / 2;
    return start * dpr + Math.max(spare1, Math.min(0, (room * dpr) / 2 - (middle + 0.5) * px));
  };

  const players = others(now);
  const rest = 1 - spare / DT; // the part of our newest step that is still to come
  if (me?.alive) players[seat] = { ...me, x: me.x + slip.x - stride.x * rest, y: me.y + slip.y - stride.y * rest };
  if (me) Object.assign(eye, { x: players[seat].x, y: players[seat].y });
  const since = Math.min(6, (now - game.at) / 1000 / DT); // ticks since the last news
  const bubbles = game.bubbles.map((b) => (b.fly ? { ...b, fly: Math.max(0.01, b.fly - since) } : { ...b, fuse: b.fuse - since }));

  ctx.save();
  if (follow) { ctx.beginPath(); ctx.rect(0, top * dpr, w, h); ctx.clip(); }
  ctx.translate(Math.round(place(space.w, roomy ? 208 : 0, eye.x)), Math.round(place(space.h, top, eye.y)));
  ctx.scale(px, px);
  const { rings, warn } = tideOf(seconds(game), size);
  drawBoard(ctx, {
    map: game.map, size, grid: board.grid, t: now / 1000, bubbles, blasts: game.blasts, players, seat, rings, warn,
    names: players.map((p, i) => (p ? nameOf(i) : '')),
    gone: players.map((p, i) => (p?.alive ? 0 : Math.min(1, (now - (outSince[i] ?? -1e9)) / 900))),
  }, px);
  ctx.restore();
}

if (page !== window) {
  requestAnimationFrame(frame);
  const code = codeInLink();
  if (code) connect({ t: 'arcadeJoin', code, token: store(sessionStorage, `arcade:${code}`) });
  else connect({ t: 'arcade', solo: location.search === '?solo' });
}
