// Checks the Gladiator models that public/games/gladiator/assets/manifest.json lists. Run `npm run games:assets`.
// public/games/gladiator/ASSETS.md says what a model has to contain.
import { readFile, stat } from 'node:fs/promises'
import { FOES, MOVES } from '../public/games/shared/gladiator/data.js'

const ASSETS = new URL('../public/games/gladiator/assets/', import.meta.url)
const MOVES_OF_A_FIGHTER = ['idle', 'walk', 'hop', 'reel', 'broken', 'dead']
const PLAYER = ['slashR', 'slashL', 'overhead', 'thrust', 'sweep']
const WEAPONS = ['sword', 'spear', 'axe', 'dagger', 'trident', 'brand', 'falx', 'hammer', 'sica', 'bow', 'net']
const SHIELDS = ['round', 'scutum', 'square', 'buckler', 'royal']
const READABLE = ['KHR_mesh_quantization', 'EXT_meshopt_compression', 'EXT_texture_webp', 'EXT_texture_avif', 'KHR_texture_transform']

const attacks = (foe) => [...new Set([...foe.combos, ...(foe.angry ?? [])].flat().map((id) => MOVES[id].style))]
const person = (clips) => ({ clips, triangles: 60_000, megabytes: 6, tall: 1.8 })
const thing = { clips: [], triangles: 15_000, megabytes: 3 }

export const SLOTS = {
  ...Object.fromEntries(Object.entries(FOES).filter(([, foe]) => !foe.beast).map(([id, foe]) => [
    `foe.${id}`, { ...person([...MOVES_OF_A_FIGHTER, ...(foe.guard ? ['guard'] : []), ...attacks(foe)]), grips: attacks(foe).some((s) => ['slashL', 'cross'].includes(s)) && !foe.guard ? ['r', 'l'] : ['r'] },
  ])),
  lion: { ...person([...MOVES_OF_A_FIGHTER, ...attacks(FOES.lion)]), tall: 1.2 },
  player: { ...person([...MOVES_OF_A_FIGHTER, 'guard', ...PLAYER]), grips: ['r', 'l'] },
  king: person(['idle', 'sit', 'judge']),
  guard: person(['idle']),
  merchant: person(['idle']),
  gambler: person(['idle']),
  ...Object.fromEntries([...WEAPONS.map((id) => `weapon.${id}`), ...SHIELDS.map((id) => `shield.${id}`), 'hand.right', 'hand.left', 'forearm.right', 'forearm.left'].map((id) => [id, thing])),
  arena: { clips: [], triangles: 400_000, megabytes: 25 },
}

/** Reads the description at the start of a .glb file. */
export function readGlb(bytes) {
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'glTF') throw new Error('is not a .glb file')
  if (bytes.readUInt32LE(4) !== 2) throw new Error('is not glTF version 2')
  if (bytes.readUInt32LE(8) !== bytes.length) throw new Error('is cut off or has extra data at the end')
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
}

/** Returns { errors, warnings, facts } for one model. */
export function check(slot, entry, gltf, size) {
  const errors = []
  const warnings = []
  const want = SLOTS[slot]
  if (!want) return { errors: [`unknown slot. Known slots: ${Object.keys(SLOTS).join(', ')}`], warnings, facts: '' }
  const nodes = gltf.nodes ?? []
  const names = new Set(nodes.map((n) => n.name))
  const clips = new Set((gltf.animations ?? []).map((a) => a.name))

  for (const id of gltf.extensionsRequired ?? []) {
    if (!READABLE.includes(id) && !id.startsWith('KHR_materials_')) errors.push(`needs ${id}, which the game cannot read`)
  }
  if ((gltf.images ?? []).some((i) => i.uri && !i.uri.startsWith('data:'))) errors.push('has textures in separate files. Put them inside the .glb')
  if (gltf.cameras?.length) warnings.push('contains a camera')
  if (gltf.extensions?.KHR_lights_punctual) warnings.push('contains lights')

  let triangles = 0
  const uses = nodes.filter((n) => n.mesh !== undefined)
  for (const { mesh } of uses) {
    for (const p of gltf.meshes[mesh].primitives) triangles += (gltf.accessors[p.indices ?? p.attributes.POSITION]?.count ?? 0) / 3
  }
  if (!uses.length) errors.push('contains no mesh')
  if (triangles > want.triangles) warnings.push(`has ${Math.round(triangles)} triangles. Aim for ${want.triangles}`)
  if (size / 1e6 > want.megabytes) warnings.push(`is ${(size / 1e6).toFixed(1)} MB. Aim for ${want.megabytes}`)

  for (const [ours, theirs] of Object.entries(entry.clips ?? {})) if (!clips.has(theirs)) errors.push(`"clips" says ${ours} is "${theirs}", but the file has: ${[...clips].join(', ') || 'no clips'}`)
  for (const [clip, at] of Object.entries(entry.hits ?? {})) if (!(at > 0 && at < 1)) errors.push(`"hits" for ${clip} must be between 0 and 1`)
  if (entry.scale !== undefined && !(entry.scale > 0)) errors.push('"scale" must be a number above 0')
  if (want.clips.length) {
    const has = (id) => clips.has(entry.clips?.[id] ?? id)
    if (!has('idle')) errors.push('has no idle clip')
    const missing = want.clips.filter((id) => id !== 'idle' && !has(id))
    if (missing.length) warnings.push(`has no clip for: ${missing.join(', ')}`)
  }
  const armed = uses.some((n) => /weapon|blade/i.test(`${n.name} ${gltf.meshes[n.mesh].name}`))
  for (const side of want.grips ?? []) {
    if (!names.has(`grip_${side}`)) (armed ? warnings : errors).push(`has no node grip_${side}`)
    if (armed && !names.has(`tip_${side}`)) errors.push(`has weapons, but no node tip_${side}`)
  }
  if (slot === 'player' && armed) errors.push('has weapons of its own. The player changes weapons, so leave them out')
  return { errors, warnings, facts: `${Math.round(triangles)} triangles, ${(size / 1e6).toFixed(1)} MB, ${clips.size} clips` }
}

async function main() {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', ASSETS), 'utf8'))
  const models = manifest.models ?? {}
  let bad = 0
  for (const [slot, entry] of Object.entries(models)) {
    let result
    try {
      const file = new URL(entry.file, ASSETS)
      result = check(slot, entry, readGlb(await readFile(file)), (await stat(file)).size)
    } catch (error) {
      result = { errors: [error.code === 'ENOENT' ? `cannot find ${entry.file}` : `${entry.file} ${error.message}`], warnings: [], facts: '' }
    }
    bad += result.errors.length
    console.log(`${result.errors.length ? 'BAD ' : 'ok  '} ${slot}  ${result.facts}`)
    for (const text of result.errors) console.log(`       error: ${text}`)
    for (const text of result.warnings) console.log(`       note:  ${text}`)
  }
  const open = Object.keys(SLOTS).filter((slot) => !models[slot])
  console.log(`\n${open.length} of ${Object.keys(SLOTS).length} slots still use the built-in shape:`)
  for (const slot of open) console.log(`     ${slot}${SLOTS[slot].clips.length ? `  clips: ${SLOTS[slot].clips.join(', ')}` : ''}`)
  if (bad) process.exitCode = 1
}

if (process.argv[1]?.endsWith('check-gladiator-assets.mjs')) await main()
