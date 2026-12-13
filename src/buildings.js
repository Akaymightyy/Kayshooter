// Realistic city blocks around the Port Harcourt and Abuja maps (Quaternius "Downtown City MegaKit", CC0 — see CREDITS.md).
// Loaded async and only placed outside the playable area, so a slow load never changes gameplay.
import * as THREE from 'three';
import { load } from './models.js';

const FILES = { S: 'buildings/Building_Small_1', M: 'buildings/Building_Medium_2_001', L: 'buildings/Building_Large_2' };

/**
 * spots: [x, z, size 'S'|'M'|'L', yaw]. x/z are map-local (OX is added here). Front of the model is +Z.
 * col(x, y, z, w, h, d) adds a solid box (same helper the map uses) so nobody walks or flies through them.
 */
export function addCityBlocks(group, OX, spots, { col = null, lowEnd = false, farGround = false } = {}) {
  if (farGround) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x3b3027, roughness: 1 }));
    g.rotation.x = -Math.PI / 2; g.position.set(OX, -0.25, 0); group.add(g);
  }
  const list = lowEnd ? spots.filter((_, i) => i % 2 === 0) : spots;
  const keys = [...new Set(list.map((s) => s[2]))];
  Promise.all(keys.map((k) => load(FILES[k]).then((g) => [k, g]))).then((res) => {
    const src = Object.fromEntries(res);
    for (const [x, z, k, yaw] of list) {
      const o = src[k].scene.clone(true);
      o.rotation.y = yaw; o.position.set(OX + x, 0, z);
      o.traverse((m) => { if (m.isMesh) { m.castShadow = !lowEnd; m.receiveShadow = true; m.userData.noLos = false; } });
      group.add(o);
      if (col) {
        const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
        col(c.x - OX, c.y, c.z, s.x, s.y, s.z);
      }
    }
  }).catch(() => {});
}
