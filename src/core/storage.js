// localStorage sarmalayıcısı: gizli modda ya da bozuk veride oyunu düşürmez.
const PREFIX = 'sonsuz-battle:';
export function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(PREFIX + key)); return v ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* depolama kapalı */ }
}
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function randomCode(n) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABC[b % ABC.length]).join('');
}
export const cleanName = (s) => String(s ?? '').replace(/[^\p{L}\p{N}_ .-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
