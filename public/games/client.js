import * as gladiator from './gladiator-view.js';
import { GAMES } from './shared/sim.js';

// The site shows this page in a frame at /mini-games. Match links point there, not here.
const page = window.parent;
if (page === window) location.replace(`/mini-games${location.hash}`);

const $ = (id) => document.getElementById(id);
const canvas = $('arena');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touchScreen = matchMedia('(pointer: coarse)');
const COLORS = { you: '#4fd8ff', foe: '#ff9447' };
const DELAY = 60; // ms behind the server, so movement between snapshots is smooth

let ws = null;
let seat = 0;
let bot = false;
let snaps = []; // [{ at, s }]
let trails = [[], []]; // Light Trails: every point so far
let me = null; // where our player is drawn right now
let view = { scale: 1, cx: 0, cy: 0 };

// ---------- connection ----------

const infoOf = (s) => GAMES[s.game] ?? gladiator.INFO;
const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
const savedToken = (code) => sessionStorage.getItem(`duel:${code}`);

/** The game server lives on another address, which the site knows. */
let serverUrl = null;
async function findServer() {
  if (serverUrl) return serverUrl;
  const res = await fetch('/api/mini-games', { signal: AbortSignal.timeout(8000) });
  const { url } = await res.json();
  if (url) serverUrl = `${url.replace(/^http/, 'ws')}/ws`;
  return serverUrl;
}

let attempt = 0;
async function connect(first) {
  const mine = ++attempt;
  $('error').textContent = '';
  let failed = false;
  let url = null;
  try { url = await findServer(); } catch { /* handled below */ }
  if (mine !== attempt) return; // a newer click took over
  if (!url) { goHome('The game server is not available right now.'); return; }
  const socket = new WebSocket(url);
  ws = socket;
  socket.onopen = () => socket.send(JSON.stringify(first));
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.t === 'room') {
      seat = msg.seat;
      bot = msg.bot;
      sessionStorage.setItem(`duel:${msg.code}`, msg.token);
      page.history.replaceState(page.history.state, '', `#${msg.code}`);
      $('link').value = page.location.href;
      window.focus(); // so the keyboard works without a click first
      $('foeName').textContent = bot ? 'Bot' : 'Rival';
      show(bot || seat === 1 ? 'game' : 'wait');
    } else if (msg.t === 'state') {
      if (!snaps.length) show('game');
      snaps.push({ at: performance.now(), s: msg });
      if (snaps.length > 12) snaps.shift();
      msg.events.forEach(playEvent);
      msg.trails?.forEach(({ from, points }, i) => {
        if (from <= trails[i].length) trails[i].splice(from, Infinity, ...points);
      });
      updateText(msg);
    } else if (msg.t === 'error') {
      failed = true;
      goHome(msg.message);
    }
  };
  socket.onclose = (e) => {
    if (ws !== socket || failed) return;
    if (e.code === 4000) { goHome('This match was opened in another window.'); return; }
    const code = page.location.hash.slice(1);
    if (!code || !savedToken(code)) { goHome('Could not reach the server.'); return; }
    message('Connection lost', 'Trying to get back in…');
    setTimeout(() => { if (ws === socket) connect({ t: 'join', code, token: savedToken(code) }); }, 800);
  };
}

function goHome(error = '') {
  attempt += 1;
  const old = ws;
  ws = null;
  old?.close();
  snaps = [];
  me = null;
  page.history.replaceState(page.history.state, '', page.location.pathname);
  show('home');
  $('error').textContent = error;
}

function show(screen) {
  $('home').hidden = screen !== 'home';
  $('wait').hidden = screen !== 'wait';
  $('hud').hidden = screen !== 'game';
  if (screen !== 'game') {
    for (const id of ['message', 'bars', 'gauges', 'cards', 'pads']) $(id).hidden = true;
  }
}

const mode = () => document.querySelector('input[name=mode]:checked').value;
$('create').onclick = () => { wakeSound(); connect({ t: 'create', mode: mode() }); };
$('practice').onclick = () => { wakeSound(); connect({ t: 'create', mode: mode(), bot: true }); };
for (const id of ['create', 'practice']) $(id).disabled = false; // the page starts with them off, as they do nothing before this
$('again').onclick = () => send({ t: 'again' });
document.querySelectorAll('.leave').forEach((b) => { b.onclick = () => goHome(); });
$('copy').onclick = async () => {
  $('link').select();
  try {
    await navigator.clipboard.writeText($('link').value);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Press Ctrl+C to copy';
  }
  setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2000);
};

const invited = page.location.hash.slice(1);
if (invited) connect({ t: 'join', code: invited, token: savedToken(invited) });

// ---------- text on top of the arena ----------

function message(title, text = '', hint = '', buttons = false) {
  $('message').hidden = !title;
  for (const [id, value] of [['msgTitle', title], ['msgText', text], ['msgHint', hint]]) {
    if ($(id).textContent !== value) $(id).textContent = value;
  }
  $('endButtons').hidden = !buttons;
}

function pips(el, won, total) {
  const key = `${won}/${total}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${won} of ${total} rounds won`);
  el.replaceChildren(...Array.from({ length: total }, (_, i) => {
    const dot = document.createElement('i');
    if (i < won) dot.className = 'on';
    return dot;
  }));
}

function updateText(s) {
  const g = infoOf(s);
  const fight = s.game === 'gladiator';
  const foe = 1 - seat;
  const rival = bot ? 'The bot' : 'Your rival';
  for (const id of ['bars', 'gauges']) $(id).hidden = !fight;
  $('pads').hidden = !fight || !touchScreen.matches;
  $('youRounds').hidden = $('foeRounds').hidden = fight;
  if (fight) {
    $('hudInfo').textContent = gladiator.hud(s, seat);
    gladiator.cards(s, seat, send);
  } else {
    pips($('youRounds'), s.roundScore[seat], g.roundsToWin);
    pips($('foeRounds'), s.roundScore[foe], g.roundsToWin);
    $('hudInfo').textContent = s.gamesToWin > 1 ? `Games ${s.gameScore[seat]} : ${s.gameScore[foe]}` : `Round ${s.round}`;
  }
  $('hudGame').textContent = g.name;

  const controls = touchScreen.matches ? g.touch : g.controls;
  if (s.phase === 'matchEnd') {
    const won = s.winner === seat;
    const waiting = s.again[seat];
    let hint = '';
    if (s.away === foe) hint = `${rival} has left.`;
    else if (waiting) hint = 'Waiting for your rival…';
    else if (s.again[foe]) hint = 'Your rival wants to play again.';
    message(won ? 'You win the match' : `${rival} wins the match`,
      s.forfeited ? (won ? `${rival} left the match.` : 'You were away too long.') : '', hint, true);
    $('again').disabled = waiting || s.away === foe;
  } else if (s.away >= 0) {
    message('Paused', `${rival} lost connection. They have ${s.awayLeft} s to come back.`);
  } else if (s.hold) {
    message('Get ready');
  } else if (s.phase === 'intro') {
    const title = s.gamesToWin > 1 ? `Game ${s.gameNumber}: ${g.name}` : g.name;
    message(title, g.rules, `${controls} Starts in ${Math.ceil(s.timer)}`);
  } else if (fight) {
    message(...gladiator.headline(s, seat, rival));
  } else if (s.phase === 'countdown') {
    message(`Round ${s.round}`);
  } else if (s.phase === 'roundEnd') {
    const text = s.last === 'draw' ? 'Draw. Play it again' : s.last === seat ? 'You win the round' : `${rival} wins the round`;
    message(text, s.coin ? 'Three draws in a row, so a coin flip decided.' : '');
  } else if (s.phase === 'gameEnd') {
    message(s.last === seat ? `You win ${g.name}` : `${rival} wins ${g.name}`);
  } else {
    message('');
  }
}

// ---------- input ----------

const keys = new Set();
const MOVES = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const input = { x: 0, y: 0, pointer: null, mouseHeld: false, space: false, stick: null, guard: false, roll: false, power: false, shift: false };
const game = () => snaps.at(-1)?.s.game;
let lastSent = '';

const playing = () => !$('hud').hidden && snaps.length > 0;

addEventListener('keydown', (e) => {
  if (!playing()) return;
  if (!$('cards').hidden) {
    const card = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (card >= 0) gladiator.choose(card, send);
    if (e.code === 'KeyR') send({ t: 'reroll' });
  }
  if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
  if (e.code === 'Space') input.space = true;
  else if (e.code === 'KeyE') input.power = true;
  else if (e.code.startsWith('Shift')) input.shift = true;
  else if (MOVES[e.code]) keys.add(e.code);
  else return;
  e.preventDefault();
  sendInput();
});
addEventListener('keyup', (e) => {
  if (e.code === 'Space') input.space = false;
  if (e.code === 'KeyE') input.power = false;
  if (e.code.startsWith('Shift')) input.shift = false;
  keys.delete(e.code);
  sendInput();
});
addEventListener('blur', () => {
  keys.clear();
  Object.assign(input, { mouseHeld: false, space: false, stick: null, pointer: null, guard: false, roll: false, power: false, shift: false });
  sendInput();
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  wakeSound();
  canvas.setPointerCapture(e.pointerId);
  const touch = e.pointerType !== 'mouse';
  const moves = game() === 'gladiator' || GAMES[game()]?.moves;
  if (!touch) {
    readMouse(e);
  } else if (moves && (game() === 'gladiator' || e.clientX < innerWidth / 2)) {
    input.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
  } else if (game() === 'trails' && input.pointer !== null) {
    input.mouseHeld = true; // second finger: boost
  } else {
    Object.assign(input, { pointer: e.pointerId, x: e.clientX, y: e.clientY, mouseHeld: game() !== 'trails' });
  }
  sendInput();
});

/** With one mouse button down, a second one only shows up as a move, so always read them all. */
function readMouse(e) {
  Object.assign(input, { x: e.clientX, y: e.clientY, mouseHeld: !!(e.buttons & 1), guard: !!(e.buttons & 2) });
}
canvas.addEventListener('pointermove', (e) => {
  if (input.stick?.id === e.pointerId) {
    input.stick.dx = (e.clientX - input.stick.x0) / 50;
    input.stick.dy = (e.clientY - input.stick.y0) / 50;
  } else if (e.pointerType === 'mouse') {
    const before = input.mouseHeld;
    const guarded = input.guard;
    readMouse(e);
    if (before !== input.mouseHeld || guarded !== input.guard) sendInput();
  } else if (input.pointer === e.pointerId) {
    input.x = e.clientX;
    input.y = e.clientY;
  }
});
for (const type of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (e) => {
    if (e.pointerType === 'mouse') readMouse(e);
    else if (input.stick?.id === e.pointerId) input.stick = null;
    else if (game() === 'trails' && input.pointer !== e.pointerId) input.mouseHeld = false;
    else if (input.pointer === e.pointerId) Object.assign(input, { pointer: null, mouseHeld: false, x: e.clientX, y: e.clientY });
    sendInput();
  });
}

for (const pad of document.querySelectorAll('[data-pad]')) {
  const set = (down) => (e) => {
    e.preventDefault();
    wakeSound();
    input[pad.dataset.pad === 'held' ? 'mouseHeld' : pad.dataset.pad] = down;
    sendInput();
  };
  pad.addEventListener('pointerdown', set(true));
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) pad.addEventListener(type, set(false));
}

function currentAim() {
  if (!me) return 0;
  if (game() === 'gladiator' && touchScreen.matches) {
    const foe = snaps.at(-1).s.players[1 - seat]; // on a phone you always face your rival
    return Math.atan2(foe.y - me.y, foe.x - me.x);
  }
  return Math.atan2(input.y - (view.cy + me.y * view.scale), input.x - (view.cx + me.x * view.scale));
}

function sendInput() {
  if (ws?.readyState !== WebSocket.OPEN || !playing()) return;
  let mx = 0;
  let my = 0;
  for (const code of keys) { mx += MOVES[code][0]; my += MOVES[code][1]; }
  if (input.stick) { mx = input.stick.dx; my = input.stick.dy; }
  const clamp = (n) => Math.max(-1, Math.min(1, n));
  const fight = game() === 'gladiator';
  const text = JSON.stringify({
    t: 'input', aim: Math.round(currentAim() * 1000) / 1000,
    held: input.mouseHeld || (!fight && input.space), mx: clamp(mx), my: clamp(my),
    ...(fight && { guard: input.guard || input.shift, roll: input.roll || input.space, power: input.power }),
  });
  if (text === lastSent) return;
  lastSent = text;
  ws.send(text);
}

// ---------- sound and sparks ----------

let audio = null;
function wakeSound() {
  audio ??= new AudioContext();
  audio.resume();
}

function beep(from, to, length, type = 'square', volume = 0.05) {
  if (audio?.state !== 'running') return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const t = audio.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + length);
}

let sparks = [];
let shake = 0;

function burst(x, y, color, count, speed) {
  if (calm.matches) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color });
  }
}

const effects = { beep, burst, jolt: (n) => { shake = Math.max(shake, n); }, colorOf: (s) => colorOf(s) };

function playEvent(e) {
  if (snaps.at(-1).s.game === 'gladiator') { gladiator.event(e, { ...effects, now: performance.now() }); return; }
  if (e.k === 'swing') beep(500, 250, 0.07, 'triangle', 0.06);
  if (e.k === 'deflect' || e.k === 'sharp') {
    beep(e.k === 'sharp' ? 900 : 600, e.k === 'sharp' ? 1500 : 800, 0.12, 'square', 0.06);
    burst(e.x, e.y, '#ffffff', e.k === 'sharp' ? 24 : 10, 320);
    if (e.k === 'sharp') shake = 7;
  }
  const color = e.s === undefined ? '#ffffff' : colorOf(e.s);
  if (e.k === 'shot') { beep(520, 140, 0.09); burst(e.x, e.y, color, 4, 160); }
  if (e.k === 'dash') { beep(160, 420, 0.14, 'sawtooth', 0.04); burst(e.x, e.y, color, 8, 200); }
  if (e.k === 'reload' && e.s === seat) beep(700, 1000, 0.07, 'triangle', 0.08);
  if (e.k === 'ghost') { beep(400, 90, 0.2, 'triangle', 0.08); burst(e.x, e.y, color, 12, 220); }
  if (e.k === 'bump') { beep(130, 45, 0.18, 'triangle', 0.25); burst(e.x, e.y, color, 14, e.v / 3); shake = Math.min(14, e.v / 70); }
  if (e.k === 'hit') { beep(240, 70, 0.2, 'sawtooth', 0.09); burst(e.x, e.y, color, 18, 320); shake = 9; }
  if (e.k === 'kill' || e.k === 'fall') { beep(320, 40, 0.5, 'sawtooth', 0.1); burst(e.x, e.y, color, 40, 460); shake = 14; }
}

// ---------- drawing ----------

const colorOf = (s) => (s === seat ? COLORS.you : COLORS.foe);
const mix = (a, b, k) => a + (b - a) * k;

/** The world as it was DELAY ms ago, blended from the two snapshots around then. */
function blended(now) {
  const at = now - DELAY;
  let i = snaps.length - 1;
  while (i > 0 && snaps[i].at > at) i--;
  const a = snaps[i];
  const b = snaps[i + 1];
  if (!b || a.s.game !== b.s.game || a.s.round !== b.s.round || (a.s.phase === 'roundEnd' && b.s.phase !== 'roundEnd')) {
    return (b ?? a).s;
  }
  const k = Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at || 1)));
  const blend = (p, q) => ({ ...q, x: mix(p.x, q.x, k), y: mix(p.y, q.y, k) });
  const before = new Map(a.s.bullets.map((o) => [o.id, o]));
  return {
    ...b.s,
    players: b.s.players.map((q, n) => blend(a.s.players[n], q)),
    ghosts: b.s.ghosts.map((q, n) => (a.s.ghosts[n]?.alive ? blend(a.s.ghosts[n], q) : q)),
    bullets: b.s.bullets.map((q) => blend(before.get(q.id) ?? q, q)),
  };
}

function circle(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

function drawArena(s, g) {
  if (s.game === 'sumo') {
    circle(0, 0, s.zone);
    ctx.fillStyle = '#2b3145';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#69738f';
    ctx.stroke();
    return;
  }
  const h = g.half;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-h, -h, h * 2, h * 2);
  ctx.fillStyle = '#4a2028'; // danger area
  ctx.fill();
  ctx.clip();
  circle(0, 0, s.zone);
  ctx.fillStyle = '#212636';
  ctx.fill();
  ctx.restore();
  if (s.game === 'trails') s.players.forEach((p, i) => drawTrail(trails[i].slice(0, -2), p, i));
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#69738f';
  ctx.strokeRect(-h, -h, h * 2, h * 2);
  for (const [x, y, r] of g.pillars) {
    circle(x, y, r);
    ctx.fillStyle = '#4b546d';
    ctx.fill();
  }
}

function drawTrail(points, p, i) {
  if (!points.length) return;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  if (p.alive) ctx.lineTo(p.x, p.y);
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colorOf(i);
  ctx.globalAlpha = 0.75;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawBarrel(p, r, color) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);
  ctx.fillStyle = color;
  ctx.fillRect(r * 0.6, -6, r * 0.9, 12);
  ctx.restore();
}

function drawPlayer(p, i, s, g) {
  if (!p.alive) return;
  const mine = i === seat;
  const color = colorOf(i);
  const r = g.radius;
  // Your own aim follows the mouse at once instead of waiting for the server.
  const aimed = mine && s.phase !== 'matchEnd' && s.game !== 'trails' ? { ...p, aim: currentAim() } : p;

  if (s.game === 'sumo') {
    const length = r + 22 + p.charge * 110;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(aimed.aim) * r, p.y + Math.sin(aimed.aim) * r);
    ctx.lineTo(p.x + Math.cos(aimed.aim) * length, p.y + Math.sin(aimed.aim) * length);
    ctx.lineWidth = 8 + p.charge * 8;
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.stroke();
  } else if (s.game === 'deflect') {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.arc(p.x, p.y, p.swing ? g.reach : r + 16, aimed.aim - 0.8, aimed.aim + 0.8);
    ctx.closePath();
    ctx.fillStyle = p.swing ? '#ffffff70' : '#ffffff38';
    ctx.fill();
    if (p.swing) {
      circle(p.x, p.y, g.reach);
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  } else if (s.game === 'echo' || s.game === 'recoil') {
    drawBarrel(aimed, r, color);
  }
  circle(p.x, p.y, r);
  ctx.fillStyle = color;
  ctx.fill();
  if (mine) {
    // A white ring marks you, so colour is not the only sign.
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  if (s.game === 'trails' && mine) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x - 25, p.y + 20, 50 * p.energy, 5); // boost left
  }
  if (p.outside) {
    circle(p.x, p.y, r + 9);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ff5a5a';
    ctx.stroke();
  }

  if (s.game === 'recoil') {
    ctx.fillStyle = '#12141c';
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.hp, p.x, p.y + 1);
    for (let n = 0; n < g.ammo; n++) {
      ctx.fillStyle = n < p.ammo ? '#ffffff' : '#ffffff38';
      ctx.fillRect(p.x - 32 + n * 11, p.y + r + 14, 8, 8);
    }
    if (p.ammo < g.ammo) {
      ctx.fillStyle = color;
      ctx.fillRect(p.x - 32, p.y + r + 26, 63 * p.reload, 4);
    }
  }
}

function draw(now, dt) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = innerWidth;
  const h = innerHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!snaps.length) return;

  const s = blended(now);
  const g = infoOf(s);
  const fight = s.game === 'gladiator';
  const top = fight ? 112 : 64;
  view = { scale: Math.min(w - 16, h - top - 12) / (fight ? 990 : 920), cx: w / 2, cy: top + (h - top - 12) / 2 };
  me = s.players[seat];

  shake = calm.matches ? 0 : shake * Math.exp(-10 * dt);
  const jolt = () => (Math.random() - 0.5) * shake;
  ctx.translate(view.cx + jolt(), view.cy + jolt());
  ctx.scale(view.scale, view.scale);

  if (fight) gladiator.draw(ctx, s, { seat, aim: currentAim(), colorOf, now, calm: calm.matches });
  else drawMiniGame(s, g);

  sparks = sparks.filter((p) => {
    p.life -= dt * 2.2;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) return false;
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
    return true;
  });
  ctx.globalAlpha = 1;
}

function drawMiniGame(s, g) {
  drawArena(s, g);
  for (const o of s.ghosts) {
    if (!o.alive) continue;
    ctx.globalAlpha = 0.45;
    drawBarrel(o, g.radius, colorOf(o.s));
    circle(o.x, o.y, g.radius);
    ctx.lineWidth = 5;
    ctx.setLineDash([9, 7]);
    ctx.strokeStyle = colorOf(o.s);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  for (const b of s.bullets) {
    circle(b.x, b.y, b.r ?? 8);
    ctx.fillStyle = colorOf(b.s);
    ctx.fill();
  }
  s.players.forEach((p, i) => drawPlayer(p, i, s, g));
}

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, now - previous) / 1000);
  previous = now;
  draw(performance.now(), dt);
  sendInput();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
