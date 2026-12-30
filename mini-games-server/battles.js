// What a player has done so far: how many matches of each kind, and the last ones with everybody who was in them. Only they see it, on their page in the app.
// It is a part of the profile, see arcade-profiles.js, and is there for everybody. The play data, see stats.js, is something else: that needs the word of the player, and they never see it.

import { DT } from './rules/arcade.js';

const MOST = 20; // matches in the list
const SHORT = 10; // seconds; whoever leaves before that only looked in
/** What the numbers of the page are added up by. The first word of a title says it, or the mode for a match against others. */
export const KINDS = ['tale', 'weekly', 'waves', 'solo', 'crown', 'teams', 'army'];
/** 'queue/solo' and 'room/solo' are both 'solo', and the levels of the old story count with the tale. */
export function kindOf(title) {
  const [first, second] = title.split('/');
  return first === 'queue' || first === 'room' ? second : first === 'story' ? 'tale' : first;
}

const count = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const word = (v) => (typeof v === 'string' && /^[\w-]{1,20}$/.test(v) ? v : '');
const words = (most) => (v) => { const list = (Array.isArray(v) ? v : []).map(word).filter(Boolean).slice(0, most); return list.length ? list : undefined; };
const yes = (v) => v === true;
const name = (v) => (typeof v === 'string' ? v.slice(0, 20) : '');
/** Takes what `how` knows, and leaves out what is 0, false or empty. */
const pick = (v, how) => Object.fromEntries(Object.entries(how).flatMap(([key, read]) => { const value = read(v?.[key]); return value ? [[key, value]] : []; }));

/** One player in a match. `id` is the start of the fingerprint of a person, so that their name can be taken out again; the app never gets it. */
const WHO = {
  id: word, me: yes, bot: yes, name, seat: count, hat: word, outfit: word, gun: word, ammo: words(8), traits: words(30), level: count,
  place: count, points: count, kos: count, outs: count, lost: count, dealt: count, shots: count, dashes: count, secs: count, quit: yes,
};
const MORE = {
  place: count, of: count, stars: count, points: count, rounds: count, xp: count, won: yes, draw: yes, quit: yes, map: word, why: word, picks: words(20), finds: words(20),
  done: (v) => (Array.isArray(v) && v.length ? v.slice(0, 3).map(yes) : undefined), // which stars
  parts: (v) => (v && typeof v === 'object' ? { goal: count(v.goal), fast: count(v.fast), dry: count(v.dry) } : undefined), // of the points in the challenge
  cores: (v) => (Array.isArray(v) ? [count(v[0]), count(v[1])] : undefined), // the hearts of both towers
  units: (v) => (Array.isArray(v) ? v.slice(0, 12).map((u) => pick(u, { kind: word, star: count, level: count })) : undefined),
  who: (v) => (Array.isArray(v) ? v.slice(0, 6).map((w) => pick(w, WHO)) : undefined),
};

/** One match as it is kept. */
function readMatch(m) {
  if (!m || typeof m.what !== 'string' || !/^[\w-]{1,20}\/[\w-]{1,20}$/.test(m.what) || !KINDS.includes(kindOf(m.what))) return null;
  return { what: m.what, at: count(m.at), secs: count(m.secs), kos: count(m.kos), gold: count(m.gold), ...pick(m, MORE) };
}
/** `games` has [played, won] of each kind. */
export function readBattles(saved) {
  return {
    games: Object.fromEntries(KINDS.flatMap((kind) => { const [played, won] = [0, 1].map((i) => count(saved?.games?.[kind]?.[i])); return played ? [[kind, [played, Math.min(played, won)]]] : []; })),
    kos: count(saved?.kos), secs: count(saved?.secs), gold: count(saved?.gold),
    last: (Array.isArray(saved?.last) ? saved.last : []).map(readMatch).filter(Boolean).slice(0, MOST),
  };
}

const byTime = (list) => list.sort((x, y) => y.at - x.at).slice(0, MOST);
/** `sign` is 1 or -1. */
function sum(battles, m, sign) {
  const kind = kindOf(m.what);
  const [played, won] = battles.games[kind] ?? [0, 0];
  if (played + sign > 0) battles.games[kind] = [played + sign, won + (m.won ? sign : 0)]; else delete battles.games[kind];
  for (const key of ['kos', 'secs', 'gold']) battles[key] += sign * m[key];
}
/** Adds a match, the newest one first. Returns it as it is kept, or null if it does not count. */
export function addBattle(battles, match) {
  const m = readMatch(match);
  if (!m || (m.quit && m.secs < SHORT)) return null;
  sum(battles, m, 1);
  battles.last = byTime([m, ...battles.last]);
  return m;
}
/** Takes back what `addBattle` returned, because the match goes on. Says if it was still in the list. */
export function dropBattle(battles, match) {
  if (!battles.last.includes(match)) return false;
  sum(battles, match, -1);
  battles.last = battles.last.filter((m) => m !== match);
  return true;
}

// ---------- the others in a match ----------

/** How a player is called in the matches of others. */
export const shortId = (id) => id.slice(0, 16);
/** Somebody has another id now, or with `to` empty they are gone, and their name with them. Says if they were in one of the matches. */
export function relabel(battles, from, to = '') {
  const theirs = battles.last.flatMap((m) => (m.who ?? []).filter((w) => w.id === from));
  for (const w of theirs) { if (to) w.id = to; else { delete w.id; delete w.name; } }
  return theirs.length > 0;
}

/** Counts what the rules do not, for everybody who begins a match: shots, dashes, how often they were out, and how long they were in. */
export function createCounts(world) {
  const all = world.players.map((p) => p && { gun: p.gun, ammo: [...p.ammo], traits: [...p.traits ?? []], shots: 0, dashes: 0, outs: 0, ticks: 0, load: 0, wind: 0, alive: true });
  return {
    /** After every tick. */
    watch({ players, tick, over }) {
      all.forEach((c, seat) => {
        const p = players[seat];
        if (!c || !p) return;
        if (p.load > c.load) c.shots += 1;
        if (p.wind > c.wind) c.dashes += 1;
        if (c.alive && !p.alive) c.outs += 1;
        if (p.alive && tick > 0 && over === null) c.ticks += 1;
        Object.assign(c, { load: p.load, wind: p.wind, alive: p.alive });
      });
    },
    of(seat) { const { gun, ammo, traits, shots, dashes, outs, ticks } = all[seat]; return { gun, ammo, traits, shots, dashes, outs, secs: ticks * DT }; },
    seats: all.flatMap((c, seat) => (c ? [seat] : [])),
  };
}

/** What a guest has done comes to what they had done with their account: these are other matches. */
export function joinBattles(a, b) {
  const games = {};
  for (const kind of KINDS) { const [x, y] = [a.games[kind] ?? [0, 0], b.games[kind] ?? [0, 0]]; if (x[0] + y[0]) games[kind] = [x[0] + y[0], x[1] + y[1]]; }
  return { games, kos: a.kos + b.kos, secs: a.secs + b.secs, gold: a.gold + b.gold, last: byTime([...a.last, ...b.last]) };
}

/** For the page. How long ago a match was, because the clock of a phone may be wrong. */
export const battlesPage = ({ battles: { games, kos, secs, gold, last } }, now) => ({ games, kos, secs, gold, last: last.map(({ at, who, ...m }) => ({ ...m, ago: Math.max(0, now - at), ...(who && { who: who.map(({ id, ...w }) => w) }) })) });
