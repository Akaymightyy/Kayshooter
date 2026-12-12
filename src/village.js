// Naija village at golden hour (harmattan dusk) for the Stealth Mission: mud-plaster houses with zinc roofs, a church with
// a bell tower, a market square with a well and a mango tree, palms, a water tower, a lorry on the road and the north gate.
// Open-air, built far away from the other maps (OX). Same API as ph.js / facility.js so guards navigate it with the
// waypoint grid. Everything static is merged per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildNavGrid } from './navgrid.js';
import { rng, canvas, tex, speck, texAsphalt, texDirt, texFence, texZinc, texPlank, texCrate, texSigns, SIGNS, boxGeo } from './ph.js';
import { glowSprite } from './textures.js';

export const OX = 8000;
const _m = new THREE.Matrix4();

function texPlaster() { // grey stucco with damp stains, tinted per material
  const [c, g] = canvas(), r = rng(31);
  g.fillStyle = '#d4d0c6'; g.fillRect(0, 0, 256, 256);
  speck(g, 256, 256, 900, 0.22, r); speck(g, 256, 256, 200, 0.2, r, true);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(60,44,28,${r() * 0.2})`; g.fillRect(r() * 256, r() * 60, 3 + r() * 10, 40 + r() * 190); }
  for (let i = 0; i < 6; i++) { const x = r() * 256, y = 180 + r() * 76, rr = 18 + r() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(70,50,30,.45)'); gr.addColorStop(1, 'rgba(70,50,30,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  return tex(c);
}

export function buildVillage(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'village'; group.visible = false;
  scene.add(group);
  const R = rng(4242);

  const plaster = texPlaster(), signTex = texSigns();
  const stucco = (col) => new THREE.MeshStandardMaterial({ map: plaster, color: col, roughness: 0.92 });
  const MAT = {
    dirt: new THREE.MeshStandardMaterial({ map: texDirt(), color: 0xffc896, roughness: 0.97 }),
    road: new THREE.MeshStandardMaterial({ map: texAsphalt(), roughness: 0.7 }),
    fence: new THREE.MeshStandardMaterial({ map: texFence(), color: 0xd8b890, roughness: 0.95 }),
    zinc: new THREE.MeshStandardMaterial({ map: texZinc(), roughness: 0.65, metalness: 0.35 }),
    plank: new THREE.MeshStandardMaterial({ map: texPlank(), roughness: 0.9 }),
    crate: new THREE.MeshStandardMaterial({ map: texCrate(), roughness: 0.9 }),
    sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.12 }),
    terracotta: stucco(0xd08a5e), cream: stucco(0xe6d6a8), teal: stucco(0x6fa59c), pink: stucco(0xd49a92), white: stucco(0xf0ece0),
    glass: new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.2, metalness: 0.6 }),
    lit: new THREE.MeshBasicMaterial({ color: 0xffc070, toneMapped: false }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x5a4430, roughness: 0.95 }),
    palm: new THREE.MeshStandardMaterial({ color: 0x3f6a2c, roughness: 0.85, side: THREE.DoubleSide }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x35591f, roughness: 0.9 }),
    black: new THREE.MeshStandardMaterial({ color: 0x17140f, roughness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x626a70, roughness: 0.5, metalness: 0.6 }),
    green: new THREE.MeshStandardMaterial({ color: 0x45573a, roughness: 0.7, metalness: 0.2 }),
    red: new THREE.MeshStandardMaterial({ color: 0xa8281c, roughness: 0.6, metalness: 0.3 }),
    barrel: new THREE.MeshStandardMaterial({ color: 0x2f5a8a, roughness: 0.55, metalness: 0.4 }),
    conc: new THREE.MeshStandardMaterial({ color: 0xa09a8c, roughness: 0.95 }),
    cross: new THREE.MeshStandardMaterial({ color: 0xf0e8d0, roughness: 0.6 }),
    bell: new THREE.MeshStandardMaterial({ color: 0xc9a23a, roughness: 0.35, metalness: 0.8 }),
  };
  const houseMats = [MAT.terracotta, MAT.cream, MAT.teal, MAT.pink];

  const buckets = new Map(), colliders = [];
  const addGeo = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    _m.compose(new THREE.Vector3(x + OX, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
  };
  const vbox = (w, h, d, mat, x, y, z, tile = null) => addGeo(boxGeo(w, h, d, tile), mat, x, y, z);
  const col = (x, y, z, w, h, d, opts = {}) => { const c = world.addBoxCollider(x + OX, y, z, w, h, d, opts); c.facility = true; colliders.push(c); return c; };
  const solid = (w, h, d, mat, x, y, z, tile = null, opts = {}) => { vbox(w, h, d, mat, x, y, z, tile); return col(x, y, z, w, h, d, opts); };
  const sign = (name, w, h, x, y, z, ry = 0) => {
    const cell = SIGNS.findIndex((s) => s[0] === name); if (cell < 0) return;
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, cx = cell % 4, cy = (cell / 4) | 0;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i)) / 4, 1 - (cy + 1 - uv.getY(i)) / 8);
    addGeo(g, MAT.sign, x, y, z, 0, ry, 0);
  };

  const XW = 62, ZW = 52;
  // ---------- ground, roads, square ----------
  vbox(2 * XW + 40, 0.2, 2 * ZW + 40, MAT.dirt, 0, -0.1, 0, 'floor');
  col(0, -0.5, 0, 2 * XW + 40, 1, 2 * ZW + 40, { floorSlab: true });
  vbox(6, 0.04, 2 * ZW, MAT.road, 0, 0.02, 0, 'floor');      // N-S road
  vbox(2 * XW, 0.04, 6, MAT.road, 0, 0.025, 0, 'floor');     // E-W road
  vbox(16, 0.05, 16, MAT.conc, 0, 0.03, 0, 'floor');         // market square
  for (let z = -48; z <= 48; z += 6) if (Math.abs(z) > 9) vbox(0.16, 0.05, 2.4, MAT.cream, 0, 0.06, z);

  // ---------- perimeter: mud wall with a gap for the north gate ----------
  const wallBox = (cx, cz, w, d) => solid(w, 2.6, d, MAT.fence, cx, 1.3, cz, 'wall');
  wallBox(-(XW + 3) / 2 - 1.5, -ZW - 0.2, XW - 3 + 3, 0.5); wallBox((XW + 3) / 2 + 1.5, -ZW - 0.2, XW - 3 + 3, 0.5);
  wallBox(0, ZW + 0.2, 2 * XW + 1, 0.5); wallBox(-XW - 0.2, 0, 0.5, 2 * ZW); wallBox(XW + 0.2, 0, 0.5, 2 * ZW);
  // gate posts + raised barrier
  for (const s of [-1, 1]) { solid(1.2, 4.2, 1.2, MAT.conc, s * 3.9, 2.1, -ZW - 0.2); vbox(1.5, 0.3, 1.5, MAT.red, s * 3.9, 4.35, -ZW - 0.2); }
  vbox(6.4, 0.35, 0.35, MAT.red, 0, 4.0, -ZW - 0.2);
  sign('TOWN EXIT', 5, 2.4, 0, 5.8, -ZW - 0.2, 0);

  // ---------- houses (solid shells) with gabled zinc roofs ----------
  const houses = [];
  const house = (x, z, w, d, h = 3.2, mi = 0) => {
    solid(w, h, d, houseMats[mi % 4], x, h / 2, z, 'wall');
    const along = w >= d ? 'x' : 'z', span = along === 'x' ? d : w, len = along === 'x' ? w : d;
    const a = 0.42, half = span / 2 + 0.35, sl = half / Math.cos(a);
    for (const sgn of [-1, 1]) {
      const g = boxGeo(along === 'x' ? len + 0.7 : sl, 0.12, along === 'x' ? sl : len + 0.7);
      const off = half / 2 * sgn;
      addGeo(g, MAT.zinc, x + (along === 'x' ? 0 : off), h + half * Math.tan(a) / 2 + 0.02, z + (along === 'x' ? off : 0),
        along === 'x' ? -sgn * a : 0, 0, along === 'x' ? 0 : sgn * a);
    }
    // gable fill so the roof is not hollow
    const gh = half * Math.tan(a);
    for (const e of [-1, 1]) {
      const shape = new THREE.Shape(); shape.moveTo(-half, 0); shape.lineTo(half, 0); shape.lineTo(0, gh); shape.closePath();
      const sg = new THREE.ShapeGeometry(shape);
      if (along === 'x') addGeo(sg, houseMats[mi % 4], x + e * (len / 2 + 0.01), h, z, 0, e * Math.PI / 2, 0);
      else addGeo(sg, houseMats[mi % 4], x, h, z + e * (len / 2 + 0.01), 0, e > 0 ? 0 : Math.PI, 0);
    }
    // door + windows on the long faces, some lit
    for (const f of [-1, 1]) {
      const fz = along === 'x' ? z + f * (d / 2 + 0.03) : z, fx = along === 'x' ? x : x + f * (w / 2 + 0.03);
      const n = Math.max(1, Math.floor(len / 3.2));
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * 3.0;
        const px = along === 'x' ? fx + o : fx, pz = along === 'x' ? fz : fz + o;
        const lit = R() < 0.35;
        const pw = new THREE.PlaneGeometry(0.9, 1.0);
        addGeo(pw, lit ? MAT.lit : MAT.glass, px, 1.9, pz, 0, along === 'x' ? (f > 0 ? 0 : Math.PI) : (f > 0 ? Math.PI / 2 : -Math.PI / 2), 0);
        if (k === 0 && f === 1) { const dg = new THREE.PlaneGeometry(1.1, 2.1); addGeo(dg, MAT.plank, px + (along === 'x' ? 1.4 : 0), 1.05, pz + (along === 'x' ? 0 : 1.4), 0, along === 'x' ? 0 : Math.PI / 2, 0); }
      }
    }
    houses.push({ x, z, w, d });
  };
  [[-20, -12, 8, 6], [-20, 12, 8, 6], [-34, -14, 7, 6], [-34, 16, 7, 6], [-48, -8, 8, 6], [-48, 12, 8, 6], [-12, 32, 7, 6], [-28, 34, 8, 6], [-46, 34, 7, 6],
    [-14, -34, 7, 6], [-30, -38, 8, 6], [-46, -30, 7, 6], [20, -12, 8, 6], [20, 14, 8, 6], [34, -14, 7, 6], [34, 16, 7, 6], [50, -8, 8, 6], [14, 34, 7, 6],
    [30, 38, 8, 6], [48, 34, 7, 6], [16, -36, 8, 6], [50, 14, 7, 6]].forEach(([x, z, w, d], i) => house(x, z, w, d, 3.1 + (i % 3) * 0.2, i));

  // ---------- church with bell tower (north-east) ----------
  solid(11, 5, 7, MAT.white, 42, 2.5, -30, 'wall');
  for (const sgn of [-1, 1]) { const half = 4.0, a = 0.5, sl = half / Math.cos(a); addGeo(boxGeo(11.7, 0.14, sl), MAT.zinc, 42, 5 + half * Math.tan(a) / 2, -30 + sgn * half / 2, -sgn * a, 0, 0); }
  solid(3.6, 12.5, 3.6, MAT.white, 35.5, 6.25, -30, 'wall');
  addGeo(new THREE.ConeGeometry(2.8, 3.6, 4), MAT.zinc, 35.5, 14.3, -30, 0, Math.PI / 4, 0);
  vbox(0.18, 1.6, 0.18, MAT.cross, 35.5, 17.1, -30); vbox(0.9, 0.18, 0.18, MAT.cross, 35.5, 17.4, -30);
  addGeo(new THREE.CylinderGeometry(0.5, 0.7, 0.9, 10), MAT.bell, 35.5, 10.6, -30);
  vbox(1.4, 1.6, 0.2, MAT.glass, 35.5, 10.6, -28.1);
  sign('CHURCH THIS WAY', 3.4, 1.7, 38.4, 2.2, -26.45, 0);
  sign('JESUS IS LORD', 3.4, 1.7, 42, 2.6, -26.45, 0);
  for (let i = 0; i < 3; i++) vbox(0.9, 1.6, 0.1, MAT.lit, 40 + i * 2.2, 2.4, -26.47);

  // ---------- water tower (west) ----------
  for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) solid(0.3, 7, 0.3, MAT.steel, -54 + dx, 3.5, -26 + dz);
  addGeo(new THREE.CylinderGeometry(2.2, 2.2, 2.6, 14), MAT.steel, -54, 8.3, -26);
  addGeo(new THREE.ConeGeometry(2.4, 0.9, 14), MAT.steel, -54, 10.05, -26);

  // ---------- market square ----------
  const stall = (x, z, face, name) => {
    solid(3.6, 2.1, 2.2, MAT.plank, x, 1.05, z, 'wall');
    addGeo(boxGeo(4.2, 0.1, 3.0), MAT.zinc, x, 2.35, z + face * 0.3, face * 0.1, 0, 0);
    sign(name, 3.0, 0.8, x, 1.9, z + face * 1.13, face > 0 ? 0 : Math.PI);
  };
  stall(-9.5, -5.5, 1, 'BOLE & FISH'); stall(9.5, -5.5, 1, 'PURE WATER'); stall(-9.5, 5.5, -1, 'PROVISIONS'); stall(9.5, 5.5, -1, 'MAMA PUT'); stall(0, -11, 1, 'BUKA'); stall(0, 11, -1, 'TAILOR');
  solid(2.2, 0.9, 2.2, MAT.conc, 3.5, 0.45, 3.5);                  // well
  vbox(0.15, 1.9, 0.15, MAT.plank, 2.6, 1.85, 3.5); vbox(0.15, 1.9, 0.15, MAT.plank, 4.4, 1.85, 3.5); vbox(2.4, 0.15, 0.4, MAT.plank, 3.5, 2.8, 3.5);

  // ---------- trees ----------
  const palm = (x, z) => {
    const h = 6.5 + R() * 2.5;
    addGeo(new THREE.CylinderGeometry(0.16, 0.26, h, 7), MAT.trunk, x, h / 2, z);
    col(x, 1.5, z, 0.5, 3, 0.5);
    for (let k = 0; k < 7; k++) {
      const g = new THREE.PlaneGeometry(0.9, 3.4, 1, 1);
      const m = new THREE.Matrix4().makeRotationY(k * 0.9 + R() * 0.3).multiply(new THREE.Matrix4().makeRotationX(-1.15)).multiply(new THREE.Matrix4().makeTranslation(0, 1.7, 0));
      g.applyMatrix4(m); addGeo(g, MAT.palm, x, h, z);
    }
  };
  const mango = (x, z) => {
    addGeo(new THREE.CylinderGeometry(0.3, 0.45, 3.4, 8), MAT.trunk, x, 1.7, z);
    col(x, 1.5, z, 0.9, 3, 0.9);
    for (const [dx, dy, dz, r] of [[0, 4.6, 0, 2.6], [1.8, 4.0, 0.6, 1.9], [-1.7, 4.2, -0.8, 2.0], [0.3, 5.3, 1.6, 1.7]]) addGeo(new THREE.SphereGeometry(r, 9, 7), MAT.leaf, x + dx, dy, z + dz);
  };
  mango(6.5, 7.5); mango(-6.5, -9); mango(-40, 2); mango(40, 4);
  const blocked = (x, z) => { if (Math.abs(x) < 5 || Math.abs(z) < 5) return true; for (const h of houses) if (Math.abs(x - h.x) < h.w / 2 + 2.2 && Math.abs(z - h.z) < h.d / 2 + 2.2) return true; return Math.hypot(x - 39, z + 30) < 9 || Math.hypot(x + 54, z + 26) < 5 || (Math.abs(x) < 10 && Math.abs(z) < 14); };
  let placed = 0;
  for (let tries = 0; tries < 400 && placed < (lowEnd ? 26 : 42); tries++) {
    const x = (R() - 0.5) * 2 * (XW - 3), z = (R() - 0.5) * 2 * (ZW - 3);
    if (blocked(x, z)) continue;
    palm(x, z); placed++;
  }

  // ---------- sniper tower (market, covers the road to the north gate) ----------
  const TX = 10, TZ = -16;
  for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) solid(0.4, 8, 0.4, MAT.plank, TX + dx, 4, TZ + dz);
  for (const y of [2.6, 5.4]) for (const s of [-1.6, 1.6]) { vbox(3.6, 0.14, 0.14, MAT.plank, TX, y, TZ + s); vbox(0.14, 0.14, 3.6, MAT.plank, TX + s, y, TZ); }
  solid(4.8, 0.3, 4.8, MAT.plank, TX, 8.0, TZ, 'wall');
  solid(4.8, 1.0, 0.2, MAT.plank, TX, 8.65, TZ - 2.3); solid(0.2, 1.0, 4.8, MAT.plank, TX - 2.3, 8.65, TZ); solid(0.2, 1.0, 4.8, MAT.plank, TX + 2.3, 8.65, TZ);
  solid(1.4, 1.0, 0.2, MAT.plank, TX - 1.7, 8.65, TZ + 2.3); solid(1.4, 1.0, 0.2, MAT.plank, TX + 1.7, 8.65, TZ + 2.3);
  for (const [dx, dz] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) vbox(0.16, 3.2, 0.16, MAT.plank, TX + dx, 9.7, TZ + dz);
  addGeo(boxGeo(5.6, 0.12, 5.6), MAT.zinc, TX, 11.4, TZ, 0, 0, 0);
  for (let y = 0.5; y < 8.1; y += 0.45) vbox(0.9, 0.07, 0.07, MAT.black, TX, y, TZ + 2.5);
  vbox(0.07, 8.2, 0.07, MAT.black, TX - 0.45, 4.1, TZ + 2.5); vbox(0.07, 8.2, 0.07, MAT.black, TX + 0.45, 4.1, TZ + 2.5);

  // ---------- low walls, lorry, pickup, barrels: cover ----------
  const low = (x, z, w, d) => solid(w, 1.3, d, MAT.fence, x, 0.65, z, 'wall');
  [[-8, -20, 7, 0.4], [9, -22, 6, 0.4], [-9, 22, 6, 0.4], [10, 24, 7, 0.4], [-40, -4, 0.4, 7], [40, 8, 0.4, 7], [-26, 4, 5, 0.4], [26, -4, 5, 0.4], [-52, 24, 0.4, 6], [54, -22, 0.4, 6], [-24, -24, 0.4, 6], [24, 26, 0.4, 6]].forEach((a) => low(...a));
  const lorry = (x, z) => { solid(2.5, 3.0, 4, MAT.green, x, 1.5, z + 3.5); solid(2.7, 1.1, 8, MAT.plank, x, 1.25, z - 1.5); for (let i = 0; i < 3; i++) vbox(1.2, 1.0, 1.2, MAT.crate, x, 2.3, z - 4 + i * 2.2); };
  lorry(-5, -26); lorry(5, 40);
  const pickup = (x, z) => { solid(2, 1.5, 4.8, MAT.red, x, 0.9, z); vbox(1.7, 0.6, 1.8, MAT.glass, x, 1.8, z + 0.6); };
  pickup(3, 18); pickup(-3, -42);
  const barrel = (x, z) => { addGeo(new THREE.CylinderGeometry(0.4, 0.4, 1.0, 10), MAT.barrel, x, 0.5, z); col(x, 0.5, z, 0.8, 1, 0.8); };
  for (const [x, z] of [[46, 12], [47.2, 12.6], [46.4, 13.8], [-47, -22], [-46, -21], [-8, 31], [-9.2, 32]]) barrel(x, z);
  const crate = (x, z, s = 1, y0 = 0) => solid(s, s, s, MAT.crate, x, y0 + s / 2, z);
  for (const [x, z, s, y0] of [[-47, -17, 1.1, 0], [-45.8, -17, 1.1, 0], [-46.4, -17, 1.0, 1.1], [44, 17, 1.2, 0], [-5, 36, 1.2, 0], [-6.3, 36, 1.0, 0], [13, -30, 1.1, 0], [26, 24, 1.2, 0], [-24, 24, 1.2, 0]]) crate(x, z, s, y0);

  // radio mast (plant site 1 landmark), generator shed, fuel store
  addGeo(new THREE.CylinderGeometry(0.12, 0.18, 14, 6), MAT.steel, -48, 7, -20); col(-48, 3, -20, 0.5, 6, 0.5);
  solid(3, 2.4, 2.4, MAT.green, 46, 1.2, 18); sign('FUEL STATION', 2.6, 1.0, 46, 2.9, 16.78, Math.PI);
  solid(3, 2.4, 2.4, MAT.green, -6, 1.2, 38.5);
  // lanterns on houses
  const lamps = [];
  for (const [x, z] of [[-16.2, -8.8], [16.2, 10.8], [-30.2, 12.7], [30.2, -10.8], [-44.2, 8.8], [46.2, -11.8], [-10, 29.2], [18, 31]]) { addGeo(new THREE.SphereGeometry(0.16, 8, 6), MAT.lit, x, 2.5, z); lamps.push([x, z]); }

  // ---------- merge ----------
  const losMeshes = [];
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mesh.castShadow = mat !== MAT.dirt && mat !== MAT.road && mat !== MAT.lit && mat !== MAT.glass;
    mesh.receiveShadow = true;
    const noLos = mat === MAT.lit || mat === MAT.sign || mat === MAT.glass || mat === MAT.palm || mat === MAT.leaf;
    group.add(mesh);
    if (!noLos && mat !== MAT.dirt && mat !== MAT.road) losMeshes.push(mesh);
  }
  buckets.clear();

  // lantern glow sprites
  const glow = new THREE.SpriteMaterial({ map: glowSprite('rgba(255,190,110,0.9)', 'rgba(255,150,60,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (const [x, z] of lamps) { const s = new THREE.Sprite(glow); s.position.set(x + OX, 2.5, z); s.scale.set(3.4, 3.4, 1); group.add(s); }

  // ---------- plant sites + gate ----------
  const sites = [
    { id: 1, name: 'RADIO MAST', x: -46, z: -22 },
    { id: 2, name: 'FUEL STORE', x: 44, z: 14 },
    { id: 3, name: 'GENERATOR SHED', x: -8, z: 35 },
  ];
  const gate = { x: 0, z: -ZW + 2, r: 4 };

  const nav = buildNavGrid(colliders, { OX, x0: -59, x1: 59, z0: -49, z1: 49, step: 3 });
  const { nodes, path, clearLine, snap } = nav;
  const W = (x, z) => snap(x, z);

  // guards: patrols along the roads and between houses; two sentries stand and sweep
  const guards = [
    { p: W(0, -44), patrol: [], sentry: Math.PI }, { p: W(-5, -30), patrol: [W(-5, -30), W(5, -30), W(5, -20), W(-5, -20)] },
    { p: W(-10, 0), patrol: [W(-10, 0), W(-26, 0), W(-26, 10)] }, { p: W(12, 0), patrol: [W(12, 0), W(28, 0), W(28, -9)] },
    { p: W(-46, -26), patrol: [W(-46, -26), W(-52, -14), W(-44, -14)] }, { p: W(-34, -22), patrol: [W(-34, -22), W(-26, -30)] },
    { p: W(46, 8), patrol: [W(46, 8), W(40, 20), W(54, 22)] }, { p: W(32, 24), patrol: [W(32, 24), W(22, 28), W(32, 30)] },
    { p: W(-8, 30), patrol: [], sentry: 0 }, { p: W(-20, 26), patrol: [W(-20, 26), W(-8, 26), W(-8, 40)] },
    { p: W(40, -20), patrol: [W(40, -20), W(48, -22), W(30, -26)] }, { p: W(8, -8), patrol: [W(8, -8), W(-8, -8), W(-8, 8), W(8, 8)] },
    { p: [OX + TX, 8.2, TZ], patrol: [], sentry: Math.PI, sniper: true },
  ];

  const spawns = {
    player: [OX, 0, 46, 0],
    enemies: [], allies: [], ffa: [], train: [], zones: [], zombie: [], ffaDoors: [], lurk: [],
    tower: { x: OX + TX, z: TZ, ladder: { x: OX + TX, z: TZ + 2.5 }, topY: 8.15, top: { x: OX + TX, z: TZ + 1.2 } },
    guards, sites, gate: { x: gate.x + OX, z: gate.z, r: gate.r },
  };
  for (const s of sites) { s.x += OX; }
  // plant markers (tall beams so they can be seen across the village)
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const beams = sites.map((s) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 12, 8, 1, true), beamMat.clone()); b.position.set(s.x, 6, s.z); b.visible = false; group.add(b); return b; });
  const gateBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 16, 12, 1, true), beamMat.clone()); gateBeam.position.set(spawns.gate.x, 8, spawns.gate.z); gateBeam.visible = false; group.add(gateBeam);

  const sunDirV = new THREE.Vector3(-0.78, 0.3, -0.42).normalize();
  const api = {
    on: false, outdoor: true, village: true, key: 'village', group, doors: [], nodes, spawns, path, clearLine, doorOf: () => null, OX, colliders, losMeshes, pl: [], H: 6,
    beams, gateBeam, sunDirV,
    set(on) { api.on = on; group.visible = on; if (!on) { beams.forEach((b) => { b.visible = false; }); gateBeam.visible = false; } },
    /** golden-hour sky, warm low sun with long shadows, dusty haze */
    onEnter(w) {
      api._saved = { sunDir: w.sunDir.clone() };
      w.sunDir.copy(sunDirV);
      const u = w.skyDome.material.uniforms;
      u.top.value.set(0x35588c); u.horizon.value.set(0xf4a85c); u.cloudCol.value.set(0xd88a58); u.stars.value = 0;
      w.scene.fog.color.set(0xd49a66); w.scene.fog.density = 0.0058;
      w.sun.color.set(0xffa95e); w.sun.intensity = 2.4;
      w.hemi.color.set(0xfff0dc); w.hemi.groundColor.set(0xb08868); w.hemi.intensity = 2.5;
      w.scene.environmentIntensity = 1.2;
      w.sunHalo.material.color.set(0xffb070);
    },
    onLeave(w) {
      if (api._saved) w.sunDir.copy(api._saved.sunDir);
      w.sun.position.copy(w.sunDir).multiplyScalar(140); w.sun.target.position.set(0, 0, 0);
    },
    forceOpen() {}, pound() {}, kick() {}, onEvent: null, nearestDoor() { return null; },
    update(dt, actors) {
      const p = actors && actors[0];
      if (!p) return;
      world.skyDome.position.set(p.x, 0, p.z);
      world.sunHalo.position.copy(sunDirV).multiplyScalar(820).add(world.skyDome.position);
      world.sun.target.position.set(p.x, 0, p.z);
      world.sun.position.set(p.x, 0, p.z).addScaledVector(sunDirV, 140);
    },
  };
  return api;
}
