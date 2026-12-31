// Çevrimiçi maç görünümü: rakipler ~100 ms geriden ara değerlenir,
// kendi hareketimiz tahmin edilir ve sunucu onayıyla uzlaştırılır.
import { DT } from '../core/constants.js';
import { clamp, lerp, lerpAngle } from '../core/math.js';
import { emptyInput, stepMotion } from '../core/motion.js';
import { createFighter } from '../core/world.js';
import { generateMap } from '../map/generator.js';
import { decodeSnapshot, encodeInput } from './protocol.js';

const DELAY = 0.1;
const MOTION_KEYS = ['x', 'y', 'vx', 'vy', 'kx', 'ky', 'dashT', 'dashX', 'dashY', 'leap', 'stunT', 'speedMul', 'utilCd'];

export class RemoteSession {
  online = true;
  paused = false;
  constructor(start, send) {
    this.send = send;
    this.map = generateMap(start.seed);
    for (const i of start.broken) this.map.clearTile(i);
    this.fighters = start.players.map((p, i) => {
      const s = this.map.spawns[0];
      return Object.assign(createFighter(i, p, s.x, s.y), { rx: s.x, ry: s.y, seen: false });
    });
    this.me = this.fighters[start.you];
    this.focus = this.me;
    this.pred = createFighter(start.you, start.players[start.you], 30, 30);
    this.err = { x: 0, y: 0 };
    this.seq = 0; this.pending = []; this.outbox = []; this.acc = 0;
    this.snaps = []; this.queue = []; this.out = [];
    this.offset = null; // sunucu maç saati - yerel saat
    this.t = -3; this.state = 'countdown';
    this.zone = { x: 30, y: 30, r: 43, nx: 30, ny: 30, nr: 30, timeLeft: 0, shrinking: false };
    this.projectiles = []; this.lobs = []; this.areas = []; this.minions = []; this.cubes = [];
    this.edge = { fire: false, super: false, util: false };
  }
  get aliveCount() { return this.fighters.reduce((n, f) => n + (f.alive ? 1 : 0), 0); }
  byId(id) { return this.fighters[id]; }
  visible(f) { return f === this.focus || f.seen; }
  spectate(dir = 1) { this.send({ t: 'spec', d: dir }); }
  leave() { this.send({ t: 'match.leave' }); }

  onSnapshot(msg) {
    const s = decodeSnapshot(msg);
    if (this.snaps.length && s.t < this.snaps.at(-1).t) return;
    this.snaps.push(s);
    if (this.snaps.length > 30) this.snaps.shift();
    const off = s.t - performance.now() / 1000;
    // Saat farkı: en hızlı gelen pakete yaslan, yavaşça gevşe.
    this.offset = this.offset === null || off > this.offset ? off : this.offset + (off - this.offset) * 0.02;
    for (const e of s.events) {
      if (e.e === 'tilebreak') { const k = this.map.tiles[e.i]; this.map.clearTile(e.i); e.k ??= k; }
      const instant = e.id === this.me.id && ['shoot', 'dash', 'super', 'shield'].includes(e.e);
      (instant ? this.out : this.queue).push(instant ? e : { t: s.t, e });
    }
    s.stats.forEach((q, i) => { const f = this.fighters[i]; f.alive = !!q[0]; f.kills = q[1]; f.rank = q[2]; f.damage = q[3]; f.cubes = q[4]; });
    this.focus = this.fighters[s.viewer];
    this.state = s.state;
    if (s.me && this.me.alive) this.#reconcile(s);
  }

  #reconcile(s) {
    const p = this.pred, ox = p.x + this.err.x, oy = p.y + this.err.y, first = !this.ready;
    for (const k of MOTION_KEYS) p[k] = s.me[k];
    this.pending = this.pending.filter((i) => i.seq > s.ack);
    for (const i of this.pending) this.#motion(i);
    this.err.x = ox - p.x; this.err.y = oy - p.y;
    if (first || Math.hypot(this.err.x, this.err.y) > 2.5) { this.err.x = this.err.y = 0; p.px = p.x; p.py = p.y; }
    this.ready = true;
    this.me.ammo = s.me.ammo; this.me.superCharge = s.me.superCharge;
  }
  #motion(i) {
    const p = this.pred;
    stepMotion(this.map, p, i, DT);
    if (p.leap && p.leap.t >= p.leap.dur) p.leap = null;
    p.dashed = false;
  }

  update(dt, input) {
    for (const k of ['fire', 'super', 'util']) this.edge[k] ||= input[k];
    this.acc = Math.min(this.acc + dt, DT * 8);
    while (this.acc >= DT) {
      this.acc -= DT;
      const i = { ...(this.me.alive ? { ...input, ...this.edge } : emptyInput()), seq: ++this.seq };
      this.edge = { fire: false, super: false, util: false };
      this.pred.px = this.pred.x; this.pred.py = this.pred.y;
      if (this.ready && this.me.alive && this.state !== 'countdown') { this.#motion(i); this.pending.push(i); if (this.pending.length > 120) this.pending.shift(); }
      this.outbox.push(encodeInput(i));
      if (this.outbox.length >= 2) { this.send({ t: 'i', s: this.seq - this.outbox.length + 1, i: this.outbox }); this.outbox = []; }
    }
    const k = Math.exp(-12 * dt);
    this.err.x *= k; this.err.y *= k;
    if (this.offset !== null) this.#interp(input);
  }

  #interp(input) {
    const now = performance.now() / 1000 + this.offset, rt = now - DELAY;
    this.t = rt;
    let i = this.snaps.length - 1;
    while (i > 0 && this.snaps[i - 1].t > rt) i--;
    const b = this.snaps[i], a = this.snaps[Math.max(0, i - 1)], last = this.snaps.at(-1);
    const k = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1.5) : 1; // kısa kopmada hafif ileri tahmin
    this.zone = { ...b.zone, r: lerp(a.zone.r, b.zone.r, Math.min(1, k)), x: lerp(a.zone.x, b.zone.x, Math.min(1, k)), y: lerp(a.zone.y, b.zone.y, Math.min(1, k)) };
    for (const f of this.fighters) {
      const q = b.fighters.get(f.id), p = a.fighters.get(f.id) ?? q;
      f.seen = !!q;
      if (!q) continue;
      const { x, y, aim, z, ...rest } = q;
      Object.assign(f, rest);
      const px = f.rx, py = f.ry;
      f.rx = lerp(p.x, x, k); f.ry = lerp(p.y, y, k); f.z = lerp(p.z, z, k); f.aim = lerpAngle(p.aim, aim, k);
      const span = Math.max(b.t - a.t, 0.01);
      f.vx = (x - p.x) / span; f.vy = (y - p.y) / span;
      if (f === this.me && this.ready && f.alive) {
        const r = this.pred, m = this.acc / DT;
        f.rx = lerp(r.px, r.x, m) + this.err.x; f.ry = lerp(r.py, r.y, m) + this.err.y;
        if (Math.hypot(f.rx - px, f.ry - py) > 6) { f.rx = r.x; f.ry = r.y; }
        f.vx = r.vx; f.vy = r.vy; f.z = r.leap ? r.z : 0; f.utilCd = r.utilCd;
        f.inBush = this.map.isBush(f.rx, f.ry);
        if (f.stunT <= 0) f.aim = input.aim;
      }
    }
    // Mermiler: kendiminkiler güncel zamanda, diğerleri ara değerleme zamanında.
    this.projectiles = [];
    for (const src of [b, last]) {
      const mineOnly = src === last;
      for (const p of src.projectiles.values()) {
        const mine = p.ownerId === this.me.id;
        if (mine !== mineOnly && b !== last) continue;
        const d = clamp((mine ? now : rt) - src.t, -0.2, 0.08), sp = Math.hypot(p.vx, p.vy);
        if (p.travel + sp * d < 0) continue;
        this.projectiles.push({ ...p, rx: p.x + p.vx * d, ry: p.y + p.vy * d, travel: p.travel + sp * d });
      }
      if (b === last) break;
    }
    this.lobs = b.lobs.map((l) => ({ ...l, rt: Math.max(0, l.t + rt - b.t) }));
    const mix = (m1, m0) => [...m1.values()].map((e) => { const p = m0.get(e.id) ?? e; return { ...e, rx: lerp(p.x, e.x, k), ry: lerp(p.y, e.y, k) }; });
    this.areas = mix(b.areas, a.areas); this.minions = mix(b.minions, a.minions); this.cubes = mix(b.cubes, a.cubes);
    while (this.queue.length && this.queue[0].t <= rt) this.out.push(this.queue.shift().e);
  }
  drainEvents() { const e = this.out; this.out = []; return e; }
}
