import { createHash } from 'node:crypto';
import postgres from 'postgres';
import { OPEN_TRAITS, buy, equip, forget, isAmmo, isGun, learn, newProfile, slotsOf, STARTER } from './rules/arcade-gear.js';
import { buyLook, buyWithGems, dress, hasLook, hasOutfit, isLook, isOutfit, levelUp, wear } from './rules/arcade-looks.js';
import { STORY } from './rules/arcade-story.js';
import { STOPS } from './rules/arcade-tale.js';
import { cardOf } from './rules/arcade-waves.js';
import { joinArmies, readArmy } from './army.js';
import { joinConsent, readConsent } from './chamber.js';
import { addBattle, dropBattle, joinBattles, readBattles, relabel, shortId } from './battles.js';
import { claim, joinDaily, paidTwice, readDaily } from './daily.js';
import { GIFTS } from './news.js';

const KEEP_MS = 10 * 60_000; // how long a profile nobody uses stays in memory
const MAX_KEPT = 5000;
const KEY = /^[\w-]{16,64}$/;
export const isKey = (key) => typeof key === 'string' && KEY.test(key);
export const fingerprint = (text) => createHash('sha256').update(text).digest('hex');

/**
 * Gold, crystals, experience and gear of every Puddle Kings player. A player is a random key kept in their browser;
 * only a fingerprint of it is stored. Everyone who uses the same key shares one profile object.
 * `accounts` knows the keys of phones that have signed in and belong to a player from another phone, see accounts.js.
 */
export class Profiles {
  constructor(store, accounts = null) { Object.assign(this, { store, accounts, kept: new Map(), owners: new Map(), losses: new Map() }); }

  /** The profile of this key, or null if the key is no key. Fails while the database does not answer. */
  async get(key) {
    if (!isKey(key)) return null;
    const own = fingerprint(key);
    if (this.accounts && !this.owners.has(own)) {
      const asked = this.owners;
      const owner = await this.accounts.playerOf(own);
      if (asked === this.owners) this.owners.set(own, owner); // unless somebody signed in meanwhile
      return this.load(owner);
    }
    return this.load(this.owners.get(own) ?? own);
  }

  /** How often in a row this player has lost this stop of the tale. It is never saved: after a restart of the server it begins anew. */
  lossesAt(id, stop) { const last = this.losses.get(id); return last?.stop === stop ? last.n : 0; }

  /** A stop is over. A win somewhere else does not change anything. */
  countLoss(id, stop, won) {
    const n = won ? 0 : this.lossesAt(id, stop) + 1;
    if (won && !this.lossesAt(id, stop)) return;
    this.losses.delete(id); // so the one who lost last is the newest
    if (n) this.losses.set(id, { stop, n });
    if (this.losses.size > MAX_KEPT) this.losses.delete(this.losses.keys().next().value);
  }

  /** A key belongs to another player now, or many do. */
  moved() { this.owners = new Map(); }

  /** The profile of this player. */
  async load(id) {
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
    const { id, xp, gold, owned, gun, ammo, traits, story, found, loads, gifts, gems, looks, hat, outfits, outfit, daily, army, battles, consent } = profile;
    this.store.save({ id, xp, gold, owned: [...owned], gun, ammo: [...ammo], traits: [...traits], story: { ...story }, found: { ...found }, loads: { ...loads }, gifts: [...gifts], gems, looks: [...looks], hat, outfits: [...outfits], outfit, daily: { ...daily }, army: structuredClone(army), battles: structuredClone(battles), consent: structuredClone(consent) });
  }

  /** Adds what one player has to another: the higher number of both, all of the crystals, because they may be paid for, and all of the gear. A gift or a daily reward both have had counts once. */
  async merge(from, to) {
    const [guest, owner] = await Promise.all([this.load(from), this.load(to)]);
    const twice = (what) => GIFTS.reduce((sum, g) => sum + (guest.gifts.includes(g.id) && owner.gifts.includes(g.id) ? g[what] ?? 0 : 0), 0);
    const days = paidTwice(owner.daily, guest.daily);
    owner.xp = Math.max(owner.xp, guest.xp);
    owner.gold = Math.max(owner.gold, guest.gold - twice('gold') - days.gold); // or a new guest could fill up what the owner has spent
    owner.gems += Math.max(0, guest.gems - twice('gems') - days.gems);
    guest.gems = 0; // if this fails halfway and is tried again, they do not count twice
    owner.looks = [...new Set([...owner.looks, ...guest.looks])];
    owner.hat ||= guest.hat;
    owner.outfits = [...new Set([...owner.outfits, ...guest.outfits])];
    owner.outfit ||= guest.outfit;
    owner.daily = joinDaily(owner.daily, guest.daily);
    owner.gifts = [...new Set([...owner.gifts, ...guest.gifts])];
    owner.owned = [...new Set([...owner.owned, ...guest.owned])];
    for (const [id, stars] of Object.entries(guest.story)) owner.story[id] = Math.max(owner.story[id] ?? 0, stars);
    owner.found = { ...guest.found, ...owner.found };
    joinArmies(owner.army, guest.army);
    owner.battles = joinBattles(owner.battles, guest.battles);
    guest.battles = readBattles(); // like the crystals
    owner.consent = joinConsent(owner.consent, guest.consent);
    guest.consent = {};
    if (!owner.traits.length) owner.traits = [...guest.traits]; // they can choose again for free
    this.save(owner);
    this.save(guest);
  }

  /** Deletes a player for good. */
  async remove(id) {
    this.kept.delete(id);
    await this.store.remove(id);
  }

  /** Buys or takes something, learns a trait, or gives all points back with `forget: true`. `gems: true` pays with crystals, `look` buys a hat, `wear` puts one on, `dress` puts an outfit on, and `level` buys that one. Returns why not, or ''. */
  change(profile, { buy: wish, equip: take, learn: trait, forget: anew, gems, look, wear: hat, dress: outfit, level }) {
    let no = '';
    if (wish !== undefined) no = gems === true ? buyWithGems(profile, wish) : buy(profile, wish);
    else if (take !== undefined) no = equip(profile, take) ? '' : 'unknown';
    else if (trait !== undefined) no = learn(profile, trait);
    else if (look !== undefined) no = buyLook(profile, look);
    else if (hat !== undefined) no = wear(profile, hat) ? '' : 'unknown';
    else if (outfit !== undefined) no = dress(profile, outfit) ? '' : 'unknown';
    else if (level !== undefined) no = levelUp(profile, level);
    else if (anew === true) forget(profile);
    else return '';
    if (!no) this.save(profile);
    return no;
  }

  pay(profile, { gold, xp }) {
    profile.gold += gold;
    profile.xp += xp;
    this.save(profile);
  }

  /** Gives the presents this player has not had yet, each only until its time is over. */
  give(profile, gifts, now = Date.now()) {
    const fresh = gifts.filter((g) => !(now >= g.until) && !profile.gifts.includes(g.id));
    if (!fresh.length) return;
    for (const { id, gold = 0, gems = 0 } of fresh) { profile.gifts.push(id); profile.gold += gold; profile.gems += gems; }
    this.save(profile);
  }

  /** Takes the daily reward, see `claim` in daily.js. Nothing waits in here, so two phones at once get it once. */
  attend(profile, now = Date.now()) {
    const answer = claim(profile, now);
    if (!answer.no) this.save(profile);
    return answer;
  }

  /** Writes down how a match went, see battles.js. Returns it as it is kept, or null if it does not count. */
  remember(profile, match, now = Date.now()) {
    const kept = addBattle(profile.battles, { ...match, at: now });
    if (kept) this.save(profile);
    return kept;
  }

  /** Takes a match out of the list again. Says if it was still there. */
  unremember(profile, match) {
    const there = dropBattle(profile.battles, match);
    if (there) this.save(profile);
    return there;
  }

  /** The matches of others have the name of this player. They get the new id with it, or lose the name if the player is gone. */
  async relabel(from, to = '') {
    const ids = [from, to].map(shortId);
    await this.store.relabel(...ids);
    for (const { loading } of [...this.kept.values()]) { // whoever is here now has their own copy
      const profile = await loading.catch(() => null);
      if (profile && relabel(profile.battles, ...ids)) this.save(profile);
    }
  }

  /** Forgets who has not been here for a while, and tries again to save what could not be saved. `inUse` holds the profiles of people in a room. */
  sweep(inUse = new Set(), now = Date.now()) {
    for (const [id, entry] of this.kept) if (now - entry.usedAt > KEEP_MS && !inUse.has(id) && !this.store.waits(id)) this.kept.delete(id);
    if (this.owners.size > MAX_KEPT) this.moved();
    this.store.retry();
  }
}

/** What the browser may know about its own player. */
export const showProfile = ({ xp, gold, owned, gun, ammo, traits, story, found, gems, looks, hat, outfits, outfit }) => ({
  xp, gold, owned, gun, ammo, traits: traits.filter((id) => OPEN_TRAITS.includes(id)), tree: traits.filter((id) => !OPEN_TRAITS.includes(id)), // apps up to 1.5.1 would not know those
  story, found, gems, looks, hat, outfits, outfit,
});

/** Leaves out gear and levels that do not exist any more. */
function clean(saved) {
  const p = { ...newProfile(), ...saved, gifts: [...(saved?.gifts ?? [])] };
  if (p.owned.includes('lucky')) p.gold += 200; // this ammo is gone, so its price comes back
  p.owned = [...new Set([STARTER, ...p.owned])].filter((id) => isGun(id) || isAmmo(id));
  if (!isGun(p.gun) || !p.owned.includes(p.gun)) p.gun = STARTER;
  const chosen = p.traits ?? [];
  p.traits = [];
  for (const id of chosen) learn(p, id); // only what the points still allow
  p.ammo = p.ammo.filter((id) => isAmmo(id) && p.owned.includes(id)).slice(0, slotsOf(p));
  p.loads = Object.fromEntries(Object.entries(p.loads ?? {}).flatMap(([gun, ammo]) => (isGun(gun) && p.owned.includes(gun) && Array.isArray(ammo) ? [[gun, ammo.filter((id) => isAmmo(id) && p.owned.includes(id)).slice(0, slotsOf({ gun }))]] : [])));
  p.story = Object.fromEntries([...STORY, ...STOPS].flatMap(({ id }) => (p.story[id] >= 1 ? [[id, Math.min(3, Math.floor(p.story[id]))]] : [])));
  p.found = Object.fromEntries(STOPS.flatMap(({ id }) => (cardOf(p.found?.[id]) ? [[id, p.found[id]]] : [])));
  p.looks = [...new Set(p.looks)].filter(isLook);
  if (!hasLook(p, p.hat)) p.hat = '';
  p.outfits = [...new Set(p.outfits)].filter(isOutfit);
  if (!hasOutfit(p, p.outfit)) p.outfit = '';
  p.daily = readDaily(p.daily);
  p.army = readArmy(p.army);
  p.battles = readBattles(p.battles);
  p.consent = readConsent(p.consent);
  return p;
}

export const createProfiles = (url, accounts) => new Profiles(url ? new DatabaseStore(url) : new MemoryStore(), accounts);

/** For local work and tests. It is empty again after a restart. */
class MemoryStore {
  constructor() { this.rows = new Map(); }

  async load(id) { return this.rows.get(id) ?? null; }

  save(row) { this.rows.set(row.id, row); }

  async remove(id) { this.rows.delete(id); }

  async relabel(from, to) { for (const { battles } of this.rows.values()) if (battles) relabel(battles, from, to); }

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
  alter table arcade_players add column if not exists story jsonb not null default '{}'; -- stars by level
  alter table arcade_players add column if not exists found jsonb not null default '{}'; -- what was found at each stop of the tale
  alter table arcade_players add column if not exists traits text[] not null default '{}'; -- passive traits, in the order they were learned
  alter table arcade_players add column if not exists loads jsonb not null default '{}'; -- the upgrades in each weapon that is not in hand
  alter table arcade_players add column if not exists gifts text[] not null default '{}'; -- presents this player has had
  alter table arcade_players add column if not exists gems integer not null default 0 check (gems >= 0); -- crystals
  alter table arcade_players add column if not exists looks text[] not null default '{}'; -- hats
  alter table arcade_players add column if not exists hat text not null default ''; -- the one they wear
  alter table arcade_players add column if not exists outfits text[] not null default '{}'; -- clothes from the daily rewards
  alter table arcade_players add column if not exists outfit text not null default ''; -- the one they wear
  alter table arcade_players add column if not exists daily jsonb not null default '{}'; -- on how many days they took their daily reward, and which day was the last
  alter table arcade_players add column if not exists army jsonb not null default '{}'; -- who has joined, jobs done, and the job that is going on
  alter table arcade_players add column if not exists battles jsonb not null default '{}'; -- how many matches they have played and won, and the last ones
  alter table arcade_players add column if not exists consent jsonb not null default '{}'; -- when they agreed to share play data and to the Hydrochamber, and to which wording
  alter table arcade_players enable row level security -- only this server reads it, never a website`;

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
    const [row] = await this.sql`select xp, gold, owned, gun, ammo, traits, story, found, loads, gifts, gems, looks, hat, outfits, outfit, daily, army, battles, consent from arcade_players where id = ${id}`;
    return row ? { ...row } : null;
  }

  waits(id) { return this.waiting.has(id); }

  save(row) {
    this.waiting.set(row.id, row);
    this.retry();
  }

  async remove(id) {
    this.waiting.delete(id);
    await this.saving; // it may be on its way
    await this.ready();
    await this.sql`delete from arcade_players where id = ${id}`;
  }

  /** Only those who have played with this player have the id in their matches. */
  async relabel(from, to) {
    await this.ready();
    const rows = await this.sql`select id, battles from arcade_players where battles::text like ${`%${from}%`}`;
    for (const { id, battles } of rows) if (relabel(battles, from, to)) await this.sql`update arcade_players set battles = ${this.sql.json(battles)} where id = ${id}`;
  }

  /** Saves what is waiting. A failed one stays and is tried again later. */
  retry() {
    this.saving ??= this.saveAll().catch((error) => console.error('Arcade players:', error.message)).finally(() => { this.saving = null; });
    return this.saving;
  }

  async saveAll() {
    await this.ready();
    for (const row of this.waiting.values()) { // what is saved while it runs comes last, so it is seen too
      const { id, xp, gold, owned, gun, ammo, traits, story, found, loads, gifts, gems, looks, hat, outfits, outfit, daily, army, battles, consent } = row;
      await this.sql`
        insert into arcade_players (id, xp, gold, owned, gun, ammo, traits, story, found, loads, gifts, gems, looks, hat, outfits, outfit, daily, army, battles, consent) values (${id}, ${xp}, ${gold}, ${owned}, ${gun}, ${ammo}, ${traits}, ${this.sql.json(story)}, ${this.sql.json(found)}, ${this.sql.json(loads)}, ${gifts}, ${gems}, ${looks}, ${hat}, ${outfits}, ${outfit}, ${this.sql.json(daily)}, ${this.sql.json(army)}, ${this.sql.json(battles)}, ${this.sql.json(consent)})
        on conflict (id) do update set xp = excluded.xp, gold = excluded.gold, owned = excluded.owned, gun = excluded.gun, ammo = excluded.ammo, traits = excluded.traits, story = excluded.story, found = excluded.found, loads = excluded.loads, gifts = excluded.gifts, gems = excluded.gems, looks = excluded.looks, hat = excluded.hat, outfits = excluded.outfits, outfit = excluded.outfit, daily = excluded.daily, army = excluded.army, battles = excluded.battles, consent = excluded.consent, updated_at = now()`;
      if (this.waiting.get(id) === row) this.waiting.delete(id);
    }
  }

  async close() {
    if (this.waiting.size) await this.retry();
    await this.sql.end({ timeout: 2 });
  }
}
