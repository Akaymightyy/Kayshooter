// Final colour pass (contrast, warmth, vignette, low-health look) + damage direction arrow.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function makeGradePass(isTouch) {
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      sat: { value: 1.12 },
      contrast: { value: 1.1 },
      warm: { value: 0.035 },
      vignette: { value: isTouch ? 0.26 : 0.34 },
      lowHp: { value: 0 },
      time: { value: 0 },
      grain: { value: isTouch ? 0 : 0.018 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float sat, contrast, warm, vignette, lowHp, time, grain;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // low health: drain colour, heartbeat pulse
        float pulse = 0.5 + 0.5 * sin(time * 7.0);
        c = mix(vec3(l), c, sat * (1.0 - 0.65 * lowHp));
        c = (c - 0.18) * contrast + 0.18;           // contrast around mid grey (linear)
        c *= vec3(1.0 + warm, 1.0, 1.0 - warm);       // slightly warm highlights
        vec2 q = vUv - 0.5;
        float v = smoothstep(0.25, 0.95, length(q * vec2(1.0, 0.9)));
        c *= 1.0 - v * (vignette + lowHp * (0.25 + 0.2 * pulse));
        c.r += lowHp * v * 0.18 * pulse;
        c += (fract(sin(dot(vUv * 913.0 + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain;
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
  });
  return pass;
}

let arrowEl = null;
let arrowT = 0;
function ensureArrow() {
  if (arrowEl) return arrowEl;
  const st = document.createElement('style');
  st.textContent = `#dmgDir{position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6;opacity:0;transition:opacity .5s ease-out}
  #dmgDir i{position:absolute;left:-46px;top:-150px;width:92px;height:46px;border-radius:92px 92px 0 0;
  background:radial-gradient(ellipse at 50% 100%,rgba(255,40,40,.9),rgba(255,40,40,0) 70%);filter:blur(1px)}`;
  document.head.appendChild(st);
  arrowEl = document.createElement('div');
  arrowEl.id = 'dmgDir';
  arrowEl.innerHTML = '<i></i>';
  document.body.appendChild(arrowEl);
  return arrowEl;
}

/** Red arc on screen pointing toward whoever hit you. angle 0 = ahead, +ve = to the right. */
export function showDamageDir(angle) {
  const el = ensureArrow();
  el.style.transition = 'none';
  el.style.transform = `rotate(${angle}rad)`;
  el.style.opacity = '1';
  clearTimeout(arrowT);
  requestAnimationFrame(() => { el.style.transition = 'opacity .7s ease-out'; el.style.opacity = '0'; });
}
