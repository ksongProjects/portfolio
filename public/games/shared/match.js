// One Recoil match between two seats: which round, who is ahead.
import { DT, RECOIL, createWorld, idleInput, round1, round2, step, zoneRadius } from './sim.js';

const MAX_DRAWS = 3;
const SECONDS = { intro: 4.5, countdown: 1.5, roundEnd: 1.8 };

export class Match {
  constructor(random = Math.random) {
    this.random = random;
    this.winner = null;
    this.forfeited = false;
    this.inputs = [idleInput(), idleInput()];
    this.events = [];
    this.roundScore = [0, 0];
    this.round = 0;
    this.draws = 0;
    this.startRound('intro');
  }

  startRound(phase) {
    this.world = createWorld();
    this.last = null;
    this.coin = false;
    this.setPhase(phase);
  }

  setPhase(phase) {
    this.phase = phase;
    this.timer = SECONDS[phase] ?? 0;
  }

  /** Remembers a press until the next tick, so a very quick click still counts. */
  setInput(seat, { aim, held }) {
    const input = this.inputs[seat];
    if (held && !input.held) input.press = true;
    Object.assign(input, { aim, held });
  }

  tick() {
    if (this.phase === 'play') {
      step(this.world, this.inputs);
      this.events.push(...this.world.events.splice(0));
      if (this.world.result !== null) this.endRound();
    } else if (this.phase !== 'matchEnd') {
      this.timer -= DT;
      if (this.timer <= 0) this.nextPhase();
    }
    for (const input of this.inputs) input.press = false;
  }

  endRound() {
    let result = this.world.result;
    if (result === 'draw') {
      this.draws += 1;
      // Two idle players could draw forever, so luck decides in the end.
      if (this.draws >= MAX_DRAWS) {
        result = this.random() < 0.5 ? 0 : 1;
        this.coin = true;
      }
    }
    this.last = result;
    if (result !== 'draw') {
      this.draws = 0;
      this.roundScore[result] += 1;
    }
    this.setPhase('roundEnd');
  }

  nextPhase() {
    if (this.phase !== 'roundEnd') { this.setPhase('play'); return; }
    const winner = this.roundScore.indexOf(RECOIL.roundsToWin);
    if (winner >= 0) { this.finish(winner); return; }
    if (this.last !== 'draw') this.round += 1;
    this.startRound('countdown');
  }

  finish(winner) {
    this.winner = winner;
    this.setPhase('matchEnd');
  }

  forfeit(seat) {
    if (this.phase === 'matchEnd') return;
    this.forfeited = true;
    this.finish(1 - seat);
  }

  /** What the players see. Takes the events since the last call. */
  snapshot() {
    const w = this.world;
    return {
      phase: this.phase,
      timer: round2(Math.max(0, this.timer)),
      roundScore: this.roundScore,
      round: this.round + 1,
      last: this.last,
      coin: this.coin,
      winner: this.winner,
      forfeited: this.forfeited,
      events: this.events.splice(0),
      zone: round1(zoneRadius(w.t)),
      players: w.players.map((p) => ({
        x: round1(p.x), y: round1(p.y), aim: round2(p.aim), hp: p.hp, ammo: p.ammo,
        reload: round2(Math.min(1, p.sinceShot / RECOIL.reload)), outside: p.outside > 0, alive: p.alive,
      })),
      bullets: w.bullets.map((b) => ({ id: b.id, s: b.s, x: round1(b.x), y: round1(b.y) })),
    };
  }
}
