// Burnt-out car wrecks for the war-zone maps. The 3D cars come from Awwal's Kay Super Racing game
// (overlander, stallion, f40); here they are charred, dented, flat-tyred and smoking.
import * as THREE from 'three';
import { load } from './models.js';

const FILES = ['cars/overlander', 'cars/stallion', 'cars/f40'];
let variants = null; // Promise<Object3D[]>, built once and shared by every map

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** One burnt copy of a car: length along X, wheels on the ground, centred. */
function burn(src, seed) {
  const r = rng(seed);
  const root = src.clone(true);
  // fresh geometry + materials so denting never touches the other copies
  root.traverse((m) => {
    if (!m.isMesh) return;
    m.geometry = m.geometry.clone();
    {   // quantized (int16) positions cannot take small offsets: copy them into plain floats first
      const q = m.geometry.attributes.position, f = new Float32Array(q.count * 3);
      for (let i = 0; i < q.count; i++) { f[i * 3] = q.getX(i); f[i * 3 + 1] = q.getY(i); f[i * 3 + 2] = q.getZ(i); }
      m.geometry.setAttribute('position', new THREE.BufferAttribute(f, 3));
    }
    const pos = m.geometry.attributes.position;
    const old = Array.isArray(m.material) ? m.material[0] : m.material;
    const lum = old.color ? (old.color.r + old.color.g + old.color.b) / 3 : 0.5;
    const glassy = old.transparent || old.opacity < 0.9 || /glass|window|windshield/i.test(old.name || '');
    const mat = new THREE.MeshStandardMaterial({
      map: glassy ? null : old.map || null,
      color: glassy ? 0x050403 : new THREE.Color(0x8a6a52).multiplyScalar(0.6 + lum * 0.5),
      roughness: 0.92, metalness: 0.25, vertexColors: true,
      transparent: glassy, opacity: glassy ? 0.55 : 1,
    });
    m.material = mat; m.castShadow = true; m.receiveShadow = true;
    // soot + rust per vertex, darker toward the roof and in random burn patches
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    const col = new Float32Array(pos.count * 3);
    const px = r() * 9, pz = r() * 9;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const h = (y - bb.min.y) / Math.max(0.001, bb.max.y - bb.min.y);
      const n = 0.5 + 0.5 * Math.sin(x * 3.1 + px) * Math.sin(z * 2.7 + pz) * Math.sin(y * 4.3 + px);
      let k = 0.5 + 0.5 * (1 - h) * n + 0.2 * n;          // 0.2 (black) .. 1 (rusty)
      col[i * 3] = Math.min(1, k * 1.25); col[i * 3 + 1] = k * 0.8; col[i * 3 + 2] = k * 0.55; // warm rust tint
    }
    m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // dents: push body vertices in/out a little (skipped for the tiny meshes = wheels, trim)
    if (pos.count > 60 && !glassy) {
      const a = pos.array;
      for (let i = 0; i < pos.count; i++) {
        const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
        const d = (Math.sin(x * 5 + px) * Math.cos(z * 4 + pz) + Math.sin(y * 7 + pz)) * 0.018;
        a[i * 3] += d; a[i * 3 + 1] += d * 0.7; a[i * 3 + 2] += d;
      }
      pos.needsUpdate = true; m.geometry.deleteAttribute('normal'); m.geometry.computeVertexNormals();
    }
  });
  // normalise: length 4.4 m along X, centred, sitting on y=0
  const wrap = new THREE.Group(); wrap.add(root);
  let box = new THREE.Box3().setFromObject(wrap);
  const sz = box.getSize(new THREE.Vector3());
  if (sz.z > sz.x) { root.rotation.y = Math.PI / 2; wrap.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(wrap); }
  const len = box.getSize(new THREE.Vector3()).x || 4.4;
  const s = 4.4 / len; root.scale.setScalar(s);
  wrap.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(wrap);
  const c = box.getCenter(new THREE.Vector3());
  root.position.set(-c.x, -box.min.y, -c.z);
  return wrap;
}

export function loadWrecks() {
  if (!variants) {
    variants = Promise.all(FILES.map((f) => load(f))).then((gs) => gs.map((g, i) => burn(g.scene, 77 + i * 31)));
  }
  return variants;
}

/** A positioned wreck. `flip` rolls it onto its roof; `sink` lowers it a little (flat tyres). */
export function placeWreck(list, i, x, z, ry, opts = {}) {
  const base = list[i % list.length];
  const o = base.clone(true);
  const inner = new THREE.Group(); inner.add(o);
  if (opts.flip) { inner.rotation.x = Math.PI; inner.position.y = 1.35; }
  else { inner.rotation.z = opts.lean ?? 0.05; inner.position.y = -0.06; }
  const g = new THREE.Group(); g.add(inner);
  g.position.set(x, 0, z); g.rotation.y = ry;
  return g;
}

/** Cheap smoke column: a few soft sprites that rise, grow and fade, plus a dim flicker glow at the base. */
export function makeSmoke(x, z, scale = 1) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const cx = cv.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  const g = new THREE.Group(); g.position.set(x, 1, z);
  const puffs = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: 0x1c1a19, transparent: true, depthWrite: false, opacity: 0 });
    const sp = new THREE.Sprite(m); g.add(sp); puffs.push({ sp, t: i / 6 });
  }
  const gm = new THREE.SpriteMaterial({ map: tex, color: 0xff6a1c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 });
  const glow = new THREE.Sprite(gm); glow.scale.setScalar(1.8 * scale); glow.position.y = 0.2; g.add(glow);
  let tt = Math.random() * 10;
  g.userData.update = (dt) => {
    tt += dt;
    glow.material.opacity = 0.35 + 0.2 * Math.sin(tt * 11) * Math.sin(tt * 7.3);
    for (const p of puffs) {
      p.t += dt * 0.12; if (p.t > 1) p.t -= 1;
      p.sp.position.set(Math.sin(p.t * 6 + tt * 0.2) * 0.35 * p.t * 4, p.t * 7 * scale, 0);
      const s = (1.2 + p.t * 4.2) * scale; p.sp.scale.set(s, s, 1);
      p.sp.material.opacity = Math.sin(p.t * Math.PI) * 0.42;
    }
  };
  return g;
}
