// WebAudio sound engine: real recorded gunshots (The Free Firearm Sound Library, CC0, see CREDITS.md)
// + synthesized handling/impact sounds. Near shots = player, far/mid shots = enemies & distance.
const _g = {};
for (const k of ['rifle_1','rifle_2','rifle_3','rifle_far','ak_1','ak_2','ak_3','ak_far','smg_1','smg_2','smg_3','smg_4','smg_far',
  'shotgun_1','shotgun_2','shotgun_3','shotgun_far','sniper_1','sniper_2','sniper_3','sniper_far','pistol_1','pistol_2','pistol_3','pistol_far']) _g[k] = k + '.mp3';
// full-length (tails kept) 44.1 kHz stereo takes cut from the original 24-bit recordings; heavy_* are used for explosions/rockets
const GUN_FILES = { ..._g, heavy_a: 'guns/heavy_a.mp3', heavy_far: 'guns/heavy_far.mp3' };
const GUN_SAMPLES = {
  rifle: { near: ['rifle_1', 'rifle_2', 'rifle_3'], far: ['rifle_far'], gain: 0.8 },
  ak: { near: ['ak_1', 'ak_2', 'ak_3'], far: ['ak_far'], gain: 0.8 },
  smg: { near: ['smg_1', 'smg_2', 'smg_3', 'smg_4'], far: ['smg_far'], gain: 0.74 },
  shotgun: { near: ['shotgun_1', 'shotgun_2', 'shotgun_3'], far: ['shotgun_far'], gain: 0.85 },
  sniper: { near: ['sniper_1', 'sniper_2', 'sniper_3'], far: ['sniper_far'], gain: 0.85 },
  pistol: { near: ['pistol_1', 'pistol_2', 'pistol_3'], far: ['pistol_far'], gain: 0.8 },
};

// extra recordings (reloads, flesh hits, cannon bang) — key: file
const EXTRA_FILES = {
  reload_rifle: 'reload-rifle.mp3', reload_smg: 'reload-smg.mp3', reload_pistol: 'reload-pistol.mp3',
  reload_sniper: 'reload-sniper.mp3', reload_shotgun: 'reload-shotgun.mp3', reload_rocket: 'reload-rpg.mp3',
  flesh_1: 'impact-flesh-1.mp3', flesh_2: 'impact-flesh-2.mp3', boom_1: 'boom-1.wav',
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.enabled = false;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 5;
    comp.connect(this.ctx.destination);
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(comp);

    // shared white-noise buffer (2s)
    const len = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.enabled = true;

    // outdoor reverb tail + canyon echo (shared sends)
    const rlen = Math.floor(this.ctx.sampleRate * 1.8);
    const ir = this.ctx.createBuffer(2, rlen, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < rlen; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rlen, 3.2);
    }
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = ir;
    const rOut = this.ctx.createGain(); rOut.gain.value = 0.6;
    this.reverb.connect(rOut); rOut.connect(this.master);
    this.echo = this.ctx.createDelay(1);
    this.echo.delayTime.value = 0.34;
    const fb = this.ctx.createGain(); fb.gain.value = 0.3;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo);
    const eOut = this.ctx.createGain(); eOut.gain.value = 0.5;
    lp.connect(eOut); eOut.connect(this.master);

    this._loadSamples();
  }

  async _loadSamples() {
    this.buffers = {};
    const base = import.meta.env.BASE_URL + 'audio/';
    const files = [...Object.entries(GUN_FILES), ...Object.entries(EXTRA_FILES)];
    await Promise.all(files.map(async ([n, file]) => {
      try {
        const r = await fetch(base + file);
        this.buffers[n] = await this.ctx.decodeAudioData(await r.arrayBuffer());
      } catch (e) { console.warn('sound failed', n, e); }
    }));
  }

  /** Play a decoded sample. Returns false if it isn't loaded yet. */
  _play(name, { vol = 1, pan = 0, rate = 1, wet = 0.18, echo = 0.1, at = 0, dur = 0, lp = 0 } = {}) {
    const buf = this.buffers && this.buffers[name];
    if (!buf || !this.enabled) return false;
    const t0 = this.now() + at;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.playbackRate.value = rate;
    let node = src;
    if (lp) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; src.connect(f); node = f; }
    const g = this.ctx.createGain(); g.gain.value = vol;
    node.connect(g);
    let out = g;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    out.connect(this.master);
    if (wet > 0) { const s = this.ctx.createGain(); s.gain.value = wet; out.connect(s); s.connect(this.reverb); }
    if (echo > 0) { const s = this.ctx.createGain(); s.gain.value = echo; out.connect(s); s.connect(this.echo); }
    const len = dur || buf.duration / rate;
    if (dur) { g.gain.setValueAtTime(vol, t0 + Math.max(0, dur - 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
    src.start(t0); src.stop(t0 + len + 0.1);
    return true;
  }

  /** Real recorded gunshot, layered: near/mid recording + sub body + crack.
   *  far=true uses the mid-distance recording (for bots and distant fire). */
  gun(id, { pan = 0, vol = 1, far = false } = {}) {
    if (!this.enabled) return;
    if (id === 'rocket') return this.rocketLaunch(vol, pan);
    const set = GUN_SAMPLES[id] || GUN_SAMPLES.rifle;
    const pick = (arr) => arr[(Math.random() * arr.length) | 0];
    const name = far ? pick(set.far) : pick(set.near);
    const ok = this._play(name, { vol: set.gain * vol, pan, rate: 0.96 + Math.random() * 0.08,
      wet: far ? 0.3 : 0.14, echo: far ? 0.26 : 0.1 });
    if (!ok) return this.plasma(pan); // samples still decoding
    if (!far) {
      // chest-punch body under the player's own shots + a whisper of crack
      this._tone(0.14, { type: 'sine', f0: 68, f1: 30, gain: 0.3 * vol, pan });
      this._noise(0.04, { type: 'highpass', freq: 3400, gain: 0.09 * vol, pan });
    } else {
      // distant low rumble so far fire feels around you, not in your face
      this._tone(0.3, { type: 'sine', f0: 55, f1: 26, gain: 0.12 * vol, pan });
    }
  }

  rocketLaunch(vol = 1, pan = 0) {
    this._play('heavy_a', { vol: 0.9 * vol, pan, rate: 0.55, lp: 2500, dur: 1.4, wet: 0.25, echo: 0.15 });
    this._noise(0.9, { type: 'bandpass', freq: 700, q: 0.5, gain: 0.45 * vol, pan });
    this._noise(0.35, { type: 'lowpass', freq: 500, gain: 0.6 * vol, pan });
    this._tone(0.5, { type: 'sine', f0: 110, f1: 35, gain: 0.6 * vol, pan });
  }

  /** Real reload recording; falls back to the synthesized clicks until it has loaded. */
  reload(id) {
    this._realReload = this._play('reload_' + id, { vol: 0.85, wet: 0.08, echo: 0.03 });
    if (!this._realReload) this.magOut();
  }

  /** Bullet hitting a body. */
  flesh(pan = 0, vol = 1) {
    if (!this._play('flesh_' + (1 + ((Math.random() * 2) | 0)), { vol: 0.8 * vol, pan, rate: 0.95 + Math.random() * 0.1, wet: 0.05, echo: 0 })) this.impactSizzle(pan, vol);
  }

  _click({ f = 2400, gain = 0.25, at = 0, low = 160 } = {}) {
    this._noise(0.025, { type: 'bandpass', freq: f, q: 3, gain, at });
    this._noise(0.05, { type: 'bandpass', freq: low * 3, q: 1.2, gain: gain * 0.9, at });
    this._tone(0.04, { type: 'sine', f0: low, f1: low * 0.5, gain: gain * 0.6, at });
  }
  magOut() { this._click({ f: 1800, gain: 0.22, low: 140 }); this._noise(0.12, { type: 'bandpass', freq: 1100, q: 1, gain: 0.07, at: 0.03 }); }
  magIn() { if (this._realReload) return; this._click({ f: 2600, gain: 0.3, low: 180 }); this._click({ at: 0.07, f: 3200, gain: 0.18 }); }
  boltRack() { this._click({ f: 1500, gain: 0.32, low: 120 }); this._click({ at: 0.11, f: 2900, gain: 0.32, low: 200 }); }
  dryFire() { this._click({ f: 3400, gain: 0.2, low: 200 }); }
  pinPull() { this._click({ f: 3800, gain: 0.2 }); this._tone(0.25, { type: 'sine', f0: 4200, f1: 3600, gain: 0.03, at: 0.02 }); }

  /** Real muzzle blast pitched way down = deep explosion, plus sub thump and flying debris. */
  explosion(vol = 1) {
    const v = Math.min(1.3, vol);
    this._play('boom_1', { vol: 0.9 * v, wet: 0.3, echo: 0.2 }); // real cannon bang underneath
    const ok = this._play('heavy_a', { vol: 1.0 * v, rate: 0.35, lp: 1800, dur: 3.2, wet: 0.35, echo: 0.25 });
    if (ok) {
      this._play('heavy_far', { vol: 0.8 * v, rate: 0.5, lp: 1400, at: 0.02, dur: 2.8, wet: 0.3 });
      this._play('sniper_far', { vol: 0.5 * v, rate: 0.42, lp: 2000, at: 0.03, dur: 2.4, wet: 0.3 });
      this._tone(1.3, { type: 'sine', f0: 70, f1: 24, gain: 0.75 * v });
      this._noise(2.2, { type: 'lowpass', freq: 420, gain: 0.5 * v });
      for (let i = 0; i < 14; i++) {
        this._noise(0.05 + Math.random() * 0.08, { type: 'bandpass', freq: 1200 + Math.random() * 3500, q: 3, gain: 0.06 * v, at: 0.25 + Math.random() * 1.4 });
      }
      return;
    }
    this._tone(0.9, { type: 'sine', f0: 150, f1: 28, gain: 0.8 * vol });
    this._noise(1.1, { type: 'lowpass', freq: 900, gain: 0.65 * vol });
  }

  /** Synthesized zombie groan (formant-filtered sawtooth + breath). pitch<1 = bigger zombie. */
  zombieGroan(pan = 0, vol = 1, pitch = 1) {
    if (!this.enabled) return;
    const c = this.ctx, t0 = this.now(), dur = 0.9 + Math.random() * 0.7;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(105 * pitch * (0.9 + Math.random() * 0.2), t0);
    o.frequency.linearRampToValueAtTime(62 * pitch, t0 + dur);
    const lfo = c.createOscillator(); lfo.frequency.value = 5 + Math.random() * 3;
    const lg = c.createGain(); lg.gain.value = 7 * pitch; lfo.connect(lg); lg.connect(o.frequency);
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(0.5 * vol, t0 + 0.18);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const formant = (f0, f1, q, g) => {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t0); f.frequency.linearRampToValueAtTime(f1, t0 + dur);
      const gn = c.createGain(); gn.gain.value = g; o.connect(f); f.connect(gn); gn.connect(out);
    };
    formant(520, 320, 5, 1.0); formant(1050, 700, 6, 0.55); formant(2300, 1500, 8, 0.2);
    const n = c.createBufferSource(); n.buffer = this.noiseBuffer; n.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 1.2;
    const ng = c.createGain(); ng.gain.value = 0.3; n.connect(nf); nf.connect(ng); ng.connect(out);
    let end = out;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; out.connect(p); end = p; }
    end.connect(this.master);
    if (this.reverb) { const r = c.createGain(); r.gain.value = 0.25; end.connect(r); r.connect(this.reverb); }
    o.start(t0); lfo.start(t0); n.start(t0);
    const stop = t0 + dur + 0.1;
    o.stop(stop); lfo.stop(stop); n.stop(stop);
  }
  zombieDie(pan = 0, vol = 1, pitch = 1) { this.zombieGroan(pan, vol * 1.1, pitch * 0.78); }
  /** Fist pounding on a metal door. */
  doorBang(pan = 0, vol = 1) {
    this._tone(0.16, { type: 'sine', f0: 95, f1: 45, gain: 0.7 * vol, pan });
    this._noise(0.09, { type: 'lowpass', freq: 500, gain: 0.5 * vol, pan });
    this._noise(0.12, { type: 'bandpass', freq: 1700, q: 4, gain: 0.12 * vol, pan });
  }
  /** Door torn open: big metal crash. */
  doorSlam(pan = 0, vol = 1) {
    this._tone(0.35, { type: 'sine', f0: 80, f1: 32, gain: 0.9 * vol, pan });
    this._noise(0.35, { type: 'lowpass', freq: 700, gain: 0.7 * vol, pan });
    this._noise(0.5, { type: 'bandpass', freq: 2400, q: 3, gain: 0.22 * vol, pan });
    this._tone(0.7, { type: 'triangle', f0: 430, f1: 410, gain: 0.07 * vol, pan });
    this._tone(0.6, { type: 'triangle', f0: 690, f1: 660, gain: 0.05 * vol, pan });
  }
  zombieAttack(pan = 0, vol = 1) {
    this._noise(0.18, { type: 'bandpass', freq: 700, q: 1, gain: 0.2 * vol, pan });
    this._tone(0.14, { type: 'sawtooth', f0: 170, f1: 80, gain: 0.1 * vol, pan });
  }
  /** Low brass-like horn for the start of a wave. */
  waveHorn() {
    this._tone(1.8, { type: 'sawtooth', f0: 52, f1: 78, gain: 0.32 });
    this._tone(1.8, { type: 'sawtooth', f0: 78.5, f1: 117, gain: 0.2 });
    this._noise(1.4, { type: 'lowpass', freq: 260, gain: 0.25 });
  }
  /** Looping dread bed for zombie nights. */
  horrorBed(on) {
    if (!this.enabled) return;
    if (!this._bed) {
      const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.master);
      const mk = (f) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const og = c.createGain(); og.gain.value = 0.5; o.connect(og); og.connect(g); o.start(); };
      mk(43); mk(46.5); mk(86);
      const n = c.createBufferSource(); n.buffer = this.noiseBuffer; n.loop = true;
      const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 180;
      const ng = c.createGain(); ng.gain.value = 0.7; n.connect(nf); nf.connect(ng); ng.connect(g); n.start();
      this._bed = g;
    }
    const t = this.now();
    this._bed.gain.cancelScheduledValues(t);
    this._bed.gain.setTargetAtTime(on ? 0.16 : 0, t, 0.8);
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  now() { return this.ctx.currentTime; }

  _noise(dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, at = 0, fadeOut = 0.1, pan = 0, playbackRate = 1 } = {}) {
    if (!this.enabled) return null;
    const t0 = this.now() + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = playbackRate;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) p.pan.value = pan;
    src.connect(f); f.connect(g);
    if (p) { g.connect(p); p.connect(this.master); } else g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.05);
    return { src, f, g, t0 };
  }

  _tone(dur, { type = 'sine', f0 = 440, f1 = null, gain = 0.3, at = 0, pan = 0 } = {}) {
    if (!this.enabled) return null;
    const t0 = this.now() + at;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) p.pan.value = pan;
    o.connect(g);
    if (p) { g.connect(p); p.connect(this.master); } else g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }

  /** Electric plasma burst — player rifle. */
  plasma(pan = 0) {
    const pitch = 0.92 + Math.random() * 0.16;
    this._tone(0.14, { type: 'sawtooth', f0: 950 * pitch, f1: 180 * pitch, gain: 0.22, pan });
    this._tone(0.09, { type: 'sine', f0: 2200 * pitch, f1: 500 * pitch, gain: 0.12, pan });
    this._noise(0.1, { type: 'highpass', freq: 3000, gain: 0.14, pan });
  }

  /** Zapping enemy laser. */
  laser(pan = 0, vol = 1) {
    const pitch = 0.9 + Math.random() * 0.2;
    this._tone(0.11, { type: 'square', f0: 1500 * pitch, f1: 260 * pitch, gain: 0.09 * vol, pan });
    this._noise(0.07, { type: 'bandpass', freq: 2600, q: 4, gain: 0.07 * vol, pan });
  }

  /** Continuous jetpack whoosh — call startJet/stopJet, returns handle. */
  startJet(color = 'teal') {
    if (!this.enabled) return { stop() {} };
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = color === 'teal' ? 620 : 480; f.Q.value = 0.8;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 11;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 240;
    lfo.connect(lfoG); lfoG.connect(f.frequency); lfo.start();
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, this.now());
    g.gain.exponentialRampToValueAtTime(0.34, this.now() + 0.08);
    const sub = this.ctx.createOscillator();
    sub.type = 'sawtooth'; sub.frequency.value = 55;
    const subG = this.ctx.createGain();
    subG.gain.value = 0.06;
    sub.connect(subG); subG.connect(g); sub.start();
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
    return {
      stop: () => {
        const t = this.now();
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        setTimeout(() => { try { src.stop(); sub.stop(); lfo.stop(); } catch (e) {} }, 300);
      }
    };
  }

  /** Single footstep on metal grating or glass. */
  footstep(glass = false, vol = 1) {
    if (glass) {
      this._noise(0.06, { type: 'highpass', freq: 3400, gain: 0.16 * vol });
      this._tone(0.05, { type: 'sine', f0: 1900, f1: 1200, gain: 0.05 * vol });
    } else {
      this._noise(0.07, { type: 'bandpass', freq: 500, q: 1.6, gain: 0.2 * vol });
      this._tone(0.045, { type: 'sine', f0: 130, f1: 70, gain: 0.12 * vol });
    }
  }

  /** Bullet hitting metal / concrete. */
  impactSizzle(pan = 0, vol = 1) {
    this._noise(0.05, { type: 'bandpass', freq: 2200, q: 1.2, gain: 0.22 * vol, pan });
    this._noise(0.12, { type: 'lowpass', freq: 700, gain: 0.14 * vol, pan });
    this._tone(0.04, { type: 'triangle', f0: 900, f1: 300, gain: 0.05 * vol, pan });
  }

  /** Grenade beep tick. */
  beep(at = 0) {
    this._tone(0.07, { type: 'sine', f0: 1250, gain: 0.16 });
    this._tone(0.05, { type: 'sine', f0: 2500, gain: 0.05, at });
  }

  /** Steam hiss — energy cell swap / venting. */
  steam(vol = 1) {
    const h = this._noise(0.7, { type: 'highpass', freq: 1400, gain: 0.22 * vol, playbackRate: 1.4 });
    if (h) h.g.gain.setValueAtTime(0.22 * vol, this.now());
    if (h) h.g.gain.exponentialRampToValueAtTime(0.0001, this.now() + 0.75);
  }

  /** Low canyon wind bed — start once. */
  startWind() {
    if (!this.enabled || this.windStarted) return;
    this.windStarted = true;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.value = 0.075;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 0.035;
    lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start();
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }

  /** Bullet passing close by: sharp crack + short air tear. */
  whiz(pan = 0, vol = 1) {
    if (!this.enabled) return;
    this._noise(0.14, { type: 'bandpass', freq: 3800, q: 1.4, gain: 0.22 * vol, pan, fadeOut: 0.12 });
    this._noise(0.07, { type: 'highpass', freq: 2200, q: 0.7, gain: 0.18 * vol, pan, fadeOut: 0.06 });
    this._tone(0.12, { type: 'sine', f0: 2600, f1: 900, gain: 0.04 * vol, pan });
  }

  /** Jetpack fuel sputter warning. */
  sputter() {
    for (let i = 0; i < 4; i++) {
      this._tone(0.05, { type: 'sawtooth', f0: 180 - i * 25, f1: 90, gain: 0.12, at: i * 0.07 });
    }
  }

  /** Glass crack tick. */
  glassCrack() {
    this._noise(0.12, { type: 'highpass', freq: 5000, gain: 0.2 });
    this._tone(0.2, { type: 'sine', f0: 2600, f1: 1800, gain: 0.08 });
  }

  /** Glass shatter cascade. */
  glassShatter() {
    this._noise(0.5, { type: 'highpass', freq: 4000, gain: 0.3 });
    for (let i = 0; i < 10; i++) {
      this._tone(0.06, { type: 'sine', f0: 1800 + Math.random() * 2600, f1: 900, gain: 0.06, at: i * 0.045 });
    }
  }

  /** Body thud (ragdoll landing). */
  bodyFall(vol = 1) {
    this._tone(0.14, { type: 'sine', f0: 110, f1: 45, gain: 0.3 * vol });
    this._noise(0.1, { type: 'bandpass', freq: 350, q: 1, gain: 0.2 * vol });
  }

  /** Ricochet whine. */
  ricochet(pan = 0) {
    this._tone(0.28, { type: 'sine', f0: 2800 + Math.random() * 600, f1: 700, gain: 0.07, pan });
    this._noise(0.18, { type: 'bandpass', freq: 3500, q: 6, gain: 0.05, pan });
  }

  /** Subtle kill confirm tick. */
  killTick() {
    this._tone(0.05, { type: 'sine', f0: 1700, f1: 1300, gain: 0.1 });
  }

  /** Round-win sting — short synth arpeggio. */
  winSting() {
    const notes = [440, 554.4, 659.3, 880];
    notes.forEach((f, i) => {
      this._tone(0.5, { type: 'sawtooth', f0: f, gain: 0.1, at: i * 0.11 });
      this._tone(0.5, { type: 'sine', f0: f * 2, gain: 0.05, at: i * 0.11 });
    });
    this._tone(1.2, { type: 'sine', f0: 220, gain: 0.08, at: 0.44 });
  }

  /** Round-lost sting. */
  loseSting() {
    const notes = [330, 262, 196];
    notes.forEach((f, i) => {
      this._tone(0.6, { type: 'sawtooth', f0: f, gain: 0.09, at: i * 0.16 });
    });
  }

  /** Grenade throw whoosh. */
  throwWhoosh() {
    this._noise(0.18, { type: 'bandpass', freq: 900, q: 1.2, gain: 0.12 });
  }
}
