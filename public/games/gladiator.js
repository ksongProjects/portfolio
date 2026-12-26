import { KIND_COLOR } from './gladiator/effects.js';
import { loadModel, readManifest } from './gladiator/models.js';
import { Online } from './gladiator/online.js';
import { createScene } from './gladiator/scene.js';
import { ACTIONS, actionOf, keyOf, setting, settings, settingsPage, store, walkKeys } from './gladiator/settings.js';
import { awake, mood, music, play, setLevels, sleep, wake } from './gladiator/sound.js';
import { Climb, judge } from './shared/gladiator/climb.js';
import { BETS, BOONS, EVENTS, FOES, HERO, RARITY, REWARDS, SKILLS, STATUS, TRAITS, WEAPONS } from './shared/gladiator/data.js';
import { BUTTON, DT, partsOf } from './shared/gladiator/fight.js';
import { makeFrame } from './shared/gladiator/log.js';

// The site shows this page in a frame at /mini-games.
const page = window.parent;
if (page === window) location.replace('/mini-games');

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const view = $('view');
const over = $('over').getContext('2d');
const make = (tag, text = '', className = '') => { const el = document.createElement(tag); el.textContent = text; el.className = className; return el; };
const clock = (ticks) => { const s = Math.floor(ticks * DT); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const controls = () => (touch
  ? [['Left side', 'Drag to walk'], ['Right side', 'Drag to aim at a part of his body'], ['Attack', 'Tap for a light blow, hold for a heavy one'], ['Guard', 'Tap just before a blow lands to parry, hold to block'], ['Dodge', 'Roll through any blow'], ['Skill', 'Costs focus, which parries and weak spots give']]
  : [['Mouse', 'Aim at a part of his body'], [walkKeys(), 'Walk'], ...Object.entries(ACTIONS).filter(([, a]) => a.help).map(([id, a]) => [keyOf(id) || 'No key', `${a.name}. ${a.help}`]), ['Esc', 'Pause']]);
const showKeys = () => { for (const id of ['keys', 'pauseKeys']) $(id).replaceChildren(...controls().flatMap(([k, text]) => [make('dt', k), make('dd', text)])); };
showKeys();

let climb = null;
let place = 'title'; // title, fight, menu, shop or bet
let paused = false;
let busy = false; // waiting for the server
let ranked = false;
let look = { yaw: 0, pitch: 0 };
let spare = 0; // time not yet played
let freeze = 0; // a short stop when steel meets steel
let result = null;
let shownAt = 0;
let floats = [];

// ---------- screens ----------

const SCREENS = ['title', 'choice', 'pause', 'settings', 'end', 'notice'];
function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  $('hud').hidden = id !== null;
  $('touch').hidden = !touch || id !== null;
  if (id && document.pointerLockElement) document.exitPointerLock();
}

let scene;
await readManifest();
try {
  scene = createScene(view, { calm, light: touch });
  if (settings.quality !== 1) scene.setQuality(settings.quality);
} catch (error) {
  console.error(error);
  $('noticeText').textContent = 'This browser cannot show 3D graphics.';
  $('back').hidden = false;
}
document.querySelectorAll('.leave').forEach((b) => { b.onclick = () => { online?.stop(); location.replace('./index.html'); }; });

const online = new Online({
  lost(why) {
    ranked = false;
    result = null;
    call(why === 'gone' ? 'The server lost this climb. It no longer counts' : 'This climb no longer counts', '#ff9c86', 3);
    if (climb?.phase === 'dead') $('endNote').textContent = 'This climb could not be checked, so it is not on the leaderboard.';
  },
  top: fillTop,
  ended(cleared) { result = cleared; if (climb?.phase === 'dead') { $('endNote').textContent = cleared ? 'Checked by the server and saved.' : ''; online.askTop(); } },
});

function fillTop(list) {
  const rows = !list ? [make('li', 'The leaderboard cannot be reached right now.', 'empty')]
    : !list.length ? [make('li', 'Nobody has cleared a floor yet.', 'empty')]
      : list.map((c) => {
        const li = make('li', '', c.mine ? 'mine' : '');
        li.append(make('span', `${c.place}.`), make('b', c.name), make('span', `Floor ${c.floor}`), make('span', clock(c.ticks)));
        li.title = WEAPONS[c.weapon]?.name ?? '';
        return li;
      });
  for (const id of ['topList', 'endList']) $(id).replaceChildren(...rows.map((r) => r.cloneNode(true)));
}

function toTitle() {
  climb = null;
  place = 'title';
  scene.clearFoes();
  scene.setFloor(1);
  $('name').value = store('gladiator:name') ?? '';
  $('titleNote').textContent = '';
  show('title');
  fillTopWaiting();
  online.askTop();
}
const fillTopWaiting = () => { for (const id of ['topList', 'endList']) $(id).replaceChildren(make('li', 'Loading…', 'empty')); };

async function begin() {
  if (busy) return;
  busy = true;
  wake();
  const name = $('name').value.trim();
  store('gladiator:name', name);
  $('titleNote').textContent = 'Opening the gates…';
  const answer = await online.start(name);
  busy = false;
  ({ ranked } = answer);
  result = null;
  climb = new Climb(answer.seed);
  scene.setFloor(1);
  const note = ranked ? '' : { version: 'A new version is out, so this climb does not count. Reload the page to play for the leaderboard.', full: 'The server is full, so this climb does not count.' }[answer.why] ?? 'The server cannot be reached, so this climb does not count.';
  menu(note);
}
$('start').onclick = begin;
$('again').onclick = begin;
$('name').onkeydown = (e) => { if (e.key === 'Enter') begin(); };

// ---------- choices between fights ----------

const foeLine = (e) => `${e.name}${FOES[e.id].boss ? '' : `, ${FOES[e.id].name}`}`;
const speedWord = (w) => { const s = w.light.wind + w.light.recover; return s < 0.3 ? 'very fast' : s < 0.42 ? 'fast' : s < 0.52 ? 'steady' : 'slow'; };
const TITLES = {
  arm: ['Choose your weapon', 'You will find better ones on the way up.'], boon: ['The gods look down', 'Choose one boon. It lasts for this climb.'],
  armoury: ['The armoury', 'Take a weapon or sharpen yours. Sharpening carries over to a new weapon.'], trainer: ['An old master', 'He can teach you one skill. You can only know one at a time.'],
  shop: ['The merchant', 'Everything has a price.'], bet: ['The gambler', 'He bets against you in the next fight. Prove him wrong, or walk past.'], gates: ['Choose a stair', 'You can see who waits, and what they guard.'],
};

const armed = (w) => `${WEAPONS[w.id].name}${w.level ? ` +${w.level}` : ''}`;
/** Name, class, small lines and what it costs. */
function describe(card) {
  const { hero } = climb;
  if (card.type === 'weapon') {
    const w = WEAPONS[card.id];
    const status = w.status ? ` ${STATUS[w.status[0]].name}: ${STATUS[w.status[0]].text.toLowerCase()}.` : '';
    return [w.name, '', `${w.text}${status}`, `Damage ${w.light.dmg} light, ${w.heavy.dmg} heavy. Reach ${w.reach} m, ${speedWord(w)}, ${w.shield ? 'with shield' : 'two hands'}.`];
  }
  if (card.type === 'sharpen') return [`Sharpen your ${WEAPONS[hero.weapon.id].name}`, '', '15% more damage with this and every later weapon.', hero.weapon.level ? `Now +${hero.weapon.level}` : 'Not sharpened yet'];
  if (card.type === 'skill') return [SKILLS[card.id].name, '', SKILLS[card.id].text, `Costs ${SKILLS[card.id].cost} focus`];
  if (card.type === 'keep') return [`Keep ${SKILLS[hero.skill].name}`, '', SKILLS[hero.skill].text, 'No change'];
  if (card.type === 'bread') return ['Bread and wine', '', 'Heals 35% of your health.', `You have ${Math.ceil(hero.hp)} of ${climb.stats.maxHp}`];
  if (card.type === 'mercy') return ["The king's mercy", 'legendary', 'Once, when you would fall, you rise with 40% of your health.', 'Used up when it saves you'];
  if (card.type === 'bet') {
    const { name, text: what } = BETS[card.id];
    return [name, card.blood ? 'danger' : '', `${what(card.n)}.`, card.blood ? 'Stake your blood: lose a fifth of your health, or choose a rare or legendary boon' : `Stake ${card.stake} gold${card.stake === hero.gold ? ', all you have' : ''}. Get back ${card.win}`];
  }
  const owned = hero.boons[card.id];
  return [BOONS[card.id].name, ['', 'rare', 'legendary'][card.rarity], BOONS[card.id].text(RARITY[card.rarity].n), `${RARITY[card.rarity].name}${owned ? `. You have ${BOONS[card.id].text(owned).toLowerCase()}` : ''}`];
}

function gateCard(gate) {
  const el = make('button', '', `card ${gate.elite || gate.boss ? 'danger' : ''}`);
  el.append(make('b', REWARDS[gate.reward].name), make('span', REWARDS[gate.reward].text));
  if (gate.boss) el.append(make('em', 'A master of the tower. Beat him for a strong boon and double gold.', 'warn'));
  if (gate.elite) el.append(make('em', 'Hard fight. Adds a boon and more gold.', 'warn'));
  if (gate.event) el.append(make('em', `${EVENTS[gate.event].name}: ${EVENTS[gate.event].text} Double gold.`));
  if (gate.gambler) el.append(make('em', 'The gambler takes bets on this fight.'));
  const list = make('ul');
  for (const e of gate.foes) {
    const li = make('li');
    li.append(make('strong', foeLine(e)), make('span', FOES[e.id].style));
    if (e.traits.length) li.append(make('span', e.traits.map((t) => `${TRAITS[t].name[4].toUpperCase()}${TRAITS[t].name.slice(5)}: ${TRAITS[t].text.toLowerCase()}`).join('. ')));
    list.append(li);
  }
  el.append(list);
  return el;
}

function news() {
  const n = climb.news;
  if (!n) return '';
  climb.news = null;
  const bet = n.bet && (n.bet.won ? (n.bet.bet.blood ? 'Bet won: the gods look twice' : `Bet won: +${n.bet.bet.win} gold`) : `Bet lost: ${n.bet.bet.blood ? 'you pay in blood' : `${n.bet.bet.stake} gold gone`}`);
  return [bet, `+${n.gold} gold`, n.healed ? `+${n.healed} health` : '', n.untouched ? 'Not a scratch: bonus gold' : ''].filter(Boolean).join('. ');
}

let lastNews = '';
function menu(note = '') {
  const { phase } = climb;
  if (phase === 'fight') { startFight(); return; }
  if (phase === 'dead') { finish(); return; }
  place = phase === 'shop' || phase === 'bet' ? phase : 'menu';
  scene.clearFoes();
  scene.setFloor(climb.floor);
  const [title, text] = TITLES[phase];
  lastNews = news() || lastNews;
  $('choiceTitle').textContent = phase === 'gates' ? `${title} to floor ${climb.floor}` : title;
  $('choiceText').textContent = [note, lastNews, text].filter(Boolean).join('\n');
  $('purse').textContent = phase === 'arm' ? '' : `${climb.hero.gold} gold, ${Math.ceil(climb.hero.hp)} of ${climb.stats.maxHp} health`;
  $('leaveShop').hidden = place === 'menu';
  $('leaveShop').textContent = phase === 'bet' ? 'No bet' : 'Back to the stairs';
  $('choice').className = place === 'menu' ? '' : 'shop';
  $('cards').replaceChildren(...climb.cards.map((card, i) => {
    let el;
    if (card.type === 'gate') el = gateCard(card);
    else {
      const [name, look2, body, foot] = describe(card);
      el = make('button', '', `card ${look2}`);
      el.append(make('b', name), make('span', body), make('em', card.price === undefined ? foot : card.sold ? 'Sold' : `${card.price} gold. ${foot}`));
      if (card.price !== undefined) el.disabled = card.sold || card.price > climb.hero.gold;
      if (card.sold) el.classList.add('sold');
    }
    el.append(make('kbd', `${i + 1}`));
    el.onclick = () => choose('pick', i);
    return el;
  }));
  if (phase === 'gates') climb.cards.flatMap((g) => g.foes).forEach((e) => loadModel(FOES[e.id].beast ? 'lion' : `foe.${e.id}`));
  shownAt = performance.now();
  show('choice');
}

function choose(kind, index) {
  // People still click to fight when a menu opens, so ignore the first moment.
  if (!climb || $('choice').hidden || performance.now() - shownAt < 350) return;
  const { sum, phase } = climb;
  if (!climb.choose(kind, index)) { play({ k: 'noFocus' }); return; }
  online.choice(kind === 'leave' ? ['leave'] : [kind, index], sum);
  play({ k: (phase === 'shop' || phase === 'bet') && kind === 'pick' ? 'coin' : 'click' });
  if (phase !== 'shop' || kind === 'leave') lastNews = '';
  menu();
}
$('leaveShop').onclick = () => choose('leave');

function startFight() {
  const { fight, gate, floor } = climb;
  place = 'fight';
  look = { yaw: 0, pitch: 0 };
  spare = 0;
  floats = [];
  lock.x = 0;
  lock.y = fight.foes[0].def.beast ? 0.85 : 1.3;
  paused = false;
  scene.setFloor(floor);
  scene.enterFight(fight);
  $('introFloor').textContent = `Floor ${floor}`;
  const [foe] = gate.foes;
  $('introFoes').textContent = `${[foeLine(foe), ...foe.traits.map((t) => TRAITS[t].name)].join(', ')}\n${gate.event ? `${EVENTS[gate.event].name}: ${EVENTS[gate.event].text}` : FOES[foe.id].style}`;
  betStood = null;
  $('intro').hidden = true;
  void $('intro').offsetWidth; // starts the animation again
  $('intro').hidden = false;
  clearTimeout(startFight.timer);
  startFight.timer = setTimeout(() => { $('intro').hidden = true; }, 2800);
  play({ k: 'drum' });
  setTimeout(() => play({ k: 'drum' }), 420);
  show(null);
  clearInput();
  if (!touch) grab();
}

function finish() {
  const { gate, cleared, floor, hero, ticks } = climb;
  $('endTitle').textContent = `You fell on floor ${floor}`;
  $('endText').textContent = cleared ? 'The king turns his thumb down. The tower goes on above you, and still nobody has seen its top.' : 'The king turns his thumb down before you have climbed a single stair.';
  const facts = [
    ['Floors cleared', cleared], ['Beaten by', foeLine(gate.foes[0])], ['Time fighting', clock(ticks)],
    ['Weapon', armed(hero.weapon)], ...(climb.bets.won + climb.bets.lost ? [['Bets', `${climb.bets.won} won, ${climb.bets.lost} lost`]] : []), ['Boons', Object.keys(hero.boons).map((id) => BOONS[id].name).join(', ') || 'None'],
  ];
  $('endFacts').replaceChildren(...facts.flatMap(([k, v]) => [make('dt', k), make('dd', String(v))]));
  $('endNote').textContent = !ranked ? 'This climb was not ranked.' : result === null ? 'The server is checking your climb…' : cleared ? 'Checked by the server and saved.' : '';
  online.flush();
  fillTopWaiting();
  place = 'menu';
  scene.clearFoes();
  show('end');
  if (!ranked || result !== null) online.askTop();
}

// ---------- pause and settings ----------

function pause() {
  if (place !== 'fight' || paused || !climb || climb.phase !== 'fight') return;
  paused = true;
  clearInput();
  const { hero, stats } = climb;
  const lines = [
    [armed(hero.weapon), WEAPONS[hero.weapon.id].text], [SKILLS[hero.skill].name, SKILLS[hero.skill].text],
    ...Object.entries(hero.boons).map(([id, n]) => [BOONS[id].name, BOONS[id].text(n)]), ...(hero.mercy ? [["The king's mercy", 'You will rise once']] : []),
    ['Parry window', `${Math.round(stats.parry * 1000)} ms`],
  ];
  $('build').replaceChildren(...lines.map(([k, v]) => { const li = make('li'); li.append(make('b', `${k}: `), v); return li; }));
  show('pause');
}
function resume() {
  paused = false;
  wake();
  show(null);
  if (!touch) grab();
}
$('resume').onclick = resume;
$('giveUp').onclick = () => { online.stop(); paused = false; wake(); toTitle(); };

const applyLevels = () => setLevels({ all: settings.volume, effects: settings.effects, music: settings.music });
applyLevels();
const pageOfSettings = settingsPage((key) => {
  if (key === 'keys') showKeys();
  if (['volume', 'effects', 'music'].includes(key)) applyLevels();
  if (key === 'effects' || key === 'volume') play({ k: 'block' }); // to hear how loud it is
  if (key === 'quality') scene.setQuality(settings.quality);
});
$('keySettings').hidden = touch;
let from = 'title';
document.querySelectorAll('.toSettings').forEach((b) => {
  b.onclick = () => { wake(); from = SCREENS.find((s) => !$(s).hidden); pageOfSettings.open(); show('settings'); $('settingsBack').focus(); };
});
function closeSettings() {
  pageOfSettings.close();
  show(from);
  shownAt = performance.now();
}
$('settingsBack').onclick = closeSettings;

function flip(key) { // changes a setting during a fight
  settings[key] = settings[key] ? 0 : 1;
  store(`gladiator:${key}`, settings[key]);
}

for (const b of document.querySelectorAll('.full')) {
  b.hidden = !document.fullscreenEnabled;
  b.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
}
addEventListener('fullscreenchange', () => document.querySelectorAll('.full').forEach((b) => { b.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; }));

// ---------- input ----------

const down = new Map(); // every input that is held, and its action
const tapped = new Set(); // pressed since the last tick, so a very quick click still counts
let stick = null;
let finger = null;
let loose = false; // no mouse capture
let clicked = false; // this press was already seen as a pointer event
const fighting = () => place === 'fight' && !paused;

const holding = (action) => [...down.values()].includes(action);
function press(code, action) {
  if (action === 'lock') toggleLock();
  else if (action === 'view') flip('third');
  else {
    if (!holding(action)) tapped.add(action);
    down.set(code, action);
  }
}
function clearInput() {
  down.clear();
  tapped.clear();
  stick = finger = null;
}

async function grab() {
  window.focus();
  // Some browsers refuse. Then the mouse still turns you while it moves over the arena, and the next click tries again.
  try { await view.requestPointerLock(); loose = false; } catch { loose = true; }
}

const aiming = () => fighting() && (loose || !!document.pointerLockElement);
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && fighting() && climb?.fight.over === null) pause(); });

addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !$('settings').hidden) { closeSettings(); return; }
  if (e.code === 'Escape' && fighting()) { pause(); return; }
  if (!$('choice').hidden) {
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && !e.repeat) $('cards').children[n[1] - 1]?.click();
    return;
  }
  const action = fighting() && actionOf(e.code);
  if (!action) return;
  e.preventDefault();
  if (!e.repeat) press(e.code, action);
});
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => { clearInput(); if (!touch) pause(); sleep(); });
addEventListener('focus', awake);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sleep(); } else awake(); });

addEventListener('contextmenu', (e) => e.preventDefault());
const mouse = (e) => { const code = `Mouse${e.button}`; const action = actionOf(code); if (action && !down.has(code)) press(code, action); };
view.addEventListener('pointerdown', (e) => {
  if (!fighting()) return;
  wake();
  if (e.pointerType === 'mouse') {
    clicked = true;
    if (!document.pointerLockElement) grab();
    mouse(e);
  } else if (e.clientX < innerWidth * 0.42 && !stick) {
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  } else finger ??= { id: e.pointerId, x: e.clientX, y: e.clientY };
});
// With one mouse button down, a second one only shows up as a mouse event.
addEventListener('mousedown', (e) => {
  if (!aiming()) return;
  if (e.button) e.preventDefault(); // no scrolling with the middle button
  if (!clicked) mouse(e);
  clicked = false;
});
addEventListener('mouseup', (e) => { if (e.button > 2 && place === 'fight') e.preventDefault(); clicked = false; down.delete(`Mouse${e.button}`); });
addEventListener('mousemove', (e) => { if (aiming()) turn(e.movementX * 0.0021 * settings.sense, e.movementY * 0.0021 * settings.sense); });
addEventListener('pointermove', (e) => {
  if (stick?.id === e.pointerId) { stick.dx = (e.clientX - stick.x) / 48; stick.dy = (e.clientY - stick.y) / 48; }
  if (finger?.id === e.pointerId) { turn((e.clientX - finger.x) * 0.0062 * settings.sense, (e.clientY - finger.y) * 0.005 * settings.sense); finger.x = e.clientX; finger.y = e.clientY; }
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { if (stick?.id === e.pointerId) stick = null; if (finger?.id === e.pointerId) finger = null; });
function turn(dx, dy) {
  if (Math.abs(dx) > 1.2 || Math.abs(dy) > 1.2) return; // some browsers report wild jumps
  if (settings.invert) dy = -dy;
  const e = settings.lock && target();
  if (e) { // the same turn, as metres on his body
    const far = Math.max(1.5, awayFrom(e));
    lock.x = Math.max(-0.85, Math.min(0.85, lock.x + dx * far));
    lock.y = Math.max(0.2, Math.min(2.1 * e.size, lock.y - dy * far));
  }
  look.yaw -= dx;
  look.pitch = Math.max(-1.25, Math.min(1.1, look.pitch - dy));
}
for (const b of document.querySelectorAll('#touch [data-key]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); wake(); press(`touch ${b.dataset.key}`, b.dataset.key); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(type, () => down.delete(`touch ${b.dataset.key}`));
}
$('touchPause').onclick = pause;

function readInput() {
  let right = 0;
  let forward = 0;
  for (const action of new Set(down.values())) if (ACTIONS[action].walk) { right += ACTIONS[action].walk[0]; forward += ACTIONS[action].walk[1]; }
  if (stick) { right = stick.dx; forward = -stick.dy; }
  let buttons = 0;
  for (const [name, bit] of Object.entries(BUTTON)) if (holding(name) || tapped.has(name)) buttons |= bit;
  tapped.clear();
  return makeFrame({ ...look, right, forward, buttons });
}

// Locked on, the view follows your opponent. The aim stays on the part of his body where you put it,
// however he moves, and the mouse moves it over his body.
const lock = { x: 0, y: 1.3 };
const target = () => climb?.fight?.foes.find((e) => e.alive);
const awayFrom = (e) => Math.hypot(e.x - climb.fight.me.x, e.z - climb.fight.me.z);

function toggleLock() {
  flip('lock');
  call(settings.lock ? 'Locked on' : 'Free look', '#fff2d8', 0.8);
}

function follow(dt) {
  const e = target();
  if (!e) return;
  const { me } = climb.fight;
  const far = Math.max(0.6, awayFrom(e));
  const turnBy = Math.atan2(-(e.x - me.x), -(e.z - me.z)) - Math.atan2(lock.x, far) - look.yaw;
  const k = 1 - Math.exp(-dt * (me.act === 'dodge' ? 9 : 18));
  look.yaw += Math.atan2(Math.sin(turnBy), Math.cos(turnBy)) * k;
  const top = Math.max(...partsOf(e).map((p) => p.y)); // lower while he kneels
  look.pitch += (Math.atan2(Math.min(lock.y, top + 0.15) - HERO.eye, Math.hypot(far, lock.x)) - look.pitch) * k;
}

// ---------- what you read during a fight ----------

// The text, what proves that you know it, and when it fits.
const TIPS = [
  ['A shrinking ring means a blow is coming. Guard just as it closes to parry.', (e) => e.k === 'parry'],
  ['Aim at the golden diamond. It marks the weak spot.', (e) => e.k === 'hit' && e.weak],
  ['Parries, weak spots and heavy blows fill the yellow stagger bar. Fill it to bring him to his knees.', (e) => e.k === 'broken'],
  ['He is open! Hold attack for a heavy blow to execute him.', (e) => e.execute, (f) => f.foes.some((e) => e.act === 'broken')],
  [() => `Your skill is ready. ${touch ? 'Tap Skill' : `Press ${keyOf('skill')}`} to use it.`, (e) => e.k === 'skill', (f) => f.hero.focus >= SKILLS[f.hero.skill].cost],
  ['A golden square breaks a block, but you can parry it.', (e) => e.k === 'evade' || e.k === 'parry', (f) => f.foes.some((e) => e.act === 'wind' && e.move.kind === 'gold')],
  ['A red cross can only be dodged.', (e) => e.k === 'evade', (f) => f.foes.some((e) => e.act === 'wind' && e.move.kind === 'red')],
];
let learned = setting('tips', 0); // one bit for each tip
let tip = -1;
let tipAt = -9;


function call(text, color = '#fff2d8', seconds = 1) {
  const el = $('call');
  el.textContent = text;
  el.style.color = color;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([{ opacity: 0, scale: calm ? 1 : 1.25 }, { opacity: 1, scale: 1, offset: 0.12 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: seconds * 1000 });

}

function onEvent(e, fight) {
  scene.event(e, fight);
  play(e);
  const foe = fight.foes[e.id];
  if (e.k === 'hit') {
    if (settings.numbers) floats.push({ x: e.x, y: e.y + 0.25, z: e.z, text: String(e.n), size: e.execute ? 44 : e.weak ? 32 : e.status ? 17 : e.heavy ? 28 : 22, color: { bleed: '#ff7466', poison: '#a7e36c', burn: '#ffab52' }[e.status] ?? (e.weak ? '#ffd27a' : '#ffffff'), at: performance.now(), side: Math.random() - 0.5 });
    if (e.execute) { freeze = 0.13; call('Executed', '#ff9c86'); } else if (!e.status) freeze = Math.max(freeze, e.heavy ? 0.06 : e.weak ? 0.04 : 0.02);
  }
  if (e.k === 'parry') { freeze = 0.075; call('Parry', '#ffe2a0', 0.7); }
  if (e.k === 'broken') { freeze = 0.09; call('Broken! Strike hard', '#ffe2a0', 1.3); }
  if (e.k === 'evade') call('Dodged', '#cfe2ff', 0.6);
  if (e.k === 'stop') call('Interrupted', '#cfe2ff', 0.6);
  if (e.k === 'rage') call(`${foe.name} is enraged`, '#ff9c86', 1.6);
  if (e.k === 'mercy') call('The king shows mercy. Rise!', '#ffe2a0', 2.4);
  if (e.k === 'won') call('Victory', '#ffe2a0', 2.4);
  if (e.k === 'dead') call('You fall', '#ff9c86', 2.2);
  if (e.k === 'coins') play({ k: 'coin' });
  if (e.k === 'noSkill') call('No skills today', '#ff9c86', 0.8);
  if (e.k === 'noFocus') call('Not enough focus', '#9cc8f2', 0.7);
  if (e.k === 'hurt') {
    if (e.broke) call('Guard broken', '#ff9c86', 0.8);
    $('wound').animate([{ opacity: Math.min(0.95, 0.35 + e.n / 45) }, { opacity: 0 }], { duration: 480 });
  }
  TIPS.forEach((t, i) => { if (!(learned & (1 << i)) && t[1](e)) { learned |= 1 << i; store('gladiator:tips', learned); } });
}

let betStood = null;
/** The bet on the screen, and a word the moment it is decided. */
function showBet(fight) {
  const { bet } = climb;
  $('bet').hidden = !bet;
  if (!bet) return;
  const now = judge(bet, fight);
  const count = { parries: `${Math.min(bet.n, fight.deeds.parries)} of ${bet.n}`, swift: `${Math.max(0, bet.n - (fight.over ? fight.deeds.time : fight.time)).toFixed(0)} s left` }[bet.id];
  text('bet', `Bet: ${BETS[bet.id].text(bet.n)}. ${now ? 'Won' : now === false ? 'Lost' : count ?? ''}`);
  $('bet').className = now ? 'won' : now === false ? 'lost' : '';
  if (now === betStood) return;
  betStood = now;
  if (now === null || fight.over === 'dead') return;
  call(now ? 'You win your bet' : 'The gambler smiles', now ? '#ffe2a0' : '#ff9c86', 1.6);
  play({ k: now ? 'betWon' : 'betLost' });
}

const width = (id, k) => { $(id).style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`; };
const text = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };

function hud() {
  const { fight, hero, floor } = climb;
  const { me, stats, foes } = fight;
  const skill = SKILLS[hero.skill];
  width('hp', hero.hp / stats.maxHp);
  text('hpText', `${Math.ceil(hero.hp)} / ${stats.maxHp}`);
  width('stamina', me.stamina / HERO.stamina);
  width('focus', hero.focus / HERO.focus);
  const ready = hero.focus >= skill.cost;
  text('skillText', ready ? `${skill.name} ready${touch || !keyOf('skill') ? '' : ` (${keyOf('skill')})`}` : skill.name);
  $('skillBox').className = ready ? 'ready' : '';
  width('favour', fight.favour / 100);
  text('floor', `Floor ${floor}`);
  text('gold', `${hero.gold} gold${ranked ? '' : ', not ranked'}`);
  text('status', [me.poison > 0 && 'Poisoned', me.burn > 0 && 'Burning', me.rooted > 0 && 'Caught in a net', me.riposte > 0 && 'Riposte ready'].filter(Boolean).join(', '));
  // The first tip that fits now and is not yet known. It stays for a moment, so that you can read it.
  if (tip < 0 || learned & (1 << tip) || fight.time > tipAt + 2.5 || fight.time < tipAt) {
    tip = TIPS.findIndex((t, i) => !(learned & (1 << i)) && t[2]?.(fight));
    if (tip < 0) tip = TIPS.findIndex((t, i) => !(learned & (1 << i)) && !t[2]);
    tipAt = fight.time;
  }
  text('tip', tip >= 0 && !fight.over && fight.time > 1.5 ? (TIPS[tip][0].call ? TIPS[tip][0]() : TIPS[tip][0]) : '');

  const f = foes.find((e) => e.alive);
  showBet(fight);
  $('foe').hidden = !f;
  if (f) {
    $('foe').className = f.act === 'broken' ? 'broken' : '';
    text('foeName', `${f.name}${f.def.boss ? '' : `, ${f.def.name}`}`);
    text('foeTraits', [...f.traits.map((t) => TRAITS[t].name), ...[f.bleed >= 1 && `Bleed ${Math.floor(f.bleed)}`, f.poison > 0 && 'Poison', f.burn > 0 && 'Burn', f.cripple > 0 && 'Crippled', f.blind > 0 && 'Blind'].filter(Boolean)].join(', '));
    width('foeHp', f.hp / f.maxHp);
    width('foeStagger', f.act === 'broken' ? 1 - f.t / f.len : f.stagger / f.poise);
    text('foeWeak', f.act === 'broken' ? 'Open to an execution' : `Weak spot: ${f.weak.label}`);
  }
  const charging = me.act === 'charge' ? Math.min(1, me.t / me.len) : 0;
  // In third person the camera stands beside you, so the dot goes where the weapon will land.
  const near = 2.3 * Math.cos(look.pitch);
  const at = settings.third && scene.screenOf(me.x - Math.sin(look.yaw) * near, HERO.eye + Math.sin(look.pitch) * 2.3, me.z - Math.cos(look.yaw) * near);
  $('aim').style.translate = at ? `${at[0] - innerWidth / 2}px ${at[1] - innerHeight / 2}px` : '';
  const ring = $('aim').firstElementChild;
  $('aim').className = fight.aimedAt() === 'weak' ? 'weak' : '';
  ring.style.opacity = charging ? 0.4 + charging * 0.6 : 0;
  ring.style.transform = `scale(${1.7 - charging * 0.9})`;
}

function overlay(now) {
  const ratio = Math.min(2, devicePixelRatio);
  const c = over.canvas;
  if (c.width !== Math.round(innerWidth * ratio) || c.height !== Math.round(innerHeight * ratio)) { c.width = Math.round(innerWidth * ratio); c.height = Math.round(innerHeight * ratio); }
  over.setTransform(ratio, 0, 0, ratio, 0, 0);
  over.clearRect(0, 0, innerWidth, innerHeight);
  if (place !== 'fight') return;
  const { me, foes } = climb.fight;
  over.textAlign = 'center';
  for (const e of foes) {
    if (!e.alive) continue;
    // A blow from outside your view shows at the edge of the screen.
    const turned = Math.atan2(Math.sin(Math.atan2(-(e.x - me.x), -(e.z - me.z)) - look.yaw), Math.cos(Math.atan2(-(e.x - me.x), -(e.z - me.z)) - look.yaw));
    if (e.act === 'wind' && Math.abs(turned) > 0.75) {
      const r = Math.min(innerWidth, innerHeight) * 0.3;
      over.save();
      over.translate(innerWidth / 2, innerHeight / 2);
      over.rotate(-turned);
      over.fillStyle = KIND_COLOR[e.move.kind];
      over.beginPath(); over.moveTo(0, -r - 26); over.lineTo(15, -r); over.lineTo(-15, -r); over.fill();
      over.restore();
    }
  }
  floats = floats.filter((f) => {
    const age = (now - f.at) / 850;
    if (age >= 1) return false;
    const at = scene.screenOf(f.x, f.y + (calm ? 0 : age * 0.5), f.z);
    if (!at) return true;
    over.globalAlpha = Math.min(1, (1 - age) * 2);
    over.font = `700 ${f.size}px "Palatino Linotype", Georgia, serif`;
    over.lineWidth = 4;
    over.strokeStyle = '#1a0f08';
    over.strokeText(f.text, at[0] + f.side * 50, at[1]);
    over.fillStyle = f.color;
    over.fillText(f.text, at[0] + f.side * 50, at[1]);
    return true;
  });
  over.globalAlpha = 1;
}

// ---------- the clock ----------

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, now - previous) / 1000);
  previous = now;
  if (place === 'fight' && !paused && climb.phase === 'fight') {
    if (settings.lock) follow(dt);
    if (freeze > 0) freeze -= dt;
    else spare += dt;
    while (spare >= DT && climb.phase === 'fight') {
      spare -= DT;
      const { fight } = climb;
      const input = readInput();
      climb.step(input);
      online.frame(input);
      for (const e of fight.events.splice(0)) onEvent(e, fight);
      if (freeze > 0) { spare = 0; break; }
    }
    if (climb.phase === 'fight') hud();
    else menu();
  }
  online.pump();
  const fight = place === 'fight' ? climb.fight : null;
  scene.draw({ fight, alpha: paused ? 1 : Math.min(1, spare / DT), look, third: settings.third === 1, steady: settings.steady === 1, place, favour: 0.35 }, paused ? 0.0001 : dt);
  overlay(now);
  music(place === 'fight' || place === 'menu' ? (climb?.phase === 'dead' && place === 'menu' ? 'fall' : climb?.gate?.boss ? 'boss' : 'fight') : 'stairs', place !== 'fight' || paused);
  mood(paused ? 0 : fight ? (fight.over ? 0.9 : fight.favour / 100) : 0.3);
  if (stick) { $('stick').hidden = false; $('stick').style.left = `${stick.x}px`; $('stick').style.top = `${stick.y}px`; $('stick').firstElementChild.style.transform = `translate(${Math.max(-1, Math.min(1, stick.dx)) * 40}px, ${Math.max(-1, Math.min(1, stick.dy)) * 40}px)`; } else $('stick').hidden = true;
  requestAnimationFrame(frame);
}
if (scene) {
  toTitle();
  requestAnimationFrame(frame);
}
// For tests and for whoever makes the models: look inside from the browser console.
window.gladiator = { get climb() { return climb; }, scene, look: (yaw, pitch) => { look = { yaw, pitch }; }, settings };
