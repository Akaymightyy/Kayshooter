// "Overgrown ruined city" dressing: procedural ivy for building faces, grass tufts, cracked/dirty road decals, rubble piles.
// All textures are drawn on a small canvas (nothing to download) and everything is merged / instanced so phones cope.
import * as THREE from 'three';

const rngf = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Ivy curtain: dense leaves near the top and the left/right vines, thinning downward; alpha-cut. */
export function ivyTexture(seed) {
  const r = rngf(seed), W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  const greens = ['#1d3a1b', '#2a5121', '#366227', '#43742e', '#53853a', '#152d17'];
  const leaf = (x, y, s, a) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = greens[Math.floor(r() * greens.length)];
    g.beginPath(); g.ellipse(0, 0, s, s * 0.62, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(10,30,10,.55)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke();
    g.restore();
  };
  // vines hanging from the top
  const vines = 7 + Math.floor(r() * 4);
  for (let v = 0; v < vines; v++) {
    let x = r() * W, y = 0; const len = 90 + r() * 160;
    g.strokeStyle = '#2a2a14'; g.lineWidth = 1.6 + r();
    g.beginPath(); g.moveTo(x, y);
    const pts = [];
    for (let t = 0; t < len; t += 6) { x += (r() - 0.5) * 7; y += 6; pts.push([x, y]); g.lineTo(x, y); }
    g.stroke();
    for (const [px, py] of pts) { if (r() < 0.9) leaf(px + (r() - 0.5) * 12, py, 5 + r() * 6, r() * 6.28); if (r() < 0.5) leaf(px + (r() - 0.5) * 22, py + (r() - 0.5) * 10, 4 + r() * 5, r() * 6.28); }
  }
  // dense mat at the top
  for (let i = 0; i < 260; i++) { const y = Math.pow(r(), 2.2) * H * 0.55; leaf(r() * W, y, 5 + r() * 7, r() * 6.28); }
  // edges
  for (let i = 0; i < 120; i++) { const side = r() < 0.5 ? 0 : W; leaf(Math.abs(side - Math.pow(r(), 2.5) * 50), r() * H * 0.8, 4 + r() * 6, r() * 6.28); }
  return tex(c);
}

export function ivyMaterials(n = 3) {
  return Array.from({ length: n }, (_, i) => new THREE.MeshStandardMaterial({ map: ivyTexture(100 + i * 17), alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide }));
}

/** Grass tuft: a handful of tapered blades. */
export function grassTexture() {
  const r = rngf(7), c = canvas(128, 128), g = c.getContext('2d');
  const cols = ['#3a4d22', '#475c28', '#58702f', '#6a8238', '#2c3b1a', '#7a8f40', '#8a8f4a'];
  for (let i = 0; i < 34; i++) {
    const x = 10 + r() * 108, h = 55 + r() * 68, lean = (r() - 0.5) * 38, w = 3 + r() * 4;
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.55, x + lean, 128 - h); g.quadraticCurveTo(x + lean * 0.4 + 1, 128 - h * 0.5, x + w, 128); g.fill();
  }
  return tex(c);
}

/** Cracked, stained asphalt/concrete decal with weeds in the cracks (transparent). */
export function crackTexture(seed) {
  const r = rngf(seed), S = 256, c = canvas(S, S), g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  // grime blotches
  for (let i = 0; i < 16; i++) { const x = r() * S, y = r() * S, rad = 25 + r() * 55; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(25,22,18,0.38)'); gr.addColorStop(1, 'rgba(25,22,18,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
  // cracks
  g.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    let x = r() * S, y = r() * S, a = r() * 6.28; g.beginPath(); g.moveTo(x, y);
    const n = 10 + Math.floor(r() * 16); const pts = [[x, y]];
    for (let i = 0; i < n; i++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * (8 + r() * 12); y += Math.sin(a) * (8 + r() * 12); g.lineTo(x, y); pts.push([x, y]); }
    g.strokeStyle = 'rgba(8,8,8,0.9)'; g.lineWidth = 1.3 + r() * 1.4; g.stroke();
    g.strokeStyle = 'rgba(210,205,190,0.18)'; g.lineWidth = 0.6; g.stroke();
    for (const [px, py] of pts) if (r() < 0.45) { g.fillStyle = r() < 0.5 ? '#3d5a26' : '#4d6b2e'; g.beginPath(); g.ellipse(px, py, 2.5 + r() * 3, 1.4 + r() * 2, r() * 3, 0, 6.28); g.fill(); }
  }
  // patches of moss / dirt
  for (let i = 0; i < 6; i++) { const x = r() * S, y = r() * S; g.fillStyle = 'rgba(58,78,36,0.3)'; g.beginPath(); g.ellipse(x, y, 8 + r() * 22, 6 + r() * 14, r() * 3, 0, 6.28); g.fill(); }
  return tex(c);
}

/** Merged rubble pile (irregular concrete / brick chunks). */
export function rubblePile(seed, mat, size = 1) {
  const r = rngf(seed), geos = [], n = 9 + Math.floor(r() * 8);
  for (let i = 0; i < n; i++) {
    const s = (0.25 + r() * 0.55) * size, g = new THREE.DodecahedronGeometry(s, 0);
    g.scale(1 + r() * 0.8, 0.5 + r() * 0.6, 1 + r() * 0.8);
    const k = Math.pow(r(), 0.7), a = r() * 6.28, d = k * 1.5 * size;
    g.rotateY(r() * 6); g.rotateX((r() - 0.5) * 1.2);
    g.translate(Math.cos(a) * d, s * 0.3 + (1 - k) * 0.35 * size, Math.sin(a) * d);
    geos.push(g);
  }
  return { geos, mat };
}
