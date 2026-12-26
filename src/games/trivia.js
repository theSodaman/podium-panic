// Quiz Quake — multiple-choice trivia with one 50:50 lifeline and an all-or-nothing wager on the final question.
import { GameBase, THREE, E, clamp, Hud, sfx, In } from './base.js';
import { makeEnv, mat, glowMat, mesh, box, cyl, rbox, group, gridTex, damp, Particles } from '../engine.js';
import { TRIVIA, TRIVIA_CATS } from '../trivia_data.js';
import { setLayout } from '../input.js';
import { esc } from '../hud.js';

const ASK = 18, REV = 5, WAG = 9;
export class Trivia extends GameBase {
  static meta = { id: 'trivia', name: 'Quiz Quake', icon: '🧠', tag: 'trivia showdown', min: 1, best: 'hi',
    blurb: 'Esports, sport, world events and the Oscars — answer fast, then bet it all on the last question.',
    how: ['Four answers, one is right. Faster correct answers score more.', 'You get one 50:50 lifeline that removes two wrong answers.', 'On the final question you wager the points you have earned so far.'],
    single: 'Single game: ten questions from the category you choose (or mixed), with the wager on the last one.',
    controls: { kbm: 'Click an answer or press <kbd>1</kbd>–<kbd>4</kbd> · <kbd>Q</kbd> uses the 50:50', pad: 'D-pad to highlight, <kbd>A</kbd> to lock in · <kbd>Y</kbd> uses the 50:50', touch: 'Tap an answer · tap 50:50 to use your lifeline' } };
  static config({ R, party, opt, fresh }) {
    const n = party ? 4 : 10, cat = !party && opt.cat && opt.cat !== 'mix' ? opt.cat : null; let ids;
    if (cat) ids = fresh('q.' + cat, TRIVIA.filter(q => q.c === cat).map(q => q.id), n);
    else { // mixed: spread across categories, never repeating recent questions
      const cats = R.shuffle(TRIVIA_CATS.map(c => c.id)); ids = []; for (let i = 0; i < n; i++) { const c = cats[i % cats.length]; const got = fresh('q.' + c, TRIVIA.filter(q => q.c === c && !ids.includes(q.id)).map(q => q.id), 1); ids.push(got[0]); } ids = R.shuffle(ids);
    }
    return { qs: ids, ord: ids.map(() => R.shuffle([0, 1, 2, 3])) };
  }
  setup(cfg) {
    this.qs = cfg.qs.map(id => TRIVIA[id]).filter(Boolean); this.ord = cfg.ord; this.qi = -1; this.ph = 'idle'; this.pt = 0; this.sc = {}; this.ansd = {}; this.pick = -1; this.hid = []; this.life = true; this.sel = 0; this.wsel = 1; this.wag = null; this.rev = null; this.dirty = true;
    this.ans = {}; this.wg = {}; this.hp = 'idle'; this.ht = 1.2;
    for (const p of this.players) this.sc[p.id] = 0;
    const s = this.scene; this.env = makeEnv(s, 'studio', { shadow: 16, fogNear: 30, fogFar: 110 }); s.userData.bloom = 0.55;
    const fl = mesh(new THREE.CircleGeometry(40, 48), mat(0xffffff, { map: gridTex('#141848', '#2f39a0', 4, 256, { rep: [26, 26], lw: 3 }), r: 0.25, m: 0.4 }), 0, 0, 0, 2); fl.rotation.x = -Math.PI / 2; s.add(fl);
    const n = this.players.length, W = Math.min(2.1, 17 / n); this.pods = {};
    this.players.forEach((p, i) => { const x = (i - (n - 1) / 2) * W, z = -Math.abs(i - (n - 1) / 2) * 0.25; const g = group(s, x, 0, z); g.add(rbox(W * 0.8, 1.0, 0.9, mat(0x232a78, { r: 0.3, m: 0.5 }), 0, 0.5, 0.75, 0.06)); const lamp = box(W * 0.8, 0.1, 0.92, glowMat(0x35e0ff, 1), 0, 1.02, 0.75, 0); g.add(lamp); const c = this.addChar(p); c.g.position.set(x, 0, z); p.lamp = lamp; p.tagPos = new THREE.Vector3(x, 0, z); p.tagSelf = true; p.pose = null; });
    for (let i = 0; i < 20; i++) { const a = -1.3 + i / 19 * 2.6 + Math.PI, r = 16, h = 5 + (i * 7 % 5) * 1.6, c = [0xff4d8d, 0x35e0ff, 0xffd23f, 0x7c5cff][i % 4]; s.add(box(0.5, h, 0.5, mat(0x151a4a, { r: 0.4, m: 0.6 }), Math.sin(a) * r, h / 2, Math.cos(a) * r)); s.add(box(0.14, h * 0.8, 0.54, glowMat(c, 2.2), Math.sin(a) * r, h / 2, Math.cos(a) * r, 0)); }
    this.parts = new Particles(s, 400, false); this.camera.fov = 42; this.camera.position.set(0, 3.0, Math.max(9, n * 1.25)); this.camera.lookAt(0, 3.7, 0);
    setLayout({ buttons: [] });
    const el = this.el = Hud.el('tv', 'h', ''); el.style.cssText = 'inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:12px;padding:max(58px,8vh) 12px 12px;pointer-events:none';
    el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const [k, v] = b.dataset.k.split(':'); if (k === 'a') this.choose(+v); else if (k === 'l') this.lifeline(); else if (k === 'w') this.setWager(+v); });
  }
  correct(i) { return this.ord[i].indexOf(0); }
  choose(a) { if (this.ph !== 'ask' || this.pick >= 0 || this.hid.includes(a) || !this.mine) return; this.pick = a; sfx('click'); this.emit('ans', { i: this.qi, a, t: +(ASK - this.pt).toFixed(2) }); this.dirty = true; }
  lifeline() { if (this.ph !== 'ask' || !this.life || this.pick >= 0) return; this.life = false; const c = this.correct(this.qi), wrong = [0, 1, 2, 3].filter(x => x !== c); wrong.splice((this.qi * 7 + c) % 3, 1); this.hid = wrong; sfx('zap'); this.dirty = true; }
  setWager(k) { if (this.ph !== 'wager') return; this.wsel = k; const w = Math.round((this.sc[this.me] || 0) * [0, 0.5, 1][k]); this.wag = w; this.emit('wager', { w }); sfx('click'); this.dirty = true; }
  onEvent(n, d, from) {
    if (n === 'wg') { this.qi = d.i; this.ph = 'wager'; this.pt = WAG; this.wag = null; this.wsel = 1; this.rev = null; this.dirty = true; for (const p of this.locals) if (p.ai) { const w = Math.round(this.sc[p.id] * [0, 0.5, 1][Math.floor(Math.random() * 3)]); this.emit('wager', { w }, p.id); } else this.setWager(1); }
    else if (n === 'q') { this.qi = d.i; this.ph = 'ask'; this.pt = ASK; this.pick = -1; this.hid = []; this.ansd = {}; this.rev = null; this.sel = 0; this.dirty = true; sfx('pick'); for (const p of this.players) { p.pose = null; p.lamp.material.color.set(0x35e0ff).multiplyScalar(1); } for (const p of this.locals) if (p.ai) { p.botAt = 2 + Math.random() * 8; p.botA = Math.random() < 0.55 ? this.correct(d.i) : Math.floor(Math.random() * 4); } }
    else if (n === 'ans') { this.ansd[from] = true; const p = this.P[from]; if (p) p.lamp.material.color.set(0xffd23f).multiplyScalar(1.1); this.dirty = true; }
    else if (n === 'rev') { this.ph = 'reveal'; this.pt = REV; this.rev = d; this.sc = d.sc; this.dirty = true; const mine = d.g[this.me]; if (this.mine) sfx(mine > 0 ? 'correct' : 'wrong'); for (const p of this.players) { const ok = d.ok[p.id]; p.pose = ok ? 'cheer' : 'sad'; p.lamp.material.color.set(ok ? 0x4ade80 : 0xff5263).multiplyScalar(1.3); if (ok) this.parts.emit(14, p.tagPos.x, 2.4, p.tagPos.z, { col: 0xffd23f, speed: 3, life: 1, grav: 5, size: 0.2, hdr: 1 }); } }
  }
  hostEvent(from, n, d) {
    if (!d || typeof d !== 'object') return false;
    if (n === 'ans') { if (this.hp !== 'ask' || d.i !== this.qi || this.ans[from]) return false; this.ans[from] = { a: d.a | 0, t: clamp(+d.t || 0, 0, ASK) }; return { i: d.i }; }
    if (n === 'wager') { if (this.hp === 'wager') this.wg[from] = clamp(Math.round(+d.w || 0), 0, Math.max(0, this.sc[from] || 0)); return false; }
    return false;
  }
  hostUpdate(dt) {
    this.ht -= dt; const N = this.qs.length, act = this.players.filter(p => !p.gone);
    if (this.hp === 'ask' && act.every(p => this.ans[p.id]) && this.ht > 0.9) this.ht = 0.9;
    if (this.ht > 0) return;
    if (this.hp === 'idle' || this.hp === 'reveal') {
      const i = this.hp === 'idle' ? 0 : this.qi + 1; if (this.hp === 'reveal' && i >= N) { this.end(this.rankBy(act.map(p => ({ id: p.id, v: this.sc[p.id] || 0, label: (this.sc[p.id] || 0) + ' pts' })))); return; }
      this.ans = {}; if (i === N - 1 && N > 1) { this.hp = 'wager'; this.ht = WAG; this.wg = {}; this.cast('wg', { i }); } else { this.hp = 'ask'; this.ht = ASK + 0.3; this.cast('q', { i }); }
    } else if (this.hp === 'wager') { this.hp = 'ask'; this.ht = ASK + 0.3; this.cast('q', { i: this.qi }); }
    else if (this.hp === 'ask') {
      const c = this.correct(this.qi), final = this.qi === N - 1 && N > 1, g = {}, ok = {}, pk = {};
      for (const p of this.players) { const a = this.ans[p.id], right = !!a && a.a === c; ok[p.id] = right; pk[p.id] = a ? a.a : -1; let d; if (final) { const w = this.wg[p.id] || 0; d = right ? w + ((this.sc[p.id] || 0) <= 0 ? 100 : 0) : -w; } else d = right ? 100 + Math.round(50 * (1 - a.t / ASK)) : 0; g[p.id] = d; this.sc[p.id] = Math.max(0, (this.sc[p.id] || 0) + d); }
      this.hp = 'reveal'; this.ht = REV; this.cast('rev', { i: this.qi, c, g, ok, pk, sc: { ...this.sc } });
    }
  }
  update(dt) {
    if (this.started && this.pt > 0) this.pt -= dt;
    if (this.ph === 'ask') { for (const p of this.locals) if (p.ai && !this.ansd[p.id] && !p.sent && ASK - this.pt >= p.botAt) { p.sent = this.qi + 1; this.emit('ans', { i: this.qi, a: p.botA, t: ASK - this.pt }, p.id); } }
    for (const p of this.locals) if (p.sent && p.sent !== this.qi + 1) p.sent = 0;
    const c = this.input;
    if (c && this.mine) {
      if (this.ph === 'ask' && this.pick < 0) {
        for (let k = 0; k < 4; k++) if (c.p['swap' + (k + 1)]) this.choose(k);
        if (In.nav) { const s = this.sel; this.sel = In.nav === 'left' || In.nav === 'right' ? s ^ 1 : s ^ 2; this.dirty = true; }
        if (c.p.jump && In.lastDevice === 'pad') this.choose(this.sel); if (c.p.item) this.lifeline();
      } else if (this.ph === 'wager') { if (In.nav === 'left' || In.nav === 'right') this.setWager(clamp(this.wsel + (In.nav === 'right' ? 1 : -1), 0, 2)); for (let k = 0; k < 3; k++) if (c.p['swap' + (k + 1)]) this.setWager(k); }
    }
    for (const p of this.players) { if (p.ch) p.ch.anim(dt, { speed: 0, pose: p.pose }); }
    this.camera.position.x = Math.sin(this.rt * 0.2) * 1.2; this.camera.lookAt(0, 3.7, 0); this.parts.update(dt); this.env.focus(0, 0, 0);
    for (const p of this.players) { if (!p.gone) { const v = p.tagPos; } }
    this.tags(2.05, 200);
    const sec = Math.max(0, Math.ceil(this.pt)); if (sec !== this.lastSec) { this.lastSec = sec; this.dirty = true; if (this.ph === 'ask' && sec <= 5 && sec > 0 && this.pick < 0) sfx('tick'); }
    if (this.dirty) { this.dirty = false; this.draw(); }
    const bar = this.el.querySelector('.tbar i'); if (bar) bar.style.width = clamp(this.pt / (this.ph === 'ask' ? ASK : this.ph === 'wager' ? WAG : REV), 0, 1) * 100 + '%';
  }
  draw() {
    const el = this.el, N = this.qs.length, q = this.qs[this.qi], my = this.sc[this.me] || 0, L = 'ABCD';
    const board = this.players.filter(p => !p.gone).slice().sort((a, b) => (this.sc[b.id] || 0) - (this.sc[a.id] || 0)).map(p => `<div class="kf" style="border-left:4px solid ${p.col}">${esc(p.name)} ${this.sc[p.id] || 0}${this.ph === 'ask' && this.ansd[p.id] ? ' ✓' : ''}${this.rev ? ` <span class="${this.rev.g[p.id] > 0 ? 'gr' : this.rev.g[p.id] < 0 ? 'rd' : 'mut'}">${this.rev.g[p.id] > 0 ? '+' : ''}${this.rev.g[p.id] || 0}</span>` : ''}</div>`).join('<br>');
    Hud.set('tr', board); Hud.set('tl', `<div class="hb"><div class="hbig">${my} pts</div><div class="small">${this.qi >= 0 ? `Question ${this.qi + 1} of ${N}` : 'Get ready'}</div></div>`);
    if (!q || this.ph === 'idle') { el.innerHTML = ''; return; }
    const cat = TRIVIA_CATS.find(c => c.id === q.c), head = `<span class="tag" style="background:var(--v)">${cat.icon} ${cat.name}</span>`;
    if (this.ph === 'wager') {
      el.innerHTML = `${head}<div class="q">Final question — how much will you risk?</div><div class="mut" style="font-weight:700">A right answer adds your wager, a wrong one takes it away.${my <= 0 ? ' You have no points to risk, so a right answer is worth a flat 100.' : ''}</div>
      <div class="row" style="pointer-events:auto">${[['Play safe', 0], ['Half', 0.5], ['All in', 1]].map(([t, f], k) => `<button class="btn big ${this.wsel === k ? 'pri' : 'ghost'}" data-k="w:${k}">${t}<br>${Math.round(my * f)}</button>`).join('')}</div><div class="tbar"><i></i></div>`; return;
    }
    const c = this.correct(this.qi), rev = this.ph === 'reveal';
    el.innerHTML = `${head}<div class="q">${esc(q.q)}</div><div class="tbar"><i></i></div><div class="ans" style="pointer-events:auto">${this.ord[this.qi].map((ai, k) => `<button class="btn ${rev ? (k === c ? 'ok' : k === this.pick ? 'bad' : 'ghost') : this.pick === k ? 'pri' : ''} ${this.hid.includes(k) ? 'gone' : ''} ${!rev && this.pick < 0 && this.sel === k && In.lastDevice === 'pad' ? 'foc' : ''}" data-k="a:${k}"><b class="y">${L[k]}</b>&nbsp; ${esc(q.a[ai])}</button>`).join('')}</div>
      <div class="row" style="pointer-events:auto">${rev ? `<span class="hb">${this.rev.g[this.me] > 0 ? '<span class="gr">Correct! +' + this.rev.g[this.me] + '</span>' : this.pick < 0 ? 'No answer' : '<span class="rd">Wrong' + (this.rev.g[this.me] < 0 ? ' ' + this.rev.g[this.me] : '') + '</span>'}</span>` : `<button class="btn cy" data-k="l:1" ${this.life && this.pick < 0 ? '' : 'disabled'}>50:50 lifeline${this.life ? '' : ' (used)'}</button>${this.pick >= 0 ? '<span class="hb">Locked in — waiting for the others</span>' : ''}${this.wag != null && this.qi === N - 1 && N > 1 ? `<span class="hb y">Wager: ${this.wag}</span>` : ''}`}</div>`;
  }
  getState() { return null; }
  dispose() { Hud.drop('tv'); super.dispose(); }
}
