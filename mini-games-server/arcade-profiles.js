import { createHash } from 'node:crypto';
import postgres from 'postgres';
import { buy, equip, isAmmo, isGun, newProfile, AMMO_SLOTS, STARTER } from '../public/games/shared/arcade-gear.js';
import { STORY } from '../public/games/shared/arcade-story.js';

const KEEP_MS = 10 * 60_000; // how long a profile nobody uses stays in memory
const MAX_KEPT = 5000;
const KEY = /^[\w-]{16,64}$/;

/**
 * Gold, experience and gear of every Puddle Kings player. A player is a random key kept in their browser;
 * only a fingerprint of it is stored. Everyone who uses the same key shares one profile object.
 */
export class Profiles {
  constructor(store) { Object.assign(this, { store, kept: new Map() }); }

  /** The profile of this key, or null if the key is no key. Fails while the database does not answer. */
  async get(key) {
    if (typeof key !== 'string' || !KEY.test(key)) return null;
    const id = createHash('sha256').update(key).digest('hex');
    let entry = this.kept.get(id);
    if (!entry) {
      if (this.kept.size >= MAX_KEPT) throw new Error('Too many players at once');
      entry = { usedAt: Date.now(), loading: this.store.load(id).then((saved) => ({ ...clean(saved), id })) };
      this.kept.set(id, entry);
      entry.loading.catch(() => this.kept.delete(id)); // never start someone anew because their profile could not be read
    }
    entry.usedAt = Date.now();
    return entry.loading;
  }

  save(profile) {
    const { id, xp, gold, owned, gun, ammo, story } = profile;
    this.store.save({ id, xp, gold, owned: [...owned], gun, ammo: [...ammo], story: { ...story } });
  }

  /** Buys or takes something. Returns why not, or ''. */
  change(profile, { buy: wish, equip: take }) {
    let no = '';
    if (wish !== undefined) no = buy(profile, wish);
    else if (take !== undefined) no = equip(profile, take) ? '' : 'unknown';
    else return '';
    if (!no) this.save(profile);
    return no;
  }

  pay(profile, { gold, xp }) {
    profile.gold += gold;
    profile.xp += xp;
    this.save(profile);
  }

  /** Forgets who has not been here for a while, and tries again to save what could not be saved. `inUse` holds the profiles of people in a room. */
  sweep(inUse = new Set(), now = Date.now()) {
    for (const [id, entry] of this.kept) if (now - entry.usedAt > KEEP_MS && !inUse.has(id) && !this.store.waits(id)) this.kept.delete(id);
    this.store.retry();
  }
}

/** What the browser may know about its own player. */
export const showProfile = ({ xp, gold, owned, gun, ammo, story }) => ({ xp, gold, owned, gun, ammo, story });

/** Leaves out gear and levels that do not exist any more. */
function clean(saved) {
  const p = { ...newProfile(), ...saved };
  p.owned = [...new Set([STARTER, ...p.owned])].filter((id) => isGun(id) || isAmmo(id));
  if (!isGun(p.gun) || !p.owned.includes(p.gun)) p.gun = STARTER;
  p.ammo = p.ammo.filter((id) => isAmmo(id) && p.owned.includes(id)).slice(0, AMMO_SLOTS);
  p.story = Object.fromEntries(STORY.flatMap(({ id }) => (p.story[id] >= 1 ? [[id, Math.min(3, Math.floor(p.story[id]))]] : [])));
  return p;
}

export const createProfiles = (url) => new Profiles(url ? new DatabaseStore(url) : new MemoryStore());

/** For local work and tests. It is empty again after a restart. */
class MemoryStore {
  constructor() { this.rows = new Map(); }

  async load(id) { return this.rows.get(id) ?? null; }

  save(row) { this.rows.set(row.id, row); }

  waits() { return false; }

  retry() {}

  async close() {}
}

const TABLE = `
  create table if not exists arcade_players (
    id text primary key, -- fingerprint of a random key kept in the browser
    xp integer not null check (xp >= 0),
    gold integer not null check (gold >= 0),
    owned text[] not null,
    gun text not null,
    ammo text[] not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  alter table arcade_players add column if not exists story jsonb not null default '{}' -- stars by level`;

/** Makes its own table the first time it is used. */
class DatabaseStore {
  constructor(url) {
    const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
    this.sql = postgres(url, { prepare: false, max: 3, idle_timeout: 30, connect_timeout: 15, ssl: local ? false : 'require', onnotice: () => {} });
    this.waiting = new Map(); // the newest row of everyone the database has not taken yet
    this.saving = null;
    this.table = null;
    this.ready().then(() => console.log('Arcade players: the database is ready'), (error) => console.error('Arcade players:', error.message));
  }

  /** Waits for the table. After a failure the next call tries again. */
  ready() {
    this.table ??= this.sql.unsafe(TABLE).simple().then(() => {}, (error) => { this.table = null; throw error; });
    return this.table;
  }

  async load(id) {
    if (this.waiting.has(id)) return this.waiting.get(id);
    await this.ready();
    const [row] = await this.sql`select xp, gold, owned, gun, ammo, story from arcade_players where id = ${id}`;
    return row ? { ...row } : null;
  }

  waits(id) { return this.waiting.has(id); }

  save(row) {
    this.waiting.set(row.id, row);
    this.retry();
  }

  /** Saves what is waiting. A failed one stays and is tried again later. */
  retry() {
    this.saving ??= this.saveAll().catch((error) => console.error('Arcade players:', error.message)).finally(() => { this.saving = null; });
    return this.saving;
  }

  async saveAll() {
    await this.ready();
    for (const row of this.waiting.values()) { // what is saved while it runs comes last, so it is seen too
      const { id, xp, gold, owned, gun, ammo, story } = row;
      await this.sql`
        insert into arcade_players (id, xp, gold, owned, gun, ammo, story) values (${id}, ${xp}, ${gold}, ${owned}, ${gun}, ${ammo}, ${this.sql.json(story)})
        on conflict (id) do update set xp = excluded.xp, gold = excluded.gold, owned = excluded.owned, gun = excluded.gun, ammo = excluded.ammo, story = excluded.story, updated_at = now()`;
      if (this.waiting.get(id) === row) this.waiting.delete(id);
    }
  }

  async close() {
    if (this.waiting.size) await this.retry();
    await this.sql.end({ timeout: 2 });
  }
}
