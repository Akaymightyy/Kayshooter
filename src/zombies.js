// Zombie enemies for Zombie Survival. Models: Quaternius (see CREDITS.md).
// Same interface as Bot (team, pos, hitSpheres, takeDamage...) so bolts, grenades and allies work unchanged.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { makeCreature } from './models.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export const ZOMBIE_TYPES = {
  walker:  { file: 'zombie_basic',   label: 'WALKER',  hp: 90,  speed: 2.1, dmg: 13, h: 1.85, run: false, attack: ['Punch', 'Run_Attack'], pitch: 1.0 },
  runner:  { file: 'zombie_ribcage', label: 'RUNNER',  hp: 55,  speed: 4.7, dmg: 9,  h: 1.75, run: true,  attack: ['Jump'], pitch: 1.25 },
  lurcher: { file: 'zombie_arm',     label: 'LURCHER', hp: 75,  speed: 3.5, dmg: 12, h: 1.9,  run: true,  attack: ['Run_Attack', 'Punch'], pitch: 0.9 },
  brute:   { file: 'zombie_chubby',  label: 'BRUTE',   hp: 320, speed: 1.9, dmg: 26, h: 2.3,  run: false, attack: ['Punch', 'Run_Attack'], pitch: 0.62 },
};

export class Zombie {
  constructor(ctx, typeKey, x, y, z, name, wave = 1) {
    const T = ZOMBIE_TYPES[typeKey];
    this.ctx = ctx;
    this.type = typeKey;
    this.cfg = T;
    this.isZombie = true;
    this.team = 'enemy';
    this.T = { accent: 0x9a1010 };
    this.name = name;
    this.sc = T.h / 1.85;
    this.wave = wave;
    this.hp = T.hp * (1 + 0.07 * (wave - 1));
    this.alive = true;
    this.pos = V3(x, y, z);
    this.vel = V3(0, 0, 0);
    this.yaw = Math.random() * Math.PI * 2;
    this.grounded = false;
    this.speed = Math.min(6.2, T.speed * (1 + 0.025 * (wave - 1)) * (0.9 + Math.random() * 0.2));
    this.target = null;
    this.tickT = Math.random() * 0.3;
    this.atkPhase = -1;
    this.atkT = 0;
    this.dealt = false;
    this.hurtT = 0;
    this.deadT = 0;
    this.spawnT = 0;
    this.groanT = 1 + Math.random() * 4;
    this.jumpCd = 0;
    this.stuckT = 0;
    this.detourT = 0;
    this.detourDir = 1;
    this.anim = '';
    this.skip = 0;
    this._cp = V3(0, 0, 0);

    this.char = makeCreature(T.file, T.h);
    this.group = new THREE.Group();
    if (this.char) this.group.add(this.char.model);
    ctx.scene.add(this.group);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this._play(this._moveClip(), { fade: 0 });
  }

  get chestPos() { return this._cp.set(this.pos.x, this.pos.y + 1.15 * this.sc, this.pos.z); }
  get eyePos() { return this._cp.set(this.pos.x, this.pos.y + 1.62 * this.sc, this.pos.z); }

  hitSpheres() {
    const s = this.sc, p = this.pos;
    return [
      { c: { x: p.x, y: p.y + 1.66 * s, z: p.z }, r: 0.25 * s, head: true },
      { c: { x: p.x, y: p.y + 1.1 * s, z: p.z }, r: 0.5 * s, head: false },
      { c: { x: p.x, y: p.y + 0.45 * s, z: p.z }, r: 0.42 * s, head: false },
    ];
  }

  _moveClip() { return this.cfg.run || this.speed > 3.2 ? 'Run' : 'Walk'; }

  _play(name, { once = false, fade = 0.2 } = {}) {
    const c = this.char;
    if (!c) return;
    const a = c.actions[name];
    if (!a || (this.anim === name && !once)) return;
    if (this.anim && c.actions[this.anim] && c.actions[this.anim] !== a) c.actions[this.anim].fadeOut(fade);
    a.reset();
    a.enabled = true;
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.fadeIn(fade).play();
    this.anim = name;
  }

  takeDamage(dmg, hitPos, fromPlayer, head, kickDir, killer) {
    if (!this.alive) return;
    this.hp -= dmg;
    const fx = this.ctx.fx;
    fx.impact(hitPos, V3(0, 0.4, 0.9).normalize(), 0x8a0b0b);
    if (this.hp > 0 && this.atkPhase < 0 && dmg > 18 && Math.random() < 0.45 && this.hurtT <= 0) {
      this.hurtT = 0.28;
      this._play('HitReact', { once: true, fade: 0.05 });
    }
    if (this.hp <= 0) this.die(fromPlayer, kickDir, killer);
  }

  die(fromPlayer, kickDir, killer) {
    if (!this.alive) return;
    this.alive = false;
    this.deadT = 0;
    const cp = this.chestPos.clone();
    for (let i = 0; i < 3; i++) this.ctx.fx.impact(cp, V3(Math.random() - 0.5, 0.6, Math.random() - 0.5).normalize(), 0x7a0808);
    this._play('Death', { once: true, fade: 0.08 });
    const { pan, vol } = this.ctx.game.spatial(this.pos);
    this.ctx.audio.zombieDie(pan, vol, this.cfg.pitch);
    this.ctx.game.onBotDeath(this, fromPlayer, false, killer);
  }

  _updateDeath(dt) {
    this.deadT += dt;
    this.char?.mixer.update(dt);
    const g = this.ctx.world.groundTop(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (g === -Infinity || this.pos.y > g) {
      this.vel.y -= CONFIG.GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      if (g !== -Infinity && this.pos.y < g) this.pos.y = g;
    }
    this.group.position.set(this.pos.x, this.pos.y - (this.deadT > 4 ? (this.deadT - 4) * 0.5 : 0), this.pos.z);
    if (this.deadT > 7) this.ctx.game.removeBot(this);
  }

  _pickTarget() {
    const game = this.ctx.game, pl = this.ctx.player;
    let best = null, bd = Infinity;
    if (pl.alive && game.state === 'live') {
      bd = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z) + Math.abs(pl.pos.y - this.pos.y) * 1.5;
      best = { obj: pl, isPlayer: true };
    }
    for (const b of game.bots) {
      if (!b.alive || b.team !== 'ally') continue;
      const d = Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z) + Math.abs(b.pos.y - this.pos.y) * 1.5;
      if (d < bd - 3) { bd = d; best = { obj: b, isPlayer: false }; } // slight preference for the player
    }
    return best;
  }

  /** Highest obstacle top overlapping the body at (x,z), or -Infinity if free. */
  _blockedBy(x, z) {
    const r = 0.42 * this.sc, y = this.pos.y, head = y + 1.7 * this.sc;
    let top = -Infinity;
    for (const c of this.ctx.world.colliders) {
      if (c.gone) continue;
      if (x < c.min.x - r || x > c.max.x + r || z < c.min.z - r || z > c.max.z + r) continue;
      if (c.max.y <= y + 0.55 || c.min.y >= head) continue;
      if (c.max.y > top) top = c.max.y;
    }
    return top;
  }

  _move(mx, mz, dt) {
    const p = this.pos;
    if (this._blockedBy(p.x + mx, p.z + mz) === -Infinity) { p.x += mx; p.z += mz; return true; }
    if (mx !== 0 && this._blockedBy(p.x + mx, p.z) === -Infinity) { p.x += mx; return true; }
    if (mz !== 0 && this._blockedBy(p.x, p.z + mz) === -Infinity) { p.z += mz; return true; }
    // boxed in: leap onto crates / low walls, otherwise slide around them
    const top = this._blockedBy(p.x + mx * 2, p.z + mz * 2);
    const need = top - p.y;
    if (this.grounded && this.jumpCd <= 0 && need > 0 && need <= 2.6) {
      this.vel.y = THREE.MathUtils.clamp(Math.sqrt(2 * CONFIG.GRAVITY * (need + 0.5)), 8, 13);
      this.jumpCd = 1.1;
      this.grounded = false;
    }
    return false;
  }

  update(dt) {
    if (!this.alive) { this._updateDeath(dt); return; }
    const game = this.ctx.game;
    this.spawnT += dt;
    this.jumpCd -= dt; this.atkT -= dt; this.hurtT -= dt;

    this.tickT -= dt;
    if (this.tickT <= 0) { this.tickT = 0.3 + Math.random() * 0.15; this.target = this._pickTarget(); }

    // ---- brain ----
    let moving = false;
    const emerging = this.spawnT < 0.7;
    const tgt = this.target && this.target.obj;
    const sc = this.sc;
    if (tgt && tgt.alive !== false && !emerging) {
      const dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const dy = tgt.pos.y - this.pos.y;
      let diff = Math.atan2(dx, dz) - this.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.yaw += THREE.MathUtils.clamp(diff, -7 * dt, 7 * dt);
      const reach = 1.35 * sc + 0.2;

      if (this.atkPhase >= 0) {
        this.atkPhase += dt;
        if (!this.dealt && this.atkPhase >= 0.42) {
          this.dealt = true;
          if (d < reach * 1.4 && Math.abs(dy) < 2.3) this._hit(tgt, this.target.isPlayer, dx / d, dz / d);
        }
        if (this.atkPhase >= 0.95) { this.atkPhase = -1; this.atkT = 0.35 + Math.random() * 0.4; }
      } else if (d < reach && Math.abs(dy) < 2.1 && this.atkT <= 0 && this.hurtT <= 0) {
        this.atkPhase = 0; this.dealt = false;
        const clip = this.cfg.attack.find((n) => this.char && this.char.actions[n]);
        if (clip) this._play(clip, { once: true, fade: 0.08 });
        const sp = game.spatial(this.pos);
        this.ctx.audio.zombieAttack(sp.pan, sp.vol);
      } else if (d > reach * 0.75 && this.hurtT <= 0) {
        let nx = dx / d, nz = dz / d;
        if (this.detourT > 0) { // go around whatever is in the way
          this.detourT -= dt;
          const a = 1.15 * this.detourDir, cs = Math.cos(a), sn = Math.sin(a);
          const rx = nx * cs - nz * sn; nz = nx * sn + nz * cs; nx = rx;
        }
        const ok = this._move(nx * this.speed * dt, nz * this.speed * dt, dt);
        if (!ok) {
          this.stuckT += dt;
          if (this.stuckT > 0.6) { this.stuckT = 0; this.detourT = 0.9; this.detourDir = Math.random() < 0.5 ? 1 : -1; }
        } else this.stuckT = Math.max(0, this.stuckT - dt);
        moving = true;
      }
    }

    // knockback from grenades
    if (this.vel.x || this.vel.z) {
      this._move(this.vel.x * dt, this.vel.z * dt, dt);
      const k = Math.max(0, 1 - 5 * dt);
      this.vel.x *= k; this.vel.z *= k;
    }
    // don't stack on each other
    for (const b of game.bots) {
      if (b === this || !b.alive || !b.pos) continue;
      const dx = this.pos.x - b.pos.x, dz = this.pos.z - b.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 0.8 && d2 > 0.0001) {
        const d = Math.sqrt(d2), push = (0.9 - d) * dt * 2.5;
        this.pos.x += (dx / d) * push; this.pos.z += (dz / d) * push;
      }
    }

    // ---- vertical physics ----
    this.vel.y -= CONFIG.GRAVITY * dt;
    this.pos.y += this.vel.y * dt;
    const g = this.ctx.world.groundTop(this.pos.x, this.pos.z, this.pos.y + 1.4);
    if (g !== -Infinity && this.pos.y <= g && this.vel.y <= 0) { this.pos.y = g; this.vel.y = 0; this.grounded = true; }
    else this.grounded = false;
    if (this.pos.y < CONFIG.CANYON_KILL_Y) {
      this.alive = false;
      game.onBotDeath(this, false, true);
      game.removeBot(this);
      return;
    }

    // ---- animation ----
    if (emerging) this._play('Crawl');
    else if (this.atkPhase < 0 && this.hurtT <= 0) this._play(moving ? this._moveClip() : 'Idle');
    const act = this.char && this.char.actions[this.anim];
    if (act && (this.anim === 'Walk' || this.anim === 'Run')) act.timeScale = THREE.MathUtils.clamp(this.speed / (this.anim === 'Run' ? 4.0 : 1.9), 0.6, 1.7);
    const rise = emerging ? (1 - this.spawnT / 0.7) * 1.7 * sc : 0;
    this.group.position.set(this.pos.x, this.pos.y - rise, this.pos.z);
    this.group.rotation.y = this.yaw;
    if (this.char) {
      const far = this.ctx.camera.position.distanceToSquared(this.pos) > 1600;
      if (far) { this.skip = (this.skip + 1) % 3; this._acc = (this._acc || 0) + dt; if (this.skip === 0) { this.char.mixer.update(this._acc); this._acc = 0; } }
      else { this.char.mixer.update(dt + (this._acc || 0)); this._acc = 0; }
    }

    // ---- groans ----
    this.groanT -= dt;
    if (this.groanT <= 0) {
      this.groanT = 4 + Math.random() * 7;
      const sp = game.spatial(this.pos);
      if (sp.vol > 0.1) this.ctx.audio.zombieGroan(sp.pan, sp.vol * 0.8, this.cfg.pitch);
    }
  }

  _hit(tgt, isPlayer, dx, dz) {
    const dmg = this.cfg.dmg * (1 + 0.04 * (this.wave - 1));
    if (isPlayer) tgt.takeDamage(dmg, this.pos, null);
    else tgt.takeDamage(dmg, tgt.chestPos.clone(), false, false, V3(dx, 0.2, dz), null);
  }
}
