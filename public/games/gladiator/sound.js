// Every sound but the music is made here: steel, sand, drums and a crowd that follows your favour.
let audio = null;
let out = null;
let noise = null;
let crowd = null;
const levels = { all: 0.7, effects: 1, music: 0.5 };

// Where the music comes from and what may be done with it: music/CREDITS.md
const TRACKS = { stairs: 'temple-of-the-manes', fight: 'clash-defiant', boss: 'five-armies', fall: 'death-of-kings' };
const decks = new Map();
let wanted = { track: null, soft: false };
let playing = null;

export function wake() {
  if (!audio) {
    audio = new AudioContext();
    out = audio.createDynamicsCompressor();
    out.master = audio.createGain();
    out.effects = audio.createGain();
    out.music = audio.createGain();
    out.wall = audio.createBiquadFilter(); // between fights the music comes through the wall
    out.wall.type = 'lowpass';
    out.wall.frequency.value = 20000;
    out.connect(out.effects).connect(out.master).connect(audio.destination);
    out.wall.connect(out.music).connect(out.master);
    setLevels({});
    noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    startCrowd();
  }
  audio.resume();
  if (playing) decks.get(playing).el.play().catch(() => {});
}
/** @param change any of { all, effects, music }, each 0 to 1 */
export function setLevels(change) {
  Object.assign(levels, change);
  if (!out) return;
  out.master.gain.value = levels.all;
  out.effects.gain.value = levels.effects;
  music(wanted.track, wanted.soft, true);
}
export function sleep() {
  audio?.suspend();
  for (const { el } of decks.values()) el.pause();
}
/** After a pause for a hidden page. Does nothing before the first click, when browsers allow no sound. */
export function awake() { if (audio) wake(); }

const ready = () => audio?.state === 'running';

/**
 * Says what should play. Call it as often as you like: only a change does something.
 * A track goes on where it stopped, so short fights do not always hear its first bars.
 * @param soft true between fights: quieter, as if it came from the arena outside
 */
export function music(track, soft = false, again = false) {
  const same = track === wanted.track && soft === wanted.soft;
  wanted = { track, soft };
  const next = levels.music > 0 && levels.all > 0 ? track : null; // silent music is not even loaded
  if (!ready() || (same && !again && next === playing)) return;
  const t = audio.currentTime;
  out.music.gain.setTargetAtTime(levels.music * (soft ? 0.55 : 1), t, 0.25);
  out.wall.frequency.setTargetAtTime(soft ? 900 : 20000, t, 0.2);
  if (next === playing) return;
  if (playing) {
    const { el, g } = decks.get(playing);
    const old = playing;
    g.gain.setTargetAtTime(0, t, 0.5);
    setTimeout(() => { if (playing !== old) el.pause(); }, 2500);
  }
  playing = next;
  if (!next) return;
  if (!decks.has(next)) {
    const el = new Audio(new URL(`./music/${TRACKS[next]}.m4a`, import.meta.url));
    el.loop = true;
    const g = audio.createGain();
    g.gain.value = 0;
    audio.createMediaElementSource(el).connect(g).connect(out.wall);
    decks.set(next, { el, g });
  }
  const { el, g } = decks.get(next);
  if (next === 'fall') el.currentTime = 0;
  g.gain.setTargetAtTime(1, t, 0.5);
  el.play().catch(() => {}); // a missing file leaves only the music out
}

function fade(gain, peak, length, attack = 0.004) {
  const t = audio.currentTime;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
}

function tone(from, to, length, type = 'sine', peak = 0.2, delay = 0) {
  if (!ready()) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  const t = audio.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + length + 0.02);
}

function hiss(from, to, length, peak = 0.2, q = 1, type = 'bandpass', attack = 0.01) {
  if (!ready()) return;
  const s = audio.createBufferSource();
  const f = audio.createBiquadFilter();
  const g = audio.createGain();
  const t = audio.currentTime;
  s.buffer = noise;
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + length);
  fade(g, peak, length, attack);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 2);
  s.stop(t + length + 0.02);
}

/** Struck metal rings at uneven steps. */
function steel(base, length, peak) {
  for (const [k, p] of [[1, 1], [1.52, 0.7], [2.31, 0.6], [3.47, 0.45], [4.63, 0.3]]) tone(base * k * (0.98 + Math.random() * 0.04), base * k * 0.985, length / Math.sqrt(k), k > 2 ? 'triangle' : 'sine', peak * p);
  hiss(6000, 3000, 0.05, peak * 1.4, 0.8);
}
const thud = (peak = 0.5) => { tone(120, 42, 0.18, 'sine', peak); hiss(900, 200, 0.12, peak * 0.6, 0.7, 'lowpass'); };

function startCrowd() {
  crowd = [[420, 0.8, 0.35], [950, 1.2, 0.2], [1900, 1.4, 0.09]].map(([freq, q, level], i) => {
    const s = audio.createBufferSource();
    const f = audio.createBiquadFilter();
    const g = audio.createGain();
    const wave = audio.createOscillator();
    const depth = audio.createGain();
    s.buffer = noise;
    s.loop = true;
    s.playbackRate.value = 0.7 + i * 0.2;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = 0;
    wave.frequency.value = 0.23 + i * 0.17;
    depth.gain.value = freq * 0.12;
    wave.connect(depth).connect(f.frequency);
    s.connect(f).connect(g).connect(out);
    s.start();
    wave.start();
    return { g, level };
  });
}
/** @param joy 0 to 1 */
export function mood(joy) {
  if (!ready()) return;
  for (const { g, level } of crowd) g.gain.setTargetAtTime(level * (0.05 + joy * joy * 0.55), audio.currentTime, 0.25);
}
export function roar(size = 1) {
  if (!ready()) return;
  hiss(500, 900, 1.6 * size, 0.3 * size, 0.7, 'bandpass', 0.18);
  hiss(1400, 1900, 1.2 * size, 0.12 * size, 1, 'bandpass', 0.22);
}

export function play(e) {
  const heavy = e.heavy;
  switch (e.k) {
    case 'swing': hiss(heavy ? 500 : 900, heavy ? 1900 : 2600, heavy ? 0.26 : 0.16, heavy ? 0.22 : 0.13, 1.6, 'bandpass', 0.05); break;
    case 'hit':
      if (e.status) { if (e.status === 'bleed') { hiss(1200, 300, 0.2, 0.3, 0.8); tone(200, 60, 0.2, 'sawtooth', 0.1); } break; }
      thud(e.execute ? 0.9 : heavy ? 0.6 : 0.34);
      hiss(2600, 700, 0.1, 0.22, 0.9);
      if (e.weak) { tone(880, 1320, 0.16, 'triangle', 0.14); }
      if (e.execute) roar(1);
      break;
    case 'clank': steel(520, 0.22, 0.09); thud(0.2); break;
    case 'block': steel(330, 0.2, 0.09); thud(0.42); break;
    case 'parry': steel(1180, 0.85, 0.13); tone(170, 60, 0.16, 'sine', 0.4); break;
    case 'hurt': thud(0.7); tone(230, 90, 0.22, 'sawtooth', 0.12); break;
    case 'dodge': hiss(400, 1300, 0.24, 0.16, 0.8, 'bandpass', 0.05); break;
    case 'evade': tone(500, 1000, 0.13, 'sine', 0.07); break;
    case 'wind':
      if (e.kind === 'red') { tone(210, 150, 0.4, 'sawtooth', 0.1); tone(217, 156, 0.4, 'square', 0.05); } else if (e.kind === 'gold') tone(620, 930, 0.22, 'triangle', 0.11);
      break;
    case 'blow': if (e.wave) { tone(70, 26, 0.7, 'sine', 0.9); hiss(500, 80, 0.7, 0.5, 0.5, 'lowpass'); } else if (e.shot) hiss(2400, 900, 0.2, 0.2, 1.5); else hiss(700, 1800, 0.17, 0.12, 1.3, 'bandpass', 0.04); break;
    case 'broken': steel(240, 0.7, 0.13); tone(420, 105, 0.45, 'square', 0.07); roar(0.8); break;
    case 'kill': tone(170, 45, 0.5, 'sawtooth', 0.14); thud(0.6); roar(0.9); break;
    case 'won': [0, 0.16, 0.32, 0.52].forEach((d, i) => { tone([294, 370, 440, 587][i], [294, 370, 440, 587][i], 0.5, 'sawtooth', 0.07, d); }); roar(1.5); break;
    case 'dead': tone(110, 38, 1.6, 'sawtooth', 0.22); roar(1.2); break;
    case 'mercy': [523, 659, 784].forEach((f, i) => tone(f, f, 0.6, 'sine', 0.14, i * 0.1)); break;
    case 'heal': tone(392, 588, 0.3, 'sine', 0.1); break;
    case 'rage': tone(90, 180, 0.7, 'sawtooth', 0.22); roar(1); break;
    case 'skill':
      if (e.id === 'cry') { tone(240, 160, 0.6, 'sawtooth', 0.24); hiss(900, 500, 0.6, 0.25, 1); } else if (e.id === 'fire') hiss(300, 1500, 0.8, 0.5, 0.5, 'bandpass', 0.1); else hiss(1800, 500, 0.35, 0.32, 0.8);
      break;
    case 'noFocus': tone(170, 140, 0.12, 'square', 0.05); break;
    case 'drum': tone(95, 45, 0.4, 'sine', 0.8); hiss(300, 120, 0.12, 0.3, 0.6, 'lowpass'); break;
    case 'click': tone(700, 500, 0.05, 'triangle', 0.09); break;
    case 'betWon': [0, 0.07, 0.14, 0.21, 0.28].forEach((d) => tone(1700 + d * 2200, 1900 + d * 2200, 0.14, 'sine', 0.09, d)); roar(1.1); break;
    case 'betLost': tone(260, 120, 0.5, 'triangle', 0.16); break;
    case 'coin': tone(1900, 2100, 0.09, 'sine', 0.09); tone(2600, 2700, 0.16, 'sine', 0.08, 0.06); break;
    default:
  }
}
