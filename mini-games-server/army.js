import { randomInt, randomUUID } from 'node:crypto';
import { LAST_STOP, RULES, UNITS, cleanArmy, goesOut, growPrice, isOpen, isUnit, joinPrice, jobOf, toggleRest, whyNotGrow } from './rules/arcade-army.js';
import { payFor, replay, roundsWon } from './rules/arcade-army-run.js';

const later = () => new Promise((done) => { setImmediate(done); });

/**
 * The army of every player, and their jobs. A phone plays a job on its own: it gets a seed at the start, and sends in what the player did at the end.
 * The server then plays the job again from that. So points, times and gold are always what really happened, whatever an app says.
 * The army is a part of the profile, see arcade-profiles.js, and the best runs are kept with those of the weekly challenge, see accounts.js.
 */
export class Armies {
  constructor({ accounts, profiles, stats, signs }) { Object.assign(this, { accounts, profiles, stats, signs, turn: Promise.resolve(), ending: new Set() }); }

  isOpen(profile) { return (profile.story[LAST_STOP] ?? 0) >= 1; }

  /** Everything about the army of this player. */
  page(profile) {
    const { kinds, rests, won, run } = profile.army;
    return { open: this.isOpen(profile), gold: profile.gold, army: { kinds, rests, won }, run: run && { id: run.id, job: run.job } };
  }

  /** The lists of one job: most points, and least time of those who won. */
  async boards(profile, job) {
    const [points, time, best] = await Promise.all([this.accounts.armyBoard(profile.id, job, 'points', this.signs()), this.accounts.armyBoard(profile.id, job, 'ticks', this.signs()), this.accounts.armyBest(profile.id, job)]);
    return { job, points, time, best };
  }

  /** Takes on somebody new, or lets them grow. */
  grow(profile, id) {
    const { army } = profile;
    const no = whyNotGrow(army, profile.gold, id);
    if (no) return no;
    const level = army.kinds[id] ?? 0;
    profile.gold -= level ? growPrice(id, level) : joinPrice(id);
    army.kinds[id] = level + 1;
    this.profiles.save(profile);
    return '';
  }

  rest(profile, id) {
    if (!isUnit(id) || !toggleRest(profile.army, id)) return 'few';
    this.profiles.save(profile);
    return '';
  }

  /** A new job, with a seed that nobody can choose. The one before is over then, also when it never came to an end. `rules` are the newest numbers the app knows. */
  start(profile, job, rules) {
    if (!jobOf(job) || !isOpen(profile.army, job)) return null;
    const numbers = Number.isInteger(rules) ? Math.max(1, Math.min(RULES, rules)) : 1;
    const run = { id: randomUUID(), job, seed: randomInt(2 ** 31), army: goesOut(profile.army, numbers), rules: numbers };
    profile.army.run = run;
    this.profiles.save(profile);
    return run;
  }

  /** Plays a job again. One after the other, and in small steps, so that nobody in a match has to wait for it. */
  check(run, log) {
    const mine = this.turn.then(async () => {
      const steps = replay(run, log);
      for (;;) {
        const { done, value } = steps.next();
        if (done) return value;
        await later();
      }
    });
    this.turn = mine.catch(() => {});
    return mine;
  }

  /** What a job was worth. { no } if it is not the job we know of, or cannot have gone like this. */
  async end(profile, { id, log }, name, share) {
    const known = profile.army.run;
    if (!known || known.id !== id || this.ending.has(profile.id)) return { no: 'unknown' };
    this.ending.add(profile.id); // sent twice, because the first answer got lost: it only counts once
    try {
      const run = await this.check(known, log);
      if (!run) return { no: 'wrong' };
      if (profile.army.run !== known) return { no: 'unknown' };
      const { army } = profile;
      const { job } = known;
      const first = run.won && !army.won[job];
      const pay = payFor(run, first);
      const { gift } = jobOf(job);
      const result = { job, won: run.won, rounds: roundsWon(run), points: run.points, ticks: run.ticks, first, gift: '', thanks: 0, before: await this.accounts.armyBest(profile.id, job) };
      if (first) {
        if (army.kinds[gift]) { result.thanks = joinPrice(gift); pay.gold += result.thanks; } else { army.kinds[gift] = 1; result.gift = gift; }
      }
      if (run.points > 0) await this.accounts.saveArmyRun(profile.id, job, { name, points: run.points, rounds: result.rounds, ticks: run.won ? run.ticks : null }); // if this fails, the app can send it again
      if (run.won) army.won[job] = (army.won[job] ?? 0) + 1;
      army.run = null;
      const xp = profile.xp;
      this.profiles.pay(profile, pay);
      this.profiles.remember(profile, { what: `army/${job}`, won: run.won, rounds: result.rounds, points: run.points, secs: run.ticks / 20, gold: pay.gold, xp: pay.xp, finds: run.boons, units: run.units.filter((u) => u.x >= 0).map(({ kind, star }) => ({ kind, star, level: known.army[kind] })) });
      if (share) this.stats.add(profile.id, 'army', `${job}/${run.won ? 'won' : 'lost'}`, { rounds: result.rounds, points: run.points, secs: Math.round(run.ticks / 20), units: Object.keys(known.army).length, team: [...new Set(run.units.filter((u) => u.x >= 0).map((u) => u.kind))].sort().join(' '), finds: run.boons.join(' ') });
      return { ...result, pay, xp: [xp, profile.xp] };
    } finally { this.ending.delete(profile.id); }
  }
}

/** An army as it is kept, without what does not exist any more. `run` is the job that is going on. */
export function readArmy(saved) {
  const { run } = saved ?? {};
  const known = run && typeof run.id === 'string' && jobOf(run.job) && Number.isInteger(run.seed) && Object.keys(run.army ?? {}).every((id) => Object.hasOwn(UNITS, id));
  return { ...cleanArmy(saved), run: known ? run : null };
}
/** Two armies of one player become one: the higher level of everybody. */
export function joinArmies(to, from) {
  for (const [id, level] of Object.entries(from.kinds)) to.kinds[id] = Math.max(to.kinds[id] ?? 0, level);
  for (const [id, n] of Object.entries(from.won)) to.won[id] = Math.max(to.won[id] ?? 0, n);
  to.run ??= from.run;
}
