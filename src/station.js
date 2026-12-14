// Kōenji-style abandoned station: an overgrown island platform under a broken canopy, a dead commuter train you can walk through,
// a flooded track full of lily pads, vending machines, fare gates, vines and trees. Inspired by norio's "Kōenji Station" demo
// (https://github.com/norio/tokyo-platform, MIT). Everything here is original and procedural (canvas textures + boxes), merged
// into a handful of meshes so it stays light on phones. Built far from the other maps (OX).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, canvas, tex, boxGeo } from './ph.js';
import { glowSprite } from './textures.js';
import { addCityBlocks } from './buildings.js';

export const OX = 11000;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _Y = new THREE.Vector3(0, 1, 0);

// ---------------- textures ----------------
function texConcrete(base = '#9a9a92', moss = 0.35, seed = 3) {
  const [c, g] = canvas(256, 256), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) { const k = 120 + r() * 70 | 0; g.fillStyle = `rgba(${k},${k},${k - 4},${r() * 0.2})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  g.strokeStyle = 'rgba(20,20,20,.3)'; g.lineWidth = 1;
  for (let i = 0; i < 9; i++) { let x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  for (let i = 0; i < 60 * moss; i++) { const x = r() * 256, y = r() * 256, rr = 6 + r() * 24, gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(${60 + r() * 30 | 0},${110 + r() * 40 | 0},${30 + r() * 20 | 0},.75)`); gr.addColorStop(1, 'rgba(60,110,30,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  return tex(c);
}
function texBallast() {
  const [c, g] = canvas(256, 256), r = rng(8);
  g.fillStyle = '#5b5750'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const k = 60 + r() * 90 | 0; g.fillStyle = `rgb(${k},${k - 3},${k - 8})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 1.5 + r() * 3, 1 + r() * 2, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(70,120,40,${0.2 + r() * 0.3})`; g.fillRect(r() * 256, r() * 256, 3 + r() * 10, 2 + r() * 6); }
  return tex(c);
}
function texGrassTuft() { // alpha-tested crossed-quad grass
  const [c, g] = canvas(128, 128), r = rng(11);
  for (let i = 0; i < 46; i++) {
    const x = 10 + r() * 108, h = 50 + r() * 70, lean = (r() - 0.5) * 40, gr = 90 + r() * 90 | 0;
    g.strokeStyle = `rgb(${40 + r() * 50 | 0},${gr},${25 + r() * 30 | 0})`; g.lineWidth = 2 + r() * 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texLeaves(seed = 5) { // dense ivy / foliage, alpha-tested
  const [c, g] = canvas(256, 256), r = rng(seed);
  for (let i = 0; i < 360; i++) {
    const x = r() * 256, y = r() * 256, s = 7 + r() * 10, a = r() * 6.28, k = r();
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${60 + k * 60 | 0},${130 + k * 90 | 0},${40 + k * 35 | 0})`;
    g.beginPath(); g.ellipse(0, 0, s, s * 0.6, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(20,60,15,.5)'; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texTrain() { // 20 m x 3.4 m side: silver steel, orange stripe, dark windows, rust streaks
  const [c, g] = canvas(1024, 192), r = rng(21);
  g.fillStyle = '#b9bdbd'; g.fillRect(0, 0, 1024, 192);
  g.fillStyle = '#d26a1c'; g.fillRect(0, 118, 1024, 26);
  g.fillStyle = '#16181a'; for (let i = 0; i < 6; i++) { g.fillRect(34 + i * 168, 36, 118, 62); }
  g.fillStyle = 'rgba(100,150,200,.35)'; for (let i = 0; i < 6; i++) g.fillRect(34 + i * 168, 36, 118, 14);
  for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(${90 + r() * 40 | 0},${50 + r() * 20 | 0},20,${r() * 0.25})`; g.fillRect(r() * 1024, r() * 192, 2 + r() * 6, 20 + r() * 110); }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(40,110,30,${r() * 0.4})`; g.fillRect(r() * 1024, 120 + r() * 72, 2 + r() * 5, 2 + r() * 12); } // moss creeping up from the bottom
  return tex(c);
}
function texVending(seed) {
  const [c, g] = canvas(128, 256), r = rng(seed);
  const body = ['#c82828', '#2b6cb8', '#e8e8e2', '#2a8a4a'][seed % 4];
  g.fillStyle = body; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#10161c'; g.fillRect(10, 14, 108, 150);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(${r() * 360 | 0},65%,${45 + r() * 20 | 0}%)`; g.fillRect(14 + i * 17, 20 + row * 36, 12, 26); }
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(10, 14, 108, 24);
  g.fillStyle = '#222'; g.fillRect(14, 176, 100, 16); g.fillStyle = '#ffe27a'; g.fillRect(90, 200, 22, 8);
  for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(30,70,20,${r() * 0.4})`; g.fillRect(r() * 128, 170 + r() * 86, 2 + r() * 4, 2 + r() * 8); }
  return tex(c);
}
function texSign(top, sub, badge) {
  const [c, g] = canvas(512, 160);
  g.fillStyle = '#f2f2ec'; g.fillRect(0, 0, 512, 160);
  g.fillStyle = '#2f8f4a'; g.fillRect(0, 0, 512, 22); g.fillRect(0, 138, 512, 22);
  g.fillStyle = '#1a1a1a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 74px Rajdhani, Arial, sans-serif'; g.fillText(top, 270, 70);
  g.font = '600 30px Rajdhani, Arial, sans-serif'; g.fillText(sub, 270, 116);
  g.fillStyle = '#2f8f4a'; g.beginPath(); g.arc(62, 82, 38, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 34px Rajdhani, Arial, sans-serif'; g.fillText(badge, 62, 84);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(40,100,30,${Math.random() * 0.35})`; g.fillRect(Math.random() * 512, Math.random() * 160, 2 + Math.random() * 10, 2 + Math.random() * 20); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function texFacade() { // station building: tile + shuttered shop windows, overgrown
  const [c, g] = canvas(256, 128), r = rng(31);
  g.fillStyle = '#c9c4b4'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 5; i++) { g.fillStyle = '#1b2228'; g.fillRect(12 + i * 50, 24, 36, 60); g.fillStyle = 'rgba(120,170,200,.25)'; g.fillRect(12 + i * 50, 24, 36, 12); }
  g.fillStyle = '#2f8f4a'; g.fillRect(0, 100, 256, 8);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(50,110,30,${r() * 0.45})`; g.fillRect(r() * 256, r() * 128, 2 + r() * 5, 4 + r() * 22); }
  return tex(c);
}
function texWater() {
  const [c, g] = canvas(256, 256), r = rng(41);
  g.fillStyle = '#4aa6b4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 6 + r() * 12, x + 40 + r() * 30, y); g.stroke(); }
  return tex(c, 14, 3);
}

export function buildStation(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'station'; group.visible = false;
  scene.add(group);
  const r = rng(1987);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const alpha = (map, o = {}) => new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, ...o });
  const MAT = {
    conc: std({ map: texConcrete() }), concMoss: std({ map: texConcrete('#a2a49a', 0.55, 7) }), concDark: std({ map: texConcrete('#6e6f6a', 0.5, 9) }),
    ballast: std({ map: texBallast() }),
    steel: std({ color: 0x6d7276, roughness: 0.55, metalness: 0.6 }), rust: std({ color: 0x7a4a30, roughness: 0.85, metalness: 0.4 }),
    dark: std({ color: 0x1d2024, roughness: 0.7 }), rail: std({ color: 0x5a4a3c, roughness: 0.5, metalness: 0.7 }),
    yellow: std({ color: 0xd8b52a, roughness: 0.7 }), wood: std({ color: 0x6a4a2c }),
    train: std({ map: texTrain(), metalness: 0.2, roughness: 0.6 }), trainIn: new THREE.MeshStandardMaterial({ color: 0xb9c2b0, roughness: 0.9, emissive: 0x4a5a4a, emissiveIntensity: 0.55 }), seat: new THREE.MeshStandardMaterial({ color: 0x3a7a4c, roughness: 0.9, emissive: 0x2a5a38, emissiveIntensity: 0.7 }),
    lit: new THREE.MeshStandardMaterial({ color: 0xdfe8ef, emissive: 0xdfe8ef, emissiveIntensity: 0.12, roughness: 0.4 }),
    facade: std({ map: texFacade() }),
    bark: std({ color: 0x4c3a28 }), leaf: std({ color: 0x4f8a2e, roughness: 0.9 }), leaf2: std({ color: 0x6aa238, roughness: 0.9 }),
    ivy: alpha(texLeaves(5)), ivy2: alpha(texLeaves(6)), tuft: alpha(texGrassTuft(), { roughness: 1 }),
    glass: std({ color: 0x20303a, roughness: 0.1, metalness: 0.6, transparent: true, opacity: 0.8 }),
    wire: std({ color: 0x151515, roughness: 0.6 }),
    pad: std({ color: 0x4f9a3a, roughness: 0.8 }), flower: std({ color: 0xf6e7f0, roughness: 0.7 }),
  };
  const vend = [0, 1, 2, 3].map((i) => new THREE.MeshStandardMaterial({ map: texVending(i), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0, roughness: 0.5, metalness: 0.2 }));
  const waterTex = texWater();
  const water = new THREE.MeshStandardMaterial({ map: waterTex, color: 0xaadde4, transparent: true, opacity: 0.78, roughness: 0.06, metalness: 0.15, envMapIntensity: 1.6 });
  const SIGN = new THREE.MeshBasicMaterial({ map: texSign('KŌENJI', 'Koenji · Chuo Line', 'JC07'), toneMapped: false });

  const buckets = new Map();
  const colliders = [], losMeshes = [], lamps = [], pl = [];
  const addGeo = (geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) => {
    _q.setFromEuler(new THREE.Euler(rx, ry, rz)); _p.set(x + OX, y, z); _m.compose(_p, _q, _s); geo.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
  };
  const vbox = (w, h, d, mat, x, y, z, tile = 0, ry = 0, rx = 0, rz = 0) => addGeo(boxGeo(w, h, d, tile), mat, x, y, z, ry, rx, rz);
  const col = (x, y, z, w, h, d, o = {}) => { const c = world.addBoxCollider(x + OX, y, z, w, h, d, o); c.facility = true; colliders.push(c); return c; };
  const solid = (w, h, d, mat, x, y, z, tile = 0) => { vbox(w, h, d, mat, x, y, z, tile); return col(x, y, z, w, h, d); };

  // ---------- ground ----------
  const gm = new THREE.MeshStandardMaterial({ map: texConcrete('#86906e', 1.3, 12), roughness: 1 }); gm.map.repeat.set(30, 20);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), gm);
  ground.rotation.x = -Math.PI / 2; ground.position.set(OX, 0.01, 0); ground.receiveShadow = true; group.add(ground);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x4d6a34, roughness: 1 }));
  far.rotation.x = -Math.PI / 2; far.position.set(OX, -0.2, 0); group.add(far);
  col(0, -0.5, 0, 600, 1, 600);

  // ---------- tracks: A (z -7) holds the dead train, B (z +8) is flooded ----------
  const bed = (z0, z1) => vbox(120, 0.12, z1 - z0, MAT.ballast, 0, 0.06, (z0 + z1) / 2, 4);
  bed(-10.5, -5.5); bed(5.5, 12);
  for (const tz of [-7, 8.5]) {
    for (const sx of [-0.72, 0.72]) vbox(120, 0.16, 0.14, MAT.rail, 0, 0.2, tz + sx);
    for (let x = -59.5; x < 60; x += 0.9) vbox(0.26, 0.1, 2.5, MAT.wood, x, 0.16, tz);
  }
  const wtr = new THREE.Mesh(new THREE.PlaneGeometry(120, 6.4), water);
  wtr.rotation.x = -Math.PI / 2; wtr.position.set(OX, 0.17, 8.7); group.add(wtr);
  const wtr2 = wtr.clone(); wtr2.scale.set(1, 0.18, 1); wtr2.position.set(OX, 0.15, -10.9); wtr2.visible = true; group.add(wtr2);
  for (let i = 0; i < 90; i++) { // lily pads and flowers on the flooded track
    const x = -58 + r() * 116, z = 5.8 + r() * 5.8, s = 0.28 + r() * 0.35;
    const pad = new THREE.CircleGeometry(s, 8); pad.rotateX(-Math.PI / 2); addGeo(pad, MAT.pad, x, 0.19, z, r() * 6);
    if (r() < 0.28) { const f = new THREE.CircleGeometry(0.1, 6); f.rotateX(-Math.PI / 2); addGeo(f, MAT.flower, x + 0.05, 0.2, z); }
  }

  // ---------- island platform ----------
  const PL = 0.5;
  vbox(104, PL, 11, MAT.concMoss, 0, PL / 2, 0, 5); col(0, PL / 2, 0, 104, PL, 11);
  vbox(104, 0.02, 0.5, MAT.yellow, 0, PL + 0.01, 5.0); vbox(104, 0.02, 0.5, MAT.yellow, 0, PL + 0.01, -5.0); // tactile edge strips
  for (let x = -52; x <= 52; x += 26) { // platform end ramps down to the track level
    vbox(4, 0.04, 11, MAT.concMoss, x < 0 ? -54 : 54, PL / 2, 0, 5, 0, 0, x < 0 ? 0.13 : -0.13);
  }

  // ---------- canopy: girder strips (light shafts) with a collapsed bay ----------
  const COL_Z = [-4.2, 4.2];
  for (let x = -48; x <= 48; x += 8) for (const z of COL_Z) {
    solid(0.5, 4.1, 0.5, MAT.steel, x, PL + 2.05, z);
    vbox(0.9, 0.5, 0.9, MAT.conc, x, PL + 0.25, z);
    if (r() < 0.8) vbox(0.9, 3.4, 0.9, MAT.ivy, x, PL + 2.0, z, 0, 0.7);        // ivy wrapped columns
  }
  const RY = PL + 4.3;
  for (let x = -52; x <= 52; x += 8) {
    if (x > 6 && x < 22) { // collapsed bay: bent beams on the floor
      if (x === 14) { vbox(7, 0.3, 0.3, MAT.rust, x - 2, PL + 0.5, 1.5, 0, 0, 0.2); vbox(6, 0.3, 0.3, MAT.rust, x + 2, PL + 0.8, -2, 0.5, 0.15, 0); }
      continue;
    }
    vbox(0.5, 0.55, 11.2, MAT.steel, x, RY, 0);                                  // cross girder
    for (let k = 0; k < 5; k++) if (r() < 0.8) vbox(1.1, 0.1, 11.2, MAT.concDark, x - 3 + k * 1.5, RY + 0.32, 0, 0); // roof slats with gaps for sunlight
  }
  for (let x = -52; x <= 52; x += 8) if (!(x > 6 && x < 22)) for (const z of [-5.4, 5.4, 0]) vbox(8, 0.3, 0.3, MAT.steel, x + 4, RY, z);
  for (let i = 0; i < 60; i++) { // vines hanging from the canopy
    const x = -52 + r() * 104; if (x > 6 && x < 22) continue;
    const z = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 5), h = 1.2 + r() * 3;
    vbox(0.5, h, 0.04, MAT.ivy2, x, RY - h / 2, z, 0, r() * 3);
  }
  for (let x = -44; x <= 44; x += 12) if (!(x > 6 && x < 22)) { // fluorescent tubes
    const t = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.2), MAT.lit); t.position.set(OX + x, RY - 0.4, -3.2); group.add(t); lamps.push(t);
    const t2 = t.clone(); t2.position.z = 3.2; group.add(t2); lamps.push(t2);
  }

  // ---------- platform furniture ----------
  const vendAt = (x, z, ry, i) => { solid(1.0, 1.9, 0.8, vend[i % 4], x, PL + 0.95, z, 0); };
  for (let k = 0; k < 5; k++) vendAt(-40 + k * 1.05, -2.6, 0, k);
  for (let k = 0; k < 4; k++) vendAt(24 + k * 1.05, 2.8, 0, k + 2);
  for (const bx of [-30, -18, 30, 42]) { solid(2.2, 0.5, 0.55, MAT.rust, bx, PL + 0.25, 3.3 * (bx < 0 ? -1 : 1)); vbox(2.2, 0.6, 0.1, MAT.rust, bx, PL + 0.8, 3.55 * (bx < 0 ? -1 : 1)); }
  // fare gates
  for (let k = 0; k < 4; k++) { solid(0.4, 1.0, 1.4, MAT.steel, -22 + k * 2.2, PL + 0.5, 0.0); vbox(0.43, 0.06, 1.42, MAT.yellow, -22 + k * 2.2, PL + 1.03, 0); }
  // waiting room kiosk (walk-in)
  const kx = 36, kz = -1;
  solid(7, 3, 0.25, MAT.facade, kx, PL + 1.5, kz - 2.2, 7); solid(0.25, 3, 4.4, MAT.facade, kx - 3.5, PL + 1.5, kz, 7);
  solid(0.25, 3, 1.4, MAT.facade, kx + 3.5, PL + 1.5, kz - 1.5, 7); solid(0.25, 3, 1.4, MAT.facade, kx + 3.5, PL + 1.5, kz + 1.5, 7);
  vbox(7.6, 0.3, 5, MAT.concDark, kx, PL + 3.15, kz);
  // station signs
  for (const x of [-30, 0, 30]) for (const z of [-2.5, 2.5]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.06), SIGN); m.position.set(OX + x, PL + 3.0, z < 0 ? z - 0.05 : z + 0.05); m.rotation.y = z < 0 ? Math.PI : 0; group.add(m); vbox(0.08, 2.4, 0.08, MAT.steel, x, PL + 1.8, z < 0 ? z - 0.1 : z + 0.1); }

  // ---------- the dead train on track A: walk-through cars ----------
  const TZ0 = -5.5, CAR_L = 19.5;
  const car = (cx) => {
    const Z0 = -8.5, Z1 = TZ0, W = Z1 - Z0, cz = (Z0 + Z1) / 2, Y0 = PL, Hh = 3.1;
    vbox(CAR_L, PL, W, MAT.dark, cx, PL / 2, cz); col(cx, PL / 2, cz, CAR_L, PL, W);                      // undercarriage
    vbox(CAR_L - 0.1, 0.12, W - 0.2, MAT.trainIn, cx, Y0 + 0.06, cz);                                       // interior floor
    solid(CAR_L, 0.3, W, MAT.train, cx, Y0 + Hh + 0.15, cz);                                                // roof
    for (const e of [-1, 1]) solid(0.2, Hh, W, MAT.train, cx + e * (CAR_L / 2 - 0.1), Y0 + Hh / 2, cz);      // end walls
    // side walls with three door gaps each (1.6 m)
    const doors = [-6.5, 0, 6.5];
    for (const sz of [Z0 + 0.1, Z1 - 0.1]) {
      let from = -CAR_L / 2 + 0.2;
      for (const dc of [...doors, CAR_L / 2 + 0.8]) {
        const to = Math.min(dc - 0.8, CAR_L / 2 - 0.2);
        if (to > from + 0.1) { const w = to - from; const m = new THREE.BoxGeometry(w, Hh, 0.2); // keep the livery uv 1:1 per car
          const uv = m.attributes.uv; const u0 = (from + CAR_L / 2) / CAR_L, u1 = (to + CAR_L / 2) / CAR_L;
          for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
          addGeo(m, MAT.train, cx + (from + to) / 2, Y0 + Hh / 2, sz); col(cx + (from + to) / 2, Y0 + Hh / 2, sz, w, Hh, 0.2);
          vbox(w, Hh - 0.3, 0.04, MAT.trainIn, cx + (from + to) / 2, Y0 + Hh / 2 - 0.1, sz + (sz < cz ? 0.12 : -0.12)); } // inner lining
        from = dc + 0.8;
      }
      vbox(CAR_L - 0.4, 0.5, 0.2, MAT.train, cx, Y0 + Hh - 0.25, sz); // header over the doors
    }
    for (let k = -4; k <= 4; k++) { if (Math.abs(k) < 1) continue; const sx = cx + k * 2; // bench seats along both walls
      vbox(1.5, 0.12, 0.5, MAT.seat, sx, Y0 + 0.5, Z0 + 0.55); vbox(1.5, 0.45, 0.1, MAT.seat, sx, Y0 + 0.78, Z0 + 0.32);
      vbox(1.5, 0.12, 0.5, MAT.seat, sx, Y0 + 0.5, Z1 - 0.55); vbox(1.5, 0.45, 0.1, MAT.seat, sx, Y0 + 0.78, Z1 - 0.32); }
    for (let k = -4; k <= 4; k += 2) vbox(0.05, Hh - 0.2, 0.05, MAT.steel, cx + k * 2 + 1, Y0 + Hh / 2, cz);        // grab poles
    vbox(CAR_L - 0.5, 0.04, W - 0.5, MAT.trainIn, cx, Y0 + Hh - 0.02, cz);
    vbox(CAR_L - 1, 0.04, 0.9, MAT.lit, cx, Y0 + Hh - 0.06, cz);
    for (let i = 0; i < 22; i++) vbox(0.5 + r(), 0.04, 0.35 + r() * 0.6, MAT.ivy, cx + (r() - 0.5) * (CAR_L - 2), Y0 + Hh + 0.34, cz + (r() - 0.5) * 2, 0, r() * 3); // moss on the roof
  };
  for (const cx of [-20.5, 0, 20.5]) car(cx);

  // ---------- overhead line pylons, wires ----------
  for (let x = -56; x <= 56; x += 16) {
    solid(0.35, 7.4, 0.35, MAT.steel, x, 3.7, 13.2);
    vbox(0.2, 0.2, 7.6, MAT.steel, x, 6.9, 9.6);
    vbox(0.15, 0.7, 0.15, MAT.steel, x, 6.4, 6.6);
  }
  for (const [z, y] of [[6.6, 6.0], [-7.5, 6.9], [-6.2, 6.9]]) vbox(120, 0.04, 0.04, MAT.wire, 0, y, z);

  // ---------- north: ticket hall block ----------
  solid(44, 8, 9, MAT.facade, -14, 4, -33, 8);
  vbox(44.6, 0.5, 9.6, MAT.concDark, -14, 8.2, -33);
  for (let i = 0; i < 18; i++) vbox(0.5 + r() * 2, 0.06, 0.4 + r() * 2, MAT.ivy, -35 + r() * 44, 8.5, -37 + r() * 8, 0, r() * 3);
  for (let k = 0; k < 6; k++) vendAt(-32 + k * 1.05, -27.9, 0, k);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), SIGN); sg.position.set(OX - 14, 6.2, -28.4); group.add(sg);

  // ---------- perimeter walls (overgrown retaining walls) + tunnel mouths ----------
  const wall = (x, z, w, d, h = 9) => { solid(w, h, d, MAT.concMoss, x, h / 2, z, 6); vbox(w + 0.1, h * 0.55, d + 0.1, MAT.ivy, x, h * 0.72, z, 0, 0.001); };
  wall(0, 40.5, 122, 1.5); wall(0, -41.2, 122, 1.5); wall(-60.8, 0, 1.5, 82); wall(60.8, 0, 1.5, 82);
  for (const sx of [-60, 60]) for (const tz of [-7, 8.5]) { vbox(1.0, 5.2, 5, MAT.dark, sx, 2.6, tz); vbox(1.4, 0.7, 6, MAT.concDark, sx, 5.4, tz); }

  // ---------- overgrown yards: trees, bushes, grass, rubble ----------
  const tree = (x, z, s = 1) => {
    const h = (5 + r() * 3) * s;
    solid(0.55 * s, h, 0.55 * s, MAT.bark, x, h / 2, z);
    for (let k = 0; k < 4; k++) { const g = new THREE.IcosahedronGeometry((2.2 + r() * 1.6) * s, 1); addGeo(g, r() < 0.5 ? MAT.leaf : MAT.leaf2, x + (r() - 0.5) * 2.4, h + 0.6 + r() * 2, z + (r() - 0.5) * 2.4); }
  };
  for (let i = 0; i < 20; i++) { const x = -56 + r() * 112; const z = (r() < 0.5 ? -1 : 1) * (16 + r() * 22); if (z < -22 && x > -36 && x < 8) continue; tree(x, z, 0.8 + r() * 0.6); }
  for (let i = 0; i < 26; i++) { const x = -56 + r() * 112, z = (r() < 0.5 ? -1 : 1) * (14 + r() * 24); if (z < -24 && x > -36 && x < 8) continue; const g = new THREE.IcosahedronGeometry(0.7 + r() * 0.9, 1); g.scale(1, 0.75, 1); addGeo(g, MAT.leaf, x, 0.5, z); }
  for (let i = 0; i < 14; i++) { const x = -54 + r() * 108, z = (r() < 0.5 ? -1 : 1) * (14 + r() * 16); if (z < -24 && x > -36 && x < 8) continue; solid(1.2 + r() * 1.6, 0.8 + r() * 0.8, 1.2 + r() * 1.4, MAT.concDark, x, 0.5, z, 3); } // rubble cover
  for (let i = 0; i < 6; i++) { const x = -50 + r() * 100, z = (r() < 0.5 ? -1 : 1) * (15 + r() * 10); solid(2.2, 0.55, 0.8, MAT.rust, x, 0.3, z); } // dead benches / crates
  // grass tufts everywhere (crossed quads, alpha tested)
  const tuft = [];
  const tuftN = lowEnd ? 260 : 520;
  for (let i = 0; i < tuftN; i++) {
    let x = -58 + r() * 116, z = -38 + r() * 76;
    const onPlatform = Math.abs(z) < 5.4 && !(Math.abs(z) < 0.3);
    if (!onPlatform && z > 5.6 && z < 12) continue;       // flooded track
    if (z > -10.5 && z < -5.4) continue;                   // under the train
    const y = onPlatform ? PL : 0, s = 0.7 + r() * 0.9;
    for (const a of [0, Math.PI / 2]) { const q = new THREE.PlaneGeometry(1.1 * s, 0.9 * s); q.translate(0, 0.45 * s, 0); addGeo(q, MAT.tuft, x, y, z, a + r() * 1.5); }
  }
  for (let i = 0; i < 60; i++) { // reeds standing in the flooded track
    const x = -58 + r() * 116, z = 6 + r() * 5.6, s = 1.2 + r() * 0.8;
    for (const a of [0, 1.57]) { const q = new THREE.PlaneGeometry(1.0, 1.0 * s); q.translate(0, 0.5 * s, 0); addGeo(q, MAT.tuft, x, 0.17, z, a + r()); }
  }

  // ---------- merge ----------
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = !lowEnd && !mat.alphaTest; mesh.receiveShadow = true;
    group.add(mesh); if (!mat.alphaTest) losMeshes.push(mesh);
  }
  losMeshes.push(ground);

  // distant real city blocks behind the walls
  addCityBlocks(group, OX, [
    [-92, -12, 'L', Math.PI / 2], [-94, 22, 'M', Math.PI / 2], [92, -10, 'M', -Math.PI / 2], [94, 24, 'L', -Math.PI / 2],
    [-40, -64, 'M', 0], [10, -66, 'L', 0], [50, -64, 'S', 0], [-44, 66, 'L', Math.PI], [6, 68, 'M', Math.PI], [48, 66, 'S', Math.PI],
  ], { col: (x, y, z, w, h, d) => col(x, y, z, w, h, d), lowEnd });

  // real lights for the night versions
  for (const [x, z] of [[-30, 0], [0, 0], [30, 0], [-14, -24]]) { const l = new THREE.PointLight(0xbfe8d0, 0, 30, 1.7); l.position.set(OX + x, 3.8, z); l.visible = false; scene.add(l); pl.push(l); }
  const glow = glowSprite('rgba(200,255,220,1)', 'rgba(120,255,180,0)');
  void glow;

  // ---------- spawns ----------
  const W = (x, z, y = 0) => [x + OX, y, z];
  const P = PL + 0.02;
  const spawns = {
    player: [OX - 52, P, 0, -Math.PI / 2],
    enemies: [
      { p: W(32, 1.5, P), patrol: [W(32, 1.5, P), W(44, -2, P)] },
      { p: W(50, -2, P), patrol: [W(50, -2, P), W(40, 2, P)] },
      { p: W(20, 20), patrol: [W(20, 20), W(36, 24)] },
      { p: W(40, -20), patrol: [W(40, -20), W(24, -22)] },
      { p: W(-8, 16), patrol: [W(-8, 16), W(8, 22)] },
      { p: W(12, 9.5), patrol: [W(12, 9.5), W(28, 9.5)] },
    ],
    allies: [W(-50, 2.5, P), W(-50, -2.5, P)],
    ffa: [W(-54, 0, P), W(54, 0, P), W(-30, 22), W(30, -22), W(-30, -20), W(30, 22), W(0, 0, P), W(10, 10)],
    ffaDoors: [null, null, null, null, null, null, null, null],
    train: [W(-40, 2, P), W(-28, -2, P), W(-12, 2, P), W(4, -2, P), W(16, 2, P), W(46, 0, P)],
    zones: [{ id: 'A', x: OX - 32, y: 0.55, z: 0 }, { id: 'B', x: OX + 2, y: 0.55, z: 0 }, { id: 'C', x: OX + 36, y: 0.55, z: -1 }],
    zombie: [W(-56, -4), W(-56, 8), W(56, -4), W(56, 8), W(-30, 36), W(0, 36), W(30, 36), W(-44, -30), W(20, -22), W(44, -34),
      W(-20, 24), W(24, 30), W(-52, 24), W(52, 24), W(-52, -22)].map((p) => ({ p, door: null })),
  };

  // ---------- navigation grid ----------
  const CELL = 1.5, GX0 = -60, GZ0 = -40, NX = Math.ceil(120 / CELL), NZ = Math.ceil(80 / CELL);
  const blocked = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const cx = GX0 + (i + 0.5) * CELL + OX, cz = GZ0 + (j + 0.5) * CELL;
    for (const c of colliders) {
      if (c.max.y <= 0.55 || c.min.y >= 1.8) continue;
      if (cx > c.min.x - 0.5 && cx < c.max.x + 0.5 && cz > c.min.z - 0.5 && cz < c.max.z + 0.5) { blocked[j * NX + i] = 1; break; }
    }
  }
  const cellOf = (x, z) => [Math.floor((x - OX - GX0) / CELL), Math.floor((z - GZ0) / CELL)];
  const isBlocked = (x, z) => { const [i, j] = cellOf(x, z); return i < 0 || j < 0 || i >= NX || j >= NZ || blocked[j * NX + i] === 1; };
  const clearLine = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6));
    for (let k = 1; k < n; k++) { const t = k / n; if (isBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
    return true;
  };
  const nearestFree = (i, j) => {
    if (i >= 0 && j >= 0 && i < NX && j < NZ && !blocked[j * NX + i]) return [i, j];
    for (let rr = 1; rr < 5; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
      const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < NX && b < NZ && !blocked[b * NX + a]) return [a, b];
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
    const heap = [[0, si]]; gs[si] = 0;
    const hp = (a) => Math.hypot((a % NX) - g[0], ((a / NX) | 0) - g[1]);
    const push = (e) => { heap.push(e); let k = heap.length - 1; while (k > 0) { const p2 = (k - 1) >> 1; if (heap[p2][0] <= heap[k][0]) break; [heap[p2], heap[k]] = [heap[k], heap[p2]]; k = p2; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r2 = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    let steps = 0, found = false;
    while (heap.length && steps++ < 6000) {
      const [, cur] = pop(); if (done[cur]) continue; done[cur] = 1;
      if (cur === gi) { found = true; break; }
      const ci = cur % NX, cj = (cur / NX) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ci + di, b = cj + dj;
        if (a < 0 || b < 0 || a >= NX || b >= NZ || blocked[b * NX + a]) continue;
        if (di && dj && (blocked[cj * NX + a] || blocked[b * NX + ci])) continue;
        const nx = b * NX + a, ng = gs[cur] + (di && dj ? 1.414 : 1);
        if (ng < gs[nx]) { gs[nx] = ng; from[nx] = cur; push([ng + hp(nx), nx]); }
      }
    }
    if (!found) return direct;
    const cells = [];
    for (let c = gi; c !== -1; c = from[c]) cells.push({ x: OX + GX0 + ((c % NX) + 0.5) * CELL, z: GZ0 + (((c / NX) | 0) + 0.5) * CELL });
    cells.reverse();
    const out = []; let i = 0;
    while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !clearLine(cells[i].x, cells[i].z, cells[j].x, cells[j].z)) j--; out.push(cells[j]); i = j; }
    out.push({ x: x1, z: z1 });
    return out;
  };

  // ---------- runtime ----------
  let night = false, t = 0;
  const api = {
    on: false, outdoor: false, key: 'station', group, doors: [], nodes: [], spawns, path, clearLine, doorOf: () => null,
    colliders, losMeshes, pl, OX, H: 7, isStation: true,
    set(on) { api.on = on; group.visible = on; pl.forEach((l) => { l.visible = on && night; l.intensity = on && night ? 22 : 0; }); },
    setNight(n) {
      night = !!n;
      MAT.lit.emissiveIntensity = n ? 1.6 : 0.12;
      for (const v of vend) { v.emissive.set(n ? 0xffffff : 0x000000); v.emissiveIntensity = n ? 0.35 : 0; v.emissiveMap = v.map; }
      pl.forEach((l) => { l.visible = api.on && night; l.intensity = api.on && night ? 22 : 0; });
    },
    onEnter(w) { w.hemi.intensity = 0.9; },
    onLeave(w) { w.sun.position.copy(w.sunDir).multiplyScalar(140); w.sun.target.position.set(0, 0, 0); },
    forceOpen() {}, pound() {}, kick() {}, onEvent: null, nearestDoor() { return null; },
    update(dt, actors) {
      t += dt;
      waterTex.offset.x = (t * 0.01) % 1; waterTex.offset.y = Math.sin(t * 0.4) * 0.02;
      if (night) for (let i = 0; i < pl.length; i++) pl[i].intensity = 22 * (0.9 + 0.1 * Math.sin(t * 7 + i * 2.3) * Math.sin(t * 1.3 + i));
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
