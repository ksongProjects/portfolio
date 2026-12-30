import { createHash, timingSafeEqual } from 'node:crypto';
import { MODES } from './rules/arcade.js';
import { UNITS, jobOf } from './rules/arcade-army.js';
import { DISTANCES, DUMMIES, STYLES } from './rules/arcade-chamber.js';
import { AMMO, GUNS, PERKS, TRAITS } from './rules/arcade-gear.js';
import { LOOKS, OUTFITS } from './rules/arcade-looks.js';
import { STORY } from './rules/arcade-story.js';
import { STOPS } from './rules/arcade-tale.js';
import { KINDS, TREATS, VARIANTS } from './rules/arcade-waves.js';

const RANGES = [1, 7, 30, 90];
const SHORTEST = 16; // letters in the password
const TRIES = 10; // wrong ones from one address, and ten times as many from all of them
const TRIES_MS = 15 * 60_000;
const FRESH_MS = 30_000; // so that a reload does not count everything again

/**
 * The page with the play data, for us alone: `/stats`, with any name and the password of the server setting STATS_PASSWORD.
 * Without one that is long enough there is no such page. It has no script, and everything from players is escaped.
 */
export function createStatsPage({ stats, password = '', clock = Date.now }) {
  const digest = (text) => createHash('sha256').update(text).digest();
  const right = password.length >= SHORTEST ? digest(password) : null;
  let wrong = []; // { ip, at }
  const made = new Map(); // days: { at, page }

  return async (req, res, ip) => {
    const answer = (status, body, more = {}) => res.writeHead(status, {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", ...more,
    }).end(body);
    if (!right) { answer(404, 'Not found'); return; }
    if (req.method !== 'GET') { answer(405, ''); return; }
    const now = clock();
    wrong = wrong.filter((w) => now - w.at < TRIES_MS);
    if (wrong.length >= TRIES * 10 || wrong.filter((w) => w.ip === ip).length >= TRIES) { answer(429, 'Too many wrong passwords. Try again in 15 minutes.'); return; }
    const [, code] = /^Basic ([\w+/=]+)$/i.exec(req.headers.authorization ?? '') ?? [];
    const said = code ? Buffer.from(code, 'base64').toString('utf8') : '';
    if (!timingSafeEqual(digest(said.slice(said.indexOf(':') + 1)), right)) {
      if (code) wrong.push({ ip, at: now });
      answer(401, 'This page needs the password.', { 'www-authenticate': 'Basic realm="Puddle Kings stats", charset="UTF-8"' });
      return;
    }
    const asked = Number(new URL(req.url, 'http://x').searchParams.get('days'));
    const days = RANGES.includes(asked) ? asked : 7;
    try {
      const known = made.get(days);
      if (known && now - known.at < FRESH_MS) { answer(200, known.page); return; }
      const found = await stats.report(days);
      const page = found ? pageOf(found) : '<!doctype html><title>Stats</title><p>The stats need a database: set DATABASE_URL.</p>';
      made.set(days, { at: now, page });
      answer(200, page);
    } catch (error) {
      console.error('/stats:', error.message);
      answer(503, 'The database does not answer right now. Try again in a moment.');
    }
  };
}

// ---------- words ----------

const safe = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const count = (n) => Math.round(n ?? 0).toLocaleString('en');
const part = (n) => (n === null || n === undefined ? '–' : `${Math.round(n * 100)}%`);
const time = (s) => (s === null || s === undefined ? '–' : s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
const decimal = (n, unit = '') => (n === null || n === undefined ? '–' : `${Math.round(n * 10) / 10}${unit}`);

const THINGS = { ...GUNS, ...AMMO, ...PERKS, ...TRAITS, ...LOOKS, ...OUTFITS, ...TREATS };
const thing = (id) => THINGS[id]?.name ?? id;
const FOES = { rival: 'Another player or a bot', self: 'Their own water bomb', map: 'The map: rain, flood or cold water' };
/** Some bosses are there twice, once for a duel. */
const foe = (id) => { const name = FOES[id] ?? KINDS[id]?.name ?? id; return Object.values(KINDS).filter((k) => k.name === name).length > 1 ? `${name} (${id})` : name; };
const DID = { pack: 'Crystal pack', buy: 'Buy', look: 'Hat', level: 'Buy level', learn: 'Learn', equip: 'Take or remove', wear: 'Wear', dress: 'Wear', forget: 'Give all points back' };
const WHY = { out: 'knocked out', friend: 'friend was lost', late: 'out of time' };
/** 'tale/a3' is stop 3 of the first chapter, and so on. */
function named(what) {
  const [mode, id = ''] = String(what).split('/');
  if (mode === 'tale') { const s = STOPS.find((o) => o.id === id); return s ? `Story ${s.chapter + 1}-${s.no}: ${s.name}` : id ? what : 'Story'; }
  if (mode === 'story') { const at = STORY.findIndex((o) => o.id === id); return at >= 0 ? `Dust Gang ${at + 1}: ${STORY[at].name}` : 'Dust Gang levels'; }
  if (mode === 'weekly') { const [week, stage] = id.split('-'); return id ? `Weekly challenge ${week}, stage ${stage}` : 'Weekly challenge'; }
  if (mode === 'army') return jobOf(id)?.name ?? 'Army';
  if (mode === 'unit') return `Unit: ${UNITS[id]?.name ?? id}`;
  if (mode === 'waves') return VARIANTS[id]?.name ?? 'Wave mode';
  if (mode === 'queue') return `Quick match: ${MODES[id]?.name ?? id}`;
  if (mode === 'room') return `Custom game: ${MODES[id]?.name ?? id}`;
  if (mode === 'day') return `Daily reward ${id}`;
  if (DID[mode]) return mode === 'level' ? `Buy level ${id}` : id ? `${DID[mode]}: ${thing(id)}` : DID[mode];
  return what;
}

// ---------- pictures ----------

/** One bar for each day or hour. The number shows when you point at it or tap it, and the table below has them all. */
function columns(title, rows, label, value) {
  const most = Math.max(1, ...rows.map(value));
  const top = most <= 4 ? most : Math.ceil(most / 2) * 2;
  const step = Math.ceil(rows.length / 8);
  return `<figure><figcaption>${safe(title)}</figcaption><div class="plot"><div class="grid"><span>${count(top)}</span><span>${top % 2 ? '' : count(top / 2)}</span><span>0</span></div><div class="cols">${rows.map((r, i) => `<div class="col" tabindex="0"><i style="height:${(value(r) / top) * 100}%"></i><b>${safe(label(r))}: ${count(value(r))}</b>${i % step === 0 ? `<em>${safe(label(r))}</em>` : ''}</div>`).join('')}</div></div>
<details><summary>As a table</summary><table><tr><th>When</th><th class="n">${safe(title)}</th></tr>${rows.map((r) => `<tr><td>${safe(label(r))}</td><td class="n">${count(value(r))}</td></tr>`).join('')}</table></details></figure>`;
}

/** `cells`: [title, value of a row as text, and for one with a bar: its length from 0 to 1]. The first column is the name. */
function table(title, note, rows, cells) {
  if (!rows.length) return `<section><h2>${safe(title)}</h2><p class="note">Nothing yet.</p></section>`;
  return `<section><h2>${safe(title)}</h2>${note ? `<p class="note">${safe(note)}</p>` : ''}<div class="wide"><table><tr>${cells.map(([head], i) => `<th${i ? ' class="n"' : ''}>${safe(head)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${cells.map(([, show, long], i) => `<td${i ? ' class="n"' : ''}>${safe(show(r))}${long ? `<span class="bar"><i style="width:${Math.max(0, Math.min(1, long(r) || 0)) * 100}%"></i></span>` : ''}</td>`).join('')}</tr>`).join('')}</table></div></section>`;
}
const share = (rows, key) => { const most = Math.max(1, ...rows.map((r) => r[key])); return (r) => r[key] / most; };

/** What was measured in the Hydrochamber, for the balance of weapons and upgrades. */
function chamberOf({ chamber, builds, hands, tested }) {
  const two = (n) => (n === null || n === undefined ? '–' : (Math.round(n * 100) / 100).toFixed(2));
  const where = (r) => `${DUMMIES[r.dummy]?.name ?? r.dummy}, ${(DISTANCES[r.distance]?.name ?? r.distance ?? '').toLowerCase()}`;
  const parts = (r) => [...r.ammo.map(thing), ...Object.entries(r.finds).map(([id, n]) => `${id === 'shoes' ? 'Quick Shoes' : thing(id)}${n > 1 ? ` ×${n}` : ''}`), ...(r.traits.length ? [`${r.traits.length} traits: ${r.traits.filter((id) => TRAITS[id]?.big).map(thing).join(', ') || 'small ones only'}`] : [])].join(', ') || 'nothing in it';
  const players = ['Players', (r) => count(r.players)];
  return `${table('Hydrochamber: weapons', 'Measured by the robot, on average over all builds that players tried. Hearts a second are over a minute, with reloading. The bar compares weapons on all dummies.', chamber, [['Dummy and distance', where], ['Weapon', (r) => thing(r.gun)], ['Hearts a second', (r) => two(r.dps), share(chamber, 'dps')], ['Time to soak', (r) => (r.soak === null ? '–' : `${two(r.soak)} s`)], ['Best 2 seconds', (r) => two(r.burst)], ['Shots a second', (r) => two(r.rate)], ['Hearts per tank', (r) => two(r.tank)], ['Hit', (r) => part(r.hit)], ['Slowed', (r) => part(r.slow)], ['Measured', (r) => count(r.count)], players])}
${table('Hydrochamber: strongest builds', 'The same build always gets the same result, so “measured” only says how often it was looked at.', builds, [['Build', (r) => `${thing(r.gun)}: ${parts(r)}`], ['On', where], ['Robot', (r) => STYLES[r.style]?.name ?? r.style], ['Hearts a second', (r) => two(r.dps), share(builds, 'dps')], ['Time to soak', (r) => (r.soak === null ? '–' : `${two(r.soak)} s`)], ['Measured', (r) => count(r.count)], players])}
${table('Hydrochamber: by hand', 'What players reach with their thumbs, next to the robot with the same weapon. A big gap means that a weapon is hard to use.', hands, [['Weapon and dummy', (r) => `${thing(r.gun)}, ${DUMMIES[r.dummy]?.name ?? r.dummy}`], ['Hit', (r) => part(r.hit), (r) => r.hit], ['Robot', (r) => part(r.robot)], ['Hearts a second', (r) => two(r.dps)], ['Robot', (r) => two(r.best)], ['Tries', (r) => count(r.count)], players])}
${table('Hydrochamber: what they try', '', tested, [['What', (r) => `${r.sort}: ${r.name === 'shoes' ? 'Quick Shoes' : thing(r.name)}`], ['Times', (r) => count(r.count), share(tested, 'count')], players])}`;
}

function pageOf(f) {
  const { sums: s, range } = f;
  const when = (at, zone = 'America/Vancouver') => new Date(at).toLocaleString('en-CA', { timeZone: zone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const short = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const tile = (name, value, more = '') => `<div class="tile"><span>${safe(name)}</span><strong>${safe(value)}</strong><small>${safe(more)}</small></div>`;
  const next = f.back.find((b) => b.after === 1);
  const levels = f.levels.map((l) => ({ ...l, won: l.wins / l.tries }));
  const story = STOPS.map((stop) => f.levels.find((l) => l.name === `tale/${stop.id}`)).filter(Boolean);
  const gear = (sort) => f.gear.filter((g) => g.sort === sort);
  const people = (sort) => f.phones.filter((p) => p.sort === sort);
  const players = ['Players', (r) => count(r.players)];
  const gears = (title, sort) => table(title, '', gear(sort), [['Name', (r) => thing(r.name)], ['Matches', (r) => count(r.matches), share(gear(sort), 'matches')], players, ['Won', (r) => part(r.won)]]);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Puddle Kings stats</title><style>${STYLE}</style></head><body><main>
<header><h1>Puddle Kings stats</h1><nav>${RANGES.map((d) => `<a href="/stats?days=${d}"${d === range ? ' aria-current="page"' : ''}>${d === 1 ? '24 hours' : `${d} days`}</a>`).join('')}</nav>
<p class="note">Only players who agreed to share play data. Times are in Vancouver. Made ${safe(when(f.now))}.</p></header>
<div class="tiles">${tile('Players', count(s.players), `${count(s.fresh)} new`)}${tile('Matches', count(s.matches), s.players ? `${decimal(s.matches / s.players)} per player` : '')}${tile('Time in matches', time(s.played), s.players ? `${time(s.played / s.players)} per player` : '')}${tile('Visits', count(s.visits), s.visits ? `${time(s.used / s.visits)} each` : '')}${tile('Back the next day or later', next?.players ? part(next.back / next.players) : '–', next ? `${count(next.back)} of ${count(next.players)} players` : '')}</div>
${range > 1 ? `<div class="pair">${columns('Players per day', f.days, (d) => short(d.day), (d) => d.players)}${columns('Matches per day', f.days, (d) => short(d.day), (d) => d.matches)}</div>` : ''}
<div class="pair">${columns('Matches by hour of the day', f.hours, (h) => `${h.hour}:00`, (h) => h.matches)}</div>
${table('What players like most', 'Many matches for each player, and few left in the middle, mean that they like it.', f.modes, [['Mode', (r) => named(r.name)], ['Matches', (r) => count(r.matches), share(f.modes, 'matches')], players, ['Each', (r) => decimal(r.matches / r.players)], ['Time', (r) => time(r.secs)], ['Won', (r) => part(r.won)], ['Left early', (r) => part(r.quit)]])}
${table('Hardest levels first', 'With only a few tries, the order can still change a lot.', levels, [['Level', (r) => named(r.name)], ['Won', (r) => part(r.won), (r) => r.won], ['Tries', (r) => count(r.tries)], players, ['Tries for a win', (r) => (r.wins ? decimal(r.tries / r.wins) : '–')], ['Left early', (r) => part(r.quits / r.tries)], ['Time', (r) => time(r.secs)], ['Hearts lost', (r) => decimal(r.lost)], ['Most often lost by', (r) => WHY[r.why] ?? '–']])}
${table('How far they get in the story', 'Players who tried a stop in these days, and who won it.', story, [['Stop', (r) => named(r.name)], ['Tried', (r) => count(r.players), share(story, 'players')], ['Won it', (r) => count(r.winners)], ['Never won it', (r) => count(r.players - r.winners)]])}
${table('Where players stopped', 'The last match of those who have not been back for 3 days.', f.stopped, [['Last match', (r) => named(r.name)], ['Players', (r) => count(r.players), share(f.stopped, 'players')], ['Had won it', (r) => count(r.won)], ['Had left early', (r) => count(r.quit)]])}
${table('Coming back', '', f.back, [['After', (r) => (r.after === 1 ? '1 day or more' : `${r.after} days or more`)], ['Came back', (r) => part(r.back / r.players), (r) => r.back / r.players], ['Players', (r) => `${count(r.back)} of ${count(r.players)}`]])}
${table('Who knocks players out', '', f.foes, [['By', (r) => foe(r.name)], ['Times', (r) => count(r.count), share(f.foes, 'count')], players])}
${gears('Weapons', 'weapon')}${gears('Upgrades', 'upgrade')}${gears('Traits', 'trait')}${gears('Hats', 'hat')}${gears('Outfits', 'outfit')}${gears('Rewards picked between waves', 'reward picked')}
${table('Shop and gear', 'The columns after “Done” count taps on things that players could not have yet: what they wish for.', f.shop, [['What', (r) => named(r.name)], ['Done', (r) => count(r.done), share(f.shop, 'done')], ['Too expensive', (r) => count(r.poor)], ['Level too low', (r) => count(r.young)], ['Not on sale yet', (r) => count(r.soon)], players])}
${table('Wave mode', '', f.waves, [['Variant', (r) => named(r.name)], ['Runs', (r) => count(r.runs)], ['Waves, on average', (r) => decimal(r.wave)], ['Most waves', (r) => count(r.best)], ['Left early', (r) => part(r.quit)]])}
${table('Jobs of the army', '', f.jobs, [['Job', (r) => named(`army/${r.name}`)], ['Tries', (r) => count(r.tries), share(f.jobs, 'tries')], players, ['Won', (r) => part(r.won)], ['Rounds, on average', (r) => decimal(r.rounds)], ['Fighting', (r) => time(r.secs)]])}
${table('Units on the field at the end of a job', '', f.units, [['Unit', (r) => UNITS[r.name]?.name ?? r.name], ['Jobs', (r) => count(r.tries), share(f.units, 'tries')], players, ['Won', (r) => part(r.won)]])}
${chamberOf(f)}
${table('Waiting for a quick match', '', f.waits, [['Mode', (r) => named(r.name)], ['Times', (r) => count(r.count)], ['Waited', (r) => time(r.secs)], ['Got a match', (r) => part(r.got)]])}
${table('Screens', '', f.pages, [['Screen', (r) => r.name], ['Opened', (r) => count(r.count), share(f.pages, 'count')], players, ['Stayed', (r) => time(r.secs)]])}
${table('Clips', '', f.clips, [['Clip', (r) => r.name], ['Skipped', (r) => part(r.skipped), (r) => r.skipped], ['Shown', (r) => count(r.count)], ['Watched', (r) => time(r.secs)]])}
${table('Buttons', '', f.taps, [['Button', (r) => r.name], ['Taps', (r) => count(r.count), share(f.taps, 'count')], players])}
${table('How smooth it runs, slowest first', 'Pictures a second in a match. “Lowest” is the worst second of a match, on average.', f.smooth, [['Phone', (r) => r.phone], ['Version', (r) => r.version], ['Pictures', (r) => decimal(r.fps), (r) => r.fps / (r.hz || 60)], ['Lowest', (r) => decimal(r.low)], ['Screen', (r) => decimal(r.hz, ' Hz')], ['Server answers in', (r) => decimal(r.ping, ' ms')], ['Matches', (r) => count(r.matches)]])}
${table('Errors and lost connections', '', f.errors, [['What', (r) => `${r.what}${r.text ? `: ${r.text}` : ''}`], ['Version', (r) => r.version || '–'], ['Times', (r) => count(r.count)], players, ['Last', (r) => when(r.at)]])}
<div class="pair">${[['os', 'System'], ['phone', 'Phones'], ['version', 'App version'], ['language', 'Language'], ['zone', 'Time zone']].map(([sort, title]) => table(title, '', people(sort), [['Name', (r) => r.name], ['Players', (r) => count(r.players), share(people(sort), 'players')]])).join('')}</div>
${table('Settings they changed', '', f.settings, [['Setting', (r) => r.name], ['Now', (r) => r.value], players])}
${table('All months', 'These sums stay when the single events are deleted after 90 days.', f.months, [['Month', (r) => r.month], ['Matches', (r) => count(r.matches), share(f.months, 'matches')], ['Time', (r) => time(r.secs)], ['Most players on one day', (r) => count(r.players)]])}
${table('The newest events', `${count(s.kept)} are kept${s.oldest ? `, the oldest from ${when(s.oldest)}` : ''}.`, f.newest, [['When', (r) => when(r.at)], ['Player', (r) => r.player], ['Kind', (r) => r.kind], ['What', (r) => (['match', 'shop', 'wait', 'daily'].includes(r.kind) ? named(r.what) : r.what)], ['More', (r) => JSON.stringify(r.data).slice(0, 220)]])}
</main></body></html>`;
}

const STYLE = `
:root{color-scheme:light;--page:#f5f6f8;--card:#fff;--ink:#191919;--soft:#666;--line:#e4e6ea;--series:#257de0;--track:#eceef2}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--page:#101010;--card:#191919;--ink:#efefef;--soft:#9c9c9c;--line:#303030;--series:#338ced;--track:#2a2a2a}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:15px/1.45 system-ui,sans-serif}main{max-width:1080px;margin:0 auto;padding:20px 14px 60px}
h1{font-size:24px;margin:0 0 10px}h2{font-size:17px;margin:0 0 4px}.note{color:var(--soft);margin:4px 0 8px;font-size:13px}
nav{display:flex;flex-wrap:wrap;gap:6px}nav a{padding:8px 14px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none}nav a[aria-current]{background:var(--ink);color:var(--card);border-color:var(--ink)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0}.tile,section,figure{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin:0 0 14px;min-width:0}.tile{margin:0}.tile span,.tile small{display:block;color:var(--soft);font-size:13px}.tile strong{display:block;font-size:27px;line-height:1.25;font-weight:650}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:0 14px}figcaption{font-weight:600;margin-bottom:14px}
.plot{position:relative;height:190px;padding:0 0 24px 34px}.grid{position:absolute;inset:0 0 24px 0;display:flex;flex-direction:column;justify-content:space-between;color:var(--soft);font-size:11px}.grid span{border-top:1px solid var(--line);height:0;line-height:0}
.cols{position:relative;display:flex;align-items:stretch;height:100%;gap:2px}.col{position:relative;flex:1;display:flex;align-items:flex-end;justify-content:center;outline-offset:2px;min-width:0}.col i{display:block;width:100%;max-width:22px;background:var(--series);border-radius:4px 4px 0 0}.col:hover i,.col:focus i{filter:brightness(1.2)}
.col b{display:none;position:absolute;bottom:100%;left:50%;transform:translate(-50%,4px);white-space:nowrap;background:var(--ink);color:var(--card);font-size:12px;font-weight:500;padding:4px 8px;border-radius:6px;z-index:2}.col:hover b,.col:focus b{display:block}.col:first-child b{left:0;transform:none}.col:last-child b{left:auto;right:0;transform:none}
.col em{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:5px;font-style:normal;font-size:11px;color:var(--soft);white-space:nowrap}
details{margin-top:8px}summary{color:var(--soft);font-size:13px;cursor:pointer}.wide{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th{text-align:left;color:var(--soft);font-weight:500;font-size:12px;vertical-align:bottom}th,td{padding:6px 12px 6px 0;border-bottom:1px solid var(--line)}tr:last-child td{border-bottom:0}td:first-child{overflow-wrap:anywhere;min-width:110px}.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}section .n:last-child{padding-right:2px}
.bar{display:block;height:5px;min-width:70px;margin-top:3px;border-radius:3px;background:var(--track);overflow:hidden}.bar i{display:block;height:100%;background:var(--series);border-radius:3px;float:left}`;
