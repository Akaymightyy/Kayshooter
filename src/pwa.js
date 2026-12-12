// Installable app: service worker (offline + instant start) and an "install" chip on the menu.
// Android/desktop Chrome use the real install prompt; iPhone Safari has none, so it gets a short how-to.
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;

export function initPWA() {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ }); });
  }
  if (standalone()) return;

  const css = document.createElement('style');
  css.textContent = `
    #pwaChip { position: fixed; left: 14px; bottom: 14px; z-index: 30; display: none; align-items: center; gap: 10px; max-width: min(86vw, 360px);
      padding: 10px 12px 10px 14px; border-radius: 12px; background: rgba(12,16,14,.88); border: 1px solid rgba(255,122,26,.7); color: #f2ecd8;
      font: 700 12px/1.35 system-ui, sans-serif; letter-spacing: .06em; box-shadow: 0 6px 24px rgba(0,0,0,.45); }
    #pwaChip.on { display: flex; }
    #pwaChip button { font: 800 11px system-ui; letter-spacing: .12em; padding: 8px 12px; border-radius: 8px; border: 0; cursor: pointer; background: #ff7a1a; color: #111; }
    #pwaChip .x { background: transparent; color: #aaa; padding: 4px 6px; font-size: 16px; }
  `;
  document.head.appendChild(css);
  const chip = document.createElement('div'); chip.id = 'pwaChip';
  document.body.appendChild(chip);

  let deferred = null, dismissed = false;
  try { dismissed = localStorage.getItem('ks_pwa_x') === '1'; } catch (e) { /* ignore */ }
  const menu = () => document.getElementById('menuOverlay');
  const refresh = () => {
    const m = menu();
    const inMenu = !m || !m.classList.contains('hidden');
    chip.classList.toggle('on', inMenu && !dismissed && (!!deferred || isIOS));
  };
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
  const close = () => { dismissed = true; try { localStorage.setItem('ks_pwa_x', '1'); } catch (e) { /* ignore */ } refresh(); };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    chip.innerHTML = '<span>Install Kayshooter: full screen, works offline</span><button id="pwaGo">INSTALL</button><button class="x" aria-label="Close">×</button>';
    chip.querySelector('#pwaGo').onclick = async () => { chip.classList.remove('on'); deferred.prompt(); try { await deferred.userChoice; } catch (err) { /* ignore */ } deferred = null; };
    chip.querySelector('.x').onclick = close;
    refresh();
  });
  window.addEventListener('appinstalled', () => { deferred = null; chip.classList.remove('on'); dismissed = true; });
  if (isIOS) {
    chip.innerHTML = '<span>Install: tap <b>Share</b> then <b>Add to Home Screen</b></span><button class="x" aria-label="Close">×</button>';
    chip.querySelector('.x').onclick = close;
  }
  const m = menu();
  if (m) new MutationObserver(refresh).observe(m, { attributes: true, attributeFilter: ['class'] });
  refresh();
}
