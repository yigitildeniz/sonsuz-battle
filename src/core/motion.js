// Dövüşçü hareketi. Sunucu, yerel oyun ve istemci tahmini AYNI fonksiyonu kullanır.
import { DASH_SPEED, DASH_TIME } from './constants.js';
import { damp, lerp } from './math.js';
import { resolveCircle } from '../map/collision.js';

export function emptyInput() {
  return { mx: 0, my: 0, aim: 0, dist: 0, fire: false, super: false, util: false };
}

export function stepMotion(map, f, input, dt) {
  f.utilCd = Math.max(0, f.utilCd - dt);
  if (f.stunT > 0) f.stunT = Math.max(0, f.stunT - dt);

  if (f.leap) {
    const l = f.leap;
    l.t += dt;
    const k = Math.min(1, l.t / l.dur);
    f.x = lerp(l.fx, l.tx, k);
    f.y = lerp(l.fy, l.ty, k);
    f.z = Math.sin(k * Math.PI) * 3;
    f.vx = f.vy = 0;
    return;
  }
  f.z = 0;

  let len = Math.hypot(input.mx, input.my);
  const mx = len > 1 ? input.mx / len : input.mx;
  const my = len > 1 ? input.my / len : input.my;
  const free = f.stunT <= 0;

  if (free && input.util && f.utilCd <= 0 && f.def.utility.kind === 'dash') {
    len = Math.hypot(mx, my);
    f.dashX = len > 0.1 ? mx / len : Math.cos(input.aim);
    f.dashY = len > 0.1 ? my / len : Math.sin(input.aim);
    f.dashT = DASH_TIME;
    f.utilCd = f.def.utility.cooldown;
    f.dashed = true;
  }

  if (f.dashT > 0 && free) {
    f.dashT = Math.max(0, f.dashT - dt);
    f.vx = f.dashX * DASH_SPEED;
    f.vy = f.dashY * DASH_SPEED;
  } else {
    f.dashT = 0;
    const sp = free ? f.def.speed * f.speedMul : 0;
    const k = damp(20, dt);
    f.vx += (mx * sp - f.vx) * k;
    f.vy += (my * sp - f.vy) * k;
  }
  f.x += (f.vx + f.kx) * dt;
  f.y += (f.vy + f.ky) * dt;
  const decay = Math.exp(-7 * dt);
  f.kx *= decay;
  f.ky *= decay;
  resolveCircle(map, f);
}
