// Yerde kalan etki alanları: kor, bahçe, fırtına.
import { HIT_R } from '../core/constants.js';
import { dist2 } from '../core/math.js';
import { applySlow, dealDamage, heal } from './damage.js';

const TICK = 0.5;

export function spawnArea(world, owner, x, y, spec, isSuper = false) {
  world.areas.push({
    id: world.newId(), owner, x, y, px: x, py: y, kind: spec.area, r: spec.r,
    t: 0, dur: spec.time, next: spec.every ?? 0.25, spec, isSuper,
  });
}

export function stepAreas(world, dt) {
  world.areas = world.areas.filter((a) => {
    a.t += dt;
    a.px = a.x; a.py = a.y;
    if (a.spec.follow) {
      if (!a.owner.alive) return false;
      a.x = a.owner.x; a.y = a.owner.y;
    }
    if (a.t >= a.next) {
      a.next += a.spec.every ?? TICK;
      const inside = world.targets(a.owner).filter((t) => dist2(a.x, a.y, t.x, t.y) < (a.r + HIT_R * 0.5) ** 2);
      if (a.kind === 'storm') {
        const t = inside.length ? world.rng.pick(inside) : null;
        const ang = world.rng() * 6.283, d = Math.sqrt(world.rng()) * a.r;
        world.emit({ e: 'strike', x: t?.x ?? a.x + Math.cos(ang) * d, y: t?.y ?? a.y + Math.sin(ang) * d });
        if (t) dealDamage(world, t, a.spec.strike, a.owner, { isSuper: true });
      } else {
        for (const t of inside) {
          dealDamage(world, t, a.spec.dps * TICK, a.owner, { dot: true, isSuper: a.isSuper });
          if (a.spec.slow) applySlow(t, a.spec.slow, 0.7);
        }
        if (a.spec.heal && a.owner.alive && dist2(a.x, a.y, a.owner.x, a.owner.y) < a.r * a.r) heal(world, a.owner, a.spec.heal * TICK);
      }
    }
    return a.t < a.dur;
  });
}
