// What a player can change on the settings page. Kept in this browser only.

export const store = (area, key, value) => { try { if (value === undefined) return area.getItem(key); area.setItem(key, value); } catch { /* storage may be off */ } return null; };
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Each action has up to two keys, written as KeyboardEvent.code, so they stay in place on every keyboard layout. */
export const ACTIONS = {
  up: { name: 'Walk up', keys: ['ArrowUp', 'KeyW'] },
  left: { name: 'Walk left', keys: ['ArrowLeft', 'KeyA'] },
  down: { name: 'Walk down', keys: ['ArrowDown', 'KeyS'] },
  right: { name: 'Walk right', keys: ['ArrowRight', 'KeyD'] },
  bubble: { name: 'Bubble', keys: ['Space', ''] },
  use: { name: 'Use your item', keys: ['ControlLeft', 'KeyE'] },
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
  'run-against-the-universe': { file: 'run-against-the-universe.mp3', name: 'Run Against the Universe', by: 'Komiku', gain: 0.62 },
  'cat-race': { file: 'cat-race.mp3', name: 'Cat Race Challenge', by: 'Komiku', gain: 0.74 },
  'super-poupi': { file: 'super-poupi.mp3', name: 'Super Poupi', by: 'Komiku', gain: 0.63 },
  'time-attack': { file: 'time-attack.mp3', name: 'Time Attack', by: 'Komiku', gain: 0.45 },
  'dance-contest': { file: 'dance-contest.mp3', name: 'Dance Contest', by: 'Komiku', gain: 0.86 },
  'collapsing-universe': { file: 'collapsing-universe.mp3', name: 'Escaping the Collapsing Universe', by: 'Komiku', gain: 0.6 },
  'funky-disco': { file: 'funky-disco.ogg', name: 'Funky Disco', by: 'Fupi', gain: 0.63 },
  'jazzy-battle': { file: 'jazzy-battle.ogg', name: 'Jazzy Battle', by: 'MintoDog', gain: 0.41 },
  'poupi-on-a-scooter': { file: 'poupi-on-a-scooter.mp3', name: 'Poupi on a Scooter', by: 'Komiku', gain: 1.09 },
};
export const LOBBY_TRACK = 'poupi-on-a-scooter';

const defaults = () => ({
  music: 40, effects: 100, track: 'random', lobbyMusic: true, messages: true,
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
  for (const list of Object.values(o.keys)) list.forEach((code, n) => { if (used.has(code)) list[n] = ''; else if (code) used.add(code); });
  return o;
}

let saved = null;
try { saved = JSON.parse(store(localStorage, 'arcade:options')); } catch { /* start with the defaults */ }
export const options = clean(saved);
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
/** The keys of an action in words, such as "Left Ctrl or E". */
export const keysOf = (action) => options.keys[action].filter(Boolean).map(keyName).join(' or ') || 'no key';
export const firstKey = (action) => keyName(options.keys[action].find(Boolean) ?? '');
