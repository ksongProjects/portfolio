// The website carries its own short copy of the rules. It must agree with the server on everything the demo shows.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { pickOf, shotAhead, shotOn, targetsOf, walkPick } from '../../public/games/demo-aim.js';
import * as demo from '../../public/games/demo-rules.js';
import { botKit, createArcadeBot } from '../rules/arcade-bot.js';
import { GUNS, HEARTS, STARTER, statsOf } from '../rules/arcade-gear.js';
import * as full from '../rules/arcade.js';
import { STOPS, TALE } from '../rules/arcade-tale.js';
import { RANKS } from '../rules/arcade-weekly.js';
import { seeded } from './seeded.js';

const kit = () => ({ gun: STARTER, ammo: [] });
/** What the page knows after the server has sent everything. */
const onPage = (w) => ({ ...demo.unpack(JSON.parse(JSON.stringify(full.pack(w)))), ...demo.unpackBoard(JSON.parse(JSON.stringify(full.packBoard(w)))) });

test('the numbers are those of the server', () => {
  for (const key of ['DT', 'BLAST', 'TIDE', 'DIRS', 'DASH']) assert.deepEqual(demo[key], full[key], key);
  assert.equal(demo.HEARTS, HEARTS);
  assert.deepEqual(demo.COLORS, full.COLORS.slice(0, full.seatsOf('solo')));
  for (const [key, value] of Object.entries(demo.PISTOL)) assert.deepEqual(GUNS[STARTER][key], value, key);
  for (let t = 0; t < 200; t += 0.7) assert.deepEqual(demo.tideOf(t, 15), full.tideOf(t, 15));
  for (let n = 0; n < 50; n += 1) assert.deepEqual(botKit(full.LEVELS.easy.skill[1], seeded(n)), kit(), 'the bots of the demo only have the pistol too');
});

test('long: in whole games the page walks and aims like the server', () => {
  let compared = 0;
  for (let game = 0; game < 4; game += 1) {
    const random = seeded(game + 1);
    const w = full.createWorld({ map: 'town', kits: [kit(), kit(), kit(), kit()], drops: 'h', random });
    const bots = w.players.map(() => createArcadeBot(0.5, random, game % 2 === 1));
    while (w.over === null) {
      full.step(w, w.players.map((p, seat) => (p.alive ? bots[seat](w, seat) : null)));
      if (w.tick < 0 || w.tick % 23) continue;
      const page = onPage(w);
      assert.deepEqual(page.players.map((p) => [p.alive, p.hearts, p.load, p.kos, p.rounds, p.wind, p.rush]), w.players.map((p) => [p.alive, p.hearts, p.load, p.kos, p.rounds, p.wind, p.rush]));
      assert.deepEqual(page.shots.map((s) => [s.owner, s.x, s.y, s.left]), w.shots.map((s) => [s.owner, s.x, s.y, s.left]));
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
        for (let n = 0; n < 14; n += 1) {
          const [dir, also, dash] = [Math.floor(random() * 5), Math.floor(random() * 5), random() < 0.2 ? 1 : 0];
          demo.move(page, mine, dir, also, dash);
          full.move(real, theirs, dir, also, dash);
          assert.deepEqual([mine.x, mine.y, mine.dir, mine.moving, mine.rush, mine.wind], [theirs.x, theirs.y, theirs.dir, theirs.moving, theirs.rush, theirs.wind]);
        }
        compared += 1;
      });
    }
  }
  assert.ok(compared > 500, `${compared}`);
});

test('in the demo a shot hits the rival you picked and never the one who shoots', () => {
  let shots = 0;
  let hits = 0;
  for (let game = 0; game < 6; game += 1) {
    const random = seeded(game + 20);
    const w = full.createWorld({ map: 'town', kits: [kit(), kit(), kit(), kit()], drops: 'h', random });
    const bots = w.players.map(() => createArcadeBot(0.3, random, false));
    while (w.over === null && w.tick < 80 * 60) {
      full.step(w, w.players.map((p, seat) => (p.alive ? bots[seat](w, seat) : null)));
      if (w.tick < 0 || w.tick % 97) continue;
      const page = onPage(w);
      page.players.forEach((p, seat) => {
        if (!p.alive) return;
        const isWet = (to, o) => demo.splashOf(page, { ...demo.landingOf(page, p, to), splash: demo.PISTOL.splash }).some((c) => c.x === Math.round(o.x) && c.y === Math.round(o.y));
        const list = targetsOf(page, seat);
        for (const { id } of list) {
          const foe = page.players[id];
          assert.ok(foe.alive && id !== seat && Math.hypot(foe.x - p.x, foe.y - p.y) < demo.PISTOL.range + 1.5);
          const to = shotOn(page, seat, id);
          if (!to) continue;
          shots += 1;
          assert.ok(!isWet(to, p), 'our own water stays away from us');
          hits += isWet(to, foe);
        }
        const ahead = shotAhead(page, seat);
        if (ahead) assert.ok(!isWet(ahead, p), 'nor does it with nobody in range');
        assert.equal(shotOn(page, seat, -1), null);
      });
    }
  }
  assert.ok(shots > 200 && hits > shots * 0.9, `${shots} shots, ${hits} at the rival`);
});

test('in the demo you aim at whoever you walk towards', () => {
  const me = { x: 5, y: 5 };
  const list = [{ id: 1, x: 6, y: 5 }, { id: 2, x: 5, y: 9 }, { id: 3, x: 1, y: 5 }, { id: 4, x: 9, y: 6 }];
  assert.equal(pickOf(list, -1), 1, 'the nearest');
  assert.equal(pickOf(list, 3), 3, 'the pick stays');
  assert.equal(pickOf([], 3), -1);
  assert.equal(walkPick(list, me, 1, -1, 0), 3);
  assert.equal(walkPick(list, me, 1, 0, 1), 2);
  assert.equal(walkPick(list, me, 2, 0, -1), 2, 'nobody there, so you can walk away from your pick');
  assert.equal(walkPick(list, me, 4, 1, 0), 4, 'the pick is that way already');
  assert.equal(walkPick(list, me, 1, 1, 0, true), 4, 'the same way again: the next one there');
  assert.equal(walkPick(list, me, 4, 1, 0, true), 1);
});

// The main page looks like the one of the app, so it says which ways to play there are, and nothing more about them.
test('the website has nothing of the full game', async () => {
  const folder = new URL('../../public/games/', import.meta.url);
  const names = (await readdir(folder, { recursive: true })).filter((name) => /\.(js|html|css)$/.test(name));
  assert.ok(names.length > 8);
  const text = (await Promise.all(names.map((name) => readFile(new URL(name.replaceAll('\\', '/'), folder), 'utf8')))).join('\n');
  const secrets = [...Object.values(full.MAPS).map((m) => m.name), ...Object.entries(GUNS).filter(([id]) => id !== STARTER).map(([, g]) => g.name), 'Core Siege', 'quarter:',
    ...STOPS.map((s) => s.name), ...TALE.map((c) => c.name), ...RANKS.filter((r) => r.id !== 'king').map((r) => r.name), 'Weekly', 'Pebble', 'Baron', 'Nimbus'];
  // Whole words, because `puddle` and `sea` are also parts of other words.
  assert.deepEqual(secrets.filter((s) => new RegExp(`(?<!\\w)${s}(?!\\w)(?! Kings)`).test(text)), []);
  const pictures = (await readdir(folder, { recursive: true })).filter((name) => /\.(png|jpe?g|webp|gif|svg)$/.test(name));
  assert.deepEqual(pictures.sort(), ['invite.png', 'logo.png'], 'no pictures of the full game either');
});
