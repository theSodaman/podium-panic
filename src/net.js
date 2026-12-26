// Peer-to-peer networking: one browser hosts each lobby, others connect to it directly (WebRTC via PeerJS).
// Also: public matchmaking over well-known lobby slots, and a friends list with presence + invites.
import { Peer } from 'peerjs';
import { cleanName, cleanCode } from './profile.js';
import { cleanLook } from './items.js';
const PFX = 'podpanic1-', PROTO = 1, MAXP = 10, PUB_SLOTS = 12;
const CODE_AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const rid = n => Array.from({ length: n }, () => CODE_AL[Math.floor(Math.random() * CODE_AL.length)]).join('');

// ---- transports: both expose {id, onopen, onerror(type), onconn(conn), connect(id, cb), destroy()}; conn = {peer, send, close, ondata, onclose}
class RealPeer {
  constructor(id) {
    this.id = id; this.pend = new Map(); const p = this.p = new Peer(id, { debug: 0 });
    p.on('open', () => this.onopen && this.onopen()); p.on('connection', c => this.wrap(c, w => this.onconn && this.onconn(w)));
    p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { try { if (!p.destroyed && p.disconnected) p.reconnect(); } catch (e) { } }, 1500); });
    p.on('error', e => { const t = e && e.type; if (t === 'peer-unavailable') { const m = /peer (\S+)/.exec(e.message || ''); const cb = m && this.pend.get(m[1]); if (cb) { this.pend.delete(m[1]); cb('peer-unavailable'); } return; } this.onerror && this.onerror(t || 'error'); });
  }
  wrap(c, ready) { const w = { peer: c.peer, open: false, send: o => { try { if (c.open) c.send(o); } catch (e) { } }, close: () => { try { c.close(); } catch (e) { } } }; c.on('open', () => { w.open = true; ready(w); }); c.on('data', d => w.ondata && w.ondata(d)); const cl = () => { if (w.open) { w.open = false; w.onclose && w.onclose(); } }; c.on('close', cl); c.on('error', cl); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed' || s === 'disconnected') setTimeout(() => { if (!c.open || s !== 'disconnected') cl(); }, s === 'disconnected' ? 6000 : 0); }); return w; }
  connect(id, cb) { let done = false; const fin = (e, w) => { if (done) return; done = true; this.pend.delete(id); clearTimeout(to); cb(e, w); }; this.pend.set(id, e => fin(e)); const to = setTimeout(() => fin('timeout'), 12000); try { const c = this.p.connect(id, { reliable: true, serialization: 'json' }); this.wrap(c, w => fin(null, w)); } catch (e) { fin('error'); } }
  destroy() { try { this.p.destroy(); } catch (e) { } }
}
class LocalPeer { // same-machine transport (BroadcastChannel) used for automated tests: ?net=local
  constructor(id) {
    this.id = id; this.conns = new Map(); this.dead = false; const ch = this.ch = new BroadcastChannel('podpanic-localnet'); let taken = false; const n = Math.random();
    ch.onmessage = e => {
      const m = e.data; if (this.dead) return;
      if (m.k === 'probe' && m.id === id && this.isOpen) ch.postMessage({ k: 'taken', id, n: m.n });
      else if (m.k === 'taken' && m.n === n) taken = true;
      else if (m.to !== id) return;
      else if (m.k === 'syn' && this.isOpen) { const w = this.mk(m.cid, m.from); ch.postMessage({ k: 'ack', to: m.from, cid: m.cid }); this.onconn && this.onconn(w); }
      else if (m.k === 'ack') { const f = this.pendAck && this.pendAck[m.cid]; if (f) f(); }
      else if (m.k === 'd') { const w = this.conns.get(m.cid); if (w && w.ondata) w.ondata(m.d); }
      else if (m.k === 'x') { const w = this.conns.get(m.cid); if (w) { this.conns.delete(m.cid); w.open = false; w.onclose && w.onclose(); } }
    };
    ch.postMessage({ k: 'probe', id, n }); setTimeout(() => { if (this.dead) return; if (taken) this.onerror && this.onerror('unavailable-id'); else { this.isOpen = true; this.onopen && this.onopen(); } }, 150);
    this.pendAck = {}; addEventListener('pagehide', () => this.destroy());
  }
  mk(cid, peer) { const w = { peer, open: true, send: o => { if (w.open) this.ch.postMessage({ k: 'd', to: peer, cid, d: JSON.parse(JSON.stringify(o)) }); }, close: () => { if (w.open) { w.open = false; this.conns.delete(cid); this.ch.postMessage({ k: 'x', to: peer, cid }); } } }; this.conns.set(cid, w); return w; }
  connect(id, cb) { const cid = Math.random().toString(36).slice(2); let done = false; this.pendAck[cid] = () => { if (done) return; done = true; delete this.pendAck[cid]; cb(null, this.mk(cid, id)); }; this.ch.postMessage({ k: 'syn', to: id, from: this.id, cid }); setTimeout(() => { if (!done) { done = true; delete this.pendAck[cid]; cb('peer-unavailable'); } }, 600); }
  destroy() { if (this.dead) return; for (const w of [...this.conns.values()]) w.close(); this.dead = true; try { this.ch.close(); } catch (e) { } }
}

export const Net = {
  mode: 'off', pid: '', name: '', look: null, local: false, online: false, dupe: false, me: null, hostPeer: null, clients: new Map(), hostConn: null, code: '', isPublic: false, ping: 0, H: {}, friends: new Map(), status: { s: 'menu' }, lobbyInfo: null, lastHost: 0,
  on(ev, fn) { this.H[ev] = fn; }, emit(ev, ...a) { const f = this.H[ev]; if (f) try { return f(...a); } catch (e) { console.error('[net handler ' + ev + ']', e); } },
  get isHost() { return this.mode === 'host' || this.mode === 'solo'; },
  mk(id) { return this.local ? new LocalPeer(id) : new RealPeer(id); },
  init(profile, opts = {}) {
    this.local = !!opts.local; this.setProfile(profile);
    addEventListener('pagehide', () => { this.leave(true); if (this.me) this.me.destroy(); });
    setInterval(() => this.tick(), 2000);
  },
  setProfile(p) { // (re)create the presence peer for this profile's friend code
    this.pid = p.code; this.name = p.name; this.look = p.look; this.online = false; this.dupe = false;
    for (const f of this.friends.values()) if (f.conn) f.conn.close(); this.friends.clear();
    if (this.me) this.me.destroy(); this.openPresence(PFX + 'u-' + p.code, 0);
  },
  openPresence(id, tries) {
    const me = this.me = this.mk(id);
    me.onopen = () => { if (this.me !== me) return; this.online = true; this.emit('online', true); this.refreshFriends(); };
    me.onerror = t => {
      if (this.me !== me) return;
      if (t === 'unavailable-id') { if (tries < 2) setTimeout(() => { if (this.me === me) { me.destroy(); this.openPresence(id, tries + 1); } }, 1800); else { me.destroy(); this.dupe = true; this.openPresence(PFX + 'u-' + this.pid + '-' + rid(4), 9); } }
      else if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed' || t === 'browser-incompatible') { this.online = false; this.emit('online', false); }
    };
    me.onconn = c => this.friendConn(c, false);
  },
  // ---------- lobby hosting ----------
  solo() { this.leave(); this.mode = 'solo'; this.code = ''; },
  host({ pub = false, slot = -1 } = {}) {
    return new Promise((res, rej) => {
      this.leave(); const code = pub ? 'P' + slot : rid(5); const hp = this.mk(PFX + (pub ? 'pub-' + slot : 'r-' + code)); let settled = false;
      const to = setTimeout(() => { if (!settled) { settled = true; hp.destroy(); rej('timeout'); } }, 12000);
      hp.onopen = () => { if (settled) return; settled = true; clearTimeout(to); this.hostPeer = hp; this.mode = 'host'; this.code = code; this.isPublic = pub; res(code); };
      hp.onerror = t => { if (!settled) { settled = true; clearTimeout(to); hp.destroy(); rej(t); } };
      hp.onconn = c => this.clientConn(c);
    });
  },
  clientConn(c) {
    let pid = null; const to = setTimeout(() => { if (!pid) c.close(); }, 8000);
    c.ondata = m => {
      if (!m || typeof m !== 'object') return;
      if (!pid) {
        if (m.t === 'probe') { c.send({ t: 'info', ...(this.emit('info') || { n: 1, open: false }) }); setTimeout(() => c.close(), 500); return; }
        if (m.t !== 'hello') return;
        const id = cleanCode(m.pid), deny = r => { c.send({ t: 'deny', r }); setTimeout(() => c.close(), 400); };
        if (m.v !== PROTO) return deny('Version mismatch — refresh the page to update.');
        if (!id || id === this.pid || this.clients.has(id)) return deny('That profile is already in this lobby.');
        const why = this.emit('canJoin', id); if (why) return deny(why);
        pid = id; clearTimeout(to); c.last = Date.now(); this.clients.set(pid, c);
        this.emit('join', pid, { name: cleanName(m.name), look: cleanLook(m.look) });
        return;
      }
      c.last = Date.now(); if (m.t === 'hb') return; if (m.t === 'pg') { c.send(m); return; }
      this.emit('cmsg', pid, m);
    };
    c.onclose = () => { clearTimeout(to); if (pid && this.clients.get(pid) === c) { this.clients.delete(pid); this.emit('leave', pid); } };
  },
  kick(pid, r = 'Removed by host') { const c = this.clients.get(pid); if (c) { c.send({ t: 'deny', r }); this.clients.delete(pid); setTimeout(() => c.close(), 300); this.emit('leave', pid); } },
  // ---------- joining ----------
  join(code) {
    return new Promise((res, rej) => {
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!code) return rej('Enter a lobby code.');
      if (!this.me || !this.online) return rej('Still connecting to online services — try again in a moment.');
      const target = PFX + (/^P\d+$/.test(code) ? 'pub-' + code.slice(1) : 'r-' + code);
      this.me.connect(target, (err, c) => {
        if (err) return rej(err === 'peer-unavailable' ? 'No lobby found with that code.' : 'Could not connect to that lobby.');
        let ok = false; const to = setTimeout(() => { if (!ok) { c.close(); rej('The lobby did not respond.'); } }, 9000);
        c.ondata = m => {
          if (!m || typeof m !== 'object') return; this.lastHost = Date.now();
          if (m.t === 'deny') { clearTimeout(to); const was = ok; ok = true; c.close(); if (was) { this.reset(); this.emit('closed', m.r); } else rej(m.r || 'The lobby refused the connection.'); return; }
          if (m.t === 'welcome' && !ok) { ok = true; clearTimeout(to); this.leave(); this.mode = 'client'; this.hostConn = c; this.code = code; this.isPublic = code[0] === 'P' && /^P\d+$/.test(code); res(m); }
          if (m.t === 'hb') { c.send({ t: 'hb' }); return; }
          if (m.t === 'pg') { this.ping = Math.round(performance.now() - m.c); return; }
          if (ok) this.emit('msg', m);
        };
        c.onclose = () => { clearTimeout(to); if (this.hostConn === c) { this.reset(); this.emit('closed', 'Lost connection to the host.'); } else if (!ok) rej('Connection closed.'); };
        c.send({ t: 'hello', v: PROTO, pid: this.pid, name: this.name, look: this.look });
      });
    });
  },
  probe(slot) { return new Promise(res => { if (!this.me || !this.online) return res(null); let done = false; const fin = v => { if (!done) { done = true; res(v); } }; this.me.connect(PFX + 'pub-' + slot, (err, c) => { if (err) return fin(null); const to = setTimeout(() => { c.close(); fin({ open: false, n: 0 }); }, 4000); c.ondata = m => { if (m && m.t === 'info') { clearTimeout(to); c.close(); fin(m); } }; c.onclose = () => fin({ open: false, n: 0 }); c.send({ t: 'probe' }); }); }); },
  async quick(excludeSlot = -1) { // public matchmaking: join the fullest open public lobby, or open a new one
    if (!this.online) throw 'Online services are unreachable right now.';
    const res = await Promise.all(Array.from({ length: PUB_SLOTS }, (_, i) => i === excludeSlot ? Promise.resolve({ open: false, self: true }) : this.probe(i)));
    const open = res.map((r, i) => ({ r, i })).filter(x => x.r && x.r.open).sort((a, b) => b.r.n - a.r.n || a.i - b.i);
    if (excludeSlot >= 0) return open.length ? open[0] : null;
    for (const o of open) { try { const w = await this.join('P' + o.i); return { joined: true, welcome: w }; } catch (e) { } }
    const free = res.map((r, i) => ({ r, i })).filter(x => !x.r).map(x => x.i).sort(() => Math.random() - 0.5);
    for (const i of free) { try { await this.host({ pub: true, slot: i }); return { hosted: true }; } catch (e) { } }
    throw 'All public lobbies are busy — try again in a moment.';
  },
  reset() { this.mode = 'off'; this.hostConn = null; this.code = ''; this.isPublic = false; },
  leave(silent) {
    if (this.hostConn) { const c = this.hostConn; this.hostConn = null; c.onclose = null; c.close(); }
    if (this.hostPeer) { for (const c of this.clients.values()) { c.send({ t: 'deny', r: 'The host closed the lobby.' }); c.onclose = null; } const hp = this.hostPeer; this.hostPeer = null; this.clients.clear(); setTimeout(() => hp.destroy(), silent ? 0 : 400); }
    this.reset();
  },
  // ---------- messaging ----------
  toHost(m) { if (this.mode === 'client') { if (this.hostConn) this.hostConn.send(m); } else if (this.isHost) this.emit('cmsg', this.pid, m); },
  toAll(m, except) { if (this.mode === 'host') for (const [id, c] of this.clients) if (id !== except) c.send(m); if (this.isHost && except !== this.pid) this.emit('msg', m); },
  to(pid, m) { if (pid === this.pid) this.emit('msg', m); else { const c = this.clients.get(pid); if (c) c.send(m); } },
  tick() {
    const now = Date.now();
    if (this.mode === 'host') for (const [id, c] of [...this.clients]) { if (now - c.last > 12000) { this.clients.delete(id); c.onclose = null; c.close(); this.emit('leave', id); } else c.send({ t: 'hb' }); }
    if (this.mode === 'client' && this.hostConn) { this.hostConn.send({ t: 'pg', c: performance.now() }); if (this.lastHost && now - this.lastHost > 13000) { const c = this.hostConn; this.hostConn = null; c.onclose = null; c.close(); this.reset(); this.emit('closed', 'Lost connection to the host.'); } }
    if (this.status.s !== 'game' && now - (this.lastFr || 0) > 25000) this.refreshFriends();
  },
  // ---------- friends ----------
  friendList: () => [],
  refreshFriends() {
    this.lastFr = Date.now(); if (!this.me || !this.online) return;
    for (const f of this.friendList()) { let e = this.friends.get(f.code); if (!e) this.friends.set(f.code, e = { code: f.code, name: f.name, online: false, status: null, conn: null }); if (e.conn || e.busy) continue; e.busy = true; this.me.connect(PFX + 'u-' + f.code, (err, c) => { e.busy = false; if (err) { e.online = false; this.emit('friend'); return; } this.friendConn(c, true, f.code); }); }
  },
  friendConn(c, mine, code) {
    let fc = code || null; const hello = () => c.send({ t: 'fh', code: this.pid, name: this.name, st: this.status });
    c.ondata = m => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'fh') {
        const id = cleanCode(m.code); if (!id || (fc && fc !== id)) return; fc = id; const known = this.friendList().some(f => f.code === id);
        if (!known) { this.pendingReq = this.pendingReq || new Map(); c.fname = cleanName(m.name); c.fst = m.st && typeof m.st === 'object' ? { s: String(m.st.s || ''), code: String(m.st.code || '').slice(0, 8), open: !!m.st.open } : null; this.pendingReq.set(id, c); this.emit('freq', { code: id, name: c.fname }); return; }
        let e = this.friends.get(id); if (!e) this.friends.set(id, e = { code: id }); if (e.conn && e.conn !== c) { if (mine) { c.close(); return; } e.conn.onclose = null; e.conn.close(); }
        const first = !e.online || e.conn !== c; e.conn = c; e.online = true; e.name = cleanName(m.name); e.status = m.st && typeof m.st === 'object' ? { s: String(m.st.s || ''), code: String(m.st.code || '').slice(0, 8), open: !!m.st.open } : null;
        if (!mine && first) hello(); this.emit('friend', e);
      } else if (m.t === 'fi' && fc && this.friends.get(fc)) this.emit('invite', { from: this.friends.get(fc).name, code: String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) });
    };
    c.onclose = () => { const e = fc && this.friends.get(fc); if (e && e.conn === c) { e.conn = null; e.online = false; e.status = null; this.emit('friend', e); } if (this.pendingReq && fc && this.pendingReq.get(fc) === c) this.pendingReq.delete(fc); };
    if (mine) hello();
  },
  acceptFriend(code) { const c = this.pendingReq && this.pendingReq.get(code); if (c) { this.pendingReq.delete(code); const e = { code, conn: c, online: true, name: c.fname || '', status: c.fst || null }; this.friends.set(code, e); c.send({ t: 'fh', code: this.pid, name: this.name, st: this.status }); this.emit('friend', e); } else this.refreshFriends(); },
  dropFriend(code) { const e = this.friends.get(code); if (e && e.conn) e.conn.close(); this.friends.delete(code); },
  setStatus(st) { this.status = st; for (const e of this.friends.values()) if (e.conn) e.conn.send({ t: 'fh', code: this.pid, name: this.name, st }); },
  invite(code) { const e = this.friends.get(code); if (e && e.conn && this.code) { e.conn.send({ t: 'fi', code: this.code }); return true; } return false; },
};
export { MAXP, PROTO };
