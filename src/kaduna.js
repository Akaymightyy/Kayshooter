// KADUNA: a city-street map built from the CC0 Quaternius "Downtown City MegaKit" (see CREDITS.md).
// Real modular road, sidewalk and crosswalk tiles (merged into a few meshes so phones can cope) lined by the kit's
// three textured buildings, with barricades, wrecks and crates for cover. Built far from the other maps (OX).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, boxGeo } from './ph.js';
import { load } from './models.js';
import { loadWrecks, placeWreck, makeSmoke } from './wrecks.js';
import { ivyMaterials, grassTexture, crackTexture, rubblePile } from './overgrown.js';

export const OX = 20000;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

// footprints of the kit buildings in model space: [minX, maxX, minZ, maxZ, height] (the front faces +Z)
const BLD = {
  S: { file: 'buildings/Building_Small_1', b: [-7.2, 5.2, -12.2, 2.3, 17] },
  M: { file: 'buildings/Building_Medium_2_001', b: [-7.5, 7.5, -12.5, 0.6, 25] },
  L: { file: 'buildings/Building_Large_2', b: [-9.3, 11.3, -16.3, 0.3, 28] },
};
const fp = (k) => { const [a, b, c, d, h] = BLD[k].b; return { w: b - a, d: d - c, h, cx: (a + b) / 2, cz: (c + d) / 2 }; };

export function buildKaduna(world, { lowEnd = false } = {}) {
  const scene = world.scene;
  const group = new THREE.Group(); group.name = 'kaduna'; group.visible = false;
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

  // ---------- ground: dark ground under everything, a flat dirt skirt far out ----------
  const gm = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 170), gm);
  ground.rotation.x = -Math.PI / 2; ground.position.set(OX, -0.2, 0); ground.receiveShadow = true; group.add(ground);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: 0x8a5a38, roughness: 1 }));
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
  const carSpots = [];
  const car = (x, z, ry, mat) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    // collider only; the burnt 3D car (from the KSR game) is added when it has loaded, boxes are the fallback
    const w = 4.4, d = 1.9;
    col(x, 0.65, z, Math.abs(w * c) + Math.abs(d * s), 0.7, Math.abs(w * s) + Math.abs(d * c));
    carSpots.push({ x, z, ry, mat });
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
  // neem trees on the sidewalks (trunk + a few leaf blobs), merged with the other props
  const leaf = std({ color: 0x3d7a34 }), bark = std({ color: 0x5b4330 });
  const neem = (x, z) => {
    solid(0.5, 3.4, 0.5, bark, x, 1.7, z);
    for (const [dx, dy, dz, s] of [[0, 4.4, 0, 3.2], [1.2, 3.9, 0.5, 2.3], [-1.1, 4.0, -0.6, 2.4], [0.2, 5.4, -0.3, 2.2]]) vbox(s, s * 0.75, s, leaf, x + dx, dy, z + dz, r() * 3);
  };
  const treeSpots = [];
  for (let x = -84; x <= 84; x += 24) for (const z of [-7.6, 7.6]) if (Math.abs(x) > 12 && !lampPos.some(([a, b]) => Math.hypot(a - x, b - z) < 5)) treeSpots.push([x, z]);
  for (let z = -60; z <= 60; z += 22) for (const x of [-7.6, 7.6]) if (Math.abs(z) > 12 && !lampPos.some(([a, b]) => Math.hypot(a - x, b - z) < 5)) treeSpots.push([x, z]);
  void neem; // (the old box trees are replaced by real tree models below)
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
      m.roughness = 0.9; m.metalness = 0;
      // the kit's tarmac texture is very dark: lift it so roads read in daylight
      if (/asphalt/i.test(m.name)) { m.color.setScalar(3); m.emissive.setScalar(0.5); m.emissiveMap = m.map; } else if (/decal/i.test(m.name)) { m.color.setScalar(1.5); m.emissive.setScalar(0.4); m.emissiveMap = m.map; } else { m.color.setScalar(1.35); m.emissive.setScalar(0.12); m.emissiveMap = m.map; }
      const isDecal = m.transparent || m.alphaTest > 0 || (m.map && m.map.image && m.map.image.width === 1024 && /decal/i.test(m.name || ''));
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, m);
      mesh.receiveShadow = true; mesh.castShadow = false;
      if (isDecal) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; mesh.renderOrder = 1; }
      group.add(mesh); losMeshes.push(mesh);
    }
  }).catch(() => {});
  const ivyMats = ivyMaterials(3);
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
      o.traverse((m) => { if (m.isMesh) { m.castShadow = !lowEnd; m.receiveShadow = true; } });
      // ivy curtains hanging down the street-facing wall (children of the building so they follow its transform)
      const [bx0, bx1, , bz1, bh] = BLD[s.k].b, np = lowEnd ? 1 : 2;
      for (let i = 0; i < np; i++) {
        const w = 5 + r() * 4, hh = 6 + r() * 8, top = Math.min(bh - 1, 7 + r() * (bh - 7));
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), ivyMats[Math.floor(r() * ivyMats.length)]);
        m.position.set(bx0 + 2 + w / 2 + r() * Math.max(0.1, bx1 - bx0 - w - 4), top - hh / 2, bz1 + 0.22);
        if (r() < 0.5) m.scale.x = -1;
        o.add(m);
      }
      group.add(o);
    }
  }).catch(() => {});

  const smokes = [];
  const pCars = loadWrecks().then((list) => {
    carSpots.forEach((c, i) => {
      const flip = i % 7 === 3;
      const w = placeWreck(list, i, OX + c.x, c.z, c.ry, { flip, lean: (i % 2 ? 1 : -1) * 0.04 });
      group.add(w);
      if (i % 3 === 0 && !lowEnd) { const sm = makeSmoke(OX + c.x, c.z, 1); group.add(sm); smokes.push(sm); }
    });
  }).catch(() => {
    // fallback: simple box cars
    const add = (w, h, d, mat, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(OX + x, y, z); m.rotation.y = ry; group.add(m); };
    for (const { x, z, ry, mat } of carSpots) { add(4.4, 0.7, 1.9, mat, x, 0.65, z, ry); add(2.2, 0.6, 1.7, MAT.glass, x, 1.25, z, ry); }
  });

  // ---------- overgrowth: street trees (real models), grass, cracked road decals, rubble ----------
  const freeAt = (x, z, m) => !colliders.some((c) => c.max.y > 0.3 && c.min.y < 1.8 && x > c.min.x - OX - m && x < c.max.x - OX + m && z > c.min.z - m && z < c.max.z + m);
  const pOver = (async () => {
    const rr = rng(4242);
    // trees
    const tm = await Promise.allSettled([load('props/ph_tree_maple'), load('props/ph_tree_gum')]);
    const srcT = tm.map((t) => t.status === 'fulfilled' ? t.value.scene : null).filter(Boolean);
    if (srcT.length) treeSpots.forEach(([x, z], i) => {
      if (i % 2 || (lowEnd && i % 4)) return; // every other spot: enough shade without the polygon bill
      const o = srcT[i % srcT.length].clone(true), sc = 1.5 + rr() * 0.8;
      o.scale.setScalar(sc); o.rotation.y = rr() * 6.28; o.position.set(OX + x, 0, z);
      o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
      group.add(o);
      col(x, 1.5, z, 0.7, 3, 0.7);
    });
    // grass tufts along sidewalks, road edges and building bases
    const gtex = grassTexture();
    const gmat = new THREE.MeshStandardMaterial({ map: gtex, alphaTest: 0.45, roughness: 1, side: THREE.DoubleSide });
    const q1 = new THREE.PlaneGeometry(1.1, 0.9); q1.translate(0, 0.45, 0);
    const q2 = q1.clone(); q2.rotateY(Math.PI / 2);
    const gg = mergeGeometries([q1, q2]);
    const N = lowEnd ? 450 : 1100, gi = new THREE.InstancedMesh(gg, gmat, N);
    const mt = new THREE.Matrix4(), qq = new THREE.Quaternion(), pp = new THREE.Vector3(), ss = new THREE.Vector3();
    let n = 0;
    for (let tries = 0; tries < N * 8 && n < N; tries++) {
      const alongX = rr() < 0.6;
      let x, z;
      if (alongX) { x = (rr() - 0.5) * 210; z = (rr() < 0.5 ? -1 : 1) * (4.6 + rr() * 5.4); } else { z = (rr() - 0.5) * 160; x = (rr() < 0.5 ? -1 : 1) * (4.6 + rr() * 5.4); }
      if (Math.abs(z) < 9.5 && Math.abs(x) < 9.5 && rr() < 0.8) continue; // keep the junction mostly clear
      if (!freeAt(x, z, 0.3)) continue;
      const k = 0.42 + rr() * 0.5;
      qq.setFromAxisAngle(pp.set(0, 1, 0), rr() * 6.28); ss.set(k, k * (0.7 + rr() * 0.6), k);
      const onRoad = alongX ? Math.abs(z) < 6.1 : Math.abs(x) < 6.1;
      mt.compose(pp.set(OX + x, onRoad ? -0.14 : 0, z), qq, ss); gi.setMatrixAt(n++, mt);
    }
    gi.count = n; gi.instanceMatrix.needsUpdate = true; gi.castShadow = false; gi.receiveShadow = true; group.add(gi);
    // cracked / dirty decals
    const decals = [crackTexture(11), crackTexture(23), crackTexture(37)];
    const dg = new THREE.PlaneGeometry(8, 8); dg.rotateX(-Math.PI / 2);
    for (let i = 0; i < (lowEnd ? 18 : 44); i++) {
      const alongX = rr() < 0.65, road = rr() < 0.75;
      let x, z;
      if (alongX) { x = (rr() - 0.5) * 200; z = road ? (rr() - 0.5) * 11 : (rr() < 0.5 ? -1 : 1) * (6.6 + rr() * 2); } else { z = (rr() - 0.5) * 150; x = road ? (rr() - 0.5) * 11 : (rr() < 0.5 ? -1 : 1) * (6.6 + rr() * 2); }
      const m = new THREE.MeshStandardMaterial({ map: decals[i % 3], transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 });
      const d = new THREE.Mesh(dg, m); d.position.set(OX + x, road ? -0.12 : 0.03, z); d.rotation.y = rr() * 6.28; d.scale.setScalar(0.8 + rr() * 0.9); d.receiveShadow = true; d.renderOrder = 2; group.add(d);
    }
    // rubble piles
    const cm = std({ color: 0x77746d }), bm = std({ color: 0x6a4538 });
    const gc = [], gb = [];
    for (let i = 0, placed = 0; i < 400 && placed < (lowEnd ? 8 : 16); i++) {
      const alongX = rr() < 0.6; let x, z;
      if (alongX) { x = (rr() - 0.5) * 190; z = (rr() - 0.5) * 17; } else { z = (rr() - 0.5) * 140; x = (rr() - 0.5) * 17; }
      if (Math.hypot(x, z) < 14 || !freeAt(x, z, 2.4)) continue;
      placed++;
      const pile = rubblePile(500 + i, null, 0.8 + rr() * 0.9);
      const m4 = new THREE.Matrix4().makeTranslation(OX + x, -0.05, z);
      for (const g of pile.geos) { g.applyMatrix4(m4); (rr() < 0.22 ? gb : gc).push(g); }
    }
    for (const [list, mat] of [[gc, cm], [gb, bm]]) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !lowEnd; m.receiveShadow = true; group.add(m); }
  })().catch((e) => console.warn('overgrowth failed', e));

  // resolves once every model (and hi-res texture) is in, so the map is shown complete instead of popping in
  const ready = Promise.allSettled([pKit, pBld, pCars, pOver, ...(typeof hiWait !== 'undefined' ? hiWait : [])]).then(() => { api.pending = false; });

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
    on: false, outdoor: false, key: 'kaduna', group, doors: [], nodes: [], spawns, path, clearLine, doorOf: () => null,
    colliders, losMeshes, pl, OX, H: 30, isKaduna: true,
    set(on) { api.on = on; group.visible = on; pl.forEach((l) => { l.visible = on && night; l.intensity = on && night ? 26 : 0; }); },
    dayLook() {
      // moody overcast haze (grey-blue fog, softer cool sun) instead of hot clear daylight
      const w = world; if (!w._day) w.setZombieNight(false);
      w.hemi.intensity = 1.45; w.sun.intensity = Math.max(w.sun.intensity, 2.1); w.sun.color.set(0xe9eef2);
      w.scene.fog.color.set(0x9fa8b0); w.scene.fog.density = 0.0085; w.scene.environmentIntensity = 0.95;
      const u = w.skyDome.material.uniforms; u.top.value.set(0x7f8d9b); u.horizon.value.set(0xb6bec5);
    },
    setNight(n) {
      night = !!n;
      if (!n && api.on) api.dayLook();
      MAT.lamp.emissiveIntensity = n ? 2.2 : 0.1;
      pl.forEach((l) => { l.visible = api.on && night; l.intensity = api.on && night ? 26 : 0; });
    },
    onEnter(w) {
      // brighter, hazy, warm daylight (the old look was too dark and flat)
      api._saved = { hemi: w.hemi.intensity, sun: w.sun.intensity, sunC: w.sun.color.getHex(), fogC: w.scene.fog.color.getHex(), fogD: w.scene.fog.density, env: w.scene.environmentIntensity };
      api.dayLook();
    },
    onLeave(w) {
      const sv = api._saved; if (sv) { w.hemi.intensity = sv.hemi; w.sun.intensity = sv.sun; w.sun.color.setHex(sv.sunC); w.scene.fog.color.setHex(sv.fogC); w.scene.fog.density = sv.fogD; w.scene.environmentIntensity = sv.env; api._saved = null; }
      w.sun.position.copy(w.sunDir).multiplyScalar(140); w.sun.target.position.set(0, 0, 0);
    },
    forceOpen() {}, pound() {}, kick() {}, onEvent: null, nearestDoor() { return null; },
    update(dt, actors) {
      t += dt;
      for (const sm of smokes) sm.userData.update(dt);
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
