// Daralan güvenli alan ("Kara Sis"). Her evre: bekle, sonra bir sonraki daireye küçül.
import { MAP_SIZE as N } from '../core/constants.js';
import { lerp, TAU } from '../core/math.js';

const STAGES = [
  { wait: 26, shrink: 14, r: 30, dps: 0.06 },
  { wait: 14, shrink: 13, r: 21, dps: 0.08 },
  { wait: 13, shrink: 12, r: 13.5, dps: 0.11 },
  { wait: 11, shrink: 11, r: 8, dps: 0.15 },
  { wait: 9, shrink: 9, r: 4, dps: 0.2 },
  { wait: 6, shrink: 9, r: 0, dps: 0.3 },
];

export class SafeZone {
  constructor(rng) {
    this.x = this.y = this.fx = this.fy = N / 2;
    this.r = this.fr = 43;
    this.stage = 0;
    this.t = 0;
    this.shrinking = false;
    this.dps = STAGES[0].dps;
    this.rng = rng;
    this.#pickNext();
  }
  #pickNext() {
    const s = STAGES[this.stage];
    // Yeni daire mevcut dairenin içinde kalır; ilk evreler merkeze yakın tutulur.
    const maxOff = Math.min(this.r - s.r, 6);
    const a = this.rng() * TAU, d = this.rng() * maxOff * 0.8;
    this.nx = this.x + Math.cos(a) * d;
    this.ny = this.y + Math.sin(a) * d;
    this.nr = s.r;
    this.dps = s.dps;
  }
  /** Bir olay döndürebilir: 'warn' (küçülme başladı) ya da null. */
  step(dt) {
    const s = STAGES[this.stage];
    if (!s) return null;
    this.t += dt;
    if (!this.shrinking) {
      if (this.t < s.wait) return null;
      this.shrinking = true;
      this.t = 0;
      [this.fx, this.fy, this.fr] = [this.x, this.y, this.r];
      return 'warn';
    }
    const k = Math.min(1, this.t / s.shrink);
    this.x = lerp(this.fx, this.nx, k);
    this.y = lerp(this.fy, this.ny, k);
    this.r = lerp(this.fr, this.nr, k);
    if (k >= 1) {
      this.shrinking = false;
      this.t = 0;
      this.stage++;
      if (STAGES[this.stage]) this.#pickNext();
    }
    return null;
  }
  /** Sıradaki değişime kalan saniye (HUD). */
  get timeLeft() {
    const s = STAGES[this.stage];
    return s ? (this.shrinking ? s.shrink : s.wait) - this.t : 0;
  }
  contains(x, y, pad = 0) {
    return Math.hypot(x - this.x, y - this.y) <= this.r - pad;
  }
}
