// Port Harcourt night map: a market + motor park + petrol station after the outbreak.
// Open-air, dark, red gas-flare glow on the horizon, zinc-roof kiosks with pidgin signboards, yellow buses, kekes,
// generators, burnt cars. Built far away from the other maps (OX) and exposes the same API as facility.js
// (colliders, spawns, nav graph path/clearLine, update, set) so bots and zombies navigate it the same way.
// Everything static is merged per material so it stays light on phones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite } from './textures.js';
import { addCityBlocks } from './buildings.js';

export const OX = 5200;
const T = 4;

export function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function canvas(w = 256, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.repeat.set(rx, ry);
  return t;
}
export function speck(g, w, h, n, a, r, light = false) {
  for (let i = 0; i < n; i++) { g.fillStyle = light ? `rgba(255,255,255,${r() * a})` : `rgba(0,0,0,${r() * a})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
}

// ---------- textures ----------
export function texAsphalt() {
  const [c, g] = canvas(), r = rng(5);
  g.fillStyle = '#2d2d30'; g.fillRect(0, 0, 256, 256);
  speck(g, 256, 256, 900, 0.5, r); speck(g, 256, 256, 300, 0.12, r, true);
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) { g.beginPath(); let x = r() * 256, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 3; i++) { const x = r() * 256, y = r() * 256, rr = 14 + r() * 22; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(70,80,95,.55)'); gr.addColorStop(1, 'rgba(70,80,95,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  for (let i = 0; i < 2; i++) { const x = r() * 256, y = r() * 256, rr = 8 + r() * 14; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(95,8,8,.8)'); gr.addColorStop(1, 'rgba(95,8,8,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  return tex(c);
}
export function texDirt() {
  const [c, g] = canvas(), r = rng(9);
  g.fillStyle = '#4a3624'; g.fillRect(0, 0, 256, 256);
  speck(g, 256, 256, 1200, 0.4, r); speck(g, 256, 256, 400, 0.1, r, true);
  for (let i = 0; i < 6; i++) { const x = r() * 256, y = r() * 256, rr = 16 + r() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(30,22,14,.6)'); gr.addColorStop(1, 'rgba(30,22,14,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  return tex(c);
}
export function texFence() {
  const [c, g] = canvas(), r = rng(13);
  g.fillStyle = '#8a8a80'; g.fillRect(0, 0, 256, 256);
  speck(g, 256, 256, 500, 0.35, r);
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 3, 256);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(20,16,10,${r() * 0.18})`; g.fillRect(r() * 256, r() * 80, 2 + r() * 5, 60 + r() * 160); }
  for (let i = 0; i < 3; i++) { const x = r() * 256, y = 80 + r() * 150; g.fillStyle = 'rgba(90,6,8,.6)'; g.beginPath(); g.arc(x, y, 4 + r() * 8, 0, 6.3); g.fill(); g.fillRect(x - 1, y, 2.5, 20 + r() * 40); }
  return tex(c);
}
export function texZinc() {
  const [c, g] = canvas(), r = rng(17);
  g.fillStyle = '#6c5a4a'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) { g.fillStyle = 'rgba(255,230,200,.18)'; g.fillRect(x, 0, 4, 256); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 8, 0, 5, 256); }
  for (let i = 0; i < 40; i++) { const x = r() * 256, y = r() * 256, rr = 8 + r() * 24; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(130,60,20,.6)'); gr.addColorStop(1, 'rgba(130,60,20,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  return tex(c);
}
export function texPlank() {
  const [c, g] = canvas(), r = rng(19);
  for (let y = 0; y < 256; y += 32) { g.fillStyle = `rgb(${88 + r() * 30 | 0},${60 + r() * 20 | 0},${36 + r() * 14 | 0})`; g.fillRect(0, y, 256, 31); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, y + 31, 256, 1.5); }
  speck(g, 256, 256, 500, 0.3, r);
  return tex(c);
}
export function texBus() { // yellow commercial bus with a black stripe, rust and grime
  const [c, g] = canvas(), r = rng(23);
  g.fillStyle = '#d8a417'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#17120c'; g.fillRect(0, 118, 256, 22);
  speck(g, 256, 256, 600, 0.3, r);
  for (let i = 0; i < 24; i++) { g.fillStyle = `rgba(20,14,6,${r() * 0.22})`; g.fillRect(r() * 256, r() * 100, 2 + r() * 5, 50 + r() * 150); }
  for (let i = 0; i < 12; i++) { const x = r() * 256, y = 120 + r() * 130, rr = 5 + r() * 14; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(120,50,14,.6)'); gr.addColorStop(1, 'rgba(120,50,14,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  for (let i = 0; i < 4; i++) { const x = r() * 256, y = 40 + r() * 190; g.fillStyle = 'rgba(100,8,10,.7)'; g.beginPath(); g.arc(x, y, 4 + r() * 9, 0, 6.3); g.fill(); g.fillRect(x - 1, y, 2.5, 20 + r() * 50); }
  return tex(c);
}
export function texCrate() {
  const [c, g] = canvas(128, 128), r = rng(29);
  g.fillStyle = '#7a5a34'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#3a2814'; g.lineWidth = 6; g.strokeRect(3, 3, 122, 122);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 128); g.moveTo(128, 0); g.lineTo(0, 128); g.stroke();
  speck(g, 128, 128, 200, 0.3, r);
  return tex(c);
}

// pidgin / market signboards in one atlas (4 columns x 8 rows) so every sign shares a single material
export const SIGNS = [
  ['BUKA', '#b8321c', '#fff2cf'], ['BOLE & FISH', '#1f6a3a', '#fff5d6'], ['PEPPERSOUP', '#7a1a1a', '#ffe9b8'], ['POS · CASH OUT', '#1a4f9c', '#ffffff'],
  ['PURE WATER', '#1c78b8', '#ffffff'], ['PHONE REPAIR', '#222831', '#7fe0ff'], ['FRESH FISH', '#216a78', '#eaffff'], ['ABULA & AMALA', '#8a5a12', '#fff3c8'],
  ['GENERATOR REPAIR', '#c46a10', '#1a1208'], ['PROVISIONS', '#2f7a2a', '#f6ffe0'], ['TAILOR', '#6a2a7a', '#fff0ff'], ['BARBER', '#101820', '#ff6a5a'],
  ['BEER PARLOUR', '#5a3a12', '#ffd35a'], ['NEPA PLS TAKE LIGHT', '#222', '#ffe040'], ['GOD DEY', '#f2efe6', '#7a1a1a'], ['JESUS IS LORD', '#f2efe6', '#143a8a'],
  ['MILE 3 MARKET', '#143a22', '#ffe27a'], ['MOTOR PARK · ALL ROUTES', '#a8281c', '#ffffff'], ['FUEL STATION', '#1a6a3a', '#ffffff'], ['PORT HARCOURT · GARDEN CITY', '#0f3a1f', '#ffd75a'],
  ['BEWARE · ZOMBIE DEY', '#7a0000', '#ffffff'], ['OGA PAY HERE', '#333', '#ffffff'], ['SPARE PARTS', '#2a2a2a', '#ff9a30'], ['NO PARKING', '#a8281c', '#ffffff'],
  ['KEKE NAPEP', '#d8a417', '#111111'], ['MAMA PUT', '#8a2a5a', '#ffe9f4'], ['CHOP LIFE', '#2a4a8a', '#ffe9a0'], ['PH BOYS', '#222', '#9aff7a'],
  ['EVERYTHING FINISH', '#4a1a1a', '#ffb0a0'], ['GOD NO DEY SLEEP', '#1a1a3a', '#e0e0ff'], ['CHURCH THIS WAY', '#f2efe6', '#2a2a8a'], ['TOWN EXIT', '#14371f', '#ffe27a'],
];
export function texSigns() {
  const [c, g] = canvas(1024, 1024);
  const cw = 256, ch = 128;
  SIGNS.forEach(([txt, bg, fg], i) => {
    const x = (i % 4) * cw, y = ((i / 4) | 0) * ch;
    g.fillStyle = bg; g.fillRect(x, y, cw, ch);
    g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = 4; g.strokeRect(x + 5, y + 5, cw - 10, ch - 10); g.globalAlpha = 1;
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 44; g.font = `900 ${fs}px Arial Black, Impact, sans-serif`;
    const words = txt.split(' ');
    while (g.measureText(txt).width > cw - 24 && fs > 14) { fs -= 2; g.font = `900 ${fs}px Arial Black, Impact, sans-serif`; }
    if (g.measureText(txt).width > cw - 24 && words.length > 1) { // two lines
      const half = Math.ceil(words.length / 2);
      fs = 34; g.font = `900 ${fs}px Arial Black, Impact, sans-serif`;
      g.fillText(words.slice(0, half).join(' '), x + cw / 2, y + ch * 0.36); g.fillText(words.slice(half).join(' '), x + cw / 2, y + ch * 0.7);
    } else g.fillText(txt, x + cw / 2, y + ch / 2 + 2);
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; g.fillRect(x + Math.random() * cw, y + Math.random() * ch, 2 + Math.random() * 6, 2 + Math.random() * 6); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const _m = new THREE.Matrix4();
export function boxGeo(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile) {
    const uv = g.attributes.uv;
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * sizes[f][0] / T, uv.getY(i) * sizes[f][1] / T);
    }
  }
  return g;
}

export function buildPH(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'ph'; group.visible = false;
  scene.add(group);
  const R = rng(777);

  const signTex = texSigns();
  const MAT = {
    asphalt: new THREE.MeshStandardMaterial({ map: texAsphalt(), roughness: 0.55, metalness: 0.15 }),
    dirt: new THREE.MeshStandardMaterial({ map: texDirt(), color: 0xd8b090, roughness: 0.95 }),
    fence: new THREE.MeshStandardMaterial({ map: texFence(), roughness: 0.95 }),
    zinc: new THREE.MeshStandardMaterial({ map: texZinc(), roughness: 0.7, metalness: 0.35 }),
    plank: new THREE.MeshStandardMaterial({ map: texPlank(), roughness: 0.9 }),
    bus: new THREE.MeshStandardMaterial({ map: texBus(), roughness: 0.55, metalness: 0.3 }),
    crate: new THREE.MeshStandardMaterial({ map: texCrate(), roughness: 0.9 }),
    sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.15, metalness: 0.7 }),
    black: new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.9 }),
    conc: new THREE.MeshStandardMaterial({ color: 0x8a8a84, roughness: 0.95 }),
    burnt: new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.85, metalness: 0.2 }),
    car2: new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6, metalness: 0.4 }),
    red: new THREE.MeshStandardMaterial({ color: 0xa8281c, roughness: 0.55, metalness: 0.4 }),
    green: new THREE.MeshStandardMaterial({ color: 0x2a6a32, roughness: 0.6, metalness: 0.3 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xd8a417, roughness: 0.6, metalness: 0.3 }),
    white: new THREE.MeshStandardMaterial({ color: 0xcfcfc4, roughness: 0.7 }),
    goodsA: new THREE.MeshStandardMaterial({ color: 0xb8541c, roughness: 0.9 }),
    goodsB: new THREE.MeshStandardMaterial({ color: 0x3a7a2a, roughness: 0.9 }),
    goodsC: new THREE.MeshStandardMaterial({ color: 0xc8b070, roughness: 0.9 }),
    led: new THREE.MeshBasicMaterial({ color: 0x66ff8a, toneMapped: false }),
    lampHead: new THREE.MeshBasicMaterial({ color: 0xffb060, toneMapped: false }),
  };

  const buckets = new Map();
  const colliders = [];
  const addGeo = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    _m.compose(new THREE.Vector3(x + OX, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
  };
  const vbox = (w, h, d, mat, x, y, z, tile = null) => addGeo(boxGeo(w, h, d, tile), mat, x, y, z);
  const col = (x, y, z, w, h, d, opts = {}) => {
    const c = world.addBoxCollider(x + OX, y, z, w, h, d, opts);
    c.facility = true; colliders.push(c); return c;
  };
  const solid = (w, h, d, mat, x, y, z, tile = null, opts = {}) => { vbox(w, h, d, mat, x, y, z, tile); return col(x, y, z, w, h, d, opts); };
  /** signboard from the atlas, facing +z (ry=0), -z (PI), +x (PI/2), -x (-PI/2) */
  const sign = (cell, w, h, x, y, z, ry = 0) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv, cx = cell % 4, cy = (cell / 4) | 0;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i)) / 4, 1 - (cy + 1 - uv.getY(i)) / 8);
    addGeo(g, MAT.sign, x, y, z, 0, ry, 0);
  };
  const SIGN = (name) => SIGNS.findIndex((s) => s[0] === name);

  const XW = 60, ZW = 34; // half extents
  // ---------- ground ----------
  vbox(2 * XW + 24, 0.2, 2 * ZW + 24, MAT.dirt, 0, -0.1, 0, 'floor');
  col(0, -0.5, 0, 2 * XW + 24, 1, 2 * ZW + 24, { floorSlab: true });
  vbox(2 * XW, 0.04, 8, MAT.asphalt, 0, 0.02, 0, 'floor');             // main road
  vbox(8, 0.04, 2 * ZW, MAT.asphalt, -46, 0.025, 0, 'floor');           // motor park apron
  vbox(26, 0.04, 22, MAT.asphalt, 46, 0.025, 0, 'floor');              // petrol forecourt
  for (let x = -56; x <= 56; x += 6) if (Math.abs(x) > 4) vbox(2.4, 0.045, 0.16, MAT.white, x, 0.05, 0);

  // ---------- perimeter fence ----------
  const fence = (cx, cz, w, d) => solid(w, 3.2, d, MAT.fence, cx, 1.6, cz, 'wall');
  fence(0, -ZW - 0.2, 2 * XW + 0.8, 0.4); fence(0, ZW + 0.2, 2 * XW + 0.8, 0.4);
  fence(-XW - 0.2, 0, 0.4, 2 * ZW); fence(XW + 0.2, 0, 0.4, 2 * ZW);
  for (let i = -XW; i <= XW; i += 6) { // razor-wire posts
    vbox(0.12, 0.5, 0.12, MAT.black, i, 3.45, -ZW + 0.05); vbox(0.12, 0.5, 0.12, MAT.black, i, 3.45, ZW - 0.05);
  }
  sign(SIGN('MOTOR PARK · ALL ROUTES'), 6, 3, -XW + 0.45, 2.2, -8, Math.PI / 2);
  sign(SIGN('MILE 3 MARKET'), 6, 3, -20, 2.2, -ZW + 0.45, 0);
  sign(SIGN('GOD DEY'), 4, 2, 20, 2.2, -ZW + 0.45, 0);
  sign(SIGN('JESUS IS LORD'), 4, 2, -20, 2.2, ZW - 0.45, Math.PI);
  sign(SIGN('BEWARE · ZOMBIE DEY'), 4, 2, 20, 2.2, ZW - 0.45, Math.PI);
  sign(SIGN('FUEL STATION'), 6, 3, XW - 0.45, 2.2, 8, -Math.PI / 2);
  sign(SIGN('NEPA PLS TAKE LIGHT'), 4, 2, XW - 0.45, 2.2, -10, -Math.PI / 2);

  // ---------- market stalls (|x| <= 30, three rows each side of the road) ----------
  const goods = [MAT.goodsA, MAT.goodsB, MAT.goodsC, MAT.red];
  const SIGN_STALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 21, 22, 25, 26, 27];
  const stall = (x, z, face, w = 4, d = 2.4) => { // face: +1 opens toward +z, -1 toward -z
    solid(w, 2.2, d, MAT.plank, x, 1.1, z, 'wall');
    addGeo(boxGeo(w + 0.5, 0.1, d + 0.9), MAT.zinc, x, 2.42, z + face * 0.15, face * 0.1, 0, 0);
    vbox(w - 0.4, 0.35, 0.5, goods[(R() * 4) | 0], x, 1.0, z + face * (d / 2 + 0.2));  // goods on the counter
    sign(SIGN_STALL[(R() * SIGN_STALL.length) | 0], Math.min(3.2, w - 0.6), 0.8, x, 1.95, z + face * (d / 2 + 0.03), face > 0 ? 0 : Math.PI);
  };
  const rowsZ = [10, 16.5, 23];
  for (const s of [-1, 1]) {
    rowsZ.forEach((rz, ri) => {
      for (let x = -28; x <= 28; x += 7) {
        if (Math.abs(x) < 4 && ri === 0) continue; // keep the square open around the roundabout
        if (R() < 0.18) { // burnt-out / looted kiosk: rubble instead
          vbox(2.6, 0.5, 1.8, MAT.burnt, x, 0.25, s * rz); continue;
        }
        stall(x, s * rz, -s);
      }
    });
  }
  // market umbrellas, generators, sacks, tyres between the stalls
  for (let i = 0; i < 12; i++) {
    const x = -26 + i * 4.8 + (R() - 0.5), z = (i % 2 ? 1 : -1) * (7.2 + R() * 0.6);
    addGeo(new THREE.ConeGeometry(1.5, 0.5, 8), i % 3 ? MAT.red : MAT.yellow, x, 2.3, z);
    vbox(0.08, 2.3, 0.08, MAT.black, x, 1.15, z);
  }
  const genBox = (x, z) => {
    solid(1.1, 0.8, 0.7, MAT.green, x, 0.4, z);
    vbox(0.2, 0.12, 0.05, MAT.led, x, 0.7, z + 0.36);
  };
  [[-24, -14], [-8, 13.2], [10, -13.2], [26, 19.8], [-17, 19.8], [3, -19.8]].forEach(([x, z]) => genBox(x, z));
  const tyre = (x, z) => { addGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), MAT.black, x, 0.15, z); addGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), MAT.black, x, 0.45, z); col(x, 0.3, z, 0.8, 0.6, 0.8); };
  [[-10, 3.4], [12, -3.4], [-30, 6], [30, -6], [-3, 13.4], [4, -13.4]].forEach(([x, z]) => tyre(x, z));
  const crate = (x, z, s = 1, y0 = 0) => solid(s, s, s, MAT.crate, x, y0 + s / 2, z);
  [[-14, 5.2, 1], [-14.2, 5.3, 1, 1], [16, -5, 1.1], [-5, -5.2, 1], [22, 5.4, 1], [-22, -5.4, 1.1], [7, 5.3, 1], [-18, 13, 1]].forEach(([x, z, s, y0]) => crate(x, z, s, y0 || 0));

  // ---------- roundabout monument at the crossing ----------
  solid(3.2, 0.7, 3.2, MAT.conc, 0, 0.35, 0);
  solid(1.4, 4.2, 1.4, MAT.conc, 0, 2.8, 0);
  sign(SIGN('PORT HARCOURT · GARDEN CITY'), 3.6, 1.8, 0, 4.4, 0.75, 0);
  sign(SIGN('PORT HARCOURT · GARDEN CITY'), 3.6, 1.8, 0, 4.4, -0.75, Math.PI);

  // ---------- burnt cars on the road ----------
  const car = (x, z, along, mat = MAT.burnt) => {
    const w = along === 'x' ? 4.2 : 1.8, d = along === 'x' ? 1.8 : 4.2;
    solid(w, 0.9, d, mat, x, 0.65, z);
    vbox(along === 'x' ? 2.2 : 1.6, 0.6, along === 'x' ? 1.6 : 2.2, MAT.glass, x, 1.3, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.25, 10), MAT.black, x + sx * w * 0.38, 0.3, z + sz * d * 0.38, Math.PI / 2 * (along === 'x' ? 1 : 0), 0, along === 'x' ? 0 : Math.PI / 2);
  };
  car(-14, 2.2, 'x'); car(14, -2.2, 'x', MAT.car2); car(-26, -1.6, 'x', MAT.car2); car(27, 1.8, 'x');

  // ---------- motor park: yellow buses + keke ----------
  const bus = (x, z, along) => {
    const L = 9.5, W = 2.6, h = 2.9;
    const w = along === 'x' ? L : W, d = along === 'x' ? W : L;
    solid(w, h, d, MAT.bus, x, h / 2 + 0.3, z, 'wall');
    vbox(w + 0.02, 0.8, d + 0.02, MAT.glass, x, h - 0.4, z);                        // window band
    addGeo(boxGeo(w + 0.1, 0.06, d + 0.1), MAT.black, x, h + 0.33, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) addGeo(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 12), MAT.black, x + (along === 'x' ? a * 3.2 : b * (W / 2)), 0.5, z + (along === 'x' ? b * (W / 2) : a * 3.2), along === 'x' ? Math.PI / 2 : 0, 0, along === 'x' ? 0 : Math.PI / 2);
    sign(SIGN('MOTOR PARK · ALL ROUTES'), 2.6, 1.0, x + (along === 'x' ? 0 : -W / 2 - 0.02), h - 0.15, z + (along === 'x' ? W / 2 + 0.02 : 0), along === 'x' ? 0 : -Math.PI / 2);
  };
  bus(-45, -22, 'x'); bus(-45, 22, 'x'); bus(-36.5, -12, 'z'); bus(-36.5, 13, 'z'); bus(-53, 13, 'z');
  const keke = (x, z) => {
    solid(1.5, 1.35, 2.2, MAT.yellow, x, 0.85, z);
    vbox(1.5, 0.08, 2.0, MAT.black, x, 1.6, z);
    sign(SIGN('KEKE NAPEP'), 1.0, 0.5, x, 0.9, z + 1.12, 0);
  };
  [[-33, 4], [-40, -4], [-41, 6], [-31, -20], [-55, -12], [-31, 26], [-52, 28]].forEach(([x, z]) => keke(x, z));

  // ---------- petrol station ----------
  const px = 46;
  for (const [x, z] of [[px - 7, -7], [px + 7, -7], [px - 7, 7], [px + 7, 7]]) solid(0.6, 4.6, 0.6, MAT.white, x, 2.3, z);
  vbox(16, 0.5, 16, MAT.white, px, 4.85, 0); vbox(16.2, 0.2, 16.2, MAT.red, px, 5.2, 0);
  for (const [x, z] of [[px - 3.5, -2.4], [px - 3.5, 2.4], [px + 3.5, -2.4], [px + 3.5, 2.4]]) {
    solid(0.9, 1.6, 0.7, MAT.red, x, 0.8, z);
    vbox(0.7, 0.4, 0.05, MAT.led, x, 1.3, z + 0.36);
  }
  solid(10, 3.6, 6, MAT.conc, 52, 1.8, -26, 'wall');
  sign(SIGN('FUEL STATION'), 6, 2.2, 52, 2.6, -22.97, 0);
  solid(10, 3.6, 6, MAT.conc, 52, 1.8, 26, 'wall');
  sign(SIGN('PROVISIONS'), 5, 1.4, 52, 2.6, 22.97, Math.PI);
  solid(10, 2.8, 2.6, MAT.white, 34, 1.7, 25); // tanker
  addGeo(new THREE.CylinderGeometry(1.3, 1.3, 9, 14), MAT.white, 34, 2.2, 25, 0, 0, Math.PI / 2);
  sign(SIGN('NO PARKING'), 2, 1, 29.1, 2, 25, -Math.PI / 2);
  crate(40, -14, 1); crate(41.1, -14, 1); crate(56, 10, 1.2); crate(55, 14, 1);

  // ---------- uncompleted building (very Naija) ----------
  for (const x of [-30, -22, -14]) for (const z of [-32.4, -28.4, -27.4]) if (z !== -27.4 || x === -22) solid(0.6, 3.2, 0.6, MAT.conc, x, 1.6, z);
  vbox(17.2, 0.35, 6.6, MAT.conc, -22, 3.4, -30); // slab (visual only)
  for (const x of [-30, -22, -14]) for (const z of [-32.4, -28.4]) addGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 5), MAT.burnt, x, 4.3, z);
  sign(SIGN('EVERYTHING FINISH'), 4, 2, -22, 1.8, -33.6, 0);

  // ---------- lamps (sodium) ----------
  const lampSpots = lowEnd ? [[-48, -6], [-16, 5.5], [16, -5.5], [48, 6]] : [[-50, -8], [-26, 5.6], [0, -5.6], [26, 5.6], [50, 8]];
  for (const [x, z] of lampSpots) {
    vbox(0.2, 6, 0.2, MAT.black, x, 3, z); vbox(1.4, 0.2, 0.5, MAT.lampHead, x, 6.05, z);
  }
  // a few more dead lamp poles for silhouette
  for (const [x, z] of [[-34, -6], [34, -6], [-8, 6], [8, 6]]) vbox(0.2, 6, 0.2, MAT.black, x, 3, z);

  // ---------- merge static ----------
  const losMeshes = [];
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mesh.userData.noLos = mat === MAT.led || mat === MAT.lampHead || mat === MAT.sign;
    group.add(mesh);
    if (!mesh.userData.noLos && mat !== MAT.asphalt && mat !== MAT.dirt) losMeshes.push(mesh);
  }
  buckets.clear();

  // ---------- lights ----------
  const pl = [];
  for (const [x, z] of lampSpots) {
    const l = new THREE.PointLight(0xffa050, 0, 34, 1.5);
    l.position.set(x + OX, 5.6, z);
    l.visible = false; group.add(l); pl.push(l);
  }

  // ---------- real city blocks beyond the arena (CC0 Quaternius) ----------
  addCityBlocks(group, OX, [
    [-90, -10, 'L', Math.PI / 2], [-92, 24, 'M', Math.PI / 2], [-92, -44, 'S', Math.PI / 2],
    [90, -12, 'M', -Math.PI / 2], [92, 22, 'S', -Math.PI / 2], [92, 50, 'L', -Math.PI / 2],
    [-44, -66, 'S', 0], [-6, -68, 'L', 0], [34, -66, 'M', 0],
    [-36, 66, 'M', Math.PI], [8, 68, 'S', Math.PI], [50, 66, 'L', Math.PI],
  ], { col, lowEnd, farGround: true });

  // ---------- gas flares on the horizon (Niger Delta) ----------
  const flames = [];
  const flare = (x, z, hgt) => {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, hgt, 8), new THREE.MeshBasicMaterial({ color: 0x050303, fog: false }));
    stack.position.set(x + OX, hgt / 2, z); group.add(stack);
    const mk = (inner, outer, s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(inner, outer), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
      sp.position.set(x + OX, hgt + 2, z); sp.scale.set(s, s * 1.5, 1); group.add(sp); flames.push({ sp, s, ph: Math.random() * 9 });
    };
    mk('rgba(255,230,150,1)', 'rgba(255,120,20,0)', 9);
    mk('rgba(255,110,30,0.75)', 'rgba(255,40,10,0)', 60);
    mk('rgba(255,70,20,0.35)', 'rgba(255,30,10,0)', 180);
  };
  flare(78, -78, 34); flare(-96, 64, 40); flare(20, 96, 28);

  // ---------- navigation grid ----------
  const S = 3, X0 = -57, Z0 = -31;
  const NX = Math.floor((2 * 57) / S) + 1, NZ = Math.floor((2 * 31) / S) + 1;
  const wallBoxes = colliders.filter((c) => !c.door && !c.floorSlab && c.max.y > 1.0 && c.min.y < 1.2);
  const segBlocked = (x0, z0, x1, z1) => {
    for (const c of wallBoxes) {
      let t0 = 0, t1 = 1;
      const dx = x1 - x0, dz = z1 - z0;
      let ok = true;
      for (const [o, d, mn, mx] of [[x0, dx, c.min.x - 0.3, c.max.x + 0.3], [z0, dz, c.min.z - 0.3, c.max.z + 0.3]]) {
        if (Math.abs(d) < 1e-6) { if (o < mn || o > mx) { ok = false; break; } }
        else { let a = (mn - o) / d, b = (mx - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; } }
      }
      if (ok) return true;
    }
    return false;
  };
  const nodes = [], grid = new Array(NX * NZ).fill(-1);
  const inBox = (x, z, m) => { for (const c of wallBoxes) if (x > c.min.x - m && x < c.max.x + m && z > c.min.z - m && z < c.max.z + m) return true; return false; };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x = X0 + i * S + OX, z = Z0 + j * S;
    if (inBox(x, z, 0.8)) continue;
    grid[i * NZ + j] = nodes.length; nodes.push({ x, z, adj: [], i, j });
  }
  for (const n of nodes) {
    for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const i = n.i + di, j = n.j + dj;
      if (i < 0 || i >= NX || j < 0 || j >= NZ) continue;
      const k = grid[i * NZ + j]; if (k < 0) continue;
      const o = nodes[k];
      if (segBlocked(n.x, n.z, o.x, o.z)) continue;
      n.adj.push(k); o.adj.push(nodes.indexOf(n));
    }
  }
  const clearLine = (x0, z0, x1, z1) => !segBlocked(x0, z0, x1, z1);
  const nearest = (x, z) => {
    const ci = Math.round((x - OX - X0) / S), cj = Math.round((z - Z0) / S);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= 4 && best < 0; r++) {
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        if (i < 0 || i >= NX || j < 0 || j >= NZ) continue;
        if (r > 0 && Math.abs(i - ci) < r && Math.abs(j - cj) < r) continue;
        const k = grid[i * NZ + j]; if (k < 0) continue;
        const d = (nodes[k].x - x) ** 2 + (nodes[k].z - z) ** 2;
        if (d < bd && !segBlocked(x, z, nodes[k].x, nodes[k].z)) { bd = d; best = k; }
      }
    }
    if (best >= 0) return best;
    for (let k = 0; k < nodes.length; k++) { const d = (nodes[k].x - x) ** 2 + (nodes[k].z - z) ** 2; if (d < bd) { bd = d; best = k; } }
    return best;
  };
  const path = (fx, fz, tx, tz) => {
    const s = nearest(fx, fz), g = nearest(tx, tz);
    if (s < 0 || g < 0) return [{ x: tx, z: tz }];
    const heap = [[0, s]], came = new Map(), gS = new Map([[s, 0]]), closed = new Set();
    const h = (i) => Math.hypot(nodes[i].x - nodes[g].x, nodes[i].z - nodes[g].z);
    const push = (f, i) => { heap.push([f, i]); let a = heap.length - 1; while (a > 0) { const p = (a - 1) >> 1; if (heap[p][0] <= heap[a][0]) break; [heap[p], heap[a]] = [heap[a], heap[p]]; a = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let a = 0; for (;;) { const l = 2 * a + 1, r = l + 1; let m = a; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === a) break; [heap[m], heap[a]] = [heap[a], heap[m]]; a = m; } } return top; };
    while (heap.length) {
      const cur = pop()[1];
      if (closed.has(cur)) continue;
      if (cur === g) {
        const pts = []; let n = cur;
        while (n !== undefined) { pts.push({ x: nodes[n].x, z: nodes[n].z }); n = came.get(n); }
        pts.reverse(); pts.push({ x: tx, z: tz });
        // string-pull: skip every waypoint that is already in clear line of sight
        const out = []; let ax = fx, az = fz, i = 0;
        while (i < pts.length) {
          let j = pts.length - 1;
          while (j > i && !clearLine(ax, az, pts[j].x, pts[j].z)) j--;
          out.push(pts[j]); ax = pts[j].x; az = pts[j].z; i = j + 1;
        }
        return out;
      }
      closed.add(cur);
      for (const nb of nodes[cur].adj) {
        if (closed.has(nb)) continue;
        const tg = gS.get(cur) + Math.hypot(nodes[cur].x - nodes[nb].x, nodes[cur].z - nodes[nb].z);
        if (tg < (gS.get(nb) ?? Infinity)) { came.set(nb, cur); gS.set(nb, tg); push(tg + h(nb), nb); }
      }
    }
    return [{ x: tx, z: tz }];
  };

  // ---------- spawn layouts ----------
  const snap = (x, z) => { const n = nodes[nearest(x + OX, z)]; return [n.x, 0, n.z]; };
  const W = (x, z) => snap(x, z);
  const spawns = {
    player: [-54 + OX, 0, 0, -Math.PI / 2],
    enemies: [
      { p: W(46, -10), patrol: [W(46, -10), W(40, -16)] }, { p: W(44, 10), patrol: [W(44, 10), W(38, 16)] },
      { p: W(52, 0), patrol: [W(52, 0), W(56, -8)] }, { p: W(34, -4), patrol: [W(34, -4), W(30, 4)] },
      { p: W(28, -19), patrol: [W(28, -19), W(20, -19)] }, { p: W(28, 19), patrol: [W(28, 19), W(20, 19)] },
    ],
    allies: [W(-52, -4), W(-52, 4)],
    ffa: [W(50, -6), W(-50, 6), W(-20, -13), W(20, 13), W(-10, 19), W(12, -19), W(0, -28), W(0, 28)],
    train: [W(-34, 0), W(-22, 0), W(-10, 0), W(10, 0), W(22, 0), W(40, 0)],
    zones: [{ id: 'A', x: OX, y: 0.15, z: 7 }, { id: 'B', x: OX + 40, y: 0.15, z: 0 }, { id: 'C', x: OX - 40, y: 0.15, z: 0 }],
    zombie: [W(-56, -30), W(-56, 30), W(56, -30), W(56, 30), W(0, -30), W(0, 30), W(-30, -20), W(30, 20), W(30, -20), W(-30, 20)].map((p) => ({ p })),
    ffaDoors: [],
    lurk: [], // alley gaps between kiosks where zombies wait in the dark
  };
  for (const gx of [-24.5, -17.5, -10.5, -3.5, 3.5, 10.5, 17.5, 24.5]) for (const z of [-23, -16.5, -10, 10, 16.5, 23]) spawns.lurk.push({ p: snap(gx, z) });

  // ---------- runtime ----------
  const api = {
    on: false, outdoor: true, key: 'ph', group, doors: [], nodes, spawns, path, clearLine, doorOf: () => null, OX, colliders, losMeshes, pl, H: 6,
    set(on) {
      api.on = on; group.visible = on;
      pl.forEach((l) => { l.visible = on; l.intensity = on ? 20 : 0; });
    },
    forceOpen() {}, pound() {}, kick() {}, onEvent: null, nearestDoor() { return null; },
    update(dt, actors) {
      api.t = (api.t || 0) + dt;
      const t = api.t;
      // sodium lamps flicker (dying grid)
      pl.forEach((l, i) => {
        const dip = Math.sin(t * (7 + i * 3.1) + i) * Math.sin(t * 2.3 + i * 5) > 0.82 ? 0.25 : 1;
        l.intensity = (api.lampBase || 20) * dip * (0.92 + 0.08 * Math.sin(t * 31 + i));
      });
      for (const f of flames) { const k = 1 + 0.12 * Math.sin(t * 9 + f.ph) + 0.08 * Math.sin(t * 23 + f.ph * 2); f.sp.scale.set(f.s * k, f.s * 1.5 * k, 1); }
      // keep the sky dome and sun glow centred on the player (they live at the world origin)
      const p = actors && actors[0];
      if (p) { world.skyDome.position.set(p.x, 0, p.z); world.sunHalo.position.copy(world.sunDir).multiplyScalar(820).add(world.skyDome.position); }
    },
  };
  return api;
}
