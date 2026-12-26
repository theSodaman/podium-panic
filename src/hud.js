// In-game HUD overlay (DOM). Slots only touch the DOM when their content actually changes.
const root = () => document.getElementById('hud');
const slots = {}, cache = {}, tags = {}; let bigT = 0;
export const Hud = {
  set(slot, html) { if (cache[slot] === html) return; cache[slot] = html; let el = slots[slot]; if (!el) { el = slots[slot] = document.createElement('div'); el.className = 'h ' + slot; root().appendChild(el); } el.innerHTML = html || ''; el.style.display = html ? '' : 'none'; },
  big(text, ms = 900, sub = '') { clearTimeout(bigT); cache.mid = null; this.set('mid', text); const el = slots.mid; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); this.set('sub', sub ? `<span class="hb">${sub}</span>` : ''); if (ms) bigT = setTimeout(() => { this.set('mid', ''); this.set('sub', ''); }, ms); },
  tag(id, xy, text, col) { let el = tags[id]; if (!xy) { if (el && el.style.display !== 'none') el.style.display = 'none'; return; } if (!el) { el = tags[id] = document.createElement('div'); el.className = 'h tag3d'; el.textContent = text; el.style.borderBottom = '3px solid ' + (col || '#fff'); root().appendChild(el); } if (el.style.display === 'none') el.style.display = ''; el.style.left = xy[0].toFixed(1) + 'px'; el.style.top = xy[1].toFixed(1) + 'px'; },
  // free-form element (meters, crosshair…) — returns the element so a game can update styles cheaply
  el(id, cls = '', html = '') { let el = slots['_' + id]; if (!el) { el = slots['_' + id] = document.createElement('div'); el.className = cls; el.innerHTML = html; root().appendChild(el); } return el; },
  drop(id) { const el = slots['_' + id]; if (el) { el.remove(); delete slots['_' + id]; } },
  clear() { clearTimeout(bigT); const r = root(); if (r) r.innerHTML = ''; for (const k in slots) delete slots[k]; for (const k in cache) delete cache[k]; for (const k in tags) delete tags[k]; },
};
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
