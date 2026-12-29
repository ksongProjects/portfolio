import postgres from 'postgres';
import { SEASON } from './rules/arcade-waves.js';

const SHOWN = 10;

/**
 * The best run of every player in each variant of wave mode: most points first, and the earlier one on a tie.
 * The server plays the runs itself, so nobody can send in points of their own. A player is the fingerprint of their key.
 */
export const createWaveRecords = (url) => (url ? new DatabaseRecords(url) : new MemoryRecords());

/** For local work and tests. It is empty again after a restart. */
class MemoryRecords {
  constructor() { Object.assign(this, { runs: new Map(), count: 0 }); }

  async save(player, wave, run) {
    const id = `${wave}:${player}`;
    if ((this.runs.get(id)?.points ?? 0) < run.points) this.runs.set(id, { ...run, player, variant: wave, at: this.count += 1 });
  }

  async top(player, wave) {
    return [...this.runs.values()].filter((r) => r.variant === wave).sort((a, b) => b.points - a.points || a.at - b.at)
      .map((r, i) => ({ place: i + 1, name: r.name, points: r.points, wave: r.wave, kos: r.kos, gun: r.gun, mine: r.player === player }))
      .filter((r) => r.place <= SHOWN || r.mine);
  }

  async forget(player) { for (const [id, r] of this.runs) if (r.player === player) this.runs.delete(id); }

  async close() {}
}

const TABLE = `
  create table if not exists arcade_wave_runs (
    season integer not null, -- of the rules, see SEASON
    variant text not null,
    player text not null, -- fingerprint of a random key kept by the app
    name text not null,
    points integer not null check (points > 0),
    wave integer not null, -- waves cleared
    kos integer not null,
    ticks integer not null, -- 60ths of a second spent fighting
    gun text not null, -- at the end
    ammo text[] not null,
    updated_at timestamptz not null default now(),
    primary key (season, variant, player)
  );
  create index if not exists arcade_wave_runs_best on arcade_wave_runs (season, variant, points desc, updated_at);
  alter table arcade_wave_runs enable row level security -- only this server reads it, never a website`;

/** Makes its own table the first time it is used. */
class DatabaseRecords {
  constructor(url) {
    const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
    this.sql = postgres(url, { prepare: false, max: 2, idle_timeout: 30, connect_timeout: 15, ssl: local ? false : 'require', onnotice: () => {} });
    this.table = null;
    this.ready().then(() => console.log('Wave records: the database is ready'), (error) => console.error('Wave records:', error.message));
  }

  /** Waits for the table. After a failure the next call tries again. */
  ready() {
    this.table ??= this.sql.unsafe(TABLE).simple().then(() => {}, (error) => { this.table = null; throw error; });
    return this.table;
  }

  async save(player, variant, { name, points, wave, kos, ticks, gun, ammo }) {
    await this.ready();
    await this.sql`
      insert into arcade_wave_runs as old (season, variant, player, name, points, wave, kos, ticks, gun, ammo)
      values (${SEASON}, ${variant}, ${player}, ${name}, ${points}, ${wave}, ${kos}, ${ticks}, ${gun}, ${ammo})
      on conflict (season, variant, player) do update set name = excluded.name, points = excluded.points, wave = excluded.wave, kos = excluded.kos, ticks = excluded.ticks, gun = excluded.gun, ammo = excluded.ammo, updated_at = now()
      where old.points < excluded.points`;
  }

  async top(player, variant) {
    await this.ready();
    const rows = await this.sql`
      with ranked as (
        select *, row_number() over (order by points desc, updated_at) as place from arcade_wave_runs where season = ${SEASON} and variant = ${variant}
      )
      select place::int, name, points, wave, kos, gun, player = ${player} as mine
      from ranked where place <= ${SHOWN} or player = ${player} order by place`;
    return rows.map((row) => ({ ...row }));
  }

  async forget(player) {
    await this.ready();
    await this.sql`delete from arcade_wave_runs where player = ${player}`;
  }

  close() { return this.sql.end({ timeout: 2 }); }
}
