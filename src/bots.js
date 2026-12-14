import * as THREE from 'three';
import { COLORS, CONFIG } from './config.js';
import { makeCharacter } from './models.js';
import { makeSoldier, humansReady } from './humans.js';
import { makeEnemyTag, updateTag } from './tags.js';
import { WEAPONS } from './weapons.js';
import { load } from './models.js';
import { showDamageDir } from './grade.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export const TEAMS = {
  enemy: {
    armor: 0x8b929b, dark: 0x4a4f56, accent: 0xd96f1e, visor: 0xff7a1a,
    flame: 0xff7a1a, boltColor: 0xffa63d, boltTeam: 'enemy',
  },
  ally: {
    armor: 0x6e6478, dark: 0x3c3744, accent: 0x7a4fd0, visor: 0x35e0d0,
    flame: 0x35e0d0, boltColor: 0xff5fc4, boltTeam: 'ally',
  },
};

const flameGeo = new THREE.ConeGeometry(0.09, 0.6, 8, 1, true);

// Enemy archetypes — same rig, different tint, size and stats for visual variety.
const ROLES = {
  grunt: { armor: 0xb0302a, hp: 1.0,  speed: 1.0,  scale: 1.0 },   // dark red
  heavy: { armor: 0x303038, hp: 1.4,  speed: 0.88, scale: 1.08 },  // black
  scout: { armor: 0x7a2a46, hp: 0.72, speed: 1.28, scale: 0.94 },  // maroon
};

function buildBot(teamKey, name) {
  const T = TEAMS[teamKey];
  const group = new THREE.Group();
  const n = +name.split('-')[1] || 1;
  const isEnemy = teamKey === 'enemy';
  const roleKey = isEnemy ? ['grunt', 'heavy', 'scout'][(n - 1) % 3] : 'grunt';
  const role = ROLES[roleKey];
  const who = teamKey === 'ally' ? 'soldier' : (n % 3 === 0 ? 'hazmat' : 'enemy');
  const gun = WEAPONS[[0, 1, 2, 0, 3][(n - 1) % 5]];
  // realistic armoured soldiers when their model is loaded, toon soldiers as a fallback
  const char = (humansReady() && makeSoldier({ gun, team: teamKey })) || makeCharacter(who, gun.char);
  if (char) {
    // tint the body armor per archetype so enemies read differently at a glance
    for (const key of isEnemy ? ['Enemy_Red', 'Hazmat_Main'] : []) { // allies keep their own (blue) look
      const m = char.mats[key];
      if (m && m.color) { m.color.setHex(role.armor); m.color.offsetHSL(0, 0.08, 0.02); }
    }
    if (isEnemy) group.scale.setScalar(role.scale);
    group.add(char.model);
  }

  // team marker above the head
  const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.09),
    new THREE.MeshBasicMaterial({ color: teamKey === 'ally' ? 0x35e0d0 : 0xff5a2a, toneMapped: false }));
  mark.position.y = 2.2;
  group.add(mark);

  const flameMat = new THREE.MeshBasicMaterial({ color: T.flame, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [-1, 1].map((s) => {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(s * 0.12, 0.6, -0.3);
    f.rotation.x = Math.PI;
    f.visible = false;
    group.add(f);
    return f;
  });
  // soft contact shadow + team ring on the ground so soldiers stand on the deck, not float
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 28),
    new THREE.MeshBasicMaterial({ color: teamKey === 'ally' ? 0x35e0d0 : 0xff5a2a, transparent: true, opacity: 0.55,
      depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035;
  group.add(shadow, ring);
  mark.visible = false; // no floating gem over the head
  let tag = null;
  if (isEnemy) { tag = makeEnemyTag(2.25); group.add(tag); }
  const gunId = teamKey === 'enemy' && gun.id === 'rifle' ? 'ak' : gun.id;
  return { group, char, flames, mark, ring, shadow, gunId, role, roleKey, tag };
}

const _ray = new THREE.Raycaster();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export class Bot {
  constructor(ctx, teamKey, x, y, z, name) {
    this.ctx = ctx; // { scene, world, fx, audio, game }
    this.team = teamKey;
    this.T = TEAMS[teamKey];
    this.name = name;
    this.alive = true;
    this.pos = V3(x, y, z);
    this.vel = V3(0, 0, 0);
    this.yaw = 0;
    this.aimPitch = 0;
    this.grounded = false;
    this.state = 'patrol';
    this.patrolPts = [];
    this.patrolIdx = 0;
    this.waitT = 0;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 1 + Math.random() * 2;
    this.burstLeft = 0;
    this.nextFireT = 1 + Math.random() * 1.5;
    this.losT = 0;
    this.hasLOS = false;
    this.target = null;
    this.fuel = 4;
    this.thrusting = false;
    this.walkPhase = Math.random() * 10;
    this.staggerT = 0;
    this.isPusher = false;
    this.pushPath = null;
    this.pushIdx = 0;
    this.deadT = 0;
    // tactics
    this.mode = 'attack';      // attack | cover
    this.attackT = 1 + Math.random() * 2;
    this.coverT = 0;
    this.coverPt = null;
    this.hurtT = 0;
    this.bursts = 0;
    this.reactT = 0;
    this.hadTarget = false;
    this.flanker = Math.random() < 0.5;
    // elite hunters: faster, quicker to react, always flank, close the distance and chuck extra grenades.
    // Only in the open fights (not stealth guards, not target practice).
    const gm = ctx.game && ctx.game.mode;
    this.rage = gm !== 'train';   // fights hard the instant it sees you
    this.elite = teamKey === 'enemy' && gm !== 'stealth' && gm !== 'train' && gm !== 'zom' && Math.random() < 0.4;
    if (this.elite) { this.flanker = true; this.grenades = (this.grenades || 0) + 1; }
    this.flankPt = null;
    this.flankT = 0;
    this.seeLostT = 0;
    this.grenades = teamKey === 'enemy' ? 1 + (Math.random() < 0.4 ? 1 : 0) : 0;
    this.grenT = 6 + Math.random() * 6;
    this.lastThreat = null;
    this.st = null;        // stealth state (Stealth Mission guards): { aw, sus, last, invPt, invT, look }
    this.alerted = false;
    this.markT = 0;

    const built = buildBot(teamKey, name);
    this.group = built.group;
    this.char = built.char;
    this.role = built.role; this.roleKey = built.roleKey; this.tag = built.tag;
    this.speedMul = built.role.speed;
    this.speed = (3.4 + Math.random() * 0.8) * this.speedMul;
    if (this.elite) this.speed = Math.min(5.4, this.speed * 1.28);
    this.baseSpeed = this.speed;
    this.hp = Math.round((teamKey === 'enemy' ? CONFIG.BOT_HP : CONFIG.ALLY_HP) * built.role.hp);
    this.flames = built.flames;
    this.mark = built.mark;
    this.ring = built.ring;
    this.shadow = built.shadow;
    this.gunId = built.gunId;
    this.stepT = Math.random() * 0.4;
    this.anim = 'Idle';
    ctx.scene.add(this.group);
    this.group.position.copy(this.pos);
  }

  get eyePos() { return _v1.set(this.pos.x, this.pos.y + 1.62, this.pos.z); }
  get chestPos() { return _v2.set(this.pos.x, this.pos.y + 1.15, this.pos.z); }

  hitSpheres() {
    return [
      { c: { x: this.pos.x, y: this.pos.y + 1.66, z: this.pos.z }, r: 0.23, head: true },
      { c: { x: this.pos.x, y: this.pos.y + 1.1, z: this.pos.z }, r: 0.45, head: false },
      { c: { x: this.pos.x, y: this.pos.y + 0.45, z: this.pos.z }, r: 0.38, head: false },
    ];
  }

  takeDamage(dmg, hitPos, fromPlayer, head, kickDir, killer) {
    if (!this.alive) return;
    if (this.dormant) this.ctx.game.burst(this);
    if (this.st && !this.alerted && this.hp - dmg > 0) this.setAlert();
    this.hp -= dmg;
    this.hurtT = 1.5;
    this.ctx.fx.impact(hitPos, V3(0, 0.4, 0.9).normalize(), this.T.accent);
    // heavy hits stagger: flinch animation + shove, brief fire pause
    if (this.hp > 0 && dmg >= 24 && Math.random() < 0.5) {
      const a = this.char?.actions.HitReact;
      if (a) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = false; this.staggerT = 0.4; this._play('HitReact'); }
      if (kickDir) { this.vel.x += kickDir.x * 1.4; this.vel.z += kickDir.z * 1.4; }
      this.reactT = Math.max(this.reactT, 0.3);
    }
    if (this.hp <= 0) this.die(fromPlayer, kickDir, killer);
  }

  die(fromPlayer, kickDir, killer) {
    if (!this.alive) return;
    this.alive = false;
    this.killer = killer || null; this.killedByPlayer = !!fromPlayer; // for the kill feed
    this.deadT = 0;
    this.ctx.fx.killEffect(this.chestPos.clone());
    this.ctx.fx.bloodPool({ x: this.pos.x, z: this.pos.z, ground: this.pos.y });
    if (this.laser) { this.ctx.scene.remove(this.laser); this.laser.geometry.dispose(); this.laser = null; }
    if (this.glint) this.glint.visible = false;
    if (this.st && this.ctx.game.stealth) this.ctx.game.stealth.bodies.push({ x: this.pos.x, z: this.pos.z, t: 45 });
    this._startDeath();
    this.ctx.game.onBotDeath(this, fromPlayer, false, killer);
  }

  _play(name) {
    const c = this.char;
    if (!c || this.anim === name || !c.actions[name]) return;
    if (c.actions[this.anim] && c.actions[this.anim] === c.actions[name]) { this.anim = name; c.onPlay?.(name); return; } // alias of the same clip
    c.actions[this.anim]?.fadeOut(0.15);
    c.actions[name].reset().fadeIn(0.15).play();
    this.anim = name;
    c.onPlay?.(name);
  }

  _startDeath() {
    if (this.tag) this.tag.visible = false;
    this.mark.visible = false;
    this.ring.visible = false;
    for (const f of this.flames) f.visible = false;
    const a = this.char?.actions.Death;
    if (a) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    this._play('Death');
  }

  _updateDeath(dt) {
    this.deadT += dt;
    this.char?.mixer.update(dt);
    this.char?.headBone?.scale.setScalar(0.72);
    this.char?.post?.(dt);
    // drop to the floor if killed mid-air
    const g = this.ctx.world.groundTop(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (g === -Infinity || this.pos.y > g) {
      this.vel.y -= CONFIG.GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      if (g !== -Infinity && this.pos.y < g) this.pos.y = g;
      this.group.position.copy(this.pos);
    }
    if (this.deadT > 3.5) this.ctx.game.removeBot(this);
  }

  _canSee(targetPos) {
    const eye = V3(this.pos.x, this.pos.y + 1.6, this.pos.z);
    const dir = targetPos.clone().sub(eye);
    const dist = dir.length();
    if (dist < 0.5) return true;
    dir.normalize();
    _ray.set(eye, dir);
    _ray.far = dist - 0.4;
    const hits = _ray.intersectObjects(this.ctx.world.losMeshes, false);
    return hits.length === 0;
  }

  _pickTarget() {
    const game = this.ctx.game;
    const cands = [];
    const ffa = game.mode === 'ffa';
    if (this.passive) return null;
    if (this.team === 'enemy') {
      const pl = this.ctx.player;
      if (pl.alive && game.state === 'live') cands.push({ pos: pl.eyePos().clone(), obj: pl, isPlayer: true });
      if (ffa) {
        for (const b of game.bots) if (b.alive && b !== this) cands.push({ pos: b.chestPos.clone(), obj: b, isPlayer: false });
      } else {
        for (const b of game.bots) if (b.alive && b.team === 'ally') cands.push({ pos: b.chestPos.clone(), obj: b, isPlayer: false });
      }
    } else {
      for (const b of game.bots) if (b.alive && b.team === 'enemy') cands.push({ pos: b.chestPos.clone(), obj: b, isPlayer: false });
    }
    let best = null, bestD = Infinity;
    for (const c of cands) {
      const d = this.pos.distanceTo(c.pos);
      if (d < bestD && d < 55 && this._canSee(c.pos)) { best = c; bestD = d; }
    }
    return best;
  }

  _fireAt(targetPos, isPlayerTarget, dt) {
    this.nextFireT -= dt;
    if (this.nextFireT > 0) return;
    if (this.burstLeft <= 0) {
      if (this.rage) { this.burstLeft = 5 + (Math.random() * 5 | 0); }
      else { this.burstLeft = 3; this.nextFireT = 1.1 + Math.random() * 0.9; return; }
    }
    this.nextFireT = this.rage ? 0.1 : 0.11;
    this.burstLeft--;
    if (this.burstLeft === 0) { this.nextFireT = this.rage ? 0.2 + Math.random() * 0.35 : 1.2 + Math.random() * 1.0; this.bursts++; }

    const muzzleWorld = new THREE.Vector3();
    muzzleWorld.set(this.pos.x + Math.sin(this.yaw) * 0.75, this.pos.y + 1.1, this.pos.z + Math.cos(this.yaw) * 0.75);

    const dist = muzzleWorld.distanceTo(targetPos);
    const err = (0.016 + dist * 0.00075) * (isPlayerTarget ? 1 : 0.85);
    const dir = targetPos.clone().sub(muzzleWorld).normalize();
    dir.x += (Math.random() - 0.5) * err * 2;
    dir.y += (Math.random() - 0.5) * err * 2;
    dir.z += (Math.random() - 0.5) * err * 2;
    dir.normalize();

    const bolt = this.ctx.fx.boltSystem.spawn(muzzleWorld, dir, this.T.boltTeam, 120, 1.6, 0);
    if (bolt) bolt.shooter = this;
    this.ctx.fx.muzzle(muzzleWorld, dir, this.T.boltColor);
    const { pan, vol } = this.ctx.game.spatial(muzzleWorld);
    this.ctx.audio.gun(this.gunId, { pan, vol, far: true });
  }

  /** True if nothing solid is between a and b (chest height). */
  _clear(a, b) {
    const dir = b.clone().sub(a);
    const dist = dir.length();
    if (dist < 0.1) return true;
    _ray.set(a, dir.normalize());
    _ray.far = dist;
    return _ray.intersectObjects(this.ctx.world.losMeshes, false).length === 0;
  }

  _solidAt(x, y, z) {
    for (const c of this.ctx.world.colliders) {
      if (c.gone || c.deck || c.glass) continue;
      if (x > c.min.x - 0.35 && x < c.max.x + 0.35 && z > c.min.z - 0.35 && z < c.max.z + 0.35 && y + 1 > c.min.y && y + 0.3 < c.max.y) return true;
    }
    return false;
  }

  /** Find a spot beside nearby solid cover that hides us from the threat. */
  _findCover(threat) {
    const world = this.ctx.world;
    const cands = [];
    for (const c of world.colliders) {
      if (c.gone || c.deck || c.glass || c.glassPanel || c.dynamic) continue;
      if (c.max.y < this.pos.y + 1.3 || c.min.y > this.pos.y + 0.6) continue;
      const cx = (c.min.x + c.max.x) / 2, cz = (c.min.z + c.max.z) / 2;
      const dBot = Math.hypot(cx - this.pos.x, cz - this.pos.z);
      if (dBot > 22) continue;
      let ax = cx - threat.x, az = cz - threat.z;
      const al = Math.hypot(ax, az) || 1;
      ax /= al; az /= al;
      const half = Math.abs(ax) * (c.max.x - c.min.x) / 2 + Math.abs(az) * (c.max.z - c.min.z) / 2;
      cands.push({ x: cx + ax * (half + 1.0), z: cz + az * (half + 1.0), d: dBot });
    }
    cands.sort((p, q) => p.d - q.d);
    const th = threat.clone(); th.y = Math.max(threat.y, this.pos.y + 1.2);
    for (const p of cands.slice(0, 6)) {
      const g = world.groundTop(p.x, p.z, this.pos.y + 1.2);
      if (g === -Infinity || Math.abs(g - this.pos.y) > 0.7) continue;
      if (this._solidAt(p.x, g, p.z)) continue;
      const head = V3(p.x, g + 1.5, p.z);
      if (this._clear(th, head)) continue;                       // threat could still see us there
      if (!this._clear(V3(this.pos.x, this.pos.y + 1, this.pos.z), V3(p.x, g + 1, p.z))) continue; // can't walk straight there
      return V3(p.x, g, p.z);
    }
    return null;
  }

  /** A point off to the side of the threat, reachable in a straight line, to come at them from a new angle. */
  _findFlank(threat) {
    const world = this.ctx.world;
    const dx = threat.x - this.pos.x, dz = threat.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const side = Math.random() < 0.5 ? 1 : -1;
    for (const k of [1, -1]) {
      const px = threat.x + (-dz / d) * 13 * side * k - (dx / d) * 4;
      const pz = threat.z + (dx / d) * 13 * side * k - (dz / d) * 4;
      const g = world.groundTop(px, pz, this.pos.y + 1.2);
      if (g === -Infinity || Math.abs(g - this.pos.y) > 0.7 || this._solidAt(px, g, pz)) continue;
      // every few metres along the way must still be walkable ground at our level
      let ok = true;
      for (let t = 0.2; t <= 1; t += 0.2) {
        const sx = this.pos.x + (px - this.pos.x) * t, sz = this.pos.z + (pz - this.pos.z) * t;
        const gg = world.groundTop(sx, sz, this.pos.y + 1.2);
        if (gg === -Infinity || Math.abs(gg - this.pos.y) > 0.7 || this._solidAt(sx, gg, sz)) { ok = false; break; }
      }
      if (ok && this._clear(V3(this.pos.x, this.pos.y + 1, this.pos.z), V3(px, g + 1, pz))) return V3(px, g, pz);
    }
    return null;
  }

  _throwGrenade(targetPos) {
    if (this.grenades <= 0) return;
    this.grenades--;
    const from = V3(this.pos.x, this.pos.y + 1.6, this.pos.z);
    const T = 1.15 + from.distanceTo(targetPos) * 0.02;
    const g = CONFIG.GRAVITY;
    const vel = V3((targetPos.x - from.x) / T, (targetPos.y - from.y + 0.5 * g * T * T) / T, (targetPos.z - from.z) / T);
    const mesh = new THREE.Group();
    load('weapons/k-weapon-grenade').then((gl) => {
      const m = gl.scene.clone(true);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      m.scale.multiplyScalar(0.3 / Math.max(size.x, size.y, size.z));
      mesh.add(m);
    });
    mesh.position.copy(from);
    this.ctx.scene.add(mesh);
    this.ctx.game.botGrenades.push({ mesh, vel, t: 0, T, target: targetPos.clone() });
    const sp = this.ctx.game.spatial(from);
    this.ctx.audio.pinPull();
    this.ctx.audio.throwWhoosh();
    // warn the player: red arc toward the thrower
    const pl = this.ctx.player;
    if (pl.alive && this.team === 'enemy') {
      const f = pl.forward, ax = this.pos.x - pl.pos.x, az = this.pos.z - pl.pos.z;
      showDamageDir(Math.atan2(ax * -f.z + az * f.x, ax * f.x + az * f.z));
    }
    return sp;
  }

  _moveToward(pt, dt, speedMul = 1) {
    const dx = pt.x - this.pos.x;
    const dz = pt.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    let mx = 0, mz = 0;
    if (d > 0.6) {
      mx = (dx / d) * this.speed * speedMul;
      mz = (dz / d) * this.speed * speedMul;
      this.yaw = Math.atan2(dx, dz);
    }
    // jetpack if point is higher
    const ground = this.ctx.world.groundTop(this.pos.x, this.pos.z, this.pos.y + 1.2);
    const gHere = ground === -Infinity ? -100 : ground;
    if (pt.y > gHere + 0.6 && this.fuel > 0 && d < 6) {
      this.vel.y += 30 * dt;
      this.fuel -= dt;
      this.thrusting = true;
    } else {
      this.thrusting = false;
    }
    this.vel.x = mx; this.vel.z = mz;
    return d;
  }

  /** Indoors the walls are solid: slide along them instead of walking through. */
  _blockedH(x, z) {
    const y = this.pos.y;
    for (const c of this.ctx.world.colliders) {
      if (c.gone || c.glass) continue;
      if (x < c.min.x - 0.4 || x > c.max.x + 0.4 || z < c.min.z - 0.4 || z > c.max.z + 0.4) continue;
      if (c.max.y <= y + 0.45 || c.min.y >= y + 1.8) continue;
      return true;
    }
    return false;
  }

  _moveIndoor(dt) {
    const p = this.pos;
    p.y += this.vel.y * dt;
    const nx = p.x + this.vel.x * dt, nz = p.z + this.vel.z * dt;
    if (!this._blockedH(nx, p.z)) p.x = nx;
    if (!this._blockedH(p.x, nz)) p.z = nz;
  }

  /** Walk to a point: straight outdoors, along the corridor graph indoors. Returns the distance left. */
  _goto(pt, dt, mul = 1) {
    const fac = this.ctx.world.facility;
    if (!fac.on) return this._moveToward(pt, dt, mul);
    const left = Math.hypot(pt.x - this.pos.x, pt.z - this.pos.z);
    this.navT = (this.navT || 0) - dt;
    this.stuckChk = (this.stuckChk || 0) - dt;
    if (this.stuckChk <= 0) {
      if (this._lp && Math.hypot(this.pos.x - this._lp.x, this.pos.z - this._lp.z) < 0.35 && left > 1.5) this.navT = 0; // not getting anywhere: re-plan
      this._lp = { x: this.pos.x, z: this.pos.z }; this.stuckChk = 1.2;
    }
    if (!this.nav || this.navT <= 0 || !this.navGoal || Math.hypot(this.navGoal.x - pt.x, this.navGoal.z - pt.z) > 2.5) {
      this.nav = fac.path(this.pos.x, this.pos.z, pt.x, pt.z);
      this.navGoal = { x: pt.x, z: pt.z }; this.navT = 1.6; this.navI = 0;
    }
    let w = this.nav[Math.min(this.navI, this.nav.length - 1)];
    if (Math.hypot(w.x - this.pos.x, w.z - this.pos.z) < 0.9 && this.navI < this.nav.length - 1) { this.navI++; w = this.nav[this.navI]; }
    this._moveToward(V3(w.x, pt.y, w.z), dt, mul);
    return left;
  }

  _applyPhysics(dt) {
    this.vel.y -= CONFIG.GRAVITY * dt;
    if (this.ctx.world.facility.on) this._moveIndoor(dt);
    else this.pos.addScaledVector(this.vel, dt);
    const ground = this.ctx.world.groundTop(this.pos.x, this.pos.z, this.pos.y + 1.4);
    if (ground !== -Infinity && this.pos.y <= ground) {
      // only land if we were above it
      if (this.vel.y <= 0) {
        this.pos.y = ground;
        this.vel.y = 0;
        this.grounded = true;
        if (this.fuel < 4) this.fuel = Math.min(4, this.fuel + dt * CONFIG.JET_RECHARGE_RATE);
      }
    } else {
      this.grounded = false;
    }
    if (this.grounded) this.fuel = Math.min(4, this.fuel + dt * CONFIG.JET_RECHARGE_RATE * 1.3);

    if (this.pos.y < CONFIG.CANYON_KILL_Y) {
      if (this.alive) { this.alive = false; this.ctx.game.onBotDeath(this, false, true); this.ctx.game.removeBot(this); }
    }
  }

  _animate(dt, moving) {
    if (this.tag) updateTag(this.tag, this.ctx.camera, this.pos);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    if (this.staggerT > 0) {
      // mid-flinch: hold the HitReact pose, skip the normal locomotion clip
      this.staggerT -= dt;
    } else {
      this._play(moving ? (this.target ? 'Run_Shoot' : 'Run_Gun') : (this.target ? 'Idle_Shoot' : 'Idle'));
      // sync the run cycle to real ground speed so feet don't skate
      const act = this.char?.actions[this.anim];
      if (act) act.timeScale = moving ? THREE.MathUtils.clamp(Math.hypot(this.vel.x, this.vel.z) / 3.4, 0.7, 1.5) : 1;
    }
    if (this.char) {
      const cp = this.ctx.camera.position;
      const dx = this.pos.x - cp.x, dz = this.pos.z - cp.z;
      const far = dx * dx + dz * dz > 1225; // > 35 m: cheaper animation
      this.char.lod = far;
      this._acc = (this._acc || 0) + dt;
      this._skip = ((this._skip || 0) + 1) % 2;
      if (!far || this._skip === 0) { this.char.mixer.update(this._acc); this.char.headBone?.scale.setScalar(0.72); this.char.post?.(this._acc); this._acc = 0; }
    }
    // footsteps
    if (moving && this.grounded) {
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.36;
        const sp = this.ctx.game.spatial(this.pos);
        this.ctx.audio.footstep(false, sp.vol * 0.7);
      }
    }
    this.mark.rotation.y += dt * 2;
    for (const f of this.flames) {
      f.visible = this.thrusting;
      if (this.thrusting) f.scale.y = 0.8 + Math.random() * 0.6;
    }
    if (this.thrusting && Math.random() < 0.85) {
      this.ctx.fx.jetFlame(V3(this.pos.x, this.pos.y + 0.5, this.pos.z), V3(0, -1, 0), this.T.flame, 1.1);
    }
    this.thrusting = false;
  }

  update(dt) {
    if (!this.alive) {
      this._updateDeath(dt);
      return;
    }
    if (this.dormant) { // waiting behind a closed door: stand still until the player gets close
      const dm = this.dormant, pl = this.ctx.player;
      dm.t += dt;
      const dx = pl.pos.x - dm.x, dz = pl.pos.z - dm.z;
      if (dx * dx + dz * dz < dm.r * dm.r || dm.t > dm.wait) this.ctx.game.burst(this);
      else { this.vel.x = this.vel.z = 0; this.yaw = dm.yaw; this._applyPhysics(dt); this._animate(dt, false); return; }
    }
    if (this.st && !this.alerted) { this._stealthUpdate(dt); if (this.glint) this._glintUpdate(dt); return; }
    if (this.sniper && this.alerted) { this._sniperUpdate(dt); return; }
    if (this.burstT > 0) { // just came through the door: sprint at the player for a moment
      this.burstT -= dt;
      if (this.burstT <= 0) this.speed = this.baseSpeed;
    }
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = this.rage ? 0.1 + Math.random() * 0.08 : 0.28 + Math.random() * 0.2;
      this.target = this._pickTarget();
      this.hasLOS = !!this.target;
    }

    let moving = false;
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.reactT -= dt;
    if (this.target && !this.hadTarget) { this.reactT = this.rage ? (this.elite ? 0 : Math.random() * 0.1) : (this.elite ? 0.12 + Math.random() * 0.18 : 0.3 + Math.random() * 0.4); if (this.rage) this.nextFireT = Math.min(this.nextFireT, 0); }
    this.hadTarget = !!this.target;
    if (this.target) { this.lastThreat = this.target.pos.clone(); this.seeLostT = 0; } else this.seeLostT += dt;
    const hunted = this.lastThreat && !this.passive;

    // ---- decide: duck into cover? ----
    this.attackT -= dt;
    if (this.mode === 'attack' && this.target && this.attackT <= 0 && (this.rage ? (this.hp < 35 && this.hurtT > 0) : (this.bursts >= 2 || (this.hurtT > 0 && this.hp < 75)))) {
      const cp = this._findCover(this.target.pos);
      this.bursts = 0;
      if (cp) { this.mode = 'cover'; this.coverPt = cp; this.coverT = 1.6 + Math.random() * 1.8; }
      else this.attackT = 2;
    }
    if (this.mode === 'cover') {
      const d = this._moveToward(this.coverPt, dt, 1.35);
      moving = d > 0.7;
      if (d <= 0.7) this.coverT -= dt;               // hold position behind cover
      else this.coverT -= dt * 0.35;
      if (this.target && d <= 1.2) {                  // peeked into view: take the shot
        this._fireAt(V3(this.target.pos.x, this.target.pos.y - 0.2, this.target.pos.z), this.target.isPlayer, dt);
        this.yaw = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z);
      } else if (d <= 0.7 && this.lastThreat) {
        this.yaw = Math.atan2(this.lastThreat.x - this.pos.x, this.lastThreat.z - this.pos.z);
      }
      if (this.coverT <= 0) { this.mode = 'attack'; this.attackT = 2.5 + Math.random() * 2.5; this.coverPt = null; }
    } else if (this.target) {
      const tp = this.target.pos;
      const dx = tp.x - this.pos.x, dz = tp.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      // face target
      this.yaw = Math.atan2(dx, dz);
      // strafe + range keeping
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = this.elite ? 0.5 + Math.random() * 1.1 : 1.2 + Math.random() * 2.2; // elites never stay predictable
        this.strafeDir = Math.random() < 0.5 ? 1 : -1;
      }
      const sx = Math.cos(this.yaw) * this.strafeDir;
      const sz = -Math.sin(this.yaw) * this.strafeDir;
      let adv = 0;
      this.unstickT = (this.unstickT || 0) - dt;
      if (dist > 24 || (this.unstickT > 0 && dist > 9)) adv = 1;
      else if (this.rage) adv = dist > 6 ? 0.9 : 0.1;   // rage: charge the player, never back off
      else if (this.elite && dist > 11) adv = 0.9;   // elites rush you instead of plinking from range
      else if (dist > 15) adv = 0.45;
      else if (dist < 9) adv = this.elite ? -0.2 : -0.8;
      const spd = this.speed;
      this.vel.x = (sx * 0.75 + (dx / dist) * adv) * spd;
      this.vel.z = (sz * 0.75 + (dz / dist) * adv) * spd;
      moving = Math.abs(this.vel.x) + Math.abs(this.vel.z) > 0.4;
      if (this.reactT <= 0) this._fireAt(V3(tp.x, tp.y + (this.target.isPlayer ? -0.25 : 0.05), tp.z), this.target.isPlayer, dt);
    } else if (hunted && this.team === 'enemy' && this.seeLostT > 0.6 && this.seeLostT < 9 && !this.isPusher) {
      // lost sight of the player: grenade them out of cover, or flank round the side
      const lt = this.lastThreat;
      const dist = Math.hypot(lt.x - this.pos.x, lt.z - this.pos.z);
      this.grenT -= dt;
      if (this.grenades > 0 && this.grenT <= 0 && dist > 9 && dist < 28 && this.seeLostT > 2) {
        this._throwGrenade(V3(lt.x, lt.y, lt.z));
        this.grenT = 8 + Math.random() * 6;
      }
      if (this.flanker && dist > 8) {
        this.flankT -= dt;
        if (!this.flankPt || this.flankT <= 0) { this.flankPt = this._findFlank(lt); this.flankT = 3; }
        if (this.flankPt) {
          const d = this._moveToward(this.flankPt, dt, 1.2);
          moving = d > 0.8;
          if (d < 1.2) this.flankPt = null;
        }
      } else if (dist > 4) { // everyone else pushes up to where they last saw the threat, no standing around
        const d = this._goto(V3(lt.x, lt.y, lt.z), dt, 1.0);
        moving = d > 1.5;
      }
      if (!moving) { this.vel.x = 0; this.vel.z = 0; }
    } else if (this.pushPath && this.pushIdx < this.pushPath.length) {
      const pt = this.pushPath[this.pushIdx];
      const d = this._goto(pt, dt);
      moving = d > 0.8;
      if (d < 1.0 && Math.abs(pt.y - this.pos.y) < 1.2) this.pushIdx++;
      if (this.pushIdx >= this.pushPath.length) this.pushPath = null;
    } else if (this.patrolPts.length > 1) {
      const pt = this.patrolPts[this.patrolIdx];
      const noRoute = this.ctx.world.facility.on && this.nav && this.nav.length <= 1 && Math.hypot(pt.x - this.pos.x, pt.z - this.pos.z) > 3;
      const d = noRoute ? this._moveToward(pt, dt, 0.55) : this._goto(pt, dt, 0.55);
      moving = d > 0.8;
      if (d < 1.0) {
        this.patrolIdx = (this.patrolIdx + 1) % this.patrolPts.length;
      }
    } else {
      // nothing to do: go and find the fight instead of standing around like a statue
      this.huntT = (this.huntT || 0) - dt;
      if (this.huntT <= 0 || !this.huntPt) { this.huntT = 4 + Math.random() * 3; this.huntPt = this._huntPoint(); }
      if (this.huntPt) {
        // no route found (nav grid gave up): walk straight instead of hanging in place
        const noRoute = this.ctx.world.facility.on && this.nav && this.nav.length <= 1;
        const d = noRoute ? this._moveToward(this.huntPt, dt, 0.85) : this._goto(this.huntPt, dt, 0.85);
        moving = d > 1.2;
        if (d < 2) this.huntT = 0;
      }
    }

    // watchdog: a soldier who has barely moved for 3 s while not in a gunfight gets a fresh route
    this._wdT = (this._wdT || 0) + dt;
    if (this._wdT >= 3) {
      const wp = this._wdP;
      if (wp && this.target && this.mode !== 'cover' && Math.hypot(this.pos.x - wp.x, this.pos.z - wp.z) < 0.6) {
        this.strafeDir = -(this.strafeDir || 1); this.strafeT = 2.5; this.unstickT = 1.6; // pinned on a wall mid-fight: back out the other way
      }
      if (wp && !this.target && this.mode !== 'cover' && Math.hypot(this.pos.x - wp.x, this.pos.z - wp.z) < 0.6) {
        this.nav = null; this.navT = 0; this.huntPt = null; this.huntT = 0; this.flankPt = null;
        this.pushIdx = this.pushPath ? Math.min(this.pushIdx + 1, this.pushPath.length) : 0;
        this.strafeT = 0;
        if (this.patrolPts.length > 1) this.patrolIdx = (this.patrolIdx + 1) % this.patrolPts.length;
        const a = Math.random() * 6.28; this.vel.x += Math.cos(a) * 2; this.vel.z += Math.sin(a) * 2;
      }
      this._wdP = { x: this.pos.x, z: this.pos.z }; this._wdT = 0;
    }

    // separation from other bots
    for (const b of this.ctx.game.bots) {
      if (b === this || !b.alive) continue;
      const dx = this.pos.x - b.pos.x, dz = this.pos.z - b.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 1.2 && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        this.pos.x += (dx / d) * (1.1 - d) * dt * 3;
        this.pos.z += (dz / d) * (1.1 - d) * dt * 3;
      }
    }

    this._applyPhysics(dt);
    this._animate(dt, moving);
  }

  // ---------------- stealth guard (Stealth Mission) ----------------
  /** heard something at pos: level 1 = go and look, level 2 = loud and close, raise the alarm */
  hear(pos, level = 1) {
    if (!this.st || this.alerted) return;
    const st = this.st;
    st.aw = Math.max(st.aw, level >= 2 ? 0.7 : 0.45);
    st.invPt = V3(pos.x, pos.y, pos.z); st.invT = 7; st.sus = true;
    if (level >= 2) this.setAlert();
  }

  setAlert() {
    if (!this.st || this.alerted || !this.alive) return;
    this.alerted = true; this.st.aw = 1;
    const pl = this.ctx.player;
    this.lastThreat = pl.pos.clone(); this.seeLostT = 0;
    this.patrolPts = []; this.reactT = 0.35;
    this.speed = this.baseSpeed * 1.15;
    if (this.ctx.game.stealth) this.ctx.game.stealth.onAlert(this);
  }

  _stealthUpdate(dt) {
    const st = this.st, pl = this.ctx.player, game = this.ctx.game;
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (this.markT > 0) this.markT -= dt;
    st.t = (st.t || 0) + dt;
    const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const crouch = !!pl.crouch;
    const range = (this.vr || 36) * (crouch ? 0.6 : 1);
    let moving = false, seen = false;

    // ---- vision cone ----
    if (pl.alive && dist < range) {
      let da = Math.atan2(dx, dz) - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) < (this.vcone || 0.95) || dist < 2.2) {
        st.losT = (st.losT || 0) - dt;
        if (st.losT <= 0) { st.losT = 0.15; st.vis = this._canSee(V3(pl.pos.x, pl.pos.y + (crouch ? 0.8 : 1.3), pl.pos.z)); }
        seen = !!st.vis;
      }
    }
    if (seen) {
      const rate = (0.35 + 1.6 * (1 - dist / range)) * (crouch ? 0.7 : 1) * (dist < 5 ? 3 : 1);
      st.aw = Math.min(1.05, st.aw + rate * dt);
      st.last = V3(pl.pos.x, pl.pos.y, pl.pos.z);
      if (st.aw > 0.3) st.sus = true;
      if (st.aw >= 1) { this.setAlert(); return; }
    } else st.aw = Math.max(0, st.aw - dt * (st.sus ? 0.12 : 0.22));

    // ---- bodies of fallen guards ----
    st.bodyT = (st.bodyT || 0) - dt;
    if (st.bodyT <= 0 && game.stealth) {
      st.bodyT = 0.6;
      for (const b of game.stealth.bodies) {
        const bx = b.x - this.pos.x, bz = b.z - this.pos.z, bd = Math.hypot(bx, bz);
        if (bd > 16 || st.seenBody === b) continue;
        let da = Math.atan2(bx, bz) - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) < 1.0 && this._canSee(V3(b.x, 0.4, b.z))) { st.seenBody = b; this.hear(V3(b.x, 0, b.z), 1); st.aw = Math.max(st.aw, 0.55); break; }
      }
    }

    // ---- behaviour ----
    const turn = (ang, rate) => { let d = ang - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += Math.max(-rate * dt, Math.min(rate * dt, d)); };
    if (seen && st.aw > 0.3) { // frozen, staring at you
      turn(Math.atan2(dx, dz), 4); this.vel.x = this.vel.z = 0;
    } else if (st.invT > 0 && st.invPt) { // go and look at the noise
      st.invT -= dt;
      const d = this._goto(st.invPt, dt, 0.95);
      moving = d > 1.4;
      if (d <= 1.4) { st.look = (st.look || 0) + dt; this.vel.x = this.vel.z = 0; turn(this.yaw + Math.sin(st.look * 1.6) * 1.2, 2.2); if (st.look > 3) { st.invT = 0; st.look = 0; } }
      if (st.invT <= 0) { st.invPt = null; st.sus = false; }
    } else if (this.patrolPts.length > 1) {
      const pt = this.patrolPts[this.patrolIdx];
      const d = this._goto(pt, dt, 0.5);
      moving = d > 0.8;
      if (d < 1.0) this.patrolIdx = (this.patrolIdx + 1) % this.patrolPts.length;
    } else {
      this.vel.x = this.vel.z = 0; // sentry: scan left and right
      turn((st.base ?? (st.base = this.yaw)) + Math.sin(st.t * (this.sniper ? 0.35 : 0.6)) * (this.sweep || 0.9), 1.2);
    }
    this._applyPhysics(dt);
    this._animate(dt, moving);
  }

  // ---------------- tower sniper ----------------
  _glintUpdate(dt) { // a scope glint that gives the sniper away to a careful player
    const k = 0.7 + 0.5 * Math.sin((this.st.t || 0) * 5);
    this.glint.scale.set(0.9 * k, 0.9 * k, 1);
  }

  _sniperUpdate(dt) {
    const pl = this.ctx.player, fx = this.ctx.fx, game = this.ctx.game;
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (this.markT > 0) this.markT -= dt;
    this.vel.x = this.vel.z = 0;
    if (this.glint) this._glintUpdate(dt);
    const eye = V3(pl.pos.x, pl.pos.y + (pl.crouch ? 0.9 : 1.3), pl.pos.z);
    const dx = eye.x - this.pos.x, dz = eye.z - this.pos.z, dist = Math.hypot(dx, dz);
    this.sT = (this.sT || 0) - dt;
    if (this.sT <= 0) { this.sT = 0.2; this.sSee = pl.alive && dist < 100 && this._canSee(eye); }
    if (!this.laser) {
      const g = new THREE.BufferGeometry().setFromPoints([V3(), V3(0, 0, 1)]);
      this.laser = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      this.laser.frustumCulled = false; this.ctx.scene.add(this.laser);
    }
    const muzzle = V3(this.pos.x + Math.sin(this.yaw) * 0.8, this.pos.y + 1.5, this.pos.z + Math.cos(this.yaw) * 0.8);
    if (this.sSee) {
      this.yaw = Math.atan2(dx, dz);
      if (this.aimT === undefined) this.aimT = 0;
      if (this.aimT < 0) this.aimT += dt; else { if (this.aimT === 0) this.ctx.audio.boltRack(); this.aimT += dt; }
    } else this.aimT = Math.min(0, Math.max(this.aimT || 0, 0) - dt * 1.5) || 0;
    const lk = this.aimT > 0 ? Math.min(1, this.aimT / 1.25) : 0;
    const pos = this.laser.geometry.attributes.position;
    pos.setXYZ(0, muzzle.x, muzzle.y, muzzle.z); pos.setXYZ(1, eye.x, eye.y - 0.2, eye.z); pos.needsUpdate = true;
    this.laser.material.opacity = lk * 0.9;
    if (this.aimT >= 1.25) {
      this.aimT = -2.2;
      const dir = V3(eye.x - muzzle.x, eye.y - 0.2 - muzzle.y, eye.z - muzzle.z).normalize();
      dir.x += (Math.random() - 0.5) * 0.012; dir.y += (Math.random() - 0.5) * 0.012; dir.z += (Math.random() - 0.5) * 0.012;
      const far = muzzle.distanceTo(eye);
      _ray.set(muzzle, dir.clone().normalize()); _ray.far = far;
      const blocked = _ray.intersectObjects(this.ctx.world.losMeshes, false).length > 0;
      const tr = new THREE.Line(new THREE.BufferGeometry().setFromPoints([muzzle, muzzle.clone().addScaledVector(dir, far)]),
        new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      tr.frustumCulled = false; this.ctx.scene.add(tr); setTimeout(() => { this.ctx.scene.remove(tr); tr.geometry.dispose(); tr.material.dispose(); }, 90);
      fx.muzzle(muzzle, dir, 0xffc46a);
      const sp = game.spatial(muzzle); this.ctx.audio.gun('sniper', { pan: sp.pan, vol: sp.vol, far: true });
      const miss = Math.abs(dir.dot(V3(eye.x - muzzle.x, eye.y - 0.2 - muzzle.y, eye.z - muzzle.z).normalize())) < 0.9995;
      if (!blocked && !miss && pl.alive) pl.takeDamage(55, muzzle, dir);
    }
    this._animate(dt, false);
  }

  _huntPoint() {
    const game = this.ctx.game, pl = this.ctx.player;
    const foes = game.bots.filter((b) => b.alive && b.team !== this.team);
    if (this.team === 'enemy' && pl.alive && (!foes.length || Math.random() < 0.5)) return V3(pl.pos.x, pl.pos.y, pl.pos.z);
    if (foes.length) { const f = foes[Math.floor(Math.random() * foes.length)]; return V3(f.pos.x, f.pos.y, f.pos.z); }
    if (pl.alive && this.team !== 'ally') return V3(pl.pos.x, pl.pos.y, pl.pos.z);
    return null;
  }

  startPush(path) {
    this.isPusher = true;
    this.pushPath = path;
    this.pushIdx = 0;
  }
}
