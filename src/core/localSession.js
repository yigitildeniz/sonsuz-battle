// Yerel maç: simülasyon tarayıcıda sabit 60 Hz adımla çalışır, çizim ara değerlenir.
import { DT } from './constants.js';
import { lerp } from './math.js';
import { World } from './world.js';

export const standings = (fighters) => [...fighters].sort((a, b) => (a.rank || 0.5) - (b.rank || 0.5) || b.kills - a.kills || b.damage - a.damage);

export class LocalSession {
  online = false;
  constructor({ seed, players, me = 0 }) {
    this.world = new World({ seed, players });
    this.map = this.world.map;
    this.me = this.world.fighters[me];
    this.focus = this.me;
    this.acc = 0;
    this.paused = false;
    this.edge = { fire: false, super: false, util: false };
    this.out = [];
    this.#interp(1);
  }
  get t() { return this.world.t; }
  get state() { return this.world.state; }
  get zone() { return this.world.zone; }
  get fighters() { return this.world.fighters; }
  get projectiles() { return this.world.projectiles; }
  get lobs() { return this.world.lobs; }
  get areas() { return this.world.areas; }
  get minions() { return this.world.minions; }
  get cubes() { return this.world.cubes; }
  get aliveCount() { return this.world.aliveCount; }
  byId(id) { return this.world.fighters[id]; }
  visible(f) { return this.world.canSee(this.focus, f); }

  spectate(dir = 1) {
    const alive = this.fighters.filter((f) => f.alive);
    if (!alive.length || this.me.alive) return;
    const i = alive.indexOf(this.focus);
    this.focus = alive[(i + dir + alive.length) % alive.length];
  }

  update(dt, input) {
    if (this.paused) return;
    for (const k of ['fire', 'super', 'util']) this.edge[k] ||= input[k];
    this.acc = Math.min(this.acc + dt, DT * 6);
    let stepped = false;
    while (this.acc >= DT) {
      this.acc -= DT;
      if (this.me.alive && !this.me.brain) Object.assign(this.me.input, input, stepped ? { super: false, util: false } : this.edge);
      this.world.step();
      stepped = true;
      this.out.push(...this.world.events);
      this.world.events.length = 0;
    }
    if (stepped) this.edge = { fire: false, super: false, util: false };
    if (!this.focus.alive) {
      const by = this.focus.lastHitBy;
      this.focus = by?.alive ? by : this.fighters.find((f) => f.alive) ?? this.focus;
    }
    this.#interp(this.acc / DT);
  }
  #interp(k) {
    const w = this.world;
    for (const l of [w.fighters, w.projectiles, w.areas, w.minions]) for (const e of l) { e.rx = lerp(e.px, e.x, k); e.ry = lerp(e.py, e.y, k); if (e.owner) e.ownerId = e.owner.id; }
    for (const l of w.lobs) { l.rt = l.t + k * DT; l.ownerId = l.owner.id; }
    for (const c of w.cubes) { c.rx = c.x; c.ry = c.y; }
  }
  drainEvents() { const e = this.out; this.out = []; return e; }
  leave() {}
}
