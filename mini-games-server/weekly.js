import { goalOf } from './rules/arcade-tale.js';
import { numberOf, routeOf, weekEnds, weekOf } from './rules/arcade-weekly-run.js';
import { fingerprint, isKey } from './arcade-profiles.js';
import { createBrowserSignIn } from './browser-sign-in.js';

/** The weekly challenge as the players see it, and their accounts. */
export class Weekly {
  constructor({ accounts, profiles, records, signIn, stats = null, browser = createBrowserSignIn(), clock = Date.now }) { Object.assign(this, { accounts, profiles, records, signIn, stats, browser, clock }); }

  /** Is there a way to sign in at all? Until then everybody is on the list. */
  get signs() { return !!(this.signIn.ways.google || this.signIn.ways.apple || this.browser.ways.length); }

  /** The stage with this number of this week, or null. */
  stage(no) { return routeOf(weekOf(this.clock())).find((s) => s.no === no) ?? null; }

  /** The first stage is open, and each other one after a win in the one before. */
  async open(player, stage) {
    if (stage.no === 1) return true;
    return !!player && (await this.accounts.runsOf(player, stage.week)).some((r) => r.stage === stage.no - 1 && r.won);
  }

  /** Everything the page of the challenge shows to this player; '' is somebody we do not know. */
  async page(player) {
    const week = weekOf(this.clock());
    const { accounts } = this;
    const [runs, total, providers, now, ever] = await Promise.all([
      player ? accounts.runsOf(player, week) : [], player ? accounts.total(player) : 0, player ? accounts.providersOf(player) : [],
      accounts.board(player, week, this.signs), accounts.board(player, null, this.signs),
    ]);
    return {
      week: numberOf(week), left: weekEnds(week) - this.clock(), kit: routeOf(week)[0].lend,
      stages: routeOf(week).map((s) => {
        const run = runs.find((r) => r.stage === s.no);
        return { no: s.no, name: s.name, map: s.map, goal: goalOf(s), events: [...new Set(s.events.map((e) => e.kind))], comers: comersOf(s), points: run?.points ?? 0, won: !!run?.won, open: s.no === 1 || runs.some((r) => r.stage === s.no - 1 && r.won) };
      }),
      points: runs.reduce((sum, r) => sum + r.points, 0), total, boards: { week: now, ever }, account: { providers, ways: this.signIn.ways, browser: this.browser.ways },
    };
  }

  /**
   * Ties an account to the player of this key. If the account has a player already, from another phone, this key becomes theirs,
   * and what a guest had here is added: the higher of the two everywhere, so nobody loses anything and nothing counts twice.
   * The app sends the ticket of a sign-in in the browser; app 1.0.13 and older send a token of the provider.
   * Returns '' or why not: 'token' or 'other', when this player has another account of that provider.
   */
  async join(key, { provider: from, token, ticket }) {
    const { provider, sub } = (ticket ? this.browser.redeem(key, ticket) : { provider: from, sub: await this.signIn.check(from, token) }) ?? {};
    if (!sub) return 'token';
    const own = fingerprint(key);
    const { accounts, profiles } = this;
    const player = await accounts.playerOf(own);
    const account = fingerprint(`${provider}:${sub}`);
    const mine = await accounts.providersOf(player);
    if (!await accounts.find(account)) {
      if (mine.includes(provider)) return 'other';
      await accounts.bind(account, provider, player); // two phones at once: the first one wins
    }
    const owner = await accounts.find(account);
    if (owner === player) return '';
    if (!mine.length) {
      await profiles.merge(player, owner);
      await profiles.relabel(player, owner);
      await accounts.moveRuns(player, owner);
      await this.stats?.move(player, owner).catch((error) => console.error('Play data:', error.message)); // signing in matters more
    }
    await accounts.point(own, owner);
    profiles.moved(own);
    if (!mine.length) await profiles.remove(player);
    return '';
  }

  /** Deletes everything we have about this player, on every phone. */
  async remove(key) {
    const player = await this.accounts.playerOf(fingerprint(key));
    await this.profiles.relabel(player); // first of all: if it fails they can try again
    await this.records.forget(player);
    await this.stats?.forget(player);
    await this.accounts.forget(player);
    this.profiles.moved();
    await this.profiles.remove(player);
  }

  /** Who this key belongs to, or ''. */
  playerOf(key) { return isKey(key) ? this.accounts.playerOf(fingerprint(key)) : ''; }
}

/** Who comes in a stage, each once. */
const comersOf = (s) => [...new Set([...s.waves.join(' ').split(' ').map((w) => w.split(/[*^]/)[0]), ...(s.goal.what ? [s.goal.what] : []), ...(s.goal.kind === 'hunt' ? ['runner'] : [])])];
