// Shared mini-game plumbing: lifecycle, countdown, local/remote players, state sync, events, results.
import { THREE, E, disposeScene, toScreen, clamp, lerp, lerpAng, Particles } from '../engine.js';
import { Character, outfitColor } from '../char.js';
import { In, ctrlFromInput, emptyCtrl, setLayout } from '../input.js';
import { Hud } from '../hud.js';
import { sfx } from '../audio.js';
import { hex } from '../items.js';
export { THREE, E, clamp, lerp, Hud, sfx, In };

export class GameBase {
  constructor(ctx) {
    this.ctx = ctx; this.players = ctx.players.map(p => ({ ...p })); this.P = Object.fromEntries(this.players.map(p => [p.id, p])); this.me = ctx.me; this.isHost = ctx.isHost; this.party = ctx.party;
    for (const p of this.players) { p.ai = !!p.bot || (p.id === this.me && ctx.auto); p.local = p.id === this.me || (this.isHost && !!p.bot); p.col = hex(outfitColor(p.look)); p.gone = false; }
    this.locals = this.players.filter(p => p.local); this.mine = this.P[this.me];
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500); this.t = 0; this.rt = 0; this.cd = -1; this.started = false; this.over = false; this.sendAcc = 0; this.rem = {}; this.angleIdx = []; this.discIdx = []; this.sendHz = 15;
    this.input = emptyCtrl(); this.cdLast = 0;
  }
  // ----- overridables -----
  setup(cfg) { } onStart() { } update(dt) { } hostUpdate(dt) { } getState(p) { return null; } onEvent(n, d, from) { } hostEvent(from, n, d) { return true; } ai(p, dt) { return emptyCtrl(); } onLeave(p) { }
  // ----- lifecycle -----
  begin() { this.cd = this.ctx.fast ? 0.01 : 3.4; this.cdLast = 4; }
  frame(dt) {
    this.rt += dt; this.input = this.mine && this.mine.ai ? null : In.block ? emptyCtrl() : ctrlFromInput(); // a pause menu or overlay owns the input
    if (this.cd > 0) {
      this.cd -= dt; const n = Math.ceil(this.cd - 0.4);
      if (n !== this.cdLast && n > 0 && n <= 3) { this.cdLast = n; Hud.big(String(n)); sfx('beep'); }
      if (this.cd <= 0) { this.cd = -1; this.started = true; Hud.big('GO!', 800); sfx('go'); this.onStart(); }
    } else if (this.started && !this.over) this.t += dt;
    this.update(dt);
    if (this.isHost && this.started && !this.over) this.hostUpdate(dt);
    this.sendAcc += dt; if (this.sendAcc >= 1 / this.sendHz) { this.sendAcc = 0; for (const p of this.locals) { if (p.gone) continue; const s = this.getState(p); if (s) this.ctx.sendState(p.id, s); } }
  }
  ctrl(p, dt) { if (p.ai) return this.ai(p, dt) || emptyCtrl(); return p.id === this.me ? (this.input || emptyCtrl()) : emptyCtrl(); }
  syncT(ht) { if (!this.isHost && this.started && !this.over && Math.abs(ht - this.t) > 0.04) this.t += (ht - this.t) * (Math.abs(ht - this.t) > 1 ? 1 : 0.15); }
  // ----- networking -----
  emit(n, d, from) { this.ctx.emit(n, d, from || this.me); }
  cast(n, d) { if (this.isHost) this.ctx.cast(n, d); }
  pushState(pid, s) { const p = this.P[pid]; if (!p || p.local || !Array.isArray(s)) return; for (let i = 0; i < s.length; i++) if (typeof s[i] !== 'number' || !isFinite(s[i])) return; const b = this.rem[pid] || (this.rem[pid] = []); b.push({ t: this.rt, s }); if (b.length > 24) b.shift(); }
  interp(pid, delay = 0.11) {
    const b = this.rem[pid]; if (!b || !b.length) return null; const rt = this.rt - delay; let i = b.length - 1; while (i > 0 && b[i].t > rt) i--;
    const A = b[i], B = b[i + 1]; if (!B || A.t >= rt) return A.s; const k = clamp((rt - A.t) / Math.max(B.t - A.t, 1e-4), 0, 1), o = new Array(A.s.length);
    for (let j = 0; j < o.length; j++) o[j] = this.discIdx.includes(j) ? (k < 0.5 ? A.s[j] : B.s[j]) : this.angleIdx.includes(j) ? lerpAng(A.s[j], B.s[j], k) : lerp(A.s[j], B.s[j], k);
    return o;
  }
  latest(pid) { const b = this.rem[pid]; return b && b.length ? b[b.length - 1].s : null; }
  left(pid) { const p = this.P[pid]; if (p && !p.gone) { p.gone = true; if (p.ch) p.ch.g.visible = false; this.onLeave(p); } }
  // ----- helpers -----
  addChar(p, o = {}) { const c = new Character(p.look, o); p.ch = c; this.scene.add(c.g); return c; }
  alive() { return this.players.filter(p => !p.gone); }
  // rows: [{id, v, tb?, label, bonus?}] -> ranked results (ties share a rank)
  rankBy(rows, desc = true) {
    const s = rows.slice().sort((a, b) => (desc ? b.v - a.v : a.v - b.v) || ((b.tb || 0) - (a.tb || 0)));
    let rank = 0; return s.map((r, i) => { if (i === 0 || r.v !== s[i - 1].v || (r.tb || 0) !== (s[i - 1].tb || 0)) rank = i + 1; return { id: r.id, rank, label: r.label ?? String(r.v), bonus: r.bonus || 0, v: r.v }; });
  }
  end(res) { if (!this.isHost || this.over) return; this.over = true; this.ctx.finish(res); }
  stop() { this.over = true; }
  tags(yOff = 2.1, max = 60) {
    for (const p of this.players) {
      if (p.gone || !p.tagPos || p.id === this.me && !p.tagSelf) { Hud.tag(p.id, null); continue; }
      const v = p.tagPos, d = this.camera.position.distanceTo(v); const s = d < max ? toScreen(v.x, v.y + yOff, v.z, this.camera) : null; Hud.tag(p.id, s, p.name, p.tagCol || p.col);
    }
  }
  fmtTime(s) { const m = Math.floor(s / 60); return m + ':' + (s % 60).toFixed(2).padStart(5, '0'); }
  dispose() { Hud.clear(); setLayout(null); disposeScene(this.scene); this.scene = null; }
}
// ------- tiny collision helpers shared by several games -------
// Axis-aligned character body vs. static/moving boxes. Boxes: {x,y,z,hx,hy,hz, on?:bool, vx?,vy?,vz?}
export class Body {
  constructor(hw = 0.3, h = 1.7) { this.x = 0; this.y = 0; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0; this.hw = hw; this.h = h; this.ground = null; this.hitHead = false; this.wall = false; }
  overlap(b, x, y, z) { return b.on !== false && Math.abs(x - b.x) < this.hw + b.hx && Math.abs(z - b.z) < this.hw + b.hz && y < b.y + b.hy && y + this.h > b.y - b.hy; }
  // Moves by velocity*dt in sub-steps, resolving one axis at a time so the body can never tunnel through a box.
  move(dt, boxes, stepUp = 0.3) {
    const sp = Math.max(Math.abs(this.vx), Math.abs(this.vy), Math.abs(this.vz)) * dt, n = Math.max(1, Math.ceil(sp / 0.2)), h = dt / n; this.wall = false; this.hitHead = false; let ground = null;
    for (let s = 0; s < n; s++) {
      // carried by the platform we stand on
      if (this.ground && this.ground.vx !== undefined) { this.x += this.ground.vx * h; this.z += this.ground.vz * h; if (this.ground.vy > 0) this.y += this.ground.vy * h; }
      this.x += this.vx * h; for (const b of boxes) if (this.overlap(b, this.x, this.y, this.z)) { const top = b.y + b.hy; if (top - this.y <= stepUp && this.vy <= 0.01 && !this.blocked(boxes, this.x, top + 0.001, this.z)) { this.y = top; continue; } this.x = this.vx > 0 || (this.vx === 0 && this.x < b.x) ? b.x - b.hx - this.hw - 1e-4 : b.x + b.hx + this.hw + 1e-4; this.vx = 0; this.wall = true; }
      this.z += this.vz * h; for (const b of boxes) if (this.overlap(b, this.x, this.y, this.z)) { const top = b.y + b.hy; if (top - this.y <= stepUp && this.vy <= 0.01 && !this.blocked(boxes, this.x, top + 0.001, this.z)) { this.y = top; continue; } this.z = this.vz > 0 || (this.vz === 0 && this.z < b.z) ? b.z - b.hz - this.hw - 1e-4 : b.z + b.hz + this.hw + 1e-4; this.vz = 0; this.wall = true; }
      this.y += this.vy * h; ground = null;
      for (const b of boxes) if (this.overlap(b, this.x, this.y, this.z)) { if (this.vy > 0 && this.y + this.h * 0.5 < b.y) { this.y = b.y - b.hy - this.h - 1e-4; this.vy = 0; this.hitHead = true; } else { this.y = b.y + b.hy; if (this.vy < 0) this.vy = 0; ground = b; } }
      if (!ground && this.vy <= 0) for (const b of boxes) if (b.on !== false && Math.abs(this.x - b.x) < this.hw + b.hx && Math.abs(this.z - b.z) < this.hw + b.hz && Math.abs(this.y - (b.y + b.hy)) < 0.06) { this.y = b.y + b.hy; ground = b; break; }
      this.ground = ground;
    }
    return ground;
  }
  blocked(boxes, x, y, z) { for (const b of boxes) if (this.overlap(b, x, y, z)) return true; return false; }
}
// Ray vs axis-aligned boxes; returns nearest hit distance (or Infinity). Boxes as above.
export function rayBoxes(ox, oy, oz, dx, dy, dz, boxes, maxD = 1e9) {
  let best = maxD;
  for (const b of boxes) {
    if (b.on === false || b.noRay) continue; let t0 = 0, t1 = best, ok = true;
    for (let a = 0; a < 3; a++) { const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, c = a === 0 ? b.x : a === 1 ? b.y : b.z, h = a === 0 ? b.hx : a === 1 ? b.hy : b.hz; if (Math.abs(d) < 1e-9) { if (o < c - h || o > c + h) { ok = false; break; } } else { let ta = (c - h - o) / d, tb = (c + h - o) / d; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) { ok = false; break; } } }
    if (ok && t0 < best) best = t0;
  }
  return best;
}
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) { const mx = ox - cx, my = oy - cy, mz = oz - cz, b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - r * r; if (c > 0 && b > 0) return Infinity; const disc = b * b - c; if (disc < 0) return Infinity; return Math.max(0, -b - Math.sqrt(disc)); }
