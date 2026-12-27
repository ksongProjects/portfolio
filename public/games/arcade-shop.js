// The player's level, gold and gear, wherever they show, and the shop that sells more.
import { AMMO, AMMO_SLOTS, GUNS, isGun, levelOf, newProfile, whyNot, xpFor } from './shared/arcade-gear.js';
import { store } from './arcade-options.js';
import { openSheet } from './arcade-settings.js';
import { drawIcon } from './arcade-draw.js';
import { play } from './arcade-sound.js';
import { findServer } from './server-url.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const icon = (name, size = 96) => { const c = el('canvas', { width: size, height: size }); c.setAttribute('aria-hidden', 'true'); drawIcon(c, name); return c; };

/** A random key that stands for this player. It never leaves this browser except to the game server. */
let key = store(localStorage, 'arcade:key');
if (!key) {
  key = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');
  store(localStorage, 'arcade:key', key);
}
export const playerKey = () => key;

let profile = null; // null until the server has told us
let changed = () => {};
export const onGear = (tell) => { changed = tell; };
let told = () => {};
export const onStory = (tell) => { told = tell; };
export const myGear = () => profile ?? newProfile();

let newest = 0;
/** Asks the server for our profile, and with { buy } or { equip } to change it. */
export async function askGear(wish = {}) {
  newest += 1;
  const mine = newest;
  let answer = null;
  try {
    const url = await findServer();
    const res = await fetch(url.replace(/^ws/, 'http').replace(/ws$/, 'arcade/me'), { method: 'POST', body: JSON.stringify({ key, ...wish }), signal: AbortSignal.timeout(6000) });
    if (res.ok) answer = await res.json();
  } catch { /* told below */ }
  if (mine === newest) { if (answer) setGear(answer); else showGear(); }
  return answer;
}
export function setGear({ xp, gold, owned, gun, ammo, story }) {
  profile = { xp, gold, owned, gun, ammo, story };
  showGear();
}

function level() {
  const { xp } = myGear();
  const now = levelOf(xp);
  const from = xpFor(now);
  const need = xpFor(now + 1) - from;
  const bar = el('div', {}, el('i'));
  bar.style.setProperty('--k', String((xp - from) / need));
  return el('div', { className: 'level' }, el('b', {}, `Level ${now}`, el('small', { textContent: `${xp - from} / ${need} XP` })), bar);
}
const gold = () => { const g = el('div', { className: 'gold' }, icon('coin', 64), String(myGear().gold)); g.setAttribute('aria-label', `${myGear().gold} gold`); return g; };
const all = () => [...Object.keys(GUNS), ...Object.keys(AMMO)];
const thing = (id) => GUNS[id] ?? AMMO[id];

export function showGear() {
  const { gun, ammo } = myGear();
  for (const strip of document.querySelectorAll('.gear')) {
    if (!profile) { strip.replaceChildren(el('span', { className: 'off', textContent: 'Loading your gold and gear…' })); continue; }
    const slot = (id) => { const s = el('span', { title: id ? thing(id).name : 'Free ammo slot' }); if (id) s.append(icon(id)); return s; };
    const kit = el('div', { className: 'kit' }, slot(gun), ...Array.from({ length: AMMO_SLOTS }, (_, i) => slot(ammo[i])));
    kit.setAttribute('role', 'img');
    kit.setAttribute('aria-label', `You carry: ${[gun, ...ammo].map((id) => thing(id).name).join(', ')}`);
    const open = el('button', { type: 'button', textContent: 'Shop', className: all().some((id) => !whyNot(profile, id)) ? 'new' : '', onclick: openShop });
    strip.replaceChildren(level(), gold(), kit, open);
  }
  if ($('shop').open) fill();
  changed();
  told();
}

// ---------- the shop ----------

const BARS = [
  ['Reach', (g) => g.range / 13], ['Splash', (g) => (g.drops.length > 1 ? 0.7 : g.round ? 1 : g.splash ? 0.35 : 0.12)],
  ['Power', (g) => g.damage / 2], ['Speed', (g) => Math.sqrt(0.4 / g.reload)],
];

function cardOf(id) {
  const { gun, ammo } = myGear();
  const { name, about, level: needs, price } = thing(id);
  const no = whyNot(myGear(), id);
  const on = gun === id || ammo.includes(id);
  const b = el('button', { type: 'button' });
  if (no === 'owned') {
    b.textContent = !on ? (isGun(id) ? 'Take it' : 'Load it') : isGun(id) ? 'In use ✓' : 'Loaded ✓';
    if (on && !isGun(id)) b.title = 'Click to unload';
    b.setAttribute('aria-pressed', String(on));
    b.disabled = on && isGun(id);
  } else if (no === 'level') Object.assign(b, { textContent: `Level ${needs}`, disabled: true });
  else {
    b.append(icon('coin', 40), String(price));
    b.setAttribute('aria-label', `Buy ${name} for ${price} gold`);
    b.disabled = no === 'gold';
    if (!no) b.className = 'main';
    else b.title = `${price - myGear().gold} more gold`;
  }
  b.onclick = () => act(id, no === 'owned' ? { equip: id } : { buy: id });
  const li = el('li', { className: `${on ? 'on' : ''} ${no === 'level' ? 'locked' : ''}` }, icon(id, 208), el('b', { textContent: name }), el('p', { textContent: `${about}.` }));
  if (isGun(id)) li.append(el('dl', {}, ...BARS.flatMap(([label, part]) => { const bar = el('dd'); bar.style.setProperty('--k', String(Math.min(1, part(GUNS[id])))); return [el('dt', { textContent: label }), bar]; })));
  li.dataset.id = id;
  li.append(b);
  return li;
}

function fill() {
  const focus = document.activeElement?.closest?.('#shop li')?.dataset.id;
  $('purse').replaceChildren(level(), gold());
  $('slotsNote').textContent = `Load up to ${AMMO_SLOTS}. It works with every weapon`;
  $('guns').replaceChildren(...Object.keys(GUNS).map(cardOf));
  $('ammos').replaceChildren(...Object.keys(AMMO).map(cardOf));
  if (focus) $('shop').querySelector(`[data-id=${focus}] button`)?.focus();
}

let busy = false;
async function act(id, wish) {
  if (busy) return; // one thing at a time, so a double click never buys and unloads
  busy = true;
  const answer = await askGear(wish);
  busy = false;
  $('shopNote').textContent = answer ? '' : 'The shop does not answer right now. Try again in a moment.';
  if (answer && !answer.no) play(wish.buy ? 'coins' : 'pick');
}

export function openShop() {
  $('shopNote').textContent = '';
  fill();
  openSheet($('shop'));
  askGear();
}
/** What the shop sells that a player of level `now` could not buy at level `before`. */
export const unlocked = (before, now) => all().filter((id) => thing(id).level > before && thing(id).level <= now).map((id) => thing(id).name);
