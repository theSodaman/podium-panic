// Roll Rally — steer a ball down a floating track with jumps, gaps, boosts and power-ups. Bump your rivals. Unlimited lives.
import { GameBase, THREE, E, clamp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, sph, group, gridTex, checkerTex, rng, Particles, damp, lerpAng, angDiff, TAU } from '../engine.js';
import { makeBall, trailColors } from '../char.js';
import { setLayout, emptyCtrl } from '../input.js';
import { esc } from '../hud.js';

const RAD = 0.5, CAP = 125, D2R = Math.PI / 180;
// Track scripts. S=straight(len,{w,rise,walls}) T=turn(deg,radius,{rise,w}) G=gap(len,drop) J=jump pad B=boost C=checkpoint I=item row O=bumper(offset) M=moving bridge(len) F=finish
export const TRACKS = [
  { n: 'Cloud Nine', sky: 'day', t: [['S', 18], ['B'], ['S', 14, { rise: -3 }], ['T', 90, 10], ['S', 8], ['J'], ['G', 6], ['S', 12], ['C'], ['T', -90, 10], ['I'], ['S', 16, { w: 3.4 }], ['S', 10], ['T', -90, 9], ['S', 14, { rise: 3 }], ['J'], ['G', 7, 1], ['S', 12], ['C'], ['O', -1.6], ['S', 8], ['O', 1.6], ['S', 8], ['T', 180, 8], ['B'], ['S', 22, { rise: -4 }], ['G', 5, 1.5], ['S', 16], ['F']] },
  { n: 'Zigzag Heights', sky: 'sunset', t: [['S', 14], ['T', 60, 8], ['S', 8, { w: 4 }], ['T', -120, 7], ['I'], ['S', 8, { w: 4 }], ['T', 120, 7], ['S', 8, { w: 3.4 }], ['T', -60, 8], ['C'], ['B'], ['S', 20, { rise: -5 }], ['J'], ['G', 8, 0.5], ['S', 10], ['O', 0], ['S', 9], ['O', -2], ['O', 2], ['S', 9], ['C'], ['T', -90, 9], ['S', 12, { w: 2.8 }], ['T', 90, 9], ['S', 10, { rise: 2 }], ['J'], ['G', 6], ['S', 8], ['J'], ['G', 6], ['S', 14], ['F']] },
  { n: 'Gap City', sky: 'night', t: [['S', 14], ['J'], ['G', 6], ['S', 8], ['J'], ['G', 7], ['S', 8], ['C'], ['T', 90, 9], ['M', 12], ['S', 8], ['I'], ['T', -90, 9], ['B'], ['S', 16, { rise: -3 }], ['G', 5, 2], ['S', 10], ['C'], ['M', 12], ['S', 6], ['T', -90, 8], ['S', 10, { w: 3.2 }], ['J'], ['G', 7, 1], ['S', 8], ['T', 90, 8], ['C'], ['S', 8], ['J'], ['G', 6], ['S', 8], ['J'], ['G', 6], ['S', 8], ['J'], ['G', 6], ['S', 14], ['F']] },
  { n: 'Spiral Drop', sky: 'snow', t: [['S', 12], ['B'], ['T', 360, 11, { rise: -10 }], ['C'], ['S', 8], ['J'], ['G', 8, 2], ['S', 10], ['I'], ['T', -180, 9, { rise: -4 }], ['S', 12, { w: 3 }], ['C'], ['O', 0], ['S', 10], ['T', -360, 10, { rise: -9, w: 6 }], ['B'], ['S', 14, { rise: -3 }], ['J'], ['G', 8, 1], ['S', 12], ['C'], ['T', 90, 8], ['S', 10, { w: 2.8 }], ['S', 12], ['F']] },
];
export function buildTrack(def) {
  const boxes = [], path = [], pads = [], cps = [], items = [], bumps = [], movers = []; let x = 0, y = 0, z = 0, th = 0, s = 0, fin = null;
  const add = (len, w, rise, walls, mv) => {
    const ph = Math.atan2(rise, len), L = Math.hypot(len, rise), f = [Math.sin(th) * Math.cos(ph), Math.sin(ph), -Math.cos(th) * Math.cos(ph)], r = [Math.cos(th), 0, Math.sin(th)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const b = { c: [x + f[0] * L / 2 - u[0] * 0.3, y + f[1] * L / 2 - u[1] * 0.3, z + f[2] * L / 2 - u[2] * 0.3], h: [w / 2, 0.3, L / 2 + 0.06], r, u, f, s: s + L / 2, k: mv ? 2 : 0 }; boxes.push(b);
    if (mv) { b.c0 = b.c.slice(); b.mv = mv; movers.push(b); }
    for (const sd of walls || []) boxes.push({ c: [b.c[0] + r[0] * sd * (w / 2 - 0.12) + u[0] * 0.75, b.c[1] + u[1] * 0.75, b.c[2] + r[2] * sd * (w / 2 - 0.12) + u[2] * 0.75], h: [0.14, 0.5, L / 2 + 0.06], r, u, f, s: s + L / 2, k: 1 });
    const n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i < n; i++) { const k = i / n; path.push({ x: x + f[0] * L * k, y: y + f[1] * L * k, z: z + f[2] * L * k, s: s + L * k, th, w, gap: false }); }
    x += f[0] * L; y += f[1] * L; z += f[2] * L; s += L;
  };
  cps.push({ x: 0, y: 0, z: -2, th: 0, s: 2 });
  for (const [k, a, b, c] of def.t) {
    if (k === 'S') add(a, (b && b.w) || 7, (b && b.rise) || 0, b && b.walls);
    else if (k === 'T') { const o = c || {}, n = Math.max(2, Math.ceil(Math.abs(a) / 15)), da = a / n * D2R, w = o.w || 7, seg = 2 * b * Math.sin(Math.abs(da) / 2); for (let i = 0; i < n; i++) { th += da / 2; add(seg + 0.25, w, (o.rise || 0) / n, [a > 0 ? -1 : 1]); x -= Math.sin(th) * 0.25; z += Math.cos(th) * 0.25; s -= 0.25; th += da / 2; } }
    else if (k === 'G') { const n = Math.max(1, Math.round(a / 1.5)); for (let i = 0; i < n; i++) path.push({ x: x + Math.sin(th) * a * i / n, y: y - (b || 0) * i / n, z: z - Math.cos(th) * a * i / n, s: s + a * i / n, th, w: 7, gap: true }); x += Math.sin(th) * a; z -= Math.cos(th) * a; y -= b || 0; s += a; }
    else if (k === 'M') { const ph = movers.length * 1.7, sx = x, sz = z; add(a * 0.36, 5, 0, null, { r: [Math.cos(th), 0, Math.sin(th)], f: [Math.sin(th), 0, -Math.cos(th)], amp: a * 0.32, w: 1.25, ph }); const last = boxes[boxes.length - 1]; last.c0[0] += Math.sin(th) * a * 0.32; last.c0[2] -= Math.cos(th) * a * 0.32; for (const p of path.slice(-Math.round(a * 0.36 / 1.5))) p.mover = last; last.p0 = [sx, sz]; last.p1 = [sx + Math.sin(th) * a, sz - Math.cos(th) * a]; const rem = a - a * 0.36; const n = Math.round(rem / 1.5); for (let i = 0; i < n; i++) path.push({ x: x + Math.sin(th) * rem * i / n, y, z: z - Math.cos(th) * rem * i / n, s: s + rem * i / n, th, w: 5, gap: true, mover: last }); x += Math.sin(th) * rem; z -= Math.cos(th) * rem; s += rem; }
    else if (k === 'J' || k === 'B') pads.push({ k, x: x - Math.sin(th) * 1.6, y, z: z + Math.cos(th) * 1.6, th, s: s - 1.6 });
    else if (k === 'C') cps.push({ x: x - Math.sin(th) * 2, y, z: z + Math.cos(th) * 2, th, s: s - 2 });
    else if (k === 'I') for (const o of [-2, 0, 2]) items.push({ x: x - Math.sin(th) * 3 + Math.cos(th) * o, y: y + 0.9, z: z + Math.cos(th) * 3 + Math.sin(th) * o, on: 0 });
    else if (k === 'O') bumps.push({ x: x - Math.sin(th) * 3 + Math.cos(th) * a, y, z: z + Math.cos(th) * 3 + Math.sin(th) * a, r: 0.9, s: s - 3 });
    else if (k === 'F') fin = { x: x - Math.sin(th) * 6, y, z: z + Math.cos(th) * 6, th, s: s - 6 };
  }
  path.push({ x, y, z, s, th, w: 7, gap: false });
  for (const q of path) q.pad = pads.some(p => p.k === 'J' && Math.abs(p.s - q.s) < 5);
  return { boxes, path, pads, cps, items, bumps, movers, fin, len: s, minY: Math.min(...path.map(p => p.y)) };
}
export class Roll extends GameBase {
  static meta = { id: 'roll', name: 'Roll Rally', icon: '🎱', tag: 'ball race', min: 1, best: 'lo', fmt: v => v.toFixed(2) + 's',
    blurb: 'Roll your ball to the finish across narrow bridges, gaps and jump pads — and shove anyone in your way.',
    how: ['Steer the ball; it carries momentum, so brake before tight corners.', 'Jump pads fling you over gaps. Boost pads fire you forward.', 'Grab an item box, then use it: Turbo, Shockwave (blasts nearby balls) or Feather (big jump).', 'Fall off and you restart at your last checkpoint — unlimited lives. First to the finish wins.'],
    single: 'Single game: host picks nothing — a random one of the four tracks each time.',
    controls: { kbm: '<kbd>WASD</kbd> steer · <kbd>Space</kbd> hop · <kbd>Shift</kbd> brake · <kbd>E</kbd>/click use item', pad: 'Stick steer · <kbd>A</kbd> hop · <kbd>B</kbd> brake · <kbd>X</kbd> use item', touch: 'Stick steer · HOP · BRAKE · ITEM' } };
  static config({ fresh, opt }) { return { track: TRACKS[opt.pick] ? +opt.pick : fresh('track', TRACKS.map((_, i) => i), 1)[0] }; }
  setup(cfg) {
    const def = TRACKS[cfg.track] || TRACKS[0], T = this.T = buildTrack(def), s = this.scene; this.def = def; this.fin = {}; this.acc = 0;
    this.env = makeEnv(s, def.sky, { shadow: 30, fogNear: 70, fogFar: 330 }); s.userData.bloom = def.sky === 'night' ? 0.55 : 0.3;
    const surf = mat(0xffffff, { map: gridTex('#2b3a8c', '#5a7bff', 2, 128, { lw: 6 }), r: 0.35, m: 0.2 }), wallM = mat(0x35e0ff, { r: 0.2, e: 0x35e0ff, ei: 0.8, o: 0.55 }), M4 = new THREE.Matrix4(), mk = (list, m, sh) => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), m, list.length); list.forEach((b, i) => { M4.makeBasis(new THREE.Vector3(...b.r), new THREE.Vector3(...b.u), new THREE.Vector3(-b.f[0], -b.f[1], -b.f[2])); M4.scale(new THREE.Vector3(b.h[0], b.h[1], b.h[2])); M4.setPosition(b.c[0], b.c[1], b.c[2]); im.setMatrixAt(i, M4); }); im.castShadow = sh; im.receiveShadow = true; im.frustumCulled = false; s.add(im); return im; };
    mk(T.boxes.filter(b => b.k === 0), surf, true); mk(T.boxes.filter(b => b.k === 1), wallM, false);
    for (const b of T.movers) { b.mesh = box(b.h[0] * 2, 0.6, b.h[2] * 2, mat(0xffd23f, { r: 0.3, e: 0xffa000, ei: 0.5 })); b.mesh.quaternion.setFromRotationMatrix(M4.makeBasis(new THREE.Vector3(...b.r), new THREE.Vector3(...b.u), new THREE.Vector3(-b.f[0], -b.f[1], -b.f[2]))); s.add(b.mesh); }
    for (const p of T.pads) { const m = box(4.4, 0.08, 2.2, glowMat(p.k === 'J' ? 0x4ade80 : 0xffd23f, 2.2), p.x, p.y + 0.05, p.z, 0); m.rotation.y = -p.th; s.add(m); for (let i = -1; i <= 1; i++) { const a = mesh(new THREE.ConeGeometry(0.4, 0.8, 3), glowMat(0xffffff, 1.4, { o: 0.8 }), p.x + Math.cos(p.th) * i * 1.3, p.y + 0.12, p.z + Math.sin(p.th) * i * 1.3, 0); a.rotation.order = 'YXZ'; a.rotation.set(p.k === 'J' ? -0.6 : -Math.PI / 2, -p.th, 0); s.add(a); } }
    for (const b of T.bumps) { s.add(cyl(b.r, b.r, 1.4, mat(0xff4d8d, { r: 0.3, e: 0xff4d8d, ei: 0.5 }), b.x, b.y + 0.7, b.z, 20)); s.add(cyl(b.r + 0.07, b.r + 0.07, 0.14, glowMat(0xffffff, 2), b.x, b.y + 1.0, b.z, 20, 0)); }
    T.cps.slice(1).forEach(c => { for (const sd of [-1, 1]) { s.add(cyl(0.1, 0.1, 3, mat(0xffffff, { r: 0.4 }), c.x + Math.cos(c.th) * sd * 3.4, c.y + 1.5, c.z + Math.sin(c.th) * sd * 3.4, 8)); s.add(sph(0.3, glowMat(0x4ade80, 2.5), c.x + Math.cos(c.th) * sd * 3.4, c.y + 3.1, c.z + Math.sin(c.th) * sd * 3.4, 10, 0)); } });
    T.items.forEach(it => { it.m = group(s, it.x, it.y, it.z); it.m.add(rbox(0.9, 0.9, 0.9, mat(0xffd23f, { r: 0.15, e: 0xff8a00, ei: 0.7, o: 0.85 }), 0, 0, 0, 0.15)); });
    const F = T.fin, ar = group(s, F.x, F.y, F.z); ar.rotation.y = -F.th; for (const x of [-3.8, 3.8]) ar.add(cyl(0.22, 0.22, 5, mat(0xffffff, { r: 0.4 }), x, 2.5, 0, 10)); ar.add(box(8, 1.1, 0.3, mat(0xffffff, { map: checkerTex('#fff', '#111', 8, 64, { rep: [4, 0.6] }), r: 0.5 }), 0, 5, 0)); const fl = mesh(new THREE.PlaneGeometry(7, 1.6), mat(0xffffff, { map: checkerTex('#fff', '#111', 8, 64, { rep: [5, 1] }), r: 0.6 }), 0, 0.02, 0, 2); fl.rotation.x = -Math.PI / 2; ar.add(fl);
    const R = rng(cfg.track + 9), cm = mat(0xffffff, { r: 1, o: 0.9 }); for (let i = 0; i < 40; i++) { const p = T.path[R.int(T.path.length)]; const c = sph(5 + R() * 8, cm, p.x + (R() - .5) * 160, T.minY - 22 - R() * 14, p.z + (R() - .5) * 160, 10, 0); c.scale.y = 0.35; s.add(c); }
    this.parts = new Particles(s, 900, false);
    const n = this.players.length; this.players.forEach((p, i) => { p.m = makeBall(p.look, RAD); s.add(p.m); p.x = ((i % 4) - Math.min(n - 1, 3) / 2) * 1.5; p.z = -1 - Math.floor(i / 4) * 1.6; p.y = RAD; p.vx = p.vy = p.vz = 0; p.gr = false; p.cp = 0; p.pi = 0; p.dead = 0; p.done = false; p.time = 0; p.item = null; p.padT = 0; p.gn = [0, 1, 0]; p.skill = 0.5 + R() * 0.45; p.tr = trailColors(p.look); p.tagPos = p.m.position; p.m.position.set(p.x, p.y, p.z); });
    this.yaw = 0; this.cpos = new THREE.Vector3(0, 6, 10); this.camera.fov = 62; this.angleIdx = []; this.discIdx = [6];
    setLayout({ stick: true, buttons: [{ b: 'jump', t: 'HOP' }, { b: 'brake', t: 'BRAKE' }, { b: 'act', t: 'ITEM' }] });
  }
  prog(p) { const P = this.T.path; let bi = p.pi, bd = 1e9; for (let i = Math.max(0, p.pi - 6); i < Math.min(P.length, p.pi + 14); i++) { const d = (P[i].x - p.x) ** 2 + (P[i].z - p.z) ** 2 + ((P[i].y - p.y) * 2) ** 2; if (d < bd) { bd = d; bi = i; } } p.pi = bi; return P[bi]; }
  collide(p) {
    const T = this.T; let gm = null;
    for (const b of T.boxes) {
      if (Math.abs(b.s - p.ps) > 26) continue; const dx = p.x - b.c[0], dy = p.y - b.c[1], dz = p.z - b.c[2]; const lx = dx * b.r[0] + dy * b.r[1] + dz * b.r[2], ly = dx * b.u[0] + dy * b.u[1] + dz * b.u[2], lz = dx * b.f[0] + dy * b.f[1] + dz * b.f[2];
      const ex = lx - clamp(lx, -b.h[0], b.h[0]), ey = ly - clamp(ly, -b.h[1], b.h[1]), ez = lz - clamp(lz, -b.h[2], b.h[2]), d2 = ex * ex + ey * ey + ez * ez; if (d2 >= RAD * RAD) continue;
      let nx, ny, nz, pen; if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = ex / d; ny = ey / d; nz = ez / d; pen = RAD - d; } else { const px = b.h[0] - Math.abs(lx), py = b.h[1] - Math.abs(ly), pz = b.h[2] - Math.abs(lz); nx = ny = nz = 0; if (py <= px && py <= pz) { ny = Math.sign(ly) || 1; pen = py + RAD; } else if (px <= pz) { nx = Math.sign(lx) || 1; pen = px + RAD; } else { nz = Math.sign(lz) || 1; pen = pz + RAD; } }
      const wx = b.r[0] * nx + b.u[0] * ny + b.f[0] * nz, wy = b.r[1] * nx + b.u[1] * ny + b.f[1] * nz, wz = b.r[2] * nx + b.u[2] * ny + b.f[2] * nz; p.x += wx * pen; p.y += wy * pen; p.z += wz * pen;
      const bvx = b.vx || 0, bvz = b.vz || 0, vn = (p.vx - bvx) * wx + p.vy * wy + (p.vz - bvz) * wz; if (vn < 0) { const e = wy > 0.55 ? (vn < -9 ? 0.3 : 0) : 0.5; p.vx -= (1 + e) * vn * wx; p.vy -= (1 + e) * vn * wy; p.vz -= (1 + e) * vn * wz; if (wy <= 0.55 && vn < -3 && p.id === this.me) sfx('wall', 0.5); }
      if (wy > 0.55) { p.grT = 0.09; p.gn = [wx, wy, wz]; if (b.mv) gm = b; }
    }
    for (const b of T.bumps) { if (p.y > b.y + 1.9 || p.y < b.y - 0.2) continue; const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < b.r + RAD) { const nx = dx / (d || 1), nz = dz / (d || 1); p.x = b.x + nx * (b.r + RAD); p.z = b.z + nz * (b.r + RAD); const vn = p.vx * nx + p.vz * nz; if (vn < 0) { p.vx -= 2 * vn * nx; p.vz -= 2 * vn * nz; } p.vx += nx * 5; p.vz += nz * 5; if (p.id === this.me) sfx('hit', 0.5); } }
    return gm;
  }
  ai(p, dt) {
    const P = this.T.path, i = p.pi, sp = Math.hypot(p.vx, p.vz), here = P[i], far = P[Math.min(P.length - 1, i + 8)], turn = Math.abs(angDiff(here.th, far.th)), tight = here.w < 4.5 || far.w < 4.5 || turn > 0.45;
    const la = P[Math.min(P.length - 1, i + (tight ? 3 : 4 + Math.round(sp * 0.15)))], want = (tight ? 7.5 : 13.5) * (0.78 + p.skill * 0.28), tx = la.x, tz = la.z, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    const ex = dx / d * want - p.vx, ez = dz / d * want - p.vz, el = Math.hypot(ex, ez), c = { wx: el > 1.5 ? ex / el : ex / 1.5, wz: el > 1.5 ? ez / el : ez / 1.5, jump: false, brake: sp > want + 4, item: !!p.item && Math.random() < dt * 0.7 };
    const nx = P[Math.min(P.length - 1, i + 2)]; if (nx.gap && !here.gap && p.gr && !nx.mover && !here.pad && !nx.pad) c.jump = true;
    const m = here.mover || nx.mover || la.mover;
    if (m) { const dm = Math.hypot(m.c[0] - p.x, m.c[2] - p.z), on = p.gr && dm < m.h[2] + 0.3 && Math.abs(p.y - m.c[1] - 0.8) < 0.5, go = (x, z, k = 1) => { const ex = x - p.x, ez = z - p.z, l = Math.hypot(ex, ez) || 1; c.wx = ex / l * k; c.wz = ez / l * k; };
      if (on) { if (Math.hypot(m.c[0] - m.p1[0], m.c[2] - m.p1[1]) < m.h[2] + 1.1) { go(m.p1[0] + m.mv.f[0] * 5, m.p1[1] + m.mv.f[2] * 5); c.brake = false; } else { go(m.c[0] + (m.vx || 0) * 0.3, m.c[2] + (m.vz || 0) * 0.3, Math.min(1, dm)); c.brake = dm < 0.8 && Math.hypot(p.vx - (m.vx || 0), p.vz - (m.vz || 0)) > 2; } }
      else if (p.gr && Math.hypot(p.x - m.p1[0], p.z - m.p1[1]) > Math.hypot(m.p0[0] - m.p1[0], m.p0[1] - m.p1[1]) - 0.5) { const ds = Math.hypot(m.c[0] - m.p0[0], m.c[2] - m.p0[1]), dp = Math.hypot(p.x - m.p0[0], p.z - m.p0[1]); if (ds < m.h[2] + 0.9) { go(m.c[0], m.c[2]); c.brake = false; } else if (dp < 2.2) { c.wx = c.wz = 0; c.brake = true; } else { go(m.p0[0] - m.mv.f[0] * 1.2, m.p0[1] - m.mv.f[2] * 1.2, 0.6); c.brake = sp > 5; } } }
    return c;
  }
  drive(p, dt) {
    let c; if (p.ai) c = this.ai(p, dt); else { const i = this.ctrl(p, dt), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); c = { wx: i.ax * cy + i.ay * sy, wz: i.ax * sy - i.ay * cy, jump: i.p.jump, brake: i.d.brake || i.d.sprint, item: i.p.act || i.p.fire || i.p.item }; }
    const a = p.gr ? 24 : 7; p.vx += c.wx * a * dt; p.vz += c.wz * a * dt; if (c.brake && p.gr) { const k = Math.max(0, 1 - 4.5 * dt); p.vx *= k; p.vz *= k; }
    const sp = Math.hypot(p.vx, p.vz), drag = sp > 19 ? 1.8 : 0.28; p.vx *= 1 - drag * dt; p.vz *= 1 - drag * dt;
    if (c.jump && p.gr) { p.vy = 8.5; p.gr = false; p.grT = 0; if (p.id === this.me) sfx('jump'); }
    if (c.item && p.item) { const k = p.item; p.item = null; if (k === 'turbo') { const d = Math.hypot(p.vx, p.vz) || 1, P = this.T.path[p.pi]; const fx = d > 2 ? p.vx / d : Math.sin(P.th), fz = d > 2 ? p.vz / d : -Math.cos(P.th); p.vx += fx * 13; p.vz += fz * 13; if (p.id === this.me) sfx('boost'); } else if (k === 'feather') { p.vy = 14; p.gr = false; p.grT = 0; if (p.id === this.me) sfx('jump2'); } else this.emit('shock', { x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1) }, p.id); }
  }
  step(p, h) {
    p.vy = Math.max(p.vy - 30 * h, -45); p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h; const gm = this.collide(p); if (gm) { p.x += gm.vx * h; p.z += gm.vz * h; }
    for (const q of this.players) { if (q === p || q.gone || q.dead > 0 || q.done) continue; const dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 4 * RAD * RAD && d2 > 1e-6) { const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, pen = (2 * RAD - d) * 0.5; p.x += nx * pen; p.y += ny * pen * 0.3; p.z += nz * pen; const rv = (p.vx - (q.vx || 0)) * nx + (p.vz - (q.vz || 0)) * nz; if (rv < 0) { p.vx -= rv * nx * 0.95; p.vz -= rv * nz * 0.95; if (p.id === this.me && rv < -2) { sfx('hit', 0.5); E.shake = 0.15; } } } }
  }
  update(dt) {
    const T = this.T, run = this.started && !this.over, t = this.t;
    for (const b of T.movers) { const m = b.mv, v = Math.sin(m.w * t + m.ph), dv = m.amp * m.w * Math.cos(m.w * t + m.ph); b.c[0] = b.c0[0] + m.f[0] * m.amp * v; b.c[2] = b.c0[2] + m.f[2] * m.amp * v; b.vx = m.f[0] * dv; b.vz = m.f[2] * dv; b.mesh.position.set(b.c[0], b.c[1], b.c[2]); }
    for (const it of T.items) { if (it.on > 0) { it.on -= dt; it.m.visible = it.on <= 0; } it.m.rotation.y += dt * 2; it.m.rotation.x += dt; }
    this.acc = Math.min(this.acc + dt, 0.1); const steps = Math.floor(this.acc * 120); this.acc -= steps / 120;
    for (const p of this.players) {
      if (p.gone) continue;
      if (p.local) {
        if (run && !p.done) {
          p.time = t; p.padT -= dt;
          if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) { const c = T.cps[p.cp]; p.x = c.x + (Math.random() - .5) * 2; p.y = c.y + RAD + 0.3; p.z = c.z; p.vx = Math.sin(c.th) * 3; p.vz = -Math.cos(c.th) * 3; p.vy = 0; p.pi = T.path.findIndex(q => q.s >= c.s); } }
          else {
            const P = this.prog(p); p.ps = P.s; p.grT = (p.grT || 0) - dt; p.gr = p.grT > 0; this.drive(p, dt); for (let i = 0; i < steps; i++) this.step(p, 1 / 120);
            for (let i = p.cp + 1; i < T.cps.length; i++) if (P.s >= T.cps[i].s && Math.hypot(p.x - T.cps[i].x, p.z - T.cps[i].z) < 7) { p.cp = i; if (p.id === this.me) { sfx('pick'); Hud.big('CHECKPOINT', 600); } }
            if (p.gr && p.padT <= 0) for (const q of T.pads) if (Math.abs((p.x - q.x) * Math.sin(q.th) - (p.z - q.z) * Math.cos(q.th)) < 1.3 && Math.abs(q.s - P.s) < 4 && Math.hypot(p.x - q.x, p.z - q.z) < 2.6) { p.padT = 0.7; if (q.k === 'J') { const fx = Math.sin(q.th), fz = -Math.cos(q.th), al = clamp(p.vx * fx + p.vz * fz, 13, 14), lat = clamp(p.vx * fz - p.vz * fx, -2, 2); p.vx = fx * al + fz * lat; p.vz = fz * al - fx * lat; p.vy = 13; p.gr = false; p.grT = 0; if (p.id === this.me) sfx('jump2'); } else { p.vx += Math.sin(q.th) * 13; p.vz -= Math.cos(q.th) * 13; if (p.id === this.me) sfx('boost'); } }
            T.items.forEach((it, i) => { if (it.on <= 0 && !p.item && Math.hypot(p.x - it.x, p.y - it.y, p.z - it.z) < 1.2) { p.item = ['turbo', 'shock', 'feather'][Math.floor(Math.random() * 3)]; this.emit('bx', { i }, p.id); if (p.id === this.me) sfx('pick'); } });
            if (p.y < P.y - 14 || p.y < T.minY - 16) { p.dead = 0.9; if (p.id === this.me) sfx('lose', 0.5); }
            if (P.s >= T.fin.s && Math.hypot(p.x - T.fin.x, p.z - T.fin.z) < 9) { p.done = true; this.emit('fin', { t: +t.toFixed(2) }, p.id); }
          }
        }
      } else { const s = this.interp(p.id); if (s) { p.x = s[0]; p.y = s[1]; p.z = s[2]; p.vx = s[3]; p.vz = s[4]; p.ps = s[5]; p.dead = s[6] & 1 ? 0.1 : 0; p.cp = s[6] >> 2; } }
      const m = p.m, ox = m.position.x, oz = m.position.z; m.visible = !(p.dead > 0); m.position.set(p.x, p.y, p.z); const dx = p.x - ox, dz = p.z - oz, mv = Math.hypot(dx, dz); if (mv > 1e-4 && mv < 3) m.rotateOnWorldAxis(new THREE.Vector3(dz / mv, 0, -dx / mv), mv / RAD);
      if (p.tr && mv > 0.08 && Math.random() < dt * 30) this.parts.emit(1, p.x, p.y - 0.3, p.z, { col: p.tr[Math.floor(Math.random() * p.tr.length)], speed: 0.5, life: 0.5, size: 0.2, hdr: 1 });
    }
    const me = this.mine, f = me && !me.gone ? me : this.players.find(p => !p.gone);
    if (f) { const P = T.path[clamp(f.pi + 2, 0, T.path.length - 1)]; this.yaw = lerpAng(this.yaw, P.th, 1 - Math.exp(-3.2 * dt)); const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const tx = f.x - sy * 8.5, ty = Math.max(f.y, P.y - 6) + 5.2, tz = f.z + cy * 8.5; this.cpos.set(damp(this.cpos.x, tx, 9, dt), damp(this.cpos.y, ty, 5, dt), damp(this.cpos.z, tz, 9, dt)); this.camera.position.copy(this.cpos); this.camera.lookAt(f.x + sy * 4, f.y + 0.6, f.z - cy * 4); this.env.focus(f.x, f.y, f.z); }
    this.parts.update(dt); this.tags(1.1, 70);
    if (me) {
      const ord = this.players.filter(p => !p.gone).slice().sort((a, b) => (b.done ? 1e6 - b.time : b.ps || 0) - (a.done ? 1e6 - a.time : a.ps || 0)), pos = ord.indexOf(me) + 1, IT = { turbo: '🚀 Turbo', shock: '💥 Shockwave', feather: '🪶 Feather' };
      Hud.set('tl', `<div class="hb"><div class="hbig">${this.fmtTime(me.done ? me.time : t)}</div><div class="small">${esc(this.def.n)} · ${Math.round(clamp((me.ps || 0) / T.fin.s, 0, 1) * 100)}% · place ${pos}/${ord.length}</div></div>`);
      Hud.set('bl', me.item ? `<span class="hb y" style="font-size:18px">${IT[me.item]}</span>` : '');
      Hud.set('tr', ord.slice(0, 6).map((p, i) => `<div class="kf" style="border-left:4px solid ${p.col}">${i + 1}. ${esc(p.name)}${p.done ? ' 🏁' : ''}</div>`).join('<br>'));
      if (me.done && !this.over) Hud.set('bot', '<span class="hb">Finished! Waiting for the others…</span>');
    }
  }
  onEvent(n, d, from) {
    const p = this.P[from];
    if (n === 'bx') { const it = this.T.items[d.i]; if (it) { it.on = 6; it.m.visible = false; this.parts.emit(12, it.x, it.y, it.z, { col: 0xffd23f, speed: 3, life: 0.4, size: 0.3, hdr: 1.5 }); } }
    else if (n === 'shock') { this.parts.emit(60, d.x, d.y, d.z, { col: 0x9adfff, speed: 12, life: 0.5, size: 0.5, hdr: 2 }); sfx('zap', 0.6); for (const q of this.locals) { if (q.id === from || q.dead > 0 || q.done) continue; const dx = q.x - d.x, dz = q.z - d.z, dd = Math.hypot(dx, dz, q.y - d.y); if (dd < 7) { const k = 15 * (1 - dd / 9); q.vx += dx / (dd || 1) * k; q.vz += dz / (dd || 1) * k; q.vy += 5; if (q.id === this.me) E.shake = 0.4; } } }
    else if (n === 'fin') { if (!p) return; p.done = true; p.time = d.t; if (from === this.me) { sfx('win'); Hud.big('FINISH!', 1200); } }
  }
  hostEvent(from, n, d) { if (!d || typeof d !== 'object') return false; if (n === 'fin') { if (this.fin[from] != null) return false; const t = clamp(+d.t || this.t, 8, CAP); this.fin[from] = t; if (!this.firstT) this.firstT = this.t; return { t }; } if (n === 'bx') return this.T.items[d.i] ? { i: d.i | 0 } : false; if (n === 'shock') return { x: +d.x || 0, y: +d.y || 0, z: +d.z || 0 }; return false; }
  hostUpdate() {
    const act = this.players.filter(p => !p.gone);
    if (act.every(p => this.fin[p.id] != null) || this.t > CAP || (this.firstT && this.t > this.firstT + 35)) this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.fin[p.id] != null ? 1e6 - this.fin[p.id] : (p.ps || 0), label: this.fin[p.id] != null ? this.fmtTime(this.fin[p.id]) : Math.round(clamp((p.ps || 0) / this.T.fin.s, 0, 0.99) * 100) + '%' }))).map(r => ({ ...r, v: this.fin[r.id] ?? null })));
  }
  getState(p) { return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.vx.toFixed(1), +p.vz.toFixed(1), +(p.ps || 0).toFixed(1), (p.dead > 0 ? 1 : 0) | (p.cp << 2)]; }
}
