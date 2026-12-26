// Tenth Frame — bowling with 10th-frame rules: up to three balls, strikes and spares earn the extras.
import { GameBase, THREE, E, clamp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, group, ctex, damp, Particles, TAU } from '../engine.js';
import { makeBall, Character } from '../char.js';
import { setLayout } from '../input.js';
import { mkSim, stepSim, runSim, downMask, bits, PINS, LANE_W, HEAD, RB } from './bowlsim.js';
import { esc } from '../hud.js';

const mark = (balls) => balls.map((c, i) => (i === 0 && c === 10) || (i > 0 && c === 10 && (balls[i - 1] === 10 || (i === 2 && balls[0] + balls[1] === 10))) ? 'X' : i === 1 && balls[0] < 10 && balls[0] + c === 10 ? '/' : i === 2 && balls[0] === 10 && balls[1] < 10 && balls[1] + c === 10 ? '/' : c === 0 ? '–' : c);
export class Bowl extends GameBase {
  static meta = { id: 'bowl', name: 'Tenth Frame', icon: '🎳', tag: 'bowling', min: 1, best: 'hi',
    blurb: 'One frame, tenth-frame rules. Strike or spare and you earn your bonus balls — a perfect frame is 30.',
    how: ['Slide left or right to line up, then press to start your throw.', 'Stop the accuracy marker in the green — off-centre sends the ball wide.', 'Stop the power bar near the top. Too much power and the ball gets wild.', 'Aim just beside the head pin: the “pocket” is where strikes come from.'],
    controls: { kbm: '<kbd>A</kbd>/<kbd>D</kbd> line up · <kbd>Space</kbd> or click — lock position, stop accuracy, stop power', pad: 'Left stick line up · <kbd>A</kbd> — lock position, stop accuracy, stop power', touch: 'Stick to line up · BOWL — lock position, stop accuracy, stop power' } };
  static config() { return {}; }
  setup() {
    const s = this.scene; this.env = makeEnv(s, 'arena', { shadow: 8, fogNear: 30, fogFar: 90, amb: 0.9 }); s.userData.bloom = 0.5; this.sc = {}; this.done = {};
    const wood = ctex(256, 1024, (g, w, h) => { for (let i = 0; i < 12; i++) { const v = 150 + (i * 53 % 40); g.fillStyle = `rgb(${v + 60},${v + 10},${v - 60})`; g.fillRect(i * w / 12, 0, w / 12 + 1, h); g.fillStyle = 'rgba(60,30,0,.25)'; g.fillRect(i * w / 12, 0, 1.5, h); } g.fillStyle = 'rgba(40,20,0,.7)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w * (0.2 + i * 0.1), h * 0.82); g.lineTo(w * (0.2 + i * 0.1) - 5, h * 0.82 + 22); g.lineTo(w * (0.2 + i * 0.1) + 5, h * 0.82 + 22); g.fill(); } });
    const laneM = mat(0xffffff, { map: wood, r: 0.12, cc: 1, ccr: 0.05 }), dark = mat(0x14162a, { r: 0.4, m: 0.3 });
    for (let k = -2; k <= 2; k++) { const x = k * 1.7; const ln = mesh(new THREE.PlaneGeometry(LANE_W * 2, 24.5), laneM, x, 0, -8.25, 2); ln.rotation.x = -Math.PI / 2; s.add(ln); for (const sx of [-1, 1]) s.add(box(0.22, 0.1, 21, dark, x + sx * (LANE_W + 0.12), -0.06, -9.8)); s.add(box(0.3, 0.3, 24.5, mat(0x23264a, { r: 0.4 }), x + 0.85, 0.02, -8.25)); s.add(box(1.5, 1.0, 0.4, mat(0x1b1e40, { r: 0.4 }), x, 1.75, -17.9)); s.add(box(1.4, 0.07, 0.42, glowMat([0xff4d8d, 0x35e0ff, 0xffd23f, 0x4ade80, 0x7c5cff][k + 2], 1.6), x, 1.22, -17.89, 0)); s.add(box(1.5, 1.2, 0.2, dark, x, 0.6, -20.2)); }
    s.add(box(12, 4, 0.3, mat(0x10122a, { r: 0.6 }), 0, 2, -20.6)); s.add(box(12, 0.2, 30, mat(0x0c0e22, { r: 0.8 }), 0, 4.4, -8)); const fl = mesh(new THREE.PlaneGeometry(14, 10), mat(0x2a1f3a, { r: 0.35 }), 0, -0.001, 8, 2); fl.rotation.x = -Math.PI / 2; s.add(fl);
    for (let i = 0; i < 6; i++) { s.add(box(0.12, 0.05, 3, glowMat(i % 2 ? 0xff4d8d : 0x35e0ff, 2.4), -4.4, 4.2, -2 - i * 3.2, 0)); s.add(box(0.12, 0.05, 3, glowMat(i % 2 ? 0x35e0ff : 0xff4d8d, 2.4), 4.4, 4.2, -2 - i * 3.2, 0)); }
    const pl = new THREE.PointLight(0xfff0d8, 26, 9); pl.position.set(0, 2.2, -18.3); s.add(pl); const sl = new THREE.PointLight(0xffe8c8, 20, 14); sl.position.set(0, 3, -3); s.add(sl);
    const prof = [[0, 0], [0.03, 0], [0.055, 0.06], [0.06, 0.11], [0.046, 0.2], [0.025, 0.27], [0.033, 0.33], [0.02, 0.375], [0, 0.38]].map(p => new THREE.Vector2(p[0], p[1])); const pg = new THREE.LatheGeometry(prof, 16), pm = mat(0xffffff, { r: 0.25, cc: 1 });
    this.pm = PINS.map(([x, z]) => { const g = group(s, x, 0, z); const m = mesh(pg, pm); g.add(m); const st = cyl(0.027, 0.03, 0.03, mat(0xe8413c, { r: 0.4 }), 0, 0.285, 0, 12, 0); g.add(st); return g; });
    this.ball = makeBall(this.mine ? this.mine.look : this.players[0].look, RB); s.add(this.ball);
    if (this.mine) { this.ch = new Character(this.mine.look); this.ch.g.position.set(-0.95, 0, 0.3); this.ch.g.rotation.y = Math.PI; s.add(this.ch.g); }
    this.parts = new Particles(s, 300, false);
    for (const p of this.players) { p.balls = []; p.mask = 1023; p.ph = 'pos'; p.pt = 0; p.x = 0; p.acc = 0; p.pow = 0; p.sim = null; p.fin = false; p.botAt = 3.5 + Math.random() * 3; p.skill = 0.35 + Math.random() * 0.6; this.sc[p.id] = { b: [], t: 0 }; }
    this.camera.fov = 46; this.camera.position.set(0, 1.5, 3.4); this.cl = new THREE.Vector3(0, 0.3, -10); this.camera.lookAt(this.cl);
    setLayout({ stick: true, buttons: [{ b: 'jump', t: 'BOWL' }] }); this.rack(1023);
  }
  rack(mask) { this.pm.forEach((g, i) => { g.visible = !!(mask >> i & 1); g.position.set(PINS[i][0], 0, PINS[i][1]); g.rotation.set(0, 0, 0); }); }
  throwParams(p) { const over = Math.max(0, p.pow - 0.9) * 10; return { x: p.x, ang: -p.acc * 0.034 + (Math.random() - 0.5) * 0.03 * over, spd: 6.4 + 4.6 * p.pow }; }
  after(p, mask) { // apply tenth-frame rules after a ball
    const c = bits(mask & p.mask), b = p.balls; b.push(c); p.mask &= ~mask; const n = b.length; let fin = false, fresh = false;
    if (n === 1) { if (c === 10) fresh = true; } else if (n === 2) { if (b[0] === 10) { if (c === 10) fresh = true; } else if (b[0] + c === 10) fresh = true; else fin = true; } else fin = true;
    if (fresh) p.mask = 1023; p.fin = fin; this.emit('roll', { b: b.slice(), fin }, p.id);
    if (p.id === this.me) { const m = mark(b)[n - 1]; Hud.big(m === 'X' ? 'STRIKE!' : m === '/' ? 'SPARE!' : c === 0 ? 'MISS' : c + ' PINS', 1300); sfx(m === 'X' || m === '/' ? 'win' : c ? 'ok' : 'wrong'); if (m === 'X') this.parts.emit(60, 0, 1, -HEAD - 0.4, { col: 0xffd23f, speed: 4, life: 1.2, grav: 5, size: 0.12, hdr: 1 }); }
  }
  update(dt) {
    const run = this.started && !this.over;
    for (const p of this.locals) {
      if (!run || p.fin || p.gone) continue;
      if (p.ai) { p.botAt -= dt; if (p.botAt <= 0) { p.botAt = 6 + Math.random() * 3; const err = (1.15 - p.skill); p.x = clamp(0.07 * (Math.random() < 0.5 ? -1 : 1) + (Math.random() - 0.5) * 0.5 * err, -0.42, 0.42); p.acc = (Math.random() - 0.5) * 1.6 * err; p.pow = 0.5 + Math.random() * 0.45; const q = this.throwParams(p); this.after(p, downMask(runSim(mkSim(q.x, q.ang, q.spd, p.mask)))); } continue; }
      const c = this.ctrl(p, dt), press = c.p.jump || c.p.fire || c.p.act; p.pt += dt;
      if (p.ph === 'pos') { p.x = clamp(p.x + c.ax * dt * 0.55, -0.44, 0.44); if (press || p.pt > 9) { p.ph = 'acc'; p.pt = 0; sfx('click'); } }
      else if (p.ph === 'acc') { p.acc = Math.sin(p.pt * (2.7 + p.balls.length * 0.45)); if (press || p.pt > 7) { p.ph = 'pow'; p.pt = 0; sfx('click'); } }
      else if (p.ph === 'pow') { p.pow = 0.5 - 0.5 * Math.cos(p.pt * 3.6); if (press || p.pt > 7) { const q = this.throwParams(p); p.sim = mkSim(q.x, q.ang, q.spd, p.mask); p.ph = 'roll'; p.pt = 0; sfx('roll'); if (this.ch) this.ch.punch(); } }
      else if (p.ph === 'roll') { const S = p.sim, h0 = S.hits; let n = Math.max(1, Math.round(dt * 240)); while (n-- > 0) stepSim(S, 1 / 240); if (S.hits > h0) { sfx('pin', Math.min(1, 0.4 + (S.hits - h0) * 0.2)); E.shake = Math.max(E.shake, 0.06); } if (S.done) { p.ph = 'show'; p.pt = 0; this.after(p, downMask(S)); } }
      else if (p.ph === 'show') { if (p.pt > 1.7) { p.ph = 'pos'; p.pt = 0; p.sim = null; this.rack(p.mask); } }
    }
    const me = this.mine;
    if (me && !me.ai) {
      const S = me.sim, b = this.ball;
      if (S) { b.visible = !S.ball.out; b.position.set(S.ball.x, RB - (S.ball.gutter ? 0.07 : 0), S.ball.z); b.rotation.x -= Math.hypot(S.ball.vx, S.ball.vz) * dt / RB; S.pins.forEach((q, i) => { const g = this.pm[i]; if (!q.on) return; g.visible = true; g.position.set(q.x, q.down ? q.fall * 0.055 : 0, q.z); if (q.down) { const a = q.fall * Math.PI / 2; g.rotation.set(a * -q.fz * -1, q.spin * 0.2, a * -q.fx); } }); }
      else { b.visible = !me.fin; b.position.set(me.x, RB, 0.35); }
      const roll = S && me.ph !== 'pos'; let cp, cl;
      if (roll && S.ball.z < -13.2 || me.ph === 'show') { cp = [0.5, 1.15, -15.6]; cl = [0, 0.15, -18.7]; } else if (roll) { cp = [S.ball.x * 0.5, 1.0, S.ball.z + 2.9]; cl = [S.ball.x * 0.6, 0.2, S.ball.z - 6]; } else { cp = [me.x * 0.7, 1.45, 3.3]; cl = [me.x * 0.3, 0.25, -11]; }
      const k = me.ph === 'show' || (roll && S.ball.z < -13.2) ? 5 : 9; this.camera.position.set(damp(this.camera.position.x, cp[0], k, dt), damp(this.camera.position.y, cp[1], k, dt), damp(this.camera.position.z, cp[2], k, dt)); this.cl.set(damp(this.cl.x, cl[0], k, dt), damp(this.cl.y, cl[1], k, dt), damp(this.cl.z, cl[2], k, dt)); this.camera.lookAt(this.cl);
      if (this.ch) { this.ch.g.position.x = me.x - 0.95; this.ch.anim(dt, { speed: 0, pose: me.fin ? 'cheer' : null }); }
      let m = '';
      if (run && !me.fin) { if (me.ph === 'pos') m = `<div class="hb">Line up, then press to throw</div>`; else if (me.ph === 'acc') m = `<div class="small" style="margin-bottom:4px">ACCURACY</div><div class="meter"><div class="z" style="left:0;right:0"></div><div class="mk" style="left:${50 + me.acc * 50}%"></div></div>`; else if (me.ph === 'pow') m = `<div class="small" style="margin-bottom:4px">POWER</div><div class="meter"><div class="pw" style="width:${me.pow * 100}%"></div><div class="mk" style="left:${me.pow * 100}%"></div></div>`; }
      else if (me.fin && !this.over) m = '<span class="hb">Frame complete — waiting for the others</span>';
      Hud.set('bot', m);
      const mk = mark(me.balls); Hud.set('tl', `<div class="hb"><div class="row" style="gap:6px">${[0, 1, 2].map(i => `<div style="width:38px;height:38px;border:2px solid rgba(255,255,255,.6);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:20px">${mk[i] ?? ''}</div>`).join('')}<div class="hbig" style="margin-left:8px">${me.balls.reduce((a, c) => a + c, 0)}</div></div></div>`);
    } else { this.camera.position.set(0.5, 1.15, -15.6); this.camera.lookAt(0, 0.15, -18.7); }
    this.parts.update(dt); this.env.focus(0, 0, -10);
    Hud.set('tr', this.players.filter(p => !p.gone).slice().sort((a, b) => this.sc[b.id].t - this.sc[a.id].t).map(p => `<div class="kf" style="border-left:4px solid ${p.col}">${esc(p.name)} · ${mark(this.sc[p.id].b).join(' ') || '…'} · <b>${this.sc[p.id].t}</b>${this.done[p.id] ? ' ✓' : ''}</div>`).join('<br>'));
  }
  onEvent(n, d, from) { if (n === 'roll' && this.sc[from]) { this.sc[from] = { b: d.b, t: d.b.reduce((a, c) => a + c, 0) }; if (d.fin) this.done[from] = true; } }
  hostEvent(from, n, d) { if (n !== 'roll' || !d || !Array.isArray(d.b) || d.b.length < 1 || d.b.length > 3 || this.done[from]) return false; const b = d.b.map(c => clamp(c | 0, 0, 10)); if (b.length === 2 && b[0] < 10 && b[0] + b[1] > 10) return false; if (b.length === 3 && b[0] < 10 && b[0] + b[1] !== 10) return false; return { b, fin: !!d.fin || b.length === 3 }; }
  onLeave(p) { this.done[p.id] = true; }
  hostUpdate() { const act = this.players.filter(p => !p.gone); if (act.every(p => this.done[p.id]) || this.t > 110) { if (!this.endT) this.endT = this.t + 1.6; if (this.t >= this.endT) this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.sc[p.id].t, label: this.sc[p.id].t + ' pins (' + (mark(this.sc[p.id].b).join(' ') || '–') + ')' })))); } }
}
