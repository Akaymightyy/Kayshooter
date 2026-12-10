// Realistic human soldiers. Model: "Vanguard" from the three.js examples (Mixamo character, PBR textures).
// The clip set is tiny (Idle / Walk / Run), so everything else is done in code:
//  - the rifle is held with two-bone IK on both arms (always in the right place, whatever the gun),
//  - aiming / low-ready poses, hit flinch and a falling death are procedural.
// It exposes the same interface as makeCharacter() in models.js, so bots.js needs almost no changes.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadedGltf, gunSync } from './models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _d = V(0, 0, 0), _e = V(0, 0, 0);
const _q = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _pq = new THREE.Quaternion();

export const humansReady = () => !!loadedGltf('characters/mx-vanguard');

/** Rotate `bone` so that the line bone -> child points along world direction `dir`. */
function pointBone(bone, child, dir) {
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _b.sub(_a).normalize();
  _q.setFromUnitVectors(_b, dir);
  bone.getWorldQuaternion(_wq).premultiply(_q);
  bone.parent.getWorldQuaternion(_pq).invert();
  bone.quaternion.copy(_pq.multiply(_wq));
  bone.updateMatrixWorld(true);
}

/** Two-bone IK: hand of the arm chain reaches world point `t`, elbow bends toward `pole`. */
function reach(arm, fore, hand, t, pole) {
  arm.getWorldPosition(_c);   // shoulder S
  fore.getWorldPosition(_d);  // elbow
  hand.getWorldPosition(_e);  // wrist
  const l1 = _c.distanceTo(_d), l2 = _d.distanceTo(_e);
  const S = _c.clone(), T = t.clone();
  const toT = T.clone().sub(S);
  let dist = toT.length();
  const a = toT.normalize();
  dist = THREE.MathUtils.clamp(dist, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.005);
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = pole.clone().addScaledVector(a, -pole.dot(a)).normalize();
  const E = S.clone().addScaledVector(a, x).addScaledVector(p, h);
  pointBone(arm, fore, E.clone().sub(S).normalize());
  fore.getWorldPosition(_d);
  pointBone(fore, hand, T.clone().sub(_d).normalize());
}

const find = (root, suffix) => {
  let r = null;
  root.traverse((o) => { if (!r && o.isBone && o.name.endsWith(suffix)) r = o; });
  return r;
};

/**
 * @param {object} opts { gun: WEAPONS entry, team: 'ally'|'enemy' }
 * Returns { model, mixer, actions, headBone, mats, post(dt) } or null when the model is not loaded.
 */
/** Shared: cloned Vanguard rig, normalised to `height` metres, feet on y=0. */
function createBase(height, team) {
  const gltf = loadedGltf('characters/mx-vanguard');
  if (!gltf) return null;
  const body = cloneSkinned(gltf.scene);
  const mixer = new THREE.AnimationMixer(body);
  const clips = {};
  for (const c of gltf.animations) clips[c.name] = mixer.clipAction(c);
  clips.Idle.play();
  mixer.update(0);
  body.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const mats = {};
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
    o.material = o.material.clone();
    if (o.name.includes('visor')) mats.visor = o.material;
    else mats.body = o.material;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 2) box.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld));
  });
  const s = height / (box.max.y - box.min.y);
  body.scale.multiplyScalar(s);
  body.position.y = -box.min.y * s;
  body.rotation.y = Math.PI; // this rig faces -Z; the game's characters face +Z
  const root = new THREE.Group();
  const upright = new THREE.Group();
  upright.add(body);
  root.add(upright);
  const bone = {
    rArm: find(body, 'RightArm'), rFore: find(body, 'RightForeArm'), rHand: find(body, 'RightHand'),
    lArm: find(body, 'LeftArm'), lFore: find(body, 'LeftForeArm'), lHand: find(body, 'LeftHand'),
    spine: find(body, 'Spine'), spine1: find(body, 'Spine1'), head: find(body, 'Head'),
  };
  const fingers = [];
  body.traverse((o) => { if (o.isBone && /(Index|Middle|Ring|Pinky)[123]$/.test(o.name)) fingers.push(o); });
  return { body, mixer, clips, mats, root, upright, bone, fingers };
}

const fakeAction = () => ({
  reset() { return this; }, fadeIn() { return this; }, fadeOut() { return this; }, play() { return this; },
  setLoop() { return this; }, stop() { return this; }, timeScale: 1,
});

/** Rotate a bone about a world axis (used for spine lean / head tilt). */
function bend(bone, axisWorld, angle) {
  if (!bone) return;
  _q.setFromAxisAngle(axisWorld, angle);
  bone.getWorldQuaternion(_wq).premultiply(_q);
  bone.parent.getWorldQuaternion(_pq).invert();
  bone.quaternion.copy(_pq.multiply(_wq));
  bone.updateMatrixWorld(true);
}

/**
 * Infected humanoid for Zombie Survival. Same interface as makeCreature() (mats = array, no Death clip,
 * zombies.js topples it), plus post(dt) which must be called right after each mixer.update.
 */
export function makeZombieHuman(typeKey, T) {
  const B = createBase(T.h, 'enemy');
  if (!B) return null;
  const { body, mixer, clips, mats, root, upright, bone, fingers } = B;
  const wide = { heavy: 1.16, brute: 1.28, runner: 0.93 }[typeKey] || 1;
  body.scale.x *= wide; body.scale.z *= wide;

  // sickly skin: decayed palette, grime and blood painted over the original texture (one canvas per type, shared)
  const m = mats.body;
  m.roughness = 0.85; m.metalness = 0.05;
  const tex = zombieTexture(typeKey, m.map);
  if (tex) m.map = tex;
  m.color.setHex(T.tint || 0x7a8f6a).multiplyScalar(2.1); // texture is dark armour: lift it so the infected read clearly
  m.emissive = new THREE.Color(0x000000);
  mats.visor.emissive = new THREE.Color(0xff2a10);
  mats.visor.emissiveIntensity = 2.4;
  mats.visor.color.setHex(0x220000);

  const k = (name) => (T.attacks && T.attacks.includes(name));
  const char = {
    model: root, mixer, mats: [m], tinted: true, headBone: null, t: Math.random() * 20, attackT: 0, flinch: 0, moving: 0, run: 0,
    actions: {
      Idle: clips.Idle, Walk: clips.Walk, Run: clips.Run,
      Punch: fakeAction(), Idle_Attack: fakeAction(), Run_Attack: fakeAction(), HitReact: fakeAction(),
    },
    onPlay() {},
  };
  const lunge = () => { if (char.attackT <= 0) char.attackT = 0.001; return char.actions.Punch; };
  for (const n of ['Punch', 'Idle_Attack', 'Run_Attack']) char.actions[n].play = lunge;
  char.actions.HitReact.play = () => { if (char.flinch <= 0) char.flinch = 0.35; return char.actions.HitReact; };
  const dragArm = typeKey === 'husk' || typeKey === 'lurcher';
  const phase = Math.random() * 6.28;
  const tR = V(0, 0, 0), tL = V(0, 0, 0);
  const poleR = V(-0.6, -1, 0.2).normalize(), poleL = V(0.6, -1, 0.2).normalize();
  const AX = V(1, 0, 0), AZ = V(0, 0, 1);

  char.post = (dt) => {
    char.t += dt;
    const t = char.t;
    if (char.attackT > 0) { char.attackT += dt; if (char.attackT > 1.0) char.attackT = 0; }
    char.flinch = Math.max(0, char.flinch - dt);
    const f = char.flinch / 0.35;
    upright.rotation.x = -f * 0.3;
    root.updateMatrixWorld(true);
    root.getWorldQuaternion(_q);
    const ax = AX.clone().applyQuaternion(_q), az = AZ.clone().applyQuaternion(_q);
    // hunched, lurching posture
    const sway = Math.sin(t * 2.1 + phase);
    const atk = char.attackT > 0 ? Math.sin(Math.min(1, char.attackT) * Math.PI) : 0;
    bend(bone.spine, ax, 0.2 + atk * 0.35);
    bend(bone.spine1, ax, 0.16 + atk * 0.2);
    bend(bone.head, az, 0.22 * sway);
    bend(bone.head, ax, 0.2);
    // reaching arms
    const rz = 0.62 + atk * 0.5, ry = 1.18 + Math.sin(t * 2.6 + phase) * 0.05 + atk * 0.35 - (char.attackT > 0.5 ? (char.attackT - 0.5) * 1.1 : 0);
    tR.set(-0.2, ry, rz + (dragArm ? 0.05 : 0)).add(upright.position);
    tL.set(0.2, ry - (dragArm ? 0.45 : 0.02) + Math.sin(t * 2.2 + 1 + phase) * 0.04, rz - (dragArm ? 0.25 : 0));
    const mtx = upright.matrixWorld;
    const wr = tR.clone().applyMatrix4(root.matrixWorld), wl = tL.clone().applyMatrix4(root.matrixWorld);
    const sr = root.getWorldQuaternion(new THREE.Quaternion());
    if (bone.rArm) reach(bone.rArm, bone.rFore, bone.rHand, wr, poleR.clone().applyQuaternion(sr));
    if (bone.lArm) reach(bone.lArm, bone.lFore, bone.lHand, wl, poleL.clone().applyQuaternion(sr));
    for (const fg of fingers) fg.quaternion.multiply(zCurl[+fg.name.slice(-1)]);
  };
  return char;
}

const zCurl = { 1: new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.35), 2: new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.5), 3: new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.4) };

const ztex = {};
function zombieTexture(key, src) {
  if (ztex[key]) return ztex[key];
  const img = src && src.image;
  if (!img || !img.width) return null;
  const W = Math.min(1024, img.width), H = Math.min(1024, img.height);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, W, H);
  // desaturate + cold tint
  g.globalCompositeOperation = 'saturation'; g.fillStyle = 'hsl(0,0%,50%)'; g.globalAlpha = 0.75; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.9; g.fillStyle = '#b9c7a8'; g.fillRect(0, 0, W, H);
  // grime
  g.globalCompositeOperation = 'multiply';
  let seed = key.length * 9973 + 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W, y = rnd() * H, r = 18 + rnd() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(30,25,15,${0.35 + rnd() * 0.3})`); gr.addColorStop(1, 'rgba(30,25,15,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // blood: splatters, drips and smears (darker/more intense for heavier types)
  const bloody = { brute: 90, heavy: 70, lurcher: 60 }[key] || 45;
  for (let i = 0; i < bloody; i++) {
    const x = rnd() * W, y = rnd() * H, r = 10 + rnd() * 55;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${90 + rnd() * 40 | 0},5,5,${0.6 + rnd() * 0.3})`); gr.addColorStop(0.7, 'rgba(60,0,0,0.35)'); gr.addColorStop(1, 'rgba(60,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    if (rnd() < 0.5) { g.fillStyle = 'rgba(70,0,0,0.55)'; g.fillRect(x - 2, y, 4 + rnd() * 3, 25 + rnd() * 120); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.flipY = false;
  t.colorSpace = src.colorSpace;
  t.anisotropy = 4;
  t.wrapS = src.wrapS; t.wrapT = src.wrapT;
  ztex[key] = t;
  return t;
}

export function makeSoldier({ gun, team }) {
  const gltf = loadedGltf('characters/mx-vanguard');
  if (!gltf) return null;
  const body = cloneSkinned(gltf.scene);
  const mixer = new THREE.AnimationMixer(body);
  const clips = {};
  for (const c of gltf.animations) clips[c.name] = mixer.clipAction(c);
  clips.Idle.play();
  mixer.update(0);

  // normalise to 1.85 m, feet on y=0
  body.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const mats = {};
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
    o.material = o.material.clone();
    if (o.name.includes('visor')) {
      mats.visor = o.material;
      o.material.emissive = new THREE.Color(team === 'ally' ? 0x35e0d0 : 0xff1a1a);
      o.material.emissiveIntensity = 1.4;
    } else {
      mats.Enemy_Red = o.material; // bots.js tints this one per archetype
      mats.body = o.material;
      o.material.roughness = 0.62;
      o.material.metalness = 0.25;
      if (team === 'ally') o.material.color.setHex(0x8fc4cc);
    }
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 2) box.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld));
  });
  const s = 1.85 / (box.max.y - box.min.y);
  body.scale.multiplyScalar(s);
  body.position.y = -box.min.y * s;
  body.rotation.y = Math.PI; // this rig faces -Z; the game's characters face +Z

  // outer group: whole-body effects (death fall). Gun lives here in metres, facing +Z.
  const root = new THREE.Group();
  const upright = new THREE.Group();
  upright.add(body);
  root.add(upright);

  let gunNode = null, gunLen = 0.7;
  if (gun) {
    gunNode = gunSync(gun);
    if (gunNode) {
      gunLen = gun.len;
      const holder = new THREE.Group();
      holder.add(gunNode);
      gunNode.rotation.y = Math.PI; // loadGun points along -Z, soldiers face +Z
      upright.add(holder);
      gunNode.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      gunNode = holder;
    }
  }

  const bone = {
    rArm: find(body, 'RightArm'), rFore: find(body, 'RightForeArm'), rHand: find(body, 'RightHand'),
    lArm: find(body, 'LeftArm'), lFore: find(body, 'LeftForeArm'), lHand: find(body, 'LeftHand'),
    spine: find(body, 'Spine1'), head: find(body, 'Head'),
  };
  // finger bones (not thumbs): curled around the grip each frame
  const fingers = [];
  body.traverse((o) => {
    if (o.isBone && /(Index|Middle|Ring|Pinky)[123]$/.test(o.name)) fingers.push(o);
  });
  const curlQ = (a) => new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a);
  const curl = { 1: curlQ(0.7), 2: curlQ(0.9), 3: curlQ(0.6) };

  // fake actions so bots.js can ask for its usual clip names
  const fake = () => ({
    reset() { return this; }, fadeIn() { return this; }, fadeOut() { return this; }, play() { return this; },
    setLoop() { return this; }, stop() { return this; }, timeScale: 1,
  });
  const char = {
    model: root, mixer, mats, headBone: null, dying: 0, flinch: 0, aim: 0, aimTarget: 0, t: Math.random() * 10,
    actions: {
      Idle: clips.Idle, Idle_Shoot: clips.Idle, Run_Gun: clips.Run, Run_Shoot: clips.Run,
      Walk: clips.Walk, Walk_Shoot: clips.Walk, Run: clips.Run,
      Death: fake(), HitReact: fake(), Jump: clips.Idle, Jump_Idle: clips.Idle,
    },
    onPlay(name) {
      if (name === 'Death') { this.dying = 0.0001; mixer.timeScale = 0.1; }
      else if (name === 'HitReact') this.flinch = 0.32;
      this.aimTarget = /Shoot/.test(name) ? 1 : 0;
    },
  };
  char.actions.HitReact.play = () => { char.flinch = 0.32; return char.actions.HitReact; };

  const pr = V(0, 0, 0), pl = V(0, 0, 0), poleR = V(-0.55, -1, -0.25).normalize(), poleL = V(0.45, -1, -0.15).normalize();
  const M = new THREE.Matrix4();

  /** Call after mixer.update(): poses the arms on the gun, applies flinch / death. */
  char.post = (dt) => {
    char.t += dt;
    if (char.dying > 0) {
      char.dying += dt;
      const k = Math.min(1, char.dying / 0.38);
      const ease = 1 - Math.pow(1 - k, 3);
      upright.rotation.x = -ease * (Math.PI / 2 - 0.05);
      upright.position.y = ease * 0.16;
      if (gunNode) gunNode.visible = true;
      if (k >= 1) mixer.timeScale = 0;
    } else {
      char.flinch = Math.max(0, char.flinch - dt);
      const f = char.flinch / 0.32;
      upright.rotation.x = -f * 0.22;
      upright.position.z = -f * 0.08;
    }
    if (!gunNode) return;
    char.aim += (char.aimTarget - char.aim) * Math.min(1, dt * 9);
    const a = char.aim;
    // hold position in metres, model space: shouldered when engaging, low-ready otherwise
    const bob = Math.sin(char.t * 9) * 0.006;
    const cx = -0.11, cy = THREE.MathUtils.lerp(1.12, 1.33, a) + bob, cz = THREE.MathUtils.lerp(0.26, 0.3, a);
    const pitch = THREE.MathUtils.lerp(0.28, 0.0, a); // muzzle dips when relaxed
    gunNode.position.set(cx, cy, cz);
    gunNode.rotation.set(pitch, 0, 0);
    if (char.dying > 0.0001) {
      // limp: gun stays in the hands until the body drops
      gunNode.position.y = THREE.MathUtils.lerp(cy, 0.2, Math.min(1, char.dying / 0.45));
      return;
    }
    if (char.lod) return; // far away: skip the arm IK (expensive, invisible at distance)
    root.updateMatrixWorld(true);
    // grip points in gun space (muzzle = +Z)
    const L = gunLen;
    pr.set(0, -0.075, -0.13 * L);
    pl.set(0.0, -0.045, 0.3 * L);
    M.copy(gunNode.matrixWorld);
    const wr = pr.clone().applyMatrix4(M), wl = pl.clone().applyMatrix4(M);
    // IK works in world space; convert the pole hints with the group's orientation
    root.getWorldQuaternion(_q);
    const pr2 = poleR.clone().applyQuaternion(_q), pl2 = poleL.clone().applyQuaternion(_q);
    if (bone.rArm) reach(bone.rArm, bone.rFore, bone.rHand, wr, pr2);
    if (bone.lArm) reach(bone.lArm, bone.lFore, bone.lHand, wl, pl2);
    for (const f of fingers) f.quaternion.multiply(curl[+f.name.slice(-1)]);
  };
  return char;
}
