// Detailed Naija village houses, built from boxes (merged per material by the caller). Local frame: the front faces +Z,
// the ridge runs along X. Every house gets a plinth, corner pilasters, eave fascia, a zinc roof with overhang and ridge cap,
// a veranda with pillars and steps, a framed door, barred windows with shutters, and a few lived-in props.
import * as THREE from 'three';
import { boxGeo } from './ph.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

/**
 * env: { addGeo(geo, mat, x, y, z, rx, ry, rz) in village-local coords (OX is added by the caller), MAT, solid(w,h,d,mat,x,y,z,tile), col(), R() }
 * Returns the list of lantern positions [x, y, z].
 */
export function buildHouse(env, x, z, w, d, h, mi, idx) {
  const { MAT, R } = env;
  const yaw = z < 0 ? 0 : Math.PI;                    // door faces the nearest street (houses all sit off the E-W road)
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const wall = [MAT.terracotta, MAT.cream, MAT.teal, MAT.pink][mi % 4];
  const trim = idx % 3 === 1 ? MAT.wood : MAT.white;
  const shut = [MAT.shutG, MAT.shutB, MAT.shutR][idx % 3];
  const roofM = idx % 4 === 2 ? MAT.rust : MAT.zinc;
  const lanterns = [];

  // place geometry given in the house's local frame
  const A = (geo, mat, lx, ly, lz, rx = 0, ry = 0, rz = 0) => {
    _q.setFromEuler(_e.set(0, yaw, 0)); _q2.setFromEuler(_e.set(rx, ry, rz)); _q.multiply(_q2);
    _v.set(x + lx * cy + lz * sy, ly, z - lx * sy + lz * cy);
    _m.compose(_v, _q, _s); geo.applyMatrix4(_m);
    env.push(geo, mat);
  };
  const B = (bw, bh, bd, mat, lx, ly, lz, rx = 0, ry = 0, rz = 0) => A(boxGeo(bw, bh, bd), mat, lx, ly, lz, rx, ry, rz);
  // face helper: φ 0 front(+z), π back, π/2 right(+x), -π/2 left. u = along the face, n = outward offset from the wall
  const F = (phi, u, ly, n, make) => {
    const N = (Math.abs(Math.sin(phi)) > 0.5 ? w : d) / 2 + n;
    make((u * Math.cos(phi) + N * Math.sin(phi)), ly, (-u * Math.sin(phi) + N * Math.cos(phi)), phi);
  };

  // ---- shell (collides) ----
  env.solid(w, h, d, wall, x, h / 2, z, 'wall');
  B(w + 0.14, 0.62, d + 0.14, MAT.conc, 0, 0.31, 0);                       // plinth
  B(w + 0.1, 0.16, d + 0.1, trim, 0, h - 0.08, 0);                          // band under the eaves
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.26, h, 0.26, trim, sx * (w / 2 + 0.02), h / 2, sz * (d / 2 + 0.02)); // corner pilasters

  // ---- roof: two zinc slopes with overhang, fascia, ridge cap, gable fill ----
  const a = 0.4, half = d / 2 + 0.55, sl = half / Math.cos(a), rl = w + 0.8, gh = half * Math.tan(a);
  for (const sg of [-1, 1]) {
    A(boxGeo(rl, 0.1, sl), roofM, 0, h + gh / 2 + 0.03, sg * half / 2, sg * a, 0, 0);
    B(rl, 0.2, 0.07, trim, 0, h - 0.02, sg * (half + 0.02));                // fascia board
    for (let k = -3; k <= 3; k++) B(0.05, 0.05, sl * 0.98, MAT.black, k * (rl / 7), h + gh / 2 + 0.1 + 0, sg * half / 2, sg * a, 0, 0); // roofing ribs
  }
  B(rl, 0.1, 0.34, roofM, 0, h + gh + 0.07, 0);                             // ridge cap
  for (const e of [-1, 1]) {
    const sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(0, gh); sh.closePath();
    A(new THREE.ShapeGeometry(sh), wall, e * (w / 2 + 0.03), h, 0, 0, e * Math.PI / 2, 0);
    B(0.12, 0.5, 0.5, MAT.black, e * (w / 2 + 0.08), h + gh * 0.4, 0);        // gable vent
  }

  // ---- veranda along the front ----
  const vd = 2.0, vy = h - 0.55;
  A(boxGeo(w + 0.5, 0.09, vd + 0.35), roofM, 0, vy + 0.06, d / 2 + vd / 2 + 0.1, 0.1, 0, 0);
  B(w + 0.5, 0.16, 0.06, trim, 0, vy - 0.12, d / 2 + vd + 0.25);              // veranda fascia
  B(w + 0.3, 0.22, vd + 0.2, MAT.conc, 0, 0.11, d / 2 + vd / 2);              // veranda floor
  const np = Math.max(3, Math.round(w / 2.3));
  for (let k = 0; k < np; k++) { const px = (k / (np - 1) - 0.5) * (w - 0.1); B(0.2, vy - 0.1, 0.2, trim, px, vy / 2 + 0.1, d / 2 + vd + 0.1); B(0.3, 0.12, 0.3, MAT.conc, px, 0.28, d / 2 + vd + 0.1); }
  for (let s = 0; s < 2; s++) B(2.2 - s * 0.2, 0.18, 0.4, MAT.conc, 0, 0.09 - s * 0.0, d / 2 + vd + 0.45 + s * 0.38, 0, 0, 0); // steps
  B(2.0, 0.09, 0.4, MAT.conc, 0, 0.045, d / 2 + vd + 0.83);

  // ---- door ----
  const du = (idx % 2 ? 1 : -1) * 0.3;
  F(0, du, 1.1, 0, (lx, ly, lz) => {
    B(1.3, 2.3, 0.16, MAT.wood, lx, 1.15, lz + 0.02);                          // frame
    A(new THREE.PlaneGeometry(1.0, 2.05), MAT.plank, lx, 1.04, lz + 0.11);      // leaf
    B(0.07, 0.07, 0.12, MAT.steel, lx + 0.33, 1.05, lz + 0.14);                // handle
    B(1.1, 0.12, 0.2, trim, lx, 2.34, lz + 0.05);                              // lintel
  });
  lanterns.push([x + (du + 0.95) * cy + (d / 2 + 0.3) * sy, 2.45, z - (du + 0.95) * sy + (d / 2 + 0.3) * cy]);
  F(0, du + 0.95, 2.45, 0.28, (lx, ly, lz) => { A(new THREE.SphereGeometry(0.13, 8, 6), MAT.lit, lx, ly, lz); B(0.04, 0.3, 0.04, MAT.black, lx, ly + 0.2, lz - 0.1); });

  // ---- windows with frames, sills, bars and shutters ----
  const win = (phi, u, ly = 1.75, lit = false) => F(phi, u, ly, 0, (lx, y, lz, ph) => {
    A(new THREE.PlaneGeometry(1.0, 0.95), lit ? MAT.lit : MAT.glass, lx, y, lz, 0, ph, 0);
    const fr = (bw, bh, ox, oy) => { const cs = Math.cos(ph), sn = Math.sin(ph); B(bw, bh, 0.12, trim, lx + ox * cs, y + oy, lz - ox * sn, 0, ph, 0); };
    fr(1.3, 0.1, 0, 0.5); fr(1.3, 0.1, 0, -0.5); fr(0.1, 1.0, -0.6, 0); fr(0.1, 1.0, 0.6, 0);
    B(1.5, 0.07, 0.24, MAT.conc, lx + 0.12 * Math.sin(ph), y - 0.58, lz + 0.12 * Math.cos(ph), 0, ph, 0); // sill
    for (let k = -2; k <= 2; k++) { const cs = Math.cos(ph), sn = Math.sin(ph); B(0.03, 0.95, 0.03, MAT.black, lx + k * 0.22 * cs + 0.1 * sn, y, lz - k * 0.22 * sn + 0.1 * cs); }
    for (const oy of [-0.2, 0.2]) B(1.0, 0.03, 0.03, MAT.black, lx + 0.1 * Math.sin(ph), y + oy, lz + 0.1 * Math.cos(ph), 0, ph, 0); // burglar bars
    for (const sd of [-1, 1]) { const cs = Math.cos(ph), sn = Math.sin(ph); B(0.5, 1.15, 0.05, shut, lx + sd * 0.95 * cs, y, lz - sd * 0.95 * sn, 0, ph, 0); for (let k = -2; k <= 2; k++) B(0.45, 0.025, 0.06, MAT.black, lx + sd * 0.95 * cs, y + k * 0.22, lz - sd * 0.95 * sn, 0, ph, 0); }
  });
  win(0, -2.3, 1.75, R() < 0.35); win(0, 2.3, 1.75, R() < 0.35);
  win(Math.PI, -2.0, 1.75, R() < 0.2); win(Math.PI, 2.0, 1.75, false);
  win(Math.PI / 2, 0, 1.75, R() < 0.3); win(-Math.PI / 2, 0, 1.75, R() < 0.3);

  // ---- lived-in props (each house gets its own mix) ----
  const r = R();
  if (r < 0.5) { // bench + plant pots on the veranda
    B(1.6, 0.08, 0.4, MAT.wood, du > 0 ? -2.3 : 2.3, 0.55, d / 2 + 0.55); B(0.06, 0.4, 0.06, MAT.wood, (du > 0 ? -2.3 : 2.3) - 0.7, 0.35, d / 2 + 0.55); B(0.06, 0.4, 0.06, MAT.wood, (du > 0 ? -2.3 : 2.3) + 0.7, 0.35, d / 2 + 0.55);
  }
  A(new THREE.CylinderGeometry(0.22, 0.17, 0.3, 8), MAT.terracotta, du > 0 ? 1.7 : -1.7, 0.37, d / 2 + 0.5); A(new THREE.SphereGeometry(0.28, 7, 5), MAT.bush, du > 0 ? 1.7 : -1.7, 0.7, d / 2 + 0.5);
  if (idx % 3 === 0) { A(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 12), MAT.tank, w / 2 - 0.9, 0.65, -d / 2 - 0.9); B(0.7, 0.05, 0.05, MAT.steel, w / 2 - 0.9, 1.3, -d / 2 - 0.9); } // water tank behind
  if (idx % 4 === 1) { B(0.8, 0.5, 0.3, MAT.steel, -w / 2 + 1.0, h - 0.9, d / 2 + 0.2); }                       // air-con unit
  if (idx % 5 === 2) { B(0.05, 1.0, 0.05, MAT.steel, w / 2 + 0.15, h + 0.5, -d / 4); A(new THREE.CylinderGeometry(0.45, 0.06, 0.14, 12), MAT.steel, w / 2 + 0.15, h + 1.05, -d / 4, Math.PI / 2 * 0.8, 0, 0); } // satellite dish
  if (idx % 2 === 0) { // jerrycans and a bucket by the side wall
    for (let k = 0; k < 3; k++) B(0.3, 0.45, 0.2, MAT.jerry, w / 2 + 0.35, 0.22, -0.4 + k * 0.4);
    A(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 8), MAT.barrel, w / 2 + 0.7, 0.15, 1.3);
  } else { // firewood stack and a clothes line
    for (let k = 0; k < 4; k++) B(1.1, 0.14, 0.14, MAT.wood, -w / 2 - 0.4, 0.1 + k * 0.15, -0.6 + (k % 2) * 0.05);
    for (const sg of [-1, 1]) B(0.06, 2.0, 0.06, MAT.wood, sg * 1.8, 1.0, -d / 2 - 1.2);
    B(3.6, 0.02, 0.02, MAT.black, 0, 1.95, -d / 2 - 1.2);
    for (let k = 0; k < 3; k++) B(0.55, 0.8, 0.02, [MAT.red, MAT.cream, MAT.teal][k], -1.1 + k * 1.05, 1.5, -d / 2 - 1.2);
  }
  return lanterns;
}
