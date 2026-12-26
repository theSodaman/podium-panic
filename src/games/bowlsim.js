// Top-down pin physics for bowling: ball + ten pins as discs with momentum transfer. Pure functions, no rendering.
export const LANE_W = 0.525, HEAD = 18.3, RB = 0.109, RP = 0.062, RD = 0.095;
export const PINS = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) PINS.push([(k - r / 2) * 0.305, -HEAD - r * 0.264]);
export function mkSim(x0, ang, spd, mask = 1023, hook = 0) {
  return { t: 0, hitT: -1, done: false, hook, ball: { x: x0, z: 0, vx: spd * Math.sin(ang), vz: -spd * Math.cos(ang), r: RB, m: 6.8, gutter: false, out: false },
    pins: PINS.map((p, i) => ({ x: p[0], z: p[1], vx: 0, vz: 0, on: !!(mask >> i & 1), down: false, m: 1.55, fall: 0, fx: 0, fz: -1, spin: 0 })), hits: 0 };
}
function hit(a, ar, b, br, e, S) {
  const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, R = ar + br; if (d2 >= R * R || d2 < 1e-9) return 0;
  const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz, pen = R - d, ta = b.m / (a.m + b.m);
  a.x -= nx * pen * ta; a.z -= nz * pen * ta; b.x += nx * pen * (1 - ta); b.z += nz * pen * (1 - ta);
  if (rv >= 0) return 0; const j = -(1 + e) * rv / (1 / a.m + 1 / b.m);
  a.vx -= j / a.m * nx; a.vz -= j / a.m * nz; b.vx += j / b.m * nx; b.vz += j / b.m * nz; S.hits++; return -rv;
}
const knock = (p, vx, vz) => { if (!p.down) { p.down = true; const l = Math.hypot(vx, vz) || 1; p.fx = vx / l; p.fz = vz / l; } };
export function stepSim(S, h) {
  if (S.done) return; S.t += h; const b = S.ball;
  if (!b.out) {
    if (!b.gutter && S.hitT < 0) b.vx += S.hook * h * Math.min(1, -b.z / 9);
    b.x += b.vx * h; b.z += b.vz * h;
    if (!b.gutter && Math.abs(b.x) > LANE_W - 0.02 && b.z > -HEAD - 1.0) { b.gutter = true; b.x = Math.sign(b.x) * (LANE_W + 0.1); b.vx = 0; }
    if (b.z < -HEAD - 1.5) { b.out = true; if (S.hitT < 0) S.hitT = S.t; }
  }
  for (const p of S.pins) {
    if (!p.on) continue;
    if (p.down) { if (p.fall < 1) p.fall = Math.min(1, p.fall + h * 4.2); const sp = Math.hypot(p.vx, p.vz); if (sp > 0) { const dec = Math.max(0, sp - 3.6 * h) / sp; p.vx *= dec; p.vz *= dec; p.x += p.vx * h; p.z += p.vz * h; p.spin += sp * h * 6; }
      if (Math.abs(p.x) > 0.66) { p.x = Math.sign(p.x) * 0.66; p.vx *= -0.45; } if (p.z < -HEAD - 1.35) { p.z = -HEAD - 1.35; p.vz *= -0.3; } }
  }
  if (!b.out && !b.gutter) for (const p of S.pins) { if (!p.on) continue; const rv = hit(b, b.r, p, p.down ? RD * 0.8 : RP, 0.55, S); if (rv > 0) { if (S.hitT < 0) S.hitT = S.t; knock(p, p.vx, p.vz); } }
  for (let i = 0; i < 10; i++) { const a = S.pins[i]; if (!a.on) continue; for (let j = i + 1; j < 10; j++) { const c = S.pins[j]; if (!c.on || (!a.down && !c.down)) continue; const ra = a.down ? RD : RP, rc = c.down ? RD : RP; const rv = hit(a, ra, c, rc, 0.45, S); if (rv > 1.0) { knock(a, a.vx, a.vz); knock(c, c.vx, c.vz); } else if (rv > 0) { if (!a.down) { a.vx = a.vz = 0; } if (!c.down) { c.vx = c.vz = 0; } } } }
  if (S.hitT >= 0 && S.t - S.hitT > 1.2) { let mv = 0; for (const p of S.pins) if (p.on && p.down) mv = Math.max(mv, Math.hypot(p.vx, p.vz)); if (mv < 0.06 || S.t - S.hitT > 4.2) S.done = true; }
  if (S.t > 14) S.done = true;
}
export function runSim(S) { let n = 0; while (!S.done && n++ < 6000) stepSim(S, 1 / 240); return S; }
export const downMask = S => S.pins.reduce((m, p, i) => m | (p.on && p.down ? 1 << i : 0), 0);
export const bits = m => { let c = 0; for (let i = 0; i < 10; i++) c += m >> i & 1; return c; };
