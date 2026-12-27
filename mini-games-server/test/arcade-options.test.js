import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';

const kept = new Map([['arcade:options', '{broken']]);
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.matchMedia = () => ({ matches: false });
const { ACTIONS, LOBBY_TRACK, TRACKS, actionOf, bind, clean, keyName, keysOf, options, reset, volume } = await import('../../public/games/arcade-options.js');

test('settings start with sensible keys, and every key does one thing', () => {
  const codes = Object.values(options.keys).flat().filter(Boolean);
  assert.equal(new Set(codes).size, codes.length);
  assert.deepEqual(['ArrowUp', 'KeyW', 'Space', 'Enter', 'KeyE', 'KeyQ', 'KeyZ'].map(actionOf), ['up', 'up', 'fire', 'chat', 'wall', 'roof', undefined]);
  assert.equal(keysOf('up'), '↑ or W');
});

test('a key can be changed, is taken from what it did before, and is kept', () => {
  assert.equal(bind('fire', 0, 'KeyM'), 'sound');
  assert.deepEqual([actionOf('KeyM'), actionOf('Space'), keysOf('sound')], ['fire', undefined, 'no key']);
  assert.equal(bind('fire', 1, 'KeyM'), '', 'the same action, other slot');
  assert.deepEqual(options.keys.fire, ['', 'KeyM']);
  for (const code of ['Escape', 'Tab', 'MetaLeft', 'AltLeft', 'F5', '']) assert.equal(bind('up', 0, code), null);
  assert.deepEqual(JSON.parse(kept.get('arcade:options')).keys.fire, ['', 'KeyM']);
  reset();
  assert.equal(actionOf('Space'), 'fire');
  assert.equal(keyName('Numpad4'), 'Num 4');
});

test('keys that someone chose stay theirs when a new action wants the same one', () => {
  const o = clean({ keys: { chat: ['KeyE', ''] } });
  assert.deepEqual([o.keys.chat, o.keys.wall, o.keys.roof], [['KeyE', ''], ['', ''], ['KeyQ', '']]);
});

test('music and effects can be muted on their own, and the slider keeps its place', () => {
  options.music = 70;
  options.musicOn = false;
  assert.deepEqual([volume('music'), volume('effects'), options.music], [0, 1, 70]);
  options.musicOn = true;
  assert.equal(volume('music'), 0.7);
  assert.deepEqual([clean({ effectsOn: false }).effectsOn, clean({ effectsOn: 'no', effects: 30 }).effectsOn], [false, true]);
  reset();
});

test('nonsense in storage is ignored', () => {
  const normal = clean(null);
  assert.deepEqual(clean({ music: 500, effects: 'loud', track: 'constructor', view: 3, shake: 'yes', keys: { up: 'KeyW', left: [5, {}] }, extra: 1 }), { ...normal, keys: { ...normal.keys, left: ['', ''] } });
  const twice = clean({ music: 15, keys: { up: ['KeyX', 'KeyX'], down: ['KeyX', 'KeyZ'] } });
  assert.deepEqual([twice.music, twice.keys.up, twice.keys.down], [15, ['KeyX', ''], ['', 'KeyZ']]);
  assert.equal(Object.keys(twice.keys).length, Object.keys(ACTIONS).length);
});

test('every track is there', async () => {
  assert.ok(TRACKS[LOBBY_TRACK]);
  assert.equal(clean({ track: 'gone' }).track, 'random'); // a track that was taken out
  for (const { file } of Object.values(TRACKS)) await access(new URL(`../../public/games/music/${file}`, import.meta.url));
});
