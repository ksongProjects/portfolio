// A job of the army, from round to round: you get buckets, take on units, place them, watch the fight and find something. Whoever loses too often goes home.
// Everything follows from the seed and from what the player did, which `log` keeps. So the server can play a whole job again, see `replay`.
import { BENCH, BOONS, FIELD, LEAST, UNITS, VOID, boonsOf, bossIn, heartsFor, jobOf, placesIn } from './arcade-army.js';
import { TPS, createFight, dice, order, modsOf, seedOf, standing, stepFight } from './arcade-army-fight.js';

export const CARDS = 5; // units to choose from
export const MOST_MOVES = 1500;
const START = 4; // buckets
const [NEW_CARDS, EACH_ROUND, FOR_WIN] = [1, 5, 1];
const COPIES = [1, 3, 9]; // units in one with so many stars
/** How likely units for 1, 2 and 3 buckets are, from each round on. */
const ODDS = [[1, [100, 0, 0]], [2, [75, 25, 0]], [3, [58, 34, 8]], [4, [45, 38, 17]], [6, [34, 40, 26]], [9, [25, 40, 35]]];
/** How much stronger the void is in each round, and how much faster that grows: you find more and more, too. */
const STEEPER = { 5: [0.1, 0], 10: [0.13, 0.03], 15: [0.11, 0.032] };
const powerIn = (job, round) => { const [a, b] = STEEPER[job.rounds]; const n = round - 1; return job.power * (1 + a * n + b * n * n); };
/** A boss, compared with everyone else in its round. */
const BOSS = 0.8;

const near = (list, n) => list[Math.floor(n * list.length)];
const onField = (run) => run.units.filter((u) => u.x >= 0);
const onBench = (run) => run.units.filter((u) => u.x < 0);
export const sellPrice = (u) => UNITS[u.kind].cost * COPIES[u.star - 1];
export const cardsPrice = (run) => (run.freed < (run.boons.includes('bargain') ? 1 : 0) ? 0 : NEW_CARDS);

/** `army`: { kind: level } of everyone who comes along. */
/** `rules` says which numbers count, see RULES. Without it the first ones do. */
export function createRun({ job, seed, army, rules = 1 }) {
  const run = { rules, job, seed: seed | 0, army, box: { s: seedOf(seed, 7) }, round: 1, tries: 0, hearts: heartsFor(jobOf(job)), buckets: START, freed: 0, units: [], count: 0, cards: [], boons: [], finds: null, picks: 0, phase: 'place', fight: null, points: 0, ticks: 0, won: false, last: null, log: [] };
  deal(run);
  return run;
}

function deal(run) {
  const [, odds] = ODDS.filter(([from]) => run.round >= from).at(-1);
  const kinds = Object.keys(run.army);
  run.cards = Array.from({ length: CARDS }, () => {
    let n = dice(run.box) * 100;
    let cost = 1;
    while (cost < 3 && n >= odds[cost - 1]) { n -= odds[cost - 1]; cost += 1; }
    const list = kinds.filter((id) => UNITS[id].cost === cost);
    return near(list.length ? list : kinds, dice(run.box));
  });
}

// ---------- the void ----------

/** Who comes in a round: as many as you may place, or a boss with fewer helpers. The same every time you try. */
export function foesIn(run, round = run.round) {
  const job = jobOf(run.job);
  const box = { s: seedOf(run.seed, 11, round) };
  const boss = bossIn(job, round);
  const power = powerIn(job, round) * (round === 1 ? 0.62 : round === 2 ? 0.85 : 1); // one against one has to go well for everybody
  const n = boss ? Math.max(1, Math.floor(placesIn(round) / 2)) : placesIn(round);
  const tier = round < 2 ? 1 : round < 4 ? 2 : 3;
  const pool = job.foes.filter((id) => VOID[id].tier <= tier);
  const early = round === 1 ? ['mote', 'gnawer', 'spitter'] : pool.length ? pool : job.foes;
  const kinds = [];
  while (kinds.length < n) { // no more than three of the same, and two that do not walk
    const kind = near(early, dice(box));
    const same = kinds.filter((k) => k === kind).length;
    if (same < Math.max(VOID[kind].still ? 1 : 3, Math.ceil(n / early.length))) kinds.push(kind);
  }
  const free = Array.from({ length: FIELD.mine * FIELD.tall }, (_, i) => ({ x: FIELD.wide - 1 - Math.floor(i / FIELD.tall), y: i % FIELD.tall }));
  const taken = new Set();
  /** Whoever fights close up stands in front. */
  const placeFor = (reach) => {
    const front = reach < 2 ? FIELD.wide - FIELD.mine : FIELD.wide - 3;
    const list = free.filter((p) => !taken.has(`${p.x},${p.y}`) && Math.abs(p.x - front) <= 1 && p.y > 0 && p.y < FIELD.tall - 1);
    const at = near(list.length ? list : free.filter((p) => !taken.has(`${p.x},${p.y}`)), dice(box));
    taken.add(`${at.x},${at.y}`);
    return at;
  };
  const foes = [];
  if (boss) { for (const y of [2, 3, 4]) for (const x of [11, 12, 13]) taken.add(`${x},${y}`); foes.push({ kind: boss, x: 12, y: 3, power: power * BOSS, star: 3 }); }
  const chief = !boss && round === job.rounds ? kinds.reduce((best, k, i) => (VOID[k].hp > VOID[kinds[best]].hp ? i : best), 0) : -1; // the last round of a patrol has a leader
  kinds.forEach((kind, i) => foes.push({ kind, ...placeFor(VOID[kind].reach), power: power * (i === chief ? 1.7 : 1) * (boss ? 0.85 : 1), star: i === chief ? 3 : 1 }));
  return foes;
}

/** The weather of a round. The first one is calm, and none comes twice in a row. */
export function twistIn(run, round = run.round) {
  const { twists } = jobOf(run.job);
  if (round === 1) return 'calm';
  const from = Math.floor(dice({ s: seedOf(run.seed, 13) }) * twists.length);
  return twists[(from + round - 2) % twists.length];
}

// ---------- what the player does ----------

const at = (run, x, y) => run.units.find((u) => u.x === x && u.y === y);
const isPlace = (x, y) => Number.isInteger(x) && Number.isInteger(y) && (x === -1 ? y >= 0 && y < BENCH : x >= 0 && x < FIELD.mine && y >= 0 && y < FIELD.tall);
const freeSeat = (run) => { for (let y = 0; y < BENCH; y += 1) if (!at(run, -1, y)) return y; return -1; };
const ROWS = [3, 2, 4, 1, 5, 0, 6];
/** Where somebody stands if you do not say so: tankers in front, supporters at the back. */
export function goodPlace(run, kind) {
  const column = { tank: 5, damage: UNITS[kind].reach < 2 ? 4 : 2, support: 1 }[UNITS[kind].role];
  for (const x of [column, ...[1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map((d) => column + d)]) if (x >= 0 && x < FIELD.mine) for (const y of ROWS) if (!at(run, x, y)) return { x, y };
  return null;
}
/** Puts whoever sits on the bench on the field as long as there are places: the ones with the most stars first. */
function fill(run) {
  for (const u of onBench(run).sort((a, b) => b.star - a.star || UNITS[b.kind].cost - UNITS[a.kind].cost || a.id - b.id)) {
    if (onField(run).length >= placesIn(run.round)) return;
    const to = goodPlace(run, u.kind);
    if (to) Object.assign(u, to);
  }
}
/** Three of a kind become one. The one on the field stays where it is. */
function merge(run, kind) {
  for (const star of [1, 2]) {
    const same = run.units.filter((u) => u.kind === kind && u.star === star).sort((a, b) => (b.x >= 0) - (a.x >= 0) || a.id - b.id);
    if (same.length < 3) continue;
    same[0].star += 1;
    run.units = run.units.filter((u) => u !== same[1] && u !== same[2]);
    run.last = { ...run.last, merged: same[0].id };
  }
}
function join(run, kind) {
  const twins = run.units.filter((u) => u.kind === kind && u.star === 1).length;
  const seat = freeSeat(run);
  if (seat < 0 && twins < 2) return false;
  run.units.push({ id: run.count, kind, star: 1, x: -1, y: seat < 0 ? BENCH : seat });
  run.count += 1;
  merge(run, kind);
  fill(run);
  return true;
}

const MOVES = {
  /** Takes card `n`. */
  buy(run, n) {
    const kind = run.cards[n];
    if (run.phase !== 'place' || !kind || run.buckets < UNITS[kind].cost || !join(run, kind)) return false;
    run.buckets -= UNITS[kind].cost;
    run.cards[n] = null;
    return true;
  },
  sell(run, id) {
    const u = run.units.find((o) => o.id === id);
    if (run.phase !== 'place' || !u) return false;
    run.units = run.units.filter((o) => o !== u);
    run.buckets += sellPrice(u);
    return true;
  },
  /** Moves somebody. Whoever is there takes the place they came from. */
  move(run, id, x, y) {
    const u = run.units.find((o) => o.id === id);
    if (run.phase !== 'place' || !u || !isPlace(x, y)) return false;
    const other = at(run, x, y);
    if (other === u) return false;
    if (x >= 0 && u.x < 0 && !other && onField(run).length >= placesIn(run.round)) return false;
    if (other) Object.assign(other, { x: u.x, y: u.y });
    Object.assign(u, { x, y });
    return true;
  },
  cards(run) {
    if (run.phase !== 'place' || run.buckets < cardsPrice(run)) return false;
    run.buckets -= cardsPrice(run);
    run.freed += 1;
    deal(run);
    return true;
  },
  fight(run) {
    const mine = onField(run);
    if (run.phase !== 'place' || !mine.length) return false;
    run.phase = 'fight';
    run.fight = createFight({
      mine: mine.map(({ kind, star, x, y }) => ({ kind, star, level: run.army[kind] ?? 1, x, y })), foes: foesIn(run), mods: modsOf(mine.map((u) => u.kind), run.boons, boonsOf(run.rules)),
      spots: jobOf(run.job).spots, twist: twistIn(run), seed: seedOf(run.seed, 17, run.round, run.tries), rules: run.rules,
    });
    return true;
  },
  /** Takes one of the three finds. */
  take(run, n) {
    const id = run.finds?.[n];
    if (run.phase !== 'find' || !id) return false;
    run.boons.push(id);
    run.finds = null;
    run.picks -= 1;
    if (run.picks > 0) look(run, false); else nextRound(run);
    const { gives } = BOONS[id];
    if (gives === 'heart') run.hearts += 1;
    if (gives === 'buckets') run.buckets += 6;
    if (gives === 'unit') { const three = Object.keys(run.army).filter((k) => UNITS[k].cost === 3); const kind = near(three.length ? three : Object.keys(run.army), dice(run.box)); if (!join(run, kind)) run.buckets += UNITS[kind].cost; }
    return true;
  },
  /** Sends everybody to a place, in a fight against a boss. The log says when. */
  go(run, x, y) { return run.phase === 'fight' && order(run.fight, x, y); },
  /** Goes home. What was won so far counts. */
  leave(run) { if (run.phase === 'over') return false; run.phase = 'over'; run.fight = null; return true; },
};
/** Does what the player wants: act(run, 'buy', 2). Says if that is possible. */
export function act(run, what, ...rest) {
  const when = run.fight?.tick;
  if (!Object.hasOwn(MOVES, String(what)) || !rest.every(Number.isInteger) || !MOVES[what](run, ...rest)) return false;
  run.log.push(what === 'go' ? [what, when, ...rest] : [what, ...rest]);
  return true;
}

// ---------- after a fight ----------

const [FOR_ROUND, FOR_BOSS, FOR_UNIT, FAST, FOR_HEART] = [100, 300, 10, 45, 250];
/** What a round is worth: more for a later one, for everyone who still stands, and for being quick. */
export function worthOf(round, boss, left, seconds) { return FOR_ROUND + 20 * (round - 1) + (boss ? FOR_BOSS : 0) + FOR_UNIT * left + 4 * Math.max(0, Math.ceil(FAST - seconds)); }

function nextRound(run) {
  run.round += 1;
  run.tries = 0;
  income(run);
}
function income(run) {
  run.buckets += EACH_ROUND + 2 * run.boons.filter((id) => id === 'piggy').length;
  run.freed = 0;
  run.phase = 'place';
  deal(run);
  fill(run);
}
/** Once the fight is over: `last` says how it went. */
export function settle(run) {
  const w = run.fight;
  if (run.phase !== 'fight' || w.over === null) return false;
  const job = jobOf(run.job);
  const boss = bossIn(job, run.round);
  const [won, left] = [w.over === 0, standing(w)];
  const worth = won ? worthOf(run.round, boss, left, w.tick / TPS) : 0;
  run.ticks += w.tick;
  run.points += worth;
  run.last = { round: run.round, won, worth, left, ticks: w.tick, boss };
  run.fight = null;
  if (!won) {
    run.hearts -= 1;
    run.tries += 1;
    if (run.hearts <= 0) run.phase = 'over'; else income(run); // once more, with a little more in the buckets
    return true;
  }
  if (run.round === job.rounds) { run.points += FOR_HEART * run.hearts; Object.assign(run, { won: true, phase: 'over' }); return true; }
  run.buckets += FOR_WIN + (boss ? 3 : 0);
  run.phase = 'find';
  run.picks = boss ? 2 : 1; // a boss leaves something grand behind, and what there always is
  look(run, !!boss);
  return true;
}
/** Three things to choose from. */
function look(run, grand) {
  const free = Object.keys(boonsOf(run.rules)).filter((id) => !!BOONS[id].grand === grand && run.boons.filter((b) => b === id).length < BOONS[id].most);
  run.finds = [];
  while (run.finds.length < 3 && free.length) run.finds.push(...free.splice(Math.floor(dice(run.box) * free.length), 1));
}

/** How many rounds were won. */
export const roundsWon = (run) => (run.won ? run.round : run.round - 1 + (run.phase === 'find' ? 1 : 0));
/** Gold and experience for a job. The first win of a job is worth more. */
export function payFor(run, first) {
  const { rounds, power } = jobOf(run.job);
  const n = roundsWon(run);
  return { gold: Math.round(n * 12 * power) + (run.won ? rounds * 10 + (first ? rounds * 30 : 0) : 0), xp: n * 8 + (run.won ? rounds * 6 : 0) };
}

/** Does everything in the log again, some steps at a time. A fight that was not over goes on to its end. Comes with the run, wherever it is then, or null if somebody made something up. */
export function* again({ job, seed, army, rules = 1 }, log) {
  if (!Array.isArray(log) || log.length > MOST_MOVES || !jobOf(job) || Object.keys(army).length < LEAST) return null;
  const run = createRun({ job, seed, army, rules });
  for (let n = 0; n < log.length; n += 1) {
    const move = log[n];
    if (!Array.isArray(move) || move.length > 4 || move[0] === 'go' || !act(run, ...move)) return null; // orders come below, in the fight they belong to
    while (run.phase === 'fight') {
      for (let i = 0; i < 40 && run.fight.over === null; i += 1) {
        while (Array.isArray(log[n + 1]) && log[n + 1][0] === 'go' && log[n + 1][1] === run.fight.tick) { n += 1; if (!act(run, 'go', ...log[n].slice(2))) return null; }
        stepFight(run.fight);
        run.fight.news.length = 0;
      }
      yield;
      if (run.fight.over !== null) settle(run);
    }
  }
  return run;
}
/** Plays a whole job again, so nobody can make up what it was worth: null if it is not over, or cannot have gone like this. */
export function* replay(how, log) { const run = yield* again(how, log); return run?.phase === 'over' ? run : null; }
