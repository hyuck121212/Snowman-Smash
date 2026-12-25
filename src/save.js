const KEY = 'snowman-smash-v1';
export const freshSave = () => ({ v: 1, coins: 0, owned: { kick: true }, levels: {}, perks: {}, stars: {}, best: {}, hidden: {}, cleared: -1, rush: [], kills: {}, totalKills: 0, bestChain: 0, bestCombo: 0, plays: 0, tut: 0, story: 0, guardTut: 0, ballTut: 0, weapon: 'kick', set: { sfx: 0.9, music: 0.55, shake: 1, vibrate: true, quality: 'auto' } });
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export function loadSave(store = globalThis.localStorage) {
  const f = freshSave(); let d; try { d = JSON.parse(store.getItem(KEY)); } catch { return f; } if (!d || typeof d !== 'object') return f;
  for (const k in f) { const a = f[k], b = d[k]; if (Array.isArray(a)) { if (Array.isArray(b)) f[k] = b.slice(0, 20); } else if (a && typeof a === 'object') { if (b && typeof b === 'object') f[k] = { ...a, ...b }; } else if (typeof a === typeof b && (typeof a !== 'number' || isNum(b))) f[k] = b; }
  f.coins = Math.max(0, Math.floor(f.coins)); f.owned.kick = true; if (!f.owned[f.weapon]) f.weapon = 'kick'; return f;
}
export function writeSave(s, store = globalThis.localStorage) { try { store.setItem(KEY, JSON.stringify(s)); } catch { /* 사생활 보호 모드 등: 저장 없이 계속 */ } }
