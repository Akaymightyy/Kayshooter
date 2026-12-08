// Loads the CC0 weapon .glb files (credits: see CREDITS.md). Cached, mobile-friendly.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map();
const BASE = '/models/weapons/';

export const WEAPON_MODELS = {
  blasterA: 'k-blaster-blaster-a.glb', blasterE: 'k-blaster-blaster-e.glb',
  blasterH: 'k-blaster-blaster-h.glb', blasterP: 'k-blaster-blaster-p.glb',
  scope: 'k-blaster-scope-large-a.glb', grenade: 'k-weapon-grenade.glb',
  rocket: 'k-weapon-rocketlauncher.glb', assaultRifle: 'q-guns50-assaultrifle-1.glb',
  bullpup: 'q-guns50-bullpup-1.glb', pistol: 'q-guns50-pistol-1.glb',
  shotgun: 'q-guns50-shotgun-1.glb', sniper: 'q-guns50-sniperrifle-1.glb',
  smg: 'q-guns50-submachinegun-1.glb',
};

/** Returns a fresh clone of the model's scene (Promise<THREE.Group>). */
export function loadWeapon(key) {
  const file = WEAPON_MODELS[key];
  if (!file) return Promise.reject(new Error('Unknown weapon: ' + key));
  if (!cache.has(file)) cache.set(file, loader.loadAsync(BASE + file));
  return cache.get(file).then((g) => g.scene.clone(true));
}
