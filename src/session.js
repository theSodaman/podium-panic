// Lobby + match flow. The host is authoritative for the playlist, scoring and results.
import { Net, MAXP } from './net.js';
import { P, grant, recordGame, recordParty, freshPick, cleanName } from './profile.js';
import { GAMES, ORDER } from './games/index.js';
import { rng, randSeed, setScene } from './engine.js';
import { randomLook, cleanLook } from './items.js';
import { sfx } from './audio.js';

export const S = { phase: 'menu', L: null, M: null, G: null, cur: null, seq: 0, hook: {}, opts: { fast: false, auto: false }, bundle: {}, bdirty: false, bAcc: 0, loaded: new Set(), goAt: 0, goMax: 0, nextAt: 0, nextFn: null, errs: 0, lastRes: null, pubT: 0, cdShown: -1 };
export const PTS = [10, 8, 6, 5, 4, 3, 2, 2, 1, 1];
const BOT_NAMES = ['Bolt', 'Pixel', 'Mochi', 'Rusty', 'Zippy', 'Gizmo', 'Taco', 'Sprout', 'Echo', 'Dash', 'Nova', 'Fuzz', 'Clank', 'Bubbles', 'Ziggy', 'Pogo'];
const call = (n, ...a) => { const f = S.hook[n]; if (f) try { f(...a); } catch (e) { console.error('[ui hook ' + n + ']', e); } };
const now = () => performance.now();
const mePlayer = () => ({ id: Net.pid, name: P().name, look: { ...P().look }, bot: false });
const defSet = () => ({ mode: 'party', count: 5, pick: 'random', picks: [], single: 'kart', opt: { gp: false, cat: 'mix' } });
export const eligible = (gid, n) => { const m = GAMES[gid].meta; return m.even ? (n >= 2 && n % 2 === 0) : n >= (m.min || 1); };
export const isHost = () => Net.isHost && S.L && S.L.host === Net.pid;

function newLobby(kind) { S.L = { code: Net.code, pub: kind === 'public', kind, host: Net.pid, players: [mePlayer()], set: defSet(), cd: null }; S.M = null; S.phase = 'lobby'; status(); call('lobby'); }
function status() { Net.setStatus(S.phase === 'lobby' && S.L && S.L.kind !== 'solo' ? { s: 'lobby', code: S.L.code, open: S.L.players.length < MAXP } : { s: S.phase === 'menu' ? 'menu' : 'game' }); }
export function sync() { if (isHost()) { Net.toAll({ t: 'lobby', L: S.L }); status(); } }
export function practice() { Net.solo(); newLobby('solo'); for (let i = 0; i < 5; i++) addBot(true); call('lobby'); }
export async function createPrivate() { await Net.host(); newLobby('private'); }
export async function quickMatch() { const r = await Net.quick(); if (r.hosted) newLobby('public'); else enterAsClient(r.welcome); }
export async function joinCode(code) { enterAsClient(await Net.join(code)); }
function enterAsClient(w) { S.L = w.L; S.M = null; S.phase = 'lobby'; status(); call('lobby'); }
export function leave(msg) { disposeGame(); Net.leave(); S.L = null; S.M = null; S.phase = 'menu'; S.nextFn = null; status(); call('menu', msg); }
export function addBot(silent) {
  if (!isHost() || S.L.players.length >= MAXP) return; const used = S.L.players.map(p => p.name), R = Math.random; let name; do { name = BOT_NAMES[Math.floor(R() * BOT_NAMES.length)]; } while (used.includes(name));
  let i = 1; while (S.L.players.some(p => p.id === 'BOT' + i)) i++; S.L.players.push({ id: 'BOT' + i, name, look: randomLook(R), bot: true }); if (!silent) sync();
}
export function removeBot() { if (!isHost()) return; const i = S.L.players.map(p => p.bot).lastIndexOf(true); if (i >= 0) { S.L.players.splice(i, 1); sync(); } }
export function setOpt(patch) { if (!isHost()) return; Object.assign(S.L.set, patch); sync(); }
export function refreshMe() { if (!S.L) return; if (isHost()) { const me = S.L.players.find(p => p.id === Net.pid); if (me) { me.name = P().name; me.look = { ...P().look }; sync(); } } else Net.toHost({ t: 'look', name: P().name, look: P().look }); }
export function kick(pid) { if (isHost()) { const p = S.L.players.find(x => x.id === pid); if (p && p.bot) { S.L.players = S.L.players.filter(x => x.id !== pid); sync(); } else Net.kick(pid); } }

// ---------- host: match ----------
export function canStart() {
  if (!S.L) return 'No lobby'; const n = S.L.players.length, st = S.L.set;
  if (st.mode === 'single') return eligible(st.single, n) ? '' : (GAMES[st.single].meta.even ? 'Needs an even number of players' : 'Not enough players');
  const el = ORDER.filter(g => eligible(g, n)), want = st.count || el.length;
  if (st.pick === 'manual') { const pk = st.picks.filter(g => el.includes(g)); if (st.count && pk.length !== st.count) return `Pick exactly ${st.count} games (${pk.length} chosen)`; if (!st.count && pk.length < 1) return 'Pick at least one game'; }
  else if (el.length < Math.min(want, 1)) return 'Not enough games available';
  return '';
}
export function start() {
  if (!isHost() || S.phase !== 'lobby' || canStart()) return; const L = S.L, st = L.set, n = L.players.length; let list;
  if (st.mode === 'single') list = [st.single];
  else { const el = ORDER.filter(g => eligible(g, n)); if (st.pick === 'manual') list = rng(randSeed()).shuffle(st.picks.filter(g => el.includes(g))); else { const want = Math.min(st.count || el.length, el.length); list = freshPick('party.' + want, el, want); } }
  S.M = { list, i: -1, totals: Object.fromEntries(L.players.map(p => [p.id, 0])), firsts: {}, party: st.mode === 'party' }; L.cd = null; nextGame();
}
function nextGame() {
  const M = S.M, L = S.L; M.i++; const gid = M.list[M.i], G = GAMES[gid], R = rng(randSeed());
  let cfg; try { cfg = G.config({ players: L.players, n: L.players.length, R, party: M.party, opt: L.set.opt || {}, fresh: (key, ids, k) => freshPick(gid + '.' + key, ids, k) }); } catch (e) { console.error('[config ' + gid + ']', e); cfg = {}; }
  S.seq++; S.loaded = new Set(); S.bundle = {}; S.goAt = now() + (S.opts.fast ? 0 : 5200); S.goMax = now() + 14000; S.phase = 'intro';
  Net.toAll({ t: 'load', q: S.seq, gid, cfg, players: L.players, i: M.i, n: M.list.length, party: M.party }); status();
}
function hostEvent(from, n, d) { const G = S.G; if (!G || G.over && n !== 'chat') return; let r; try { r = G.hostEvent(from, n, d); } catch (e) { console.error('[hostEvent ' + n + ']', e); return; } if (r !== false) Net.toAll({ t: 'ev', n, d: r && typeof r === 'object' ? r : d, f: from }); }
function hostFinish(res) {
  const M = S.M, L = S.L; if (!M || S.phase === 'results') return; const ids = L.players.map(p => p.id); let rows = (res || []).filter(r => ids.includes(r.id));
  const worst = rows.reduce((m, r) => Math.max(m, r.rank), 0) + 1; for (const id of ids) if (!rows.some(r => r.id === id)) rows.push({ id, rank: worst, label: '—', bonus: 0 });
  rows = rows.map(r => { const bonus = Math.max(0, Math.min(5, r.bonus | 0)), pts = M.party ? (PTS[Math.min(r.rank, PTS.length) - 1] || 1) + bonus : 0; M.totals[r.id] = (M.totals[r.id] || 0) + pts; if (r.rank === 1) M.firsts[r.id] = (M.firsts[r.id] || 0) + 1; return { id: r.id, rank: r.rank, label: String(r.label ?? ''), v: typeof r.v === 'number' ? r.v : null, bonus, pts }; }).sort((a, b) => a.rank - b.rank);
  const last = M.i >= M.list.length - 1; Net.toAll({ t: 'res', q: S.seq, gid: M.list[M.i], rows, totals: M.totals, i: M.i, n: M.list.length, party: M.party, last });
  after(S.opts.fast ? 0.05 : M.party ? 11 : 600, () => { if (!last) nextGame(); else if (M.party) podium(); else toLobby(); });
}
function podium() {
  const M = S.M, ids = Object.keys(M.totals).filter(id => S.L.players.some(p => p.id === id)); const s = ids.map(id => ({ id, pts: M.totals[id], f: M.firsts[id] || 0 })).sort((a, b) => b.pts - a.pts || b.f - a.f);
  let place = 0; const final = s.map((r, i) => { if (i === 0 || r.pts !== s[i - 1].pts || r.f !== s[i - 1].f) place = i + 1; return { id: r.id, place, pts: r.pts }; });
  Net.toAll({ t: 'podium', final, n: M.list.length, players: S.L.players }); after(S.opts.fast ? 0.05 : 600, toLobby);
}
export function toLobby() { if (!isHost()) return; S.nextFn = null; S.M = null; Net.toAll({ t: 'tolobby' }); sync(); }
function after(sec, fn) { S.nextAt = now() + sec * 1000; S.nextFn = fn; }
export function skip() { if (isHost() && S.nextFn) { const f = S.nextFn; S.nextFn = null; f(); } }
export function replay() { if (isHost() && (S.phase === 'results' || S.phase === 'podium')) { S.nextFn = null; S.phase = 'lobby'; S.M = null; start(); } }
function disposeGame() { if (S.G) { try { S.G.dispose(); } catch (e) { console.error(e); } S.G = null; } S.cur = null; }

// ---------- per-frame ----------
export function tick(dt) {
  const G = S.G;
  if (G && (S.phase === 'intro' || S.phase === 'game' || S.phase === 'results')) {
    try { G.frame(dt); S.errs = 0; } catch (e) { console.error('[game ' + (S.cur && S.cur.gid) + ']', e); if (++S.errs > 5 && isHost() && S.phase === 'game') { S.errs = 0; hostFinish(G.players.map(p => ({ id: p.id, rank: 1, label: 'error' }))); } }
    if (Net.isHost && S.bdirty) { S.bAcc += dt; if (S.bAcc >= 1 / 15) { S.bAcc = 0; S.bdirty = false; if (Net.mode === 'host') Net.toAll({ t: 'ss', s: S.bundle, ht: G.t }, Net.pid); } }
  }
  if (!isHost()) return; const t = now();
  if (S.phase === 'intro' && ((t >= S.goAt && S.L.players.every(p => p.bot || S.loaded.has(p.id))) || t >= S.goMax)) { S.phase = 'game'; Net.toAll({ t: 'go', q: S.seq }); }
  if (S.nextFn && t >= S.nextAt) skip();
  if (S.phase === 'lobby' && S.L.pub) { // public lobbies start themselves once two people are in
    const n = S.L.players.length; if (n >= 2) { if (S.L.cd == null) S.L.cd = 20; S.L.cd -= dt; const c = Math.ceil(S.L.cd); if (c !== S.cdShown) { S.cdShown = c; sync(); } if (S.L.cd <= 0) { S.L.cd = null; start(); } } else if (S.L.cd != null) { S.L.cd = null; S.cdShown = -1; sync(); }
    if (n < 2) { S.pubT += dt; if (S.pubT > 9) { S.pubT = 0; const slot = +S.L.code.slice(1); Net.quick(slot).then(o => { if (o && S.phase === 'lobby' && S.L && S.L.pub && S.L.players.length < 2 && (o.r.n > 1 || o.i < slot)) Net.join('P' + o.i).then(enterAsClient).catch(() => { }); }).catch(() => { }); } }
  }
}

// ---------- network handlers ----------
export function initSession() {
  Net.on('info', () => ({ n: S.L ? S.L.players.length : 0, open: !!(S.L && S.L.pub && S.phase === 'lobby' && S.L.players.length < MAXP) }));
  Net.on('canJoin', () => !S.L ? 'Lobby closed.' : S.phase !== 'lobby' ? 'That lobby is mid-match — try again shortly.' : S.L.players.length >= MAXP ? 'That lobby is full.' : '');
  Net.on('join', (pid, info) => { if (!S.L) return; S.L.players.push({ id: pid, name: info.name, look: info.look, bot: false }); Net.to(pid, { t: 'welcome', L: S.L }); if (S.L.pub && S.L.cd != null) S.L.cd = Math.max(S.L.cd, 10); sync(); call('toast', info.name + ' joined'); });
  Net.on('leave', pid => { if (!S.L) return; const p = S.L.players.find(x => x.id === pid); S.L.players = S.L.players.filter(x => x.id !== pid); if (S.M) delete S.M.totals[pid]; if (S.G) { try { S.G.left(pid); } catch (e) { console.error(e); } Net.toAll({ t: 'gone', id: pid }, Net.pid); } sync(); if (p) call('toast', p.name + ' left'); });
  Net.on('closed', why => { disposeGame(); S.L = null; S.M = null; S.phase = 'menu'; status(); call('menu', why || 'Disconnected.'); });
  Net.on('cmsg', (pid, m) => {
    if (m.t === 'st') { if (m.q === S.seq && S.G) { S.G.pushState(pid, m.d); S.bundle[pid] = m.d; S.bdirty = true; } }
    else if (m.t === 'ev') { if (m.q === S.seq && typeof m.n === 'string') hostEvent(pid, m.n, m.d); }
    else if (m.t === 'loaded') { if (m.q === S.seq) S.loaded.add(pid); }
    else if (m.t === 'look' && S.L && S.phase === 'lobby') { const p = S.L.players.find(x => x.id === pid); if (p) { p.name = cleanName(m.name); p.look = cleanLook(m.look); sync(); } }
  });
  Net.on('msg', m => {
    switch (m.t) {
      case 'lobby': S.L = m.L; if (S.phase === 'lobby') call('lobby'); break;
      case 'load': {
        disposeGame(); S.seq = m.q; S.phase = 'intro'; S.cur = { gid: m.gid, i: m.i, n: m.n, party: m.party }; S.lastRes = null;
        const ctx = { players: m.players, me: Net.pid, isHost: Net.isHost, party: m.party, auto: S.opts.auto, fast: S.opts.fast,
          sendState: (pid, arr) => { if (Net.isHost) { S.bundle[pid] = arr; S.bdirty = true; } else Net.toHost({ t: 'st', q: S.seq, d: arr }); },
          emit: (n, d, from) => { if (Net.isHost) hostEvent(from, n, d); else Net.toHost({ t: 'ev', q: S.seq, n, d }); },
          cast: (n, d) => Net.toAll({ t: 'ev', n, d, f: 'host' }), finish: hostFinish };
        try { S.G = new GAMES[m.gid](ctx); S.G.setup(m.cfg || {}); setScene(S.G.scene, S.G.camera); } catch (e) { console.error('[setup ' + m.gid + ']', e); call('toast', 'That game failed to load — skipping.'); if (Net.isHost) { S.phase = 'game'; hostFinish(m.players.map(p => ({ id: p.id, rank: 1, label: 'skipped' }))); } break; }
        call('intro', m); Net.toHost({ t: 'loaded', q: S.seq }); break;
      }
      case 'go': if (S.G && m.q === S.seq) { S.phase = 'game'; call('game'); S.G.begin(); } break;
      case 'ss': if (S.G) { for (const id in m.s) if (id !== Net.pid) S.G.pushState(id, m.s[id]); S.G.syncT(m.ht); } break;
      case 'ev': if (S.G && typeof m.n === 'string') { try { S.G.onEvent(m.n, m.d, m.f); } catch (e) { console.error('[event ' + m.n + ']', e); } } break;
      case 'gone': if (S.G) S.G.left(m.id); break;
      case 'res': {
        if (S.phase === 'results') break; S.phase = 'results'; if (S.G) S.G.stop(); S.lastRes = m; const mine = m.rows.find(r => r.id === Net.pid), meta = GAMES[m.gid].meta; let rw = null;
        if (mine) { recordGame(m.gid, { win: mine.rank === 1, best: meta.best && mine.v != null ? mine.v : null, hi: meta.best !== 'lo' }); rw = grant({ coins: 12 + (mine.rank === 1 ? 25 : mine.rank <= 3 ? 10 : 0), xp: 45 + (mine.rank === 1 ? 40 : 0) + mine.bonus * 5 }); sfx(mine.rank === 1 ? 'win' : 'ok'); }
        call('results', m, rw); break;
      }
      case 'podium': { disposeGame(); S.phase = 'podium'; const mine = m.final.find(r => r.id === Net.pid); let rw = null; if (mine) { recordParty(mine.place, mine.pts); rw = grant({ coins: 60 + 12 * m.n + ([150, 90, 60][mine.place - 1] || 0), xp: 120 + 25 * m.n + ([200, 120, 80][mine.place - 1] || 0), boxes: (m.n >= 5 ? 1 : 0) + (mine.place === 1 && m.final.length > 1 ? 1 : 0) }); } call('podium', m, rw); break; }
      case 'tolobby': disposeGame(); S.phase = 'lobby'; status(); call('lobby'); break;
    }
  });
}
