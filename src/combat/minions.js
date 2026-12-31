// Çağrılan yardımcılar: Dişli'nin kulesi ve Kuzgun'un sürüsü.
import { dist } from '../core/math.js';
import { lineClear, findFree } from '../map/collision.js';
import { dealDamage } from './damage.js';
import { spawnBullet } from './projectiles.js';

export const MINIONS = {
  turret: { hp: 2600, life: 18, range: 7.5, every: 0.6, shot: { kind: 'bullets', dmg: 330, speed: 17, r: 0.18, look: 'spark' } },
  raven: { hp: 900, life: 8, range: 11, every: 0.65, dmg: 270, speed: 6.2 },
};

export function spawnMinion(world, owner, kind, x, y) {
  const d = MINIONS[kind];
  const pos = kind === 'turret' ? findFree(world.map, x, y) : { x, y };
  // Aynı anda tek kule: yenisi eskisinin yerini alır.
  if (kind === 'turret') for (const m of world.minions.filter((m) => m.owner === owner)) world.killMinion(m);
  world.minions.push({
    id: world.newId(), isMinion: true, alive: true, owner, kind, x: pos.x, y: pos.y, px: pos.x, py: pos.y,
    hp: d.hp, maxHp: d.hp, life: d.life, cd: 0.5, aim: 0, phase: world.rng() * 6.28, slowT: 0, stunT: 0,
  });
}

export function stepMinions(world, dt) {
  for (const m of [...world.minions]) {
    if (!m.alive) continue;
    const d = MINIONS[m.kind];
    m.px = m.x; m.py = m.y;
    m.life -= dt;
    m.cd -= dt;
    if (m.life <= 0) { world.killMinion(m); continue; }

    let target = null, bd = d.range;
    for (const f of world.fighters) {
      if (f === m.owner || !f.alive || !world.canSee(m, f)) continue;
      const q = dist(m.x, m.y, f.x, f.y);
      if (q < bd && (m.kind === 'raven' || lineClear(world.map, m.x, m.y, f.x, f.y))) { bd = q; target = f; }
    }
    if (m.kind === 'turret') {
      if (!target) continue;
      m.aim = Math.atan2(target.y - m.y, target.x - m.x);
      if (m.cd <= 0) {
        m.cd = d.every;
        spawnBullet(world, m.owner, m.x + Math.cos(m.aim) * 0.6, m.y + Math.sin(m.aim) * 0.6, m.aim, d.shot, { range: d.range, isSuper: true });
        world.emit({ e: 'shoot', x: m.x, y: m.y, l: 'spark', id: m.id });
      }
    } else {
      // Kuzgun uçar: duvarları umursamaz, hedefi yoksa sahibinin çevresinde döner.
      const a = world.t * 2.4 + m.phase;
      const gx = target ? target.x + Math.cos(a) * 0.4 : m.owner.x + Math.cos(a) * 1.7;
      const gy = target ? target.y + Math.sin(a) * 0.4 : m.owner.y + Math.sin(a) * 1.7;
      const q = Math.hypot(gx - m.x, gy - m.y) || 1, s = Math.min(q, d.speed * dt);
      m.x += ((gx - m.x) / q) * s; m.y += ((gy - m.y) / q) * s;
      m.aim = Math.atan2(gy - m.y, gx - m.x);
      if (target && bd < 1 && m.cd <= 0) {
        m.cd = d.every;
        dealDamage(world, target, d.dmg, m.owner, { isSuper: true });
      }
    }
  }
}
