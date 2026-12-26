// Knockout Arena — platform brawler. Damage makes you fly further; leave the screen and you lose one of two lives.
import { GameBase, THREE, E, clamp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, rbox, cyl, sph, group, rng, Particles, damp, TAU } from '../engine.js';
import { setLayout, emptyCtrl } from '../input.js';
import { esc } from '../hud.js';

const PL = [{ x: 0, y: 0, hw: 9.5, solid: true }, { x: -5.4, y: 3.1, hw: 2.2 }, { x: 5.4, y: 3.1, hw: 2.2 }, { x: 0, y: 5.9, hw: 2.4 }];
const BX = 21, BY0 = -10, BY1 = 18, CAP = 150;
export class Brawl extends GameBase {
  static meta = { id: 'brawl', name: 'Knockout Arena', icon: '🥊', tag: 'platform brawl', min: 2,
    blurb: 'Everyone in one arena with two lives. The more damage you carry, the further every hit sends you.',
    how: ['Punch up close or fire an energy blast from range.', 'Dodge makes you untouchable for a moment — use it on bombs and rockets.', 'Get knocked past the edge of the screen and you lose a life.', 'Last player standing wins. Each knock-out earns a bonus point.'],
    controls: { kbm: '<kbd>A</kbd>/<kbd>D</kbd> move · <kbd>Space</kbd> jump (twice) · <kbd>S</kbd> drop · <kbd>Left mouse</kbd>/<kbd>E</kbd> punch · <kbd>Q</kbd>/<kbd>Right mouse</kbd> blast · <kbd>Shift</kbd> dodge', pad: 'Stick move · <kbd>A</kbd> jump · <kbd>X</kbd> punch · <kbd>Y</kbd> blast · <kbd>B</kbd>/<kbd>LS</kbd> dodge', touch: 'Stick move · JUMP · PUNCH · BLAST · DODGE' } };
  static config({ R }) { return { seed: R.int(1e9) }; }
  setup(cfg) {
    const s = this.scene, R = rng(cfg.seed); this.env = makeEnv(s, 'night', { shadow: 24, fogNear: 60, fogFar: 260, amb: 1.5, sunI: 1.6 }); s.userData.bloom = 0.6;
    const fill = new THREE.DirectionalLight(0xbfd0ff, 2.2); fill.position.set(4, 8, 20); s.add(fill); this.stocks = {}; this.kos = {}; this.outAt = {}; this.outN = 0; this.orbs = {}; this.haz = {}; this.hid = 0; this.hzT = 4; this.oid = 0;
    const st = mat(0x2a2f6a, { r: 0.35, m: 0.5 }), neon = [0x35e0ff, 0xff4d8d, 0xffd23f, 0x4ade80];
    PL.forEach((p, i) => { if (p.solid) { s.add(rbox(p.hw * 2, 1.8, 5, st, p.x, p.y - 0.9, 0, 0.25)); s.add(box(p.hw * 2 - 0.4, 0.08, 5.02, glowMat(0x35e0ff, 2.4), p.x, p.y - 0.25, 0, 0)); const u = mesh(new THREE.ConeGeometry(6, 7, 6), mat(0x1c2050, { r: 0.6, flat: true }), 0, -5.2, 0); u.rotation.x = Math.PI; u.scale.set(1.5, 1, 0.5); s.add(u); } else { s.add(rbox(p.hw * 2, 0.35, 3, mat(0x3a3f8a, { r: 0.3, m: 0.5 }), p.x, p.y - 0.175, 0, 0.12)); s.add(box(p.hw * 2 - 0.2, 0.06, 3.02, glowMat(neon[i], 2.4), p.x, p.y - 0.18, 0, 0)); } });
    for (let i = 0; i < 44; i++) { const x = (i - 22) * 4.2 + R() * 2, h = 8 + R() * 30, z = -28 - R() * 40; s.add(box(3.4, h, 3.4, mat(0x10143a, { r: 0.7 }), x, h / 2 - 22, z, 0)); for (let k = 0; k < 4; k++) s.add(box(0.5, 0.5, 0.1, glowMat(neon[(i + k) % 4], 1.6), x + (R() - .5) * 2.4, R() * h - 22, z + 1.75, 0)); }
    s.add(sph(9, glowMat(0xdfe8ff, 1.3), -26, 22, -90, 24, 0));
    this.parts = new Particles(s, 1200, true);
    const n = this.players.length;
    this.players.forEach((p, i) => { const c = this.addChar(p); p.x = (i - (n - 1) / 2) * (16 / Math.max(n, 2)); p.y = 0; p.vx = 0; p.vy = 0; p.f = p.x > 0 ? -1 : 1; p.gr = true; p.jumps = 0; p.dmg = 0; p.inv = 0; p.acd = 0; p.ocd = 0; p.dcd = 0; p.dodge = 0; p.stun = 0; p.dead = 0; p.out = false; p.last = null; p.lastT = -99; p.atkT = 0; p.drop = 0; p.ait = 0; p.skill = 0.4 + R() * 0.5; p.tagPos = c.g.position; p.tagSelf = true; this.stocks[p.id] = 2; c.g.position.set(p.x, p.y, 0); });
    this.camera.fov = 40; this.cz = 30; this.cx = 0; this.cy = 3; this.discIdx = [2, 3];
    setLayout({ stick: true, buttons: [{ b: 'jump', t: 'JUMP' }, { b: 'fire', t: 'PUNCH' }, { b: 'item', t: 'BLAST' }, { b: 'sprint', t: 'DODGE' }] });
  }
  kb(p, kx, ky, dmg, by) { if (p.inv > 0 || p.dodge > 0 || p.out || p.dead > 0) return false; p.dmg = Math.min(999, p.dmg + dmg); p.vx = kx; p.vy = ky; p.gr = false; p.stun = 0.22 + Math.hypot(kx, ky) * 0.012; p.jumps = Math.min(p.jumps, 1); if (by) { p.last = by; p.lastT = this.t; } this.emit('dmg', { d: Math.round(p.dmg), x: +p.x.toFixed(1), y: +p.y.toFixed(1) }, p.id); if (p.id === this.me) { sfx('hit'); E.shake = 0.3 + Math.min(0.5, p.dmg / 200); } return true; }
  ai(p, dt) {
    const c = emptyCtrl(); let t = null, bd = 1e9; for (const q of this.players) { if (q === p || q.out || q.gone || q.dead > 0) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; t = q; } }
    const off = Math.abs(p.x) > PL[0].hw - 0.4 || p.y < -0.3;
    if (off && !p.gr) { c.ax = -Math.sign(p.x); if (p.vy < 2) c.p.jump = true; return c; }
    for (const id in this.haz) { const h = this.haz[id]; if (h.k === 'bomb' && Math.abs(h.x - p.x) < 3.2 && p.gr) { c.ax = Math.sign(p.x - h.x || 1) * (Math.abs(p.x) > 7 ? -1 : 1); if (h.y < 5 && Math.random() < dt * 6) c.p.sprint = true; return c; } if (h.k === 'rocket' && h.live && Math.abs(h.y - p.y - 0.9) < 1.3 && Math.abs(h.x - p.x) < 5) { c.p.jump = true; } }
    if (!t) return c; const dx = t.x - p.x, dy = t.y - p.y; p.ait -= dt;
    if (Math.abs(dx) > 1.3) c.ax = Math.sign(dx) * (Math.abs(p.x + Math.sign(dx)) > PL[0].hw - 1 && p.y < 1 ? 0 : 1); else if (Math.abs(dx) < 0.7 && Math.abs(dy) < 1) c.ax = -Math.sign(dx || 1) * 0.3;
    if (dy > 1.6 && p.gr && Math.random() < dt * 5) c.p.jump = true; else if (dy > 2.5 && !p.gr && p.vy < 0 && p.jumps < 2 && Math.random() < dt * 6) c.p.jump = true; if (dy < -1.5 && p.gr && p.y > 1) c.ay = -1;
    if (p.ait <= 0) { p.ait = 0.4 + (1 - p.skill) * 0.9; if (bd < 1.9 && Math.abs(dy) < 1.3) { c.p.fire = true; p.f = Math.sign(dx || 1); } else if (Math.abs(dy) < 0.9 && Math.abs(dx) > 3.5 && Math.abs(dx) < 13 && Math.random() < 0.3) { c.p.item = true; p.f = Math.sign(dx); } }
    return c;
  }
  step(p, c, dt) {
    p.acd -= dt; p.ocd -= dt; p.dcd -= dt; p.inv -= dt; p.drop -= dt; if (p.atkT > 0) p.atkT -= dt;
    if (p.stun > 0) p.stun -= dt; else if (p.dodge > 0) { p.dodge -= dt; } else {
      const tv = c.ax * 8.5, a = p.gr ? 90 : 38; p.vx += clamp(tv - p.vx, -a * dt, a * dt); if (Math.abs(c.ax) > 0.2) p.f = Math.sign(c.ax);
      if (c.p.jump) { if (p.gr) { p.vy = 14.5; p.gr = false; p.jumps = 1; if (p.id === this.me) sfx('jump'); } else if (p.jumps < 2) { p.vy = 13; p.jumps = 2; if (p.id === this.me) sfx('jump2'); this.parts.emit(8, p.x, p.y, 0, { col: 0xffffff, speed: 2, life: 0.3, size: 0.25 }); } }
      if (c.ay < -0.6) p.drop = 0.25;
      if ((c.p.fire || c.p.act) && p.acd <= 0) { p.acd = 0.42; p.atkT = 0.3; this.emit('atk', { x: +p.x.toFixed(2), y: +p.y.toFixed(2), f: p.f }, p.id); }
      if ((c.p.item || c.p.aim) && p.ocd <= 0) { p.ocd = 1.5; p.atkT = 0.3; this.emit('orb', { x: +(p.x + p.f * 0.9).toFixed(2), y: +(p.y + 1).toFixed(2), f: p.f }, p.id); }
      if ((c.p.sprint || c.p.brake) && p.dcd <= 0) { p.dcd = 1.1; p.dodge = 0.3; p.vx = (Math.abs(c.ax) > 0.2 ? Math.sign(c.ax) : p.f) * 15; p.vy = Math.max(p.vy, 0); if (p.id === this.me) sfx('whoosh'); }
    }
    const g = p.dodge > 0 ? 8 : (c.ay < -0.6 && p.vy < 0 ? 70 : 40); p.vy = Math.max(p.vy - g * dt, -34); if (p.stun <= 0 && !p.gr && p.dodge <= 0) p.vx *= 1 - 0.5 * dt; if (p.gr && p.stun <= 0 && Math.abs(c.ax) < 0.1) p.vx *= Math.max(0, 1 - 14 * dt);
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) * dt / 0.25)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const oy = p.y; p.x += p.vx * h; p.y += p.vy * h; let gr = false;
      for (const q of PL) { const inX = Math.abs(p.x - q.x) < q.hw + 0.3; if (q.solid) { if (inX && p.y < q.y && p.y > q.y - 1.9) { if (oy >= q.y - 0.02 && p.vy <= 0) { p.y = q.y; p.vy = 0; gr = true; } else if (p.y + 1.7 > q.y - 1.8) { if (Math.abs(p.x - q.x) > q.hw - 0.3) { p.x = q.x + Math.sign(p.x - q.x) * (q.hw + 0.3); p.vx = 0; } else if (p.vy > 0) { p.y = q.y - 1.8 - 1.7; p.vy = 0; } } } else if (inX && Math.abs(p.y - q.y) < 0.03 && p.vy <= 0) gr = true; } else if (inX && p.vy <= 0 && p.drop <= 0 && oy >= q.y - 0.02 && p.y <= q.y + 0.02) { p.y = q.y; p.vy = 0; gr = true; } }
      if (gr && !p.gr && p.id === this.me) sfx('land', 0.5); p.gr = gr; if (gr) p.jumps = 0;
    }
    if (p.x < -BX || p.x > BX || p.y < BY0 || p.y > BY1) { p.dead = 1.6; this.emit('ko', { by: this.t - p.lastT < 9 ? p.last : null, x: +clamp(p.x, -BX, BX).toFixed(1), y: +clamp(p.y, BY0, BY1).toFixed(1) }, p.id); }
  }
  update(dt) {
    const run = this.started && !this.over;
    for (const p of this.players) {
      if (p.gone) continue;
      if (p.local) {
        if (run && !p.out) { if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0 && this.stocks[p.id] > 0) { p.x = (Math.random() - 0.5) * 6; p.y = 9; p.vx = p.vy = 0; p.dmg = 0; p.inv = 2.2; p.stun = 0; p.jumps = 1; this.emit('dmg', { d: 0, x: p.x, y: p.y, rs: 1 }, p.id); } } else this.step(p, this.ctrl(p, dt), dt); }
      } else { const s = this.interp(p.id); if (s) { p.x = s[0]; p.y = s[1]; p.f = s[2] || 1; const fl = s[3]; p.gr = !!(fl & 1); p.dodge = fl & 2 ? 0.1 : 0; p.inv = fl & 4 ? 0.1 : 0; p.dead = fl & 8 ? 0.1 : 0; p.spd = s[4]; } }
      const ch = p.ch; ch.g.visible = !p.out && !(p.dead > 0) && !(p.inv > 0 && Math.floor(this.rt * 14) % 2 === 0); ch.g.position.set(p.x, p.y, 0); ch.g.rotation.y = damp(ch.g.rotation.y, p.f > 0 ? Math.PI / 2 : -Math.PI / 2, 22, dt); ch.g.rotation.z = p.dodge > 0 ? -p.f * (0.3 - p.dodge) * 20 : 0;
      ch.anim(dt, { speed: p.local ? Math.abs(p.vx) * 0.7 : (p.spd || 0), air: !p.gr, pose: p.stun > 0 ? 'hurt' : null });
      if (p.dodge > 0 && Math.random() < dt * 60) this.parts.emit(1, p.x, p.y + 0.9, 0, { col: 0x9adfff, speed: 0.5, life: 0.3, size: 0.4 });
    }
    // energy blasts
    for (const id in this.orbs) { const o = this.orbs[id]; o.x += o.f * 16 * dt; o.life -= dt; o.m.position.x = o.x; if (Math.random() < dt * 50) this.parts.emit(1, o.x, o.y, 0, { col: o.c, speed: 0.6, life: 0.3, size: 0.3 }); for (const p of this.locals) if (run && p.id !== o.by && !p.out && p.dead <= 0 && Math.abs(p.x - o.x) < 0.8 && o.y > p.y - 0.2 && o.y < p.y + 2) { if (this.kb(p, o.f * (8 + p.dmg * 0.12), 5 + p.dmg * 0.055, 9, o.by)) { this.emit('orbx', { id }, p.id); o.life = 0; } } if (o.life <= 0 || Math.abs(o.x) > BX + 2) { this.scene.remove(o.m); delete this.orbs[id]; } }
    // hazards
    for (const id in this.haz) {
      const h = this.haz[id]; h.t += dt;
      if (h.k === 'bomb') { const fall = Math.max(0, h.t - 0.9); h.y = 16 - fall * 9 - fall * fall * 6; h.m.position.set(h.x, h.y, 0); h.w.material.opacity = 0.25 + 0.25 * Math.sin(this.rt * 20); let land = -99; for (const q of PL) if (Math.abs(h.x - q.x) < q.hw) land = Math.max(land, q.y); if (h.y <= Math.max(land, BY0) + 0.4) { this.boom(h.x, h.y, 2.9, 15, null); this.scene.remove(h.m, h.w); delete this.haz[id]; } }
      else { h.live = h.t > 0.9; if (h.live) h.x += h.d * 14 * dt; h.m.position.set(h.x, h.y, 0); h.m.visible = h.live; h.w.material.opacity = h.live ? 0 : 0.2 + 0.25 * Math.sin(this.rt * 20); if (h.live) { if (Math.random() < dt * 60) this.parts.emit(1, h.x - h.d, h.y, 0, { col: 0xff8a2a, speed: 1, life: 0.35, size: 0.4 }); for (const p of this.locals) if (run && !p.out && p.dead <= 0 && Math.abs(p.x - h.x) < 1 && h.y > p.y - 0.2 && h.y < p.y + 1.9 && !h.hit[p.id]) { h.hit[p.id] = 1; if (this.kb(p, h.d * (10 + p.dmg * 0.15), 6 + p.dmg * 0.07, 12, null)) this.parts.emit(20, h.x, h.y, 0, { col: 0xff8a2a, speed: 6, life: 0.5, size: 0.5 }); } } if (Math.abs(h.x) > BX + 4) { this.scene.remove(h.m, h.w); delete this.haz[id]; } }
    }
    // camera frames everyone still fighting
    let x0 = -6, x1 = 6, y0 = 0, y1 = 6; for (const p of this.players) if (!p.out && !p.gone && p.dead <= 0) { x0 = Math.min(x0, p.x - 3); x1 = Math.max(x1, p.x + 3); y0 = Math.min(y0, p.y - 2); y1 = Math.max(y1, p.y + 4); }
    x0 = Math.max(x0, -BX); x1 = Math.min(x1, BX); y0 = Math.max(y0, BY0 + 2); y1 = Math.min(y1, BY1); const asp = (E.w || 16) / (E.h || 9), need = Math.max((x1 - x0) / asp, (y1 - y0)) / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.cx = damp(this.cx, (x0 + x1) / 2, 4, dt); this.cy = damp(this.cy, (y0 + y1) / 2, 4, dt); this.cz = damp(this.cz, clamp(need * 1.08, 20, 62), 4, dt); this.camera.position.set(this.cx, this.cy + 1, this.cz); this.camera.lookAt(this.cx, this.cy, 0); this.env.focus(0, 2, 0);
    this.parts.update(dt); this.tags(2.1, 400);
    Hud.set('bot', `<div class="row ctr" style="gap:8px;flex-wrap:nowrap">${this.players.filter(p => !p.gone).map(p => `<div class="hb" style="border-bottom:4px solid ${p.col};opacity:${this.stocks[p.id] > 0 ? 1 : 0.35};min-width:64px"><div class="small">${esc(p.name)}</div><div class="hbig" style="font-size:22px;color:${p.dmg > 100 ? '#ff5263' : p.dmg > 50 ? '#ffd23f' : '#fff'}">${Math.round(p.dmg)}%</div><div class="small">${'●'.repeat(Math.max(0, this.stocks[p.id]))}${this.kos[p.id] ? ' 💥' + this.kos[p.id] : ''}</div></div>`).join('')}</div>`);
    Hud.set('top', run ? `<span class="hb">${this.fmtTime(Math.max(0, CAP - this.t)).slice(0, 4)}</span>` : '');
  }
  boom(x, y, r, dmg, by) { this.parts.emit(50, x, y, 0, { col: 0xff8a2a, speed: 9, life: 0.7, size: 0.7, grav: 4 }); this.parts.emit(24, x, y, 0, { col: 0xffffff, speed: 5, life: 0.4, size: 0.5 }); sfx('boom', 0.6); E.shake = Math.max(E.shake, 0.25); for (const p of this.locals) { const dx = p.x - x, dy = p.y + 0.9 - y, d = Math.hypot(dx, dy); if (d < r && this.started && !this.over && !p.out && p.dead <= 0) { const k = 11 + p.dmg * 0.16; this.kb(p, (dx / (d || 1)) * k, Math.max(0.5, dy / (d || 1)) * k + 4, dmg, by); } } }
  onEvent(n, d, from) {
    const p = this.P[from];
    if (n === 'atk') { if (!p) return; p.ch.punch(); p.atkT = 0.3; const ax = +d.x, ay = +d.y, f = d.f > 0 ? 1 : -1; this.parts.emit(6, ax + f * 1.2, ay + 1, 0, { col: 0xffffff, speed: 2, life: 0.2, size: 0.4 }); if (from === this.me) sfx('whoosh', 0.5); for (const q of this.locals) { if (q.id === from) continue; const dx = (q.x - ax) * f; if (dx > -0.4 && dx < 2.0 && Math.abs(q.y - ay) < 1.5) this.kb(q, f * (7.5 + q.dmg * 0.11), 6 + q.dmg * 0.065, 6, from); } }
    else if (n === 'orb') { if (!p) return; const c = new THREE.Color(p.col).getHex(), m = sph(0.38, glowMat(c, 3), +d.x, +d.y, 0, 12, 0); this.scene.add(m); this.orbs[d.id] = { x: +d.x, y: +d.y, f: d.f > 0 ? 1 : -1, by: from, life: 1.6, m, c }; p.ch.punch(); if (from === this.me) sfx('zap', 0.6); }
    else if (n === 'orbx') { const o = this.orbs[d.id]; if (o) { o.life = 0; this.parts.emit(14, o.x, o.y, 0, { col: o.c, speed: 5, life: 0.4, size: 0.4 }); } }
    else if (n === 'dmg') { if (!p) return; if (!p.local) { p.dmg = d.d; p.stun = d.rs ? 0 : 0.25; } if (!d.rs) this.parts.emit(12, +d.x, +d.y + 1, 0, { col: 0xffd23f, speed: 5, life: 0.35, size: 0.35 }); }
    else if (n === 'kod') { const q = this.P[d.id]; if (!q) return; this.stocks[d.id] = d.st; this.parts.emit(80, +d.x, +d.y, 0, { col: new THREE.Color(q.col).getHex(), speed: 16, life: 1, size: 0.8 }); sfx('ko', 0.8); E.shake = 0.6; if (d.by && this.P[d.by]) { this.kos[d.by] = d.kn; if (d.by === this.me) Hud.big('KNOCK-OUT!', 900); } if (d.st <= 0) { q.out = true; if (d.id === this.me) Hud.big('ELIMINATED', 1500); } }
    else if (n === 'hz') { if (d.k === 'bomb') { const m = group(this.scene, d.x, 16, 0); m.add(sph(0.6, mat(0x15151c, { r: 0.3, m: 0.5 }), 0, 0, 0, 14)); m.add(sph(0.16, glowMat(0xff5a10, 4), 0, 0.62, 0, 8, 0)); const w = box(1.6, 40, 0.1, glowMat(0xff3030, 1.5, { o: 0.3 }), d.x, 4, -0.5, 0); this.scene.add(w); this.haz[d.id] = { k: 'bomb', x: d.x, y: 16, t: 0, m, w }; } else { d.x = -d.d * (BX + 3); const m = group(this.scene, d.x, d.y, 0); const b = cyl(0.3, 0.3, 1.4, mat(0xd8dde8, { r: 0.3, m: 0.6 }), 0, 0, 0, 12); b.rotation.z = Math.PI / 2; m.add(b); const nose = mesh(new THREE.ConeGeometry(0.3, 0.6, 12), mat(0xe8413c, { r: 0.4 }), d.d * 1.0, 0, 0); nose.rotation.z = -d.d * Math.PI / 2; m.add(nose); const w = box(60, 0.9, 0.1, glowMat(0xff3030, 1.5, { o: 0.3 }), 0, d.y, -0.5, 0); this.scene.add(w); this.haz[d.id] = { k: 'rocket', x: d.x, y: d.y, d: d.d, t: 0, m, w, hit: {} }; } sfx('tick', 0.6); }
  }
  hostEvent(from, n, d) {
    if (!d || typeof d !== 'object') return false;
    if (n === 'ko') { if (!(this.stocks[from] > 0) || this.t - (this.koT?.[from] ?? -9) < 1) return false; (this.koT ||= {})[from] = this.t; this.stocks[from]--; const by = d.by && this.P[d.by] && d.by !== from ? d.by : null; if (by) this.kos[by] = (this.kos[by] || 0) + 1; if (this.stocks[from] <= 0) this.outAt[from] = this.t + (this.outN++) * 1e-4; this.ctx.cast('kod', { id: from, by, kn: by ? this.kos[by] : 0, st: this.stocks[from], x: +d.x || 0, y: +d.y || 0 }); return false; }
    if (n === 'orb') return { x: clamp(+d.x || 0, -BX, BX), y: clamp(+d.y || 0, BY0, BY1), f: d.f > 0 ? 1 : -1, id: 'o' + (this.oid++) };
    if (n === 'atk') return { x: clamp(+d.x || 0, -BX, BX), y: clamp(+d.y || 0, BY0, BY1), f: d.f > 0 ? 1 : -1 };
    if (n === 'dmg') return { d: clamp(d.d | 0, 0, 999), x: +d.x || 0, y: +d.y || 0, rs: d.rs ? 1 : 0 };
    return n === 'orbx';
  }
  onLeave(p) { p.out = true; if (this.isHost) { this.stocks[p.id] = 0; if (this.outAt[p.id] == null) this.outAt[p.id] = this.t; } }
  hostUpdate(dt) {
    this.hzT -= dt; if (this.hzT <= 0) { this.hzT = Math.max(1.1, 3.6 - this.t * 0.02) * (0.7 + Math.random() * 0.6); const bomb = Math.random() < 0.55; this.cast('hz', bomb ? { id: this.hid++, k: 'bomb', x: +((Math.random() - 0.5) * 17).toFixed(1) } : { id: this.hid++, k: 'rocket', d: Math.random() < 0.5 ? 1 : -1, y: [0.9, 4.0, 6.8][Math.floor(Math.random() * 3)], x: 0 }); }
    const act = this.players.filter(p => !p.gone), up = act.filter(p => this.stocks[p.id] > 0);
    if (up.length <= 1 || this.t > CAP) { if (!this.endT) this.endT = this.t + 1.5; if (this.t >= this.endT) this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.outAt[p.id] ?? 1000 + this.stocks[p.id] * 1000 - p.dmg, label: (this.outAt[p.id] == null ? (up.length <= 1 ? 'Winner' : 'Survived') : 'Out at ' + this.outAt[p.id].toFixed(0) + 's') + (this.kos[p.id] ? ` · ${this.kos[p.id]} KO` : ''), bonus: this.kos[p.id] || 0 })))); }
  }
  getState(p) { return p.out ? null : [+p.x.toFixed(2), +p.y.toFixed(2), p.f, (p.gr ? 1 : 0) | (p.dodge > 0 ? 2 : 0) | (p.inv > 0 ? 4 : 0) | (p.dead > 0 ? 8 : 0), +Math.abs(p.vx * 0.7).toFixed(1)]; }
}
