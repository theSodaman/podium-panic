// Lava Leap — a two-minute obstacle course over lava. No bumping: everyone runs the same course as ghosts of each other.
import { GameBase, THREE, E, clamp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, sph, group, rng, Particles, damp, gridTex, noiseTex, checkerTex, TAU } from '../engine.js';
import { In, setLayout, emptyCtrl } from '../input.js';
import { newRunner, platStep, lavaMat } from './tp.js';
import { esc } from '../hud.js';

const CAP = 170, LAVA = -2.6, RL = 9;
export class Lava extends GameBase {
  static meta = { id: 'lava', name: 'Lava Leap', icon: '🌋', tag: 'obstacle dash', min: 1, best: 'lo', fmt: v => v.toFixed(2) + 's',
    blurb: 'Race the course without touching the lava: stepping stones, sliders, sweepers, a wall climb, rope swings and vanishing tiles.',
    how: ['Touch the lava and you restart from your last checkpoint flag.', 'Double-jump to save a bad leap. Push into the marked wall to climb it.', 'Jump at a glowing ring to grab the rope — every racer gets a rope of their own. Press jump again and you are launched to the next rope, then onto the platform.', 'First across the finish line wins — you cannot bump other racers.'],
    controls: { kbm: '<kbd>WASD</kbd> move · <kbd>Space</kbd> jump / double-jump / launch off a rope', pad: 'Left stick move · <kbd>A</kbd> jump / double-jump / launch off a rope', touch: 'Stick to move · JUMP' } };
  static config({ R }) { return { seed: R.int(1e9) }; }
  setup(cfg) {
    const s = this.scene, R = rng(cfg.seed); this.boxes = []; this.movers = []; this.blinks = []; this.cps = []; this.wp = []; this.bars = []; this.ropes = []; this.fin = {};
    this.env = makeEnv(s, 'cave', { shadow: 34, fogNear: 50, fogFar: 230, amb: 1.5 }); s.userData.bloom = 0.28;
    const stone = mat(0xffffff, { map: noiseTex('#6d6470', '#544c58', 900, 256, { c3: '#857a88' }), r: 0.85 }), metal = mat(0x56608a, { r: 0.35, m: 0.7 }), safe = mat(0x3a8f5a, { r: 0.6 });
    // B(x, topY, d, w, depth, material, thickness) -> box collider (d = distance down the course; world z = -d)
    const B = (x, top, d, w, dp, m = stone, th = 1, wpKind = 'run', extra = {}) => { const b = { x, y: top - th / 2, z: -d, hx: w / 2, hy: th / 2, hz: dp / 2, on: true, vx: 0, vy: 0, vz: 0, ...extra }; b.mesh = rbox(w, th, dp, m, x, b.y, -d, 0.14); s.add(b.mesh); this.boxes.push(b); if (wpKind) this.wp.push({ b, k: wpKind }); return b; };
    const CP = (b, d, y) => { const i = this.cps.length; this.cps.push({ x: b.x, y, z: -d, b }); const f = group(s, b.x + b.hx - 0.5, y, -d); f.add(cyl(0.05, 0.05, 2.4, metal, 0, 1.2, 0, 6)); const fl = box(0.9, 0.55, 0.04, glowMat(0x4ade80, 1.2), 0.48, 2.1, 0, 0); f.add(fl); b.mesh.material = safe; b.cp = i; };
    // 0 start
    CP(B(0, 0, 4, 10, 9, safe, 1.2), 3, 0);
    // 1 stepping stones
    [[0, 0], [2.4, 0.3], [-1.4, 0.6], [1.8, 0.3], [-2.4, 0.7], [0.4, 0.4], [2.8, 0.8], [-0.8, 0.5]].forEach(([x, y], i) => B(x, y, 11.2 + i * 4.2, 2.5, 2.5));
    CP(B(0, 0.4, 48, 8, 7), 47, 0.4);
    // 2 sliding platforms
    for (let i = 0; i < 4; i++) { const b = B(0, 0.4, 56.6 + i * 6.9, 3.4, 3.4, metal, 0.6, 'move'); b.mv = { ax: 'x', amp: 3.2, w: TAU / 5.2, ph: i * Math.PI * 0.55 }; this.movers.push(b); b.mesh.add(box(3.0, 0.08, 0.3, glowMat(0x35e0ff, 2), 0, 0.32, 0, 0)); }
    CP(B(0, 0.4, 86.1, 8, 8), 85.5, 0.4);
    // 3 sweepers
    B(0, 0.4, 105.6, 5.2, 31, stone, 1, 'sweep');
    [[97, 1.5], [106, -1.9], [115, 2.3]].forEach(([d, w], i) => { const g = group(s, 0, 0.4, -d); g.add(cyl(0.35, 0.45, 1.2, metal, 0, 0.6, 0, 12)); const bar = cyl(0.2, 0.2, 9.6, mat(0xffffff, { map: checkerTex('#ff3d3d', '#ffffff', 8, 64, { rep: [1, 6] }), r: 0.4 }), 0, 0.62, 0, 10); bar.rotation.z = Math.PI / 2; g.add(bar); this.bars.push({ g, d, w, ph: i * 1.3, len: 4.8 }); });
    CP(B(0, 0.4, 125.1, 8, 8), 123.5, 0.4);
    // 4 climbing wall (a tall block; its near face is climbable)
    const wall = B(0, 9, 133.6, 9, 9, stone, 12, 'climb'); wall.climb = true; const face = mesh(new THREE.PlaneGeometry(6, 8.4), mat(0xffffff, { map: gridTex('#3b4f7a', '#ffd23f', 6, 256, { rep: [1, 1.4], lw: 10 }), r: 0.7, e: 0x223366, ei: 0.4 }), 0, 4.7, -129.08, 2); s.add(face);
    for (let i = 0; i < 26; i++) s.add(sph(0.14, mat([0xff4d8d, 0x35e0ff, 0xffd23f, 0x4ade80][i % 4], { r: 0.5 }), (R() - 0.5) * 5.4, 0.9 + R() * 7.6, -129.02, 8));
    CP(wall, 133, 9); this.wallB = wall;
    // Each station is a gantry with a trapeze hanging from it. Racers are ghosts of each other, so every rider gets a rope of
    // their own in their own lane: the bright ropes are always yours to grab, however many people are swinging.
    const ropeM = glowMat(0xffe9a8, 0.92), gant = mat(0x8fa2d6, { r: 0.4, m: 0.5, e: 0x2a3f8a, ei: 0.9 }), n = this.players.length, mi = Math.max(0, this.players.findIndex(p => p.id === this.me)); this.lane = i => clamp((i - (n - 1) / 2) * 0.62, -2.4, 2.4); this.myLane = this.lane(mi);
    [142.7, 153.7, 164.7].forEach((d, i) => {
      const py = 9 + RL + 1.2, col = [0xff4d8d, 0x35e0ff, 0x4ade80][i]; s.add(box(13.4, 0.5, 0.7, gant, 0, py + 0.25, -d)); s.add(box(13.4, 0.1, 0.12, glowMat(col, 1.6), 0, py - 0.05, -d + 0.36, 0)); for (const x of [-1, 1]) { s.add(cyl(0.28, 0.36, py + 3.2, gant, x * 6.5, (py + LAVA) / 2 + 0.2, -d, 10)); s.add(box(0.1, py + 2, 0.1, glowMat(col, 1.4), x * 6.5, (py + LAVA) / 2 + 0.6, -d + 0.38, 0)); } const pl = new THREE.PointLight(0xdfe8ff, 90, 34); pl.position.set(0, py - 4, -d + 5); s.add(pl);
      const g = group(s, this.myLane, py, -d); g.add(cyl(0.085, 0.085, RL, ropeM, 0, -RL / 2, 0, 8, 0)); const bar = cyl(0.1, 0.1, 1.1, glowMat(0xffd23f, 2.2), 0, -RL, 0, 10, 0); bar.rotation.z = Math.PI / 2; g.add(bar);
      const ring = mesh(new THREE.TorusGeometry(1.25, 0.06, 8, 40), glowMat(0xffd23f, 1.5, { o: 0.55 }), 0, -RL, 0, 0); g.add(ring);
      this.ropes.push({ g, d, py, ph: i * 2.1, th: 0, ring }); this.wp.push({ k: 'swing', r: i });
    });
    this.dots = []; for (let i = 0; i < 11; i++) { const m = sph(0.2, glowMat(0x4ade80, 2.2, { o: 0.95 }), 0, 0, 0, 10, 0); m.visible = false; s.add(m); this.dots.push(m); }
    this.landB = B(0, 6, 178.5, 8, 9); CP(this.landB, 177.5, 6);
    // 6 blinking tiles
    for (let i = 0; i < 5; i++) { const m = mat(0x35e0ff, { e: 0x35e0ff, ei: 1.0, r: 0.3, o: 1 }); const b = B((i % 2 ? 1.2 : -1.2), 6, 186.8 + i * 5.2, 3.1, 3.1, m, 0.5, 'blink'); b.ph = i % 2 ? 1.9 : 0; this.blinks.push(b); }
    CP(B(0, 6, 214.5, 8, 7), 213.5, 6);
    // 7 lift, pushers, finish
    const lift = B(0, 6, 220.8, 3.6, 3.6, metal, 0.6, 'lift'); lift.mv = { ax: 'y', amp: 4, w: TAU / 6.5, ph: -Math.PI / 2, base: 4 }; this.movers.push(lift); this.lift = lift; lift.mesh.add(box(3.2, 0.08, 0.3, glowMat(0xffd23f, 2), 0, 0.32, 0, 0));
    B(0, 14, 231, 5, 16, stone, 1, 'push');
    this.pushers = [227.5, 233].map((d, i) => { const b = B(0, 16.2, d, 3, 1.8, mat(0xff5263, { r: 0.4, e: 0xff2030, ei: 0.5 }), 2.2, null); b.mv = { ax: 'x', amp: 6.5, w: TAU / 3.6, ph: i * 2.2 }; this.movers.push(b); return b; });
    const fin = B(0, 14, 244, 9, 10, safe, 1.2); this.finD = 241.5;
    const gate = group(s, 0, 14, -241.5); for (const x of [-3.6, 3.6]) gate.add(cyl(0.25, 0.25, 5, metal, x, 2.5, 0, 10)); gate.add(box(7.6, 1.1, 0.3, mat(0xffffff, { map: checkerTex('#ffffff', '#111111', 8, 64, { rep: [4, 0.6] }), r: 0.5 }), 0, 5, 0));
    for (const b of this.movers) b.base0 = { x: b.x, y: b.y };
    // lava + scenery
    this.lavaM = lavaMat(); const lv = mesh(new THREE.PlaneGeometry(700, 900), this.lavaM, 0, LAVA, -130, 0); lv.rotation.x = -Math.PI / 2; s.add(lv);
    for (let i = 0; i < 70; i++) { const side = i % 2 ? 1 : -1, d = R() * 270 - 10, h = 6 + R() * 30, r = 2 + R() * 5; const rk = mesh(new THREE.ConeGeometry(r, h, 6 + R.int(3)), mat(0x3a2a2e, { r: 0.95, flat: true }), side * (11 + R() * 50), LAVA + h / 2 - 1, -d, 1); s.add(rk); }
    for (let i = 0; i < 7; i++) { const l = new THREE.PointLight(0xff6a20, 60, 45); l.position.set(i % 2 ? 9 : -9, 1, -i * 40 - 10); s.add(l); }
    this.parts = new Particles(s, 900, true);
    this.players.forEach((p, i) => { const c = this.addChar(p, p.id === this.me ? {} : { ghost: 0.5 }); const b = p.b = newRunner(); b.x = (i - (this.players.length - 1) / 2) * 0.95; b.z = -1 - (i % 2) * 1.2; b.y = 0.01; b.face = Math.PI; p.cp = 0; p.dead = 0; p.rope = -1; p.th = 0; p.om = 0; p.rcd = 0; p.lane = this.lane(i); p.lt = 0; p.relQ = false; { const mine = p.id === this.me, rg = group(s), rm = mine ? glowMat(0xd8ffd0, 0.95) : glowMat(0xffe9a8, 0.8, { o: 0.28 }); rg.add(cyl(mine ? 0.085 : 0.05, mine ? 0.085 : 0.05, RL, rm, 0, -RL / 2, 0, 8, 0)); const hb = cyl(0.09, 0.09, 1.0, mine ? glowMat(0x4ade80, 2.4) : glowMat(0xffffff, 0.9, { o: 0.35 }), 0, -RL, 0, 10); hb.rotation.z = Math.PI / 2; rg.add(hb); rg.traverse(o => { o.castShadow = false; }); rg.visible = false; p.rm = rg; } p.done = false; p.time = 0; p.wi = 1; p.stuck = 0; p.tagPos = c.g.position; p.skill = 0.5 + R() * 0.5; p.hes = 0; p.fk = 0.7 + R() * 0.3; c.g.position.set(b.x, b.y, b.z); });
    this.discIdx = [5, 6, 7]; this.angleIdx = [3]; this.camera.fov = 58; this.cp3 = new THREE.Vector3(0, 6, 9);
    setLayout({ stick: true, buttons: [{ b: 'jump', t: 'JUMP' }] });
  }
  ropePos(r, th) { return [0, r.py - RL * Math.cos(th), -r.d - RL * Math.sin(th)]; }
  idleAt(r, t) { return 0.13 * Math.sin(0.9 * t + r.ph); }
  idleTh(r) { return this.idleAt(r, this.t); }
  // Letting go: allowed once the rope is level or ahead of its pivot and not falling back fast.
  canLaunch(p) { return p.th >= 0 && (p.om > 0.1 || p.th > 0.45); }
  // The launch is aimed: it lands the rider's hands on the next trapeze, or their feet on the far platform.
  launch(p) { const b = p.b, nx = this.ropes[p.rope + 1], lb = this.landB, ty = nx ? nx.py - RL + 0.3 - 1.75 : lb.y + lb.hy + 0.3, tz = nx ? -nx.d + 0.7 : lb.z + lb.hz - 2.8, dz = Math.max(2.5, b.z - tz), T = clamp(dz / 11, 0.55, 1.05); return { T, vz: -dz / T, vy: (ty - b.y + 15 * T * T) / T }; }
  progress(p) { return p.done ? 1e6 - p.time : -p.b.z + p.cp * 0.001; }
  world(dt) {
    const t = this.t;
    for (const b of this.movers) { const m = b.mv, v = Math.sin(m.w * t + m.ph), dv = m.amp * m.w * Math.cos(m.w * t + m.ph); if (m.ax === 'x') { b.x = b.base0.x + m.amp * v; b.vx = dv; } else { b.y = b.base0.y + (m.base || 0) + m.amp * v; b.vy = dv; } b.mesh.position.set(b.x, b.y, b.z); }
    for (const b of this.blinks) { const c = (t + b.ph) % 3.8; b.on = c < 2.3; const warn = c > 1.65 && c < 2.3; b.mesh.material.opacity = b.on ? (warn ? 0.55 + 0.45 * Math.sin(t * 30) : 1) : 0.12; b.mesh.material.transparent = !b.on || warn; b.mesh.material.emissiveIntensity = b.on ? 1 : 0.15; b.mesh.castShadow = b.on; b.left = b.on ? 2.3 - c : 0; b.until = b.on ? 0 : 3.8 - c; }
    for (const br of this.bars) { br.a = br.w * t + br.ph; br.g.rotation.y = br.a; }
    const mr = this.mine && !this.mine.gone ? this.mine.rope : -1; this.ropes.forEach((r, i) => { r.th = this.idleTh(r); r.g.rotation.x = r.th; r.g.visible = i !== mr; const k = 1 + 0.12 * Math.sin(this.rt * 5 + i); r.ring.scale.set(k, k, 1); });
    this.lavaM.uniforms.time.value = this.rt;
  }
  ai(p, dt) {
    const c = emptyCtrl(), b = p.b; if (p.rope >= 0) { c.ay = p.om >= 0 ? 1 : -1; p.rw = (p.rw || 0) + dt; if (p.rw > 0.25 + (1 - p.skill) * 1.2 && p.th > 0.1) { p.rw = 0; c.p.jump = true; p.wi = Math.max(p.wi, this.wp.findIndex(w => w.k === 'swing' && w.r === p.rope) + 1); } return c; }
    let w = this.wp[Math.min(p.wi, this.wp.length - 1)]; const tgt = () => w.k === 'swing' ? this.ropePos(this.ropes[w.r], this.idleTh(this.ropes[w.r])) : [w.b.x, w.b.y + w.b.hy, w.b.z];
    let [tx, ty, tz] = tgt(); const g = b.ground;
    if (w.b && g === w.b && w.k !== 'sweep' && w.k !== 'push' && w.k !== 'climb') { if (p.wi < this.wp.length - 1) { p.wi++; p.hes = 0.2 + (1.1 - p.skill) * Math.random() * 1.5; w = this.wp[p.wi];[tx, ty, tz] = tgt(); } }
    else if (w.b && (w.k === 'sweep' || w.k === 'push' || w.k === 'climb') && b.z < w.b.z - w.b.hz + 1.6 && b.y >= w.b.y + w.b.hy - 0.2) { p.wi++; w = this.wp[Math.min(p.wi, this.wp.length - 1)];[tx, ty, tz] = tgt(); }
    const last = p.wi >= this.wp.length - 1 && g === this.wp[this.wp.length - 1].b; if (last) { tz = -this.finD - 3; tx = p.lane; if (!p.fh) { p.fh = 1; p.hes = Math.random() * 0.7; } }
    if (p.hes > 0) { p.hes -= dt; return c; }
    let go = true; const pb = this.wp[Math.max(0, p.wi - 1)].b || this.wallB; let dz = b.z - tz;
    if (w.k === 'move' && g !== w.b) { const fx = w.b.x + w.b.vx * 0.45; go = Math.abs(fx - b.x) < 1.3 || !g; tx = g ? b.x : w.b.x; }
    if (w.k === 'blink' && g && g !== w.b) go = (w.b.on && w.b.left > 1.0) || (!w.b.on && w.b.until < 0.25);
    if (w.k === 'lift' && g !== w.b) go = !g || (Math.abs(w.b.y + w.b.hy - b.y) < 0.5 && w.b.vy > -0.5);
    if (g === this.lift && this.lift.y + this.lift.hy < 13.75) { c.ax = clamp(this.lift.x - b.x, -1, 1); c.ay = clamp(b.z - this.lift.z, -1, 1); return c; }
    if (w.k === 'push' || (g && g === w.b && w.k === 'push')) { tx = 0; tz = w.b.z - w.b.hz; for (const q of this.pushers) { const ahead = b.z - q.z; if (ahead > 0.9 && ahead < 3.4) { if (!((Math.abs(q.x) > 2.4 && q.x * q.vx > 0) || Math.abs(q.x) > 5.3)) go = false; } } }
    if (w.k === 'swing') { const r = this.ropes[w.r], h = this.ropePos(r, this.idleTh(r)), fut = this.ropePos(r, this.idleAt(r, this.t + 0.45)); tx = 0; tz = fut[2]; if (g) { const reach = b.z - fut[2]; go = reach < 7.6 && reach > 1.5 && Math.abs(b.z - (pb.z - pb.hz)) < 1.4; if (!go && b.z > pb.z - pb.hz + 0.9) { tz = pb.z - pb.hz + 0.5; go = true; c.ay = 0.6; c.ax = clamp(-b.x, -1, 1) * 0.5; return c; } if (go) c.p.jump = true; } else { if (b.vy < 1 && b.jumps < 2 && b.y < h[1] + 0.5) c.p.jump = true; } }
    if (!go) { if (g && g.vx) { /* ride */ } return c; }
    const dx = tx - b.x; dz = b.z - tz; const d = Math.hypot(dx, dz) || 1; c.ax = clamp(dx / Math.max(d, 0.6), -1, 1); c.ay = clamp(dz / Math.max(d, 0.6), -1, 1);
    if (w.k === 'climb') { c.ay = 1; c.ax = clamp(-b.x, -1, 1); }
    if (w.k === 'sweep' || g && g === w.b && w.k === 'sweep') { p.lane = p.lane || (Math.random() < 0.5 ? -1.6 : 1.6); c.ax = clamp((p.lane - b.x) * 0.8, -1, 1); c.ay = 1; for (const br of this.bars) { const a = br.a + br.w * 0.22, ex = Math.cos(a), ez = -Math.sin(a), rx = b.x, rz = b.z - 7 * 0.2 + br.d, along = clamp(rx * ex + rz * ez, -br.len, br.len), dist = Math.hypot(rx - ex * along, rz - ez * along); if (dist < 1.25 && g) c.p.jump = true; } }
    // jump when the ground ends ahead or the target is higher
    if (g && w.k !== 'climb' && w.k !== 'swing') { const ax = b.x + c.ax * 0.95, az = b.z - c.ay * 0.95; let under = false; for (const q of this.boxes) if (q.on && Math.abs(ax - q.x) < q.hx + 0.1 && Math.abs(az - q.z) < q.hz + 0.1 && q.y + q.hy <= b.y + 0.4 && q.y + q.hy > b.y - 1.3) { under = true; break; } if (!under && (Math.abs(c.ax) + Math.abs(c.ay) > 0.3)) c.p.jump = true; }
    if (!g && w.k !== 'swing' && b.vy < -2.5 && b.jumps < 2) { let under = false; for (const q of this.boxes) if (q.on && Math.abs(b.x - q.x) < q.hx && Math.abs(b.z - q.z) < q.hz && q.y + q.hy < b.y + 0.2) { under = true; break; } if (!under || b.y < ty - 0.3) c.p.jump = true; }
    if (!g && b.vy > 0) c.d.jump = true;
    if (last) { c.ax *= p.fk; c.ay *= p.fk; } // everyone sprints the last straight at their own pace, so finishes are not dead heats
    return c;
  }
  update(dt) {
    if (this.started && !this.over) this.world(dt); else this.lavaM.uniforms.time.value = this.rt;
    for (const p of this.players) {
      if (p.gone) continue; const b = p.b, ch = p.ch; let pose = null;
      if (p.local) {
        if (this.started && !this.over && !p.done) {
          p.time = this.t;
          if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) { const c = this.cps[p.cp]; b.x = c.x + (Math.random() - 0.5) * 2; b.y = c.y + 0.05; b.z = c.z; b.vx = b.vy = b.vz = b.kx = b.kz = 0; p.rope = -1; p.lt = 0; p.relQ = false; if (p.ai) { p.wi = Math.max(1, this.wp.findIndex(w => w.b === c.b) + 1); if (p.cp === 4) p.wi = this.wp.findIndex(w => w.k === 'swing'); } } }
          else {
            const c = this.ctrl(p, dt); p.rcd -= dt;
            if (p.rope >= 0) { // swinging: the rope pumps itself; JUMP launches you at the next rope (or the platform)
              const r = this.ropes[p.rope]; if (c.p.jump) p.relQ = true;
              p.om += (-(30 / RL) * Math.sin(p.th) + Math.sign(p.om || 1) * (c.ay > 0.2 ? 1.9 : 0.95) * Math.cos(p.th) + (p.relQ && p.om < 0.4 ? 5 : 0)) * dt; p.om *= 1 - 0.1 * dt; p.th = clamp(p.th + p.om * dt, -1.2, 1.2); if (Math.abs(p.th) >= 1.2) p.om = 0;
              p.oy = damp(p.oy || 0, 0, 11, dt); p.oz = damp(p.oz || 0, 0, 11, dt); const h = this.ropePos(r, p.th); b.x = damp(b.x, p.lane, 9, dt); b.y = h[1] - 1.75 + p.oy; b.z = h[2] + p.oz; b.vx = b.vy = b.vz = 0; b.face = Math.PI; b.ground = null; pose = 'swing';
              // a press is never wasted: it is held until the rope is swinging forward, then you let go with exactly the speed needed
              if (p.relQ && this.canLaunch(p)) { const L = this.launch(p); b.vz = L.vz; b.vy = L.vy; b.vx = 0; b.kx = b.kz = 0; b.jumps = 1; b.buf = 0; p.lz = L.vz; p.lt = L.T + 0.45; p.lastRope = p.rope; p.lastT = 0.9; p.rope = -1; p.rcd = 0.25; p.relQ = false; p.oy = p.oz = 0; if (p.id === this.me) sfx('whoosh'); }
            } else {
              let climbing = false; const wb = this.wallB;
              if (b.wall && c.ay > 0.3 && Math.abs(b.x) < 3.1 && b.z > wb.z + wb.hz && b.z < wb.z + wb.hz + 0.6 && b.y < wb.y + wb.hy) { climbing = true; b.vy = 5.2; b.vx = c.ax * 3; b.jumps = 0; pose = 'climb'; }
              // a launch from a rope keeps its speed through the air (steering only nudges it), so the arc is the one you were shown
              let cc = c, po = { speed: 7 }; if (p.lt > 0) { p.lt -= dt; if (b.ground) p.lt = 0; else { const v = Math.max(4, Math.abs(p.lz)); cc = { ...c, ax: c.ax * 7 / v, ay: 1 + 0.12 * c.ay }; po = { speed: v, nocut: true, dj: p.lt <= 0.45 }; } } // no double-jump while the aimed arc is still in flight, so mashing JUMP cannot throw you past the target
              const ev = platStep(b, climbing ? { ...c, p: {}, d: { jump: true } } : cc, dt, this.boxes, po); if (climbing) { b.vy = Math.max(b.vy, 5.2); b.face = Math.PI; }
              if (p.id === this.me && ev) sfx(ev === 'jump2' ? 'jump2' : ev);
              if (b.ground && b.ground.cp != null && b.ground.cp > p.cp) { p.cp = b.ground.cp; if (p.id === this.me) { sfx('pick'); Hud.big('CHECKPOINT', 700); } }
              // sweeper bars knock you sideways
              p.hcd = (p.hcd || 0) - dt; for (const br of this.bars) { const rx = b.x, rz = b.z + br.d, pr = Math.hypot(rx, rz); if (pr < 0.8 && b.y < 1.7 && b.y > -0.5) { const k = 0.8 / (pr || 1); b.x = (rx || 0.01) * k; b.z = rz * k - br.d; } if (b.y > 1.25 || b.y < 0.2 || p.hcd > 0) continue; const ex = Math.cos(br.a), ez = -Math.sin(br.a), al = clamp(rx * ex + rz * ez, -br.len, br.len), qx = rx - ex * al, qz = rz - ez * al, dd = Math.hypot(qx, qz); if (dd < 0.5) { const sgn = Math.sign(br.w) * Math.sign(al || 1); p.hcd = 0.7; b.kx = ez * sgn * 11 + ex * Math.sign(al || 1) * 5; b.kz = -ex * sgn * 11 + ez * Math.sign(al || 1) * 5; b.vy = 6; if (p.id === this.me) { sfx('hit'); E.shake = 0.4; } } }
              // grab a rope: the catch zone is a generous box around the trapeze (4 m short of it to 2 m past, well above and below),
              // so an early jump, a tapped jump or even running straight off the ledge still ends with the rope in your hands
              p.lastT = (p.lastT || 0) - dt;
              if (!b.ground && p.rcd <= 0) for (let i = 0; i < this.ropes.length; i++) {
                if (i === p.lastRope && p.lastT > 0) continue; const r = this.ropes[i], h = this.ropePos(r, r.th), hy = b.y + 1.75, dzb = b.z - h[2], dyh = hy - h[1];
                if (dzb > -2.2 && dzb < 4.2 && dyh > -3.4 && dyh < 5.5 && Math.abs(b.x - p.lane) < 3.4) {
                  p.rope = i; p.th = clamp(Math.atan2(-(b.z + r.d), Math.max(0.5, r.py - hy)), -1.1, 1.1); const hp = this.ropePos(r, p.th); p.oy = b.y - (hp[1] - 1.75); p.oz = b.z - hp[2];
                  p.om = Math.max(1.1, clamp((-b.vz * Math.cos(p.th) + b.vy * Math.sin(p.th)) / RL, -1.4, 1.5)); p.relQ = false; p.lt = 0; if (p.id === this.me) sfx('pick'); break;
                }
              }
              if (b.y < LAVA + 0.35) { p.dead = 0.9; this.emit('burn', { x: +b.x.toFixed(1), z: +b.z.toFixed(1) }, p.id); }
              if (b.z < -this.finD && b.y > 13.4) { p.done = true; this.emit('fin', { t: +this.t.toFixed(2) }, p.id); }
            }
          }
        }
        p.pose = pose; p.vis = p.dead <= 0;
      } else { const s = this.interp(p.id); if (s) { b.x = s[0]; b.y = s[1]; b.z = s[2]; b.face = s[3]; b.spd = s[4]; b.air = !!(s[5] & 1); p.pose = s[5] & 2 ? 'swing' : s[5] & 4 ? 'climb' : null; p.vis = !(s[5] & 8); p.cp = s[6]; p.rope = p.pose === 'swing' && s[7] >= 0 ? s[7] | 0 : -1; } }
      if (p.rope >= 0 && p.vis !== false && this.ropes[p.rope]) { const r = this.ropes[p.rope], hy = b.y + 1.75; p.rm.visible = true; p.rm.position.set(b.x, r.py, -r.d); p.rm.rotation.x = Math.atan2(-(b.z + r.d), r.py - hy); p.rm.scale.y = Math.hypot(b.z + r.d, r.py - hy) / RL; } else if (p.rm.visible) p.rm.visible = false;
      ch.g.visible = p.vis !== false; ch.g.position.set(b.x, b.y, b.z); ch.g.rotation.y = b.face; ch.anim(dt, { speed: p.done ? 0 : b.spd, air: b.air && !p.pose, pose: p.done ? 'cheer' : p.pose });
    }
    const me = this.mine, f = me && !me.gone ? me : this.players.find(p => !p.gone);
    if (f) { const b = f.b, rr = f.rope >= 0 ? this.ropes[f.rope] : null; // on a rope the camera holds still on the station so the swing and the next rope are easy to read
      if (rr) this.cp3.set(damp(this.cp3.x, b.x * 0.55, 6, dt), damp(this.cp3.y, rr.py - RL + 4.2, 4, dt), damp(this.cp3.z, -rr.d + 10.5, 5, dt)); else this.cp3.set(damp(this.cp3.x, b.x * 0.55, 6, dt), damp(this.cp3.y, b.y + 5.2, 4, dt), damp(this.cp3.z, b.z + (f.lt > 0 ? 11 : 9.5), 7, dt)); this.camera.position.copy(this.cp3); this.camera.lookAt(this.cp3.x * 0.9, this.cp3.y - 3.6, this.cp3.z - 11); this.env.focus(b.x, b.y, b.z - 8); }
    if (Math.random() < dt * 25) { const z = this.camera.position.z - Math.random() * 60; this.parts.emit(1, (Math.random() - .5) * 40, LAVA + 0.2, z, { col: 0xff7a20, speed: 0.5, vy: 2 + Math.random() * 3, life: 2, size: 0.25 }); }
    this.parts.update(dt); this.tags(2.1, 60);
    if (me) {
      const ord = this.players.filter(p => !p.gone).slice().sort((a, b) => this.progress(b) - this.progress(a)), pos = ord.indexOf(me) + 1;
      Hud.set('tl', `<div class="hb"><div class="hbig">${this.fmtTime(me.done ? me.time : this.t)}</div><div class="small">${Math.min(100, Math.max(0, Math.round(-me.b.z / this.finD * 100)))}% · place ${pos}/${ord.length}</div></div>`);
      Hud.set('tr', ord.slice(0, 6).map((p, i) => `<div class="kf" style="border-left:4px solid ${p.col}">${i + 1}. ${esc(p.name)}${p.done ? ' 🏁' : ''}</div>`).join('<br>'));
      let tip = ''; const jk = In.lastDevice === 'pad' ? '<kbd>A</kbd>' : In.lastDevice === 'touch' ? 'JUMP' : '<kbd>Space</kbd>';
      if (me.done) tip = this.over ? '' : '<span class="hb">Finished! Waiting for the others…</span>';
      else if (this.started && !this.over && me.dead <= 0) { if (me.rope >= 0) tip = me.relQ ? '<span class="hb y" style="font-size:19px">Letting go on the upswing…</span>' : `<span class="hb y" style="font-size:19px">Press ${jk} to launch to the ${me.rope < this.ropes.length - 1 ? 'next rope' : 'platform'}</span>`; else if (me.b.ground === this.wallB && me.b.z < this.wallB.z - 0.5) tip = `<span class="hb">Run and jump at the glowing ring to grab your rope · ${jk} again to launch</span>`; }
      Hud.set('bot', tip);
      // preview of the launch arc while it is safe to let go
      if (me.rope >= 0 && this.canLaunch(me)) { const L = this.launch(me), b = me.b; this.dots.forEach((m, i) => { const t = (i + 1) / this.dots.length * L.T; m.visible = true; m.position.set(b.x, b.y + 1 + L.vy * t - 15 * t * t, b.z + L.vz * t); }); } else if (this.dots[0].visible) for (const m of this.dots) m.visible = false;
    }
  }
  onEvent(n, d, from) {
    const p = this.P[from]; if (!p) return;
    if (n === 'burn') { this.parts.emit(24, +d.x || 0, LAVA + 0.4, +d.z || 0, { col: 0xff8a2a, speed: 5, life: 0.8, size: 0.45, vy: 4, grav: 8 }); if (from === this.me) { sfx('splash'); E.shake = 0.3; } }
    else if (n === 'fin') { p.done = true; p.time = d.t; if (from === this.me) { sfx('win'); Hud.big('FINISH!', 1200); } }
  }
  hostEvent(from, n, d) { if (!d || typeof d !== 'object') return false; if (n === 'fin') { if (this.fin[from] != null) return false; const t = clamp(+d.t || this.t, 20, CAP); this.fin[from] = t; if (!this.firstT) this.firstT = this.t; return { t }; } return n === 'burn'; }
  hostUpdate() {
    const act = this.players.filter(p => !p.gone);
    if (act.every(p => this.fin[p.id] != null) || this.t > CAP || (this.firstT && this.t > this.firstT + 40)) this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.fin[p.id] != null ? 1e6 - this.fin[p.id] : -p.b.z, label: this.fin[p.id] != null ? this.fmtTime(this.fin[p.id]) : Math.round(clamp(-p.b.z / this.finD, 0, 0.99) * 100) + '%' }))).map(r => ({ ...r, v: this.fin[r.id] ?? null })));
  }
  getState(p) { const b = p.b; return [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), +b.face.toFixed(2), +b.spd.toFixed(1), (b.air ? 1 : 0) | (p.pose === 'swing' ? 2 : 0) | (p.pose === 'climb' ? 4 : 0) | (p.dead > 0 ? 8 : 0), p.cp, p.rope]; }
}
