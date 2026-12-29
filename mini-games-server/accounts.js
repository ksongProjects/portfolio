import postgres from 'postgres';

const SHOWN = 50; // places on a list

/**
 * Who has signed in, and the runs of the weekly challenge. A player is a fingerprint, see arcade-profiles.js. An account is
 * a fingerprint too, of the id that Google or Apple has for somebody: no name and no mail address is kept.
 * On another phone the same account leads to the same player, and `keys` remembers which phones these are.
 */
export const createAccounts = (url) => (url ? new DatabaseAccounts(url) : new MemoryAccounts());

/** For local work and tests. It is empty again after a restart. */
class MemoryAccounts {
  constructor() { Object.assign(this, { accounts: new Map(), keys: new Map(), runs: new Map(), count: 0 }); }

  async playerOf(key) { return this.keys.get(key) ?? key; }

  async find(account) { return this.accounts.get(account)?.player ?? null; }

  async providersOf(player) { return [...this.accounts.values()].filter((a) => a.player === player).map((a) => a.provider).sort(); }

  async bind(account, provider, player) { if (!this.accounts.has(account)) this.accounts.set(account, { provider, player }); }

  async point(key, player) { this.keys.set(key, player); }

  async forget(player) {
    for (const map of [this.accounts, this.keys, this.runs]) for (const [id, v] of map) if ((v.player ?? v) === player) map.delete(id);
  }

  async saveRun(player, week, stage, { name, points, won }) {
    const id = `${week}:${stage}:${player}`;
    const old = this.runs.get(id);
    this.count += 1;
    this.runs.set(id, { player, week, stage, name, points: Math.max(points, old?.points ?? 0), won: won || !!old?.won, at: old && old.points >= points ? old.at : this.count, named: this.count });
  }

  async rename(player, name) { for (const r of this.runs.values()) if (r.player === player) r.name = name; }

  async runsOf(player, week) { return [...this.runs.values()].filter((r) => r.player === player && r.week === week).sort((a, b) => a.stage - b.stage).map(({ stage, points, won }) => ({ stage, points, won })); }

  async total(player) { return [...this.runs.values()].reduce((sum, r) => sum + (r.player === player ? r.points : 0), 0); }

  async moveRuns(from, to) {
    for (const r of [...this.runs.values()]) {
      if (r.player !== from) continue;
      this.runs.delete(`${r.week}:${r.stage}:${from}`);
      await this.saveRun(to, r.week, r.stage, r);
    }
  }

  async board(player, week, onlySigned) {
    const sums = new Map();
    for (const r of this.runs.values()) {
      const s = sums.get(r.player) ?? { player: r.player, points: 0, total: 0, at: 0, named: 0 };
      s.total += r.points;
      if (week === null || r.week === week) { s.points += r.points; s.at = Math.max(s.at, r.at); }
      if (r.named > s.named) Object.assign(s, { name: r.name, named: r.named });
      sums.set(r.player, s);
    }
    const signed = new Set([...this.accounts.values()].map((a) => a.player));
    const all = [...sums.values()].filter((s) => s.points > 0 && (!onlySigned || signed.has(s.player) || s.player === player)).sort((a, b) => b.points - a.points || a.at - b.at);
    return listed(all, player, onlySigned ? signed : null);
  }

  async close() {}
}

/** Gives places. Someone who has not signed in sees the place they would have, but takes none from anybody. */
function listed(all, player, signed) {
  let place = 0;
  return all.map(({ player: who, name, points, total }) => {
    const guest = !!signed && !signed.has(who);
    if (!guest) place += 1;
    return { place: place + (guest ? 1 : 0), name, points, total, mine: who === player, ...(guest && { guest }) };
  }).filter((r) => r.mine || r.place <= SHOWN);
}

const TABLES = `
  create table if not exists arcade_accounts (
    id text primary key, -- fingerprint of the provider and its id of the person
    provider text not null,
    player text not null,
    created_at timestamptz not null default now()
  );
  create index if not exists arcade_accounts_player on arcade_accounts (player);
  create table if not exists arcade_keys (
    id text primary key, -- fingerprint of the key of a phone that has signed in
    player text not null
  );
  create index if not exists arcade_keys_player on arcade_keys (player);
  create table if not exists arcade_challenge_runs (
    week integer not null,
    stage integer not null,
    player text not null,
    name text not null,
    points integer not null check (points >= 0),
    won boolean not null,
    scored_at timestamptz not null default now(), -- when these points were made, the earlier one wins a tie
    updated_at timestamptz not null default now(),
    primary key (week, stage, player)
  );
  create index if not exists arcade_challenge_runs_player on arcade_challenge_runs (player);
  alter table arcade_accounts enable row level security; -- only this server reads them, never a website
  alter table arcade_keys enable row level security;
  alter table arcade_challenge_runs enable row level security`;

/** Makes its own tables the first time it is used. */
class DatabaseAccounts {
  constructor(url) {
    const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
    this.sql = postgres(url, { prepare: false, max: 3, idle_timeout: 30, connect_timeout: 15, ssl: local ? false : 'require', onnotice: () => {} });
    this.table = null;
    this.ready().then(() => console.log('Accounts: the database is ready'), (error) => console.error('Accounts:', error.message));
  }

  /** Waits for the tables. After a failure the next call tries again. */
  ready() {
    this.table ??= this.sql.unsafe(TABLES).simple().then(() => {}, (error) => { this.table = null; throw error; });
    return this.table;
  }

  async playerOf(key) {
    await this.ready();
    const [row] = await this.sql`select player from arcade_keys where id = ${key}`;
    return row?.player ?? key;
  }

  async find(account) {
    await this.ready();
    const [row] = await this.sql`select player from arcade_accounts where id = ${account}`;
    return row?.player ?? null;
  }

  async providersOf(player) {
    await this.ready();
    return (await this.sql`select distinct provider from arcade_accounts where player = ${player} order by provider`).map((r) => r.provider);
  }

  async bind(account, provider, player) {
    await this.ready();
    await this.sql`insert into arcade_accounts (id, provider, player) values (${account}, ${provider}, ${player}) on conflict (id) do nothing`;
  }

  async point(key, player) {
    await this.ready();
    await this.sql`insert into arcade_keys (id, player) values (${key}, ${player}) on conflict (id) do update set player = excluded.player`;
  }

  async forget(player) {
    await this.ready();
    await this.sql.begin(async (sql) => {
      await sql`delete from arcade_challenge_runs where player = ${player}`;
      await sql`delete from arcade_accounts where player = ${player}`;
      await sql`delete from arcade_keys where player = ${player}`;
    });
  }

  async saveRun(player, week, stage, { name, points, won }) {
    await this.ready();
    await this.sql`
      insert into arcade_challenge_runs as old (week, stage, player, name, points, won) values (${week}, ${stage}, ${player}, ${name}, ${points}, ${won})
      on conflict (week, stage, player) do update set name = excluded.name, points = greatest(old.points, excluded.points), won = old.won or excluded.won,
        scored_at = case when excluded.points > old.points then now() else old.scored_at end, updated_at = now()`;
  }

  async rename(player, name) {
    await this.ready();
    await this.sql`update arcade_challenge_runs set name = ${name} where player = ${player} and name <> ${name}`;
  }

  async runsOf(player, week) {
    await this.ready();
    return (await this.sql`select stage, points, won from arcade_challenge_runs where player = ${player} and week = ${week} order by stage`).map((r) => ({ ...r }));
  }

  async total(player) {
    await this.ready();
    const [{ total }] = await this.sql`select coalesce(sum(points), 0)::int as total from arcade_challenge_runs where player = ${player}`;
    return total;
  }

  async moveRuns(from, to) {
    await this.ready();
    await this.sql.begin(async (sql) => {
      await sql`
        insert into arcade_challenge_runs as old (week, stage, player, name, points, won, scored_at, updated_at)
        select week, stage, ${to}, name, points, won, scored_at, updated_at from arcade_challenge_runs where player = ${from}
        on conflict (week, stage, player) do update set points = greatest(old.points, excluded.points), won = old.won or excluded.won,
          scored_at = case when excluded.points > old.points then excluded.scored_at else old.scored_at end`;
      await sql`delete from arcade_challenge_runs where player = ${from}`;
    });
  }

  /** The best of one week, or of all time for `null`. */
  async board(player, week, onlySigned) {
    await this.ready();
    const rows = await this.sql`
      with sums as (
        select player, sum(points)::int as points, max(scored_at) as at from arcade_challenge_runs
        where points > 0 and (${week}::int is null or week = ${week}::int) group by player
      ), known as (
        select s.*, (not ${onlySigned}::boolean or exists (select 1 from arcade_accounts a where a.player = s.player)) as counts from sums s
      ), placed as (
        select *, count(*) filter (where counts) over (order by points desc, at, player rows between unbounded preceding and current row) + case when counts then 0 else 1 end as place from known
      )
      select place::int, points, p.player = ${player} as mine, not counts as guest, r.name, r.total
      from placed p, lateral (select (array_agg(name order by updated_at desc))[1] as name, sum(points)::int as total from arcade_challenge_runs where player = p.player) r
      where p.player = ${player} or (counts and place <= ${SHOWN}) order by points desc, at, p.player`;
    return rows.map(({ guest, ...row }) => ({ ...row, ...(guest && { guest }) }));
  }

  close() { return this.sql.end({ timeout: 2 }); }
}
