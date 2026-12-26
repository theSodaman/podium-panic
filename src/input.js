// Unified input: keyboard + mouse, touch and gamepad.
const KEY = { Space: ['jump'], Enter: ['ok'], KeyE: ['act'], KeyF: ['act'], KeyQ: ['item'], KeyV: ['aimt'], AltLeft: ['aim'], KeyR: ['reload'], KeyG: ['nade'], ShiftLeft: ['sprint'], ShiftRight: ['sprint'], ControlLeft: ['brake'], KeyC: ['brake'], KeyX: ['brake'], Digit1: ['swap1'], Digit2: ['swap2'], Digit3: ['swap3'], Digit4: ['swap4'], Tab: ['score'], Escape: ['pause'], KeyP: ['pause'], Backspace: ['back'],
  ArrowUp: ['up'], ArrowDown: ['down'], ArrowLeft: ['left'], ArrowRight: ['right'], KeyW: ['kw'], KeyS: ['ks'], KeyA: ['ka'], KeyD: ['kd'] };
const PAD = { 0: ['jump', 'ok'], 1: ['brake', 'back'], 2: ['act', 'reload'], 3: ['item', 'swap'], 4: ['nade'], 5: ['item', 'act2'], 6: ['aim'], 7: ['fire'], 9: ['pause'], 10: ['sprint'], 11: ['brake'], 12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'] };
export const In = { ax: 0, ay: 0, wx: 0, wy: 0, kx: 0, ky: 0, lx: 0, ly: 0, rx: 0, ry: 0, mx: 0, my: 0, down: {}, hit: {}, touch: false, pad: false, locked: false, wantLock: false, noLock: false, edge: 0, nav: null, layout: null, ai: null, lastDevice: 'kbm', wheel: 0 };
const q = {}, kd = {}, td = {}, pd = {}; let mlx = 0, mly = 0, tlx = 0, tly = 0, navT = 0, joy = null, lookId = null, lookP = null, tapIds = new Set(), prevPad = {}, lockT = 0, lockSrc = '', mIn = false, mT = 0;
const set = (store, names, v) => { for (const n of names) { if (v && !store[n]) q[n] = true; store[n] = v; } };
export function initInput(canvas) {
  In.canvas = canvas;
  const typing = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT');
  window.addEventListener('keydown', e => { if (typing(e)) return; const m = KEY[e.code]; if (m) { if (!e.repeat) set(kd, m, true); if (e.code !== 'Escape' || In.locked) e.preventDefault(); } In.lastDevice = 'kbm'; });
  window.addEventListener('keyup', e => { const m = KEY[e.code]; if (m) set(kd, m, false); });
  window.addEventListener('blur', () => { for (const k in kd) kd[k] = false; for (const k in td) td[k] = false; });
  // A click counts as a game click unless it lands on a menu, a HUD button or a form control.
  const gameClick = e => !(e.target && e.target.closest && e.target.closest('#ui,#toasts,#touch,.btn,button,input,select,textarea,a,[data-k],[data-l]'));
  // Mouse capture (pointer lock). Some windows refuse it (embedded panes, sandboxed frames); then In.noLock is set and
  // the mouse still aims without capture: movement while the pointer is over the game, plus a turn zone at the edges.
  const tryLock = () => { if (!In.wantLock || In.locked || In.touch || !canvas.requestPointerLock) return false; lockT = performance.now(); lockSrc = 'click'; try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { In.noLock = true; }); } catch (x) { In.noLock = true; } return true; };
  In.tryLock = tryLock;
  window.addEventListener('mousedown', e => {
    if (!gameClick(e) || In.block) return; In.lastDevice = 'kbm'; mIn = true; let eat = false;
    if (In.wantLock && !In.locked && !In.touch) { if (!In.noLock) eat = tryLock(); else if (performance.now() - lockT > 4000) tryLock(); }
    if (e.button === 0 && !eat) set(kd, ['fire'], true); if (e.button === 2) set(kd, ['aim'], true); if (e.button === 1) { set(kd, ['aimt'], true); e.preventDefault(); }
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) set(kd, ['fire'], false); if (e.button === 2) set(kd, ['aim'], false); if (e.button === 1) set(kd, ['aimt'], false); });
  window.addEventListener('contextmenu', e => { if (gameClick(e)) e.preventDefault(); });
  window.addEventListener('mousemove', e => {
    In.mx = e.clientX / innerWidth * 2 - 1; In.my = e.clientY / innerHeight * 2 - 1; const over = gameClick(e); mIn = over; mT = performance.now();
    if (!In.block && (In.locked || (In.wantLock && over && !In.touch))) { const dx = e.movementX || 0, dy = e.movementY || 0; if (Math.abs(dx) < 400 && Math.abs(dy) < 400) { mlx += dx; mly += dy; } }
  });
  document.addEventListener('mouseleave', () => { mIn = false; }); window.addEventListener('blur', () => { mIn = false; });
  document.addEventListener('pointerlockerror', () => { if (lockSrc === 'click') In.noLock = true; });
  window.addEventListener('wheel', e => { if (In.locked) q.swap = true; In.wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { In.locked = document.pointerLockElement === canvas; if (In.locked) In.noLock = false; else { kd.fire = false; kd.aim = false; if (In.wantLock && In.onLockLost) In.onLockLost(); } }); // Esc (or switching window) drops the capture: the game treats that as pause
  // touch
  const T = document.getElementById('touch');
  const onTouch = e => {
    In.touch = true; In.lastDevice = 'touch'; if (!In.layout) return; e.preventDefault();
    for (const t of e.changedTouches) {
      const el = t.target, id = t.identifier, type = e.type;
      if (type === 'touchstart') {
        if (el.closest && el.closest('.tj')) { joy = { id, el: el.closest('.tj') }; moveJoy(t); }
        else if (el.dataset && el.dataset.b) { el.classList.add('dn'); el._tid = id; set(td, el.dataset.b.split(','), true); if (In.layout.look && lookId == null && el.dataset.b.split(',').includes('fire')) { lookId = id; lookP = [t.clientX, t.clientY]; } } // dragging on FIRE keeps aiming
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
export function setLayout(l) { In.layout = l; td.jx = td.jy = 0; for (const k in td) if (k !== 'jx' && k !== 'jy') td[k] = false; joy = null; lookId = null; tapIds.clear(); In.wantLock = !!(l && l.lock); if (In.canvas) In.canvas.style.cursor = In.wantLock ? 'none' : ''; if (!In.wantLock && document.pointerLockElement) document.exitPointerLock(); if (In.wantLock && !In.locked && !In.touch && In.canvas && In.canvas.requestPointerLock) { lockSrc = 'auto'; try { const r = In.canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } } drawTouch(); }
const POS = [[22, 26], [108, 54], [36, 116], [124, 146], [200, 30], [212, 122]];
function drawTouch() {
  const T = document.getElementById('touch'); if (!T) return; const l = In.layout; if (!l || !In.touch) { T.innerHTML = ''; return; }
  let h = l.stick ? '<div class="tj"><i></i></div>' : ''; (l.buttons || []).forEach((b, i) => { const p = POS[i] || POS[0]; h += `<div class="tb" data-b="${b.b}" style="right:calc(${p[0]}px + env(safe-area-inset-right));bottom:calc(${p[1]}px + env(safe-area-inset-bottom))">${b.t}</div>`; });
  h += '<div class="tpause" data-b="pause">II</div>'; T.innerHTML = h;
}
const dz = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84, clamp1 = v => Math.max(-1, Math.min(1, v));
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
  let wx = (kd.kd ? 1 : 0) - (kd.ka ? 1 : 0) + (td.jx || 0) + gx, wy = (kd.kw ? 1 : 0) - (kd.ks ? 1 : 0) - (td.jy || 0) - gy; const kx = (kd.right ? 1 : 0) - (kd.left ? 1 : 0), ky = (kd.up ? 1 : 0) - (kd.down ? 1 : 0);
  let ax = wx + kx, ay = wy + ky; const l = Math.hypot(ax, ay); if (l > 1) { ax /= l; ay /= l; } In.ax = ax; In.ay = ay;
  const wl = Math.hypot(wx, wy); if (wl > 1) { wx /= wl; wy /= wl; } In.wx = wx; In.wy = wy; In.kx = kx; In.ky = ky; In.rx = clamp1(glx); In.ry = clamp1(gly);
  // no mouse capture: holding the pointer near a screen edge keeps the view turning
  In.edge = 0; In.edgeY = 0;
  if (In.wantLock && !In.locked && !In.touch && !In.block && mIn && In.lastDevice === 'kbm') { const ex = Math.abs(In.mx) > 0.8 ? Math.sign(In.mx) * Math.min(1, (Math.abs(In.mx) - 0.8) / 0.16) : 0, ey = Math.abs(In.my) > 0.82 ? Math.sign(In.my) * Math.min(1, (Math.abs(In.my) - 0.82) / 0.14) : 0; In.edge = ex; In.edgeY = ey; mlx += ex * 1150 * dt; mly += ey * 520 * dt; }
  In.lx = mlx + tlx; In.ly = mly + tly; mlx = mly = tlx = tly = 0;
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
export function ctrlFromInput() { return { ax: In.ax, ay: In.ay, wx: In.wx, wy: In.wy, kx: In.kx, ky: In.ky, lx: In.lx, ly: In.ly, rx: In.rx, ry: In.ry, d: In.down, p: In.hit, mx: In.mx, my: In.my }; }
export const emptyCtrl = () => ({ ax: 0, ay: 0, wx: 0, wy: 0, kx: 0, ky: 0, lx: 0, ly: 0, rx: 0, ry: 0, d: {}, p: {}, mx: 0, my: 0 });
