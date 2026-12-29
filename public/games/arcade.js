// The demo of Puddle Kings: one map, one weapon, three easy bots. The full game is the phone app.
import { TRACKS, actionOf, calm, firstKey, options, store } from './arcade-options.js';
import { createFlow } from './arcade-flow.js';
import { onSettings, openSettings, openSheet, sheetOpen } from './arcade-settings.js';
import { hurryMusic, isMuted, nextMusic, play, playMusic, setMuted, wakeSound } from './arcade-sound.js';
import { PIT, debris, drawAvatar, drawBoard, drawIcon, lockOn } from './arcade-draw.js';
import { findServer } from './server-url.js';
import { SCENES, VIEW, paintScene } from './help-scenes.js';
import { storeButtons } from './stores.js';
import { invitePath, roomCode } from './app-links.js';
import { pickOf, shotAhead, shotOn, targetsOf, walkPick } from './demo-aim.js';
import { BRICKS, BUILDS, COLORS, DASH, DIRS, DT, HEARTS, PISTOL, TIDE, angleTo, buildCell, canBuild, isBox, landingOf, move, seconds, splashOf, tideOf, unpack, unpackBoard } from './demo-rules.js';

// The site shows this page in a frame at /mini-games. Game links point there, not here.
const page = window.parent;
if (page === window) location.replace(`/mini-games${location.hash}`);

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const icon = (name, size = 96) => { const c = el('canvas', { width: size, height: size }); c.setAttribute('aria-hidden', 'true'); drawIcon(c, name); return c; };

const avatar = (i, size = 64) => { const c = el('canvas', { width: size, height: size, className: 'avatar' }); c.setAttribute('aria-hidden', 'true'); drawAvatar(c, i); return c; };

const shortHelp = () => (touch ? 'Left thumb walks, and the yellow box goes to the rival you walk towards\nTap on the right to splash them, hold to keep going. The boot dashes: nothing hurts you while you do' : `The yellow box goes to the rival you walk towards. ${firstKey('fire')} splashes them, hold it to keep going\nOr click on a rival. ${firstKey('dash')} dashes: nothing hurts you while you do`);

let ws = null;
let seat = -1;
let lobby = null;
let board = null; // { wide, tall, grid, walls, roofs } from the server
let game = null; // the newest state, with our own newest steps already added
const flow = createFlow(); // moves the others smoothly
let sent = 0;
let waiting = []; // our inputs that the server has not used yet
let stride = { x: 0, y: 0 }; // our newest step, so drawing can go smoothly between two ticks
const slip = { x: 0, y: 0 }; // where we are drawn minus where we are, fading out
let aim = null; // while a button, key or thumb is down: { from: 'mouse', 'key' or 'pad', since }
let loose = false; // a shot that was asked for and leaves with the next move, or as soon as the weapon is ready
let pointed = false; // the mouse says where to shoot, and not the yellow box
let picked = -1; // the seat we aim at, see demo-aim.js
let pickedAt = 0;
let targets = []; // everyone we could pick
let dashWish = 0; // until when a dash that was asked for may still start
let roundsLeft = 0; // after our last shot, by our own count
let trail = []; // where everyone was a moment ago, to see which way they are going: { tick, players }
let pace = { x: 0, y: 0 }; // our own, in cells a second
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
  letGo();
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
for (const c of document.querySelectorAll('.dash canvas')) drawIcon(c, 'dash');
$('dash').onclick = () => { $('dash').blur(); askDash(); };
$('weapon').querySelector('b').textContent = PISTOL.name;
/** Puts the chosen keys and switches everywhere they show. */
function useOptions() {
  for (const b of buildButtons) b.querySelector('kbd').textContent = firstKey(b.dataset.build);
  for (const what of ['fire', 'dash']) for (const b of document.querySelectorAll(`.${what}Key`)) b.textContent = firstKey(what);
  $('dash').querySelector('kbd').textContent = firstKey('dash');
  for (const li of document.querySelectorAll('[data-price]')) li.querySelector('kbd').textContent = firstKey(li.dataset.price);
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
      letGo();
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
document.querySelectorAll('.openHowto').forEach((b) => { b.onclick = () => { useOptions(); openSheet($('howto')); requestAnimationFrame(teach); }; });

// The help page moves only while it is open.
const lessons = [...document.querySelectorAll('[data-scene]')];
for (const li of document.querySelectorAll('[data-price]')) {
  const what = li.dataset.price;
  const price = el('span', { className: 'price' }, icon('brick', 48), String(BUILDS[what].cost));
  price.setAttribute('aria-label', cost(what));
  li.append(price, el('kbd', { textContent: firstKey(what) }));
}
function teach(now = 0) {
  if (!$('howto').open) return;
  for (const c of lessons) {
    const scene = SCENES[c.dataset.scene];
    const width = Math.round(lessons[0].clientWidth * Math.min(2, devicePixelRatio));
    if (c.width !== width) Object.assign(c, { width, height: Math.round((width * VIEW.h) / VIEW.w) });
    paintScene(c.getContext('2d'), scene, calm ? scene.still : now / 1000, width, { drawBoard, lockOn, splashOf, touch });
  }
  if (!calm) requestAnimationFrame(teach);
}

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
    if (fresh.tick >= 0) for (const { input } of waiting) move(fresh, me, input.dir, input.also, input.dash);
    if (drawn) Object.assign(slip, { x: drawn.x - me.x, y: drawn.y - me.y });
    if (Math.hypot(slip.x, slip.y) > 1.5) Object.assign(slip, { x: 0, y: 0 });
  }
  flow.push(fresh, fresh.at);
  if (trail.length && fresh.tick < trail[0].tick) trail = []; // a new match
  trail.push({ tick: fresh.tick, players: fresh.players.map((p) => p && { ...p }) });
  while (fresh.tick - trail[0].tick > 10) trail.shift();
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
    if (isBox(a.grid[i]) && a.grid[i] !== b.grid[i] && b.grid[i] !== '~') scatter(i % b.wide, Math.floor(i / b.wide), debris, isBox(b.grid[i]) ? 3 : 7, 2.6);
  }
  const side = (x) => (x / (b.wide - 1)) * 2 - 1; // where on the board, for the ears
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
      const [x, y] = [i % b.wide, Math.floor(i / b.wide)];
      scatter(x, y, is > was ? ['#ffffff', '#e8d9c4'] : ['#d9704a', '#8f3d25', '#f08a5c'], is ? 5 : 11, is > was ? 1.6 : 3);
      play(is > was ? 'build' : 'crack', side(x));
    }
  }
  const old = a.players[seat];
  if (mine?.alive && old?.alive && mine.bricks > old.bricks) { play('brick'); add({ x: mine.x + 0.5, y: mine.y - 0.4, text: '+1 brick', color: '#ffc27d', life: 0.8 }); }
  const broken = [...b.grid].findIndex((c, i) => isBox(a.grid[i]) && a.grid[i] !== c && c !== '~');
  if (broken >= 0) play('crack', side(broken % b.wide));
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
  if (mine?.alive && old?.alive && mine.rounds > old.rounds) play('ready');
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
  if (!playing() || !me?.alive) { loose = false; return; }
  spare = Math.min(spare + dt, 0.1);
  while (spare >= DT) {
    spare -= DT;
    stride = { x: 0, y: 0 };
    if (waiting.length > 40) continue; // the connection is stuck, so wait for the server
    const input = readInput();
    sent += 1;
    waiting.push({ n: sent, input });
    send({ t: 'act', n: sent, d: input.dir, e: input.also, ...(input.dash && { a: 1 }), b: input.build ? BUTTON[input.build] : input.fire, ...(input.aim && { x: Math.round(input.aim.x * 100) / 100, y: Math.round(input.aim.y * 100) / 100 }) });
    if (game.tick >= 0 && game.over === null) {
      const { x, y } = me;
      move(game, me, input.dir, input.also, input.dash);
      stride = { x: me.x - x, y: me.y - y };
    }
    pace = { x: stride.x / DT, y: stride.y / DT };
  }
}

// ---------- input ----------

const WAYS = { up: 1, right: 2, down: 3, left: 4 }; // as in DIRS
const keys = []; // held down, newest last: { code, what }
const HOLD = 220; // ms; a button that stays down this long keeps firing
const EARLY = 250; // ms; what was asked for this long before it is ready still happens
const FRESH = 400; // ms; this long after a shot our own count is newer than the server's
let shootTo = null; // where to shoot with the next move
let stick = null;
let flick = []; // a push of the stick so short that no move has used it yet
let buildWish = null; // what to build with the next move: { what, to }

/** The place under the mouse, in cells. */
const mousePoint = () => (mouse && view.px ? { x: (mouse.x * view.dpr - view.x) / view.px - 0.5, y: (mouse.y * view.dpr - view.y) / view.px - 0.5 } : null);
/** Builds where the mouse points, or without it a wall in front of us and a roof above. */
function askBuild(what, pointed = true) {
  const me = game?.players[seat];
  if (!me?.alive || game.tick < 0 || game.over !== null) return;
  const to = pointed ? mousePoint() : null;
  if (canBuild(game, seat, what, ...buildCell(me, what, to))) { buildWish = { what, to }; return; }
  const why = me.bricks < BUILDS[what].cost ? `Needs ${cost(what)}` : what === 'turret' && [...game.walls.values()].some((b) => b.turret && b.owner === seat) ? 'One turret at a time' : 'No room here';
  refuse(me, why);
}
/** Says above our head why something did not work, and stays on the board when we are at its edge. */
function refuse(me, why) {
  play('empty');
  const half = why.length * 0.12; // about, in cells
  add({ x: Math.max(half, Math.min(game.wide - half, me.x + 0.5)), y: me.y - 0.4, text: why, color: '#ffc27d', life: 1 });
}

/** The speed of every seat, in cells a second. */
function paces() {
  const then = trail[0];
  const time = then ? (game.tick - then.tick) * DT : 0;
  return game.players.map((p, i) => {
    if (i === seat) return pace;
    const was = then?.players[i];
    return p?.alive && was?.alive && time >= 0.05 ? { x: (p.x - was.x) / time, y: (p.y - was.y) / time } : { x: 0, y: 0 };
  });
}
/** Where a shot would go now, or null. */
function shotNow() {
  const me = game?.players[seat];
  if (!me?.alive) return null;
  if (pointed) return mousePoint();
  return targets.length ? shotOn(game, seat, picked, paces()) : shotAhead(game, seat, paces());
}
const roundsNow = () => (performance.now() - shotAt < FRESH ? roundsLeft : game?.players[seat]?.rounds ?? 0);
const waitAll = () => (roundsNow() > 0 ? PISTOL.gap : PISTOL.reload);
/** Seconds until the next shot can leave. */
function waitLeft() {
  const me = game?.players[seat];
  if (!me) return 0;
  const since = (performance.now() - shotAt) / 1000;
  return Math.max(0, since * 1000 < FRESH ? waitAll() - since : me.load * DT - (performance.now() - game.at) / 1000);
}
const loadLeft = () => Math.min(1, waitLeft() / waitAll()); // the part of it that is still to come
function askShot() {
  if (!game?.players[seat]?.alive || game.tick < 0 || game.over !== null) return;
  if (waitLeft() * 1000 <= EARLY) loose = true; else play('empty');
}
function startAim(from) {
  if (aim || !game?.players[seat]?.alive || game.over !== null) return;
  aim = { from, since: performance.now() };
  pointed = from === 'mouse' && !pointAt();
  askShot();
}
function endAim() { aim = null; }
function pick(id) {
  if (id === picked || id < 0) return;
  picked = id;
  play('ready');
}
const STEADY = 80; // ms; a thumb passes other ways on its way to the one it means
const AGAIN = 400; // ms; the same way twice within this is the next rival there
let heading = { way: 0, since: 0, again: false, before: 0, until: 0 }; // where we walk, as main way * 5 + second way, and where we did before
/** Walking is aiming: the yellow box goes to whoever you walk towards. */
function steer(me, dir, also) {
  const way = dir * 5 + also;
  const t = performance.now();
  const choose = (to, again) => {
    const [a, b] = [DIRS[Math.floor(to / 5)], DIRS[to % 5]];
    pick(walkPick(targets, me, picked, a[0] + b[0], a[1] + b[1], again));
  };
  if (way !== heading.way) {
    if (!way && t - heading.since < STEADY && !heading.again) choose(heading.way, false); // a quick flick counts too
    const again = !!way && !heading.way && way === heading.before && t - heading.until < AGAIN;
    heading = { way, since: t, again, before: way ? heading.before : heading.way, until: way ? heading.until : t };
  }
  if (!way || aim?.from === 'mouse' || (!heading.again && t - heading.since < STEADY)) return;
  choose(way, heading.again);
  heading.again = false;
}
/** The mouse is on somebody in range: pick them. */
function pointAt() {
  const at = mousePoint();
  if (!at || !game?.players[seat]?.alive) return false;
  const near = targetsOf(game, seat, picked).map((o) => ({ id: o.id, far: Math.hypot(o.x - at.x, o.y - at.y) })).filter((o) => o.far < 1.3).sort((a, b) => a.far - b.far)[0];
  if (near) pick(near.id);
  return !!near;
}
/** While it stays down: is there something worth a shot? Nobody the water cannot hurt yet, and a box only when the mouse points at it. */
function worth(me) {
  if (pointed) return true;
  const foe = game.players[picked];
  return targets.length > 0 && !!foe && foe.safe * DT < PISTOL.flight[0] + PISTOL.flight[1] * Math.hypot(foe.x - me.x, foe.y - me.y) + 0.3;
}
function shoot(me) {
  const to = shotNow();
  if (!to) { if (loose) refuse(me, 'Too close'); return; }
  roundsLeft = Math.max(0, roundsNow() - 1);
  shootTo = to;
  shotAt = performance.now();
  me.aim = angleTo(me, to);
  muzzle(seat, me.x, me.y, (me.x / (game.wide - 1)) * 2 - 1);
}
function askDash() {
  const me = game?.players[seat];
  if (!me?.alive || game.tick < 0 || game.over !== null) return;
  if (me.wind * DT * 1000 > EARLY) { play('empty'); return; }
  dashWish = performance.now() + EARLY + 50;
}
/** Everything off: no key, no thumb, no shot. */
function letGo() {
  keys.length = 0;
  trail = [];
  flick = [];
  stick = aim = shootTo = buildWish = null;
  loose = pointed = false;
  picked = -1;
  targets = [];
  dashWish = 0;
  $('stick').hidden = true;
  padHome();
}

function press(code, what) {
  if (what === 'fire') { startAim('key'); return; }
  if (what === 'dash') { askDash(); return; }
  if (BUILDS[what]) { askBuild(what); return; }
  if (!keys.some((k) => k.code === code)) keys.push({ code, what });
}
function release(code) {
  if (actionOf(code) === 'fire' && aim?.from === 'key') endAim();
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
addEventListener('blur', letGo);

function readInput() {
  const held = keys.map((k) => k.what);
  // The newest direction, and with it the newest one across: that is a diagonal.
  const ways = stick?.ways.length ? stick.ways : flick.length ? flick : held.filter((k) => typeof k === 'number').reverse();
  flick = [];
  const dir = ways[0] ?? 0;
  const me = game.players[seat];
  const also = ways.find((k) => k % 2 !== dir % 2) ?? 0;
  if (dir) me.dir = dir; // turn first, then shoot
  steer(me, dir, dir ? also : 0);
  const live = game.tick >= 0 && game.over === null;
  const holds = aim && performance.now() - aim.since >= HOLD && live && worth(me);
  if ((loose || holds) && waitLeft() <= 0.01) { shoot(me); loose = false; }
  const dash = dashWish > performance.now() && !me.wind && live ? 1 : 0;
  if (dash) { dashWish = 0; scatter(me.x, me.y + 0.3, ['#ffffff', '#d5e6ff'], 8, 2.2, 0.4); play('build'); }
  const input = { dir, also, dash, aim: shootTo, fire: shootTo ? 1 : 0, build: '' };
  if (!shootTo && buildWish) { Object.assign(input, { build: buildWish.what, aim: buildWish.to }); buildWish = null; }
  shootTo = null;
  return input;
}

const canvas = $('view');
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mouse = { x: e.clientX, y: e.clientY }; if (playing()) pointed = !pointAt() && aim?.from === 'mouse'; });
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || $('game').hidden) return;
  mouse = { x: e.clientX, y: e.clientY };
  if (e.button === 2) { askBuild('wall'); return; }
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId); // so letting go beside the board counts too
  startAim('mouse');
});
canvas.addEventListener('pointerup', (e) => { if (e.button === 0 && aim?.from === 'mouse') endAim(); });
canvas.addEventListener('pointercancel', () => { if (aim?.from === 'mouse') endAim(); });

// On a touch screen one half is for walking and aiming and the other is a button, wherever the thumbs come down. As in the app: a tap on the
// shooting side shoots at the yellow box, and holding it down keeps firing. Two taps on the walking side are a dash.
const pad = $('aimPad');
const STICK = 44;
const TWICE = 260; // ms; two taps within this are a dash
let thumb = null; // the one that shoots: its id
let tapped = 0; // when the walking side was last tapped
const knob = (box, dx, dy) => { box.firstElementChild.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : ''; };
/** Back to its corner. */
function padHome() {
  thumb = null;
  pad.style.translate = '';
  pad.classList.remove('down');
}
function touchDown(e) {
  wakeSound();
  if (e.pointerType === 'mouse' || $('touch').hidden) return;
  e.preventDefault();
  if (e.target === pad || (e.clientX > innerWidth / 2) !== options.lefty) {
    if (thumb !== null) return;
    const box = pad.getBoundingClientRect();
    thumb = e.pointerId;
    pad.classList.add('down');
    pad.style.translate = `${e.clientX - box.x - box.width / 2}px ${e.clientY - box.y - box.height / 2}px`;
    startAim('pad');
  } else if (!stick) {
    if (performance.now() - tapped < TWICE) { tapped = 0; askDash(); }
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, ways: [], at: performance.now(), moved: false };
    $('stick').hidden = false;
    Object.assign($('stick').style, { left: `${stick.x}px`, top: `${stick.y}px` });
    knob($('stick'), 0, 0);
  } else return;
  e.target.setPointerCapture(e.pointerId);
}
function touchMove(e) {
  if (stick?.id === e.pointerId) {
    let [dx, dy] = [e.clientX - stick.x, e.clientY - stick.y];
    let far = Math.hypot(dx, dy);
    if (far > STICK) { // the stick comes along behind the thumb, so turning back is instant
      stick.x += (dx * (far - STICK)) / far;
      stick.y += (dy * (far - STICK)) / far;
      [dx, dy, far] = [e.clientX - stick.x, e.clientY - stick.y, STICK];
      Object.assign($('stick').style, { left: `${stick.x}px`, top: `${stick.y}px` });
    }
    const ways = [dx > 0 ? 2 : 4, dy > 0 ? 3 : 1];
    if (Math.abs(dy) > Math.abs(dx)) ways.reverse();
    const slant = Math.min(Math.abs(dx), Math.abs(dy)) / (far || 1) > 0.62; // 38 degrees or more off a straight line
    stick.ways = far < 10 ? [] : slant ? ways : ways.slice(0, 1);
    if (stick.ways.length) { flick = stick.ways; stick.moved = true; }
    knob($('stick'), dx, dy);
  }
}
function touchUp(e) {
  if (stick?.id === e.pointerId) { tapped = !stick.moved && performance.now() - stick.at < TWICE ? performance.now() : 0; stick = null; $('stick').hidden = true; }
  if (thumb !== e.pointerId) return;
  padHome();
  if (aim?.from === 'pad') endAim();
}
for (const place of [canvas, pad]) {
  place.addEventListener('pointerdown', touchDown);
  place.addEventListener('pointermove', touchMove);
  for (const type of ['pointerup', 'pointercancel']) place.addEventListener(type, touchUp);
}
for (const place of [pad, $('dashPad')]) place.addEventListener('contextmenu', (e) => e.preventDefault());
$('dashPad').addEventListener('pointerdown', (e) => { e.preventDefault(); wakeSound(); askDash(); });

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
  return first('targets') ? shortHelp() : '';
}
let lastCount = null;
let lastLeft = null;
function updateText() {
  const t = seconds(game);
  const me = game.players[seat];
  const target = t < TIDE.start ? TIDE.start : TIDE.start + tideOf(0, game.wide).last * TIDE.every + TIDE.end;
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
    const rounds = roundsNow();
    for (const box of document.querySelectorAll('.rounds')) [...box.children].forEach((o, i) => o.classList.toggle('full', i < rounds));
    const ready = 1 - Math.min(1, me.wind / DASH.cool);
    for (const b of document.querySelectorAll('.dash')) { b.classList.toggle('ready', ready >= 1); b.style.setProperty('--ready', ready.toFixed(2)); }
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
  document.body.classList.toggle('short', !layout && box[3] < 440); // less than what stands beside the board needs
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
  const { wide, tall } = game;
  const me = game.players[seat];
  // The whole board when it fits, or else a window that follows you. `area` is where it may be.
  const flat = touch && innerWidth > innerHeight && innerHeight < 560; // a phone on its side: thumbs on both sides of the board
  const roomy = flat || innerWidth - 2 * (PANEL + 16) >= wide * 22;
  const thumbs = Math.max(122, Math.min(150, innerWidth * 0.145));
  const area = flat ? { x: thumbs, y: 8, w: innerWidth - 2 * thumbs, h: innerHeight - 16 } : roomy
    ? { x: PANEL + 16, y: 14, w: innerWidth - 2 * (PANEL + 16), h: innerHeight - 28 }
    : { x: 10, y: 92, w: innerWidth - 20, h: innerHeight - 92 - (touch ? 172 : 72) }; // thumbs need room below the board
  const across = wide + 2 * PIT.side;
  const down = tall + PIT.top + PIT.bottom;
  const fit = Math.min(area.w / across, area.h / down);
  const near = fit * 1.5; // when someone wants to be close
  const close = options.view === 'close' && me?.alive;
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
  if (now - pickedAt > 60 && game.tick >= 0) {
    pickedAt = now;
    targets = me?.alive && game.over === null ? targetsOf(game, seat, picked) : [];
    picked = pickOf(targets, picked);
  }
  const to = aim && me?.alive ? shotNow() : null; // while it is down it shows where the water goes
  if (to) players[seat] = { ...players[seat], aim: angleTo(players[seat], to) };
  const wait = waitLeft();
  const left = loadLeft();
  const aimed = to && { range: PISTOL.range, ready: wait < 0.02, place: { ...landingOf(game, { ...me, ...players[seat] }, to), splash: PISTOL.splash, left: 0 } };

  for (const e of effects) e.age += dt;
  effects = effects.filter((e) => e.age < e.life);
  shake *= Math.exp(-dt * 11);
  const jolt = () => (shake > 0.2 ? (Math.random() - 0.5) * shake * dpr : 0);

  ctx.save();
  ctx.beginPath(); ctx.roundRect(hole.x, hole.y, hole.w, hole.h, 10 * dpr); ctx.clip();
  Object.assign(view, { x: Math.round(place(hole.x, hole.w, across, PIT.side, eye.x)), y: Math.round(place(hole.y, hole.h, down, PIT.top, eye.y)), px, dpr });
  ctx.translate(view.x + Math.round(jolt()), view.y + Math.round(jolt()));
  ctx.scale(px, px);
  const { rings, warn } = tideOf(seconds(game), wide);
  let plan = null; // where a wall would go, shown only while the mouse points close by
  if (!touch && me?.alive && me.bricks && !to && game.tick >= 0 && mousePoint()) {
    const [x, y] = buildCell(me, 'wall', mousePoint());
    const at = mousePoint();
    if (Math.hypot(at.x - me.x, at.y - me.y) < 3 && canBuild(game, seat, 'wall', x, y)) plan = { x, y };
  }
  drawBoard(ctx, {
    calm,
    wide, tall, grid: board.grid, walls: board.walls, roofs: board.roofs, plan, t: now / 1000, shots, blasts: game.blasts, players, seat, rings, warn,
    effects,
    aim: aimed,
    loaded: 1 - left,
    kicks: kicks.map((at) => Math.max(0, 1 - (now - at) / 160)),
    point: seconds(game) < 1.5,
    names: players.map((p, i) => (p && options.names && i !== seat ? nameOf(i) : '')),
    gone: players.map((p, i) => (p?.alive ? 0 : Math.min(1, (now - (outSince[i] ?? -1e9)) / 900))),
  }, px);
  // Grey boxes around everyone in range, a yellow one around the pick.
  for (const { id } of [...targets].sort((a, b) => Number(a.id === picked) - Number(b.id === picked))) {
    if (players[id]?.alive) lockOn(ctx, players[id], id === picked, calm ? 0 : now / 1000, id === picked && wait > 0.02 ? 0.6 : 1);
  }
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
