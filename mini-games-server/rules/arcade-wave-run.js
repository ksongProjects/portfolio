// How a run in wave mode goes, see arcade-waves.js for who comes and what there is to win.
import { DT, at, cellOf, createWorld, isFree, newPlayer, seatsOf, step } from './arcade.js';
import { HEARTS, STARTER, isGun } from './arcade-gear.js';
import { KINDS, VARIANTS, kindOf } from './arcade-waves.js';
import { createArcadeBot, distances } from './arcade-bot.js';

const KIND_IDS = Object.keys(KINDS);
const ticks = (seconds) => Math.round(seconds / DT);
const FIRST_FOE = 3; // the seats before are for people
const READY = ticks(2.2);
const PICK = ticks(25); // then the first card is taken
const ENTRY = ticks(0.9); // whoever comes in blinks this long, and does nothing yet

const BOSS_GUNS = ['pistol', 'blaster', 'bazooka', 'bowler', 'rapid', 'mortar'];

/** Every reward: from which wave on, how often you can have it, and how likely it is. The strongest come last. */
const REWARDS = {
  life: { from: 1, most: 4, odds: 3 }, bath: { from: 2, most: 99, odds: 2 },
  quick: { from: 1, most: 2, odds: 4 }, long: { from: 1, most: 2, odds: 3 }, boots: { from: 1, most: 2, odds: 4 }, twin: { from: 1, most: 3, odds: 4 },
  ice: { from: 2, most: 1, odds: 3 }, bounce: { from: 2, most: 1, odds: 3 }, wide: { from: 3, most: 2, odds: 3 }, heart: { from: 3, most: 1, odds: 2 },
  wake: { from: 3, most: 1, odds: 3 }, power: { from: 5, most: 2, odds: 2 }, homing: { from: 7, most: 1, odds: 3 },
  blaster: { from: 2, most: 1, odds: 2 }, bazooka: { from: 4, most: 1, odds: 2 }, rapid: { from: 4, most: 1, odds: 2 }, bowler: { from: 5, most: 1, odds: 2 }, mortar: { from: 6, most: 1, odds: 1 },
};
const SURE = 10; // from this wave on a boss leaves the sensor, if you do not have it yet

/** Three different rewards. At most one of them is a weapon. */
export function dealCards(w) {
  const p = w.players[0];
  const { n, variant } = w.wave;
  const have = (id) => (id === 'life' ? p.most - HEARTS : isGun(id) ? Number(p.gun === id) : p.ammo.filter((a) => a === id).length);
  const cards = n >= SURE && isBossWave(variant, n) && !have('homing') ? ['homing'] : [];
  while (cards.length < 3) {
    const fits = Object.entries(REWARDS).filter(([id, r]) => n >= r.from && have(id) < r.most && !cards.includes(id) && !(id === 'bath' && p.hearts >= p.most) && !(isGun(id) && cards.some(isGun)));
    let dice = w.random() * fits.reduce((sum, [, r]) => sum + r.odds, 0);
    const found = fits.find(([, r]) => (dice -= r.odds) < 0) ?? fits.at(-1);
    if (!found) break;
    cards.push(found[0]);
  }
  return cards;
}
const isBossWave = (variant, n) => !!VARIANTS[variant].bosses && n % VARIANTS[variant].bosses === 0;

/** Who comes in this wave, in the order they come in: the ids of their kinds. */
export function waveList(variant, n, random) {
  const { crowd, bosses } = VARIANTS[variant];
  let budget = Math.round((3 + 1.5 * n) * crowd * (bosses > 1 && isBossWave(variant, n) ? 0.5 : 1)); // fewer beside a boss
  const list = [];
  const kinds = KIND_IDS.filter((id) => id !== 'boss' && n >= KINDS[id].from);
  while (budget > 0) {
    const fits = kinds.filter((id) => KINDS[id].cost <= budget);
    const id = fits[Math.floor(random() * fits.length)];
    list.push(id);
    budget -= KINDS[id].cost;
  }
  if (isBossWave(variant, n)) list.unshift('boss');
  return list;
}
/** How many of them are on the map at the same time. */
const crowdOf = (n) => Math.min(9, 3 + Math.floor(n / 2));

export function createWaves(variant, random = Math.random) {
  const w = createWorld({ map: VARIANTS[variant].map, kits: Array.from({ length: seatsOf('solo') }, (_, i) => (i ? null : { gun: STARTER, ammo: [] })), random });
  w.players.length = FIRST_FOE;
  w.wave = { variant, n: 1, phase: 'ready', left: READY, list: [], next: 0, cards: [], picks: variant === 'boss' ? 1 : 0, cleared: 0, kos: 0, points: 0, time: 0, minds: [] };
  return w;
}

/** Lets one of them in, somewhere with room and not right beside the player. */
function enter(w, id) {
  const { n } = w.wave;
  const kind = KINDS[id];
  const me = w.players[0];
  const cells = w.grid.flatMap((c, i) => {
    const [x, y] = [i % w.wide, Math.floor(i / w.wide)];
    const free = '.b'.includes(c) && !w.walls.has(i) && !w.players.some((p) => p?.alive && Math.hypot(p.x - x, p.y - y) < 1.5);
    return free ? [{ x, y, far: Math.hypot(me.x - x, me.y - y) }] : [];
  });
  const good = cells.filter((c) => c.far >= 5);
  const place = good.length ? good[Math.floor(w.random() * good.length)] : cells.sort((a, b) => b.far - a.far)[0];
  if (!place) return false;
  let seat = w.players.findIndex((p, i) => i >= FIRST_FOE && !p.alive && w.tick - p.outAt > ticks(1)); // the last one there has to fade first
  if (seat < 0) seat = w.players.length;
  const late = Math.max(0, n - 6); // from here on they get tougher, without end
  const hearts = id === 'boss' ? kind.hearts + Math.floor(n * (w.wave.variant === 'boss' ? 1.6 : 0.9)) : kind.hearts + Math.floor(late / 5);
  const gun = id === 'boss' ? BOSS_GUNS[(Math.ceil(n / VARIANTS[w.wave.variant].bosses) - 1) % BOSS_GUNS.length] : kind.gun;
  const skill = Math.min(0.95, kind.skill + n * 0.025);
  const p = newPlayer({ gun, ammo: kind.ammo, hearts }, seat, place.x, place.y);
  w.players[seat] = Object.assign(p, { kind: 1 + KIND_IDS.indexOf(id), pace: Math.min(1.05, kind.pace + late * 0.02), safe: ENTRY, load: ENTRY, fuse: 0, bricks: 0 });
  w.wave.minds[seat] = { bot: createArcadeBot(skill, w.random), asleep: ENTRY, rain: ticks(3) };
  return true;
}
const FUSE = ticks(0.65);
const bombAt = (w, owner, x, y, seconds, splash, damage = 1) => {
  w.shots.push({ id: w.nextId, owner, turret: true, rocket: false, roll: false, pierce: false, soft: 1, fx: x, fy: y, x, y, left: ticks(seconds), time: ticks(seconds), splash, round: true, damage, cold: false, hops: 0, hop: false });
  w.nextId += 1;
};

/** Runs at the player the shortest way. Close enough, it stands still, swells, and bursts. */
function popper(w, seat, mind) {
  const p = w.players[seat];
  const me = w.players[0];
  if (p.fuse) {
    p.fuse -= 1;
    if (!p.fuse) { bombAt(w, seat, ...cellOf(p), DT, 1); Object.assign(p, { alive: false, outAt: w.tick, by: -1, hearts: 0, moving: false }); }
    return { dir: 0, also: 0, aim: null, fire: 0 };
  }
  if (Math.hypot(me.x - p.x, me.y - p.y) < 1.5) { p.fuse = FUSE; return null; }
  const [mx, my] = cellOf(me);
  const goal = my * w.wide + mx;
  if (mind.goal !== goal || mind.version !== w.version) Object.assign(mind, { goal, version: w.version, far: distances(w, p, (i) => i === goal) });
  const [x, y] = cellOf(p);
  if (Math.hypot(p.x - x, p.y - y) > 0.12 && mind.dir) return { dir: mind.dir, also: 0, aim: null, fire: 0 };
  const ways = [[1, 0, -1], [2, 1, 0], [3, 0, 1], [4, -1, 0]].map(([d, dx, dy]) => [d, x + dx, y + dy]).filter(([, cx, cy]) => at(w, cx, cy) !== '#');
  ways.sort((a, b) => mind.far[a[2] * w.wide + a[1]] - mind.far[b[2] * w.wide + b[1]]);
  const [dir, cx, cy] = ways[0] ?? [0, x, y];
  mind.dir = dir;
  if (dir && !isFree(w, cx, cy, p)) { // a box or a wall in its way: it bites through
    mind.bite = (mind.bite ?? 0) + 1;
    if (mind.bite > ticks(0.8)) { mind.bite = 0; bombAt(w, seat, cx, cy, 0.1, 0); }
  }
  return { dir, also: 0, aim: null, fire: 0 };
}

/** Now and then the boss lets it rain around the player. Rings on the floor show where, long before. */
function rain(w, seat) {
  const me = w.players[0];
  const [mx, my] = cellOf(me);
  const drops = Math.min(9, 3 + Math.floor(w.wave.n / 3));
  const cells = new Map([[`${mx},${my}`, [mx, my]]]);
  for (let tries = 0; cells.size < drops && tries < 60; tries += 1) {
    const [x, y] = [mx + Math.floor(w.random() * 7) - 3, my + Math.floor(w.random() * 7) - 3];
    if (at(w, x, y) !== '#') cells.set(`${x},${y}`, [x, y]);
  }
  let wait = 1;
  for (const [x, y] of cells.values()) { bombAt(w, seat, x, y, wait, 1); wait += 0.08; }
}

function mindOf(w, seat) {
  const p = w.players[seat];
  const mind = w.wave.minds[seat];
  if (mind.asleep > 0) { mind.asleep -= 1; return null; }
  if (kindOf(p) === 'popper') return popper(w, seat, mind);
  if (kindOf(p) === 'boss' && (mind.rain -= 1) <= 0) { rain(w, seat); mind.rain = ticks(5 + w.random() * 2); }
  return mind.bot(w, seat);
}

/** Takes one of the cards. Returns false when that is not possible now. */
export function pickCard(w, i) {
  const { wave } = w;
  const id = wave.phase === 'pick' && Number.isInteger(i) ? wave.cards[i] : undefined;
  if (!id) return false;
  const p = w.players[0];
  if (id === 'life') { p.most += 1; p.hearts += 1; } else if (id === 'bath') p.hearts = p.most;
  else {
    if (isGun(id)) p.gun = id; else p.ammo.push(id);
    Object.assign(p, { load: 0, fill: 1 }); // loaded in a moment, with every round there is
  }
  if (wave.picks > 0) { wave.picks -= 1; Object.assign(wave, { cards: dealCards(w), left: PICK }); return true; }
  Object.assign(wave, { phase: 'ready', n: wave.n + 1, left: Math.round(READY / VARIANTS[wave.variant].fast), cards: [] });
  return true;
}

/** One tick of the whole mode. `input` is what the player does, as in `step`. */
export function stepWaves(w, input) {
  const { wave } = w;
  const inputs = w.players.map((p, seat) => (seat === 0 ? input : seat >= FIRST_FOE && p?.alive && w.over === null && w.tick >= 0 ? mindOf(w, seat) : null));
  const stood = w.players.map((p) => !!p?.alive);
  const fills = w.players.map((p) => p?.fill);
  step(w, inputs);
  if (w.over !== null || w.tick < 0) return;
  w.players.forEach((p, seat) => {
    if (seat < FIRST_FOE || !p) return;
    const { rest } = KINDS[kindOf(p)];
    if (rest && p.fill > fills[seat]) p.load = p.fill = ticks(rest); // the small ones take their time
    if (!stood[seat] || p.alive || p.by !== 0) return;
    wave.kos += 1;
    wave.points += KINDS[kindOf(p)].points;
  });
  const me = w.players[0];
  const { most, fast } = VARIANTS[wave.variant];
  if (!me.alive) { w.over = w.tick; return; }
  if (wave.phase === 'fight') {
    wave.time += 1;
    if (most && wave.time >= ticks(most)) { w.over = w.tick; return; }
    const there = w.players.filter((p, seat) => seat >= FIRST_FOE && p?.alive).length;
    wave.next -= 1;
    if (wave.list.length && there < crowdOf(wave.n) && wave.next <= 0) {
      if (enter(w, wave.list[0])) wave.list.shift();
      wave.next = Math.round(ticks(there < 2 ? 0.4 : 1.4) / fast);
      return; // there is someone now
    }
    if (wave.list.length || there) return;
    w.shots = w.shots.filter((s) => s.owner < FIRST_FOE); // it is over: nothing falls on you while you choose
    wave.cleared = wave.n;
    wave.points += 20 * wave.n;
    me.hearts = Math.min(me.most, me.hearts + 1);
    Object.assign(wave, { phase: 'pick', left: PICK, cards: dealCards(w) });
    return;
  }
  me.safe = Math.max(me.safe, 2); // between two waves nothing can hurt you
  wave.left -= 1;
  if (wave.left > 0) return;
  if (wave.phase === 'pick') pickCard(w, 0);
  else Object.assign(wave, { phase: 'fight', list: waveList(wave.variant, wave.n, w.random), next: 0 });
}

/** What goes on the list of records. */
export const recordOf = (w) => ({ points: w.wave.points, wave: w.wave.cleared, kos: w.wave.kos, ticks: w.wave.time, gun: w.players[0].gun, ammo: [...w.players[0].ammo] });
/** What a run pays. */
export const wavePay = ({ wave, kos }) => ({ gold: Math.min(300, wave * 8 + kos), xp: Math.min(400, wave * 10 + kos) });
