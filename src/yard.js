// Night container yard (used with the Bodycam look): stacks of painted shipping containers in four colours,
// rust, grime and blood on the steel, sodium lamps. Built once, hidden (and its colliders switched off)
// unless Bodycam is on. Everything is procedural and shares a few textures, so it stays light on phones.
import * as THREE from 'three';
import { glowSprite } from './textures.js';

const NAMES = ['TIDEMARK', 'NORTHLINE', 'IRONWAKE', 'BLACKRIVER', 'SEAWOLF', 'KAYLINE', 'REDHARBOR', 'COBALT'];
const PAINTS = [
  { base: '#8f2a3c', dark: '#5e1626' }, // pink-red
  { base: '#1f7a62', dark: '#124a3b' }, // teal green
  { base: '#27559c', dark: '#16305c' }, // blue
  { base: '#b84a22', dark: '#7a2a10' }, // rust orange
];

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function corrugation(g, W, H, paint, rnd) {
  g.fillStyle = paint.base; g.fillRect(0, 0, W, H);
  const rib = W / 64;
  for (let x = 0; x < W; x += rib) {
    g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(x, 0, rib * 0.3, H);
    g.fillStyle = 'rgba(0,0,0,0.30)'; g.fillRect(x + rib * 0.55, 0, rib * 0.35, H);
  }
  // top / bottom rails
  g.fillStyle = paint.dark; g.fillRect(0, 0, W, H * 0.07); g.fillRect(0, H * 0.93, W, H * 0.07);
  // dirt streaks running down
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(10,8,5,${rnd() * 0.16})`;
    g.fillRect(rnd() * W, rnd() * H * 0.5, 1.5 + rnd() * 4, H * (0.2 + rnd() * 0.7));
  }
  // rust patches, mostly low down
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = H * (0.45 + rnd() * 0.55), r = 6 + rnd() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(120,55,20,${0.35 + rnd() * 0.3})`); gr.addColorStop(1, 'rgba(120,55,20,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function blood(g, W, H, rnd, n) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * W, y = H * (0.15 + rnd() * 0.75), r = 3 + rnd() * 14;
    g.fillStyle = `rgba(${70 + rnd() * 40 | 0},4,6,${0.55 + rnd() * 0.35})`;
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    for (let k = 0; k < 6; k++) { // spatter
      g.beginPath(); g.arc(x + (rnd() - 0.5) * r * 4, y + (rnd() - 0.5) * r * 4, 1 + rnd() * 3, 0, 6.283); g.fill();
    }
    if (rnd() < 0.5) g.fillRect(x - 1, y, 2.5, 10 + rnd() * 50); // drip
  }
}

function sideTexture(paint, name, seed, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rnd = rng(seed);
  corrugation(g, W, H, paint, rnd);
  // painted company name, partly worn off
  g.save();
  g.font = `900 ${H * 0.2}px "Arial Black", Impact, sans-serif`;
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(235,238,240,0.82)';
  g.fillText(name, W * 0.07, H * 0.26);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.5})`; g.fillRect(rnd() * W * 0.6, H * 0.12 + rnd() * H * 0.28, 2 + rnd() * 12, 1 + rnd() * 3); }
  g.restore();
  // small ID code
  g.font = `700 ${H * 0.055}px monospace`;
  g.fillStyle = 'rgba(235,238,240,0.7)';
  g.fillText(`${name.slice(0, 4)}U ${(100000 + (seed * 7919) % 899999)} 2`, W * 0.07, H * 0.46);
  blood(g, W, H, rnd, rnd() < 0.5 ? 2 + (rnd() * 4 | 0) : 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function endTexture(paint, seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d'), rnd = rng(seed);
  g.fillStyle = paint.base; g.fillRect(0, 0, 256, 256);
  g.fillStyle = paint.dark; g.fillRect(0, 0, 256, 18); g.fillRect(0, 238, 256, 18);
  // door panels with lock bars
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(126, 22, 4, 212);
  for (const x of [48, 96, 160, 208]) { g.fillStyle = 'rgba(190,195,200,0.55)'; g.fillRect(x, 30, 5, 196); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(10,8,5,${rnd() * 0.16})`; g.fillRect(rnd() * 256, rnd() * 120, 2 + rnd() * 3, 40 + rnd() * 120); }
  blood(g, 256, 256, rnd, rnd() < 0.3 ? 3 : 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildYard(world, { lowEnd = false } = {}) {
  const group = new THREE.Group();
  group.visible = false;
  world.scene.add(group);

  // ---- materials (shared) ----
  const W = lowEnd ? 512 : 1024, H = W / 4;
  const sideMats = [], endMats = [], roofMats = [];
  PAINTS.forEach((p, pi) => {
    { const te = endTexture(p, 31 + pi); endMats.push(new THREE.MeshStandardMaterial({ map: te, roughness: 0.65, metalness: 0.3, emissive: 0x7080b0, emissiveMap: te, emissiveIntensity: 0.22 })); }
    roofMats.push(new THREE.MeshStandardMaterial({ color: new THREE.Color(p.dark).multiplyScalar(0.8), roughness: 0.75, metalness: 0.4 }));
    NAMES.forEach((n, ni) => {
      if ((ni + pi) % 2 === 0 || ni < 4) { // 4 colours x a spread of names
        { const tx = sideTexture(p, n, 7 + pi * 13 + ni * 5, W, H); sideMats[pi * NAMES.length + ni] = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6, metalness: 0.3, emissive: 0x7080b0, emissiveMap: tx, emissiveIntensity: 0.22 }); }
      }
    });
  });
  const sideKeys = sideMats.map((m, i) => (m ? i : -1)).filter((i) => i >= 0);
  const geo = new THREE.BoxGeometry(6.1, 2.6, 2.44);

  const rnd = rng(20260101);
  const meshes = [], colliders = [], lamps = [];

  // keep spawn points, capture zones and the walkway ring clear
  const keep = [
    [-8, 18.5, 5], [-25, -27.5, 6], [-34, 6, 6], [8, 41, 6], [35, -10, 7], [41, -14, 6], [-16, -27.5, 6], [-14, 10, 5],
    [-18, 16, 5], [0, 2, 8], [38, -12, 8], [-20, -28, 8],
  ];
  const nearKeep = (x, z, r) => keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + r);
  const hitsWorld = (x, z, hx, hz) => world.colliders.some((c) =>
    !c.yard && !c.gone && !c.deck && (c.max.x - c.min.x) < 70 && (c.max.y > 0.6) && x + hx + 0.9 > c.min.x && x - hx - 0.9 < c.max.x && z + hz + 0.9 > c.min.z && z - hz - 0.9 < c.max.z);

  const place = (x, level, z, alongX, si) => {
    const hx = alongX ? 3.05 : 1.22, hz = alongX ? 1.22 : 3.05;
    // local frame: the long axis is X, so +x/-x are the door ends and +z/-z the painted sides
    const mats = [endMats[si % 4], endMats[si % 4], roofMats[si % 4], roofMats[si % 4],
      sideMats[sideKeys[si % sideKeys.length]], sideMats[sideKeys[(si + 3) % sideKeys.length]]];
    const m = new THREE.Mesh(geo, mats);
    const y = 1.3 + level * 2.6;
    m.position.set(x, y, z);
    if (!alongX) m.rotation.y = Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true;
    group.add(m); meshes.push(m);
    colliders.push(world.addBoxCollider(x, y, z, hx * 2, 2.6, hz * 2, { yard: true, gone: true }));
  };

  let si = 0;
  for (let gx = -46; gx <= 46; gx += 16) {
    for (let gz = -33; gz <= 33; gz += 13) {
      if (rnd() < 0.18) continue; // gaps keep lanes irregular
      const x = gx + (rnd() - 0.5) * 3, z = gz + (rnd() - 0.5) * 2.5;
      const alongX = rnd() < 0.55;
      const hx = alongX ? 3.05 : 1.22, hz = alongX ? 1.22 : 3.05;
      if (Math.abs(x) + hx > 55 || Math.abs(z) + hz > 39) continue;
      if (nearKeep(x, z, Math.max(hx, hz)) || hitsWorld(x, z, hx, hz)) continue;
      const count = rnd() < 0.55 ? 2 : 1; // a second one beside it forms a wall
      for (let k = 0; k < count; k++) {
        const ox = alongX ? 0 : k * 2.9, oz = alongX ? k * 2.9 : 0;
        if (k && (nearKeep(x + ox, z + oz, 3) || hitsWorld(x + ox, z + oz, hx, hz))) break;
        const levels = rnd() < 0.5 ? 1 : rnd() < 0.7 ? 2 : 3;
        for (let l = 0; l < levels; l++) place(x + ox, l, z + oz, alongX, si++);
      }
    }
  }

  // ---- lamps at open lane crossings ----
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.6, metalness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb866, emissiveIntensity: 3.2 });
  const spots = [];
  for (let gx = -38; gx <= 38; gx += 16) for (let gz = -26; gz <= 26; gz += 13) spots.push([gx, gz]);
  let nLamp = 0;
  for (const [lx, lz] of spots.sort(() => rnd() - 0.5)) {
    if (nLamp >= 7) break;
    if (hitsWorld(lx, lz, 0.4, 0.4) || nearKeep(lx, lz, 1.5)) continue;
    if (colliders.some((c) => lx > c.min.x - 1.3 && lx < c.max.x + 1.3 && lz > c.min.z - 1.3 && lz < c.max.z + 1.3)) continue;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 8, 8), poleMat);
    pole.position.set(lx, 4, lz); pole.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.5), headMat);
    head.position.set(lx, 8.05, lz);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite('rgba(255,200,130,1)', 'rgba(255,190,110,0)'), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 }));
    glow.scale.set(5, 5, 1); glow.position.set(lx, 7.9, lz);
    group.add(pole, head, glow);
    colliders.push(world.addBoxCollider(lx, 4, lz, 0.3, 8, 0.3, { yard: true, gone: true }));
    lamps.push([lx, lz]);
    nLamp++;
  }
  // real light on only a few lamps (cheap enough for phones)
  const lights = [];
  const nLights = lowEnd ? 2 : 4;
  lamps.slice(0, nLights).forEach(([lx, lz]) => {
    const L = new THREE.PointLight(0xffc27a, 110, 42, 1.6);
    L.position.set(lx, 7.4, lz);
    L.visible = false;
    world.scene.add(L); lights.push(L);
  });

  const yard = {
    group, meshes, colliders, lights, on: false,
    set(on) {
      on = !!on;
      if (on === yard.on) return;
      yard.on = on;
      group.visible = on;
      for (const c of colliders) c.gone = !on;
      for (const l of lights) l.visible = on;
      for (const m of meshes) {
        const i = world.losMeshes.indexOf(m);
        if (on && i < 0) world.losMeshes.push(m);
        if (!on && i >= 0) world.losMeshes.splice(i, 1);
      }
    },
  };
  return yard;
}
