import './ui.css';
import { initTouch } from './touch.js';
import { initGamepad } from './gamepad.js';
import { Hud } from './hud.js';
import { initSettings } from './settings.js';
import { initLobby, onModeSelect, renderProfile } from './lobby.js';
import { Missions } from './missions.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeGradePass } from './grade.js';
import { initBodycam } from './bodycam.js';

import { CONFIG } from './config.js';
import { World } from './world.js';
import { Effects, BoltSystem } from './effects.js';
import { SoundEngine } from './audio.js';
import { Player } from './player.js';
import { Game } from './game.js';
import { initPWA } from './pwa.js';
import { preload, ensureZombies, zombiesReady } from './models.js';
import { addDecor } from './decor.js';

const dom = {
  crosshair: document.getElementById('crosshair'),
  dmgVignette: document.getElementById('dmgVignette'),
  boostVignette: document.getElementById('boostVignette'),
  menuOverlay: document.getElementById('menuOverlay'),
  endOverlay: document.getElementById('endOverlay'),
  endBadge: document.getElementById('endBadge'),
  endTitle: document.getElementById('endTitle'),
  endSub: document.getElementById('endSub'),
  startBtn: document.getElementById('startBtn'),
  againBtn: document.getElementById('againBtn'),
};

// ---------------- renderer / composer ----------------
// No WebGL (graphics acceleration off, blocked, or a very old phone): say so instead of a black screen
{
  let ok = false;
  try { const cv = document.createElement('canvas'); ok = !!(cv.getContext('webgl2') || cv.getContext('webgl')); } catch (e) { /* ignore */ }
  if (!ok) {
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0b0d0c;color:#e6ebd2;text-align:center;padding:24px;font:700 20px system-ui,sans-serif;letter-spacing:.05em"><div>3D graphics are switched off in this browser</div><div style="max-width:340px;font:500 14px/1.5 system-ui,sans-serif;color:#aeb79a;letter-spacing:0">Chrome: Settings, System, turn on "Use graphics acceleration" and restart. Or update Chrome, or open the game in another browser.</div></div>');
    throw new Error('WebGL unavailable');
  }
}
const isTouch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch, powerPreference: 'high-performance' });
// cap framebuffer size per device class: weak mobile GPUs blow up on huge targets (black-screen guard)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // refreshed from the loop (every 2nd/3rd frame on phones)
let shadowTick = 0;
renderer.shadowMap.type = isTouch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // soft edges on desktop
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.FOV, window.innerWidth / window.innerHeight, 0.08, 1400);
camera.rotation.order = 'YXZ';
scene.add(camera);

const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  // MSAA on the HDR target is unsupported/too heavy on many mobile GPUs — fall back to 0 samples there
  samples: isTouch ? 0 : 4,
  type: THREE.HalfFloatType,
});
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));

// the gun is drawn on top in its own scene, so it never clips into walls
const vmScene = new THREE.Scene();
const vmCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.02, 10);
const vmSun = new THREE.DirectionalLight(0xfff3dd, 2.0);
vmSun.position.set(-1, 2, 1.5);
vmScene.add(vmSun, new THREE.HemisphereLight(0xbfdfff, 0xc9a580, 0.9));
const vmPass = new RenderPass(vmScene, vmCamera);
vmPass.clear = false;
vmPass.clearDepth = true;
composer.addPass(vmPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.52, 0.45, 0.82);
if (isTouch) { // phones: run the glow at half size (it is soft anyway) = much cheaper blur passes
  const _bs = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => _bs(Math.max(2, w * 0.5), Math.max(2, h * 0.5));
  bloom.setSize(window.innerWidth, window.innerHeight);
}
composer.addPass(bloom);
const grade = makeGradePass(isTouch);
composer.addPass(grade);
composer.addPass(new OutputPass());

// ---------------- game objects ----------------
const ctx = { scene, camera, renderer, dom, vmCamera };
ctx.audio = new SoundEngine();
ctx.world = new World(scene, renderer);
ctx.fx = new Effects(scene);
ctx.player = new Player(ctx);
vmScene.add(ctx.player.rig);
vmScene.environment = scene.environment;
vmScene.environmentIntensity = 0.7;
const updateDecor = addDecor(ctx.world);
ctx.missions = new Missions();
ctx.game = new Game(ctx);
ctx.game.initBolts(BoltSystem);

const world = ctx.world;
const player = ctx.player;
const game = ctx.game;
const audio = ctx.audio;
const demoMode = game.demoMode;
const touchMode = initTouch(player, game, dom);
// real refraction glass on desktop, cheap blended glass on phones
world.setGlassQuality(!touchMode);
const gamepad = initGamepad(player, game);
const bodycam = initBodycam({ grade, game, ctx });
const settings = initSettings({ composer, bloom, audio: ctx.audio, player, world, renderer, bodycam });
initLobby(settings, ctx.missions);
const hud = demoMode ? null : new Hud(ctx, dom, settings);

// ---------------- flow ----------------
let assetsReady = false;
dom.startBtn.textContent = 'LOADING…';
preload()
  .catch((e) => console.warn('model load failed', e))
  .finally(() => { assetsReady = true; dom.startBtn.textContent = 'PLAY'; });

/** Cinematic orbit used by the lobby backdrop (demo + regular lobby). */
function orbitCamera(dt) {
  demoAngle += dt * 0.12;
  const r = 46;
  const cx = Math.cos(demoAngle) * r;
  const cz = Math.sin(demoAngle) * r;
  const cy = 16 + Math.sin(demoAngle * 0.7) * 5;
  camera.position.set(cx, cy, cz);
  camera.lookAt(-4, 3, -2);
}

/** Lobby state without a page reload: clears combat, shows menu, orbits the map. */
function enterLobby() {
  game.enterLobby();
  dom.menuOverlay.classList.remove('hidden');
  dom.endOverlay.classList.add('hidden');
  document.getElementById('pauseModal')?.classList.remove('open');
  hud?.e?.hud.classList.add('off');
  renderProfile();
}
window.addEventListener('ks-exit', enterLobby);

function startGame() {
  if (!assetsReady) return;
  if (!demoMode && getSelectedMode() === 'zom' && !zombiesReady()) {
    // zombies download on demand (~1.6 MB): lock the button and deploy as soon as they are in
    dom.startBtn.textContent = 'LOADING ZOMBIES…';
    dom.startBtn.disabled = true;
    ensureZombies().then(() => {
      dom.startBtn.textContent = 'PLAY';
      dom.startBtn.disabled = false;
      startGame(); // continue the deployment the player already asked for
    }).catch(() => { dom.startBtn.textContent = 'ZOMBIE PACK FAILED — CHECK CONNECTION'; dom.startBtn.disabled = false; });
    return;
  }
  audio.init();
  audio.resume();
  audio.startWind();
  settings.apply();
  document.getElementById('pauseModal')?.classList.remove('open');
  dom.menuOverlay.classList.add('hidden');
  dom.endOverlay.classList.add('hidden');
  game.paused = false;
  if (demoMode) return;
  if (touchMode) {
    try { document.documentElement.requestFullscreen().then(() => screen.orientation.lock('landscape')).catch(() => {}); } catch (e) { /* ignore */ }
  } else {
    try { renderer.domElement.requestPointerLock(); } catch (e) { /* ignore */ }
  }
  if (game.state === 'menu' || game.state === 'end') game.startRound(getSelectedMode());
}

dom.startBtn.addEventListener('click', startGame);
dom.againBtn.addEventListener('click', startGame);
document.getElementById('lobbyBtn').addEventListener('click', enterLobby);

document.addEventListener('pointerlockchange', () => {
  if (demoMode || touchMode) return;
  const locked = document.pointerLockElement === renderer.domElement;
  if (!locked && game.state === 'live' && !game.paused) {
    game.paused = true;
    dom.menuOverlay.classList.remove('hidden');
  }
  if (locked) {
    game.paused = false;
    dom.menuOverlay.classList.add('hidden');
  }
});

// selected mode comes from the lobby cards (see lobby.js)
let getSelectedMode = () => 'tdm';
onModeSelect((m) => { getSelectedMode = () => m; if (m === 'zom') ensureZombies(); });

// ---------------- input ----------------
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
  if (game.paused || demoMode || game.state !== 'live') return;
  player.onKey(e.code, true);
});
window.addEventListener('keyup', (e) => {
  if (demoMode || game.state !== 'live') return;
  player.onKey(e.code, false);
});
window.addEventListener('mousedown', (e) => {
  if (demoMode) return;
  if (document.pointerLockElement !== renderer.domElement) return;
  if (e.button === 0) { player.mouseDown = true; player.tap = 0.12; }
  if (e.button === 2) player.ads = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) player.mouseDown = false;
  if (e.button === 2) player.ads = false;
});
window.addEventListener('wheel', (e) => {
  if (document.pointerLockElement === renderer.domElement) player.switchWeapon(player.wi + Math.sign(e.deltaY));
}, { passive: true });
window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === renderer.domElement) player.look(e.movementX, e.movementY);
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  vmCamera.aspect = camera.aspect;
  vmCamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio && composer.setPixelRatio(renderer.getPixelRatio());
});

// ---------------- automatic quality (keeps phones smooth) ----------------
const maxPRfull = Math.min(window.devicePixelRatio, isTouch ? 1.5 : 1.75);
const maxPRof = () => (window.__ksLow ? Math.min(maxPRfull, 1) : maxPRfull);
const minPR = isTouch ? 0.9 : 0.9; // never go below this: lower looked blurry
let curPR = maxPRfull, adaptT = 0, adaptN = 0, adaptCalm = 0;
function setRes(pr) {
  curPR = pr;
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio && composer.setPixelRatio(pr);
  composer.setSize(window.innerWidth, window.innerHeight);
}
function adaptQuality(rawDt) {
  if (game.state !== 'live' || rawDt > 0.25) { adaptT = 0; adaptN = 0; return; } // ignore tab-switch hitches
  adaptT += rawDt; adaptN++;
  if (adaptT < 2) return;
  const fps = adaptN / adaptT;
  adaptT = 0; adaptN = 0;
  if (curPR > maxPRof()) setRes(maxPRof());
  if (fps < 40 && curPR > minPR) { setRes(Math.max(minPR, curPR - 0.1)); adaptCalm = 0; }
  else if (fps > 57 && curPR < maxPRof()) { if (++adaptCalm >= 3) { setRes(Math.min(maxPRof(), curPR + 0.1)); adaptCalm = 0; } }
  else adaptCalm = 0;
}

// ---------------- demo (cinematic orbit for screenshots) ----------------
let demoAngle = 0;

// ---------------- main loop ----------------
const clock = new THREE.Clock();
let demoStarted = false;
let frameFails = 0;

function loop() {
  requestAnimationFrame(loop);
  try {
    const rawDt = clock.getDelta();
    let dt = Math.min(rawDt, 0.05);
    adaptQuality(rawDt);

    gamepad.update(dt);

    if (demoMode) {
      if (!demoStarted && clock.elapsedTime > 0.8) {
        demoStarted = true;
        game.startRound();
        dom.menuOverlay.classList.add('hidden');
        dom.crosshair.classList.remove('on');
      }
      orbitCamera(dt);
      game.update(dt);
    } else {
      // lobby backdrop: slow orbit over the animated spaceport
      if (game.state === 'menu') orbitCamera(dt);
      game.update(dt);
      if (hud) hud.update(dt);
    }

    updateDecor(dt);
    grade.uniforms.time.value += dt;
    bodycam.update(dt);
    const lowK = game.state === 'live' ? Math.max(0, Math.min(1, (45 - player.hp) / 35)) : 0;
    grade.uniforms.lowHp.value += (lowK - grade.uniforms.lowHp.value) * Math.min(1, dt * 4);
    // shadows are the heaviest pass: redraw them every 3rd frame on phones, every 2nd when the frame rate is low
    shadowTick++;
    renderer.shadowMap.needsUpdate = isTouch ? shadowTick % 3 === 0 : (rawDt > 0.022 ? shadowTick % 2 === 0 : true);
    composer.render();
    frameFails = 0;
  } catch (err) {
    // a bad frame must never kill the render loop permanently (HUD kept ticking, world froze — old bug)
    if (++frameFails === 1) console.error('frame error:', err);
    if (frameFails > 120) throw err; // ~2s of consecutive failures: surface it for real
  }
}
loop();

// GPU context loss (mobile crash recovery): reload cleanly instead of a frozen black screen
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  console.warn('WebGL context lost — recovering');
  setTimeout(() => location.reload(), 900);
});

// debug handle
window.__game = game;


// ---- phones held upright: iOS web pages cannot lock landscape, so ask the player to turn the phone ----
(() => {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const st = document.createElement('style');
  st.textContent = `#rotHint{position:fixed;inset:0;z-index:99999;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#0b0e08;color:#e6ebd2;text-align:center;padding:24px;font:700 18px Rajdhani,system-ui,sans-serif;letter-spacing:.08em}
  #rotHint .ph{width:54px;height:92px;border:4px solid #a3b955;border-radius:12px;animation:rotph 2.2s ease-in-out infinite}
  #rotHint small{display:block;max-width:300px;font:500 13px system-ui,sans-serif;letter-spacing:.02em;color:#aeb79a;line-height:1.45}
  @keyframes rotph{0%,15%{transform:rotate(0)}55%,100%{transform:rotate(-90deg)}}
  @media (orientation:portrait){#rotHint{display:flex}}`;
  document.head.appendChild(st);
  const el = document.createElement('div');
  el.id = 'rotHint';
  el.innerHTML = '<div class="ph"></div><div>TURN YOUR PHONE SIDEWAYS</div><small>Kayshooter plays in landscape. On iPhone, if it will not turn, open Control Center and switch off the Portrait Orientation Lock (the lock icon).</small>';
  for (const ev of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  document.body.appendChild(el);
})();

initPWA();
