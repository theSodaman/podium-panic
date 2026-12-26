// Cosmetics catalog, rarities and loot boxes.
export const RARITY = ['common', 'rare', 'epic', 'legendary'];
export const RARITY_W = { common: 52, rare: 30, epic: 14, legendary: 4 };
export const DUP_COINS = { common: 30, rare: 70, epic: 160, legendary: 400 };
export const SLOTS = [['skin', 'Skin'], ['outfit', 'Outfit'], ['hat', 'Headgear'], ['face', 'Face'], ['back', 'Back'], ['trail', 'Trail'], ['kart', 'Kart'], ['ball', 'Ball'], ['emote', 'Victory']];
const C = 'common', R = 'rare', X = 'epic', L = 'legendary';
const I = (slot, id, name, rarity, d = {}) => ({ slot, id: slot + '.' + id, name, rarity, ...d });
export const ITEMS = [
  // skins: body colour (+ optional material flags)
  I('skin', 'peach', 'Peach', C, { c: 0xffc9a0 }), I('skin', 'tan', 'Tan', C, { c: 0xd9a066 }), I('skin', 'cocoa', 'Cocoa', C, { c: 0x8a5a3a }), I('skin', 'umber', 'Umber', C, { c: 0x5a3a26 }),
  I('skin', 'sky', 'Sky', C, { c: 0x5ab8ff }), I('skin', 'lime', 'Lime', C, { c: 0x8ee04a }), I('skin', 'bubble', 'Bubblegum', R, { c: 0xff7ac0 }), I('skin', 'grape', 'Grape', R, { c: 0x9a6cff }),
  I('skin', 'sun', 'Sunshine', R, { c: 0xffd84a }), I('skin', 'cherry', 'Cherry', R, { c: 0xff4a4a }), I('skin', 'mint', 'Mint', R, { c: 0x7af0c8 }), I('skin', 'chrome', 'Chrome', X, { c: 0xd8e0ea, metal: 1, rough: 0.18 }),
  I('skin', 'ghost', 'Ghost', X, { c: 0xf4f8ff, e: 0x6688ff, ei: 0.35 }), I('skin', 'magma', 'Magma', X, { c: 0x2a1410, e: 0xff4a10, ei: 1.3 }), I('skin', 'gold', 'Solid Gold', L, { c: 0xffc93a, metal: 1, rough: 0.22 }), I('skin', 'nebula', 'Nebula', L, { c: 0x241a5a, e: 0x8a4cff, ei: 1.1 }),
  // outfits: colours + pattern
  I('outfit', 'red', 'Rookie Red', C, { a: 0xe8413c, b: 0xffffff, p: 'solid' }), I('outfit', 'blue', 'Rookie Blue', C, { a: 0x2f7bf0, b: 0xffffff, p: 'solid' }), I('outfit', 'green', 'Rookie Green', C, { a: 0x2fbf62, b: 0xffffff, p: 'solid' }), I('outfit', 'yellow', 'Rookie Yellow', C, { a: 0xf5c21b, b: 0x222222, p: 'solid' }),
  I('outfit', 'hoops', 'Hoops', C, { a: 0x7c5cff, b: 0xffffff, p: 'hoops' }), I('outfit', 'stripes', 'Pinstripe', C, { a: 0x1c2540, b: 0xe6ecff, p: 'stripes' }), I('outfit', 'check', 'Chequered', R, { a: 0x111111, b: 0xffffff, p: 'check' }), I('outfit', 'stars', 'All-Star', R, { a: 0x1b2a8a, b: 0xffd23f, p: 'stars' }),
  I('outfit', 'camo', 'Jungle Camo', R, { a: 0x4a6b35, b: 0x2c3d22, p: 'camo' }), I('outfit', 'hazard', 'Hazard', R, { a: 0xffcf1f, b: 0x151515, p: 'hazard' }), I('outfit', 'hearts', 'Heartbreaker', R, { a: 0xff5c9a, b: 0xffffff, p: 'hearts' }), I('outfit', 'bolt', 'Thunderbolt', X, { a: 0x101425, b: 0x35e0ff, p: 'bolt', glow: 1 }),
  I('outfit', 'flames', 'Hot Rod', X, { a: 0x1a1a1a, b: 0xff6a1a, p: 'flames', glow: 1 }), I('outfit', 'sunset', 'Sunset Fade', X, { a: 0xff4d8d, b: 0xffb52e, p: 'fade' }), I('outfit', 'tux', 'Black Tie', X, { a: 0x14141c, b: 0xffffff, p: 'tux' }), I('outfit', 'champ', 'Champion', L, { a: 0xffc93a, b: 0x7a1cff, p: 'stars', metal: 1 }),
  I('outfit', 'neon', 'Neon Grid', L, { a: 0x0a0a1f, b: 0xff3df0, p: 'grid', glow: 1 }),
  // headgear
  I('hat', 'none', 'None', C), I('hat', 'cap', 'Ball Cap', C), I('hat', 'beanie', 'Beanie', C), I('hat', 'cone', 'Party Hat', C), I('hat', 'headphones', 'Headphones', R), I('hat', 'tophat', 'Top Hat', R), I('hat', 'chef', 'Chef Hat', R), I('hat', 'mohawk', 'Mohawk', R),
  I('hat', 'antenna', 'Antenna', R), I('hat', 'horns', 'Horns', X), I('hat', 'viking', 'Viking Helm', X), I('hat', 'wizard', 'Wizard Hat', X), I('hat', 'pirate', 'Tricorne', X), I('hat', 'astro', 'Astro Bowl', X), I('hat', 'halo', 'Halo', L), I('hat', 'crown', 'Royal Crown', L),
  // faces
  I('face', 'happy', 'Happy', C), I('face', 'wink', 'Cheeky', C), I('face', 'angry', 'Game Face', C), I('face', 'sleepy', 'Sleepy', R), I('face', 'shades', 'Shades', R), I('face', 'cyclops', 'Cyclops', X), I('face', 'robot', 'Robo-Eyes', X), I('face', 'visor', 'Laser Visor', L),
  // back
  I('back', 'none', 'None', C), I('back', 'pack', 'Backpack', C), I('back', 'cape', 'Hero Cape', R), I('back', 'shield', 'Round Shield', R), I('back', 'balloon', 'Balloon', R), I('back', 'katana', 'Katana', X), I('back', 'jet', 'Jetpack', X), I('back', 'wings', 'Angel Wings', L), I('back', 'dragon', 'Dragon Wings', L),
  // trails (particle colour sets)
  I('trail', 'none', 'None', C), I('trail', 'dust', 'Dust', C, { cs: [0xdddddd, 0xbbbbbb] }), I('trail', 'spark', 'Sparks', R, { cs: [0xffd23f, 0xff8a1f] }), I('trail', 'bubbles', 'Bubbles', R, { cs: [0x7fe0ff, 0xffffff] }), I('trail', 'hearts', 'Lovestruck', R, { cs: [0xff5c9a, 0xffa0c8] }),
  I('trail', 'fire', 'Inferno', X, { cs: [0xff5a10, 0xffd23f, 0xff2a00] }), I('trail', 'ice', 'Frostbite', X, { cs: [0x9ae8ff, 0xffffff, 0x4aa8ff] }), I('trail', 'toxic', 'Toxic', X, { cs: [0x8cff3a, 0x2fbf62] }), I('trail', 'rainbow', 'Rainbow', L, { cs: [0xff4a4a, 0xffd23f, 0x4ade80, 0x35e0ff, 0x9a6cff] }), I('trail', 'void', 'Void', L, { cs: [0x9a4cff, 0x1a0a3a, 0xff3df0] }),
  // karts
  I('kart', 'classic', 'Classic', C, { a: 0xe8413c, b: 0xffffff }), I('kart', 'ocean', 'Ocean', C, { a: 0x2f7bf0, b: 0xffd23f }), I('kart', 'forest', 'Forest', C, { a: 0x2fbf62, b: 0x151515 }), I('kart', 'bumble', 'Bumble', R, { a: 0xffcf1f, b: 0x151515 }),
  I('kart', 'candy', 'Candy', R, { a: 0xff7ac0, b: 0x7af0c8 }), I('kart', 'stealth', 'Stealth', X, { a: 0x15151c, b: 0xff3d3d, glow: 0xff2020 }), I('kart', 'tron', 'Lightcycle', X, { a: 0x0a0f24, b: 0x35e0ff, glow: 0x35e0ff }), I('kart', 'royal', 'Royal Chariot', L, { a: 0xffc93a, b: 0x7a1cff, metal: 1, glow: 0xffb52e }),
  // balls
  I('ball', 'classic', 'Classic', C, { a: 0xe8413c, b: 0xffffff, p: 'half' }), I('ball', 'beach', 'Beach Ball', C, { a: 0x35e0ff, b: 0xffd23f, p: 'wedge' }), I('ball', 'eight', 'Eight Ball', C, { a: 0x101010, b: 0xffffff, p: 'dot' }), I('ball', 'melon', 'Melon', R, { a: 0x2fbf62, b: 0x14602f, p: 'wedge' }),
  I('ball', 'soccer', 'Kickabout', R, { a: 0xffffff, b: 0x151515, p: 'dots' }), I('ball', 'planet', 'Planet', X, { a: 0x2f7bf0, b: 0x4ade80, p: 'blobs' }), I('ball', 'disco', 'Disco', X, { a: 0xd8e0ea, b: 0x9aa4b8, p: 'check', metal: 1 }), I('ball', 'plasma', 'Plasma', L, { a: 0x1a0a3a, b: 0xff3df0, p: 'blobs', glow: 1 }),
  // victory emotes
  I('emote', 'cheer', 'Cheer', C), I('emote', 'wave', 'Wave', C), I('emote', 'spin', 'Spin', R), I('emote', 'flex', 'Flex', X), I('emote', 'floss', 'Wiggle', L),
];
export const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const bySlot = slot => ITEMS.filter(i => i.slot === slot);
export const DEFAULT_OWNED = ITEMS.filter(i => i.rarity === C).map(i => i.id);
export const DEFAULT_LOOK = { skin: 'skin.peach', outfit: 'outfit.blue', hat: 'hat.none', face: 'face.happy', back: 'back.none', trail: 'trail.dust', kart: 'kart.classic', ball: 'ball.classic', emote: 'emote.cheer' };
export function randomLook(R, pool = ITEMS) { const l = {}; for (const [s] of SLOTS) { const a = pool.filter(i => i.slot === s); l[s] = a[Math.floor(R() * a.length)].id; } return l; }
export function cleanLook(look) { const l = { ...DEFAULT_LOOK }; if (look && typeof look === 'object') for (const [s] of SLOTS) if (typeof look[s] === 'string' && ITEM[look[s]] && ITEM[look[s]].slot === s) l[s] = look[s]; return l; }
// Roll one loot box against an owned set. Prefers items not yet owned inside the rolled rarity.
export function rollBox(owned, R = Math.random) {
  const tot = RARITY.reduce((s, r) => s + RARITY_W[r], 0); let x = R() * tot, rar = 'common';
  for (const r of RARITY) { x -= RARITY_W[r]; if (x < 0) { rar = r; break; } }
  let pool = ITEMS.filter(i => i.rarity === rar && !i.id.endsWith('.none'));
  const fresh = pool.filter(i => !owned.includes(i.id)); if (fresh.length && R() < 0.8) pool = fresh;
  const it = pool[Math.floor(R() * pool.length)]; const dup = owned.includes(it.id);
  return { item: it, dup, coins: dup ? DUP_COINS[it.rarity] : 0 };
}
export const BOX_PRICE = 300;
export const hex = c => '#' + c.toString(16).padStart(6, '0');
export function swatch(it) {
  const E = { hat: '🎩', face: '😀', back: '🎒', trail: '✨', emote: '🕺' };
  if (it.c != null) return `<div class="sw" style="background:${hex(it.c)}"></div>`;
  if (it.a != null) return `<div class="sw" style="background:linear-gradient(135deg,${hex(it.a)} 50%,${hex(it.b)} 50%)"></div>`;
  if (it.cs) return `<div class="sw" style="background:conic-gradient(${it.cs.map(hex).join(',')},${hex(it.cs[0])})"></div>`;
  return `<div class="sw" style="background:rgba(255,255,255,.1)">${it.id.endsWith('.none') ? '🚫' : E[it.slot] || '⭐'}</div>`;
}
