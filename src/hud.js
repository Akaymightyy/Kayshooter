// In-game HUD: minimap, health, fuel, ammo, timer, kill feed, hit marker, mission tracker, pause.
import { CONFIG } from './config.js';
import { Naija } from './naija.js';
import { MISSIONS } from './missions.js';
import { addReward, renderProfile } from './lobby.js';
import { WEAPONS } from './weapons.js';

export class Hud {
  constructor(ctx, dom, settings) {
    this.ctx = ctx; this.dom = dom; this.settings = settings;
    this.seen = new Map(); this.kills = 0; this.prevState = 'menu'; this.frame = 0; this.tick = 0;

    const el = document.createElement('div');
    el.id = 'hud'; el.className = 'off';
    el.innerHTML = `
      <div class="h-tl">
        <div class="mm"><canvas id="mm" width="120" height="120"></canvas><span class="mm-n">N</span></div>
        <div class="bars">
          <div class="bar hp"><i id="hpFill"></i><span id="hpTxt">100</span></div>
          <div class="bar fuel"><i id="fuelFill"></i><span>JET</span></div>
        </div>
        <div class="m-track" id="mTrack"></div>
      </div>
      <div class="h-tc">
        <div class="pill"><span id="hEnWrap">HOSTILES <b id="hEn">5</b></span><span class="tm" id="hTime">0:00</span><span>KILLS <b id="hKills">0</b></span></div>
        <div class="obj" id="hObj">OBJECTIVE · ELIMINATE THE ORANGE SQUAD</div>
        <div class="dombar" id="domBar" hidden>
          <span class="dz" id="dzA">A</span><span class="dz" id="dzB">B</span><span class="dz" id="dzC">C</span>
          <b class="ds you" id="dsYou">0</b><i>—</i><b class="ds foe" id="dsFoe">0</b>
        </div>
      </div>
      <div class="h-tr">
        <button class="hud-btn" id="hPause" data-tb="pause">II</button>
        <div id="feed"></div>
      </div>
      <div class="h-bc">
        <div class="wbar">${WEAPONS.map((w, i) => `<button data-tb="w${i}" data-w="${i}"><img src="${import.meta.env.BASE_URL}previews/${w.file}.png" alt="${w.name}" /><s>${i + 1}</s></button>`).join('')}</div>
        <div class="wname" id="hWname"></div>
        <div class="ammo"><b id="hAmmo">24</b><span id="hMag"></span><u id="hGren">GRN ×3</u></div>
        <div class="rld" id="hRld"><i></i><span>RELOADING</span></div>
      </div>
      <div id="hitm"><i></i><i></i><i></i><i></i></div>`;
    document.body.appendChild(el);
    const scope = document.createElement('div');
    scope.id = 'scope';
    document.body.appendChild(scope);
    const $ = (id) => el.querySelector('#' + id);
    this.e = { hud: el, hp: $('hpFill'), hpT: $('hpTxt'), fuel: $('fuelFill'), en: $('hEn'), enWrap: $('hEnWrap'), time: $('hTime'),
      kills: $('hKills'), feed: $('feed'), ammo: $('hAmmo'), gren: $('hGren'), rld: $('hRld'), hitm: $('hitm'), mm: $('mm'), mTrack: $('mTrack'),
      obj: $('hObj'), domBar: $('domBar'), dz: { A: $('dzA'), B: $('dzB'), C: $('dzC') }, dsYou: $('dsYou'), dsFoe: $('dsFoe') };
    ctx.hud = this;
    this.mmc = this.e.mm.getContext('2d');
    this.slots = [...el.querySelectorAll('.wbar button')];
    for (const b of this.slots) b.addEventListener('click', () => ctx.player.switchWeapon(+b.dataset.w));

    // hit marker follows the crosshair's hit/kill flash
    new MutationObserver(() => {
      const c = dom.crosshair.classList;
      if (c.contains('hit') || c.contains('kill')) {
        const h = this.e.hitm;
        h.classList.toggle('kill', c.contains('kill'));
        h.classList.remove('on'); void h.offsetWidth; h.classList.add('on');
      }
    }).observe(dom.crosshair, { attributes: true, attributeFilter: ['class'] });

    // pause
    const pm = document.createElement('div');
    pm.className = 'ks-modal'; pm.id = 'pauseModal';
    pm.innerHTML = `<div class="ks-card"><h2>Paused</h2>
      <button class="btn-main" id="pResume">Resume</button>
      <button class="btn-alt" id="pSet">Settings</button>
      <button class="btn-alt" id="pExit">Exit to lobby</button></div>`;
    document.body.appendChild(pm);
    const openPause = () => {
      if (ctx.game.state !== 'live') return;
      ctx.game.paused = true; pm.classList.add('open');
      if (document.pointerLockElement) document.exitPointerLock();
    };
    const resume = () => {
      pm.classList.remove('open'); ctx.game.paused = false;
      if (!('ontouchstart' in window)) { try { ctx.renderer.domElement.requestPointerLock(); } catch (e) { /* ignore */ } }
    };
    this.e.hud.querySelector('#hPause').addEventListener('click', openPause);
    window.addEventListener('ks-pause', openPause);
    window.addEventListener('ks-banner', (e) => this.banner(e.detail.title, e.detail.sub));
    pm.querySelector('#pResume').addEventListener('click', resume);
    pm.querySelector('#pSet').addEventListener('click', () => settings.open());
    pm.querySelector('#pExit').addEventListener('click', () => { pm.classList.remove('open'); window.dispatchEvent(new Event('ks-exit')); });
  }

  /** Per-mode HUD text + widgets (called once when a round goes live). */
  _paintMode() {
    const game = this.ctx.game;
    const e = this.e;
    if (game.mode === 'ffa') {
      e.enWrap.innerHTML = 'OPERATORS <b>8</b>';
      e.obj.textContent = 'FIRST TO 15 · YOU 0 · RIVAL 0';
      e.domBar.hidden = true;
    } else if (game.mode === 'dom') {
      e.enWrap.innerHTML = 'HOSTILES <b>6</b>';
      e.obj.textContent = 'HOLD ZONES A · B · C — FIRST TO 150';
      e.domBar.hidden = false;
    } else if (game.mode === 'train') {
      e.enWrap.innerHTML = 'TARGETS <b>6</b>';
      e.obj.textContent = 'TRAINING RANGE · TARGETS RESPAWN · NO LOSE STATE';
      e.domBar.hidden = true;
    } else {
      e.enWrap.innerHTML = 'HOSTILES <b>6</b>';
      e.obj.textContent = 'OBJECTIVE · ELIMINATE THE ORANGE SQUAD';
      e.domBar.hidden = true;
    }
  }

  banner(title, sub) {
    let b = document.getElementById('waveBanner');
    if (!b) { b = document.createElement('div'); b.id = 'waveBanner'; document.body.appendChild(b); }
    b.innerHTML = `<b></b><span></span>`;
    b.firstChild.textContent = title; b.lastChild.textContent = sub || '';
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  }

  /** Bodycam-style kill line: "killer ◯ GUN victim" with believable gamer tags. */
  _tag(b) {
    if (!b) return '???';
    if (b === 'you') return 'YOU';
    const POOL = ['crimson_glitch', 'belaedits111', 'Mark99', 'Caleb52', 'Theo', 'Cole89', 'nova_kid', 'xX_Rafa_Xx', 'Ayo_K', 'duskrunner', 'Tunde77', 'ghost_lagos', 'Emeka9', 'zara.fx', 'Bashir_01', 'kuda_sniper'];
    let h = 0; for (const c of String(b.name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return POOL[(h + (b.team === 'ally' ? 7 : 0)) % POOL.length];
  }
  _gun(id) { return { rifle: 'M4A1', ak: 'AK-74', smg: 'MP5', shotgun: 'M870', sniper: 'TSR-9', pistol: 'M1911', rocket: 'RPG' }[id] || 'M4A1'; }
  killLine(victim) {
    const k = victim.killedByPlayer ? 'you' : victim.killer;
    const gun = k === 'you' ? this._gun(this.ctx.player.weapon.id) : this._gun(k && k.gunId);
    return `${this._tag(k)} ◯ ${gun} ${this._tag(victim)}`;
  }

  feed(text, cls) {
    const d = document.createElement('div');
    d.className = 'fi ' + (cls || ''); d.textContent = text;
    this.e.feed.prepend(d);
    while (this.e.feed.children.length > 4) this.e.feed.lastChild.remove();
    setTimeout(() => d.remove(), 4200);
  }

  update(dt) {
    const { game, player } = this.ctx;
    const live = game.state === 'live';
    this.e.hud.classList.toggle('off', !live);

    if (live && this.prevState !== 'live') { this.kills = 0; this.seen.clear(); this.e.feed.innerHTML = ''; this._paintMode(); }
    if (!live && this.prevState === 'live') {
      const won = !this.dom.endOverlay.classList.contains('lost');
      const r = addReward(won, this.kills); renderProfile();
      const el = document.getElementById('endReward');
      if (el) el.textContent = `+${r.credits} CREDITS  ·  +${r.xp} XP`;
    }
    this.prevState = game.state;
    if (!live) return;

    // kill feed from bot deaths
    let en = 0;
    for (const b of game.bots) {
      if (b.alive && b.team === 'enemy') en++;
      const was = this.seen.get(b);
      if (was === undefined) this.seen.set(b, b.alive);
      else if (was && !b.alive) {
        this.seen.set(b, false);
        const bc = !!(this.ctx.bodycam && this.ctx.bodycam.on) && !b.isZombie;
        if (b.team === 'enemy' && b.killedByPlayer) { // 4 kills inside 5 seconds = hype line
          const t = performance.now();
          this._streak = t - (this._lastK || 0) < 5000 ? (this._streak || 0) + 1 : 1;
          this._lastK = t;
          if (this._streak === 4) Naija.say('streak');
        }
        if (b.team === 'enemy') { this.kills++; this.feed(b.isZombie ? `${b.cfg.label} DON DIE` : bc ? this.killLine(b) : `HOSTILE ${b.name} DON DIE`, b.killedByPlayer ? 'kill me' : 'kill'); }
        else this.feed(bc ? this.killLine(b) : `ALLY ${b.name} DON FALL`, 'down');
      }
    }
    const e = this.e;
    e.en.textContent = en; e.kills.textContent = this.kills;
    const t = Math.floor(game.roundT);
    e.time.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');

    // mode scoring
    if (game.mode === 'zom') {
      e.en.textContent = game.zombiesLeft();
      e.obj.textContent = `${game.zomMsg} · ${game.zombiesLeft()} LEFT`;
    }
    if (game.mode === 'stealth' && game.stealth) {
      e.enWrap.innerHTML = 'GUARDS <b>' + game.stealth.guardsLeft() + '</b>'; this._guardLbl = true;
      e.obj.textContent = game.stealth.objText;
    } else if (this._guardLbl) { this._guardLbl = false; e.enWrap.innerHTML = 'HOSTILES <b id="hEn">0</b>'; e.en = e.enWrap.querySelector('#hEn'); }
    if (game.mode === 'ffa') {
      const top = Math.max(0, ...game.bots.filter((b) => b.alive).map((b) => b.kills || 0));
      e.obj.textContent = `FIRST TO 15 · YOU ${this.kills} · RIVAL ${top}`;
    }
    if (game.mode === 'dom') {
      e.dsYou.textContent = game.domScore.you;
      e.dsFoe.textContent = game.domScore.foe;
      const cls = (o) => o === 1 ? 'on you' : o === -1 ? 'on foe' : '';
      for (const z of game.zones) e.dz[z.id].className = 'dz ' + cls(z.owner);
    }

    const hp = Math.max(0, player.hp) / CONFIG.PLAYER_HP;
    if (hp > 0 && hp < 0.3) Naija.say('lowHp');
    e.hp.style.width = (hp * 100) + '%';
    e.hp.style.background = hp < 0.3 ? 'var(--red)' : 'var(--olive-hi)';
    e.hpT.textContent = Math.ceil(Math.max(0, player.hp));
    e.fuel.style.width = Math.max(0, player.fuel / CONFIG.JET_MAX_FUEL) * 100 + '%';
    e.ammo.textContent = player.ammo;
    e.ammo.classList.toggle('low', player.ammo <= player.weapon.mag * 0.25);
    e.hud.querySelector('#hWname').textContent = player.weapon.name;
    e.hud.querySelector('#hMag').textContent = '/ ' + player.weapon.mag;
    this.slots.forEach((b, i) => b.classList.toggle('on', i === player.wi));
    e.gren.textContent = 'GRN ×' + player.grenades;
    e.rld.classList.toggle('on', player.reloadT >= 0);
    if (player.reloadT >= 0) e.rld.firstElementChild.style.width = Math.min(100, player.reloadT / player.weapon.reload * 100) + '%';

    if ((this.frame++ & 1) === 0) this.minimap(game, player);
    if ((this.frame & 15) === 0) this.missionTrack();
  }

  missionTrack() {
    const ms = this.ctx.missions;
    if (!ms) return;
    const rows = MISSIONS.filter((m) => !ms.done[m.id]).slice(0, 2).map((m) => {
      const cur = Math.min(m.prog(ms.round), m.target);
      return `<div class="mi"><span>◆ ${m.name}</span><b>${cur}/${m.target}</b></div>`;
    }).join('');
    if (this._mRows !== rows) { this.e.mTrack.innerHTML = rows; this._mRows = rows; }
  }

  minimap(game, player) {
    const c = this.mmc, S = 120, s = 0.9, y = player.yaw, cs = Math.cos(y), sn = Math.sin(y);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath(); c.arc(60, 60, 59, 0, Math.PI * 2); c.clip();
    c.fillStyle = 'rgba(8,10,9,.78)'; c.fillRect(0, 0, S, S);
    c.setTransform(s * cs, s * sn, -s * sn, s * cs,
      60 - s * (player.pos.x * cs - player.pos.z * sn), 60 - s * (player.pos.x * sn + player.pos.z * cs));
    c.fillStyle = 'rgba(205,210,215,.3)'; c.fillRect(-60, -45, 120, 90);
    c.strokeStyle = 'rgba(220,224,228,.75)'; c.lineWidth = 1 / s; c.strokeRect(-60, -45, 120, 90);
    for (const b of game.bots) {
      if (!b.alive) continue;
      c.fillStyle = b.team === 'enemy' ? '#ff5a2a' : '#8fd05a';
      c.beginPath(); c.arc(b.pos.x, b.pos.z, 2.6 / s * 0.9, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(60, 52); c.lineTo(65, 66); c.lineTo(60, 63); c.lineTo(55, 66); c.closePath(); c.fill();
  }
}
