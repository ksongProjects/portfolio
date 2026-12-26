// Sound effects made with code, and the music.
import { TRACKS, options, store } from './arcade-options.js';

let audio = null;
let muted = store(localStorage, 'arcade:mute') === '1';
export const isMuted = () => muted;

/** Browsers allow sound only after a click or a key, so call this from both. */
export function wakeSound() {
  if (!audio) {
    const c = new AudioContext();
    const out = c.createGain();
    const music = c.createGain();
    out.connect(c.destination);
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
  audio.out.gain.value = muted ? 0 : options.effects / 100;
  audio.music.gain.setTargetAtTime(muted || document.hidden ? 0 : options.music / 100, audio.c.currentTime, 0.08);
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
  if (!loaded.has(name)) {
    loaded.set(name, fetch(`./music/${name}.ogg`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then((b) => audio.c.decodeAudioData(b)));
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

async function start() {
  if (!audio || playing?.name === wanted) return;
  stop();
  const name = wanted;
  if (!name || muted || !options.music) return; // nothing to hear, so nothing to download
  let buffer;
  try { buffer = await load(name); } catch { loaded.delete(name); musicWorks = false; return; }
  musicWorks = true;
  if (wanted !== name || playing) return;
  const src = audio.c.createBufferSource();
  const gain = audio.c.createGain();
  Object.assign(src, { buffer, loop: true });
  src.playbackRate.value = rate;
  gain.gain.value = TRACKS[name].gain;
  src.connect(gain).connect(audio.music);
  src.start();
  playing = { name, src, gain };
}

/** Plays a track again and again; null for silence. */
export function playMusic(name) { wanted = name; start(); }
export const musicNow = () => playing?.name ?? null;
/** A little faster when it gets tight. */
export function hurryMusic(on) {
  const next = on ? 1.12 : 1;
  if (next === rate) return;
  rate = next;
  playing?.src.playbackRate.setTargetAtTime(rate, audio.c.currentTime, 0.4);
}

// ---------- effects ----------

export function beep(from, to, length, volume = 0.12) {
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
export const tune = (notes) => notes.forEach((f, i) => setTimeout(() => beep(f, f, 0.16, 0.12), i * 90));
let lastSplash = 0;
export function splash() {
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
