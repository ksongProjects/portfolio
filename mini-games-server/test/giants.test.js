import assert from 'node:assert/strict';
import test from 'node:test';
import { ArcadeRoom } from '../arcade-room.js';
import { createProfiles } from '../arcade-profiles.js';
import { DT, pack, sizeOf, unpack } from '../rules/arcade.js';
import { BREATH, GIANTS, MOVES, NEW_GIANTS, VOID_GIANTS, lengthOf, newSweep, soaks } from '../rules/arcade-giants.js';
import { PATTERNS } from '../rules/arcade-duel.js';
import { STOPS } from '../rules/arcade-tale.js';
import { createTale, stepTale } from '../rules/arcade-tale-run.js';
import { KINDS, kindOf } from '../rules/arcade-waves.js';
import { seeded } from './seeded.js';

const giantOf = (w) => w.players.find((p, i) => i >= 3 && p?.alive && p.huge);
function meet(id, more = {}, seed = 3) {
  const w = createTale(id, { gun: 'pistol', ammo: [], duels: true, grand: true, ...more }, seeded(seed));
  w.wave.n = w.wave.stop.waves.length; // the giant comes last
  for (let i = 0; i < 40 / DT && !(w.wave.duel && giantOf(w)); i += 1) stepTale(w, null);
  return w;
}

/** Everywhere somebody can still be dry, step by step. `pace` is slower than anybody walks in a duel who is not cold. */
function dryFrom(s, from, size, wet = 0, pace = 3) {
  const step = 0.25;
  const [nx, ny] = [Math.round((size.wide - 1) / step) + 1, Math.round((size.tall - 1) / step) + 1];
  let here = new Uint8Array(nx * ny);
  here[Math.round(from.y / step) * nx + Math.round(from.x / step)] = 1;
  const each = step / pace;
  const end = lengthOf(s, size);
  for (; s.t < end; s.t += each) {
    const next = new Uint8Array(nx * ny);
    let any = false;
    for (let y = 0; y < ny; y += 1) for (let x = 0; x < nx; x += 1) {
      if (!(here[y * nx + x] || (x && here[y * nx + x - 1]) || (x < nx - 1 && here[y * nx + x + 1]) || (y && here[(y - 1) * nx + x]) || (y < ny - 1 && here[(y + 1) * nx + x]))) continue;
      const [a, b] = [x * step, y * step];
      if (Math.min(a, b, size.wide - 1 - a, size.tall - 1 - b) < wet - 0.4 || soaks(s, a, b, size) || (s.x !== undefined && Math.hypot(a - s.x, b - s.y) < 1.05)) continue;
      next[y * nx + x] = 1; any = true;
    }
    if (!any) return false;
    here = next;
  }
  return true;
}

test('long: there is always a way through every sweep, from everywhere, without a dash', () => {
  const size = sizeOf('moon');
  const random = seeded(5);
  for (const k of Object.keys(MOVES)) for (const rage of [0, 0.5, 1]) for (const wet of [0, 2]) {
    let lost = 0;
    const n = 14;
    for (let i = 0; i < n; i += 1) {
      const me = { x: wet + random() * (size.wide - 1 - 2 * wet), y: wet + random() * (size.tall - 1 - 2 * wet) };
      const [x, y] = [(size.wide - 1) / 2, (size.tall - 1) / 2];
      if (MOVES[k].middle && Math.hypot(me.x - x, me.y - y) < 1.5) continue;
      if (!dryFrom(newSweep(k, { x, y, me, rage, wet, random, ...size }), me, size, wet)) lost += 1;
    }
    assert.equal(lost, 0, `${k}, rage ${rage}, ${wet} rings under water: ${lost} of ${n} lost`);
  }
});

/** One of the giants that no stop has yet. */
const alone = (id, kit = {}) => createTale({ id: 'x', no: 1, chapter: 1, map: 'town', goal: { kind: 'clear' }, waves: ['drip', `${id}^12`], stars: [], pals: [], events: [], stages: [], picks: false, crowd: 4, hard: 0 }, { gun: 'pistol', ammo: [], duels: true, grand: true, ...kit }, seeded(3));
function face(id) {
  const w = alone(id, { foes: true });
  w.wave.stop.waves.shift();
  for (let i = 0; i < 60 / DT && !giantOf(w); i += 1) { w.players[0].safe = 9; stepTale(w, null); }
  assert.ok(giantOf(w), id);
  return w;
}
test('the giants of version 1.8 stay away from older apps, and their drops leave room', () => {
  for (const id of NEW_GIANTS) assert.deepEqual([alone(id).wave.stop.waves, alone(id, { foes: true }).wave.stop.waves.length], [['drip'], 2]);
  for (const act of ['dial', 'swell']) {
    const w = face('clockmaker');
    const p = giantOf(w);
    w.wave.bullets = [];
    for (let t = 0; t < 1200; t += 1) if (PATTERNS[act](w, p, t, { me: w.players[0], rage: 1 })) break; else if (t === 1199) assert.fail(`${act} never ends`);
    assert.ok(w.wave.bullets.length >= 24 && w.wave.bullets.length < 60, `${act}: ${w.wave.bullets.length}`);
    assert.ok(w.wave.bullets.every((b) => b.wait > 0), 'you see them before they fly');
  }
});

test('whoever stands still gets wet: every sweep goes over most of the place', () => {
  const size = sizeOf('moon');
  for (const k of Object.keys(MOVES)) {
    let [hit, all] = [0, 0];
    for (let n = 0; n < 6; n += 1) {
      const s = newSweep(k, { x: 9, y: 5, me: { x: 4, y: 4 }, rage: 0.5, wet: 0, random: seeded(n), ...size });
      const soaked = new Set();
      for (; s.t < lengthOf(s, size); s.t += DT * 2) for (let i = 0; i < size.wide * size.tall; i += 1) if (soaks(s, i % size.wide, Math.floor(i / size.wide), size)) soaked.add(i);
      hit += soaked.size; all += size.wide * size.tall;
    }
    assert.ok(hit / all > 0.8, `${k}: ${hit / all}`);
  }
});

test('long: all giants of the story are huge, sweep, and get out of breath', () => {
  for (const [id, stop] of [['boss', 'a10'], ['mirage', 'b10'], ['king', 'c10'], ['thirst', 'd10'], ['marshal', 'a9'], ['undertow', 'b5'], ['maw', 'c2'], ['clockmaker'], ['leviathan']]) {
    const w = stop ? meet(stop) : face(id);
    const giant = giantOf(w);
    assert.equal(kindOf(giant), id);
    const given = Number(w.wave.stop.waves.join(' ').match(new RegExp(`${id}\\^(\\d+)`))?.[1] ?? KINDS[id].hearts); // what the stop says, before it grows
    assert.ok(giant.hearts >= given * 2, id);
    const seen = new Set();
    w.players[1] = w.players[2] = null; // friends would beat it too soon
    for (let i = 0; i < 70 / DT && w.over === null; i += 1) {
      Object.assign(w.players[0], { safe: 9, x: 5, y: 5 });
      stepTale(w, null);
      if (w.wave.sweep) seen.add(w.wave.sweep.k);
      const told = unpack(JSON.parse(JSON.stringify(pack(w)))).wave;
      assert.equal(told.duel, 2);
      assert.equal(told.sweep?.k, w.wave.sweep?.k);
    }
    const knows = GIANTS[id].filter((k) => MOVES[k]);
    assert.ok(knows.length >= 3 && new Set(knows).size >= 2 && GIANTS[id].every((k) => MOVES[k] || PATTERNS[k] || k === 'rain'), id);
    assert.deepEqual([...seen].sort(), [...new Set(knows), 'rest'].sort(), id);
  }
});

test('a sweep costs a heart, touching a giant too, and a dash goes through', () => {
  const w = meet('a10');
  const me = w.players[0];
  const giant = giantOf(w);
  const seat = w.players.indexOf(giant);
  const flood = () => { w.wave.bullets = []; w.shots = []; w.wave.sweep = { k: 'flood', t: 0, at: [[[me.x > 9 ? 1 : 17, 1]]], r: 1.5, every: 2.4, by: seat, lost: me.lost }; };
  Object.assign(giant, { x: 16, y: 5 });
  Object.assign(me, { x: 5, y: 8, safe: 0, bubble: 0 });
  const { hearts } = me;
  flood(); stepTale(w, null);
  assert.equal(me.hearts, hearts - 1);
  Object.assign(me, { safe: 0, wind: 0, rush: 0 });
  flood(); stepTale(w, { dir: 2, also: 0, dash: 1, aim: null, fire: 0 });
  assert.equal(me.hearts, hearts - 1);
  w.wave.sweep = null;
  Object.assign(me, { x: giant.x - 0.5, y: giant.y, safe: 0, rush: 0 });
  stepTale(w, null);
  assert.equal(me.hearts, hearts - 2);
});

test('out of breath it can be hit much more often, and who got through dry finds something', () => {
  const hitsIn = (k) => {
    const w = meet('a10');
    const giant = giantOf(w);
    const seat = w.players.indexOf(giant);
    Object.assign(giant, { safe: 0 });
    const { hearts } = giant;
    w.wave.sweep = { k, t: k === 'rest' ? 0 : -9, at: [[[1, 1]]], r: 1, every: 2, by: seat, lost: 0 };
    for (let i = 0; i < (BREATH.lasts - 0.3) / DT; i += 1) {
      w.players[0].safe = 9;
      w.blasts.set((Math.round(giant.y) + 1) * w.wide + Math.round(giant.x) + 1, { left: 9, sides: 0, wet: [{ owner: 0, damage: 1 }] }); // its corner is near enough
      stepTale(w, null);
    }
    return hearts - giant.hearts;
  };
  assert.ok(hitsIn('rest') >= 2 * hitsIn('flood') - 1 && hitsIn('flood') >= 3);
  const w = meet('a10');
  Object.assign(w.players[0], { safe: 1e6 });
  w.wave.sweep = { k: 'lanes', t: 0.2, axes: [0], odd: 0, every: 1, by: w.players.indexOf(giantOf(w)), lost: w.players[0].lost };
  for (let i = 0; i < 20; i += 1) stepTale(w, null);
  assert.equal(w.wave.sweep.k, 'rest');
  assert.ok(w.grid.some((c) => 'hpo'.includes(c)));
});

test('an older app meets neither the void giants nor the sweeps', async () => {
  for (const kit of [{ duels: true }, { duels: false }, { duels: false, grand: true }]) {
    const w = createTale('a10', { gun: 'pistol', ammo: [], ...kit }, seeded(2));
    for (let i = 0; i < 60 / DT && w.over === null; i += 1) { w.players[0].safe = 9; stepTale(w, null); assert.ok(!w.wave.sweep && !giantOf(w)); }
    assert.ok([undefined, 1].includes(pack(w).wave.duel));
  }
  for (const s of STOPS) assert.ok(createTale(s.id, { duels: true }).wave.stop.waves.every((text) => !VOID_GIANTS.some((id) => text.includes(id))));
  assert.equal(STOPS.filter((s) => s.waves.some((text) => VOID_GIANTS.some((id) => text.startsWith(id)))).length, 5);
  for (const [v, grand] of [[3, true], [2, false], [undefined, false]]) {
    const r = new ArcadeRoom({ code: 'TEST', profiles: createProfiles(), send() {}, tale: 'a1' });
    r.join({ close() {} }, { key: 'k'.repeat(20), v });
    await new Promise((ok) => { setTimeout(ok, 5); });
    assert.equal(r.world.wave.grand, grand);
  }
});
