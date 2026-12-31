// Yetkili maç: girdileri kuyruktan tüketir, 30 Hz anlık görüntü yollar.
import { DT } from '../src/core/constants.js';
import { World } from '../src/core/world.js';
import { decodeInput, encodeSnapshot } from '../src/net/protocol.js';

export class Match {
  /** humans: Map<pid, send>; players: World oyuncu listesi. */
  constructor({ seed, players, onEnd }) {
    this.world = new World({ seed, players });
    this.players = players;
    this.onEnd = onEnd;
    this.clients = new Map(); // pid -> { f, send, queue, ack, spec }
    this.events = [];
    this.last = performance.now();
    this.acc = 0;
    this.overT = 0;
    this.timer = setInterval(() => this.#loop(), 8);
  }
  join(pid, send) {
    const i = this.players.findIndex((p) => p.pid === pid);
    if (i < 0) return false;
    const f = this.world.fighters[i];
    if (f.brain) this.world.setBot(f, false);
    this.clients.set(pid, { f, send, queue: [], ack: 0, spec: null, starve: 0 });
    send({ t: 'start', seed: this.world.seed, you: i, broken: this.world.brokenTiles, players: this.players.map(({ pid: p, name, charId, isBot }) => ({ pid: p, name, charId, isBot })) });
    return true;
  }
  /** Ayrılan/kopan oyuncunun yerine bot geçer; geri dönerse kaldığı yerden sürer. */
  leave(pid) {
    const c = this.clients.get(pid);
    if (!c) return;
    this.clients.delete(pid);
    if (c.f.alive) this.world.setBot(c.f, true, 'normal');
    if (!this.clients.size) this.idleSince = performance.now();
  }
  input(pid, m) {
    const c = this.clients.get(pid);
    if (!c || !Array.isArray(m.i) || m.i.length > 12 || !Number.isInteger(m.s)) return;
    m.i.forEach((raw, k) => { const inp = decodeInput(raw); if (inp && c.queue.length < 60) c.queue.push({ seq: m.s + k, inp }); });
  }
  spectate(pid, dir) {
    const c = this.clients.get(pid);
    if (!c || c.f.alive) return;
    const alive = this.world.fighters.filter((f) => f.alive), i = alive.indexOf(this.#viewer(c));
    if (alive.length) c.spec = alive[(i + (dir < 0 ? -1 : 1) + alive.length) % alive.length];
  }
  #viewer(c) {
    if (c.f.alive) return c.f;
    if (!c.spec?.alive) c.spec = c.f.lastHitBy?.alive ? c.f.lastHitBy : this.world.fighters.find((f) => f.alive) ?? c.f;
    return c.spec;
  }
  #consume(c) {
    const q = c.queue;
    let n = q.shift();
    if (!n) {
      // Kısa ağ boşluğunda son yön korunur; yarım saniyeyi aşarsa (arka plandaki sekme) dur.
      const stop = ++c.starve > 30;
      c.f.input = { ...c.f.input, ...(stop && { mx: 0, my: 0 }), fire: false, super: false, util: false };
      return;
    }
    c.starve = 0;
    // Kuyruk şiştiyse fazlasını atla ama tuş basışlarını kaybetme.
    while (q.length > 7) {
      const x = q.shift();
      x.inp.fire ||= n.inp.fire; x.inp.super ||= n.inp.super; x.inp.util ||= n.inp.util;
      n = x;
    }
    c.f.input = n.inp;
    c.ack = n.seq;
  }
  #loop() {
    const now = performance.now();
    this.acc = Math.min(this.acc + (now - this.last) / 1000, 0.25);
    this.last = now;
    const w = this.world;
    while (this.acc >= DT) {
      this.acc -= DT;
      for (const c of this.clients.values()) this.#consume(c);
      w.step();
      this.events.push(...w.events);
      w.events.length = 0;
      if (w.tick % 2 === 0) this.#broadcast();
      if (w.state === 'over') this.overT += DT;
    }
    const idle = !this.clients.size && now - (this.idleSince ?? now) > 20000;
    if (this.overT > 2.5 || idle) this.stop();
  }
  #broadcast() {
    for (const c of this.clients.values()) c.send(encodeSnapshot(this.world, this.#viewer(c), c.f, c.ack, this.events));
    this.events = [];
  }
  stop() {
    clearInterval(this.timer);
    const cb = this.onEnd;
    this.onEnd = null;
    cb?.(this);
  }
}
