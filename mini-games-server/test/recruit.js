// Somebody who plays a job of the army like a sensible person: collects three of a kind, likes combos, and puts the strong ones on the field.
import { RULES, UNITS, combosOf, placesIn } from '../rules/arcade-army.js';
import { stepFight } from '../rules/arcade-army-fight.js';
import { act, cardsPrice, createRun, settle } from '../rules/arcade-army-run.js';

const worth = (u) => UNITS[u.kind].cost ** 0.6 * [1, 2.4, 6][u.star - 1];
const teamWorth = (list) => list.reduce((sum, u) => sum + worth(u), 0) * (1 + 0.09 * combosOf(list.map((u) => u.kind)).reduce((sum, c) => sum + c.step, 0)) * (list.some((u) => UNITS[u.kind].role === 'tank') ? 1.15 : 1);

function shop(run) {
  for (let guard = 0; guard < 60; guard += 1) {
    const most = placesIn(run.round);
    const cards = run.cards.map((kind, n) => ({ kind, n })).filter(({ kind }) => kind && UNITS[kind].cost <= run.buckets);
    const rate = ({ kind }) => { const have = run.units.filter((u) => u.kind === kind && u.star < 3).length; return UNITS[kind].cost * 0.5 + have * 3 + (run.units.length < most ? 2 : 0) + 0.4 * run.units.filter((u) => UNITS[u.kind].crew === UNITS[kind].crew && u.kind !== kind).length; };
    const best = cards.sort((a, b) => rate(b) - rate(a))[0];
    if (best && (run.units.length < most || rate(best) >= 3) && act(run, 'buy', best.n)) continue;
    if (run.buckets >= cardsPrice(run) + (run.units.length < most ? 1 : 3) && act(run, 'cards')) continue;
    return;
  }
}
/** Swaps as long as somebody on the bench is of more use than somebody on the field. */
function line(run) {
  for (let guard = 0; guard < 10; guard += 1) {
    const field = run.units.filter((u) => u.x >= 0);
    let [best, most] = [null, teamWorth(field) + 0.01];
    for (const b of run.units.filter((u) => u.x < 0)) for (const f of field) { const now = teamWorth([...field.filter((o) => o !== f), b]); if (now > most) [best, most] = [[b, f], now]; }
    if (!best) return;
    act(run, 'move', best[0].id, best[1].x, best[1].y);
  }
}
const LIKES = ['deluge', 'keel', 'slayer', 'tempest', 'hero', 'bombs', 'coats', 'hands', 'batteries', 'heart', 'piggy', 'wind', 'team', 'snack', 'welcome'];

/** Runs from a sweep: to the safe place that is nearest to most of them. */
function dodge(run, w) {
  const danger = w.zones.find((z) => z.sweep && z.delay === z.wait - 8); // after a moment to see it
  if (!danger) return;
  const mine = w.units.filter((u) => u.side === 0 && !u.gone && !u.helper);
  const [x, y] = ['x', 'y'].map((k) => mine.reduce((sum, u) => sum + u[k], 0) / mine.length);
  const at = danger.safe.map((a) => (a.row !== undefined ? { x, y: a.row } : a.out ? { x: a.x > 7.5 ? 0 : 15, y } : a)).sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 - (b.x - x) ** 2 - (b.y - y) ** 2)[0];
  act(run, 'go', Math.round(at.x), Math.round(at.y));
}

/** `dodges`: does it send its units away when a boss sweeps over the field? */
export function playJob(job, seed, army, each, dodges = true, rules = RULES) {
  const run = createRun({ job, seed, army, rules });
  const fights = [];
  while (run.phase !== 'over') {
    if (run.phase === 'find') { const n = run.finds.map((id) => (LIKES.indexOf(id) + 99) % 99).reduce((b, v, i, l) => (v < l[b] ? i : b), 0); act(run, 'take', n); continue; }
    shop(run); line(run);
    if (!run.units.some((u) => u.x >= 0)) { act(run, 'leave'); break; }
    act(run, 'fight');
    const w = run.fight;
    while (w.over === null) { if (dodges) dodge(run, w); stepFight(w); each?.(w, run); w.news.length = 0; }
    settle(run);
    fights.push(run.last);
  }
  return { run, fights };
}
