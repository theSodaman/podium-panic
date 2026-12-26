// Strike Team — first-person Search & Destroy. Attackers plant the bomb at A or B; defenders stop them. One life per round, first to four.
import { GameBase, THREE, E, clamp, lerp, Hud, sfx, Body, rayBoxes, raySphere } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, sph, group, ctex, noiseTex, rng, Particles, damp, lerpAng, angDiff, instBoxes, TAU, toScreen } from '../engine.js';
import { In, setLayout, emptyCtrl } from '../input.js';
import { SD_MAPS, mapBoxes, navGrid } from './sd_maps.js';
import { esc } from '../hud.js';

const W = {
  ar: { n: 'VX-9 Vanguard', c: 'Assault Rifle', dmg: 30, hs: 3.4, rof: 0.1, mag: 30, rel: 2.1, hip: 0.028, ads: 0.004, kick: 0.015, auto: 1, zoom: 1.35, spd: 1, fo: [42, 0.8], s: 'shoot', att: ['Red-dot sight', 'Vertical foregrip', 'Compensator', 'Extended mag', 'Laser sight', 'Padded stock'] },
  smg: { n: 'Hornet-45', c: 'Submachine Gun', dmg: 22, hs: 2.6, rof: 0.07, mag: 32, rel: 1.7, hip: 0.024, ads: 0.011, kick: 0.01, auto: 1, zoom: 1.2, spd: 1.08, fo: [16, 0.55], s: 'shootSm', att: ['Suppressor', 'Laser sight', 'Fast-mag', 'Skeleton stock'] },
  sr: { n: 'Longshot LR', c: 'Sniper Rifle', dmg: 88, hs: 3, rof: 1.15, mag: 5, rel: 2.8, hip: 0.09, ads: 0.0004, kick: 0.06, auto: 0, zoom: 4.2, spd: 0.93, scope: 1, s: 'shootBig', att: ['8× scope', 'Bipod', 'Muzzle brake'] },
  p9: { n: 'P9', c: 'Pistol', dmg: 26, hs: 2.6, rof: 0.16, mag: 12, rel: 1.4, hip: 0.02, ads: 0.008, kick: 0.02, auto: 0, zoom: 1.15, spd: 1.05, fo: [22, 0.6], s: 'shootSm' },
  rev: { n: 'Bulldog', c: 'Revolver', dmg: 48, hs: 2.2, rof: 0.42, mag: 6, rel: 2.2, hip: 0.03, ads: 0.006, kick: 0.05, auto: 0, zoom: 1.2, spd: 1.05, fo: [30, 0.7], s: 'shoot' },
  mp: { n: 'Wasp', c: 'Machine Pistol', dmg: 16, hs: 2.2, rof: 0.06, mag: 20, rel: 1.6, hip: 0.045, ads: 0.025, kick: 0.013, auto: 1, zoom: 1.1, spd: 1.05, fo: [12, 0.5], s: 'shootSm' },
};
const PRIM = ['ar', 'smg', 'sr'], SIDE = ['p9', 'rev', 'mp'], NADE = ['frag', 'flash', 'smoke'], NN = { frag: 'Frag grenade', flash: 'Flashbang', smoke: 'Smoke' }, WID = ['ar', 'smg', 'sr', 'p9', 'rev', 'mp'];
const WIN = 4, BUY = 7, LIVE = 80, FUSE = 32, PLANT = 3, DEFUSE = 5, EYE = 1.55, EYEC = 1.08;
// First-person view data per weapon: sy = height of the sight line above the gun's origin, az = eye-to-gun distance
// when aiming, mz/my = muzzle. Every sight sits exactly on the line x = 0, y = sy, so with the gun held at
// (0, -sy, -az) the sight picture lands dead centre on screen — the same point the bullets leave from.
const V = { ar: { sy: 0.107, az: 0.215, mz: -0.67, my: 0.012 }, smg: { sy: 0.0735, az: 0.3, mz: -0.53, my: 0.006 }, sr: { sy: 0.1, az: 0.21, mz: -1.03, my: 0.03 }, p9: { sy: 0.0655, az: 0.32, mz: -0.13, my: 0.03 }, rev: { sy: 0.0655, az: 0.32, mz: -0.18, my: 0.03 }, mp: { sy: 0.0655, az: 0.32, mz: -0.14, my: 0.03 } };
const SCOPE = '<div class="lens"><svg viewBox="-100 -100 200 200"><g stroke="#050505" fill="none"><path d="M-100 0H-6M6 0H100M0 -100V-6M0 6V100" stroke-width=".45"/><path d="M-100 0H-46M46 0H100M0 46V100" stroke-width="2.2"/></g><g fill="#050505">' + [12, 24, 36].map(v => `<circle cx="${v}" r=".9"/><circle cx="${-v}" r=".9"/><circle cy="${v}" r=".9"/><circle cy="${-v}" r=".9"/>`).join('') + '</g><circle r=".75" fill="#ff2a2a"/></svg></div>';
function gun(key) {
  const g = group(), d = mat(0x1c1e26, { r: 0.45, m: 0.6 }), a = mat(0x3a3f4e, { r: 0.38, m: 0.75 }), t = mat(0x7a5a3a, { r: 0.7 }), ol = mat(0x59664a, { r: 0.6, m: 0.2 });
  const B = (w, h, l, m, x, y, z, rx = 0) => { const o = box(w, h, l, m, x, y, z); if (rx) o.rotation.x = rx; g.add(o); return o; };
  const C = (r0, r1, l, m, x, y, z, seg = 10) => { const o = cyl(r0, r1, l, m, x, y, z, seg); o.rotation.x = Math.PI / 2; g.add(o); return o; };
  const dot = (r, col, x, y, z, k = 4) => { const o = mesh(new THREE.CircleGeometry(r, 14), glowMat(col, k), x, y, z, 0); g.add(o); return o; };
  // three-dot iron sights: rear notch at zr, front post at zf, the front dot centred on height sy
  const irons = (sy, zr, zf, gap = 0.0075, m = a) => { for (const sx of [-1, 1]) { B(0.007, 0.02, 0.012, m, sx * (gap + 0.0035), sy - 0.006, zr); dot(0.0019, 0xffffff, sx * (gap + 0.0035), sy - 0.001, zr + 0.0065, 0.95); } B(gap * 2 + 0.014, 0.007, 0.012, m, 0, sy - 0.0195, zr); B(0.006, 0.026, 0.008, m, 0, sy - 0.0125, zf); dot(0.0026, 0x52ff7a, 0, sy - 0.0005, zf + 0.0045, 1.5); };
  if (key === 'ar') {
    B(0.06, 0.1, 0.34, d, 0, 0, 0.02); B(0.056, 0.07, 0.27, ol, 0, 0.006, -0.28); C(0.014, 0.014, 0.2, a, 0, 0.012, -0.5, 8); C(0.022, 0.02, 0.07, d, 0, 0.012, -0.63, 10);
    B(0.04, 0.19, 0.07, d, 0, -0.13, -0.03, 0.2); B(0.04, 0.12, 0.05, d, 0, -0.1, 0.14, -0.28); B(0.05, 0.085, 0.22, ol, 0, -0.012, 0.3); B(0.056, 0.12, 0.03, d, 0, -0.022, 0.42);
    B(0.03, 0.012, 0.5, a, 0, 0.056, -0.12); B(0.03, 0.1, 0.035, d, 0, -0.075, -0.32); B(0.022, 0.022, 0.07, a, 0.042, 0.005, -0.33); dot(0.004, 0xff3030, 0.042, 0.005, -0.3655, 3).rotation.y = Math.PI;
    // red-dot sight: an open square housing with the dot floating on the sight line
    B(0.04, 0.018, 0.075, a, 0, 0.071, 0); for (const sx of [-1, 1]) B(0.005, 0.054, 0.05, d, sx * 0.0275, 0.107, 0); B(0.06, 0.005, 0.05, d, 0, 0.1365, 0); B(0.06, 0.005, 0.05, d, 0, 0.0795, 0);
    const lens = mesh(new THREE.PlaneGeometry(0.05, 0.052), glowMat(0x6fd0ff, 1, { o: 0.09 }), 0, 0.107, -0.02, 0); lens.material.depthWrite = false; g.add(lens); dot(0.0019, 0xff2a2a, 0, 0.107, -0.012, 3.2);
  } else if (key === 'smg') {
    B(0.058, 0.09, 0.3, d, 0, 0, 0); C(0.026, 0.026, 0.2, a, 0, 0.006, -0.25, 12); C(0.031, 0.031, 0.17, d, 0, 0.006, -0.43, 12); B(0.036, 0.23, 0.05, d, 0, -0.155, -0.03); B(0.04, 0.11, 0.05, d, 0, -0.095, 0.1, -0.25);
    for (const sx of [-1, 1]) B(0.012, 0.012, 0.24, a, sx * 0.022, 0.02, 0.27); B(0.056, 0.1, 0.016, a, 0, -0.012, 0.39); B(0.02, 0.02, 0.06, a, 0.04, 0, -0.16); dot(0.0035, 0xff3030, 0.04, 0, -0.1905, 3).rotation.y = Math.PI;
    irons(0.0735, 0.1, -0.14);
  } else if (key === 'sr') {
    B(0.06, 0.1, 0.58, t, 0, -0.012, 0.08); B(0.062, 0.11, 0.03, d, 0, -0.02, 0.385); C(0.02, 0.022, 0.78, d, 0, 0.03, -0.56, 10); B(0.05, 0.05, 0.11, a, 0, 0.03, -0.97); B(0.045, 0.12, 0.05, t, 0, -0.1, 0.22, -0.3); B(0.04, 0.09, 0.07, d, 0, -0.09, 0);
    C(0.03, 0.03, 0.3, d, 0, 0.1, -0.02, 14); C(0.04, 0.034, 0.07, d, 0, 0.1, -0.2, 14); C(0.036, 0.04, 0.05, d, 0, 0.1, 0.15, 14); for (const z of [-0.1, 0.07]) B(0.02, 0.04, 0.02, a, 0, 0.065, z); C(0.012, 0.012, 0.05, a, 0.04, 0.03, 0.2, 6).rotation.set(0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) B(0.012, 0.012, 0.22, a, sx * 0.04, -0.03, -0.42); g.add(mesh(new THREE.CircleGeometry(0.03, 16), glowMat(0x7fd8ff, 0.9, { o: 0.5 }), 0, 0.1, 0.176, 0));
  } else {
    const rev = key === 'rev', mp = key === 'mp', L = rev ? 0.24 : mp ? 0.2 : 0.19;
    B(0.036, 0.05, L, rev ? a : d, 0, 0.03, -L / 2 + 0.08); B(0.036, 0.03, 0.14, d, 0, -0.008, 0.01); B(0.036, 0.13, 0.05, rev ? t : d, 0, -0.08, 0.055, 0.22); if (rev) C(0.03, 0.03, 0.06, d, 0, 0.012, 0.005, 8); if (mp) B(0.03, 0.2, 0.04, d, 0, -0.13, 0);
    irons(0.0655, 0.07, -L + 0.095, 0.0065, rev ? d : a);
  }
  return g;
}
export class SD extends GameBase {
  static meta = { id: 'sd', name: 'Strike Team', icon: '💣', tag: 'search & destroy', min: 2, even: true,
    blurb: 'Two even teams. Attackers plant the bomb at site A or B; defenders stop them or defuse it. One life per round, first team to four.',
    how: ['Pick a class before each round: assault rifle, SMG or sniper — plus your sidearm and one throwable.', 'Headshots do massive damage. Aim down the sights for a tight shot — the crosshair shows your real spread and turns red on an enemy.', 'Attackers: the carrier holds USE on a site for 3 seconds to plant. Defenders: hold USE on the bomb for 5 to defuse.', 'Sides swap after round three. Your whole team scores together on the party board.'],
    controls: { kbm: '<kbd>WASD</kbd> move · mouse aim (click once to lock it; arrow keys also turn) · <kbd>LMB</kbd> fire · <kbd>RMB</kbd> or <kbd>V</kbd> sights · <kbd>R</kbd> reload · <kbd>1</kbd>/<kbd>2</kbd> swap · <kbd>G</kbd> throw · <kbd>E</kbd> plant/defuse · <kbd>Shift</kbd> sprint · <kbd>C</kbd> crouch · <kbd>Space</kbd> jump', pad: 'Left stick move · right stick aim · <kbd>RT</kbd> fire · <kbd>LT</kbd> sights · <kbd>X</kbd> reload / plant / defuse · <kbd>Y</kbd> swap · <kbd>LB</kbd> throw · <kbd>A</kbd> jump · <kbd>B</kbd> crouch · click <kbd>LS</kbd> to sprint', touch: 'Left stick move · drag right side to aim · FIRE · AIM · JUMP · USE (reload/plant/defuse) · NADE · SWAP' } };
  static config({ players, R, fresh, opt }) { const ids = R.shuffle(players.map(p => p.id)), teams = {}; ids.forEach((id, i) => teams[id] = i < ids.length / 2 ? 0 : 1); return { map: SD_MAPS[opt.pick] ? +opt.pick : fresh('map', SD_MAPS.map((_, i) => i), 1)[0], teams, seed: R.int(1e9) }; }
  setup(cfg) {
    const M = this.M = SD_MAPS[cfg.map] || SD_MAPS[0], s = this.scene; this.boxes = mapBoxes(M); this.nav = navGrid(this.boxes); this.boxes.push({ x: 0, y: -0.5, z: 0, hx: 30, hy: 0.5, hz: 30, m: -1 }); this.teams = cfg.teams; this.sc = [0, 0]; this.rn = -1; this.atk = 0; this.ph = 'wait'; this.pt = 0; this.bomb = { st: 'none' }; this.hp = {}; this.kills = {}; this.feed = []; this.nades = {}; this.smokes = []; this.nid = 0; this.hph = 'wait'; this.ht = 1; this.tracers = [];
    this.env = makeEnv(s, M.sky, { shadow: 46, fogNear: 50, fogFar: 240, amb: M.sky === 'night' ? 2.2 : 1.1, sunI: M.sky === 'night' ? 1.6 : 1 }); s.userData.bloom = M.sky === 'night' ? 0.5 : 0.25;
    const fl = mesh(new THREE.PlaneGeometry(58, 58), mat(0xffffff, { map: noiseTex(M.floor[0], M.floor[1], 1400, 256, { rep: [14, 14] }), r: 0.9 }), 0, 0, 0, 2); fl.rotation.x = -Math.PI / 2; s.add(fl);
    const wallT = ctex(256, 256, (g, w, h) => { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, w, h); const Rw = rng(3); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Rw() < 0.5 ? 0 : 255},${Rw() < 0.5 ? 0 : 255},${Rw() < 0.5 ? 0 : 255},.045)`; g.fillRect(Rw() * w, Rw() * h, 2 + Rw() * 3, 2 + Rw() * 3); } for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 3, 0, 2, h); } g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5); }, { rep: [2, 1] });
    M.pal.forEach((c, i) => { const list = this.boxes.filter(b => b.m === i).map(b => [b.x, b.y, b.z, b.hx * 2, b.hy * 2, b.hz * 2]); if (list.length) s.add(instBoxes(list, mat(c, { map: wallT, r: i === 0 ? 0.85 : 0.6, m: M.sky === 'night' && i > 1 && i < 5 ? 0 : 0.05, e: M.sky === 'night' && i > 1 && i < 5 ? c : 0, ei: 0.9 }), 3, 0.02)); });
    for (const [k, S, c] of [['A', M.A, 0xff8a3d], ['B', M.B, 0x35b8ff]]) { const t = ctex(128, 128, (g, w) => { g.fillStyle = '#' + c.toString(16).padStart(6, '0'); g.font = '900 110px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, w / 2, w / 2 + 6); }); const d = mesh(new THREE.PlaneGeometry(S[2] * 2, S[3] * 2), glowMat(c, 0.6, { o: 0.22 }), S[0], 0.03, S[1], 0); d.rotation.x = -Math.PI / 2; s.add(d); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0.9 })); sp.position.set(S[0], 4.6, S[1]); sp.scale.setScalar(2.2); s.add(sp); }
    this.bombM = group(s); this.bombM.add(rbox(0.5, 0.22, 0.34, mat(0x22252e, { r: 0.5, m: 0.5 }), 0, 0.11, 0, 0.04)); this.bombL = sph(0.05, glowMat(0xff2020, 5), 0.12, 0.25, 0, 8, 0); this.bombM.add(this.bombL); this.bombM.visible = false;
    this.parts = new Particles(s, 1500, true); this.smokeP = new Particles(s, 700, false);
    for (const p of this.players) {
      p.team = cfg.teams[p.id] ?? 0; const c = this.addChar(p); p.b = new Body(0.32, 1.7); p.yaw = 0; p.pitch = 0; p.alive = false; p.crouch = false; p.lo = [p.bot ? (Math.random() < 0.55 ? 0 : Math.random() < 0.7 ? 1 : 2) : 0, 0, 0]; p.wi = 0; p.ammo = [30, 12]; p.rel = 0; p.cd = 0; p.ads = 0; p.nade = 1; p.act = 0; p.blind = 0; p.firing = false; p.kick = 0; p.skill = 0.35 + Math.random() * 0.5; p.path = null; p.pathT = 0; p.tgt = null; p.seen = 0; p.strafe = 0; p.goal = null; p.tagPos = c.g.position; p.tagCol = p.team ? '#35b8ff' : '#ff8a3d';
      p.gm = group(c.g, 0.26, 1.12, 0.42); p.gm.rotation.y = Math.PI; p.gk = null; this.hp[p.id] = 100; this.kills[p.id] = 0; c.g.visible = false;
    }
    s.add(this.camera); this.camera.near = 0.06; this.camera.fov = 70; this.camera.rotation.order = 'YXZ'; this.vm = group(this.camera, 0.2, -0.2, -0.45); this.vk = null; this.flashM = mesh(new THREE.PlaneGeometry(0.16, 0.16), glowMat(0xffd070, 5, { add: 1, side: THREE.DoubleSide }), 0, 0.02, -0.7, 0); this.vm.add(this.flashM); this.flashM.visible = false;
    this.discIdx = [5, 6]; this.angleIdx = [3]; this.sendHz = 18; this.spec = null; this.sy = 0;
    this.xh = Hud.el('xh', 'xh2', '<i></i><i></i><i></i><i></i><b></b>'); this.hmE = Hud.el('hm', 'hmk', '<i></i><i></i><i></i><i></i>'); this.ddE = Hud.el('dd', 'ddir', '<i></i>'); this.edL = Hud.el('edl', 'edg l', '‹'); this.edR = Hud.el('edr', 'edg r', '›');
    this.scope = Hud.el('sc', 'scope2', SCOPE); this.scope.style.display = 'none'; this.fl = Hud.el('fl', 'flash'); this.fl.style.opacity = 0; this.dm = Hud.el('dm', 'dmg'); this.dm.style.opacity = 0; this.dmv = 0; this.hm = 0; this.ddT = 0; this.ddBy = null; this.gapPx = 8; this.roll = 0; this.swx = 0; this.sprA = 0; this.relA = 0; this.onTgt = false;
    this.buy = Hud.el('buy', 'h', ''); this.buy.style.cssText = 'left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:auto;display:none'; this.buy.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b && this.mine) { const [k, v] = b.dataset.l.split(':'); this.mine.lo[+k] = +v; this.emit('lo', { lo: this.mine.lo }); sfx('click'); this.drawBuy(); } });
    this.lay();
  }
  lay() { setLayout({ stick: true, look: true, lock: this.ph === 'live' || this.ph === 'end', buttons: [{ b: 'fire', t: 'FIRE' }, { b: 'aim', t: 'AIM' }, { b: 'jump', t: 'JUMP' }, { b: 'act,reload', t: 'USE' }, { b: 'nade', t: 'NADE' }, { b: 'swap', t: 'SWAP' }] }); }
  wk(p) { return p.wi ? SIDE[p.lo[1]] : PRIM[p.lo[0]]; }
  eye(p) { return p.b.y + (p.crouch ? EYEC : EYE); }
  enemies(p) { return this.players.filter(q => q.team !== p.team && q.alive && !q.gone); }
  drawBuy() {
    const me = this.mine; if (!me || this.ph !== 'buy') { this.buy.style.display = 'none'; return; } this.buy.style.display = '';
    const row = (k, list, f) => `<div class="row">${list.map((id, i) => `<button class="btn sm ${me.lo[k] === i ? 'pri' : 'ghost'}" data-l="${k}:${i}" style="min-width:150px;flex-direction:column;align-items:flex-start;text-transform:none;white-space:normal;text-align:left">${f(id)}</button>`).join('')}</div>`;
    this.buy.innerHTML = `<div class="pn col" style="max-width:min(560px,94vw)"><div class="row sp"><h2>${me.team === this.atk ? '<span style="color:#ff8a3d">Attack</span> — plant the bomb' : '<span style="color:#35b8ff">Defend</span> — protect A and B'}</h2><span class="tag y">${Math.max(0, Math.ceil(this.pt))}s</span></div><h3>Class</h3>${row(0, PRIM, id => `<b>${W[id].c}</b><span class="small">${W[id].n}</span><span class="small mut">${W[id].att.join(' · ')}</span>`)}<h3>Sidearm</h3>${row(1, SIDE, id => `<b>${W[id].n}</b><span class="small mut">${W[id].c}</span>`)}<h3>Throwable</h3>${row(2, NADE, id => `<b>${NN[id]}</b>`)}</div>`;
  }
  spawn(p) {
    const mates = this.players.filter(q => q.team === p.team), i = mates.indexOf(p), n = mates.length, atk = p.team === this.atk; p.b.x = (i - (n - 1) / 2) * 2.2; p.b.z = atk ? 24.6 : -25; p.b.y = 0.02; p.b.vx = p.b.vy = p.b.vz = 0; p.yaw = atk ? 0 : Math.PI; p.pitch = 0; p.alive = true; p.crouch = false; p.wi = 0; p.ammo = [W[PRIM[p.lo[0]]].mag, W[SIDE[p.lo[1]]].mag]; p.rel = 0; p.cd = 0; p.ads = 0; p.nade = 1; p.act = 0; p.blind = 0; p.path = null; p.tgt = null; p.goal = null; p.b.h = 1.7;
    if (p.ai) { p.lo = [Math.random() < 0.55 ? 0 : Math.random() < 0.7 ? 1 : 2, Math.floor(Math.random() * 3), 0]; p.ammo = [W[PRIM[p.lo[0]]].mag, W[SIDE[p.lo[1]]].mag]; p.site = Math.random() < 0.5 ? 'A' : 'B'; this.emit('lo', { lo: p.lo }, p.id); }
  }
  los(x0, y0, z0, x1, y1, z1, smoke = true) { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, d = Math.hypot(dx, dy, dz) || 1; if (rayBoxes(x0, y0, z0, dx / d, dy / d, dz / d, this.boxes, d) < d - 0.05) return false; if (smoke) for (const s of this.smokes) if (raySphere(x0, y0, z0, dx / d, dy / d, dz / d, s.x, s.y + 1.2, s.z, 3.4) < d) return false; return true; }
  shoot(p, w, dx, dy, dz) { // hitscan against the map and every living enemy
    const ox = p.b.x, oy = this.eye(p), oz = p.b.z; let best = rayBoxes(ox, oy, oz, dx, dy, dz, this.boxes, 300), tg = null, hs = false;
    for (const q of this.enemies(p)) { const k = q.crouch ? 0.72 : 1, hd = raySphere(ox, oy, oz, dx, dy, dz, q.b.x, q.b.y + 1.5 * k, q.b.z, 0.23); let bd = Infinity; for (const h of [0.42, 0.82, 1.18]) bd = Math.min(bd, raySphere(ox, oy, oz, dx, dy, dz, q.b.x, q.b.y + h * k, q.b.z, 0.36)); const d = Math.min(hd, bd); if (d < best) { best = d; tg = q; hs = hd <= bd + 0.12; } }
    const ex = ox + dx * best, ey = oy + dy * best, ez = oz + dz * best; this.tracer(ox + dx * 0.8, oy - 0.12 + dy * 0.8, oz + dz * 0.8, ex, ey, ez); this.parts.emit(tg ? 6 : 4, ex, ey, ez, { col: tg ? 0xff4040 : 0xffe0a0, speed: 2.5, life: 0.25, size: 0.12, hdr: tg ? 1.5 : 2.5 });
    if (tg) { let dmg = w.dmg * (hs ? w.hs : 1); if (w.fo && best > w.fo[0]) dmg *= Math.max(w.fo[1], 1 - (best - w.fo[0]) / 40 * (1 - w.fo[1])); this.emit('hit', { to: tg.id, d: Math.round(dmg), hs: hs ? 1 : 0 }, p.id); }
  }
  tracer(x0, y0, z0, x1, y1, z1) { const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0); if (l < 1) return; let t = this.tracers.find(q => q.t <= 0); if (!t) { if (this.tracers.length > 30) return; t = { m: mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1, true), glowMat(0xffe8a0, 3, { add: 1 }), 0, 0, 0, 0), t: 0 }; t.m.geometry.rotateX(Math.PI / 2); this.scene.add(t.m); this.tracers.push(t); } t.t = 0.06; t.m.visible = true; t.m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); t.m.scale.set(1, 1, l); t.m.lookAt(x1, y1, z1); }
  ai(p, dt) {
    const c = emptyCtrl(), b = p.b, M = this.M; if (this.ph !== 'live' || !p.alive) return c;
    // perception
    p.seen -= dt; if (p.blind > 0) { p.blind -= dt; p.tgt = null; } else { p.scanT = (p.scanT || 0) - dt; if (p.scanT <= 0) { p.scanT = 0.12 + Math.random() * 0.1; let best = null, bd = 1e9; for (const q of this.enemies(p)) { const dx = q.b.x - b.x, dz = q.b.z - b.z, d = Math.hypot(dx, dz); if (d > 70) continue; const facing = Math.cos(angDiff(p.yaw, Math.atan2(dx, -dz))); if ((facing > 0.2 || d < 7) && d < bd && this.los(b.x, this.eye(p), b.z, q.b.x, q.b.y + 1.2, q.b.z)) { bd = d; best = q; } } if (best && p.tgt !== best) p.react = 0.3 + (1 - p.skill) * 0.55; p.tgt = best; if (best) { p.seen = 2.5; p.lastSeen = [best.b.x, best.b.z]; } } }
    // objective
    const bm = this.bomb, atk = p.team === this.atk; let goal;
    if (bm.st === 'planted') goal = [bm.x + (atk ? (p.b.x > bm.x ? 3 : -3) : 0), bm.z + (atk ? 2.5 : 0)]; else if (atk) { if (bm.st === 'dropped') goal = [bm.x, bm.z]; else { const car = this.P[bm.by], S = M[(car && car.site) || p.site || 'A']; goal = [S[0] + (bm.by === p.id ? 0 : (p.id.charCodeAt(p.id.length - 1) % 5 - 2) * 1.5), S[1] + (bm.by === p.id ? 0 : 3)]; } } else { const mates = this.players.filter(q => q.team === p.team), S = M[mates.indexOf(p) % 2 ? 'B' : 'A']; goal = [S[0] + (p.id.charCodeAt(p.id.length - 1) % 3 - 1) * 2.5, S[1] + 4.5]; if (p.seen > 0 && p.lastSeen && !p.tgt) goal = p.lastSeen; }
    p.pathT -= dt; if (!p.path || p.pathT <= 0 || !p.goal || Math.hypot(goal[0] - p.goal[0], goal[1] - p.goal[1]) > 3) { p.goal = goal; p.path = this.nav.path(b.x, b.z, goal[0], goal[1]); p.pathT = 1.5 + Math.random(); }
    while (p.path.length > 1 && Math.hypot(p.path[0][0] - b.x, p.path[0][1] - b.z) < 0.9) p.path.shift();
    const wp = p.path[0], dx = wp[0] - b.x, dz = wp[1] - b.z, dist = Math.hypot(dx, dz), gd = Math.hypot(goal[0] - b.x, goal[1] - b.z); let moveYaw = Math.atan2(dx, -dz), mv = dist > 0.35 ? 1 : 0, wantYaw = moveYaw, wantPitch = 0;
    // plant / defuse
    if (atk && bm.st === 'carried' && bm.by === p.id) { const S = M[p.site || 'A']; if (Math.abs(b.x - S[0]) < S[2] - 0.6 && Math.abs(b.z - S[1]) < S[3] - 0.6 && !p.tgt) { mv = 0; c.d.act = true; } }
    if (!atk && bm.st === 'planted' && Math.hypot(bm.x - b.x, bm.z - b.z) < 1.7 && !p.tgt) { mv = 0; c.d.act = true; }
    const w = W[this.wk(p)];
    if (p.tgt) { const q = p.tgt, ex = q.b.x - b.x, ez = q.b.z - b.z, ed = Math.hypot(ex, ez); wantYaw = Math.atan2(ex, -ez); wantPitch = Math.atan2(q.b.y + 1.15 - this.eye(p), ed); p.react -= dt; p.strT = (p.strT || 0) - dt; if (p.strT <= 0) { p.strT = 0.5 + Math.random(); p.strafe = Math.random() < 0.3 ? 0 : Math.random() < 0.5 ? 1 : -1; }
      if (c.d.act) { c.d.act = false; } mv = ed > 14 && w !== W.sr ? 0.7 : 0; c.ax = p.strafe * 0.8; c.d.aim = ed > 9;
      if (p.react <= 0 && Math.abs(angDiff(p.yaw, wantYaw)) < 0.14 && p.rel <= 0 && p.cd <= 0 && p.ammo[p.wi] > 0) { p.cd = w.rof * (w.auto ? 1 : 1.25 + Math.random() * 0.5); p.ammo[p.wi]--; p.firing = true; p.fireT = 0.12; const ph = clamp((w === W.sr ? 0.45 : 0.2) + p.skill * 0.38 - ed * (w === W.sr ? 0.002 : 0.007), 0.06, 0.75); if (Math.random() < ph) { const hs = Math.random() < 0.13 + p.skill * 0.1; let dmg = w.dmg * (hs ? w.hs : 1); if (w.fo && ed > w.fo[0]) dmg *= w.fo[1]; this.emit('hit', { to: q.id, d: Math.round(dmg), hs: hs ? 1 : 0 }, p.id); } const fx = Math.sin(wantYaw), fz = -Math.cos(wantYaw); this.tracer(b.x + fx, this.eye(p) - 0.1, b.z + fz, q.b.x + (Math.random() - .5), q.b.y + 1.1 + (Math.random() - .5), q.b.z + (Math.random() - .5)); if (Math.hypot(b.x - this.camera.position.x, b.z - this.camera.position.z) < 45) sfx(w.s, 0.35); }
      if (p.ammo[p.wi] <= 0 && p.rel <= 0) { if (p.wi === 0 && p.ammo[1] > 0 && ed < 12) p.wi = 1; else p.rel = w.rel; }
    } else if (p.ammo[p.wi] < w.mag * 0.4 && p.rel <= 0) p.rel = w.rel;
    p.yaw = lerpAng(p.yaw, wantYaw, 1 - Math.exp(-(5 + p.skill * 9) * dt)); p.pitch = damp(p.pitch, wantPitch, 8, dt);
    const rel = angDiff(p.yaw, moveYaw); c.ay += Math.cos(rel) * mv; c.ax += Math.sin(rel) * mv; c.d.sprint = !p.tgt && gd > 9 && mv > 0.9; if (b.wall && b.ground && mv > 0) c.p.jump = true;
    // unstick: a bot that has been pushing against something for over a second hops, side-steps and re-plans
    p.stT = (p.stT || 0) + dt; if (p.stT > 1.1) { if (mv > 0.5 && !p.tgt && Math.hypot(b.x - (p.sx ?? 99), b.z - (p.sz ?? 99)) < 0.45) { p.path = null; p.jink = 0.7; p.jdir = Math.random() < 0.5 ? 1 : -1; c.p.jump = true; } p.sx = b.x; p.sz = b.z; p.stT = 0; } if (p.jink > 0) { p.jink -= dt; c.ax += p.jdir * 0.9; }
    return c;
  }
  local(p, dt) {
    const live = this.ph === 'live', c = live ? this.ctrl(p, dt) : emptyCtrl(), b = p.b, w = W[this.wk(p)], me = p.id === this.me && !p.ai, pad = In.lastDevice !== 'kbm';
    let mx = c.ax, my = c.ay;
    if (me) {
      mx = c.wx; my = c.wy; const z = lerp(1, w.zoom, p.ads), sn = In.sens || 1, ms = 0.0022 * sn / z, inv = In.invertY ? -1 : 1, y0 = p.yaw;
      p.yaw += c.lx * ms; p.pitch -= c.ly * ms * inv; // mouse or touch drag
      const rm = Math.hypot(c.rx, c.ry); if (rm > 0.01) { const cur = rm * 0.7 + 0.3, slow = (this.onTgt ? 0.55 : 1) / Math.pow(z, 0.8); p.yaw += c.rx * cur * 3.4 * sn * slow * dt; p.pitch -= c.ry * cur * 2.1 * sn * slow * inv * dt; } // right stick: curved response, slower over a target
      p.yaw += c.kx * 2.3 * dt / z; p.pitch += c.ky * 1.4 * dt / z; // the arrow keys turn too
      p.pitch = clamp(p.pitch, -1.45, 1.45); p.ldx = (p.yaw - y0) / Math.max(dt, 1e-3);
      // stance: held on a keyboard, toggled on a controller or touch screen
      if (!pad) { p.crouch = !!c.d.brake; p.spr = !!c.d.sprint; }
      else { if (c.p.brake) p.crouch = !p.crouch; if (c.p.sprint) { p.spr = !p.spr; if (p.spr) p.crouch = false; } p.sprT = my > 0.96 ? (p.sprT || 0) + dt : 0; if (p.sprT > 0.5 && In.touch) p.spr = true; if (my < 0.35) p.spr = false; }
      if (c.p.aimt) p.adsT = !p.adsT; if (c.d.aim || !live) p.adsT = false;
    } else { p.crouch = !!c.d.brake; p.spr = !!c.d.sprint; }
    const aim = !!(c.d.aim || (me && p.adsT)), firing = !!c.d.fire; if (me && pad && (aim || firing)) p.spr = false;
    b.h = p.crouch ? 1.25 : 1.7; const sprint = p.spr && my > 0.3 && !p.crouch && !aim && !(me && firing) && p.act <= 0, sp = (p.crouch ? 2.7 : sprint ? 7.6 : 5.3) * w.spd * lerp(1, w.scope ? 0.45 : 0.68, p.ads), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const tx = (sy * my + cy * mx) * sp, tz = (-cy * my + sy * mx) * sp, acc = b.ground ? (mx || my ? 52 : 40) : 11; b.vx += clamp(tx - b.vx, -acc * dt, acc * dt); b.vz += clamp(tz - b.vz, -acc * dt, acc * dt); b.vy -= 22 * dt;
    // jump, with a little buffering and coyote time so a press is never eaten
    p.jb = c.p.jump ? 0.12 : (p.jb || 0) - dt; p.coy = b.ground ? 0.1 : (p.coy || 0) - dt; if (p.jb > 0 && p.coy > 0) { b.vy = 7; p.jb = 0; p.coy = 0; if (me && pad) p.crouch = false; if (me) sfx('jump', 0.25); }
    const air = !b.ground, vy0 = b.vy;
    b.move(dt, this.boxes, 0.55); b.x = clamp(b.x, -27.2, 27.2); b.z = clamp(b.z, -27.2, 27.2); if (b.y < 0) { b.y = 0; b.vy = 0; b.ground = b.ground || { x: 0, y: -1, z: 0, hx: 99, hy: 1, hz: 99 }; }
    const spd = Math.hypot(b.vx, b.vz); p.sprint = sprint && spd > 5.6;
    if (me) { if (air && b.ground && vy0 < -4) { p.land = Math.min(1, -vy0 / 10); sfx('land', 0.5); } if (b.ground && spd > 1.5) { p.stepD = (p.stepD || 0) + spd * dt; if (p.stepD > (sprint ? 2.5 : 2.1)) { p.stepD = 0; sfx('step', p.crouch ? 0.25 : sprint ? 0.8 : 0.5); } } }
    p.ads = damp(p.ads, aim && !sprint && p.rel <= 0 ? 1 : 0, 15, dt); p.cd -= dt; p.kick = damp(p.kick, 0, 10, dt); p.bl = Math.max(0, (p.bl || 0) - 3.2 * dt); if (p.fireT > 0) { p.fireT -= dt; if (p.fireT <= 0) p.firing = false; }
    // recoil settles back to where you were aiming
    if (p.rp || p.rw) { const k = 1 - Math.exp(-6.5 * dt), a = (p.rp || 0) * k, q = (p.rw || 0) * k; p.pitch -= a; p.rp -= a; p.yaw -= q; p.rw -= q; if (Math.abs(p.rp) < 1e-4) p.rp = 0; if (Math.abs(p.rw) < 1e-4) p.rw = 0; }
    if (p.rel > 0) { p.rel -= dt; if (p.rel <= 0) { p.ammo[p.wi] = w.mag; } }
    // objective actions — bots run these too, so they really do plant, defuse and pick the bomb back up
    const bm = this.bomb, atk = p.team === this.atk, S = atk && bm.st === 'carried' && bm.by === p.id ? ['A', 'B'].find(k => Math.abs(b.x - this.M[k][0]) < this.M[k][2] && Math.abs(b.z - this.M[k][1]) < this.M[k][3]) : null, canDef = !atk && bm.st === 'planted' && Math.hypot(bm.x - b.x, bm.z - b.z) < 1.9; p.can = live ? (S ? 'plant' : canDef ? 'defuse' : null) : null;
    if (p.can && c.d.act && b.ground && spd < 1.2) { p.act += dt; if (p.act >= (S ? PLANT : DEFUSE)) { p.act = 0; this.emit(S ? 'plant' : 'defuse', { x: +b.x.toFixed(1), z: +b.z.toFixed(1), s: S }, p.id); } } else { if (!p.ai && c.p.reload && !p.can && p.rel <= 0 && p.ammo[p.wi] < w.mag) { p.rel = w.rel; if (me) sfx('reload'); } p.act = 0; }
    p.pkT = (p.pkT || 0) - dt; if (live && atk && bm.st === 'dropped' && p.pkT <= 0 && Math.hypot(bm.x - b.x, bm.z - b.z) < 1.5) { p.pkT = 0.35; this.emit('pick', {}, p.id); }
    if (p.ai) return;
    if (c.p.swap || c.p.swap1 && p.wi !== 0 || c.p.swap2 && p.wi !== 1) { p.wi = c.p.swap1 ? 0 : c.p.swap2 ? 1 : 1 - p.wi; p.rel = 0; p.cd = 0.3; p.ads = 0; p.adsT = false; p.bl = 0; if (me) { sfx('reload', 0.4); this.vgun(); } }
    const trig = w.auto ? (c.d.fire || c.p.fire) : c.p.fire; // a tap shorter than one frame still fires a round
    if (trig && p.cd <= 0 && p.rel <= 0 && p.act <= 0 && !sprint) {
      if (p.ammo[p.wi] <= 0) { p.rel = w.rel; if (me) sfx('dry'); }
      else {
        p.ammo[p.wi]--; p.cd = w.rof; p.firing = true; p.fireT = 0.1; const sp2 = this.spread(p, w), a = Math.random() * TAU, r = Math.sqrt(Math.random()) * sp2, cp = Math.cos(p.pitch), sn = Math.sin(p.pitch), ox = Math.cos(a) * r, oy = Math.sin(a) * r;
        // shot direction = view direction nudged inside the spread cone, along the view's right and up vectors
        const dx = sy * cp + cy * ox - sy * sn * oy, dy = sn + cp * oy, dz = -cy * cp + sy * ox + cy * sn * oy, l = Math.hypot(dx, dy, dz); this.shoot(p, w, dx / l, dy / l, dz / l);
        const k = w.kick * (p.ads > 0.5 ? 0.7 : 1) * (p.crouch ? 0.85 : 1), kp = Math.max(0, Math.min(k, 1.45 - p.pitch)), kw = (Math.random() - 0.5) * k * 0.55; p.pitch += kp; p.rp = (p.rp || 0) + kp; p.yaw += kw; p.rw = (p.rw || 0) + kw; p.kick = 1; p.bl = Math.min(1, p.bl + (w.auto ? 0.17 : 0.4));
        if (me) { sfx(w.s); E.shake = Math.max(E.shake, w.kick * 1.1); } if (p.ammo[p.wi] <= 0) { p.rel = w.rel; if (me) sfx('reload', 0.7); }
      }
    }
    if (c.p.nade && p.nade > 0 && p.act <= 0) { p.nade--; const cp = Math.cos(p.pitch + 0.12), v = 17; this.emit('nade', { k: NADE[p.lo[2]], x: +(b.x + sy * 0.5).toFixed(2), y: +(this.eye(p)).toFixed(2), z: +(b.z - cy * 0.5).toFixed(2), vx: +(sy * cp * v + b.vx * 0.5).toFixed(2), vy: +(Math.sin(p.pitch + 0.12) * v).toFixed(2), vz: +(-cy * cp * v + b.vz * 0.5).toFixed(2) }, p.id); if (me) sfx('whoosh'); }
  }
  // current spread cone (radians): stance, movement, aiming and sustained fire all feed it — the crosshair shows the same number
  spread(p, w) { const b = p.b, mv = Math.min(1.5, Math.hypot(b.vx, b.vz) / 5.3); return lerp(w.hip, w.ads, p.ads) * (p.crouch ? 0.75 : 1) * (1 + mv * (1.1 - p.ads * 0.6)) * (1 + (p.bl || 0) * (1.5 - p.ads)) + (b.ground ? 0 : 0.06); }
  vgun() { const me = this.mine; if (!me) return; const k = this.wk(me); if (this.vk === k) return; this.vk = k; for (const c of [...this.vm.children]) if (c !== this.flashM) this.vm.remove(c); const g = gun(k); g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 5; } }); this.vm.add(g); this.flashM.position.set(0, V[k].my, V[k].mz - 0.07); }
  update(dt) {
    const run = this.started && !this.over, me = this.mine; if (run && this.pt > 0) this.pt -= dt;
    for (const p of this.players) {
      if (p.gone) continue; const b = p.b;
      if (p.local) { if (run && p.alive && (this.ph === 'live' || this.ph === 'buy' || this.ph === 'end')) this.local(p, dt); }
      else { const s = this.interp(p.id, 0.09); if (s) { b.x = s[0]; b.y = s[1]; b.z = s[2]; p.yaw = s[3]; p.pitch = s[4]; const f = s[5]; p.crouch = !!(f & 2); const fr = !!(f & 4); if (fr && p.alive && this.ph === 'live') { p.rfT = (p.rfT || 0) - dt; if (p.rfT <= 0) { const w = W[WID[s[6]] || 'ar']; p.rfT = Math.max(0.09, w.rof); const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), cp = Math.cos(p.pitch), d = rayBoxes(b.x, this.eye(p), b.z, sy * cp, Math.sin(p.pitch), -cy * cp, this.boxes, 120); this.tracer(b.x + sy, this.eye(p) - 0.1, b.z - cy, b.x + sy * cp * d, this.eye(p) + Math.sin(p.pitch) * d, b.z - cy * cp * d); if (Math.hypot(b.x - this.camera.position.x, b.z - this.camera.position.z) < 50) sfx(w.s, 0.4); } } p.firing = fr; p.spd = s[7] || 0; const k = WID[s[6]]; if (k && p.gk !== k) { p.gk = k; p.gm.clear(); p.gm.add(gun(k)); } } }
      if (p.local) { const k = this.wk(p); if (p.gk !== k) { p.gk = k; p.gm.clear(); p.gm.add(gun(k)); } }
      const ch = p.ch, showMe = p.id !== this.me || !p.alive || this.spec; ch.g.visible = (p.alive || p.deadT > 0) && (p.id !== this.me || !p.alive);
      if (p.alive) { ch.g.position.set(b.x, b.y, b.z); ch.g.rotation.set(0, Math.PI - p.yaw, 0); ch.g.scale.y = p.crouch ? 0.74 : 1; ch.anim(dt, { speed: p.local ? Math.hypot(b.vx, b.vz) : p.spd || 0, air: false, pose: 'gun' }); }
      else if (p.deadT > 0) { p.deadT -= dt * 0.02; ch.g.rotation.x = damp(ch.g.rotation.x, -Math.PI / 2, 9, dt); ch.g.position.y = damp(ch.g.position.y, b.y + 0.3, 9, dt); }
    }
    // grenades
    for (const id in this.nades) {
      const n = this.nades[id]; n.t += dt; n.vy -= 18 * dt; const st = Math.max(1, Math.ceil(Math.hypot(n.vx, n.vy, n.vz) * dt / 0.2)), h = dt / st;
      for (let i = 0; i < st; i++) { const inb = (x, y, z) => this.boxes.some(q => Math.abs(x - q.x) < q.hx + 0.1 && Math.abs(y - q.y) < q.hy + 0.1 && Math.abs(z - q.z) < q.hz + 0.1); let x = n.x + n.vx * h; if (inb(x, n.y, n.z)) { n.vx *= -0.4; x = n.x; } n.x = x; let z = n.z + n.vz * h; if (inb(n.x, n.y, z)) { n.vz *= -0.4; z = n.z; } n.z = z; let y = n.y + n.vy * h; if (y < 0.1 || inb(n.x, y, n.z)) { n.vy *= -0.35; n.vx *= 0.7; n.vz *= 0.7; y = Math.max(0.1, n.y); } n.y = y; }
      n.m.position.set(n.x, n.y, n.z); n.m.rotation.x += dt * 9;
      if (n.t >= n.fuse) { this.scene.remove(n.m); delete this.nades[id]; this.pop(n); }
    }
    this.smokes = this.smokes.filter(s => (s.t -= dt) > 0); for (const s of this.smokes) if (Math.random() < dt * 28) this.smokeP.emit(1, s.x + (Math.random() - .5) * 4.5, s.y + 0.6 + Math.random() * 2.6, s.z + (Math.random() - .5) * 4.5, { col: 0xb8bcc4, speed: 0.4, life: 2.6, size: 5.5, alpha: 0.75, hdr: 0.9 });
    for (const t of this.tracers) if (t.t > 0) { t.t -= dt; if (t.t <= 0) t.m.visible = false; }
    const bm = this.bomb; this.bombM.visible = bm.st === 'planted' || bm.st === 'dropped'; if (this.bombM.visible) { this.bombM.position.set(bm.x, 0, bm.z); this.bombL.visible = bm.st !== 'planted' || Math.floor(this.rt * (this.pt < 10 ? 8 : 3)) % 2 === 0; if (bm.st === 'planted' && run && this.ph === 'live') { this.bt = (this.bt || 0) - dt; if (this.bt <= 0) { this.bt = this.pt < 5 ? 0.2 : this.pt < 12 ? 0.45 : 1; if (Math.hypot(bm.x - this.camera.position.x, bm.z - this.camera.position.z) < 40) sfx('tick', 0.5); } } }
    // camera: first person, or a teammate cam after death
    const cam = this.camera; let view = me && me.alive ? me : null;
    if (!view) { const mates = this.players.filter(p => p.alive && !p.gone && (!me || p.team === me.team)); const any = mates.length ? mates : this.players.filter(p => p.alive && !p.gone); if (!any.includes(this.spec)) this.spec = any[0] || null; if (this.spec && this.input && this.input.p.fire && any.length > 1) this.spec = any[(any.indexOf(this.spec) + 1) % any.length]; }
    else this.spec = null;
    if (view) {
      const k = this.wk(view), w = W[k], vv = V[k], vb = view.b, sc = !!w.scope && view.ads > 0.85, spd = Math.hypot(vb.vx, vb.vz), mvf = Math.min(1, spd / 5.3) * (vb.ground ? 1 : 0), hip = 1 - view.ads;
      view.bobP = (view.bobP || 0) + spd * dt * 1.5 * (vb.ground ? 1 : 0); view.land = damp(view.land || 0, 0, 7, dt);
      const bobY = Math.sin(view.bobP * 2) * 0.03 * mvf, bobX = Math.cos(view.bobP) * 0.022 * mvf, strafe = (vb.vx * Math.cos(view.yaw) + vb.vz * Math.sin(view.yaw)) / 5.3;
      this.sy = damp(this.sy, this.eye(view), 16, dt); this.roll = damp(this.roll, -strafe * 0.014 * hip, 8, dt);
      cam.position.set(vb.x, this.sy + bobY * 0.5 * hip - view.land * 0.16, vb.z); cam.rotation.set(view.pitch, -view.yaw, this.roll);
      this.sprA = damp(this.sprA, view.sprint ? 1 : 0, 9, dt); this.relA = damp(this.relA, view.rel > 0 ? 1 : 0, 10, dt);
      const fov = lerp(74 + this.sprA * 5, 74 / w.zoom, view.ads); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
      // viewmodel: hip pose with sway and bob, blending onto the sight line when aiming
      this.vgun(); this.vm.visible = !sc; const e = view.ads * view.ads * (3 - 2 * view.ads); this.swx = damp(this.swx, clamp(-(view.ldx || 0) * 0.006, -0.035, 0.035), 9, dt);
      this.vm.position.set(lerp(0.19 + bobX * 0.6 + this.swx - this.sprA * 0.06, 0, e), lerp(-0.19 + bobY * 0.6 - view.land * 0.04 - this.sprA * 0.05, -vv.sy, e) - this.relA * 0.2, lerp(-0.44, -vv.az, e) + view.kick * lerp(0.05, 0.022, e));
      this.vm.rotation.set(view.kick * lerp(0.075, 0.012, e) - this.relA * 0.65 - this.sprA * 0.22, lerp(0.05, 0, e) + this.sprA * 0.6 + this.swx * 1.5 * hip, -this.swx * 1.2 * hip);
      this.flashM.visible = view.firing && view.kick > 0.55; this.flashM.rotation.z = Math.random() * 6; const fs = 0.8 + Math.random() * 0.6; this.flashM.scale.set(fs, fs, 1);
      this.scope.style.display = sc ? '' : 'none';
      // crosshair: its gap is the real spread cone projected onto the screen, and it turns red over an enemy
      const showX = !sc && view.ads < 0.55 && !view.sprint; this.xh.style.display = showX ? '' : 'none';
      if (showX) { const px = clamp(Math.tan(this.spread(view, w)) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2, 3, 130); this.gapPx = damp(this.gapPx, px, 22, dt); this.xh.style.setProperty('--g', this.gapPx.toFixed(1) + 'px'); }
      this.tgT = (this.tgT || 0) - dt; if (this.tgT <= 0) { this.tgT = 0.05; const cp = Math.cos(view.pitch), dx = Math.sin(view.yaw) * cp, dy = Math.sin(view.pitch), dz = -Math.cos(view.yaw) * cp, oy = this.eye(view), wall = rayBoxes(vb.x, oy, vb.z, dx, dy, dz, this.boxes, 120); let on = false; for (const q of this.enemies(view)) { const kq = q.crouch ? 0.72 : 1; for (const h of [0.42, 0.82, 1.18, 1.5]) if (raySphere(vb.x, oy, vb.z, dx, dy, dz, q.b.x, q.b.y + h * kq, q.b.z, 0.4) < wall) { on = true; break; } if (on) break; } if (on !== this.onTgt) { this.onTgt = on; this.xh.classList.toggle('en', on); } }
      this.env.focus(vb.x, 0, vb.z);
    }
    else { this.vm.visible = false; this.scope.style.display = 'none'; this.xh.style.display = 'none'; this.onTgt = false; const t = this.spec; if (t) { const sy = Math.sin(t.yaw), cy = Math.cos(t.yaw); cam.position.set(damp(cam.position.x, t.b.x - sy * 3.4, 8, dt), damp(cam.position.y, t.b.y + 2.6, 8, dt), damp(cam.position.z, t.b.z + cy * 3.4, 8, dt)); cam.lookAt(t.b.x + sy * 2, t.b.y + 1.4, t.b.z - cy * 2); this.env.focus(t.b.x, 0, t.b.z); } if (Math.abs(cam.fov - 70) > 0.1) { cam.fov = 70; cam.updateProjectionMatrix(); } }
    this.parts.update(dt); this.smokeP.update(dt);
    for (const p of this.players) { const mate = me && p.team === me.team && p.id !== this.me && p.alive && !p.gone; Hud.tag(p.id, mate ? toScreen(p.b.x, p.b.y + 2.05, p.b.z, cam) : null, p.name, p.tagCol); }
    // HUD
    if (me) { me.blind = Math.max(0, me.blind - dt); this.fl.style.opacity = clamp(me.blind / 1.2, 0, 1); } this.dmv = Math.max(0, this.dmv - dt * 1.6); this.dm.style.opacity = this.dmv; this.hm = Math.max(0, this.hm - dt); this.hmE.style.opacity = clamp(this.hm / 0.1, 0, 1); this.ddT = Math.max(0, this.ddT - dt);
    if (this.ddT > 0 && me && me.alive && this.ddBy) { const q = this.ddBy.b; this.ddE.style.opacity = clamp(this.ddT / 0.5, 0, 1); this.ddE.style.transform = `rotate(${(Math.atan2(q.x - me.b.x, -(q.z - me.b.z)) - me.yaw).toFixed(3)}rad)`; } else if (this.ddE.style.opacity !== '0') this.ddE.style.opacity = 0;
    const edge = me && me.alive && this.ph === 'live' ? In.edge : 0, eo = v => v > 0 ? (0.3 + 0.55 * v).toFixed(2) : '0'; if (this.edL.style.opacity !== eo(-edge)) this.edL.style.opacity = eo(-edge); if (this.edR.style.opacity !== eo(edge)) this.edR.style.opacity = eo(edge);
    const tm = [0, 1].map(t => this.players.filter(p => p.team === t && !p.gone)), dots = t => tm[t].map(p => `<span style="opacity:${p.alive ? 1 : 0.25}">●</span>`).join('');
    Hud.set('top', `<div class="hb"><span style="color:#ff8a3d">${dots(0)} <b class="hbig" style="font-size:26px">${this.sc[0]}</b></span> <span class="${bm.st === 'planted' ? 'rd' : ''}" style="margin:0 10px;font-size:20px">${bm.st === 'planted' ? '💣 ' : ''}${this.ph === 'live' || this.ph === 'buy' ? Math.max(0, Math.ceil(this.pt)) : '–'}</span> <span style="color:#35b8ff"><b class="hbig" style="font-size:26px">${this.sc[1]}</b> ${dots(1)}</span><div class="small mut">Round ${this.rn + 1} · first to ${WIN} · ${esc(this.M.n)}</div></div>`);
    Hud.set('tr', this.feed.slice(-5).map(f => `<div class="kf">${f}</div>`).join('<br>'));
    if (me) {
      const w = W[this.wk(me)], hp = Math.max(0, this.hp[me.id] | 0); let hint = '';
      if (this.ph === 'live' && me.alive) { const atk = me.team === this.atk; hint = me.act > 0 ? `<div class="meter" style="width:240px"><div class="pw" style="width:${me.act / (me.can === 'plant' ? PLANT : DEFUSE) * 100}%"></div></div>` : me.can ? `<span class="hb y">Hold USE to ${me.can}</span>` : atk ? (bm.st === 'carried' && bm.by === me.id ? '<span class="hb">You have the bomb — plant it at A or B</span>' : bm.st === 'dropped' ? '<span class="hb">The bomb is down — pick it up</span>' : bm.st === 'planted' ? '<span class="hb">Bomb planted — defend it</span>' : '') : bm.st === 'planted' ? '<span class="hb rd">Bomb planted — defuse it!</span>' : ''; }
      if (!me.alive && this.ph === 'live') hint = `<span class="hb">Spectating ${this.spec ? esc(this.spec.name) : ''} · fire to switch</span>`;
      else if (this.ph === 'live' && me.alive && !In.touch && In.lastDevice === 'kbm' && !In.locked) hint = (In.noLock ? '<div class="hb small" style="margin-bottom:6px;max-width:min(560px,90vw);white-space:normal">This window will not lock the mouse. Move the mouse to aim and rest it at a screen edge to keep turning — the arrow keys turn too. A normal browser tab gives full mouse aim.</div>' : '<div class="hb y small" style="margin-bottom:6px">Click once to lock the mouse for aiming</div>') + hint;
      Hud.set('bot', hint);
      Hud.set('bl', me.alive ? `<div class="hb"><span class="hbig ${hp < 35 ? 'rd' : ''}">✚ ${hp}</span></div>` : '');
      Hud.set('br', me.alive ? `<div class="hb"><div class="hbig">${me.rel > 0 ? 'RELOADING' : me.ammo[me.wi] + ' <span class="small">/ ' + w.mag + '</span>'}</div><div class="small">${w.n} · ${me.nade ? NN[NADE[me.lo[2]]] + ' ×1' : 'no throwable'}</div></div>` : '');
      if (this.ph === 'buy') { const s = Math.ceil(this.pt); if (s !== this.bs) { this.bs = s; this.drawBuy(); } }
    }
  }
  pop(n) {
    const d2c = Math.hypot(n.x - this.camera.position.x, n.z - this.camera.position.z);
    if (n.k === 'frag') { this.parts.emit(70, n.x, n.y + 0.3, n.z, { col: 0xff8a2a, speed: 11, life: 0.6, size: 0.8, hdr: 2.5 }); this.parts.emit(30, n.x, n.y + 0.3, n.z, { col: 0xffffff, speed: 6, life: 0.3, size: 0.6 }); if (d2c < 60) { sfx('boom', clamp(1.2 - d2c / 50, 0.2, 1)); E.shake = Math.max(E.shake, clamp(0.8 - d2c / 25, 0, 0.8)); } for (const p of this.locals) { if (!p.alive || this.ph !== 'live') continue; const d = Math.hypot(p.b.x - n.x, p.b.y + 0.9 - n.y, p.b.z - n.z); if (d < 6.5 && this.los(n.x, n.y + 0.3, n.z, p.b.x, p.b.y + 1, p.b.z, false)) this.emit('ndmg', { d: Math.round(140 * (1 - d / 6.5)), by: n.by }, p.id); } }
    else if (n.k === 'flash') { this.parts.emit(30, n.x, n.y, n.z, { col: 0xffffff, speed: 8, life: 0.25, size: 1.2, hdr: 4 }); if (d2c < 60) sfx('zap', 0.7); for (const p of this.locals) { if (!p.alive) continue; const dx = n.x - p.b.x, dy = n.y - this.eye(p), dz = n.z - p.b.z, d = Math.hypot(dx, dy, dz); if (d < 24 && this.los(p.b.x, this.eye(p), p.b.z, n.x, n.y, n.z, false)) { const facing = (Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / (d || 1); if (facing > -0.2) p.blind = Math.max(p.blind, 2.8 * (1 - d / 26) * (facing > 0.3 ? 1 : 0.5)); } } }
    else { this.smokes.push({ x: n.x, y: n.y, z: n.z, t: 13 }); if (d2c < 50) sfx('whoosh', 0.6); }
  }
  say(html) { this.feed.push(html); if (this.feed.length > 8) this.feed.shift(); }
  onEvent(n, d, from) {
    const p = this.P[from], nm = q => q ? `<span style="color:${q.tagCol}">${esc(q.name)}</span>` : '?';
    if (n === 'round') { this.rn = d.n; this.atk = d.atk; this.sc = d.sc; this.ph = 'buy'; this.pt = BUY; this.bomb = { st: 'carried', by: d.car }; this.smokes = []; for (const id in this.nades) { this.scene.remove(this.nades[id].m); } this.nades = {}; for (const q of this.players) { this.hp[q.id] = 100; q.deadT = 0; q.ch.g.rotation.x = 0; if (q.local) this.spawn(q); else { q.alive = !q.gone; } } const me = this.mine; this.lay(); if (document.pointerLockElement) document.exitPointerLock(); this.drawBuy(); Hud.big('ROUND ' + (d.n + 1), 1500, me ? (me.team === d.atk ? 'You are attacking' : 'You are defending') : ''); if (d.n === 3) this.say('<b class="y">Sides swapped</b>'); sfx('pick'); }
    else if (n === 'live') { this.ph = 'live'; this.pt = LIVE; this.liveT = this.t; this.drawBuy(); this.lay(); const me = this.mine; if (me) me.ammo = [W[PRIM[me.lo[0]]].mag, W[SIDE[me.lo[1]]].mag]; this.vk = null; Hud.big('GO!', 700); sfx('go'); }
    else if (n === 'lo') { if (p && Array.isArray(d.lo)) { if (!p.local) p.lo = [clamp(d.lo[0] | 0, 0, 2), clamp(d.lo[1] | 0, 0, 2), clamp(d.lo[2] | 0, 0, 2)]; } }
    else if (n === 'hp') { const q = this.P[d.id]; if (!q) return; this.hp[d.id] = d.hp; if (d.id === this.me) { this.dmv = Math.min(1, this.dmv + 0.5); sfx('hit', 0.6); if (d.by !== d.id && this.P[d.by]) { this.ddBy = this.P[d.by]; this.ddT = 1.2; } } if (d.by === this.me && d.id !== this.me) { this.hm = d.hp <= 0 ? 0.32 : 0.2; this.hmE.classList.toggle('hs', !!d.hs || d.hp <= 0); sfx(d.hs ? 'pin' : 'tick', 0.7); } if (d.hp <= 0) { q.alive = false; q.deadT = 1; const k = this.P[d.by]; if (k && k !== q) this.kills[k.id] = d.kn; this.say(`${nm(k)} ${d.hs ? '🎯' : '▸'} ${nm(q)}`); if (d.id === this.me) { Hud.big('ELIMINATED', 1300); sfx('lose', 0.6); } else if (d.by === this.me) Hud.big(d.hs ? 'HEADSHOT!' : 'ENEMY DOWN', 800); this.parts.emit(18, q.b.x, q.b.y + 1.1, q.b.z, { col: 0xff3030, speed: 3, life: 0.5, size: 0.25, grav: 6 }); } }
    else if (n === 'bomb') { this.bomb = d; if (d.st === 'planted') { this.pt = FUSE; this.say(`💣 <b class="rd">Bomb planted at ${esc(d.s || '')}</b>`); Hud.big('BOMB PLANTED', 1400); sfx('plant'); sfx('horn', 0.4); } else if (d.st === 'carried' && d.pk) this.say(`${nm(this.P[d.by])} picked up the bomb`); else if (d.st === 'dropped') this.say('The bomb was dropped'); }
    else if (n === 'nade') { const c = { frag: 0x3a5a3a, flash: 0xd8dde8, smoke: 0x6a7080 }[d.k]; if (c == null) return; const m = sph(0.11, mat(c, { r: 0.5 }), d.x, d.y, d.z, 8); this.scene.add(m); this.nades[d.id] = { k: d.k, x: d.x, y: d.y, z: d.z, vx: d.vx, vy: d.vy, vz: d.vz, t: 0, fuse: d.k === 'frag' ? 2.3 : 1.5, m, by: from }; }
    else if (n === 'rend') { (SD.log = this.rn === 0 ? [] : SD.log || []).push([this.rn + 1, d.why, d.win === this.atk ? 'atk' : 'def', Math.round(this.t - (this.liveT || 0))]); this.ph = 'end'; this.sc = d.sc; this.pt = 0; const me = this.mine, won = me && me.team === d.win; if (d.why === 'boom') { this.parts.emit(140, this.bomb.x, 1, this.bomb.z, { col: 0xff8a2a, speed: 22, life: 1.2, size: 1.6, hdr: 3 }); sfx('boom'); E.shake = 1; } Hud.big(me ? (won ? 'ROUND WON' : 'ROUND LOST') : (d.win ? 'DEFENCE' : 'ATTACK') + ' WINS', 2600, { elim: 'Team eliminated', boom: 'The bomb went off', defuse: 'Bomb defused', time: 'Time ran out' }[d.why] || ''); sfx(won ? 'win' : 'lose', 0.7); }
  }
  // ---------------- host ----------------
  posOf(p) { return [p.b.x, p.b.z]; }
  hostEvent(from, n, d) {
    const p = this.P[from]; if (!p || !d || typeof d !== 'object') return false;
    if (n === 'lo') return this.hph === 'buy' || p.bot ? { lo: d.lo } : false;
    if (n === 'hit' || n === 'ndmg') { if (this.hph !== 'live') return false; const tg = n === 'hit' ? this.P[d.to] : p, by = n === 'hit' ? p : this.P[d.by]; if (!tg || !by || !(this.hp[tg.id] > 0) || !tg.alive && false) return false; if (n === 'hit' && (by.team === tg.team || !(this.hp[by.id] > 0))) return false; if (n === 'ndmg' && by.team === tg.team && by !== tg) return false; this.damage(tg, by, clamp(d.d | 0, 1, 400), !!d.hs); return false; }
    if (n === 'nade') { if (this.hph !== 'live' || !(this.hp[from] > 0) || !NADE.includes(d.k)) return false; const f = v => clamp(+v || 0, -40, 40); return { id: 'n' + this.nid++, k: d.k, x: f(d.x), y: clamp(+d.y || 1, 0.1, 12), z: f(d.z), vx: f(d.vx), vy: f(d.vy), vz: f(d.vz) }; }
    if (n === 'pick') { if (this.hph === 'live' && this.bomb.st === 'dropped' && p.team === this.atk && this.hp[from] > 0) { this.bomb = { st: 'carried', by: from, pk: 1 }; this.ctx.cast('bomb', this.bomb); } return false; }
    if (n === 'plant') { if (this.hph === 'live' && this.bomb.st === 'carried' && this.bomb.by === from && this.hp[from] > 0) { this.bomb = { st: 'planted', x: clamp(+d.x || 0, -27, 27), z: clamp(+d.z || 0, -27, 27), s: d.s === 'B' ? 'B' : 'A' }; this.ht = FUSE; this.ctx.cast('bomb', this.bomb); } return false; }
    if (n === 'defuse') { if (this.hph === 'live' && this.bomb.st === 'planted' && p.team !== this.atk && this.hp[from] > 0) this.endRound(1 - this.atk, 'defuse'); return false; }
    return false;
  }
  damage(tg, by, dmg, hs) { const hp = Math.max(0, this.hp[tg.id] - dmg); this.hp[tg.id] = hp; if (hp <= 0) { tg.alive = false; if (by !== tg) this.kills[by.id] = (this.kills[by.id] || 0) + 1; if (this.bomb.st === 'carried' && this.bomb.by === tg.id) { const [x, z] = this.posOf(tg); this.bomb = { st: 'dropped', x, z }; this.ctx.cast('bomb', this.bomb); } } this.ctx.cast('hp', { id: tg.id, hp, by: by.id, hs: hs ? 1 : 0, kn: this.kills[by.id] || 0 }); }
  endRound(win, why) { if (this.hph !== 'live') return; this.sc[win]++; this.hph = 'end'; this.ht = 4.2; this.ctx.cast('rend', { win, why, sc: this.sc.slice() }); }
  onLeave(p) { p.alive = false; this.hp[p.id] = 0; if (this.isHost && this.bomb.st === 'carried' && this.bomb.by === p.id) { this.bomb = { st: 'dropped', x: p.b.x, z: p.b.z }; this.ctx.cast('bomb', this.bomb); } }
  hostUpdate(dt) {
    this.ht -= dt; const live = t => this.players.filter(p => p.team === t && !p.gone && this.hp[p.id] > 0).length, size = t => this.players.filter(p => p.team === t && !p.gone).length;
    if (this.hph === 'live') { const a = live(this.atk), dfn = live(1 - this.atk), planted = this.bomb.st === 'planted'; if (!size(0) || !size(1)) { this.sc[size(0) ? 0 : 1] = WIN; this.hph = 'end'; this.ht = 0.5; return; } if (!dfn) this.endRound(this.atk, 'elim'); else if (!a && !planted) this.endRound(1 - this.atk, 'elim'); else if (this.ht <= 0) this.endRound(planted ? this.atk : 1 - this.atk, planted ? 'boom' : 'time'); return; }
    if (this.ht > 0) return;
    if (this.hph === 'wait' || this.hph === 'end') {
      if (this.sc[0] >= WIN || this.sc[1] >= WIN || this.rn >= 2 * WIN - 2) { const win = this.sc[0] > this.sc[1] ? 0 : 1, act = this.players.filter(p => !p.gone); this.hph = 'done'; this.end(act.map(p => ({ id: p.id, rank: p.team === win ? 1 : Math.floor(act.length / 2) + 1, label: `${p.team === win ? 'Won' : 'Lost'} ${this.sc[p.team]}–${this.sc[1 - p.team]} · ${this.kills[p.id] || 0} kills`, bonus: Math.min(5, Math.floor((this.kills[p.id] || 0) / 2)) }))); return; }
      this.rn++; this.atk = this.rn < 3 ? 0 : 1; for (const p of this.players) this.hp[p.id] = p.gone ? 0 : 100; const at = this.players.filter(p => p.team === this.atk && !p.gone), car = at[Math.floor(Math.random() * at.length)]; this.bomb = { st: 'carried', by: car ? car.id : null }; this.hph = 'buy'; this.ht = BUY; this.ctx.cast('round', { n: this.rn, atk: this.atk, car: this.bomb.by, sc: this.sc.slice() });
    } else if (this.hph === 'buy') { this.hph = 'live'; this.ht = LIVE; this.ctx.cast('live', {}); }
  }
  getState(p) { if (!p.alive) return null; const b = p.b; return [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), +p.yaw.toFixed(3), +p.pitch.toFixed(2), 1 | (p.crouch ? 2 : 0) | (p.firing ? 4 : 0) | (p.ads > 0.5 ? 8 : 0), WID.indexOf(this.wk(p)), +Math.hypot(b.vx, b.vz).toFixed(1)]; }
  dispose() { for (const k of ['xh', 'sc', 'fl', 'dm', 'buy', 'hm', 'dd', 'edl', 'edr']) Hud.drop(k); super.dispose(); }
}
