import postgres from 'postgres';

const SHOWN = 10;

/** Best climb of every player, highest floor first and the faster one on a tie. */
export function createBoard(url) {
  return url ? new DatabaseBoard(url) : new MemoryBoard();
}

/** For local work and tests. It is empty again after a restart. */
class MemoryBoard {
  constructor() { this.climbs = new Map(); }

  save(entry) { this.climbs.set(entry.id, { ...entry, at: this.climbs.get(entry.id)?.at ?? this.climbs.size }); }

  async top(player) {
    const best = new Map();
    for (const c of [...this.climbs.values()].sort((a, b) => b.floor - a.floor || a.ticks - b.ticks || a.at - b.at)) {
      if (!best.has(c.player)) best.set(c.player, c);
    }
    return [...best.values()]
      .map((c, i) => ({ place: i + 1, name: c.name, floor: c.floor, ticks: c.ticks, weapon: c.weapon, mine: c.player === player }))
      .filter((c) => c.place <= SHOWN || c.mine);
  }

  retry() {}

  async close() {}
}

/** The table comes from supabase/migrations. */
class DatabaseBoard {
  constructor(url) {
    const { hostname } = new URL(url);
    const local = ['localhost', '127.0.0.1'].includes(hostname);
    this.sql = postgres(url, { prepare: false, max: 3, idle_timeout: 30, connect_timeout: 15, ssl: local ? false : 'require', onnotice: () => {} });
    this.waiting = new Map(); // climbs the database has not taken yet
    this.saving = false;
  }

  save(entry) {
    this.waiting.set(entry.id, entry);
    this.retry();
  }

  /** Saves what is waiting. A failed one stays and is tried again later. */
  async retry() {
    if (this.saving) return;
    this.saving = true;
    try {
      for (const entry of this.waiting.values()) {
        const { id, player, name, floor, ticks, weapon, version } = entry;
        await this.sql`
          insert into public.gladiator_climbs (id, player, name, floor, ticks, weapon, version)
          values (${id}, ${player}, ${name}, ${floor}, ${ticks}, ${weapon}, ${version})
          on conflict (id) do update set floor = excluded.floor, ticks = excluded.ticks, weapon = excluded.weapon, updated_at = now()`;
        if (this.waiting.get(id) === entry) this.waiting.delete(id);
      }
    } catch (error) {
      console.error('Leaderboard:', error.message);
    }
    this.saving = false;
  }

  async top(player) {
    const rows = await this.sql`
      with best as (
        select distinct on (player) player, name, floor, ticks, weapon, updated_at
        from public.gladiator_climbs order by player, floor desc, ticks, updated_at
      ), ranked as (
        select *, row_number() over (order by floor desc, ticks, updated_at) as place from best
      )
      select place::int, name, floor, ticks, weapon, player = ${player} as mine
      from ranked where place <= ${SHOWN} or player = ${player} order by place`;
    return rows.map((row) => ({ ...row }));
  }

  close() { return this.sql.end({ timeout: 2 }); }
}
