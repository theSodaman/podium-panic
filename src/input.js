// Unified input: keyboard + mouse, touch and gamepad.
const KEY = { Space: ['jump'], Enter: ['ok'], KeyE: ['act'], KeyF: ['act'], KeyQ: ['item'], KeyR: ['reload'], KeyG: ['nade'], ShiftLeft: ['sprint'], ShiftRight: ['sprint'], ControlLeft: ['brake'], KeyC: ['brake'], KeyX: ['brake'], Digit1: ['swap1'], Digit2: ['swap2'], Digit3: ['swap3'], Digit4: ['swap4'], Tab: ['score'], Escape: ['pause'], KeyP: ['pause'], Backspace: ['back'],
  ArrowUp: ['up'], ArrowDown: ['down'], ArrowLeft: ['left'], ArrowRight: ['right'], KeyW: ['kw'], KeyS: ['ks'], KeyA: ['ka'], KeyD: ['kd'] };
const PAD = { 0: ['jump', 'ok'], 1: ['brake', 'back'], 2: ['act', 'reload'], 3: ['item', 'swap'], 4: ['nade'], 5: ['item', 'act2'], 6: ['aim'], 7: ['fire'], 9: ['pause'], 10: ['sprint'], 11: ['brake'], 12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'] };
export const In = { ax: 0, ay: 0, lx: 0, ly: 0, mx: 0, my: 0, down: {}, hit: {}, touch: false, pad: false, locked: false, wantLock: false, nav: null, layout: null, ai: null, lastDevice: 'kbm', wheel: 0 };
const q = {}, kd = {}, td = {}, pd = {}; let mlx = 0, mly = 0, tlx = 0, tly = 0, navT = 0, joy = null, lookId = null, lookP = null, tapIds = new Set(), prevPad = {};
const set = (store, names, v) => { for (const n of names) { if (v && !store[n]) q[n] = true; store[n] = v; } };
export function initInput(canvas) {
  In.canvas = canvas;
  const typing = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT');
  window.addEventListener('keydown', e => { if (typing(e)) return; const m = KEY[e.code]; if (m) { if (!e.repeat) set(kd, m, true); if (e.code !== 'Escape' || In.locked) e.preventDefault(); } In.lastDevice = 'kbm'; });
  window.addEventListener('keyup', e => { const m = KEY[e.code]; if (m) set(kd, m, false); });
  window.addEventListener('blur', () => { for (const k in kd) kd[k] = false; for (const k in td) td[k] = false; });
  canvas.addEventListener('mousedown', e => { if (e.button === 0) set(kd, ['fire'], true); if (e.button === 2) set(kd, ['aim'], true); if (In.wantLock && !In.locked && canvas.requestPointerLock) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (x) { } } In.lastDevice = 'kbm'; });
  window.addEventListener('mouseup', e => { if (e.button === 0) set(kd, ['fire'], false); if (e.button === 2) set(kd, ['aim'], false); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('mousemove', e => { In.mx = e.clientX / innerWidth * 2 - 1; In.my = e.clientY / innerHeight * 2 - 1; if (In.locked) { mlx += e.movementX || 0; mly += e.movementY || 0; } });
  window.addEventListener('wheel', e => { if (In.locked) q.swap = true; In.wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { In.locked = document.pointerLockElement === canvas; if (!In.locked) { kd.fire = false; kd.aim = false; } });
  // touch
  const T = document.getElementById('touch');
  const onTouch = e => {
    In.touch = true; In.lastDevice = 'touch'; if (!In.layout) return; e.preventDefault();
    for (const t of e.changedTouches) {
      const el = t.target, id = t.identifier, type = e.type;
      if (type === 'touchstart') {
        if (el.closest && el.closest('.tj')) { joy = { id, el: el.closest('.tj') }; moveJoy(t); }
        else if (el.dataset && el.dataset.b) { el.classList.add('dn'); el._tid = id; set(td, el.dataset.b.split(','), true); }
        else { if (In.layout.look && lookId == null) { lookId = id; lookP = [t.clientX, t.clientY]; } if (In.layout.tap) { tapIds.add(id); set(td, [In.layout.tap], true); } }
      } else if (type === 'touchmove') {
        if (joy && joy.id === id) moveJoy(t); else if (lookId === id) { tlx += (t.clientX - lookP[0]) * 2.4; tly += (t.clientY - lookP[1]) * 2.4; lookP = [t.clientX, t.clientY]; }
      } else {
        if (joy && joy.id === id) { joy.el.firstChild.style.transform = ''; joy = null; td.jx = td.jy = 0; }
        if (lookId === id) lookId = null;
        if (tapIds.delete(id) && !tapIds.size) set(td, [In.layout.tap], false);
        for (const b of T.querySelectorAll('.tb.dn')) if (b._tid === id) { b.classList.remove('dn'); set(td, b.dataset.b.split(','), false); }
      }
    }
  };
  const moveJoy = t => { const r = joy.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let x = (t.clientX - cx) / (r.width / 2), y = (t.clientY - cy) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } td.jx = x; td.jy = y; joy.el.firstChild.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
  for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) { T.addEventListener(ev, onTouch, { passive: false }); canvas.addEventListener(ev, onTouch, { passive: false }); }
  window.addEventListener('touchstart', () => { if (!In.touch) { In.touch = true; In.lastDevice = 'touch'; drawTouch(); } }, { passive: true, once: true });
  window.addEventListener('gamepadconnected', () => { In.pad = true; });
}
// layout: {stick:bool, look:bool, tap:'jump', buttons:[{b:'jump',t:'JUMP'}...]}
export function setLayout(l) { In.layout = l; td.jx = td.jy = 0; for (const k in td) if (k !== 'jx' && k !== 'jy') td[k] = false; joy = null; lookId = null; tapIds.clear(); In.wantLock = !!(l && l.lock); if (!In.wantLock && document.pointerLockElement) document.exitPointerLock(); if (In.wantLock && !In.locked && !In.touch && In.canvas && In.canvas.requestPointerLock) { try { const r = In.canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } } drawTouch(); }
const POS = [[22, 26], [108, 54], [36, 116], [124, 146], [200, 30], [212, 122]];
function drawTouch() {
  const T = document.getElementById('touch'); if (!T) return; const l = In.layout; if (!l || !In.touch) { T.innerHTML = ''; return; }
  let h = l.stick ? '<div class="tj"><i></i></div>' : ''; (l.buttons || []).forEach((b, i) => { const p = POS[i] || POS[0]; h += `<div class="tb" data-b="${b.b}" style="right:calc(${p[0]}px + env(safe-area-inset-right));bottom:calc(${p[1]}px + env(safe-area-inset-bottom))">${b.t}</div>`; });
  h += '<div class="tpause" data-b="pause">II</div>'; T.innerHTML = h;
}
const dz = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84;
export function pollInput(dt) {
  // gamepad
  let gx = 0, gy = 0, glx = 0, gly = 0; for (const k in pd) pd[k] = false;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of pads) {
    if (!g || !g.connected) continue; In.pad = true;
    gx += dz(g.axes[0] || 0); gy += dz(g.axes[1] || 0); glx += dz(g.axes[2] || 0); gly += dz(g.axes[3] || 0);
    g.buttons.forEach((b, i) => { if ((b.pressed || b.value > 0.4) && PAD[i]) { for (const n of PAD[i]) pd[n] = true; } });
    if (Math.abs(gx) + Math.abs(gy) > 0.3 || g.buttons.some(b => b.pressed)) In.lastDevice = 'pad';
  }
  for (const n in pd) { if (pd[n] && !prevPad[n]) q[n] = true; prevPad[n] = pd[n]; }
  // merge
  const d = In.down; for (const k in d) d[k] = false;
  for (const s of [kd, td, pd]) for (const k in s) if (s[k] === true) d[k] = true;
  let ax = (kd.kd || kd.right ? 1 : 0) - (kd.ka || kd.left ? 1 : 0) + (td.jx || 0) + gx, ay = (kd.kw || kd.up ? 1 : 0) - (kd.ks || kd.down ? 1 : 0) - (td.jy || 0) - gy;
  const l = Math.hypot(ax, ay); if (l > 1) { ax /= l; ay /= l; } In.ax = ax; In.ay = ay;
  In.lx = mlx + tlx + glx * 900 * dt; In.ly = mly + tly + gly * 620 * dt; mlx = mly = tlx = tly = 0;
  In.hit = { ...q }; for (const k in q) delete q[k];
  // menu navigation events (keyboard arrows, d-pad, stick flicks)
  In.nav = null; navT -= dt; const nx = (pd.right ? 1 : 0) - (pd.left ? 1 : 0) + (Math.abs(gx) > 0.6 ? Math.sign(gx) : 0), ny = (pd.down ? 1 : 0) - (pd.up ? 1 : 0) + (Math.abs(gy) > 0.6 ? Math.sign(gy) : 0);
  if (In.hit.up) In.nav = 'up'; else if (In.hit.down) In.nav = 'down'; else if (In.hit.left) In.nav = 'left'; else if (In.hit.right) In.nav = 'right';
  else if ((nx || ny) && navT <= 0) { In.nav = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'right' : 'left') : (ny > 0 ? 'down' : 'up'); navT = 0.22; }
  if (!nx && !ny) navT = 0;
}
In.d = (...n) => n.some(k => In.down[k]); In.p = (...n) => n.some(k => In.hit[k]);
export const padName = () => In.lastDevice;
// A neutral control snapshot that games read; bots fill the same shape.
export function ctrlFromInput() { return { ax: In.ax, ay: In.ay, lx: In.lx, ly: In.ly, d: In.down, p: In.hit, mx: In.mx, my: In.my }; }
export const emptyCtrl = () => ({ ax: 0, ay: 0, lx: 0, ly: 0, d: {}, p: {}, mx: 0, my: 0 });
