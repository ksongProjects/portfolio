// The website carries its own short copy of the rules. It must agree with the server on everything the demo shows.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { dragAt, tapAt } from '../../public/games/demo-aim.js';
import * as demo from '../../public/games/demo-rules.js';
import { botKit, createArcadeBot } from '../rules/arcade-bot.js';
import { GUNS, HEARTS, STARTER, statsOf } from '../rules/arcade-gear.js';
import * as full from '../rules/arcade.js';
import { seeded } from './seeded.js';

const kit = () => ({ gun: STARTER, ammo: [] });
/** What the page knows after the server has sent everything. */
const onPage = (w) => ({ ...demo.unpack(JSON.parse(JSON.stringify(full.pack(w)))), ...demo.unpackBoard(JSON.parse(JSON.stringify(full.packBoard(w)))) });

test('the numbers are those of the server', () => {
  for (const key of ['DT', 'BLAST', 'TIDE', 'DIRS', 'BUILDS']) assert.deepEqual(demo[key], full[key], key);
  assert.equal(demo.HEARTS, HEARTS);
  assert.equal(demo.BRICKS.most, full.BRICKS.most);
  assert.deepEqual(demo.COLORS, full.COLORS.slice(0, full.seatsOf('solo')));
  for (const [key, value] of Object.entries(demo.PISTOL)) assert.deepEqual(GUNS[STARTER][key], value, key);
  for (let t = 0; t < 200; t += 0.7) assert.deepEqual(demo.tideOf(t, 15), full.tideOf(t, 15));
  for (let n = 0; n < 50; n += 1) assert.deepEqual(botKit(full.LEVELS.easy.skill[1], seeded(n)), kit(), 'the bots of the demo only have the pistol too');
});

test('in whole games the page walks, aims and builds like the server', () => {
  let compared = 0;
  for (let game = 0; game < 4; game += 1) {
    const random = seeded(game + 1);
    const w = full.createWorld({ map: 'town', kits: [kit(), kit(), kit(), kit()], random });
    const bots = w.players.map(() => createArcadeBot(0.5, random));
    while (w.over === null) {
      full.step(w, w.players.map((p, seat) => (p.alive ? bots[seat](w, seat) : null)));
      if (w.tick < 0 || w.tick % 23) continue;
      const page = onPage(w);
      assert.deepEqual(page.players.map((p) => [p.alive, p.hearts, p.bricks, p.load, p.kos]), w.players.map((p) => [p.alive, p.hearts, p.bricks, p.load, p.kos]));
      assert.deepEqual(page.shots.map((s) => [s.owner, s.x, s.y, s.left, s.turret]), w.shots.map((s) => [s.owner, s.x, s.y, s.left, !!s.turret]));
      // Places travel with four decimals, so give both the same ones.
      const real = { ...w, players: w.players.map((p, seat) => ({ ...p, x: page.players[seat].x, y: page.players[seat].y })) };
      real.players.forEach((theirs, seat) => {
        if (!theirs.alive) return;
        const to = { x: random() * 18 - 2, y: random() * 18 - 2 };
        const mine = page.players[seat];
        const { wait, ...land } = full.landings(real, theirs, to)[0];
        assert.equal(wait, 0);
        assert.deepEqual(demo.landingOf(page, mine, to), land);
        const { splash } = statsOf(theirs);
        assert.deepEqual(demo.splashOf(page, { ...land, splash }), full.splashOf(real, { ...land, splash }));
        for (const what of Object.keys(demo.BUILDS)) {
          for (const at of [null, to]) {
            const cell = demo.buildCell(mine, what, at);
            assert.deepEqual(cell, full.buildCell(theirs, what, at));
            assert.equal(demo.canBuild(page, seat, what, ...cell), full.canBuild(real, seat, what, ...cell), `${what} at ${cell}`);
          }
        }
        for (let n = 0; n < 6; n += 1) {
          const [dir, also] = [Math.floor(random() * 5), Math.floor(random() * 5)];
          demo.move(page, mine, dir, also);
          full.move(real, theirs, dir, also);
          assert.deepEqual([mine.x, mine.y, mine.dir, mine.moving], [theirs.x, theirs.y, theirs.dir, theirs.moving]);
        }
        compared += 1;
      });
    }
  }
  assert.ok(compared > 500, `${compared}`);
});

test('a tap in the demo hits the rival you face and never the one who taps', () => {
  let shots = 0;
  let hits = 0;
  let trades = 0;
  for (let game = 0; game < 6; game += 1) {
    const random = seeded(game + 20);
    const w = full.createWorld({ map: 'town', kits: [kit(), kit(), kit(), kit()], random });
    const bots = w.players.map(() => createArcadeBot(0.3, random));
    while (w.over === null && w.tick < 80 * 60) {
      full.step(w, w.players.map((p, seat) => (p.alive ? bots[seat](w, seat) : null)));
      if (w.tick < 0 || w.tick % 97) continue;
      const page = onPage(w);
      page.players.forEach((p, seat) => {
        const shot = p.alive && tapAt(page, seat);
        if (!shot) return;
        shots += 1;
        const wet = demo.splashOf(page, { ...demo.landingOf(page, p, shot.to), splash: demo.PISTOL.splash });
        const isWet = (o) => wet.some((c) => c.x === Math.round(o.x) && c.y === Math.round(o.y));
        assert.ok(!isWet(p), 'our own water stays away from us');
        if (shot.foe < 0) return;
        const foe = page.players[shot.foe];
        assert.ok(foe.alive && shot.foe !== seat);
        const [dx, dy] = demo.DIRS[p.dir];
        assert.ok(((foe.x - p.x) * dx + (foe.y - p.y) * dy) / Math.hypot(foe.x - p.x, foe.y - p.y) >= 0.7, 'the rival is in front of us');
        assert.ok(isWet(foe), 'the rival gets wet');
        hits += 1;
        const drag = dragAt(page, seat, { x: foe.x + 0.5, y: foe.y - 0.5 });
        if (drag.foe !== shot.foe) trades += 1; // someone else stands even closer to where the drag ends
        else assert.ok(Math.hypot(drag.to.x - foe.x, drag.to.y - foe.y) <= 1.01);
      });
    }
  }
  assert.ok(shots > 100 && hits > 40 && trades < hits / 4, `${shots} shots, ${hits} at rivals, ${trades} at another`);
});

test('the website has nothing of the full game', async () => {
  const folder = new URL('../../public/games/', import.meta.url);
  const names = (await readdir(folder, { recursive: true })).filter((name) => /\.(js|html|css)$/.test(name));
  assert.ok(names.length > 8);
  const text = (await Promise.all(names.map((name) => readFile(new URL(name.replaceAll('\\', '/'), folder), 'utf8')))).join('\n');
  const secrets = [...Object.values(full.MAPS).map((m) => m.name), ...Object.entries(GUNS).filter(([id]) => id !== STARTER).map(([, g]) => g.name), 'Core Siege', 'quarter:'];
  assert.deepEqual(secrets.filter((s) => text.includes(s)), []);
});
