// Temel saldırı ve Süper yürütücüleri. registry'deki "kind" alanına göre dağıtılır.
import { clamp } from '../core/math.js';
import { findFree } from '../map/collision.js';
import { attackBonus } from './passives.js';
import { explode, spawnBullet, spawnLob } from './projectiles.js';
import { spawnArea } from './areas.js';
import { spawnMinion } from './minions.js';

const MUZZLE = 0.45;

function volley(world, f, aim, spec, extra) {
  const count = spec.count ?? 1, spread = spec.spread ?? 0;
  const shoot = (a) => {
    for (let i = 0; i < count; i++) {
      const off = count > 1 ? (i / (count - 1) - 0.5) * spread : 0;
      // Namlu ucu duvarın içindeyse mermi gövdeden çıkar; duvar arkasına ateş edilemez.
      let x = f.x + Math.cos(a) * MUZZLE, y = f.y + Math.sin(a) * MUZZLE;
      if (world.map.blocksShot(Math.floor(x), Math.floor(y))) { x = f.x; y = f.y; }
      spawnBullet(world, f, x, y, a + off, spec, extra);
    }
  };
  shoot(aim);
  for (let b = 1; b < (spec.burst ?? 1); b++) {
    world.after(b * spec.burstGap, () => {
      if (!f.alive) return;
      shoot(f.aim);
      world.emit({ e: 'shoot', id: f.id, x: f.x, y: f.y, l: spec.look });
    });
  }
}

const point = (f, aim, dist, range, min = 0) => {
  const d = clamp(dist, min, range);
  return { x: f.x + Math.cos(aim) * d, y: f.y + Math.sin(aim) * d };
};

const KINDS = {
  bullets: (w, f, aim, dist, s, ex) => volley(w, f, aim, s, ex),
  wave: (w, f, aim, dist, s, ex) => volley(w, f, aim, { ...s, look: 'wave' }, ex),
  lob(w, f, aim, dist, s, ex) {
    const p = point(f, aim, dist, s.range ?? f.def.range, 1);
    const k = Math.hypot(p.x - f.x, p.y - f.y) / f.def.range;
    spawnLob(w, f, p.x, p.y, s, { ...ex, time: s.time * (0.55 + 0.45 * k) });
  },
  leap(w, f, aim, dist, s) {
    const p = point(f, aim, dist, s.range);
    // İniş çevresindeki duvarlar yıkılacağı için yalnızca harita sınırı ve sağlam sütunlar önemlidir.
    const land = findFree(w.map, p.x, p.y);
    f.leap = { t: 0, dur: 0.62, fx: f.x, fy: f.y, tx: land.x, ty: land.y };
  },
  blink(w, f, aim, dist, s) {
    const p = point(f, aim, dist, s.range), land = findFree(w.map, p.x, p.y);
    w.emit({ e: 'blink', id: f.id, x: f.x, y: f.y, tx: land.x, ty: land.y });
    f.x = f.px = land.x; f.y = f.py = land.y;
    explode(w, f, f.x, f.y, s.r, s.dmg, { isSuper: true });
    f.invisT = s.invis;
    f.ammo = Math.max(f.ammo, 1);
  },
  area(w, f, aim, dist, s) {
    const p = s.follow ? f : point(f, aim, dist, s.range);
    spawnArea(w, f, p.x, p.y, s, true);
  },
  meteors(w, f, aim, dist, s) {
    const c = point(f, aim, dist, s.range);
    for (let i = 0; i < s.count; i++) {
      const a = i * 2.4 + w.rng(), d = i === 0 ? 0 : Math.sqrt(i / s.count) * s.spread;
      const x = clamp(c.x + Math.cos(a) * d, 0, w.map.size), y = clamp(c.y + Math.sin(a) * d, 0, w.map.size);
      w.after(i * 0.16, () => spawnLob(w, f, x, y, s, { sky: true, time: 0.85, isSuper: true }));
    }
  },
  nova(w, f, aim, dist, s) {
    w.emit({ e: 'nova', x: f.x, y: f.y, r: s.r });
    explode(w, f, f.x, f.y, s.r, s.dmg, { isSuper: true, stun: s.stun });
  },
  // Emir: önce sersemletir, sonra aynı yere göktaşı yağdırır.
  decree(w, f, aim, dist, s) {
    KINDS.nova(w, f, aim, dist, s);
    KINDS.meteors(w, f, aim, 0, { ...s.rain, range: 0 });
  },
  summon(w, f, aim, dist, s) {
    for (let i = 0; i < s.count; i++) {
      const p = point(f, aim + (i - (s.count - 1) / 2) * 0.7, dist, s.range, 1.2);
      spawnMinion(w, f, s.minion, p.x, p.y);
    }
  },
};

export function useAttack(world, f, aim, dist) {
  const mul = attackBonus(world, f);
  const s = f.def.attack;
  world.emit({ e: 'shoot', id: f.id, x: f.x, y: f.y, l: s.look ?? s.kind, c: mul > 1 ? 1 : 0 });
  f.invisT = 0;
  KINDS[s.kind](world, f, aim, dist, s, { mul });
}

export function useSuper(world, f, aim, dist) {
  const s = f.def.super;
  world.emit({ e: 'super', id: f.id, x: f.x, y: f.y, k: s.kind });
  KINDS[s.kind](world, f, aim, dist, s, { isSuper: true, range: s.range });
}

export function landLeap(world, f) {
  const s = f.def.super;
  f.leap = null;
  f.z = 0;
  world.emit({ e: 'slam', x: f.x, y: f.y, r: s.r });
  explode(world, f, f.x, f.y, s.r, s.dmg, { isSuper: true, breakWalls: true, knock: 8, stun: 0.35 });
}
