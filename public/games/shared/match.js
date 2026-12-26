// One match between two seats: which game, which round, who is ahead.
import { DT, GAMES, createWorld, idleInput, round1, round2, step, zoneRadius } from './sim.js';

export const MODES = ['all', ...Object.keys(GAMES)];
const MAX_DRAWS = 3;
const SECONDS = { intro: 4.5, countdown: 1.5, roundEnd: 1.8, gameEnd: 2.5 };

export class Match {
  constructor(mode, random = Math.random) {
    this.random = random;
    this.games = mode === 'all' ? shuffle(Object.keys(GAMES), random) : [mode];
    this.gamesToWin = mode === 'all' ? 3 : 1;
    this.gameScore = [0, 0];
    this.gameIndex = 0;
    this.winner = null;
    this.forfeited = false;
    this.inputs = [idleInput(), idleInput()];
    this.events = [];
    this.startGame();
  }

  get game() { return this.games[this.gameIndex]; }

  startGame() {
    this.roundScore = [0, 0];
    this.round = 0;
    this.draws = 0;
    this.recordings = [];
    this.startRound('intro');
  }

  startRound(phase) {
    this.world = createWorld(this.game, this.round, this.recordings);
    this.last = null;
    this.coin = false;
    this.setPhase(phase);
  }

  setPhase(phase) {
    this.phase = phase;
    this.timer = SECONDS[phase] ?? 0;
  }

  /** Remembers a press until the next tick, so a very quick click still counts. */
  setInput(seat, { aim, held, mx, my }) {
    const input = this.inputs[seat];
    if (held && !input.held) input.press = true;
    Object.assign(input, { aim, held, mx, my });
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
      if (this.game === 'echo') {
        this.world.frames.forEach((frames, seat) => this.recordings.push({ seat, frames }));
      }
    }
    this.setPhase('roundEnd');
  }

  nextPhase() {
    if (this.phase === 'intro' || this.phase === 'countdown') {
      this.setPhase('play');
    } else if (this.phase === 'roundEnd') {
      const winner = this.roundScore.indexOf(GAMES[this.game].roundsToWin);
      if (winner < 0) {
        if (this.last !== 'draw') this.round += 1;
        this.startRound('countdown');
        return;
      }
      this.last = winner;
      this.gameScore[winner] += 1;
      if (this.gameScore[winner] >= this.gamesToWin) this.finish(winner);
      else this.setPhase('gameEnd');
    } else if (this.phase === 'gameEnd') {
      this.gameIndex += 1;
      this.startGame();
    }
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
      game: this.game,
      gameNumber: this.gameIndex + 1,
      gamesToWin: this.gamesToWin,
      gameScore: this.gameScore,
      roundScore: this.roundScore,
      round: this.round + 1,
      last: this.last,
      coin: this.coin,
      winner: this.winner,
      forfeited: this.forfeited,
      events: this.events.splice(0),
      zone: round1(zoneRadius(this.game, w.t)),
      players: w.players.map((p) => ({
        x: round1(p.x), y: round1(p.y), aim: round2(p.aim), hp: p.hp, ammo: p.ammo,
        reload: round2(Math.min(1, p.sinceShot / (GAMES[this.game].reload ?? 1))),
        charge: p.charging ? round2(p.charge) : 0, outside: p.outside > 0, alive: p.alive,
        swing: p.swing > 0, energy: round2(p.energy),
      })),
      ghosts: w.ghosts.map((o) => ({ s: o.seat, x: o.x, y: o.y, aim: o.aim, alive: o.alive })),
      ...(this.game === 'trails' && { trails: this.trailParts() }),
      bullets: w.ball ? [{ id: 0, s: 1 - w.ball.target, x: round1(w.ball.x), y: round1(w.ball.y), r: GAMES.deflect.ball.radius }] : w.bullets.map((b) => ({ id: b.id, s: b.s, x: round1(b.x), y: round1(b.y), ghost: b.ghost })),
    };
  }

  /** Trails grow long, so send only the newest points, and all of them once a second. */
  trailParts() {
    this.sent = ((this.sent ?? -1) + 1) % 30;
    return this.world.players.map(({ trail }) => {
      const from = this.sent === 0 ? 0 : Math.max(0, trail.length - 12);
      return { from, points: trail.slice(from) };
    });
  }
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
