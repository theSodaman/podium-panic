// Menus, lobby, locker, loot boxes, friends, stats, settings, profiles and in-match overlays.
import { S, practice, createPrivate, quickMatch, joinCode, leave, addBot, removeBot, setOpt, start, canStart, isHost, skip, replay, toLobby, kick, eligible, refreshMe, PTS } from './session.js';
import { Net, MAXP } from './net.js';
import { P, Store, save, createProfile, selectProfile, deleteProfile, exportProfile, importProfile, levelOf, XP_PER_LEVEL, openBox, buyBox, equip, cleanName, cleanCode } from './profile.js';
import { GAMES, ORDER } from './games/index.js';
import { SLOTS, bySlot, ITEM, swatch, BOX_PRICE, RARITY_W, DUP_COINS } from './items.js';
import { E, setQuality, QUALITY_NAMES, renderInfo } from './engine.js';
import { In } from './input.js';
import { sfx, setVolumes } from './audio.js';
import { esc } from './hud.js';
import { TRIVIA_CATS } from './trivia_data.js';

const $ = id => document.getElementById(id);
export const UI = { scr: 'main', modal: null, tab: 'skin', stage: null, busy: '', loot: null, overlay: null, paused: false, joinPending: null };
const root = () => $('ui');
const chip = () => { const p = P(), lv = levelOf(p.xp); return `<div class="topbar"><div class="chip" data-a="go:profiles" style="cursor:pointer">👤 ${esc(p.name)}</div><div class="chip hide-sm">LV ${lv}<div class="xp"><i style="width:${(p.xp % XP_PER_LEVEL) / XP_PER_LEVEL * 100}%"></i></div></div><div class="chip y">🪙 ${p.coins}</div></div>`; };
const back = (t) => `<div class="row sp"><h2>${t}</h2><button class="btn ghost" data-a="go:main">← Back</button></div>`;
const medal = r => `<span class="medal m${r <= 3 ? r : 0}">${r}</span>`;
const pname = id => { const p = (S.G && S.G.P[id]) || (S.L && S.L.players.find(x => x.id === id)) || (UI.pod && UI.pod.players.find(x => x.id === id)); return p ? esc(p.name) + (p.bot ? ' <span class="tag">bot</span>' : '') : '—'; };
const dev = () => In.lastDevice === 'pad' ? 'pad' : In.touch && In.lastDevice === 'touch' ? 'touch' : 'kbm';

const R = {
  main() {
    const p = P(), st = Net.online ? '<span class="gr">● Online</span>' : Net.local ? '<span class="cy">● Local test network</span>' : '<span class="y">● Connecting to online services…</span>';
    return `<div class="scr"><div class="col menu"><div class="logo sm">Podium<b>Panic</b></div>
      <button class="btn big pri" data-a="quick">▶ Quick Match</button><button class="btn big pink" data-a="modal:private">Private Lobby</button><button class="btn big cy" data-a="practice">Practice vs Bots</button>
      <div class="row"><button class="btn grow" data-a="go:locker">Locker</button><button class="btn grow" data-a="go:loot">Loot Boxes${p.boxes ? ` <span class="tag" style="background:var(--p)">${p.boxes}</span>` : ''}</button></div>
      <div class="row"><button class="btn grow" data-a="go:friends">Friends</button><button class="btn grow" data-a="go:stats">Stats</button></div>
      <div class="row"><button class="btn grow" data-a="go:settings">Settings</button><button class="btn grow" data-a="go:profiles">Profiles</button></div>
      <div class="small mut">${st}${Net.dupe ? ' · friend code busy in another tab' : ''}${Store.persistent ? '' : ' · <span class="rd">saving is blocked in this browser</span>'}</div></div></div>${chip()}`;
  },
  lobby() {
    const L = S.L; if (!L) return R.main(); const host = isHost(), st = L.set, n = L.players.length, solo = L.kind === 'solo', why = canStart();
    const pl = L.players.map(p => `<div class="pl"><div class="dot" style="background:#${(ITEM[p.look.outfit] || { a: 0x888888 }).a.toString(16).padStart(6, '0')}"></div><div class="grow"><b>${esc(p.name)}</b> ${p.id === L.host ? '<span class="tag y">host</span>' : ''}${p.bot ? '<span class="tag">bot</span>' : ''}${p.id === Net.pid ? '<span class="tag cy">you</span>' : ''}</div>${host && p.id !== Net.pid && !L.pub ? `<button class="btn sm ghost" data-a="kick:${p.id}">✕</button>` : ''}</div>`).join('');
    const gcard = (g, sel, act) => { const m = GAMES[g].meta, ok = eligible(g, n); return `<div class="gcard ${sel ? 'sel' : ''} ${ok ? '' : 'dis'}" ${act ? `data-a="${act}:${g}"` : ''}><span class="ic">${m.icon}</span><b>${m.name}</b><span class="small mut">${ok ? m.tag : m.even ? 'needs even teams' : 'needs more players'}</span></div>`; };
    let right;
    if (L.pub) right = `<h2>Public Match</h2><p class="mut">Five random mini-games. Top three take the medals.</p><div class="big ${L.cd != null ? 'y' : 'mut'}">${L.cd != null ? 'Starting in ' + Math.max(0, Math.ceil(L.cd)) + '…' : 'Waiting for one more player…'}</div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${ORDER.map(g => gcard(g, false)).join('')}</div>`;
    else {
      const tg = (k, v, t) => `<button class="btn sm ${st[k] === v ? 'on' : 'ghost'}" ${host ? `data-a="set:${k}=${v}"` : 'disabled'}>${t}</button>`;
      right = `<div class="row sp"><h2>${st.mode === 'party' ? 'Party Mode' : 'Single Game'}</h2><div class="tabs">${tg('mode', 'party', 'Party')}${tg('mode', 'single', 'Single game')}</div></div>`;
      if (st.mode === 'party') {
        right += `<div class="row"><h3>Games</h3>${tg('count', 5, '5')}${tg('count', 8, '8')}${tg('count', 0, 'All ' + ORDER.length)}<h3 style="margin-left:12px">Line-up</h3>${tg('pick', 'random', 'Random')}${tg('pick', 'manual', 'I’ll choose')}</div>`;
        right += `<div class="grid scroll grow" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));align-content:start">${ORDER.map(g => gcard(g, st.pick === 'manual' && st.picks.includes(g), host && st.pick === 'manual' ? 'pick' : '')).join('')}</div>`;
        right += `<div class="small mut">${st.pick === 'manual' ? (st.count ? `Choose exactly ${st.count} games.` : 'Choose any games you like.') : 'A fresh random line-up every match — recently played games are avoided.'} Points per game: ${PTS.slice(0, 5).join(' · ')}… plus bonus points. Medals for the top three.</div>`;
      } else {
        const m = GAMES[st.single].meta; let o = '';
        if (st.single === 'kart') o = `<div class="row"><h3>Format</h3>${[[false, 'Single race'], [true, 'Grand Prix (all 3 tracks)']].map(([v, t]) => `<button class="btn sm ${!!st.opt.gp === v ? 'on' : 'ghost'}" ${host ? `data-a="opt:gp=${v ? 1 : ''}"` : 'disabled'}>${t}</button>`).join('')}</div>`;
        if (st.single === 'trivia') o = `<div class="row"><h3>Category</h3>${[['mix', 'Mixed'], ...TRIVIA_CATS.map(c => [c.id, c.short])].map(([v, t]) => `<button class="btn sm ${st.opt.cat === v ? 'on' : 'ghost'}" ${host ? `data-a="opt:cat=${v}"` : 'disabled'}>${t}</button>`).join('')}</div>`;
        right += `<div class="grid scroll grow" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));align-content:start">${ORDER.map(g => gcard(g, st.single === g, host ? 'single' : '')).join('')}</div>${o}<div class="small mut">${m.single || m.blurb}</div>`;
      }
      right += host ? `<div class="row"><button class="btn big pri grow" data-a="start" ${why ? 'disabled' : ''}>▶ Start</button>${why ? `<span class="y small">${esc(why)}</span>` : ''}</div>` : `<div class="big mut">Waiting for the host to start…</div>`;
    }
    const fr = !solo && !L.pub ? [...Net.friends.values()].filter(f => f.online && f.status && f.status.s !== 'game' && !L.players.some(p => p.id === f.code)) : [];
    return `<div class="scr"><div class="pn col" style="width:min(340px,100%)"><div class="row sp"><h2>${solo ? 'Practice' : L.pub ? 'Lobby' : 'Private Lobby'}</h2><span class="tag">${n}/${MAXP}</span></div>
      ${solo || L.pub ? '' : `<div class="row"><div class="chip big" style="letter-spacing:4px;user-select:text">${esc(L.code)}</div><button class="btn sm" data-a="copy:link">Copy invite link</button></div><div class="small mut">Friends join with this code, or just send them the link.</div>`}
      <div class="col scroll grow">${pl}</div>
      ${host && !L.pub ? `<div class="row"><h3>Bots</h3><button class="btn sm" data-a="bot:-">−</button><button class="btn sm" data-a="bot:+" ${n >= MAXP ? 'disabled' : ''}>+ Add bot</button></div>` : ''}
      ${fr.length ? `<h3>Invite friends</h3>${fr.map(f => `<div class="pl"><div class="grow">${esc(f.name || f.code)}</div><button class="btn sm cy" data-a="invite:${f.code}">Invite</button></div>`).join('')}` : ''}
      <button class="btn ghost" data-a="leave">← Leave</button></div><div class="pn col grow">${right}</div></div>`;
  },
  locker() {
    const p = P(), items = bySlot(UI.tab);
    return `<div class="scr"><div class="pn col" style="width:min(560px,100%)">${back('Locker')}<div class="tabs">${SLOTS.map(([s, n]) => `<button class="btn ${UI.tab === s ? 'on' : 'ghost'}" data-a="tab:${s}">${n}</button>`).join('')}</div>
      <div class="grid scroll grow" style="align-content:start">${items.map(it => { const own = p.owned.includes(it.id); return `<div class="it r-${it.rarity} ${own ? '' : 'lock'} ${p.look[it.slot] === it.id ? 'sel' : ''}" data-a="equip:${it.id}">${swatch(it)}<span>${esc(it.name)}</span><span class="t-${it.rarity} small">${it.rarity}</span></div>`; }).join('')}</div>
      <div class="small mut">${p.owned.length} of ${SLOTS.reduce((s, [k]) => s + bySlot(k).length, 0)} items unlocked · locked items drop from loot boxes</div></div></div>${chip()}`;
  },
  loot() {
    const p = P(), r = UI.loot;
    const body = r ? `<div class="reveal col ctr" style="align-items:center"><div class="it r-${r.item.rarity}" style="width:150px;cursor:default">${swatch(r.item)}<span>${esc(r.item.name)}</span></div><div class="big t-${r.item.rarity}" style="text-transform:uppercase">${r.item.rarity} ${SLOTS.find(s => s[0] === r.item.slot)[1]}</div><div>${r.dup ? `Duplicate — converted to <b class="y">${r.coins} coins</b>` : '<b class="gr">New item unlocked!</b>'}</div>${r.dup ? '' : `<button class="btn cy" data-a="equipNew:${r.item.id}">Equip now</button>`}</div>`
      : `<div class="lootbox ${p.boxes ? '' : 'open'}" data-a="open"><div class="lid"></div><div class="lock"></div><div class="body"></div></div>`;
    return `<div class="scr ctr"><div class="pn col" style="width:min(520px,100%);align-items:stretch">${back('Loot Boxes')}<div class="big" style="text-align:center">You have <span class="y">${p.boxes}</span> box${p.boxes === 1 ? '' : 'es'}</div>${body}
      <div class="row ctr"><button class="btn big pri" data-a="open" ${p.boxes ? '' : 'disabled'}>Open a box</button><button class="btn" data-a="buy" ${p.coins >= BOX_PRICE ? '' : 'disabled'}>Buy box · 🪙 ${BOX_PRICE}</button></div>
      <div class="small mut" style="text-align:center">Boxes are earned by playing: one per finished party, one more for gold, and one every level. Coins come from matches — there is nothing to buy with real money.<br>Drop rates: Common ${RARITY_W.common}% · Rare ${RARITY_W.rare}% · Epic ${RARITY_W.epic}% · Legendary ${RARITY_W.legendary}%. Duplicates turn into coins.</div></div></div>${chip()}`;
  },
  friends() {
    const p = P();
    const rows = p.friends.map(f => { const e = Net.friends.get(f.code), on = e && e.online, s = on && e.status; return `<div class="pl"><div class="dot" style="background:${on ? 'var(--g)' : '#555a70'}"></div><div class="grow"><b>${esc((e && e.name) || f.name)}</b> <span class="small mut">${f.code}</span><br><span class="small ${on ? 'gr' : 'mut'}">${on ? (s && s.s === 'lobby' ? 'In a lobby' : s && s.s === 'game' ? 'In a match' : 'Online') : 'Offline'}</span></div>${on && s && s.s === 'lobby' && s.open && s.code ? `<button class="btn sm pri" data-a="joinf:${esc(s.code)}">Join</button>` : ''}${on && S.L && S.L.kind === 'private' ? `<button class="btn sm cy" data-a="invite:${f.code}">Invite</button>` : ''}<button class="btn sm ghost" data-a="unfriend:${f.code}">✕</button></div>`; }).join('');
    return `<div class="scr ctr"><div class="pn col" style="width:min(560px,100%);max-height:100%">${back('Friends')}<div class="row"><span class="mut">Your friend code</span><div class="chip big" style="letter-spacing:2px;user-select:text">${p.code}</div><button class="btn sm" data-a="copy:code">Copy</button></div>
      <div class="row"><input id="fcode" class="grow" placeholder="Friend code, e.g. ABCD-2345" maxlength="9" autocomplete="off"><button class="btn cy" data-a="addfriend">Add friend</button></div>
      <div class="col scroll grow">${rows || '<div class="mut">No friends yet. Swap friend codes and add each other — you’ll see when they’re online and can invite them straight into your lobby.</div>'}</div>
      <div class="small mut">Friends appear online while they have the game open. ${Net.online ? '' : '<span class="y">Online services are still connecting.</span>'}</div></div></div>${chip()}`;
  },
  stats() {
    const s = P().stats, pt = s.party, c = (n, l, cl = '') => `<div class="pn" style="padding:10px 14px;text-align:center;min-width:92px"><div class="big ${cl}">${n}</div><div class="small mut">${l}</div></div>`;
    const rows = ORDER.map(g => { const m = GAMES[g].meta, x = s.games[g] || { played: 0, wins: 0, best: null }; return `<tr class="rw"><td>${m.icon} ${m.name}</td><td>${x.played}</td><td>${x.wins}</td><td>${x.best == null ? '—' : m.fmt ? m.fmt(x.best) : x.best}</td></tr>`; }).join('');
    return `<div class="scr ctr"><div class="pn col" style="width:min(720px,100%);max-height:100%">${back('Stats — ' + esc(P().name))}<div class="row ctr">${c('🥇 ' + pt.gold, 'Gold', 'y')}${c('🥈 ' + pt.silver, 'Silver')}${c('🥉 ' + pt.bronze, 'Bronze')}${c(pt.played, 'Parties')}${c(pt.points, 'Party points')}${c(levelOf(P().xp), 'Level', 'cy')}${c(s.boxesOpened, 'Boxes opened')}</div>
      <div class="scroll grow"><table class="sb"><tr><th>Mini-game</th><th>Played</th><th>Wins</th><th>Best</th></tr>${rows}</table></div></div></div>${chip()}`;
  },
  settings() {
    const st = P().settings, tg = (k, t) => `<button class="btn sm ${st[k] ? 'on' : 'ghost'}" data-a="toggle:${k}">${t}: ${st[k] ? 'On' : 'Off'}</button>`, sl = (k, t, mn, mx) => `<div class="row"><span style="width:150px">${t}</span><input type="range" class="grow" min="${mn}" max="${mx}" step="0.05" value="${st[k]}" data-ch="${k}"></div>`;
    return `<div class="scr ctr"><div class="pn col scroll" style="width:min(640px,100%);max-height:100%">${UI.overlay ? `<div class="row sp"><h2>Settings</h2><button class="btn ghost" data-a="pause">← Back</button></div>` : back('Settings')}
      <h3>Graphics</h3><div class="tabs">${Object.entries(QUALITY_NAMES).map(([k, n]) => `<button class="btn ${st.quality === k ? 'on' : 'ghost'}" data-a="quality:${k}">${n}</button>`).join('')}</div>
      <div class="small mut">Rendering at ${renderInfo()} · ${E.fps} fps. Ultra 4K renders internally at up to 3840×2160 with 4× MSAA and 4K shadow maps — it needs a strong graphics card. Auto adjusts resolution to hold a smooth frame rate.</div>
      <div class="row"><button class="btn sm" data-a="fullscreen">Toggle fullscreen</button>${tg('shake', 'Screen shake')}</div>
      <h3>Audio</h3>${sl('sfx', 'Sound effects', 0, 1)}${sl('music', 'Music', 0, 1)}
      <h3>Controls</h3>${sl('sens', 'Look sensitivity', 0.3, 2.5)}<div class="row">${tg('invertY', 'Invert look Y')}${tg('autoGas', 'Kart auto-accelerate')}</div>
      <div class="small mut">Keyboard + mouse, touch and gamepad all work everywhere — every mini-game shows its controls for the device you’re using before it starts. Menus work with a controller too (D-pad / stick, A to select, B to go back).</div></div></div>`;
  },
  profiles() {
    return `<div class="scr ctr"><div class="pn col" style="width:min(560px,100%);max-height:100%">${back('Profiles')}<div class="small mut">Profiles, skins and stats are saved in this browser. Use Export to move one to another device.</div>
      <div class="col scroll grow">${Store.list.map((p, i) => `<div class="pl"><div class="grow"><b>${esc(p.name)}</b> ${i === Store.cur ? '<span class="tag cy">active</span>' : ''}<br><span class="small mut">LV ${levelOf(p.xp)} · 🥇${p.stats.party.gold} 🥈${p.stats.party.silver} 🥉${p.stats.party.bronze} · ${p.code}</span></div>${i === Store.cur ? '' : `<button class="btn sm pri" data-a="profile:${i}">Use</button><button class="btn sm ghost" data-a="delprofile:${i}">Delete</button>`}</div>`).join('')}</div>
      <div class="row"><input id="pname" class="grow" maxlength="16" placeholder="Name" value="${esc(P().name)}" autocomplete="off"><button class="btn cy" data-a="rename">Rename</button><button class="btn" data-a="newprofile">+ New profile</button></div>
      <div class="row"><button class="btn sm" data-a="export">Export this profile</button><input id="pimp" class="grow" placeholder="Paste an exported profile code" autocomplete="off"><button class="btn sm" data-a="import">Import</button></div></div></div>`;
  },
};
const M = {
  private: () => `<h2>Private Lobby</h2><button class="btn big pri" data-a="create">Create a lobby</button><div class="mut">…or join a friend’s:</div><div class="row"><input id="jcode" class="grow" placeholder="Lobby code" maxlength="8" style="text-transform:uppercase;letter-spacing:3px" autocomplete="off"><button class="btn cy" data-a="joincode">Join</button></div><button class="btn ghost" data-a="close">Cancel</button>`,
  busy: () => `<h2>${esc(UI.busy)}</h2><div class="bar" style="width:100%"><i></i></div><button class="btn ghost" data-a="cancelbusy">Cancel</button>`,
  confirm: d => `<h2>${esc(d.t)}</h2><div class="mut">${esc(d.m || '')}</div><div class="row"><button class="btn pink grow" data-a="yes">${esc(d.yes || 'Yes')}</button><button class="btn ghost grow" data-a="close">Cancel</button></div>`,
  text: d => `<h2>${esc(d.t)}</h2><textarea readonly style="width:100%;height:120px;background:rgba(0,0,0,.4);color:#fff;border-radius:10px;padding:8px;user-select:text;-webkit-user-select:text">${esc(d.m)}</textarea><div class="row"><button class="btn cy grow" data-a="copy:text">Copy</button><button class="btn ghost grow" data-a="close">Close</button></div>`,
};
// ---------- in-match overlays ----------
const O = {
  intro(m) {
    const meta = GAMES[m.gid].meta, d = dev();
    return `<div class="scr ctr" style="background:radial-gradient(ellipse at center,rgba(8,12,34,.25),rgba(8,12,34,.8))"><div class="pn col" style="width:min(640px,100%);align-items:center;text-align:center">${m.party ? `<span class="tag y">Game ${m.i + 1} of ${m.n}</span>` : ''}<div style="font-size:54px;line-height:1">${meta.icon}</div><h1 style="font-size:clamp(28px,5vw,52px)">${meta.name}</h1><div class="mut">${meta.blurb}</div>
      <div class="col" style="align-items:flex-start;text-align:left;gap:6px">${meta.how.map(h => `<div>• ${h}</div>`).join('')}</div><div class="hb" style="font-weight:700">${meta.controls[d] || meta.controls.kbm}</div><div class="bar" style="width:60%"><i></i></div><div class="small mut">Get ready…</div></div></div>`;
  },
  results(m, rw) {
    const meta = GAMES[m.gid].meta, host = isHost();
    const rows = m.rows.map(r => `<tr class="rw ${r.id === Net.pid ? 'me' : ''}"><td>${medal(r.rank)}</td><td>${pname(r.id)}</td><td>${esc(r.label)}</td>${m.party ? `<td class="y">+${r.pts}${r.bonus ? ` <span class="small mut">(${r.bonus} bonus)</span>` : ''}</td><td class="big">${m.totals[r.id] ?? 0}</td>` : ''}</tr>`).join('');
    return `<div class="scr ctr" style="background:rgba(8,12,34,.55)"><div class="pn col" style="width:min(760px,100%);max-height:100%"><div class="row sp"><h2>${meta.icon} ${meta.name} — Results</h2>${m.party ? `<span class="tag y">Game ${m.i + 1} of ${m.n}</span>` : ''}</div>
      <div class="scroll grow"><table class="sb"><tr><th></th><th>Player</th><th>Result</th>${m.party ? '<th>Points</th><th>Total</th>' : ''}</tr>${rows}</table></div>
      ${rw ? `<div class="small mut">You earned <b class="y">${rw.coins} coins</b> and ${rw.xp} XP${rw.levels ? ` — <b class="cy">level up! +${rw.levels} loot box</b>` : ''}.</div>` : ''}
      <div class="row">${host ? (m.party ? `<button class="btn pri grow" data-a="skip">${m.last ? 'To the podium ▶' : 'Next game ▶'}</button>` : `<button class="btn pri grow" data-a="replay">Play again</button><button class="btn grow" data-a="tolobby">Back to lobby</button>`) : `<span class="mut">${m.party ? (m.last ? 'Heading to the podium…' : 'Next game starting soon…') : 'Waiting for the host…'}</span>`}<button class="btn ghost" data-a="leave">Leave</button></div></div></div>`;
  },
  podium(m, rw) {
    const host = isHost(), rows = m.final.map(r => `<tr class="rw ${r.id === Net.pid ? 'me' : ''}"><td>${medal(r.place)}</td><td>${pname(r.id)}</td><td class="big">${r.pts}</td></tr>`).join('');
    return `<div class="scr" style="align-items:flex-end;justify-content:flex-end"><div class="pn col" style="width:min(430px,100%);max-height:100%"><h2>Final standings</h2><div class="scroll grow"><table class="sb">${rows}</table></div>
      ${rw ? `<div class="small">Rewards: <b class="y">${rw.coins} coins</b>, ${rw.xp} XP${rw.boxes ? `, <b class="pk">${rw.boxes} loot box${rw.boxes > 1 ? 'es' : ''}</b>` : ''}${rw.levels ? ' · <b class="cy">level up!</b>' : ''}</div>` : ''}
      <div class="row">${host ? `<button class="btn pri grow" data-a="tolobby">Back to lobby</button>` : '<span class="mut grow">Waiting for the host…</span>'}<button class="btn ghost" data-a="leave">Leave</button></div></div></div>`;
  },
  pause() { return `<div class="scr ctr" style="background:rgba(8,12,34,.6)"><div class="pn col" style="width:min(360px,100%)"><h2>Paused</h2><div class="small mut">The match keeps running for everyone else.</div><button class="btn big pri" data-a="resume">Resume</button><button class="btn" data-a="go:settings">Settings</button><button class="btn pink" data-a="leave">Leave match</button></div></div>`; },
};
export function render() {
  const r = root(); if (!r) return; let h = '';
  if (UI.overlay) h = UI.scr === 'settings' ? R.settings() : O[UI.overlay.k](UI.overlay.a, UI.overlay.b); else if (S.phase === 'game' && !UI.paused) h = ''; else h = (R[UI.scr] || R.main)();
  if (UI.modal) h += `<div class="modal"><div class="pn">${M[UI.modal.k](UI.modal.d)}</div></div>`;
  const sc = r.querySelector('.scroll'), st = sc ? sc.scrollTop : 0; r.innerHTML = h; const s2 = r.querySelector('.scroll'); if (s2 && st) s2.scrollTop = st;
}
export function go(scr) { UI.scr = scr; UI.loot = null; if (UI.stage) UI.stage.mode(scr === 'locker' ? 'locker' : scr === 'lobby' ? 'lobby' : scr === 'podium' ? 'podium' : 'menu'); render(); }
export function toast(html, ms = 3200, actions = '') { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>${html}</span>${actions}`; const box = $('toasts'); box.appendChild(t); [...box.children].forEach((c, i) => c.style.top = 14 + i * 58 + 'px'); const kill = () => { t.remove(); [...box.children].forEach((c, i) => c.style.top = 14 + i * 58 + 'px'); }; t.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { act(b.dataset.a); kill(); } }); setTimeout(kill, ms); }
const modal = (k, d) => { UI.modal = k ? { k, d } : null; render(); };
async function busy(label, fn) { UI.busy = label; const tok = UI.busyTok = {}; modal('busy'); try { await fn(); if (UI.busyTok === tok) { UI.modal = null; render(); } } catch (e) { if (UI.busyTok === tok) { UI.modal = null; render(); toast('<span class="y">' + esc(typeof e === 'string' ? e : 'Something went wrong — please try again.') + '</span>', 4500); if (typeof e !== 'string') console.error(e); } } }
const copy = t => { try { navigator.clipboard.writeText(t).then(() => toast('Copied!'), () => modal('text', { t: 'Copy this', m: t })); } catch (e) { modal('text', { t: 'Copy this', m: t }); } };
export function act(a) {
  const i = a.indexOf(':'), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? '' : a.slice(i + 1), p = P(); sfx(k === 'close' || k === 'leave' ? 'back' : 'click');
  switch (k) {
    case 'go': if (UI.overlay && v === 'settings') { UI.scr = 'settings'; render(); } else go(v); break;
    case 'modal': modal(v); break; case 'close': modal(null); break;
    case 'cancelbusy': UI.busyTok = null; modal(null); if (S.phase === 'menu') Net.leave(); break;
    case 'quick': busy('Finding a match…', quickMatch); break;
    case 'create': busy('Creating lobby…', createPrivate); break;
    case 'joincode': { const c = ($('jcode') || {}).value || ''; busy('Joining lobby…', () => joinCode(c)); break; }
    case 'joinf': case 'joininv': busy('Joining lobby…', async () => { if (S.L) leave(); await joinCode(v); }); break;
    case 'practice': practice(); break;
    case 'leave': if (S.phase === 'game' || S.phase === 'intro') { UI.confirm = () => leave(); modal('confirm', { t: 'Leave the match?', m: isHost() && S.L && S.L.kind !== 'solo' ? 'You are the host — the match will end for everyone.' : '', yes: 'Leave' }); } else leave(); break;
    case 'yes': { const f = UI.confirm; UI.confirm = null; UI.modal = null; if (f) f(); render(); break; }
    case 'bot': v === '+' ? addBot() : removeBot(); break;
    case 'kick': kick(v); break;
    case 'set': { const [key, val] = v.split('='); setOpt({ [key]: key === 'count' ? +val : val }); break; }
    case 'opt': { const [key, val] = v.split('='); setOpt({ opt: { ...S.L.set.opt, [key]: key === 'gp' ? !!val : val } }); break; }
    case 'pick': { const pk = S.L.set.picks.slice(), j = pk.indexOf(v); if (j >= 0) pk.splice(j, 1); else pk.push(v); setOpt({ picks: pk }); break; }
    case 'single': setOpt({ single: v }); break;
    case 'start': start(); break; case 'skip': skip(); break; case 'replay': replay(); break; case 'tolobby': toLobby(); break;
    case 'tab': UI.tab = v; if (UI.stage) UI.stage.prop(v === 'kart' || v === 'ball' ? v : null); render(); break;
    case 'equip': if (equip(v)) { if (UI.stage) UI.stage.refresh(); refreshMe(); sfx('pick'); } else toast('Locked — find it in a loot box.'); render(); break;
    case 'equipNew': equip(v); if (UI.stage) UI.stage.refresh(); refreshMe(); toast('Equipped!'); render(); break;
    case 'open': { const r = openBox(); if (r) { UI.loot = r; sfx(r.item.rarity === 'legendary' || r.item.rarity === 'epic' ? 'rare' : 'open'); } render(); break; }
    case 'buy': if (buyBox()) { UI.loot = null; sfx('coin'); } render(); break;
    case 'copy': copy(v === 'code' ? p.code : v === 'link' ? location.origin + location.pathname + '?join=' + S.L.code : (UI.modal && UI.modal.d && UI.modal.d.m) || ''); break;
    case 'addfriend': { const c = cleanCode(($('fcode') || {}).value); if (!c) toast('That doesn’t look like a friend code (8 characters).'); else if (c === p.code) toast('That’s your own code!'); else if (p.friends.some(f => f.code === c)) toast('Already on your list.'); else { p.friends.push({ code: c, name: 'Friend' }); save(); Net.acceptFriend(c); toast('Friend added. They’ll see a request next time they’re online.'); } render(); break; }
    case 'accept': if (!p.friends.some(f => f.code === v)) { p.friends.push({ code: v, name: UI.reqName || 'Friend' }); save(); } Net.acceptFriend(v); toast('Friend added!'); render(); break;
    case 'unfriend': p.friends = p.friends.filter(f => f.code !== v); save(); Net.dropFriend(v); render(); break;
    case 'invite': toast(Net.invite(v) ? 'Invite sent!' : 'Could not reach that friend right now.'); break;
    case 'quality': p.settings.quality = v; save(); setQuality(v); if (UI.stage) UI.stage.requality(); setTimeout(render, 60); break;
    case 'toggle': p.settings[v] = !p.settings[v]; save(); applySettings(); render(); break;
    case 'fullscreen': try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) { } break;
    case 'profile': selectProfile(+v); afterProfile(); break;
    case 'delprofile': UI.confirm = () => { deleteProfile(+v); afterProfile(); }; modal('confirm', { t: 'Delete this profile?', m: 'Its skins and stats are removed from this browser.', yes: 'Delete' }); break;
    case 'newprofile': createProfile(); afterProfile(); toast('New profile created — rename it below.'); break;
    case 'rename': p.name = cleanName(($('pname') || {}).value); save(); Net.name = p.name; if (UI.stage) UI.stage.refresh(); refreshMe(); render(); toast('Saved.'); break;
    case 'export': modal('text', { t: 'Profile export code', m: exportProfile() }); break;
    case 'import': if (importProfile(($('pimp') || {}).value)) { afterProfile(); toast('Profile imported.'); } else toast('That code could not be read.'); break;
    case 'pause': UI.scr = 'main'; togglePause(true); break; case 'resume': togglePause(false); break;
  }
}
function afterProfile() { applySettings(); setQuality(P().settings.quality); Net.setProfile(P()); if (UI.stage) UI.stage.refresh(); render(); }
export function applySettings() { const s = P().settings; setVolumes(s.sfx, s.music); In.sens = s.sens; In.invertY = s.invertY; }
export function togglePause(on) { if (S.phase !== 'game' && S.phase !== 'intro') return; UI.paused = on; UI.overlay = on ? { k: 'pause' } : null; In.block = on; if (on && document.pointerLockElement) document.exitPointerLock(); if (!on && In.tryLock) In.tryLock(); render(); }
export function initUI(stage) {
  UI.stage = stage; applySettings(); In.onLockLost = () => { if (S.phase === 'game' && !UI.overlay && !UI.modal && S.G && S.G.started && !S.G.over) togglePause(true); };
  root().addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); act(b.dataset.a); } });
  root().addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.ch; if (k) { P().settings[k] = +e.target.value; save(); applySettings(); } });
  root().addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { const m = { jcode: 'joincode', fcode: 'addfriend', pname: 'rename' }[e.target.id]; if (m) act(m); } });
  S.hook.lobby = () => { UI.overlay = null; UI.paused = false; UI.pod = null; go('lobby'); };
  S.hook.menu = msg => { UI.overlay = null; UI.paused = false; UI.modal = null; UI.pod = null; go('main'); if (msg) toast('<span class="y">' + esc(msg) + '</span>', 5000); };
  S.hook.intro = m => { UI.paused = false; UI.modal = null; UI.overlay = { k: 'intro', a: m }; UI.scr = 'main'; if (UI.stage) UI.stage.mode('off'); render(); };
  S.hook.game = () => { UI.overlay = null; UI.paused = false; render(); };
  S.hook.results = (m, rw) => { UI.paused = false; UI.scr = 'main'; UI.overlay = { k: 'results', a: m, b: rw }; if (document.pointerLockElement) document.exitPointerLock(); render(); };
  S.hook.podium = (m, rw) => { UI.pod = m; UI.overlay = { k: 'podium', a: m, b: rw }; UI.scr = 'main'; if (UI.stage) { UI.stage.setPodium(m); UI.stage.mode('podium'); } sfx('win'); render(); };
  S.hook.toast = t => toast(esc(t));
  Net.on('online', () => { if (S.phase === 'menu' && !UI.modal) render(); if (UI.joinPending && Net.online) { const c = UI.joinPending; UI.joinPending = null; busy('Joining lobby…', () => joinCode(c)); } });
  Net.on('friend', e => { if (e && e.name) { const f = P().friends.find(x => x.code === e.code); if (f && f.name !== e.name) { f.name = e.name; save(); } } if ((UI.scr === 'friends' || UI.scr === 'lobby') && !UI.overlay && S.phase !== 'game') render(); });
  Net.on('freq', r => { UI.reqName = r.name; toast(`<b>${esc(r.name)}</b> wants to be friends`, 12000, `<button class="btn sm pri" data-a="accept:${r.code}">Accept</button>`); });
  Net.on('invite', v => { if (S.phase === 'game' || S.phase === 'intro') return; toast(`<b>${esc(v.from)}</b> invited you to a lobby`, 15000, `<button class="btn sm pri" data-a="joininv:${esc(v.code)}">Join</button>`); sfx('pick'); });
  Net.friendList = () => P().friends;
  go('main');
}
// controller / keyboard focus navigation for menus
export function navUI() {
  if (S.phase === 'game' && !UI.overlay && !UI.modal) { if (In.p('pause')) togglePause(true); return; }
  if (In.p('pause') && UI.paused) { togglePause(false); return; }
  const scope = root().querySelector('.modal') || root(), els = [...scope.querySelectorAll('.btn:not([disabled]),.it,.gcard:not(.dis)')].filter(e => e.offsetParent); let cur = scope.querySelector('.foc');
  if (In.p('back') && In.lastDevice === 'pad') { const b = scope.querySelector('[data-a="close"],[data-a="go:main"],[data-a="resume"]'); if (b) act(b.dataset.a); return; }
  if (In.nav && els.length) {
    if (!cur) cur = els[0]; else { const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[In.nav]; let best = null, bs = 1e9; for (const e of els) { if (e === cur) continue; const b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay, along = dx * d[0] + dy * d[1]; if (along < 6) continue; const sc = along + Math.abs(dx * d[1] + dy * d[0]) * 2.2; if (sc < bs) { bs = sc; best = e; } } if (best) { cur.classList.remove('foc'); cur = best; } }
    cur.classList.add('foc'); cur.scrollIntoView({ block: 'nearest' }); sfx('hover');
  }
  if (cur && In.p('ok') && In.lastDevice !== 'kbm') act(cur.dataset.a);
  else if (cur && In.hit.ok && In.lastDevice === 'kbm' && document.activeElement.tagName !== 'INPUT') act(cur.dataset.a);
}
