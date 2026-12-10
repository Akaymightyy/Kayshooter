// Red inverted-triangle tag floating above every enemy (soldiers and zombies).
import * as THREE from 'three';

let tex = null;
function texture() {
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.beginPath(); g.moveTo(14, 20); g.lineTo(114, 20); g.lineTo(64, 112); g.closePath();
  g.fillStyle = '#ff1f1f'; g.fill();
  g.lineWidth = 9; g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(80,0,0,0.9)'; g.stroke();
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Sprite with its tip at the bottom; add it to the character group at head height. */
export function makeEnemyTag(y = 2.3) {
  const m = new THREE.SpriteMaterial({ map: texture(), transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const s = new THREE.Sprite(m);
  s.center.set(0.5, 0);
  s.position.set(0, y, 0);
  s.renderOrder = 20;
  s.userData.isTag = true;
  return s;
}

/** Keep the tag readable at any distance (call each frame). */
export function updateTag(tag, camera, worldPos) {
  if (!tag) return;
  const d = camera.position.distanceTo(worldPos);
  const k = THREE.MathUtils.clamp(d * 0.045, 0.4, 1.8);
  tag.scale.set(k, k, 1);
}
