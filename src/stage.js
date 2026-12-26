// The 3D backdrop behind the menus: your character on a lit stage, the locker preview and the medal podium.
import { THREE, E, makeEnv, setScene, mat, glowMat, mesh, cyl, box, rbox, group, gridTex, Particles, damp, TAU } from './engine.js';
import { Character, makeKart, makeBall } from './char.js';
import { P } from './profile.js';
import { ITEM } from './items.js';

export class Stage {
  constructor() {
    const s = this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400); this.m = 'menu'; this.t = 0; this.chars = []; this.propKind = null; this.propObj = null;
    this.env = makeEnv(s, 'studio', { shadow: 9, fogNear: 22, fogFar: 90, envI: 0.9 }); s.userData.bloom = 0.3;
    const fl = mesh(new THREE.CircleGeometry(60, 64), mat(0xffffff, { map: gridTex('#1b1f55', '#3a43a8', 4, 256, { rep: [40, 40], lw: 3 }), r: 0.28, m: 0.35 }), 0, 0, 0, 2); fl.rotation.x = -Math.PI / 2; s.add(fl);
    this.plat = group(s); this.plat.add(cyl(1.5, 1.7, 0.3, mat(0x2a2f7a, { r: 0.3, m: 0.5 }), 0, 0.15, 0, 48)); const ring = mesh(new THREE.TorusGeometry(1.55, 0.05, 8, 64), glowMat(0x35e0ff, 1.5), 0, 0.31, 0, 0); ring.rotation.x = Math.PI / 2; this.plat.add(ring);
    const cols = [0xff4d8d, 0x35e0ff, 0xffd23f, 0x7c5cff];
    for (let i = 0; i < 26; i++) { const a = -2.2 + i / 25 * 4.4 + Math.PI, r = 15 + (i % 3) * 2.5, h = 4 + ((i * 7) % 5) * 2.2; s.add(box(0.5, h, 0.5, mat(0x161a4a, { r: 0.4, m: 0.6 }), Math.sin(a) * r, h / 2, Math.cos(a) * r)); s.add(box(0.14, h * 0.8, 0.54, glowMat(cols[i % 4], 2.2), Math.sin(a) * r, h / 2, Math.cos(a) * r, 0)); }
    this.floaters = []; for (let i = 0; i < 16; i++) { const g = i % 3 === 0 ? new THREE.OctahedronGeometry(0.35) : i % 3 === 1 ? new THREE.TorusGeometry(0.3, 0.1, 8, 16) : new THREE.IcosahedronGeometry(0.3); const m = mesh(g, mat(cols[i % 4], { r: 0.25, m: 0.4, e: cols[i % 4], ei: 0.35 }), -9 + (i * 37 % 18), 2 + (i * 13 % 6), -5 - (i * 29 % 9)); s.add(m); this.floaters.push(m); }
    for (const [x, z, c] of [[-4, 3, 0xff4d8d], [4, 3, 0x35e0ff]]) { const l = new THREE.PointLight(c, 30, 14); l.position.set(x, 3, z); s.add(l); }
    this.parts = new Particles(s, 500, false); this.pod = group(s); this.pod.visible = false; this.podChars = [];
    this.cam = { p: new THREE.Vector3(0, 1.6, 7), l: new THREE.Vector3(0, 1.1, 0) }; this.camera.position.copy(this.cam.p);
  }
  refresh() {
    for (const c of this.chars) this.scene.remove(c.g); this.chars = [];
    const c = new Character(P().look); c.g.position.set(0, 0.3, 0); this.scene.add(c.g); this.chars.push(c); this.me = c; this.prop(this.propKind);
  }
  prop(kind) {
    this.propKind = kind; if (this.propObj) { this.scene.remove(this.propObj); this.propObj = null; }
    if (kind === 'kart') { const k = makeKart(P().look); k.g.position.set(0, 0.3, 0); k.g.scale.setScalar(0.9); this.propObj = k.g; this.scene.add(k.g); }
    if (kind === 'ball') { const b = makeBall(P().look, 0.9); b.position.set(0, 1.2, 0); this.propObj = b; this.scene.add(b); }
    if (this.me) this.me.g.visible = !kind || this.m !== 'locker';
  }
  requality() { this.env.sun.shadow.mapSize.setScalar(E.shadowSize); if (this.env.sun.shadow.map) { this.env.sun.shadow.map.dispose(); this.env.sun.shadow.map = null; } }
  setPodium(m) {
    for (const c of this.podChars) this.pod.remove(c.g); this.podChars = []; this.pod.clear();
    const H = [1.3, 0.9, 0.6], X = [0, -1.9, 1.9], C = [0xffc93a, 0xcfd6e4, 0xc9793f];
    for (let i = 0; i < 3; i++) { this.pod.add(rbox(1.7, H[i], 1.5, mat(0x2a2f7a, { r: 0.35, m: 0.4 }), X[i], H[i] / 2 + 0.3, 0, 0.08)); this.pod.add(box(1.72, 0.12, 1.52, glowMat(C[i], 1.6), X[i], H[i] + 0.25, 0, 0)); }
    const top = m.final.filter(r => r.place <= 3).slice(0, 3);
    top.forEach((r, i) => { const pl = m.players.find(p => p.id === r.id); if (!pl) return; const slot = Math.min(r.place - 1, 2), used = this.podChars.filter(c => c.slot === slot).length; const c = new Character(pl.look); c.slot = slot; c.emote = (ITEM[c.look.emote] || { id: 'emote.cheer' }).id.split('.')[1]; c.g.position.set(X[slot] + used * 0.7 - (used ? 0.35 : 0), H[slot] + 0.3, 0); this.pod.add(c.g); this.podChars.push(c); });
  }
  mode(m) {
    this.m = m; if (m === 'off') return; setScene(this.scene, this.camera);
    const pod = m === 'podium'; this.pod.visible = pod; this.plat.visible = !pod; if (this.me) this.me.g.visible = !pod && !(m === 'locker' && this.propKind); if (this.propObj) this.propObj.visible = m === 'locker';
  }
  update(dt) {
    if (this.m === 'off') return; this.t += dt; const t = this.t, wide = E.w / Math.max(E.h, 1) > 1.25;
    let cp, cl;
    if (this.m === 'podium') { cp = [Math.sin(t * 0.25) * 2.2 - (wide ? 1.6 : 0), 2.6, 8.2]; cl = [wide ? -1.6 : 0, 1.7, 0]; if (Math.random() < dt * 40) this.parts.emit(2, (Math.random() - .5) * 6, 5.5, (Math.random() - .5) * 2, { col: [0xff4d8d, 0x35e0ff, 0xffd23f, 0x4ade80][Math.floor(Math.random() * 4)], speed: 1, life: 2.6, grav: 2.2, size: 0.2, hdr: 1 }); }
    else if (this.m === 'locker') { cp = [wide ? -2.0 : 0, 1.5, 5.6]; cl = [wide ? -1.6 : 0, 1.15, 0]; }
    else { cp = [wide ? -2.6 : 0, 1.55, 6.6]; cl = [wide ? -2.0 : 0, 1.2, 0]; }
    this.cam.p.set(damp(this.cam.p.x, cp[0], 4, dt), damp(this.cam.p.y, cp[1], 4, dt), damp(this.cam.p.z, cp[2], 4, dt)); this.cam.l.set(damp(this.cam.l.x, cl[0], 4, dt), damp(this.cam.l.y, cl[1], 4, dt), damp(this.cam.l.z, cl[2], 4, dt));
    this.camera.position.copy(this.cam.p); this.camera.lookAt(this.cam.l);
    if (this.me) { this.me.g.rotation.y = this.m === 'locker' ? t * 0.7 : Math.sin(t * 0.4) * 0.35 + 0.15; this.me.anim(dt, { speed: 0, pose: this.m === 'menu' && Math.floor(t / 6) % 3 === 2 ? 'wave' : null }); }
    if (this.propObj && this.propObj.visible) this.propObj.rotation.y = t * 0.7;
    for (const c of this.podChars) c.anim(dt, { speed: 0, pose: c.emote || 'cheer' });
    this.floaters.forEach((f, i) => { f.rotation.x += dt * (0.3 + i * 0.02); f.rotation.y += dt * 0.4; f.position.y += Math.sin(t * 0.6 + i) * dt * 0.25; });
    this.parts.update(dt); this.env.focus(0, 0, 0);
  }
}
