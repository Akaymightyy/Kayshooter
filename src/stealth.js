// Stealth Mission (Bellfall style): plant three charges around the village, then reach the north gate without
// being seen. Guards patrol with a vision cone, build up awareness and turn into the normal combat AI once they
// spot you. Silenced guns are quiet, loud ones wake the village. Knife takedowns from behind, binoculars mark
// guards through walls, crouch to stay hidden. HUD: objective, interaction prompt, awareness rings, markers.
import * as THREE from 'three';
import { Naija } from './naija.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const PLANT_T = 2.4;     // seconds holding E at a site
const TAKEDOWN_R = 2.3;  // metres

export class Stealth {
  constructor(ctx) {
    this.ctx = ctx;
    this.active = false;
    this.sites = []; this.gate = null;
    this.planted = 0; this.phase = 'plant'; this.plantT = 0;
    this.alerts = 0; this.takedowns = 0; this.objText = '';
    this._build();
  }

  _build() {
    const st = document.createElement('style');
    st.textContent = `
      #stl { position: fixed; inset: 0; z-index: 4; pointer-events: none; display: none; }
      body.stealth #stl { display: block; }
      #stl .mk { position: absolute; transform: translate(-50%,-50%); font: 700 11px/1 system-ui, sans-serif; letter-spacing: .08em;
        color: #ffe9a8; text-shadow: 0 1px 3px #000; text-align: center; white-space: nowrap; }
      #stl .mk i { display: block; width: 16px; height: 16px; margin: 0 auto 3px; border: 2px solid #ffc040; transform: rotate(45deg); background: rgba(255,192,64,.25); }
      #stl .mk.done i { border-color: #6fd79a; background: rgba(111,215,154,.4); }
      #stl .mk.gate i { border-color: #6fd79a; }
      #stl .aw { position: absolute; width: 30px; height: 30px; border-radius: 50%; transform: translate(-50%,-50%);
        display: none; align-items: center; justify-content: center; font: 900 15px/1 system-ui; color: #fff; text-shadow: 0 1px 2px #000; }
      #stl .aw::before { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(var(--c,#ffd23a) calc(var(--p,0)*360deg), rgba(0,0,0,.45) 0); -webkit-mask: radial-gradient(circle, transparent 9px, #000 10px); mask: radial-gradient(circle, transparent 9px, #000 10px); }
      #stl .aw.mkd { display: flex; }
      #stl .aw.mkd.calm::after { content: ''; position: absolute; width: 10px; height: 10px; background: #ff5a3a; transform: rotate(45deg); opacity: .9; }
      #stlObj { position: fixed; left: 14px; top: 96px; z-index: 4; pointer-events: none; display: none; max-width: 52vw;
        font: 700 12px/1.35 system-ui, sans-serif; letter-spacing: .1em; color: #f2ecd8; text-shadow: 0 1px 3px #000; }
      body.stealth #stlObj { display: block; }
      #stlObj b { display: block; font-size: 9px; letter-spacing: .3em; color: #ffc040; margin-bottom: 2px; }
      #stlPrompt { position: fixed; left: 50%; top: 62%; transform: translateX(-50%); z-index: 4; pointer-events: none; display: none;
        padding: 8px 18px; background: rgba(8,10,9,.7); border: 1px solid rgba(255,192,64,.7); color: #fff; font: 800 13px system-ui; letter-spacing: .14em; text-align: center; }
      #stlPrompt .bar { margin-top: 6px; height: 4px; background: rgba(255,255,255,.2); } #stlPrompt .bar i { display: block; height: 100%; width: 0; background: #ffc040; }
      #stlVig { position: fixed; inset: 0; z-index: 3; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(190,20,10,.55) 100%); transition: opacity .15s; }
      #stlHint { position: fixed; right: 14px; top: 96px; z-index: 4; pointer-events: none; display: none; text-align: right; font: 700 10px/1.5 system-ui; letter-spacing: .1em; color: rgba(240,236,216,.8); text-shadow: 0 1px 3px #000; }
      body.stealth #stlHint { display: block; } body.coarse #stlHint { display: none; }
      body:not(.stealth) #touchUI .stb { display: none !important; }
    `;
    document.head.appendChild(st);
    const root = document.createElement('div'); root.id = 'stl';
    document.body.appendChild(root);
    this.root = root;
    this.mkEls = [];
    this.awEls = [];
    for (let i = 0; i < 18; i++) { const d = document.createElement('div'); d.className = 'aw'; d.textContent = ''; root.appendChild(d); this.awEls.push(d); }
    this.objEl = document.createElement('div'); this.objEl.id = 'stlObj'; document.body.appendChild(this.objEl);
    this.promptEl = document.createElement('div'); this.promptEl.id = 'stlPrompt'; document.body.appendChild(this.promptEl);
    this.vig = document.createElement('div'); this.vig.id = 'stlVig'; document.body.appendChild(this.vig);
    this.hintEl = document.createElement('div'); this.hintEl.id = 'stlHint';
    this.hintEl.innerHTML = 'C · CROUCH<br>E · ACT / PLANT / TAKEDOWN<br>B · BINOCULARS (MARK)<br>QUIET: PISTOL · SNIPER';
    document.body.appendChild(this.hintEl);
    if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('coarse');
  }

  /** start the mission on the village map */
  start(map) {
    this.active = true;
    this.map = map;
    document.body.classList.add('stealth');
    this.sites = map.spawns.sites.map((s) => ({ ...s, done: false }));
    this.gate = map.spawns.gate;
    this.planted = 0; this.phase = 'plant'; this.plantT = 0; this.alerts = 0; this.takedowns = 0;
    this.alertedNow = false; this.eKey = false; this.noise = 0;
    this.sites.forEach((s, i) => { map.beams[i].visible = true; });
    map.gateBeam.visible = false;
    this.mkEls.forEach((e) => e.remove()); this.mkEls = [];
    for (const s of this.sites) { const e = document.createElement('div'); e.className = 'mk'; e.innerHTML = `<i></i><span></span>`; this.root.appendChild(e); this.mkEls.push(e); s.el = e; }
    const g = document.createElement('div'); g.className = 'mk gate'; g.innerHTML = '<i></i><span></span>'; g.style.display = 'none'; this.root.appendChild(g); this.mkEls.push(g); this.gateEl = g;
    this.ctx.player.crouch = false;
    this._setObj();
  }

  stop() {
    this.active = false;
    document.body.classList.remove('stealth');
    this.promptEl.style.display = 'none'; this.vig.style.opacity = 0;
    this.mkEls.forEach((e) => e.remove()); this.mkEls = [];
    if (this.ctx.player) this.ctx.player.crouch = false;
  }

  guards() { return this.ctx.game.bots.filter((b) => b.alive && b.team === 'enemy'); }
  guardsLeft() { return this.guards().length; }

  _setObj() {
    if (this.phase === 'plant') this.objText = `PLANT CHARGES ${this.planted}/3`;
    else if (this.phase === 'gate') this.objText = 'REACH THE NORTH GATE';
    else this.objText = 'MISSION COMPLETE';
    this.objEl.innerHTML = `<b>${this.phase === 'plant' ? 'OBJECTIVE' : 'EXTRACT'}</b>${this.objText}`;
  }

  /** a shot was fired by the player */
  onShot(silenced) {
    if (!this.active) return;
    const p = this.ctx.player.pos;
    this.noiseAt(p, silenced ? 'quiet' : 'loud');
  }

  /** make noise: 'quiet' (silenced / body fall) is heard within 10 m, 'loud' wakes everyone within 55 m */
  noiseAt(pos, kind) {
    for (const b of this.guards()) {
      if (b.alerted) continue;
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
      if (kind === 'loud') { if (d < 55) b.hear(pos, d < 30 ? 2 : 1); }
      else if (d < 10) b.hear(pos, 1);
    }
  }

  onAlert(guard) {
    this.alerts++;
    if (!this.alertedNow) { this.alertedNow = true; Naija.say('spotted'); }
    // alerted guards shout: everyone close by joins in
    for (const b of this.guards()) {
      if (b === guard || b.alerted) continue;
      if (Math.hypot(b.pos.x - guard.pos.x, b.pos.z - guard.pos.z) < 22) b.setAlert();
    }
    const player = this.ctx.player;
    this.vig.style.opacity = 1; setTimeout(() => { this.vig.style.opacity = 0; }, 700);
    this.ctx.audio.doorBang && this.ctx.audio.doorBang(0, 0.35);
    void player;
  }

  /** binoculars: mark every guard in the middle of the view (through walls for 30 s) */
  mark() {
    if (!this.active) return;
    const cam = this.ctx.camera, fwd = this.ctx.player.forward;
    let n = 0;
    for (const b of this.guards()) {
      const to = V3(b.pos.x - cam.position.x, b.pos.y + 1.6 - cam.position.y, b.pos.z - cam.position.z);
      const d = to.length();
      if (d > 90 || d < 3) continue;
      if (to.normalize().dot(fwd) > Math.cos(0.45) && b._canSee(cam.position)) { b.markT = 30; n++; }
    }
    this.ctx.audio.killTick && this.ctx.audio.killTick();
    if (n) Naija.say('marked');
  }

  _nearestGuard(maxD) {
    const p = this.ctx.player.pos; let best = null, bd = maxD;
    for (const b of this.guards()) { const d = Math.hypot(b.pos.x - p.x, b.pos.z - p.z); if (d < bd && Math.abs(b.pos.y - p.y) < 1.5) { best = b; bd = d; } }
    return best;
  }

  _takedown(b) {
    // from behind, or while the guard is not alerted to you: instant, silent
    b.takeDamage(999, b.chestPos.clone(), true, false, null, null);
    this.takedowns++;
    this.ctx.audio.bodyFall && this.ctx.audio.bodyFall(0.5);
    this.noiseAt(b.pos, 'quiet');
  }

  update(dt) {
    if (!this.active) return;
    const { player, camera } = this.ctx;
    const pp = player.pos;
    const eDown = !!player.keys['KeyE'];
    const eEdge = eDown && !this.eKey;
    this.eKey = eDown;

    // ---- interaction: plant at a site, otherwise takedown ----
    let prompt = '', progress = 0;
    let site = null;
    if (this.phase === 'plant') for (const s of this.sites) if (!s.done && Math.hypot(pp.x - s.x, pp.z - s.z) < 3) site = s;
    const guard = this._nearestGuard(TAKEDOWN_R);
    if (site) {
      prompt = `HOLD [E] · PLANT CHARGE · ${site.name}`;
      if (eDown && player.alive) {
        this.plantT += dt; progress = this.plantT / PLANT_T;
        if (this.plantT >= PLANT_T) { this._plant(site); this.plantT = 0; }
      } else this.plantT = Math.max(0, this.plantT - dt * 2);
    } else {
      this.plantT = 0;
      if (guard && !guard.alerted) {
        prompt = '[E] · SILENT TAKEDOWN';
        if (eEdge) this._takedown(guard);
      } else if (guard && guard.alerted) prompt = '';
    }
    this.promptEl.style.display = prompt ? 'block' : 'none';
    if (prompt) this.promptEl.innerHTML = prompt + (progress > 0 ? `<div class="bar"><i style="width:${Math.min(100, progress * 100)}%"></i></div>` : '');

    // ---- gate ----
    if (this.phase === 'gate' && Math.hypot(pp.x - this.gate.x, pp.z - this.gate.z) < this.gate.r) {
      this.phase = 'done'; this._setObj();
      this.ctx.game.endRound(true);
    }

    // ---- screen markers ----
    const proj = (x, y, z) => { const v = V3(x, y, z).project(camera); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight } : null; };
    for (const s of this.sites) {
      const pt = proj(s.x, 3.2, s.z);
      s.el.style.display = pt && !s.done ? 'block' : 'none';
      if (pt && !s.done) { s.el.style.left = pt.x + 'px'; s.el.style.top = pt.y + 'px'; s.el.lastChild.textContent = `${s.name} ${Math.round(Math.hypot(pp.x - s.x, pp.z - s.z))}m`; }
    }
    if (this.phase === 'gate') {
      const pt = proj(this.gate.x, 4, this.gate.z);
      this.gateEl.style.display = pt ? 'block' : 'none';
      if (pt) { this.gateEl.style.left = pt.x + 'px'; this.gateEl.style.top = pt.y + 'px'; this.gateEl.lastChild.textContent = `NORTH GATE ${Math.round(Math.hypot(pp.x - this.gate.x, pp.z - this.gate.z))}m`; }
    } else if (this.gateEl) this.gateEl.style.display = 'none';

    // ---- guard awareness rings / marks ----
    let i = 0;
    for (const b of this.guards()) {
      if (i >= this.awEls.length) break;
      const st = b.st;
      const show = st && ((st.aw > 0.04 && !b.alerted) || b.markT > 0 || b.alerted);
      if (!show) continue;
      const pt = proj(b.pos.x, b.pos.y + 2.35, b.pos.z);
      if (!pt) continue;
      const el = this.awEls[i++];
      el.className = 'aw mkd' + (st.aw < 0.04 && !b.alerted ? ' calm' : '');
      el.style.left = pt.x + 'px'; el.style.top = pt.y + 'px';
      const p = b.alerted ? 1 : Math.min(1, st.aw);
      el.style.setProperty('--p', p);
      el.style.setProperty('--c', b.alerted || p > 0.7 ? '#ff3b2a' : '#ffd23a');
      el.textContent = b.alerted ? '!' : st.aw > 0.04 ? (st.sus ? '?' : '') : '';
    }
    for (; i < this.awEls.length; i++) this.awEls[i].className = 'aw';
  }

  _plant(site) {
    site.done = true; this.planted++;
    const idx = this.sites.indexOf(site);
    this.map.beams[idx].visible = false;
    this.ctx.audio.winSting && this.ctx.audio.winSting();
    this.noiseAt(V3(site.x, 0, site.z), 'quiet');
    if (this.planted >= 3) {
      this.phase = 'gate'; this.map.gateBeam.visible = true; Naija.say('allPlanted');
    } else Naija.say('planted');
    this._setObj();
  }
}
