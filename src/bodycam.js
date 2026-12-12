// "Bodycam" look: fisheye + colour fringe + shake + heavy grain + blue night grade, with a live
// timestamp / REC overlay (inspired by police bodycam footage). Switch it in Settings.
export function initBodycam({ grade, game, ctx }) {
  const U = grade.uniforms;
  const base = { grain: U.grain.value, vignette: U.vignette.value };
  const self = { on: false };

  const st = document.createElement('style');
  st.textContent = `
    #bodycamOv { position: fixed; top: max(8px, env(safe-area-inset-top)); right: 62px; z-index: 3; display: none; pointer-events: none;
      text-align: right; font: 600 11px/1.35 ui-monospace, 'SF Mono', Menlo, Consolas, monospace; letter-spacing: .06em;
      color: rgba(240,244,250,.92); text-shadow: 0 1px 3px #000, 0 0 6px rgba(0,0,0,.7); }
    #bodycamOv.show { display: block; }
    #bodycamOv .ts { font-size: 13px; }
    #bodycamOv .rec { display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 50%; background: #ff2a2a; animation: bcRec 1.2s steps(2) infinite; }
    #bodycamOv .dim { opacity: .7; }
    @keyframes bcRec { 50% { opacity: 0; } }
    #bcScore { position: fixed; top: max(8px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 3; display: none; pointer-events: none;
      font: 700 12px/1 ui-monospace, 'SF Mono', Menlo, Consolas, monospace; letter-spacing: .08em; color: #eef2f7; }
    #bcScore.show { display: flex; gap: 10px; align-items: center; }
    #bcScore span { padding: 5px 9px; background: rgba(6,9,14,.62); border-bottom: 2px solid #46d0ff; }
    #bcScore span.foe { border-bottom-color: #ff6a3a; }
    #bcScore em { font-style: normal; font-size: 10px; opacity: .6; }
    body.bc .h-tc, body.bc .h-bc .wbar { display: none !important; }
    body.bc #feed { margin-top: 64px; gap: 2px; }
    body.bc .fi { background: transparent; border: 0; border-left: 2px solid rgba(255,70,70,.9); padding: 1px 6px; font: 600 10.5px/1.3 ui-monospace, Menlo, Consolas, monospace;
      letter-spacing: .03em; color: #ff7d7d; text-shadow: 0 1px 2px #000; animation: none; }
    body.bc .fi.me { border-left-color: #e8ff3a; color: #f3ffb0; background: rgba(0,0,0,.35); }
    body.bc .fi.down { color: #ff7d7d; }
    body.bc .ammo b { font: 600 30px ui-monospace, Menlo, Consolas, monospace; }
    body.bc .wname { letter-spacing: .12em; font: 600 11px ui-monospace, Menlo, Consolas, monospace; }
    @media (max-width: 560px) { #bodycamOv { top: auto; right: auto; left: 8px; bottom: max(8px, env(safe-area-inset-bottom)); text-align: left; } }`;
  document.head.appendChild(st);

  const ov = document.createElement('div');
  ov.id = 'bodycamOv';
  ov.innerHTML = '<div class="ts"><i class="rec"></i><span id="bcTime"></span></div><div>BODYCAM 01 &nbsp; KS-10427</div><div class="dim" id="bcStats"></div>';
  document.body.appendChild(ov);
  const sc = document.createElement('div');
  sc.id = 'bcScore';
  sc.innerHTML = '<span id="bcYou"></span><span class="foe" id="bcFoe"></span>';
  document.body.appendChild(sc);
  const elYou = sc.querySelector('#bcYou'), elFoe = sc.querySelector('#bcFoe');
  const elTime = ov.querySelector('#bcTime'), elStats = ov.querySelector('#bcStats');

  let acc = 0, frames = 0, fps = 60;

  let expPct = 100, expIndoor = 1;
  const applyExp = () => { U.bcExp.value = Math.max(0.5, Math.min(2.6, expPct / 100 * expIndoor)); };
  self.setExposure = (pct) => { expPct = pct; applyExp(); };
  self.setIndoor = (on) => { expIndoor = on ? 1.35 : 1; applyExp(); }; // underground map: lift the picture

  self.set = (on) => {
    on = !!on;
    if (on === self.on && U.bodycam.value === (on ? 1 : 0)) return;
    self.on = on;
    U.bodycam.value = on ? 1 : 0;
    U.grain.value = on ? 0.016 : base.grain;
    U.vignette.value = on ? 0.3 : base.vignette;
    document.body.classList.toggle('bc', on);
    if (!on) { ov.classList.remove('show'); sc.classList.remove('show'); }
    ctx.world.setYard(on); // container yard map dressing
    game._night(game.state === 'live' && game.mode === 'zom'); // re-apply moonlit blue night
  };

  /** call every frame from the main loop */
  self.update = (dt) => {
    if (!self.on) return;
    frames++; acc += dt;
    const live = game.state === 'live';
    ov.classList.toggle('show', live);
    sc.classList.toggle('show', live);
    if (live) {
      const hud = ctx.hud, kills = hud ? hud.kills : 0;
      const t = Math.floor(game.roundT), clock = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
      let left = 0;
      for (const b of game.bots) if (b.alive && b.team === 'enemy') left++;
      if (game.mode === 'zom') left = game.zombiesLeft();
      elYou.innerHTML = `YOU <b>${kills}</b> &nbsp;<em>${clock}</em>`;
      elFoe.innerHTML = `<b>${left}</b> ${game.mode === 'zom' ? 'INFECTED' : 'HOSTILES'}`;
    }
    if (acc >= 0.5) {
      fps = Math.round(frames / acc); frames = 0; acc = 0;
      elTime.textContent = new Date().toISOString().slice(0, 19) + 'Z';
      elStats.textContent = `FPS ${fps} | LAT N/A`;
    }
  };

  ctx.bodycam = self;
  return self;
}
