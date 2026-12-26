// Skyfall — the floor crumbles away for one minute. Double-jump, grab power-ups, shove rivals off. Last one up wins.
import { GameBase, THREE, E, clamp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, sph, cyl, group, rng, Particles, damp, RoundedBoxGeometry, TAU } from '../engine.js';
import { trailColors } from '../char.js';
import { setLayout, emptyCtrl } from '../input.js';
import { newRunner, platStep } from './tp.js';
import { esc } from '../hud.js';

const TS = 2.3, DUR = 60, CAP = 78;
const PU = { jet: { c: 0x35e0ff, n: 'Jetpack', t: 4.5 }, speed: { c: 0x4ade80, n: 'Speed boots', t: 7 }, punch: { c: 0xff4d8d, n: 'Mega punch', t: 10 } };
export class Floor extends GameBase {
  static meta = { id: 'floor', name: 'Skyfall', icon: '🧱', tag: 'the floor is leaving', min: 2,
    blurb: 'A floating arena with no edges and a floor that falls apart. Stay up for sixty seconds.',
    how: ['Tiles flash before they drop — some grow back early on.', 'Jump and double-jump across gaps. Jetpacks let you fly for a few seconds.', 'Punch rivals to knock them off: every knock-out is a bonus point.', 'By the one-minute mark the whole floor is gone. Last player in the air wins.'],
    controls: { kbm: '<kbd>WASD</kbd> move · <kbd>Space</kbd> jump / double-jump / fly · <kbd>Left mouse</kbd> or <kbd>E</kbd> punch', pad: 'Left stick move · <kbd>A</kbd> jump / fly · <kbd>X</kbd> or <kbd>RT</kbd> punch', touch: 'Stick to move · JUMP · PUNCH' } };
  static config({ R, n }) {
    const G = n <= 4 ? 9 : n <= 7 ? 11 : 13, N = G * G, c = (G - 1) / 2, ev = [];
    const order = [...Array(N).keys()].map(i => ({ i, k: Math.hypot(i % G - c, Math.floor(i / G) - c) * 0.55 + R() * G * 0.75 })).sort((a, b) => b.k - a.k).map(o => o.i);
    order.forEach((i, k) => { const t = 3 + Math.pow(k / N, 0.8) * (DUR - 5.5); ev.push([+t.toFixed(2), i, 0]); if (t < 34 && R() < 0.3) { const back = t + 5 + R() * 4; ev.push([+back.toFixed(2), i, 1]); ev.push([+(back + 6 + R() * (DUR - 10 - back)).toFixed(2), i, 0]); } });
    ev.sort((a, b) => a[0] - b[0]); for (const e of ev) if (e[0] > DUR - 1.5 && e[2] === 0) e[0] = +(DUR - 1.5 + R() * 1.4).toFixed(2);
    const pu = []; for (let t = 6; t < DUR - 2; t += t > 40 ? 2.2 : 4.5) pu.push([+(t + R()).toFixed(1), R.int(N), t > 38 ? (R() < 0.8 ? 'jet' : 'punch') : R.pick(['jet', 'speed', 'punch', 'jet'])]);
    const spawn = R.shuffle([...Array(N).keys()].filter(i => Math.hypot(i % G - c, Math.floor(i / G) - c) < c * 0.75)).slice(0, n);
    return { G, ev, pu, spawn };
  }
  setup(cfg) {
    const G = this.G = cfg.G, N = G * G, s = this.scene; this.ev = cfg.ev; this.ei = 0; this.pus = cfg.pu; this.pi = 0; this.items = {}; this.kos = {}; this.outT = {}; this.outN = 0;
    this.env = makeEnv(s, 'sunset', { shadow: 24, fogNear: 60, fogFar: 300 }); s.userData.bloom = 0.4;
    this.tiles = []; const off = (G - 1) / 2 * TS; this.boxes = [];
    const geo = new RoundedBoxGeometry(TS - 0.12, 0.6, TS - 0.12, 2, 0.1); const im = this.im = new THREE.InstancedMesh(geo, mat(0xffffff, { r: 0.45, m: 0.05 }), N); im.castShadow = true; im.receiveShadow = true; s.add(im);
    const pal = [0x7c5cff, 0x35e0ff, 0x4ade80, 0xffd23f, 0xff8a3d, 0xff4d8d]; this.M = new THREE.Matrix4(); this.col = new THREE.Color();
    for (let i = 0; i < N; i++) { const gx = i % G, gz = Math.floor(i / G), x = gx * TS - off, z = gz * TS - off, ring = Math.round(Math.max(Math.abs(gx - (G - 1) / 2), Math.abs(gz - (G - 1) / 2))); const b = { x, y: -0.3, z, hx: TS / 2 - 0.06, hy: 0.3, hz: TS / 2 - 0.06, on: true }; this.boxes.push(b); this.tiles.push({ b, st: 0, t: 0, y: 0, base: pal[ring % pal.length], x, z }); this.setTile(i, 0, 1, 0); }
    // clouds far below + distant floating rocks for depth
    const cm = mat(0xffffff, { r: 1, o: 0.85 }); const R = rng(5); for (let i = 0; i < 46; i++) { const c = sph(6 + R() * 9, cm, (R() - .5) * 220, -34 - R() * 12, (R() - .5) * 220, 10, 0); c.scale.y = 0.35; s.add(c); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = 60 + R() * 40; const rk = mesh(new THREE.DodecahedronGeometry(5 + R() * 6), mat(0x6a5a8a, { r: 0.9, flat: true }), Math.cos(a) * r, -6 + R() * 16, Math.sin(a) * r); rk.scale.y = 1.6; s.add(rk); }
    this.parts = new Particles(s, 1000, false);
    const sp = cfg.spawn;
    this.players.forEach((p, i) => { const c = this.addChar(p), t = this.tiles[sp[i % sp.length]]; const b = p.b = newRunner(); b.x = t.x; b.z = t.z; b.y = 0.01; p.out = false; p.pu = null; p.put = 0; p.fuel = 0; p.cd = 0; p.lastHit = null; p.lastHitT = -9; p.tagPos = c.g.position; p.ait = 0; p.aim = null; p.tr = trailColors(p.look); c.g.position.set(b.x, b.y, b.z); });
    this.camera.fov = 50; this.discIdx = [5, 6]; this.angleIdx = [3];
    setLayout({ stick: true, buttons: [{ b: 'jump', t: 'JUMP' }, { b: 'fire', t: 'PUNCH' }] });
    this.cp = new THREE.Vector3(0, 16, 16);
  }
  setTile(i, y, sc, flash) { const t = this.tiles[i]; this.M.makeScale(sc, sc, sc); this.M.setPosition(t.x, -0.3 + y, t.z); this.im.setMatrixAt(i, this.M); this.col.set(t.base); if (flash) this.col.lerp(new THREE.Color(0xff2a2a), flash); this.im.setColorAt(i, this.col); this.im.instanceMatrix.needsUpdate = true; if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true; }
  tileAt(x, z) { const off = (this.G - 1) / 2 * TS, gx = Math.round((x + off) / TS), gz = Math.round((z + off) / TS); return gx < 0 || gz < 0 || gx >= this.G || gz >= this.G ? null : this.tiles[gz * this.G + gx]; }
  ai(p, dt) {
    const c = emptyCtrl(), b = p.b, here = this.tileAt(b.x, b.z); p.ait -= dt;
    const safe = t => t && t.st === 0;
    if (!safe(p.aim) || p.ait <= 0 || (safe(here) && here === p.aim)) { p.ait = 0.6 + Math.random() * 1.2; let best = null, bs = 1e9; for (const t of this.tiles) { if (t.st !== 0) continue; const d = Math.hypot(t.x - b.x, t.z - b.z); const sc = d + Math.random() * 5 + Math.hypot(t.x, t.z) * 0.25 + (d < 0.5 ? 6 : 0); if (sc < bs) { bs = sc; best = t; } } p.aim = best; }
    if (p.aim) { const dx = p.aim.x - b.x, dz = p.aim.z - b.z, d = Math.hypot(dx, dz); if (d > 0.35) { c.ax = dx / d; c.ay = -dz / d; } const ahead = this.tileAt(b.x + c.ax * 1.3, b.z - c.ay * 1.3); if (b.ground && d > 1 && (!ahead || ahead.st >= 2)) c.p.jump = true; if (!b.ground && b.vy < -3 && b.jumps < 2 && (!here || here.st >= 2)) c.p.jump = true; }
    if (p.pu === 'jet') { c.d.jump = !safe(here) || b.y < 0.5 && !b.ground; if (!this.tiles.some(t => t.st === 0)) c.d.jump = b.y < 5; }
    for (const q of this.players) if (q !== p && !q.out && !q.gone && Math.hypot(q.b.x - b.x, q.b.z - b.z) < 1.5 && Math.abs(q.b.y - b.y) < 1.2 && Math.random() < dt * 2.5) { c.p.fire = true; b.face = Math.atan2(q.b.x - b.x, q.b.z - b.z); }
    return c;
  }
  update(dt) {
    const t = this.t;
    // deterministic tile schedule (shared by every client)
    while (this.ei < this.ev.length && this.ev[this.ei][0] - 1.3 <= t) { const [et, i, typ] = this.ev[this.ei++]; const T = this.tiles[i]; if (typ === 0) { if (T.st === 0) { T.st = 1; T.t = et; } } else if (T.st >= 2) { T.st = 4; T.t = t; T.y = -1.5; } }
    if (this.started && t >= DUR) for (const T of this.tiles) if (T.st === 0) { T.st = 1; T.t = t + 0.3; }
    this.tiles.forEach((T, i) => {
      if (T.st === 1) { const k = clamp(1 - (T.t - t) / 1.3, 0, 1); this.setTile(i, Math.sin(this.rt * 45) * 0.04 * k, 1, 0.3 + 0.6 * k * (0.5 + 0.5 * Math.sin(this.rt * 22))); if (t >= T.t) { T.st = 2; T.b.on = false; T.vy = 0; if (Math.hypot(T.x - this.camera.position.x, T.z - this.camera.position.z) < 30) sfx('crumble', 0.4); this.parts.emit(6, T.x, 0, T.z, { col: T.base, speed: 2, life: 0.7, grav: 9, size: 0.25, hdr: 1 }); } }
      else if (T.st === 2) { T.vy -= 26 * dt; T.y += T.vy * dt; this.setTile(i, T.y, 1, 0.5); if (T.y < -45) { T.st = 3; this.setTile(i, -500, 0.001, 0); } }
      else if (T.st === 4) { const k = clamp((t - T.t) / 0.6, 0, 1); T.y = (1 - k) * -1.5; this.setTile(i, T.y, 0.3 + 0.7 * k, 0); if (k >= 1) { T.st = 0; T.y = 0; T.b.on = true; this.setTile(i, 0, 1, 0); } }
    });
    if (this.isHost && this.started && !this.over) while (this.pi < this.pus.length && this.pus[this.pi][0] <= t) { const [, ti, type] = this.pus[this.pi]; let T = this.tiles[ti]; if (T.st !== 0) T = this.tiles.find(x => x.st === 0); if (T) this.cast('pu', { id: this.pi, i: this.tiles.indexOf(T), k: type }); this.pi++; }
    for (const id in this.items) { const it = this.items[id]; it.g.rotation.y += dt * 2.5; it.g.position.y = 1 + Math.sin(this.rt * 3 + it.i) * 0.15; const T = this.tiles[it.i]; if (T.st >= 2) { this.scene.remove(it.g); delete this.items[id]; continue; } for (const p of this.locals) if (!p.out && !it.req && Math.hypot(p.b.x - T.x, p.b.z - T.z) < 1.1 && p.b.y < 2) { it.req = true; this.emit('take', { id: +id }, p.id); } }
    for (const p of this.players) {
      if (p.gone) continue; const b = p.b, ch = p.ch;
      if (p.local && !p.out) {
        const c = this.started && !this.over ? this.ctrl(p, dt) : emptyCtrl(); if (p.put > 0) { p.put -= dt; if (p.put <= 0) p.pu = null; }
        const fly = p.pu === 'jet' && (c.d.jump || !b.ground) && p.put > 0;
        const ev = platStep(b, c, dt, this.boxes, { speed: p.pu === 'speed' ? 10.5 : 7.2, fly: fly && c.d.jump ? true : false });
        if (p.id === this.me && ev) sfx(ev === 'jump2' ? 'jump2' : ev);
        p.cd -= dt; if ((c.p.fire || c.p.act) && p.cd <= 0) { p.cd = 0.55; ch.punch(); this.emit('sw', { f: +b.face.toFixed(2) }, p.id); const fx = Math.sin(b.face), fz = Math.cos(b.face); for (const q of this.players) { if (q === p || q.out || q.gone) continue; const dx = q.b.x - b.x, dz = q.b.z - b.z, d = Math.hypot(dx, dz); if (d < 1.9 && Math.abs(q.b.y - b.y) < 1.5 && (dx * fx + dz * fz) / (d || 1) > 0.25) this.emit('hit', { to: q.id, x: +(dx / (d || 1)).toFixed(2), z: +(dz / (d || 1)).toFixed(2), pw: p.pu === 'punch' ? 2 : 1 }, p.id); } }
        if (b.y < -14) { p.out = true; this.emit('out', { by: this.t - p.lastHitT < 6 ? p.lastHit : null, y: 0 }, p.id); }
        p.flying = fly && c.d.jump;
      } else if (!p.local) { const s = this.interp(p.id); if (s) { b.x = s[0]; b.y = s[1]; b.z = s[2]; b.face = s[3]; b.spd = s[4]; b.air = !!(s[5] & 1); p.flying = !!(s[5] & 2); } }
      ch.g.visible = !p.out; ch.g.position.set(b.x, b.y, b.z); ch.g.rotation.y = damp(ch.g.rotation.y, b.face, 18, dt) + 0; if (Math.abs(ch.g.rotation.y - b.face) > Math.PI) ch.g.rotation.y = b.face;
      ch.anim(dt, { speed: b.spd, air: b.air, fly: p.flying });
      if (!p.out && p.flying && Math.random() < dt * 60) this.parts.emit(1, b.x, b.y + 0.5, b.z, { col: 0xff9a2a, speed: 1, life: 0.4, size: 0.3, vy: -5, hdr: 2 });
      if (!p.out && p.tr && b.spd > 3 && !b.air && Math.random() < dt * 20) this.parts.emit(1, b.x, b.y + 0.15, b.z, { col: p.tr[Math.floor(Math.random() * p.tr.length)], speed: 0.6, life: 0.5, size: 0.18, hdr: 1 });
    }
    const me = this.mine, f = me && !me.out && !me.gone ? me : this.players.find(p => !p.out && !p.gone);
    const tx = f ? f.b.x : 0, ty = f ? Math.max(f.b.y, -3) : 0, tz = f ? f.b.z : 0; this.cp.set(damp(this.cp.x, tx * 0.75, 5, dt), damp(this.cp.y, ty + 13.5, 5, dt), damp(this.cp.z, tz * 0.75 + 12.5, 5, dt)); this.camera.position.copy(this.cp); this.camera.lookAt(this.cp.x, this.cp.y - 13.5 + 0.8, this.cp.z - 12.5);
    this.env.focus(0, 0, 0); this.parts.update(dt); this.tags(2.1, 70);
    const left = Math.max(0, DUR - t), alive = this.players.filter(p => !p.out && !p.gone).length;
    Hud.set('top', `<div class="hb"><span class="hbig ${left < 10 ? 'rd' : ''}">${t >= DUR ? 'NO FLOOR!' : left.toFixed(1)}</span><div class="small">${alive} still up</div></div>`);
    if (me) Hud.set('bl', me.out ? '<span class="hb">You fell — watching the rest</span>' : me.pu ? `<span class="hb" style="border-color:#${PU[me.pu].c.toString(16)}">${PU[me.pu].n} ${Math.max(0, me.put).toFixed(1)}s</span>` : '');
    Hud.set('tr', Object.keys(this.kos).length ? this.players.filter(p => this.kos[p.id]).map(p => `<div class="kf">${esc(p.name)} 💥 ${this.kos[p.id]}</div>`).join('<br>') : '');
  }
  onEvent(n, d, from) {
    const p = this.P[from];
    if (n === 'pu') { const T = this.tiles[d.i]; if (!T || !PU[d.k]) return; const g = group(this.scene, T.x, 1, T.z); g.add(mesh(new THREE.OctahedronGeometry(0.42), mat(PU[d.k].c, { e: PU[d.k].c, ei: 1.5, r: 0.2 }))); g.add(mesh(new THREE.TorusGeometry(0.6, 0.04, 6, 24), glowMat(PU[d.k].c, 2.5), 0, 0, 0, 0)); this.items[d.id] = { g, i: d.i, k: d.k }; }
    else if (n === 'took') { const it = this.items[d.id]; if (it) { this.scene.remove(it.g); delete this.items[d.id]; const q = this.P[d.by]; if (q) { q.pu = it.k; q.put = PU[it.k].t; this.parts.emit(16, q.b.x, q.b.y + 1, q.b.z, { col: PU[it.k].c, speed: 3, life: 0.6, size: 0.3 }); if (q.id === this.me) { sfx('pick'); Hud.big(PU[it.k].n + '!', 900); } } } }
    else if (n === 'sw') { if (p && !p.local) { p.ch.punch(); } if (p && Math.hypot(p.b.x - this.camera.position.x, p.b.z - this.camera.position.z) < 40) sfx('whoosh', 0.3); }
    else if (n === 'hit') { const q = this.P[d.to]; if (!q || !p) return; this.parts.emit(10, q.b.x, q.b.y + 1, q.b.z, { col: 0xffffff, speed: 4, life: 0.35, size: 0.3 }); if (q.local && !q.out) { const pw = d.pw === 2 ? 20 : 12.5; q.b.kx = clamp(+d.x || 0, -1, 1) * pw; q.b.kz = clamp(+d.z || 0, -1, 1) * pw; q.b.vy = Math.max(q.b.vy, 5.5); q.lastHit = from; q.lastHitT = this.t; if (q.id === this.me) { sfx('hit'); E.shake = 0.35; } } }
    else if (n === 'out') { if (!p) return; p.out = true; p.ch.g.visible = false; if (d.by && this.P[d.by]) { this.kos[d.by] = (this.kos[d.by] || 0) + 1; if (d.by === this.me) { Hud.big('KNOCK-OUT!', 900); sfx('ko'); } } if (from === this.me) { sfx('lose'); } }
  }
  hostEvent(from, n, d) {
    if (!d || typeof d !== 'object') return false;
    if (n === 'take') { const it = this.items[d.id]; if (!it || it.taken) return false; it.taken = true; this.ctx.cast('took', { id: d.id, by: from }); return false; }
    if (n === 'out') { if (this.outT[from] != null) return false; this.outT[from] = this.t + (this.outN++) * 1e-4; return { by: d.by && this.P[d.by] && d.by !== from ? d.by : null }; }
    if (n === 'hit') return this.P[d.to] ? d : false;
    return n === 'sw';
  }
  onLeave(p) { p.out = true; if (this.isHost && this.outT[p.id] == null) this.outT[p.id] = this.t; }
  hostUpdate() {
    const act = this.players.filter(p => !p.gone), up = act.filter(p => this.outT[p.id] == null);
    if (up.length <= (act.length > 1 ? 1 : 0) || this.t > CAP) { if (!this.endT) this.endT = this.t + (this.t > CAP ? 0 : 1.2); if (this.t >= this.endT) { const surv = id => this.outT[id] ?? 999; this.end(this.rankBy(act.map(p => ({ id: p.id, v: surv(p.id), label: (this.outT[p.id] == null ? 'Survived' : this.outT[p.id].toFixed(1) + 's') + (this.kos[p.id] ? ` · ${this.kos[p.id]} KO` : ''), bonus: this.kos[p.id] || 0 })))); } }
  }
  getState(p) { const b = p.b; return p.out ? null : [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), +b.face.toFixed(2), +b.spd.toFixed(1), (b.air ? 1 : 0) | (p.flying ? 2 : 0), 0]; }
}
