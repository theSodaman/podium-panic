// Synthesised sound effects and a light generative music loop (WebAudio, no asset files).
let ac = null, master = null, sfxG = null, musG = null, noiseBuf = null, eng = null, musT = null, muted = false;
export const Au = { sfx: 0.8, music: 0.35 };
export function initAudio() {
  const start = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createDynamicsCompressor(); master.connect(ac.destination);
      sfxG = ac.createGain(); sfxG.connect(master); musG = ac.createGain(); musG.connect(master); setVolumes();
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++)d[i] = Math.random() * 2 - 1;
      startMusic();
    } catch (e) { ac = null; }
  };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, start, { passive: true });
  document.addEventListener('visibilitychange', () => { if (ac) { if (document.hidden) ac.suspend(); else ac.resume(); } });
}
export function setVolumes(s = Au.sfx, m = Au.music) { Au.sfx = s; Au.music = m; if (sfxG) { sfxG.gain.value = muted ? 0 : s; musG.gain.value = muted ? 0 : m * 0.5; } }
function tone(f, dur, type = 'sine', vol = 0.3, to = null, delay = 0, dest = sfxG) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.3, freq = 1200, to = null, delay = 0, type = 'lowpass') {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
const S = {
  click: () => tone(660, 0.06, 'triangle', 0.2, 880), hover: () => tone(520, 0.03, 'sine', 0.08), ok: () => { tone(660, 0.08, 'triangle', 0.22); tone(990, 0.12, 'triangle', 0.22, null, 0.07); }, back: () => tone(440, 0.1, 'triangle', 0.2, 300),
  jump: () => tone(320, 0.16, 'square', 0.12, 640), jump2: () => tone(480, 0.16, 'square', 0.12, 900), land: () => noise(0.08, 0.18, 500), hit: () => { noise(0.12, 0.4, 1800, 300); tone(160, 0.12, 'sawtooth', 0.25, 60); },
  boom: () => { noise(0.7, 0.7, 1600, 60); tone(90, 0.5, 'sine', 0.6, 30); }, coin: () => { tone(988, 0.07, 'square', 0.12); tone(1319, 0.22, 'square', 0.12, null, 0.07); }, tick: () => tone(880, 0.05, 'square', 0.12),
  beep: () => tone(520, 0.14, 'square', 0.16), go: () => tone(1040, 0.45, 'square', 0.18), pick: () => { tone(700, 0.06, 'triangle', 0.2); tone(1050, 0.06, 'triangle', 0.2, null, 0.05); tone(1400, 0.14, 'triangle', 0.2, null, 0.1); },
  shoot: () => { noise(0.1, 0.35, 3200, 500); tone(220, 0.07, 'sawtooth', 0.18, 70); }, shootBig: () => { noise(0.35, 0.6, 2600, 120); tone(140, 0.25, 'sawtooth', 0.35, 40); }, shootSm: () => { noise(0.06, 0.25, 4200, 900); tone(300, 0.05, 'square', 0.1, 120); },
  reload: () => { noise(0.04, 0.2, 3000, null, 0, 'highpass'); noise(0.05, 0.25, 2500, null, 0.25, 'highpass'); }, dry: () => tone(900, 0.03, 'square', 0.1), splash: () => noise(0.4, 0.35, 900, 200), boost: () => { noise(0.5, 0.3, 400, 3000); tone(200, 0.5, 'sawtooth', 0.12, 700); },
  zap: () => { tone(1400, 0.25, 'sawtooth', 0.2, 100); noise(0.2, 0.2, 5000, null, 0, 'highpass'); }, pin: () => { noise(0.18, 0.5, 2600, 500, 0, 'bandpass'); tone(520, 0.08, 'triangle', 0.2, 240); }, roll: () => noise(1.2, 0.18, 220, 320),
  putt: () => { tone(900, 0.04, 'triangle', 0.3, 500); noise(0.04, 0.2, 2000); }, wall: () => tone(240, 0.05, 'triangle', 0.18, 140), hole: () => { tone(523, 0.1, 'triangle', 0.25); tone(659, 0.1, 'triangle', 0.25, null, 0.1); tone(784, 0.1, 'triangle', 0.25, null, 0.2); tone(1047, 0.3, 'triangle', 0.25, null, 0.3); },
  correct: () => { tone(784, 0.1, 'triangle', 0.25); tone(1175, 0.25, 'triangle', 0.25, null, 0.1); }, wrong: () => { tone(220, 0.18, 'sawtooth', 0.2); tone(165, 0.3, 'sawtooth', 0.2, null, 0.15); },
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'square', 0.14, null, i * 0.13)), lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.2, null, i * 0.2)),
  open: () => { noise(0.5, 0.3, 300, 4000); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.2, null, 0.3 + i * 0.07)); }, rare: () => [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.35, 'triangle', 0.2, null, i * 0.09)),
  whoosh: () => noise(0.25, 0.25, 600, 2400, 0, 'bandpass'), crumble: () => noise(0.3, 0.3, 700, 150), plant: () => { tone(1200, 0.08, 'square', 0.15); tone(1200, 0.08, 'square', 0.15, null, 0.15); }, horn: () => { tone(220, 0.9, 'sawtooth', 0.25); tone(277, 0.9, 'sawtooth', 0.2); },
  slap: () => { noise(0.07, 0.5, 3000, 800); tone(180, 0.06, 'square', 0.2, 90); }, save: () => { noise(0.12, 0.4, 900, 300); }, ko: () => { tone(880, 0.5, 'sawtooth', 0.25, 110); noise(0.4, 0.3, 3000, 200); }, heli: () => noise(0.09, 0.12, 300, 180), step: () => noise(0.05, 0.13, 380, 150),
};
export function sfx(name, v = 1) { if (!ac || muted) return; const f = S[name]; if (f) { const g = sfxG.gain.value; if (v !== 1) sfxG.gain.value = g * v; try { f(); } catch (e) { } if (v !== 1) setTimeout(() => { if (sfxG) sfxG.gain.value = muted ? 0 : Au.sfx; }, 30); } }
// continuous engine hum for karts
export function engine(on, pitch = 0) {
  if (!ac) return; if (on && !eng) { const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0.0001; o.connect(f); o2.connect(f); f.connect(g); g.connect(sfxG); o.start(); o2.start(); eng = { o, o2, g }; }
  if (!on && eng) { const e = eng; eng = null; e.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.05); setTimeout(() => { try { e.o.stop(); e.o2.stop(); } catch (x) { } }, 300); return; }
  if (eng) { const fq = 55 + pitch * 130; eng.o.frequency.setTargetAtTime(fq, ac.currentTime, 0.05); eng.o2.frequency.setTargetAtTime(fq * 0.5, ac.currentTime, 0.05); eng.g.gain.setTargetAtTime(0.045 + pitch * 0.03, ac.currentTime, 0.05); }
}
const CH = [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 164.8, 196], [196, 246.9, 293.7]];
function startMusic() {
  if (musT) return; let step = 0, next = ac.currentTime + 0.1;
  musT = setInterval(() => {
    if (!ac || ac.state !== 'running' || Au.music <= 0) { next = ac ? ac.currentTime + 0.1 : 0; return; }
    while (next < ac.currentTime + 0.3) {
      const c = CH[Math.floor(step / 16) % 4], s = step % 16, d = next - ac.currentTime;
      if (s % 4 === 0) tone(c[0] / 2, 0.5, 'triangle', 0.22, null, d, musG);
      if (s % 2 === 0) tone(c[(s / 2) % 3] * 2, 0.18, 'sine', 0.1, null, d, musG);
      if (s === 6 || s === 14) tone(c[2] * 4, 0.12, 'sine', 0.05, null, d, musG);
      step++; next += 0.17;
    }
  }, 100);
}
