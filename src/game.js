import * as THREE from 'three';
import { CONFIG, COLORS } from './config.js';
import { Bot } from './bots.js';
import { Zombie } from './zombies.js';
import { Naija } from './naija.js';
import { Stealth } from './stealth.js';
import { glowSprite } from './textures.js';
import { WEAPONS } from './weapons.js';
import { segBox, segSphere } from './effects.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export const MODE_INFO = {
  tdm:   { obj: 'ELIMINATE THE ORANGE SQUAD' },
  ffa:   { obj: 'FREE FOR ALL · FIRST TO 15 KILLS' },
  dom:   { obj: 'DOMINATION · HOLD ZONES TO 150' },
  train: { obj: 'TRAINING RANGE · TARGETS RESPAWN' },
  zom:   { obj: 'ZOMBIE SURVIVAL · HOLD OUT 10 WAVES' },
};

// where the horde can crawl out of (validated against the world at spawn time)
const ZOM_SPAWNS = [
  [54, 0, -36], [54, 0, -18], [54, 0, 0], [54, 0, 18], [54, 0, 36],
  [-54, 0, -36], [-54, 0, -18], [-54, 0, 0], [-54, 0, 18], [-54, 0, 36],
  [-42, 0, 40], [-21, 0, 40], [0, 0, 40], [21, 0, 40], [42, 0, 40],
  [0, 0, -40], [21, 0, -40], [42, 0, -40],
  [34, 0, 22], [-40, 0, 28], [24, 0, -30], [38, 5, -12], [8, 4.2, 41],
  [-27, 0, -31], [-23, 0, -31], [-25, 0, -34], // inside the hangar: the door rolls up and they pour out
];
export class Game {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, world, fx, audio, player, dom, renderer }
    this.state = 'menu'; // menu | live | end
    this.paused = false;
    this.time = 0;
    this.roundT = 0;
    this.mode = 'tdm';
    this.demoMode = new URLSearchParams(location.search).has('demo');
    this.zones = [];
    this.respawnQueue = [];
    this.waveQueue = [];
    this.wave = 0;
    this.zomKills = 0;
    this.domScore = { you: 0, foe: 0 };

    this.bots = [];
    this.stealth = null;
    this.botGrenades = [];
    this.pendingBooms = [];
    this.shakeEvents = 0;
  }

  /** Wire the bolt system with this game's collision resolver. */
  initBolts(BoltSystemClass) {
    this.boltSystem = new BoltSystemClass(this.ctx.scene, (p0, p1, team) => this.resolveBolt(p0, p1, team));
    this.ctx.fx.boltSystem = this.boltSystem;
    this.boltSystem.onHit = (hit, bolt, fx) => this.onBoltHit(hit, bolt);
    this.boltSystem.listener = () => (this.state === 'live' && this.ctx.player.alive ? this.ctx.player.eyePos() : null);
    this.boltSystem.onWhiz = (dx, dz) => {
      const y = this.ctx.player.yaw; // right vector = (cos yaw, -sin yaw)
      const pan = Math.max(-1, Math.min(1, (dx * Math.cos(y) - dz * Math.sin(y)) / 2));
      this.ctx.audio.whiz(pan);
      this.ctx.player.shake = Math.min(1, this.ctx.player.shake + 0.06);
    };
  }

  // ================= map =================
  /** Which map the player picked in the lobby ('port' = spaceport, 'facility'). */
  static mapChoice() { try { return localStorage.getItem('ks_map') || 'port'; } catch (e) { return 'port'; } }

  /** A soldier waiting behind a door comes out: door slams open and he sprints at the player. */
  burst(b) {
    const dm = b.dormant; if (!dm) return;
    b.dormant = null;
    if (dm.door) this.ctx.world.facility.forceOpen(dm.door, 3.5);
    if (dm.hangar) this.ctx.world.openHangarDoor();
    const sp = this.spatial(b.pos);
    this.ctx.audio.doorBang(sp.pan, Math.min(1, sp.vol * 1.4));
    b.burstT = 2.6; b.speed = b.baseSpeed * 1.35;
    const pp = this.ctx.player.pos;
    b.huntPt = V3(pp.x, pp.y, pp.z); b.huntT = 3;
    b.spawnT = 0;
  }

  /** Make a bot wait behind a door (facility room door, or the hangar door outdoors). */
  _ambush(b, opts) {
    b.dormant = { t: Math.random() * 3, wait: 12 + Math.random() * 6, yaw: 0, r: 9, ...opts };
  }

  _applyMap(mode) {
    const { world, camera, bodycam } = this.ctx;
    const ch = mode === 'stealth' ? 'village' : (Game.mapChoice() === 'village' ? 'port' : Game.mapChoice());
    const want = ch === 'facility' || ch === 'ph' || ch === 'village' || ch === 'abuja' || ch === 'station' || ch === 'lagos' || ch === 'downtown' || ch === 'kaduna';
    world.setFacility(want, want && mode === 'zom', ch);
    camera.far = ch === 'facility' ? 150 : ch === 'ph' || ch === 'village' ? 1000 : 1400;
    camera.updateProjectionMatrix();
    if (!want && bodycam) world.setYard(!!bodycam.on);
    if (bodycam && bodycam.setIndoor) bodycam.setIndoor(ch === 'facility');
    return want ? world.facility : null;
  }

  // ================= round flow =================
  /** City maps load models/textures asynchronously: wait for them (behind a loading card) so nothing pops in after the round starts. */
  startRound(mode = 'tdm') {
    const ch = mode === 'stealth' ? 'village' : Game.mapChoice();
    const fac = ['downtown', 'kaduna', 'village', 'ph', 'abuja', 'station', 'lagos'].includes(ch) ? this.ctx.world.ensureFacility(ch) : null;
    if (!fac || !fac.pending) return this._startRound(mode);
    const token = this._loadToken = (this._loadToken || 0) + 1;
    const card = this._loadCard || (this._loadCard = Object.assign(document.createElement('div'), {
      style: 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:#0b0d10;color:#e8e2d0;font:700 18px system-ui,sans-serif;letter-spacing:.18em',
    }));
    card.textContent = 'LOADING CITY...';
    document.body.appendChild(card);
    const go = () => { if (token !== this._loadToken) return; this._loadToken++; card.remove(); this._startRound(mode); };
    Promise.race([fac.ready, new Promise((r) => setTimeout(r, 25000))]).then(go, go);
  }

  _startRound(mode = 'tdm') {
    this._clearTimers();
    this.ctx.player.lockOn = false;
    const { world, player } = this.ctx;
    this.mode = mode;
    this.state = 'live';
    this.roundT = 0;
    this.time = 0;
    this.pendingBooms = [];
    this._clearBotGrenades();
    this.roundKills = 0;
    this.domScore = { you: 0, foe: 0 };
    this.respawnQueue = [];
    this.waveQueue = [];
    const fac = this._applyMap(mode);
    if (this.stealth && mode !== 'stealth') this.stealth.stop();
    this._night(mode === 'zom');
    if (this.ctx.missions) this.ctx.missions.resetRound();

    // clear old bots + any domination dressing
    for (const b of this.bots) this.removeBot(b, true);
    this.bots = [];
    this._clearZones();

    // reset world dynamics
    world.resetDynamic();

    // player (facing the hangar across the deck; clear of the hover crate at -8,14)
    if (fac) player.reset(fac.spawns.player[0], fac.spawns.player[2], fac.spawns.player[3]);
    else player.reset(-8, 18.5, 0.34);

    if (mode === 'ffa') { this._spawnFFA(fac); }
    else if (mode === 'train') { this._spawnTraining(fac); }
    else if (mode === 'zom') { this._spawnZombieMode(fac); }
    else if (mode === 'stealth') { this._spawnStealth(fac); }
    else {
      // ---- enemies (orange squad) ----
    const mk = (team, x, y, z, name, pts) => {
      const b = new Bot(this.ctx, team, x, y, z, name);
      b.patrolPts = pts;
      this.bots.push(b);
      return b;
    };
    if (fac) {
      fac.spawns.enemies.forEach((e, i) => {
        const bb = mk('enemy', e.p[0], e.p[1], e.p[2], 'E-' + (i + 1), e.patrol.map((q) => V3(q[0], q[1], q[2])));
        if (e.door) this._ambush(bb, { door: e.door, x: e.door.x, z: e.door.z, yaw: Math.atan2(e.door.x - e.p[0], e.door.z - e.p[2]) });
      });
      fac.spawns.allies.forEach((p, i) => mk('ally', p[0], p[1], p[2], 'A-' + (i + 1), []));
      this.pusher1 = this.pusher2 = null;
      this.pushersStarted = true;
      if (mode === 'dom') this._setupDom(mk, fac);
    } else {
    // beat 1: hangar entrance
    const e1 = mk('enemy', -25, 0, -31, 'E-1', [V3(-30, 0, -31), V3(-20, 0, -31)]);
    this._ambush(e1, { hangar: true, x: -25, z: -25.5, r: 30, wait: 22, yaw: 0 });
    // beat 2: behind shuttle landing gear
    mk('enemy', -34.2, 0.5, 6.2, 'E-2', [V3(-33.5, 0.5, 6), V3(-35.2, 0.5, 9.5)]);
    // beat 3: catwalk beside the fuel canister
    mk('enemy', 8, 4.2, 41, 'E-3', [V3(6, 4.2, 41), V3(12, 4.2, 41)]);
    // extra hostile covering the hangar mouth
    const e6 = mk('enemy', -20, 0, -33, 'E-6', [V3(-21, 0, -33), V3(-16, 0, -33)]);
    this._ambush(e6, { hangar: true, x: -25, z: -25.5, r: 30, wait: 22, yaw: 0 });
    // beat 5/7: pushers waiting on the east pad
    this.pusher1 = mk('enemy', 35, 5, -10, 'E-4', []);
    this.pusher2 = mk('enemy', 41, 5, -14, 'E-5', []);
    this.pushersStarted = false;

      // ---- allies (purple) ----
      mk('ally', -14, 0, 10, 'A-1', [V3(-14, 0, 10), V3(-24, 0, -6), V3(-25, 0, -22)]);
      mk('ally', -18, 0, 16, 'A-2', [V3(-18, 0, 16), V3(-30, 0, 2), V3(-36, 0.5, 4)]);

      if (mode === 'dom') this._setupDom(mk);
    }
    }

    // open hangar door shortly after start (teal glow beat)
    if (!fac && (mode === 'ffa' || mode === 'train' || mode === 'zom')) setTimeout(() => { if (this.state === 'live') this.ctx.world.openHangarDoor(); }, 600);

    this.ctx.dom.crosshair.classList.add('on');
  }

  // ---- zombie survival ----
  _night(on) {
    const { world, audio, camera, bodycam } = this.ctx;
    const bc = !!(bodycam && bodycam.on);
    const daylight = world.facility.on && (world.facility.key === 'abuja' || world.facility.key === 'station' || world.facility.key === 'lagos' || world.facility.key === 'downtown' || world.facility.key === 'kaduna');
    if (!world.facility.on || daylight) world.setZombieNight(on || bc, on ? 'red' : 'blue');
    if (daylight) world.facility.setNight(on || bc);
    audio.horrorBed(on);
    if (!this.flash) {
      this.flash = new THREE.SpotLight(0xfff1d6, 0, 60, 0.42, 0.75, 1.7);
      this.flash.position.set(0.12, -0.12, 0);
      this.flash.target.position.set(0, 0, -6);
      camera.add(this.flash, this.flash.target);
    }
    const indoor = world.facility.on && !daylight;
    // Physical falloff (decay 2, intensity in candela). Full power only in zombie night or bodycam;
    // on the facility the beam doubles as a soft corridor fill. The old 95-160 with decay 1.15
    // nuked every close wall to pure white.
    this.flash.angle = indoor ? 0.58 : 0.44;
    this.flash.penumbra = indoor ? 0.65 : 0.8;
    this.flash.decay = 2;
    this.flash.distance = indoor ? 34 : 26;
    this.flash.intensity = world.facility.village ? 0 : indoor ? (on ? 48 : bc ? 34 : 20) : (on || bc) ? 26 : 0;
  }

  _spawnStealth(fac) {
    if (!this.stealth) this.stealth = new Stealth(this.ctx);
    this.stealth.bodies = [];
    this.pusher1 = this.pusher2 = null; this.pushersStarted = true;
    fac.spawns.guards.forEach((g, i) => {
      const b = new Bot(this.ctx, 'enemy', g.p[0], g.p[1], g.p[2], 'G-' + (i + 1));
      b.patrolPts = (g.patrol || []).map((q) => V3(q[0], q[1], q[2]));
      b.st = { aw: 0, sus: false, t: Math.random() * 6 };
      if (g.sentry !== undefined) b.yaw = g.sentry;
      b.speed = b.baseSpeed = 3.4;
      if (g.sniper) { // tower sniper: long narrow view, one hard-hitting shot after a red laser warning
        b.sniper = true; b.vr = 80; b.vcone = 0.32; b.sweep = 1.6; b.hp = 70;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite('rgba(255,255,255,1)', 'rgba(255,230,160,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        sp.position.set(0, 1.45, 0.75); b.group.add(sp); b.glint = sp;
      }
      this.bots.push(b);
    });
    this.ctx.player.switchWeapon(3); // silenced rifle
    this.stealth.start(fac);
    window.dispatchEvent(new CustomEvent('ks-banner', { detail: { title: 'STEALTH MISSION', sub: 'Plant 3 charges · reach the north gate' } }));
    Naija.say('stealthStart');
  }

  _spawnZombieMode(fac) {
    this.facZ = fac || null;
    this.wave = 0; this.zomKills = 0; this.zSeq = 0; this.spawnT = 0; this.waveT = 5; this._clearing = false;
    this.zomMsg = 'GET READY';
    this.pusher1 = this.pusher2 = null;
    this.pushersStarted = true;
    this._spawnAlly(fac);
    window.dispatchEvent(new CustomEvent('ks-banner', { detail: { title: 'ZOMBIE SURVIVAL', sub: 'Hold out for 10 waves' } }));
    Naija.say('start');
  }

  _spawnAlly(fac = this.facZ) {
    const sp = fac ? fac.spawns.allies[0] : [-14, 0, 10];
    const a = new Bot(this.ctx, 'ally', sp[0], sp[1], sp[2], 'A-1');
    a.patrolPts = fac ? [] : [V3(-14, 0, 10), V3(-9, 0, 15)];
    this.bots.push(a);
  }

  zombiesAlive() {
    let n = 0;
    for (const b of this.bots) if (b.alive && b.isZombie) n++;
    return n;
  }

  zombiesLeft() { return this.zombiesAlive() + (this.waveQueue ? this.waveQueue.length : 0); }

  _nextWave() {
    const n = ++this.wave;
    const total = 6 + n * 3;
    const q = [];
    const brutes = n >= 3 ? Math.floor(n / 3) : 0;
    for (let i = 0; i < brutes; i++) q.push('brute');
    const heavies = n >= 2 ? Math.min(4, Math.ceil(n / 2)) : 0;
    for (let i = 0; i < heavies; i++) q.push('heavy');
    const runnerW = n >= 2 ? Math.min(0.45, 0.15 + 0.03 * n) : 0;
    const lurchW = n >= 4 ? Math.min(0.3, 0.1 + 0.02 * n) : 0;
    const huskW = n >= 2 ? 0.2 : 0;
    while (q.length < total) {
      const r = Math.random();
      q.push(r < runnerW ? 'runner'
        : r < runnerW + lurchW ? 'lurcher'
        : r < runnerW + lurchW + huskW ? 'husk' : 'walker');
    }
    for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]]; }
    this.waveQueue = q;
    this.spawnT = 1.2;
    this._clearing = false;

    const p = this.ctx.player;
    if (n > 1 && p.alive) { // supply drop between waves
      p.hp = Math.min(CONFIG.PLAYER_HP, p.hp + 35);
      p.mags = WEAPONS.map((w) => w.mag);
      p.ammo = p.mags[p.wi];
      p.grenades = Math.min(CONFIG.GRENADES + 2, p.grenades + 1);
    }
    if (!this.bots.some((b) => b.alive && b.team === 'ally')) this._spawnAlly();
    this.ctx.audio.waveHorn();
    window.dispatchEvent(new CustomEvent('ks-banner', { detail: {
      title: n >= 10 ? 'NA TODAY! FINAL WAVE' : n === 1 ? 'DEM DON ENTER!' : 'WAVE ' + n, sub: total + ' undead dey come' } }));
    this._calledBrute = false;
    Naija.say(n >= 10 ? 'final' : 'waveStart');
  }

  _spawnOne() {
    const cap = matchMedia('(pointer: coarse)').matches ? 10 : 16;
    if (this.zombiesAlive() >= cap) return false;
    const pp = this.ctx.player.pos, world = this.ctx.world;
    let spot = null;
    const fz = this.facZ ? this.facZ.spawns.zombie : null;
    let spawnDoor = null;
    for (let tries = 0; tries < 14 && !spot; tries++) {
      const fe = fz ? fz[(Math.random() * fz.length) | 0] : null;
      const c = fe ? fe.p : ZOM_SPAWNS[(Math.random() * ZOM_SPAWNS.length) | 0];
      const x = c[0] + (Math.random() - 0.5) * (fe ? 3 : 6), z = c[2] + (Math.random() - 0.5) * (fe ? 3 : 6);
      spawnDoor = fe ? fe.door : null;
      const g = world.groundTop(x, z, c[1] + 1);
      if (g === -Infinity) continue;
      if (Math.hypot(x - pp.x, z - pp.z) < (tries < 9 ? 20 : 11)) continue;
      spot = { x, y: g, z };
    }
    if (!spot) return false;
    if (!this.facZ && spot.z < -28 && spot.x > -40 && spot.x < -10) { this.ctx.world.openHangarDoor(); this.ctx.audio.doorBang(0, 0.8); }
    if (spawnDoor) this.facZ.forceOpen(spawnDoor, 4.5); // the room door swings open as the horde comes through
    const type = this.waveQueue.pop();
    if ((type === 'brute' || type === 'heavy') && !this._calledBrute) { this._calledBrute = true; Naija.say('brute'); }
    let lurk = false;
    if (this.facZ && this.facZ.spawns.lurk && this.wave >= 1 && Math.random() < 0.28) { // hiding in the kiosk alleys
      const ls = this.facZ.spawns.lurk.filter((l) => Math.hypot(l.p[0] - pp.x, l.p[2] - pp.z) > 14);
      if (ls.length) { const l = ls[(Math.random() * ls.length) | 0].p; spot = { x: l[0], y: world.groundTop(l[0], l[2], 1) || 0, z: l[2] }; lurk = true; }
    }
    const z = new Zombie(this.ctx, type, spot.x, spot.y, spot.z, 'Z-' + (++this.zSeq), this.wave, { lurk });
    this.bots.push(z);
    return true;
  }

  _updateZombies(dt) {
    if (this.waveQueue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) this.spawnT = this._spawnOne() ? Math.max(0.35, 1.5 - this.wave * 0.1) : 0.5;
      this.zomMsg = 'WAVE ' + this.wave + '/10';
    } else if (this.zombiesAlive() === 0) {
      if (!this._clearing) { this._clearing = true; this.waveT = this.wave === 0 ? 5 : 6; if (this.wave > 0) Naija.say('clear'); }
      this.waveT -= dt;
      this.zomMsg = this.wave === 0 ? 'GET READY' : 'WAVE ' + this.wave + ' CLEARED · NEXT IN ' + Math.max(0, Math.ceil(this.waveT));
      if (this.waveT <= 0) {
        if (this.wave >= 10) { this.endRound(true); return; }
        this._nextWave();
      }
    } else {
      this.zomMsg = 'WAVE ' + this.wave + '/10';
    }
  }

  _spawnFFA(fac) {
    const spots = fac ? fac.spawns.ffa : [
      [-25, 0, -27], [-34, 0.5, 6], [8, 4.2, 41], [35, 5, -10], [41, 5, -14],
      [-14, 0, 10], [18, 0, 22], [-38, 0, -12],
    ];
    spots.forEach((s, i) => {
      const b = new Bot(this.ctx, 'enemy', s[0], s[1], s[2], 'F-' + (i + 1));
      b.kills = 0;
      b.patrolPts = fac ? [] : [V3(s[0], s[1], s[2]), V3(s[0] * 0.4, s[1], s[2] * 0.4)];
      const dr = fac && fac.spawns.ffaDoors[i];
      if (dr) this._ambush(b, { door: dr, x: dr.x, z: dr.z, yaw: Math.atan2(dr.x - s[0], dr.z - s[2]) });
      this.bots.push(b);
    });
    this.pusher1 = this.pusher2 = null;
    this.pushersStarted = true;
  }

  _spawnTraining(fac) {
    const spots = fac ? fac.spawns.train : [[-25, 0, -27], [-34, 0.5, 6], [8, 4.2, 41], [18, 0, 22], [-38, 0, -12], [28, 5, -10]];
    spots.forEach((s, i) => {
      const b = new Bot(this.ctx, 'enemy', s[0], s[1], s[2], 'T-' + (i + 1));
      b.patrolPts = [V3(s[0], s[1], s[2])];
      b.passive = true;
      this.bots.push(b);
    });
    this.pusher1 = this.pusher2 = null;
    this.pushersStarted = true;
  }

  // ---- domination ----
  _setupDom(mk, fac) {
    const defs = fac ? fac.spawns.zones : [
      { id: 'A', x: 0, y: 0.15, z: 2 },
      { id: 'B', x: 38, y: 5.15, z: -12 },
      { id: 'C', x: -20, y: 0.15, z: -28 },
    ];
    const TEAL = 0x35e0d0, ORANGE = 0xff5a2a;
    for (const d of defs) {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(5.5, 0.18, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0x8a949c, transparent: true, opacity: 0.85, toneMapped: false }));
      ring.rotation.x = -Math.PI / 2;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(5.2, 5.2, 9, 32, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x8a949c, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
      beam.position.y = 4.5;
      // letter sprite
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const g2 = cv.getContext('2d');
      g2.font = 'bold 92px Rajdhani, sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
      g2.fillStyle = '#eef2f5'; g2.fillText(d.id, 64, 68);
      const tex = new THREE.CanvasTexture(cv);
      const letter = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
      letter.scale.set(2.4, 2.4, 1); letter.position.y = 7.4;
      grp.add(ring, beam, letter);
      grp.position.set(d.x, d.y, d.z);
      this.ctx.scene.add(grp);
      this.zones.push({ ...d, grp, ring, beam, letter, owner: 0, prog: 0 });
    }
    // bots hold the zones: allies A+C, enemies B+C
    for (const b of this.bots) {
      const zs = b.team === 'ally' ? ['A', 'C'] : ['B', 'C'];
      b.patrolPts = zs.map((id) => { const z = this.zones.find((q) => q.id === id); return V3(z.x + (Math.random() * 6 - 3), z.y - 0.15, z.z + (Math.random() * 6 - 3)); });
    }
  }

  _clearBotGrenades() {
    for (const g of this.botGrenades || []) this.ctx.scene.remove(g.mesh);
    this.botGrenades = [];
  }

  _updateBotGrenades(dt) {
    for (let i = this.botGrenades.length - 1; i >= 0; i--) {
      const g = this.botGrenades[i];
      g.t += dt;
      g.vel.y -= CONFIG.GRAVITY * dt;
      g.mesh.position.addScaledVector(g.vel, dt);
      g.mesh.rotation.x += dt * 9;
      const ground = this.ctx.world.groundTop(g.mesh.position.x, g.mesh.position.z, g.mesh.position.y + 0.3);
      if (g.t >= g.T || (ground !== -Infinity && g.mesh.position.y <= ground + 0.1 && g.t > 0.3)) {
        const p = g.mesh.position.clone();
        this.ctx.scene.remove(g.mesh);
        this.botGrenades.splice(i, 1);
        if (this.state === 'live') this.explodeGrenade(p);
      }
    }
  }

  _clearZones() {
    for (const z of this.zones) this.ctx.scene.remove(z.grp);
    this.zones = [];
  }

  _updateDom(dt) {
    const col = (o) => o === 1 ? 0x35e0d0 : o === -1 ? 0xff5a2a : 0x8a949c;
    for (const z of this.zones) {
      let teal = 0, orange = 0;
      const p = this.ctx.player;
      if (p.alive && Math.hypot(p.pos.x - z.x, p.pos.z - z.z) < 5.5 && Math.abs(p.pos.y - z.y) < 5) teal++;
      for (const b of this.bots) {
        if (!b.alive) continue;
        if (Math.hypot(b.pos.x - z.x, b.pos.z - z.z) < 5.5 && Math.abs(b.pos.y - z.y) < 5) {
          if (b.team === 'ally') teal++; else orange++;
        }
      }
      const dir = teal > orange ? 1 : orange > teal ? -1 : 0;
      if (dir !== 0) {
        z.prog = THREE.MathUtils.clamp(z.prog + dir * dt * (0.28 + 0.1 * Math.max(teal, orange)), -1, 1);
        const o = z.prog >= 1 ? 1 : z.prog <= -1 ? -1 : 0;
        if (o !== z.owner) {
          z.owner = o;
          const c = new THREE.Color(col(o));
          z.ring.material.color.copy(c);
          z.beam.material.color.copy(c);
          z.beam.material.opacity = o === 0 ? 0.1 : 0.16;
          if (!this.demoMode) this.ctx.audio.killTick();
        }
      }
    }
    this._domTick = (this._domTick || 0) + dt;
    if (this._domTick >= 1) {
      this._domTick -= 1;
      for (const z of this.zones) {
        if (z.owner === 1) this.domScore.you += 2;
        if (z.owner === -1) this.domScore.foe += 2;
      }
      if (this.domScore.you >= 150) { this.endRound(true); return; }
      if (this.domScore.foe >= 150) { this.endRound(false); return; }
    }
  }

  _updateFFA() {
    const TARGET = 15;
    if ((this.roundKills || 0) >= TARGET) { this.endRound(true); return; }
    for (const b of this.bots) {
      if (b.alive && (b.kills || 0) >= TARGET) {
        this._ffaLostTo = b.name;
        this.endRound(false); return;
      }
    }
  }

  _updateTraining(dt) {
    for (let i = this.respawnQueue.length - 1; i >= 0; i--) {
      const r = this.respawnQueue[i];
      r.t -= dt;
      if (r.t <= 0) {
        this.respawnQueue.splice(i, 1);
        const b = new Bot(this.ctx, 'enemy', r.x, r.y, r.z, r.name);
        b.patrolPts = [V3(r.x, r.y, r.z)];
        b.passive = true;
        this.bots.push(b);
      }
    }
  }

  /** Return to the lobby without a page reload: clears combat, keeps the world. */
  /** setTimeout that is cancelled when a round is left or restarted (no ghost end-screens over the lobby) */
  _later(fn, ms) {
    this._timers = this._timers || new Set();
    const id = setTimeout(() => { this._timers.delete(id); fn(); }, ms);
    this._timers.add(id);
    return id;
  }

  _clearTimers() {
    if (this._timers) { for (const id of this._timers) clearTimeout(id); this._timers.clear(); }
  }

  enterLobby() {
    this._clearTimers();
    this.state = 'menu';
    this.paused = false;
    this._clearZones();
    this._clearBotGrenades();
    this.respawnQueue = [];
    this.waveQueue = [];
    this._night(false);
    for (const b of this.bots) this.removeBot(b, true);
    this.bots = [];
    this.ctx.dom.crosshair.classList.remove('on');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  endRound(won) {
    if (this.state !== 'live') return;
    this.state = 'end';
    if (this.ctx.missions && !this.demoMode) this.ctx.missions.onRoundEnd(won, this.roundKills || 0);
    const dom = this.ctx.dom;
    dom.crosshair.classList.remove('on');
    if (document.pointerLockElement) document.exitPointerLock();
    if (won) {
      dom.endOverlay.classList.remove('lost');
      dom.endBadge.textContent = this.mode === 'ffa' ? 'Top of the leaderboard' : this.mode === 'dom' ? 'All zones secured' : 'Full squad wipe';
      dom.endTitle.textContent = 'ROUND WON';
      dom.endSub.textContent = this.mode === 'dom' ? `${this.domScore.you} — ${this.domScore.foe}: the spaceport answers to you`
        : this.mode === 'ffa' ? `${this.roundKills || 0} eliminations · flawless, operator`
        : 'Flawless execution, operator';
      this.ctx.audio.winSting();
      if (this.ctx.player.alive) this.ctx.player.startInspect();
    } else {
      dom.endOverlay.classList.add('lost');
      dom.endBadge.textContent = this.mode === 'ffa' ? `${this._ffaLostTo || 'A rival'} took the crown` : this.mode === 'dom' ? 'Zones lost' : 'You were eliminated';
      dom.endTitle.textContent = 'ROUND LOST';
      dom.endSub.textContent = this.mode === 'dom' ? `${this.domScore.foe} — ${this.domScore.you}: the orange squad holds the rim`
        : this.mode === 'ffa' ? `${this._ffaLostTo ? 'Better luck next drop' : 'The orange squad holds the rim'}`
        : 'The orange squad holds the rim';
      this.ctx.audio.loseSting();
    }
    if (this.mode === 'zom') {
      dom.endTitle.textContent = won ? 'YOU SURVIVE!' : 'DEM DON FINISH YOU';
      Naija.say(won ? 'win' : 'lose');
      dom.endBadge.textContent = won ? 'Outbreak contained' : 'The horde broke through';
      dom.endSub.textContent = won ? `10 waves · ${this.zomKills || 0} undead put down` : `Fell on wave ${this.wave} · ${this.zomKills || 0} undead put down`;
    }
    if (this.mode === 'stealth') {
      const sx = this.stealth;
      dom.endTitle.textContent = won ? 'MISSION COMPLETE' : 'DEM CATCH YOU';
      Naija.say(won ? 'win' : 'lose');
      dom.endBadge.textContent = won ? (sx && sx.alerts === 0 ? 'Ghost · never seen' : 'Charges planted · gate reached') : 'Mission failed';
      dom.endSub.textContent = sx ? `${sx.planted}/3 charges · ${sx.takedowns} silent takedowns · ${sx.alerts} alarms` : '';
    }
    this._later(() => dom.endOverlay.classList.remove('hidden'), won ? 900 : 1400);
  }

  // ================= director =================
  updateDirector(dt) {
    this.roundT += dt;

    // mode-specific scoring & win checks
    if (this.mode === 'dom') { this._updateDom(dt); if (this.state !== 'live') return; }
    if (this.mode === 'ffa') { this._updateFFA(); if (this.state !== 'live') return; }
    if (this.mode === 'train') this._updateTraining(dt);
    if (this.mode === 'zom') { this._updateZombies(dt); if (this.state !== 'live') return; }
    if (this.mode === 'stealth') { if (this.stealth) this.stealth.update(dt); return; }
    const player = this.ctx.player;

    // mission zone tracking (hangar bay + sky bridge ends)
    if (this.ctx.missions && !this.demoMode) {
      const p = player.pos;
      if (p.x > -40 && p.x < -10.5 && p.z < -26 && p.z > -44 && p.y < 12) this.ctx.missions.onHangar();
      if (p.y > 4.3 && Math.abs(p.z + 10) < 2.6) {
        if (p.x < 13.6) this.ctx.missions.onBridgeSide('w');
        if (p.x > 28.2) this.ctx.missions.onBridgeSide('e');
      }
    }

    // trigger the pusher beat: player jets up, or timer, or few enemies left
    if (!this.pushersStarted) {
      const playerHigh = player.alive && player.pos.y > 2.5;
      const late = this.roundT > 14;
      const thin = this.enemiesAlive() <= 2;
      if ((playerHigh && this.roundT > 6) || late || thin) {
        this.pushersStarted = true;
        this._startPushers();
      }
    } else {
      // keep pushers hunting the player across the map
      for (const p of [this.pusher1, this.pusher2]) {
        if (!p || !p.alive) continue;
        if (!p.target && (!p.pushPath || p.pushIdx >= p.pushPath.length)) {
          if (player.alive) {
            p.pushPath = [V3(player.pos.x, player.pos.y, player.pos.z)];
            p.pushIdx = 0;
          }
        }
      }
    }
  }

  _startPushers() {
    // if the player is up high, they rocket straight up on jetpacks;
    // otherwise they push across the glass sky bridge to the deck
    const player = this.ctx.player;
    const viaBridge = [
      V3(28, 5, -10), V3(20, 5, -10), V3(13, 5, -10), V3(9, 0, -8), V3(2, 0, 0),
    ];
    for (const p of [this.pusher1, this.pusher2]) {
      if (!p || !p.alive) continue;
      if (player.alive && player.pos.y > 2.5) {
        p.pushPath = [V3(player.pos.x, player.pos.y + 0.5, player.pos.z)];
        p.pushIdx = 0;
      } else {
        p.startPush(viaBridge.map(v => v.clone()));
      }
    }
  }

  enemiesAlive() {
    let n = 0;
    for (const b of this.bots) if (b.alive && b.team === 'enemy') n++;
    return n;
  }

  // ================= bolt resolution =================
  resolveBolt(p0, p1, team) {
    const world = this.ctx.world;
    let bestT = Infinity;
    let hit = null;

    // static colliders
    for (const c of world.colliders) {
      if (c.gone) continue;
      const t = segBox(p0, p1, c.min, c.max);
      if (t >= 0 && t < bestT) {
        bestT = t;
        hit = { t, collider: c };
      }
    }

    // targets
    const ffa = this.mode === 'ffa';
    const wantTeams = team === 'enemy' ? (ffa ? ['enemy'] : ['ally']) : ['enemy'];
    for (const b of this.bots) {
      if (!b.alive || !wantTeams.includes(b.team)) continue;
      for (const s of b.hitSpheres()) {
        const t = segSphere(p0, p1, s.c, s.r);
        if (t >= 0 && t < bestT) {
          bestT = t;
          hit = { t, bot: b, head: s.head };
        }
      }
    }

    // the player (skipped in demo fly-cam mode)
    if (team === 'enemy' && this.ctx.player.alive && !this.demoMode) {
      const pl = this.ctx.player;
      const spheres = [
        { c: { x: pl.pos.x, y: pl.pos.y + 1.62, z: pl.pos.z }, r: 0.24, head: true },
        { c: { x: pl.pos.x, y: pl.pos.y + 1.05, z: pl.pos.z }, r: 0.46, head: false },
        { c: { x: pl.pos.x, y: pl.pos.y + 0.45, z: pl.pos.z }, r: 0.4, head: false },
      ];
      for (const s of spheres) {
        const t = segSphere(p0, p1, s.c, s.r);
        if (t >= 0 && t < bestT) {
          bestT = t;
          hit = { t, playerHit: true, head: s.head };
        }
      }
    }

    if (!hit) return null;
    const k = hit.t;
    hit.point = V3(p0.x + (p1.x - p0.x) * k, p0.y + (p1.y - p0.y) * k, p0.z + (p1.z - p0.z) * k);
    // approximate normal (from AABB face or sphere)
    if (hit.collider) {
      const c = hit.collider;
      const dx = Math.min(Math.abs(hit.point.x - c.min.x), Math.abs(hit.point.x - c.max.x));
      const dy = Math.min(Math.abs(hit.point.y - c.min.y), Math.abs(hit.point.y - c.max.y));
      const dz = Math.min(Math.abs(hit.point.z - c.min.z), Math.abs(hit.point.z - c.max.z));
      if (dx <= dy && dx <= dz) hit.normal = V3(hit.point.x > (c.min.x + c.max.x) / 2 ? 1 : -1, 0, 0);
      else if (dy <= dz) hit.normal = V3(0, hit.point.y > (c.min.y + c.max.y) / 2 ? 1 : -1, 0);
      else hit.normal = V3(0, 0, hit.point.z > (c.min.z + c.max.z) / 2 ? 1 : -1);
    } else if (hit.bot) {
      hit.normal = V3(p0.x - hit.point.x, p0.y - hit.point.y, p0.z - hit.point.z).normalize();
    } else {
      hit.normal = V3(0, 1, 0);
    }
    return hit;
  }

  onBoltHit(hit, bolt) {
    if (bolt.rocket) { this.explodeGrenade(hit.point.clone()); return; }
    const fx = this.ctx.fx;
    const audio = this.ctx.audio;
    const { pan, vol } = this.spatial(hit.point);

    if (hit.bot) {
      const dmg = bolt.team === 'enemy' ? CONFIG.LASER_DMG_BOT : (hit.head ? (bolt.headDmg ?? CONFIG.BOLT_DMG_HEAD) : (bolt.dmg ?? CONFIG.BOLT_DMG_BODY));
      const byPlayer = bolt.team === 'player';
      fx.impact(hit.point, hit.normal, hit.bot.T.accent);
      audio.flesh(pan, vol);
      if (byPlayer) this.flashCrosshair(hit.head ? 'kill' : 'hit');
      hit.bot.takeDamage(dmg, hit.point, byPlayer, hit.head, null, bolt.shooter);
      return;
    }
    if (hit.playerHit) {
      fx.impact(hit.point, hit.normal, COLORS.enemyLaser);
      audio.impactSizzle(0, 0.8);
      this.ctx.player.takeDamage(CONFIG.LASER_DMG_PLAYER * (hit.head ? 1.8 : 1), hit.point, bolt.dir);
      return;
    }
    // world hits
    const c = hit.collider;
    if (c && c.canister && c.canister.alive) {
      c.canister.hp -= bolt.team === 'player' ? 30 : 12;
      fx.impact(hit.point, hit.normal, 0xff8830);
      audio.impactSizzle(pan, vol);
      if (c.canister.hp <= 0) this.explodeCanister(c.canister);
      return;
    }
    if (c && c.glassPanel && c.glassPanel.alive) {
      const panel = c.glassPanel;
      panel.hp -= bolt.team === 'player' ? 36 : 20;
      fx.impact(hit.point, hit.normal, 0xbfe8ff);
      audio.glassCrack();
      if (panel.hp <= 0) {
        this.shatterPanel(panel);
      } else {
        this.ctx.world.setPanelCrack(panel, 1 - panel.hp / 70);
      }
      return;
    }
    fx.impact(hit.point, hit.normal, 0xd8dcdf);
    fx.bulletHole(hit.point, hit.normal);
    audio.impactSizzle(pan, vol);
    if (Math.random() < 0.3) audio.ricochet(pan);
  }

  // ---- lock-on assist: picks the enemy nearest your crosshair (with line of sight) and pulls the aim onto it ----
  /** Phones: slow the look speed while the crosshair is on an enemy, and remember a target that is almost on the crosshair. */
  _updateAssist(dt) {
    const pl = this.ctx.player;
    if (!this._coarse) this._coarse = { v: matchMedia('(pointer: coarse)').matches };
    if (!this._coarse.v || !pl.alive || this.state !== 'live') { pl.aimSlow = 1; pl.assistAim = null; return; }
    this._assistT = (this._assistT || 0) - dt;
    if (this._assistT <= 0) {
      this._assistT = 0.07;
      const eye = pl.eyePos(), fwd = pl.forward;
      const ray = this._assistRay || (this._assistRay = new THREE.Raycaster());
      let near = null, nearAng = 0.07, slow = false;
      for (const b of this.bots) {
        if (!b.alive || b.team !== 'enemy' || (b.spawnT !== undefined && b.spawnT < 0.7)) continue;
        const c = b.chestPos, d = V3(c.x - eye.x, c.y - eye.y, c.z - eye.z), dist = d.length();
        if (dist > 70 || dist < 0.8) continue;
        const ang = fwd.angleTo(d), reach = Math.atan2(0.55, dist) + 0.012; // body width seen from here
        if (ang > reach * 1.8) continue;
        ray.set(eye, d.clone().normalize()); ray.far = dist - 0.3;
        if (ray.intersectObjects(this.ctx.world.losMeshes, false).length) continue;
        if (ang < reach * 1.8) slow = true;
        if (ang < Math.min(nearAng, reach * 0.9)) { nearAng = ang; near = b; }
      }
      pl.aimSlow = slow ? 0.6 : 1;
      pl.assistAim = near;
    }
  }

  _updateLock(dt) {
    const pl = this.ctx.player;
    let box = this._lockBox || (this._lockBox = document.getElementById('lockBox'));
    if (!box && pl.lockOn) { // desktop: build the brackets on first use (phones get them from touch.js)
      const st = document.createElement('style');
      st.textContent = `#lockBox{position:fixed;z-index:4;pointer-events:none;display:none;transform:translate(-50%,-50%)}
        #lockBox i{position:absolute;width:22%;height:22%;border:3px solid #ff3b3b}
        #lockBox i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}#lockBox i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
        #lockBox i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}#lockBox i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}`;
      document.head.appendChild(st);
      box = document.createElement('div'); box.id = 'lockBox'; box.innerHTML = '<i></i><i></i><i></i><i></i>';
      document.body.appendChild(box); this._lockBox = box;
    }
    const hide = () => { if (box && box.style.display !== 'none') box.style.display = 'none'; pl.lockTarget = null; };
    if (!pl.lockOn || !pl.alive || this.state !== 'live') return hide();
    const eye = pl.eyePos(), fwd = pl.forward;
    const aimOf = (b) => { const c = b.chestPos, e = b.eyePos; return V3(c.x + (e.x - c.x) * 0.35, c.y + (e.y - c.y) * 0.35, c.z + (e.z - c.z) * 0.35); };
    this._lockScan = (this._lockScan || 0) - dt;
    const cur = pl.lockTarget;
    if (this._lockScan <= 0 || !cur || !cur.alive) {
      this._lockScan = 0.12;
      const ray = this._lockRay || (this._lockRay = new THREE.Raycaster());
      let best = null, bs = Infinity;
      for (const b of this.bots) {
        if (!b.alive || b.team !== 'enemy' || (b.spawnT !== undefined && b.spawnT < 0.7)) continue;
        const a = aimOf(b), d = a.clone().sub(eye), dist = d.length();
        if (dist > 90 || dist < 0.5) continue;
        const ang = fwd.angleTo(d);
        const limit = b === cur ? 1.1 : 0.75; // sticky once locked
        if (ang > limit) continue;
        ray.set(eye, d.normalize()); ray.far = dist - 0.3;
        if (ray.intersectObjects(this.ctx.world.losMeshes, false).length) continue;
        const score = ang + dist * 0.003 - (b === cur ? 0.25 : 0);
        if (score < bs) { bs = score; best = b; }
      }
      pl.lockTarget = best;
    }
    const t = pl.lockTarget;
    if (!t || !t.alive) return hide();
    const a = aimOf(t), d = a.clone().sub(eye);
    const wantYaw = Math.atan2(-d.x, -d.z), wantPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    const k = 1 - Math.exp(-11 * dt);
    let dy = wantYaw - pl.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    pl.yaw += dy * k;
    pl.pitch += (wantPitch - pl.pitch) * k;
    // red brackets on the target
    if (box) {
      const p = a.clone().project(this.ctx.camera);
      if (p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2) { box.style.display = 'none'; return; }
      const dist = d.length(), sz = Math.max(46, Math.min(150, 260 / (dist * 0.12 + 1)));
      box.style.display = 'block';
      box.style.left = ((p.x * 0.5 + 0.5) * innerWidth) + 'px';
      box.style.top = ((-p.y * 0.5 + 0.5) * innerHeight) + 'px';
      box.style.width = box.style.height = sz + 'px';
    }
  }

  flashCrosshair(kind) {
    const ch = this.ctx.dom.crosshair;
    ch.classList.add(kind);
    clearTimeout(this._chT);
    this._chT = setTimeout(() => ch.classList.remove('hit', 'kill'), kind === 'kill' ? 160 : 90);
  }

  shatterPanel(panel) {
    panel.alive = false;
    panel.collider.gone = true;
    panel.mesh.visible = false;
    panel.crack.visible = false;
    this.ctx.fx.glassBurst(panel.pos, panel.size.x, panel.size.z);
    const { vol } = this.spatial(panel.pos);
    this.ctx.audio.glassShatter(vol);
  }

  // ================= explosions =================
  explodeCanister(can) {
    if (!can.alive) return;
    can.alive = false;
    can.collider.gone = true;
    can.grp.visible = false;
    if (this.ctx.missions && !this.demoMode) this.ctx.missions.onCanister();
    this.ctx.fx.explosion(can.pos, 'orange', CONFIG.CANISTER_RADIUS);
    this.ctx.audio.explosion(this.spatial(can.pos).vol);
    this._radiusDamage(can.pos, CONFIG.CANISTER_RADIUS, CONFIG.CANISTER_DMG, CONFIG.CANISTER_IMPULSE, true);
    this.ctx.player.shake = Math.min(1.4, this.ctx.player.shake + 0.55);
    // chain other canisters
    for (const other of this.ctx.world.canisters) {
      if (!other.alive) continue;
      if (other.pos.distanceTo(can.pos) < CONFIG.CANISTER_RADIUS) {
        this.pendingBooms.push({ t: 0.16, fn: () => this.explodeCanister(other) });
      }
    }
    // shatter nearby glass
    for (const panel of this.ctx.world.glassPanels) {
      if (panel.alive && panel.pos.distanceTo(can.pos) < CONFIG.CANISTER_RADIUS + 1) this.shatterPanel(panel);
    }
  }

  explodeGrenade(pos) {
    this.ctx.fx.explosion(pos, 'orange', CONFIG.GRENADE_RADIUS);
    this.ctx.audio.explosion(this.spatial(pos).vol);
    this._radiusDamage(pos, CONFIG.GRENADE_RADIUS, CONFIG.GRENADE_DMG, CONFIG.GRENADE_IMPULSE, true);
    this.ctx.player.shake = Math.min(1.4, this.ctx.player.shake + 0.5);
    // self damage reduced (disabled in demo mode)
    const d = pos.distanceTo(this.ctx.player.eyePos());
    if (d < CONFIG.GRENADE_RADIUS && this.ctx.player.alive && !this.demoMode) {
      this.ctx.player.takeDamage(40 * (1 - d / CONFIG.GRENADE_RADIUS), pos);
    }
    for (const panel of this.ctx.world.glassPanels) {
      if (panel.alive && panel.pos.distanceTo(pos) < CONFIG.GRENADE_RADIUS + 1.5) this.shatterPanel(panel);
    }
    for (const other of this.ctx.world.canisters) {
      if (other.alive && other.pos.distanceTo(pos) < CONFIG.GRENADE_RADIUS) {
        this.pendingBooms.push({ t: 0.14, fn: () => this.explodeCanister(other) });
      }
    }
  }

  _radiusDamage(pos, radius, dmg, impulse, launch) {
    for (const b of this.bots) {
      if (!b.alive) continue;
      const d = b.chestPos.distanceTo(pos);
      if (d > radius) continue;
      const falloff = 1 - d / radius;
      const dir = b.chestPos.clone().sub(pos).normalize();
      if (dir.y < 0.35) dir.y = 0.35 + Math.random() * 0.3; // launch upward
      dir.normalize();
      b.vel.addScaledVector(dir, impulse * falloff);
      b.vel.y += impulse * 0.45 * falloff;
      b.takeDamage(dmg * falloff, b.chestPos.clone(), true, false, dir);
    }
  }

  // ================= events =================
  onBotDeath(bot, byPlayer, silent, killer) {
    if (!silent) {
      const { pan, vol } = this.spatial(bot.pos);
      this.ctx.audio.impactSizzle(pan, vol * 0.7);
    }
    if (killer && killer.kills !== undefined && killer !== bot) killer.kills = (killer.kills || 0) + 1;
    if (byPlayer) {
      this.flashCrosshair('kill');
      this.ctx.audio.killTick();
      if (bot.team === 'enemy') {
        this.roundKills = (this.roundKills || 0) + 1;
        if (this.ctx.missions && !this.demoMode) this.ctx.missions.onKill(true);
      }
    }
    if (bot.isZombie) this.zomKills = (this.zomKills || 0) + 1;
    if (this.mode === 'zom' || this.mode === 'stealth') return; // waves / the mission decide these modes
    if (this.mode === 'train') {
      // range targets recycle themselves
      this.respawnQueue.push({ t: 1.4, x: bot.pos.x, y: bot.pos.y, z: bot.pos.z, name: bot.name });
      return;
    }
    if (this.enemiesAlive() === 0 && this.state === 'live') {
      this._later(() => this.endRound(true), 700);
    }
  }

  onPlayerDeath() {
    this.ctx.audio.bodyFall(1);
    if (this.mode === 'train') {
      // no losing in the range — redeploy on the deck pad
      const sp = [[-8, 18.5, 0.34], [20, 26, 2.6], [-30, 8, 1.2], [10, -4, 0.1]][(Math.random() * 4) | 0];
      this._later(() => { if (this.state === 'live') this.ctx.player.reset(sp[0], sp[1], sp[2]); }, 900);
      return;
    }
    this._later(() => this.endRound(false), 600);
  }

  onPlayerShot() { if (this.mode === 'stealth' && this.stealth) this.stealth.onShot(this.ctx.player.silenced); }

  removeBot(bot, immediate) {
    const idx = this.bots.indexOf(bot);
    if (idx >= 0) this.bots.splice(idx, 1);
    this.ctx.scene.remove(bot.group);
  }

  /** Stereo pan + volume for a world position, relative to the camera. */
  spatial(pos) {
    const cam = this.ctx.camera;
    const d = pos.distanceTo(cam.position);
    const vol = Math.max(0.05, 1 - d / 55);
    const dir = pos.clone().sub(cam.position).normalize();
    const right = V3(Math.cos(this.ctx.player.yaw), 0, -Math.sin(this.ctx.player.yaw));
    const pan = THREE.MathUtils.clamp(dir.dot(right) * 0.8, -0.9, 0.9);
    return { pan, vol };
  }

  // ================= main update =================
  update(dt) {
    if (this.paused) return;
    this.time += dt;
    const fac = this.ctx.world.facility;
    if (fac.on) {
      const acts = [this.ctx.player.pos];
      for (const b of this.bots) if (b.alive) acts.push(b.pos);
      fac.update(dt, acts);
    }

    // zombie zone ambience: far-off moans and shrieks from all around while the night is on
    if (this.mode === 'zom' && this.state === 'live') {
      this._ambZ = (this._ambZ ?? 3) - dt;
      if (this._ambZ <= 0) {
        this._ambZ = 3.5 + Math.random() * 5;
        const kinds = ['walker', 'husk', 'runner', 'lurcher', 'heavy', 'walker'];
        this.ctx.audio.zombieVoice(kinds[Math.floor(Math.random() * kinds.length)], Math.random() < 0.25 ? 'notice' : 'idle',
          (Math.random() - 0.5) * 1.6, 0.22 + Math.random() * 0.18, 0.85 + Math.random() * 0.4);
      }
    }

    // pending chain explosions
    for (let i = this.pendingBooms.length - 1; i >= 0; i--) {
      const pb = this.pendingBooms[i];
      pb.t -= dt;
      if (pb.t <= 0) {
        this.pendingBooms.splice(i, 1);
        pb.fn();
      }
    }

    this.ctx.world.update(dt, this.time);
    // lobby cinematic: world animates (door, flyers, glass), no combat simulation
    if (this.state === 'menu') { this.ctx.fx.update(dt); return; }
    this.ctx.player.update(dt, this.time);
    this._updateLock(dt);
    this._updateAssist(dt);
    for (const b of this.bots) b.update(dt);
    this._updateBotGrenades(dt);
    this.ctx.fx.boltSystem.update(dt, this.ctx.fx);
    this.ctx.fx.update(dt);
    // distant skirmish bed so the spaceport feels like a real battlefield
    if (this.state === 'live') {
      this._ambT = (this._ambT ?? 3) - dt;
      if (this._ambT <= 0) {
        this._ambT = 3 + Math.random() * 7;
        const ids = ['rifle', 'smg', 'rifle', 'shotgun', 'pistol'];
        const n = 1 + ((Math.random() * 4) | 0), id = ids[(Math.random() * ids.length) | 0];
        for (let i = 0; i < n; i++) setTimeout(() => {
          if (this.state === 'live') this.ctx.audio.gun(id, { far: true, vol: 0.09 + Math.random() * 0.06, pan: (Math.random() * 2 - 1) });
        }, i * (90 + Math.random() * 90));
      }
    }

    if (this.state === 'live') this.updateDirector(dt);
  }
}
