// Weapon stats. Models: Quaternius + Kenney (CC0), see CREDITS.md.
export const WEAPONS = [
  { id: 'rifle', name: 'ASSAULT RIFLE', file: 'q-guns50-assaultrifle-1', char: 'AK', len: 0.78,
    mag: 30, interval: 0.11, dmg: 34, head: 75, pellets: 1, spread: 0.007, reload: 1.15, zoom: 62, kick: 0.8, speed: 170 },
  { id: 'smg', name: 'SMG', file: 'q-guns50-submachinegun-1', char: 'SMG', len: 0.6,
    mag: 40, interval: 0.07, dmg: 22, head: 45, pellets: 1, spread: 0.018, reload: 1.0, zoom: 70, kick: 0.5, speed: 160 },
  { id: 'shotgun', name: 'SHOTGUN', file: 'q-guns50-shotgun-1', char: 'Shotgun', len: 0.82,
    mag: 8, interval: 0.75, dmg: 19, head: 30, pellets: 8, spread: 0.065, reload: 1.5, zoom: 74, kick: 1.5, speed: 140 },
  { id: 'sniper', name: 'SNIPER', file: 'q-guns50-sniperrifle-1', char: 'Sniper', len: 1.0,
    mag: 5, interval: 1.1, dmg: 120, head: 220, pellets: 1, spread: 0.002, reload: 1.85, zoom: 28, kick: 1.6, speed: 320, scope: true },
  { id: 'pistol', name: 'PISTOL', file: 'q-guns50-pistol-1', char: 'Pistol', len: 0.36,
    mag: 14, interval: 0.22, dmg: 40, head: 90, pellets: 1, spread: 0.008, reload: 0.82, zoom: 72, kick: 0.7, speed: 170 },
  { id: 'rocket', name: 'ROCKET LAUNCHER', file: 'k-weapon-rocketlauncher', char: 'RocketLauncher', len: 0.9,
    mag: 3, interval: 1.0, dmg: 100, head: 100, pellets: 1, spread: 0, reload: 2.4, zoom: 68, kick: 1.6, speed: 55, rocket: true },
];

const KEY = 'ks_loadout_v1';
export function getStartWeapon() {
  try { const i = WEAPONS.findIndex((w) => w.id === localStorage.getItem(KEY)); return i < 0 ? 0 : i; } catch (e) { return 0; }
}
export function setStartWeapon(id) { try { localStorage.setItem(KEY, id); } catch (e) { /* ignore */ } }

export function openLoadout(onPick) {
  let m = document.getElementById('loadoutModal');
  if (!m) {
    m = document.createElement('div');
    m.className = 'ks-modal'; m.id = 'loadoutModal';
    document.body.appendChild(m);
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.id) { setStartWeapon(b.dataset.id); onPick && onPick(); paint(); }
      else m.classList.remove('open');
    });
  }
  const paint = () => {
    const cur = getStartWeapon();
    m.innerHTML = `<div class="ks-card lo-card"><h2>Loadout</h2><p class="lo-hint">Pick the gun you start with. All six come with you.</p>
      <div class="lo-grid">${WEAPONS.map((w, i) => `<button data-id="${w.id}" class="lo-item${i === cur ? ' on' : ''}">
        <img src="${import.meta.env.BASE_URL}previews/${w.file}.png" alt="" /><span>${w.name}</span>
        <small>DMG ${w.dmg}${w.pellets > 1 ? '×' + w.pellets : ''} · MAG ${w.mag}</small></button>`).join('')}</div>
      <button class="btn-main">Done</button></div>`;
  };
  paint(); m.classList.add('open');
}
