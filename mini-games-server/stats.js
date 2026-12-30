import postgres from 'postgres';
import { report } from './stats-report.js';

const DAY_MS = 24 * 60 * 60_000;
export const KEEP_DAYS = 90; // then only the totals of a day stay
const MOST_ROWS = 1_000_000; // about 300 MB; beyond that the oldest go first
const MOST_WAITING = 5000; // while the database does not answer
const MOST_PER_DAY = 3000; // from one player
const AT_ONCE = 200;
/** The days on the page begin at midnight here. */
export const ZONE = 'America/Vancouver';

const text = (most) => (v) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.,:;()/'"!?*+=<>[\]-]/gu, '').slice(0, most) : undefined);
const word = (v) => (typeof v === 'string' && /^[\w./ -]{1,40}$/.test(v) ? v : undefined);
const yes = (v) => (typeof v === 'boolean' ? v : undefined);
const number = (low, high) => (v) => (Number.isFinite(v) ? Math.round(Math.min(high, Math.max(low, v)) * 10) / 10 : undefined);
const secs = number(0, 86_400);
const any = (v) => yes(v) ?? word(v) ?? number(-1e6, 1e6)(v);

/** What the app may tell about itself. Nothing else gets in, so no name, address or message can end up here by mistake. The server adds `match`, `shop` and `wait` on its own. `chamber` needs an agreement of its own, so it has its own door, see chamber.js. */
export const FROM_APP = {
  agree: { terms: word }, // to the terms and the play data
  open: { version: word, os: word, phone: word, language: word, zone: word, wide: number(0, 10_000), tall: number(0, 10_000), dpr: number(0, 10), again: yes }, // the app, or back to it after a while
  page: { secs }, // a screen or a page, and how long it was open
  clip: { secs, skipped: yes },
  tap: { on: word }, // a button that leads somewhere, not where on the glass
  wish: { no: word }, // a tap on something in the shop they cannot have yet, and why
  smooth: { fps: number(0, 500), low: number(0, 500), late: number(0, 1e6), secs, hz: number(0, 500), ping: number(0, 60_000), phone: word, version: word }, // how well a match ran
  set: { to: any },
  net: { secs }, // the connection was lost, or something did not load
  error: { text: text(200), version: word, phone: word },
};
/** One event of the app as we keep it, or null. */
export function readEvent(e) {
  if (!e || typeof e !== 'object' || !Object.hasOwn(FROM_APP, String(e.kind))) return null;
  const what = word(e.what);
  if (what === undefined) return null;
  const data = {};
  for (const [key, read] of Object.entries(FROM_APP[e.kind])) {
    const value = e.data && typeof e.data === 'object' && Object.hasOwn(e.data, key) ? read(e.data[key]) : undefined;
    if (value !== undefined) data[key] = value;
  }
  return { kind: e.kind, what, data, ago: Number.isFinite(e.ago) ? Math.min(DAY_MS, Math.max(0, e.ago)) : 0 };
}

/**
 * What happens in the game, to make it better. Only for players who have agreed to that in the app: whoever calls `add` has checked it.
 * An event has a time, a player (a fingerprint, see arcade-profiles.js), a kind, what it is about, and a few numbers.
 * Losing some of it does not matter, and nothing of the game ever waits for it.
 */
export class Stats {
  constructor(store, clock = Date.now) { Object.assign(this, { store, clock, waiting: [], counts: new Map(), day: 0, saving: null, sweptAt: 0 }); }

  add(player, kind, what, data = {}, at = this.clock()) {
    if (!player) return;
    const day = Math.floor(this.clock() / DAY_MS);
    if (day !== this.day) Object.assign(this, { day, counts: new Map() });
    const count = this.counts.get(player) ?? 0;
    if (count >= MOST_PER_DAY || this.waiting.length >= MOST_WAITING) return;
    this.counts.set(player, count + 1);
    this.waiting.push({ at: new Date(at), player, kind, what, data });
  }

  /** What an app sends. Returns how many of them made sense. */
  read(player, events) {
    const good = (Array.isArray(events) ? events.slice(0, 100) : []).map(readEvent).filter(Boolean);
    const now = this.clock();
    for (const { kind, what, data, ago } of good) this.add(player, kind, what, data, now - ago);
    return good.length;
  }

  /** Deletes everything about this player, or only one kind of it. */
  async forget(player, only = '') {
    const mine = (e) => e.player !== player || (!!only && e.kind !== only);
    this.waiting = this.waiting.filter(mine);
    await this.saving; // some may be on their way, and come back into the queue if that fails
    this.waiting = this.waiting.filter(mine);
    await this.store.forget(player, only);
  }

  /** A guest has signed in to a player they have already. */
  async move(from, to) {
    await this.save();
    for (const e of this.waiting) if (e.player === from) e.player = to;
    await this.store.move(from, to);
  }

  /** Writes down what is waiting. What fails is tried again the next time. */
  save() {
    this.saving ??= this.saveAll().catch((error) => console.error('Play data:', error.message)).finally(() => { this.saving = null; });
    return this.saving;
  }

  async saveAll() {
    while (this.waiting.length) {
      const some = this.waiting.splice(0, AT_ONCE);
      try { await this.store.save(some); } catch (error) {
        this.waiting.unshift(...some);
        throw error;
      }
    }
  }

  /** Every few seconds: saves, and once an hour adds up the days that are over and deletes what is old. */
  async sweep() {
    await this.save();
    const now = this.clock();
    if (now - this.sweptAt < DAY_MS / 24) return;
    this.sweptAt = now;
    await this.store.tidy(new Date(now)).catch((error) => { this.sweptAt = 0; console.error('Play data:', error.message); });
  }

  /** The numbers of the last days for the stats page, or null without a database. */
  async report(days) { await this.save(); return this.store.report(days, new Date(this.clock())); }

  async close() { await this.save(); await this.store.close(); }
}

export const createStats = (url, clock) => new Stats(url ? new DatabaseStats(url) : new MemoryStats(), clock);

/** For local work and tests. */
class MemoryStats {
  constructor() { this.rows = []; }

  async save(rows) { this.rows.push(...rows); if (this.rows.length > 20_000) this.rows.splice(0, 10_000); }

  async forget(player, only) { this.rows = this.rows.filter((e) => e.player !== player || (!!only && e.kind !== only)); }

  async move(from, to) { for (const e of this.rows) if (e.player === from) e.player = to; }

  async tidy(now) { this.rows = this.rows.filter((e) => now - e.at < KEEP_DAYS * DAY_MS); }

  async report() { return null; }

  async close() {}
}

const TABLES = `
  create table if not exists arcade_events (
    id bigint generated always as identity primary key,
    at timestamptz not null,
    player text not null, -- the fingerprint of arcade_players, only of those who have agreed
    kind text not null,
    what text not null,
    data jsonb not null default '{}'
  );
  create index if not exists arcade_events_at on arcade_events (at);
  create index if not exists arcade_events_player on arcade_events (player);
  create table if not exists arcade_event_days ( -- what stays: sums without players
    day date not null,
    kind text not null, -- '' for all of them together
    what text not null,
    count integer not null,
    players integer not null,
    wins integer not null,
    secs double precision not null,
    primary key (day, kind, what)
  );
  alter table arcade_events enable row level security; -- only this server reads them, never a website
  alter table arcade_event_days enable row level security`;

/** Makes its own tables the first time it is used. */
class DatabaseStats {
  constructor(url) {
    const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
    this.sql = postgres(url, { prepare: false, max: 2, idle_timeout: 30, connect_timeout: 15, ssl: local ? false : 'require', onnotice: () => {} });
    this.table = null;
    this.ready().then(() => console.log('Play data: the database is ready'), (error) => console.error('Play data:', error.message));
  }

  /** Waits for the tables. After a failure the next call tries again. */
  ready() {
    this.table ??= this.sql.unsafe(TABLES).simple().then(() => {}, (error) => { this.table = null; throw error; });
    return this.table;
  }

  async save(rows) {
    await this.ready();
    await this.sql`insert into arcade_events ${this.sql(rows.map((e) => ({ ...e, data: this.sql.json(e.data) })), 'at', 'player', 'kind', 'what', 'data')}`;
  }

  async forget(player, only) {
    await this.ready();
    await this.sql`delete from arcade_events where player = ${player} and (${only} = '' or kind = ${only})`;
  }

  async move(from, to) {
    await this.ready();
    await this.sql`update arcade_events set player = ${to} where player = ${from}`;
  }

  async tidy(now) {
    await this.ready();
    // A day counts once it has been over for two hours: until then an app may still send something.
    await this.sql`
      insert into arcade_event_days (day, kind, what, count, players, wins, secs)
      select (at at time zone ${ZONE})::date as day, coalesce(kind, ''), coalesce(what, ''), count(*), count(distinct player),
        count(*) filter (where data->'won' = 'true'), coalesce(sum(case when jsonb_typeof(data->'secs') = 'number' then (data->>'secs')::float end), 0)
      from arcade_events
      where (at at time zone ${ZONE})::date > coalesce((select max(day) from arcade_event_days), '2000-01-01')
        and (at at time zone ${ZONE})::date < ((${now}::timestamptz - interval '2 hours') at time zone ${ZONE})::date
      group by grouping sets ((1, kind, what), (1))
      on conflict do nothing`;
    await this.sql`delete from arcade_events where at < ${now}::timestamptz - ${KEEP_DAYS} * interval '1 day'`;
    await this.sql`delete from arcade_events where id <= (select max(id) from arcade_events) - ${MOST_ROWS}`;
  }

  async report(days, now) { await this.ready(); return report(this.sql, { days, now, zone: ZONE }); }

  close() { return this.sql.end({ timeout: 2 }); }
}
