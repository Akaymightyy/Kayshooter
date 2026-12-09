import * as THREE from 'three';
import { COLORS, CONFIG } from './config.js';
import { makeCharacter } from './models.js';
import { WEAPONS } from './weapons.js';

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

function buildBot(teamKey, name) {
  const T = TEAMS[teamKey];
  const group = new THREE.Group();
  const n = +name.split('-')[1] || 1;
  const who = teamKey === 'ally' ? 'soldier' : n % 2 ? 'enemy' : 'hazmat';
  const gun = WEAPONS[[0, 1, 2, 0, 3][(n - 1) % 5]];
  const char = makeCharacter(who, gun.char);
  if (char) group.add(char.model);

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
  const gunId = teamKey === 'enemy' && gun.id === 'rifle' ? 'ak' : gun.id;
  return { group, char, flames, mark, ring, shadow, gunId };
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
    this.hp = teamKey === 'enemy' ? CONFIG.BOT_HP : CONFIG.ALLY_HP;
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
    this.speed = 3.4 + Math.random() * 0.8;
    this.isPusher = false;
    this.pushPath = null;
    this.pushIdx = 0;
    this.deadT = 0;

    const built = buildBot(teamKey, name);
    this.group = built.group;
    this.char = built.char;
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
    this.hp -= dmg;
    this.ctx.fx.impact(hitPos, V3(0, 0.4, 0.9).normalize(), this.T.accent);
    if (this.hp <= 0) this.die(fromPlayer, kickDir, killer);
  }

  die(fromPlayer, kickDir, killer) {
    if (!this.alive) return;
    this.alive = false;
    this.deadT = 0;
    this.ctx.fx.killEffect(this.chestPos.clone());
    this._startDeath();
    this.ctx.game.onBotDeath(this, fromPlayer, false, killer);
  }

  _play(name) {
    const c = this.char;
    if (!c || this.anim === name || !c.actions[name]) return;
    c.actions[this.anim]?.fadeOut(0.15);
    c.actions[name].reset().fadeIn(0.15).play();
    this.anim = name;
  }

  _startDeath() {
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
    // drop to the floor if killed mid-air
    const g = this.ctx.world.groundTop(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (g === -Infinity || this.pos.y > g) {
      this.vel.y -= CONFIG.GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      if (g !== -Infinity && this.pos.y < g) this.pos.y = g;
      this.group.position.copy(this.pos);
    }
    if (this.deadT > 5) this.ctx.game.removeBot(this);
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
      this.burstLeft = 3;
      this.nextFireT = 1.1 + Math.random() * 0.9;
      return;
    }
    this.nextFireT = 0.11;
    this.burstLeft--;
    if (this.burstLeft === 0) this.nextFireT = 1.2 + Math.random() * 1.0;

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

  _applyPhysics(dt) {
    this.vel.y -= CONFIG.GRAVITY * dt;
    this.pos.addScaledVector(this.vel, dt);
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
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this._play(moving ? (this.target ? 'Run_Shoot' : 'Run_Gun') : (this.target ? 'Idle_Shoot' : 'Idle'));
    // sync the run cycle to real ground speed so feet don't skate
    const act = this.char?.actions[this.anim];
    if (act) act.timeScale = moving ? THREE.MathUtils.clamp(Math.hypot(this.vel.x, this.vel.z) / 3.4, 0.7, 1.5) : 1;
    this.char?.mixer.update(dt);
    this.char?.headBone?.scale.setScalar(0.72);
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
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.28 + Math.random() * 0.2;
      this.target = this._pickTarget();
      this.hasLOS = !!this.target;
    }

    let moving = false;

    if (this.target) {
      const tp = this.target.pos;
      const dx = tp.x - this.pos.x, dz = tp.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      // face target
      this.yaw = Math.atan2(dx, dz);
      // strafe + range keeping
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = 1.2 + Math.random() * 2.2;
        this.strafeDir = Math.random() < 0.5 ? 1 : -1;
      }
      const sx = Math.cos(this.yaw) * this.strafeDir;
      const sz = -Math.sin(this.yaw) * this.strafeDir;
      let adv = 0;
      if (dist > 24) adv = 1;
      else if (dist < 9) adv = -0.8;
      const spd = this.speed;
      this.vel.x = (sx * 0.75 + (dx / dist) * adv) * spd;
      this.vel.z = (sz * 0.75 + (dz / dist) * adv) * spd;
      moving = Math.abs(this.vel.x) + Math.abs(this.vel.z) > 0.4;
      this._fireAt(V3(tp.x, tp.y + (this.target.isPlayer ? -0.25 : 0.05), tp.z), this.target.isPlayer, dt);
    } else if (this.pushPath && this.pushIdx < this.pushPath.length) {
      const pt = this.pushPath[this.pushIdx];
      const d = this._moveToward(pt, dt);
      moving = d > 0.8;
      if (d < 1.0 && Math.abs(pt.y - this.pos.y) < 1.2) this.pushIdx++;
      if (this.pushIdx >= this.pushPath.length) this.pushPath = null;
    } else if (this.patrolPts.length > 1) {
      const pt = this.patrolPts[this.patrolIdx];
      const d = this._moveToward(pt, dt, 0.55);
      moving = d > 0.8;
      if (d < 1.0) {
        this.patrolIdx = (this.patrolIdx + 1) % this.patrolPts.length;
      }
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

  startPush(path) {
    this.isPusher = true;
    this.pushPath = path;
    this.pushIdx = 0;
  }
}
