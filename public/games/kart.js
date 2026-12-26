import { createScene } from './kart-scene.js';
import { findServer } from './server-url.js';
import { COLORS, DT, KART, LAPS, SEATS, TRACK, createWorld, offRoad, raceTime, ranking, speedOf, step, unpack, wrap } from './shared/kart.js';

// The site shows this page in a frame at /mini-games. Race links point there, not here.
const page = window.parent;
if (page === window) location.replace(`/mini-games${location.hash}`);

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const store = (area, key, value) => { try { if (value === undefined) return area.getItem(key); area.setItem(key, value); } catch { /* storage may be off */ } return null; };

const CONTROLS = touch
  ? 'Drag on the left to steer. Hold Drift in bends to fill the tank. A full tank gives one nitro, and you can keep two.'
  : 'Steer with A and D or the arrows, W to drive, S to brake. Hold Space in bends to drift and fill the tank. E or Enter fires a nitro. You can keep two.';

let ws = null;
let seat = -1;
let solo = false;
let lobby = null;
let world = createWorld();
let playing = false; // a snapshot has arrived
let sent = 0;
let waiting = []; // our inputs that the server has not used yet
let left = null;
const slips = Array.from({ length: SEATS }, () => ({ x: 0, z: 0, h: 0 })); // drawn position minus true one, fading out

// ---------- screens ----------

function show(id) {
  for (const s of ['lobby', 'results', 'notice']) $(s).hidden = s !== id;
  $('race').hidden = id !== 'race' && id !== 'results';
  $('touch').hidden = !touch || id !== 'race';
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

let scene;
try {
  scene = createScene($('view'), { calm, light: touch });
} catch {
  notice('This browser cannot show 3D graphics.');
}

// ---------- connection ----------

const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
const codeInLink = () => (page.location.hash.startsWith('#kart-') ? page.location.hash.slice(6) : '');
const myName = () => store(localStorage, 'kart:name') ?? '';

async function connect(first) {
  let url = null;
  try { url = await findServer(); } catch { /* handled below */ }
  if (!url) { notice('The game server is not available right now.'); return; }
  const socket = new WebSocket(url);
  ws = socket;
  let refused = false;
  socket.onopen = () => socket.send(JSON.stringify({ name: myName(), ...first }));
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.t === 'kartState') onState(msg);
    else if (msg.t === 'kartRoom') {
      ({ seat, solo } = msg);
      sent = 0;
      waiting = [];
      store(sessionStorage, `kart:${msg.code}`, msg.token);
      page.history.replaceState(page.history.state, '', `#kart-${msg.code}`);
      $('link').value = page.location.href;
      window.focus();
    } else if (msg.t === 'kartLobby') onLobby(msg);
    else if (msg.t === 'error') { refused = true; notice(msg.message); }
  };
  socket.onclose = (e) => {
    if (ws !== socket || refused) return;
    if (e.code === 4000) { notice('This race was opened in another window.'); return; }
    const code = codeInLink();
    if (!code || seat < 0) { notice('Could not reach the server.'); return; }
    big('Reconnecting…', true);
    setTimeout(() => { if (ws === socket) connect({ t: 'kartJoin', code, token: store(sessionStorage, `kart:${code}`) }); }, 800);
  };
}

function onLobby(msg) {
  const before = lobby?.phase;
  lobby = msg;
  const names = msg.players.map((p, i) => (p.bot ? `Bot ${i + 1}` : p.name));
  scene.setNames(names, seat);
  const host = msg.host === seat;
  if (msg.phase === 'lobby') {
    $('players').replaceChildren(...msg.players.map((p, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--kart', COLORS[i]);
      li.className = p.bot ? 'bot' : '';
      const name = document.createElement('span');
      name.textContent = names[i];
      li.append(name);
      const note = [i === seat && 'you', i === msg.host && 'host'].filter(Boolean).join(', ');
      if (note) { const s = document.createElement('small'); s.textContent = note; li.append(s); }
      return li;
    }));
    $('start').hidden = !host;
    $('waitHost').hidden = host;
    show('lobby');
  } else if (msg.phase === 'race' && before !== 'race') {
    playing = false;
    lastBeep = null;
    wasIn = false;
    show('race');
  } else if (msg.phase === 'done') {
    const place = msg.order.findIndex((o) => o.seat === seat);
    $('resultTitle').textContent = place === 0 ? 'You win the race!' : `${names[msg.order[0].seat]} wins. You came ${nth(place + 1)}.`;
    $('resultList').replaceChildren(...msg.order.map((o, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--kart', COLORS[o.seat]);
      li.className = o.seat === seat ? 'me' : '';
      const time = document.createElement('span');
      time.textContent = o.time ? clockText(o.time) : 'Not finished';
      li.append(`${i + 1}`, ` ${names[o.seat]}`, time);
      return li;
    }));
    $('again').hidden = !host;
    $('waitAgain').hidden = host;
    if (before !== 'done') { keys.clear(); show('results'); }
  }
}

$('keys').textContent = CONTROLS;
$('start').onclick = () => { wakeSound(); send({ t: 'start' }); };
$('again').onclick = () => send({ t: 'start' });
$('name').value = myName();
$('name').onchange = () => { store(localStorage, 'kart:name', $('name').value); send({ t: 'name', name: $('name').value }); };
$('copy').onclick = async () => {
  $('link').select();
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Press Ctrl+C'; }
  setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2000);
};

// ---------- prediction ----------

/**
 * The server's race is the real one, but it is always a little old. So take it, play our
 * newest inputs again on top, and we are back at "now". Whatever changed fades in smoothly.
 */
function onState(msg) {
  const fresh = unpack(msg.tick, msg.karts);
  left = msg.left;
  waiting = waiting.filter((w) => w.n > msg.acks[seat]);
  for (const { input } of waiting) step(fresh, mine(fresh, input));
  if (playing) {
    fresh.karts.forEach((k, i) => {
      const old = world.karts[i];
      const s = slips[i];
      s.x += old.x - k.x;
      s.z += old.z - k.z;
      s.h = wrap(s.h + old.h - k.h);
      if (Math.hypot(s.x, s.z) > 12) Object.assign(s, { x: 0, z: 0, h: 0 }); // too far: just jump
    });
  } else slips.forEach((s) => Object.assign(s, { x: 0, z: 0, h: 0 }));
  world = fresh;
  playing = true;
}

const mine = (w, input) => w.karts.map((k, i) => (i === seat && !k.finish ? input : null));

let spare = 0;
function advance(dt) {
  if (!playing || (lobby.phase !== 'race' && lobby.phase !== 'done')) return;
  spare = Math.min(spare + dt, 0.1);
  while (spare >= DT) {
    spare -= DT;
    if (waiting.length > 40) continue; // the connection is stuck, so wait for the server
    const input = readInput();
    sent += 1;
    waiting.push({ n: sent, input });
    send({ t: 'drive', n: sent, s: input.steer, b: input.gas | (input.brake << 1) | (input.slide << 2) | (input.nitro << 3) });
    step(world, mine(world, input));
  }
}

// ---------- input ----------

const keys = new Set();
const KEYS = {
  KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'slide', KeyE: 'nitro', Enter: 'nitro', NumpadEnter: 'nitro',
};
let wheel = 0;
let stick = null;

addEventListener('keydown', (e) => {
  wakeSound();
  if ($('race').hidden || !$('results').hidden) return;
  if (e.code === 'KeyM' && !e.repeat) toggleSound();
  if (!KEYS[e.code]) return;
  e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); stick = null; });
const on = (what) => (Object.keys(KEYS).some((k) => KEYS[k] === what && keys.has(k)) || keys.has(what) ? 1 : 0);

function readInput() {
  if (stick) wheel = Math.max(-1, Math.min(1, stick.dx / 55));
  else {
    const want = on('right') - on('left');
    const rate = want === 0 || Math.sign(want) !== Math.sign(wheel) ? 0.2 : 0.11; // a key press turns the wheel, not at once
    wheel += Math.max(-rate, Math.min(rate, want - wheel));
  }
  const gas = touch ? (raceTime(world) > -0.2 && !on('brake') ? 1 : 0) : on('gas');
  return { steer: Math.round(wheel * 100) / 100, gas, brake: on('brake'), slide: on('slide'), nitro: on('nitro') };
}

$('view').addEventListener('pointerdown', (e) => {
  wakeSound();
  if (e.pointerType === 'mouse' || $('touch').hidden || e.clientX > innerWidth * 0.6) return;
  $('view').setPointerCapture(e.pointerId);
  stick = { id: e.pointerId, x: e.clientX, dx: 0 };
  $('stick').hidden = false;
  $('stick').style.left = `${e.clientX}px`;
  $('stick').style.top = `${e.clientY}px`;
  $('stick').firstElementChild.style.transform = '';
});
$('view').addEventListener('pointermove', (e) => {
  if (stick?.id !== e.pointerId) return;
  stick.dx = e.clientX - stick.x;
  $('stick').firstElementChild.style.transform = `translateX(${Math.max(-55, Math.min(55, stick.dx))}px)`;
});
for (const type of ['pointerup', 'pointercancel']) {
  $('view').addEventListener(type, (e) => { if (stick?.id === e.pointerId) { stick = null; $('stick').hidden = true; } });
}
for (const b of document.querySelectorAll('[data-key]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); wakeSound(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.key); });
  for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => keys.delete(b.dataset.key));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------- sound ----------

let audio = null;
let muted = store(localStorage, 'kart:mute') === '1';
function wakeSound() {
  if (!audio) {
    const c = new AudioContext();
    const out = c.createGain();
    out.gain.value = muted ? 0 : 1;
    out.connect(c.destination);
    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const hiss = (type, freq) => {
      const src = c.createBufferSource();
      const filter = c.createBiquadFilter();
      const gain = c.createGain();
      Object.assign(src, { buffer: noise, loop: true });
      filter.type = type;
      filter.frequency.value = freq;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(out);
      src.start();
      return gain;
    };
    const engine = c.createOscillator();
    const low = c.createBiquadFilter();
    const engineGain = c.createGain();
    engine.type = 'sawtooth';
    low.frequency.value = 600;
    engineGain.gain.value = 0;
    engine.connect(low).connect(engineGain).connect(out);
    engine.start();
    audio = { c, out, engine, low, engineGain, slide: hiss('bandpass', 2300), nitro: hiss('lowpass', 900), rough: hiss('lowpass', 260) };
  }
  audio.c.resume();
}
function toggleSound() {
  muted = !muted;
  store(localStorage, 'kart:mute', muted ? '1' : '0');
  if (audio) audio.out.gain.value = muted ? 0 : 1;
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', String(muted));
}
$('mute').onclick = () => { toggleSound(); $('mute').blur(); };
if (muted) { muted = false; toggleSound(); }

function beep(freq, length, volume = 0.12) {
  if (!audio) return;
  const o = audio.c.createOscillator();
  const g = audio.c.createGain();
  const t = audio.c.currentTime;
  o.type = 'square';
  o.frequency.value = freq;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(audio.out);
  o.start(t);
  o.stop(t + length);
}
function engineSound(k) {
  if (!audio) return;
  const t = audio.c.currentTime;
  const live = k ? 1 : 0;
  const speed = k ? speedOf(k) : 0;
  const gear = speed / 9 - Math.min(3, Math.floor(speed / 9)); // pitch climbs again in each gear
  audio.engine.frequency.setTargetAtTime(52 + speed * 2.1 + gear * 34, t, 0.05);
  audio.low.frequency.setTargetAtTime(400 + speed * 26, t, 0.05);
  audio.engineGain.gain.setTargetAtTime(live * 0.055, t, 0.1);
  audio.slide.gain.setTargetAtTime(k?.drift ? 0.075 : 0, t, 0.05);
  audio.nitro.gain.setTargetAtTime(k?.boost > 0 ? 0.3 : 0, t, 0.08);
  audio.rough.gain.setTargetAtTime(k && offRoad(k) && speed > 4 ? 0.4 : 0, t, 0.05);
}

// ---------- text on top ----------

const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
const clockText = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function big(text, small = false) { set('big', text); $('big').className = small ? 'small' : ''; }

const map = $('map').getContext('2d');
const box = TRACK.pts.reduce((b, p) => [Math.min(b[0], p.x), Math.min(b[1], p.z), Math.max(b[2], p.x), Math.max(b[3], p.z)], [Infinity, Infinity, -Infinity, -Infinity]);
const mapScale = 216 / Math.max(box[2] - box[0], box[3] - box[1]);
const onMap = (p) => [240 - 12 - (p.x - box[0]) * mapScale, 240 - 12 - (p.z - box[1]) * mapScale]; // start straight points up
const road = new Path2D();
TRACK.pts.forEach((p, i) => (i ? road.lineTo(...onMap(p)) : road.moveTo(...onMap(p))));
road.closePath();

function drawMap(shown) {
  map.clearRect(0, 0, 240, 240);
  map.lineJoin = 'round';
  map.lineWidth = 11; map.strokeStyle = '#050a18cc'; map.stroke(road);
  map.lineWidth = 6; map.strokeStyle = '#a9b9e6'; map.stroke(road);
  const [sx, sy] = onMap(TRACK.pts[0]);
  map.fillStyle = '#fff'; map.fillRect(sx - 8, sy - 1.5, 16, 3);
  const dot = (i, r) => {
    map.beginPath();
    map.arc(...onMap(shown[i]), r, 0, 7);
    map.fillStyle = COLORS[i]; map.fill();
    map.lineWidth = i === seat ? 3 : 1.5; map.strokeStyle = i === seat ? '#fff' : '#050a18'; map.stroke();
  };
  shown.forEach((_, i) => { if (i !== seat) dot(i, 6); });
  dot(seat, 9);
}

let lastBeep = null;
let wasIn = false;
let hadNitros = 0;
let wrongFor = 0;
function updateText(shown, dt) {
  const k = world.karts[seat];
  const t = raceTime(world);
  const order = ranking(world);
  const place = order.indexOf(seat) + 1;
  if ($('placeNow').dataset.place !== String(place)) {
    $('placeNow').dataset.place = place;
    const end = document.createElement('small');
    end.textContent = nth(place).slice(String(place).length);
    $('placeNow').replaceChildren(String(place), end);
  }
  const rows = order.map((s, i) => `${s}:${lobby.players[s].bot}:${lobby.players[s].name}:${Math.abs(i + 1 - place) < 2}`).join();
  if ($('order').dataset.rows !== rows) {
    $('order').dataset.rows = rows;
    $('order').replaceChildren(...order.map((s, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--kart', COLORS[s]);
      li.className = [s === seat && 'me', Math.abs(i + 1 - place) < 2 && 'near'].filter(Boolean).join(' ');
      const b = document.createElement('b');
      b.textContent = i + 1;
      li.append(b, lobby.players[s].bot ? `Bot ${s + 1}` : lobby.players[s].name);
      return li;
    }));
  }
  set('lap', `Lap ${Math.max(1, Math.min(LAPS, k.lap + 1))} of ${LAPS}`);
  set('clock', clockText(k.finish || Math.max(0, t)));
  set('left', left !== null && !k.finish ? `Race ends in ${left} s` : '');
  set('speed', String(Math.round(speedOf(k) * 3.6)));
  $('fuel').style.transform = `scaleX(${k.fuel})`;
  [...$('nitros').children].forEach((el, i) => el.classList.toggle('on', i < k.nitros));
  $('nitros').setAttribute('aria-label', `${k.nitros} of ${KART.maxNitros} nitros`);
  if (k.nitros > hadNitros) { beep(880, 0.1, 0.07); setTimeout(() => beep(1320, 0.16, 0.07), 80); }
  hadNitros = k.nitros;

  const p = TRACK.pts[k.seg];
  wrongFor = t > 2 && !k.finish && speedOf(k) > 3 && k.vx * p.tx + k.vz * p.tz < -2 ? wrongFor + dt : 0;
  const count = Math.ceil(-t);
  if (t < 0) {
    big(count <= 3 ? String(count) : 'Get ready', count > 3);
    if (count <= 3 && lastBeep !== count) beep(440, 0.18);
    lastBeep = count;
  } else if (t < 0.9) {
    big('GO!');
    if (lastBeep !== 0) beep(880, 0.5);
    lastBeep = 0;
  } else if (k.finish) {
    big(`Finished ${nth(place)}`, true);
    if (!wasIn) { scene.confetti(seat); [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.25), i * 120)); }
    wasIn = true;
  } else if (wrongFor > 0.7) big('Wrong way', true);
  else if (ws?.readyState === WebSocket.OPEN) big('');
  set('tip', t < 0 ? `${CONTROLS} ${touch ? 'Tap Drift' : 'Press W'} just before GO for a flying start.` : '');
  drawMap(shown);
}

// ---------- loop ----------

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  advance(dt);
  const fade = Math.exp(-dt * 9);
  const ahead = playing ? spare : 0; // time since the last whole tick
  const shown = world.karts.map((k, i) => {
    const s = slips[i];
    s.x *= fade; s.z *= fade; s.h *= fade;
    return { x: k.x + s.x + k.vx * ahead, z: k.z + s.z + k.vz * ahead, h: k.h + s.h };
  });
  const racing = playing && lobby && lobby.phase !== 'lobby' && seat >= 0;
  scene.draw(world, shown, racing ? seat : -1, dt);
  engineSound(racing && lobby.phase === 'race' ? world.karts[seat] : null);
  if (racing) updateText(shown, dt);
}

if (scene && page !== window) {
  requestAnimationFrame(frame);
  const code = codeInLink();
  if (code) connect({ t: 'kartJoin', code, token: store(sessionStorage, `kart:${code}`) });
  else connect({ t: 'kart', solo: location.search === '?solo' });
}
