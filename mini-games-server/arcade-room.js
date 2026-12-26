import { randomBytes, randomInt } from 'node:crypto';
import { createArcadeBot } from '../public/games/shared/arcade-bot.js';
import { DT, EMOTES, LEVELS, MAPS, POCKETS, SEATS, createWorld, pack, ranking, step } from '../public/games/shared/arcade.js';
import { cleanName } from './kart-room.js';

const EMPTY_MS = 30_000; // how long a room waits for someone to come back
const MAX_QUEUE = 4; // moves waiting beyond what a player may use; more means they run ahead, so skip some
const CATCH_UP = 3; // moves in one tick after a delay
const MAX_CREDIT = 15; // a player gets one move per tick and can save up this many
const SILENT = 30; // ticks without a message before a player is shown standing still
const STILL = { dir: 0, also: 0, bubble: 0, use: 0 };
const CHAT_LINES = 50; // what a newcomer can read back
const CHAT_BURST = 5; // lines in CHAT_MS
const CHAT_MS = 6000;
const EMOTE_MS = 700; // between two emotes of one player
const TYPING_MS = 1000;
const AFTER_END = Math.round(2 / DT);
const HURRY_AFTER = Math.round(1.5 / DT); // once every person is out, the bots finish the game at high speed
const HURRY = 16;
const AFTER_PEOPLE = Math.round(12 / DT); // and this is the longest anyone waits for that
const SLOT = [null, ...Object.keys(LEVELS), 'random']; // what the host gets with each click on a seat without a person, round and round
const BOT_NAMES = ['Biscuit', 'Bubbles', 'Drizzle', 'Fizz', 'Mochi', 'Noodle', 'Otter', 'Pebble', 'Pickle', 'Pogo', 'Puddle', 'Ripple', 'Splash', 'Squirt', 'Turnip', 'Waffle'];

/** Up to six players on one map. A bot plays for everyone who drops out during a game. */
export class ArcadeRoom {
  constructor({ code, send }) {
    Object.assign(this, {
      code, send, phase: 'lobby', map: 'town', bots: Array(SEATS).fill(null), crew: newCrew(), world: null, result: null, chat: [], joins: 0, sends: 0, version: 0, peopleOut: 0, emptyAt: Date.now(),
    });
    this.seats = Array.from({ length: SEATS }, newSeat);
  }

  /** Whoever has been here longest. */
  get host() {
    let host = -1;
    this.seats.forEach((s, i) => { if (s.ws && (host < 0 || s.joined < this.seats[host].joined)) host = i; });
    return host;
  }

  join(ws, { token, name, pocket }) {
    let seat = token ? this.seats.findIndex((s) => s.token === token) : -1;
    const back = seat >= 0;
    // An empty seat first. During a game, a bot's: then the newcomer plays on for it.
    if (!back) seat = this.seats.findIndex((s, i) => !s.token && (this.world ? this.bots[i] && this.world.players[i]?.alive : !this.bots[i]));
    if (seat < 0) seat = this.seats.findIndex((s) => !s.token);
    if (seat < 0) seat = this.seats.findIndex((s) => !s.ws); // take the place of someone who left
    if (seat < 0) return false;
    if (!back) this.seats[seat] = { ...newSeat(), bot: this.seats[seat].bot, token: randomBytes(16).toString('hex') };
    const s = this.seats[seat];
    const old = s.ws;
    this.joins += 1;
    Object.assign(s, { ws, joined: this.joins, name: cleanName(name) || `Player ${seat + 1}`, queue: [], ack: 0, silent: 0 });
    if (isPocket(pocket)) s.pocket = pocket;
    this.bots[seat] = null;
    ws.party = this;
    ws.seat = seat;
    this.emptyAt = null;
    if (old && old !== ws) old.close(4000, 'Opened in another window');
    this.send(ws, { t: 'arcadeRoom', code: this.code, seat, token: s.token });
    this.send(ws, { t: 'arcadeChat', lines: this.chat, all: true });
    if (this.world) this.send(ws, this.gridMessage());
    if (!back) this.say({ text: `${s.name} joined` });
    this.tellAll();
    return true;
  }

  leave(ws) {
    const s = this.seats[ws.seat];
    if (s.ws !== ws) return;
    s.ws = null;
    s.queue = [];
    this.say({ text: `${s.name} left` });
    if (this.phase === 'lobby') this.seats[ws.seat] = newSeat();
    if (this.host < 0) this.emptyAt = Date.now();
    this.tellAll();
  }

  onMessage(ws, msg) {
    const s = this.seats[ws.seat];
    if (s.ws !== ws) return;
    const leads = ws.seat === this.host && this.phase === 'lobby';
    if (msg.t === 'act') {
      const input = readAct(msg);
      if (input && s.queue.length < 60) s.queue.push(input);
    } else if (msg.t === 'chat') {
      this.onChat(ws, s, msg.text);
    } else if (msg.t === 'name') {
      s.name = cleanName(msg.name) || `Player ${ws.seat + 1}`;
      this.tellAll();
    } else if (msg.t === 'pocket' && isPocket(msg.pocket)) {
      s.pocket = msg.pocket;
      this.tellAll();
    } else if (msg.t === 'map' && leads && (msg.map === 'random' || Object.hasOwn(MAPS, String(msg.map)))) {
      this.map = msg.map;
      this.tellAll();
    } else if (msg.t === 'ready' && this.phase === 'lobby') {
      s.ready = msg.on === true;
      this.tellAll();
    } else if (msg.t === 'typing') {
      const now = Date.now();
      if (now - s.typed < TYPING_MS) return;
      s.typed = now;
      for (const o of this.seats) if (o.ws && o !== s) this.send(o.ws, { t: 'arcadeTyping', seat: ws.seat }, true);
    } else if (msg.t === 'emote' && this.world?.players[ws.seat] && Number.isInteger(msg.i) && EMOTES[msg.i]) {
      const now = Date.now();
      if (now - s.emoted < EMOTE_MS) return;
      s.emoted = now;
      this.toAll({ t: 'arcadeEmote', seat: ws.seat, i: msg.i }, true);
    } else if (msg.t === 'slot' && leads && Number.isInteger(msg.seat) && this.seats[msg.seat] && !this.seats[msg.seat].ws) {
      this.bots[msg.seat] = SLOT[SLOT.indexOf(this.bots[msg.seat]) + 1] ?? null;
      this.tellAll();
    } else if (msg.t === 'start' && leads && this.entries().filter(Boolean).length > 1) {
      this.start();
    }
  }

  onChat(ws, s, raw) {
    const text = cleanChat(raw);
    if (!text) return;
    const now = Date.now();
    s.chatted = s.chatted.filter((at) => now - at < CHAT_MS);
    if (s.chatted.length >= CHAT_BURST) {
      this.send(ws, { t: 'arcadeChat', lines: [{ text: 'You are writing too fast. Wait a moment.' }] });
      return;
    }
    s.chatted.push(now);
    this.say({ seat: ws.seat, name: s.name, text });
  }

  /** A line without a name is news from the room itself. */
  say(news) {
    const line = { ...news, at: Date.now() };
    this.chat.push(line);
    if (this.chat.length > CHAT_LINES) this.chat.shift();
    this.toAll({ t: 'arcadeChat', lines: [line] });
  }

  /** Who plays: 'person', 'bot' or null for each seat. */
  entries() { return this.seats.map((s, i) => (s.ws ? 'person' : this.bots[i] ? 'bot' : null)); }

  start() {
    const pockets = Object.keys(POCKETS);
    const maps = Object.keys(MAPS).filter((m) => m !== this.lastMap); // a surprise is never the same map twice in a row
    this.world = createWorld({
      map: this.map === 'random' ? maps[randomInt(maps.length)] : this.map,
      pockets: this.entries().map((who, i) => who && (who === 'person' ? this.seats[i].pocket : pockets[randomInt(pockets.length)])),
    });
    Object.assign(this, { phase: 'play', lastMap: this.world.map, result: null, version: 0, peopleOut: 0 });
    this.seats.forEach((s, i) => {
      const level = s.ws ? 'normal' : this.bots[i]; // a person's bot only plays if they leave
      const [low, high] = LEVELS[level]?.skill ?? [0, 1];
      Object.assign(s, { bot: createArcadeBot(low + Math.random() * (high - low)), queue: [], silent: 0, ready: false });
    });
    this.tellAll();
  }

  finish() {
    const order = ranking(this.world);
    const winner = order[1]?.place === 1 ? -1 : order[0].seat;
    if (winner >= 0) this.seats[winner].wins += 1;
    // Names go along, because a seat may be empty or taken by someone else a moment later.
    this.result = { winner, order: order.map((o) => ({ ...o, name: this.nameOf(o.seat) })) };
    Object.assign(this, { phase: 'lobby', world: null });
    this.say({ text: winner < 0 ? 'The game ended in a draw' : `${this.nameOf(winner)} won the game` });
    this.seats.forEach((s, i) => { if (!s.ws) this.seats[i] = newSeat(); });
    this.crew = newCrew(); // other bots for the next game
    this.tellAll();
  }

  nameOf(seat) { return this.seats[seat].ws ? this.seats[seat].name : this.crew[seat]; }

  tellAll() {
    const playing = this.world ? this.world.players.map((p) => !!p) : this.entries().map((e) => !!e);
    this.toAll({
      t: 'arcadeLobby', phase: this.phase, host: this.host, map: this.map, result: this.result,
      players: this.seats.map((s, i) => (s.ws || playing[i] ? { name: this.nameOf(i), bot: !s.ws, level: s.ws ? '' : this.bots[i] ?? '', pocket: s.ws ? s.pocket : '', ready: s.ready, wins: s.ws ? s.wins : 0 } : null)),
    });
  }

  toAll(msg, canSkip = false) { for (const s of this.seats) if (s.ws) this.send(s.ws, msg, canSkip); }

  gridMessage() { return { t: 'arcadeGrid', map: this.world.map, size: this.world.size, grid: this.world.grid.join('') }; }

  inputOf(s, i) {
    if (!s.ws) return s.bot?.(this.world, i) ?? null;
    // Every move counts exactly once, late or not, so the browser's own prediction stays right.
    s.credit = Math.min(MAX_CREDIT, s.credit + 1);
    while (s.queue.length > s.credit + MAX_QUEUE) { // skip, but never lose a press
      const skipped = s.queue.shift();
      s.queue[0].input.bubble ||= skipped.input.bubble;
      s.queue[0].input.use ||= skipped.input.use;
    }
    const next = s.queue.splice(0, Math.min(CATCH_UP, s.credit));
    if (next.length) {
      s.credit -= next.length;
      Object.assign(s, { ack: next.at(-1).n, silent: 0 });
      return next.map((m) => m.input);
    }
    s.silent += 1;
    return s.silent === SILENT ? STILL : null;
  }

  /** Returns false when the room can be thrown away. */
  tick(now) {
    if (this.emptyAt !== null) return now - this.emptyAt < EMPTY_MS;
    if (!this.world) return true;
    const { world } = this;
    const steps = this.peopleOut > HURRY_AFTER && world.over === null ? HURRY : 1;
    for (let n = 0; n < steps; n += 1) step(world, this.seats.map((s, i) => this.inputOf(s, i)));

    // Grid changes always go out; the rest may be skipped, because newer news follows.
    if (world.version !== this.version) {
      this.version = world.version;
      this.toAll(this.gridMessage());
    }
    this.sends += 1;
    if (this.sends % 2 === 0) this.toAll({ t: 'arcadeState', ...pack(world), acks: this.seats.map((s) => s.ack) }, true); // 30 a second

    const people = this.seats.some((s, i) => s.ws && world.players[i]?.alive);
    this.peopleOut = people ? 0 : this.peopleOut + 1;
    if ((world.over !== null && world.tick - world.over >= AFTER_END) || this.peopleOut >= AFTER_PEOPLE) this.finish();
    return true;
  }
}

const newSeat = () => ({ token: null, name: '', ws: null, joined: 0, pocket: 'shield', wins: 0, queue: [], credit: 0, ack: 0, silent: 0, bot: null, chatted: [], emoted: 0, typed: 0, ready: false });
/** A name for a bot in every seat, drawn by lot. */
function newCrew() {
  const names = [...BOT_NAMES];
  return Array.from({ length: SEATS }, () => names.splice(randomInt(names.length), 1)[0]);
}
const isPocket = (p) => typeof p === 'string' && Object.hasOwn(POCKETS, p);

/** One line of plain text, at most 140 characters. The page shows it as text, never as HTML. */
export const cleanChat = (text) => (typeof text === 'string' ? [...text.replace(/[\p{C}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()].slice(0, 140).join('') : '');

/** Never trust the browser: only a message number, two of five directions and yes/no buttons. */
export function readAct({ n, d, e = 0, b }) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isInteger(d) || d < 0 || d > 4 || !Number.isInteger(e) || e < 0 || e > 4 || !Number.isInteger(b)) return null;
  return { n, input: { dir: d, also: e, bubble: b & 1, use: (b >> 1) & 1 } };
}
