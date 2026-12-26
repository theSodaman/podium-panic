// Chopper Run — hold to climb, release to fall. Three attempts, furthest distance wins.
import { GameBase, THREE, E, clamp, lerp, Hud, sfx } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, cyl, sph, group, rng, Particles, damp, noiseTex } from '../engine.js';
import { outfitColor } from '../char.js';
import { In, setLayout, emptyCtrl } from '../input.js';
import { esc } from '../hud.js';

const LEN = 1600, HW = 0.85, HH = 0.36;
export class Heli extends GameBase {
  static meta = { id: 'heli', name: 'Chopper Run', icon: '🚁', tag: 'fly the cave', min: 1, best: 'hi', fmt: v => v + ' m',
    blurb: 'Thread your helicopter through a cave that keeps getting tighter and faster.',
    how: ['Your helicopter hovers until you are ready. Hold to climb, let go to drop.', 'Touch the cave or a pillar and you crash.', 'You get three attempts — your furthest run counts.'],
    controls: { kbm: 'Hold <kbd>Space</kbd>, <kbd>W</kbd> or <kbd>Left mouse</kbd> to climb · let go to drop', pad: 'Hold <kbd>A</kbd> or <kbd>RT</kbd> (any button works) to climb · let go to drop', touch: 'Touch and hold anywhere to climb · let go to drop' } };
  static config({ R }) { return { seed: R.int(1e9) }; }
  setup(cfg) {
    const R = rng(cfg.seed), ph = [R() * 9, R() * 9, R() * 9, R() * 9, R() * 9];
    this.gap = x => Math.max(5, 10.6 - x * 0.0046);
    this.mid = x => (2.6 * Math.sin(x * 0.047 + ph[0]) + 1.7 * Math.sin(x * 0.109 + ph[1]) + 0.7 * Math.sin(x * 0.27 + ph[2])) * Math.min(1, x / 45);
    this.ceil = x => this.mid(x) + this.gap(x) / 2 + 0.35 * (1 + Math.sin(x * 0.9 + ph[3])) * Math.min(1, x / 30);
    this.floor = x => this.mid(x) - this.gap(x) / 2 - 0.35 * (1 + Math.sin(x * 0.77 + ph[4])) * Math.min(1, x / 30);
    this.pil = []; for (let x = 66 + R() * 8; x < LEN - 20; x += 24 + R() * 13) { const top = R() < 0.5, g = this.gap(x), h = g * (0.26 + R() * 0.18), w = 1.2 + R() * 0.9; this.pil.push(top ? { x, w, y0: this.ceil(x) - h, y1: this.ceil(x) + 6 } : { x, w, y0: this.floor(x) - 6, y1: this.floor(x) + h }); }
    const s = this.scene; this.env = makeEnv(s, 'cave', { shadow: 26, fogNear: 40, fogFar: 170, amb: 5.5, sunI: 2.2, sky: { top: 0x0a1424, hor: 0x1a5068, bot: 0x0c3442, fog: 0x0b2a38, gnd: 0x1a5a66, dir: [0.25, 0.6, 0.75] } }); s.userData.bloom = 0.45;
    // cave walls: two extruded strips built from the sampled profile
    const rock = mat(0xffffff, { map: noiseTex('#56708a', '#445a70', 2600, 256, { c3: '#6a8aa2', rep: [1, 1], blob: 5 }), r: 0.9 });
    for (const top of [true, false]) {
      const pos = [], uv = [], idx = [], N = LEN / 2; const f = top ? this.ceil : this.floor, far = top ? 16 : -16;
      for (let i = 0; i <= N; i++) { const x = i * 2 - 20, y = f(Math.max(0, x)); for (const [yy, z] of [[y, 2.2], [y, -3.2], [far, -3.2], [y + (top ? 1.5 : -1.5), 2.2], [far, 2.2]]) { pos.push(x, yy, z); uv.push(x * 0.08, (yy + z) * 0.08); } }
      for (let i = 0; i < N; i++) { const a = i * 5, b = a + 5; const quad = (p, q, r, t) => top ? idx.push(p, r, q, q, r, t) : idx.push(p, q, r, q, t, r); quad(a + 1, a, b + 1, b); quad(a + 2, a + 1, b + 2, b + 1); quad(a, a + 3, b, b + 3); quad(a + 3, a + 4, b + 3, b + 4); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = mesh(g, rock); m.material.side = THREE.DoubleSide; s.add(m);
    }
    const pm = mat(0x4a5f72, { r: 0.8 }), tip = [0x35e0ff, 0xff4d8d, 0xffd23f, 0x4ade80];
    this.pil.forEach((p, i) => { const h = p.y1 - p.y0; s.add(box(p.w, h, 3.4, pm, p.x, (p.y0 + p.y1) / 2, -0.4)); const up = p.y1 > this.mid(p.x) + 3; s.add(box(p.w + 0.1, 0.16, 3.5, glowMat(tip[i % 4], 2.6), p.x, up ? p.y0 : p.y1, -0.4, 0)); });
    for (let x = 0; x < LEN; x += 14) { const c = tip[(x / 14 | 0) % 4]; const cr = mesh(new THREE.OctahedronGeometry(0.35 + (x % 5) * 0.06), mat(c, { e: c, ei: 1.6, r: 0.2 }), x + (x * 7 % 9), (x % 28 ? this.floor(x) - 0.2 : this.ceil(x) + 0.2), -2.2 - (x % 3) * 0.3, 0); s.add(cr); }
    for (let x = 100; x <= LEN; x += 100) { s.add(box(0.2, 40, 0.2, glowMat(0xffffff, 0.8, { o: 0.25 }), x, 0, -3, 0)); }
    const back = mesh(new THREE.PlaneGeometry(LEN + 200, 60), mat(0x12303e, { r: 1 }), LEN / 2, 0, -9, 0); s.add(back);
    this.parts = new Particles(s, 900, true);
    this.light = new THREE.PointLight(0xbfe8ff, 70, 46); s.add(this.light);
    for (const p of this.players) {
      const g = group(s), c = outfitColor(p.look), body = mat(c, { r: 0.3, cc: 1 }), dark = mat(0x1a1f2a, { r: 0.5 });
      const b = sph(0.55, body, 0, 0, 0, 20); b.scale.set(1.25, 0.85, 0.8); g.add(b); const gl = sph(0.4, mat(0x9adfff, { r: 0.05, m: 0.3, o: 0.55 }), 0.34, 0.08, 0, 16, 0); gl.scale.set(1, 0.8, 0.85); g.add(gl);
      const tail = cyl(0.07, 0.12, 1.3, body, -1.1, 0.08, 0, 8); tail.rotation.z = Math.PI / 2; g.add(tail); g.add(box(0.08, 0.45, 0.06, body, -1.7, 0.25, 0));
      for (const z of [-0.3, 0.3]) { g.add(box(1.2, 0.05, 0.05, dark, 0, -0.52, z)); g.add(box(0.05, 0.2, 0.05, dark, 0.3, -0.42, z)); g.add(box(0.05, 0.2, 0.05, dark, -0.3, -0.42, z)); }
      g.add(cyl(0.04, 0.04, 0.25, dark, 0, 0.55, 0, 6)); const rot = group(g, 0, 0.68, 0); rot.add(box(2.6, 0.03, 0.14, dark)); rot.add(box(0.14, 0.03, 2.6, dark));
      const tr = group(g, -1.72, 0.3, 0.08); tr.add(box(0.5, 0.06, 0.02, dark)); tr.add(box(0.06, 0.5, 0.02, dark));
      p.g = g; p.rot = rot; p.tr = tr; p.x = 0; p.y = 0; p.vy = 0; p.att = 0; p.alive = false; p.best = 0; p.wait = 0; p.done = false; p.aiT = 0; p.aiHold = false; p.skill = 0.35 + R() * 0.45; p.slip = 0; p.go = false; p.hov = 0;
      if (p.id !== this.me) g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.45; o.castShadow = false; } });
      g.position.set(0, 0, p.id === this.me ? 0 : -0.6); p.tagPos = g.position;
    }
    this.camera.fov = 50; this.discIdx = [3, 4]; this.fin = {}; setLayout({ tap: 'jump' });
    this.cx = 6;
  }
  onStart() { for (const p of this.locals) this.spawn(p); }
  spawn(p) { p.x = 0; p.y = 0; p.vy = 0; p.alive = true; p.go = false; p.hov = 0; p.g.visible = true; }
  speed(x) { return Math.min(19, 8.5 + x * 0.009); }
  hit(x, y) {
    for (const dx of [-HW, 0, HW]) { const xx = Math.max(0, x + dx); if (y + HH > this.ceil(xx) || y - HH < this.floor(xx)) return true; }
    for (const p of this.pil) { if (p.x - p.w / 2 > x + HW) break; if (x - HW < p.x + p.w / 2 && x + HW > p.x - p.w / 2 && y + HH > p.y0 && y - HH < p.y1) return true; }
    return false;
  }
  ai(p, dt) {
    const c = emptyCtrl(), la = p.x + 3 + this.speed(p.x) * 0.22; let lo = this.floor(la), hi = this.ceil(la);
    for (const q of this.pil) { if (q.x - q.w / 2 > la + 5) break; if (q.x + q.w / 2 > p.x - 1) { if (q.y1 > hi - 0.5) hi = Math.min(hi, q.y0); else lo = Math.max(lo, q.y1); } }
    p.aiT -= dt; if (p.aiT <= 0) { p.aiT = 0.05 + (1 - p.skill) * 0.25 * Math.random(); const tgt = (lo + hi) / 2 + (Math.random() - 0.5) * (1 - p.skill) * 2.4; p.aiHold = p.y + p.vy * 0.3 < tgt; if (Math.random() < 0.012 + p.x * 0.00012) p.slip = 0.35 + Math.random() * 0.5; } if (p.slip > 0) { p.slip -= dt; p.aiHold = !p.aiHold && p.slip > 0.3 ? p.aiHold : p.aiHold; c.d.jump = Math.random() < 0.5; return c; }
    c.d.jump = p.aiHold; return c;
  }
  update(dt) {
    for (const p of this.players) {
      if (p.gone) continue;
      if (p.local) {
        if (this.started && !this.over && !p.done) {
          if (p.alive) {
            // any button climbs: A / RT / Space / W / mouse / tap — whatever the player reaches for first
            const c = this.ctrl(p, dt), d = c.d, up = !!(d.jump || d.fire || d.act || d.aim || d.item || d.nade || d.ok || d.sprint || c.ay > 0.45 || c.p.jump || c.p.fire);
            if (!p.go) { // hover at the cave mouth until the pilot first holds climb (or a few seconds pass), so nobody drops in cold
              p.hov += dt; p.vy = 0; p.y = Math.sin(this.rt * 3.2) * 0.1; if ((up && p.hov > 0.2) || p.hov > (p.ai ? 0.5 + (p.att + 1) * 0.3 : 7)) { p.go = true; p.vy = up ? 2.5 : 0; if (p.id === this.me) sfx('go', 0.4); }
            } else {
              p.vy += (up ? 21 : -16) * dt; p.vy = clamp(p.vy, -10, 9.5); p.y += p.vy * dt; p.x += this.speed(p.x) * dt;
              if (p.id === this.me && up && Math.random() < dt * 14) sfx('heli', 0.5);
              if (this.hit(p.x, p.y) || p.x >= LEN - 30) { p.alive = false; p.att++; p.best = Math.max(p.best, Math.floor(p.x)); p.last = Math.floor(p.x); p.wait = 1.4; this.boom(p); if (p.att >= 3) { p.done = true; this.emit('done', { best: p.best }, p.id); } }
            }
          } else { p.wait -= dt; if (p.wait <= 0 && p.att < 3) this.spawn(p); }
        }
      } else { const s = this.interp(p.id); if (s) { const was = p.alive; p.x = s[0]; p.y = s[1]; p.vy = s[2]; p.att = s[3]; p.alive = !!s[4]; p.best = s[5]; if (was && !p.alive) this.boom(p); } }
      p.g.visible = p.alive; p.g.position.x = p.x; p.g.position.y = p.y; p.g.rotation.z = damp(p.g.rotation.z, clamp(p.vy * 0.03, -0.35, 0.35) - 0.12, 10, dt); p.rot.rotation.y += dt * 38; p.tr.rotation.z += dt * 50;
    }
    const me = this.mine, f = (me && !me.gone && (me.alive || !me.done)) ? me : this.players.find(p => p.alive && !p.gone) || me;
    if (f) { this.cx = damp(this.cx, f.x + 7, 6, dt); const cy = this.mid(Math.max(0, this.cx - 4)); this.camera.position.set(this.cx, damp(this.camera.position.y, cy * 0.6 + f.y * 0.25, 4, dt), 19); this.camera.lookAt(this.cx, this.camera.position.y, 0); this.light.position.set(f.x + 2, f.y + 1, 3); this.env.focus(this.cx, 0, 0); }
    if (me && me.alive && Math.random() < dt * 30) this.parts.emit(1, me.x - 1.7, me.y + 0.2, 0, { col: 0x9adfff, speed: 0.6, life: 0.5, size: 0.14, vx: -3 });
    this.parts.update(dt); this.tags(1.2, 80);
    if (me) {
      const hearts = '🚁'.repeat(Math.max(0, 3 - me.att)) || '—';
      Hud.set('tl', `<div class="hb"><div class="hbig">${Math.floor(me.alive ? me.x : me.best)} m</div><div class="small">Best ${me.best} m · ${me.done ? 'All attempts used' : 'Attempts ' + hearts}</div></div>`);
    }
    const lb = this.players.filter(p => !p.gone).slice().sort((a, b) => Math.max(b.best, b.alive ? b.x : 0) - Math.max(a.best, a.alive ? a.x : 0)).slice(0, 6).map((p, i) => `<div class="kf" style="border-left:4px solid ${p.col}">${i + 1}. ${esc(p.name)} — ${Math.floor(Math.max(p.best, p.alive ? p.x : 0))} m</div>`).join('<br>');
    Hud.set('tr', lb);
    if (me && !this.over) {
      const dev = In.lastDevice, key = dev === 'pad' ? '<kbd>A</kbd> or <kbd>RT</kbd>' : dev === 'touch' ? 'the screen' : '<kbd>Space</kbd> or <kbd>Left mouse</kbd>';
      Hud.set('bot', me.done ? '<span class="hb">Run complete — watching the others</span>' : !this.started ? '' : me.alive && !me.go ? `<span class="hb y" style="font-size:20px">Hold ${key} to climb · let go to drop</span>` : !me.alive ? `<span class="hb">Crashed at ${me.last || 0} m · attempt ${Math.min(3, me.att + 1)} of 3 coming up</span>` : me.x < 40 && me.att === 0 ? `<span class="hb">Hold ${key} to climb · let go to drop</span>` : '');
    }
  }
  boom(p) { this.parts.emit(40, p.x, p.y, 0, { col: 0xff8a2a, speed: 7, life: 0.8, size: 0.5, grav: 6 }); this.parts.emit(20, p.x, p.y, 0, { col: 0xffffff, speed: 4, life: 0.5, size: 0.3 }); if (p.id === this.me) { sfx('boom'); E.shake = 0.5; } }
  getState(p) { return [+p.x.toFixed(2), +p.y.toFixed(2), +p.vy.toFixed(1), p.att, p.alive ? 1 : 0, p.best]; }
  hostEvent(from, n, d) { if (n === 'done') { const p = this.P[from]; if (p) this.fin[from] = clamp(+d.best || 0, 0, LEN); } return false; }
  onLeave(p) { this.fin[p.id] = p.best || 0; }
  hostUpdate() {
    const act = this.players.filter(p => !p.gone); if (act.every(p => this.fin[p.id] != null) || this.t > 170) this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.fin[p.id] ?? Math.max(p.best, Math.floor(p.x)), label: (this.fin[p.id] ?? Math.max(p.best, Math.floor(p.x))) + ' m' }))));
  }
}
