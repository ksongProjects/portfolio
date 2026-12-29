import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';

const kept = new Map([['arcade:options', '{broken']]);
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.matchMedia = () => ({ matches: false });
const { ACTIONS, TRACKS, actionOf, bind, clean, drop, isChanged, keyName, keysOf, options, reset, save, volume } = await import('../../public/games/arcade-options.js');

test('settings start with sensible keys, and every key does one thing', () => {
  const codes = Object.values(options.keys).flat().filter(Boolean);
  assert.equal(new Set(codes).size, codes.length);
  assert.deepEqual(['ArrowUp', 'KeyW', 'Space', 'KeyM', 'ShiftLeft', 'KeyZ'].map(actionOf), ['up', 'up', 'fire', 'sound', 'dash', undefined]);
  assert.equal(keysOf('up'), 'W or ↑');
});

test('whoever saved the earlier keys gets the new ones, and keeps those they chose', () => {
  const { keys } = clean({ keys: { up: ['ArrowUp', 'KeyW'], dash: ['KeyC', ''], fire: ['KeyJ', ''] } });
  assert.deepEqual([keys.up, keys.dash, keys.fire], [['KeyW', 'ArrowUp'], ['ShiftLeft', 'ShiftRight'], ['KeyJ', '']]);
  assert.deepEqual(clean({ keys: { dash: ['KeyV', ''] } }).keys.dash, ['KeyV', '']);
});

test('a key can be changed, is taken from what it did before, and is kept', () => {
  assert.equal(bind('fire', 0, 'KeyM'), 'sound');
  assert.deepEqual([actionOf('KeyM'), actionOf('Space'), keysOf('sound')], ['fire', undefined, 'no key']);
  assert.equal(bind('fire', 1, 'KeyM'), '', 'the same action, other slot');
  assert.deepEqual(options.keys.fire, ['', 'KeyM']);
  for (const code of ['Escape', 'Tab', 'MetaLeft', 'AltLeft', 'F5', '']) assert.equal(bind('up', 0, code), null);
  save();
  assert.deepEqual(JSON.parse(kept.get('arcade:options')).keys.fire, ['', 'KeyM']);
  reset();
  save();
  assert.equal(actionOf('Space'), 'fire');
  assert.equal(keyName('Numpad4'), 'Num 4');
});

test('keys that someone chose stay theirs when a new action wants the same one', () => {
  const o = clean({ keys: { sound: ['KeyF', ''] } });
  assert.deepEqual([o.keys.sound, o.keys.full], [['KeyF', ''], ['', '']]);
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

test('changes work at once, but only saving keeps them', () => {
  assert.equal(isChanged(), false);
  const before = kept.get('arcade:options');
  options.music = 15;
  bind('dash', 0, 'KeyC');
  assert.deepEqual([isChanged(), kept.get('arcade:options')], [true, before]);
  drop();
  assert.deepEqual([isChanged(), options.music, options.keys.dash], [false, 40, ['ShiftLeft', 'ShiftRight']]);
  options.music = 15;
  save();
  assert.deepEqual([isChanged(), JSON.parse(kept.get('arcade:options')).music], [false, 15]);
  reset();
  assert.equal(isChanged(), true, 'going back to the first settings is a change too');
  save();
});

test('nonsense in storage is ignored', () => {
  const normal = clean(null);
  assert.deepEqual(clean({ music: 500, effects: 'loud', track: 'chill', view: 3, shake: 'yes', keys: { up: 'KeyW', left: [5, {}] }, extra: 1 }), { ...normal, keys: { ...normal.keys, left: ['', ''] } });
  const twice = clean({ music: 15, keys: { up: ['KeyX', 'KeyX'], down: ['KeyX', 'KeyZ'] } });
  assert.deepEqual([twice.music, twice.keys.up, twice.keys.down], [15, ['KeyX', ''], ['', 'KeyZ']]);
  assert.equal(Object.keys(twice.keys).length, Object.keys(ACTIONS).length);
});

test('every track is there', async () => {
  assert.equal(Object.keys(TRACKS).length, 2);
  for (const { file } of Object.values(TRACKS)) await access(new URL(`../../public/games/music/${file}`, import.meta.url));
});
