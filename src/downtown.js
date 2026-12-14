// DOWNTOWN: a city-street map built from the CC0 Quaternius "Downtown City MegaKit" (see CREDITS.md).
// Real modular road, sidewalk and crosswalk tiles (merged into a few meshes so phones can cope) lined by the kit's
// three textured buildings, with barricades, wrecks and crates for cover. Built far from the other maps (OX).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, boxGeo } from './ph.js';
import { load } from './models.js';

export const OX = 17000;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

// ---------- hi-res base colours (the kit's original 2048px PNGs) ----------
// The kit GLBs ship with 1024px webp textures squeezed to 8-19KB, which is what made
// this map look blurry; these are the real kit atlases, swapped onto the materials at runtime.
const TEX_BASE = import.meta.env.BASE_URL + 'textures/city/';
const MAT_TEX = {
  MI_Asphalt: 'T_Concrete_Asphalt_BaseColor',
  MI_RedBrick_Pale: 'T_RedBrick_BaseColor',
  MI_InteriorWall: 'T_RedBrick_BaseColor',
  MI_Trim: 'T_Trim_BaseColor',
  MI_Trim_Dark: 'T_Trim_BaseColor',
  MI_Trim_Green: 'T_Trim_BaseColor',
  MI_Trim_MetalConcrete: 'T_MetalConcrete_BaseColor',
  MI_InteriorFloor: 'T_MarbleFloor_BaseColor',
};
const texLoader = new THREE.TextureLoader();
const hiTex = {};
for (const name of new Set(Object.values(MAT_TEX))) {
  const tex = texLoader.load(TEX_BASE + name + '.png');
  tex.flipY = false;                     // GLTF UV convention (embedded maps are flipY=false too)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  hiTex[name] = tex;
}
const hiSwap = (m) => {
  const hi = MAT_TEX[m.name] && hiTex[MAT_TEX[m.name]];
  if (hi) {
    const old = m.map;
    if (old) { // same kit atlas — keep the baked UV transform
      hi.repeat.copy(old.repeat); hi.offset.copy(old.offset);
      hi.wrapS = old.wrapS; hi.wrapT = old.wrapT; hi.flipY = old.flipY;
      if (old.channel !== undefined) hi.channel = old.channel;
    }
    m.map = hi;
    m.needsUpdate = true;
  }
  for (const tk of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[tk]) m[tk].anisotropy = 16;
};

// footprints of the kit buildings in model space: [minX, maxX, minZ, maxZ, height] (the front faces +Z)
const BLD = {
  S: { file: 'buildings/Building_Small_1', b: [-7.2, 5.2, -12.2, 2.3, 17] },
  M: { file: 'buildings/Building_Medium_2_001', b: [-7.5, 7.5, -12.5, 0.6, 25] },
  L: { file: 'buildings/Building_Large_2', b: [-9.3, 11.3, -16.3, 0.3, 28] },
};
const fp = (k) => { const [a, b, c, d, h] = BLD[k].b; return { w: b - a, d: d - c, h, cx: (a + b) / 2, cz: (c + d) / 2 }; };

export function buildDowntown(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'downtown'; group.visible = false;
  scene.add(group);
  const r = rng(2026);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
  const MAT = {
    conc: std({ color: 0xa5a59e }), concDark: std({ color: 0x77776f }), steel: std({ color: 0x4d5257, roughness: 0.5, metalness: 0.6 }),
    rust: std({ color: 0x7a4a30, roughness: 0.85, metalness: 0.3 }), wood: std({ color: 0x8a6538 }), sand: std({ color: 0xb5a070 }),
    dumpster: std({ color: 0x2f5a3a, roughness: 0.6, metalness: 0.3 }), glass: std({ color: 0x1b2a33, roughness: 0.1, metalness: 0.6 }),
    tyre: std({ color: 0x151515 }), yellow: std({ color: 0xd8b52a }),
    carA: std({ color: 0x8c2f2a, roughness: 0.5, metalness: 0.4 }), carB: std({ color: 0x2c4f7a, roughness: 0.5, metalness: 0.4 }),
    carC: std({ color: 0xc9c9c2, roughness: 0.5, metalness: 0.4 }), carD: std({ color: 0x2b2b2e, roughness: 0.5, metalness: 0.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xfff1c8, emissiveIntensity: 0.1, roughness: 0.4 }),
  };
  const buckets = new Map();
  const colliders = [], losMeshes = [], pl = [];
  const addGeo = (geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) => {
    _q.setFromEuler(new THREE.Euler(rx, ry, rz)); _p.set(x + OX, y, z); _m.compose(_p, _q, _s); geo.applyMatrix4(_m);
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(geo);
  };
  const vbox = (w, h, d, mat, x, y, z, ry = 0, rx = 0, rz = 0) => addGeo(boxGeo(w, h, d, 0), mat, x, y, z, ry, rx, rz);
  const col = (x, y, z, w, h, d, o = {}) => { const c = world.addBoxCollider(x + OX, y, z, w, h, d, o); c.facility = true; colliders.push(c); return c; };
  const solid = (w, h, d, mat, x, y, z, ry = 0) => { vbox(w, h, d, mat, x, y, z, ry); return col(x, y, z, ry ? Math.abs(w * Math.cos(ry)) + Math.abs(d * Math.sin(ry)) : w, h, ry ? Math.abs(w * Math.sin(ry)) + Math.abs(d * Math.cos(ry)) : d); };
  const losBox = (x, y, z, w, h, d) => { // invisible box so line-of-sight rays stop at the building before its model has loaded
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.position.set(x + OX, y, z); m.visible = false; group.add(m); losMeshes.push(m);
  };

  // ---------- ground: textured dirt under everything, a wide dirt skirt far out ----------
  const dirtTex = texLoader.load(TEX_BASE + 'T_Dirt_BaseColor.png');
  dirtTex.wrapS = dirtTex.wrapT = THREE.RepeatWrapping; dirtTex.repeat.set(26, 20);
  dirtTex.colorSpace = THREE.SRGBColorSpace; dirtTex.anisotropy = 16;
  const dirtFar = texLoader.load(TEX_BASE + 'T_Dirt_BaseColor.png');
  dirtFar.wrapS = dirtFar.wrapT = THREE.RepeatWrapping; dirtFar.repeat.set(220, 220);
  dirtFar.colorSpace = THREE.SRGBColorSpace; dirtFar.anisotropy = 4;
  const gm = new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 170), gm);
  ground.rotation.x = -Math.PI / 2; ground.position.set(OX, -0.2, 0); ground.receiveShadow = true; group.add(ground);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: dirtFar, color: 0x9a968c, roughness: 1 }));
  far.rotation.x = -Math.PI / 2; far.position.set(OX, -0.3, 0); group.add(far);
  col(0, -0.5, 0, 600, 1, 600);
  losMeshes.push(ground);

  // ---------- road layout (tiles are merged once the kit loads) ----------
  // avenue along X (z = 0), cross street along Z (x = 0); both 4-lane, 18 m wide with sidewalks; centre junction is 18 x 18
  const tiles = [['Street_4WayIntersection', 0, 0, 0]];
  for (let k = 0; k < 14; k++) for (const sx of [-1, 1]) tiles.push(['Street_4Lane', sx * (12 + 6 * k), 0, 0]);
  for (let k = 0; k < 10; k++) for (const sz of [-1, 1]) tiles.push(['Street_4Lane', 0, sz * (12 + 6 * k), Math.PI / 2]);
  const sidewalkFill = []; // paved plazas behind the front row of every block
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) sidewalkFill.push([sx, sz]);

  // ---------- buildings: front row on the avenue, a second row behind a service alley ----------
  const spots = []; // {k, X, Z, yaw}
  const place = (k, X, Z, yaw) => {
    const f = fp(k), swap = Math.abs(Math.sin(yaw)) > 0.5;
    const w = swap ? f.d : f.w, d = swap ? f.w : f.d;
    spots.push({ k, X, Z, yaw, w, d, h: f.h });
    col(X, f.h / 2, Z, w, f.h, d); losBox(X, f.h / 2, Z, w, f.h, d);
    return { w, d };
  };
  const order = ['L', 'S', 'M', 'S', 'M', 'L', 'S', 'M'];
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const yaw = sz > 0 ? Math.PI : 0;
    for (const [row, edge] of [[0, 10], [1, 38]]) {
      let x = 11, i = ((sx + 1) + (sz + 1) * 2 + row * 3) % order.length;
      for (;;) {
        const k = order[i++ % order.length], f = fp(k);
        if (x + f.w > 93) break;
        // keep the second row out of the way of the cross street, and leave a gap for alleys between buildings
        place(k, sx * (x + f.w / 2), sz * (edge + f.d / 2), yaw);
        x += f.w + (row ? 6 : 7);
      }
    }
  }
  // buildings closing off the far ends of the avenue
  place('L', -104, 0, Math.PI / 2); place('L', 104, 0, -Math.PI / 2);
  place('M', 0, -80, 0); place('M', 0, 80, Math.PI);
  // map edge: invisible walls so nobody leaves the district
  for (const [x, z, w, d] of [[-116, 0, 2, 180], [116, 0, 2, 180], [0, -90, 240, 2], [0, 90, 240, 2]]) col(x, 6, z, w, 12, d);

  // ---------- cover in the street ----------
  const car = (x, z, ry, mat) => {
    solid(4.4, 0.7, 1.9, mat, x, 0.65, z, ry);                       // body
    const c = Math.cos(ry), s = Math.sin(ry);
    vbox(2.2, 0.6, 1.7, MAT.glass, x - 0.1 * c, 1.25, z + 0.1 * s, ry); // cabin
    for (const [ax, az] of [[1.4, 0.9], [1.4, -0.9], [-1.4, 0.9], [-1.4, -0.9]]) vbox(0.7, 0.7, 0.3, MAT.tyre, x + ax * c + az * s, 0.35, z - ax * s + az * c, ry);
  };
  const barrier = (x, z, ry) => { solid(3, 0.9, 0.6, MAT.conc, x, 0.45, z, ry); vbox(3, 0.12, 0.62, MAT.yellow, x, 0.95, z, ry); };
  const sandbags = (x, z, ry) => { solid(3.2, 1.1, 1.0, MAT.sand, x, 0.55, z, ry); };
  const crate = (x, z, s = 1.2) => solid(s, s, s, MAT.wood, x, s / 2, z, r() * 1.2);
  const dumpster = (x, z, ry) => { solid(3, 1.4, 1.5, MAT.dumpster, x, 0.7, z, ry); vbox(3.1, 0.1, 1.6, MAT.steel, x, 1.45, z, ry); };
  const cars = [MAT.carA, MAT.carB, MAT.carC, MAT.carD];
  // wrecks and barricades on the avenue and the cross street
  [[-62, 4], [-48, -5], [-30, 3], [-14, -4], [18, 4.5], [34, -3], [52, 5], [70, -4.5], [86, 3]].forEach(([x, z], i) => car(x, z, (i % 2 ? 0.15 : -0.12) + (i % 3 === 0 ? Math.PI : 0), cars[i % 4]));
  [[4, -30], [-4, -48], [3, 28], [-3, 46], [4, 60]].forEach(([x, z], i) => car(x, z, Math.PI / 2 + (i % 2) * 0.2, cars[(i + 1) % 4]));
  for (const [x, z, ry] of [[-76, -6, 0.2], [-76, 6, -0.2], [-54, 0, 1.57], [-22, 0, 1.4], [24, 0, 1.7], [58, 0, 1.57], [78, 6, 0.1], [78, -6, -0.1],
    [0, -20, 0], [0, -38, 0.3], [0, 16, 0], [0, 38, 0], [0, 56, 0.2], [0, -56, 0.1]]) barrier(x, z, ry);
  for (const [x, z, ry] of [[-38, -2.5, 1.57], [-8, 2.5, 1.57], [12, -2.5, 1.57], [44, 2.5, 1.57], [68, -2, 1.57], [-1.5, -10.5, 0], [1.5, 12.5, 0]]) sandbags(x, z, ry);
  // alley furniture
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = sx * (16 + r() * 70), z = sz * (28 + r() * 6);
      if (r() < 0.5) crate(x, z, 1 + r() * 0.5); else dumpster(x, z, r() * 3);
    }
    for (let i = 0; i < 3; i++) car(sx * (24 + r() * 60), sz * (56 + r() * 10), r() * 3, cars[(i + sx + sz + 4) % 4]);
    for (let i = 0; i < 3; i++) barrier(sx * (20 + r() * 60), sz * (62 + r() * 8), r() * 3);
  }
  // street lamps on both sidewalks
  const lampPos = [];
  for (let x = -90; x <= 90; x += 24) for (const z of [-8.2, 8.2]) if (Math.abs(x) > 10) lampPos.push([x, z]);
  for (let z = -66; z <= 66; z += 22) for (const x of [-8.2, 8.2]) if (Math.abs(z) > 10) lampPos.push([x, z]);
  const lampHeads = [];
  for (const [x, z] of lampPos) {
    solid(0.25, 6, 0.25, MAT.steel, x, 3, z);
    const inward = x === -8.2 ? 1 : x === 8.2 ? -1 : 0, ia = z === -8.2 ? 1 : z === 8.2 ? -1 : 0;
    vbox(0.2 + Math.abs(inward) * 1.6, 0.15, 0.2 + Math.abs(ia) * 1.6, MAT.steel, x + inward * 0.8, 6, z + ia * 0.8);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), MAT.lamp); head.position.set(OX + x + inward * 1.6, 5.9, z + ia * 1.6); group.add(head); lampHeads.push(head);
  }
  // night lights at the junction and along the avenue
  for (const [x, z] of [[0, 0], [-40, 0], [40, 0], [0, -40], [0, 40]]) { const l = new THREE.PointLight(0xffe2a8, 0, 34, 1.6); l.position.set(OX + x, 5, z); l.visible = false; scene.add(l); pl.push(l); }

  // ---------- merge procedural bits ----------
  const finish = () => {
    for (const [mat, geos] of buckets) {
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = !lowEnd; mesh.receiveShadow = true;
      group.add(mesh); losMeshes.push(mesh);
    }
    buckets.clear();
  };
  finish();

  // ---------- kit: road tiles merged by material, buildings cloned ----------
  void sidewalkFill;
  load('city/street_kit').then((gltf) => {
    const pieces = {};
    for (const sc of gltf.scenes) for (const c of sc.children) pieces[c.name] = c;
    const byMat = new Map();
    const mm = new THREE.Matrix4(), tile = new THREE.Matrix4();
    for (const [name, x, z, ry] of tiles) {
      const piece = pieces[name]; if (!piece) continue;
      piece.updateMatrixWorld(true);
      tile.compose(new THREE.Vector3(OX + x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
      piece.traverse((o) => {
        if (!o.isMesh) return;
        const g = o.geometry.clone();
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        mm.copy(tile).multiply(o.matrixWorld); g.applyMatrix4(mm);
        const mat = o.material;
        if (!byMat.has(mat)) byMat.set(mat, []);
        byMat.get(mat).push(g);
      });
    }
    for (const [mat, geos] of byMat) {
      const m = mat.clone();
      hiSwap(m);
      m.roughness = 0.9; m.metalness = 0;
      // lift the kit's dark tarmac so roads read in daylight — no emissive wash, keep the shading
      if (/asphalt/i.test(m.name)) { m.color.setScalar(2.0); }
      else if (/decal/i.test(m.name)) { m.color.setScalar(1.25); }
      else { m.color.setScalar(1.2); }
      const isDecal = m.transparent || m.alphaTest > 0 || (m.map && m.map.image && m.map.image.width === 1024 && /decal/i.test(m.name || ''));
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, m);
      mesh.receiveShadow = true; mesh.castShadow = false;
      if (isDecal) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; mesh.renderOrder = 1; }
      group.add(mesh); losMeshes.push(mesh);
    }
  }).catch(() => {});
  const keys = [...new Set(spots.map((s) => s.k))];
  Promise.all(keys.map((k) => load(BLD[k].file).then((g) => [k, g]))).then((res) => {
    const src = Object.fromEntries(res);
    const list = lowEnd ? spots.filter((_, i) => i % 3 !== 1) : spots;
    for (const s of list) {
      const f = fp(s.k), o = src[s.k].scene.clone(true);
      o.rotation.y = s.yaw;
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      // rotate the model-space centre into place so the footprint centre lands on (X, Z)
      o.position.set(OX + s.X - (f.cx * c + f.cz * sn), 0, s.Z - (-f.cx * sn + f.cz * c));
      o.traverse((m) => { if (m.isMesh) { m.castShadow = !lowEnd; m.receiveShadow = true; if (m.material) for (const mm of Array.isArray(m.material) ? m.material : [m.material]) hiSwap(mm); } });
      group.add(o);
    }
  }).catch(() => {});

  // ---------- spawns ----------
  const W = (x, z, y = 0) => [x + OX, y, z];
  const spawns = {
    player: [OX - 88, 0.02, 3, -Math.PI / 2],
    enemies: [
      { p: W(34, -3), patrol: [W(34, -3), W(60, 3)] },
      { p: W(58, 4), patrol: [W(58, 4), W(40, -4)] },
      { p: W(84, 0), patrol: [W(84, 0), W(70, -5)] },
      { p: W(8, -30), patrol: [W(8, -30), W(-6, -50)] },
      { p: W(30, 31), patrol: [W(30, 31), W(70, 32)] },
      { p: W(-34, -31), patrol: [W(-34, -31), W(-70, -31)] },
    ],
    allies: [W(-90, -3), W(-90, 7)],
    ffa: [W(-88, 0), W(88, 0), W(0, -62), W(0, 62), W(-50, 32), W(50, -32), W(-50, -32), W(50, 32), W(0, 0)],
    ffaDoors: [null, null, null, null, null, null, null, null, null],
    train: [W(-70, 3), W(-40, -3), W(-12, 3), W(12, -3), W(40, 3), W(70, -3)],
    zones: [{ id: 'A', x: OX - 56, y: 0, z: 0 }, { id: 'B', x: OX, y: 0, z: 0 }, { id: 'C', x: OX + 56, y: 0, z: 0 }],
    zombie: [W(-92, 2), W(-92, -4), W(92, 2), W(92, -4), W(0, -66), W(0, 66), W(-60, 31), W(60, 31), W(-60, -31), W(60, -31),
      W(-26, 4), W(26, -4), W(4, -26), W(-4, 26), W(-80, 6)].map((p) => ({ p, door: null })),
  };

  // nudge any spawn that landed inside a car, crate or barrier (they are scattered with a seeded rng)
  const inside = (q) => colliders.some((c) => c.max.y > 0.3 && c.min.y < 1.8 && q[0] > c.min.x - 0.6 && q[0] < c.max.x + 0.6 && q[2] > c.min.z - 0.6 && q[2] < c.max.z + 0.6);
  const unstick = (q) => { for (let k = 1; k < 12 && inside(q); k++) { q[2] += (k % 2 ? 1 : -1) * 2.5 * Math.ceil(k / 2); } };
  unstick(spawns.player);
  for (const e of spawns.enemies) { unstick(e.p); e.patrol.forEach(unstick); }
  [spawns.allies, spawns.ffa, spawns.train, spawns.zombie.map((z) => z.p)].forEach((a) => a.forEach(unstick));

  // ---------- navigation grid ----------
  const CELL = 1.5, GX0 = -118, GZ0 = -92, NX = Math.ceil(236 / CELL), NZ = Math.ceil(184 / CELL);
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
    while (heap.length && steps++ < 14000) {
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
    on: false, outdoor: false, key: 'downtown', group, doors: [], nodes: [], spawns, path, clearLine, doorOf: () => null,
    colliders, losMeshes, pl, OX, H: 30, isDowntown: true,
    set(on) { api.on = on; group.visible = on; pl.forEach((l) => { l.visible = on && night; l.intensity = on && night ? 26 : 0; }); },
    setNight(n) {
      night = !!n;
      MAT.lamp.emissiveIntensity = n ? 2.2 : 0.1;
      pl.forEach((l) => { l.visible = api.on && night; l.intensity = api.on && night ? 26 : 0; });
    },
    onEnter(w) { w.hemi.intensity = 0.9; },
    onLeave(w) { w.sun.position.copy(w.sunDir).multiplyScalar(140); w.sun.target.position.set(0, 0, 0); },
    forceOpen() {}, pound() {}, kick() {}, onEvent: null, nearestDoor() { return null; },
    update(dt, actors) {
      t += dt;
      if (night) for (let i = 0; i < pl.length; i++) pl[i].intensity = 26 * (0.92 + 0.08 * Math.sin(t * 6 + i * 2.1));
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
  void lampHeads;
  return api;
}
