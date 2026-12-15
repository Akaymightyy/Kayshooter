import * as THREE from 'three';
import { COLORS, CONFIG } from './config.js';
import { WEAPONS, getStartWeapon } from './weapons.js';
import { loadGun, load } from './models.js';
import { showDamageDir } from './grade.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export class Player {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, world, fx, audio, game, dom }
    this.pos = V3(-8, 0.01, 14);
    this.vel = V3(0, 0, 0);
    this.yaw = Math.PI;      // facing -Z initially (toward hangar side after turn)
    this.pitch = 0;
    this.alive = true;
    this.hp = CONFIG.PLAYER_HP;
    this.fuel = CONFIG.JET_MAX_FUEL;
    this.grenades = CONFIG.GRENADES;
    this.grounded = true;
    this.lastDamageT = 99;
    this.regenT = 0;

    // input
    this.keys = {};
    this.mouseDown = false;
    this.fireCooldown = 0;
    this.reloadT = -1;
    this.lockOn = false; this.lockTarget = null;
    this.inspectT = -1;
    this.boosting = false;
    this.sputtered = false;
    this.jetHandle = null;

    // camera feel
    this.walkCycle = 0;
    this.recoil = 0;
    this.recoilPitch = 0;
    this.swayX = 0; this.swayY = 0;
    this.landDip = 0;
    this.crouch = false; this.crouchK = 0;
    this.shake = 0;
    this.stepDist = 0;
    this.fov = CONFIG.FOV;

    // weapons
    this.wi = getStartWeapon();
    this.mags = WEAPONS.map((w) => w.mag);
    this.ammo = this.weapon.mag;
    this.ads = false;
    this.adsK = 0;
    this.switchT = 0;

    // viewmodel
    this._buildViewmodel();

    // grenades in flight
    this.grenadesLive = [];
  }

  // ---------------- viewmodel ----------------
  get weapon() { return WEAPONS[this.wi]; }

  _buildViewmodel() {
    const glove = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.6, metalness: 0.2 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x4a5a3c, roughness: 0.8 });

    this.rig = new THREE.Group();
    this.gunGroup = new THREE.Group();
    this.gunGroup.scale.setScalar(0.72); // a little smaller so both hands stay on screen
    this.rig.add(this.gunGroup);

    // fallback gloved hands (capsules) — only shown until the rigged arms finish loading
    const glove2 = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.7, metalness: 0.1 });
    const UP = V3(0, 1, 0);
    const limb = (parent, r, a, b, mat) => { // capsule from point a to point b
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10), mat);
      m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
      parent.add(m); return m;
    };
    const mkHand = (left) => {
      const a = new THREE.Group(), sx = left ? -1 : 1;
      limb(a, 0.013, [sx * 0.03, 0, 0.05], [sx * 0.02, 0, -0.05], glove2);
      limb(a, 0.018, [0, 0, 0.05], [0, 0, 0.16], glove2);
      limb(a, 0.024, [0, 0, 0.16], [0, 0, 0.42], sleeve);
      this.gunGroup.add(a);
      return a;
    };
    this.handR = mkHand(false);
    this.handL = mkHand(true);

    this.magGroup = new THREE.Object3D(); // reload steam origin
    this.muzzleAnchor = new THREE.Object3D();
    this.muzzleLight = new THREE.PointLight(0xffb050, 0, 7, 2.0);

    this.guns = WEAPONS.map((w) => {
      const holder = new THREE.Group();
      holder.visible = false;
      const spin = new THREE.Group(); // the inspect flourish spins this, not the arms
      holder.add(spin);
      holder.userData.spin = spin;
      this.gunGroup.add(holder);
      loadGun(w).then((g) => {
        spin.add(g);
        holder.userData.size = g.userData.size;
        if (w === this.weapon) this._poseWeapon();
      }).catch((e) => console.warn('gun failed to load', w.id, e));
      return holder;
    });

    // rigged military FPS arms (the uploaded GLB): 40-bone skinned mesh, the author's
    // held-weapon pose baked in, and the weapon seats into the right-hand bone.
    this.bones = null;
    this.armBase = null;
    load('arms/fps_arms').then((g) => this._buildArms(g)).catch((e) => console.warn('arms load failed', e));

    this._buildSight();
    this._poseWeapon();

    // jet flames at lower frame edges (attached to camera rig)
    this.jetCones = [];
    const coneGeo = new THREE.ConeGeometry(0.09, 0.55, 10, 1, true);
    for (const s of [-1, 1]) {
      const m = new THREE.MeshBasicMaterial({
        color: COLORS.teal, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      const cone = new THREE.Mesh(coneGeo, m);
      cone.position.set(s * 0.42, -0.52, -0.75);
      cone.rotation.x = 2.35;
      cone.rotation.z = s * 0.18;
      cone.visible = false;
      this.rig.add(cone);
      this.jetCones.push(cone);
    }

    // base transform — pulled slightly closer so the support arm can actually reach the guard
    this.rig.position.set(0.16, -0.22, -0.46);
    this.rig.rotation.set(0, 0.04, 0);
  }

  /** Dark holographic sight with a red ring-and-dot (shown with the Bodycam look). */
  _buildSight() {
    const dark = new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: 0.45, metalness: 0.55 });
    const g = new THREE.Group();
    const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark); m.position.set(x, y, z); g.add(m); return m; };
    box(0.05, 0.012, 0.11, 0, 0.006, 0);            // rail mount
    box(0.062, 0.012, 0.085, 0, 0.056, -0.002);       // hood
    for (const s of [-1, 1]) box(0.008, 0.05, 0.085, s * 0.027, 0.03, -0.002); // sides
    box(0.062, 0.012, 0.012, 0, 0.0145, 0.04);        // rear lip
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.036), new THREE.MeshBasicMaterial({ color: 0x9db8ff, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    glass.position.set(0, 0.032, 0.012);
    const red = new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false, depthTest: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.0085, 0.0102, 28), red);
    ring.position.set(0, 0.032, 0.0125); ring.renderOrder = 5;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0017, 12), red);
    dot.position.set(0, 0.032, 0.0127); dot.renderOrder = 5;
    g.add(glass, ring, dot);
    g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    g.visible = false;
    this.sight = g;
  }

  _poseWeapon() {
    const w = this.weapon;
    this.guns.forEach((g, i) => { g.visible = i === this.wi; });
    const size = this.guns[this.wi].userData.size || V3(0.06, 0.15, w.len);
    const half = size.z / 2;
    // anchors live inside the weapon's spin group so they ride the right-hand bone
    const holder = this.guns[this.wi];
    const spin = holder.userData.spin;
    spin.add(this.muzzleAnchor, this.muzzleLight, this.magGroup);
    this.muzzleAnchor.position.set(0, size.y * 0.18, -half - 0.02);
    this.muzzleLight.position.copy(this.muzzleAnchor.position);
    this.magGroup.position.set(0, -size.y * 0.45, half * 0.18);
    if (this.sight) { spin.add(this.sight); this.sight.position.set(0, size.y / 2 - 0.004, half * 0.12); }
    // grip anchors on THIS weapon (gun space: centred, muzzle -Z)
    const fam = w.id === 'pistol' ? 'pistol' : w.rocket ? 'rocket' : 'rifle';
    const grip = {
      rifle: { R: [0.006, -size.y * 0.34, half * 0.35], L: [0.012, -size.y * 0.18, -half * 0.64] },
      pistol: { R: [0, -size.y * 0.3, half * 0.05], L: [0, -size.y * 0.16, -half * 0.1] },
      rocket: { R: [0, -size.y * 0.3, half * 0.55], L: [0.03, -size.y * 0.3, -half * 0.55] },
    }[fam];
    this.gripR = grip.R; this.gripL = grip.L;
    this.oneHanded = fam === 'pistol';
    // capsule fallback hands: only visible while the rigged arms are missing
    this.handR.visible = !this.armsRoot;
    this.handL.visible = !this.armsRoot && w.id !== 'pistol';
    if (!this.armsRoot) {
      this.handR.position.set(0, -size.y * 0.3, half * 0.38);
      this.handL.position.set(0, -size.y * 0.16, -half * 0.46);
      return;
    }
    if (this.bones) this._seatWeapon();
  }

  /** Rigged arms (uploaded GLB): bake the author's held pose once, then drive the bones procedurally. */
  _buildArms(g) {
    const scene = g.scene;
    scene.traverse((o) => {
      if (o.isSkinnedMesh || o.isMesh) {
        o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; // phone-friendly: no viewmodel culling/shadows
      }
    });
    this.armsRoot = scene;
    this.gunGroup.add(scene);
    // the author's held-weapon pose is baked into the GLB node defaults — that IS our base pose
    scene.updateMatrixWorld(true);
    this.armBase = new Map();
    scene.traverse((o) => { if (o.isBone) this.armBase.set(o, { p: o.position.clone(), q: o.quaternion.clone() }); });
    const byPrefix = (p) => { let r = null; scene.traverse((o) => { if (!r && o.name.startsWith(p + '_')) r = o; }); return r; };
    this.bones = {
      L: { shoulder: byPrefix('j00'), upper: byPrefix('j01'), fore: byPrefix('j02'), palm: byPrefix('j13') },
      R: { shoulder: byPrefix('j20'), upper: byPrefix('j21'), fore: byPrefix('j22'), palm: byPrefix('j33') },
    };
    this.gripData = (g.asset && g.asset.extras && g.asset.extras.grip) || null;
    // slide the support-side shoulder forward so the left arm naturally covers the guard
    const Ls = this.bones.L.shoulder;
    if (Ls && this.armBase.get(Ls)) {
      this.armBase.get(Ls).p.add(V3(0.09, -0.03, -0.44));
      Ls.position.copy(this.armBase.get(Ls).p);
    }
    this.handR.visible = false;
    this.handL.visible = false;
    this._poseWeapon();
  }

  /** Seat the current weapon into the right palm bone; park the arms so that palm hugs the grip. */
  _seatWeapon() {
    const palm = this.bones && this.bones.R && this.bones.R.palm;
    const holder = this.guns[this.wi];
    if (!palm || !this.gripData || !holder.userData.size) return;
    this.gunGroup.updateWorldMatrix(true, false);
    const scale = this.gunGroup.scale.x; // the arms inherit this uniformly
    const palmGG = V3(this.gripData.right.pos[0], this.gripData.right.pos[1], this.gripData.right.pos[2]); // arms space
    // palm_gunGroup = scale * (armsRootPos + palmArms) = gripR  =>  armsRootPos = gripR/scale - palmArms
    this.armsRoot.position.set(
      this.gripR[0] / scale - palmGG.x,
      this.gripR[1] / scale - palmGG.y,
      this.gripR[2] / scale - palmGG.z
    );
    this.armsRoot.updateWorldMatrix(true, true);
    // weapon hangs off the palm bone, oriented with the viewmodel axes
    palm.add(holder); // the gun rides the right-hand bone (recoil kicks and reload moves carry it)
    palm.updateWorldMatrix(false, false);
    const m = palm.matrixWorld.clone().invert().multiply(this.gunGroup.matrixWorld)
      .multiply(new THREE.Matrix4().makeTranslation(this.gripR[0], this.gripR[1], this.gripR[2]));
    m.decompose(holder.position, holder.quaternion, holder.scale);
    holder.updateMatrixWorld(true);
  }

  /** Procedural arm animation: left-hand IK onto the weapon, recoil kick, idle breathing, reload reach. */
  _animateArms(dt, t) {
    if (!this.armsRoot || !this.bones || !this.armBase) return;
    const { L, R } = this.bones;
    if (!L.upper || !R.upper || !this.gripData) return;
    for (const b of [L.shoulder, L.upper, L.fore, L.palm, R.shoulder, R.upper, R.fore, R.palm]) {
      const base = this.armBase.get(b);
      if (base) { b.position.copy(base.p); b.quaternion.copy(base.q); }
    }
    this.armsRoot.updateWorldMatrix(true, true);
    this.gunGroup.updateWorldMatrix(true, false);

    // ---- support-hand target: handguard, the mag during reload, or off-frame for one-handed guns ----
    // gripL is in GUN space; the gun origin sits at gripR in gunGroup space, so convert first
    const Lgg = [this.gripR[0] + this.gripL[0], this.gripR[1] + this.gripL[1], this.gripR[2] + this.gripL[2]];
    let target = null;
    if (this.oneHanded || this.inspectT >= 0) {
      target = V3(-0.26, -0.62, 0.28);
    } else if (this.gripL) {
      target = V3(Lgg[0], Lgg[1], Lgg[2]);
      if (this.reloadT >= 0) {
        const k = Math.min(1, this.reloadT / this.weapon.reload);
        const ss = THREE.MathUtils.smoothstep;
        const grab = Math.sin(ss(k, 0.18, 0.4) * Math.PI) - Math.sin(ss(k, 0.6, 0.82) * Math.PI);
        const mag = V3(this.gripR[0] - 0.03, this.gripR[1] - 0.13, this.gripR[2] - 0.02);
        target = target.lerp(mag, THREE.MathUtils.clamp(grab, 0, 1));
      }
    }
    if (target) this._ikArm(this.bones.L, target);
    // ---- recoil kick + idle breathing on the gun arm ----
    const rc = this.recoil;
    const X = V3(1, 0, 0), Z = V3(0, 0, 1);
    const kick = (b, ax, amt) => { if (b) b.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(ax, amt)); };
    if (R.fore) kick(R.fore, X, -rc * 0.14 + Math.sin(t * 1.3) * 0.006);
    if (R.upper) kick(R.upper, X, -rc * 0.07);
    if (R.palm) kick(R.palm, Z, rc * 0.03);
    if (L.palm) kick(L.palm, X, -0.75 + Math.sin(t * 1.3 + 0.9) * 0.005);  // fingers curl over the guard
    if (L.fore) kick(L.fore, X, Math.sin(t * 1.3 + 0.9) * 0.005);
    this.armsRoot.updateMatrixWorld(true);
  }

  /** Two-bone analytic IK: aim a wrist at a gunGroup-space target, elbow bending like the authored pose. */
  _ikArm(A, targetGG) {
    const awInv = this.armsRoot.matrixWorld.clone().invert();
    const armsFromGG = new THREE.Matrix4().multiplyMatrices(awInv, this.gunGroup.matrixWorld);
    const Sp = A.shoulder ? A.shoulder.getWorldPosition(new THREE.Vector3()).applyMatrix4(awInv)
      : A.upper.getWorldPosition(new THREE.Vector3()).applyMatrix4(awInv);
    const E0 = A.upper.getWorldPosition(new THREE.Vector3()).applyMatrix4(awInv);   // elbow pivot
    const Wr0 = A.fore.getWorldPosition(new THREE.Vector3()).applyMatrix4(awInv);   // wrist pivot
    const l1 = E0.distanceTo(Sp), l2 = Wr0.distanceTo(E0);
    const W = targetGG.clone().applyMatrix4(armsFromGG).add(V3(0, 0.01, 0.085));    // wrist sits just behind the palm grip
    const Qup0 = A.upper.getWorldQuaternion(new THREE.Quaternion());
    const Qfo0 = A.fore.getWorldQuaternion(new THREE.Quaternion());
    const Pup0 = A.upper.parent.getWorldQuaternion(new THREE.Quaternion());
    const Pfo0 = A.fore.parent.getWorldQuaternion(new THREE.Quaternion());
    const d = W.clone().sub(Sp);
    const reach = (l1 + l2) * 1.12; // slight stretch so the support hand can reach the guard
    if (d.length() > reach) d.setLength(reach);
    if (d.length() < 0.06) d.setLength(0.06);
    const dist = d.length(), dhat = d.clone().normalize();
    const e0d = E0.clone().sub(Sp);
    const pole = e0d.clone().sub(dhat.clone().multiplyScalar(e0d.dot(dhat)));
    if (pole.length() < 0.01) pole.set(0, -1, 0);
    pole.normalize();
    const a = (l1 * l1 + dist * dist - l2 * l2) / (2 * dist);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const E = Sp.clone().add(dhat.clone().multiplyScalar(a)).add(pole.clone().multiplyScalar(h));
    const qdU = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(Sp).normalize(), E.clone().sub(Sp).normalize());
    A.upper.quaternion.copy(Pup0.clone().invert().multiply(qdU.multiply(Qup0)));
    A.upper.updateMatrixWorld(true);
    const qdF = new THREE.Quaternion().setFromUnitVectors(Wr0.clone().sub(E0).normalize(), W.clone().sub(E).normalize());
    A.fore.quaternion.copy(Pfo0.clone().invert().multiply(qdF.multiply(Qfo0)));
    A.fore.updateMatrixWorld(true);
  }

  switchWeapon(i) {
    i = ((i % WEAPONS.length) + WEAPONS.length) % WEAPONS.length;
    if (!this.alive || i === this.wi) return;
    this.mags[this.wi] = this.ammo;
    this.wi = i;
    this.ammo = this.mags[i];
    this.reloadT = -1; this.inspectT = -1; this._reloadSteam = false;
    this.ads = false;
    this.switchT = 0.2;
    this.fireCooldown = 0.2;
    this._poseWeapon();
    this.ctx.audio.boltRack();
  }

  /** Viewmodel-space object -> world position, matching where it appears on screen. */
  vmToWorld(obj) {
    const p = obj.getWorldPosition(new THREE.Vector3());
    const cam = this.ctx.camera;
    const k = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(this.ctx.vmCamera.fov / 2));
    p.x *= k; p.y *= k;
    cam.updateMatrixWorld();
    return p.applyMatrix4(cam.matrixWorld);
  }

  // ---------------- input ----------------
  onKey(code, down) {
    this.keys[code] = down;
    const sx = this.ctx.game.stealth;
    if (code === 'KeyQ' && sx && this.ctx.game.mode === 'stealth') { if (down) sx.openWheel(); else sx.closeWheel(true); return; } // weapon wheel
    if (!down) return;
    if (/^Digit[1-6]$/.test(code)) this.switchWeapon(+code.slice(5) - 1);
    if (code === 'KeyQ') this.switchWeapon(this.wi + 1);
    if (code === 'KeyR') this.startReload();
    if (code === 'KeyF') this.startInspect();
    if (code === 'KeyT') this.lockOn = !this.lockOn; // lock-on assist (T on keyboard, LOCK button on phones)
    if (code === 'KeyG') this.throwGrenade();
    if (code === 'KeyC') this.crouch = !this.crouch; // crouch (Stealth Mission)
    if (code === 'KeyB' && this.ctx.game.stealth) this.ctx.game.stealth.mark();
  }

  look(dx, dy) {
    if (!this.alive) return;
    const sx = this.ctx.game.stealth;
    if (sx && sx.wheelOpen) { sx.wheelMove(dx, dy); return; }
    const sens = 0.0021 * (this.sens || 1) * (this.fov / CONFIG.FOV) * (this.aimSlow || 1);
    this.yaw -= dx * sens;
    this.pitch -= dy * sens;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
    this.swayX += dx * 0.00045;
    this.swayY += dy * 0.00045;
    this.swayX = THREE.MathUtils.clamp(this.swayX, -0.06, 0.06);
    this.swayY = THREE.MathUtils.clamp(this.swayY, -0.06, 0.06);
  }

  get forward() {
    return new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
  }

  startReload() {
    if (this.reloadT >= 0 || this.inspectT >= 0 || !this.alive) return;
    if (this.ammo >= this.weapon.mag) return;
    this.ads = false;
    this.reloadT = 0;
    this.ctx.audio.reload(this.weapon.rocket ? 'rocket' : this.weapon.id);
  }

  startInspect() {
    if (this.inspectT >= 0 || this.reloadT >= 0 || !this.alive) return;
    this.inspectT = 0;
  }

  // ---------------- grenades ----------------
  throwGrenade() {
    if (!this.alive || this.grenades <= 0) return;
    this.grenades--;
    const mesh = new THREE.Group();
    load('weapons/k-weapon-grenade').then((g) => {
      const m = g.scene.clone(true);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      m.scale.multiplyScalar(0.3 / Math.max(size.x, size.y, size.z));
      mesh.add(m);
    });
    const spawn = this.eyePos().addScaledVector(this.forward, 0.5);
    mesh.position.copy(spawn);
    this.ctx.scene.add(mesh);
    const vel = this.forward.clone().multiplyScalar(17).add(V3(0, 4.2, 0)).addScaledVector(this.vel, 0.5);
    this.grenadesLive.push({
      mesh, vel, stuck: false, fuse: 0, beeps: 0, spin: Math.random() * 6,
    });
    this.ctx.audio.pinPull();
    this.ctx.audio.throwWhoosh();
  }

  _updateGrenades(dt) {
    const world = this.ctx.world;
    for (let i = this.grenadesLive.length - 1; i >= 0; i--) {
      const g = this.grenadesLive[i];
      g.fuse += dt;
      if (!g.stuck) {
        g.vel.y -= CONFIG.GRAVITY * dt;
        const step = g.vel.clone().multiplyScalar(dt);
        const next = g.mesh.position.clone().add(step);
        // stick to any collider
        let stuck = false;
        for (const c of world.colliders) {
          if (c.gone) continue;
          if (next.x > c.min.x - 0.08 && next.x < c.max.x + 0.08 &&
              next.y > c.min.y - 0.08 && next.y < c.max.y + 0.08 &&
              next.z > c.min.z - 0.08 && next.z < c.max.z + 0.08) {
            // pull back to surface
            stuck = true;
            break;
          }
        }
        if (stuck) {
          g.stuck = true;
          g.vel.set(0, 0, 0);
          this.ctx.fx.impact(g.mesh.position, V3(0, 1, 0), 0xffc46a);
        } else {
          g.mesh.position.copy(next);
          g.spin += dt * 9;
          g.mesh.rotation.x = g.spin;
          g.mesh.rotation.z = g.spin * 0.6;
        }
      }
      // beeps at 0.2 / 0.6 / 1.0
      const beepTimes = [0.2, 0.6, 1.0];
      while (g.beeps < 3 && g.fuse > beepTimes[g.beeps]) {
        g.beeps++;
      }
      if (g.fuse >= CONFIG.GRENADE_FUSE) {
        this.ctx.game.explodeGrenade(g.mesh.position.clone());
        this.ctx.scene.remove(g.mesh);
        this.grenadesLive.splice(i, 1);
      }
    }
  }

  // ---------------- combat ----------------
  eyePos() {
    return V3(this.pos.x, this.pos.y + CONFIG.EYE_HEIGHT - 0.6 * this.crouchK, this.pos.z);
  }

  fire() {
    if (!this.alive || this.fireCooldown > 0 || this.reloadT >= 0 || this.inspectT >= 0) return;
    if (this.ammo <= 0) {
      this.fireCooldown = 0.25;
      this.ctx.audio.dryFire();
      this.startReload();
      return;
    }
    const w = this.weapon;
    this.ammo--;
    if (this.ammo <= 0) this._autoRel = 0.35; // empty: reload by itself (phones have no reload button)
    this.fireCooldown = w.interval;
    this.tap = 0;
    const muzzleWorld = this.vmToWorld(this.muzzleAnchor);
    const spread = w.spread * (this.ads ? 0.35 : 1);
    for (let n = 0; n < w.pellets; n++) {
      // fly from the eye so shots land on the crosshair
      const dir = this.forward;
      if (this.assistAim && this.assistAim.alive) { // touch aim assist: pull the shot toward a target that is nearly on the crosshair
        const a = this.assistAim, e = this.eyePos(), c = a.chestPos, h = a.eyePos;
        const to = V3(c.x + (h.x - c.x) * 0.35 - e.x, c.y + (h.y - c.y) * 0.35 - e.y, c.z + (h.z - c.z) * 0.35 - e.z).normalize();
        dir.lerp(to, 0.65);
      }
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread;
      dir.z += (Math.random() - 0.5) * spread;
      const b = this.ctx.fx.boltSystem.spawn(this.eyePos(), dir.normalize(), 'player', w.speed, w.rocket ? 3 : CONFIG.BOLT_LIFE, 0);
      if (b) { b.dmg = w.dmg; b.headDmg = w.head; b.rocket = !!w.rocket; }
    }
    const sil = this.silenced;
    if (!sil) this.ctx.fx.muzzle(muzzleWorld, this.forward, 0xffc46a);
    this.muzzleLight.intensity = sil ? 0.4 : 5;
    this.recoil = Math.min(1.6, this.recoil + w.kick);
    this.recoilPitch += (0.011 + Math.random() * 0.004) * w.kick;
    if (sil) this.ctx.audio.gun(w.id, { vol: 0.22, far: true }); else this.ctx.audio.gun(w.rocket ? 'rocket' : w.id);
    this.ctx.game.onPlayerShot();
  }

  takeDamage(dmg, fromPos, travelDir) {
    if (!this.alive) return;
    this.hp -= dmg;
    // direction the damage came from, relative to where you are looking
    let ax = 0, az = 0;
    if (travelDir) { ax = -travelDir.x; az = -travelDir.z; }
    else if (fromPos && fromPos !== this.pos) { ax = fromPos.x - this.pos.x; az = fromPos.z - this.pos.z; }
    if (ax || az) {
      const f = this.forward;
      showDamageDir(Math.atan2(ax * -f.z + az * f.x, ax * f.x + az * f.z));
    }
    this.lastDamageT = 0;
    const dom = this.ctx.dom;
    dom.dmgVignette.style.transition = 'none';
    dom.dmgVignette.style.opacity = String(Math.min(0.85, 0.3 + (1 - this.hp / 100) * 0.5));
    requestAnimationFrame(() => {
      dom.dmgVignette.style.transition = 'opacity .45s ease-out';
      dom.dmgVignette.style.opacity = String(Math.max(0, (1 - this.hp / 100) * 0.25));
    });
    this.shake = Math.min(1, this.shake + 0.25);
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.ctx.game.onPlayerDeath();
    }
  }

  // ---------------- physics ----------------
  _aabbOverlap(c, px, py, pz) {
    return (
      px + CONFIG.PLAYER_HALF > c.min.x && px - CONFIG.PLAYER_HALF < c.max.x &&
      py + CONFIG.PLAYER_HEIGHT > c.min.y && py < c.max.y &&
      pz + CONFIG.PLAYER_HALF > c.min.z && pz - CONFIG.PLAYER_HALF < c.max.z
    );
  }

  _headroomFree(px, py, pz) {
    for (const c of this.ctx.world.colliders) {
      if (c.gone) continue;
      if (this._aabbOverlap(c, px, py, pz)) return false;
    }
    return true;
  }

  _resolveAxis(axis) {
    const p = this.pos;
    for (const c of this.ctx.world.colliders) {
      if (c.gone) continue;
      if (!this._aabbOverlap(c, p.x, p.y, p.z)) continue;
      // try step-up
      const stepH = c.max.y - p.y;
      if (stepH > 0 && stepH <= 0.62 && this.vel.y <= 0.01 && this._headroomFree(p.x, c.max.y + 0.01, p.z)) {
        p.y = c.max.y + 0.001;
        this.grounded = true;
        this.vel.y = 0;
        continue;
      }
      if (axis === 'x') {
        if (this.vel.x > 0) p.x = c.min.x - CONFIG.PLAYER_HALF - 0.001;
        else if (this.vel.x < 0) p.x = c.max.x + CONFIG.PLAYER_HALF + 0.001;
        this.vel.x = 0;
      } else if (axis === 'z') {
        if (this.vel.z > 0) p.z = c.min.z - CONFIG.PLAYER_HALF - 0.001;
        else if (this.vel.z < 0) p.z = c.max.z + CONFIG.PLAYER_HALF + 0.001;
        this.vel.z = 0;
      } else {
        if (this.vel.y <= 0) {
          p.y = c.max.y + 0.001;
          this.vel.y = 0;
          this.grounded = true;
        } else {
          p.y = c.min.y - CONFIG.PLAYER_HEIGHT - 0.001;
          this.vel.y = 0;
        }
      }
    }
  }

  /** Stealth Mission: the pistol and the rifle (sniper) are silenced */
  get silenced() { return this.ctx.game.mode === 'stealth' && (this.weapon.id === 'sniper' || this.weapon.id === 'pistol'); }

  update(dt, t) {
    this.crouchK += ((this.crouch && this.ctx.game.mode === 'stealth' ? 1 : 0) - this.crouchK) * Math.min(1, dt * 10);
    if (this._autoRel > 0) { this._autoRel -= dt; if (this._autoRel <= 0 && this.ammo <= 0) this.startReload(); }
    const world = this.ctx.world;
    const keys = this.keys;

    if (this.alive) {
      // ---- movement input (keyboard booleans or analog touch vector) ----
      const tm = this.touchMove;
      const f = tm ? THREE.MathUtils.clamp(tm.y, -1, 1) : (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
      const s = tm ? THREE.MathUtils.clamp(tm.x, -1, 1) : (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
      const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
      let wishX = (-sinY * f + cosY * s);
      let wishZ = (-cosY * f - sinY * s);
      const wl = Math.hypot(wishX, wishZ);
      if (wl > 1) { wishX /= wl; wishZ /= wl; }   // cap diagonals, keep analog magnitude

      const accel = this.grounded ? CONFIG.ACCEL_GROUND : CONFIG.ACCEL_AIR;
      if (this.grounded) {
        // friction
        const fr = Math.exp(-CONFIG.FRICTION * dt);
        this.vel.x *= fr; this.vel.z *= fr;
      }
      const speedCap = CONFIG.MOVE_SPEED * (this.ctx.game.mode === 'stealth' ? (this.crouch ? 0.38 : 0.62) : 1);
      this.vel.x += wishX * accel * dt;
      this.vel.z += wishZ * accel * dt;
      const hSpeed = Math.hypot(this.vel.x, this.vel.z);
      if (hSpeed > speedCap && wl > 0.001) {
        const k = speedCap / hSpeed;
        this.vel.x *= k; this.vel.z *= k;
      }

      // ---- jetpack ----
      const wantBoost = !!keys['Space'] && !this.grounded && this.fuel > 0 && this.ctx.game.mode !== 'stealth';
      if (wantBoost) {
        this.vel.y += CONFIG.JET_THRUST * dt;
        if (wl > 0.001) {
          this.vel.x += wishX * CONFIG.JET_LATERAL_ASSIST * dt;
          this.vel.z += wishZ * CONFIG.JET_LATERAL_ASSIST * dt;
        }
        this.vel.y = Math.min(this.vel.y, 13.5);
        this.fuel -= dt;
        if (this.fuel <= 0) {
          this.fuel = 0;
          if (!this.sputtered) {
            this.sputtered = true;
            this.ctx.audio.sputter();
          }
        }
      }
      this.boosting = wantBoost && this.fuel > 0;

      // jump edge
      if (keys['Space'] && this.grounded && !this._spaceLatch) {
        this.vel.y = CONFIG.JUMP_VEL;
        this.grounded = false;
      }
      this._spaceLatch = !!keys['Space'];

      // recharge on ground
      if (this.grounded) {
        this.fuel = Math.min(CONFIG.JET_MAX_FUEL, this.fuel + CONFIG.JET_RECHARGE_RATE * dt);
        if (this.fuel > 1.0) this.sputtered = false;
      }

      // ---- integrate + collide ----
      const wasGrounded = this.grounded;
      const prevVy = this.vel.y;
      this.grounded = false;

      if (this.climbing) { // on a ladder: the climb code owns position, no gravity or sliding
        this.vel.set(0, 0, 0); this.grounded = true;
      } else {
      this.pos.x += this.vel.x * dt;
      this._resolveAxis('x');
      this.pos.z += this.vel.z * dt;
      this._resolveAxis('z');
      this.vel.y -= CONFIG.GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      this._resolveAxis('y');
      }

      if (!this.grounded) {
        // snap check (walking down small steps)
        const g = world.groundTop(this.pos.x, this.pos.z, this.pos.y + 0.05);
        if (g !== -Infinity && this.pos.y - g < 0.12 && this.vel.y <= 0) {
          this.pos.y = g + 0.001;
          this.vel.y = 0;
          this.grounded = true;
        }
      }

      // landing
      if (this.grounded && !wasGrounded) {
        this.landDip = Math.min(0.14, Math.abs(prevVy) * 0.014);
        const onGlass = this._onGlass();
        this.ctx.audio.footstep(onGlass, Math.min(1, Math.abs(prevVy) / 9));
      }

      // footsteps
      if (this.grounded && hSpeed > 1.5) {
        this.stepDist += hSpeed * dt;
        if (this.stepDist > 2.6) {
          this.stepDist = 0;
          this.ctx.audio.footstep(this._onGlass(), 0.7);
        }
      }

      // canyon fall
      if (this.pos.y < CONFIG.CANYON_KILL_Y && this.alive) {
        this.takeDamage(999, this.pos);
      }

      // regen
      this.lastDamageT += dt;
      if (this.lastDamageT > CONFIG.REGEN_DELAY && this.hp < CONFIG.PLAYER_HP) {
        this.hp = Math.min(CONFIG.PLAYER_HP, this.hp + CONFIG.REGEN_RATE * dt);
      }

      // ---- firing ----
      this.fireCooldown -= dt;
      this.tap = Math.max(0, (this.tap || 0) - dt);
      if (this.mouseDown || this.tap > 0) this.fire();

      // ---- reload / inspect timelines ----
      if (this.reloadT >= 0) {
        this.reloadT += dt;
        if (this.reloadT > this.weapon.reload * 0.55 && !this._reloadSteam) {
          this._reloadSteam = true;
          this.ctx.audio.magIn();
        }
        if (this.reloadT >= this.weapon.reload) {
          if (!this.ctx.audio._realReload) this.ctx.audio.boltRack();
          this.reloadT = -1;
          this._reloadSteam = false;
          this.ammo = this.weapon.mag;
        }
      }
      if (this.inspectT >= 0) {
        this.inspectT += dt;
        const T = 1.5;
        if (this.inspectT > 0.4 && !this._inspSteam1) {
          this._inspSteam1 = true;
          this.ctx.fx.steam(this.vmToWorld(this.magGroup), 6, 0.1);
          this.ctx.audio.steam(0.7);
        }
        if (this.inspectT > 0.95 && !this._inspSteam2) {
          this._inspSteam2 = true;
          this.ctx.fx.steam(this.vmToWorld(this.magGroup), 6, 0.1);
        }
        if (this.inspectT >= T) this.inspectT = -1;
      }
      this._updateGrenades(dt);
    }

    this._updateViewmodel(dt, t);
    this._updateCamera(dt, t);
  }

  _onGlass() {
    for (const c of this.ctx.world.colliders) {
      if (c.gone || !c.glass) continue;
      if (this.pos.x + 0.3 > c.min.x && this.pos.x - 0.3 < c.max.x &&
          this.pos.z + 0.3 > c.min.z && this.pos.z - 0.3 < c.max.z &&
          Math.abs(this.pos.y - c.max.y) < 0.15) return true;
    }
    return false;
  }

  _updateViewmodel(dt, t) {
    const rig = this.rig, gun = this.gunGroup;

    // spring sway back
    this.swayX += -this.swayX * Math.min(1, dt * 8);
    this.swayY += -this.swayY * Math.min(1, dt * 8);

    // walk bob
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    const speedK = this.grounded ? Math.min(1, hSpeed / CONFIG.MOVE_SPEED) : 0;
    this.walkCycle += dt * (4 + hSpeed * 1.05);
    const bobY = Math.sin(this.walkCycle * 2) * 0.011 * speedK;
    const bobX = Math.sin(this.walkCycle) * 0.007 * speedK;

    // recoil spring
    this.recoil += -this.recoil * Math.min(1, dt * 16);
    this.recoilPitch += -this.recoilPitch * Math.min(1, dt * 13);
    this.landDip += -this.landDip * Math.min(1, dt * 7);

    // base + offsets
    this.switchT = Math.max(0, this.switchT - dt);
    this.adsK += ((this.ads && this.alive ? 1 : 0) - this.adsK) * Math.min(1, dt * 24);
    const hip = 1 - this.adsK;
    const size = this.guns[this.wi].userData.size;
    const sightOn = !!(this.ctx.bodycam && this.ctx.bodycam.on) && !this.weapon.scope && !this.weapon.rocket;
    if (this.sight) this.sight.visible = sightOn;
    let px = (0.17 + bobX - this.swayX * 0.7) * hip;
    let py = -0.13 * hip - ((size ? size.y : 0.15) * 0.55 + 0.04 + (sightOn ? -0.04 : 0)) * this.adsK - this.switchT * 0.9 + bobY * hip + this.swayY * 0.6 - this.landDip * 0.5 + (this.grounded ? 0 : THREE.MathUtils.clamp(-this.vel.y * 0.006, -0.05, 0.05));
    let pz = -0.55 + this.recoil * 0.055;
    let rx = this.recoil * 0.1 + this.swayY * 0.5;
    let ry = (0.04 - this.swayX * 0.8 + this.recoil * 0.02 * Math.sin(this.walkCycle * 0.37 + this.wi)) * hip;
    let rz = 0;

    // reload anim: tilt and lower, mag out, mag in, then a snap forward to charge
    if (this.reloadT >= 0) {
      const k = Math.min(1, this.reloadT / this.weapon.reload);
      const ss = THREE.MathUtils.smoothstep;
      const down = ss(k, 0, 0.22) - ss(k, 0.78, 0.95);   // gun drops away and tilts
      const magOut = Math.sin(ss(k, 0.2, 0.45) * Math.PI);  // yank down
      const magIn = Math.sin(ss(k, 0.5, 0.72) * Math.PI);   // push up
      const charge = Math.sin(ss(k, 0.82, 0.97) * Math.PI); // pull-back snap
      rx -= down * 0.45;
      rz += down * 0.5;
      py -= down * 0.07 + magOut * 0.02 - magIn * 0.015;
      px -= down * 0.03;
      pz += charge * 0.04 - magIn * 0.012;
      ry += magOut * 0.05 - magIn * 0.04;
      rx += charge * 0.08;
    } else if (this.inspectT >= 0) {
      const k = this.inspectT / 1.5;
      const flip = THREE.MathUtils.smoothstep(k, 0.05, 0.55) - THREE.MathUtils.smoothstep(k, 0.6, 1.0);
      const wave = Math.sin(flip * Math.PI);
      const spinG = this.guns[this.wi].userData.spin;
      if (spinG) spinG.rotation.z = flip * Math.PI * 2;   // full horizontal flip — the gun spins in the hand
      rx -= wave * 0.35;
      py += wave * 0.05;
      px -= wave * 0.06;
      ry += wave * 0.3;
    } else {
      const spinG = this.guns[this.wi].userData.spin;
      if (spinG) spinG.rotation.z = 0;
    }

    // jetpack sway
    if (this.boosting) {
      rz += THREE.MathUtils.clamp(this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw), -6, 6) * 0.006;
      py -= 0.012;
    }

    rig.position.set(px, py, pz);
    rig.rotation.set(rx, ry, rz);
    this._animateArms(dt, t);   // rigged arms: IK support hand, recoil kick, idle breathing
    const scoped = !!this.weapon.scope && this.adsK > 0.85;
    rig.visible = this.alive && !scoped && !(this.ctx.game && this.ctx.game.demoMode);
    document.body.classList.toggle('scoped', scoped && this.ctx.game.state === 'live');

    // muzzle light decay
    this.muzzleLight.intensity += -this.muzzleLight.intensity * Math.min(1, dt * 22);

    // jet cones + particles
    const showFlames = this.boosting && this.alive;
    for (const c of this.jetCones) {
      c.visible = showFlames;
      if (showFlames) {
        c.scale.y = 0.75 + Math.random() * 0.5;
        c.material.opacity = 0.4 + Math.random() * 0.25;
      }
    }
    const dom = this.ctx.dom;
    dom.boostVignette.style.opacity = showFlames ? '1' : '0';

    if (showFlames && Math.random() < 0.75) {
      // world-space teal trail below/behind the player
      const back = this.forward.clone().multiplyScalar(-0.8);
      this.ctx.fx.jetFlame(
        V3(this.pos.x + back.x, this.pos.y + 0.35, this.pos.z + back.z),
        V3(0, -1, 0), COLORS.tealHot, 1.35
      );
    }
    if (this.jetHandle && !showFlames) {
      this.jetHandle.stop();
      this.jetHandle = null;
    }
    if (showFlames && !this.jetHandle) {
      this.jetHandle = this.ctx.audio.startJet('teal');
    }
  }

  _updateCamera(dt, t) {
    if (this.ctx.game && this.ctx.game.demoMode) return; // demo fly-cam owns the camera
    const cam = this.ctx.camera;
    // shake
    this.shake += -this.shake * Math.min(1, dt * 5);
    const sh = this.shake * this.shake;
    const bobY = this.alive ? Math.sin(this.walkCycle * 2) * 0.02 * (this.grounded ? Math.min(1, Math.hypot(this.vel.x, this.vel.z) / CONFIG.MOVE_SPEED) : 0) : 0;

    let ex = this.pos.x, ey = this.pos.y + CONFIG.EYE_HEIGHT - 0.6 * this.crouchK + bobY - this.landDip, ez = this.pos.z;
    if (!this.alive) {
      // death tumble: settle toward ground
      ey = this.pos.y + 0.5;
    }
    cam.position.set(
      ex + (Math.random() - 0.5) * sh * 0.12,
      ey + (Math.random() - 0.5) * sh * 0.12,
      ez + (Math.random() - 0.5) * sh * 0.12
    );
    const roll = (this.grounded ? -this.vel.dot(V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))) * 0.0035 : 0)
      + (this.alive ? 0 : 0.55);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch + this.recoilPitch, this.yaw, roll);

    // FOV
    const targetFov = this.ads ? this.weapon.zoom : this.boosting ? CONFIG.FOV_BOOST : CONFIG.FOV;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 12);
    if (Math.abs(cam.fov - this.fov) > 0.05) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  reset(x, z, yaw) {
    this.pos.set(x, 0.01, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.alive = true;
    this.hp = CONFIG.PLAYER_HP;
    this.fuel = CONFIG.JET_MAX_FUEL;
    this.wi = getStartWeapon();
    this.mags = WEAPONS.map((w) => w.mag);
    this.ammo = this.weapon.mag;
    this.ads = false; this.adsK = 0; this.switchT = 0;
    this._poseWeapon();
    this.grenades = CONFIG.GRENADES;
    this.reloadT = -1;
    this.inspectT = -1;
    this.recoil = 0;
    this.recoilPitch = 0;
    this.shake = 0;
    this.lastDamageT = 99;
    this.sputtered = false;
    for (const g of this.grenadesLive) this.ctx.scene.remove(g.mesh);
    this.grenadesLive = [];
    this.ctx.dom.dmgVignette.style.opacity = '0';
  }
}
