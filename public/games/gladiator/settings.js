// What a player can change, kept in this browser, and the page to change it on.
export const store = (key, value) => { try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch { /* storage may be off */ } return null; };
export const setting = (key, usual) => { const v = Number(store(`gladiator:${key}`) ?? NaN); return Number.isFinite(v) ? v : usual; };

const USUAL = { volume: 0.7, music: 0.5, effects: 1, sense: 1, invert: 0, third: 0, lock: 1, steady: 0, numbers: 1, quality: 1 };
export const settings = Object.fromEntries(Object.entries(USUAL).map(([key, usual]) => [key, setting(key, usual)]));

// ---------- keys ----------

// An input is a KeyboardEvent code, which names a place on the keyboard, or Mouse0 to Mouse4.
export const ACTIONS = {
  forward: { name: 'Walk forward', keys: ['KeyW', 'ArrowUp'], walk: [0, 1] },
  back: { name: 'Walk back', keys: ['KeyS', 'ArrowDown'], walk: [0, -1] },
  left: { name: 'Walk left', keys: ['KeyA', 'ArrowLeft'], walk: [-1, 0] },
  right: { name: 'Walk right', keys: ['KeyD', 'ArrowRight'], walk: [1, 0] },
  attack: { name: 'Attack', keys: ['Mouse0', ''], help: 'Light blow. Hold and let go for a heavy one' },
  guard: { name: 'Guard', keys: ['Mouse2', 'KeyF'], help: 'Press just before a blow lands to parry. Hold to block' },
  dodge: { name: 'Dodge', keys: ['Space', 'ShiftLeft'], help: 'Roll through any blow' },
  skill: { name: 'Skill', keys: ['KeyE', ''], help: 'Costs focus, which parries and weak spots give' },
  lock: { name: 'Lock on', keys: ['KeyQ', ''], help: 'Follow your opponent, or look freely' },
  view: { name: 'Change view', keys: ['KeyV', ''], help: 'First or third person' },
};
const usualKeys = () => Object.fromEntries(Object.entries(ACTIONS).map(([id, a]) => [id, [...a.keys]]));

function readKeys() {
  const keys = usualKeys();
  try {
    for (const [id, saved] of Object.entries(JSON.parse(store('gladiator:keys')) ?? {})) {
      if (keys[id] && Array.isArray(saved)) keys[id] = [0, 1].map((i) => (typeof saved[i] === 'string' ? saved[i] : ''));
    }
  } catch { /* use the usual ones */ }
  return keys;
}
let bound = readKeys();

/** The action of an input, or undefined. */
export const actionOf = (code) => Object.keys(bound).find((id) => bound[id].includes(code));

/** Why an input cannot be used, or null. */
export function refuse(code) {
  if (/^Control/.test(code)) return 'Ctrl cannot be used: with W it closes the page.';
  if (/^(Alt|Meta|OS|ContextMenu)/.test(code) || /^F\d+$/.test(code) || !code || code === 'Unidentified') return 'The browser or your computer needs that key.';
  return null;
}

/** Gives an input to a slot. If another slot had it, the two change places. Returns the name of that other action. */
export function bind(id, slot, code) {
  const before = bound[id][slot];
  const other = Object.keys(bound).find((o) => bound[o].some((c, i) => c === code && !(o === id && i === slot)));
  if (other && code) bound[other][bound[other].findIndex((c, i) => c === code && !(other === id && i === slot))] = before;
  bound[id][slot] = code;
  store('gladiator:keys', JSON.stringify(bound));
  return other && other !== id ? ACTIONS[other].name : null;
}
export function resetKeys() { bound = usualKeys(); store('gladiator:keys', JSON.stringify(bound)); }

let printed = null; // what is really printed on this keyboard, where the browser can tell
const NAMES = {
  Mouse0: 'Left button', Mouse1: 'Middle button', Mouse2: 'Right button', Mouse3: 'Back button', Mouse4: 'Forward button',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
};
export function nameOf(code) {
  if (!code) return '';
  if (NAMES[code]) return NAMES[code];
  const own = printed?.get(code);
  if (own?.trim()) return own.toUpperCase();
  return code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Numpad ').replace(/([a-z])([A-Z])/g, '$1 $2');
}
/** The first key of an action that has one, for hints. */
export const keyOf = (id) => nameOf(bound[id].find(Boolean));
export const walkKeys = () => ['forward', 'left', 'back', 'right'].map((id) => keyOf(id) || '?').join(' ');

// ---------- the page ----------

const $ = (id) => document.getElementById(id);
const RANGES = ['volume', 'music', 'effects', 'sense'];
const CHOICES = ['third', 'quality'];
const TICKS = ['lock', 'invert', 'steady', 'numbers'];

/** @param changed called with the name of each setting that changed, or 'keys' */
export function settingsPage(changed) {
  let waiting = null; // { id, slot, button }
  let swallow = 0; // until when to ignore the end of the click that was just captured

  const set = (key, value) => { settings[key] = value; store(`gladiator:${key}`, value); changed(key); };
  const fill = () => {
    for (const key of RANGES) { $(key).value = settings[key]; $(`${key}Now`).textContent = key === 'sense' ? `${settings.sense.toFixed(2)}×` : `${Math.round(settings[key] * 100)}%`; }
    for (const key of CHOICES) $(key).value = String(settings[key]);
    for (const key of TICKS) $(key).checked = settings[key] === 1;
  };
  for (const key of RANGES) $(key).oninput = (e) => { set(key, Number(e.target.value)); fill(); };
  for (const key of CHOICES) $(key).onchange = (e) => set(key, Number(e.target.value));
  for (const key of TICKS) $(key).onchange = (e) => set(key, e.target.checked ? 1 : 0);

  const say = (text) => { $('bindNote').textContent = text || 'Choose a key to change it. Every action has room for two.'; };
  function drawKeys() {
    $('binds').replaceChildren(...Object.entries(ACTIONS).flatMap(([id, a]) => {
      const label = document.createElement('span');
      label.textContent = a.name;
      return [label, ...[0, 1].map((slot) => {
        const b = document.createElement('button');
        const name = nameOf(bound[id][slot]);
        b.textContent = name || 'None';
        b.className = name ? '' : 'none';
        b.setAttribute('aria-label', `${a.name}, ${slot ? 'second' : 'first'} key: ${name || 'none'}. Change`);
        b.onclick = () => { if (performance.now() < swallow) return; listen(id, slot, b); };
        return b;
      })];
    }));
  }
  function listen(id, slot, button) {
    stop();
    waiting = { id, slot, button };
    button.textContent = 'Press a key…';
    button.classList.add('waiting');
    say(`Press a key or mouse button for ${ACTIONS[id].name}. Esc cancels, Delete empties it.`);
  }
  function stop() {
    if (!waiting) return;
    waiting = null;
    drawKeys();
  }
  function take(code) {
    const { id, slot } = waiting;
    const why = refuse(code);
    if (why) { say(why); return; }
    const other = bind(id, slot, code);
    stop();
    $('binds').children[Object.keys(ACTIONS).indexOf(id) * 3 + 1 + slot].focus();
    say(!code ? `${ACTIONS[id].name}: key removed.` : other ? `${nameOf(code)} belonged to ${other}. The two changed places.` : `${ACTIONS[id].name}: ${nameOf(code)}.`);
    changed('keys');
  }
  const halt = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('keydown', (e) => {
    if (!waiting) return;
    halt(e);
    if (e.repeat) return;
    if (e.code === 'Escape') { stop(); say(''); } else take(e.code === 'Delete' || e.code === 'Backspace' ? '' : e.code);
    swallow = performance.now() + 400; // letting go of Space or Enter would press the button again
  }, true);
  addEventListener('pointerdown', (e) => {
    if (!waiting || e.pointerType !== 'mouse') return;
    halt(e);
    take(`Mouse${e.button}`);
    swallow = performance.now() + 400;
  }, true);
  // The rest of a captured click: no focus change, no menu, and no page back or forward.
  for (const type of ['mousedown', 'mouseup', 'click', 'auxclick', 'contextmenu']) addEventListener(type, (e) => { if (performance.now() < swallow) halt(e); }, true);

  $('resetKeys').onclick = () => { stop(); resetKeys(); drawKeys(); say('All keys are back to the usual ones.'); changed('keys'); };
  navigator.keyboard?.getLayoutMap?.().then((map) => { printed = map; drawKeys(); changed('keys'); }).catch(() => {});

  drawKeys();
  fill();
  say('');
  return {
    open() { fill(); drawKeys(); say(''); },
    close: stop,
    get waiting() { return waiting !== null; },
    fill,
  };
}
