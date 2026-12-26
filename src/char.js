// Procedural characters, cosmetics, karts and balls.
import { THREE, mat, glowMat, mesh, sph, cyl, box, rbox, group, ctex, TAU, damp, clamp } from './engine.js';
import { ITEM, cleanLook, hex } from './items.js';

function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
function patternTex(it, size = 128) {
  return ctex(size, size, (g, w, h) => {
    const a = hex(it.a), b = hex(it.b); g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.strokeStyle = b; const u = w / 8;
    switch (it.p) {
      case 'hoops': for (let y = u; y < h; y += u * 2.6) g.fillRect(0, y, w, u * 0.9); break;
      case 'stripes': for (let x = 0; x < w; x += u) g.fillRect(x, 0, u * 0.22, h); break;
      case 'check': for (let y = 0; y < 8; y++)for (let x = 0; x < 8; x++)if ((x + y) % 2) g.fillRect(x * u, y * u, u, u); break;
      case 'stars': for (let y = 0; y < 3; y++)for (let x = 0; x < 4; x++)star(g, (x + (y % 2 ? 0.5 : 0)) * u * 2 + u * 0.5, y * u * 2.7 + u * 1.3, u * 0.7); break;
      case 'camo': for (let i = 0; i < 26; i++) { g.fillStyle = i % 3 ? b : '#7d8f52'; g.beginPath(); g.ellipse((i * 53) % w, (i * 97) % h, u * (0.6 + (i % 4) * 0.3), u * (0.4 + (i % 3) * 0.3), i, 0, TAU); g.fill(); } break;
      case 'hazard': g.lineWidth = u * 0.9; for (let x = -h; x < w + h; x += u * 2) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } break;
      case 'hearts': for (let y = 0; y < 3; y++)for (let x = 0; x < 4; x++) { const cx = (x + (y % 2 ? 0.5 : 0)) * u * 2 + u * 0.5, cy = y * u * 2.7 + u * 1.2, r = u * 0.42; g.beginPath(); g.arc(cx - r * 0.5, cy, r * 0.55, 0, TAU); g.arc(cx + r * 0.5, cy, r * 0.55, 0, TAU); g.fill(); g.beginPath(); g.moveTo(cx - r, cy + r * 0.2); g.lineTo(cx, cy + r * 1.3); g.lineTo(cx + r, cy + r * 0.2); g.fill(); } break;
      case 'bolt': g.lineWidth = u * 0.7; g.lineJoin = 'miter'; g.beginPath(); for (let x = 0; x <= 8; x++)g.lineTo(x * u, h * 0.5 + (x % 2 ? -u : u) * 0.9); g.stroke(); break;
      case 'flames': for (let x = 0; x < 8; x++) { const cx = x * u + u / 2, t = u * (2.4 + (x % 3) * 0.9); g.beginPath(); g.moveTo(cx - u * 0.6, h); g.quadraticCurveTo(cx - u * 0.5, h - t * 0.6, cx, h - t); g.quadraticCurveTo(cx + u * 0.5, h - t * 0.6, cx + u * 0.6, h); g.fill(); } g.fillStyle = '#ffd23f'; for (let x = 0; x < 8; x++) { const cx = x * u + u / 2, t = u * (1.2 + (x % 3) * 0.5); g.beginPath(); g.moveTo(cx - u * 0.35, h); g.quadraticCurveTo(cx, h - t * 1.4, cx + u * 0.35, h); g.fill(); } break;
      case 'fade': { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, b); gr.addColorStop(1, a); g.fillStyle = gr; g.fillRect(0, 0, w, h); } break;
      case 'tux': g.beginPath(); g.moveTo(0, 0); g.lineTo(u * 1.1, 0); g.lineTo(0, h * 0.8); g.fill(); g.beginPath(); g.moveTo(w, 0); g.lineTo(w - u * 1.1, 0); g.lineTo(w, h * 0.8); g.fill(); g.fillStyle = '#e8413c'; g.fillRect(0, u * 0.3, u * 0.5, u * 0.5); g.fillRect(w - u * 0.5, u * 0.3, u * 0.5, u * 0.5); break;
      case 'grid': g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * u, 0); g.lineTo(i * u, h); g.moveTo(0, i * u); g.lineTo(w, i * u); g.stroke(); } break;
      case 'half': g.fillRect(0, 0, w, h / 2); break;
      case 'wedge': for (let x = 0; x < 8; x += 2) g.fillRect(x * u, 0, u, h); break;
      case 'dot': g.beginPath(); g.arc(w / 4, h / 2, u * 1.1, 0, TAU); g.fill(); g.beginPath(); g.arc(w * 0.75, h / 2, u * 1.1, 0, TAU); g.fill(); break;
      case 'dots': for (let y = 0; y < 4; y++)for (let x = 0; x < 6; x++) { g.beginPath(); g.arc((x + (y % 2) * 0.5) * w / 6 + u * 0.4, y * h / 4 + u, u * 0.55, 0, TAU); g.fill(); } break;
      case 'blobs': for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse((i * 61) % w, (i * 37 + 20) % h, u * (0.8 + (i % 3) * 0.5), u * (0.5 + (i % 4) * 0.3), i * 1.3, 0, TAU); g.fill(); } break;
    }
  });
}
const gold = () => mat(0xffc93a, { m: 1, r: 0.25 });
const HATS = {
  cap(c) { const g = group(); g.add(mesh(new THREE.SphereGeometry(0.315, 20, 10, 0, TAU, 0, Math.PI / 2), mat(c.a, { r: 0.7 }), 0, 0.03, 0)); const b = cyl(0.2, 0.2, 0.03, mat(c.a, { r: 0.7 }), 0, 0.06, 0.27, 16); b.scale.set(1, 1, 1.1); g.add(b); g.add(sph(0.035, mat(c.b), 0, 0.345, 0)); return g; },
  beanie(c) { const g = group(); g.add(mesh(new THREE.SphereGeometry(0.32, 20, 10, 0, TAU, 0, Math.PI / 2), mat(c.a, { r: 0.95 }), 0, 0.02, 0)); g.add(mesh(new THREE.TorusGeometry(0.31, 0.045, 8, 24), mat(c.b, { r: 0.95 }), 0, 0.04, 0)); g.children[1].rotation.x = Math.PI / 2; g.add(sph(0.08, mat(c.b, { r: 1 }), 0, 0.37, 0)); return g; },
  cone() { const g = group(); const m = mesh(new THREE.ConeGeometry(0.15, 0.4, 16), mat(0xff4d8d, { r: 0.5 }), 0.05, 0.44, 0); m.rotation.z = -0.18; g.add(m); g.add(sph(0.045, mat(0xffd23f), 0.09, 0.64, 0)); return g; },
  headphones() { const g = group(); const t = mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 20, Math.PI), mat(0x222230, { r: 0.4 })); g.add(t); for (const s of [-1, 1]) { const e = cyl(0.11, 0.11, 0.08, mat(0x222230, { r: 0.4 }), s * 0.32, 0, 0, 16); e.rotation.z = Math.PI / 2; g.add(e); const r = cyl(0.07, 0.07, 0.085, glowMat(0x35e0ff, 2), s * 0.325, 0, 0, 16); r.rotation.z = Math.PI / 2; g.add(r); } return g; },
  tophat() { const g = group(); g.add(cyl(0.2, 0.19, 0.36, mat(0x15151c, { r: 0.35 }), 0, 0.44, 0)); g.add(cyl(0.33, 0.33, 0.03, mat(0x15151c, { r: 0.35 }), 0, 0.26, 0)); g.add(cyl(0.2, 0.2, 0.06, mat(0xe8413c), 0, 0.31, 0)); return g; },
  chef() { const g = group(); g.add(cyl(0.22, 0.21, 0.22, mat(0xffffff, { r: 0.9 }), 0, 0.36, 0)); const p = sph(0.28, mat(0xffffff, { r: 0.9 }), 0, 0.56, 0); p.scale.y = 0.7; g.add(p); return g; },
  mohawk(c) { const g = group(); for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.36; const m = mesh(new THREE.ConeGeometry(0.06, 0.22, 6), mat(c.b === 0xffffff ? 0xff4d8d : c.b, { r: 0.6 }), 0, Math.cos(a) * 0.34, Math.sin(a) * 0.34); m.rotation.x = a; g.add(m); } return g; },
  antenna() { const g = group(); g.add(cyl(0.012, 0.012, 0.32, mat(0x888899, { m: 1, r: 0.3 }), 0, 0.44, 0, 6)); g.add(sph(0.06, glowMat(0xff3d3d, 3), 0, 0.62, 0)); return g; },
  horns() { const g = group(); for (const s of [-1, 1]) { const m = mesh(new THREE.ConeGeometry(0.07, 0.3, 10), mat(0xc81e2a, { r: 0.4 }), s * 0.2, 0.34, 0.02); m.rotation.z = -s * 0.5; g.add(m); } return g; },
  viking() { const g = group(); g.add(mesh(new THREE.SphereGeometry(0.32, 20, 10, 0, TAU, 0, Math.PI / 2), mat(0x9aa4b8, { m: 1, r: 0.35 }), 0, 0.03, 0)); for (const s of [-1, 1]) { const m = mesh(new THREE.ConeGeometry(0.06, 0.34, 10), mat(0xf4ecd8, { r: 0.5 }), s * 0.34, 0.24, 0); m.rotation.z = -s * 0.9; g.add(m); } g.add(mesh(new THREE.TorusGeometry(0.315, 0.03, 8, 24), gold(), 0, 0.05, 0)); g.children[3].rotation.x = Math.PI / 2; return g; },
  wizard() { const g = group(); const m = mesh(new THREE.ConeGeometry(0.24, 0.62, 16), mat(0x3a2a9a, { r: 0.8 }), 0, 0.54, -0.02); m.rotation.x = -0.12; g.add(m); g.add(cyl(0.4, 0.4, 0.03, mat(0x3a2a9a, { r: 0.8 }), 0, 0.23, 0)); g.add(sph(0.05, glowMat(0xffd23f, 2.5), 0, 0.52, 0.2)); return g; },
  pirate() { const g = group(); const m = cyl(0.36, 0.3, 0.2, mat(0x1a1a22, { r: 0.6 }), 0, 0.3, 0, 3); m.rotation.y = Math.PI; g.add(m); g.add(sph(0.05, mat(0xffffff), 0, 0.31, 0.19)); g.add(mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 3), gold(), 0, 0.4, 0)); g.children[2].rotation.x = Math.PI / 2; g.children[2].rotation.z = Math.PI / 2; return g; },
  astro() { const g = group(); g.add(sph(0.43, new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false }), 0, 0.02, 0, 24, 0)); g.add(mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 24), mat(0xe8ecf4, { r: 0.4 }), 0, -0.3, 0)); g.children[1].rotation.x = Math.PI / 2; return g; },
  halo() { const g = group(); const m = mesh(new THREE.TorusGeometry(0.2, 0.028, 8, 28), glowMat(0xffe27a, 3), 0, 0.5, 0, 0); m.rotation.x = Math.PI / 2; g.add(m); g.userData.bob = m; return g; },
  crown() { const g = group(); g.add(mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.13, 20, 1, true), mat(0xffc93a, { m: 1, r: 0.22, side: THREE.DoubleSide }), 0, 0.34, 0)); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.add(mesh(new THREE.ConeGeometry(0.045, 0.13, 6), gold(), Math.sin(a) * 0.21, 0.46, Math.cos(a) * 0.21)); g.add(sph(0.028, glowMat([0xff3d6a, 0x35e0ff, 0x4ade80][i % 3], 2.5), Math.sin(a) * 0.215, 0.34, Math.cos(a) * 0.215, 8)); } return g; },
};
function wingShape(dragon) { const s = new THREE.Shape(); s.moveTo(0, 0); if (dragon) { s.lineTo(0.75, 0.5); s.lineTo(0.62, 0.12); s.lineTo(0.5, -0.02); s.lineTo(0.42, -0.3); s.lineTo(0.28, -0.12); s.lineTo(0.16, -0.38); s.lineTo(0, -0.2); } else { s.quadraticCurveTo(0.35, 0.6, 0.8, 0.5); s.quadraticCurveTo(0.7, 0.2, 0.55, 0.05); s.quadraticCurveTo(0.5, -0.2, 0.3, -0.25); s.quadraticCurveTo(0.2, -0.4, 0, -0.3); } return new THREE.ShapeGeometry(s, 6); }
const BACKS = {
  pack(c) { const g = group(); g.add(rbox(0.36, 0.42, 0.18, mat(c.b === 0xffffff ? 0x3a4a8a : c.b, { r: 0.8 }), 0, 0, -0.1, 0.07)); g.add(rbox(0.26, 0.16, 0.08, mat(c.a, { r: 0.8 }), 0, -0.08, -0.2, 0.03)); return g; },
  cape(c) { const g = group(); const geo = new THREE.PlaneGeometry(0.56, 0.86, 4, 6); geo.translate(0, -0.43, 0); const m = mesh(geo, mat(c.a, { r: 0.85, side: THREE.DoubleSide }), 0, 0.24, -0.06); m.rotation.x = 0.22; g.add(m); g.userData.cape = m; return g; },
  shield() { const g = group(); const m = cyl(0.3, 0.3, 0.05, mat(0x9aa4b8, { m: 1, r: 0.3 }), 0, 0, -0.1, 24); m.rotation.x = Math.PI / 2; g.add(m); const s = cyl(0.12, 0.12, 0.07, mat(0xe8413c, { r: 0.4 }), 0, 0, -0.1, 16); s.rotation.x = Math.PI / 2; g.add(s); return g; },
  balloon() { const g = group(); g.add(cyl(0.006, 0.006, 0.9, mat(0xffffff), -0.2, 0.5, -0.1, 4)); const b = sph(0.2, mat(0xff4d8d, { r: 0.15, cc: 1 }), -0.2, 1.1, -0.1); b.scale.y = 1.2; g.add(b); g.userData.sway = g; return g; },
  katana() { const g = group(); const k = group(g); k.rotation.z = 0.75; k.add(box(0.035, 0.9, 0.05, mat(0x1a1a22, { r: 0.4 }), 0, 0, -0.08)); k.add(box(0.045, 0.24, 0.06, mat(0xe8413c), 0, 0.56, -0.08)); k.add(cyl(0.06, 0.06, 0.02, gold(), 0, 0.44, -0.08, 12)); return g; },
  jet() { const g = group(); g.userData.jets = []; for (const s of [-1, 1]) { g.add(cyl(0.1, 0.1, 0.42, mat(0xd8e0ea, { m: 1, r: 0.3 }), s * 0.13, 0, -0.14, 14)); g.add(mesh(new THREE.ConeGeometry(0.1, 0.12, 14), mat(0xe8413c), s * 0.13, 0.27, -0.14)); const f = mesh(new THREE.ConeGeometry(0.07, 0.3, 10), glowMat(0xff9a2a, 3, { add: 1 }), s * 0.13, -0.36, -0.14, 0); f.rotation.x = Math.PI; g.add(f); g.userData.jets.push(f); } return g; },
  wings() { return wingsOf(false, mat(0xffffff, { r: 0.6, side: THREE.DoubleSide, e: 0xffffff, ei: 0.25 })); },
  dragon() { return wingsOf(true, mat(0x8a1420, { r: 0.5, side: THREE.DoubleSide, e: 0xff3010, ei: 0.3 })); },
};
function wingsOf(d, m) { const g = group(); g.userData.wings = []; for (const s of [-1, 1]) { const p = group(g, s * 0.06, 0.08, -0.12); const w = mesh(wingShape(d), m); w.scale.set(s * 1.05, 1.05, 1); p.add(w); p.userData.s = s; g.userData.wings.push(p); } return g; }

const HEAD_Y = 1.47;
export class Character {
  constructor(look, o = {}) {
    this.g = new THREE.Group(); this.body = group(this.g); this.ph = Math.random() * 6; this.cur = { aL: 0, aR: 0, lL: 0, lR: 0, aLz: 0.14, aRz: -0.14, by: 0, lean: 0, tw: 0, hx: 0 }; this.punchT = 0; this.o = o;
    this.setLook(look);
  }
  setLook(look) {
    look = this.look = cleanLook(look); const b = this.body;
    b.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); b.clear();
    const sk = ITEM[look.skin], of = ITEM[look.outfit];
    const skin = this.skinM = mat(sk.c, { r: sk.rough ?? 0.55, m: sk.metal || 0, e: sk.e, ei: sk.ei });
    const tex = patternTex(of); const fit = this.fitM = mat(0xffffff, { map: tex, r: of.metal ? 0.3 : 0.6, m: of.metal ? 0.9 : 0 });
    if (of.glow) { fit.emissive = new THREE.Color(of.b); fit.emissiveMap = tex; fit.emissiveIntensity = 0.9; }
    const limb = mat(of.a, { r: 0.6, m: of.metal ? 0.9 : 0 }), shoe = mat(of.b === 0xffffff ? 0xf2f2f2 : of.b, { r: 0.5 });
    const prof = [[0, 0.52], [0.17, 0.53], [0.26, 0.62], [0.295, 0.8], [0.28, 0.98], [0.22, 1.12], [0.12, 1.2], [0, 1.21]].map(p => new THREE.Vector2(p[0], p[1]));
    b.add(mesh(new THREE.LatheGeometry(prof, 24), fit));
    const head = this.head = group(b, 0, HEAD_Y, 0); const hm = sph(0.3, skin, 0, 0, 0, 28); hm.scale.set(1, 0.95, 0.97); head.add(hm); for (const s of [-1, 1]) { const ear = sph(0.075, skin, s * 0.292, -0.01, 0, 12); ear.scale.set(0.5, 1, 0.85); head.add(ear); }
    b.add(mesh(new THREE.TorusGeometry(0.205, 0.045, 8, 24), mat(of.b, { r: 0.5, m: of.metal ? 0.9 : 0 }), 0, 1.13, 0)); b.children[b.children.length - 1].rotation.x = Math.PI / 2; b.add(mesh(new THREE.TorusGeometry(0.262, 0.035, 8, 24), mat(0x23242c, { r: 0.5 }), 0, 0.625, 0)); b.children[b.children.length - 1].rotation.x = Math.PI / 2; b.add(rbox(0.1, 0.085, 0.04, mat(0xffd23f, { r: 0.3, m: 0.8 }), 0, 0.625, 0.265, 0.02));
    this.buildFace(head, look.face, sk);
    this.arm = []; this.leg = [];
    for (const s of [-1, 1]) {
      const a = group(b, s * 0.315, 1.07, 0); a.add(mesh(new THREE.CapsuleGeometry(0.082, 0.26, 6, 12), limb, 0, -0.2, 0)); a.add(sph(0.1, skin, 0, -0.43, 0, 14)); this.arm.push(a);
      const l = group(b, s * 0.13, 0.58, 0); l.add(mesh(new THREE.CapsuleGeometry(0.105, 0.26, 6, 12), limb, 0, -0.24, 0)); const f = sph(0.13, shoe, 0, -0.5, 0.05, 14); f.scale.set(1, 0.62, 1.5); l.add(f); this.leg.push(l);
    }
    this.hand = group(this.arm[1], 0, -0.43, 0);
    const hat = look.hat.split('.')[1]; if (HATS[hat]) { this.hat = HATS[hat](of); head.add(this.hat); } else this.hat = null;
    const back = look.back.split('.')[1]; this.back = null; if (BACKS[back]) { this.back = BACKS[back](of); this.back.position.set(0, 0.92, -0.2); b.add(this.back); }
    b.traverse(o => { if (o.isMesh && o.castShadow !== false && !(o.material.transparent)) { o.castShadow = true; } });
    if (this.o.ghost) this.setGhost(this.o.ghost);
  }
  buildFace(head, face, sk) {
    const f = face.split('.')[1], W = mat(0xffffff, { r: 0.25, e: 0xffffff, ei: 0.3 }), K = mat(0x10121c, { r: 0.3 }), z = 0.262;
    const eye = (x, sc = 1, lid = 0) => { const e = sph(0.072 * sc, W, x, 0.045, z, 14, 0); e.scale.set(1, 1.18, 0.5); head.add(e); const p = sph(0.04 * sc, K, x, 0.04, z + 0.028, 12, 0); p.scale.z = 0.5; head.add(p); head.add(sph(0.014 * sc, glowMat(0xffffff, 1.5), x + 0.016, 0.066, z + 0.05, 6, 0)); if (lid) { const l = sph(0.078 * sc, this.skinM, x, 0.085 + (1 - lid) * 0.05, z, 14, 0); l.scale.set(1.05, 0.7, 0.56); head.add(l); } };
    const brow = (x, rz) => { const m = box(0.11, 0.028, 0.03, K, x, 0.15, z + 0.01, 0); m.rotation.z = rz; head.add(m); };
    const mouth = (smile = 1) => { const m = mesh(new THREE.TorusGeometry(0.065, 0.016, 6, 14, Math.PI), K, 0, -0.085 + (smile < 0 ? -0.05 : 0), z + 0.012, 0); m.rotation.z = smile > 0 ? Math.PI : 0; m.rotation.x = -0.25; head.add(m); };
    if (f === 'shades') { head.add(rbox(0.5, 0.11, 0.08, mat(0x0a0a12, { r: 0.1, m: 0.6 }), 0, 0.05, z, 0.04, 0)); mouth(1); }
    else if (f === 'visor') { head.add(rbox(0.52, 0.09, 0.1, glowMat(0xff2a4a, 3), 0, 0.05, z - 0.01, 0.04, 0)); mouth(-1); }
    else if (f === 'cyclops') { eye(0, 1.5); mouth(1); }
    else if (f === 'robot') { for (const s of [-1, 1]) head.add(box(0.11, 0.11, 0.04, glowMat(0x35e0ff, 3), s * 0.105, 0.045, z + 0.01, 0)); head.add(box(0.14, 0.02, 0.03, K, 0, -0.1, z + 0.01, 0)); }
    else { const lid = f === 'sleepy' ? 0.5 : 0; eye(-0.105, 1, lid); if (f === 'wink') { const m = box(0.11, 0.025, 0.03, K, 0.105, 0.045, z + 0.02, 0); head.add(m); } else eye(0.105, 1, lid); if (f === 'angry') { brow(-0.105, -0.4); brow(0.105, 0.4); mouth(-1); } else mouth(1); }
    if (!sk.metal && !sk.e) for (const s of [-1, 1]) { const c = sph(0.045, mat(0xff6a8a, { r: 0.8, o: 0.35 }), s * 0.185, -0.05, z - 0.045, 8, 0); c.scale.z = 0.3; head.add(c); }
  }
  setGhost(op) { this.body.traverse(o => { if (o.isMesh) { o.material.transparent = true; o.material.opacity = Math.min(o.material.opacity, op); o.material.depthWrite = false; o.castShadow = false; } }); }
  punch() { this.punchT = 0.3; }
  // s: {speed, air, pose, dt-independent extras}
  anim(dt, s = {}) {
    const c = this.cur, sp = s.speed || 0, run = clamp(sp / 5.5, 0, 1); this.ph += dt * (3.5 + sp * 1.7); const ph = this.ph, sn = Math.sin(ph);
    let T = { aL: -sn * run * 1.1, aR: sn * run * 1.1, lL: sn * run * 0.95, lR: -sn * run * 0.95, aLz: 0.14 + run * 0.1, aRz: -0.14 - run * 0.1, by: Math.abs(Math.cos(ph)) * 0.06 * run + Math.sin(ph * 0.5) * 0.008, lean: run * 0.2, tw: 0, hx: 0 };
    const pose = s.pose;
    if (s.air) T = { ...T, aL: -2.5, aR: -2.5, aLz: 0.5, aRz: -0.5, lL: 0.55, lR: -0.35, by: 0, lean: 0.05 };
    if (pose === 'sit') T = { ...T, aL: -1.15, aR: -1.15, aLz: -0.25, aRz: 0.25, lL: -1.45, lR: -1.45, by: -0.28, lean: -0.05 };
    else if (pose === 'gun') { T.aL = -1.4; T.aR = -1.5; T.aLz = -0.45; T.aRz = 0.12; T.lean = run * 0.1; }
    else if (pose === 'cheer') { T = { ...T, aL: -2.9 + Math.sin(ph * 2) * 0.25, aR: -2.9 - Math.sin(ph * 2) * 0.25, aLz: 0.35, aRz: -0.35, by: Math.abs(Math.sin(ph * 1.4)) * 0.22, lL: 0, lR: 0, lean: 0 }; }
    else if (pose === 'wave') { T = { ...T, aR: -2.7, aRz: -0.5 + Math.sin(ph * 2.5) * 0.45, by: 0.02, tw: Math.sin(ph) * 0.1 }; }
    else if (pose === 'spin') { T = { ...T, aL: -1.57, aR: -1.57, aLz: 1.4, aRz: -1.4, tw: ph * 2.2, by: 0.08 }; }
    else if (pose === 'flex') { T = { ...T, aL: -2.2, aR: -2.2, aLz: 1.1 + Math.sin(ph * 2) * 0.15, aRz: -1.1 - Math.sin(ph * 2) * 0.15, by: 0.02, lean: -0.12 }; }
    else if (pose === 'floss') { const k = Math.sin(ph * 2.4); T = { ...T, aL: k * 0.9, aR: k * 0.9, aLz: 0.5 - k * 0.5, aRz: -0.5 - k * 0.5, tw: -k * 0.35, by: 0.03, lL: 0, lR: 0 }; }
    else if (pose === 'climb') { T = { ...T, aL: -2.6 + Math.sin(ph * 2) * 0.5, aR: -2.6 - Math.sin(ph * 2) * 0.5, lL: -0.6 - Math.sin(ph * 2) * 0.5, lR: -0.6 + Math.sin(ph * 2) * 0.5, lean: 0 }; }
    else if (pose === 'swing') { T = { ...T, aL: -3.05, aR: -3.05, aLz: 0.1, aRz: -0.1, lL: 0.4, lR: 0.2, by: 0, lean: 0 }; }
    else if (pose === 'hurt') { T = { ...T, aL: -0.6, aR: -0.6, aLz: 1.2, aRz: -1.2, lean: -0.5, hx: -0.3 }; }
    else if (pose === 'sad') { T = { ...T, aL: 0.1, aR: 0.1, lean: 0.25, hx: 0.45, by: -0.03 }; }
    else if (pose === 'skate') { T = { ...T, aL: -0.9, aR: -1.1, aLz: -0.3, aRz: 0.3, lL: 0.25 + sn * 0.35 * run, lR: -0.25 - sn * 0.35 * run, lean: 0.38, by: -0.06 }; }
    else if (pose === 'goalie') { T = { ...T, aL: -0.5, aR: -0.5, aLz: 1.0, aRz: -1.0, lL: 0, lR: 0, by: -0.1, lean: 0.12 }; }
    if (this.punchT > 0) { this.punchT -= dt; const k = Math.sin((1 - this.punchT / 0.3) * Math.PI); T.aR = -1.55 * k; T.aRz = 0.1; T.tw = (T.tw || 0) - 0.5 * k; }
    const k = pose === 'spin' ? 30 : 16;
    for (const key in T) c[key] = damp(c[key], T[key], k, dt);
    if (pose === 'spin') c.tw = T.tw;
    this.arm[0].rotation.set(c.aL, 0, -c.aLz); this.arm[1].rotation.set(c.aR, 0, -c.aRz); this.leg[0].rotation.x = c.lL; this.leg[1].rotation.x = c.lR;
    this.body.position.y = c.by; this.body.rotation.x = c.lean; this.body.rotation.y = c.tw; this.head.rotation.x = c.hx - c.lean * 0.6;
    const b = this.back; if (b) {
      const u = b.userData; if (u.cape) u.cape.rotation.x = 0.2 + run * 0.9 + Math.sin(ph * 1.3) * 0.08 * (0.3 + run) + (s.air ? 0.8 : 0);
      if (u.wings) for (const w of u.wings) w.rotation.y = w.userData.s * (0.35 + Math.sin(ph * (s.fly ? 5 : 1.2)) * (s.fly ? 0.7 : 0.18));
      if (u.jets) for (const j of u.jets) { j.visible = !!(s.fly || s.air); j.scale.y = 0.8 + Math.random() * 0.6; }
      if (u.sway) b.rotation.z = Math.sin(ph * 0.7) * 0.08 - run * 0.25;
    }
    if (this.hat && this.hat.userData.bob) this.hat.userData.bob.position.y = 0.5 + Math.sin(ph * 0.8) * 0.02;
  }
}
export function trailColors(look) { const t = ITEM[cleanLook(look).trail]; return t && t.cs ? t.cs : null; }
export function outfitColor(look) { return ITEM[cleanLook(look).outfit].a; }

// ---- kart ----
export function makeKart(look) {
  look = cleanLook(look); const k = ITEM[look.kart], g = new THREE.Group(), body = group(g);
  const A = mat(k.a, { r: k.metal ? 0.22 : 0.3, m: k.metal ? 1 : 0.1, cc: 1 }), B = mat(k.b, { r: 0.4, m: 0.1 }), D = mat(0x16171d, { r: 0.7 }), Mt = mat(0xaab2c2, { r: 0.3, m: 1 });
  body.add(rbox(1.05, 0.28, 2.0, A, 0, 0.36, 0, 0.12)); body.add(rbox(0.7, 0.24, 0.85, A, 0, 0.42, 0.95, 0.11)); body.add(rbox(1.25, 0.1, 0.36, B, 0, 0.3, 1.36, 0.04));
  for (const s of [-1, 1]) { body.add(rbox(0.32, 0.26, 1.0, B, s * 0.62, 0.36, -0.2, 0.1)); body.add(box(0.06, 0.34, 0.06, Mt, s * 0.5, 0.72, -0.98)); }
  body.add(rbox(1.3, 0.06, 0.34, A, 0, 0.9, -1.0, 0.025)); body.add(rbox(0.56, 0.5, 0.16, D, 0, 0.68, -0.52, 0.06)); body.add(rbox(0.6, 0.08, 0.5, D, 0, 0.5, -0.25, 0.03));
  const sw = mesh(new THREE.TorusGeometry(0.15, 0.028, 6, 16), D, 0, 0.82, 0.34); sw.rotation.x = -0.9; body.add(sw); body.add(cyl(0.02, 0.02, 0.3, Mt, 0, 0.7, 0.44, 6)); body.children[body.children.length - 1].rotation.x = 0.7;
  if (k.glow) { for (const s of [-1, 1]) body.add(box(0.04, 0.04, 1.9, glowMat(k.glow, 3), s * 0.535, 0.24, 0, 0)); }
  const flames = []; for (const s of [-1, 1]) { body.add(cyl(0.07, 0.085, 0.3, Mt, s * 0.3, 0.42, -1.1, 10)); body.children[body.children.length - 1].rotation.x = Math.PI / 2; const f = mesh(new THREE.ConeGeometry(0.09, 0.7, 10), glowMat(0x35b8ff, 3.5, { add: 1 }), s * 0.3, 0.42, -1.6, 0); f.rotation.x = -Math.PI / 2; f.visible = false; body.add(f); flames.push(f); }
  const wheels = []; const wg = new THREE.CylinderGeometry(0.33, 0.33, 0.3, 18); wg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.72, 0.9], [0.72, 0.9], [-0.76, -0.82], [0.76, -0.82]]) { const p = group(g, x, 0.33, z); const w = mesh(wg, D); p.add(w); const hub = cyl(0.16, 0.16, 0.32, B, 0, 0, 0, 10); hub.rotation.z = Math.PI / 2; w.add(hub); wheels.push({ p, w, front: z > 0 }); }
  const ch = new Character(look); ch.g.scale.setScalar(0.72); ch.g.position.set(0, 0.24, -0.3); body.add(ch.g);
  g.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });
  return { g, body, wheels, flames, ch, steer(a) { for (const w of wheels) if (w.front) w.p.rotation.y = a; }, spin(d) { for (const w of wheels) w.w.rotation.x += d; } };
}
// ---- ball ----
export function makeBall(look, r = 0.5) {
  look = cleanLook(look); const b = ITEM[look.ball], tex = patternTex(b, 256);
  const m = mat(0xffffff, { map: tex, r: b.metal ? 0.15 : 0.3, m: b.metal ? 1 : 0, cc: 1 }); if (b.glow) { m.emissive = new THREE.Color(b.b); m.emissiveMap = tex; m.emissiveIntensity = 1.2; }
  return sph(r, m, 0, 0, 0, 32);
}
