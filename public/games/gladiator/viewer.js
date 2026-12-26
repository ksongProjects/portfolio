// For whoever makes the models: shows each slot of the manifest beside the built-in shape. See ASSETS.md.
import * as THREE from '../vendor/three.js';
import { FOES, WEAPONS } from '../shared/gladiator/data.js';
import { partsOf } from '../shared/gladiator/fight.js';
import { buildArena } from './arena.js';
import { Hands } from './hands.js';
import { Actor, ModelActor, loadModel, readManifest, tryModel } from './models.js';
import { LOOKS, Lion, Person } from './people.js';
import { ATTACKS, HANDS } from './poses.js';

const $ = (id) => document.getElementById(id);
const PEOPLE = [...Object.keys(FOES).filter((id) => !FOES[id].beast).map((id) => `foe.${id}`), 'lion', 'player', 'king', 'guard', 'merchant', 'gambler'];
const FIRST = Object.keys(WEAPONS).map((id) => `first person: ${id}`);
const PIECES = ['hand.right', 'hand.left', 'forearm.right', 'forearm.left', 'shield.round', ...new Set(Object.values(WEAPONS).map((w) => `weapon.${w.kind === 'daggers' ? 'dagger' : w.kind}`))];
const BEAST = ['pounce', 'swipeR', 'swipeL', 'bite'];
const REST = ['idle', 'walk', 'guard', 'hop', 'reel', 'broken', 'dead', 'sit', 'judge'];

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 600);
scene.add(camera);
const arena = buildArena(scene, renderer, { light: false });
let hands = new Hands(camera);
const spots = Array.from({ length: 6 }, (_, i) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: i === 5 ? '#ffc53d' : '#7fb4ff', transparent: true, opacity: 0.3, depthTest: false }));
  scene.add(m);
  return m;
});
const manifest = await readManifest();

let stand = null;
let model = null;
let time = 0;
let turned = 0.5;
let tilt = 0.12;
let far = 4.4;
const first = () => $('slot').value.startsWith('first') || PIECES.includes($('slot').value);
const define = () => FOES[$('slot').value.replace('foe.', '')] ?? (($('slot').value === 'lion') ? FOES.lion : null);

const option = (value, text = value) => { const o = document.createElement('option'); o.value = value; o.textContent = text; return o; };
$('slot').append(...[...PEOPLE, ...PIECES].map((s) => option(s, manifest[s] ? `${s} (model)` : s)), ...FIRST.map((s) => option(s)));

async function choose() {
  const slot = $('slot').value;
  stand?.dispose();
  model?.root.removeFromParent();
  stand = model = null;
  $('report').textContent = '';
  $('scale').value = manifest[slot]?.scale ?? 1;
  const beast = slot === 'lion';
  const styles = first() ? Object.keys(HANDS).filter((k) => HANDS[k].w) : beast ? BEAST : Object.keys(ATTACKS);
  const old = $('act').value;
  $('act').replaceChildren(...(first() ? ['idle', 'guard', 'run'] : REST).map((s) => option(s)), ...styles.map((s) => option(s, `attack: ${s}`)));
  if ([...$('act').options].some((o) => o.value === old)) $('act').value = old;
  hands.root.removeFromParent();
  if (first()) {
    hands = new Hands(camera);
    const id = slot.startsWith('first') ? slot.split(': ')[1] : Object.keys(WEAPONS).find((w) => slot === `weapon.${WEAPONS[w].kind === 'daggers' ? 'dagger' : WEAPONS[w].kind}`) ?? 'gladius';
    hands.hold(WEAPONS[id]);
    return;
  }
  const look = { guard: LOOKS.praetorian, player: { ...LOOKS.player, right: 'sword', shield: 'round' } }[slot] ?? LOOKS[slot.replace('foe.', '')];
  stand = new Actor('', () => (beast ? new Lion() : new Person(look)));
  scene.add(stand.root);
  const got = await loadModel(slot);
  if (!got || $('slot').value !== slot) { $('report').textContent = manifest[slot] ? 'The model could not be loaded. The console says why.' : 'No model yet.'; return; }
  model = new ModelActor(got, look);
  model.root.scale.setScalar(define()?.size ?? 1);
  scene.add(model.root);
  report();
}

function report() {
  model.update({ act: 'idle', t: 0, len: 1, right: 0, forward: 0 }, 1);
  model.root.position.set(0, 0, 0);
  model.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model.body, true);
  const size = box.getSize(new THREE.Vector3()).divideScalar(define()?.size ?? 1);
  const have = [...model.clips.keys()];
  const found = ['grip_r', 'tip_r', 'grip_l', 'tip_l', 'shield_l'].filter((n) => model.body.getObjectByName(n));
  $('report').textContent = `Size ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m, feet at ${box.min.y.toFixed(2)}\nPoints: ${found.join(', ') || 'none'}\nClips: ${have.join(', ') || 'none'}`;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  time += dt;
  const act = $('act').value;
  const attack = !REST.includes(act) && act !== 'run';
  if ($('play').checked) $('phase').value = attack ? (time * 1.6) % 4.6 : (time * 0.8) % 4;
  const at = Number($('phase').value);
  const s = { act: attack ? 'wind' : act, style: attack ? act : null, phase: attack ? at : 4, t: at * 0.4, len: 1.6, right: 0, forward: act === 'walk' ? 1.6 : 0, guard: act === 'guard' };
  if (['sit', 'judge'].includes(act)) s.idle = act;
  // The lion reads the wind-up from the rules' own times.
  const beast = attack && $('slot').value === 'lion' ? { ...s, phase: undefined, act: at < 2 ? 'wind' : 'recover', t: at < 2 ? at * 0.4 : (at - 2) * 0.4, len: 0.8 } : s;
  stand?.update(beast, dt);
  model?.update(beast, dt);
  const gap = model ? 0.9 : 0;
  stand?.root.position.set(-gap, 0, 0);
  stand?.root.scale.setScalar(define()?.size ?? 1);
  model?.root.position.set(gap, 0, 0);
  const def = define();
  const list = def && $('hits').checked && !first() ? partsOf({ def, weak: def.weak, size: def.size ?? 1, x: gap, z: 0, yaw: Math.PI, act: 'idle', t: 0, len: 1 }) : [];
  spots.forEach((m, i) => { const p = i === 5 ? list.at(-1) : list.slice(0, -1)[i]; m.visible = !!p; if (p) { m.position.set(p.x, p.y, p.z); m.scale.setScalar(p.size); } });
  if (first()) {
    camera.position.set(0, 1.66, 5);
    camera.rotation.set(0, 0, 0);
    hands.update({ act, t: s.t, phase: s.phase, style: s.style, idle: attack ? 'idle' : act, speed: act === 'run' ? 4 : 0, turnX: 0, turnY: 0 }, dt);
  } else {
    camera.position.set(Math.sin(turned) * Math.cos(tilt) * far, 1 + Math.sin(tilt) * far, Math.cos(turned) * Math.cos(tilt) * far);
    camera.lookAt(0, 1, 0);
  }
  camera.fov = first() ? 74 : 45;
  camera.setViewOffset(innerWidth + 290, innerHeight, 0, 0, innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  arena.update(time, dt, 0.3);
  renderer.render(scene, camera);
}

function resize() { renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight, false); }
addEventListener('resize', resize);
resize();
arena.setFloor(1);
$('slot').onchange = choose;
$('floor').oninput = () => arena.setFloor(Math.max(1, Number($('floor').value) || 1));
$('phase').oninput = () => { $('play').checked = false; };
$('scale').onchange = () => { const slot = $('slot').value; if (manifest[slot]) { tryModel(slot, { ...manifest[slot], scale: Number($('scale').value) || 1 }); choose(); } };
$('view').onpointermove = (e) => { if (e.buttons) { turned -= e.movementX * 0.01; tilt = Math.max(-0.1, Math.min(1.4, tilt + e.movementY * 0.006)); } };
$('view').onwheel = (e) => { far = Math.max(1, Math.min(14, far * (1 + e.deltaY * 0.001))); };
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!file) return;
  const slot = $('slot').value;
  tryModel(slot, { ...manifest[slot], file: URL.createObjectURL(file), scale: Number($('scale').value) || 1 });
  manifest[slot] ??= { scale: 1 };
  choose();
});
await choose();
requestAnimationFrame(frame);
window.viewer = { get model() { return model; }, scene, camera, renderer };
