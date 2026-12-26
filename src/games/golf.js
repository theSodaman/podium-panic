// Putt Party — mini golf. Everyone putts at once (other balls are ghosts). Fewest strokes wins.
import { GameBase, THREE, E, clamp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, sph, group, ctex, noiseTex, damp, rng, TAU } from '../engine.js';
import { makeBall } from '../char.js';
import { setLayout, emptyCtrl } from '../input.js';
import { esc } from '../hud.js';

const R = 0.22, CUP = 0.46, FR = 3.0, MAXS = 7, HT = 60, rect = (x0, x1, z0, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
// out = boundary polygon; walls = [x1,z1,x2,z2]; zones = [type,cx,cz,w,d,(dx,dz,f)]; spin = [x,z,halfLen,w]; slide = [z,halfLen,amp,w,ph]; path = bot waypoints
export const HOLES = [
  { n: 'Straight Shooter', par: 2, tee: [0, 10], cup: [0, -10], out: rect(-3, 3, -12, 12), walls: [[-1.3, 0, 0, -1.3], [0, -1.3, 1.3, 0], [1.3, 0, 0, 1.3], [0, 1.3, -1.3, 0]], path: [[2.2, 0], [0, -10]] },
  { n: 'Dogleg', par: 2, tee: [0, 10], cup: [9, -7], out: [[-3, 12], [3, 12], [3, -4], [11, -4], [11, -10], [-3, -10]], walls: [[-3, -6.5, 0.5, -10]], path: [[0.4, -6.6], [9, -7]] },
  { n: 'Windmill', par: 3, tee: [0, 11], cup: [0, -10], out: rect(-3, 3, -13, 13), walls: [[-3, 0, -1.0, 0], [1.0, 0, 3, 0]], spin: [[0, 0, 0.95, 1.7]], path: [[0, 2.2], [0, -10]] },
  { n: 'Pinball', par: 3, tee: [0, 11.5], cup: [0, -10.3], out: [[-2, 13], [2, 13], [2, 6], [7, 1], [7, -12], [-7, -12], [-7, 1], [-2, 6]], bump: [[-3, -2, 0.9], [3, -2, 0.9], [0, -5.6, 1.0], [-4.2, -8, 0.8], [4.2, -8, 0.8]], path: [[0.9, 1], [2, -8.6], [0, -10.3]] },
  { n: 'Sand & Ice', par: 3, tee: [-3.5, 10.5], cup: [3.5, -10], out: rect(-5, 5, -12, 12), walls: [[-5, 4, 1.6, 4], [5, -3, -1.6, -3]], zones: [['ice', 3.3, 0.5, 3.4, 7], ['sand', 0.2, -8.6, 4.6, 2.6]], path: [[3.3, 6], [3.3, 0], [-3.4, -1], [-3.4, -6], [3.5, -10]] },
  { n: 'Side Hill', par: 2, tee: [0, 10], cup: [0, -10], out: rect(-4, 4, -12, 12), walls: [[-4, 6.5, -2.2, 6.5], [4, -6.5, 2.2, -6.5]], zones: [['slope', 0, 0, 8, 11, 1, 0, 2.4]], path: [[-2.6, -5.2], [0, -10]] },
  { n: 'Island Bridge', par: 2, tee: [0, 10.5], cup: [0, -10], out: rect(-6, 6, -12, 12), zones: [['water', -2.15, 0, 3.1, 9], ['water', 2.15, 0, 3.1, 9]], path: [[0, 4.5], [0, -10]] },
  { n: 'Shortcut', par: 2, tee: [-4, 10], cup: [-3.5, -9.5], out: rect(-6, 6, -12, 12), walls: [[-6, -2, 3.4, -2], [-1.5, 12, -1.5, 3.5]], portal: [[-4, 1, -4, -5]], zones: [['sand', 3, 5, 3, 2.4]], path: [[-4, 1.2], [-3.5, -9.5]] },
  { n: 'The Gauntlet', par: 3, tee: [0, 12.5], cup: [0, -12], out: rect(-3.5, 3.5, -14, 14), walls: [[-3.5, -8.5, -0.85, -8.5], [0.85, -8.5, 3.5, -8.5]], slide: [[6, 1.5, 1.9, 2.1, 0], [-2.5, 1.5, 1.9, 2.6, 2]], zones: [['boost', 0, 1.6, 2.2, 2.2, 0, -1, 6]], path: [[0, 8.5], [0, 2], [0, -6.5], [0, -12]] },
];
function segHit(b, x1, z1, x2, z2, rad, e, svx = 0, svz = 0) {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1e-9, t = clamp(((b.x - x1) * dx + (b.z - z1) * dz) / l2, 0, 1), px = x1 + dx * t, pz = z1 + dz * t; let nx = b.x - px, nz = b.z - pz; const d = Math.hypot(nx, nz), rr = R + rad;
  if (d >= rr) return false; if (d < 1e-6) { nx = -dz; nz = dx; const l = Math.hypot(nx, nz); nx /= l; nz /= l; } else { nx /= d; nz /= d; }
  b.x = px + nx * rr; b.z = pz + nz * rr; const rvx = b.vx - svx, rvz = b.vz - svz, vn = rvx * nx + rvz * nz; if (vn < 0) { b.vx = rvx - (1 + e) * vn * nx + svx; b.vz = rvz - (1 + e) * vn * nz + svz; return -vn; } return 0.001;
}
export class Golf extends GameBase {
  static meta = { id: 'golf', name: 'Putt Party', icon: '⛳', tag: 'mini golf', min: 1, best: 'lo',
    blurb: 'Three holes of mini golf with windmills, bumpers, sand, ice, water and a portal. Fewest strokes wins.',
    how: ['Turn to aim, then hold to charge the power bar and release to putt.', 'Everyone plays at the same time — other balls can’t block yours.', `Water costs a stroke. After ${MAXS} strokes you pick up and move on.`, 'Ties are broken by who finished faster.'],
    single: 'Single game: the full nine-hole course.',
    controls: { kbm: '<kbd>A</kbd>/<kbd>D</kbd> aim (hold <kbd>Shift</kbd> for fine aim) · hold <kbd>Space</kbd> to charge, release to putt', pad: 'Left stick aim · hold <kbd>A</kbd> to charge, release to putt', touch: 'Stick left/right to aim · hold PUTT to charge, release to putt' } };
  static config({ party, fresh }) { const all = HOLES.map((_, i) => i); return { holes: party ? fresh('holes', all, 3) : all }; }
  setup(cfg) {
    this.holes = cfg.holes.filter(i => HOLES[i]); this.hi = -1; this.H = null; this.hg = null; this.ht = 0; this.tot = {}; this.tim = {}; this.cur = {}; this.hstate = 'wait'; this.hw = 1.5;
    const s = this.scene; this.env = makeEnv(s, 'day', { shadow: 22, fogNear: 60, fogFar: 260 }); s.userData.bloom = 0.25;
    const sea = mesh(new THREE.CircleGeometry(400, 48), mat(0x2a8fd0, { r: 0.15, m: 0.2 }), 0, -3, 0, 2); sea.rotation.x = -Math.PI / 2; s.add(sea);
    this.felt = noiseTex('#3fae4f', '#379f46', 1200, 256, { c3: '#46b857', rep: [6, 6], blob: 5 });
    for (const p of this.players) { p.ball = makeBall(p.look, R); if (p.id !== this.me) { p.ball.material.transparent = true; p.ball.material.opacity = 0.5; p.ball.castShadow = false; } s.add(p.ball); p.ball.visible = false; p.b = { x: 0, z: 0, vx: 0, vz: 0 }; p.st = 'idle'; p.str = 0; p.aim = 0; p.pw = 0; p.chg = false; p.clock = 0; p.last = [0, 0]; p.wi = 0; p.skill = 0.45 + Math.random() * 0.5; p.think = 0; p.tagPos = p.ball.position; this.tot[p.id] = 0; this.tim[p.id] = 0; this.cur[p.id] = { s: 0, in: false }; }
    this.arrow = group(s); const am = glowMat(0xffffff, 1.6, { o: 0.9 }); this.arrowBody = box(0.12, 0.02, 1, am, 0, 0, -0.5, 0); this.arrow.add(this.arrowBody); const tip = mesh(new THREE.ConeGeometry(0.25, 0.5, 3), am, 0, 0, -1.2, 0); tip.rotation.x = -Math.PI / 2; this.arrowTip = tip; this.arrow.add(tip); this.arrow.visible = false;
    this.camera.fov = 44; this.discIdx = [2, 3, 4]; setLayout({ stick: true, buttons: [{ b: 'jump', t: 'PUTT' }] });
  }
  build(i) {
    const s = this.scene, H = this.H = HOLES[this.holes[i]]; if (this.hg) { s.remove(this.hg); this.hg.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const g = this.hg = group(s); this.segs = []; const out = H.out;
    const sh = new THREE.Shape(); out.forEach((p, k) => k ? sh.lineTo(p[0], -p[1]) : sh.moveTo(p[0], -p[1])); const fg = new THREE.ShapeGeometry(sh); fg.rotateX(-Math.PI / 2); const pos = fg.attributes.position, uv = fg.attributes.uv; for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) / 12, pos.getZ(k) / 12); g.add(mesh(fg, mat(0xffffff, { map: this.felt, r: 0.95 }), 0, 0, 0, 2));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of out) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } this.bb = [x0, x1, z0, z1];
    const base = rbox(x1 - x0 + 3, 2.4, z1 - z0 + 3, mat(0xb98a5a, { r: 0.9 }), (x0 + x1) / 2, -1.25, (z0 + z1) / 2, 0.4); g.add(base);
    const wm = mat(0xf3ead8, { r: 0.6 }), wm2 = mat(0xe8413c, { r: 0.5 });
    const wall = (a, b, c, d, m = wm) => { this.segs.push([a, b, c, d]); const l = Math.hypot(c - a, d - b), w = rbox(l + 0.3, 0.55, 0.3, m, (a + c) / 2, 0.27, (b + d) / 2, 0.08); w.rotation.y = -Math.atan2(d - b, c - a); g.add(w); };
    out.forEach((p, k) => { const q = out[(k + 1) % out.length]; wall(p[0], p[1], q[0], q[1]); }); for (const w of H.walls || []) wall(w[0], w[1], w[2], w[3], wm2);
    this.bumps = (H.bump || []).map(([x, z, r]) => { const m = cyl(r, r, 0.6, mat(0xff4d8d, { r: 0.3, e: 0xff4d8d, ei: 0.4 }), x, 0.3, z, 24); g.add(m); g.add(cyl(r + 0.06, r + 0.06, 0.12, glowMat(0xffd23f, 2), x, 0.5, z, 24, 0)); return { x, z, r, m, t: 0 }; });
    const zc = { sand: 0xe6cf8a, ice: 0xbfefff, water: 0x2a8fd0, slope: 0x2f8f3f, boost: 0xffd23f };
    this.zones = (H.zones || []).map(([type, cx, cz, w, d, dx = 0, dz = 0, f = 0]) => { const m = mesh(new THREE.PlaneGeometry(w, d), mat(zc[type], { r: type === 'ice' || type === 'water' ? 0.08 : 0.95, m: type === 'water' ? 0.3 : 0, e: type === 'boost' ? 0xffd23f : 0, ei: 0.8 }), cx, type === 'water' ? 0.012 : 0.01, cz, 2); m.rotation.x = -Math.PI / 2; g.add(m); if (type === 'slope' || type === 'boost') { const n = type === 'slope' ? 5 : 2; for (let k = 0; k < n; k++) { const a = mesh(new THREE.ConeGeometry(0.3, 0.7, 3), glowMat(type === 'slope' ? 0xbfffc8 : 0xffffff, 1.2, { o: 0.7 }), cx + (type === 'slope' ? 0 : 0), 0.03, cz + (k - (n - 1) / 2) * (d / n), 0); a.rotation.x = Math.PI / 2; a.rotation.z = Math.atan2(-dx, -dz) + Math.PI; a.scale.y = 1; a.rotation.order = 'YXZ'; a.rotation.set(Math.PI / 2, Math.atan2(dx, dz), 0); g.add(a); } } return { type, x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, dx, dz, f }; });
    this.spins = (H.spin || []).map(([x, z, len, w]) => { const pg = group(g, x, 0, z); pg.add(cyl(0.22, 0.26, 0.9, mat(0x8a5a3a, { r: 0.7 }), 0, 0.45, 0, 12)); const bar = group(pg, 0, 0.25, 0); bar.add(rbox(len * 2, 0.4, 0.22, mat(0xffd23f, { r: 0.4 }), 0, 0, 0, 0.06)); return { x, z, len, w, bar, a: 0 }; });
    this.slides = (H.slide || []).map(([z, len, amp, w, ph]) => { const m = rbox(len * 2, 0.5, 0.3, mat(0x35e0ff, { r: 0.3, e: 0x35e0ff, ei: 0.5 }), 0, 0.26, z, 0.08); g.add(m); return { z, len, amp, w, ph, m, x: 0, vx: 0 }; });
    this.portals = (H.portal || []).map(([ax, az, bx, bz]) => { for (const [x, z, c] of [[ax, az, 0x9a6cff], [bx, bz, 0xff8a3d]]) { const t = mesh(new THREE.TorusGeometry(0.6, 0.09, 8, 24), glowMat(c, 2.6), x, 0.05, z, 0); t.rotation.x = Math.PI / 2; g.add(t); const d = mesh(new THREE.CircleGeometry(0.55, 20), mat(0x0a0a1a, { r: 0.2 }), x, 0.015, z, 0); d.rotation.x = -Math.PI / 2; g.add(d); } return { ax, az, bx, bz }; });
    const cupM = mesh(new THREE.CircleGeometry(CUP, 24), mat(0x08100a, { r: 1 }), H.cup[0], 0.02, H.cup[1], 0); cupM.rotation.x = -Math.PI / 2; g.add(cupM); g.add(cyl(0.03, 0.03, 2.2, mat(0xffffff, { r: 0.4 }), H.cup[0], 1.1, H.cup[1], 6)); const fl = mesh(new THREE.PlaneGeometry(0.8, 0.5), mat(0xff3d3d, { r: 0.6, side: THREE.DoubleSide }), H.cup[0] + 0.42, 1.95, H.cup[1]); g.add(fl);
    const tm = mesh(new THREE.CircleGeometry(0.5, 20), mat(0xffffff, { r: 0.8, o: 0.5 }), H.tee[0], 0.012, H.tee[1], 0); tm.rotation.x = -Math.PI / 2; g.add(tm);
    const Rn = rng(this.holes[i] + 3); for (let k = 0; k < 10; k++) { const a = Rn() * TAU, rr = Math.max(x1 - x0, z1 - z0) / 2 + 3 + Rn() * 2.5, tx = (x0 + x1) / 2 + Math.cos(a) * rr * 0.8, tz = (z0 + z1) / 2 + Math.sin(a) * rr; if (tx > x0 - 1.2 && tx < x1 + 1.2 && tz > z0 - 1.2 && tz < z1 + 1.2) continue; const isl = cyl(1.3, 0.8, 1.6, mat(0xb98a5a, { r: 0.9 }), tx, -1.6, tz, 9); g.add(isl); g.add(cyl(0.14, 0.18, 1.2, mat(0x7a4a2a, { r: 0.9 }), tx, -0.2, tz, 6)); const tr = mesh(new THREE.ConeGeometry(0.9, 2.2, 8), mat(0x2f9a4a, { r: 0.8 }), tx, 1.4, tz); g.add(tr); }
    g.traverse(o => { if (o.isMesh && o.castShadow) o.receiveShadow = true; });
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, span = Math.max((z1 - z0) * 1.0, (x1 - x0) * 1.15 / Math.max(0.6, Math.min(1.8, (E.w || 16) / (E.h || 9)))); this.camT = [cx, span * 1.02 + 6, cz + span * 0.62]; this.camL = [cx, 0, cz + 0.6]; this.env.focus(cx, 0, cz);
    for (const p of this.players) { const j = this.players.indexOf(p); p.b.x = H.tee[0] + ((j % 3) - 1) * 0.0; p.b.z = H.tee[1]; p.b.vx = p.b.vz = 0; p.st = 'aim'; p.str = 0; p.pw = 0; p.chg = false; p.clock = 0; p.wi = 0; p.think = 1 + Math.random() * 2; p.aim = Math.atan2(H.cup[0] - p.b.x, -(H.cup[1] - p.b.z)) * 0 ; p.last = [p.b.x, p.b.z]; p.ball.visible = !p.gone; p.ball.position.set(p.b.x, R, p.b.z); this.cur[p.id] = { s: 0, in: false }; }
  }
  zoneAt(x, z) { let r = null; for (const q of this.zones) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) r = q; return r; }
  physics(p, h) {
    const b = p.b, H = this.H; let sp = Math.hypot(b.vx, b.vz); const zn = this.zoneAt(b.x, b.z); let fr = FR;
    if (zn) { if (zn.type === 'sand') fr = 11; else if (zn.type === 'ice') fr = 0.5; else if (zn.type === 'slope') { b.vx += zn.dx * zn.f * h; b.vz += zn.dz * zn.f * h; } else if (zn.type === 'boost') { b.vx += zn.dx * zn.f * h * 6; b.vz += zn.dz * zn.f * h * 6; } else if (zn.type === 'water') return 'water'; }
    sp = Math.hypot(b.vx, b.vz); if (sp > 0) { const ns = Math.max(0, sp - fr * h); b.vx *= ns / sp; b.vz *= ns / sp; sp = ns; } if (sp > 16) { b.vx *= 16 / sp; b.vz *= 16 / sp; }
    b.x += b.vx * h; b.z += b.vz * h; let hit = 0;
    for (const s of this.segs) { const r = segHit(b, s[0], s[1], s[2], s[3], 0.15, 0.78); if (r) hit = Math.max(hit, r); }
    for (const q of this.bumps) { const dx = b.x - q.x, dz = b.z - q.z, d = Math.hypot(dx, dz); if (d < q.r + R) { const nx = dx / (d || 1), nz = dz / (d || 1); b.x = q.x + nx * (q.r + R); b.z = q.z + nz * (q.r + R); const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 2.15 * vn * nx; b.vz -= 2.15 * vn * nz; b.vx += nx * 1.5; b.vz += nz * 1.5; q.t = 0.2; hit = Math.max(hit, 3); } } }
    for (const q of this.spins) { const ex = Math.cos(q.a), ez = -Math.sin(q.a), al = clamp((b.x - q.x) * ex + (b.z - q.z) * ez, -q.len, q.len); const r = segHit(b, q.x - ex * q.len, q.z - ez * q.len, q.x + ex * q.len, q.z + ez * q.len, 0.12, 0.7, al * q.w * -Math.sin(q.a), al * q.w * -Math.cos(q.a)); if (r) hit = Math.max(hit, r); }
    for (const q of this.slides) { const r = segHit(b, q.x - q.len, q.z, q.x + q.len, q.z, 0.15, 0.7, q.vx, 0); if (r) hit = Math.max(hit, r); }
    for (const q of this.portals) if (Math.hypot(b.x - q.ax, b.z - q.az) < 0.5) { b.x = q.bx; b.z = q.bz + (b.vz < 0 ? -0.7 : 0.7); sp = Math.max(sp, 2.5); b.vx = 0; b.vz = -sp * 0.8; return 'portal'; }
    const dc = Math.hypot(b.x - H.cup[0], b.z - H.cup[1]); if (dc < CUP - 0.08) { if (sp < 7.2) return 'in'; } else if (dc < CUP + 0.1 && sp < 3) { b.vx += (H.cup[0] - b.x) * 3 * h; b.vz += (H.cup[1] - b.z) * 3 * h; }
    const bb = this.bb; if (b.x < bb[0] - 1 || b.x > bb[1] + 1 || b.z < bb[2] - 1 || b.z > bb[3] + 1 || !isFinite(b.x + b.z)) return 'oob';
    return hit > 0.6 ? 'wall' : sp < 0.06 && !(zn && zn.type === 'slope' && sp > 0.01 && false) ? 'stop' : null;
  }
  ai(p, dt) {
    const c = emptyCtrl(), H = this.H, b = p.b; if (p.st !== 'aim') return c; p.think -= dt; if (p.think > 0) return c;
    const path = H.path; while (p.wi < path.length - 1 && (Math.hypot(path[p.wi][0] - b.x, path[p.wi][1] - b.z) < 2.2 || (H.tee[1] > H.cup[1] ? b.z < path[p.wi][1] - 0.5 : false) && Math.abs(path[p.wi][1] - path[p.wi + 1][1]) > 1)) p.wi++;
    const t = path[p.wi], last = p.wi === path.length - 1, dx = t[0] - b.x, dz = t[1] - b.z, d = Math.hypot(dx, dz), err = (1.1 - p.skill);
    p.aimT = Math.atan2(dx, -dz) + (Math.random() - 0.5) * 0.16 * err; const v = Math.sqrt(2 * FR * (d + (last ? 0.9 : 1.6))) * (1 + (Math.random() - 0.4) * 0.3 * err); p.pwT = clamp((v - 2) / 13, 0.08, 1); p.botShot = true; p.think = 1.2 + Math.random() * 1.6; return c;
  }
  shoot(p, aim, pw) { const v = 2 + 13 * clamp(pw, 0.03, 1); p.b.vx = Math.sin(aim) * v; p.b.vz = -Math.cos(aim) * v; p.last = [p.b.x, p.b.z]; p.str++; p.st = 'roll'; p.clock = 0; p.chg = false; this.cur[p.id].s = p.str; if (p.id === this.me) sfx('putt'); }
  holed(p, pickup) { p.st = 'in'; const s = pickup ? MAXS + 1 : p.str; this.emit('in', { h: this.hi, s, t: +this.ht.toFixed(1) }, p.id); if (p.id === this.me) { if (pickup) Hud.big('PICKED UP', 1200); else { const d = s - this.H.par; Hud.big(s === 1 ? 'HOLE IN ONE!' : d <= -2 ? 'EAGLE!' : d === -1 ? 'BIRDIE!' : d === 0 ? 'PAR' : d === 1 ? 'BOGEY' : '+' + d, 1400); sfx('hole'); } } }
  update(dt) {
    const run = this.started && !this.over && this.hstate === 'play'; if (this.H && run) this.ht += dt;
    if (this.H) {
      for (const q of this.spins) { q.a = q.w * this.t; q.bar.rotation.y = q.a; } for (const q of this.slides) { q.x = q.amp * Math.sin(q.w * this.t + q.ph); q.vx = q.amp * q.w * Math.cos(q.w * this.t + q.ph); q.m.position.x = q.x; } for (const q of this.bumps) { q.t = Math.max(0, q.t - dt); q.m.scale.setScalar(1 + q.t * 0.6); }
      for (const p of this.players) {
        if (p.gone) continue; const b = p.b;
        if (p.local && run) {
          if (p.st === 'aim') {
            const c = this.ctrl(p, dt); p.clock += dt;
            if (p.botShot) { p.botShot = false; this.shoot(p, p.aimT, p.pwT); }
            else if (!p.ai) { p.aim += c.ax * dt * (c.d.sprint ? 0.35 : 1.5); const hold = c.d.jump || c.d.fire || c.d.act; if (hold && !p.chg) { p.chg = true; p.ct = 0; } if (p.chg) { p.ct += dt; p.pw = 0.5 - 0.5 * Math.cos(p.ct * 2.6); if (!hold) this.shoot(p, p.aim, p.pw); } if (p.clock > 16 && p.st === 'aim') this.shoot(p, p.aim, p.chg ? p.pw : 0.45); }
          } else if (p.st === 'roll') {
            p.clock += dt; let n = Math.max(1, Math.round(dt * 240)), ev = null; while (n-- > 0 && !ev) { const r = this.physics(p, 1 / 240); if (r === 'wall') { if (p.id === this.me) sfx('wall', 0.6); } else if (r === 'portal') { if (p.id === this.me) sfx('zap'); } else if (r) ev = r; }
            if (p.clock > 14 && !ev) ev = 'stop';
            if (ev === 'in') { b.x = this.H.cup[0]; b.z = this.H.cup[1]; b.vx = b.vz = 0; this.holed(p, false); }
            else if (ev === 'water' || ev === 'oob') { b.x = p.last[0]; b.z = p.last[1]; b.vx = b.vz = 0; if (ev === 'water') { p.str++; this.cur[p.id].s = p.str; if (p.id === this.me) { sfx('splash'); Hud.big('SPLASH! +1', 1000); } } ev = 'stop'; }
            if (ev === 'stop') { b.vx = b.vz = 0; if (p.str >= MAXS) this.holed(p, true); else { p.st = 'aim'; p.clock = 0; p.pw = 0; if (!p.ai) { const H = this.H; p.aim = Math.atan2(H.cup[0] - b.x, -(H.cup[1] - b.z)); } } }
          }
        } else if (!p.local) { const s = this.interp(p.id); if (s && s[4] === this.hi) { b.x = s[0]; b.z = s[1]; p.str = s[2]; p.st = s[3] ? 'in' : 'aim'; } }
        const m = p.ball; m.visible = !(p.st === 'in') && !p.gone; const ox = m.position.x, oz = m.position.z; m.position.set(b.x, R, b.z); const mv = Math.hypot(b.x - ox, b.z - oz); if (mv > 1e-4 && mv < 2) { m.rotateOnWorldAxis(new THREE.Vector3((b.z - oz) / mv, 0, -(b.x - ox) / mv), mv / R); }
      }
    }
    const me = this.mine; this.arrow.visible = false;
    if (me && this.H) {
      if (me.st === 'aim' && run && !me.ai) { this.arrow.visible = true; this.arrow.position.set(me.b.x, 0.05, me.b.z); this.arrow.rotation.y = -me.aim; const L = 1.2 + me.pw * 4.5; this.arrowBody.scale.z = L; this.arrowBody.position.z = -L / 2; this.arrowTip.position.z = -L - 0.2; }
      const cs = this.cur[me.id]; Hud.set('tl', `<div class="hb"><div class="small">Hole ${this.hi + 1} of ${this.holes.length} · ${esc(this.H.n)} · Par ${this.H.par}</div><div class="hbig">Stroke ${Math.min(me.str + (me.st === 'aim' ? 1 : 0), MAXS)}</div><div class="small">Total ${this.tot[me.id]} · ${Math.max(0, HT - this.ht).toFixed(0)}s</div></div>`);
      Hud.set('bot', me.st === 'aim' && run && !me.ai ? (me.chg ? `<div class="meter"><div class="pw" style="width:${me.pw * 100}%"></div><div class="mk" style="left:${me.pw * 100}%"></div></div>` : '<span class="hb">Aim, then hold to charge</span>') : me.st === 'in' && !this.over ? '<span class="hb">In the hole — waiting for the others</span>' : '');
    }
    Hud.set('tr', this.players.filter(p => !p.gone).slice().sort((a, b) => (this.tot[a.id] + this.cur[a.id].s) - (this.tot[b.id] + this.cur[b.id].s)).map(p => `<div class="kf" style="border-left:4px solid ${p.col}">${esc(p.name)} · ${this.tot[p.id] + (this.cur[p.id].in ? 0 : this.cur[p.id].s)}${this.cur[p.id].in ? ' ⛳' : ''}</div>`).join('<br>'));
    if (this.camT) { const c = this.camera.position; c.set(damp(c.x, this.camT[0], 3, dt), damp(c.y, this.camT[1], 3, dt), damp(c.z, this.camT[2], 3, dt)); this.camera.lookAt(this.camL[0], 0, this.camL[2]); }
    this.tags(0.8, 300);
  }
  onEvent(n, d, from) {
    if (n === 'hole') { this.hi = d.i; this.ht = 0; this.hstate = 'play'; this.build(d.i); Hud.big(this.H.n, 1500, `Hole ${d.i + 1} · Par ${this.H.par}`); sfx('pick'); }
    else if (n === 'in') { const c = this.cur[from]; if (c && d.h === this.hi && !c.in) { c.in = true; c.s = d.s; this.tot[from] += d.s; this.tim[from] += d.t; const p = this.P[from]; if (p) { p.st = 'in'; } } }
    else if (n === 'hend') { this.hstate = 'wait'; for (const p of this.players) { const c = this.cur[p.id]; if (!c.in) { c.in = true; c.s = d.s[p.id] ?? MAXS + 1; this.tot[p.id] += c.s; this.tim[p.id] += HT; p.st = 'in'; } } }
  }
  hostEvent(from, n, d) { if (n !== 'in' || !d || d.h !== this.hi || this.hstate !== 'play' || this.cur[from].in) return false; return { h: this.hi, s: clamp(d.s | 0, 1, MAXS + 1), t: clamp(+d.t || this.ht, 0, HT) }; }
  onLeave(p) { const c = this.cur[p.id]; if (c) c.in = true; }
  hostUpdate(dt) {
    const act = this.players.filter(p => !p.gone);
    if (this.hstate === 'wait') { this.hw -= dt; if (this.hw <= 0) { if (this.hi + 1 >= this.holes.length) { this.end(this.rankBy(act.map(p => ({ id: p.id, v: -this.tot[p.id], tb: -this.tim[p.id], label: this.tot[p.id] + ' strokes' }))).map(r => ({ ...r, v: this.tot[r.id] }))); return; } this.cast('hole', { i: this.hi + 1 }); } }
    else if (act.every(p => this.cur[p.id].in) || this.ht > HT) { const s = {}; for (const p of act) if (!this.cur[p.id].in) s[p.id] = MAXS + 1; this.cast('hend', { s }); this.hw = 2.6; }
  }
  getState(p) { return this.H ? [+p.b.x.toFixed(2), +p.b.z.toFixed(2), p.str, p.st === 'in' ? 1 : 0, this.hi] : null; }
}
