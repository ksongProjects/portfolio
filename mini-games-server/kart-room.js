import { randomBytes } from 'node:crypto';
import { createKartBot } from '../public/games/shared/kart-bot.js';
import { SEATS, createWorld, pack, raceTime, ranking, step } from '../public/games/shared/kart.js';

const EMPTY_MS = 30_000; // how long a room waits for someone to come back
const AFTER_WINNER = 25; // seconds the others get once someone has finished
const LONGEST_RACE = 300;
const MAX_QUEUE = 4; // drive messages waiting; more means the player runs ahead, so skip some

/** Up to eight players in one race. A bot drives every kart that has no player right now. */
export class KartRoom {
  constructor({ code, solo = false, send }) {
    Object.assign(this, { code, solo, send, world: null, phase: 'lobby', endsAt: null, order: null, sends: 0, emptyAt: Date.now() });
    this.seats = Array.from({ length: SEATS }, () => ({ token: null, name: '', ws: null, queue: [], ack: 0, bot: null }));
  }

  get host() { return this.seats.findIndex((s) => s.ws); }

  join(ws, { token, name }) {
    let seat = token ? this.seats.findIndex((s) => s.token === token) : -1;
    if (seat < 0 && this.solo && this.seats[0].token) return false;
    if (seat < 0) seat = this.seats.findIndex((s) => !s.token);
    if (seat < 0) seat = this.seats.findIndex((s) => !s.ws); // take the place of someone who left
    if (seat < 0) return false;
    const s = this.seats[seat];
    const old = s.ws;
    if (s.token !== token || !s.token) s.token = randomBytes(16).toString('hex');
    Object.assign(s, { ws, name: cleanName(name) || `Racer ${seat + 1}`, queue: [], ack: 0 });
    ws.party = this;
    ws.seat = seat;
    this.emptyAt = null;
    if (old && old !== ws) old.close(4000, 'Opened in another window');
    this.send(ws, { t: 'kartRoom', code: this.code, seat, token: s.token, solo: this.solo });
    if (this.solo && !this.world) this.start();
    this.tellAll();
    return true;
  }

  leave(ws) {
    const s = this.seats[ws.seat];
    if (s.ws !== ws) return;
    s.ws = null;
    s.queue = [];
    if (this.phase === 'lobby') Object.assign(s, { token: null, name: '' });
    if (this.host < 0) this.emptyAt = Date.now();
    this.tellAll();
  }

  onMessage(ws, msg) {
    if (msg.t === 'drive') {
      const input = readDrive(msg);
      const s = this.seats[ws.seat];
      if (input && s.queue.length < 60) s.queue.push(input);
    } else if (msg.t === 'name') {
      this.seats[ws.seat].name = cleanName(msg.name) || `Racer ${ws.seat + 1}`;
      this.tellAll();
    } else if (msg.t === 'start' && ws.seat === this.host && this.phase !== 'race') {
      this.start();
      this.tellAll();
    }
  }

  start() {
    this.world = createWorld();
    this.phase = 'race';
    this.endsAt = null;
    this.order = null;
    const skills = Array.from({ length: SEATS }, (_, i) => i / (SEATS - 1)).sort(() => Math.random() - 0.5);
    this.seats.forEach((s, i) => { s.bot = createKartBot(skills[i]); s.queue = []; });
  }

  tellAll() {
    const msg = {
      t: 'kartLobby', phase: this.phase, host: this.host, order: this.order,
      players: this.seats.map((s) => ({ name: s.ws ? s.name : '', bot: !s.ws })),
    };
    for (const s of this.seats) if (s.ws) this.send(s.ws, msg);
  }

  /** Returns false when the room can be thrown away. */
  tick(now) {
    if (this.emptyAt !== null) return now - this.emptyAt < EMPTY_MS;
    if (!this.world) return true;
    const t = raceTime(this.world);
    const inputs = this.seats.map((s, i) => {
      if (!s.ws || this.world.karts[i].finish) { // after the finish a bot takes the kart round
        const last = s.queue.at(-1);
        if (last) s.ack = last.n;
        s.queue = [];
        return s.bot(this.world, i, t);
      }
      while (s.queue.length > MAX_QUEUE) s.ack = s.queue.shift().n;
      const next = s.queue.shift();
      if (!next) return null; // late: keep doing what it did
      s.ack = next.n;
      return next.input;
    });
    step(this.world, inputs);

    if (this.phase === 'race') {
      const { karts } = this.world;
      if (this.endsAt === null && karts.some((k) => k.finish)) this.endsAt = t + AFTER_WINNER;
      const allIn = this.seats.every((s, i) => !s.ws || karts[i].finish);
      if (allIn || t > (this.endsAt ?? LONGEST_RACE)) {
        this.phase = 'done';
        this.order = ranking(this.world).map((seat) => ({ seat, time: Math.round(karts[seat].finish * 1000) / 1000 }));
        this.tellAll();
      }
    }

    this.sends += 1;
    if (this.sends % 2 === 0) { // 30 a second
      const state = {
        t: 'kartState', tick: this.world.tick, karts: pack(this.world), acks: this.seats.map((s) => s.ack),
        left: this.endsAt === null || this.phase !== 'race' ? null : Math.max(0, Math.ceil(this.endsAt - t)),
      };
      for (const s of this.seats) if (s.ws) this.send(s.ws, state, true);
    }
    return true;
  }
}

/** Letters, digits and simple marks only, at most 14. */
export const cleanName = (name) => (typeof name === 'string' ? name.replace(/[^\p{L}\p{N} _.!-]/gu, '').trim().slice(0, 14).trim() : '');

/** Never trust the browser: only a message number, steering between -1 and 1, and yes/no buttons. */
export function readDrive({ n, s, b }) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isFinite(s) || !Number.isInteger(b)) return null;
  return { n, input: { steer: Math.max(-1, Math.min(1, s)), gas: b & 1, brake: (b >> 1) & 1, slide: (b >> 2) & 1, nitro: (b >> 3) & 1 } };
}
