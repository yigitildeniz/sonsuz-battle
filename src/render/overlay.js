// Sahne üstü 2B katman: can çubukları, isimler, mühimmat ve uçuşan hasar sayıları.
import * as THREE from 'three';

const V = new THREE.Vector3();
const FONT = '"Grandstander Variable", sans-serif', BODY = '"Rubik Variable", sans-serif';

export class Overlay {
  constructor(canvas) { this.cv = canvas; this.c = canvas.getContext('2d'); this.nums = []; this.bars = new Map(); }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = w * dpr; this.cv.height = h * dpr;
    this.k = Math.max(0.72, Math.min(1.15, h / 820));
  }
  clear() { this.nums = []; this.bars.clear(); this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.clearRect(0, 0, this.cv.width, this.cv.height); }

  /** Aynı hedefe ardışık gelen hasarları tek büyüyen sayıda birleştirir. */
  number(e, kind) {
    const last = this.nums.find((n) => n.id === e.id && n.kind === kind && n.t < 0.28);
    if (last) { last.a += e.a; last.t = 0.04; last.x = e.x; last.y = e.y; return; }
    this.nums.push({ id: e.id, a: e.a, x: e.x, y: e.y, kind, t: 0, dx: (Math.random() - 0.5) * 34 });
  }
  #project(x, h, y, cam) {
    V.set(x, h, y).project(cam);
    return [(V.x * 0.5 + 0.5) * this.w, (-V.y * 0.5 + 0.5) * this.h, V.z];
  }
  #bar(x, y, w, h, k, ghost, color) {
    const c = this.c;
    c.fillStyle = '#101a22'; c.beginPath(); c.roundRect(x - 2, y - 2, w + 4, h + 4, 4); c.fill();
    c.fillStyle = '#3a4854'; c.fillRect(x, y, w, h);
    c.fillStyle = '#fff'; c.fillRect(x, y, w * Math.min(1, ghost), h);
    c.fillStyle = color; c.fillRect(x, y, w * k, h);
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x, y, w * k, h * 0.4);
  }
  #text(s, x, y, size, fill, font = FONT, weight = 800, stroke = 4) {
    const c = this.c;
    c.font = `${weight} ${size}px ${font}`;
    c.lineJoin = 'round'; c.lineWidth = stroke; c.strokeStyle = '#101a22';
    c.strokeText(s, x, y); c.fillStyle = fill; c.fillText(s, x, y);
  }

  draw(view, cam, dt, me, visible, tileHp) {
    const { c, k } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.textAlign = 'center';
    for (const f of view.fighters) {
      if (!f.alive || (f !== me && !visible(f))) continue;
      const [x, y, z] = this.#project(f.rx, 1.95 + (f.z ?? 0), f.ry, cam);
      if (z > 1 || x < -80 || x > this.w + 80 || y < -40 || y > this.h + 60) continue;
      const mine = f === me, w = (mine ? 88 : 74) * k, h = (mine ? 11 : 9) * k, hp = Math.max(0, f.hp / f.maxHp);
      const g = this.bars.get(f.id) ?? hp, ghost = g > hp ? Math.max(hp, g - dt * 0.55) : hp;
      this.bars.set(f.id, ghost);
      c.globalAlpha = f.invisT > 0 && mine ? 0.6 : 1;
      this.#text(f.name, x, y - h - 7 * k, 13 * k, mine ? '#9deeff' : '#fff', BODY, 700, 3.5);
      this.#bar(x - w / 2, y - h, w, h, hp, ghost, mine ? (hp < 0.3 ? '#ff6b4a' : '#4be08a') : '#ff5347');
      if (f.shieldT > 0) { c.fillStyle = '#8fe3ff'; c.fillRect(x - w / 2, y - h, w * Math.min(1, f.shieldHp / 1800), h * 0.4); }
      if (mine) {
        const gap = 3 * k, aw = (w - gap * 2) / 3, ay = y + 4 * k, ah = 5 * k;
        for (let i = 0; i < 3; i++) {
          const v = Math.max(0, Math.min(1, f.ammo - i));
          c.fillStyle = '#101a22'; c.fillRect(x - w / 2 + i * (aw + gap) - 1, ay - 1, aw + 2, ah + 2);
          c.fillStyle = v >= 1 ? '#ffb43a' : '#8c6a3a'; c.fillRect(x - w / 2 + i * (aw + gap), ay, aw * v, ah);
        }
      }
      this.#text(Math.ceil(f.hp), x, y - h * 0.12, (mine ? 12 : 10.5) * k, '#fff', BODY, 700, 3);
      if (f.cubes) {
        const bx = x - w / 2 - 13 * k, by = y - h / 2;
        c.fillStyle = '#101a22'; c.beginPath(); c.arc(bx, by, 11 * k, 0, 7); c.fill();
        c.fillStyle = '#b6f04a'; c.beginPath(); c.arc(bx, by, 8.5 * k, 0, 7); c.fill();
        this.c.font = `800 ${12 * k}px ${FONT}`; c.fillStyle = '#1c2b12'; c.fillText(f.cubes, bx, by + 4.4 * k);
      }
      c.globalAlpha = 1;
    }
    for (const m of view.minions) {
      const [x, y] = this.#project(m.rx, m.kind === 'raven' ? 1.8 : 1.35, m.ry, cam);
      this.#bar(x - 20 * k, y, 40 * k, 5 * k, m.hp / m.maxHp, 0, m.ownerId === me?.id ? '#4be08a' : '#ff5347');
    }
    for (const [i, q] of tileHp) {
      q.t -= dt;
      if (q.t <= 0) { tileHp.delete(i); continue; }
      const [x, y] = this.#project(q.x, 1.35, q.y, cam);
      c.globalAlpha = Math.min(1, q.t * 2);
      this.#bar(x - 24 * k, y, 48 * k, 6 * k, Math.max(0, q.h / q.max), 0, q.crate ? '#ffb43a' : '#d59a6c');
      c.globalAlpha = 1;
    }
    this.nums = this.nums.filter((n) => {
      n.t += dt;
      if (n.t > 0.85) return false;
      const [x, y] = this.#project(n.x, 1.6, n.y, cam);
      const up = 1 - (1 - n.t / 0.85) ** 2, pop = n.t < 0.12 ? 0.7 + n.t * 5 : 1.3 - Math.min(0.3, (n.t - 0.12) * 1.6);
      const big = Math.min(1.35, 0.85 + n.a / 3200);
      c.globalAlpha = Math.min(1, (0.85 - n.t) * 3.4);
      const col = { deal: '#fff', take: '#ff6a55', heal: '#7dff9b', dot: '#d9a8ff', cube: '#c9ff5e' }[n.kind];
      this.#text(n.text ?? (n.kind === 'heal' ? `+${n.a}` : n.a), x + n.dx * up, y - 20 - up * 46 * k, 24 * k * big * pop, col, FONT, 900, 5);
      c.globalAlpha = 1;
      return true;
    });
  }
}
