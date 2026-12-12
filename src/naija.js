// Naija radio: short pidgin lines shown as subtitles and (optionally) spoken with the phone's own voice.
// Uses the browser's speech engine (prefers an English-Nigeria voice), so there are no audio files to load.
const LINES = {
  start: ['Oya! Hold your gun well.', 'Night don fall. Dem dey come, oga.'],
  waveStart: ['Dem don enter oo!', 'Wahala don land!', 'Dem dey come again, oga!'],
  final: ['Na today! Last wave!', 'Final wave! Hold am!'],
  brute: ['Big one dey come! Run!', 'Heavy oga don land!', 'Abeg, na giant be that!'],
  clear: ['Correct! Breathe small.', 'Wave don end. Reload quick!', 'Na you be oga!'],
  streak: ['Shoot am! Shoot am well!', 'You dey burst dem! Correct!'],
  lowHp: ['Oga, you dey bleed o!', 'Abeg, run! Hide!'],
  breach: ['Dem dey break door o!', 'Door don open! Dem dey come!'],
  ambush: ['Dem dey hide for the stall o!', 'Chai! E jump out!', 'Wetin be that?! Dem dey here!'],
  spotted: ['Dem don see you! Run!', 'Chai! Dem don see you!', 'Alarm! Alarm! Dem don smell you!'],
  planted: ['Charge don set. Next one!', 'One down, oga. Go next.'],
  allPlanted: ['All three don set. Run go the gate!', 'Correct! Now commot for north gate!'],
  marked: ['I see dem. Dem don mark.'],
  sniper: ['Sniper dey up the tower! Watch the red light!'],
  stealthStart: ['Slow, slow. No make dem see you.', 'Quiet, oga. Plant the charges.'],
  win: ['You survive! Na wah!', 'Correct oga! Dem no fit finish you!'],
  lose: ['Dem don finish you. Try again.', 'E don do. Reload your life.'],
};
const COOLDOWN = { lowHp: 14, breach: 20, streak: 10, brute: 6, clear: 6, ambush: 9, spotted: 12, planted: 4, marked: 6 }; // seconds, per line type

let voice = null, lastAny = 0, subEl = null, hideT = 0;
const last = {};
const tts = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

function pickVoice() {
  if (!tts) return;
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => /^en[-_]NG/i.test(v.lang)) || vs.find((v) => /^en[-_](GB|ZA|IN|AU)/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
}
if (tts) { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); }

function subtitle(text) {
  if (!subEl) {
    const st = document.createElement('style');
    st.textContent = `#naijaSub { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 6; pointer-events: none;
      padding: 6px 16px; max-width: 86vw; text-align: center; font: 700 15px/1.3 var(--font, system-ui); letter-spacing: .08em;
      color: #fff; background: rgba(8,10,9,.72); border-left: 3px solid #1fa65a; border-right: 3px solid #1fa65a; opacity: 0; transition: opacity .2s; }
      #naijaSub.on { opacity: 1; } #naijaSub small { display: block; font-size: 9px; letter-spacing: .3em; color: #6fd79a; }`;
    document.head.appendChild(st);
    subEl = document.createElement('div'); subEl.id = 'naijaSub'; document.body.appendChild(subEl);
  }
  subEl.innerHTML = '<small>RADIO</small>';
  subEl.appendChild(document.createTextNode(text));
  subEl.classList.add('on');
  clearTimeout(hideT);
  hideT = setTimeout(() => subEl.classList.remove('on'), 2800);
}

export const Naija = {
  voice: true,
  say(key) {
    const set = LINES[key];
    if (!set) return;
    const now = performance.now() / 1000;
    if (now - lastAny < 3.2) return;                       // never talk over ourselves
    if (COOLDOWN[key] && now - (last[key] || -99) < COOLDOWN[key]) return;
    last[key] = now; lastAny = now;
    const text = set[(Math.random() * set.length) | 0];
    subtitle(text);
    if (this.voice && tts) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        if (voice) u.voice = voice;
        u.lang = voice ? voice.lang : 'en-NG';
        u.rate = 0.95; u.pitch = 0.85; u.volume = 0.9;
        speechSynthesis.speak(u);
      } catch (e) { /* ignore */ }
    }
  },
};
