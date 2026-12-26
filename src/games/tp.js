// Third-person platformer movement shared by the arena and obstacle-course games, plus the animated lava material.
import { THREE, clamp } from '../engine.js';
import { Body } from './base.js';

export function newRunner(hw = 0.32, h = 1.7) { const b = new Body(hw, h); b.kx = 0; b.kz = 0; b.jumps = 0; b.coy = 0; b.buf = 0; b.face = Math.PI; b.spd = 0; b.air = false; return b; }
// One movement step. c = control snapshot. Returns 'jump' | 'jump2' | 'land' | null.
export function platStep(b, c, dt, boxes, o = {}) {
  const sp = o.speed ?? 7, acc = (b.ground ? 70 : 30) * (o.grip ?? 1), tx = c.ax * sp, tz = -c.ay * sp; let ev = null;
  b.vx += clamp(tx - b.vx, -acc * dt, acc * dt); b.vz += clamp(tz - b.vz, -acc * dt, acc * dt);
  if (o.fly) { b.vy += (c.d.jump ? 34 : -14) * dt; b.vy = clamp(b.vy, -9, 8); } else { b.vy -= 30 * dt; if (b.vy < -42) b.vy = -42; if (!c.d.jump && b.vy > 4 && !o.nocut) b.vy -= 38 * dt; }
  if (c.p.jump) b.buf = 0.13; else b.buf -= dt; b.coy = b.ground ? 0.1 : b.coy - dt;
  if (b.buf > 0 && !o.fly) { if (b.coy > 0) { b.vy = o.jump ?? 11.2; b.jumps = 1; b.coy = 0; b.buf = 0; ev = 'jump'; } else if (b.jumps < 2 && o.dj !== false) { b.vy = (o.jump ?? 11.2) * 0.92; b.jumps = 2; b.buf = 0; ev = 'jump2'; } }
  const k = Math.exp(-(b.ground ? 7 : 2.2) * dt); b.kx *= k; b.kz *= k; const was = !!b.ground, vx = b.vx, vz = b.vz;
  b.vx += b.kx; b.vz += b.kz; b.move(dt, boxes); if (b.vx !== 0) b.vx = vx; else b.kx = 0; if (b.vz !== 0) b.vz = vz; else b.kz = 0;
  if (b.ground) { if (!was && !ev) ev = 'land'; if (b.jumps && b.vy <= 0) b.jumps = 0; } else if (b.jumps === 0 && b.coy <= 0) b.jumps = 1;
  b.spd = Math.hypot(b.vx, b.vz); b.air = !b.ground; if (b.spd > 0.6) b.face = Math.atan2(b.vx, b.vz);
  return ev;
}
const lavaVS = 'varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const lavaFS = `uniform float time;uniform vec3 c1,c2,c3;varying vec3 vW;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.1+3.3;a*=.5;}return s;}
void main(){vec2 p=vW.xz*.09;float t=time*.12;float f=fbm(p+vec2(fbm(p*1.7+t),fbm(p*1.3-t)));float crust=smoothstep(.42,.62,f);vec3 col=mix(c1*1.5,c2*.85,smoothstep(.2,.5,f));col=mix(col,c3,crust);col+=c1*pow(1.-crust,3.)*.45*(.6+.4*sin(time*1.5+f*20.));gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export function lavaMat(c1 = 0xff5a10, c2 = 0xc81e08, c3 = 0x1a0806) { return new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) }, c3: { value: new THREE.Color(c3) } }, vertexShader: lavaVS, fragmentShader: lavaFS }); }
