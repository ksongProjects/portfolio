// The line to the server: it gives the seed, takes every input, and keeps the leaderboard.
// If the line breaks, the climb goes on and the missing part is sent as soon as it is back.
import { findServer } from '../server-url.js';
import { VERSION } from '../shared/gladiator/data.js';
import { FRAMES_PER_MESSAGE, packFrames } from '../shared/gladiator/log.js';

const store = (key, value) => { try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch { /* storage may be off */ } return null; };
const LATE = 5000; // ms to wait for a seed before playing without a ranking

function playerKey() {
  let key = store('gladiator:key');
  if (!key) { key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); store('gladiator:key', key); }
  return key;
}
const key = playerKey();

export class Online {
  /** @param on { lost(why), top(list), ended(cleared) } */
  constructor(on) {
    Object.assign(this, { on, ws: null, id: null, ranked: false, live: false, waiting: null, tops: false });
    this.reset();
  }

  reset() { Object.assign(this, { outbox: [], next: 0, count: 0, frames: [] }); }

  async connect() {
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) return;
    let url = null;
    try { url = await findServer(); } catch { /* handled below */ }
    if (!url) { this.fail(); return; }
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) return;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      if (this.id && this.ranked) this.say({ t: 'climbBack', id: this.id });
      else if (this.waiting) this.ask();
      if (this.tops) this.askTop();
    };
    ws.onmessage = (e) => this.hear(JSON.parse(e.data));
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.live = false;
      this.fail();
      if (this.ranked && this.id) setTimeout(() => this.connect(), 2000);
    };
  }

  /** Nothing to wait for any more. */
  fail() {
    this.waiting?.('offline');
    if (this.tops) { this.tops = false; this.on.top(null); }
  }

  say(msg) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg)); }

  ask() { this.say({ t: 'climb', version: VERSION, name: this.name, player: key }); }

  /** Asks for a climb. Gives { seed, ranked, why }. Without a server the seed is made here and nothing is ranked. */
  start(name) {
    this.reset();
    Object.assign(this, { name, id: null, ranked: false, live: false });
    return new Promise((ok) => {
      const timer = setTimeout(() => this.waiting?.('offline'), LATE);
      this.waiting = (answer) => {
        this.waiting = null;
        clearTimeout(timer);
        if (typeof answer === 'object') { Object.assign(this, { id: answer.id, ranked: true, live: true }); ok({ seed: answer.seed, ranked: true }); } else ok({ seed: Math.floor(Math.random() * 2 ** 31), ranked: false, why: answer });
      };
      if (this.ws?.readyState === WebSocket.OPEN) this.ask();
      else this.connect();
    });
  }

  hear(msg) {
    if (msg.t === 'climbRun') {
      if (this.waiting) { this.waiting(msg); return; }
      if (msg.id !== this.id) return; // came too late, the climb already began without it
      this.outbox = this.outbox.filter((m) => m.at >= msg.got);
      this.next = 0;
      this.live = true;
    } else if (msg.t === 'climbOk') {
      const used = this.outbox.findIndex((m) => m.at >= msg.got);
      const done = used < 0 ? this.outbox.length : used;
      this.outbox.splice(0, done);
      this.next = Math.max(0, this.next - done);
    } else if (msg.t === 'climbNo') {
      if (this.waiting) this.waiting(msg.why);
      else { this.ranked = false; this.on.lost(msg.why); }
    } else if (msg.t === 'climbEnd') { this.id = null; this.outbox = []; this.next = 0; this.on.ended(msg.cleared); } else if (msg.t === 'climbTop') { this.tops = false; this.on.top(msg.list); } else if (msg.t === 'error') this.waiting?.('offline'); // a server from before the tower
  }

  frame(frame) {
    if (!this.ranked) return;
    this.frames.push(frame);
    if (this.frames.length >= FRAMES_PER_MESSAGE) this.flush();
  }

  flush() {
    if (!this.frames.length) return;
    this.outbox.push({ t: 'climbLog', at: this.count, f: packFrames(this.frames) });
    this.count += this.frames.length;
    this.frames = [];
  }

  /** @param sum the state of the climb just before the choice */
  choice(c, sum) {
    if (!this.ranked) return;
    this.flush();
    this.outbox.push({ t: 'climbLog', at: this.count, c, s: sum });
    this.count += 1;
  }

  /** Sends what is waiting, a little at a time. Call it every frame. */
  pump() {
    for (let n = 0; n < 3 && this.live && this.next < this.outbox.length; n += 1) { this.say(this.outbox[this.next]); this.next += 1; }
  }

  askTop() {
    this.tops = true;
    setTimeout(() => { if (this.tops) { this.tops = false; this.on.top(null); } }, LATE * 1.5);
    if (this.ws?.readyState === WebSocket.OPEN) this.say({ t: 'climbTop', player: key });
    else this.connect();
  }

  /** The player ends the climb. The floors so far stay on the leaderboard. */
  stop() { this.flush(); this.pump(); Object.assign(this, { ranked: false, id: null, live: false }); }
}
