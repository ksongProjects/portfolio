// Your page with the settings, a dialog on top of the menu or the game. It is a form: changes work at once, but only Save keeps them.
import { ACTIONS, bind, drop, isChanged, keyName, options, reset, save, volume } from './arcade-options.js';
import { isMuted, musicWorks, setMuted, play, setVolumes, wakeSound } from './arcade-sound.js';

const $ = (id) => document.getElementById(id);
const dialog = $('settings');
let changed = () => {}; // tells the page
const HINT = 'Click a key to change it.';
let asking = null; // the key button that waits for a key: { action, slot }

export function openSheet(sheet) { sheet.showModal(); play('open'); }
export const sheetOpen = () => !!document.querySelector('.sheet[open]');
let mutedBefore = isMuted();
const changes = () => isChanged() || isMuted() !== mutedBefore;
/** `mine`: your whole page, and not only the settings as in the middle of a game. */
export function openSettings(mine) {
  wakeSound();
  mutedBefore = isMuted();
  dialog.classList.toggle('yours', mine);
  $('settingsTitle').textContent = mine ? 'Your page' : 'Settings';
  fill();
  $('keyNote').textContent = HINT;
  openSheet(dialog);
}

const touch = matchMedia('(pointer: coarse)').matches;
$('keySettings').hidden = touch;
$('touchSettings').hidden = !touch;

for (const input of dialog.querySelectorAll('[data-option]')) {
  const key = input.dataset.option;
  input.addEventListener('input', () => {
    if (input.type === 'range') options[`${key}On`] = true; // moving the slider brings the sound back
    options[key] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
    setVolumes();
    fill();
    changed(key);
  });
}
for (const b of dialog.querySelectorAll('.mute')) {
  const key = b.dataset.mute;
  b.onclick = () => {
    options[`${key}On`] = !volume(key);
    if (options[`${key}On`] && !options[key]) options[key] = 40; // the slider was at nothing
    setVolumes();
    if (key === 'effects') play('pick');
    fill();
  };
}
$('effects').addEventListener('change', () => play('pick'));
$('allSound').addEventListener('input', () => { setMuted(!$('allSound').checked, false); fill(); changed(); });

function fill() {
  for (const input of dialog.querySelectorAll('[data-option]')) {
    const value = options[input.dataset.option];
    if (input.type === 'checkbox') input.checked = value;
    else input.value = String(value);
  }
  $('allSound').checked = !isMuted();
  for (const id of ['saveSettings', 'dropSettings']) $(id).disabled = !changes();
  for (const b of dialog.querySelectorAll('.mute')) {
    const key = b.dataset.mute;
    const off = !volume(key);
    b.setAttribute('aria-pressed', String(off));
    b.title = off ? `Turn ${key} on` : `Mute ${key}`;
    b.parentElement.classList.toggle('off', off);
    $(`${key}Now`).textContent = off ? 'Off' : `${options[key]}%`;
  }
  $('musicNote').hidden = musicWorks;
  $('keyList').replaceChildren(...Object.entries(ACTIONS).map(([action, { name }]) => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = name;
    row.append(label, ...options.keys[action].map((code, slot) => {
      const b = document.createElement('button');
      const waits = asking?.action === action && asking.slot === slot;
      b.type = 'button';
      b.textContent = waits ? 'Press a key' : code ? keyName(code) : '+';
      b.className = waits ? 'waits' : code ? '' : 'empty';
      b.setAttribute('aria-label', `${name}, ${slot ? 'second' : 'first'} key: ${waits ? 'press a key' : code ? keyName(code) : 'none'}`);
      b.onclick = () => ask(waits ? null : { action, slot });
      return b;
    }));
    row.classList.toggle('none', !options.keys[action].some(Boolean));
    return row;
  }));
}

function ask(next) {
  asking = next;
  fill();
  if (!next) return;
  $('keyNote').textContent = `Press the new key for "${ACTIONS[next.action].name}". Esc cancels, Backspace clears it.`;
  buttonOf(next).focus();
}
const buttonOf = ({ action, slot }) => $('keyList').children[Object.keys(ACTIONS).indexOf(action)].querySelectorAll('button')[slot];

addEventListener('keydown', (e) => {
  if (!asking) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  const { action, slot } = asking;
  let note = HINT;
  if (e.code === 'Backspace') options.keys[action][slot] = '';
  else if (e.code !== 'Escape') {
    const lost = bind(action, slot, e.code);
    if (lost === null) { $('keyNote').textContent = 'That key cannot be used. Press another one.'; return; }
    note = `${keyName(e.code)} now does "${ACTIONS[action].name}".${lost ? ` It was taken from "${ACTIONS[lost].name}".` : ''}`;
  }
  const here = asking;
  asking = null;
  fill();
  $('keyNote').textContent = note;
  buttonOf(here).focus();
  changed();
}, true);
// A space or Enter that sets a key must not press the button again when it is let go.
addEventListener('keyup', (e) => { if (dialog.open && e.target.closest?.('#keyList')) e.preventDefault(); }, true);
dialog.addEventListener('cancel', (e) => {
  if (asking) { e.preventDefault(); ask(null); $('keyNote').textContent = HINT; } else if (changes()) { e.preventDefault(); openSheet($('unsaved')); }
});

function keepAll() { save(); setMuted(isMuted()); mutedBefore = isMuted(); play('ready'); }
function dropAll() { drop(); setMuted(mutedBefore); asking = null; setVolumes(); changed(); }
$('saveSettings').onclick = () => { keepAll(); fill(); $('keyNote').textContent = 'Saved.'; };
$('dropSettings').onclick = () => { dropAll(); fill(); $('keyNote').textContent = HINT; };
$('saveAll').onclick = () => { keepAll(); $('unsaved').close(); dialog.close(); };
$('dropAll').onclick = () => { dropAll(); $('unsaved').close(); dialog.close(); };
/** Asks first when something is not saved yet. */
const closeSheet = (sheet) => { if (sheet === dialog && changes()) openSheet($('unsaved')); else sheet.close(); };

$('resetAll').onclick = () => { reset(); asking = null; setVolumes(); fill(); $('keyNote').textContent = 'Everything is back to how it was at first.'; changed(); };
for (const sheet of document.querySelectorAll('.sheet')) {
  sheet.querySelector('.closeSheet').onclick = () => closeSheet(sheet);
  sheet.addEventListener('close', () => play('close'));
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(sheet); }); // beside the page
}

export function onSettings(change, close) {
  changed = change;
  dialog.addEventListener('close', () => { asking = null; if (changes()) dropAll(); close(); }); // some browsers close it without asking
}
