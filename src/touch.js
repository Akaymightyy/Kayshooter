// Phone controls: analog left joystick, right-side drag to look, on-screen buttons, haptics.
export function initTouch(player, game, dom) {
  const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches)
    || 'ontouchstart' in window
    || new URLSearchParams(location.search).has('touch'); // desktop preview of the phone UI
  if (!isTouch) return false;

  // stick side: the walking stick is fixed and always visible; buttons go to the opposite side
  let side = 'right';
  try { side = localStorage.getItem('ks_stick_side') || 'right'; } catch (e) { /* ignore */ }
  const css = document.createElement('style');
  const cssText = () => `
    html, body { touch-action: none; overscroll-behavior: none; -webkit-user-select: none; user-select: none; }
    #touchUI { position: fixed; inset: 0; z-index: 5; pointer-events: none; transition: opacity .3s; }
    #touchUI.dim { opacity: 0; }
    #touchUI .tb { position: absolute; border-radius: 50%; display: flex; align-items: center; justify-content: center;
      font: 700 12px/1 system-ui, sans-serif; letter-spacing: .08em; color: #eafffb;
      background: rgba(18,22,20,.55); border: 2px solid rgba(163,185,85,.75); pointer-events: auto; backdrop-filter: blur(3px); }
    #touchUI .tb.on { background: rgba(255,106,26,.6); }
    #tbFire { O: 22px; bottom: 90px; width: 96px; height: 96px; border-color: #ff6a1a; font-size: 15px; box-shadow: 0 0 18px rgba(255,106,26,.35); }
    #tbJump { O: 132px; bottom: 42px; width: 72px; height: 72px; }
    #tbLock { O: 24px; bottom: 204px; width: 62px; height: 62px; border-color: #ff3b3b; }
    #tbLock.lk { background: rgba(255,59,59,.65); box-shadow: 0 0 18px rgba(255,59,59,.7); }
    #tbGren { O: 96px; bottom: 156px; width: 54px; height: 54px; }
    #tbAim { O: 162px; bottom: 126px; width: 54px; height: 54px; }
    #tbAct { O: 24px; bottom: 270px; width: 66px; height: 66px; border-color: #ffc040; }
    #tbCrouch { O: 100px; bottom: 226px; width: 58px; height: 58px; font-size: 10px; }
    #tbMark { O: 174px; bottom: 196px; width: 50px; height: 50px; font-size: 10px; }
    #tbWheel { O: 96px; bottom: 296px; width: 52px; height: 52px; font-size: 10px; border-color: #ffc040; }
    #tbCrouch.on { background: rgba(163,185,85,.7); }
    #tbSide { S: 60px; bottom: 184px; width: 38px; height: 38px; font-size: 18px; opacity: .55; }
    #joyBase { position: absolute; S: 30px; bottom: 34px; width: 140px; height: 140px; border-radius: 50%; pointer-events: auto;
      border: 2px solid rgba(255,255,255,.4); background: rgba(255,255,255,.1); }
    #joyBase::after { content: ''; position: absolute; inset: 30px; border-radius: 50%; border: 1px dashed rgba(255,255,255,.2); }
    #joyKnob { position: absolute; width: 58px; height: 58px; left: 39px; top: 39px; border-radius: 50%;
      background: rgba(163,185,85,.8); box-shadow: 0 0 12px rgba(163,185,85,.5); }
    #lockBox { position: fixed; z-index: 4; pointer-events: none; display: none; border: 0 solid #ff3b3b;
      transform: translate(-50%,-50%); }
    #lockBox i { position: absolute; width: 22%; height: 22%; border: 3px solid #ff3b3b; }
    #lockBox i:nth-child(1) { left: 0; top: 0; border-right: 0; border-bottom: 0; }
    #lockBox i:nth-child(2) { right: 0; top: 0; border-left: 0; border-bottom: 0; }
    #lockBox i:nth-child(3) { left: 0; bottom: 0; border-right: 0; border-top: 0; }
    #lockBox i:nth-child(4) { right: 0; bottom: 0; border-left: 0; border-top: 0; }
  `;
  const applyCss = () => { css.textContent = cssText().replace(/\bS:/g, side + ':').replace(/\bO:/g, (side === 'right' ? 'left' : 'right') + ':'); };
  applyCss();
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'touchUI';
  ui.innerHTML = `
    <div id="joyBase"><div id="joyKnob"></div></div>
    <div id="lockBox"><i></i><i></i><i></i><i></i></div>
    <div class="tb" id="tbFire" data-tb="fire">FIRE</div>
    <div class="tb" id="tbJump" data-tb="jump">JET</div>
    <div class="tb" id="tbLock" data-tb="lock">LOCK</div>
    <div class="tb" id="tbSide" data-tb="side">⇄</div>
    <div class="tb" id="tbGren" data-tb="gren">GRN</div>
    <div class="tb" id="tbAim" data-tb="aim">AIM</div>
    <div class="tb stb" id="tbAct" data-tb="act">ACT</div>
    <div class="tb stb" id="tbCrouch" data-tb="crouch">CROUCH</div>
    <div class="tb stb" id="tbMark" data-tb="mark">MARK</div>
    <div class="tb stb" id="tbWheel" data-tb="wheel">GEAR</div>`;
  document.body.appendChild(ui);
  const joyBase = ui.querySelector('#joyBase'), joyKnob = ui.querySelector('#joyKnob');

  // hide the on-screen controls while menus are up
  const syncVis = () => {
    const live = dom.menuOverlay.classList.contains('hidden') && dom.endOverlay.classList.contains('hidden');
    ui.classList.toggle('dim', !live);
  };
  new MutationObserver(syncVis).observe(dom.menuOverlay, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(syncVis).observe(dom.endOverlay, { attributes: true, attributeFilter: ['class'] });
  syncVis();

  const roles = new Map();
  const live = () => dom.menuOverlay.classList.contains('hidden') && dom.endOverlay.classList.contains('hidden') && !document.querySelector('.ks-modal.open');
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* ignore */ } };
  const press = (k, down) => {
    if (k === 'fire') { player.mouseDown = down; if (down) { player.tap = 0.16; buzz(8); } }
    else if (k === 'jump') { player.onKey('Space', down); if (down) buzz(6); }
    else if (k === 'lock' && down) { player.lockOn = !player.lockOn; buzz(18); }
    else if (k === 'side' && down) { side = side === 'right' ? 'left' : 'right'; try { localStorage.setItem('ks_stick_side', side); } catch (e) { /* ignore */ } applyCss(); }
    else if (k === 'gren' && down) { player.onKey('KeyG', true); buzz(14); }
    else if (k === 'act') player.onKey('KeyE', down);
    else if (k === 'crouch' && down) { player.onKey('KeyC', true); ui.querySelector('#tbCrouch').classList.toggle('on', player.crouch); buzz(8); }
    else if (k === 'wheel' && down) { const sx = game.stealth; if (sx) { sx.wheelOpen ? sx.closeWheel(false) : sx.openWheel(); } buzz(10); }
    else if (k === 'mark' && down) { player.onKey('KeyB', true); buzz(12); }
    else if (k === 'aim' && down) { player.ads = !player.ads; buzz(8); }
    else if (/^w\d$/.test(k) && down) { player.switchWeapon(+k[1]); buzz(10); }
    else if (k === 'pause' && down) window.dispatchEvent(new Event('ks-pause'));
  };

  window.addEventListener('touchstart', (e) => {
    if (!live()) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const el = document.elementFromPoint(t.clientX, t.clientY);
      const btn = el && el.closest ? el.closest('[data-tb]') : null;
      if (btn) {
        roles.set(t.identifier, { type: 'btn', k: btn.dataset.tb, el: btn, lx: t.clientX, ly: t.clientY });
        btn.classList.add('on'); press(btn.dataset.tb, true);
      } else if (el && el.closest && el.closest('#joyBase') && ![...roles.values()].some((r) => r.type === 'move')) {
        const rc = joyBase.getBoundingClientRect();
        roles.set(t.identifier, { type: 'move', ox: rc.left + rc.width / 2, oy: rc.top + rc.height / 2 });
        joyKnob.style.transform = 'translate(0,0)';
        // the finger may land off-centre: start tracking right away
        const dx0 = t.clientX - (rc.left + rc.width / 2), dy0 = t.clientY - (rc.top + rc.height / 2);
        joyKnob.style.transform = `translate(${dx0}px,${dy0}px)`;
      } else {
        roles.set(t.identifier, { type: 'look', lx: t.clientX, ly: t.clientY });
      }
    }
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (!roles.size) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const r = roles.get(t.identifier);
      if (!r) continue;
      if (r.type === 'move') {
        let dx = t.clientX - r.ox, dy = t.clientY - r.oy;
        const len = Math.hypot(dx, dy), max = 56;
        if (len > max) { dx = dx / len * max; dy = dy / len * max; }
        joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
        // analog vector with a small dead zone
        const dead = 0.14;
        let ax = dx / max, ay = dy / max;
        const mag = Math.hypot(ax, ay);
        if (mag < dead) { ax = 0; ay = 0; }
        else {
          const k = (mag - dead) / (1 - dead) / mag;
          ax *= k; ay *= k;
        }
        player.touchMove = { x: ax, y: -ay };
      } else {
        const ddx = t.clientX - r.lx, ddy = t.clientY - r.ly;
        const boost = 1.6 * (1 + Math.min(Math.hypot(ddx, ddy), 36) / 36 * 0.75); // fast flicks turn further: quick 180s and snaps
        player.look(ddx * boost, ddy * boost);
        r.lx = t.clientX; r.ly = t.clientY;
      }
    }
  }, { passive: false });

  const end = (e) => {
    for (const t of e.changedTouches) {
      const r = roles.get(t.identifier);
      if (!r) continue;
      roles.delete(t.identifier);
      if (r.type === 'move') {
        player.touchMove = null;
        joyKnob.style.transform = 'translate(0,0)';
      } else if (r.type === 'btn') { r.el.classList.remove('on'); press(r.k, false); }
    }
  };
  setInterval(() => { // lock button mirrors player.lockOn (also reset when a round starts)
    const b = document.getElementById('tbLock');
    if (b) b.classList.toggle('lk', !!player.lockOn);
  }, 150);
  window.addEventListener('touchend', end);
  window.addEventListener('touchcancel', end);
  return true;
}
