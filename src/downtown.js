// DOWNTOWN: a city-street map built from the CC0 Quaternius "Downtown City MegaKit" (see CREDITS.md).
// Real modular road, sidewalk and crosswalk tiles (merged into a few meshes so phones can cope) lined by the kit's
// three textured buildings, with barricades, wrecks and crates for cover. Built far from the other maps (OX).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, boxGeo } from './ph.js';
import { load } from './models.js';

export const OX = 17000;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

// ---------- the kit's ORIGINAL PBR atlases (base colour + normal + ORM) ----------
// The kit GLBs ship with 1024px webp textures squeezed to 8-19KB, which is what made
// this map look blurry; the full hi-res set (all three maps) is swapped in at runtime.
const TEX_BASE = import.meta.env.BASE_URL + 'textures/city/';
// kit material name -> [baseColour, normal, ORM]
const MAT_TEX = {
  MI_Asphalt: ['T_Concrete_Asphalt_BaseColor', 'T_Concrete_Normal', 'T_Concrete_ORM'],
  MI_Concrete: ['T_Concrete_BaseColor', 'T_Concrete_Normal', 'T_Concrete_ORM'],
  MI_RedBrick_Pale: ['T_RedBrick_BaseColor', 'T_RedBrick_Normal', 'T_RedBrick_ORM'],
  MI_InteriorWall: ['T_RedBrick_BaseColor', 'T_RedBrick_Normal', 'T_RedBrick_ORM'],
  MI_Trim: ['T_Trim_BaseColor', 'T_Trim_Normal', 'T_Trim_ORM'],
  MI_Trim_Dark: ['T_Trim_BaseColor', 'T_Trim_Normal', 'T_Trim_ORM'],
  MI_Trim_Green: ['T_Trim_BaseColor', 'T_Trim_Normal', 'T_Trim_ORM'],
  MI_Trim_MetalConcrete: ['T_MetalConcrete_BaseColor', 'T_MetalConcrete_Normal', 'T_MetalConcrete_ORM'],
  MI_InteriorFloor: ['T_MarbleFloor_BaseColor', 'T_MarbleFloor_Normal', 'T_MarbleFloor_ORM'],
  MI_StreetDecals: ['T_Street_Decals'],
};
const texLoader = new THREE.TextureLoader();
const hiTex = {};
const hiWait = [];                         // one promise per hi-res texture so the map can wait for them
const hiGet = (name, srgb = false) => {
  if (!hiTex[name]) {
    let done; hiWait.push(new Promise((res) => { done = res; }));
    const t = texLoader.load(TEX_BASE + name + '.webp', () => done(), undefined, () => done());
    t.flipY = false;                     // GLTF UV convention (embedded maps are flipY=false too)
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 16;
    hiTex[name] = t;
  }
  return hiTex[name];
};
for (const set of Object.values(MAT_TEX)) for (let i = 0; i < set.length; i++) hiGet(set[i], i === 0);
// one Texture instance per (set + baked UV transform) so identical kit materials share VRAM
const hiClone = (name, old, srgb) => {
  const key = old ? `${name}|${old.repeat.x.toFixed(3)},${old.repeat.y.toFixed(3)},${old.offset.x.toFixed(3)},${old.offset.y.toFixed(3)},${old.channel ?? 0}` : name;
  let t = hiTex[key];
  if (!t) {
    t = hiGet(name, srgb).clone();
    t.needsUpdate = true;
    if (old) { // keep the kit's baked UV transform
      t.repeat.copy(old.repeat); t.offset.copy(old.offset); t.rotation = old.rotation || 0;
      t.wrapS = old.wrapS; t.wrapT = old.wrapT; t.flipY = old.flipY;
      if (old.channel !== undefined) t.channel = old.channel;
    }
    hiTex[key] = t;
  }
  return t;
};
const hiSwap = (m, lowEnd = false) => {
  if (m.userData.hiSwapped) return;
  m.userData.hiSwapped = true;
  const set = MAT_TEX[m.name];
  if (set) {
    const old = m.map;
    m.map = hiClone(set[0], old, true);
    if (set[1] && old && !lowEnd) {       // phones skip the heavy normal/ORM detail
      const follow = (t) => { t.repeat.copy(old.repeat); t.offset.copy(old.offset); t.rotation = old.rotation || 0; t.wrapS = old.wrapS; t.wrapT = old.wrapT; t.flipY = old.flipY; t.channel = 0; return t; };
      m.normalMap = follow(hiClone(set[1], old, false)); m.normalScale.set(1, 1);
      const orm = follow(hiClone(set[2], old, false));
      m.roughnessMap = orm; m.metalnessMap = orm; m.aoMap = orm; m.aoMapIntensity = 0.7;
      m.roughness = 1; m.metalness = 1;   // the ORM channels carry the real values
    }
  } else if (/glass/i.test(m.name || '')) { // believable windows instead of opaque dark cards
    m.map = null; m.transparent = true; m.opacity = 0.55; m.roughness = 0.08; m.metalness = 0.7; m.color.set(0x1a2530);
  }
  for (const tk of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[tk]) m[tk].anisotropy = 16;
};

// ---------- procedural prop textures (crates, barriers, sandbags, metalwork) ----------
const ptex = (draw, size = 256) => {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const speckle = (g, s, n, a) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${(Math.random() * a).toFixed(3)})`;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
};
const PTEX = {
  wood: ptex((g, s) => {
    g.fillStyle = '#8a6538'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) {                       // planks
      g.fillStyle = `rgba(${60 + Math.random() * 30 | 0},${40 + Math.random() * 20 | 0},18,0.35)`; g.fillRect(0, y, s, 30);
      g.fillStyle = 'rgba(30,18,8,0.9)'; g.fillRect(0, y + 30, s, 2);
      g.strokeStyle = 'rgba(70,45,20,0.5)'; g.lineWidth = 1;
      for (let k = 0; k < 5; k++) { g.beginPath(); const yy = y + 4 + Math.random() * 24; g.moveTo(0, yy); g.bezierCurveTo(s * 0.3, yy + 2, s * 0.7, yy - 2, s, yy + 1); g.stroke(); }
      g.fillStyle = 'rgba(40,25,12,0.8)'; g.fillRect(Math.random() * s, y + 4, 3, 24);
    }
    speckle(g, s, 700, 0.10);
  }),
  concrete: ptex((g, s) => {
    g.fillStyle = '#a8a8a0'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 12 + Math.random() * 40;
      const rg = g.createRadialGradient(x, y, 1, x, y, r);
      rg.addColorStop(0, `rgba(${Math.random() < 0.5 ? '235,235,230' : '90,90,86'},0.14)`); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(g, s, 1600, 0.12);
    g.strokeStyle = 'rgba(70,70,66,0.55)'; g.lineWidth = 1.5;   // hairline cracks
    for (let i = 0; i < 4; i++) { g.beginPath(); let x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 60; y += Math.random() * 40; g.lineTo(x, y); } g.stroke(); }
  }),
  sand: ptex((g, s) => {
    g.fillStyle = '#b5a070'; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(120,104,70,0.8)'; g.lineWidth = 2;    // burlap weave
    for (let i = 0; i < s; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
    speckle(g, s, 1200, 0.14);
  }),
  metal: ptex((g, s) => {
    g.fillStyle = '#3d4a44'; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.10)';                     // brushed streaks
    for (let i = 0; i < 40; i++) g.fillRect(0, Math.random() * s, s, 1);
    g.fillStyle = 'rgba(0,0,0,0.25)';                           // ribs
    for (let x = 20; x < s; x += 52) g.fillRect(x, 0, 6, s);
    for (let i = 0; i < 10; i++) {                              // rust streaks
      const x = Math.random() * s, y = s * 0.55 + Math.random() * s * 0.45;
      g.fillStyle = `rgba(${120 + Math.random() * 40 | 0},${55 + Math.random() * 25 | 0},25,${(0.25 + Math.random() * 0.3).toFixed(2)})`;
      g.fillRect(x, y, 4 + Math.random() * 14, 10 + Math.random() * 40);
    }
    speckle(g, s, 500, 0.10);
  }),
  rubber: ptex((g, s) => { g.fillStyle = '#161616'; g.fillRect(0, 0, s, s); speckle(g, s, 900, 0.10); }),
  paint: ptex((g, s) => {   // white so the material colour tints it; the speckle reads as metallic flake
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); speckle(g, s, 2200, 0.05);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 20; i++) g.fillRect(0, Math.random() * s, s, 2 + Math.random() * 3);
  }),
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
  const withBump = (m, tex, scale = 0.03) => {   // same canvas as a bump map: cheap relief detail
    const b = tex.clone(); b.needsUpdate = true; b.colorSpace = THREE.NoColorSpace;
    m.bumpMap = b; m.bumpScale = scale; return m;
  };
  const MAT = {
    conc: withBump(std({ color: 0xa5a59e, map: PTEX.concrete, roughness: 0.92 }), PTEX.concrete, 0.035),
    concDark: withBump(std({ color: 0x77776f, map: PTEX.concrete, roughness: 0.95 }), PTEX.concrete, 0.04),
    steel: withBump(std({ color: 0x8b9298, map: PTEX.metal, roughness: 0.4, metalness: 0.75 }), PTEX.metal, 0.02),
    rust: std({ color: 0x8a5535, map: PTEX.metal, roughness: 0.85, metalness: 0.3 }),
    wood: withBump(std({ color: 0xb08a58, map: PTEX.wood, roughness: 0.85 }), PTEX.wood, 0.05),
    sand: withBump(std({ color: 0xcbb98a, map: PTEX.sand, roughness: 0.95 }), PTEX.sand, 0.06),
    dumpster: withBump(std({ color: 0x2f5a3a, map: PTEX.metal, roughness: 0.6, metalness: 0.35 }), PTEX.metal, 0.03),
    glass: std({ color: 0x1b2a33, roughness: 0.1, metalness: 0.6 }),
    tyre: std({ color: 0x1c1c1e, map: PTEX.rubber, roughness: 0.95 }),
    yellow: std({ color: 0xd8b52a, roughness: 0.7 }),
    carA: std({ color: 0x8c2f2a, map: PTEX.paint, roughness: 0.32, metalness: 0.55 }),
    carB: std({ color: 0x2c4f7a, map: PTEX.paint, roughness: 0.32, metalness: 0.55 }),
    carC: std({ color: 0xc9c9c2, map: PTEX.paint, roughness: 0.32, metalness: 0.55 }),
    carD: std({ color: 0x2b2b2e, map: PTEX.paint, roughness: 0.32, metalness: 0.55 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xfff1c8, emissiveIntensity: 0.1, roughness: 0.4 }),
    skyline: std({ color: 0x707a88, roughness: 1 }),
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

  // ---------- ground: full-PBR concrete plaza under everything, kit-PBR dirt skirt far out ----------
  const pbrSet = (bc, nrm, orm, rx, rz, tint = 0xffffff, srgbBC = true) => {
    const map = hiClone(bc, null, srgbBC); map.repeat.set(rx, rz);
    const n = hiClone(nrm, null, false); n.repeat.set(rx, rz);
    const o = hiClone(orm, null, false); o.repeat.set(rx, rz);
    return new THREE.MeshStandardMaterial({ map, normalMap: n, roughnessMap: o, metalnessMap: o, aoMap: o, aoMapIntensity: 0.6, roughness: 1, metalness: 1, color: tint });
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 170), pbrSet('T_Concrete_BaseColor', 'T_Concrete_Normal', 'T_Concrete_ORM', 44, 34));
  ground.rotation.x = -Math.PI / 2; ground.position.set(OX, -0.2, 0); ground.receiveShadow = true; group.add(ground);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), pbrSet('T_Dirt_BaseColor', 'T_Dirt_Normal', 'T_Dirt_ORM', 220, 220, 0x9a968c));
  far.rotation.x = -Math.PI / 2; far.position.set(OX, -0.3, 0); group.add(far);
  col(0, -0.5, 0, 600, 1, 600);
  losMeshes.push(ground);

  // ---------- distant skyline: matte towers beyond the map walls, fogged into the sky ----------
  for (let i = 0; i < 34; i++) {
    const ang = (i / 34) * Math.PI * 2 + (r() - 0.5) * 0.14, rad = 155 + r() * 125;
    const w2 = 10 + r() * 20, h2 = 24 + r() * 66;
    vbox(w2, h2, w2, MAT.skyline, Math.cos(ang) * rad, h2 / 2, Math.sin(ang) * rad * 0.72);
  }

  // ---------- road layout (tiles are merged once the kit loads) ----------
  // avenue along X (z = 0), cross street along Z (x = 0); both 4-lane, 18 m wide with sidewalks; centre junction is 18 x 18
  const tiles = [['Street_4WayIntersection', 0, 0, 0]];
  for (let k = 0; k < 14; k++) for (const sx of [-1, 1]) tiles.push(['Street_4Lane', sx * (12 + 6 * k), 0, 0]);
  for (let k = 0; k < 10; k++) for (const sz of [-1, 1]) tiles.push(['Street_4Lane', 0, sz * (12 + 6 * k), Math.PI / 2]);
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
  const pKit = load('city/street_kit').then((gltf) => {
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
      hiSwap(m, lowEnd);                 // full PBR: hi-res base colour + normal + ORM — no colour washout
      // the kit's tarmac atlas is very dark: a modest lift so roads read in daylight (shading stays)
      if (/asphalt/i.test(m.name || '')) m.color.setScalar(1.5);
      const isDecal = /decal/i.test(m.name || '') || m.transparent || m.alphaTest > 0;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, m);
      mesh.receiveShadow = true; mesh.castShadow = false;
      if (isDecal) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; mesh.renderOrder = 1; }
      group.add(mesh); losMeshes.push(mesh);
    }
  }).catch(() => {});
  const keys = [...new Set(spots.map((s) => s.k))];
  const pBld = Promise.all(keys.map((k) => load(BLD[k].file).then((g) => [k, g]))).then((res) => {
    const src = Object.fromEntries(res);
    const list = lowEnd ? spots.filter((_, i) => i % 3 !== 1) : spots;
    for (const s of list) {
      const f = fp(s.k), o = src[s.k].scene.clone(true);
      o.rotation.y = s.yaw;
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      // rotate the model-space centre into place so the footprint centre lands on (X, Z)
      o.position.set(OX + s.X - (f.cx * c + f.cz * sn), 0, s.Z - (-f.cx * sn + f.cz * c));
      o.traverse((m) => { if (m.isMesh) { m.castShadow = !lowEnd; m.receiveShadow = true; if (m.material) for (const mm of Array.isArray(m.material) ? m.material : [m.material]) hiSwap(mm, lowEnd); } });
      group.add(o);
    }
  }).catch(() => {});

  // resolves once every model (and hi-res texture) is in, so the map is shown complete instead of popping in
  const ready = Promise.allSettled([pKit, pBld, ...(typeof hiWait !== 'undefined' ? hiWait : [])]).then(() => { api.pending = false; });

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
    pending: true, ready: null,
    on: false, outdoor: false, key: 'downtown', group, doors: [], nodes: [], spawns, path, clearLine, doorOf: () => null,
    colliders, losMeshes, pl, OX, H: 30, isDowntown: true,
    set(on) { api.on = on; group.visible = on; pl.forEach((l) => { l.visible = on && night; l.intensity = on && night ? 26 : 0; }); },
    setNight(n) {
      night = !!n;
      MAT.lamp.emissiveIntensity = n ? 2.2 : 0.1;
      pl.forEach((l) => { l.visible = api.on && night; l.intensity = api.on && night ? 26 : 0; });
    },
    onEnter(w) {
      if (!w._day) w.setZombieNight(false);        // snapshot the default day sky before we tint it
      const u = w.skyDome.material.uniforms;
      u.top.value.set(0x2e5a8c);                   // steel-blue city sky
      u.horizon.value.set(0xaebfcf);               // pale urban haze at street level
      u.cloudCol.value.set(0xf2f0ea);
      w.scene.fog.color.set(0xa8b6c4); w.scene.fog.density = 0.0021; // haze ties the skyline towers in
      w.hemi.intensity = 1.55;
    },
    onLeave(w) {
      w.setZombieNight(false);                     // restore the default day sky/fog/lights
      w.sun.position.copy(w.sunDir).multiplyScalar(140); w.sun.target.position.set(0, 0, 0);
    },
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
  api.ready = ready;
  api.setNight(false);
  void lampHeads;
  return api;
}
