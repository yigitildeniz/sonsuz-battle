// Bot beyni: düşük sıklıkta karar (think), her tikte hareket/nişan (update).
// Botlar oyuncuyla aynı kurallara uyar: çalıdakini göremez, tepki süreleri vardır.
import { HIT_R, VIEW_DIST } from '../core/constants.js';
import { angleDiff, clamp, dist, makeRng } from '../core/math.js';
import { findFree, lineClear } from '../map/collision.js';
import { T } from '../map/tiles.js';
import { PathFollower } from './nav.js';

export const DIFFICULTY = {
  easy: { label: 'Kolay', think: 0.45, react: 0.65, err: 0.26, dodge: 0.1, lead: 0.3, brave: 0.3, trigger: 0.6, util: 0.3 },
  normal: { label: 'Normal', think: 0.26, react: 0.36, err: 0.13, dodge: 0.38, lead: 0.75, brave: 0.4, trigger: 0.3, util: 0.65 },
  hard: { label: 'Zor', think: 0.14, react: 0.2, err: 0.055, dodge: 0.72, lead: 1, brave: 0.46, trigger: 0.12, util: 0.95 },
};

export class BotBrain {
  constructor(world, f, difficulty = 'normal') {
    this.w = world;
    this.f = f;
    this.rng = makeRng(world.seed * 31 + f.id * 977 + 7);
    this.p = DIFFICULTY[difficulty] ?? DIFFICULTY.normal;
    this.nav = new PathFollower();
    this.thinkT = this.rng() * 0.3;
    this.mode = 'loot';
    this.goal = null;
    this.target = null;
    this.seenFor = 0;
    this.lastSeen = null;
    this.strafe = this.rng() < 0.5 ? 1 : -1;
    this.strafeT = 0;
    this.trigT = 0;
    this.err = 0;
    this.dodgeT = 0;
    this.judged = new Set();
    this.stuckT = 0;
    this.temper = this.rng.range(-0.12, 0.12); // her bot biraz farklı cesarette
  }

  // ---- karar ----
  #think() {
    const { w, f, p } = this;
    const zone = w.zone;
    const foes = w.fighters.filter((e) => e !== f && e.alive && dist(e.x, e.y, f.x, f.y) < VIEW_DIST * 0.82 && w.canSee(f, e));
    const hpK = f.hp / f.maxHp;

    // Hedef: yakın ve zayıf olan; mevcut hedefe biraz sadakat.
    let best = null, bs = Infinity;
    for (const e of foes) {
      let s = dist(e.x, e.y, f.x, f.y) + (e.hp / e.maxHp) * 4 - (e === this.target ? 2 : 0);
      if (!lineClear(w.map, f.x, f.y, e.x, e.y)) s += 3;
      if (s < bs) { bs = s; best = e; }
    }
    if (best !== this.target) this.seenFor = 0;
    if (!best && this.target?.alive) this.lastSeen = { x: this.target.x, y: this.target.y, t: w.t };
    this.target = best;

    const zoneSoon = zone.shrinking || zone.timeLeft < 5;
    const danger = !zone.contains(f.x, f.y, 1.2) || (zoneSoon && dist(f.x, f.y, zone.nx, zone.ny) > zone.nr - 0.8);
    if (danger) {
      const a = Math.atan2(f.y - zone.ny, f.x - zone.nx), r = Math.max(0, zone.nr * 0.6 - 0.5);
      this.#go('zone', zone.nx + Math.cos(a) * r, zone.ny + Math.sin(a) * r);
      return;
    }

    // Erken oyunda uzaktaki rakibi görmezden gelip yağmaya devam et.
    const early = w.t < 80 && w.aliveCount > 3;
    const ignore = best && early && dist(best.x, best.y, f.x, f.y) > Math.max(best.def.range, f.def.range * 0.8) + 1 && w.t - f.lastHitT > 1.5;
    if (best && !ignore) {
      const power = (q) => (q.hp + q.shieldHp) * (1 + q.cubes * 0.1) * (0.75 + 0.25 * (q.ammo / 3));
      const odds = power(f) / (power(f) + power(best)) + (f.superCharge >= 1 ? 0.08 : 0);
      const crowd = foes.length > 2 ? 0.07 : 0;
      const cornered = dist(best.x, best.y, f.x, f.y) < 2.5 && best.def.speed > f.def.speed;
      const last = w.aliveCount <= 2;
      if (last || cornered || odds - crowd > 0.88 - p.brave - this.temper || (hpK > 0.5 && w.zone.r < 9)) { this.mode = 'fight'; return; }
      this.#flee(foes);
      return;
    }

    if (hpK < 0.55 && w.t - f.lastCombat < 8) {
      const b = this.#nearestBush(14, null);
      if (b) { this.#go('hide', b.x, b.y); return; }
    }

    // Yağma: küpler, sonra sandıklar.
    let loot = null, ls = Infinity;
    for (const c of w.cubes) {
      const d = dist(c.x, c.y, f.x, f.y);
      if (d < 13 && d < ls && zone.contains(c.x, c.y, 1)) { ls = d; loot = { mode: 'cube', x: c.x, y: c.y }; }
    }
    if (!loot || ls > 6) {
      for (const c of this.#crates()) {
        const d = dist(c.x, c.y, f.x, f.y) + 2;
        if (d < 26 && d < ls && zone.contains(c.x, c.y, 2) && dist(c.x, c.y, zone.nx, zone.ny) < zone.nr + 6) { ls = d; loot = { mode: 'crate', ...c }; }
      }
    }
    if (loot) { this.goal = loot; this.mode = loot.mode; return; }

    if (this.lastSeen && w.t - this.lastSeen.t < 3 && hpK > 0.6) { this.#go('hunt', this.lastSeen.x, this.lastSeen.y); return; }

    // Pusu ya da devriye: hedefe varınca yenisini seç.
    if ((this.mode === 'hide' || this.mode === 'roam') && this.goal && w.t < this.goal.until && zone.contains(this.goal.x, this.goal.y, 1)) return;
    if (this.rng() < 0.5) {
      const b = this.#nearestBush(16, this.goal);
      if (b) { this.#go('hide', b.x, b.y); this.goal.until = w.t + this.rng.range(5, 10); return; }
    }
    const a = this.rng() * 6.28, r = Math.sqrt(this.rng()) * Math.max(0, Math.min(zone.nr, 22) - 1);
    this.#go('roam', zone.nx + Math.cos(a) * r, zone.ny + Math.sin(a) * r);
    this.goal.until = w.t + 8;
  }

  #go(mode, x, y) {
    const p = findFree(this.w.map, x, y);
    // Kaçış/alan hedefleri her düşünmede titremesin.
    if (this.mode === mode && this.goal && dist(this.goal.x, this.goal.y, p.x, p.y) < 1.5) return;
    this.mode = mode;
    this.goal = { x: p.x, y: p.y, until: 0 };
  }

  #flee(foes) {
    const { w, f } = this;
    if (this.mode === 'flee' && this.goal && dist(this.goal.x, this.goal.y, f.x, f.y) > 1.5 && this.rng() < 0.6) return;
    let best = null, bs = -Infinity;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283, d = 5 + (i % 3) * 2.5;
      const p = findFree(w.map, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d);
      if (!w.zone.contains(p.x, p.y, 1)) continue;
      let s = w.map.isBush(p.x, p.y) ? 3 : 0;
      for (const e of foes) {
        s += Math.min(12, dist(p.x, p.y, e.x, e.y)) * 0.9;
        if (!lineClear(w.map, e.x, e.y, p.x, p.y)) s += 2.5;
        // Düşmanın içinden geçerek kaçma.
        if (Math.abs(angleDiff(Math.atan2(e.y - f.y, e.x - f.x), a)) < 0.8) s -= 6;
      }
      if (s > bs) { bs = s; best = p; }
    }
    if (best) this.#go('flee', best.x, best.y); else this.mode = 'fight';
  }

  #crates() {
    const w = this.w;
    // Sandık listesi dünya genelinde önbelleklenir, yıkım olunca yenilenir.
    if (w.crateCache?.version !== w.map.version) {
      const list = [];
      w.map.tiles.forEach((t, i) => { if (t === T.CRATE) list.push({ x: (i % w.map.size) + 0.5, y: Math.floor(i / w.map.size) + 0.5 }); });
      w.crateCache = { version: w.map.version, list };
    }
    return w.crateCache.list;
  }

  #nearestBush(maxD, avoid) {
    const { w, f } = this;
    let best = null, bs = Infinity;
    for (let i = 0; i < 40; i++) {
      const a = this.rng() * 6.283, d = Math.sqrt(this.rng()) * maxD;
      const x = Math.floor(f.x + Math.cos(a) * d) + 0.5, y = Math.floor(f.y + Math.sin(a) * d) + 0.5;
      if (!w.map.isBush(x, y) || !w.zone.contains(x, y, 1.5)) continue;
      if (avoid && dist(avoid.x, avoid.y, x, y) < 4) continue;
      if (d < bs) { bs = d; best = { x, y }; }
    }
    return best;
  }

  // ---- her tik ----
  update(dt) {
    const { w, f, p } = this;
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = p.think * this.rng.range(0.8, 1.25);
      this.#think();
      this.#scanBullets();
    }
    const inp = f.input;
    inp.fire = inp.super = inp.util = false;
    let mx = 0, my = 0;
    const t = this.target?.alive ? this.target : null;
    const d = t ? dist(t.x, t.y, f.x, f.y) : Infinity;
    const los = t ? lineClear(w.map, f.x, f.y, t.x, t.y, 'shot', 0.12) : false;
    if (t && w.canSee(f, t)) this.seenFor += dt; else this.seenFor = 0;

    if (this.mode === 'fight' && t) {
      ({ mx, my } = this.#fightMove(t, d, los, dt));
    } else if (this.mode === 'crate' && this.goal) {
      const cd = dist(this.goal.x, this.goal.y, f.x, f.y);
      const reach = Math.min(f.def.range * 0.8, 6);
      if (cd < reach && this.#crateLos(this.goal)) this.#shootCrate(cd);
      else {
        const n = findFree(w.map, this.goal.x + clamp(f.x - this.goal.x, -1, 1), this.goal.y + clamp(f.y - this.goal.y, -1, 1));
        const s = this.nav.steer(w.map, w.zone, f, n.x, n.y, dt);
        mx = s.x; my = s.y;
        if (s.done) this.#shootCrate(cd);
      }
    } else if (this.goal) {
      const s = this.nav.steer(w.map, w.zone, f, this.goal.x, this.goal.y, dt);
      mx = s.x; my = s.y;
    }

    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      if (!w.map.blocksMove(Math.floor(f.x + this.dodgeX * 0.8), Math.floor(f.y + this.dodgeY * 0.8))) { mx = this.dodgeX; my = this.dodgeY; }
    }
    // Takılma çözücü
    if (Math.hypot(mx, my) > 0.3 && Math.hypot(f.vx, f.vy) > 1 && Math.hypot(f.x - f.px, f.y - f.py) < 0.008) this.stuckT += dt; else this.stuckT = 0;
    if (this.stuckT > 0.4) { this.stuckT = 0; this.nav.path = null; this.nav.goal = null; const a = this.rng() * 6.28; this.dodgeT = 0.3; this.dodgeX = Math.cos(a); this.dodgeY = Math.sin(a); }

    if (t && this.seenFor > p.react) this.#attack(t, d, los);
    else if (!t && Math.hypot(mx, my) > 0.1 && this.mode !== 'crate') inp.aim += clamp(angleDiff(inp.aim, Math.atan2(my, mx)), -6 * dt, 6 * dt);
    inp.mx = mx; inp.my = my;
    this.#utility(t, d);
  }

  #fightMove(t, d, los, dt) {
    const { w, f } = this;
    const def = f.def;
    if (!los && !def.ai.lob) { const s = this.nav.steer(w.map, w.zone, f, t.x, t.y, dt); return { mx: s.x, my: s.y }; }
    let want = def.range * def.ai.pref;
    if (f.ammo < 1 && def.ai.pref > 0.5) want = Math.min(def.range * 1.1, want + 2.5);
    if (t.def.range < def.range * 0.8) want = Math.max(want, Math.min(t.def.range + 1.2, def.range * 0.92));
    const ux = (t.x - f.x) / (d || 1), uy = (t.y - f.y) / (d || 1);
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = this.rng.range(0.45, 1.3); if (this.rng() < 0.6) this.strafe *= -1; }
    const adv = clamp((d - want) / 1.5, -1, 1);
    const side = this.strafe * (1 - Math.abs(adv) * 0.45);
    let mx = ux * adv - uy * side, my = uy * adv + ux * side;
    const l = Math.hypot(mx, my) || 1;
    mx /= l; my /= l;
    const blocked = (x, y) => w.map.blocksMove(Math.floor(f.x + x * 0.9), Math.floor(f.y + y * 0.9)) || !w.zone.contains(f.x + x * 1.5, f.y + y * 1.5, 0.3);
    if (blocked(mx, my)) {
      this.strafe *= -1; this.strafeT = 0.6;
      mx = ux * adv + uy * side; my = uy * adv - ux * side;
      if (blocked(mx, my)) { mx = ux; my = uy; }
    }
    return { mx, my };
  }

  #attack(t, d, los) {
    const { w, f, p } = this;
    const def = f.def, inp = f.input;
    const speed = def.attack.speed ?? def.range / def.attack.time;
    const lead = (d / speed) * p.lead;
    const tx = t.x + t.vx * lead, ty = t.y + t.vy * lead;
    const aim = Math.atan2(ty - f.y, tx - f.x) + this.err;
    const td = dist(tx, ty, f.x, f.y);
    inp.aim = aim;
    inp.dist = td;
    this.trigT -= 1 / 60;

    if (f.superCharge >= 1 && this.#wantsSuper(t, d, los)) { inp.super = true; return; }
    if (this.trigT > 0 || f.atkCd > 0 || f.ammo < 1) return;
    if (d > def.range * 0.95 || (!los && !def.ai.lob)) return;
    // Uzak hedefe son mermiyi harcamak yerine bekle.
    if (f.ammo < 2 && d > def.range * 0.75 && this.rng() < 0.97) return;
    // Çalıda gizliyken yaklaşmasını bekle.
    if (this.mode === 'hide' && f.inBush && f.revealT <= 0 && d > def.range * 0.65) return;
    inp.fire = true;
    this.trigT = p.trigger * this.rng.range(0.5, 1.5);
    this.err = this.rng.gauss() * p.err;
  }

  #wantsSuper(t, d, los) {
    const { f } = this, s = f.def.super, r = s.range;
    switch (f.def.ai.super) {
      case 'gap': return d < r && d > 1.5 && this.mode !== 'flee' && (f.hp > f.maxHp * 0.4 || t.hp < s.dmg * 1.5);
      case 'near': return d < s.r * 0.85;
      case 'self': return d < 4.5 && f.hp < f.maxHp * 0.85;
      case 'summon': return d < 8.5;
      default: return d < r * 0.85 && (los || !!s.breakWalls || s.kind === 'meteors');
    }
  }

  #crateLos(c) {
    const { w, f } = this, d = dist(c.x, c.y, f.x, f.y);
    if (f.def.ai.lob) return true;
    const k = Math.max(0, (d - 0.95) / d);
    return lineClear(w.map, f.x, f.y, f.x + (c.x - f.x) * k, f.y + (c.y - f.y) * k, 'shot', 0.15);
  }

  #shootCrate(d) {
    const { f, w } = this, inp = f.input;
    inp.aim = Math.atan2(this.goal.y - f.y, this.goal.x - f.x);
    inp.dist = d;
    if (w.map.tile(this.goal.x, this.goal.y) !== T.CRATE) { this.thinkT = 0; return; }
    if (f.atkCd <= 0 && f.ammo >= 1.6) inp.fire = true; // bir mermiyi savunmaya sakla
  }

  #utility(t, d) {
    const { f, w, p } = this;
    if (f.utilCd > 0 || !t) return;
    const hurt = w.t - f.lastHitT < 0.4;
    let use = false;
    if (f.def.utility.kind === 'shield') use = hurt && d < 9 && f.hp < f.maxHp * 0.75;
    else use = this.mode === 'flee' ? hurt : this.dodgeT > 0.15 || (this.mode === 'fight' && f.def.ai.pref < 0.5 && d > f.def.range && d < f.def.range + 3.5);
    if (use && this.rng() < p.util * 0.12) f.input.util = true;
  }

  /** Üzerine gelen mermileri bir kez değerlendirir, beceri şansına göre yana kaçar. */
  #scanBullets() {
    const { w, f, p } = this;
    if (this.judged.size > 200) this.judged.clear();
    const dodge = (x, y) => { this.dodgeT = 0.24; this.dodgeX = x; this.dodgeY = y; };
    for (const b of w.projectiles) {
      if (b.owner === f || this.judged.has(b.id)) continue;
      const rx = f.x - b.x, ry = f.y - b.y, dd = Math.hypot(rx, ry);
      if (dd > 6.5) continue;
      const sp = Math.hypot(b.vx, b.vy), ux = b.vx / sp, uy = b.vy / sp;
      const along = rx * ux + ry * uy, off = -rx * uy + ry * ux;
      if (along < 0 || Math.abs(off) > b.r + HIT_R + 0.35) continue;
      this.judged.add(b.id);
      if (this.rng() > p.dodge) continue;
      const s = off >= 0 ? 1 : -1;
      dodge(-uy * s, ux * s);
      return;
    }
    for (const l of w.lobs) {
      if (l.owner === f || this.judged.has(l.id)) continue;
      const dx = f.x - l.tx, dy = f.y - l.ty, dd = Math.hypot(dx, dy);
      if (dd > l.r + 0.6) continue;
      this.judged.add(l.id);
      if (this.rng() > p.dodge) continue;
      dodge(dd > 0.1 ? dx / dd : 1, dd > 0.1 ? dy / dd : 0);
      this.dodgeT = 0.4;
      return;
    }
  }
}
