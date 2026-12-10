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
    @media (max-width: 560px) { #bodycamOv { top: auto; right: auto; left: 8px; bottom: max(8px, env(safe-area-inset-bottom)); text-align: left; } }`;
  document.head.appendChild(st);

  const ov = document.createElement('div');
  ov.id = 'bodycamOv';
  ov.innerHTML = '<div class="ts"><i class="rec"></i><span id="bcTime"></span></div><div>BODYCAM 01 &nbsp; KS-10427</div><div class="dim" id="bcStats"></div>';
  document.body.appendChild(ov);
  const elTime = ov.querySelector('#bcTime'), elStats = ov.querySelector('#bcStats');

  let acc = 0, frames = 0, fps = 60;

  self.set = (on) => {
    on = !!on;
    if (on === self.on && U.bodycam.value === (on ? 1 : 0)) return;
    self.on = on;
    U.bodycam.value = on ? 1 : 0;
    U.grain.value = on ? 0.05 : base.grain;
    U.vignette.value = on ? 0.5 : base.vignette;
    if (!on) ov.classList.remove('show');
    ctx.world.setYard(on); // container yard map dressing
    game._night(game.state === 'live' && game.mode === 'zom'); // re-apply moonlit blue night
  };

  /** call every frame from the main loop */
  self.update = (dt) => {
    if (!self.on) return;
    frames++; acc += dt;
    ov.classList.toggle('show', game.state === 'live');
    if (acc >= 0.5) {
      fps = Math.round(frames / acc); frames = 0; acc = 0;
      elTime.textContent = new Date().toISOString().slice(0, 19) + 'Z';
      elStats.textContent = `FPS ${fps} | LAT N/A`;
    }
  };

  ctx.bodycam = self;
  return self;
}
