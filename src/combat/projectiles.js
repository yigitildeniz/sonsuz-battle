// Düz mermiler ve kavisli (lob) atışlar.
import { HIT_R } from '../core/constants.js';
import { dist2 } from '../core/math.js';
import { applyPoison, applySlow, dealDamage, heal, knockback } from './damage.js';
import { spawnArea } from './areas.js';

export function spawnBullet(world, owner, x, y, angle, spec, extra = {}) {
  const range = extra.range ?? spec.range ?? owner.def.range;
  world.projectiles.push({
    id: world.newId(), owner, x, y, px: x, py: y,
    vx: Math.cos(angle) * spec.speed, vy: Math.sin(angle) * spec.speed,
    r: spec.r, dmg: spec.dmg * (extra.mul ?? 1), left: range, travel: 0,
    look: spec.look, spec, isSuper: !!extra.isSuper, bounce: spec.bounce ?? 0, hits: null,
  });
}

export function spawnLob(world, owner, tx, ty, spec, extra = {}) {
  world.lobs.push({
    id: world.newId(), owner, fx: extra.sky ? tx : owner.x, fy: extra.sky ? ty : owner.y, tx, ty,
    t: 0, dur: extra.time ?? spec.time, r: spec.r, dmg: spec.dmg * (extra.mul ?? 1),
    look: spec.look ?? 'meteor', sky: !!extra.sky, isSuper: !!extra.isSuper,
  });
}

/** Daire içindeki tüm düşmanlara hasar; kalın duvar arkası korunmaz (patlama). */
export function explode(world, owner, x, y, r, dmg, o = {}) {
  for (const t of world.targets(owner)) {
    if (dist2(x, y, t.x, t.y) > (r + HIT_R * 0.7) ** 2) continue;
    dealDamage(world, t, dmg, owner, { isSuper: o.isSuper });
    if (!t.alive) continue;
    if (o.knock) knockback(t, t.x - x, t.y - y, o.knock);
    if (o.stun && !t.isMinion) t.stunT = Math.max(t.stunT, o.stun);
  }
  world.damageTiles(x, y, r, dmg, owner, !!o.breakWalls);
}

export function stepProjectiles(world, dt) {
  const { map } = world;
  const keep = [];
  outer: for (const p of world.projectiles) {
    p.px = p.x; p.py = p.y;
    const sp = Math.hypot(p.vx, p.vy);
    const n = Math.ceil((sp * dt) / 0.25);
    for (let i = 0; i < n; i++) {
      const s = dt / n, ox = p.x, oy = p.y;
      p.x += p.vx * s; p.y += p.vy * s;
      p.travel += sp * s; p.left -= sp * s;

      const tx = Math.floor(p.x), ty = Math.floor(p.y);
      if (map.blocksShot(tx, ty)) {
        const passes = p.spec.breakWalls && world.hitTile(tx, ty, p.dmg, p.owner, true);
        if (!passes) {
          if (p.bounce > 0 && !map.breakable(tx, ty)) {
            p.bounce--;
            const hx = map.blocksShot(tx, Math.floor(oy)), hy = map.blocksShot(Math.floor(ox), ty);
            if (hx || !hy) p.vx = -p.vx;
            if (hy || !hx) p.vy = -p.vy;
            p.x = ox; p.y = oy;
            p.left += 1.2; // sekme küçük bir menzil ödülü verir
            world.emit({ e: 'bounce', x: ox, y: oy });
            continue;
          }
          world.hitTile(tx, ty, p.dmg, p.owner, false);
          world.emit({ e: 'fizz', x: ox, y: oy, l: p.look });
          continue outer;
        }
      }

      for (const t of world.targets(p.owner)) {
        const rr = p.r + HIT_R;
        if (dist2(p.x, p.y, t.x, t.y) > rr * rr || p.hits?.has(t.id) || t.leap) continue;
        hitTarget(world, p, t);
        if (!p.spec.pierce && p.spec.kind !== 'wave') continue outer;
        (p.hits ??= new Set()).add(t.id);
      }
      if (p.left <= 0) { world.emit({ e: 'fizz', x: p.x, y: p.y, l: p.look }); continue outer; }
    }
    keep.push(p);
  }
  world.projectiles = keep;
}

function hitTarget(world, p, t) {
  const { owner, spec } = p;
  const done = dealDamage(world, t, p.dmg, owner, { travel: p.travel, isSuper: p.isSuper });
  if (spec.lifesteal) heal(world, owner, done * spec.lifesteal);
  if (spec.chain) chain(world, p, t);
  if (!t.alive) return;
  if (spec.slow) applySlow(t, spec.slow, spec.slowTime);
  if (spec.poison) applyPoison(world, t, spec.poison, spec.poisonTime, owner);
  if (spec.knock) knockback(t, p.vx, p.vy, spec.knock);
}

function chain(world, p, first) {
  const hit = new Set([first.id]);
  let from = first;
  for (let i = 0; i < p.spec.chain; i++) {
    let best = null, bd = 4.2 ** 2;
    for (const t of world.targets(p.owner)) {
      const d = dist2(from.x, from.y, t.x, t.y);
      if (!hit.has(t.id) && !t.leap && d < bd) { bd = d; best = t; }
    }
    if (!best) return;
    hit.add(best.id);
    world.emit({ e: 'arc', x: from.x, y: from.y, tx: best.x, ty: best.y });
    dealDamage(world, best, p.dmg * 0.5, p.owner, { isSuper: p.isSuper });
    from = best;
  }
}

export function stepLobs(world, dt) {
  const landed = [];
  world.lobs = world.lobs.filter((l) => {
    l.t += dt;
    if (l.t < l.dur) return true;
    landed.push(l);
    return false;
  });
  for (const l of landed) {
    world.emit({ e: 'boom', x: l.tx, y: l.ty, r: l.r, l: l.look });
    explode(world, l.owner, l.tx, l.ty, l.r, l.dmg, { isSuper: l.isSuper, breakWalls: l.isSuper });
    const pas = l.owner.def.passive;
    if (pas.kind === 'scorch' && !l.isSuper) spawnArea(world, l.owner, l.tx, l.ty, { area: 'burn', r: pas.r, time: pas.time, dps: pas.dps });
  }
}
