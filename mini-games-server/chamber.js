// The Hydrochamber on the server: who may open it, and the results of those who may. The room itself runs on the phone, see rules/arcade-chamber.js.
// It takes two agreements, and each is asked for on its own: play data in general, and then this. One never counts as the other.
// Kept with the player is for each of them when they agreed and to which wording.
import { CHAMBER, CHAMBER_TERMS, DISTANCES, DUMMIES, STYLES, cleanBuild } from './rules/arcade-chamber.js';

const WORDING = /^[\w.-]{1,20}$/;
const MOST = 20; // results at once
/** Where the water came from. */
const WAYS = ['direct', 'splash', 'bounce', 'cluster', 'wake', 'downpour', 'belly', 'fountain', 'hail', 'cloud', 'ricochet', 'chain', 'trap'];

/** What is kept of the agreements of a player: { usage: { v, at }, chamber: { v, at } }, and each only if there is one. */
export function readConsent(saved) {
  const consent = {};
  for (const kind of ['usage', 'chamber']) {
    const { v, at } = saved?.[kind] ?? {};
    if (typeof v === 'string' && WORDING.test(v) && Number.isFinite(at)) consent[kind] = { v, at };
  }
  if (!consent.usage) delete consent.chamber; // never without the first one
  return consent;
}
/** A guest has signed in to a player they have already: what they said last counts. */
export function joinConsent(owner, guest) {
  const later = (kind) => [owner[kind], guest[kind]].filter(Boolean).sort((a, b) => b.at - a.at)[0];
  return readConsent({ usage: later('usage'), chamber: later('chamber') });
}
/** They share play data, in this wording. The day they first said so stays. Says if that is new. */
export function agreeUsage(profile, v, at) {
  if (typeof v !== 'string' || !WORDING.test(v) || profile.consent.usage?.v === v) return false;
  profile.consent = { ...profile.consent, usage: { v, at } };
  return true;
}
/** Why the Hydrochamber is shut for them: 'usage' or 'chamber' is the agreement that is missing, or ''. */
export const whyShut = ({ consent }) => (!consent.usage ? 'usage' : consent.chamber?.v !== CHAMBER_TERMS ? 'chamber' : '');

const number = (v, low, high) => (Number.isFinite(v) ? Math.round(Math.min(high, Math.max(low, v)) * 100) / 100 : null);
/** One result as it is kept, or null: { what, data }. Only what is listed here gets in. */
export function readResult(r) {
  if (!r || typeof r !== 'object') return null;
  const { by, dummy, distance, style, rules, build, version } = r;
  if (!['robot', 'hand'].includes(by) || !Object.hasOwn(DUMMIES, String(dummy)) || !Object.hasOwn(DISTANCES, String(distance)) || rules !== CHAMBER) return null;
  if (by === 'robot' && !Object.hasOwn(STYLES, String(style))) return null;
  const { gun, ammo, traits, finds, low } = cleanBuild(build);
  const from = Object.fromEntries(WAYS.flatMap((way) => { const n = number(r.from?.[way], 0, 1); return n ? [[way, n]] : []; }));
  return {
    what: `${by}/${dummy}/${distance}`,
    data: {
      gun, ammo, traits, finds: Object.fromEntries(Object.entries(finds).filter(([, n]) => n)), ...(low && { low }), ...(by === 'robot' && { style }), rules,
      ...(typeof version === 'string' && WORDING.test(version) && { version }),
      hearts: number(r.hearts, 0, 1000), soak: number(r.soak, 0, 1000), rate: number(r.rate, 0, 100), dps: number(r.dps, 0, 1000), burst: number(r.burst, 0, 1000),
      hit: number(r.hit, 0, 1), tank: number(r.tank, 0, 1000), slow: number(r.slow, 0, 1), secs: number(r.secs, 0, 3600), from,
    },
  };
}

export class Chamber {
  constructor({ profiles, stats, clock }) { Object.assign(this, { profiles, stats, clock }); }

  /**
   * POST { key }: may they go in? With `agree`, the wording they said yes to, they agree to the Hydrochamber. `withdraw: true` takes that back and deletes its results.
   * `results` is what was measured. `share` has to be true with all of it: that is the first agreement, and the app says it every time.
   * Answers with `no`, which says what is missing, and with when they agreed.
   */
  async answer({ key, share, agree, withdraw, results }) {
    const profile = await this.profiles.get(key);
    if (!profile) return null;
    if (withdraw === true) await this.leave(profile);
    else if (share !== true) return { ...this.page(profile), no: 'usage', kept: 0 };
    else if (agree !== undefined && whyShut(profile) !== 'usage' && agree === CHAMBER_TERMS && profile.consent.chamber?.v !== agree) {
      profile.consent = { ...profile.consent, chamber: { v: agree, at: this.clock() } };
      this.profiles.save(profile);
    }
    const page = this.page(profile);
    const good = page.no || !Array.isArray(results) ? [] : results.slice(0, MOST).map(readResult).filter(Boolean);
    for (const { what, data } of good) this.stats.add(profile.id, 'chamber', what, data);
    return { ...page, kept: good.length };
  }

  page(profile) { return { no: whyShut(profile), terms: CHAMBER_TERMS, since: profile.consent.chamber?.at ?? null }; }

  /** They share play data: the app says so with everything it sends. */
  share(profile, terms) { if (agreeUsage(profile, terms, this.clock())) this.profiles.save(profile); }

  /** No play data any more, and so no Hydrochamber either. Whoever calls this deletes the data. */
  stop(profile) {
    if (!profile.consent.usage) return;
    profile.consent = {};
    this.profiles.save(profile);
  }

  async leave(profile) {
    if (profile.consent.chamber) {
      profile.consent = { usage: profile.consent.usage };
      this.profiles.save(profile);
    }
    await this.stats.forget(profile.id, 'chamber');
  }
}
