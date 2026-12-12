// Abuja map: a city roundabout with a street market, a bus park, generator-lit stalls and glass-front towers,
// with Zuma Rock on the horizon. Built far from the spaceport (OX) and merged into a handful of meshes so it
// stays light on phones. Everything is procedural (canvas textures + boxes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite } from './textures.js';

export const OX = 5200; // world offset of the map

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1, aniso = 4) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  t.repeat.set(rx, ry);
  return t;
}
const _m = new THREE.Matrix4();

// ---------------- textures ----------------
function texGround() { // 136 x 104 m, ~11 px / m
  const W = 1536, H = 1152, [c, g] = canvas(W, H), r = rng(5);
  const px = (m) => m * 11.2;
  const X = (x) => (x + 68) * 11.2, Z = (z) => (z + 52) * 11.2;
  g.fillStyle = '#34363a'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() * 0.05})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
  // red laterite (market ground) in the east
  const lat = g.createLinearGradient(X(18), 0, X(30), 0); lat.addColorStop(0, 'rgba(150,72,40,0)'); lat.addColorStop(1, 'rgba(150,72,40,0.85)');
  g.fillStyle = lat; g.fillRect(X(18), 0, W - X(18), H);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${90 + r() * 50 | 0},${40 + r() * 20 | 0},20,${r() * 0.25})`; g.fillRect(X(24) + r() * (W - X(24)), r() * H, 2 + r() * 14, 2 + r() * 8); }
  // sidewalks
  g.fillStyle = '#8c8c86';
  g.fillRect(0, 0, W, px(3.2)); g.fillRect(0, H - px(3.2), W, px(3.2)); g.fillRect(0, 0, px(3.2), H); g.fillRect(W - px(3.2), 0, px(3.2), H);
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += px(1.2)) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, px(3.2)); g.moveTo(x, H - px(3.2)); g.lineTo(x, H); g.stroke(); }
  // ring road lane lines around the roundabout
  g.strokeStyle = 'rgba(235,235,225,.8)'; g.lineWidth = 3; g.setLineDash([px(2), px(2)]);
  g.beginPath(); g.arc(X(0), Z(0), px(17), 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(240,200,40,.85)'; g.lineWidth = 4;
  g.beginPath(); g.arc(X(0), Z(0), px(12.5), 0, Math.PI * 2); g.stroke();
  // main road centre lines + zebra crossings
  g.strokeStyle = 'rgba(235,235,225,.75)'; g.lineWidth = 3; g.setLineDash([px(2.4), px(2.4)]);
  g.beginPath(); g.moveTo(X(-68), Z(0)); g.lineTo(X(-20), Z(0)); g.moveTo(X(20), Z(0)); g.lineTo(X(68), Z(0)); g.stroke();
  g.beginPath(); g.moveTo(X(0), Z(-52)); g.lineTo(X(0), Z(-20)); g.moveTo(X(0), Z(20)); g.lineTo(X(0), Z(52)); g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(235,235,225,.85)';
  for (let i = -3; i <= 3; i++) { g.fillRect(X(i * 1.25 - 0.4), Z(-24), px(0.8), px(3.4)); g.fillRect(X(i * 1.25 - 0.4), Z(21), px(0.8), px(3.4)); }
  // oil stains and cracks
  for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H, rr = 8 + r() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(10,10,12,.35)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5;
  for (let i = 0; i < 40; i++) { let x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  const t = tex(c, 1, 1, 8); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function texFacade(base, accent, seed) { // 8 m wide x 16 m tall tile; returns [map, emissiveMap]
  const [c, g] = canvas(256, 512), [ce, ge] = canvas(256, 512), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(30,25,15,${r() * 0.08})`; g.fillRect(r() * 256, r() * 512, 3 + r() * 14, 10 + r() * 90); } // streaks
  g.fillStyle = accent; g.fillRect(0, 0, 256, 18); g.fillRect(0, 494, 256, 18);
  for (let fy = 0; fy < 8; fy++) {
    for (let fx = 0; fx < 4; fx++) {
      const x = 16 + fx * 60, y = 30 + fy * 58, lit = r() < 0.42;
      g.fillStyle = '#10161c'; g.fillRect(x - 3, y - 3, 46, 46);
      g.fillStyle = lit ? '#e8c474' : '#2c3e52'; g.fillRect(x, y, 40, 40);
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, 40, 8);
      if (lit) { ge.fillStyle = '#ffcf7a'; ge.fillRect(x, y, 40, 40); }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 3, y + 44, 46, 3); // sill shade
    }
  }
  return [tex(c, 1, 1), tex(ce, 1, 1)];
}

function texTarp(colA, colB) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = colA; g.fillRect(0, 0, 128, 128);
  g.fillStyle = colB; for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 16, 128);
  g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 128, 1.5);
  return tex(c);
}

function texSign(text, sub, bg, fg) {
  const [c, g] = canvas(512, 160);
  g.fillStyle = bg; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 144);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 76px Rajdhani, Impact, Arial Narrow, sans-serif';
  g.fillText(text, 256, sub ? 66 : 82);
  if (sub) { g.font = '600 32px Rajdhani, Arial, sans-serif'; g.fillText(sub, 256, 124); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function texWood() {
  const [c, g] = canvas(128, 128), r = rng(9);
  g.fillStyle = '#7a5532'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) { g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.15})`; g.fillRect(0, y, 128, 2); }
  for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(40,25,10,${r() * 0.2})`; g.fillRect(r() * 128, r() * 128, 10 + r() * 30, 1); }
  return tex(c);
}

function texRock() { // Zuma Rock: dark weathered granite with vertical streaks
  const [c, g] = canvas(256, 256), r = rng(77);
  g.fillStyle = '#5d554c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) { const k = 60 + r() * 50 | 0; g.fillStyle = `rgba(${k},${k - 6},${k - 14},${0.25 + r() * 0.3})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 4, 20 + r() * 120); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(20,16,12,${r() * 0.3})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 30 + r() * 100); }
  const t = tex(c, 3, 2); return t;
}

function boxGeo(w, h, d, tile, tileY) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile) {
    const uv = g.attributes.uv, ty = tileY || tile;
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * sizes[f][0] / tile, uv.getY(i) * sizes[f][1] / ty);
    }
  }
  return g;
}

export function buildAbuja(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'abuja'; group.visible = false;
  scene.add(group);

  // ---------- materials ----------
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const FACADES = [
    texFacade('#cfc6b0', '#8c7e62', 1), texFacade('#b9b2a2', '#6f6a5c', 2),
    texFacade('#b8715a', '#7a3f2e', 3), texFacade('#9fb0b8', '#5c6e78', 4),
  ].map(([map, em]) => std({ map, emissiveMap: em, emissive: new THREE.Color(0xffd08a), emissiveIntensity: 0 }));
  const MAT = {
    wood: std({ map: texWood() }),
    tarp: [
      std({ map: texTarp('#2a5fb0', '#e8e8e0') }), std({ map: texTarp('#d9731c', '#f4e3c0') }),
      std({ map: texTarp('#1f8a4c', '#f2f2ea') }), std({ map: texTarp('#b32a2a', '#f0d8c0') }),
    ],
    pole: std({ color: 0x3a3a3c, roughness: 0.6, metalness: 0.5 }),
    sack: std({ color: 0xc8b48a }),
    crate: std({ color: 0x8a6a3c }),
    concrete: std({ color: 0x8e8e88 }),
    dark: std({ color: 0x232426, roughness: 0.7, metalness: 0.2 }),
    white: std({ color: 0xe9ecea, roughness: 0.45, metalness: 0.35 }),
    green: std({ color: 0x168a4a, roughness: 0.5, metalness: 0.3 }),
    glass: std({ color: 0x1a2733, roughness: 0.15, metalness: 0.6 }),
    burnt: std({ color: 0x2b2420, roughness: 0.9, metalness: 0.3 }),
    genRed: std({ color: 0xb02a22, roughness: 0.5, metalness: 0.4 }),
    genGrey: std({ color: 0x5c6064, roughness: 0.5, metalness: 0.5 }),
    kiosk: std({ color: 0xd8c9a2 }),
    rock: std({ map: texRock(), roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x3a8fb0, roughness: 0.15, metalness: 0.2, emissive: 0x0b2a38, emissiveIntensity: 0.7 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xffdca0, toneMapped: false }),
  };
  const flagTex = (() => { const [c, g] = canvas(96, 64); g.fillStyle = '#128a4c'; g.fillRect(0, 0, 32, 64); g.fillStyle = '#f5f5f0'; g.fillRect(32, 0, 32, 64); g.fillStyle = '#128a4c'; g.fillRect(64, 0, 32, 64); return tex(c); })();

  const buckets = new Map();
  const colliders = [], losMeshes = [], lamps = [], pl = [];
  const addGeo = (geo, mat, x, y, z, ry = 0) => {
    _m.compose(new THREE.Vector3(x + OX, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
  };
  const vbox = (w, h, d, mat, x, y, z, tile = 0, tileY = 0, ry = 0) => addGeo(boxGeo(w, h, d, tile, tileY), mat, x, y, z, ry);
  const col = (x, y, z, w, h, d, opts = {}) => { const c = world.addBoxCollider(x + OX, y, z, w, h, d, opts); c.facility = true; colliders.push(c); return c; };
  const solid = (w, h, d, mat, x, y, z, tile = 0, tileY = 0) => { vbox(w, h, d, mat, x, y, z, tile, tileY); return col(x, y, z, w, h, d); };
  const r = rng(2026);

  // ---------- ground ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(136, 104), new THREE.MeshStandardMaterial({ map: texGround(), roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(OX, 0.01, 0); ground.receiveShadow = true; group.add(ground);
  const farGround = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 }));
  farGround.rotation.x = -Math.PI / 2; farGround.position.set(OX, -0.2, 0); group.add(farGround);
  col(0, -0.5, 0, 600, 1, 600); // floor (top at y = 0)

  // ---------- perimeter: continuous buildings so the arena is sealed ----------
  const facadeRun = (x0, z0, x1, z1, depth, seed) => { // axis-aligned strip of towers
    const rr = rng(seed), horizontal = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = horizontal ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    let at = 0;
    while (at < len - 0.5) {
      const w = Math.min(len - at, 14 + rr() * 8);
      const h = 14 + Math.floor(rr() * 5) * 5 + (rr() < 0.25 ? 12 : 0);
      const m = FACADES[(rr() * FACADES.length) | 0];
      const cx = horizontal ? Math.min(x0, x1) + at + w / 2 : (x0 + x1) / 2, cz = horizontal ? (z0 + z1) / 2 : Math.min(z0, z1) + at + w / 2;
      const sx = horizontal ? w : depth, sz = horizontal ? depth : w;
      vbox(sx, h, sz, m, cx, h / 2, cz, 8, 16);
      col(cx, h / 2, cz, sx, h, sz);
      // rooftop water tank
      if (rr() < 0.5) vbox(2.4, 2.2, 2.4, MAT.concrete, cx + (rr() - 0.5) * 3, h + 1.1, cz + (rr() - 0.5) * 3);
      at += w;
    }
  };
  facadeRun(-77, -54, 77, -54, 14, 11);  // north  (z -61 .. -47)
  facadeRun(-77, 54, 77, 54, 14, 12);    // south
  facadeRun(-69, -47, -69, 47, 14, 13);  // west   (x -76 .. -62)
  facadeRun(69, -47, 69, 47, 14, 14);    // east

  // ---------- roundabout ----------
  const cyl = (rt, rb, h, mat, x, y, z, seg = 24) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    addGeo(g, mat, x, y, z);
  };
  cyl(8.2, 8.4, 0.6, MAT.concrete, 0, 0.3, 0, 32);
  cyl(7.2, 7.2, 0.62, MAT.water, 0, 0.32, 0, 32);
  cyl(2.6, 3.0, 1.6, MAT.concrete, 0, 1.1, 0);
  cyl(2.2, 2.2, 0.3, MAT.water, 0, 1.95, 0);
  cyl(0.5, 0.7, 4.2, MAT.concrete, 0, 3.0, 0, 12);
  col(0, 0.7, 0, 11.5, 1.4, 11.5);   // low wall: step over it or jump
  col(0, 2.5, 0, 1.4, 5, 1.4);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 15, 8), new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.7, roughness: 0.4 }));
  pole.position.set(OX + 3.5, 7.5, 3.5); group.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4, 8, 1), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide, toneMapped: false }));
  flag.position.set(OX + 3.5 + 1.8, 13.4, 3.5); group.add(flag);
  col(3.5, 7.5, 3.5, 0.5, 15, 0.5);

  // ---------- market (east): rows of stalls under coloured tarps ----------
  const stallCols = [28, 38, 48];
  const stalls = [];
  for (const sx of stallCols) {
    for (let z = -34; z <= 34; z += 6.8) {
      if (Math.abs(z) < 3.6) continue; // main aisle
      const jx = (r() - 0.5) * 1.2, jz = (r() - 0.5) * 0.8;
      stalls.push([sx + jx, z + jz]);
    }
  }
  for (const [sx, sz] of stalls) {
    const tm = MAT.tarp[(r() * 4) | 0], face = r() < 0.5 ? 1 : -1;
    solid(2.6, 0.95, 1.2, MAT.wood, sx, 0.475, sz + 0.3 * face, 1.2, 1.2);
    for (const px of [-1.35, 1.35]) for (const pz of [-1.05, 1.05]) vbox(0.09, 2.5, 0.09, MAT.pole, sx + px, 1.25, sz + pz);
    vbox(3.1, 0.12, 2.5, tm, sx, 2.55, sz, 2, 2);
    vbox(3.1, 0.35, 0.06, tm, sx, 2.3, sz + 1.25 * face, 2, 2);
    if (r() < 0.7) { vbox(0.9, 0.5, 0.7, MAT.sack, sx + (r() - 0.5) * 1.8, 1.2, sz + 0.3 * face, 0.7); } // goods on the counter
    if (r() < 0.55) solid(1.0, 0.6, 0.8, MAT.sack, sx + 1.9, 0.3, sz - 1.2 * face);
  }
  for (let i = 0; i < 16; i++) { // stacked crates and sacks in the aisles
    const x = 22 + r() * 36, z = -36 + r() * 72;
    if (Math.abs(z) < 3.2) continue;
    const n = 1 + ((r() * 2) | 0);
    for (let k = 0; k < n; k++) solid(1.1, 0.9, 1.1, MAT.crate, x, 0.45 + k * 0.9, z, 1.1);
  }

  // ---------- vehicles: white/green taxis, buses, a burnt-out bus ----------
  const vehicle = (x, z, ry, kind) => {
    const long = kind === 'bus' || kind === 'burnt';
    const L = long ? 9.5 : 4.3, W = long ? 2.5 : 1.8, Hh = long ? 2.9 : 1.45;
    const body = kind === 'burnt' ? MAT.burnt : MAT.white;
    vbox(L, Hh * 0.62, W, body, x, 0.55 + Hh * 0.31, z, 0, 0, ry);
    vbox(long ? L - 1.2 : L * 0.5, Hh * 0.38, W - 0.1, MAT.glass, x, 0.55 + Hh * 0.62 + Hh * 0.19, z, 0, 0, ry);
    if (kind !== 'burnt') vbox(L + 0.02, 0.22, W + 0.02, MAT.green, x, 1.05, z, 0, 0, ry);
    for (const wx of long ? [-3, 3] : [-1.4, 1.4]) for (const wz of [-1, 1]) {
      const c = Math.cos(ry), s = Math.sin(ry);
      vbox(0.9, 0.9, 0.3, MAT.dark, x + wx * c + wz * (W / 2) * s * 0, 0.45, z - wx * s + wz * (W / 2 + 0.02) * c, 0, 0, ry);
    }
    const cw = Math.abs(Math.cos(ry)) > 0.7 ? L : W, cd = Math.abs(Math.cos(ry)) > 0.7 ? W : L;
    col(x, Hh / 2 + 0.3, z, cw, Hh, cd);
  };
  const cars = [[-48, -28, 0.1, 'taxi'], [-52, -18, -0.05, 'taxi'], [-42, -8, 1.57, 'taxi'], [-50, 6, 0, 'taxi'], [-38, 16, 1.5, 'bus'],
    [-52, 24, 0.05, 'taxi'], [-30, -36, 1.57, 'burnt'], [14, 20, 0.7, 'taxi'], [-14, -22, 2.3, 'taxi'], [20, -26, 0.2, 'taxi'], [9, 36, 0, 'taxi'], [-24, 30, 1.2, 'bus']];
  for (const [x, z, ry, k] of cars) vehicle(x, z, ry, k);

  // ---------- generators (the Naija soundtrack), kiosks, planters, barriers ----------
  const generator = (x, z) => {
    solid(1.3, 0.95, 0.8, MAT.genRed, x, 0.48, z);
    vbox(0.9, 0.5, 0.7, MAT.genGrey, x - 0.2, 1.2, z);
    vbox(0.12, 0.6, 0.12, MAT.pole, x + 0.5, 1.4, z + 0.2);
  };
  for (let i = 0; i < 5; i++) generator(-14 + i * 6.5, -40);
  for (const [x, z] of [[24, -2], [24, 2], [58, -8], [58, 9]]) generator(x, z);
  const kiosk = (x, z, ry, mat) => { solid(3.2, 2.7, 2.6, MAT.kiosk, x, 1.35, z); vbox(3.5, 0.2, 2.9, MAT.concrete, x, 2.8, z); };
  kiosk(-20, 35, 0); kiosk(22, 35, 0); kiosk(-58, -40, 0);
  for (let i = 0; i < 7; i++) solid(5.5, 0.95, 1.1, MAT.concrete, -24 + i * 8, 0.48, 24 + (i % 2) * 0.1); // planter wall south of the roundabout
  for (let i = 0; i < 6; i++) solid(2.4, 1.1, 0.7, MAT.concrete, -30 + i * 12, 0.55, -26 + (i % 2) * 6); // jersey barriers
  for (let i = 0; i < 4; i++) solid(1.6, 1.2, 1.6, MAT.sack, -8 + i * 5, 0.6, 12 + (i % 2) * 2); // sandbags near the player side

  // ---------- footbridge over the east-west road (jetpack territory) ----------
  const BY = 5.6;
  solid(34, 0.35, 3, MAT.concrete, 0, BY, -14);
  for (const x of [-15, 15]) solid(1.6, BY, 1.6, MAT.concrete, x, BY / 2, -14);
  for (const z of [-15.4, -12.6]) vbox(34, 1.0, 0.1, MAT.pole, 0, BY + 0.7, z);

  // ---------- signs (emissive) ----------
  const signs = [];
  const sign = (text, subText, bg, fg, w, h, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texSign(text, subText, bg, fg), toneMapped: false }));
    m.position.set(OX + x, y, z); m.rotation.y = ry; group.add(m); signs.push(m);
  };
  sign('ABUJA', 'CENTRE OF UNITY', '#0e5a34', '#f5f5ef', 14, 4.4, 0, 24, -46.6);
  sign('WUSE MARKET', 'GOODS & TRADE', '#8a1f1f', '#ffe8b0', 9, 2.8, 36, 9, -46.6);
  sign('SUYA SPOT', 'HOT PEPPER', '#1a1a1a', '#ff9f1c', 3.0, 0.9, -20, 3.2, 33.6);
  sign('BUKA', 'POUNDED YAM', '#17482e', '#f7f3d0', 3.0, 0.9, 22, 3.2, 33.6);
  sign('NEPA PLS', 'TAKE LIGHT', '#222222', '#ffd23a', 6, 1.9, -62, 6, 6, Math.PI / 2);
  sign('PHONE REPAIR', 'UNLOCK · SCREEN', '#10305c', '#ffffff', 6, 1.9, 62, 6.5, -20, -Math.PI / 2);
  sign('FCT', 'TAXI PARK', '#f5f5ef', '#168a4a', 5, 1.6, -61.6, 4.6, -12, Math.PI / 2);

  // ---------- street lamps (generator-lit warm glow) ----------
  const lampPts = [[-30, 20], [30, 20], [-30, -20], [30, -20], [-56, 0], [56, 0], [0, -40], [0, 42], [-12, 12], [12, -12], [44, 18], [44, -18]];
  const glowTex = glowSprite('rgba(255,210,140,1)', 'rgba(255,160,60,0)');
  for (const [x, z] of lampPts) {
    vbox(0.22, 7.2, 0.22, MAT.pole, x, 3.6, z);
    vbox(1.5, 0.15, 0.4, MAT.pole, x + 0.6, 7.2, z);
    vbox(0.9, 0.18, 0.35, MAT.lamp, x + 1.0, 7.1, z);
    col(x, 3.6, z, 0.35, 7.2, 0.35);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.0, fog: true }));
    s.scale.set(7, 7, 1); s.position.set(OX + x + 1.0, 7.0, z); group.add(s); lamps.push(s);
  }
  // a few real lights so the night feels lit (kept in the scene, switched by intensity)
  for (const [x, z] of [[0, 4], [38, 0], [-40, 0], [0, -38]]) {
    const l = new THREE.PointLight(0xffc27a, 0, 38, 1.6);
    l.position.set(OX + x, 6.5, z); l.visible = false; scene.add(l); pl.push(l);
  }

  // ---------- Zuma Rock on the horizon ----------
  const rock = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), MAT.rock);
  rock.scale.set(150, 170, 95); rock.position.set(OX - 90, 40, -520); group.add(rock);

  // ---------- merge ----------
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = !lowEnd; mesh.receiveShadow = true;
    group.add(mesh); losMeshes.push(mesh);
  }
  // ground + rock block shots too
  losMeshes.push(ground);

  // ---------- spawns ----------
  const W = (x, z) => [x + OX, 0, z];
  const spawns = {
    player: [OX + 0, 0, 40, 0],
    enemies: [
      { p: W(-30, -34), patrol: [W(-30, -34), W(-18, -30)] },
      { p: W(-8, -38), patrol: [W(-8, -38), W(8, -34)] },
      { p: W(16, -36), patrol: [W(16, -36), W(26, -30)] },
      { p: W(36, -22), patrol: [W(36, -22), W(44, -10)] },
      { p: W(42, 8), patrol: [W(42, 8), W(34, 16)] },
      { p: W(-40, -14), patrol: [W(-40, -14), W(-46, -2)] },
    ],
    allies: [W(-6, 42), W(6, 42)],
    ffa: [W(-52, -30), W(56, -30), W(-52, 30), W(54, 30), W(0, -40), W(-22, 6), W(30, 4), W(10, 28)],
    ffaDoors: [null, null, null, null, null, null, null, null],
    train: [W(-30, -8), W(-18, -8), W(-6, -8), W(6, -8), W(18, -8), W(32, -8)],
    zones: [{ id: 'A', x: OX - 40, y: 0.15, z: -20 }, { id: 'B', x: OX, y: 0.15, z: 0 }, { id: 'C', x: OX + 42, y: 0.15, z: 18 }],
    zombie: [W(-58, -30), W(-58, 0), W(-58, 30), W(58, -30), W(58, 0), W(58, 30), W(-30, -44), W(0, -44), W(30, -44),
      W(-44, 44), W(44, 44), W(-20, -42), W(20, -42), W(-58, 14), W(58, -14)].map((p) => ({ p, door: null })),
  };

  // ---------- navigation grid (bots and zombies path around buildings, stalls and vehicles) ----------
  const CELL = 1.5, GX0 = -63, GZ0 = -48, NX = Math.ceil(126 / CELL), NZ = Math.ceil(96 / CELL);
  const blocked = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const cx = GX0 + (i + 0.5) * CELL + OX, cz = GZ0 + (j + 0.5) * CELL;
    for (const c of colliders) {
      if (c.max.y <= 0.55 || c.min.y >= 1.8) continue;
      if (cx > c.min.x - 0.55 && cx < c.max.x + 0.55 && cz > c.min.z - 0.55 && cz < c.max.z + 0.55) { blocked[j * NX + i] = 1; break; }
    }
  }
  const cellOf = (x, z) => [Math.floor((x - OX - GX0) / CELL), Math.floor((z - GZ0) / CELL)];
  const isBlocked = (x, z) => {
    const [i, j] = cellOf(x, z);
    return i < 0 || j < 0 || i >= NX || j >= NZ || blocked[j * NX + i] === 1;
  };
  const clearLine = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6));
    for (let k = 1; k < n; k++) { const t = k / n; if (isBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
    return true;
  };
  const nearestFree = (i, j) => {
    if (i >= 0 && j >= 0 && i < NX && j < NZ && !blocked[j * NX + i]) return [i, j];
    for (let r = 1; r < 5; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = i + di, b = j + dj;
      if (a >= 0 && b >= 0 && a < NX && b < NZ && !blocked[b * NX + a]) return [a, b];
    }
    return null;
  };
  const path = (x0, z0, x1, z1) => {
    const direct = [{ x: x1, z: z1 }];
    if (clearLine(x0, z0, x1, z1)) return direct;
    const s = nearestFree(...cellOf(x0, z0)), g = nearestFree(...cellOf(x1, z1));
    if (!s || !g) return direct;
    const gi = g[1] * NX + g[0], si = s[1] * NX + s[0];
    const gs = new Float32Array(NX * NZ).fill(1e9), from = new Int32Array(NX * NZ).fill(-1), done = new Uint8Array(NX * NZ);
    const heap = [[0, si]];
    gs[si] = 0;
    const hp = (a) => { const i = a % NX, j = (a / NX) | 0; return Math.hypot(i - g[0], j - g[1]); };
    const push = (e) => { heap.push(e); let k = heap.length - 1; while (k > 0) { const p2 = (k - 1) >> 1; if (heap[p2][0] <= heap[k][0]) break; [heap[p2], heap[k]] = [heap[k], heap[p2]]; k = p2; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let l = 2 * k + 1, r2 = l + 1, m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    let steps = 0, found = false;
    while (heap.length && steps++ < 6000) {
      const [, cur] = pop();
      if (done[cur]) continue;
      done[cur] = 1;
      if (cur === gi) { found = true; break; }
      const ci = cur % NX, cj = (cur / NX) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ci + di, b = cj + dj;
        if (a < 0 || b < 0 || a >= NX || b >= NZ || blocked[b * NX + a]) continue;
        if (di && dj && (blocked[cj * NX + a] || blocked[b * NX + ci])) continue; // no corner cutting
        const nx = b * NX + a, ng = gs[cur] + (di && dj ? 1.414 : 1);
        if (ng < gs[nx]) { gs[nx] = ng; from[nx] = cur; push([ng + hp(nx), nx]); }
      }
    }
    if (!found) return direct;
    const cells = [];
    for (let c = gi; c !== -1; c = from[c]) cells.push({ x: OX + GX0 + ((c % NX) + 0.5) * CELL, z: GZ0 + (((c / NX) | 0) + 0.5) * CELL });
    cells.reverse();
    const out = [];
    let i = 0;
    while (i < cells.length - 1) { // string-pull: skip waypoints we can already see past
      let j = cells.length - 1;
      while (j > i + 1 && !clearLine(cells[i].x, cells[i].z, cells[j].x, cells[j].z)) j--;
      out.push(cells[j]); i = j;
    }
    out.push({ x: x1, z: z1 });
    return out;
  };

  // ---------- runtime ----------
  let night = false, t = 0;
  const flagPos = flag.geometry.attributes.position, flagBase = flagPos.array.slice();
  const api = {
    on: false, outdoor: false, key: 'abuja', group, doors: [], nodes: [], spawns, path, clearLine, doorOf: () => null,
    colliders, losMeshes, pl, OX, H: 6, isAbuja: true,
    set(on) {
      api.on = on; group.visible = on;
      pl.forEach((l) => { l.visible = on && night; l.intensity = on && night ? 26 : 0; });
    },
    /** night: windows and lamps glow, real lights on */
    setNight(n) {
      night = !!n;
      for (const m of FACADES) m.emissiveIntensity = n ? 1.15 : 0.05;
      for (const s of lamps) s.material.opacity = n ? 0.85 : 0;
      MAT.lamp.color.set(n ? 0xffdca0 : 0xb8a888);
      pl.forEach((l) => { l.visible = api.on && night; l.intensity = api.on && night ? 26 : 0; });
    },
    // daylight city: keep the normal sun, sky and shadows (the game switches to night for zombies / bodycam)
    onEnter(w) { w.hemi.intensity = 0.7; },
    onLeave(w) { w.sun.position.copy(w.sunDir).multiplyScalar(140); w.sun.target.position.set(0, 0, 0); },
    forceOpen() {}, pound() {}, kick() {}, onEvent: null, nearestDoor() { return null; },
    update(dt, actors) {
      t += dt;
      for (let i = 0; i < flagPos.count; i++) { // flag ripples
        const x = flagBase[i * 3];
        flagPos.array[i * 3 + 2] = Math.sin(t * 5 + x * 2.2) * 0.12 * ((x + 1.8) / 3.6);
      }
      flagPos.needsUpdate = true;
      if (night) for (let i = 0; i < pl.length; i++) pl[i].intensity = 26 * (0.94 + 0.06 * Math.sin(t * 9 + i * 3.1)); // generator flicker
      // sky, sun glow, sun and its shadow follow the player (they live at the world origin)
      const p = actors && actors[0];
      if (p) {
        world.skyDome.position.set(p.x, 0, p.z);
        world.sunHalo.position.copy(world.sunDir).multiplyScalar(820).add(world.skyDome.position);
        world.sun.target.position.set(p.x, 0, p.z);
        world.sun.position.copy(world.sunDir).multiplyScalar(140).add(world.sun.target.position);
      }
    },
  };
  api.setNight(false);
  return api;
}
