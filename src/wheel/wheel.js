// 48 saatlik karakter çarkı kuralları. Sunucu ve yerel mod aynı saf fonksiyonları kullanır.
import { CHARACTER_IDS, isCharacter } from '../characters/registry.js';

export const WHEEL_COOLDOWN = 48 * 60 * 60 * 1000;
export const emptyWheel = () => ({ charId: null, spunAt: 0 });

export function wheelStatus(state, now) {
  const left = state.charId ? Math.min(WHEEL_COOLDOWN, Math.max(0, state.spunAt + WHEEL_COOLDOWN - now)) : 0;
  return { charId: state.charId, spunAt: state.spunAt, ready: left <= 0, left, nextAt: now + left };
}

/** Yeni durum döndürür; hak dolmadıysa null. Aynı karakter üst üste çıkmaz. */
export function spin(state, now, rand = Math.random) {
  if (!wheelStatus(state, now).ready) return null;
  const pool = CHARACTER_IDS.filter((id) => id !== state.charId);
  return { charId: pool[Math.floor(rand() * pool.length)], spunAt: now };
}

/** Oyuncunun kendi seçtiği karakter; çark süresine dokunmaz. */
export const pick = (state, charId) => (isCharacter(charId) ? { charId, spunAt: state.spunAt } : null);

export function sanitizeWheel(raw) {
  return raw && isCharacter(raw.charId) && Number.isFinite(raw.spunAt) ? { charId: raw.charId, spunAt: raw.spunAt } : emptyWheel();
}

export function formatLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
