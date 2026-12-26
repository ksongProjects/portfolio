import { findServer } from './server-url.js';
import { RECOIL } from './shared/sim.js';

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
let me = null; // where our player is drawn right now
let view = { scale: 1, cx: 0, cy: 0 };

// ---------- connection ----------

const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
const savedToken = (code) => sessionStorage.getItem(`duel:${code}`);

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
  if (screen !== 'game') $('message').hidden = true;
}

const PAGES = ['gladiator', 'arcade', 'kart']; // games with a page of their own
const mode = () => document.querySelector('input[name=mode]:checked').value;
function begin(practice) {
  if (PAGES.includes(mode())) { location.replace(`./${mode()}.html${practice && mode() !== 'arcade' ? '?solo' : ''}`); return; }
  wakeSound();
  connect({ t: 'create', mode: mode(), bot: practice });
}
function fitButtons() {
  const only = { gladiator: 'Enter the arena', arcade: 'Play' }[mode()]; // one way in: friends and bots share the arcade lobby
  $('create').hidden = !!only;
  $('practice').classList.toggle('main', !!only);
  $('practice').textContent = only ?? 'Practice against bots';
}
document.querySelectorAll('input[name=mode]').forEach((radio) => { radio.onchange = fitButtons; });
fitButtons(); // the browser may bring back an earlier choice
$('create').onclick = () => begin(false);
$('practice').onclick = () => begin(true);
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
if (invited && !PAGES.some((p) => invited.startsWith(`${p}-`))) connect({ t: 'join', code: invited, token: savedToken(invited) });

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
  const foe = 1 - seat;
  const rival = bot ? 'The bot' : 'Your rival';
  pips($('youRounds'), s.roundScore[seat], RECOIL.roundsToWin);
  pips($('foeRounds'), s.roundScore[foe], RECOIL.roundsToWin);
  $('hudInfo').textContent = `Round ${s.round}`;
  $('hudGame').textContent = RECOIL.name;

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
    message(RECOIL.name, RECOIL.rules, `${touchScreen.matches ? RECOIL.touch : RECOIL.controls} Starts in ${Math.ceil(s.timer)}`);
  } else if (s.phase === 'countdown') {
    message(`Round ${s.round}`);
  } else if (s.phase === 'roundEnd') {
    const text = s.last === 'draw' ? 'Draw. Play it again' : s.last === seat ? 'You win the round' : `${rival} wins the round`;
    message(text, s.coin ? 'Three draws in a row, so a coin flip decided.' : '');
  } else {
    message('');
  }
}

// ---------- input ----------

const input = { x: 0, y: 0, held: false, space: false };
let lastSent = '';

const playing = () => !$('hud').hidden && snaps.length > 0;

addEventListener('keydown', (e) => {
  if (!playing() || e.code !== 'Space' || e.target.closest?.('button')) return;
  e.preventDefault();
  input.space = true;
  sendInput();
});
addEventListener('keyup', (e) => {
  if (e.code === 'Space') input.space = false;
  sendInput();
});
addEventListener('blur', () => {
  Object.assign(input, { held: false, space: false });
  sendInput();
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  wakeSound();
  canvas.setPointerCapture(e.pointerId);
  Object.assign(input, { x: e.clientX, y: e.clientY, held: e.button === 0 });
  sendInput();
});
canvas.addEventListener('pointermove', (e) => Object.assign(input, { x: e.clientX, y: e.clientY }));
for (const type of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(type, () => { input.held = false; sendInput(); });
}

function currentAim() {
  if (!me) return 0;
  return Math.atan2(input.y - (view.cy + me.y * view.scale), input.x - (view.cx + me.x * view.scale));
}

function sendInput() {
  if (ws?.readyState !== WebSocket.OPEN || !playing()) return;
  // The server also takes movement, which this game does not have.
  const text = JSON.stringify({ t: 'input', aim: Math.round(currentAim() * 1000) / 1000, held: input.held || input.space, mx: 0, my: 0 });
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

function playEvent(e) {
  const color = colorOf(e.s);
  if (e.k === 'shot') { beep(520, 140, 0.09); burst(e.x, e.y, color, 4, 160); }
  if (e.k === 'reload' && e.s === seat) beep(700, 1000, 0.07, 'triangle', 0.08);
  if (e.k === 'hit') { beep(240, 70, 0.2, 'sawtooth', 0.09); burst(e.x, e.y, color, 18, 320); shake = 9; }
  if (e.k === 'kill') { beep(320, 40, 0.5, 'sawtooth', 0.1); burst(e.x, e.y, color, 40, 460); shake = 14; }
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
  if (!b || a.s.round !== b.s.round || (a.s.phase === 'roundEnd' && b.s.phase !== 'roundEnd')) {
    return (b ?? a).s;
  }
  const k = Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at || 1)));
  const blend = (p, q) => ({ ...q, x: mix(p.x, q.x, k), y: mix(p.y, q.y, k) });
  const before = new Map(a.s.bullets.map((o) => [o.id, o]));
  return {
    ...b.s,
    players: b.s.players.map((q, n) => blend(a.s.players[n], q)),
    bullets: b.s.bullets.map((q) => blend(before.get(q.id) ?? q, q)),
  };
}

function circle(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

function drawArena(s) {
  const h = RECOIL.half;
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
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#69738f';
  ctx.strokeRect(-h, -h, h * 2, h * 2);
  for (const [x, y, r] of RECOIL.pillars) {
    circle(x, y, r);
    ctx.fillStyle = '#4b546d';
    ctx.fill();
  }
}

function drawPlayer(p, i, s) {
  if (!p.alive) return;
  const mine = i === seat;
  const color = colorOf(i);
  const r = RECOIL.radius;

  ctx.save();
  ctx.translate(p.x, p.y);
  // Your own aim follows the mouse at once instead of waiting for the server.
  ctx.rotate(mine && s.phase !== 'matchEnd' ? currentAim() : p.aim);
  ctx.fillStyle = color;
  ctx.fillRect(r * 0.6, -6, r * 0.9, 12);
  ctx.restore();

  circle(p.x, p.y, r);
  ctx.fillStyle = color;
  ctx.fill();
  if (mine) {
    // A white ring marks you, so colour is not the only sign.
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  if (p.outside) {
    circle(p.x, p.y, r + 9);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ff5a5a';
    ctx.stroke();
  }

  ctx.fillStyle = '#12141c';
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.hp, p.x, p.y + 1);
  for (let n = 0; n < RECOIL.ammo; n++) {
    ctx.fillStyle = n < p.ammo ? '#ffffff' : '#ffffff38';
    ctx.fillRect(p.x - 32 + n * 11, p.y + r + 14, 8, 8);
  }
  if (p.ammo < RECOIL.ammo) {
    ctx.fillStyle = color;
    ctx.fillRect(p.x - 32, p.y + r + 26, 63 * p.reload, 4);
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
  const top = 64;
  view = { scale: Math.min(w - 16, h - top - 12) / 920, cx: w / 2, cy: top + (h - top - 12) / 2 };
  me = s.players[seat];

  shake = calm.matches ? 0 : shake * Math.exp(-10 * dt);
  const jolt = () => (Math.random() - 0.5) * shake;
  ctx.translate(view.cx + jolt(), view.cy + jolt());
  ctx.scale(view.scale, view.scale);

  drawArena(s);
  for (const b of s.bullets) {
    circle(b.x, b.y, 8);
    ctx.fillStyle = colorOf(b.s);
    ctx.fill();
  }
  s.players.forEach((p, i) => drawPlayer(p, i, s));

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

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, now - previous) / 1000);
  previous = now;
  draw(performance.now(), dt);
  sendInput();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
