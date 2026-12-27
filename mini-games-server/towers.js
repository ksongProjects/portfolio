import { createHash } from 'node:crypto';
import postgres from 'postgres';

const SHOWN = 10;

/**
 * Records of the standalone game Gladiator: how far each player got in each of its towers. The best climb of
 * a player counts, highest floor first and the faster one on a tie. The game has rules of its own, which this
 * server does not know, so it can only refuse what makes no sense.
 */
export const createTowers = (url) => (url ? new DatabaseTowers(url) : new MemoryTowers());

const isWord = (x) => typeof x === 'string' && /^[a-z]{2,20}$/.test(x);
const isWhole = (x, low, high) => Number.isSafeInteger(x) && x >= low && x <= high;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Never trust the sender. Returns { player, tower, climb }, or null. Without a climb they only want to see the list. */
export function readRecord({ player, tower, climb } = {}) {
  if (typeof player !== 'string' || player.length < 16 || player.length > 64 || !isWord(tower)) return null;
  const who = { player: createHash('sha256').update(player).digest('hex'), tower, climb: null }; // only a fingerprint is kept
  if (climb === undefined) return who;
  const { id, name, floor, ticks, weapon, version } = climb ?? {};
  if (typeof id !== 'string' || !UUID.test(id) || !isWhole(floor, 1, 1000) || !isWhole(ticks, floor * 30, 2 ** 31 - 1) || !isWord(weapon) || !isWhole(version, 1, 1e6)) return null;
  return { ...who, climb: { id, name: cleanName(name) || 'Gladiator', floor, ticks, weapon, version } };
}
/** Letters, digits and simple marks only, at most 20. */
const cleanName = (name) => (typeof name === 'string' ? name.replace(/[^\p{L}\p{N} _.'!-]/gu, '').trim().slice(0, 20).trim() : '');

/** For local work and tests. It is empty again after a restart. */
class MemoryTowers {
  constructor() { this.climbs = new Map(); }

  async save(player, tower, climb) {
    const old = this.climbs.get(climb.id);
    if (old && (old.player !== player || old.tower !== tower || old.floor > climb.floor)) return;
    this.climbs.set(climb.id, { ...climb, player, tower, at: old?.at ?? this.climbs.size });
  }

  async top(player, tower) {
    const best = new Map();
    for (const c of [...this.climbs.values()].filter((x) => x.tower === tower).sort((a, b) => b.floor - a.floor || a.ticks - b.ticks || a.at - b.at)) {
      if (!best.has(c.player)) best.set(c.player, c);
    }
    return [...best.values()]
      .map((c, i) => ({ place: i + 1, name: c.name, floor: c.floor, ticks: c.ticks, weapon: c.weapon, mine: c.player === player }))
      .filter((c) => c.place <= SHOWN || c.mine);
  }

  async close() {}
}

const TABLE = `
  create table if not exists gladiator_tower_climbs (
    id uuid primary key, -- made by the game, one for each climb
    player text not null, -- fingerprint of a random key kept by the game
    tower text not null,
    name text not null,
    floor integer not null check (floor > 0), -- floors cleared
    ticks integer not null check (ticks > 0), -- 60ths of a second spent fighting
    weapon text not null,
    version integer not null, -- of the game rules
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  create index if not exists gladiator_tower_climbs_best on gladiator_tower_climbs (tower, player, floor desc, ticks, updated_at)`;

/** Makes its own table the first time it is used. */
class DatabaseTowers {
  constructor(url) {
    const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
    this.sql = postgres(url, { prepare: false, max: 3, idle_timeout: 30, connect_timeout: 15, ssl: local ? false : 'require', onnotice: () => {} });
    this.table = null;
    this.ready().then(() => console.log('Towers: the database is ready'), (error) => console.error('Towers:', error.message));
  }

  /** Waits for the table. After a failure the next call tries again. */
  ready() {
    this.table ??= this.sql.unsafe(TABLE).simple().then(() => {}, (error) => { this.table = null; throw error; });
    return this.table;
  }

  /** The game sends a climb again after each floor. Nobody can change the climb of someone else. */
  async save(player, tower, { id, name, floor, ticks, weapon, version }) {
    await this.ready();
    await this.sql`
      insert into gladiator_tower_climbs as old (id, player, tower, name, floor, ticks, weapon, version)
      values (${id}, ${player}, ${tower}, ${name}, ${floor}, ${ticks}, ${weapon}, ${version})
      on conflict (id) do update set name = excluded.name, floor = excluded.floor, ticks = excluded.ticks, weapon = excluded.weapon, version = excluded.version, updated_at = now()
      where old.player = excluded.player and old.tower = excluded.tower and old.floor <= excluded.floor`;
  }

  async top(player, tower) {
    await this.ready();
    const rows = await this.sql`
      with best as (
        select distinct on (player) player, name, floor, ticks, weapon, updated_at
        from gladiator_tower_climbs where tower = ${tower} order by player, floor desc, ticks, updated_at
      ), ranked as (
        select *, row_number() over (order by floor desc, ticks, updated_at) as place from best
      )
      select place::int, name, floor, ticks, weapon, player = ${player} as mine
      from ranked where place <= ${SHOWN} or player = ${player} order by place`;
    return rows.map((row) => ({ ...row }));
  }

  close() { return this.sql.end({ timeout: 2 }); }
}
