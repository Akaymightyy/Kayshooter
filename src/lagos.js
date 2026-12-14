// Lagos — Eko waterfront: a crisp daytime coastal district with glass towers, a wide ocean-view promenade,
// a real helipad and palm rows. Built for sharpness: every texture is a high-resolution tile with maximum
// anisotropic filtering, and all road / pad markings are drawn as thin geometry (pure colour, so they stay
// razor sharp at any distance instead of blurring like painted-on textures). Arena x -68..68, z -44..34,
// ocean to the south with a boat-and-skyline backdrop. Everything is procedural (canvas textures + boxes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, canvas, boxGeo } from './ph.js';
import { glowSprite } from './textures.js';
import { addCityBlocks } from './buildings.js';

export const OX = 14000; // world offset of the map (station sits at 11000)

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);

// texture helper: anisotropy 16 (the GPU clamps to its own max) so grazing angles stay crisp
function tex(c, rx = 1, ry = 1, aniso = 16) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  t.repeat.set(rx, ry);
  return t;
}

// ---------------- textures (all high-res tiles) ----------------
function texConc(base = '#9a9a94', joints = 2) { // 1024 px per 4 m tile: joints read as 1 m paving slabs
  const W = 1024, [c, g] = canvas(W, W), r = rng(31);
  g.fillStyle = base; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() * 0.05})`; g.fillRect(r() * W, r() * W, 1 + r() * 3, 1 + r() * 3); }
  g.strokeStyle = 'rgba(0,0,0,0.30)'; g.lineWidth = 3;
  for (let k = 0; k <= 4; k++) { const p = k * W / 4 + 0.5; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, W); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(W, p); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1.5;
  for (let k = 0; k <= 4; k++) { const p = k * W / 4 + 3; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, W); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(W, p); g.stroke(); }
  return tex(c);
}
function texAsphalt() { // 1024 px per 3 m of road
  const W = 1024, [c, g] = canvas(W, W), r = rng(47);
  g.fillStyle = '#34353a'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 5200; i++) { const v = 20 + r() * 60 | 0; g.fillStyle = `rgba(${v},${v},${v + 6},${r() * 0.5})`; g.fillRect(r() * W, r() * W, 1 + r() * 4, 1 + r() * 4); }
  for (let i = 0; i < 5; i++) { // tar seams
    g.strokeStyle = 'rgba(12,12,14,0.6)'; g.lineWidth = 3 + r() * 4; g.beginPath();
    let x = r() * W, y = r() * W; g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 300; y += (r() - 0.5) * 300; g.lineTo(x, y); } g.stroke();
  }
  return tex(c);
}
function texFacade(base, glassTint, seed) { // one tile = 10 m wide x 20 m tall; crisp mullions every 2.5 m
  const W = 1024, H = 1024, [c, g] = canvas(W, H), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  const cols = 8, rows = 8, cw = W / cols, rh = H / rows;
  const [e, eg] = canvas(W, H); eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = i * cw, y = j * rh, pad = 7;
    const gl = g.createLinearGradient(x, y, x + cw, y + rh);
    gl.addColorStop(0, glassTint); gl.addColorStop(1, 'rgba(255,255,255,0.25)');
    g.fillStyle = gl; g.fillRect(x + pad, y + pad, cw - pad * 2, rh - pad * 2);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
    g.strokeRect(x + pad + 1, y + pad + 1, cw - pad * 2 - 2, rh - pad * 2 - 2);
    if (r() < 0.18) { // a lit window (emissive mask)
      eg.fillStyle = `rgba(255,${200 + r() * 40 | 0},140,1)`; eg.fillRect(x + pad + 2, y + pad + 2, cw - pad * 2 - 4, rh - pad * 2 - 4);
    }
  }
  g.strokeStyle = 'rgba(20,22,26,0.85)'; g.lineWidth = 6; // mullions
  for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * cw + 0.5, 0); g.lineTo(i * cw + 0.5, H); g.stroke(); }
  for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * rh + 0.5); g.lineTo(W, j * rh + 0.5); g.stroke(); }
  return [tex(c), tex(e)];
}
function texOcean() {
  const W = 512, [c, g] = canvas(W, W), r = rng(71);
  g.fillStyle = '#1c5a74'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 90; i++) { // crisp wave streaks
    const y = r() * W, x = r() * W, w = 40 + r() * 130;
    g.fillStyle = `rgba(${140 + r() * 60 | 0},${200 + r() * 40 | 0},225,${0.10 + r() * 0.14})`;
    g.fillRect(x, y, w, 1.5 + r() * 2.5);
  }
  return tex(c);
}
function texFrond() { // palm frond silhouette, alpha-tested
  const W = 512, H = 256, [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#3e7a2c'; g.lineWidth = 10; g.beginPath(); g.moveTo(4, H / 2); g.quadraticCurveTo(W / 2, H / 2 - 26, W - 6, H / 2 - 6); g.stroke();
  for (let i = 0; i < 26; i++) { // leaflets
    const t = i / 25, x = 8 + t * (W - 20), dir = i % 2 ? 1 : -1, len = (1 - Math.abs(t - 0.45) * 1.3) * 92 + 12;
    g.strokeStyle = i % 3 ? '#4f8a34' : '#3e7a2c'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(x, H / 2 - t * 18); g.lineTo(x + 14, H / 2 + dir * len); g.stroke();
    g.strokeStyle = 'rgba(120,180,90,0.5)'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x + 8, H / 2 + dir * len * 0.45); g.lineTo(x + 16, H / 2 + dir * len * 0.8); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function texSock() { // windsock stripes
  const [c, g] = canvas(256, 128);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4f4f0' : '#e8722a'; g.fillRect(i * 32, 0, 32, 128); }
  return tex(c);
}
function texSign(text, sub, bg, fg) { // hi-res sign: 1024 x 256
  const [c, g] = canvas(1024, 256);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 10; g.strokeRect(14, 14, 996, 228);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 150px Rajdhani, Arial, sans-serif'; g.fillText(text, 512, sub ? 92 : 128);
  if (sub) { g.font = '600 58px Rajdhani, Arial, sans-serif'; g.globalAlpha = 0.85; g.fillText(sub, 512, 196); }
  return tex(c);
}

// ---------------- build ----------------
export function buildLagos(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'lagos'; group.visible = false;
  scene.add(group);
  const r = rng(2026);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const alpha = (map, o = {}) => new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, ...o });

  const FACADES = [
    ['#c8d2d6', '#2c4652', 1], ['#b8c4c2', '#24343c', 2], ['#9aa8b0', '#1f3038', 3], ['#d2ccc0', '#31424a', 4],
  ].map(([b, gt, s]) => {
    const [map, em] = texFacade(b, gt, s);
    return std({ map, emissiveMap: em, emissive: new THREE.Color(0xffd9a0), emissiveIntensity: 0 });
  });

  const MAT = {
    conc: std({ map: texConc('#96968f') }),
    paving: std({ map: texConc('#b0aca0') }),
    asphalt: std({ map: texAsphalt(), roughness: 0.82 }),
    curb: std({ color: 0xcac6ba, roughness: 0.75 }),
    markW: std({ color: 0xf2f2ea, roughness: 0.55 }),
    markY: std({ color: 0xe8b52a, roughness: 0.55 }),
    steel: std({ color: 0x7a8084, roughness: 0.45, metalness: 0.7 }),
    dark: std({ color: 0x232528, roughness: 0.7, metalness: 0.25 }),
    white: std({ color: 0xe9ecea, roughness: 0.45, metalness: 0.3 }),
    wood: std({ color: 0x7a5a38, roughness: 0.8 }),
    trunk: std({ color: 0x8a6a4c, roughness: 0.9 }),
    frond: alpha(texFrond(), { roughness: 0.9 }),
    planter: std({ color: 0x8e8878, roughness: 0.85 }),
    hedge: std({ color: 0x3f7a34, roughness: 0.95 }),
    kiosk: std({ color: 0x2c4e6e, roughness: 0.5, metalness: 0.4 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0x8f8d86, toneMapped: false }), // muted by day, warmed up by setNight
    pad: std({ color: 0x3c3e42, roughness: 0.6, metalness: 0.3 }),
    sock: std({ map: texSock(), roughness: 0.9 }),
    oceanM: new THREE.MeshStandardMaterial({ map: texOcean(), color: 0xaadde4, transparent: true, opacity: 0.85, roughness: 0.08, metalness: 0.15, envMapIntensity: 1.5 }),
    fWater: new THREE.MeshStandardMaterial({ color: 0x2c7a8e, roughness: 0.1, metalness: 0.2, emissive: 0x0a2a34, emissiveIntensity: 0.4 }),
  };

  const buckets = new Map();
  const colliders = [], losMeshes = [], lamps = [], pl = [];
  const addGeo = (geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) => {
    _q.setFromEuler(new THREE.Euler(rx, ry, rz)); _p.set(x + OX, y, z); _m.compose(_p, _q, _s); geo.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
  };
  const vbox = (w, h, d, mat, x, y, z, tile = 0, ry = 0, rx = 0, rz = 0) => addGeo(boxGeo(w, h, d, tile), mat, x, y, z, ry, rx, rz);
  // facade box: UV scaled so one texture tile spans exactly 10 m wide x 20 m tall (crisp window grid, no moire)
  const fbox = (w, h, d, mat, x, y, z, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    const sizes = [[d / 10, h / 20], [d / 10, h / 20], [w / 10, d / 10], [w / 10, d / 10], [w / 10, h / 20], [w / 10, h / 20]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * sizes[f][0], uv.getY(i) * sizes[f][1]); }
    return addGeo(g, mat, x, y, z, ry);
  };
  const flat = (w, d, mat, x, y, z, rx = 1, ry = 1) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry); addGeo(g, mat, x, y, z); };
  const col = (x, y, z, w, h, d, o = {}) => { const c = world.addBoxCollider(x + OX, y, z, w, h, d, o); c.facility = true; colliders.push(c); return c; };
  const solid = (w, h, d, mat, x, y, z, tile = 0) => { vbox(w, h, d, mat, x, y, z, tile); return col(x, y, z, w, h, d); };

  // ---------- ground: tiled slabs, ocean to the south ----------
  const gm = new THREE.MeshStandardMaterial({ map: texConc('#8f9490', 2), roughness: 0.95 }); gm.map.repeat.set(33, 20); // 4 m per tile → 256 px/m
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(136, 80), gm);
  ground.rotation.x = -Math.PI / 2; ground.position.set(OX, 0.01, -6); ground.receiveShadow = true; group.add(ground);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x3e4638, roughness: 1 }));
  far.rotation.x = -Math.PI / 2; far.position.set(OX, -0.25, 0); group.add(far);
  col(0, -0.5, -6, 600, 1, 600);

  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(1600, 420), MAT.oceanM);
  ocean.rotation.x = -Math.PI / 2; ocean.position.set(OX, -0.12, 240); group.add(ocean); // south of the seawall
  MAT.oceanM.map.repeat.set(160, 42); // one wave tile per 10 m: crisp water, never a stretched smear

  // ---------- boulevard: markings are GEOMETRY, so they never blur ----------
  flat(136, 14, MAT.asphalt, 0, 0.02, 0, 45, 5); // road bed z -7..7
  vbox(136, 0.015, 0.12, MAT.markY, 0, 0.028, -0.42); vbox(136, 0.015, 0.12, MAT.markY, 0, 0.028, 0.42); // centre double line
  for (let x = -66; x <= 66; x += 6) for (const z of [-3.6, 3.6]) vbox(3, 0.014, 0.16, MAT.markW, x, 0.026, z); // lane dashes
  vbox(136, 0.015, 0.14, MAT.markW, 0, 0.028, -6.75); vbox(136, 0.015, 0.14, MAT.markW, 0, 0.028, 6.75); // edge lines
  for (const z of [8.75, -8.75]) { // curbs + sidewalks
    vbox(136, 0.16, 0.35, MAT.curb, 0, 0.08, z);
    flat(136, 4.2, MAT.paving, 0, 0.045, z + (z > 0 ? 2.2 : -2.2), 34, 1.1);
  }
  for (let x = -60; x <= 60; x += 10) { // crisp tactile studs along the south kerb
    vbox(0.9, 0.02, 0.9, MAT.markW, x, 0.052, 8.75);
    vbox(0.06, 0.28, 0.06, MAT.dark, x, 0.14, 8.75);
  }

  // ---------- perimeter towers (sealed skyline) ----------
  const facadeRun = (x0, z0, x1, z1, depth, seed) => {
    const rr = rng(seed), horizontal = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = horizontal ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    let at = 0;
    while (at < len - 0.5) {
      const w = Math.min(len - at, 15 + rr() * 9);
      const h = 18 + Math.floor(rr() * 4) * 6 + (rr() < 0.3 ? 16 : 0);
      const m = FACADES[(rr() * FACADES.length) | 0];
      const cx = horizontal ? Math.min(x0, x1) + at + w / 2 : (x0 + x1) / 2, cz = horizontal ? (z0 + z1) / 2 : Math.min(z0, z1) + at + w / 2;
      const sx = horizontal ? w : depth, sz = horizontal ? depth : w;
      fbox(sx, h, sz, m, cx, h / 2, cz);
      col(cx, h / 2, cz, sx, h, sz);
      vbox(sx + 0.6, 0.7, sz + 0.6, MAT.dark, cx, h + 0.35, cz); // parapet cap
      if (rr() < 0.5) vbox(2, 1.6, 2, MAT.steel, cx + (rr() - 0.5) * 4, h + 1.2, cz + (rr() - 0.5) * 4); // rooftop plant
      at += w;
    }
  };
  facadeRun(-62, -40, 62, -40, 11, 11); // north row (z -45.5 .. -34.5)
  facadeRun(-62, -40, -62, 30, 10, 12); // west row (x -67 .. -57)
  facadeRun(62, -40, 62, 30, 10, 13);   // east row (x 57 .. 67)

  // ---------- hero towers on the north plaza ----------
  const hero = (x, z, w, d, h, m) => {
    fbox(w, h, d, m, x, h / 2, z); col(x, h / 2, z, w, h, d);
    vbox(w + 0.8, 0.8, d + 0.8, MAT.dark, x, h + 0.4, z);
    vbox(w * 0.5, 5, 0.6, MAT.kiosk, x, 2.5, z + d / 2 + 0.3); // entrance frame
    col(x, 2.5, z + d / 2 + 0.3, w * 0.5, 5, 0.6);
  };
  hero(-40, -22, 20, 20, 34, FACADES[1]);
  hero(34, -24, 22, 20, 28, FACADES[3]);
  hero(6, -27, 13, 13, 44, FACADES[2]);

  // plaza fountain (north of the boulevard, between the towers)
  const cyl = (rt, rb, h, mat, x, y, z, seg = 28) => addGeo(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
  cyl(5.4, 5.6, 0.9, MAT.planter, -18, 0.45, -18);
  cyl(4.6, 4.6, 0.92, MAT.fWater, -18, 0.5, -18);
  cyl(0.8, 1.0, 2.6, MAT.conc, -18, 1.3, -18, 16);
  cyl(1.3, 1.3, 0.16, MAT.fWater, -18, 2.65, -18, 16);
  col(-18, 0.6, -18, 11, 1.3, 11);

  // ---------- helipad (south centre): elevated disc, geometric markings ----------
  const PADY = 0.5;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.2, PADY, 40), MAT.pad);
  pad.position.set(OX, PADY / 2, 16); pad.castShadow = !lowEnd; pad.receiveShadow = true; group.add(pad);
  col(0, PADY / 2, 16, 18.4, PADY, 18.4); // bots path over it (max y 0.5 < 1.0)
  const Hdisc = new THREE.Mesh(new THREE.CircleGeometry(7.6, 40), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05, map: (() => { const [c, g] = canvas(1024, 1024); g.fillStyle = '#3c3e42'; g.beginPath(); g.arc(512, 512, 512, 0, 7); g.fill(); g.strokeStyle = '#f2f2ea'; g.lineWidth = 34; g.beginPath(); g.arc(512, 512, 430, 0, 7); g.stroke(); g.fillStyle = '#f2f2ea'; g.font = '700 560px Rajdhani, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 512, 512); return tex(c); })() }));
  Hdisc.rotation.x = -Math.PI / 2; Hdisc.position.set(OX, PADY + 0.02, 16); group.add(Hdisc);
  for (let i = 0; i < 8; i++) { // pad edge lights (glow at night)
    const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 9.0, z = 16 + Math.sin(a) * 9.0;
    vbox(0.34, 0.22, 0.34, MAT.lamp, x, PADY + 0.1, z);
  }
  vbox(4.4, 0.18, 3.6, MAT.curb, 0, 0.26, 7.7, 0, 0, 0.15); // ramp up to the pad (north edge)
  vbox(4.4, 0.18, 3.6, MAT.curb, 0, 0.26, 24.3, 0, 0, -0.15); // ramp (south edge)
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.5, 10), MAT.steel);
  sockPole.position.set(OX + 13, 3.25, 25); group.add(sockPole); col(13, 3.25, 25, 0.35, 6.5, 0.35);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 12, 1, true), MAT.sock);
  sock.position.set(OX + 13, 6.0, 25); sock.rotation.z = Math.PI / 2; group.add(sock);

  // ---------- seawall + railing (south edge) ----------
  solid(140, 2.3, 3, MAT.conc, 0, 1.15, 31.5, 8);
  flat(140, 3.1, MAT.paving, 0, 2.31, 31.5, 35, 0.8); // wall-top walkway look
  for (let x = -68; x <= 68; x += 3.4) { vbox(0.12, 1.05, 0.12, MAT.steel, x, 2.85, 30.15); }
  vbox(140, 0.1, 0.14, MAT.steel, 0, 3.35, 30.15); vbox(140, 0.08, 0.1, MAT.steel, 0, 2.6, 30.15);

  // ---------- promenade (west): palm rows, benches, kiosks ----------
  flat(28, 19, MAT.paving, -43, 0.05, 20.5, 7, 4.8); // x -57..-29, z 11..30
  const palm = (x, z, s = 1) => {
    const h = (5.4 + r() * 2.4) * s;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.24 * s, h, 8), MAT.trunk);
    tr.position.set(OX + x, h / 2, z); tr.castShadow = !lowEnd; group.add(tr);
    col(x, h / 2, z, 0.4, h, 0.4);
    for (let f = 0; f < 7; f++) { // fronds
      const a = f / 7 * Math.PI * 2, fl = 2.5 * s;
      const q = new THREE.PlaneGeometry(fl, 1.1 * s);
      q.translate(fl / 2, 0, 0); q.rotateZ(-0.55 - r() * 0.25);
      const p = new THREE.Mesh(q, MAT.frond);
      p.position.set(OX + x + Math.cos(a) * 0.3, h + 0.15, z + Math.sin(a) * 0.3);
      p.rotation.y = -a + Math.PI / 2; group.add(p);
    }
    for (let k = 0; k < 3; k++) addGeo(new THREE.SphereGeometry(0.5, 5, 4), MAT.hedge, x + (r() - 0.5), h + 0.15 + r() * 0.3, z + (r() - 0.5)); // crown
  };
  for (const [x, z] of [[-54, 14], [-47, 13], [-40, 14], [-33, 13], [-54, 27], [-47, 28], [-40, 27], [-33, 28], [-24, 12], [22, 12], [-26, 28], [26, 28]]) {
    palm(x, z, 0.85 + r() * 0.4);
  }
  for (const [x, z] of [[-50, 20], [-44, 20], [-37, 20], [-30, 20]]) { // benches facing the ocean
    vbox(1.9, 0.1, 0.55, MAT.wood, x, 0.52, z); vbox(1.9, 0.5, 0.08, MAT.wood, x, 0.78, z + 0.28);
    for (const dx of [-0.8, 0.8]) vbox(0.1, 0.5, 0.5, MAT.dark, x + dx, 0.26, z);
    col(x, 0.4, z, 2.0, 0.9, 0.6);
  }
  const kiosk = (x, z) => { // waterfront snack kiosk
    solid(3.4, 2.6, 2.6, MAT.kiosk, x, 1.3, z, 3);
    vbox(3.9, 0.2, 3.1, MAT.white, x, 2.7, z);
    vbox(3.5, 0.5, 0.08, MAT.lamp, x, 2.45, z + 1.33);
  };
  kiosk(-52, 25); kiosk(-35, 12.8);

  // ---------- east terminal: glass pavilion you can walk through ----------
  const TX = 46, TZ = 19;
  const fwall = (w, h, d, x, y, z) => { fbox(w, h, d, FACADES[0], x, y, z); col(x, y, z, Math.max(w, 0.4), h, Math.max(d, 0.4)); };
  fwall(0.3, 3.2, 10, TX - 5, 1.6, TZ);   // west wall
  fwall(0.3, 3.2, 10, TX + 5, 1.6, TZ);   // east wall
  fwall(4.4, 3.2, 0.3, TX - 2.8, 1.6, TZ - 5); // north wall (door gap in the middle)
  fwall(4.4, 3.2, 0.3, TX + 2.8, 1.6, TZ - 5);
  fwall(10.3, 3.2, 0.3, TX, 1.6, TZ + 5); // south wall
  vbox(11, 0.35, 11, MAT.white, TX, 3.4, TZ);
  vbox(10.6, 0.06, 10.6, MAT.paving, TX, 0.06, TZ);
  vbox(2.2, 0.75, 1.1, MAT.wood, TX - 3, 0.38, TZ + 2); // counter

  // bus bay canopy on the south sidewalk (east)
  for (const px of [40, 44, 48]) vbox(0.22, 3.4, 0.22, MAT.steel, px, 1.7, 10.2);
  vbox(10.5, 0.18, 3.4, MAT.dark, 44, 3.5, 10.2);
  vbox(9.8, 0.55, 0.1, MAT.lamp, 44, 3.3, 10.2);
  solid(0.9, 2.3, 2.2, MAT.dark, 36.5, 1.15, 12.2); // ticket machine
  for (const bx of [41, 45, 49]) { vbox(1.8, 0.5, 0.5, MAT.steel, bx, 0.55, 11.4); vbox(1.8, 0.55, 0.08, MAT.steel, bx, 0.85, 11.7); } // bench

  // planters + jersey barriers dividing the plaza from the road
  for (const [x, z, w] of [[-26, 10.5, 9], [-12, 10.5, 9], [16, 10.5, 9], [30, 10.5, 9]]) {
    solid(w, 1.3, 1.3, MAT.planter, x, 0.65, z);
    vbox(w - 0.4, 0.55, 1.0, MAT.hedge, x, 0.95, z);
  }
  for (let i = 0; i < 5; i++) solid(2.2, 1.05, 0.65, MAT.curb, -8 + i * 9, 0.525, -9.4); // jersey barriers

  // parked staff cars (east plaza)
  const car = (x, z, ry, bodyMat) => {
    vbox(4.3, 0.85, 1.8, bodyMat, x, 0.72, z, 0, ry);
    vbox(2.2, 0.6, 1.7, MAT.dark, x - 0.2, 1.4, z, 0, ry);
    for (const wx of [-1.4, 1.4]) for (const wz of [-0.95, 0.95]) {
      const c = Math.cos(ry), s = Math.sin(ry);
      vbox(0.62, 0.62, 0.3, MAT.dark, x + wx * c + wz * s, 0.31, z - wx * s + wz * c, 0, ry);
    }
    col(x, 0.75, z, Math.abs(Math.cos(ry)) > 0.7 ? 4.3 : 1.8, 1.5, Math.abs(Math.cos(ry)) > 0.7 ? 1.8 : 4.3);
  };
  car(52, 4, 0.06, MAT.white); car(56, 6.4, 0.02, MAT.dark); car(-14, 12.6, 1.57, MAT.white); car(18, 13.2, 1.55, MAT.kiosk);

  // ---------- signs ----------
  const sign = (text, sub, bg, fg, w, h, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texSign(text, sub, bg, fg), toneMapped: false }));
    m.position.set(OX + x, y, z); m.rotation.y = ry; group.add(m);
    const drop = y - h / 2; // pole from the sign down to whatever is under it (hidden when inside a building)
    if (drop > 0.3) vbox(0.16, drop, 0.16, MAT.steel, x, drop / 2, z);
  };
  sign('LAGOS', 'EKO WATERFRONT · VICTORIA ISLAND', '#0e3a5a', '#f2f6f2', 15, 4.2, 6, 24, -20.1);
  sign('EKO HELIPORT', 'PAD 1 · AIR TAXI', '#123c2e', '#eaf2e2', 8, 2.2, 0, 3.5, 25.9, Math.PI);
  sign('TAFAWA BALEWA', 'COASTAL BOULEVARD', '#1a1a1a', '#ffd23a', 9, 2.4, -40, 12, -11.8);
  sign('WATERFRONT', 'OCEAN VIEW WALK', '#0e3a5a', '#eaf2e2', 8, 2.2, -43, 4.4, 29.8, Math.PI);
  sign('MARINA TERMINAL', 'GATE A', '#43160e', '#ffe8c8', 9, 2.4, 46, 5.3, 24.9);

  // ---------- street lamps (double-arm, warm at night) ----------
  const lampPts = [[-58, 9], [-44, -9], [-30, 9], [-16, -9], [0, 9], [14, -9], [30, 9], [44, -9], [58, 9], [-62, 20], [62, 20], [-20, 26], [20, 26]];
  const glowTex = glowSprite('rgba(255,235,190,1)', 'rgba(255,190,110,0)');
  for (const [x, z] of lampPts) {
    vbox(0.26, 7.4, 0.26, MAT.steel, x, 3.7, z);
    vbox(2.1, 0.14, 0.34, MAT.steel, x + 0.9, 7.3, z);
    vbox(1.0, 0.16, 0.4, MAT.lamp, x + 1.7, 7.18, z);
    col(x, 3.7, z, 0.4, 7.4, 0.4);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: true }));
    s.scale.set(8, 8, 1); s.position.set(OX + x + 1.7, 7.1, z); group.add(s); lamps.push(s);
  }
  for (const [x, z] of [[-44, 20], [0, 14], [46, 18], [0, -20]]) {
    const l = new THREE.PointLight(0xffdfae, 0, 40, 1.6);
    l.position.set(OX + x, 6.4, z); l.visible = false; scene.add(l); pl.push(l);
  }

  // ---------- boats on the water + skyline across the lagoon ----------
  const boat = (x, z, ry) => {
    vbox(6.4, 1.1, 2.4, MAT.white, x, 0.62, z, 0, ry);
    vbox(3.1, 1.15, 2.0, MAT.kiosk, x - 0.6, 1.72, z, 0, ry);
    vbox(1.4, 0.9, 1.3, MAT.dark, x + 2.0, 1.55, z, 0, ry);
    vbox(0.1, 1.8, 0.1, MAT.steel, x - 2.6, 2.4, z, 0, ry);
  };
  boat(-22, 46, 0.08); boat(24, 54, -0.1); boat(-58, 58, 0.16);
  addCityBlocks(group, OX, [
    [-70, 92, 'L', Math.PI / 2], [-20, 104, 'M', 0], [34, 96, 'L', 0], [76, 88, 'M', -Math.PI / 2],
    [-90, 20, 'M', Math.PI / 2], [92, 14, 'L', -Math.PI / 2], [-96, -18, 'S', Math.PI / 2], [98, -26, 'M', -Math.PI / 2],
  ], { col: (x, y, z, w, h, d) => col(x, y, z, w, h, d), lowEnd });

  // ---------- merge ----------
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = !lowEnd && !mat.alphaTest; mesh.receiveShadow = true;
    group.add(mesh); if (!mat.alphaTest) losMeshes.push(mesh);
  }
  losMeshes.push(ground);

  // ---------- spawns ----------
  const W = (x, z, y = 0) => [x + OX, y, z];
  const spawns = {
    player: [OX - 52, 0, 24, -Math.PI / 2],
    enemies: [
      { p: W(44, -16), patrol: [W(44, -16), W(52, 2)] },
      { p: W(30, 18), patrol: [W(30, 18), W(22, 26)] },
      { p: W(-22, -20), patrol: [W(-22, -20), W(-30, -30)] },
      { p: W(12, -20), patrol: [W(12, -20), W(2, -32)] },
      { p: W(-44, 8), patrol: [W(-44, 8), W(-52, 18)] },
      { p: W(54, -32), patrol: [W(54, -32), W(42, -34)] },
    ],
    allies: [W(-48, 22), W(-44, 25)],
    ffa: [W(-60, 26), W(60, 26), W(-52, -14), W(52, -16), W(0, -20), W(-24, 16), W(30, 8), W(0, 26)],
    ffaDoors: [null, null, null, null, null, null, null, null],
    train: [W(-48, 0), W(-36, 2), W(-20, -2), W(-4, 2), W(14, -2), W(36, 0)],
    zones: [{ id: 'A', x: OX - 44, y: 0.15, z: 0 }, { id: 'B', x: OX, y: 0.65, z: 16 }, { id: 'C', x: OX + 44, y: 0.15, z: 8 }],
    zombie: [W(-62, -6), W(-62, 24), W(62, -6), W(62, 24), W(-40, -38), W(0, -38), W(40, -38), W(58, -22), W(-58, -30),
      W(-20, 30), W(20, 30), W(-48, -20), W(50, -20), W(-62, 12), W(62, 12)].map((p) => ({ p, door: null })),
    lurk: [{ p: W(-52, 26.5) }, { p: W(46, 22.5) }, { p: W(-12, -30) }, { p: W(40, -34) }, { p: W(24, 12) }].map((l) => ({ p: l.p })),
  };

  // ---------- navigation grid ----------
  const CELL = 1.5, GX0 = -66, GZ0 = -44, NX = Math.ceil(132 / CELL), NZ = Math.ceil(76 / CELL);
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
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r2 = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === k) break; [heap[0], heap[m]] = [heap[m], heap[0]]; k = m; } } return top; };
    let steps = 0, found = false;
    while (heap.length && steps++ < 9000) {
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
  const waterTex = MAT.oceanM.map;
  const api = {
    on: false, outdoor: false, key: 'lagos', group, doors: [], nodes: [], spawns, path, clearLine, doorOf: () => null,
    colliders, losMeshes, pl, OX, H: 7, isLagos: true,
    set(on) {
      api.on = on; group.visible = on;
      pl.forEach((l) => { l.visible = on && night; l.intensity = on && night ? 24 : 0; });
    },
    setNight(n) {
      night = !!n;
      MAT.lamp.color.set(n ? 0xfff2d8 : 0x8f8d86); // lamp heads and pad lights read as off housings by day
      for (const m of FACADES) m.emissiveIntensity = n ? 1.35 : 0;
      for (const s of lamps) if (!Array.isArray(s)) s.material.opacity = n ? 0.8 : 0;
      pl.forEach((l) => { l.visible = api.on && night; l.intensity = api.on && night ? 24 : 0; });
    },
    // crisp daylight: keep the normal sun, sky and shadows (night is handled via setNight like Abuja / Tokyo Station)
    onEnter(w) { w.hemi.intensity = 0.85; },
    onLeave(w) { w.sun.position.copy(w.sunDir).multiplyScalar(140); w.sun.target.position.set(0, 0, 0); },
    forceOpen() {}, pound() {}, kick() {}, onEvent: null, nearestDoor() { return null; },
    update(dt, actors) {
      t += dt;
      waterTex.offset.x = (t * 0.012) % 1; waterTex.offset.y = Math.sin(t * 0.35) * 0.015; // slow ocean drift
      sock.rotation.y = Math.sin(t * 0.5) * 0.4 + 2.4; sock.rotation.x = 0.5 + Math.sin(t * 1.7) * 0.06; // windsock wobble
      if (night) for (let i = 0; i < pl.length; i++) pl[i].intensity = 24 * (0.93 + 0.07 * Math.sin(t * 8 + i * 2.7));
      // sky, sun halo and sun shadows follow the player (they live at the world origin)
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
