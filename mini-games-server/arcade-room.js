import { randomBytes, randomInt } from 'node:crypto';
import { botKit, createArcadeBot } from './rules/arcade-bot.js';
import { DT, EMOTES, LEVELS, MODES, SEATS, TEAMS, comesBack, createWorld, mapsFor, modeOf, pack, packBoard, ranking, seatsOf, seconds, step, teamOf } from './rules/arcade.js';
import { STARTER, WORTH, kitOf, levelOf, newProfile, rewardOf } from './rules/arcade-gear.js';
import { PER_STAR, STORY, isOpen, rolesOf, starsOf } from './rules/arcade-story.js';
import { foundBefore, stopOf, stopOpen } from './rules/arcade-tale.js';
import { createTale, helpAfter, starsOfRun, stepTale } from './rules/arcade-tale-run.js';
import { VARIANTS } from './rules/arcade-waves.js';
import { createWaves, pickCard, recordOf, stepWaves, wavePay } from './rules/arcade-wave-run.js';
import { createStage, numberOf, scoreOf, stagePay } from './rules/arcade-weekly-run.js';
import { showProfile } from './arcade-profiles.js';
import { createCounts, shortId } from './battles.js';
import { createNotes } from './match-notes.js';
import { KNOWS_FOES, KNOWS_LATE, forOld } from './old-apps.js';

const EMPTY_MS = 30_000; // how long a room waits for someone to come back
const PAUSE_MS = 30 * 60_000; // so long the match of somebody who plays alone can stand still
const INVITE_MS = 10 * 60_000; // a lobby waits longer: whoever sends an invitation leaves the app for a while, and phones cut it off
const MAX_QUEUE = 4; // moves waiting beyond what a player may use; more means they run ahead, so skip some
const CATCH_UP = 3; // moves in one tick after a delay
const MAX_CREDIT = 15; // a player gets one move per tick and can save up this many
const SILENT = 30; // ticks without a message before a player is shown standing still
const STILL = { dir: 0, also: 0, dash: 0, aim: null, target: -1, fire: 0 };
const EMOTE_MS = 700; // between two emotes of one player
const AFTER_END = Math.round(2 / DT);
const HURRY_AFTER = Math.round(1.5 / DT); // once every person is out, the bots finish the game at high speed
const HURRY = 16;
const AFTER_PEOPLE = Math.round(12 / DT); // and this is the longest anyone waits for that
export const QUEUE_MS = 20_000; // the first in a queue waits this long; then bots take the empty places
const QUEUE_JOIN_MS = 6000; // whoever comes last still gets this long to look around
const QUEUE_FULL_MS = 3000;
const SLOT = [null, ...Object.keys(LEVELS), 'random']; // what the host gets with each click on a seat without a person, round and round
/** What the website lets people try: one map, three easy bots, the first weapon, and nobody else. */
const DEMO = { mode: 'solo', map: mapsFor('solo')[0], bots: 'easy' };
const BOT_NAMES = ['Biscuit', 'Bubbles', 'Drizzle', 'Fizz', 'Mochi', 'Noodle', 'Otter', 'Pebble', 'Pickle', 'Pogo', 'Puddle', 'Ripple', 'Splash', 'Squirt', 'Turnip', 'Waffle'];

/**
 * Up to four players on one map, or six in teams. A bot plays for everyone who drops out during a game.
 * A room has a host. A queue has none: it starts by itself, once, and `open` puts a room on the list for everyone.
 * A `demo` is for one person, starts at once and can only be played again.
 * A `story` room is for one person and one level, and ends with it. So is a `wave` room, for one run of a variant of wave mode, and a `tale` room, for one stop of Pebble's tale.
 * A `stage` of the weekly challenge is played like a stop, and `weekly` keeps what it was worth, see weekly.js.
 * `stats` hears how a match went for those who `share` that, see stats.js.
 */
export class ArcadeRoom {
  constructor({ code, send, profiles = null, mode = 'solo', queue = false, open = false, demo = false, story = '', wave = '', tale = '', stage = null, weekly = null, records = null, stats = null, queueMs = QUEUE_MS }) {
    Object.assign(this, {
      code, send, stats: demo ? null : stats, profiles: demo ? null : profiles, mode: demo ? DEMO.mode : mode, queue, open, demo, queueMs, startsAt: null, pausedAt: null, done: false, phase: 'lobby', map: demo ? DEMO.map : queue ? 'random' : mapsFor(mode)[0], bots: Array(SEATS).fill(null), crew: newCrew(), world: null, result: null, joins: 0, sends: 0, version: 0, peopleOut: 0, emptyAt: Date.now(),
    });
    this.seats = Array.from({ length: SEATS }, newSeat);
    this.level = STORY.find((l) => l.id === story) ?? null;
    Object.assign(this, { wave: Object.hasOwn(VARIANTS, wave) ? wave : '', records });
    if (this.wave) this.map = VARIANTS[wave].map;
    Object.assign(this, { stage, weekly });
    this.stop = stage ?? stopOf(tale);
    if (this.stop) this.map = this.stop.map;
    this.roles = this.level ? rolesOf(this.level) : [];
    if (this.level) Object.assign(this, { map: this.level.map, mode: modeOf(this.level.map) });
  }

  /** Whoever has been here longest. */
  get host() {
    let host = -1;
    this.seats.forEach((s, i) => { if (s.ws && (host < 0 || s.joined < this.seats[host].joined)) host = i; });
    return host;
  }

  /** How many can play. The seats after these stay empty. */
  get size() { return seatsOf(this.mode); }
  get teams() { return this.mode === 'teams'; }
  get people() { return this.seats.filter((s) => s.ws).length; }
  /** Can friends be invited to it right now? */
  get invites() { return this.phase === 'lobby' && !this.queue && !this.alone; }
  /** One person, and nobody else ever comes in. */
  get alone() { return !!(this.demo || this.level || this.wave || this.stop); }
  /** Can a stranger from the queue sit down here? */
  waitsFor(mode) { return this.queue && !this.done && this.phase === 'lobby' && this.mode === mode && this.people < this.size; }

  /** The first seat that will do. In a team game: one in the team with fewer people. */
  findSeat(ok) {
    const crowd = (i) => (this.teams ? this.seats.filter((s, n) => s.token && teamOf(n) === teamOf(i)).length : 0);
    return this.seats.reduce((best, s, i) => (i < this.size && ok(s, i) && (best < 0 || crowd(i) < crowd(best)) ? i : best), -1);
  }

  /** `v` is what the app of this player can do: from 2 on it knows the duels with a boss, from 3 on the giants in the story, and from 4 on what is in LATE. `share`: they have agreed that we keep play data. */
  join(ws, { token, name, key, v, share }) {
    let seat = token ? this.seats.findIndex((s) => s.token === token) : -1;
    const back = seat >= 0;
    if ((this.done || (this.alone && this.joins)) && !back) return false;
    // An empty seat first. During a game, a bot's: then the newcomer plays on for it.
    if (!back) seat = this.findSeat((s, i) => !s.token && (this.world ? this.bots[i] && this.world.players[i]?.alive : !this.bots[i]));
    if (seat < 0) seat = this.findSeat((s) => !s.token);
    if (seat < 0) seat = this.findSeat((s) => !s.ws); // take the place of someone who left
    if (seat < 0) return false;
    if (!back) this.recordLeft(seat);
    if (!back) this.seats[seat] = { ...newSeat(), bot: this.seats[seat].bot, token: randomBytes(16).toString('hex') };
    const s = this.seats[seat];
    const old = s.ws;
    this.joins += 1;
    Object.assign(s, { ws, joined: this.joins, name: cleanName(name) || `Player ${seat + 1}`, queue: [], ack: 0, silent: 0, duels: v >= 2, grand: v >= 3, late: v >= KNOWS_LATE, foes: v >= KNOWS_FOES, share: share === true });
    if (!s.share) s.notes = null; // they have changed their mind
    s.notes?.back();
    if (s.tally?.left) {
      if (s.tally.entry) this.profiles.unremember(s.profile, s.tally.entry); // the match goes on
      Object.assign(s.tally, { left: null, entry: null });
    }
    if (this.world?.players[seat]) this.cast[seat] = s;
    if (!back) s.cameAt = Date.now();
    if (!back) s.from = this.world ? Math.max(0, this.world.tick) : 0;
    if (!this.level && !this.wave && !this.stop) this.recognise(s, key);
    this.bots[seat] = null;
    ws.party = this;
    ws.seat = seat;
    this.emptyAt = null;
    if (this.queue && this.phase === 'lobby' && !this.done) {
      const now = Date.now();
      this.startsAt = this.people === this.size ? now + QUEUE_FULL_MS : Math.max(this.startsAt ?? now + this.queueMs, now + Math.min(QUEUE_JOIN_MS, this.queueMs));
    }
    if (old && old !== ws) old.close(4000, 'Opened in another window');
    this.send(ws, { t: 'arcadeRoom', code: this.code, seat, token: s.token });
    if (this.world) this.send(ws, this.gridMessage());
    if (this.level && !back) this.openLevel(s, key);
    else if (this.wave && !back) this.openWaves(s, key);
    else if (this.stop && !back) this.openStop(s, key);
    else if (this.demo && !back) this.startDemo();
    else this.tellAll();
    return true;
  }

  /** Finds out what this player owns. Until then, and without a key, they play with the starter gear and earn nothing. */
  recognise(s, key) {
    this.profiles?.get(key).then((profile) => {
      if (!profile || !this.seats.includes(s)) return;
      s.profile = profile;
      const seat = this.seats.indexOf(s);
      if (this.world?.players[seat]) s.tally ??= newTally(this.world, seat); // they came in the middle of a match
      if (this.phase === 'lobby') this.tellAll();
    }, (error) => console.error('Arcade players:', error.message));
  }

  /** Starts the level, if this player has got that far. */
  async openLevel(s, key) {
    let profile = null;
    try { profile = await this.profiles?.get(key); } catch (error) {
      console.error('Arcade players:', error.message);
      this.refuse(s, 'Your story could not be loaded. Try again in a moment.');
      return;
    }
    if (!s.ws || this.world || this.done) return;
    if (!isOpen(profile?.story ?? {}, this.level.id)) { this.refuse(s, 'Win the level before this one first.'); return; }
    s.profile = profile ?? null;
    this.start();
  }

  /** Starts a run. Without a profile it still plays, but pays nothing and is not on the list. */
  async openWaves(s, key) {
    s.profile = await this.profiles?.get(key).catch((error) => console.error('Arcade players:', error.message)) ?? null;
    if (s.ws && !this.world && !this.done) this.start();
  }

  /** Starts a stop of the tale, if this player has got that far. */
  async openStop(s, key) {
    let profile = null;
    try { profile = await this.profiles?.get(key); } catch (error) {
      console.error('Arcade players:', error.message);
      this.refuse(s, 'Your story could not be loaded. Try again in a moment.');
      return;
    }
    if (!s.ws || this.world || this.done) return;
    if (this.stage) {
      const open = await this.weekly.open(profile?.id, this.stage).catch((error) => { console.error('Weekly challenge:', error.message); return null; });
      if (!s.ws || this.world || this.done) return;
      if (!open) { this.refuse(s, open === null ? 'The challenge could not be loaded. Try again in a moment.' : 'Win the stage before this one first.'); return; }
    } else if (!stopOpen(profile?.story ?? {}, this.stop.id)) { this.refuse(s, 'Finish the stop before this one first.'); return; }
    s.profile = profile ?? null;
    this.start();
  }

  refuse(s, message) {
    this.done = true;
    if (s.ws) this.send(s.ws, { t: 'error', message });
  }

  leave(ws) {
    const s = this.seats[ws.seat];
    if (s.ws !== ws) return;
    if (this.world) {
      const result = this.standing(ws.seat);
      s.notes?.leave(this.world, result);
      if (s.tally) s.tally.left = this.matchOf(ws.seat, result);
    } else if (this.queue && !this.done) this.recordWait(s, false);
    // Whoever is out may go on to another game and keeps what they have earned.
    if (this.stage) { if (this.world) this.endStage(); } // what they had counts
    else if (this.stop) { if (this.world?.wave.tale.won) this.endStop(); } // done is done, even without a reward
    else if (this.world?.players[ws.seat]?.alive === false && !comesBack(this.world.map)) this.pay(ws.seat, this.placeNow());
    if (this.wave && this.world?.over === null) this.saveRun(s)?.catch(() => {}); // they may not come back
    if (s.tally?.left && this.world) s.tally.entry = this.remember(s, s.tally.left); // so they find it on their page at once
    s.ws = null;
    s.queue = [];
    this.pausedAt = null; // an empty room stands still anyway
    if (this.phase === 'lobby') this.seats[ws.seat] = newSeat();
    if (this.host < 0) Object.assign(this, { emptyAt: Date.now(), startsAt: null });
    this.tellAll();
  }

  /** How the match stands for somebody who leaves it now. It is only at its end for them if it is over, or if they are out. */
  standing(seat) {
    const { world, level } = this;
    const end = world.over !== null && { end: 'end' };
    if (this.stop) { const { won, why } = world.wave.tale; return { won, why, ...end, ...(won && { end: 'end' }) }; }
    if (this.wave) { const { wave, points } = recordOf(world); return { wave, points, ...end }; }
    if (level) return { won: !!end && starsOf(world, 0, level)[0], ...end };
    if (end) { const { place } = ranking(world).find((o) => o.seat === seat); return { won: place === 1, place, ...end }; }
    return !world.players[seat].alive && !comesBack(world.map) ? { won: false, place: this.placeNow(), end: 'end' } : { won: false };
  }

  /** Which kind of match, and which one: 'tale/a3', 'weekly/12-2', 'waves/storm', 'queue/solo'. */
  get title() {
    const { stage, stop, level, wave } = this;
    if (stage) return `weekly/${numberOf(stage.week)}-${stage.no}`;
    return stop ? `tale/${stop.id}` : level ? `story/${level.id}` : wave ? `waves/${wave}` : `${this.queue ? 'queue' : 'room'}/${this.mode}`;
  }

  /** The match of the player in this seat, for the list on their page, see battles.js. Without an `end` they have left it. */
  matchOf(seat, { end, wave, ...result }, final = false) {
    const { world } = this;
    const against = !this.stop && !this.wave && !this.level;
    return {
      what: this.title, map: world.map, secs: seconds(world) - this.seats[seat].tally.from, kos: world.wave?.kos ?? world.players[seat].kos, rounds: wave ?? world.wave?.cleared, quit: !end,
      ...(world.cores && { cores: world.cores.map((c) => c.hearts) }), ...(against && { of: this.teams ? 2 : world.players.filter(Boolean).length }), ...result, who: this.whoNow(final),
    };
  }

  /** Everybody in the match with what they have done. Only when it is over for all is it known which place each has. */
  whoNow(final) {
    const { world, counts, cast } = this;
    const order = this.stop || this.wave ? [{ seat: 0 }] : ranking(world);
    return order.filter(({ seat }) => counts.seats.includes(seat)).map(({ seat, place, points }) => {
      const p = world.players[seat];
      const s = cast[seat]; // the person who has played here last, also when a bot plays on for them
      const { profile } = s ?? {};
      return {
        seat, name: s?.name ?? this.nameOf(seat), ...(final && { place }), points, kos: world.wave?.kos ?? p.kos, lost: p.lost, dealt: p.dealt, ...counts.of(seat),
        ...(s ? { id: profile && shortId(profile.id), hat: profile?.hat, outfit: profile?.outfit, level: levelOf(profile?.xp ?? 0), quit: s.tally?.left?.quit } : { bot: true, hat: this.roles[seat]?.hat }),
      };
    });
  }

  /** Writes a match down for the player of this seat. */
  remember({ profile, tally }, match, at = Date.now()) {
    const { gold, xp, picks, seat } = tally;
    return this.profiles.remember(profile, { ...match, gold, xp, picks, who: match.who.map((w) => ({ ...w, me: w.seat === seat })) }, at);
  }

  /** The match is over for the player in this seat: as it stood when they left, or else with this result. `who` is how it went for everybody. */
  keep(seat, result, who = null, s = this.seats[seat]) {
    const { tally } = s;
    if (!tally) return;
    const { entry, left } = tally;
    const { stars, points, done, parts, why } = result;
    const match = { ...left ?? this.matchOf(seat, { ...result, end: 'end' }, true), ...(who && { who }), ...Object.fromEntries(Object.entries({ stars, points, done, parts, why }).filter(([, v]) => v !== undefined)) };
    if (!entry || this.profiles.unremember(s.profile, entry)) this.remember(s, match, entry?.at);
    s.tally = null;
  }

  /** What the play data should know about the match of the player in this seat. It can be asked for once. */
  sumUp(seat, result) {
    const { notes } = this.seats[seat];
    if (!notes || !this.world) return null;
    this.seats[seat].notes = null;
    return notes.left ? { ...result, place: undefined, ...notes.left } : notes.sum(this.world, 'end', result);
  }

  record(seat, result, more = {}, who = null) {
    this.keep(seat, { ...result, ...more }, who);
    const data = this.sumUp(seat, result);
    if (data) this.stats?.add(this.seats[seat].profile?.id, 'match', this.title, data);
  }

  /** Whoever left in the middle of a match and did not come back. */
  recordLeft(seat) {
    const s = this.seats[seat];
    if (s.tally?.left) s.tally = null; // it is written down already
    if (!s.notes?.left) return;
    this.stats?.add(s.profile?.id, 'match', this.title, s.notes.left);
    s.notes = null;
  }

  recordWait(s, got) { if (s.share) this.stats?.add(s.profile?.id, 'wait', `queue/${this.mode}`, { secs: Math.round((Date.now() - s.cameAt) / 1000), got, people: this.people }); }

  onMessage(ws, msg) {
    const s = this.seats[ws.seat];
    if (s.ws !== ws) return;
    if (this.alone && msg.t !== 'act') {
      if ((this.wave || this.stop) && msg.t === 'pick' && this.world) {
        const card = this.world.wave.cards[msg.i];
        if (pickCard(this.world, msg.i)) { s.notes?.pick(card); s.tally?.picks.push(card); }
      }
      if (this.demo && msg.t === 'start' && this.phase === 'lobby') this.startDemo();
      if (msg.t === 'pause' && this.world && !this.demo) { this.pausedAt = msg.on === true ? Date.now() : null; s.queue = []; if (msg.on === true) s.notes?.count('pauses'); }
      return;
    }
    const leads = !this.queue && ws.seat === this.host && this.phase === 'lobby';
    if (msg.t === 'act') {
      const input = readAct(msg);
      if (input && s.queue.length < 60) s.queue.push(input);
    } else if (msg.t === 'name') {
      s.name = cleanName(msg.name) || `Player ${ws.seat + 1}`;
      this.tellAll();
    } else if (msg.t === 'kit' && this.phase === 'lobby') {
      this.tellAll(); // they took another weapon in the shop
    } else if (msg.t === 'map' && leads && (msg.map === 'random' || mapsFor(this.mode).includes(msg.map))) {
      this.map = msg.map;
      this.tellAll();
    } else if (msg.t === 'mode' && leads && Object.hasOwn(MODES, String(msg.mode))) {
      this.changeMode(ws, msg.mode);
    } else if (msg.t === 'open' && leads) {
      this.open = msg.on === true;
      this.tellAll();
    } else if (msg.t === 'team' && this.teams && !this.queue && this.phase === 'lobby') {
      this.changeTeam(ws);
    } else if (msg.t === 'ready' && this.phase === 'lobby' && !this.done) {
      s.ready = msg.on === true;
      if (this.queue && this.seats.every((o) => !o.ws || o.ready)) this.startQueue();
      else this.tellAll();
    } else if (msg.t === 'emote' && this.world?.players[ws.seat] && Number.isInteger(msg.i) && EMOTES[msg.i]) {
      const now = Date.now();
      if (now - s.emoted < EMOTE_MS) return;
      s.emoted = now;
      s.notes?.count('emotes');
      this.toAll({ t: 'arcadeEmote', seat: ws.seat, i: msg.i }, true);
    } else if (msg.t === 'slot' && leads && Number.isInteger(msg.seat) && msg.seat < this.size && this.seats[msg.seat] && !this.seats[msg.seat].ws) {
      this.bots[msg.seat] = SLOT[SLOT.indexOf(this.bots[msg.seat]) + 1] ?? null;
      this.tellAll();
    } else if (msg.t === 'start' && leads && this.canStart) {
      this.start();
    }
  }

  /** There must be someone to play against. */
  get canStart() { return new Set(this.entries().flatMap((who, i) => (who ? [this.teams ? teamOf(i) : i] : []))).size > 1; }

  changeMode(ws, mode) {
    const size = seatsOf(mode);
    if (this.people > size) {
      this.send(ws, { t: 'arcadeNote', text: `${MODES[mode].name} is for up to ${size} players` });
      return;
    }
    this.mode = mode;
    for (let i = size; i < SEATS; i += 1) {
      if (this.seats[i].ws) this.swap(i, this.seats.findIndex((s) => !s.ws));
      this.bots[i] = null;
    }
    const maps = mapsFor(mode);
    if (this.map !== 'random' && !maps.includes(this.map)) [this.map] = maps;
    this.tellAll();
  }

  startDemo() {
    this.seats.forEach((s, i) => { this.bots[i] = s.ws || i >= this.size ? null : DEMO.bots; });
    this.start();
  }

  startQueue() {
    this.seats.forEach((s, i) => { this.bots[i] = s.ws || i >= this.size ? null : 'random'; });
    this.start();
  }

  /** To a free place on the other side, or else to a bot's, who then takes yours. */
  changeTeam(ws) {
    const from = ws.seat;
    const other = (s, i) => !s.ws && teamOf(i) !== teamOf(from);
    let to = this.findSeat((s, i) => other(s, i) && !this.bots[i]);
    if (to < 0) to = this.findSeat(other);
    if (to < 0) return;
    this.swap(from, to);
    this.tellAll();
  }

  /** Moves a person to a seat without one, and what was there to theirs. */
  swap(from, to) {
    for (const list of [this.seats, this.bots, this.crew]) [list[from], list[to]] = [list[to], list[from]];
    const { ws, token } = this.seats[to];
    ws.seat = to;
    this.send(ws, { t: 'arcadeRoom', code: this.code, seat: to, token });
  }

  /** Who plays: 'person', 'bot' or null for each seat. */
  entries() { return this.seats.map((s, i) => (s.ws ? 'person' : this.bots[i] ? 'bot' : null)); }

  start() {
    const { level } = this;
    if (level) this.bots = this.bots.map((_, i) => this.roles[i]?.level ?? null);
    const maps = mapsFor(this.mode).filter((m) => m !== this.lastMap); // a surprise is never the same map twice in a row
    this.seats.forEach((s, i) => {
      const [low, high] = LEVELS[s.ws ? 'normal' : this.bots[i]]?.skill ?? [0, 1]; // a person's bot only plays if they leave
      s.skill = low + Math.random() * (high - low);
    });
    const { profile: own, duels, grand, foes } = this.seats[0];
    const late = this.seats.every((s) => !s.ws || s.late); // is there an app here that does not know the newest things?
    const known = (s, kit) => (s.late ?? late ? kit : forOld(kit));
    this.world = this.stage ? createStage(this.stage, Math.random, duels) : this.stop ? createTale(this.stop.id, known(this.seats[0], { ...kitOf(own ?? newProfile(), true), found: foundBefore(own?.found ?? {}, this.stop.id), duels, grand, late, foes, help: this.helpNow() })) : this.wave ? createWaves(this.wave, Math.random, late) : createWorld({
      teams: this.teams,
      gang: level?.gang,
      until: level?.until,
      late,
      ...(this.demo && { drops: 'h' }),
      map: this.map === 'random' ? maps[randomInt(maps.length)] : this.map,
      kits: this.entries().map((who, i) => who && (who === 'person' ? level?.lend ?? known(this.seats[i], kitOf(this.seats[i].profile ?? newProfile(), !!level)) : level ? { gun: STARTER, ammo: [], ...this.roles[i] } : known({}, botKit(this.seats[i].skill)))),
    });
    Object.assign(this, { counts: createCounts(this.world), cast: this.seats.map((s) => (s.ws ? s : null)) });
    Object.assign(this, { phase: 'play', lastMap: this.world.map, startsAt: null, result: null, version: 0, peopleOut: 0 });
    this.levels = this.bots.map((level, i) => (this.seats[i].ws ? 'person' : level)); // who began this game
    for (const s of this.seats) Object.assign(s, { bot: createArcadeBot(s.skill, Math.random, !this.demo), queue: [], silent: 0, ready: false, from: 0, paid: false });
    this.seats.forEach((s, i) => {
      if (s.ws && this.queue) this.recordWait(s, true);
      s.tally = s.ws && s.profile && this.world.players[i] ? newTally(this.world, i) : null;
      s.notes = this.stats && s.ws && s.share && s.profile && this.world.players[i] ? createNotes(this.world, i, s.profile) : null;
    });
    this.tellAll();
  }

  /** The place of someone who is out, while others play on. */
  placeNow() { return this.teams ? 2 : this.world.players.filter((p) => p?.alive).length + 1; }

  /** Gold and experience for this game, once. */
  pay(seat, place, draw = false, extra = { gold: 0, xp: 0 }) {
    const { world, teams } = this;
    const s = this.seats[seat];
    if (!s.profile || s.paid) return;
    s.paid = true;
    const rivals = world.players.reduce((sum, p, i) => {
      const own = i === seat || (teams && teamOf(i) === teamOf(seat)) || this.seats[i].profile === s.profile; // playing against yourself pays nothing
      return sum + (p && !own ? WORTH[this.levels[i]] ?? 0 : 0);
    }, 0);
    const end = (comesBack(world.map) ? null : world.players[seat].outAt) ?? world.tick;
    const reward = rewardOf({
      place, draw, teams, rivals, kos: world.players[seat].kos, most: teams ? SEATS / 2 : this.size - 1, chests: teams ? world.chests[teamOf(seat)] : 0, seconds: seconds(world), share: end > 0 ? 1 - s.from / end : 0,
    });
    for (const key of ['gold', 'xp']) reward[key] += extra[key];
    s.notes?.paid(reward.gold);
    s.tally?.paid(reward);
    const before = levelOf(s.profile.xp);
    this.profiles.pay(s.profile, reward);
    if (s.ws) this.send(s.ws, { t: 'arcadePay', ...reward, level: levelOf(s.profile.xp), before, profile: showProfile(s.profile) });
  }

  /** Points for a stage of the challenge. They are saved first, and then the app hears how the lists look now. */
  endStage() {
    const { stage, world, weekly } = this;
    const [s] = this.seats;
    const score = scoreOf(world);
    const { profile, name } = s;
    const data = this.sumUp(0, { won: score.won, points: score.points, why: world.wave.tale.why });
    if (s.tally) s.tally.left ??= this.matchOf(0, { won: score.won, end: 'end' });
    const record = () => { this.keep(0, { ...score, why: this.result.why }, null, s); if (data) this.stats?.add(profile?.id, 'match', this.title, data); };
    this.result = { stage: stage.no, week: numberOf(stage.week), why: world.wave.tale.why, seconds: Math.round(world.wave.time * DT), lost: world.players[0].lost, ...score };
    Object.assign(this, { phase: 'lobby', world: null, done: true });
    this.tellAll();
    if (!profile || s.paid) { record(); this.tellPage(s, ''); return; }
    s.paid = true;
    const save = async () => {
      const first = score.won && !(await weekly.accounts.runsOf(profile.id, stage.week)).some((r) => r.stage === stage.no && r.won);
      if (score.points > 0) await weekly.accounts.saveRun(profile.id, stage.week, stage.no, { name, ...score });
      const reward = stagePay(score, first);
      if (data) data.gold = reward.gold;
      s.tally?.paid(reward);
      const before = levelOf(profile.xp);
      this.profiles.pay(profile, reward);
      if (s.ws) this.send(s.ws, { t: 'arcadePay', ...reward, level: levelOf(profile.xp), before, profile: showProfile(profile) });
    };
    save().catch((error) => console.error('Weekly challenge:', error.message)).then(() => { record(); this.tellPage(s, profile.id); });
  }

  tellPage(s, player) {
    this.weekly.page(player).catch((error) => { console.error('Weekly challenge:', error.message); return null; }).then((page) => { if (s.ws) this.send(s.ws, { t: 'arcadeWeekly', page }); });
  }

  finish() {
    if (this.stage) { this.endStage(); return; }
    if (this.wave) { this.endWaves(); return; }
    if (this.stop) { this.endStop(); return; }
    const order = ranking(this.world);
    if (this.level) { this.endLevel(order); return; }
    const draw = this.teams && order.every((o) => o.place === 1);
    for (const o of order) if (this.seats[o.seat].ws) this.pay(o.seat, o.place, draw);
    const [people, bots] = ['person', 'bot'].map((who) => this.entries().filter((e) => e === who).length);
    const who = this.whoNow(true);
    for (const o of order) this.record(o.seat, { won: o.place === 1 && !draw, place: o.place, people, bots }, { draw }, who);
    const best = order.filter((o) => o.place === 1);
    const team = this.teams && best.length < order.length ? teamOf(best[0].seat) : -1;
    const winner = !this.teams && best.length === 1 ? best[0].seat : -1;
    if (winner >= 0 || team >= 0) for (const { seat } of best) this.seats[seat].wins += 1;
    // Names go along, because a seat may be empty or taken by someone else a moment later.
    this.result = { winner, team, teams: this.teams, order: order.map((o) => ({ ...o, name: this.nameOf(o.seat) })) };
    Object.assign(this, { phase: 'lobby', world: null, done: this.queue }); // the next game from the queue is another room
    this.seats.forEach((s, i) => { if (!s.ws) this.seats[i] = newSeat(); });
    this.crew = newCrew(); // other bots for the next game
    this.tellAll();
  }

  /** Stars, and gold for those that are new. */
  endLevel(order) {
    const { level, world } = this;
    const [s] = this.seats;
    const done = starsOf(world, 0, level);
    const stars = done.filter(Boolean).length;
    const old = s.profile?.story[level.id] ?? 0;
    const fresh = Math.max(0, stars - old);
    if (fresh && s.profile) s.profile.story[level.id] = stars;
    this.pay(0, order.find((o) => o.seat === 0).place, false, { gold: fresh * PER_STAR.gold, xp: fresh * PER_STAR.xp });
    this.record(0, { won: done[0], stars }, { done });
    this.result = { story: level.id, done, fresh };
    Object.assign(this, { phase: 'lobby', world: null, done: true });
    this.tellAll();
  }

  /** Hearts more for the next try at this stop, because the last ones were lost. */
  helpNow() { const { profile } = this.seats[0]; return profile ? helpAfter(this.profiles.lossesAt(profile.id, this.stop.id)) : 0; }

  /** Stars and what was found are kept, and the stars that are new pay. */
  endStop() {
    const { stop, world } = this;
    const [s] = this.seats;
    const done = starsOfRun(world);
    const stars = done.filter(Boolean).length;
    const { found, kos, tale } = world.wave;
    const { profile } = s;
    const fresh = Math.max(0, stars - (profile?.story[stop.id] ?? 0));
    if (profile && !s.paid) {
      s.paid = true;
      if (fresh) profile.story[stop.id] = stars;
      if (found) profile.found[stop.id] = found;
      const first = fresh > 0 && fresh === stars; // and the end of a chapter pays once more
      const reward = { gold: fresh * PER_STAR.gold + Math.min(20, kos) + (first && stop.last ? 200 : 0), xp: fresh * PER_STAR.xp + Math.min(30, kos) };
      s.notes?.paid(reward.gold);
      s.tally?.paid(reward);
      const before = levelOf(profile.xp);
      this.profiles.pay(profile, reward);
      if (s.ws) this.send(s.ws, { t: 'arcadePay', ...reward, level: levelOf(profile.xp), before, profile: showProfile(profile) });
    }
    if (profile) this.profiles.countLoss(profile.id, stop.id, done[0]);
    this.record(0, { won: done[0], stars, why: tale.why }, { done });
    this.result = { tale: stop.id, done, fresh, found, why: tale.why, help: this.helpNow() };
    Object.assign(this, { phase: 'lobby', world: null, done: true });
    this.tellAll();
  }

  /** Puts a run on the list of records, if it got anywhere. */
  saveRun(s) {
    const run = recordOf(this.world);
    return s.profile && run.points > 0 ? this.records?.save(s.profile.id, this.wave, { ...run, name: s.name }) : null;
  }

  endWaves() {
    const [s] = this.seats;
    const run = recordOf(this.world);
    const { wave } = this;
    if (s.profile && !s.paid) {
      s.paid = true;
      const before = levelOf(s.profile.xp);
      const reward = wavePay(run);
      s.notes?.paid(reward.gold);
      s.tally?.paid(reward);
      this.profiles.pay(s.profile, reward);
      if (s.ws) this.send(s.ws, { t: 'arcadePay', ...reward, level: levelOf(s.profile.xp), before, profile: showProfile(s.profile) });
    }
    const saved = Promise.resolve(this.saveRun(s));
    this.record(0, { wave: run.wave, points: run.points });
    this.result = { wave, ...run };
    Object.assign(this, { phase: 'lobby', world: null, done: true });
    this.tellAll();
    saved.then(() => this.records?.top(s.profile?.id ?? '', wave)).then((top) => { if (s.ws && top) this.send(s.ws, { t: 'arcadeRecords', wave, top }); }, (error) => {
      console.error('Wave records:', error.message);
      if (s.ws) this.send(s.ws, { t: 'arcadeRecords', wave, top: null });
    });
  }

  nameOf(seat) { return this.seats[seat].ws ? this.seats[seat].name : this.roles[seat]?.name ?? this.crew[seat]; }

  tellAll() {
    const playing = this.wave || this.stop ? [true] : this.world ? this.world.players.map((p) => !!p) : this.entries().map((e) => !!e);
    this.toAll({
      t: 'arcadeLobby', phase: this.phase, host: this.host, map: this.map, result: this.result,
      mode: this.mode, queue: this.queue, open: this.open, story: this.level?.id, wave: this.wave || undefined, tale: this.stage ? undefined : this.stop?.id, stage: this.stage ?? undefined, left: this.startsAt === null ? null : Math.max(0, this.startsAt - Date.now()),
      players: this.seats.map((s, i) => (s.ws || playing[i] ? { name: this.nameOf(i), bot: !s.ws, level: s.ws ? '' : this.bots[i] ?? '', gun: s.ws ? s.profile?.gun ?? 'pistol' : '', rank: s.ws ? levelOf(s.profile?.xp ?? 0) : 0, ready: s.ready, wins: s.ws ? s.wins : 0, hat: s.ws ? s.profile?.hat ?? '' : '', outfit: s.ws ? s.profile?.outfit ?? '' : '' } : null)),
    });
  }

  toAll(msg, canSkip = false) { for (const s of this.seats) if (s.ws) this.send(s.ws, msg, canSkip); }

  gridMessage() { return { t: 'arcadeGrid', ...packBoard(this.world) }; }

  inputOf(s, i) {
    if (!s.ws) return s.bot?.(this.world, i) ?? null;
    // Every move counts exactly once, late or not, so the browser's own prediction stays right.
    s.credit = Math.min(MAX_CREDIT, s.credit + 1);
    while (s.queue.length > s.credit + MAX_QUEUE) { // skip, but never lose a shot or a wall
      const skipped = s.queue.shift();
      const { aim, target, fire, dash } = skipped.input;
      if (dash) s.queue[0].input.dash = 1;
      if (fire && !s.queue[0].input.fire) Object.assign(s.queue[0].input, { aim, target, fire });
    }
    const next = s.queue.splice(0, Math.min(CATCH_UP, s.credit));
    if (next.length) {
      if (s.notes) for (const { input } of next) { if (input.fire) s.notes.count('shots'); if (input.dash) s.notes.count('dashes'); }
      s.credit -= next.length;
      Object.assign(s, { ack: next.at(-1).n, silent: 0 });
      return next.map((m) => m.input);
    }
    s.silent += 1;
    return s.silent === SILENT ? STILL : null;
  }

  /** Returns false when the room can be thrown away. */
  tick(now) {
    const stays = this.goOn(now);
    if (!stays) this.close();
    return stays;
  }

  /** The room is thrown away. */
  close() { this.seats.forEach((_, i) => this.recordLeft(i)); }

  goOn(now) {
    if (this.emptyAt !== null) return !((this.level || this.wave || this.stop) && this.done) && now - this.emptyAt < (this.invites ? INVITE_MS : EMPTY_MS);
    if (this.startsAt !== null && now >= this.startsAt) this.startQueue();
    if (!this.world) return true;
    const { world } = this;
    if (this.pausedAt !== null && world.over === null) {
      if (now - this.pausedAt < PAUSE_MS) return true;
      this.pausedAt = null; // nobody holds a room for ever
    }
    const steps = this.peopleOut > HURRY_AFTER && world.over === null ? HURRY : 1;
    for (let n = 0; n < steps; n += 1) {
      if (this.stop) stepTale(world, this.inputOf(this.seats[0], 0)); else if (this.wave) stepWaves(world, this.inputOf(this.seats[0], 0)); else step(world, this.seats.map((s, i) => this.inputOf(s, i)));
      this.counts.watch(world);
    }
    for (const s of this.seats) if (s.ws) s.notes?.watch(world);

    // Grid changes always go out; the rest may be skipped, because newer news follows.
    if (world.version !== this.version) {
      this.version = world.version;
      this.toAll(this.gridMessage());
    }
    this.sends += 1;
    if (this.sends % 2 === 0) this.toAll({ t: 'arcadeState', ...pack(world), acks: this.seats.map((s) => s.ack) }, true); // 30 a second

    if (this.level && world.over === null && !world.players[0].alive && !comesBack(world.map)) world.over = world.tick; // nothing left to win
    const people = this.seats.some((s, i) => s.ws && world.players[i] && (world.players[i].alive || comesBack(world.map))); // there nobody is out for good
    this.peopleOut = people ? 0 : this.peopleOut + 1;
    if ((world.over !== null && world.tick - world.over >= AFTER_END) || this.peopleOut >= AFTER_PEOPLE) this.finish();
    return true;
  }
}

const newSeat = () => ({ token: null, name: '', ws: null, joined: 0, profile: null, from: 0, paid: false, skill: 0, wins: 0, queue: [], credit: 0, ack: 0, silent: 0, bot: null, emoted: 0, ready: false, share: false, notes: null, tally: null, cameAt: 0 });
/** What is known of the match of one player until it is over: what it paid, the rewards they picked, how it stood when they left, and what was written down then. `from`: when it began for them. */
const newTally = (world, seat) => ({ seat, gold: 0, xp: 0, picks: [], left: null, entry: null, from: Math.max(0, seconds(world)), paid({ gold, xp }) { this.gold += gold; this.xp += xp; } });
/** A name for a bot in every seat, drawn by lot. */
function newCrew() {
  const names = [...BOT_NAMES];
  return Array.from({ length: SEATS }, () => names.splice(randomInt(names.length), 1)[0]);
}

/** Letters, digits and simple marks only, at most 14. */
export const cleanName = (name) => (typeof name === 'string' ? name.replace(/[^\p{L}\p{N} _.!-]/gu, '').trim().slice(0, 14).trim() : '');

/** Never trust the browser: only a message number, two of five directions, a dash (a: 1), and a place on the board to point at, shoot at (b: 1), with the seat of the rival they picked (g). */
export function readAct({ n, d, e = 0, a, b, g, x, y }) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isInteger(d) || d < 0 || d > 4 || !Number.isInteger(e) || e < 0 || e > 4) return null;
  const aim = Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) < 100 && Math.abs(y) < 100 ? { x, y } : null;
  return { n, input: { dir: d, also: e, dash: a === 1 ? 1 : 0, aim, target: Number.isInteger(g) && g >= 0 && g < 100 ? g : -1, fire: aim && b === 1 ? 1 : 0 } };
}
