// Turbo Karts — five-lap kart racing with drifting, boost pads, item boxes, rockets, oil slicks, shields and zaps.
import { GameBase, THREE, E, clamp, lerp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, sph, group, ctex, noiseTex, checkerTex, rng, Particles, damp, lerpAng, angDiff, instBoxes, TAU } from '../engine.js';
import { makeKart, trailColors } from '../char.js';
import { setLayout, emptyCtrl } from '../input.js';
import { engine as engineSfx } from '../audio.js';
import { P as Profile } from '../profile.js';
import { esc } from '../hud.js';

const HW = 7.6, LAPS = 5, VMAX = 27, GPP = [15, 12, 10, 8, 7, 6, 5, 4, 3, 2];
// control points [x, z, y]; pads/boxes/ice are positions along the lap as fractions 0..1
export const KTRACKS = [
  { n: 'Sunset Speedway', sky: 'sunset', gnd: ['#d9b577', '#cfa663'], prop: 'palm', pts: [[0, 0, 0], [0, -50, 0], [20, -95, 2], [70, -110, 4], [115, -85, 4], [125, -35, 2], [100, 5, 0], [110, 50, 0], [85, 90, 2], [35, 95, 3], [5, 65, 1], [-25, 40, 0], [-20, 10, 0]], pads: [0.1, 0.42, 0.74], boxes: [0.2, 0.55, 0.86], ice: [] },
  { n: 'Neon Canyon', sky: 'night', gnd: ['#151a3a', '#1b2150'], prop: 'tower', pts: [[0, 0, 0], [35, -30, 0], [75, -35, 1], [100, -5, 2], [80, 30, 4], [40, 30, 7], [0, 0, 9.5], [-40, -30, 7], [-80, -35, 4], [-100, -5, 2], [-80, 30, 1], [-40, 30, 0]], pads: [0.06, 0.36, 0.56, 0.86], boxes: [0.16, 0.44, 0.7, 0.94], ice: [] },
  { n: 'Frostbite Pass', sky: 'snow', gnd: ['#eef4fb', '#dfe9f5'], prop: 'pine', pts: [[0, 0, 0], [0, -40, 2], [25, -72, 6], [62, -72, 10], [74, -40, 12], [46, -18, 13], [56, 14, 10], [92, 22, 7], [102, 62, 4], [62, 84, 2], [20, 72, 0], [-12, 40, 0]], pads: [0.08, 0.5, 0.8], boxes: [0.18, 0.4, 0.64, 0.9], ice: [[0.27, 0.34], [0.58, 0.66]] },
];
function buildTrack(def) {
  const P = def.pts, n = P.length, pts = []; const cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n], seg = Math.max(6, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 2.2)); for (let k = 0; k < seg; k++) { const t = k / seg; pts.push({ x: cr(a[0], b[0], c[0], d[0], t), z: cr(a[1], b[1], c[1], d[1], t), y: cr(a[2], b[2], c[2], d[2], t) }); } }
  const N = pts.length; let s = 0; for (let i = 0; i < N; i++) { const a = pts[i], b = pts[(i + 1) % N], c = pts[(i + N - 1) % N], dx = b.x - c.x, dz = b.z - c.z, l = Math.hypot(dx, dz) || 1; a.tx = dx / l; a.tz = dz / l; a.rx = -a.tz; a.rz = a.tx; a.s = s; a.h = Math.atan2(a.tx, -a.tz); a.ds = Math.hypot(b.x - a.x, b.z - a.z); s += a.ds; }
  for (let i = 0; i < N; i++) pts[i].curv = Math.abs(angDiff(pts[i].h, pts[(i + 9) % N].h));
  const at = f => Math.round(f * N) % N; const ice = pts.map((_, i) => def.ice.some(([a, b]) => i >= at(a) && i <= at(b)));
  return { pts, N, len: s, pads: def.pads.map(f => ({ i: at(f), d: (f * 37 % 1 - 0.5) * 6 })), boxes: def.boxes.flatMap(f => [-4.5, -1.5, 1.5, 4.5].map(d => ({ i: at(f), d, on: 0 }))), ice };
}
const ITEM_N = { boost: '🚀 Boost', rocket: '🎯 Rocket', oil: '🛢️ Oil slick', shield: '🛡️ Shield', zap: '⚡ Zap' };
export class Kart extends GameBase {
  static meta = { id: 'kart', name: 'Turbo Karts', icon: '🏎️', tag: 'kart racing', min: 1, best: 'lo', fmt: v => v.toFixed(2) + 's',
    blurb: `${LAPS} laps of item-flinging kart racing. Hit the item boxes, hold a drift for a boost, and don’t trust anyone behind you.`,
    how: ['Hold drift through a corner — sparks turn blue, then orange. Let go for a boost.', 'Yellow arrows are boost pads. Glowing cubes are item boxes.', 'Rocket chases the kart ahead · Oil slick drops behind you · Shield blocks one hit · Zap slows everyone in front · Boost is boost.', 'Further back you get stronger items, so it’s never over.'],
    single: 'Single game: one random track, or switch on Grand Prix to race all three with points after each.',
    controls: { kbm: '<kbd>A</kbd>/<kbd>D</kbd> steer · <kbd>W</kbd> gas (auto by default) · <kbd>S</kbd> brake · <kbd>Space</kbd> drift · <kbd>E</kbd>/click use item', pad: 'Stick steer · <kbd>RT</kbd> gas · <kbd>B</kbd> brake · <kbd>A</kbd> drift · <kbd>X</kbd> use item', touch: 'Stick steer (gas is automatic) · DRIFT · ITEM · BRAKE' } };
  static config({ party, opt, fresh, R }) { const all = KTRACKS.map((_, i) => i); return { tracks: !party && opt.gp ? R.shuffle(all) : [KTRACKS[opt.pick] ? +opt.pick : fresh('track', all, 1)[0]], seed: R.int(1e9) }; }
  setup(cfg) {
    this.cfg = cfg; this.race = 0; this.gp = {}; this.fin = {}; this.oils = {}; this.rk = {}; this.nid = 0; this.t0 = 0; this.tg = null; this.autoGas = Profile().settings.autoGas !== false;
    for (const p of this.players) { const k = p.kart = makeKart(p.look); this.scene.add(k.g); p.tagPos = k.g.position; p.skill = 0.55 + Math.random() * 0.4; this.gp[p.id] = 0; p.tr = trailColors(p.look); }
    this.parts = new Particles(this.scene, 1400, true); this.camera.fov = 62; this.cpos = new THREE.Vector3(); this.ch = 0; this.angleIdx = [2]; this.discIdx = [4, 5, 6];
    setLayout({ stick: true, buttons: [{ b: 'jump', t: 'DRIFT' }, { b: 'act', t: 'ITEM' }, { b: 'brake', t: 'BRAKE' }] });
    this.build(0);
  }
  build(k) {
    const s = this.scene, def = this.def = KTRACKS[this.cfg.tracks[k]] || KTRACKS[0], T = this.T = buildTrack(def), R = rng(this.cfg.seed + k); if (this.tg) { s.remove(this.tg); this.tg.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } const g = this.tg = group(s);
    if (s.userData.env) { for (const o of [s.userData.env.sky, s.userData.env.sun, s.userData.env.hemi, s.userData.env.sun.target]) s.remove(o); }
    this.env = makeEnv(s, def.sky, { shadow: 42, fogNear: 90, fogFar: 430, amb: def.sky === 'night' ? 1.7 : 1 }); s.userData.bloom = def.sky === 'night' ? 0.6 : 0.3; E.rp && (E.bloom.strength = s.userData.bloom);
    const N = T.N, pos = [], uv = [], idx = [], wp = [], wuv = [], wi = [];
    for (let i = 0; i <= N; i++) { const p = T.pts[i % N], v = (i === N ? T.len : p.s) / 9; pos.push(p.x - p.rx * HW, p.y, p.z - p.rz * HW, p.x + p.rx * HW, p.y, p.z + p.rz * HW); uv.push(0, v, 1, v); for (const sd of [-1, 1]) { wp.push(p.x + p.rx * HW * sd, p.y - 0.4, p.z + p.rz * HW * sd, p.x + p.rx * HW * sd, p.y + 1.15, p.z + p.rz * HW * sd); wuv.push(v * 3, 0, v * 3, 1); } if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); const b = i * 4; wi.push(b, b + 4, b + 1, b + 1, b + 4, b + 5, b + 2, b + 3, b + 6, b + 3, b + 7, b + 6); } }
    const geo = (p, u, ix) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); q.setIndex(ix); q.computeVertexNormals(); return q; };
    const night = def.sky === 'night', road = ctex(256, 256, (c, w, h) => { c.fillStyle = night ? '#23263f' : def.sky === 'snow' ? '#5b6470' : '#4a4d57'; c.fillRect(0, 0, w, h); const Rr = rng(4); for (let i = 0; i < 1600; i++) { c.fillStyle = `rgba(${Rr() < 0.5 ? 255 : 0},${Rr() < 0.5 ? 255 : 0},${Rr() < 0.5 ? 255 : 0},.05)`; c.fillRect(Rr() * w, Rr() * h, 2, 2); } c.fillStyle = night ? '#35e0ff' : '#ffffff'; c.fillRect(8, 0, 7, h); c.fillRect(w - 15, 0, 7, h); c.fillStyle = night ? '#ff4d8d' : '#ffd23f'; c.fillRect(w / 2 - 3, 0, 6, h * 0.5); });
    const rm = mesh(geo(pos, uv, idx), mat(0xffffff, { map: road, r: 0.7, e: night ? 0xffffff : 0, ei: night ? 0.22 : 0 }), 0, 0, 0, 2); if (night) rm.material.emissiveMap = road; g.add(rm);
    const wtex = ctex(64, 64, (c, w, h) => { c.fillStyle = night ? '#141838' : '#f2f2f2'; c.fillRect(0, 0, w, h); c.fillStyle = night ? '#35e0ff' : '#e8413c'; c.fillRect(0, 0, w / 2, h); if (night) { c.fillStyle = '#ff4d8d'; c.fillRect(0, h * 0.8, w, h * 0.2); } }); const wm = mat(0xffffff, { map: wtex, r: 0.5, side: THREE.DoubleSide, e: night ? 0xffffff : 0, ei: night ? 0.5 : 0 }); if (night) wm.emissiveMap = wtex; g.add(mesh(geo(wp, wuv, wi), wm, 0, 0, 0, 3));
    const gm = mesh(new THREE.PlaneGeometry(900, 900), mat(0xffffff, { map: noiseTex(def.gnd[0], def.gnd[1], 1500, 256, { rep: [50, 50] }), r: 0.95 }), 40, -0.6, 0, 2); gm.rotation.x = -Math.PI / 2; g.add(gm);
    // supports under raised road, props beside the track
    const sup = [], props = []; for (let i = 0; i < N; i += 6) { const p = T.pts[i]; if (p.y > 2.2) for (const sd of [-1, 1]) sup.push([p.x + p.rx * HW * 0.8 * sd, p.y / 2 - 0.55, p.z + p.rz * HW * 0.8 * sd, 0.9, p.y - 0.5, 0.9]); }
    if (sup.length) g.add(instBoxes(sup, mat(0x5a607a, { r: 0.6, m: 0.3 })));
    const far = (x, z, m) => { for (let i = 0; i < N; i += 3) { const p = T.pts[i]; if ((p.x - x) ** 2 + (p.z - z) ** 2 < m * m) return false; } return true; };
    for (let i = 0; i < 260; i++) { const p = T.pts[R.int(N)], d = (HW + 5 + R() * 34) * (R() < 0.5 ? -1 : 1), x = p.x + p.rx * d, z = p.z + p.rz * d; if (far(x, z, HW + 4)) props.push([x, z, 0.7 + R() * 0.8, R()]); }
    if (def.prop === 'palm') { const tr = [], lf = []; for (const [x, z, sc] of props) { tr.push([x, 2.4 * sc - 0.6, z, 0.45, 4.8 * sc, 0.45]); for (let k = 0; k < 5; k++) lf.push([x + Math.cos(k * 1.26) * 1.5, 4.9 * sc - 0.6, z + Math.sin(k * 1.26) * 1.5, 3.2, 0.14, 0.9, 0.35 * Math.sin(k * 1.26), -k * 1.26, 0.35 * Math.cos(k * 1.26) * -1]); } g.add(instBoxes(tr, mat(0x8a5a3a, { r: 0.9 }))); g.add(instBoxes(lf, mat(0x2fa04a, { r: 0.8 }))); const sea = mesh(new THREE.PlaneGeometry(3000, 3000), mat(0x2a7fd0, { r: 0.1, m: 0.3 }), 0, -0.9, 0, 0); sea.rotation.x = -Math.PI / 2; g.add(sea); }
    else if (def.prop === 'tower') { const tw = [], win = []; const nc = [0x35e0ff, 0xff4d8d, 0xffd23f, 0x7c5cff]; for (const [x, z, sc, r] of props) { const h = 8 + r * 44, w = 4 + sc * 3; tw.push([x, h / 2 - 0.6, z, w, h, w]); win.push([x, h * 0.5, z, w + 0.1, h * 0.86, 0.5], [x, h * 0.5, z, 0.5, h * 0.86, w + 0.1]); } g.add(instBoxes(tw, mat(0x0e1230, { r: 0.5, m: 0.4 }), 0)); const wim = instBoxes(win, glowMat(0xffffff, 1.5), 0); const c = new THREE.Color(); win.forEach((_, i) => { c.set(nc[(i >> 1) % 4]).multiplyScalar(1.4); wim.setColorAt(i, c); }); g.add(wim); }
    else { const tr = [], lf = []; const cg = new THREE.ConeGeometry(1, 1, 7), im = new THREE.InstancedMesh(cg, mat(0x2a6a4a, { r: 0.9 }), props.length * 2), M = new THREE.Matrix4(); props.forEach(([x, z, sc], i) => { tr.push([x, 0.2, z, 0.4, 1.6, 0.4]); M.makeScale(1.7 * sc, 3.4 * sc, 1.7 * sc); M.setPosition(x, 2.3 * sc, z); im.setMatrixAt(i * 2, M); M.makeScale(1.2 * sc, 2.6 * sc, 1.2 * sc); M.setPosition(x, 3.9 * sc, z); im.setMatrixAt(i * 2 + 1, M); }); im.castShadow = true; g.add(im); g.add(instBoxes(tr, mat(0x6a4a2a, { r: 0.9 }))); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; const m = mesh(new THREE.ConeGeometry(70 + R() * 50, 90 + R() * 70, 6), mat(0xdfe8f5, { r: 0.9, flat: true }), 45 + Math.cos(a) * 330, 30, Math.sin(a) * 330, 0); g.add(m); } }
    T.pads.forEach(pd => { const p = T.pts[pd.i]; const m = mesh(new THREE.PlaneGeometry(4.6, 6), glowMat(0xffd23f, 1.8, { o: 0.9, side: THREE.DoubleSide }), p.x + p.rx * pd.d, p.y + 0.06, p.z + p.rz * pd.d, 0); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, -p.h, 0); g.add(m); for (let k = 0; k < 3; k++) { const a = mesh(new THREE.ConeGeometry(1, 1.4, 3), mat(0xff7a00, { r: 0.4, e: 0xff5a00, ei: 1 }), p.x + p.rx * pd.d + p.tx * (k - 1) * 1.9, p.y + 0.1, p.z + p.rz * pd.d + p.tz * (k - 1) * 1.9, 0); a.rotation.order = 'YXZ'; a.rotation.set(-Math.PI / 2, -p.h, 0); a.scale.y = 1; a.scale.z = 0.08; g.add(a); } });
    T.boxes.forEach(b => { const p = T.pts[b.i]; b.x = p.x + p.rx * b.d; b.z = p.z + p.rz * b.d; b.y = p.y + 1.3; b.m = rbox(1.5, 1.5, 1.5, mat(0xffd23f, { r: 0.1, e: 0xff9a00, ei: 0.9, o: 0.8 }), b.x, b.y, b.z, 0.2, 0); g.add(b.m); });
    T.ice.forEach((ic, i) => { if (ic && i % 2 === 0) { const p = T.pts[i]; const m = mesh(new THREE.PlaneGeometry(HW * 1.9, 5), mat(0xbfefff, { r: 0.03, m: 0.2, o: 0.75 }), p.x, p.y + 0.04, p.z, 2); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, -p.h, 0); g.add(m); } });
    const st = T.pts[0], ar = group(g, st.x, st.y, st.z); ar.rotation.y = -st.h; for (const x of [-HW, HW]) ar.add(cyl(0.3, 0.3, 7, mat(0xdde2ee, { r: 0.4, m: 0.5 }), x, 3.5, 0, 10)); ar.add(box(HW * 2, 1.6, 0.4, mat(0xffffff, { map: checkerTex('#ffffff', '#111111', 8, 64, { rep: [6, 0.6] }), r: 0.5 }), 0, 6.6, 0)); const ln = mesh(new THREE.PlaneGeometry(HW * 2, 2), mat(0xffffff, { map: checkerTex('#ffffff', '#111111', 8, 64, { rep: [8, 1] }), r: 0.6 }), 0, 0.05, 0, 2); ln.rotation.x = -Math.PI / 2; ar.add(ln);
    for (const id in this.oils) this.scene.remove(this.oils[id].m); this.oils = {}; for (const id in this.rk) this.scene.remove(this.rk[id].m); this.rk = {}; this.fin = {}; this.firstT = 0;
    const ord = this.players.slice().sort((a, b) => this.gp[a.id] - this.gp[b.id] || a.id.localeCompare(b.id));
    ord.forEach((p, j) => { const i = (T.N - 3 - Math.floor(j / 2) * 3 + T.N) % T.N, q = T.pts[i], d = (j % 2 ? 2.6 : -2.6); p.x = q.x + q.rx * d; p.z = q.z + q.rz * d; p.y = q.y; p.h = q.h; p.v = 0; p.i = i; p.tot = i - T.N; p.d = d; p.item = null; p.boost = 0; p.spin = 0; p.shield = 0; p.zap = 0; p.drift = 0; p.dt = 0; p.done = false; p.time = 0; p.itemT = 0; p.lane = d; p.laneT = 0; p.hop = 0; p.kart.g.position.set(p.x, p.y, p.z); p.kart.g.rotation.y = -p.h; });
    const me = this.mine || this.players[0]; this.ch = me.h; this.cpos.set(me.x - Math.sin(me.h) * 8, me.y + 4, me.z + Math.cos(me.h) * 8);
  }
  raceT() { return this.t - this.t0; }
  locate(p) { const T = this.T, N = T.N; let bi = p.i, bd = 1e18; for (let k = -5; k <= 9; k++) { const i = ((p.i + k) % N + N) % N, s = T.pts[i], d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } } let di = bi - p.i; if (di > N / 2) di -= N; if (di < -N / 2) di += N; p.tot += di; p.i = bi; const s = T.pts[bi]; p.d = (p.x - s.x) * s.rx + (p.z - s.z) * s.rz; return s; }
  rankOf(p) { let r = 1; for (const q of this.players) if (q !== p && !q.gone && (q.done ? 1e9 - q.time : q.tot) > (p.done ? 1e9 - p.time : p.tot)) r++; return r; }
  ai(p, dt) {
    const T = this.T, c = emptyCtrl(), la = T.pts[(p.i + 7) % T.N]; p.laneT -= dt; if (p.laneT <= 0) { p.laneT = 2 + Math.random() * 4; p.lane = (Math.random() - 0.5) * (HW * 1.3); }
    for (const id in this.oils) { const o = this.oils[id]; const di = ((o.i - p.i) % T.N + T.N) % T.N; if (di < 14 && Math.abs(o.d - p.lane) < 2.4) p.lane = o.d > 0 ? o.d - 3.4 : o.d + 3.4; }
    const tx = la.x + la.rx * p.lane, tz = la.z + la.rz * p.lane, want = Math.atan2(tx - p.x, -(tz - p.z)), da = angDiff(p.h, want); c.ax = clamp(da * 2.6, -1, 1); const curv = T.pts[(p.i + 4) % T.N].curv, lim = VMAX * (curv > 0.9 ? 0.62 : curv > 0.55 ? 0.8 : 1) * (0.84 + p.skill * 0.14);
    c.ay = p.v > lim ? (p.v > lim + 4 ? -1 : 0) : 1; if (curv > 0.75 && p.v > 15 && Math.abs(c.ax) > 0.5) c.d.jump = true;
    if (p.item) { p.itemT += dt; if (p.itemT > 1.2 + (1 - p.skill) * 3) c.p.act = true; } else p.itemT = 0;
    return c;
  }
  drive(p, c, dt) {
    const T = this.T, s = this.locate(p), ice = T.ice[p.i];
    p.boost -= dt; p.shield -= dt; p.zap -= dt; p.hop = Math.max(0, p.hop - dt * 3);
    if (p.spin > 0) { p.spin -= dt; p.v *= Math.max(0, 1 - 3.2 * dt); p.drift = 0; }
    else {
      const gas = p.ai ? c.ay > 0 : (this.autoGas ? c.ay > -0.3 && !c.d.brake : c.ay > 0.2 || c.d.fire), brk = c.ay < -0.3 || c.d.brake || c.d.sprint && !p.ai; let vmax = VMAX * (p.boost > 0 ? 1.36 : 1) * (p.zap > 0 ? 0.62 : 1);
      if (gas && !brk) p.v += (p.v < vmax ? (p.boost > 0 ? 40 : 15) : -10) * dt; else if (brk) p.v -= (p.v > 0 ? 34 : 9) * dt; else p.v -= Math.sign(p.v) * 7 * dt; p.v = clamp(p.v, -9, vmax + 2);
      const st = c.ax, dr = c.d.jump && Math.abs(p.v) > 11;
      if (dr && !p.drift && Math.abs(st) > 0.25) { p.drift = Math.sign(st); p.dt = 0; p.hop = 1; if (p.id === this.me) sfx('jump', 0.4); }
      if (p.drift && !dr) { if (p.dt > 0.75) { p.boost = p.dt > 1.7 ? 1.5 : 0.8; if (p.id === this.me) sfx('boost'); } p.drift = 0; }
      const grip = ice ? 0.45 : 1, sf = clamp(Math.abs(p.v) / 9, 0, 1) * Math.sign(p.v || 1);
      if (p.drift) { p.dt += dt; p.h += (p.drift * 1.25 + st * 0.85) * sf * dt * grip; const sl = p.drift * p.v * 0.22; p.x -= Math.cos(p.h) * sl * dt; p.z -= Math.sin(p.h) * sl * dt; } else p.h += st * 1.95 * sf * dt * grip;
      if (ice && Math.abs(st) > 0.3) { p.x += Math.cos(p.h) * -st * p.v * 0.1 * dt; p.z += Math.sin(p.h) * -st * p.v * 0.1 * dt; }
    }
    p.x += Math.sin(p.h) * p.v * dt; p.z -= Math.cos(p.h) * p.v * dt;
    // walls: clamp the lateral offset from the centre line so a kart can never leave the road
    const q = this.locate(p), lim = HW - 1.05; if (Math.abs(p.d) > lim) { const sgn = Math.sign(p.d), over = Math.abs(p.d) - lim; p.x -= q.rx * over * sgn; p.z -= q.rz * over * sgn; p.d = lim * sgn; const into = Math.sin(angDiff(q.h, p.h)) * sgn; if (into > 0.05) { p.h = lerpAng(p.h, q.h, Math.min(1, into * 6 * dt + 0.04)); p.v *= 1 - Math.min(0.5, into * 2.2 * dt * 8); if (into > 0.35 && Math.abs(p.v) > 9 && p.id === this.me) { sfx('wall', 0.6); E.shake = 0.12; } } }
    p.y = damp(p.y, q.y, 14, dt);
    // other karts
    for (const o of this.players) { if (o === p || o.gone || o.done) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < 2.3 && d > 0.01 && Math.abs(p.y - o.y) < 2) { const k = (2.3 - d) * 0.5; p.x += dx / d * k; p.z += dz / d * k; if (o.shield > 0 && p.shield <= 0 && p.spin <= 0) this.spinOut(p, 1.0); else p.v *= 1 - 0.6 * dt; } }
    // pads, boxes, oil
    for (const pd of T.pads) { const di = Math.abs(pd.i - p.i); if ((di < 3 || di > T.N - 3) && Math.abs(p.d - pd.d) < 2.9 && p.boost < 0.7) { p.boost = 1.25; if (p.id === this.me) sfx('boost'); } }
    T.boxes.forEach((b, i) => { if (b.on <= 0 && !p.item && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < 4.4) { const n = this.players.length, f = n > 1 ? (this.rankOf(p) - 1) / (n - 1) : 0.5, r = Math.random(); p.item = f < 0.2 ? (r < 0.45 ? 'oil' : r < 0.75 ? 'shield' : r < 0.9 ? 'boost' : 'rocket') : f < 0.6 ? (r < 0.3 ? 'rocket' : r < 0.55 ? 'boost' : r < 0.75 ? 'oil' : r < 0.9 ? 'shield' : 'zap') : (r < 0.35 ? 'rocket' : r < 0.7 ? 'boost' : r < 0.9 ? 'zap' : 'shield'); this.emit('box', { i }, p.id); if (p.id === this.me) sfx('pick'); } });
    for (const id in this.oils) { const o = this.oils[id]; if (o.t > 0.6 && (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 3.2 && p.spin <= 0) { if (p.shield > 0) p.shield = 0; else this.spinOut(p, 1.1); this.emit('oilx', { id }, p.id); } }
    if ((c.p.act || c.p.item || (this.autoGas && c.p.fire)) && p.item && p.spin <= 0) this.useItem(p);
    if (p.tot >= LAPS * T.N && !p.done) { p.done = true; this.emit('fin', { t: +this.raceT().toFixed(2) }, p.id); }
  }
  spinOut(p, t) { p.spin = t; p.boost = 0; if (p.id === this.me) { sfx('hit'); E.shake = 0.5; } }
  useItem(p) {
    const k = p.item; p.item = null;
    if (k === 'boost') { p.boost = 1.7; if (p.id === this.me) sfx('boost'); } else if (k === 'shield') { p.shield = 7; if (p.id === this.me) sfx('pick'); }
    else if (k === 'oil') this.emit('oil', { x: +(p.x - Math.sin(p.h) * 2.6).toFixed(1), z: +(p.z + Math.cos(p.h) * 2.6).toFixed(1), i: p.i }, p.id);
    else if (k === 'zap') this.emit('zap', { tot: p.tot }, p.id);
    else if (k === 'rocket') { let tg = null, bd = 1e9; for (const q of this.players) if (q !== p && !q.gone && !q.done && q.tot > p.tot && q.tot - p.tot < bd) { bd = q.tot - p.tot; tg = q; } this.emit('rocket', { to: tg ? tg.id : null, tot: p.tot, d: +p.d.toFixed(1) }, p.id); }
  }
  update(dt) {
    const T = this.T, run = this.started && !this.over && !this.wait;
    for (const p of this.players) {
      if (p.gone) continue; const k = p.kart;
      if (p.local) { if (run && !p.done) this.drive(p, this.ctrl(p, dt), dt); else if (p.done) { p.v = damp(p.v, 9, 2, dt); const la = T.pts[(p.i + 6) % T.N]; p.h = lerpAng(p.h, Math.atan2(la.x - p.x, -(la.z - p.z)), 0.08); p.x += Math.sin(p.h) * p.v * dt; p.z -= Math.cos(p.h) * p.v * dt; const q = this.locate(p); p.y = q.y; } }
      else { const s = this.interp(p.id); if (s) { p.x = s[0]; p.z = s[1]; p.h = s[2]; p.v = s[3]; p.tot = s[4]; const f = s[5]; p.boost = f & 1 ? 0.2 : 0; p.spin = f & 2 ? 0.2 : 0; p.shield = f & 4 ? 0.2 : 0; p.drift = f & 8 ? 1 : f & 16 ? -1 : 0; p.done = !!(f & 32); p.i = ((Math.round(p.tot) % T.N) + T.N) % T.N; p.y = damp(p.y, T.pts[p.i].y, 14, dt); p.d = s[6]; } }
      const vis = k.g; vis.position.set(p.x, p.y + p.hop * (1 - p.hop) * 1.6, p.z); const spin = p.spin > 0 ? this.rt * 14 : 0; vis.rotation.y = -p.h + Math.PI + spin + (p.drift ? -p.drift * 0.38 : 0); k.body.rotation.z = damp(k.body.rotation.z, p.drift * -0.1, 8, dt);
      k.steer(p.drift ? p.drift * -0.4 : 0); k.spin(p.v * dt / 0.33); for (const f of k.flames) { f.visible = p.boost > 0; f.scale.y = 0.7 + Math.random() * 0.6; } k.ch.anim(dt, { speed: 0, pose: p.done ? 'cheer' : 'sit' });
      if (!k.sh) { k.sh = sph(1.9, mat(0x35e0ff, { r: 0.05, o: 0.28, e: 0x35e0ff, ei: 0.6 }), 0, 0.8, 0, 16, 0); vis.add(k.sh); } k.sh.visible = p.shield > 0;
      if (p.drift && Math.abs(p.v) > 10) { const c = p.dt > 1.7 ? 0xff8a1f : p.dt > 0.75 ? 0x35b8ff : 0xffffff; if (Math.random() < dt * 70) this.parts.emit(1, p.x - Math.sin(p.h) * 1 + Math.cos(p.h) * p.drift * 0.8, p.y + 0.2, p.z + Math.cos(p.h) * 1 + Math.sin(p.h) * p.drift * 0.8, { col: c, speed: 2.5, life: 0.3, size: 0.25, vy: 2, hdr: 2.4 }); }
      if (p.boost > 0 && Math.random() < dt * 60) this.parts.emit(1, p.x - Math.sin(p.h) * 1.6, p.y + 0.4, p.z + Math.cos(p.h) * 1.6, { col: 0x35b8ff, speed: 1.5, life: 0.3, size: 0.4, hdr: 2.5 });
      else if (p.tr && Math.abs(p.v) > 14 && Math.random() < dt * 14) this.parts.emit(1, p.x - Math.sin(p.h) * 1.4, p.y + 0.3, p.z + Math.cos(p.h) * 1.4, { col: p.tr[Math.floor(Math.random() * p.tr.length)], speed: 0.8, life: 0.5, size: 0.22, hdr: 1.2 });
    }
    for (const b of T.boxes) { if (b.on > 0) { b.on -= dt; b.m.visible = b.on <= 0; } b.m.rotation.y += dt * 1.8; b.m.rotation.x += dt; }
    for (const id in this.oils) { const o = this.oils[id]; o.t += dt; if (o.t > 40) { this.scene.remove(o.m); delete this.oils[id]; } }
    for (const id in this.rk) { // rockets ride the racing line to their target
      const r = this.rk[id], tg = this.P[r.to]; r.life -= dt; r.tot += 60 * dt / (T.len / T.N); if (tg) r.d = damp(r.d, tg.d || 0, 3, dt); const i = ((Math.floor(r.tot) % T.N) + T.N) % T.N, s = T.pts[i]; r.m.position.set(s.x + s.rx * r.d, s.y + 1, s.z + s.rz * r.d); r.m.rotation.y = -s.h; if (Math.random() < dt * 80) this.parts.emit(1, r.m.position.x, r.m.position.y, r.m.position.z, { col: 0xff8a2a, speed: 1, life: 0.35, size: 0.45, hdr: 2 });
      if (tg && tg.local && !r.hit && r.tot >= tg.tot - 1.5) { r.hit = true; if (tg.shield > 0) tg.shield = 0; else this.spinOut(tg, 1.4); this.emit('rhit', { id }, tg.id); }
      if (r.life <= 0 || (!tg && r.life < 4.2) || (tg && r.tot > tg.tot + 14)) { this.boom(r.m.position); this.scene.remove(r.m); delete this.rk[id]; }
    }
    const me = this.mine, f = me && !me.gone ? me : this.players.find(p => !p.gone);
    if (f) { this.ch = lerpAng(this.ch, f.h, 1 - Math.exp(-5.5 * dt)); const sy = Math.sin(this.ch), cy = Math.cos(this.ch), bz = f.boost > 0 ? 1 : 0; this.cpos.set(damp(this.cpos.x, f.x - sy * 8.2, 12, dt), damp(this.cpos.y, f.y + 3.5, 8, dt), damp(this.cpos.z, f.z + cy * 8.2, 12, dt)); this.camera.position.copy(this.cpos); this.camera.lookAt(f.x + sy * 5, f.y + 1.3, f.z - cy * 5); const fov = 62 + clamp(f.v / VMAX, 0, 1.4) * 8 + bz * 7; if (Math.abs(this.camera.fov - fov) > 0.2) { this.camera.fov = damp(this.camera.fov, fov, 5, dt); this.camera.updateProjectionMatrix(); } this.env.focus(f.x, f.y, f.z); if (f === me) engineSfx(run && !me.done, clamp(Math.abs(me.v) / VMAX, 0, 1.3)); }
    this.parts.update(dt); this.tags(2.4, 70);
    if (me) {
      const ord = this.players.filter(p => !p.gone).slice().sort((a, b) => (b.done ? 1e9 - b.time : b.tot) - (a.done ? 1e9 - a.time : a.tot)), pos = ord.indexOf(me) + 1, lap = clamp(Math.floor(me.tot / T.N) + 1, 1, LAPS), sfxs = ['st', 'nd', 'rd'][pos - 1] || 'th';
      Hud.set('tl', `<div class="hb"><div class="hbig">${pos}<span style="font-size:.5em">${sfxs}</span> <span class="small">/ ${ord.length}</span></div><div class="small">Lap ${lap}/${LAPS} · ${this.fmtTime(me.done ? me.time : Math.max(0, this.raceT()))}</div><div class="small mut">${esc(this.def.n)}${this.cfg.tracks.length > 1 ? ` · race ${this.race + 1}/${this.cfg.tracks.length}` : ''}</div></div>`);
      Hud.set('bl', `<div class="hb" style="min-width:120px;font-size:18px">${me.item ? ITEM_N[me.item] : '<span class="mut">no item</span>'}</div>`);
      Hud.set('br', `<div class="hb"><span class="hbig">${Math.round(Math.abs(me.v) * 5.2)}</span> <span class="small">km/h</span></div>`);
      Hud.set('tr', ord.slice(0, 8).map((p, i) => `<div class="kf" style="border-left:4px solid ${p.col}">${i + 1}. ${esc(p.name)}${p.done ? ' 🏁' : ''}${this.cfg.tracks.length > 1 ? ' · ' + this.gp[p.id] : ''}</div>`).join('<br>'));
      const wrong = run && !me.done && me.v > 6 && Math.cos(angDiff(T.pts[me.i].h, me.h)) < -0.3; Hud.set('bot', wrong ? '<span class="hb rd" style="font-size:22px">WRONG WAY</span>' : me.done && !this.over ? '<span class="hb">Finished! Waiting for the others…</span>' : me.zap > 0 ? '<span class="hb y">ZAPPED!</span>' : '');
    }
  }
  boom(v) { this.parts.emit(40, v.x, v.y, v.z, { col: 0xff8a2a, speed: 9, life: 0.6, size: 0.7, hdr: 2 }); if (this.camera.position.distanceTo(v) < 60) sfx('boom', 0.5); }
  onEvent(n, d, from) {
    const p = this.P[from], T = this.T;
    if (n === 'box') { const b = T.boxes[d.i]; if (b) { b.on = 4; b.m.visible = false; this.parts.emit(14, b.x, b.y, b.z, { col: 0xffd23f, speed: 4, life: 0.4, size: 0.35, hdr: 2 }); } }
    else if (n === 'oil') { const m = mesh(new THREE.CircleGeometry(1.5, 14), mat(0x0a0a10, { r: 0.05, m: 0.6 }), d.x, T.pts[d.i].y + 0.07, d.z, 2); m.rotation.x = -Math.PI / 2; this.scene.add(m); this.oils[d.id] = { x: d.x, z: d.z, i: d.i, d: (d.x - T.pts[d.i].x) * T.pts[d.i].rx + (d.z - T.pts[d.i].z) * T.pts[d.i].rz, m, t: 0 }; }
    else if (n === 'oilx') { const o = this.oils[d.id]; if (o) { this.scene.remove(o.m); delete this.oils[d.id]; } }
    else if (n === 'rocket') { const m = group(this.scene); const b = cyl(0.25, 0.25, 1.6, mat(0xe8413c, { r: 0.3 }), 0, 0, 0, 10); b.rotation.x = Math.PI / 2; m.add(b); m.add(sph(0.3, glowMat(0xffa030, 3), 0, 0, 0.9, 8, 0)); this.rk[d.id] = { m, to: d.to, tot: d.tot + 2, d: d.d, life: 5 }; if (d.to === this.me) { sfx('tick'); Hud.big('ROCKET INCOMING!', 800); } if (from === this.me) sfx('shootBig', 0.6); }
    else if (n === 'rhit') { const r = this.rk[d.id]; if (r) { this.boom(r.m.position); this.scene.remove(r.m); delete this.rk[d.id]; } }
    else if (n === 'zap') { sfx('zap', 0.5); for (const q of this.locals) if (q.id !== from && q.tot > d.tot && !q.done) { if (q.shield > 0) q.shield = 0; else { q.zap = 3; q.boost = 0; if (q.id === this.me) E.shake = 0.3; } } }
    else if (n === 'fin') { if (!p) return; p.done = true; p.time = d.t; if (from === this.me) { sfx('win'); Hud.big(['1ST!', '2ND!', '3RD!'][d.pos - 1] || 'FINISH!', 1500); } }
    else if (n === 'race') { this.race = d.k; this.gp = d.gp; this.wait = false; this.build(d.k); this.t0 = this.t; this.started = false; this.begin(); }
    else if (n === 'rend') { this.wait = true; this.gp = d.gp; engineSfx(false); Hud.big('RACE OVER', 2500, 'Next track coming up…'); }
  }
  hostEvent(from, n, d) {
    if (!d || typeof d !== 'object') return false; const T = this.T;
    if (n === 'fin') { if (this.fin[from] != null || this.wait) return false; const t = clamp(+d.t || this.raceT(), 20, 900); this.fin[from] = t; if (!this.firstT) this.firstT = this.t; return { t, pos: Object.keys(this.fin).length }; }
    if (n === 'box') return T.boxes[d.i] ? { i: d.i | 0 } : false; if (n === 'oil') return T.pts[d.i] ? { id: 'o' + this.nid++, x: +d.x || 0, z: +d.z || 0, i: d.i | 0 } : false; if (n === 'oilx' || n === 'rhit') return { id: String(d.id) };
    if (n === 'rocket') return { id: 'r' + this.nid++, to: this.P[d.to] ? d.to : null, tot: +d.tot || 0, d: clamp(+d.d || 0, -HW, HW) }; if (n === 'zap') return { tot: +d.tot || 0 };
    return false;
  }
  onStart() { if (this.race === 0) this.t0 = this.t; }
  onLeave(p) { p.kart.g.visible = false; }
  hostUpdate() {
    if (this.wait) { if (this.t >= this.waitT) { this.wait = false; this.ctx.cast('race', { k: this.race + 1, gp: this.gp }); } return; }
    const act = this.players.filter(p => !p.gone);
    if (act.every(p => this.fin[p.id] != null) || this.raceT() > 330 || (this.firstT && this.t > this.firstT + 32)) {
      const res = this.rankBy(act.map(p => ({ id: p.id, v: this.fin[p.id] != null ? 1e9 - this.fin[p.id] : p.tot, label: this.fin[p.id] != null ? this.fmtTime(this.fin[p.id]) : 'DNF · lap ' + clamp(Math.floor(p.tot / this.T.N) + 1, 1, LAPS) })));
      if (this.cfg.tracks.length > 1) { for (const r of res) this.gp[r.id] = (this.gp[r.id] || 0) + (GPP[r.rank - 1] || 1); if (this.race + 1 < this.cfg.tracks.length) { this.wait = true; this.waitT = this.t + 5; this.ctx.cast('rend', { gp: this.gp }); return; } this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.gp[p.id], label: this.gp[p.id] + ' GP pts' })))); }
      else this.end(res.map(r => ({ ...r, v: this.fin[r.id] ?? null })));
    }
  }
  getState(p) { return [+p.x.toFixed(2), +p.z.toFixed(2), +p.h.toFixed(3), +p.v.toFixed(1), p.tot, (p.boost > 0 ? 1 : 0) | (p.spin > 0 ? 2 : 0) | (p.shield > 0 ? 4 : 0) | (p.drift > 0 ? 8 : 0) | (p.drift < 0 ? 16 : 0) | (p.done ? 32 : 0), +(p.d || 0).toFixed(1)]; }
  dispose() { engineSfx(false); super.dispose(); }
}
