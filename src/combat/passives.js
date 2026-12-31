// Karakter pasifleri. Savaş kodu bu kancaları çağırır, karakter adı bilmez.
import { dist } from '../core/math.js';

/** Saldırı ateşlenirken belirlenen hasar çarpanı. */
export function attackBonus(world, f) {
  if (f.def.passive.kind === 'ambush' && (f.invisT > 0 || f.inBush)) return 1.35;
  return 1;
}

/** İsabet anında saldırandan gelen çarpan. */
export function outgoingMul(src, target, ctx) {
  switch (src.def.passive.kind) {
    case 'farsight':
      return ctx.travel ? 1 + 0.45 * Math.min(1, ctx.travel / src.def.range) : 1;
    case 'chill':
      return target.slowT > 0 || target.stunT > 0 ? 1.15 : 1;
    case 'sovereign':
      return 1.1;
    case 'duelist':
      return dist(src.x, src.y, target.x, target.y) < 3.5 ? 1.18 : 1;
    case 'laststand':
      return src.hp < src.maxHp * 0.5 ? 1.25 : 1;
    case 'streak':
      return 1 + Math.min(0.3, src.kills * 0.06);
    default:
      return 1;
  }
}

export function incomingMul(target) {
  if (target.def?.passive.kind === 'sovereign') return 0.9;
  return target.def?.passive.kind === 'stoneskin' && target.hp < target.maxHp * 0.5 ? 0.75 : 1;
}

export function onHit(src) {
  if (src.def.passive.kind === 'static') src.hasteT = 1.5;
}

export function onKill(src) {
  if (src.def.passive.kind === 'plunder') {
    src.ammo = 3;
    src.shieldT = 4;
    src.shieldHp = Math.max(src.shieldHp, src.def.passive.shield);
  }
}

export const regenDelayMul = (f) => (f.def.passive.kind === 'rooted' ? 0.5 : 1);

export function reloadMul(world, f) {
  if (f.def.passive.kind !== 'workshop') return 1;
  return world.minions.some((m) => m.owner === f && dist(m.x, m.y, f.x, f.y) < 4.5) ? 1.4 : 1;
}
