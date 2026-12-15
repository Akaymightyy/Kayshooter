// Lobby: profile/rewards (saved on the device), mode cards, nav buttons, panels, toasts.
import { openLoadout, WEAPONS } from './weapons.js';

const KEY = 'ks_profile_v1';
const DEFAULTS = { credits: 1200, gold: 25, xp: 0, matches: 0, wins: 0, kills: 0, creditsEarned: 0, best: 0 };

export function getProfile() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { ...DEFAULTS }; }
}
export const levelOf = (xp) => Math.floor(xp / 500) + 1;
const RANKS = ['RECRUIT', 'OPERATOR', 'VETERAN', 'ELITE', 'SPECTRE', 'LEGEND'];
const rankOf = (lvl) => RANKS[Math.min(RANKS.length - 1, Math.floor((lvl - 1) / 3))];

/** Reward a finished round and persist career stats. */
export function addReward(won, kills = 0) {
  const p = getProfile();
  const credits = won ? 250 : 60, xp = won ? 300 : 100;
  p.credits += credits; p.xp += xp;
  p.creditsEarned = (p.creditsEarned || 0) + credits;
  p.matches = (p.matches || 0) + 1;
  if (won) p.wins = (p.wins || 0) + 1;
  p.kills = (p.kills || 0) + kills;
  p.best = Math.max(p.best || 0, kills);
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
  return { credits, xp };
}

export function toast(msg) {
  let t = document.getElementById('ksToast');
  if (!t) { t = document.createElement('div'); t.id = 'ksToast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), 1800);
}

export function renderProfile() {
  const p = getProfile();
  const $ = (id) => document.getElementById(id);
  $('lvl').textContent = levelOf(p.xp);
  $('xpFill').style.width = ((p.xp % 500) / 500 * 100) + '%';
  $('credits').textContent = p.credits.toLocaleString();
  $('gold').textContent = p.gold.toLocaleString();
}

const MODES = [
  { id: 'tdm', name: 'Team Elimination', desc: 'You + 2 mates vs 6 · wipe the enemy squad', ready: true },
  { id: 'ffa', name: 'Free For All', desc: '8 operators · first to 15', ready: true },
  { id: 'dom', name: 'Domination', desc: 'Hold zones A · B · C to 150', ready: true },
  { id: 'train', name: 'Training Ground', desc: 'Range, respawning targets', ready: true },
  { id: 'zom', name: 'Zombie Survival', desc: 'Night · 10 waves · "Dem don enter!"', ready: true },
  { id: 'stealth', name: 'Stealth Mission', desc: 'Naija village · plant 3 charges · reach the gate', ready: true },
  { id: 'br', name: 'Battle Royale', desc: 'Last squad standing' },
];

let _mode = 'tdm';
const _modeCbs = [];
export const onModeSelect = (cb) => _modeCbs.push(cb);

function setMode(m, wrap) {
  _mode = m;
  if (wrap) wrap.querySelectorAll('.mode').forEach((x) => x.classList.toggle('sel', x.dataset.i === m));
  _modeCbs.forEach((cb) => cb(m));
}

/* ================= panels (shared modal shell) ================= */
function shell(id, title) {
  let m = document.getElementById(id);
  if (!m) {
    m = document.createElement('div');
    m.className = 'ks-modal'; m.id = id;
    m.addEventListener('click', (e) => {
      if (e.target === m) m.classList.remove('open');
      const b = e.target.closest('[data-close]');
      if (b) m.classList.remove('open');
    });
    document.body.appendChild(m);
  }
  return m;
}

/* ---- Operator panel: identity, rank, career stats ---- */
function openOperator() {
  const m = shell('operatorModal', 'Operator');
  const p = getProfile();
  const lvl = levelOf(p.xp);
  const kd = p.matches ? (p.kills / p.matches).toFixed(1) : '0.0';
  const winPct = p.matches ? Math.round(p.wins / p.matches * 100) : 0;
  m.innerHTML = `<div class="ks-card op-card">
    <h2>Operator</h2>
    <div class="op-head">
      <div class="op-avatar">K</div>
      <div>
        <div class="op-rank">${rankOf(lvl)}</div>
        <div class="op-lvl">LEVEL <b>${lvl}</b> · ${p.xp % 500}/500 XP</div>
        <div class="xpbar"><i style="width:${(p.xp % 500) / 5}%"></i></div>
      </div>
    </div>
    <div class="op-grid">
      <div><b>${p.matches || 0}</b><span>MATCHES</span></div>
      <div><b>${winPct}%</b><span>WIN RATE</span></div>
      <div><b>${p.kills || 0}</b><span>ELIMINATIONS</span></div>
      <div><b>${p.best || 0}</b><span>BEST ROUND</span></div>
      <div><b>${p.wins || 0}</b><span>WINS</span></div>
      <div><b>${p.creditsEarned || 0}</b><span>CREDITS EARNED</span></div>
    </div>
    <div class="op-wallet">
      <div class="wal"><i class="dot teal"></i>${p.credits.toLocaleString()} CREDITS</div>
      <div class="wal"><i class="dot orange"></i>${p.gold.toLocaleString()} GOLD</div>
    </div>
    <button class="btn-main" data-close>Done</button></div>`;
  m.classList.add('open');
}

/* ---- Inventory panel: every weapon + grenades, tap to arm ---- */
function openInventory() {
  const m = shell('inventoryModal', 'Inventory');
  const cur = (() => { try { return localStorage.getItem('ks_loadout_v1') || 'rifle'; } catch (e) { return 'rifle'; } })();
  m.innerHTML = `<div class="ks-card inv-card">
    <h2>Inventory</h2>
    <p class="inv-hint">Tap a weapon to arm it for your next deployment.</p>
    <div class="lo-grid">${WEAPONS.map((w) => `
      <button class="lo-item${w.id === cur ? ' on' : ''}" data-arm="${w.id}">
        <img src="${import.meta.env.BASE_URL}previews/${w.file}.png" alt="" />
        <span>${w.name}</span>
        <small>DMG ${w.dmg}${w.pellets > 1 ? '×' + w.pellets : ''} · MAG ${w.mag} · ROF ${w.interval}s</small>
      </button>`).join('')}
    </div>
    <div class="inv-extra">
      <div class="inv-slot"><b>×3</b><span>FRAG GRENADES</span></div>
      <div class="inv-slot"><b>ARMOR</b><span>HULL PLATING MK-II</span></div>
      <div class="inv-slot"><b>JETPACK</b><span>ASSAULT THRUSTERS</span></div>
    </div>
    <button class="btn-main" data-close>Done</button></div>`;
  m.querySelectorAll('[data-arm]').forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem('ks_loadout_v1', b.dataset.arm); } catch (e) { /* ignore */ }
    m.querySelectorAll('.lo-item').forEach((x) => x.classList.toggle('on', x.dataset.arm === b.dataset.arm));
    const w = WEAPONS.find((q) => q.id === b.dataset.arm);
    toast(w.name + ' armed');
  }));
  m.classList.add('open');
}

/* ================= init ================= */
// city maps stream big models/textures: start loading them while the player is still in the menu
function warmMap(k) { try { if (['downtown', 'kaduna', 'village', 'ph', 'abuja', 'station', 'lagos'].includes(k)) window.__game?.ctx.world.ensureFacility(k); } catch (e) { /* ignore */ } }

export function initLobby(settings, missions) {
  renderProfile();
  const wrap = document.getElementById('modes');
  wrap.innerHTML = MODES.map((m) => `
    <button class="mode${m.id === _mode ? ' sel' : ''}" data-i="${m.id}">
      <span class="mode-name">${m.name}</span>
      <span class="mode-desc">${m.desc}</span>
      <span class="mode-tag ${m.ready ? 'ready' : ''}">${m.ready ? 'Ready' : 'Soon'}</span>
    </button>`).join('');
  // map picker: spaceport (outdoor) or underground facility (indoor corridors and rooms)
  if (!document.getElementById('mapPick')) {
    const cur = (() => { try { return localStorage.getItem('ks_map') || 'port'; } catch (e) { return 'port'; } })();
    const mp = document.createElement('div');
    mp.id = 'mapPick';
    mp.style.cssText = 'display:flex;gap:8px;align-items:center;margin:0 0 10px;max-width:520px;font:600 12px Rajdhani,system-ui,sans-serif;letter-spacing:.12em;color:#b7c0a0';
    mp.innerHTML = '<span>MAP</span>' + [['port', 'SPACEPORT'], ['facility', 'FACILITY'], ['ph', 'PORT HARCOURT'], ['abuja', 'ABUJA'], ['station', 'TOKYO STATION'], ['lagos', 'LAGOS'], ['downtown', 'DOWNTOWN'], ['kaduna', 'KADUNA']].map(([id, n]) =>
      `<button data-map="${id}" style="flex:1;padding:9px 6px;border-radius:8px;border:1px solid ${id === cur ? '#a3b955' : 'rgba(255,255,255,.18)'};background:${id === cur ? 'rgba(125,143,60,.28)' : 'rgba(0,0,0,.35)'};color:#eef2e0;font:inherit;letter-spacing:.12em">${n}</button>`).join('');
    wrap.parentNode.insertBefore(mp, wrap);
    setTimeout(() => warmMap(cur), 1500);
    mp.addEventListener('click', (e) => {
      const b = e.target.closest('[data-map]'); if (!b) return;
      try { localStorage.setItem('ks_map', b.dataset.map); } catch (err) { /* ignore */ }
      warmMap(b.dataset.map);
      mp.querySelectorAll('[data-map]').forEach((x) => {
        const on = x === b;
        x.style.borderColor = on ? '#a3b955' : 'rgba(255,255,255,.18)';
        x.style.background = on ? 'rgba(125,143,60,.28)' : 'rgba(0,0,0,.35)';
      });
      toast('MAP · ' + b.textContent);
    });
  }
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('.mode'); if (!b) return;
    const m = MODES.find((q) => q.id === b.dataset.i);
    if (!m.ready) return toast(m.name + ' — coming soon');
    setMode(m.id, wrap);
    toast('MODE · ' + m.name.toUpperCase());
  });
  document.getElementById('lobbyNav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]'); if (!b) return;
    if (b.dataset.nav === 'settings') settings.open();
    else if (b.dataset.nav === 'missions' && missions) {
      import('./missions.js').then((mod) => mod.openMissionsPanel(missions)).catch(() => toast('Missions unavailable'));
    }
    else if (b.dataset.nav === 'loadout') openLoadout();
    else if (b.dataset.nav === 'operator') openOperator();
    else if (b.dataset.nav === 'inventory') openInventory();
    else toast(b.textContent.trim() + ' — coming soon');
  });
}
