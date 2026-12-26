// Player profiles, progression and stats — saved in this browser (localStorage).
import { DEFAULT_LOOK, DEFAULT_OWNED, cleanLook, ITEM, rollBox, BOX_PRICE } from './items.js';
const SLOT = (typeof location !== 'undefined' ? (new URLSearchParams(location.search).get('pp') || '') : '').replace(/[^a-z0-9]/gi, '').slice(0, 8);
const KEY = 'podiumpanic.save.v1' + (SLOT ? '.' + SLOT : '');
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const cleanName = s => (String(s ?? '').replace(/[^\p{L}\p{N} _\-.!]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16)) || 'Player';
export const cleanCode = s => { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); return c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : ''; };
export function newCode() { let c = ''; const a = new Uint32Array(8); (globalThis.crypto || { getRandomValues: x => { for (let i = 0; i < x.length; i++)x[i] = Math.random() * 4e9; } }).getRandomValues(a); for (let i = 0; i < 8; i++)c += ALPHA[a[i] % ALPHA.length]; return c.slice(0, 4) + '-' + c.slice(4); }
const NAMES = ['Turbo', 'Biscuit', 'Noodle', 'Pickle', 'Rocket', 'Waffle', 'Zigzag', 'Bandit', 'Comet', 'Mango', 'Sprocket', 'Pogo', 'Dynamo', 'Nacho', 'Blitz', 'Pepper'];
function blank(name) {
  return { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), name: cleanName(name || NAMES[Math.floor(Math.random() * NAMES.length)] + Math.floor(10 + Math.random() * 89)), code: newCode(), look: { ...DEFAULT_LOOK }, owned: [...DEFAULT_OWNED], coins: 200, xp: 0, boxes: 2, friends: [], seen: {}, created: Date.now(),
    stats: { party: { played: 0, wins: 0, gold: 0, silver: 0, bronze: 0, points: 0 }, games: {}, kos: 0, boxesOpened: 0 },
    settings: { quality: 'auto', sfx: 0.8, music: 0.35, sens: 1, invertY: false, autoGas: true, shake: true } };
}
function fix(p) {
  const b = blank(p && p.name); if (!p || typeof p !== 'object') return b;
  const o = { ...b, ...p }; o.name = cleanName(o.name); o.code = cleanCode(o.code) || b.code; o.look = cleanLook(o.look);
  o.owned = [...new Set([...(Array.isArray(o.owned) ? o.owned : []), ...DEFAULT_OWNED])].filter(id => ITEM[id]);
  for (const k in o.look) if (!o.owned.includes(o.look[k])) o.look[k] = DEFAULT_LOOK[k];
  o.coins = Math.max(0, o.coins | 0); o.xp = Math.max(0, o.xp | 0); o.boxes = Math.max(0, o.boxes | 0);
  o.friends = (Array.isArray(o.friends) ? o.friends : []).map(f => ({ code: cleanCode(f && f.code), name: cleanName(f && f.name) })).filter(f => f.code && f.code !== o.code).slice(0, 100);
  o.stats = { ...b.stats, ...(o.stats || {}) }; o.stats.party = { ...b.stats.party, ...(o.stats.party || {}) }; o.stats.games = o.stats.games || {};
  o.settings = { ...b.settings, ...(o.settings || {}) }; o.seen = o.seen && typeof o.seen === 'object' ? o.seen : {};
  return o;
}
export const Store = { list: [], cur: 0, persistent: true };
export const P = () => Store.list[Store.cur];
let timer = 0;
export function saveNow() { timer = 0; try { localStorage.setItem(KEY, JSON.stringify({ v: 1, cur: Store.cur, list: Store.list })); Store.persistent = true; } catch (e) { Store.persistent = false; } }
export function save() { if (!timer) timer = setTimeout(saveNow, 400); }
export function loadStore() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
  if (d && Array.isArray(d.list) && d.list.length) { Store.list = d.list.map(fix); Store.cur = Math.min(Math.max(0, d.cur | 0), Store.list.length - 1); }
  else { Store.list = [blank()]; Store.cur = 0; saveNow(); }
  window.addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
}
export function createProfile(name) { Store.list.push(blank(name)); Store.cur = Store.list.length - 1; saveNow(); return P(); }
export function selectProfile(i) { if (Store.list[i]) { Store.cur = i; saveNow(); } }
export function deleteProfile(i) { if (Store.list.length < 2 || !Store.list[i]) return false; Store.list.splice(i, 1); Store.cur = Math.min(Store.cur, Store.list.length - 1); if (i < Store.cur) Store.cur--; Store.cur = Math.max(0, Store.cur); saveNow(); return true; }
export function exportProfile() { return btoa(unescape(encodeURIComponent(JSON.stringify(P())))); }
export function importProfile(txt) { try { const o = fix(JSON.parse(decodeURIComponent(escape(atob(String(txt).trim()))))); o.id = blank().id; Store.list.push(o); Store.cur = Store.list.length - 1; saveNow(); return true; } catch (e) { return false; } }
export const XP_PER_LEVEL = 500;
export const levelOf = xp => 1 + Math.floor(xp / XP_PER_LEVEL);
// Grant rewards; returns a summary (levels gained award loot boxes).
export function grant({ coins = 0, xp = 0, boxes = 0 }) {
  const p = P(), l0 = levelOf(p.xp); p.coins += coins; p.xp += xp; const up = levelOf(p.xp) - l0; p.boxes += boxes + up; save();
  return { coins, xp, boxes: boxes + up, levels: up, level: levelOf(p.xp) };
}
export function openBox() { const p = P(); if (p.boxes < 1) return null; p.boxes--; const r = rollBox(p.owned); if (r.dup) p.coins += r.coins; else p.owned.push(r.item.id); p.stats.boxesOpened++; save(); return r; }
export function buyBox() { const p = P(); if (p.coins < BOX_PRICE) return false; p.coins -= BOX_PRICE; p.boxes++; save(); return true; }
export function equip(id) { const p = P(), it = ITEM[id]; if (!it || !p.owned.includes(id)) return false; p.look[it.slot] = id; save(); return true; }
export function recordGame(gid, { win = false, best = null, hi = true, kos = 0 } = {}) {
  const s = P().stats, g = s.games[gid] || (s.games[gid] = { played: 0, wins: 0, best: null }); g.played++; if (win) g.wins++;
  if (best != null && (g.best == null || (hi ? best > g.best : best < g.best))) g.best = best; s.kos += kos; save();
}
export function recordParty(place, points) { const s = P().stats.party; s.played++; s.points += points | 0; if (place === 1) { s.wins++; s.gold++; } else if (place === 2) s.silver++; else if (place === 3) s.bronze++; save(); }
// Shuffle-bag that remembers what was recently used so random picks stay varied between sessions.
export function freshPick(key, ids, n, R = Math.random) {
  const p = P(), seen = (p.seen[key] || []).filter(x => ids.includes(x)); let pool = ids.filter(x => !seen.includes(x));
  const out = []; const take = arr => { while (arr.length && out.length < n) out.push(arr.splice(Math.floor(R() * arr.length), 1)[0]); };
  take(pool); if (out.length < n) { const rest = ids.filter(x => !out.includes(x)); take(rest); p.seen[key] = out.slice(); } else p.seen[key] = [...seen, ...out].slice(-Math.max(0, ids.length - 1));
  save(); return out;
}
