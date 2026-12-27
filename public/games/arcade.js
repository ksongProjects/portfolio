// The demo of Puddle Kings: one map, one weapon, three easy bots. The full game is the phone app.
import { TRACKS, actionOf, calm, firstKey, keyName, keysOf, options, store } from './arcade-options.js';
import { createFlow } from './arcade-flow.js';
import { onSettings, openSettings, openSheet, sheetOpen } from './arcade-settings.js';
import { hurryMusic, isMuted, nextMusic, play, playMusic, setMuted, wakeSound } from './arcade-sound.js';
import { PIT, debris, drawAvatar, drawBoard, drawIcon } from './arcade-draw.js';
import { findServer } from './server-url.js';
import { storeButtons } from './stores.js';
import { invitePath, roomCode } from './app-links.js';
import { BRICKS, BUILDS, COLORS, DIRS, DT, HEARTS, PISTOL, TIDE, angleTo, buildCell, canBuild, isBox, landingOf, move, seconds, tideOf, unpack, unpackBoard } from './demo-rules.js';

// The site shows this page in a frame at /mini-games. Game links point there, not here.
const page = window.parent;
if (page === window) location.replace(`/mini-games${location.hash}`);

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const icon = (name, size = 96) => { const c = el('canvas', { width: size, height: size }); c.setAttribute('aria-hidden', 'true'); drawIcon(c, name); return c; };

const avatar = (i, size = 64) => { const c = el('canvas', { width: size, height: size, className: 'avatar' }); c.setAttribute('aria-hidden', 'true'); drawAvatar(c, i); return c; };

const WALK = ['up', 'left', 'down', 'right'];
const walkKeys = () => [0, 1].map((n) => WALK.map((a) => options.keys[a][n])).filter((set) => set.every(Boolean)).map((set) => set.map(keyName).join(' ')).join(' or ') || WALK.map(firstKey).join(' ');
const shortHelp = () => (touch ? 'Drag on the left to walk. Drag the round button to aim, let go to shoot\nBreak boxes for bricks, tap a button to build' : `${walkKeys()}: walk · hold the mouse button to aim, let go to shoot\nBreak boxes for bricks · right click builds a wall · ${keysOf('roof')} builds a roof`);
/** What each key or touch does, for the help page. */
const help = () => (touch
  ? [['Walk', 'Drag on the left'], ['Aim', 'Drag the round button'], ['Shoot', 'Let go'], ['Do not shoot', 'Back to the middle, then let go'], ['Wall', 'Tap: in front of you'], ['Roof', 'Tap: over yourself'], ['Turret', 'Tap: in front of you']]
  : [['Walk', `${walkKeys()}, two at once for diagonal`], ['Aim', `Hold the mouse button, or ${keysOf('fire')}, and point`], ['Shoot', 'Let go'], ['Do not shoot', 'Right click while you aim'], ['Wall', `Right click, or ${keysOf('wall')}`], ['Roof', keysOf('roof')], ['Turret', keysOf('turret')]]);

let ws = null;
let seat = -1;
let lobby = null;
let board = null; // { size, grid, walls, roofs } from the server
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
let shake = 0;

// ---------- screens ----------

const tracks = Object.keys(TRACKS);
const MENU_TRACK = tracks[0];
function music() {
  if (!$('notice').hidden) playMusic(null);
  else if ($('game').hidden) { playMusic(options.lobbyMusic ? MENU_TRACK : null); nextMusic(tracks[1]); } else playMusic(tracks[1]);
}

function show(id) {
  for (const s of ['front', 'results', 'notice']) $(s).hidden = s !== id;
  $('game').hidden = id !== 'game';
  $('touch').hidden = !touch || id !== 'game';
  $('cabinet').hidden = id !== 'game';
  music();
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
function leave() { quit(); show('front'); }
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

function playDemo() {
  wakeSound();
  quit();
  connect({ t: 'arcade', demo: true });
}
$('playDemo').onclick = playDemo;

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
  socket.onopen = () => socket.send(JSON.stringify(first));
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
      window.focus();
    } else if (msg.t === 'arcadeLobby') onLobby(msg);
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

// ---------- pages ----------

const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`; // four at most
const nameOf = (i) => (i === seat ? 'You' : lobby.players[i]?.name ?? `Player ${i + 1}`);

document.querySelectorAll('.stores').forEach((box) => box.append(...storeButtons()));
const cost = (what) => `${BUILDS[what].cost} ${BUILDS[what].cost === 1 ? 'brick' : 'bricks'}`;
const BUILD_HELP = { wall: { name: `Wall, ${cost('wall')}`, about: `Takes ${BUILDS.wall.hits} hits. You walk through your own` }, roof: { name: `Roof, ${cost('roof')}`, about: 'Stops one shot from above' }, turret: { name: `Turret, ${cost('turret')}`, about: `Shoots at rivals by itself. Takes ${BUILDS.turret.hits} hits, one for each player` } };
$('guide').append(...Object.entries({ pistol: PISTOL, ...BUILD_HELP }).map(([key, { name, about }]) => el('li', {}, icon(key), el('span', {}, el('b', { textContent: name }), `${about}.`))));
document.querySelectorAll('.crew').forEach((crew) => crew.append(...[1, 0, 2].map((i) => avatar(i, 128))));

const buildButtons = [...document.querySelectorAll('[data-build]')];
for (const b of buildButtons) {
  const what = b.dataset.build;
  drawIcon(b.querySelector('canvas'), what);
  b.setAttribute('aria-label', `Build a ${what} for ${cost(what)}`);
  b.title = `${BUILD_HELP[what].name}. ${BUILD_HELP[what].about}`;
  b.onclick = () => { b.blur(); askBuild(what, false); };
}
drawIcon($('bricks').firstChild, 'brick');
for (const c of document.querySelectorAll('#weapon canvas, #aimPad canvas')) drawIcon(c, 'pistol');
$('weapon').querySelector('b').textContent = PISTOL.name;
/** Puts the chosen keys and switches everywhere they show. */
function useOptions() {
  $('keys').replaceChildren(...help().flatMap(([what, how]) => [el('dt', { textContent: what }), el('dd', { textContent: how })]));
  for (const b of buildButtons) b.querySelector('kbd').textContent = firstKey(b.dataset.build);
  document.body.classList.toggle('lefty', options.lefty);
  keys.length = 0;
}
onSettings((key) => { useOptions(); if (key === 'lobbyMusic') music(); }, music);
document.querySelectorAll('.openSettings').forEach((b) => { b.onclick = () => { b.blur(); keys.length = 0; openSettings(); }; });

function onLobby(msg) {
  const before = lobby;
  lobby = msg;
  if (msg.phase === 'play') {
    if (before?.phase !== 'play') {
      Object.assign(slip, { x: 0, y: 0 });
      game = null;
      flow.clear();
      waiting = [];
      endAim(false);
      shotAt = -1e9;
      kicks = [];
      outSince = [];
      effects = [];
      buildWish = null;
      hurryMusic(false);
      tips = null;
      $('news').replaceChildren();
      document.activeElement?.blur(); // so Space aims instead of pressing a button
    }
    show('game');
    return;
  }

  if (before?.phase !== 'play' || !msg.result) return;
  hurryMusic(false);
  const { winner, order } = msg.result;
  const mine = order.find((o) => o.seat === seat);
  const kos = (o) => (o.kos ? `${o.kos} ${o.kos === 1 ? 'knockout' : 'knockouts'}` : '');
  const entry = (o, className, ...children) => { const li = el('li', { className }, ...children); li.style.setProperty('--color', COLORS[o.seat]); return li; };
  $('podium').replaceChildren(...order.slice(0, 3).map((o) => entry(o, `place${Math.min(3, o.place)}${o.seat === seat ? ' me' : ''}`, avatar(o.seat, 160), el('b', { textContent: nameOf(o.seat) }), el('div', {}, el('strong', { textContent: o.place }), el('small', { textContent: kos(o) })))));
  $('resultList').replaceChildren(...order.slice(3).map((o) => entry(o, o.seat === seat ? 'me' : '', `${o.place}. ${nameOf(o.seat)}`, el('span', { textContent: kos(o) }))));
  $('resultTitle').textContent = winner === seat ? 'You win!' : mine?.place > 1 ? `You came ${nth(mine.place)}` : 'It is a draw';
  keys.length = 0;
  play(winner === seat ? 'win' : 'lose');
  show('results');
}
$('rematch').onclick = () => { play('start'); send({ t: 'start' }); };
document.querySelectorAll('.openHowto').forEach((b) => { b.onclick = () => { useOptions(); openSheet($('howto')); }; });
$('heartCount').textContent = HEARTS;
$('tideHelp').textContent = `After ${TIDE.start} seconds the tide comes in from the sides. When time is up, most knockouts wins.`;
$('buildHelp').textContent = `You carry up to ${BRICKS.most}. Boxes with iron bands take three hits, and boxes grow back.`;

// ---------- state ----------

/**
 * The server decides, but its news is always a little old. For our own player we take the
 * server's place and walk our newest steps again. The others are drawn slightly in the past.
 */
function onState(msg) {
  if (!board) return;
  const fresh = Object.assign(unpack(msg), board, { at: performance.now() });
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
    if (isBox(a.grid[i]) && a.grid[i] !== b.grid[i] && b.grid[i] !== '~') scatter(i % b.size, Math.floor(i / b.size), debris, isBox(b.grid[i]) ? 3 : 7, 2.6);
  }
  const side = (x) => (x / (b.size - 1)) * 2 - 1; // where on the board, for the ears
  const known = new Set(a.shots.map((o) => o.id));
  const flying = new Set(b.shots.map((o) => o.id));
  const mine = b.players[seat];
  for (const o of b.shots) {
    if (known.has(o.id)) continue;
    if (o.owner === seat) continue; // seen and heard when we let go
    muzzle(o.turret ? -1 : o.owner, o.fx, o.fy, side(o.fx));
  }
  for (const o of a.shots) {
    if (flying.has(o.id)) continue; // still in the air, or else it has come down
    scatter(o.x, o.y, ['#7fd4ff', '#ffffff', '#2f9bff'], 12, 4);
    play('splash', side(o.x));
    if (mine?.alive && options.shake) shake = Math.max(shake, 4 - Math.hypot(mine.x - o.x, mine.y - o.y));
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
  const old = a.players[seat];
  if (mine?.alive && old?.alive && mine.bricks > old.bricks) { play('brick'); add({ x: mine.x + 0.5, y: mine.y - 0.4, text: '+1 brick', color: '#ffc27d', life: 0.8 }); }
  const broken = [...b.grid].findIndex((c, i) => isBox(a.grid[i]) && a.grid[i] !== c && c !== '~');
  if (broken >= 0) play('crack', side(broken % b.size));
  b.players.forEach((p, i) => {
    const old = a.players[i];
    if (!p || !old?.alive || p.alive) return;
    outSince[i] = b.at;
    scatter(old.x, old.y, [COLORS[i], '#ffffff'], 22, 4.5, 0.8);
    if (p.by === seat && i !== seat) add({ x: old.x + 0.5, y: old.y, text: 'Knockout!', color: '#ffd23f', life: 1.4 });
    if (i === seat) shake = options.shake ? 9 : 0;
    const text = p.by < 0 ? `The tide took ${nameOf(i)}` : p.by === i ? `${nameOf(i)} got ${i === seat ? 'your' : 'their'} own water` : `${nameOf(p.by)} got ${nameOf(i)}`;
    tell(text);
    play(i === seat ? 'out' : 'knockout', i === seat ? 0 : side(old.x));
  });
  b.players.forEach((p, i) => {
    const lost = (a.players[i]?.hearts ?? 0) - (p?.hearts ?? 0);
    if (!p?.alive || lost <= 0) return;
    add({ x: p.x + 0.5, y: p.y - 0.4, text: `−${lost} ♥`, color: i === seat ? '#ff8d9a' : '#ffffff', life: 1 });
    if (i !== seat) return;
    play('hit');
    if (options.shake) shake = Math.max(shake, 7);
  });
  if (mine?.alive && !mine.load && a.players[seat]?.load) play('ready');
}
/** A weapon goes off: a kick, a puff and a sound. */
function muzzle(who, x, y, pan) {
  if (who >= 0) kicks[who] = performance.now(); // a turret has no hands
  scatter(x, y, ['#ffffff', '#bfe9ff'], 4, 2, 0.35);
  play('launch', pan);
}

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
  const all = PISTOL.reload / DT;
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
  if (loadLeft() > 0.02) { if (loadLeft() * PISTOL.reload > 0.25) play('empty'); return; }
  shotAt = performance.now();
  me.aim = angleTo(me, to);
  muzzle(seat, me.x, me.y, (me.x / (game.size - 1)) * 2 - 1);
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
  if ($('game').hidden || !action) return;
  if (action === 'full') { if (extra) toggleFull(); return; }
  if (action === 'sound') { if (extra) toggleSound(); return; }
  e.preventDefault();
  if (!e.repeat) press(e.code, WAYS[action] ?? action);
});
addEventListener('keyup', (e) => release(e.code));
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
  const reach = far < 16 ? 0 : ((Math.min(1, far / PAD) * PISTOL.range) / far);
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
function tipsFor() {
  const first = (key) => { const n = Number(store(localStorage, `arcade:told:${key}`)) || 0; store(localStorage, `arcade:told:${key}`, String(n + 1)); return n < 3; };
  return first('keys') ? shortHelp() : '';
}
let lastCount = null;
let lastLeft = null;
function updateText() {
  const t = seconds(game);
  const me = game.players[seat];
  const target = t < TIDE.start ? TIDE.start : TIDE.start + tideOf(0, game.size).last * TIDE.every + TIDE.end;
  const left = Math.max(0, Math.ceil(target - Math.max(0, t)));
  set('clock', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  $('times').classList.toggle('soon', left <= 10 && t > 0);
  if (left <= 5 && left > 0 && t > 1 && lastLeft !== left) play('tick');
  lastLeft = left;
  hurryMusic(t > TIDE.start && game.over === null);
  set('phase', t >= TIDE.start ? 'Ends in' : 'Tide in');

  const score = (p) => (p.kos ? `${p.kos} KO` : '');
  when('fighters', game.players.map((p, i) => p && `${p.alive}${score(p)}${p.hearts}${nameOf(i)}`).join(), (list) => {
    list.replaceChildren(...game.players.flatMap((p, i) => {
      if (!p) return [];
      const li = el('li', { className: `${i === seat ? 'me' : ''} ${p.alive ? '' : 'out'}` }, avatar(i), el('div', {}, el('span', { textContent: nameOf(i) }), el('small', { title: `${p.hearts} of ${p.most} hearts` })), el('b', { textContent: score(p) }));
      li.style.setProperty('--color', COLORS[i]);
      li.style.setProperty('--hp', `${(100 * p.hearts) / p.most}%`);
      return [li];
    }));
  });
  $('mine').hidden = !me;
  if (me) {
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
  } else if (game.over !== null) {
    const left = game.players.flatMap((p, i) => (p?.alive ? [i] : []));
    big(left.length > 1 ? 'Time is up' : !left.length ? 'Draw' : left[0] === seat ? 'You win!' : `${nameOf(left[0])} wins`, true);
  } else if (me && !me.alive) big(performance.now() - (outSince[seat] ?? 0) > 2500 ? 'Fast forward ▸▸' : 'You are out', true);
  else if (t > TIDE.start && t < TIDE.start + 2.5) big('The tide is coming in!', true);
  else big('');
  lastCount = t < 0 ? count : 0;
  tips ??= tipsFor();
  set('tip', t < 0 && me ? tips : '');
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
  const aimed = to && { range: PISTOL.range, ready: left < 0.02, place: { ...landingOf(game, { ...me, ...players[seat] }, to), splash: PISTOL.splash, left: 0 } };

  for (const e of effects) e.age += dt;
  effects = effects.filter((e) => e.age < e.life);
  shake *= Math.exp(-dt * 11);
  const jolt = () => (shake > 0.2 ? (Math.random() - 0.5) * shake * dpr : 0);

  ctx.save();
  ctx.beginPath(); ctx.roundRect(hole.x, hole.y, hole.w, hole.h, 10 * dpr); ctx.clip();
  Object.assign(view, { x: Math.round(place(hole.x, hole.w, across, PIT.side, eye.x)), y: Math.round(place(hole.y, hole.h, down, PIT.top, eye.y)), px, dpr });
  ctx.translate(view.x + Math.round(jolt()), view.y + Math.round(jolt()));
  ctx.scale(px, px);
  const { rings, warn } = tideOf(seconds(game), size);
  let plan = null; // where a wall would go, shown only while the mouse points close by
  if (!touch && me?.alive && me.bricks && !to && game.tick >= 0 && mousePoint()) {
    const [x, y] = buildCell(me, 'wall', mousePoint());
    const at = mousePoint();
    if (Math.hypot(at.x - me.x, at.y - me.y) < 3 && canBuild(game, seat, 'wall', x, y)) plan = { x, y };
  }
  drawBoard(ctx, {
    calm,
    size, grid: board.grid, walls: board.walls, roofs: board.roofs, plan, t: now / 1000, shots, blasts: game.blasts, players, seat, rings, warn,
    effects,
    aim: aimed,
    loaded: 1 - left,
    kicks: kicks.map((at) => Math.max(0, 1 - (now - at) / 160)),
    point: seconds(game) < 1.5,
    names: players.map((p, i) => (p && options.names && i !== seat ? nameOf(i) : '')),
    gone: players.map((p, i) => (p?.alive ? 0 : Math.min(1, (now - (outSince[i] ?? -1e9)) / 900))),
  }, px);
  ctx.restore();
}

useOptions();
if (page !== window) {
  requestAnimationFrame(frame);
  const code = codeInLink();
  const token = store(sessionStorage, `arcade:${code}`);
  if (code && token) connect({ t: 'arcadeJoin', code, token });
  else if (roomCode(code)) page.location.replace(invitePath(roomCode(code))); // an older invitation: that page opens the app
  else show('front');
}
