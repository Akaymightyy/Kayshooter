// Loads and caches the CC0 .glb files (credits: see CREDITS.md).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { WEAPONS } from './weapons.js';

const loader = new GLTFLoader();
const draco = new DRACOLoader(); // the zombie .glb files are Draco-compressed
draco.setDecoderPath(import.meta.env.BASE_URL + 'draco/');
loader.setDRACOLoader(draco);
const cache = new Map();
const BASE = import.meta.env.BASE_URL + 'models/';

const resolved = new Map();
export function load(path) {
  if (!cache.has(path)) cache.set(path, loader.loadAsync(BASE + path + '.glb').then((g) => { resolved.set(path, g); return g; }));
  return cache.get(path);
}
export const loadedGltf = (path) => resolved.get(path) || null;

/** Gun lying along -Z (muzzle forward), centred, `len` metres long. */
export async function loadGun(w) {
  return buildGun((await load('weapons/' + w.file)), w);
}
/** Same as loadGun but synchronous (the weapon files are preloaded). Null if not loaded yet. */
export function gunSync(w) {
  const g = resolved.get('weapons/' + w.file);
  return g ? buildGun(g, w) : null;
}
function buildGun(gltf, w) {
  const src = gltf.scene.clone(true);
  // the source materials are near-black: lift them so the gun reads clearly
  src.traverse((o) => {
    if (!o.isMesh) return;
    const lift = (m) => {
      const c = m.clone();
      c.metalness = 0.35;
      c.roughness = 0.42;
      const hsl = c.color.getHSL({});
      c.color.setHSL(hsl.h, hsl.s, 0.07 + hsl.l * 0.85);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(lift) : lift(o.material);
  });
  const turn = new THREE.Group();
  turn.add(src);
  let box = new THREE.Box3().setFromObject(src);
  let size = box.getSize(new THREE.Vector3());
  if (w.rocket) {
    // this model stands upright: tip it forward
    if (size.y >= size.x && size.y >= size.z) turn.rotation.x = -Math.PI / 2;
  } else if (size.x > size.z) turn.rotation.y = Math.PI / 2;
  const g = new THREE.Group();
  g.add(turn);
  box = new THREE.Box3().setFromObject(g);
  size = box.getSize(new THREE.Vector3());
  turn.position.sub(box.getCenter(new THREE.Vector3()));
  g.scale.setScalar(w.len / Math.max(size.x, size.y, size.z));
  g.userData.size = size.multiplyScalar(g.scale.x);
  return g;
}

export const CHARACTERS = ['soldier', 'enemy', 'hazmat'];
const chars = {};

export function preload() {
  return Promise.all([
    ...CHARACTERS.map(async (n) => { chars[n] = await load('characters/q-toonshooter-character-' + n); }),
    ...WEAPONS.map((w) => load('weapons/' + w.file)),
    load('characters/mx-vanguard').catch((e) => console.warn('vanguard load failed', e)),
  ]);
}

/** Animated soldier, 1.85 m tall, feet at y=0, facing +Z, holding `weaponNode`. Null until loaded.
 *  Materials are cloned per instance (returned by name) so bots can be tinted individually. */
export function makeCharacter(name, weaponNode) {
  const gltf = chars[name];
  if (!gltf) return null;
  const model = cloneSkinned(gltf.scene);
  const guns = ['AK', 'GrenadeLauncher', 'Knife_1', 'Knife_2', 'Pistol', 'Revolver', 'Revolver_Small',
    'RocketLauncher', 'ShortCannon', 'Shotgun', 'Shovel', 'SMG', 'Sniper', 'Sniper_2'];
  for (const n of guns) { const o = model.getObjectByName(n); if (o) o.visible = n === weaponNode; }
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const c of gltf.animations) actions[c.name.split('|').pop()] = mixer.clipAction(c);
  actions.Idle?.play();
  mixer.update(0);
  // cartoon-sized heads -> human proportions (re-applied each frame, animation resets bones)
  const headBone = model.getObjectByName('Head');
  headBone?.scale.setScalar(0.72);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const mats = {};
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
    const clone = (m) => {
      const c = m.clone();
      c.emissive = new THREE.Color(c.emissive !== undefined ? c.emissive : 0x000000);
      if (m.name) mats[m.name] = c;
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
    let p = o, isGun = false;
    while (p) { if (guns.includes(p.name)) isGun = true; p = p.parent; }
    if (isGun) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) box.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld));
  });
  const s = 1.85 / (box.max.y - box.min.y);
  model.scale.multiplyScalar(s);
  model.position.y = -box.min.y * s;
  return { model, mixer, actions, headBone, mats };
}

// ---------------- zombies (loaded on demand) ----------------
// Rigged zombie characters shipped in public/models/zombie/ (see CREDITS.md).
const ZOMBIE_FILES = ['zombie_basic', 'zombie_arm', 'zombie_chubby', 'zombie_ribcage'];
const zgltf = {};
let zState = 'idle', zPromise = null;
export function ensureZombies() {
  if (!zPromise) {
    zState = 'loading';
    zPromise = Promise.all(ZOMBIE_FILES.map(async (n) => { zgltf[n] = await load('zombie/' + n); }))
      .then(() => { zState = 'ready'; })
      .catch((e) => { zState = 'failed'; zPromise = null; console.warn('zombie load failed', e); });
  }
  return zPromise;
}
export const zombiesReady = () => zState === 'ready';

/** Animated creature, `height` metres tall, feet at y=0. Null until loaded. */
export function makeCreature(file, height) {
  const gltf = zgltf[file];
  if (!gltf) return null;
  const model = cloneSkinned(gltf.scene);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const c of gltf.animations) actions[c.name.split('|').pop()] = mixer.clipAction(c);
  actions.Idle?.play();
  mixer.update(0);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const shadows = !matchMedia('(pointer: coarse)').matches;
  // unique material per instance so hurt-flashes affect only this zombie
  const mats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = shadows;
    const clone = (m) => {
      const c = m.clone();
      c.color = new THREE.Color(m.color || 0xffffff);
      if (c.emissive === undefined) c.emissive = new THREE.Color(0x000000);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (!mats.includes(m)) mats.push(m);
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 3) box.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld));
  });
  const s = height / (box.max.y - box.min.y);
  model.scale.multiplyScalar(s);
  model.position.y = -box.min.y * s;
  return { model, mixer, actions, mats };
}
