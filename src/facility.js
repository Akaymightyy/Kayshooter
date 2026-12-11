// Underground facility map (inspired by the bunker footage): tiled corridors, storerooms, an office, a boiler hall,
// rust-orange floors, ceiling pipes, fluorescent panels, green doors that swing open when somebody walks up.
// It is built far away from the spaceport (OX) so nothing of the outdoor map is in the way, and everything
// static is merged into a handful of meshes so it stays light on phones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const OX = 2400; // world offset of the facility
const T = 3.6;          // texture tile size (m)
const H = 3.6;          // ceiling height rooms / corridors
const HH = 5.8;         // hall ceiling
const WT = 0.5;         // wall thickness
const DW = 1.7;         // door gap width
const DH = 2.5;         // door height

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function canvas(w = 256, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.repeat.set(rx, ry);
  return t;
}
function noise(g, w, h, n, a, r) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${r() * a})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
}

// ---------- procedural textures ----------
function texTileWall() { // cream above, blue tile below (corridor)
  const [c, g] = canvas(), r = rng(11);
  g.fillStyle = '#d9d3bc'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(90,80,50,${r() * 0.07})`; g.fillRect(r() * 256, 0, 2 + r() * 8, 40 + r() * 110); }
  g.fillStyle = '#6f93a8'; g.fillRect(0, 118, 256, 138);
  g.strokeStyle = 'rgba(235,245,250,.55)'; g.lineWidth = 1.5;
  for (let x = 0; x <= 256; x += 32) { g.beginPath(); g.moveTo(x, 118); g.lineTo(x, 256); g.stroke(); }
  for (let y = 118; y <= 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.fillStyle = '#e8e6da'; g.fillRect(0, 114, 256, 6);
  const gr = g.createLinearGradient(0, 200, 0, 256); gr.addColorStop(0, 'rgba(20,18,10,0)'); gr.addColorStop(1, 'rgba(20,18,10,.4)');
  g.fillStyle = gr; g.fillRect(0, 200, 256, 56);
  noise(g, 256, 256, 260, 0.25, r);
  return tex(c);
}
function texPlasterGreen() { // cream above, green below (rooms)
  const [c, g] = canvas(), r = rng(23);
  g.fillStyle = '#d6d0b6'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#4b7462'; g.fillRect(0, 124, 256, 132);
  g.fillStyle = '#2f4f41'; g.fillRect(0, 120, 256, 6);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,50,30,${r() * 0.09})`; g.fillRect(r() * 256, r() * 256, 4 + r() * 20, 1 + r() * 30); }
  noise(g, 256, 256, 320, 0.3, r);
  return tex(c);
}
function texBrick() {
  const [c, g] = canvas(), r = rng(37);
  g.fillStyle = '#4a4540'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = -((y / 16) % 2) * 16; x < 256; x += 32) {
      const k = 0.7 + r() * 0.5;
      g.fillStyle = `rgb(${130 * k | 0},${52 * k | 0},${38 * k | 0})`; g.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  noise(g, 256, 256, 200, 0.25, r);
  return tex(c);
}
function texConcrete() {
  const [c, g] = canvas(), r = rng(41);
  g.fillStyle = '#8b8d8a'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(40,40,40,.35)'; g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256); g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.stroke();
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(30,30,30,${r() * 0.1})`; g.beginPath(); g.arc(r() * 256, r() * 256, 4 + r() * 22, 0, 6.3); g.fill(); }
  noise(g, 256, 256, 400, 0.3, r);
  return tex(c);
}
function texFloorRust() {
  const [c, g] = canvas(), r = rng(53);
  g.fillStyle = '#9a5532'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${40 + r() * 50 | 0},22,10,${r() * 0.26})`; g.beginPath(); g.arc(r() * 256, r() * 256, 3 + r() * 24, 0, 6.3); g.fill(); }
  g.strokeStyle = 'rgba(30,10,5,.4)'; g.lineWidth = 1.5;
  for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(256, x); g.stroke(); }
  noise(g, 256, 256, 500, 0.35, r);
  return tex(c);
}
function texFloorCorridor() {
  const [c, g] = canvas(), r = rng(61);
  g.fillStyle = '#9a9c98'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#c9a620'; g.fillRect(0, 118, 256, 20); // yellow safety line
  g.fillStyle = 'rgba(0,0,0,.12)'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 118, 16, 20);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(20,20,20,${r() * 0.12})`; g.beginPath(); g.arc(r() * 256, r() * 256, 6 + r() * 26, 0, 6.3); g.fill(); }
  noise(g, 256, 256, 380, 0.3, r);
  return tex(c);
}
function texCeiling() {
  const [c, g] = canvas(), r = rng(71);
  g.fillStyle = '#b9b8ae'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(40,40,40,.5)'; g.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  noise(g, 256, 256, 200, 0.2, r);
  return tex(c);
}
function texDoor() {
  const [c, g] = canvas(128, 256), r = rng(83);
  g.fillStyle = '#2f5a46'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#244636'; g.fillRect(14, 16, 100, 90); g.fillRect(14, 122, 100, 118);
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.strokeRect(14, 16, 100, 90); g.strokeRect(14, 122, 100, 118);
  g.fillStyle = '#b9a35a'; g.fillRect(104, 122, 8, 10);
  noise(g, 128, 256, 160, 0.3, r);
  const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
function texCrate() {
  const [c, g] = canvas(), r = rng(97);
  g.fillStyle = '#a57d4a'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#c9b17f'; g.fillRect(118, 0, 20, 256);
  g.strokeStyle = 'rgba(40,25,10,.5)'; g.lineWidth = 3; g.strokeRect(2, 2, 252, 252);
  noise(g, 256, 256, 200, 0.3, r);
  return tex(c);
}

// ---------- geometry helpers ----------
const _m = new THREE.Matrix4();
function boxGeo(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile) { // world-scaled UVs so textures keep their real-world size
    const uv = g.attributes.uv;
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x -x +y -y +z -z
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * sizes[f][0] / T, uv.getY(i) * sizes[f][1] / (tile === 'wall' ? H : T));
    }
  }
  return g;
}

export function buildFacility(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'facility'; group.visible = false;
  scene.add(group);

  const MAT = {
    tile: new THREE.MeshStandardMaterial({ map: texTileWall(), roughness: 0.85 }),
    green: new THREE.MeshStandardMaterial({ map: texPlasterGreen(), roughness: 0.9 }),
    brick: new THREE.MeshStandardMaterial({ map: texBrick(), roughness: 0.95 }),
    conc: new THREE.MeshStandardMaterial({ map: texConcrete(), roughness: 0.95 }),
    floorRust: new THREE.MeshStandardMaterial({ map: texFloorRust(), roughness: 0.8 }),
    floorCor: new THREE.MeshStandardMaterial({ map: texFloorCorridor(), roughness: 0.75 }),
    ceil: new THREE.MeshStandardMaterial({ map: texCeiling(), roughness: 0.95 }),
    crate: new THREE.MeshStandardMaterial({ map: texCrate(), roughness: 0.9 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.8 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x2c4c8c, roughness: 0.6, metalness: 0.3 }),
    board: new THREE.MeshStandardMaterial({ color: 0xb59a68, roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6a4a2c, roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x555a5e, roughness: 0.5, metalness: 0.6 }),
    red: new THREE.MeshStandardMaterial({ color: 0xa8281c, roughness: 0.55, metalness: 0.4 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xc9a21c, roughness: 0.6, metalness: 0.3 }),
    grey: new THREE.MeshStandardMaterial({ color: 0x7c8286, roughness: 0.5, metalness: 0.5 }),
    barrelB: new THREE.MeshStandardMaterial({ color: 0x24508a, roughness: 0.55, metalness: 0.4 }),
    screen: new THREE.MeshBasicMaterial({ color: 0x66ff9a, toneMapped: false }),
    light: new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false }),
  };
  const doorTex = texDoor();
  const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.75 });

  const buckets = new Map(); // material -> geometries
  const colliders = [];      // facility colliders
  const lamps = [];

  const addGeo = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    _m.compose(new THREE.Vector3(x + OX, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
  };
  /** visual box centred at (x,y,z) */
  const vbox = (w, h, d, mat, x, y, z, tile = null) => addGeo(boxGeo(w, h, d, tile), mat, x, y, z);
  /** collider box (world coords, centred) */
  const col = (x, y, z, w, h, d, opts = {}) => {
    const c = world.addBoxCollider(x + OX, y, z, w, h, d, opts);
    c.facility = true; colliders.push(c); return c;
  };
  /** visual + collider */
  const solid = (w, h, d, mat, x, y, z, tile = null, opts = {}) => { vbox(w, h, d, mat, x, y, z, tile); return col(x, y, z, w, h, d, opts); };

  // ---------- areas ----------
  // corridor, 8 rooms, 2 halls, 2 bypass corridors
  const RX = [-22.125, -7.375, 7.375, 22.125];
  const DOORS = [];
  const doorDefs = []; // { x, z, axis, room?, swing }

  // floors + ceilings (colliders so the jetpack cannot leave the map)
  const floor = (x0, x1, z0, z1, mat) => {
    vbox(x1 - x0, 0.1, z1 - z0, mat, (x0 + x1) / 2, -0.05, (z0 + z1) / 2, 'floor');
  };
  const ceiling = (x0, x1, z0, z1, h) => {
    vbox(x1 - x0, 0.3, z1 - z0, MAT.ceil, (x0 + x1) / 2, h + 0.15, (z0 + z1) / 2, 'floor');
    col((x0 + x1) / 2, h + 0.3, (z0 + z1) / 2, x1 - x0, 0.6, z1 - z0);
  };
  floor(-30, 30, -2.75, 2.75, MAT.floorCor);
  ceiling(-30, 30, -2.75, 2.75, H);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x0 = i === 0 ? -29.5 : RX[i] - 7.375, x1 = RX[i] + 7.375;
      floor(RX[i] - 7.375, RX[i] + 7.375, s > 0 ? 2.75 : -14.25, s > 0 ? 14.25 : -2.75, MAT.floorRust);
      ceiling(RX[i] - 7.375, RX[i] + 7.375, s > 0 ? 2.75 : -14.25, s > 0 ? 14.25 : -2.75, H);
    }
    floor(-52.5, 52.5, s > 0 ? 14.25 : -19.75, s > 0 ? 19.75 : -14.25, MAT.conc);
    ceiling(-52.5, 52.5, s > 0 ? 14.25 : -19.75, s > 0 ? 19.75 : -14.25, H);
  }
  for (const s of [-1, 1]) {
    floor(s * 30, s * 52.5, -14.25, 14.25, MAT.conc);
    ceiling(s * 30, s * 52.5, -14.25, 14.25, HH);
  }
  // deck-like ground collider for groundTop (floor at y = 0)
  col(0, -0.5, 0, 140, 1, 60, { floorSlab: true });

  // ---------- walls (two thin skins so each side can have its own material) ----------
  const wallSeg = (axis, fixed, a0, a1, h, matA, matB) => {
    if (a1 - a0 < 0.05) return;
    const len = a1 - a0, mid = (a0 + a1) / 2;
    if (axis === 'x') { // wall running along x at z = fixed
      vbox(len, h, WT / 2, matA, mid, h / 2, fixed - WT / 4, 'wall');
      vbox(len, h, WT / 2, matB, mid, h / 2, fixed + WT / 4, 'wall');
      col(mid, h / 2, fixed, len, h, WT);
    } else {            // along z at x = fixed
      vbox(WT / 2, h, len, matA, fixed - WT / 4, h / 2, mid, 'wall');
      vbox(WT / 2, h, len, matB, fixed + WT / 4, h / 2, mid, 'wall');
      col(fixed, h / 2, mid, WT, h, len);
    }
  };
  /** wall with door gaps (doors:[centers]); optional lintel above gaps */
  const wall = (axis, fixed, a0, a1, h, matA, matB, gaps = [], gapW = DW, withDoor = true, swing = 1) => {
    const sorted = gaps.slice().sort((p, q) => p - q);
    let cur = a0;
    for (const g of sorted) {
      wallSeg(axis, fixed, cur, g - gapW / 2, h, matA, matB);
      // lintel over the opening
      const lintH = h - DH, lc = (g - gapW / 2 + g + gapW / 2) / 2;
      if (lintH > 0.05) {
        if (axis === 'x') { vbox(gapW, lintH, WT / 2, matA, lc, DH + lintH / 2, fixed - WT / 4, 'wall'); vbox(gapW, lintH, WT / 2, matB, lc, DH + lintH / 2, fixed + WT / 4, 'wall'); col(lc, DH + lintH / 2, fixed, gapW, lintH, WT); }
        else { vbox(WT / 2, lintH, gapW, matA, fixed - WT / 4, DH + lintH / 2, lc, 'wall'); vbox(WT / 2, lintH, gapW, matB, fixed + WT / 4, DH + lintH / 2, lc, 'wall'); col(fixed, DH + lintH / 2, lc, WT, lintH, gapW); }
      }
      // dark door frame
      if (axis === 'x') { vbox(0.12, DH, WT + 0.06, MAT.frame, g - gapW / 2 + 0.06, DH / 2, fixed); vbox(0.12, DH, WT + 0.06, MAT.frame, g + gapW / 2 - 0.06, DH / 2, fixed); vbox(gapW, 0.12, WT + 0.06, MAT.frame, g, DH - 0.06, fixed); }
      else { vbox(WT + 0.06, DH, 0.12, MAT.frame, fixed, DH / 2, g - gapW / 2 + 0.06); vbox(WT + 0.06, DH, 0.12, MAT.frame, fixed, DH / 2, g + gapW / 2 - 0.06); vbox(WT + 0.06, 0.12, gapW, MAT.frame, fixed, DH - 0.06, g); }
      if (withDoor) doorDefs.push({ axis, fixed, at: g, swing });
      cur = g + gapW / 2;
    }
    wallSeg(axis, fixed, cur, a1, h, matA, matB);
  };

  // corridor <-> rooms (walls at z = ±2.75): doors at every room centre
  wall('x', -2.75, -30, 30, H, MAT.green, MAT.tile, RX, DW, true, 1);
  wall('x', 2.75, -30, 30, H, MAT.tile, MAT.green, RX, DW, true, -1);
  // room back walls (z = ±14.25): back doors on the outer rooms to the bypass corridors
  wall('x', -14.25, -29.75, 29.75, H, MAT.conc, MAT.green, [RX[0], RX[3]], DW, true, 1);
  wall('x', 14.25, -29.75, 29.75, H, MAT.green, MAT.conc, [RX[0], RX[3]], DW, true, -1);
  // room side walls
  for (const bx of [-14.75, 0, 14.75]) {
    wallSeg('z', bx, -14.25, -2.75, H, MAT.green, MAT.green);
    wallSeg('z', bx, 2.75, 14.25, H, MAT.green, MAT.green);
  }
  // hall walls
  for (const s of [-1, 1]) {
    // wall between corridor/rooms and hall (x = ±29.75) with a wide opening for the corridor
    const [hA, hB] = s < 0 ? [MAT.brick, MAT.green] : [MAT.green, MAT.brick]; // hall side = brick
    wallSeg('z', s * 29.75, -14.25, -2.5, HH, hA, hB);
    wallSeg('z', s * 29.75, 2.5, 14.25, HH, hA, hB);
    // taller part above the corridor opening
    vbox(WT, HH - H, 5, MAT.brick, s * 29.75, H + (HH - H) / 2, 0, 'wall');
    // outer end wall
    wallSeg('z', s * 52.25, -19.75, 19.75, HH, s < 0 ? MAT.conc : MAT.brick, s < 0 ? MAT.brick : MAT.conc);
    // hall <-> bypass walls (z = ±14.25) with doors at x = ±45
  }
  wall('x', -14.25, -52.5, -29.75, HH, MAT.conc, MAT.brick, [-45], DW + 0.3, true, 1);
  wall('x', -14.25, 29.75, 52.5, HH, MAT.conc, MAT.brick, [45], DW + 0.3, true, 1);
  wall('x', 14.25, -52.5, -29.75, HH, MAT.brick, MAT.conc, [-45], DW + 0.3, true, -1);
  wall('x', 14.25, 29.75, 52.5, HH, MAT.brick, MAT.conc, [45], DW + 0.3, true, -1);
  // bypass outer walls (z = ±19.75)
  wallSeg('x', -19.75, -52.5, 52.5, H, MAT.conc, MAT.conc);
  wallSeg('x', 19.75, -52.5, 52.5, H, MAT.conc, MAT.conc);
  // bypass corridors above the hall ceiling line: the hall is taller than the bypass, so cap the bypass ends
  // (bypass spans the whole length at height H; hall tops at HH only for z within ±14.25)

  // ---------- doors (swinging meshes) ----------
  const doors = [];
  const losDoor = []; // door meshes currently blocking sight
  for (const d of doorDefs) {
    const w = (d.axis === 'x' && Math.abs(d.at) === 45) ? DW + 0.3 : DW;
    const pivot = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(d.axis === 'x' ? w - 0.06 : 0.08, DH - 0.04, d.axis === 'x' ? 0.08 : w - 0.06), doorMat);
    // pivot at the hinge edge
    const hinge = (w / 2 - 0.03);
    if (d.axis === 'x') { leaf.position.set(hinge, (DH - 0.04) / 2, 0); pivot.position.set(d.at - hinge + OX, 0, d.fixed); }
    else { leaf.position.set(0, (DH - 0.04) / 2, hinge); pivot.position.set(d.fixed + OX, 0, d.at - hinge); }
    pivot.add(leaf); group.add(pivot);
    // closed-door collider
    const c = world.addBoxCollider(d.axis === 'x' ? d.at + OX : d.fixed + OX, DH / 2, d.axis === 'x' ? d.fixed : d.at, d.axis === 'x' ? w : 0.3, DH, d.axis === 'x' ? 0.3 : w, { door: true });
    c.facility = true; colliders.push(c);
    doors.push({ ...d, w, pivot, leaf, collider: c, open: 0, want: 0, hold: 0, x: (d.axis === 'x' ? d.at : d.fixed) + OX, z: d.axis === 'x' ? d.fixed : d.at, los: false });
  }

  // ---------- props ----------
  const crate = (x, z, s = 1, y0 = 0, tall = 1) => { const hh = 0.9 * s * tall; solid(s, hh, s, MAT.crate, x, y0 + hh / 2, z); };
  const barrel = (x, z, mat = MAT.red) => {
    addGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 14), mat, x, 0.48, z);
    col(x, 0.48, z, 0.7, 0.95, 0.7);
  };
  const shelf = (x, z, along = 'x', len = 2.6, items = true) => {
    const dx = along === 'x' ? len : 0.7, dz = along === 'x' ? 0.7 : len, hgt = 2.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) vbox(0.07, hgt, 0.07, MAT.blue, x + sx * (dx / 2 - 0.04), hgt / 2, z + sz * (dz / 2 - 0.04));
    for (let i = 0; i < 4; i++) {
      vbox(dx, 0.05, dz, MAT.board, x, 0.15 + i * 0.7, z);
      if (items) {
        const r = rng((x * 73 + z * 31 + i * 7) | 0);
        const n = 2 + (r() * 3 | 0);
        for (let k = 0; k < n; k++) {
          const s = 0.3 + r() * 0.3;
          const off = (k - (n - 1) / 2) * (len / n);
          vbox(along === 'x' ? s : 0.5, s * 0.9, along === 'x' ? 0.5 : s, MAT.crate, x + (along === 'x' ? off : 0), 0.18 + i * 0.7 + s * 0.45, z + (along === 'x' ? 0 : off));
        }
      }
    }
    col(x, hgt / 2, z, dx, hgt, dz);
  };
  const desk = (x, z, along = 'x') => {
    const dx = along === 'x' ? 2.2 : 0.9, dz = along === 'x' ? 0.9 : 2.2;
    solid(dx, 0.08, dz, MAT.wood, x, 0.78, z);
    col(x, 0.4, z, dx, 0.8, dz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) vbox(0.07, 0.75, 0.07, MAT.frame, x + sx * (dx / 2 - 0.08), 0.4, z + sz * (dz / 2 - 0.08));
    // monitors
    for (const k of [-0.6, 0.6]) {
      const mx = along === 'x' ? x + k : x, mz = along === 'x' ? z : z + k;
      vbox(0.55, 0.42, 0.4, MAT.metal, mx, 1.03, mz);
      vbox(along === 'x' ? 0.46 : 0.02, 0.32, along === 'x' ? 0.02 : 0.46, MAT.screen, mx + (along === 'x' ? 0 : 0.2), 1.05, mz + (along === 'x' ? 0.2 : 0));
    }
  };
  const cabinet = (x, z) => solid(0.9, 1.5, 0.6, MAT.grey, x, 0.75, z);

  // corridor furniture
  for (const [x, z] of [[-26, -1.9], [-12, 1.9], [4, -1.9], [18, 1.9], [27, -1.9]]) barrel(x, z, (x * 7 | 0) % 2 ? MAT.red : MAT.barrelB);
  crate(-17.5, 1.7, 0.9); crate(11, -1.75, 1.0);

  // rooms: storeroom / office / generator rotation
  const roomKinds = ['store', 'office', 'store', 'gen', 'gen', 'store', 'office', 'store'];
  let ri = 0;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const cx = RX[i], kind = roomKinds[ri++];
      const z0 = s * 3.2, z1 = s * 13.8;
      if (kind === 'store') {
        for (const sx of [-1, 1]) { shelf(cx + sx * 5.6, s * 5.5, 'z', 3.0); shelf(cx + sx * 5.6, s * 10.2, 'z', 3.0); }
        crate(cx - 2.6, s * 13, 1.0); crate(cx + 2.8, s * 13, 0.9); crate(cx + 3.7, s * 13, 0.8, 0, 0.9);
      } else if (kind === 'office') {
        desk(cx - 3.5, s * 11.5, 'x'); desk(cx + 3.5, s * 11.5, 'x');
        cabinet(cx - 6.6, s * 7); cabinet(cx + 6.6, s * 7); cabinet(cx - 6.6, s * 8.2);
        vbox(0.5, 0.06, 0.5, MAT.frame, cx - 3.5, 0.5, s * 10.5); vbox(0.5, 0.06, 0.5, MAT.frame, cx + 3.5, 0.5, s * 10.5);
      } else {
        solid(2.4, 1.8, 1.3, MAT.metal, cx - 4.6, 0.9, s * 12.6);
        solid(2.4, 1.8, 1.3, MAT.yellow, cx + 4.6, 0.9, s * 12.6);
        barrel(cx - 6.4, s * 6.2); barrel(cx - 6.4, s * 7.2, MAT.barrelB); barrel(cx + 6.4, s * 6.4); barrel(cx + 6.4, s * 7.4, MAT.barrelB);
        crate(cx + 1.9, s * 13.1, 0.9);
      }
    }
  }
  // west hall: warehouse shelving
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 4; k++) shelf(-50 + k * 3.8 + 0.2, sz * 12.9, 'x', 3.0);
    for (let k = 0; k < 3; k++) shelf(-48 + k * 3.8, sz * 6.2, 'x', 3.0);
  }
  crate(-34.5, -9, 1.2); crate(-34.5, 9, 1.2); crate(-33.2, 9.6, 0.9);
  // east hall: boiler room
  addGeo(new THREE.CylinderGeometry(1.7, 1.7, 5.2, 24), MAT.red, 45, 2.6, -8.5);
  col(45, 2.6, -8.5, 3.4, 5.2, 3.4);
  addGeo(new THREE.CylinderGeometry(1.7, 1.7, 5.2, 24), MAT.red, 45, 2.6, 8.5);
  col(45, 2.6, 8.5, 3.4, 5.2, 3.4);
  crate(37, -11, 1.3); crate(38.4, -11, 1.0); crate(37.4, -11, 0.9, 1.3 * 0.9, 1); crate(50.5, -4, 1.2); crate(50.5, 4.5, 1.2);
  crate(36.5, 10.8, 1.2); crate(36.5, 12.1, 1.0);
  solid(2.6, 1.6, 1.6, MAT.yellow, 41, 0.8, -3.9); solid(2.6, 1.6, 1.6, MAT.metal, 41, 0.8, 4);
  barrel(34, -6); barrel(34, 6.5, MAT.barrelB); barrel(48.6, 12);
  // bypass: crates + pipes along the outer walls
  for (const s of [-1, 1]) {
    crate(-38, s * 18.9, 1.1); crate(-14, s * 18.9, 1.2); crate(12, s * 18.9, 1.0); crate(34, s * 18.9, 1.2);
    barrel(-4, s * 18.9); barrel(-3.1, s * 18.9, MAT.barrelB);
  }

  // ---------- ceiling pipes + lights ----------
  const pipe = (x0, x1, y, z, r, mat) => addGeo(new THREE.CylinderGeometry(r, r, Math.abs(x1 - x0), 10), mat, (x0 + x1) / 2, y, z, 0, 0, Math.PI / 2);
  const pipeZ = (z0, z1, y, x, r, mat) => addGeo(new THREE.CylinderGeometry(r, r, Math.abs(z1 - z0), 10), mat, x, y, (z0 + z1) / 2, Math.PI / 2, 0, 0);
  pipe(-29.5, 29.5, H - 0.25, -1.7, 0.14, MAT.red); pipe(-29.5, 29.5, H - 0.3, 1.5, 0.1, MAT.grey); pipe(-29.5, 29.5, H - 0.22, 2.1, 0.07, MAT.yellow);
  for (const s of [-1, 1]) {
    pipe(-51.5, 51.5, H - 0.3, s * 15.5, 0.16, MAT.grey); pipe(-51.5, 51.5, H - 0.25, s * 18.2, 0.1, MAT.red);
    pipe(-51, -31, HH - 0.5, s * 10, 0.2, MAT.grey); pipe(31, 51, HH - 0.5, s * 6, 0.22, MAT.red); pipe(31, 51, HH - 0.7, s * 12, 0.14, MAT.yellow);
    for (let i = 0; i < 4; i++) pipeZ(s * 3.4, s * 13.4, H - 0.3, RX[i] - 3 + (i % 2) * 6, 0.09, i % 2 ? MAT.grey : MAT.yellow);
  }
  for (const x of [-38, 38]) for (const sx of [-6, 0, 6]) vbox(0.5, 0.5, 27, MAT.metal, x + sx, HH - 0.25, 0); // hall beams
  const lamp = (x, z, h, w = 1.4, d = 0.35) => { vbox(w, 0.06, d, MAT.light, x, h - 0.04, z); lamps.push([x, z, h]); };
  for (let x = -27; x <= 27; x += 6) lamp(x, 0, H);
  for (const s of [-1, 1]) {
    for (const cx of RX) { lamp(cx - 3, s * 8.5, H); lamp(cx + 3, s * 8.5, H); }
    for (let x = -48; x <= 48; x += 8) lamp(x, s * 17, H);
    for (let x = -48; x <= -34; x += 7) { lamp(x, -6, HH, 1.8, 0.4); lamp(x, 6, HH, 1.8, 0.4); }
    for (let x = 36; x <= 50; x += 7) { lamp(x, -6, HH, 1.8, 0.4); lamp(x, 6, HH, 1.8, 0.4); }
  }

  // ---------- merge everything static ----------
  const losMeshes = [];
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.frustumCulled = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    if (mat === MAT.light || mat === MAT.screen) mesh.userData.noLos = true;
    group.add(mesh);
    if (!mesh.userData.noLos) losMeshes.push(mesh);
  }
  buckets.clear();

  // ---------- lights ----------
  const pl = [];
  const plPos = lowEnd ? [[-38, 0], [-12, 0], [12, 0], [38, 0]] : [[-40, 0], [-20, 0], [0, 0], [20, 0], [40, 0]];
  for (const [x, z] of plPos) {
    const l = new THREE.PointLight(0xfff0d0, 0, 24, 1.8);
    l.position.set(x + OX, H - 0.5, z);
    l.visible = false; group.add(l); pl.push(l);
  }

  // ---------- navigation graph ----------
  const nodes = []; // { x, z, adj: [] }
  const N = (x, z) => { nodes.push({ x: x + OX, z, adj: [] }); return nodes.length - 1; };
  const link = (a, b) => { nodes[a].adj.push(b); nodes[b].adj.push(a); };
  const chain = (...ids) => { for (let i = 0; i < ids.length - 1; i++) link(ids[i], ids[i + 1]); };

  const cx0 = [-28, ...RX.slice(0, 2), 0, ...RX.slice(2), 28].sort((a, b) => a - b);
  const cor = cx0.map((x) => N(x, 0));
  chain(...cor);
  const corAt = (x) => cor[cx0.indexOf(x)];
  const bypN = {}, bypS = {};
  const bypX = [-50, -45, -22.125, 0, 22.125, 45, 50];
  const bn = bypX.map((x) => N(x, -17)), bs = bypX.map((x) => N(x, 17));
  chain(...bn); chain(...bs);
  const roomNodes = []; // per room: { id:[...], cx, s }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const cx = RX[i];
      const dn = N(cx, s * 2.75), a = N(cx, s * 5), b = N(cx, s * 8.5), c = N(cx, s * 12), l = N(cx - 4.5, s * 8.5), r = N(cx + 4.5, s * 8.5);
      link(corAt(cx), dn); chain(dn, a, b, c); link(b, l); link(b, r); link(a, l); link(a, r);
      roomNodes.push({ cx, s, ids: [dn, a, b, c, l, r] });
      if (i === 0 || i === 3) {
        const bd = N(cx, s * 14.25);
        link(c, bd); link(bd, (s < 0 ? bn : bs)[bypX.indexOf(cx)]);
      }
    }
  }
  const hallNodes = {};
  for (const s of [-1, 1]) {
    const e = N(s * 31.5, 0), cN = N(s * 41, 0);
    const nw = N(s * 37, -9), sw = N(s * 37, 9), nf = N(s * 47, -9), sf = N(s * 47, 9);
    const dn = N(s * 45, -14.25), ds = N(s * 45, 14.25), pn = N(s * 45, -11), ps = N(s * 45, 11);
    link(corAt(s * 28), e); chain(e, cN); link(cN, nw); link(cN, sw); link(nw, nf); link(sw, sf); link(cN, nf); link(cN, sf); link(nf, pn); link(sf, ps);
    link(pn, dn); link(dn, bn[bypX.indexOf(s * 45)]); link(ps, ds); link(ds, bs[bypX.indexOf(s * 45)]);
    link(bn[bypX.indexOf(s * 50)], bn[bypX.indexOf(s * 45)]);
    hallNodes[s] = { e, c: cN, nw, sw, nf, sf };
  }
  // does the straight 2D segment cross a wall? (doors do not count: actors open them by walking up)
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
  const nearest = (x, z) => {
    const order = [];
    for (let i = 0; i < nodes.length; i++) { const dx = nodes[i].x - x, dz = nodes[i].z - z; order.push([dx * dx + dz * dz, i]); }
    order.sort((p, q) => p[0] - q[0]);
    for (let k = 0; k < Math.min(10, order.length); k++) {
      const n = nodes[order[k][1]];
      if (!segBlocked(x, z, n.x, n.z)) return order[k][1];
    }
    return order[0][1];
  };
  const clearLine = (x0, z0, x1, z1) => !segBlocked(x0, z0, x1, z1);
  /** A* from a world position to another; returns an array of {x,z} waypoints (including the final point). */
  const path = (fx, fz, tx, tz) => {
    const s = nearest(fx, fz), g = nearest(tx, tz);
    if (s < 0 || g < 0) return [{ x: tx, z: tz }];
    const open = [s], came = new Map(), gS = new Map([[s, 0]]), fS = new Map([[s, 0]]);
    const h = (i) => Math.hypot(nodes[i].x - nodes[g].x, nodes[i].z - nodes[g].z);
    const closed = new Set();
    fS.set(s, h(s));
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (fS.get(open[i]) < fS.get(open[bi])) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === g) {
        const out = [{ x: tx, z: tz }]; let n = cur;
        while (n !== undefined) { out.push({ x: nodes[n].x, z: nodes[n].z }); n = came.get(n); }
        out.reverse();
        // drop leading nodes we can skip because the next one is already in line of sight
        while (out.length > 2 && clearLine(fx, fz, out[1].x, out[1].z)) out.splice(0, 1);
        out[0] = out[0]; // first entry is the first node to walk to
        if (out.length > 1 && clearLine(fx, fz, out[1].x, out[1].z)) out.splice(0, 1);
        return out;
      }
      closed.add(cur);
      for (const nb of nodes[cur].adj) {
        if (closed.has(nb)) continue;
        const tg = gS.get(cur) + Math.hypot(nodes[cur].x - nodes[nb].x, nodes[cur].z - nodes[nb].z);
        if (tg < (gS.get(nb) ?? Infinity)) { came.set(nb, cur); gS.set(nb, tg); fS.set(nb, tg + h(nb)); if (!open.includes(nb)) open.push(nb); }
      }
    }
    return [{ x: tx, z: tz }];
  };

  // ---------- spawn layouts ----------
  const roomPt = (i, s, k = 2) => { const r = roomNodes.find((q) => q.s === s && q.cx === RX[i]); const n = nodes[r.ids[k]]; return [n.x, 0, n.z]; };
  const W = (x, z) => [x + OX, 0, z];
  const spawns = {
    player: [-47 + OX, 0, 0, -Math.PI / 2],
    // enemy squad for team modes: guarding the east end, two start inside rooms behind closed doors
    enemies: [
      { p: W(46, -3), patrol: [W(46, -3), W(40, -9)] },
      { p: W(44, 4), patrol: [W(44, 4), W(39, 9)] },
      { p: roomPt(3, -1, 2), patrol: [] },
      { p: roomPt(3, 1, 2), patrol: [] },
      { p: roomPt(2, -1, 2), patrol: [] },
      { p: W(36, 0), patrol: [W(36, 0), W(32, 0)] },
    ],
    allies: [W(-44, -3), W(-44, 3)],
    ffa: [W(46, -3), W(-46, 6), roomPt(0, -1, 2), roomPt(3, 1, 2), roomPt(1, 1, 2), W(22, -17), W(-22, 17), roomPt(2, -1, 2)],
    train: [W(-30, 0), W(-20, 0), W(-8, 0), W(8, 0), W(20, 0), W(40, 0)],
    zones: [{ id: 'A', x: OX, y: 0.15, z: 0 }, { id: 'B', x: OX + 41, y: 0.15, z: 0 }, { id: 'C', x: OX - 41, y: 0.15, z: 0 }],
    // places the horde comes out of: inside the rooms, right behind each door
    zombie: [],
  };
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) spawns.zombie.push({ p: roomPt(i, s, 3), door: null, room: { s, i } });
  spawns.zombie.push({ p: W(-46, -10) }, { p: W(-46, 10) }, { p: W(46, -3) }, { p: W(46, 3) });

  // door lookup: the door of room (s, i) is the one on the corridor wall at x = RX[i]
  const doorOf = (s, i) => doors.find((d) => d.axis === 'x' && Math.abs(d.fixed) === 2.75 && Math.sign(d.fixed) === s && Math.abs(d.at - RX[i]) < 0.01);
  for (const z of spawns.zombie) if (z.room) z.door = doorOf(z.room.s, z.room.i);

  // ---------- runtime ----------
  const api = {
    on: false, group, doors, nodes, spawns, path, clearLine, doorOf, OX, colliders, losMeshes, pl, H,
    set(on) {
      api.on = on; group.visible = on;
      pl.forEach((l) => { l.visible = on; l.intensity = on ? 15 : 0; });
    },
    /** open a door for `hold` seconds even if nobody is next to it (used when enemies burst out of rooms) */
    forceOpen(d, hold = 2.5) { if (d) d.hold = Math.max(d.hold, hold); },
    /** enemies pound on the shut door for `t` seconds, then tear it open (onEvent: 'bang' / 'slam') */
    pound(d, t = 1.6) { if (d && !(d.pound > 0)) { d.pound = t; d.bt = 0; } },
    kick(d, hold = 3.5) {
      if (!d) return;
      d.pound = 0; d.burst = 0.45; d.hold = Math.max(d.hold, hold);
      d.pivot.rotation.y = 0;
      if (api.onEvent) api.onEvent('slam', d);
    },
    onEvent: null,
    nearestDoor(x, z, maxD = 5) {
      let best = null, bd = maxD * maxD;
      for (const d of doors) { const q = (d.x - x) ** 2 + (d.z - z) ** 2; if (q < bd) { bd = q; best = d; } }
      return best;
    },
    update(dt, actors) {
      for (const d of doors) {
        if (d.pound > 0) { // being pounded: stays shut and rattles, then bursts open
          d.pound -= dt; d.bt -= dt;
          if (d.bt <= 0) { d.bt = 0.3 + Math.random() * 0.12; if (api.onEvent) api.onEvent('bang', d); }
          d.pivot.rotation.y = (Math.random() - 0.5) * 0.05;
          if (d.pound <= 0) api.kick(d);
          continue;
        }
        let near = d.hold > 0;
        d.hold -= dt;
        if (d.burst > 0) d.burst -= dt;
        if (!near) {
          for (const a of actors) {
            const dx = a.x - d.x, dz = a.z - d.z;
            if (dx * dx + dz * dz < 6.5 && Math.abs(a.y) < 3) { near = true; break; }
          }
        }
        d.want = near ? 1 : 0;
        if (d.open !== d.want) {
          const sp = dt * (d.burst > 0 ? 12 : 3.2);
          d.open = d.want > d.open ? Math.min(d.want, d.open + sp) : Math.max(d.want, d.open - sp * 0.6);
          const ang = d.open * 1.75 * d.swing * (d.axis === 'x' ? 1 : -1) * (d.axis === 'x' ? -1 : -1);
          d.pivot.rotation.y = ang;
        }
        const blocking = d.open < 0.55;
        if (d.collider.gone === blocking) d.collider.gone = !blocking;
        if (blocking !== d.los) {
          d.los = blocking;
          const i = world.losMeshes.indexOf(d.leaf);
          if (blocking && i < 0) world.losMeshes.push(d.leaf);
          else if (!blocking && i >= 0) world.losMeshes.splice(i, 1);
        }
      }
    },
  };
  return api;
}
