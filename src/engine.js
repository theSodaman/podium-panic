// Rendering engine: renderer, post-processing, quality tiers, sky/lighting, materials, particles.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { THREE, RoundedBoxGeometry };

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const lerpAng = (a, b, t) => a + angDiff(a, b) * t;
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.int = n => Math.floor(f() * n); f.range = (lo, hi) => lo + f() * (hi - lo); f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.shuffle = arr => { const r = arr.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  return f;
}
export const randSeed = () => (Math.random() * 0x7fffffff) | 0;

export const E = { r: null, comp: null, scene: null, cam: null, q: 'auto', dyn: 1, w: 1, h: 1, pr: 1, noRender: false, shake: 0, fps: 60, shadowSize: 2048, post: true, envCache: {}, onResize: null };
const QUAL = {
  low: { post: false, shadow: 1024, msaa: 0, cap: 720, base: 1 },
  med: { post: true, shadow: 2048, msaa: 0, cap: 1080, base: 1.5 },
  high: { post: true, shadow: 2048, msaa: 4, cap: 1440, base: 2 },
  ultra: { post: true, shadow: 4096, msaa: 4, cap: 2160, base: 3, ss: true },
};
QUAL.auto = { ...QUAL.high, dynamic: true };
export const QUALITY_NAMES = { auto: 'Auto', low: 'Low', med: 'Medium', high: 'High', ultra: 'Ultra 4K' };

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vig: { value: 0.32 }, sat: { value: 1.12 }, con: { value: 1.04 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;uniform float vig,sat,con;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,sat);c.rgb=(c.rgb-.18)*con+.18;vec2 d=vUv-.5;c.rgb*=1.-vig*smoothstep(.25,.85,dot(d,d)*2.);gl_FragColor=vec4(max(c.rgb,0.),c.a);}'
};

export function initEngine(canvas, opts = {}) {
  E.canvas = canvas; E.noRender = !!opts.noRender;
  if (E.noRender) return;
  const r = E.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  E.maxAniso = r.capabilities.getMaxAnisotropy();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); E.lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { E.lost = false; buildComposer(); });
  window.addEventListener('resize', resize);
  buildComposer();
}
function buildComposer() {
  if (E.noRender) return;
  const q = QUAL[E.q] || QUAL.auto;
  E.post = q.post; E.shadowSize = q.shadow;
  if (E.comp) { E.comp.renderTarget1.dispose(); E.comp.renderTarget2.dispose(); E.comp = null; }
  if (q.post) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa });
    const c = E.comp = new EffectComposer(E.r, rt);
    E.rp = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera()); c.addPass(E.rp);
    E.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.5, 1.0); c.addPass(E.bloom);
    E.grade = new ShaderPass(GradeShader); c.addPass(E.grade);
    c.addPass(new OutputPass());
  }
  resize();
  if (E.scene) setScene(E.scene, E.cam); // re-attach the live scene after the pipeline is rebuilt
  const env = E.scene && E.scene.userData.env; if (env) { env.sun.shadow.mapSize.setScalar(E.shadowSize); if (env.sun.shadow.map) { env.sun.shadow.map.dispose(); env.sun.shadow.map = null; } }
}
export function setQuality(q) { if (!QUAL[q]) q = 'auto'; E.q = q; E.dyn = 1; buildComposer(); }
function resize() {
  if (E.noRender) return;
  const w = E.w = Math.max(2, window.innerWidth), h = E.h = Math.max(2, window.innerHeight), q = QUAL[E.q] || QUAL.auto, dpr = window.devicePixelRatio || 1;
  let pr = q.ss ? Math.max(dpr, q.cap / h) : Math.min(dpr, q.base);
  pr = Math.min(pr, q.base, q.cap / h, q.cap * 2.4 / w);
  pr = Math.max(0.4, pr * E.dyn); E.pr = pr;
  E.r.setPixelRatio(pr); E.r.setSize(w, h, false);
  if (E.comp) { E.comp.setPixelRatio(pr); E.comp.setSize(w, h); }
  if (E.cam && E.cam.isPerspectiveCamera) { E.cam.aspect = w / h; E.cam.updateProjectionMatrix(); }
  if (E.onResize) E.onResize(w, h);
}
export function renderInfo() { return E.noRender ? 'off' : Math.round(E.w * E.pr) + '×' + Math.round(E.h * E.pr); }
export function setScene(scene, cam) {
  E.scene = scene; E.cam = cam;
  if (cam && cam.isPerspectiveCamera) { cam.aspect = E.w / E.h; cam.updateProjectionMatrix(); }
  if (E.rp) { E.rp.scene = scene; E.rp.camera = cam; }
  if (E.bloom && scene) E.bloom.strength = scene.userData.bloom ?? 0.32;
}
let fAcc = 0, fN = 0;
const _sv = new THREE.Vector3();
export function render(dt) {
  if (E.noRender || E.lost || !E.scene || !E.cam) return;
  const q = QUAL[E.q] || QUAL.auto;
  fAcc += dt; fN++;
  if (fN >= 40) {
    const ms = fAcc / fN * 1000; E.fps = Math.round(1000 / ms); fAcc = 0; fN = 0;
    if (q.dynamic && document.visibilityState === 'visible') {
      const old = E.dyn;
      if (ms > 24) E.dyn = Math.max(0.45, E.dyn * 0.88); else if (ms < 15 && E.dyn < 1) E.dyn = Math.min(1, E.dyn * 1.07);
      if (Math.abs(old - E.dyn) > 0.001) resize();
    }
  }
  let sh = E.shake; if (sh > 0.001) { _sv.set((Math.random() - .5) * sh, (Math.random() - .5) * sh, 0); E.cam.position.add(_sv); E.shake *= Math.exp(-9 * dt); } else sh = 0;
  if (E.scene.userData.env) E.scene.userData.env.update(E.cam);
  if (E.post && E.comp) E.comp.render(dt); else E.r.render(E.scene, E.cam);
  if (sh) E.cam.position.sub(_sv);
}

// ---------- sky + lighting ----------
const SKY = {
  day: { top: 0x1f63d6, hor: 0xa9d8ff, bot: 0xcfe6ff, sun: 0xfff1d0, sunI: 3.4, amb: 1.0, dir: [0.45, 0.8, 0.35], fog: 0xb5dbff, cloud: 1, gnd: 0x6a7f55 },
  sunset: { top: 0x23246e, hor: 0xff8d4d, bot: 0xffc38a, sun: 0xffa860, sunI: 3.2, amb: 0.75, dir: [-0.6, 0.36, 0.5], fog: 0xe89868, cloud: 1, gnd: 0x7a5a4a },
  night: { top: 0x03041a, hor: 0x2b1a66, bot: 0x0d0e2c, sun: 0x8fa8ff, sunI: 1.5, amb: 0.55, dir: [0.3, 0.75, -0.4], fog: 0x120d30, cloud: 0.25, stars: 1, gnd: 0x1a1740 },
  snow: { top: 0x4f86cf, hor: 0xdcecff, bot: 0xffffff, sun: 0xffffff, sunI: 3.0, amb: 1.1, dir: [0.4, 0.62, 0.6], fog: 0xd5e5f7, cloud: 1, gnd: 0xd0dcec },
  cave: { top: 0x070304, hor: 0x35100a, bot: 0x8a2406, sun: 0xffb080, sunI: 1.7, amb: 0.5, dir: [0.2, 0.9, 0.25], fog: 0x1c0704, cloud: 0, gnd: 0x5a1804 },
  studio: { top: 0x1a1f55, hor: 0x5a3fd0, bot: 0x241a66, sun: 0xffffff, sunI: 2.6, amb: 0.9, dir: [0.35, 0.8, 0.5], fog: 0x1a1648, cloud: 0, stars: 0.6, gnd: 0x2a2266 },
  arena: { top: 0x0a1030, hor: 0x1c3a7a, bot: 0x0c1433, sun: 0xeaf2ff, sunI: 2.8, amb: 0.85, dir: [0.25, 0.9, 0.3], fog: 0x0e1638, cloud: 0, stars: 0.3, gnd: 0x1c2a55 },
};
const skyVS = 'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}';
const skyFS = `uniform vec3 top,hor,bot,sunDir,sunCol;uniform float cloud,stars,time;varying vec3 vDir;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
void main(){vec3 d=normalize(vDir);float h=d.y;vec3 col=mix(hor,top,pow(max(h,0.),.5));col=mix(col,bot,smoothstep(0.,-.3,h));
float s=max(dot(d,sunDir),0.);col+=sunCol*(pow(s,420.)*8.+pow(s,14.)*.28+pow(s,3.)*.06);
if(cloud>0.&&h>.015){vec2 uv=d.xz/(h+.14)*1.25+time*.006;float c=smoothstep(.5,.86,fbm(uv))*cloud*smoothstep(.015,.22,h);col=mix(col,vec3(.92,.95,1.)*(.7+.5*s)+sunCol*.08,c*.88);}
if(stars>0.&&h>0.){vec2 g=d.xz/(h+.3)*90.;vec2 id=floor(g);float r=h21(id);float st=step(.992,r)*smoothstep(.45,.0,length(fract(g)-.5))*(.5+.5*sin(time*2.+r*90.));col+=vec3(st)*stars*1.6;}
gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export function makeEnv(scene, preset = 'day', o = {}) {
  const P = { ...(SKY[preset] || SKY.day), ...(o.sky || {}) };
  const sunDir = new THREE.Vector3(...P.dir).normalize();
  const U = { top: { value: new THREE.Color(P.top) }, hor: { value: new THREE.Color(P.hor) }, bot: { value: new THREE.Color(P.bot) }, sunDir: { value: sunDir }, sunCol: { value: new THREE.Color(P.sun) }, cloud: { value: P.cloud || 0 }, stars: { value: P.stars || 0 }, time: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ uniforms: U, vertexShader: skyVS, fragmentShader: skyFS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false }));
  sky.frustumCulled = false; sky.renderOrder = -1000; sky.userData.keep = true; scene.add(sky);
  scene.background = new THREE.Color(P.hor);
  if (!E.noRender) {
    let env = E.envCache[preset];
    if (!env) { const pm = new THREE.PMREMGenerator(E.r); const s = new THREE.Scene(); const m = sky.clone(); m.scale.setScalar(50); s.add(m); env = E.envCache[preset] = pm.fromScene(s, 0.035, 0.1, 200).texture; pm.dispose(); }
    scene.environment = env; scene.environmentIntensity = o.envI ?? 0.75;
  }
  const hemi = new THREE.HemisphereLight(P.hor, P.gnd, P.amb * (o.amb ?? 1)); scene.add(hemi);
  const sun = new THREE.DirectionalLight(P.sun, P.sunI * (o.sunI ?? 1)); const S = o.shadow ?? 45;
  sun.castShadow = true; sun.shadow.mapSize.setScalar(E.shadowSize);
  const sc = sun.shadow.camera; sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = 1; sc.far = 400; sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04 * S / 45; sun.shadow.radius = 2.5;
  scene.add(sun); scene.add(sun.target);
  if (o.fog !== false) scene.fog = new THREE.Fog(P.fog, o.fogNear ?? 60, o.fogFar ?? 420);
  const env = {
    sun, hemi, sky, P, sunDir, t: 0,
    focus(x, y, z) { sun.target.position.set(x, y, z); sun.position.set(x + sunDir.x * 160, y + sunDir.y * 160, z + sunDir.z * 160); },
    update(cam) { sky.position.copy(cam.position); sky.scale.setScalar(cam.far * 0.9); U.time.value = performance.now() / 1000; }
  };
  env.focus(0, 0, 0); scene.userData.env = env; return env;
}

// ---------- materials, textures, meshes ----------
export function ctex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, E.maxAniso || 1);
  if (o.rep) t.repeat.set(o.rep[0], o.rep[1]); return t;
}
export function noiseTex(c1 = '#5a9a3a', c2 = '#4a8a30', n = 900, size = 256, o = {}) {
  return ctex(size, size, (g, w, h) => { const R = rng(o.seed || 7); g.fillStyle = c1; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { g.globalAlpha = 0.25 + R() * 0.5; g.fillStyle = R() < 0.5 ? c2 : (o.c3 || c1); const s = 2 + R() * (o.blob || 10); g.beginPath(); g.arc(R() * w, R() * h, s, 0, TAU); g.fill(); } }, o);
}
export function gridTex(bg = '#2a3270', line = '#4a56b0', cells = 4, size = 256, o = {}) {
  return ctex(size, size, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = o.lw || 4; const s = w / cells; for (let i = 0; i <= cells; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); } }, o);
}
export function checkerTex(a = '#ffffff', b = '#222222', cells = 8, size = 256, o = {}) {
  return ctex(size, size, (g, w) => { const s = w / cells; for (let y = 0; y < cells; y++)for (let x = 0; x < cells; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * s, y * s, s, s); } }, o);
}
export function mat(color, o = {}) {
  const P = { color, roughness: o.r ?? 0.62, metalness: o.m ?? 0 };
  if (o.e != null) { P.emissive = o.e; P.emissiveIntensity = o.ei ?? 1; }
  if (o.o != null) { P.transparent = true; P.opacity = o.o; if (o.o < 0.99) P.depthWrite = !!o.dw; }
  if (o.map) P.map = o.map; if (o.side) P.side = o.side; if (o.flat) P.flatShading = true;
  if (o.cc != null) { P.clearcoat = o.cc; P.clearcoatRoughness = o.ccr ?? 0.15; return new THREE.MeshPhysicalMaterial(P); }
  return new THREE.MeshStandardMaterial(P);
}
export function glowMat(color, i = 2.5, o = {}) { const m = new THREE.MeshBasicMaterial({ color, transparent: o.o != null, opacity: o.o ?? 1, side: o.side, fog: o.fog ?? true }); m.color.multiplyScalar(i); if (o.add) { m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.transparent = true; } return m; }
export function mesh(geo, m, x = 0, y = 0, z = 0, sh = 3) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = !!(sh & 1); o.receiveShadow = !!(sh & 2); return o; }
export const box = (w, h, d, m, x, y, z, sh) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, sh);
export const rbox = (w, h, d, m, x, y, z, r = 0.12, sh) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z, sh);
export const cyl = (rt, rb, h, m, x, y, z, seg = 20, sh) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, sh);
export const sph = (r, m, x, y, z, seg = 20, sh) => mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.7 | 0)), m, x, y, z, sh);
export function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; }
export function disposeScene(scene) {
  if (!scene) return;
  scene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) if (m[k]) m[k].dispose(); m.dispose(); }
  });
  scene.environment = null; scene.userData.env = null;
}
// Merge many boxes into few draw calls: returns an InstancedMesh for a list of [x,y,z,w,h,d] with one material.
export function instBoxes(list, m, sh = 3, round = 0) {
  const geo = round ? new RoundedBoxGeometry(1, 1, 1, 2, round) : new THREE.BoxGeometry(1, 1, 1); const im = new THREE.InstancedMesh(geo, m, list.length); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((b, i) => { e.set(b[6] || 0, b[7] || 0, b[8] || 0); q.setFromEuler(e); M.compose(new THREE.Vector3(b[0], b[1], b[2]), q, new THREE.Vector3(b[3], b[4], b[5])); im.setMatrixAt(i, M); });
  im.castShadow = !!(sh & 1); im.receiveShadow = !!(sh & 2); im.instanceMatrix.needsUpdate = true; return im;
}

// ---------- particles ----------
const pVS = 'attribute float aSize;attribute vec4 aCol;varying vec4 vCol;void main(){vCol=aCol;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aSize*(300./max(-mv.z,.1));}';
const pFS = 'varying vec4 vCol;void main(){vec2 d=gl_PointCoord-.5;float a=smoothstep(.5,.15,length(d));if(a<.01)discard;gl_FragColor=vec4(vCol.rgb,vCol.a*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
export class Particles {
  constructor(scene, max = 1200, additive = true) {
    this.max = max; this.n = 0; this.head = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.grav = new Float32Array(max); this.s0 = new Float32Array(max); this.a0 = new Float32Array(max);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: pVS, fragmentShader: pFS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 10; scene.add(this.pts); this._c = new THREE.Color();
  }
  emit(n, x, y, z, o = {}) {
    const c = this._c.set(o.col ?? 0xffffff), sp = o.speed ?? 3, spr = o.spread ?? 0.2, hdr = o.hdr ?? 1.6;
    for (let k = 0; k < n; k++) {
      const i = this.head; this.head = (this.head + 1) % this.max; const j = i * 3;
      this.pos[j] = x + (Math.random() - .5) * spr; this.pos[j + 1] = y + (Math.random() - .5) * spr; this.pos[j + 2] = z + (Math.random() - .5) * spr;
      let vx = Math.random() - .5, vy = Math.random() - .5, vz = Math.random() - .5; const l = Math.hypot(vx, vy, vz) || 1, s = sp * (0.4 + Math.random() * 0.6);
      this.vel[j] = vx / l * s + (o.vx || 0); this.vel[j + 1] = vy / l * s + (o.vy || 0); this.vel[j + 2] = vz / l * s + (o.vz || 0);
      this.ml[i] = this.life[i] = (o.life ?? 0.7) * (0.6 + Math.random() * 0.6); this.grav[i] = o.grav ?? 0; this.s0[i] = (o.size ?? 0.35) * (0.6 + Math.random() * 0.7); this.a0[i] = o.alpha ?? 1;
      const q = i * 4, v = 0.8 + Math.random() * 0.4; this.col[q] = c.r * hdr * v; this.col[q + 1] = c.g * hdr * v; this.col[q + 2] = c.b * hdr * v; this.col[q + 3] = this.a0[i];
    }
  }
  update(dt) {
    const { pos, vel, life, ml, col, size, grav, s0, a0, max } = this;
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) { if (size[i] !== 0) size[i] = 0; continue; }
      life[i] -= dt; const j = i * 3; vel[j + 1] -= grav[i] * dt; pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      const k = Math.max(life[i] / ml[i], 0); size[i] = s0[i] * (0.35 + 0.65 * k); col[i * 4 + 3] = a0[i] * k;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aCol.needsUpdate = true; this.geo.attributes.aSize.needsUpdate = true;
  }
}
// Project a world position to CSS pixels. Returns null when behind the camera.
const _pv = new THREE.Vector3();
export function toScreen(x, y, z, cam = E.cam) {
  _pv.set(x, y, z).project(cam); if (_pv.z > 1 || _pv.z < -1) return null;
  return [(_pv.x * 0.5 + 0.5) * (E.w || innerWidth), (-_pv.y * 0.5 + 0.5) * (E.h || innerHeight)];
}
