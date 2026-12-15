// Street dressing ideas adapted from z.ai's "Overgrown Warzone" demo: sagging power lines on leaning poles, sandbag walls
// and a plank-and-block checkpoint barricade. Written for Kayshooter's map API (positions are map-relative + OX).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const rngf = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function noise(g, w, h, n, a, cols, r) { for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = a * (0.4 + r() * 0.6); g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); } g.globalAlpha = 1; }

let M = null;
function mats() {
  if (M) return M;
  const r = rngf(5);
  M = {
    bag: new THREE.MeshStandardMaterial({ roughness: 1, map: cv(128, 128, (g, w, h) => { g.fillStyle = '#8b8160'; g.fillRect(0, 0, w, h); noise(g, w, h, 1400, 0.5, ['#6d6448', '#a39a76', '#5c5540', '#988f6c'], r); g.strokeStyle = 'rgba(40,35,20,.55)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(r() * w, 0); g.lineTo(r() * w, h); g.stroke(); } }) }),
    wood: new THREE.MeshStandardMaterial({ roughness: 1, map: cv(128, 64, (g, w, h) => { g.fillStyle = '#5a4632'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${20 + r() * 30},${14 + r() * 18},8,.5)`; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 6); g.stroke(); } }) }),
    pole: new THREE.MeshStandardMaterial({ color: 0x4d4034, roughness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.6, metalness: 0.55 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x232527, roughness: 0.55, metalness: 0.7 }),
    conc: new THREE.MeshStandardMaterial({ color: 0x817e77, roughness: 1 }),
  };
  return M;
}

/** Sandbag wall `len` metres long and `rows` high, local coords (wall runs along X). Returns one merged geometry. */
export function sandbagGeometry(len = 3.4, rows = 3, seed = 1) {
  const r = rngf(seed), geos = [], bw = 0.62, bh = 0.2, bd = 0.34;
  for (let row = 0; row < rows; row++) {
    const n = Math.round(len / bw), off = row % 2 ? bw / 2 : 0;
    for (let i = 0; i < n; i++) {
      const g = new THREE.SphereGeometry(0.5, 8, 6); g.scale(bw * (0.95 + r() * 0.1), bh * (0.9 + r() * 0.25), bd * (0.95 + r() * 0.15));
      g.rotateY((r() - 0.5) * 0.18);
      g.translate(-len / 2 + off + i * bw + bw / 2, bh * 0.5 + row * bh * 0.88, (r() - 0.5) * 0.04);
      geos.push(g);
    }
  }
  return mergeGeometries(geos);
}

/** Sandbag wall mesh at map-relative (x, z), yaw ry. */
export function sandbagWall(x, z, ry, OX, len = 3.4, rows = 3, seed = 1, shadow = true) {
  const m = new THREE.Mesh(sandbagGeometry(len, rows, seed), mats().bag);
  m.position.set(OX + x, 0, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; return m;
}

/** Plank-and-block checkpoint barricade (3.4 m wide, 2.1 m tall) as a Group at (x, z), yaw ry. */
export function barricade(x, z, ry, OX, seed = 3) {
  const r = rngf(seed), m = mats(), g = new THREE.Group();
  const block = new THREE.BoxGeometry(1.25, 0.85, 0.85);
  for (const [bx, bz] of [[-1.9, 0], [1.7, 0.15]]) { const b = new THREE.Mesh(block, m.conc); b.position.set(bx, 0.43, bz); b.castShadow = b.receiveShadow = true; g.add(b); }
  for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.05), m.wood); p.position.set(0, 0.9 + i * 0.42, -0.05); p.rotation.z = (r() - 0.5) * 0.12; p.rotation.y = (r() - 0.5) * 0.08; p.castShadow = true; g.add(p); }
  for (const sx of [-1.5, 1.45]) { const po = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.5, 6), m.metal); po.position.set(sx, 1.1, -0.12); po.rotation.z = sx * 0.05; g.add(po); }
  g.position.set(OX + x, 0, z); g.rotation.y = ry; return g;
}

/** A leaning wooden utility pole with crossarm, insulators and an optional transformer drum. */
export function pole(x, z, ry, OX, drum = false, h = 7) {
  const m = mats(), g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, h, 8), m.pole); p.position.y = h / 2; p.castShadow = true; g.add(p);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.12), m.pole); arm.position.y = h - 0.7; g.add(arm);
  for (const ix of [-0.72, 0, 0.72]) { const i = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 6), m.metal); i.position.set(ix, h - 0.56, 0); g.add(i); }
  if (drum) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 8), m.metal); d.position.set(0.28, h - 1.3, 0.1); g.add(d); }
  g.position.set(OX + x, 0, z); g.rotation.y = ry; g.rotation.z = (ry > 0 ? 1 : -1) * 0.02;
  g.userData = { x, z, ry, h };
  return g;
}

/** Three sagging cables between two poles (given as the objects `pole()` returned). */
export function cables(a, b, sag = 1, extraSag = 0) {
  const m = mats(), out = new THREE.Group(), H = (a.userData.h || 7) - 0.8;
  for (const off of [-0.72, 0, 0.72]) {
    const pa = new THREE.Vector3(a.position.x + off * Math.cos(a.userData.ry), H, a.position.z - off * Math.sin(a.userData.ry));
    const pb = new THREE.Vector3(b.position.x + off * Math.cos(b.userData.ry), H, b.position.z - off * Math.sin(b.userData.ry));
    const mid = pa.clone().add(pb).multiplyScalar(0.5); mid.y -= sag + extraSag;
    out.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(pa, mid, pb), 18, 0.018, 4), m.cable));
  }
  return out;
}
