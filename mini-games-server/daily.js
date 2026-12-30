import { isAmmo, own } from './rules/arcade-gear.js';
import { hasLook, hasOutfit } from './rules/arcade-looks.js';

// The daily rewards: thirty of them, one for each day on which a player comes and takes it. A day that is missed only puts the next one off.
// After the last one it starts again. The clock of this server decides, and the app gets the whole list from here.

const DAY_MS = 24 * 60 * 60_000;
const MIDNIGHT = 7 * 60 * 60_000; // 12am in UTC-7, all year: there is no daylight saving

/** The number of the day this moment belongs to. */
export const dayOf = (now) => Math.floor((now - MIDNIGHT) / DAY_MS);
/** Milliseconds until the next day begins. */
export const untilNext = (now) => (dayOf(now) + 1) * DAY_MS + MIDNIGHT - now;

/**
 * `gear` is an upgrade, `look` a hat and `outfit` clothes that only come from here. Whoever has that one already gets what `or` says instead.
 * All of it once is 2660 gold, 220 crystals, three upgrades, a hat and four outfits. A match pays up to about 150 gold, and the smallest thing for crystals only costs 120.
 */
export const REWARDS = [
  { gold: 100 }, { gold: 100 }, { gems: 10 }, { gold: 120 }, { gear: 'ice', or: { gold: 250 } }, { gems: 10 }, { outfit: 'rain', or: { gems: 20 } },
  { gold: 120 }, { gems: 15 }, { look: 'straw', or: { gold: 300 } }, { gold: 120 }, { gems: 15 }, { gold: 150 }, { outfit: 'pool', or: { gems: 20 } },
  { gold: 150 }, { gems: 20 }, { gold: 150 }, { gear: 'wide', or: { gold: 300 } }, { gems: 20 }, { gold: 200 }, { outfit: 'frog', or: { gems: 20 } },
  { gold: 200 }, { gems: 25 }, { gold: 200 }, { gear: 'heart', or: { gold: 350 } }, { gems: 25 }, { gold: 250 }, { gems: 30 }, { gold: 300 },
  { outfit: 'royal', gold: 500, gems: 50, or: { gems: 20 } },
];
const ROUND = REWARDS.length;

const plain = ({ gold = 0, gems = 0 } = {}) => ({ gold, gems });
/** Without the thing in it, and with what comes instead. */
const instead = (r) => { const more = plain(r.or); return { gold: (r.gold ?? 0) + more.gold, gems: (r.gems ?? 0) + more.gems }; };
const has = (profile, { gear, look, outfit }) => (gear ? profile.owned.includes(gear) : look ? hasLook(profile, look) : !!outfit && hasOutfit(profile, outfit));
const whole = ({ gear, look, outfit, ...r }) => ({ ...plain(r), ...(gear && { gear }), ...(look && { look }), ...(outfit && { outfit }) });

// ---------- what is kept of a player: { count: the days they have come, last: the number of the last one } ----------

const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
export const readDaily = (saved) => ({ count: count(saved?.count), last: count(saved?.last) });
export const isDue = ({ daily }, now) => dayOf(now) > daily.last;

/** Takes the reward of today. Returns { no: 'later' } when they have had it, or { day, got }. */
export function claim(profile, now) {
  const { daily } = profile;
  if (!isDue(profile, now)) return { no: 'later' };
  const reward = REWARDS[daily.count % ROUND];
  const got = has(profile, reward) ? instead(reward) : whole(reward);
  profile.daily = { count: daily.count + 1, last: dayOf(now) };
  profile.gold += got.gold;
  profile.gems += got.gems;
  if (isAmmo(got.gear)) own(profile, got.gear);
  if (got.look) { profile.looks.push(got.look); profile.hat ||= got.look; }
  if (got.outfit) { profile.outfits.push(got.outfit); profile.outfit ||= got.outfit; }
  return { no: '', day: (daily.count % ROUND) + 1, got };
}

/** What the page shows. `done` of the `rewards` are taken, `due` says if the next one can be taken now, and `left` is the time until another day begins. After the last one the round stays full until then. */
export function dailyPage(profile, now) {
  const due = isDue(profile, now);
  const { count: days } = profile.daily;
  const full = !due && days > 0 && days % ROUND === 0;
  const round = Math.floor(days / ROUND) - (full ? 1 : 0);
  const done = days - round * ROUND;
  return { round: round + 1, done, due, left: untilNext(now), rewards: REWARDS.map((r, i) => (round > 0 || (i >= done && has(profile, r)) ? instead(r) : whole(r))) };
}

// ---------- a guest who signs in ----------

/** The crystals and the gold that the first so many days have paid, apart from what came instead of gear they had bought. */
function paidBy(days) {
  const sum = { gold: 0, gems: 0 };
  for (let i = 0; i < days; i += 1) {
    const r = REWARDS[i % ROUND];
    const { gold, gems } = i < ROUND ? plain(r) : instead(r);
    sum.gold += gold;
    sum.gems += gems;
  }
  return sum;
}
/** What both of them have had. */
export const paidTwice = (a, b) => paidBy(Math.min(a.count, b.count));
/** The calendar that has got further goes on as it is. The days of the other one are all in it, so they count once. */
export const joinDaily = (a, b) => ({ ...(a.count > b.count || (a.count === b.count && a.last >= b.last) ? a : b) });
