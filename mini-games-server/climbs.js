import { createHash, randomInt, randomUUID } from 'node:crypto';
import { Climb } from '../public/games/shared/gladiator/climb.js';
import { VERSION } from '../public/games/shared/gladiator/data.js';
import { DT } from '../public/games/shared/gladiator/fight.js';
import { Replay } from '../public/games/shared/gladiator/log.js';
import { cleanName } from './kart-room.js';

const MAX_CLIMBS = 300;
const HEAD_START = 6; // seconds a climb may run ahead of the clock before it counts as sped up
const ACK_EVERY = 600; // entries, about ten seconds

/**
 * Gladiator climbs. The game runs in the browser, so a parry never waits for the network. The server picks
 * the luck, gets every input, and plays the climb again. Only floors it has seen fall go on the leaderboard.
 */
export class Climbs {
  constructor({ board, send, keepMs = 10 * 60_000 }) {
    Object.assign(this, { board, send, keepMs, runs: new Map() });
  }

  /** Returns true if the message was about a climb. */
  onMessage(ws, msg) {
    if (msg.t === 'climb') this.start(ws, msg);
    else if (msg.t === 'climbBack') this.back(ws, msg);
    else if (msg.t === 'climbLog') this.log(ws, msg);
    else if (msg.t === 'climbTop') this.top(ws, msg);
    else return false;
    return true;
  }

  start(ws, { version, name, player }) {
    if (version !== VERSION) { this.send(ws, { t: 'climbNo', why: 'version' }); return; }
    this.leave(ws);
    if (this.runs.size >= MAX_CLIMBS) { this.send(ws, { t: 'climbNo', why: 'full' }); return; }
    const seed = randomInt(2 ** 31);
    const run = {
      id: randomUUID(), player: hash(player), name: cleanName(name) || 'Gladiator', replay: new Replay(new Climb(seed)),
      ws, startedAt: Date.now(), leftAt: null, saved: 0, acked: 0,
    };
    this.runs.set(run.id, run);
    ws.climb = run;
    this.send(ws, { t: 'climbRun', id: run.id, seed, got: 0 });
  }

  back(ws, { id }) {
    const run = this.runs.get(id);
    if (!run) { this.send(ws, { t: 'climbNo', why: 'gone' }); return; }
    if (run.ws && run.ws !== ws) { run.ws.climb = null; run.ws.close(4000, 'Opened in another window'); }
    Object.assign(run, { ws, leftAt: null });
    ws.climb = run;
    this.send(ws, { t: 'climbRun', id, seed: run.replay.climb.seed, got: run.replay.count });
  }

  leave(ws) {
    if (!ws.climb) return;
    Object.assign(ws.climb, { ws: null, leftAt: Date.now() });
    ws.climb = null;
  }

  log(ws, msg) {
    const run = ws.climb;
    if (!run) return;
    const { replay } = run;
    const { climb } = replay;
    replay.add(msg);
    const early = climb.ticks * DT > (Date.now() - run.startedAt) / 1000 + HEAD_START;
    if (replay.bad || early) {
      this.runs.delete(run.id);
      ws.climb = null;
      this.send(ws, { t: 'climbNo', why: 'rules' });
      return;
    }
    if (climb.cleared > run.saved) {
      run.saved = climb.cleared;
      this.board.save(entryOf(run));
      this.send(ws, { t: 'climbOk', got: replay.count, cleared: climb.cleared });
    } else if (replay.count - run.acked >= ACK_EVERY) {
      run.acked = replay.count;
      this.send(ws, { t: 'climbOk', got: replay.count, cleared: climb.cleared });
    }
    if (climb.phase !== 'dead') return;
    this.runs.delete(run.id);
    ws.climb = null;
    this.send(ws, { t: 'climbEnd', cleared: climb.cleared });
  }

  async top(ws, { player }) {
    if (ws.asking) return; // one question at a time
    ws.asking = true;
    try {
      this.send(ws, { t: 'climbTop', list: await this.board.top(hash(player)) });
    } catch (error) {
      console.error('Leaderboard:', error.message);
      this.send(ws, { t: 'climbTop', list: null });
    }
    ws.asking = false;
  }

  /** Forgets climbs whose player did not come back. Their floors are already saved. */
  sweep(now = Date.now()) {
    for (const run of this.runs.values()) if (run.leftAt !== null && now - run.leftAt > this.keepMs) this.runs.delete(run.id);
    this.board.retry();
  }
}

const entryOf = ({ id, player, name, replay: { climb } }) => ({ id, player, name, floor: climb.cleared, ticks: climb.ticks, weapon: climb.hero.weapon.id, version: VERSION });

/** The browser keeps a random key to know its own scores. Store only a fingerprint of it. */
const hash = (player) => createHash('sha256').update(typeof player === 'string' ? player.slice(0, 64) : randomUUID()).digest('hex');
