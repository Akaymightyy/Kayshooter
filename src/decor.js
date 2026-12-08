// Spaceport dressing from the CC0 kits (see CREDITS.md).
import * as THREE from 'three';
import { load } from './models.js';

// [file, x, y, z, width in metres, yaw, solid]
const PROPS = [
  ['ships/q-ships-spaceship3', 46, 0, 30, 13, -2.2, 1],
  ['ships/q-ships-spaceship5', 18, 0, -36, 11, 0.4, 1],
  ['ships/k-space-craft-cargoa', -48, 0, 34, 6, 2.4, 1],
  ['ships/k-space-craft-speederb', 28, 0, 20, 4.5, -0.7, 1],
  ['ships/k-space-craft-miner', 52, 0, -34, 6, 0.9, 1],
  ['props/k-space-barrels', -22, 0, 30, 2.4, 0.3, 1],
  ['props/k-space-barrels-rail', 20, 0, 10, 2.4, 1.6, 1],
  ['props/k-space-barrels', 50, 0, 4, 2.4, 0, 1],
  ['props/k-space-machine-generator', -12, 0, -6, 2.6, 0.5, 1],
  ['props/k-space-machine-generatorlarge', 14, 0, 20, 3, -1.2, 1],
  ['props/k-space-machine-wireless', -48, 0, -20, 3, 0, 1],
  ['props/k-space-machine-barrellarge', 6, 0, -24, 2.4, 0, 1],
  ['props/k-space-satellitedish-detailed', 54, 0, 40, 6, -2.4, 1],
  ['props/k-space-hangar-roundglass', -52, 0, -36, 10, 0.8, 1],
  ['props/k-space-hangar-rounda', -80, -6, 20, 16, 0, 0],
  ['props/k-space-rock-largea', -85, -24, -50, 34, 0, 0],
  ['props/k-space-rock-largeb', 90, -26, -30, 40, 1, 0],
  ['props/k-space-rock-crystalslargea', 80, -20, 60, 30, 2, 0],
  ['props/k-space-rock-largea', -30, -30, 85, 42, 3, 0],
  ['props/k-space-rock-largeb', 30, -28, -90, 36, 4, 0],
];

const FLYERS = [
  ['ships/q-ships-spaceship', 95, 34, 0.07, 0],
  ['ships/q-ships-spaceship2', 130, 52, -0.05, 2.1],
  ['ships/q-ships-spaceship3', 170, 70, 0.035, 4.2],
];

function fit(scene, width) {
  const inner = scene.clone(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  const g = new THREE.Group();
  g.add(inner);
  g.scale.setScalar(width / Math.max(size.x, size.z));
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export function addDecor(world) {
  for (const [file, x, y, z, w, yaw, solid] of PROPS) {
    load(file).then((gltf) => {
      const g = fit(gltf.scene, w);
      g.position.set(x, y, z);
      g.rotation.y = yaw;
      g.updateMatrixWorld(true);
      if (solid) {
        const b = new THREE.Box3().setFromObject(g);
        // never drop a prop into existing geometry above the floor
        const clash = world.colliders.some((c) => c.max.y > 0.1 && b.max.x > c.min.x && b.min.x < c.max.x &&
          b.max.z > c.min.z && b.min.z < c.max.z && b.max.y > c.min.y);
        if (clash) return;
        const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
        world.addBoxCollider(c.x, c.y, c.z, s.x * 0.85, s.y, s.z * 0.85);
        g.traverse((o) => { if (o.isMesh) world.losMeshes.push(o); });
      }
      world.scene.add(g);
    }).catch((e) => console.warn('prop failed', file, e));
  }
  const flyers = [];
  for (const [file, r, h, speed, phase] of FLYERS) {
    load(file).then((gltf) => {
      const g = fit(gltf.scene, 14);
      world.scene.add(g);
      flyers.push({ g, r, h, speed, a: phase });
    }).catch(() => {});
  }
  return (dt) => {
    for (const f of flyers) {
      f.a += f.speed * dt;
      f.g.position.set(Math.cos(f.a) * f.r, f.h, Math.sin(f.a) * f.r);
      f.g.rotation.y = -f.a + (f.speed > 0 ? 0 : Math.PI);
    }
  };
}
