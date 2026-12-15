// Shared "war zone" dressing for every outdoor map: a ring of real 3D buildings (Quaternius CC0 kit) just outside the
// play area, plus burnt-out 3D cars (from the author's Kay Super Racing game) scattered as cover.
import * as THREE from 'three';
import { load } from './models.js';
import { loadWrecks, placeWreck, makeSmoke } from './wrecks.js';
import { sandbagWall, barricade, pole, cables } from './streetprops.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ivyMaterials, grassTexture, crackTexture, rubblePile } from './overgrown.js';

// footprints in model space: [minX, maxX, minZ, maxZ, height]; the building front faces +Z
const BLD = {
  S: { file: 'buildings/Building_Small_1', b: [-7.2, 5.2, -12.2, 2.3, 17] },
  M: { file: 'buildings/Building_Medium_2_001', b: [-7.5, 7.5, -12.5, 0.6, 25] },
  L: { file: 'buildings/Building_Large_2', b: [-9.3, 11.3, -16.3, 0.3, 28] },
};
const fp = (k) => { const [a, b, c, d] = BLD[k].b; return { w: b - a, d: d - c, cx: (a + b) / 2, cz: (c + d) / 2 }; };
const rng = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// per map: play-area bounds (relative to the map origin), where to put the building ring, and how many wrecks
export const DRESS = {
  village: { b: [-65, 65, -53, 53], gap: 5, kinds: 'SM', cars: 6, props: 1, trees: 'GM', cannon: 1 },
  ph: { b: [-72, 72, -46, 46], gap: 6, kinds: 'SML', cars: 7, props: 1, trees: '' },
  abuja: { b: [-77, 77, -61, 61], gap: 0, kinds: '', cars: 8, props: 1, trees: 'GMQ', bust: 2 }, // already ringed by its own towers
  station: { noOver: true, b: [-62, 62, -42, 42], gap: 8, kinds: 'SML', cars: 7, props: 1, trees: 'GM' },
  lagos: { b: [-70, 70, -45, 33], gap: 8, kinds: 'SML', cars: 7, props: 1, trees: 'QG', bust: 2 },
  kaduna: { noOver: true, poleRow: -8.7, poleX: [-96, 96], b: [-110, 110, -82, 82], gap: 0, kinds: '', cars: 0, props: 1.2, trees: 'QG' },
};

export function dress(world, f, key, { lowEnd = false } = {}) {
  const cfg = DRESS[key]; if (!cfg) return;
  const OX = f.OX, r = rng(900 + key.length * 37 + key.charCodeAt(0));
  const [x0, x1, z0, z1] = cfg.b;
  const group = f.group, smokes = [];
  const pad = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.95 });

  // ---------- spots for buildings ----------
  const spots = [];
  if (cfg.kinds) {
    const pick = () => cfg.kinds[Math.floor(r() * cfg.kinds.length)];
    const row = (from, to, fn) => {
      let t = from;
      while (t < to) { const k = pick(), w = fp(k).w; fn(k, t + w / 2, fp(k)); t += w + 1.5 + r() * 3; }
    };
    const ext = 22;
    row(x0 - ext, x1 + ext, (k, X, f_) => spots.push({ k, X, Z: z0 - cfg.gap - f_.d / 2 - 0.5, yaw: 0 }));          // north side faces +Z
    row(x0 - ext, x1 + ext, (k, X, f_) => spots.push({ k, X, Z: z1 + cfg.gap + f_.d / 2 + 0.5, yaw: Math.PI }));   // south side faces -Z
    row(z0, z1, (k, Z, f_) => spots.push({ k, X: x1 + cfg.gap + f_.d / 2 + 0.5, Z, yaw: -Math.PI / 2 }));        // east side faces -X
    row(z0, z1, (k, Z, f_) => spots.push({ k, X: x0 - cfg.gap - f_.d / 2 - 0.5, Z, yaw: Math.PI / 2 }));         // west side faces +X
  }
  const ivyMats = ivyMaterials(3);
  const keys = [...new Set(spots.map((s) => s.k))];
  const pB = Promise.all(keys.map((k) => load(BLD[k].file).then((g) => [k, g]))).then((res) => {
    const src = Object.fromEntries(res);
    spots.forEach((s, i) => {
      if (lowEnd && i % 2) return;
      const f_ = fp(s.k), o = src[s.k].scene.clone(true), c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      o.rotation.y = s.yaw;
      o.position.set(OX + s.X - (f_.cx * c + f_.cz * sn), 0, s.Z - (-f_.cx * sn + f_.cz * c));
      o.traverse((m) => { if (m.isMesh) { m.castShadow = !lowEnd; m.receiveShadow = true; } });
      // ivy curtains on the street-facing wall
      const [bx0, bx1, , bz1, bh] = BLD[s.k].b;
      for (let j = 0; j < (lowEnd ? 1 : 2); j++) {
        const w = 5 + r() * 4, hh = 6 + r() * 8, top = Math.min(bh - 1, 7 + r() * (bh - 7));
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), ivyMats[Math.floor(r() * ivyMats.length)]);
        m.position.set(bx0 + 2 + w / 2 + r() * Math.max(0.1, bx1 - bx0 - w - 4), top - hh / 2, bz1 + 0.22);
        if (r() < 0.5) m.scale.x = -1;
        o.add(m);
      }
      group.add(o);
      // a concrete pad so the building never floats where the map's ground ends
      const big = Math.max(f_.w, f_.d) + 3;
      const p = new THREE.Mesh(new THREE.BoxGeometry(big, 0.3, big), pad);
      p.position.set(OX + s.X, -0.17, s.Z); p.rotation.y = s.yaw; p.receiveShadow = true; group.add(p);
    });
  }).catch(() => {});

  // ---------- burnt cars as cover ----------
  const free = (x, z, m) => !f.colliders.some((c) => c.max.y > 0.3 && c.min.y < 1.8 && x > c.min.x - OX - m && x < c.max.x - OX + m && z > c.min.z - m && z < c.max.z + m);
  const sp = f.spawns, pts = [sp.player, ...(sp.enemies || []).map((e) => e.p), ...(sp.allies || []), ...(sp.ffa || []), ...(sp.train || [])].filter(Boolean);
  const nearSpawn = (x, z) => pts.some((p) => Math.hypot(p[0] - OX - x, p[2] - z) < 7);
  const taken = []; // [x, z, radius] of everything already placed
  const spots2 = [];
  for (let tries = 0; tries < 600 && spots2.length < cfg.cars; tries++) {
    const x = x0 + 10 + r() * (x1 - x0 - 20), z = z0 + 10 + r() * (z1 - z0 - 20), ry = r() * Math.PI * 2;
    const hx = Math.abs(2.4 * Math.cos(ry)) + Math.abs(1.1 * Math.sin(ry)) + 2, hz = Math.abs(2.4 * Math.sin(ry)) + Math.abs(1.1 * Math.cos(ry)) + 2;
    if (!free(x, z, Math.max(hx, hz) + 1.2) || nearSpawn(x, z)) continue;
    if (spots2.some((q) => Math.hypot(q.x - x, q.z - z) < 14)) continue;
    spots2.push({ x, z, ry }); taken.push([x, z, 4]);
  }
  const pC = loadWrecks().then((list) => {
    spots2.forEach((c, i) => {
      const flip = i % 6 === 2;
      group.add(placeWreck(list, i, OX + c.x, c.z, c.ry, { flip, lean: (i % 2 ? 1 : -1) * 0.04 }));
      const w = 4.4, d = 1.9, cs = Math.cos(c.ry), sn = Math.sin(c.ry);
      const col = world.addBoxCollider(c.x + OX, 0.65, c.z, Math.abs(w * cs) + Math.abs(d * sn), 1.0, Math.abs(w * sn) + Math.abs(d * cs));
      col.facility = true; col.gone = !f.on; f.colliders.push(col);
      if (i % 3 === 0 && !lowEnd) { const s = makeSmoke(OX + c.x, c.z, 1); group.add(s); smokes.push(s); }
    });
  }).catch(() => {});

  // ---------- Poly Haven props (CC0): trees, road barriers, brick walls, barrels, ammo boxes, lantern, bust, cannon ----------
  const pP = (!cfg.props ? Promise.resolve() : (async () => {
    const area = (x1 - x0) * (z1 - z0), k = cfg.props * (lowEnd ? 0.5 : 1);
    const want = (w) => Math.max(2, Math.min(14, Math.round(area / 1000 * w * k)));
    const T = { G: ['props/ph_tree_gum', 1.25, 0.5], M: ['props/ph_tree_maple', 1.4, 0.5], Q: ['props/ph_tree_quiver', 2.6, 0.45] };
    const plan = []; // {file, scale, n, rad, col:[w,h,d]|null, kind}
    for (const t of (cfg.trees || '')) plan.push({ file: T[t][0], scale: T[t][1], n: want(0.4), rad: 3, col: [T[t][2], 3, T[t][2]], tree: true });
    plan.push({ file: 'props/ph_barrier', scale: 1, n: want(0.35), rad: 1.8, col: [1.55, 0.85, 0.65], rot: true });
    plan.push({ file: 'props/ph_wall', scale: 1, n: want(0.2), rad: 2.4, col: [4.05, 2.0, 0.35], rot: true });
    plan.push({ file: 'props/ph_barrel', scale: 1, n: want(0.3), rad: 1.2, col: [0.58, 0.88, 0.58], cluster: 3 });
    plan.push({ file: 'props/ph_ammobox', scale: 3.4, n: want(0.25), rad: 1.1, col: [0.8, 0.6, 0.45], rot: true, stack: true });
    plan.push({ file: 'props/ph_lantern', scale: 2.2, n: want(0.15), rad: 0.6, col: null, onFloor: true });
    if (cfg.bust) plan.push({ file: 'props/ph_bust', scale: 2.4, n: cfg.bust, rad: 1.6, col: [0.8, 1.7, 0.8], plinth: true });
    plan.push({ file: null, n: want(0.22), rad: 2.4, col: [3.4, 0.6, 0.45], rot: true, kind: 'bags' });
    plan.push({ file: null, n: Math.max(1, Math.min(2, want(0.1))), rad: 3, col: [3.4, 2.1, 0.9], rot: true, kind: 'barricade' });
    if (cfg.cannon) plan.push({ file: 'props/ph_cannon', scale: 1.6, n: cfg.cannon, rad: 2.6, col: [1.9, 1.3, 3.3], rot: true });
    const gl = await Promise.all(plan.map((p) => (p.file ? load(p.file).then((g) => g.scene, () => null) : Promise.resolve(true))));
    const stone = new THREE.MeshStandardMaterial({ color: 0x8a8782, roughness: 0.9 });
    const placeCol = (x, z, y, cw, ch, cd, ry) => {
      const c = Math.cos(ry), sn = Math.sin(ry);
      const col = world.addBoxCollider(x + OX, y, z, Math.abs(cw * c) + Math.abs(cd * sn), ch, Math.abs(cw * sn) + Math.abs(cd * c));
      col.facility = true; col.gone = !f.on; f.colliders.push(col);
    };
    plan.forEach((p, pi) => {
      const src = gl[pi]; if (!src) return;
      let placed = 0;
      for (let tries = 0; tries < 500 && placed < p.n; tries++) {
        const x = x0 + 6 + r() * (x1 - x0 - 12), z = z0 + 6 + r() * (z1 - z0 - 12), ry = p.rot ? r() * Math.PI * 2 : r() * 6.28;
        const m = p.rad + 0.8;
        if (!free(x, z, m) || nearSpawn(x, z) || taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + p.rad)) continue;
        taken.push([x, z, p.rad]); placed++;
        const put = (dx, dz, sc = p.scale, extraY = 0, rr = ry) => {
          const o = src.clone(true); o.scale.setScalar(sc); o.rotation.y = rr; o.position.set(OX + x + dx, extraY, z + dz);
          o.traverse((mm) => { if (mm.isMesh) { mm.castShadow = !lowEnd && !p.tree; mm.receiveShadow = true; } });
          group.add(o); return o;
        };
        if (p.kind === 'bags') {
          group.add(sandbagWall(x, z, ry, OX, 2.6 + r() * 1.4, 2 + Math.floor(r() * 2), 40 + placed, !lowEnd)); placeCol(x, z, 0.32, 3.4, 0.65, 0.5, ry);
        } else if (p.kind === 'barricade') {
          group.add(barricade(x, z, ry, OX, 70 + placed)); placeCol(x, z, 0.9, 3.5, 1.8, 0.9, ry);
        } else if (p.cluster) {
          for (let i = 0; i < p.cluster; i++) { const a = i * 2.1 + r(), d = i ? 0.62 : 0; put(Math.cos(a) * d, Math.sin(a) * d); }
          placeCol(x, z, 0.44, 1.7, 0.88, 1.7, 0);
        } else if (p.stack) {
          put(0, 0, p.scale); put(0.1, 0.55, p.scale, 0, ry + 0.3); put(-0.05, 0.3, p.scale * 0.9, 0.62, ry - 0.2);
          placeCol(x, z + 0.25, 0.5, 1.2, 1.0, 1.4, ry);
        } else if (p.plinth) {
          const pl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), stone); pl.position.set(OX + x, 0.45, z); pl.castShadow = !lowEnd; pl.receiveShadow = true; group.add(pl);
          put(0, 0, p.scale, 0.9, ry); placeCol(x, z, 1.0, 0.9, 2.0, 0.9, 0);
        } else if (p.col) {
          put(0, 0, p.scale, 0, ry); placeCol(x, z, p.col[1] / 2, p.col[0], p.col[1], p.col[2], p.rot ? ry : 0);
        } else put(0, 0, p.scale, 0, ry);
      }
    });
  })().catch((e) => console.warn('props failed', e)));

  // ---------- overgrowth: grass tufts, cracked/dirty ground decals, rubble piles ----------
  const pO = (cfg.noOver ? Promise.resolve() : (async () => {
    const rr = rng(31 + key.length * 11), W = x1 - x0, D = z1 - z0, area = W * D;
    const gmat = new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.45, roughness: 1, side: THREE.DoubleSide });
    const q1 = new THREE.PlaneGeometry(1.1, 0.9); q1.translate(0, 0.45, 0);
    const q2 = q1.clone(); q2.rotateY(Math.PI / 2);
    const N = Math.min(lowEnd ? 350 : 800, Math.round(area / 16)), gi = new THREE.InstancedMesh(mergeGeometries([q1, q2]), gmat, N);
    const mt = new THREE.Matrix4(), qq = new THREE.Quaternion(), pp = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let t = 0; t < N * 8 && n < N; t++) {
      const x = x0 + 3 + rr() * (W - 6), z = z0 + 3 + rr() * (D - 6);
      if (!free(x, z, 0.4) || nearSpawn(x, z)) continue;
      const k = 0.42 + rr() * 0.5;
      qq.setFromAxisAngle(up, rr() * 6.28); sc.set(k, k * (0.7 + rr() * 0.6), k);
      mt.compose(pp.set(OX + x, 0.02, z), qq, sc); gi.setMatrixAt(n++, mt);
    }
    gi.count = n; gi.instanceMatrix.needsUpdate = true; gi.receiveShadow = true; group.add(gi);
    const decals = [crackTexture(11), crackTexture(23), crackTexture(37)];
    const dg = new THREE.PlaneGeometry(8, 8); dg.rotateX(-Math.PI / 2);
    const nd = Math.min(lowEnd ? 10 : 28, Math.round(area / 380));
    for (let i = 0; i < nd; i++) {
      const m = new THREE.MeshStandardMaterial({ map: decals[i % 3], transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 });
      const d = new THREE.Mesh(dg, m); d.position.set(OX + x0 + 6 + rr() * (W - 12), 0.04, z0 + 6 + rr() * (D - 12)); d.rotation.y = rr() * 6.28; d.scale.setScalar(0.8 + rr() * 0.9); d.renderOrder = 2; d.receiveShadow = true; group.add(d);
    }
    const cm = new THREE.MeshStandardMaterial({ color: 0x77746d, roughness: 0.95 }), bm = new THREE.MeshStandardMaterial({ color: 0x6a4538, roughness: 0.95 });
    const gc = [], gb = [];
    for (let i = 0, placed = 0; i < 400 && placed < (lowEnd ? 5 : 11); i++) {
      const x = x0 + 8 + rr() * (W - 16), z = z0 + 8 + rr() * (D - 16);
      if (!free(x, z, 2.2) || nearSpawn(x, z)) continue;
      placed++;
      const pile = rubblePile(700 + i, null, 0.8 + rr() * 0.9), m4 = new THREE.Matrix4().makeTranslation(OX + x, -0.03, z);
      for (const g of pile.geos) { g.applyMatrix4(m4); (rr() < 0.22 ? gb : gc).push(g); }
    }
    for (const [list, mat] of [[gc, cm], [gb, bm]]) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !lowEnd; m.receiveShadow = true; group.add(m); }
  })().catch((e) => console.warn('overgrowth failed', e)));

  // ---------- power lines: leaning poles with sagging cables (one span has snapped and droops low) ----------
  {
    const zr = cfg.poleRow ?? (z0 + 4), [px0, px1] = cfg.poleX || [x0 + 12, x1 - 12], list = [];
    for (let x = px0; x <= px1; x += 26 + r() * 8) {
      if (!free(x, zr, 0.8)) continue;
      const p = pole(x, zr, (r() - 0.5) * 0.12, OX, list.length % 2 === 0); group.add(p); list.push(p);
    }
    list.forEach((p, i) => { if (i) group.add(cables(list[i - 1], p, 0.8 + r() * 0.5, i === 2 ? 1.7 : 0)); });
  }

  const orig = f.update;
  f.update = (dt, a) => { if (orig) orig.call(f, dt, a); for (const s of smokes) s.userData.update(dt); };
  f.pending = true;
  f.ready = Promise.allSettled([f.ready, pB, pC, pP, pO]).then(() => { f.pending = false; });
}
