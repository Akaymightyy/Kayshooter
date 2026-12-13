// First-person claw effects: an air swipe when a zombie lunges at you, and bloody gashes on the screen when it connects.
let layer = null;
function ensure() {
  if (layer) return layer;
  const st = document.createElement('style');
  st.textContent = `
#clawLayer{position:fixed;inset:0;z-index:5;pointer-events:none;overflow:hidden}
#clawLayer svg{position:absolute;inset:0;width:100%;height:100%}
.cw-gash{fill:none;stroke-linecap:round;animation:cwFade 2.6s ease-in .15s forwards}
.cw-glow{filter:blur(2px);opacity:.85}
.cw-swipe{fill:none;stroke:rgba(235,225,210,.55);stroke-linecap:round;animation:cwFast .28s ease-in forwards}
.cw-smear{position:absolute;border-radius:50%;background:radial-gradient(circle,rgba(110,8,8,.55),rgba(110,8,8,0) 70%);animation:cwFade 2.8s ease-in forwards}
@keyframes cwDraw{to{stroke-dashoffset:0}}
@keyframes cwFade{0%{opacity:1}60%{opacity:.8}100%{opacity:0}}
@keyframes cwFast{0%{opacity:1}100%{opacity:0}}`;
  document.head.appendChild(st);
  layer = document.createElement('div'); layer.id = 'clawLayer';
  document.body.appendChild(layer);
  return layer;
}
const NS = 'http://www.w3.org/2000/svg';
function lines(cls, n, side, color, widthK, W, H) {
  // n parallel curved strokes, all sweeping the same way (side = ±1)
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none');
  const sx = W * (0.5 + side * (0.12 + Math.random() * 0.3)), sy = H * (0.1 + Math.random() * 0.25);
  const ang = (side > 0 ? 1 : -1) * (0.55 + Math.random() * 0.35), len = H * (0.55 + Math.random() * 0.25);
  const gap = W * (0.022 + Math.random() * 0.012);
  for (let k = 0; k < n; k++) {
    const ox = (k - (n - 1) / 2) * gap, oy = (Math.random() - 0.5) * 14;
    const x1 = sx + ox, y1 = sy + oy, x2 = x1 - Math.sin(ang) * len, y2 = y1 + Math.cos(ang) * len;
    const cxp = (x1 + x2) / 2 + side * len * 0.1, cyp = (y1 + y2) / 2;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cxp.toFixed(1)} ${cyp.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    const L = Math.hypot(x2 - x1, y2 - y1) * 1.15;
    p.setAttribute('class', cls); p.style.setProperty('--len', L.toFixed(0));
    p.setAttribute('stroke', color); p.setAttribute('stroke-width', ((1.6 + Math.random() * 1.8) * widthK).toFixed(1));
    svg.appendChild(p);
    if (cls === 'cw-gash') { // darker core + red glow for each gash
      const g = p.cloneNode(); g.setAttribute('class', 'cw-gash cw-glow'); g.setAttribute('stroke', '#d41c14'); g.setAttribute('stroke-width', (+p.getAttribute('stroke-width') * 2.6).toFixed(1)); svg.insertBefore(g, p);
    }
  }
  return svg;
}
/** zombie claws at the air in front of you (no damage yet): pale streaks across the screen */
export function clawSwipe(power = 1) {
  const L = ensure(), W = innerWidth, H = innerHeight, side = Math.random() < 0.5 ? -1 : 1;
  const svg = lines('cw-swipe', 4, side, 'rgba(235,225,210,.6)', 2.2 * power, W, H); L.appendChild(svg);
  setTimeout(() => svg.remove(), 500);
}
/** it connected: deep gashes that fade slowly plus a blood smear */
export function clawGash(power = 1) {
  const L = ensure(), W = innerWidth, H = innerHeight, side = Math.random() < 0.5 ? -1 : 1;
  const svg = lines('cw-gash', 3 + (power > 1.2 ? 1 : 0), side, '#4a0606', 3.4 * Math.min(1.6, power), W, H); L.appendChild(svg);
  const sm = document.createElement('div'); sm.className = 'cw-smear';
  const s = 140 + Math.random() * 160 * power; sm.style.cssText = `width:${s}px;height:${s}px;left:${W * (0.2 + Math.random() * 0.6) - s / 2}px;top:${H * (0.2 + Math.random() * 0.5) - s / 2}px`;
  L.appendChild(sm);
  setTimeout(() => { svg.remove(); sm.remove(); }, 3000);
  while (L.children.length > 14) L.firstChild.remove();
}
