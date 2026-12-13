// Zombie enemies for Zombie Survival.
// Models: rigged zombie characters shipped in public/models/zombie/ (see CREDITS.md).
// Clips per model: Walk, Run, Idle, Punch, Idle_Attack, Run_Attack, HitReact, Death, Crawl, Jump…
// (zombie_ribcage has no attack clip — it lunges procedurally; zombie_arm has no Idle_Attack).
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { makeCreature } from './models.js';
import { makeZombieHuman, humansReady } from './humans.js';
import { Naija } from './naija.js';
import { makeEnemyTag, updateTag } from './tags.js';
import { clawSwipe, clawGash } from './claws.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// 6 enemy classes mapped across the 4 rigged models: each type gets its own tint,
// height, gait and voice pitch so shared bodies still read as distinct enemies.
export const ZOMBIE_TYPES = {
  walker:  { file: 'zombie_basic',   label: 'WALKER',  hp: 110, speed: 2.2, dmg: 14, h: 1.85, gait: 1.6,  walk: 'Walk', run: 'Walk', attacks: ['Punch', 'Idle_Attack'], tint: 0x5f8f4a, tintK: 0.55, pitch: 0.95 },
  husk:    { file: 'zombie_arm',     label: 'HUSK',    hp: 80,  speed: 2.6, dmg: 11, h: 1.8,  gait: 1.7,  walk: 'Walk', run: 'Walk', attacks: ['Punch', 'Run_Attack'],   tint: 0x8a8f96, tintK: 0.6,  pitch: 1.1 },
  runner:  { file: 'zombie_ribcage', label: 'RUNNER',  hp: 65,  speed: 4.7, dmg: 9,  h: 1.75, gait: 3.3,  walk: 'Walk', run: 'Run',  attacks: ['Punch'],                 tint: 0x9aa25f, tintK: 0.5,  pitch: 1.3 },
  lurcher: { file: 'zombie_basic',   label: 'LURCHER', hp: 90,  speed: 3.2, dmg: 12, h: 1.8,  gait: 1.95, walk: 'Walk', run: 'Walk', attacks: ['Punch', 'Idle_Attack'],  tint: 0x9f8f35, tintK: 0.62, pitch: 1.05 },
  heavy:   { file: 'zombie_chubby',  label: 'HEAVY',   hp: 230, speed: 3.3, dmg: 24, h: 2.0, fat: 1.5, smart: 1, charge: 2.6,  gait: 1.5,  walk: 'Walk', run: 'Walk', attacks: ['Punch', 'Idle_Attack'],  tint: 0x8f3a35, tintK: 0.55, pitch: 0.75 },
  brute:   { file: 'zombie_chubby',  label: 'BRUTE',   hp: 460, speed: 3.0, dmg: 34, h: 2.15, fat: 1.85, smart: 2, charge: 3.0, gait: 1.45, walk: 'Walk', run: 'Walk', attacks: ['Punch', 'Idle_Attack'],  tint: 0x6f1a1a, tintK: 0.72, pitch: 0.6 },
};

export class Zombie {
  constructor(ctx, typeKey, x, y, z, name, wave = 1, opts = {}) {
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
    this.vp = 0.88 + Math.random() * 0.26; // this zombie's own voice
    this.noticed = false; this.voiceT = 0;
    this.lurk = !!opts.lurk; // hides motionless in the dark until the player walks past
    this.burstT = 0;
    this.hp = T.hp * (1 + 0.07 * (wave - 1));
    this.alive = true;
    this.pos = V3(x, y, z);
    this.vel = V3(0, 0, 0);
    this.yaw = Math.random() * Math.PI * 2;
    this.grounded = false;
    this.speed = Math.min(6.2, T.speed * (1 + 0.025 * (wave - 1)) * (0.9 + Math.random() * 0.2));
    // some of the infected are fast: sprinters (never the big ones) sprint at you, more of them as the waves go on
    this.sprinter = !T.fat && !T.smart && typeKey !== 'runner' && !opts.lurk && Math.random() < Math.min(0.5, 0.18 + 0.05 * (wave - 1));
    if (this.sprinter) this.speed = Math.min(6.6, this.speed * 1.75);
    if (typeKey === 'runner') this.speed = Math.min(6.8, this.speed * 1.12);
    this.target = null;
    this.tickT = Math.random() * 0.3;
    this.atkPhase = -1;
    this.atkT = 0;
    this.dealt = false;
    this.hurtT = 0;
    this.flashT = 0;
    this.deadT = 0;
    this.spawnT = opts.lurk ? 5 : 0;
    this.groanT = 1 + Math.random() * 4;
    this.jumpCd = 0;
    this.stuckT = 0;
    this.detourT = 0;
    this.detourDir = 1;
    this.anim = '';
    this.skip = 0;
    this._cp = V3(0, 0, 0);

    // realistic infected humans when the Vanguard model is loaded, rigged toon zombies as a fallback
    this.char = (humansReady() && makeZombieHuman(typeKey, T)) || makeCreature(T.file, T.h);
    if (this.char && T.tint && !this.char.tinted) {
      // tint this instance's unique materials so shared bodies read as different types
      const tc = new THREE.Color(T.tint);
      for (const m of this.char.mats) if (m.color) m.color.lerp(tc, T.tintK ?? 0.5);
    }
    this.group = new THREE.Group();
    if (this.char) this.group.add(this.char.model);
    this.tag = makeEnemyTag(T.h + 0.35);
    this.group.add(this.tag);
    ctx.scene.add(this.group);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this._play(T.walk, { fade: 0 });
  }

  get chestPos() { return this._cp.set(this.pos.x, this.pos.y + 1.15 * this.sc, this.pos.z); }
  get eyePos() { return this._cp.set(this.pos.x, this.pos.y + 1.62 * this.sc, this.pos.z); }

  hitSpheres() {
    const s = this.sc, p = this.pos;
    const f = 1 + ((this.cfg.fat || 1) - 1) * 0.55; // fat ones have a wider body to hit
    return [
      { c: { x: p.x, y: p.y + 1.66 * s, z: p.z }, r: 0.25 * s * (1 + (f - 1) * 0.4), head: true },
      { c: { x: p.x, y: p.y + 1.1 * s, z: p.z }, r: 0.5 * s * f, head: false },
      { c: { x: p.x, y: p.y + 0.45 * s, z: p.z }, r: 0.42 * s * f, head: false },
    ];
  }

  _clip(...names) {
    const c = this.char;
    if (!c) return null;
    for (const n of names) if (c.actions[n]) return n;
    return null;
  }

  _moveClip() { return this.cfg.run || this.speed > 3.2 ? this.cfg.run : this.cfg.walk; }

  _play(name, { once = false, fade = 0.2 } = {}) {
    const c = this.char;
    if (!c || !name) return;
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
    if (this.hp > 0 && this.voiceT <= 0) {
      this.voiceT = 0.5; const sp = this.ctx.game.spatial(this.pos);
      this.ctx.audio.zombieVoice(this.type, 'hurt', sp.pan, Math.min(1.2, sp.vol * 1.3), this.vp);
    }
    if (this.hp > 0 && dmg > 12) {
      // hurt feedback: red flash + stagger (HitReact clip when the model has one) + slight shove
      this.flashT = 0.14;
      const k = this.cfg.smart ? 0.25 : 1; // the big ones shrug off bullets
      this.hurtT = 0.35 * k;
      this.hitReactT = 0.45 * k;
      if (kickDir) { this.vel.x += kickDir.x * 1.6 * k; this.vel.z += kickDir.z * 1.6 * k; }
    }
    if (this.lurk) this._wake();
    if (this.hp <= 0) this.die(fromPlayer, kickDir, killer);
  }

  _wake() {
    if (!this.lurk) return;
    this.lurk = false; this.burstT = 2.2;
    const sp = this.ctx.game.spatial(this.pos);
    this.ctx.audio.zombieAttack(sp.pan, Math.min(1, sp.vol * 1.5));
    this.ctx.audio.doorBang(sp.pan, Math.min(1, sp.vol * 0.9));
    Naija.say('ambush');
  }

  _flash(on) {
    const mats = this.char && this.char.mats;
    if (!mats) return;
    for (const m of mats) {
      if (!m.emissive) continue;
      m.emissive.setHex(on ? 0x941515 : 0x000000);
      m.emissiveIntensity = on ? 0.9 : 0;
    }
  }

  die(fromPlayer, kickDir, killer) {
    if (!this.alive) return;
    if (this.tag) this.tag.visible = false;
    this.alive = false;
    this.deadT = 0;
    this._flash(false);
    this.ctx.fx.bloodPool({ x: this.pos.x, z: this.pos.z, ground: this.pos.y });
    const cp = this.chestPos.clone();
    for (let i = 0; i < 3; i++) this.ctx.fx.impact(cp, V3(Math.random() - 0.5, 0.6, Math.random() - 0.5).normalize(), 0x7a0808);
    const { pan, vol } = this.ctx.game.spatial(this.pos);
    this.ctx.audio.zombieDie(pan, Math.min(1.4, vol * 1.4), this.vp, this.type);
    // real Death clip when the model ships one, else freeze pose and topple in _updateDeath
    const death = this._clip('Death');
    if (death) { this.deathClip = true; this._play(death, { once: true, fade: 0.08 }); }
    else {
      const act = this.char && this.char.actions[this.anim];
      if (act) { act.paused = true; }
    }
    this.toppleYaw = kickDir ? Math.atan2(kickDir.x, kickDir.z) : this.yaw;
    this.group.rotation.order = 'YXZ';
    this.toppleDir = 1;
    this.ctx.game.onBotDeath(this, fromPlayer, false, killer);
  }

  _updateDeath(dt) {
    this.deadT += dt;
    this.char?.mixer.update(dt);
    if (!this.deathClip) {
      // procedural topple: pitch the whole body into a lying pose around the feet pivot
      const dir = this.toppleDir || 1;
      this.group.rotation.y = this.toppleYaw ?? this.yaw;
      if (this.deadT < 0.6) {
        const t = Math.min(1, this.deadT / 0.55);
        const k = 1 - Math.pow(1 - t, 3); // easeOutCubic
        this.group.rotation.x = 1.5 * dir * k;
        this.group.position.y = this.pos.y + 0.18 * this.sc * Math.sin(k * Math.PI); // lift over the arc so it doesn't clip
      } else {
        this.group.rotation.x = 1.5 * dir;
        if (this.deadT < 1.2) this.group.position.y = this.pos.y; // settle after the small bounce
      }
    }
    if (this.deadT > 0.45 && !this.thudded) {
      this.thudded = true;
      const sp = this.ctx.game.spatial(this.pos);
      this.ctx.audio.bodyFall(sp.vol);
    }
    const g = this.ctx.world.groundTop(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (g === -Infinity || this.pos.y > g) {
      this.vel.y -= CONFIG.GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      if (g !== -Infinity && this.pos.y < g) this.pos.y = g;
    }
    const sink = this.deadT > 4 ? (this.deadT - 4) * 0.5 : 0;
    if (this.deadT >= 1.2 || sink > 0) this.group.position.set(this.pos.x, this.pos.y - sink, this.pos.z);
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

    // hurt flash decay
    if (this.flashT > 0) { this.flashT -= dt; this._flash(this.flashT > 0); }
    else if (this.flashT !== 0 && this.flashT <= 0) { this._flash(false); this.flashT = 0; }

    this.tickT -= dt;
    if (this.tickT <= 0) { this.tickT = 0.3 + Math.random() * 0.15; this.target = this._pickTarget();
      if (this.target && !this.noticed && !this.lurk && this.target.isPlayer) { // first sight of the player: a shout
        this.noticed = true; const sp = this.ctx.game.spatial(this.pos);
        if (sp.vol > 0.05) this.ctx.audio.zombieVoice(this.type, 'notice', sp.pan, Math.min(1.4, sp.vol * 1.5), this.vp);
      } }

    // ---- brain ----
    let moving = false;
    const emerging = this.spawnT < 0.7;
    if (this.lurk) {
      const pp = this.ctx.player.pos;
      if (Math.hypot(pp.x - this.pos.x, pp.z - this.pos.z) < 8 && Math.abs(pp.y - this.pos.y) < 3) this._wake();
    }
    this.burstT -= dt;
    const tgt = !this.lurk && this.target && this.target.obj;
    const sc = this.sc;
    if (tgt && tgt.alive !== false && !emerging) {
      let dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const dy = tgt.pos.y - this.pos.y;
      let cdx = dx, cdz = dz; // chase direction: smart ones cut the player off instead of tailing them
      if (this.cfg.smart && tgt.vel && d > 3) {
        const lead = Math.min(1.1, d / Math.max(2, this.speed)) * (this.cfg.smart > 1 ? 1 : 0.7);
        cdx += tgt.vel.x * lead; cdz += tgt.vel.z * lead;
      }
      // charge: a windup roar, then a short burst of speed
      let spdMul = this.burstT > 0 ? 1.6 : 1; // sprint out of the hiding place
      if (this.cfg.charge) {
        this.chargeCd = (this.chargeCd ?? 2 + Math.random() * 2) - dt;
        if (this.charging > 0) { this.charging -= dt; spdMul = this.cfg.charge; if (d < 1.6 * sc) this.charging = 0; }
        else if (this.windup > 0) {
          this.windup -= dt; spdMul = 0.1;
          if (this.windup <= 0) { this.charging = 0.9; const sp = game.spatial(this.pos); this.ctx.audio.zombieAttack(sp.pan, sp.vol); }
        } else if (this.chargeCd <= 0 && d > 4.5 && d < 12 && this.atkPhase < 0 && !emerging
          && (!this.ctx.world.facility.on || this.ctx.world.facility.clearLine(this.pos.x, this.pos.z, tgt.pos.x, tgt.pos.z))) {
          this.windup = 0.45; this.chargeCd = 5 + Math.random() * 3;
          const sp = game.spatial(this.pos); this.ctx.audio.zombieAttack(sp.pan * 0.5, Math.min(1, sp.vol * 1.3));
          this.ctx.audio.zombieVoice(this.type, 'notice', sp.pan * 0.5, Math.min(1.4, sp.vol * 1.6), this.vp);
        }
      }
      let diff = Math.atan2(cdx, cdz) - this.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.yaw += THREE.MathUtils.clamp(diff, -7 * dt, 7 * dt);
      const reach = 1.35 * sc + 0.2;

      if (this.atkPhase >= 0) {
        this.atkPhase += dt;
        if (!this.swiped && this.atkPhase >= 0.3 && this.target.isPlayer) { this.swiped = true; clawSwipe(this.cfg.fat ? 1.4 : 1); } // claws come at your face
        if (!this.dealt && this.atkPhase >= 0.62) { // clip impact lands ~40% into the 1.6s swing
          this.dealt = true;
          if (d < reach * 1.4 && Math.abs(dy) < 2.3) this._hit(tgt, this.target.isPlayer, dx / d, dz / d);
        }
        if (this.atkPhase >= 1.15) { this.atkPhase = -1; this.atkT = 0.35 + Math.random() * 0.4; }
      } else if (d < reach && Math.abs(dy) < 2.1 && this.atkT <= 0 && this.hurtT <= 0) {
        this.atkPhase = 0; this.dealt = false; this.swiped = false;
        const clip = this._clip(...this.cfg.attacks);
        if (clip) this._play(clip, { once: true, fade: 0.08 });
        // visible lunge toward the target even when the model has no attack clip
        this.vel.x += (dx / d) * 2.4; this.vel.z += (dz / d) * 2.4;
        const sp = game.spatial(this.pos);
        this.ctx.audio.zombieAttack(sp.pan, sp.vol);
        this.ctx.audio.zombieVoice(this.type, 'attack', sp.pan, Math.min(1.3, sp.vol * 1.5), this.vp);
      } else if (d > reach * 0.75 && this.hurtT <= 0) {
        const cl = Math.hypot(cdx, cdz) || 1;
        let nx = cdx / cl, nz = cdz / cl;
        const fac = this.ctx.world.facility;
        if (!fac.on && this.pos.z < -26 && this.pos.x > -40 && this.pos.x < -10 && tgt.pos.z > -25) {
          // inside the hangar: head for the door mouth first
          const mx = -25 - this.pos.x, mz = -24.2 - this.pos.z, ml = Math.hypot(mx, mz) || 1;
          nx = mx / ml; nz = mz / ml;
        } else if (fac.on && d > 2.5 && !fac.clearLine(this.pos.x, this.pos.z, tgt.pos.x, tgt.pos.z)) {
          // indoors: no straight line to the target, follow the corridors/doors instead
          this.navT = (this.navT || 0) - dt;
          if (!this.nav || this.navT <= 0) { this.nav = fac.path(this.pos.x, this.pos.z, tgt.pos.x, tgt.pos.z); this.navT = this.cfg.smart ? 0.3 : 0.7; this.navI = 0; }
          let w = this.nav[Math.min(this.navI, this.nav.length - 1)];
          if (Math.hypot(w.x - this.pos.x, w.z - this.pos.z) < 0.9 && this.navI < this.nav.length - 1) { this.navI++; w = this.nav[this.navI]; }
          const wx = w.x - this.pos.x, wz = w.z - this.pos.z, wl = Math.hypot(wx, wz) || 1;
          nx = wx / wl; nz = wz / wl;
          this.yaw = Math.atan2(nx, nz);
        } else this.nav = null;
        if (this.detourT > 0) { // go around whatever is in the way
          this.detourT -= dt;
          const a = 1.15 * this.detourDir, cs = Math.cos(a), sn = Math.sin(a);
          const rx = nx * cs - nz * sn; nz = nx * sn + nz * cs; nx = rx;
        }
        const ok = this._move(nx * this.speed * spdMul * dt, nz * this.speed * spdMul * dt, dt);
        if (!ok) {
          this.stuckT += dt;
          if (this.stuckT > 0.6) { this.stuckT = 0; this.detourT = 0.9; this.detourDir = Math.random() < 0.5 ? 1 : -1; }
        } else this.stuckT = Math.max(0, this.stuckT - dt);
        moving = true;
      }
    }

    // knockback from grenades / bullet shove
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
    if (emerging) {
      // clawing out of the ground: slow gait while we rise
      this._play(this.cfg.walk);
      const act = this.char && this.char.actions[this.cfg.walk];
      if (act) act.timeScale = 0.6;
    } else if (this.atkPhase < 0) {
      if (this.hitReactT > 0 && this._clip('HitReact')) {
        this.hitReactT -= dt;
        this._play('HitReact', { once: true, fade: 0.06 });
      } else {
        this.hitReactT = 0;
        this._play(moving ? this._moveClip() : 'Idle');
      }
    }
    const act = this.char && this.char.actions[this.anim];
    if (act && this.anim === this.cfg.walk || (act && this.anim === this.cfg.run)) {
      const gait = this.cfg.gait * (this.cfg.run === this.anim ? 1.3 : 1);
      act.timeScale = THREE.MathUtils.clamp(this.speed * (this.charging > 0 ? 1.5 : 1) / gait, 0.6, 2.4);
    }
    const rise = emerging ? (1 - this.spawnT / 0.7) * 1.7 * sc : 0;
    this.group.position.set(this.pos.x, this.pos.y - rise, this.pos.z);
    this.group.rotation.set(0, this.yaw, 0);
    updateTag(this.tag, this.ctx.camera, this.pos);
    if (this.char) {
      const far = this.ctx.camera.position.distanceToSquared(this.pos) > 1600;
      if (far) { this.skip = (this.skip + 1) % 3; this._acc = (this._acc || 0) + dt; if (this.skip === 0) { this.char.mixer.update(this._acc); this.char.post?.(this._acc); this._acc = 0; } }
      else { const step = dt + (this._acc || 0); this.char.mixer.update(step); this.char.post?.(step); this._acc = 0; }
    }

    // ---- groans ----
    this.groanT -= dt; this.voiceT -= dt;
    if (this.groanT <= 0) {
      this.groanT = 2.5 + Math.random() * 4.5;
      const sp = game.spatial(this.pos);
      if (sp.vol > 0.05) this.ctx.audio.zombieVoice(this.type, 'idle', sp.pan, Math.min(1.3, sp.vol * 1.3), this.vp);
    }
  }

  _hit(tgt, isPlayer, dx, dz) {
    const dmg = this.cfg.dmg * (1 + 0.04 * (this.wave - 1));
    if (isPlayer) {
      tgt.takeDamage(dmg, this.pos, null);
      clawGash(this.cfg.fat ? 1.5 : 1);
      tgt.shake = Math.min(1, (tgt.shake || 0) + 0.35); // the lunge jolts your view
      if (tgt.vel) { tgt.vel.x += dx * 2.2; tgt.vel.z += dz * 2.2; }
    }
    else tgt.takeDamage(dmg, tgt.chestPos.clone(), false, false, V3(dx, 0.2, dz), null);
  }
}
