import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FOES } from '../../public/games/shared/gladiator/data.js';
import { SLOTS, check, readGlb } from '../../scripts/check-gladiator-assets.mjs';

const ASSETS = new URL('../../public/games/gladiator/assets/', import.meta.url);
const box = { nodes: [{ name: 'body', mesh: 0 }], meshes: [{ name: 'body', primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ count: 300 }] };

test('every listed Gladiator model can be used', () => {
  const { models } = JSON.parse(readFileSync(new URL('manifest.json', ASSETS), 'utf8'));
  for (const [slot, entry] of Object.entries(models)) {
    const bytes = readFileSync(new URL(entry.file, ASSETS));
    assert.deepEqual(check(slot, entry, readGlb(bytes), bytes.length).errors, [], slot);
  }
});

test('the model check knows every fighter and finds what the game cannot use', () => {
  for (const id of Object.keys(FOES)) assert.ok(SLOTS[FOES[id].beast ? id : `foe.${id}`], id);
  const errors = (slot, entry, more) => check(slot, entry, { ...box, ...more }, 1000).errors.join('\n');
  assert.equal(errors('weapon.sword', {}), '');
  assert.match(errors('weapon.sowrd', {}), /unknown slot/);
  assert.match(errors('weapon.sword', {}, { extensionsRequired: ['KHR_draco_mesh_compression'] }), /draco/);
  assert.match(errors('foe.tiro', {}), /no idle clip/);
  const nodes = [...box.nodes, { name: 'grip_r' }, { name: 'grip_l' }];
  assert.match(errors('foe.tiro', { clips: { idle: 'Stand' } }, { nodes, animations: [{ name: 'Idle' }] }), /"Stand"/);
  assert.equal(errors('foe.tiro', { clips: { idle: 'Idle' } }, { nodes, animations: [{ name: 'Idle' }] }), '');
  assert.throws(() => readGlb(Buffer.from('not a model, only text')), /not a \.glb/);
});
