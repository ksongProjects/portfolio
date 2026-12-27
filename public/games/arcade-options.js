// What a player can change on the settings page. Kept in this browser only.

export const store = (area, key, value) => { try { if (value === undefined) return area.getItem(key); area.setItem(key, value); } catch { /* storage may be off */ } return null; };
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Each action has up to two keys, written as KeyboardEvent.code, so they stay in place on every keyboard layout. */
export const ACTIONS = {
  up: { name: 'Walk up', keys: ['ArrowUp', 'KeyW'] },
  left: { name: 'Walk left', keys: ['ArrowLeft', 'KeyA'] },
  down: { name: 'Walk down', keys: ['ArrowDown', 'KeyS'] },
  right: { name: 'Walk right', keys: ['ArrowRight', 'KeyD'] },
  fire: { name: 'Aim and shoot', keys: ['Space', ''] },
  wall: { name: 'Build a wall', keys: ['KeyE', ''] },
  roof: { name: 'Build a roof', keys: ['KeyQ', ''] },
  turret: { name: 'Build a turret', keys: ['KeyR', ''] },
  chat: { name: 'Write in the chat', keys: ['Enter', ''] },
  emote1: { name: 'Show 😂', keys: ['Digit1', ''] },
  emote2: { name: 'Show 😱', keys: ['Digit2', ''] },
  emote3: { name: 'Show 😡', keys: ['Digit3', ''] },
  emote4: { name: 'Show 👍', keys: ['Digit4', ''] },
  full: { name: 'Full screen', keys: ['KeyF', ''] },
  sound: { name: 'Sound on or off', keys: ['KeyM', ''] },
};

/** `gain` makes them equally loud. All are CC0, see music/CREDITS.md. */
export const TRACKS = {
  'lofi-loop': { file: 'lofi-loop.ogg', name: 'Lofi Loop', by: 'omfgdude', gain: 0.84 },
  'cat-cafe': { file: 'cat-cafe.mp3', name: 'Cat Café', by: 'TAD', gain: 1.15 },
  countryside: { file: 'countryside.mp3', name: 'Countryside', by: 'TAD', gain: 0.96 },
  oceanside: { file: 'oceanside.mp3', name: 'Oceanside', by: 'TAD', gain: 0.74 },
  florist: { file: 'florist.mp3', name: 'Florist', by: 'TAD', gain: 1 },
  chill: { file: 'chill.mp3', name: 'Chill', by: 'Pro Sensory', gain: 0.43 },
  'chill-fever': { file: 'chill-fever.mp3', name: 'A Chill Fever', by: 'Pro Sensory', gain: 0.81 },
  'slow-stride': { file: 'slow-stride.ogg', name: 'Slow Stride', by: 'isaiah658', gain: 0.86 },
};
export const LOBBY_TRACK = 'slow-stride';

const defaults = () => ({
  music: 40, musicOn: true, effects: 100, effectsOn: true, track: 'random', lobbyMusic: true, messages: true,
  shake: !calm, bits: !calm, names: true, speech: true, view: 'whole', lefty: false,
  keys: Object.fromEntries(Object.entries(ACTIONS).map(([a, { keys }]) => [a, [...keys]])),
});
const CHOICES = { track: ['random', ...Object.keys(TRACKS)], view: ['whole', 'close'] };

/** Takes over only what makes sense, because anything may be in storage. */
export function clean(saved) {
  const o = defaults();
  if (!saved || typeof saved !== 'object') return o;
  for (const key of Object.keys(o)) {
    const v = saved[key];
    if (key === 'keys' || typeof v !== typeof o[key]) continue;
    if (typeof v === 'number') { if (v >= 0 && v <= 100) o[key] = Math.round(v); } else if (!CHOICES[key] || CHOICES[key].includes(v)) o[key] = v;
  }
  const used = new Set();
  if (saved.keys && typeof saved.keys === 'object') {
    for (const a of Object.keys(ACTIONS)) {
      if (!Array.isArray(saved.keys[a])) continue;
      o.keys[a] = [0, 1].map((n) => (typeof saved.keys[a][n] === 'string' ? saved.keys[a][n] : ''));
    }
  }
  // Keys that someone chose come before those of actions they have never seen.
  const chosen = (a) => (saved.keys && typeof saved.keys === 'object' && Array.isArray(saved.keys[a]) ? 0 : 1);
  for (const [, list] of Object.entries(o.keys).sort(([a], [b]) => chosen(a) - chosen(b))) list.forEach((code, n) => { if (used.has(code)) list[n] = ''; else if (code) used.add(code); });
  return o;
}

let saved = null;
try { saved = JSON.parse(store(localStorage, 'arcade:options')); } catch { /* start with the defaults */ }
export const options = clean(saved);
/** How loud 'music' or 'effects' is now, from 0 to 1. Muted, the slider keeps its place. */
export const volume = (key) => (options[`${key}On`] ? options[key] / 100 : 0);
export const save = () => store(localStorage, 'arcade:options', JSON.stringify(options));
export const reset = () => { Object.assign(options, defaults()); save(); };

export const actionOf = (code) => Object.keys(options.keys).find((a) => options.keys[a].includes(code));

const REFUSED = /^(Escape|Tab|Meta.*|OS.*|Alt.*|F\d+|ContextMenu|)$/;
/** Gives a key to an action. Returns null if the key cannot be used, or else the action that lost it ('' if none did). */
export function bind(action, slot, code) {
  if (REFUSED.test(code)) return null;
  const before = actionOf(code) ?? '';
  if (before) options.keys[before] = options.keys[before].map((c) => (c === code ? '' : c));
  options.keys[action][slot] = code;
  save();
  return before === action ? '' : before;
}

const NAMES = {
  '': 'None', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', CapsLock: 'Caps Lock',
};
export const keyName = (code) => NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
/** The keys of an action in words, such as "↑ or W". */
export const keysOf = (action) => options.keys[action].filter(Boolean).map(keyName).join(' or ') || 'no key';
export const firstKey = (action) => keyName(options.keys[action].find(Boolean) ?? '');
