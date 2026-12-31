// Hasar, iyileşme, yavaşlatma, zehir ve eleme kuralları.
import { CUBE_DMG } from '../core/constants.js';
import { incomingMul, onHit, onKill, outgoingMul } from './passives.js';

/**
 * Bir dövüşçüye ya da yardımcıya hasar verir.
 * ctx: { travel, dot, isSuper, quiet } — dot: zehir/yanma (açığa çıkarmaz).
 */
export function dealDamage(world, target, base, src, ctx = {}) {
  if (!target.alive || world.state !== 'play') return 0;
  if (target.leap) return 0; // sıçrarken dokunulmaz
  let amt = base;
  if (src) amt *= (1 + CUBE_DMG * src.cubes) * outgoingMul(src, target, ctx);
  amt = Math.round(amt * incomingMul(target));

  if (target.isMinion) {
    target.hp -= amt;
    world.emit({ e: 'hit', id: target.id, x: target.x, y: target.y, a: amt, s: src?.id ?? -1 });
    if (target.hp <= 0) world.killMinion(target);
    return amt;
  }

  let shown = amt;
  if (target.shieldHp > 0 && src) {
    const absorbed = Math.min(target.shieldHp, amt);
    target.shieldHp -= absorbed;
    shown = amt - absorbed;
    if (target.shieldHp <= 0) { target.shieldT = 0; world.emit({ e: 'shieldbreak', id: target.id, x: target.x, y: target.y }); }
  }
  target.hp -= shown;
  target.lastCombat = world.t;
  if (!ctx.dot) target.revealT = Math.max(target.revealT, 0.7);
  world.emit({ e: 'hit', id: target.id, x: target.x, y: target.y, a: shown, s: src?.id ?? -1, b: shown < amt ? 1 : 0, d: ctx.dot ? 1 : 0 });

  if (src && src !== target) {
    src.damage += shown;
    src.lastCombat = Math.max(src.lastCombat, ctx.dot ? 0 : world.t);
    chargeSuper(world, src, amt * (ctx.isSuper ? 0.4 : 1));
    if (!ctx.dot) onHit(src);
    target.lastHitBy = src;
    target.lastHitT = world.t;
  }
  if (target.hp <= 0) killFighter(world, target, src);
  return shown;
}

export function chargeSuper(world, f, amount) {
  if (f.superCharge >= 1 || !f.alive) return;
  f.superCharge = Math.min(1, f.superCharge + amount / f.def.super.charge);
  if (f.superCharge >= 1) world.emit({ e: 'superready', id: f.id, x: f.x, y: f.y });
}

export function heal(world, f, amt) {
  if (!f.alive || f.hp >= f.maxHp) return;
  if (f.omened) amt *= 0.5;
  amt = Math.round(Math.min(amt, f.maxHp - f.hp));
  if (amt <= 0) return;
  f.hp += amt;
  world.emit({ e: 'heal', id: f.id, x: f.x, y: f.y, a: amt });
}

export function applySlow(f, amount, time) {
  if (f.isMinion) return;
  f.slow = f.slowT > 0 ? Math.max(f.slow, amount) : amount;
  f.slowT = Math.max(f.slowT, time);
}

export function applyPoison(world, f, dps, time, src) {
  if (f.isMinion || !f.alive) return;
  if (f.poisonT <= 0) f.poisonNext = world.t + 0.5;
  f.poisonT = time;
  f.poisonDps = dps;
  f.poisonSrc = src;
}

export function knockback(f, dx, dy, power) {
  if (f.isMinion || f.leap) return;
  const d = Math.hypot(dx, dy) || 1;
  f.kx = (dx / d) * power;
  f.ky = (dy / d) * power;
}

function killFighter(world, f, src) {
  // Sis öldürdüyse, son 5 saniyede vuran rakip elemeyi kazanır.
  if (!src && f.lastHitBy?.alive && world.t - f.lastHitT < 5) src = f.lastHitBy;
  if (src === f) src = null;
  f.hp = 0;
  f.alive = false;
  f.rank = world.aliveCount + 1; // f artık sayılmıyor
  f.diedAt = world.t;
  if (src) {
    src.kills++;
    if (src.alive) onKill(src);
  }
  world.dropCubes(f.x, f.y, 1 + Math.floor(f.cubes / 2));
  world.minions = world.minions.filter((m) => m.owner !== f);
  world.emit({ e: 'death', id: f.id, x: f.x, y: f.y, s: src?.id ?? -1, r: f.rank, g: 1 });
}
