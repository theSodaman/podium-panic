// Shootout Showdown — hockey penalty shots. Everyone takes three shots and faces three in goal. Goals and saves both score.
import { GameBase, THREE, E, clamp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, sph, group, ctex, gridTex, damp, rng, Particles, instBoxes, TAU } from '../engine.js';
import { Character } from '../char.js';
import { setLayout, emptyCtrl } from '../input.js';
import { esc } from '../hud.js';

const GW = 1.9, GH = 1.45, SZ = 8, AIM_T = 7;
export class Hockey extends GameBase {
  static meta = { id: 'hockey', name: 'Shootout Showdown', icon: '🏒', tag: 'hockey shootout', min: 2,
    blurb: 'Every player for themselves: three shots each, and three shots to stop in goal. A goal is a point. A save is a point.',
    how: ['Shooting: move the target, hold to charge, release to fire. More power is faster but less accurate.', 'In goal: slide left and right. Lunge to stretch sideways, or raise your glove to cover the top of the net.', 'You can’t cover everything — read the shooter and commit.'],
    controls: { kbm: 'Shooter: <kbd>WASD</kbd> aim · hold <kbd>Space</kbd> then release to shoot — Goalie: <kbd>A</kbd>/<kbd>D</kbd> slide · <kbd>Space</kbd> glove up · <kbd>E</kbd> or click to lunge', pad: 'Shooter: stick aim · hold <kbd>A</kbd>, release to shoot — Goalie: stick slide · <kbd>A</kbd> glove up · <kbd>X</kbd> lunge', touch: 'Shooter: stick aim · hold SHOOT, release — Goalie: stick slide · GLOVE · LUNGE' } };
  static config({ players, R }) { return { order: R.shuffle(players.map(p => p.id)) }; }
  setup(cfg) {
    this.order = cfg.order.filter(id => this.P[id]); this.sc = {}; for (const p of this.players) this.sc[p.id] = { g: 0, s: 0 };
    this.turn = -1; this.shotN = 0; this.ph = 'intro'; this.pt = 0; this.sh = null; this.gl = null; this.puck = null; this.hph = 'intro'; this.ht = 1.5; this.hturn = -1; this.hshot = 0;
    const s = this.scene; this.env = makeEnv(s, 'arena', { shadow: 14, fogNear: 40, fogFar: 140, amb: 1.2, envI: 1 }); s.userData.bloom = 0.35;
    const ice = ctex(512, 512, (g, w, h) => { g.fillStyle = '#eef6ff'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(160,200,235,.35)'; for (let i = 0; i < 60; i++) { g.lineWidth = 1 + (i % 3); g.beginPath(); const x = (i * 97) % w, y = (i * 53) % h; g.moveTo(x, y); g.quadraticCurveTo(x + 60, y + (i % 2 ? 40 : -40), x + 130, y + 10); g.stroke(); } });
    const fl = mesh(new THREE.PlaneGeometry(30, 40), mat(0xffffff, { map: ice, r: 0.08, m: 0.05, cc: 1, ccr: 0.05 }), 0, 0, 6, 2); fl.rotation.x = -Math.PI / 2; s.add(fl);
    const line = (x, z, w, d, c) => { const m = mesh(new THREE.PlaneGeometry(w, d), mat(c, { r: 0.3 }), x, 0.004, z, 2); m.rotation.x = -Math.PI / 2; s.add(m); }; line(0, 0, 30, 0.08, 0xd8232a); line(0, 14, 30, 0.3, 0x2a5fd8);
    const cr = mesh(new THREE.RingGeometry(1.9, 2.0, 40, 1, 0, Math.PI), mat(0xd8232a, { r: 0.3 }), 0, 0.005, 0, 2); cr.rotation.x = -Math.PI / 2; s.add(cr); const crease = mesh(new THREE.CircleGeometry(1.9, 40, 0, Math.PI), mat(0x8fc8ff, { r: 0.2, o: 0.5 }), 0, 0.003, 0, 2); crease.rotation.x = -Math.PI / 2; s.add(crease);
    const ring = mesh(new THREE.RingGeometry(2.9, 3.0, 48), mat(0xd8232a, { r: 0.3 }), 0, 0.005, SZ, 2); ring.rotation.x = -Math.PI / 2; s.add(ring);
    const pipe = mat(0xe01e2a, { r: 0.3, m: 0.4 }); for (const x of [-GW, GW]) s.add(cyl(0.05, 0.05, GH, pipe, x, GH / 2, 0, 10)); const bar = cyl(0.05, 0.05, GW * 2, pipe, 0, GH, 0, 10); bar.rotation.z = Math.PI / 2; s.add(bar);
    const net = mat(0xffffff, { map: gridTex('rgba(0,0,0,0)', '#ffffff', 8, 128, { lw: 3, rep: [5, 3] }), o: 0.75, side: THREE.DoubleSide, r: 0.9 }); net.alphaTest = 0.2; net.depthWrite = true;
    s.add(mesh(new THREE.PlaneGeometry(GW * 2, GH), net, 0, GH / 2, -1.1, 0)); for (const sx of [-1, 1]) { const m = mesh(new THREE.PlaneGeometry(1.1, GH), net, sx * GW, GH / 2, -0.55, 0); m.rotation.y = Math.PI / 2; s.add(m); } const tn = mesh(new THREE.PlaneGeometry(GW * 2, 1.1), net, 0, GH, -0.55, 0); tn.rotation.x = Math.PI / 2; s.add(tn);
    s.add(box(30, 1.1, 0.25, mat(0xffffff, { r: 0.4 }), 0, 0.55, -4)); s.add(box(30, 0.14, 0.27, mat(0xffd23f, { r: 0.4 }), 0, 0.12, -4)); s.add(box(30, 1.6, 0.06, mat(0xbfe6ff, { r: 0.05, o: 0.18 }), 0, 1.9, -4, 0));
    for (const sx of [-1, 1]) { s.add(box(0.25, 1.1, 40, mat(0xffffff, { r: 0.4 }), sx * 15, 0.55, 6)); s.add(box(0.06, 1.6, 40, mat(0xbfe6ff, { r: 0.05, o: 0.18 }), sx * 15, 1.9, 6, 0)); }
    // crowd
    const Rn = rng(11), seats = []; for (let r = 0; r < 7; r++) for (let i = 0; i < 46; i++) { seats.push([-22.5 + i, 1.6 + r * 0.9, -5.5 - r * 1.1, 0.7, 0.9, 0.5]); } for (let r = 0; r < 6; r++) for (let i = 0; i < 30; i++) for (const sx of [-1, 1]) seats.push([sx * (16.3 + r * 1.1), 1.6 + r * 0.9, -6 + i * 1.05, 0.5, 0.9, 0.7]);
    const cm = mat(0xffffff, { r: 0.9 }); const cim = instBoxes(seats, cm, 0); const cc = new THREE.Color(), pal = [0xe8413c, 0x2f7bf0, 0xffd23f, 0xf2f2f2, 0x7c5cff, 0x2fbf62, 0x333a55]; seats.forEach((_, i) => { cc.set(pal[Rn.int(pal.length)]).multiplyScalar(0.55 + Rn() * 0.4); cim.setColorAt(i, cc); }); s.add(cim); this.crowd = cim;
    for (let r = 0; r < 7; r++) s.add(box(48, 0.5, 1.1, mat(0x1a1e3a, { r: 0.8 }), 0, 0.95 + r * 0.9, -5.5 - r * 1.1, 2));
    for (const x of [-9, 0, 9]) { const l = new THREE.SpotLight(0xffffff, 500, 60, 0.6, 0.5); l.position.set(x, 16, 10); l.target.position.set(x * 0.4, 0, 2); s.add(l); s.add(l.target); s.add(box(2.4, 0.3, 1.2, glowMat(0xffffff, 3), x, 16.2, 10, 0)); }
    this.puckM = cyl(0.14, 0.14, 0.07, mat(0x111114, { r: 0.4 }), 0, 0.04, SZ - 0.6, 16); s.add(this.puckM);
    this.ret = mesh(new THREE.RingGeometry(0.16, 0.22, 24), glowMat(0xffd23f, 3, { side: THREE.DoubleSide }), 0, 0.7, 0.06, 0); s.add(this.ret); this.ret.visible = false;
    const stick = () => { const g = group(); g.add(box(0.05, 1.3, 0.05, mat(0x3a2a1a, { r: 0.6 }), 0, -0.4, 0.25)); g.children[0].rotation.x = 0.5; g.add(box(0.07, 0.1, 0.4, mat(0x15151a, { r: 0.6 }), 0, -1.0, 0.72)); return g; };
    for (const p of this.players) { const c = this.addChar(p); c.hand.add(stick()); c.g.visible = false; p.pads = group(c.g); for (const sx of [-1, 1]) p.pads.add(rbox(0.3, 0.7, 0.16, mat(0xffffff, { r: 0.5 }), sx * 0.17, 0.36, 0.14, 0.06)); p.pads.add(rbox(0.36, 0.4, 0.1, mat(0xe01e2a, { r: 0.5 }), -0.5, 1.0, 0.16, 0.05)); p.pads.visible = false; p.gx = 0; p.lunge = 0; p.ldir = 0; p.lcd = 0; p.up = false; p.rx = 0; p.ry = 0.7; p.pw = 0; p.chg = false; p.skill = 0.4 + Math.random() * 0.55; p.botT = 0; p.tagPos = c.g.position; }
    this.parts = new Particles(s, 500, false); this.camera.fov = 48; this.cp = new THREE.Vector3(0, 6, 16); this.cl = new THREE.Vector3(0, 1, 0); this.discIdx = [1, 2]; this.setLay();
  }
  role() { return this.sh === this.me ? 'S' : this.gl === this.me ? 'G' : 'W'; }
  setLay() { const r = this.role(); setLayout({ stick: r !== 'W', buttons: r === 'S' ? [{ b: 'jump', t: 'SHOOT' }] : r === 'G' ? [{ b: 'jump', t: 'GLOVE' }, { b: 'act', t: 'LUNGE' }] : [] }); }
  goalieBox(p) { const st = p.lunge > 0 ? 0.75 : 0; return { x0: p.gx - (p.up ? 0.42 : 0.55) - (p.ldir < 0 ? st : 0), x1: p.gx + (p.up ? 0.42 : 0.55) + (p.ldir > 0 ? st : 0), top: p.lunge > 0 ? 0.8 : p.up ? GH + 0.1 : 1.02 }; }
  ai(p, dt) {
    const c = emptyCtrl();
    if (p.id === this.sh && this.ph === 'aim') { p.botT += dt; if (!p.botTgt) p.botTgt = [(Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 1.25), Math.random() < 0.45 ? 1.1 + Math.random() * 0.25 : 0.15 + Math.random() * 0.6, 1.3 + Math.random() * 2.2, 0.45 + Math.random() * 0.5]; c.ax = clamp((p.botTgt[0] - p.rx) * 4, -1, 1); c.ay = clamp((p.botTgt[1] - p.ry) * 4, -1, 1); if (p.botT > p.botTgt[2]) { p.pw = p.botTgt[3]; p.botFire = true; } }
    else if (p.id === this.gl) { let tx = Math.sin(this.rt * 1.3 + p.skill * 9) * 0.5; const k = this.puck; if (k && k.t > 0.12 + (1 - p.skill) * 0.22) { tx = k.tx + (1 - p.skill) * (Math.random() - 0.5) * 0.5; if (k.ty > 1.0 && p.skill > 0.45) c.d.jump = true; if (Math.abs(tx - p.gx) > 0.75 && k.ty < 0.8) c.p.act = true; } c.ax = clamp((tx - p.gx) * 5, -1, 1); }
    return c;
  }
  update(dt) {
    const run = this.started && !this.over; this.pt += dt; const S = this.P[this.sh], G = this.P[this.gl];
    if (run && S && S.local && this.ph === 'aim') {
      const c = this.ctrl(S, dt); S.rx = clamp(S.rx + c.ax * dt * 2.6, -GW - 0.35, GW + 0.35); S.ry = clamp(S.ry + c.ay * dt * 1.7, 0.1, GH + 0.25); const hold = c.d.jump || c.d.fire || c.d.act;
      if (!S.ai) { if (hold && !S.chg) { S.chg = true; S.ct = 0; } if (S.chg) { S.ct += dt; S.pw = 0.5 - 0.5 * Math.cos(S.ct * 3.4); } }
      if ((S.chg && !hold && !S.ai) || S.botFire) { S.botFire = false; S.chg = false; const sc = 0.07 + S.pw * S.pw * 0.38, a = Math.random() * TAU, r = Math.sqrt(Math.random()) * sc; this.ph = 'sent'; this.emit('shot', { tx: +(S.rx + Math.cos(a) * r).toFixed(2), ty: +Math.max(0.06, S.ry + Math.sin(a) * r * 0.7).toFixed(2), sp: +(15 + 15 * S.pw).toFixed(1) }, S.id); }
    }
    if (G) {
      if (G.local && run) { const c = this.ctrl(G, dt), dir = G.id === this.me && !G.ai ? -1 : 1; G.lcd -= dt; if (G.lunge > 0) { G.lunge -= dt; G.gx = clamp(G.gx + G.ldir * 5.5 * dt, -GW + 0.2, GW - 0.2); } else { G.gx = clamp(G.gx + c.ax * dir * dt * 3.6, -GW + 0.3, GW - 0.3); G.up = !!c.d.jump; if ((c.p.act || c.p.fire) && G.lcd <= 0 && Math.abs(c.ax) > 0.2) { G.lunge = 0.38; G.ldir = Math.sign(c.ax * dir); G.lcd = 1.0; G.up = false; } } }
      else if (!G.local) { const s = this.interp(G.id, 0.08); if (s) { G.gx = s[0]; G.up = !!(s[1] & 1); G.lunge = s[1] & 2 ? 0.2 : 0; G.ldir = s[2]; } }
      G.ch.g.position.set(G.gx, 0, 0.55); G.ch.g.rotation.y = 0; G.ch.g.rotation.z = G.lunge > 0 ? -G.ldir * 0.9 : 0; G.ch.g.position.y = G.lunge > 0 ? 0.25 : 0; G.ch.anim(dt, { speed: 0, pose: G.up ? 'cheer' : 'goalie' });
    }
    if (S) { S.ch.g.position.set(0.5, 0, SZ + 0.3); S.ch.g.rotation.y = Math.PI; S.ch.anim(dt, { speed: 0, pose: 'skate' }); }
    // puck flight
    const k = this.puck;
    if (k) {
      k.t += dt; const u = k.t / k.T, D = SZ - 0.6, ov = k.t - k.T;
      if (u > 1 && k.res === 'save') this.puckM.position.set(k.tx + ov * k.tx * 1.2, Math.max(0.05, k.ty - ov * 2.5), 0.7 + ov * 3.5);
      else this.puckM.position.set(k.tx * Math.min(u, 1.2), 0.05 + (k.ty - 0.05) * Math.min(u, 1) + Math.sin(Math.min(u, 1) * Math.PI) * 0.12, Math.max(-1.0, D * (1 - u)));
      this.puckM.rotation.y += dt * 20;
      if (u >= 1 && !k.judged) { k.judged = true; if (G && G.local) { const b = this.goalieBox(G), save = k.tx > b.x0 && k.tx < b.x1 && k.ty < b.top; this.emit('sv', { save }, G.id); } }
    } else this.puckM.position.set(0, 0.04, SZ - 0.6);
    // camera
    const r = this.role(); let cp, cl;
    if (r === 'G') { cp = [0, 2.5, -4.6]; cl = [0, 0.9, 4]; } else if (r === 'S') { cp = [0, 2.3, SZ + 5.2]; cl = [0, 0.8, 0]; } else { cp = [9.5, 5.2, SZ + 3.5]; cl = [0, 0.6, 2.5]; }
    this.cp.set(damp(this.cp.x, cp[0], 3.5, dt), damp(this.cp.y, cp[1], 3.5, dt), damp(this.cp.z, cp[2], 3.5, dt)); this.cl.set(damp(this.cl.x, cl[0], 3.5, dt), damp(this.cl.y, cl[1], 3.5, dt), damp(this.cl.z, cl[2], 3.5, dt)); this.camera.position.copy(this.cp); this.camera.lookAt(this.cl);
    this.ret.visible = r === 'S' && this.ph === 'aim' && S && !S.ai; if (this.ret.visible) { this.ret.position.set(S.rx, S.ry, 0.06); this.ret.scale.setScalar(1 + S.pw * S.pw * 1.6); }
    this.parts.update(dt); this.env.focus(0, 0, 3);
    const me = this.mine, sc = this.sc; let m = '';
    if (run && S && G) { if (this.ph === 'aim') m = r === 'S' ? (S.chg ? `<div class="meter"><div class="pw" style="width:${S.pw * 100}%"></div><div class="mk" style="left:${S.pw * 100}%"></div></div>` : `<span class="hb">Pick your spot, then hold to charge · ${Math.max(0, AIM_T - this.pt).toFixed(0)}s</span>`) : r === 'G' ? '<span class="hb y">You are in goal — watch the shooter!</span>' : ''; }
    Hud.set('bot', m);
    Hud.set('top', S && G ? `<div class="hb"><span style="color:${S.col}">${esc(S.name)}</span> shoots on <span style="color:${G.col}">${esc(G.name)}</span> · shot ${Math.min(3, this.shotN + 1)} of 3</div>` : '');
    Hud.set('tr', this.players.filter(p => !p.gone).slice().sort((a, b) => sc[b.id].g + sc[b.id].s - sc[a.id].g - sc[a.id].s).map(p => `<div class="kf" style="border-left:4px solid ${p.col}">${esc(p.name)} · ${sc[p.id].g}G ${sc[p.id].s}S</div>`).join('<br>'));
    if (me) Hud.set('tl', `<div class="hb"><div class="hbig">${sc[me.id].g + sc[me.id].s} pts</div><div class="small">${sc[me.id].g} goals · ${sc[me.id].s} saves</div></div>`);
  }
  onEvent(n, d, from) {
    if (n === 'turn') { for (const p of this.players) { p.ch.g.visible = false; p.pads.visible = false; p.ch.g.rotation.z = 0; } this.sh = d.s; this.gl = d.g; this.shotN = 0; this.ph = 'intro'; this.puck = null; const S = this.P[d.s], G = this.P[d.g]; if (S) { S.ch.g.visible = true; } if (G) { G.ch.g.visible = true; G.pads.visible = true; G.gx = 0; G.lunge = 0; G.up = false; } this.setLay(); const r = this.role(); Hud.big(r === 'S' ? 'YOUR SHOTS!' : r === 'G' ? 'YOU’RE IN GOAL!' : 'NEXT UP', 1400); sfx('horn', 0.5); }
    else if (n === 'aim') { this.shotN = d.n; this.ph = 'aim'; this.pt = 0; this.puck = null; const S = this.P[this.sh]; if (S) { S.rx = 0; S.ry = 0.7; S.pw = 0; S.chg = false; S.botT = 0; S.botTgt = null; S.botFire = false; } }
    else if (n === 'shot') { this.ph = 'fly'; this.puck = { tx: d.tx, ty: d.ty, T: (SZ - 0.6) / d.sp, t: 0, res: null }; sfx('slap'); }
    else if (n === 'res') { this.ph = 'res'; this.sc = d.sc; if (this.puck) this.puck.res = d.r; const mine = this.role(); if (d.r === 'goal') { Hud.big('GOAL!', 1300); sfx(mine === 'G' ? 'lose' : 'horn'); this.parts.emit(50, d.x || 0, 1, -0.5, { col: 0xff3d3d, speed: 5, life: 1.2, grav: 6, size: 0.2, hdr: 1.5 }); E.shake = 0.2; } else if (d.r === 'save') { Hud.big('SAVE!', 1300); sfx('save'); this.parts.emit(20, d.x || 0, 0.8, 0.6, { col: 0xffffff, speed: 3, life: 0.5, size: 0.2, hdr: 1 }); } else { Hud.big(d.r === 'post' ? 'OFF THE POST!' : 'WIDE!', 1300); sfx('wall'); } }
  }
  hostEvent(from, n, d) {
    if (!d || typeof d !== 'object') return false;
    if (n === 'shot') { if (from !== this.hsh || this.hph !== 'aim') return false; const o = { tx: clamp(+d.tx || 0, -GW - 1.2, GW + 1.2), ty: clamp(+d.ty || 0.3, 0.05, GH + 1), sp: clamp(+d.sp || 18, 12, 31) }; this.hph = 'fly'; this.hshotD = o; this.ht = (SZ - 0.6) / o.sp + 1.3; return o; }
    if (n === 'sv') { if (from !== this.hgl || this.hph !== 'fly') return false; this.judge(!!d.save); return false; }
    return false;
  }
  judge(save) {
    const o = this.hshotD, on = Math.abs(o.tx) < GW - 0.06 && o.ty < GH - 0.05, post = !on && Math.abs(o.tx) < GW + 0.12 && o.ty < GH + 0.1; let r;
    if (save && (on || post)) { r = 'save'; this.sc[this.hgl].s++; } else if (on) { r = 'goal'; this.sc[this.hsh].g++; } else r = post ? 'post' : 'miss';
    this.hph = 'res'; this.hshot++; this.ht = 1.9; this.cast('res', { r, x: o.tx, sc: JSON.parse(JSON.stringify(this.sc)) });
  }
  hostUpdate(dt) {
    this.ht -= dt; const live = this.order.filter(id => this.P[id] && !this.P[id].gone); const gone = id => !this.P[id] || this.P[id].gone;
    if (this.hph !== 'intro' && this.hph !== 'done' && (gone(this.hsh) || gone(this.hgl))) { this.hph = 'res'; this.hshot = 3; this.ht = 0; }
    if (this.ht > 0) return;
    if (this.hph === 'intro' || (this.hph === 'res' && this.hshot >= 3)) {
      if (this.hph === 'intro' && this.hturn >= 0) { this.hph = 'aim'; this.ht = AIM_T; this.cast('aim', { n: 0 }); return; }
      let k = this.hturn + 1; while (k < this.order.length && gone(this.order[k])) k++;
      if (k >= this.order.length || live.length < 2) { this.hph = 'done'; const act = this.players.filter(p => !p.gone); this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.sc[p.id].g + this.sc[p.id].s, tb: this.sc[p.id].g, label: `${this.sc[p.id].g} goal${this.sc[p.id].g === 1 ? '' : 's'} · ${this.sc[p.id].s} save${this.sc[p.id].s === 1 ? '' : 's'}` })))); return; }
      this.hturn = k; this.hshot = 0; this.hsh = this.order[k]; let g = (k + 1) % this.order.length; while (gone(this.order[g]) || this.order[g] === this.hsh) g = (g + 1) % this.order.length; this.hgl = this.order[g];
      this.hph = 'intro'; this.ht = 2.2; this.cast('turn', { k, s: this.hsh, g: this.hgl });
    } else if (this.hph === 'res') { this.hph = 'aim'; this.ht = AIM_T; this.cast('aim', { n: this.hshot }); }
    else if (this.hph === 'aim') { this.hph = 'fly'; const o = { tx: +((Math.random() - 0.5) * 2.4).toFixed(2), ty: 0.4, sp: 17 }; this.hshotD = o; this.ht = (SZ - 0.6) / o.sp + 1.3; this.cast('shot', o); }
    else if (this.hph === 'fly') this.judge(false);
  }
  getState(p) { return p.id === this.gl ? [+p.gx.toFixed(2), (p.up ? 1 : 0) | (p.lunge > 0 ? 2 : 0), p.ldir] : null; }
}
