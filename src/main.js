// Boot + main loop.
import { E, initEngine, setQuality, render } from './engine.js';
import { loadStore, P } from './profile.js';
import { initInput, pollInput, In } from './input.js';
import { initAudio } from './audio.js';
import { Net } from './net.js';
import { S, initSession, tick, practice, addBot, removeBot, setOpt, start, createPrivate, joinCode } from './session.js';
import { initUI, navUI, UI, render as renderUI, act } from './ui.js';
import { Stage } from './stage.js';
import { GAMES, ORDER } from './games/index.js';

const q = new URLSearchParams(location.search);
function boot() {
  const canvas = document.getElementById('c'); loadStore();
  S.opts.fast = q.has('fast'); S.opts.auto = q.has('auto');
  try { initEngine(canvas, { noRender: q.has('norender') }); } catch (e) { window.__booted = true; document.querySelector('#boot .bar').style.display = 'none'; document.getElementById('bootmsg').textContent = 'This browser could not start 3D graphics (WebGL). Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration turned on.'; console.error(e); return; }
  setQuality(q.get('q') || P().settings.quality); initInput(canvas); initAudio();
  Net.init(P(), { local: q.get('net') === 'local' }); initSession();
  const stage = new Stage(); stage.refresh(); initUI(stage);
  if (q.get('join')) UI.joinPending = q.get('join');
  let last = performance.now(), uiAcc = 0;
  const step = (dt, draw) => {
    In.block = !!(UI.overlay || UI.modal); pollInput(dt); navUI();
    let rem = Math.min(dt, 0.25), first = true;
    while (rem > 1e-5) { const h = Math.min(rem, 1 / 30); rem -= h; tick(h); if (first) { first = false; In.hit = {}; In.lx = 0; In.ly = 0; } }
    const inGame = S.G && (S.phase === 'intro' || S.phase === 'game' || S.phase === 'results');
    if (!inGame) stage.update(dt);
    if (S.phase === 'lobby' && S.L && S.L.pub) { uiAcc += dt; if (uiAcc > 0.5) { uiAcc = 0; if (UI.scr === 'lobby' && !UI.modal) renderUI(); } }
    if (draw) render(dt);
  };
  if (S.opts.fast) { setInterval(() => { const t0 = performance.now(); while (performance.now() - t0 < 12) step(1 / 60, false); }, 16); }
  else {
    let lastRaf = performance.now(); const frame = now => { requestAnimationFrame(frame); lastRaf = now; const dt = Math.max(0, (now - last) / 1000); last = now; step(dt, true); };
    requestAnimationFrame(frame);
    // keep the simulation (and hosting) alive while the tab is in the background
    try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); w.onmessage = () => { const now = performance.now(); if (now - lastRaf > 220 && Net.mode !== 'off') { const dt = Math.max(0, (now - last) / 1000); last = now; step(dt, false); } }; } catch (e) { }
  }
  window.__booted = true; document.getElementById('boot').classList.add('off'); setTimeout(() => { const b = document.getElementById('boot'); if (b) b.remove(); }, 700);
  window.PP = { S, Net, UI, P, E, In, GAMES, ORDER, act, practice, addBot, removeBot, setOpt, start, createPrivate, joinCode };
  autoTest();
}
// Automated test entry points (used by the headless test suite): ?test=<game|party>&bots=N
function autoTest() {
  const t = q.get('test'); if (!t) return; const bots = +(q.get('bots') ?? 5);
  const log = (...a) => console.log('[TEST]', ...a);
  if (q.get('role') === 'client') { const tryJoin = () => joinCode(q.get('code')).then(() => log('joined'), e => { setTimeout(tryJoin, 500); }); setTimeout(tryJoin, 600); }
  else if (q.get('role') === 'host') { Net.host = (orig => function (o) { return orig.call(this, o); })(Net.host); const want = +(q.get('humans') || 2); const code = q.get('code'); const mk = Net.mk.bind(Net); Net.mk = id => mk(id.includes('-r-') ? id.replace(/-r-.*/, '-r-' + code) : id); setTimeout(() => createPrivate().then(() => { Net.code = code; S.L.code = code; for (let i = 0; i < bots; i++) addBot(true); const iv = setInterval(() => { if (S.L && S.L.players.filter(p => !p.bot).length >= want) { clearInterval(iv); go(); } }, 200); }), 300); }
  else { practice(); while (S.L.players.length - 1 > bots) removeBot(); while (S.L.players.length - 1 < bots) addBot(true); go(); }
  function go() { if (t === 'party') setOpt({ mode: 'party', count: +(q.get('count') || 0), pick: 'random' }); else setOpt({ mode: 'single', single: t, opt: { gp: q.has('gp'), cat: q.get('cat') || 'mix', pick: q.get('pick') ?? undefined } }); log('start', t, 'players', S.L.players.length); start(); }
  if (q.has('trace')) setInterval(() => { const G = S.G; if (G && G.started && !G.over) { const f = window.__trace || (p => { const o = p.b || p; return typeof o.x === 'number' ? [+o.x.toFixed(1), +(o.y || 0).toFixed(1), +(o.z || 0).toFixed(1), p.wi ?? p.pi ?? p.i ?? 0, p.cp ?? p.dmg ?? 0, p.dead > 0 ? 'D' : ''] : 0; }); log('trace', G.t.toFixed(0), JSON.stringify(G.players.slice(0, +q.get('trace') || 3).map(f))); } }, 60);
  const h = S.hook, r0 = h.results, p0 = h.podium, l0 = h.lobby;
  h.results = (m, rw) => { log('result', m.gid, JSON.stringify(m.rows.map(r => [r.id, r.rank, r.label, r.pts]))); r0(m, rw); if (!m.party && q.get('role') !== 'client') log('done'); };
  h.podium = (m, rw) => { log('podium', JSON.stringify(m.final)); p0(m, rw); log('done'); };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
