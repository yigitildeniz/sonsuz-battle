// Oyun simülasyonu. DOM/Three.js bilmez; tarayıcıda, sunucuda ve testlerde aynen çalışır.
import {
  BUSH_REVEAL_DIST, COUNTDOWN, CUBE_HP, DT, FIGHTER_R, MAX_AMMO, REGEN_DELAY, REGEN_FRACTION, REGEN_TICK, SHIELD_TIME,
} from './constants.js';
import { clamp, dist2, makeRng } from './math.js';
import { emptyInput, stepMotion } from './motion.js';
import { getCharacter } from '../characters/registry.js';
import { generateMap } from '../map/generator.js';
import { resolveCircle } from '../map/collision.js';
import { SafeZone } from '../map/safeZone.js';
import { idx, inside, T } from '../map/tiles.js';
import { landLeap, useAttack, useSuper } from '../combat/abilities.js';
import { stepAreas } from '../combat/areas.js';
import { dealDamage, heal } from '../combat/damage.js';
import { stepMinions } from '../combat/minions.js';
import { regenDelayMul, reloadMul } from '../combat/passives.js';
import { stepLobs, stepProjectiles } from '../combat/projectiles.js';
import { BotBrain } from '../ai/bot.js';

export function createFighter(id, info, x, y) {
  const def = getCharacter(info.charId);
  return {
    id, pid: info.pid ?? null, name: info.name, charId: def.id, def, isBot: !!info.isBot,
    x, y, px: x, py: y, z: 0, vx: 0, vy: 0, kx: 0, ky: 0, aim: 0,
    hp: def.hp, maxHp: def.hp, cubes: 0, ammo: MAX_AMMO, atkCd: 0, superCharge: 0, utilCd: 0,
    dashT: 0, dashX: 0, dashY: 0, dashed: false, leap: null, speedMul: 1,
    shieldT: 0, shieldHp: 0, slow: 0, slowT: 0, stunT: 0, invisT: 0, hasteT: 0, revealT: 0,
    poisonT: 0, poisonDps: 0, poisonNext: 0, poisonSrc: null, omened: false,
    lastCombat: -99, regenNext: 0, lastHitBy: null, lastHitT: -99, inBush: false, inSmog: false,
    alive: true, rank: 0, diedAt: 0, kills: 0, damage: 0, input: emptyInput(), brain: null,
  };
}

export class World {
  /** players: [{ pid, name, charId, isBot, difficulty }] */
  constructor({ seed, players }) {
    this.seed = seed;
    this.rng = makeRng(seed ^ 0x5bd1e995);
    this.map = generateMap(seed);
    this.zone = new SafeZone(this.rng);
    this.t = -COUNTDOWN;
    this.tick = 0;
    this.state = 'countdown';
    this.nextId = 100; // 0-99 dövüşçülere ayrılmış
    this.projectiles = [];
    this.lobs = [];
    this.areas = [];
    this.minions = [];
    this.cubes = [];
    this.events = [];
    this.timers = [];
    this.brokenTiles = [];
    const order = this.rng.shuffle(this.map.spawns.map((_, i) => i));
    this.fighters = players.map((p, i) => {
      const s = this.map.spawns[order[i]];
      const f = createFighter(i, p, s.x, s.y);
      f.aim = Math.atan2(this.map.size / 2 - s.y, this.map.size / 2 - s.x);
      if (p.isBot) f.brain = new BotBrain(this, f, p.difficulty);
      return f;
    });
  }

  newId() { return this.nextId++; }
  emit(ev) { this.events.push(ev); }
  after(delay, fn) { this.timers.push({ t: this.t + delay, fn }); }
  get aliveCount() { return this.fighters.reduce((n, f) => n + (f.alive ? 1 : 0), 0); }
  get winner() { return this.state === 'over' ? this.fighters.find((f) => f.rank === 1) ?? null : null; }

  /** Bağlantısı kopan oyuncuyu bota devreder / geri verir. */
  setBot(f, on, difficulty = 'normal') {
    f.isBot = on;
    f.brain = on ? new BotBrain(this, f, difficulty) : null;
    f.input = emptyInput();
  }

  /** owner'ın vurabileceği her şey. */
  targets(owner) {
    const out = [];
    for (const f of this.fighters) if (f.alive && f !== owner) out.push(f);
    for (const m of this.minions) if (m.alive && m.owner !== owner) out.push(m);
    return out;
  }

  canSee(viewer, target) {
    if (viewer === target) return true;
    const near = dist2(viewer.x, viewer.y, target.x, target.y);
    if (target.invisT > 0) return near < 1.4 ** 2;
    return !target.inBush || target.revealT > 0 || target.omened || near < BUSH_REVEAL_DIST ** 2;
  }

  step(dt = DT) {
    this.tick++;
    this.t += dt;
    for (const f of this.fighters) { f.px = f.x; f.py = f.y; }
    if (this.state === 'countdown') {
      if (this.t < 0) return;
      this.state = 'play';
      this.emit({ e: 'go', g: 1 });
    }
    if (this.timers.length) {
      const due = this.timers.filter((x) => x.t <= this.t);
      if (due.length) {
        this.timers = this.timers.filter((x) => x.t > this.t);
        for (const d of due) d.fn();
      }
    }
    for (const f of this.fighters) if (f.alive) this.#stepFighter(f, dt);
    this.#separate();
    stepMinions(this, dt);
    stepProjectiles(this, dt);
    stepLobs(this, dt);
    stepAreas(this, dt);
    this.#stepCubes(dt);
    this.#stepZone(dt);
    if (this.state === 'play' && this.aliveCount <= 1) this.#finish();
  }

  #finish() {
    this.state = 'over';
    const w = this.fighters.find((f) => f.alive);
    if (w) w.rank = 1;
    this.emit({ e: 'over', id: w?.id ?? this.winner?.id ?? -1, g: 1 });
  }

  #stepFighter(f, dt) {
    if (f.brain && this.state === 'play') f.brain.update(dt);
    const inp = f.input;
    const was = { revealed: f.revealT };
    f.inBush = this.map.isBush(f.x, f.y);
    for (const k of ['invisT', 'hasteT', 'slowT', 'shieldT', 'atkCd']) f[k] = Math.max(0, f[k] - dt);
    f.revealT = Math.max(0, was.revealed - dt);
    if (f.shieldT <= 0) f.shieldHp = 0;
    f.omened = f.poisonT > 0 && f.poisonSrc?.def.passive.kind === 'omen';
    f.speedMul = (f.slowT > 0 ? 1 - f.slow : 1) * (f.hasteT > 0 ? 1.18 : 1) * (f.invisT > 0 ? 1.1 : 1);

    stepMotion(this.map, f, inp, dt);
    if (f.dashed) { f.dashed = false; this.emit({ e: 'dash', id: f.id, x: f.x, y: f.y }); }
    if (f.leap && f.leap.t >= f.leap.dur) {
      landLeap(this, f);
      resolveCircle(this.map, f);
    }

    f.ammo = Math.min(MAX_AMMO, f.ammo + (dt / f.def.reload) * reloadMul(this, f));
    const free = f.stunT <= 0 && !f.leap;
    if (free) f.aim = inp.aim;
    if (free && this.state === 'play') {
      if (inp.util && f.utilCd <= 0 && f.def.utility.kind === 'shield') {
        f.utilCd = f.def.utility.cooldown;
        f.shieldT = SHIELD_TIME;
        f.shieldHp = Math.max(f.shieldHp, f.def.utility.amount);
        this.emit({ e: 'shield', id: f.id, x: f.x, y: f.y });
      }
      if (inp.super && f.superCharge >= 1) {
        f.superCharge = 0;
        f.lastCombat = this.t;
        f.revealT = 0.8;
        f.atkCd = 0.25;
        useSuper(this, f, inp.aim, inp.dist);
      } else if (inp.fire && f.atkCd <= 0 && f.ammo >= 1) {
        f.ammo -= 1;
        f.atkCd = 0.3;
        f.lastCombat = this.t;
        useAttack(this, f, inp.aim, inp.dist);
        f.revealT = 0.8;
      }
    }

    if (f.poisonT > 0) {
      f.poisonT -= dt;
      if (this.t >= f.poisonNext) {
        f.poisonNext += 0.5;
        dealDamage(this, f, f.poisonDps * 0.5, f.poisonSrc, { dot: true });
      }
    }
    if (f.alive && this.t - f.lastCombat > REGEN_DELAY * regenDelayMul(f) && !f.inSmog && this.t >= f.regenNext) {
      f.regenNext = this.t + REGEN_TICK;
      heal(this, f, f.maxHp * REGEN_FRACTION);
    }
  }

  #separate() {
    const fs = this.fighters;
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
      const a = fs[i], b = fs[j];
      if (!a.alive || !b.alive || a.leap || b.leap) continue;
      const d2 = dist2(a.x, a.y, b.x, b.y), min = FIGHTER_R * 1.8;
      if (d2 >= min * min || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), push = (min - d) * 0.25;
      const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      resolveCircle(this.map, a);
      resolveCircle(this.map, b);
    }
  }

  // ---- karolar, sandıklar, küpler ----

  /** Karoya hasar verir. force: sağlam taşı da yıkar. Karo artık engel değilse true. */
  hitTile(ix, iy, dmg, owner, force = false) {
    if (!inside(ix, iy)) return false;
    const i = idx(ix, iy), t = this.map.tiles[i];
    if (t === T.RUIN || t === T.CRATE) {
      this.map.hp[i] -= Math.round(dmg * (1 + 0.1 * (owner?.cubes ?? 0)));
      const down = this.map.hp[i] <= 0 || (force && t === T.RUIN);
      if (!down) {
        this.emit({ e: 'tilehit', i, x: ix + 0.5, y: iy + 0.5, h: Math.round(this.map.hp[i]), g: 1 });
        return false;
      }
    } else if (!(force && t === T.ROCK)) return false;
    this.map.clearTile(i);
    this.brokenTiles.push(i);
    this.emit({ e: 'tilebreak', i, x: ix + 0.5, y: iy + 0.5, k: t, g: 1 });
    if (t === T.CRATE) this.dropCubes(ix + 0.5, iy + 0.5, 1);
    return true;
  }

  damageTiles(x, y, r, dmg, owner, force) {
    for (let iy = Math.floor(y - r); iy <= y + r; iy++) for (let ix = Math.floor(x - r); ix <= x + r; ix++) {
      const nx = clamp(x, ix, ix + 1), ny = clamp(y, iy, iy + 1);
      if (dist2(x, y, nx, ny) <= r * r) this.hitTile(ix, iy, dmg, owner, force);
    }
  }

  dropCubes(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * 6.283, d = n > 1 ? 0.35 + this.rng() * 0.7 : 0;
      const c = { id: this.newId(), x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, age: 0 };
      resolveCircle(this.map, c, 0.25);
      this.cubes.push(c);
    }
  }

  #stepCubes(dt) {
    if (!this.cubes.length) return;
    this.cubes = this.cubes.filter((c) => {
      c.age += dt;
      if (c.age < 0.35) return true;
      let best = null, bd = 1.7 ** 2;
      for (const f of this.fighters) {
        if (!f.alive || f.leap) continue;
        const d = dist2(f.x, f.y, c.x, c.y);
        if (d < bd) { bd = d; best = f; }
      }
      if (!best) return true;
      if (bd > 0.55 ** 2) {
        const k = Math.min(1, dt * 9);
        c.x += (best.x - c.x) * k; c.y += (best.y - c.y) * k;
        return true;
      }
      best.cubes++;
      best.maxHp += CUBE_HP;
      best.hp += CUBE_HP;
      this.emit({ e: 'cube', id: best.id, x: best.x, y: best.y, n: best.cubes });
      return false;
    });
  }

  killMinion(m) {
    if (!m.alive) return;
    m.alive = false;
    this.minions = this.minions.filter((q) => q !== m);
    this.emit({ e: 'miniondeath', x: m.x, y: m.y, k: m.kind });
  }

  #stepZone(dt) {
    if (this.state !== 'play') return;
    if (this.zone.step(dt) === 'warn') this.emit({ e: 'zone', g: 1 });
    this.zoneTick = (this.zoneTick ?? 0) + dt;
    const hurt = this.zoneTick >= 0.5;
    if (hurt) this.zoneTick -= 0.5;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      f.inSmog = !this.zone.contains(f.x, f.y);
      if (hurt && f.inSmog && this.aliveCount > 1) dealDamage(this, f, f.maxHp * this.zone.dps * 0.5, null, { dot: true });
    }
  }
}
