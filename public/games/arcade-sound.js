// Sound effects made with code, and the music.
import { TRACKS, store, volume } from './arcade-options.js';

const QUIET = { effects: 0.35, music: 0.65 }; // how loud 100% is: pleasant beside other sounds, with the effects just above the music
let audio = null;
let muted = store(localStorage, 'arcade:mute') === '1';
export const isMuted = () => muted;

/** Browsers allow sound only after a click or a key, so call this from both. */
export function wakeSound() {
  if (!audio) {
    const c = new AudioContext();
    const out = c.createGain();
    const music = c.createGain();
    const limit = c.createDynamicsCompressor(); // many splashes at once must not crackle
    const effects = c.createGain();
    effects.gain.value = QUIET.effects;
    out.connect(limit).connect(effects).connect(c.destination);
    const room = c.createConvolver(); // a little echo, so everything sounds as if it is in one place
    const echo = c.createBuffer(2, c.sampleRate * 0.5, c.sampleRate);
    for (const side of [0, 1]) echo.getChannelData(side).forEach((_, i, all) => { all[i] = (Math.random() * 2 - 1) * (1 - i / all.length) ** 4; });
    room.buffer = echo;
    const some = c.createGain();
    some.gain.value = 0.16;
    out.connect(room).connect(some).connect(limit);
    music.connect(c.destination);
    const noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    audio = { c, out, music, noise };
    setVolumes();
  }
  if (audio.c.state !== 'running') audio.c.resume();
}

export function setVolumes() {
  if (!audio) return;
  audio.out.gain.value = muted ? 0 : volume('effects');
  audio.music.gain.setTargetAtTime(muted || document.hidden ? 0 : volume('music') * QUIET.music, audio.c.currentTime, 0.08);
  start();
}
export function setMuted(value) {
  muted = value;
  store(localStorage, 'arcade:mute', muted ? '1' : '0');
  setVolumes();
}
document.addEventListener('visibilitychange', setVolumes);

// ---------- music ----------

let wanted = null;
let playing = null; // { name, src, gain }
let rate = 1;
const loaded = new Map(); // the two newest tracks, because unpacked music takes a lot of memory
export let musicWorks = true;

async function load(name) {
  const ready = loaded.get(name);
  loaded.delete(name); // so the newest is always last
  if (ready) loaded.set(name, ready);
  else {
    loaded.set(name, fetch(`./music/${TRACKS[name].file}`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then((b) => audio.c.decodeAudioData(b)));
    if (loaded.size > 2) loaded.delete(loaded.keys().next().value);
  }
  return loaded.get(name);
}

function stop() {
  if (!playing) return;
  const { src, gain } = playing;
  playing = null;
  gain.gain.setTargetAtTime(0, audio.c.currentTime, 0.12);
  src.stop(audio.c.currentTime + 0.8);
}

/** Where a track begins and ends without the silence around it, in seconds, so it goes round without a pause. */
function heard(buffer) {
  const data = buffer.getChannelData(0);
  let from = 0;
  let to = data.length - 1;
  while (from < to && Math.abs(data[from]) < 0.004) from += 1;
  while (to > from && Math.abs(data[to]) < 0.004) to -= 1;
  return [from / buffer.sampleRate, (to + 1) / buffer.sampleRate];
}

async function start() {
  if (!audio || playing?.name === wanted) return;
  stop();
  const name = wanted;
  if (!name) prepare();
  if (!name || muted || !volume('music')) return; // nothing to hear, so nothing to download
  let buffer;
  try { buffer = await load(name); } catch { loaded.delete(name); musicWorks = false; return; }
  musicWorks = true;
  if (wanted !== name || playing) return;
  const src = audio.c.createBufferSource();
  const gain = audio.c.createGain();
  const [from, to] = heard(buffer);
  Object.assign(src, { buffer, loop: true, loopStart: from, loopEnd: to });
  src.playbackRate.value = rate;
  gain.gain.value = TRACKS[name].gain;
  src.connect(gain).connect(audio.music);
  src.start(0, from);
  playing = { name, src, gain };
  prepare();
}

let next = null;
/** Loads the track of the next game while there is time, so the download does not get in the way of the game. */
function prepare() {
  if (next && next !== playing?.name && audio && !muted && volume('music')) load(next).catch(() => loaded.delete(next));
}
export function nextMusic(name) { next = name; prepare(); }

/** Plays a track again and again; null for silence. */
export function playMusic(name) { wanted = name; start(); }
export const musicNow = () => playing?.name ?? null;
/** A little faster when it gets tight. */
export function hurryMusic(on) {
  const wish = on ? 1.12 : 1;
  if (wish === rate) return;
  rate = wish;
  playing?.src.playbackRate.setTargetAtTime(rate, audio.c.currentTime, 0.4);
}

// ---------- effects ----------

/** One tone that slides from one pitch to another. Times in seconds. */
function tone({ from, to = from, at = 0, length = 0.1, volume = 0.1, type = 'sine', pan = 0 }) {
  const { c } = audio;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  shape(o, t, length, volume, pan);
  o.start(t);
  o.stop(t + length + 0.02);
}
/** Filtered noise: water, clicks and rubble. */
function hiss({ from, to = from, at = 0, length = 0.1, volume = 0.1, filter = 'lowpass', q = 0.7, pan = 0 }) {
  const { c, noise } = audio;
  const t = c.currentTime + at;
  const src = c.createBufferSource();
  const f = c.createBiquadFilter();
  src.buffer = noise;
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + length);
  src.connect(f);
  shape(f, t, length, volume, pan);
  src.start(t, Math.random() * 0.1, length + 0.02);
}
/** A very short fade in, so nothing starts with an unwanted click, then a natural fade out. */
function shape(from, t, length, volume, pan) {
  const { c, out } = audio;
  const g = c.createGain();
  const p = c.createStereoPanner();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(volume, t + Math.min(0.006, length / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  p.pan.value = Math.max(-1, Math.min(1, pan));
  from.connect(g).connect(p).connect(out);
}
/** A note like a small bell: the tone, and a softer one an octave above that ends sooner. */
function bell(note, at, volume = 0.09, length = 0.28, pan = 0) {
  tone({ from: note, at, length, volume, type: 'triangle', pan });
  tone({ from: note * 2, at, length: length * 0.6, volume: volume * 0.35, pan });
}

/** Every sound of the game. `pan` is where it happens: -1 left, 1 right. */
const SOUNDS = {
  // Buttons go down with a dull knock and come back with a brighter one.
  press: () => { tone({ from: 210, to: 110, length: 0.06, volume: 0.16 }); hiss({ from: 1500, to: 600, length: 0.03, volume: 0.06 }); },
  release: () => { tone({ from: 330, to: 470, length: 0.05, volume: 0.07 }); hiss({ from: 3800, length: 0.018, volume: 0.035, filter: 'bandpass' }); },
  on: () => bell(784, 0, 0.06, 0.14),
  off: () => bell(523, 0, 0.06, 0.14),
  slide: () => tone({ from: 620, length: 0.03, volume: 0.05, type: 'triangle' }),
  open: () => { hiss({ from: 400, to: 2200, length: 0.14, volume: 0.05, filter: 'bandpass' }); tone({ from: 260, to: 520, length: 0.12, volume: 0.06 }); },
  close: () => { hiss({ from: 2200, to: 400, length: 0.12, volume: 0.04, filter: 'bandpass' }); tone({ from: 480, to: 240, length: 0.1, volume: 0.06 }); },
  start: () => [392, 523, 659, 784].forEach((n, i) => bell(n, i * 0.065, 0.08, 0.3)),
  message: () => { bell(988, 0, 0.05, 0.16); bell(1319, 0.08, 0.05, 0.22); },
  emote: (pan) => tone({ from: 520, to: 940, length: 0.1, volume: 0.07, pan }),
  // The game
  count: () => { bell(440, 0, 0.13, 0.22); tone({ from: 150, to: 70, length: 0.12, volume: 0.14 }); },
  go: () => { for (const n of [523, 659, 784, 1047]) bell(n, 0, 0.07, 0.6); hiss({ from: 900, to: 5000, length: 0.3, volume: 0.05, filter: 'bandpass' }); },
  tick: () => { tone({ from: 880, to: 780, length: 0.05, volume: 0.09, type: 'triangle' }); },
  launch: (pan) => { tone({ from: 240, to: 720, length: 0.12, volume: 0.15, pan }); hiss({ from: 900, to: 3200, length: 0.14, volume: 0.09, filter: 'bandpass', pan }); },
  rocket: (pan) => { tone({ from: 120, to: 50, length: 0.2, volume: 0.22, pan }); hiss({ from: 500, to: 4200, length: 0.55, volume: 0.13, filter: 'bandpass', pan }); tone({ from: 380, to: 1150, at: 0.04, length: 0.45, volume: 0.05, pan }); },
  bounce: (pan) => { tone({ from: 200, to: 520, length: 0.13, volume: 0.13, pan }); },
  empty: () => hiss({ from: 2400, to: 1400, length: 0.03, volume: 0.07, filter: 'bandpass' }),
  ready: () => { hiss({ from: 2600, length: 0.02, volume: 0.05, filter: 'bandpass' }); tone({ from: 700, to: 880, at: 0.02, length: 0.04, volume: 0.045, type: 'triangle' }); },
  coins: () => [1319, 1568, 2093].forEach((n, i) => bell(n, i * 0.07, 0.06, 0.22)),
  level: () => { [523, 659, 784, 1047, 1319].forEach((n, i) => bell(n, 0.25 + i * 0.08, 0.09, 0.4)); },
  splash: (pan) => {
    tone({ from: 170, to: 42, length: 0.28, volume: 0.24, pan });
    hiss({ from: 3200, to: 260, length: 0.42, volume: 0.2, pan });
    for (let i = 0; i < 3; i += 1) tone({ from: 700 + Math.random() * 900, to: 1500 + Math.random() * 900, at: 0.1 + i * 0.06, length: 0.045, volume: 0.03, pan });
  },
  crack: (pan) => { for (let i = 0; i < 3; i += 1) hiss({ from: 1500 - i * 350, to: 500, at: i * 0.035, length: 0.06, volume: 0.2, filter: 'bandpass', q: 1.6, pan }); },
  build: (pan) => { tone({ from: 190, to: 95, length: 0.09, volume: 0.2, pan }); hiss({ from: 1300, to: 500, length: 0.05, volume: 0.12, filter: 'bandpass', pan }); tone({ from: 260, to: 130, at: 0.09, length: 0.08, volume: 0.14, pan }); },
  roll: (pan) => { tone({ from: 90, to: 60, length: 0.6, volume: 0.2, pan }); hiss({ from: 500, to: 260, length: 0.6, volume: 0.1, pan }); },
  mortar: (pan) => { tone({ from: 95, to: 38, length: 0.3, volume: 0.28, pan }); hiss({ from: 700, to: 200, length: 0.2, volume: 0.14, pan }); },
  crown: () => [659, 784, 988, 1319].forEach((n, i) => bell(n, i * 0.07, 0.07, 0.3)),
  brick: () => { bell(659, 0, 0.05, 0.1); bell(988, 0.05, 0.05, 0.14); },
  tower: (pan) => { bell(196, 0, 0.12, 0.45, pan); tone({ from: 98, to: 82, length: 0.35, volume: 0.14, pan }); },
  back: () => [392, 587, 784].forEach((n, i) => bell(n, i * 0.06, 0.08, 0.25)),
  pick: () => [784, 988, 1319].forEach((n, i) => bell(n, i * 0.05, 0.075, 0.2)),
  hit: () => { tone({ from: 420, to: 90, length: 0.25, volume: 0.18, type: 'triangle' }); hiss({ from: 1200, to: 300, length: 0.12, volume: 0.1 }); },
  knockout: (pan) => { [659, 523, 392].forEach((n, i) => tone({ from: n, to: n * 0.94, at: i * 0.07, length: 0.12, volume: 0.09, type: 'triangle', pan })); },
  out: () => { [523, 440, 349, 262].forEach((n, i) => bell(n, i * 0.13, 0.11, 0.3)); tone({ from: 200, to: 50, length: 0.5, volume: 0.16 }); },
  win: () => { [523, 659, 784, 1047, 784, 1047].forEach((n, i) => bell(n, i * 0.11, 0.11, 0.35)); for (const n of [523, 659, 784]) bell(n, 0.7, 0.06, 0.9); },
  lose: () => [440, 415, 392].forEach((n, i) => bell(n, i * 0.16, 0.08, 0.35)),
};
const lately = {}; // many shots may land in one moment
export function play(name, pan = 0) {
  if (audio?.c.state !== 'running' || muted || !volume('effects')) return;
  const now = audio.c.currentTime;
  if (now - (lately[name] ?? -1) < 0.05) return;
  lately[name] = now;
  SOUNDS[name](pan * 0.7);
}

// ---------- the sound of the interface ----------

const PRESSABLE = 'button, .sheet label:has(input), .panel label:has(input), select';
const pressable = (e) => { const b = e.target.closest?.(PRESSABLE); return b && !b.disabled && !b.querySelector('input:disabled') && b.id !== 'aimPad' ? b : null; };
let down = null;
addEventListener('pointerdown', (e) => { wakeSound(); down = pressable(e); if (down) play('press'); }, true);
addEventListener('pointerup', () => { if (down && !down.matches('label:has([role=switch])')) play('release'); down = null; }, true);
addEventListener('click', (e) => { if (e.detail === 0 && e.target.closest?.('button') && pressable(e)) play('press'); }, true); // pressed with a key
addEventListener('input', (e) => {
  if (e.target.matches('[role=switch]')) play(e.target.checked ? 'on' : 'off');
  else if (e.target.type === 'range') play('slide');
}, true);
