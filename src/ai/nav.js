// A* yol bulma (8 yön, ikili yığın). Diziler paylaşılır; her çağrıda çöp üretmez.
import { MAP_SIZE as N } from '../core/constants.js';
import { lineClear } from '../map/collision.js';

const G = new Float32Array(N * N), FROM = new Int32Array(N * N), STAMP = new Uint32Array(N * N), DONE = new Uint32Array(N * N);
let stamp = 0;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

class Heap {
  k = []; v = [];
  push(key, val) {
    let i = this.k.length;
    this.k.push(key); this.v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= key) break;
      this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p;
    }
    this.k[i] = key; this.v[i] = val;
  }
  pop() {
    const top = this.v[0], key = this.k.pop(), val = this.v.pop(), n = this.k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && this.k[c + 1] < this.k[c]) c++;
        if (this.k[c] >= key) break;
        this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c;
      }
      this.k[i] = key; this.v[i] = val;
    }
    return top;
  }
}

/** Yol noktaları dizisi ya da null. Sis içindeki karolar pahalıdır. */
export function findPath(map, zone, ax, ay, bx, by) {
  const s = Math.floor(ay) * N + Math.floor(ax), gx = Math.floor(bx), gy = Math.floor(by), goal = gy * N + gx;
  if (map.blocksMove(gx, gy)) return null;
  if (s === goal) return [{ x: bx, y: by }];
  stamp++;
  const h = (x, y) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const heap = new Heap();
  G[s] = 0; FROM[s] = -1; STAMP[s] = stamp;
  heap.push(h(Math.floor(ax), Math.floor(ay)), s);
  while (heap.k.length) {
    const c = heap.pop();
    if (c === goal) break;
    if (DONE[c] === stamp) continue;
    DONE[c] = stamp;
    const cx = c % N, cy = (c / N) | 0;
    for (const [dx, dy, cost] of DIRS) {
      const x = cx + dx, y = cy + dy;
      if (map.blocksMove(x, y)) continue;
      if (dx && dy && (map.blocksMove(cx + dx, cy) || map.blocksMove(cx, cy + dy))) continue;
      const i = y * N + x;
      if (DONE[i] === stamp) continue;
      const g = G[c] + cost + (zone.contains(x + 0.5, y + 0.5, 0.5) ? 0 : 4);
      if (STAMP[i] === stamp && g >= G[i]) continue;
      STAMP[i] = stamp; G[i] = g; FROM[i] = c;
      heap.push(g + h(x, y), i);
    }
  }
  if (STAMP[goal] !== stamp) return null;
  const path = [];
  for (let i = goal; i !== s && i >= 0; i = FROM[i]) path.push({ x: (i % N) + 0.5, y: ((i / N) | 0) + 0.5 });
  path.reverse();
  path[path.length - 1] = { x: bx, y: by };
  return path;
}

/** Yolu izleyip anlık yön üretir; görünür en uzak noktaya kestirme yapar. */
export class PathFollower {
  path = null; goal = null; version = -1; age = 0;
  steer(map, zone, f, gx, gy, dt) {
    this.age += dt;
    const moved = !this.goal || Math.hypot(this.goal.x - gx, this.goal.y - gy) > 1.2;
    if (moved || this.age > 1.4 || this.version !== map.version) {
      this.goal = { x: gx, y: gy };
      this.version = map.version;
      this.age = 0;
      this.path = lineClear(map, f.x, f.y, gx, gy, 'move', 0.4) && zone.contains(f.x, f.y) ? [{ x: gx, y: gy }] : findPath(map, zone, f.x, f.y, gx, gy);
    }
    if (!this.path?.length) return { x: 0, y: 0, done: true };
    while (this.path.length > 1 && lineClear(map, f.x, f.y, this.path[1].x, this.path[1].y, 'move', 0.4)) this.path.shift();
    const p = this.path[0], d = Math.hypot(p.x - f.x, p.y - f.y);
    if (d < 0.35) {
      if (this.path.length === 1) return { x: 0, y: 0, done: true };
      this.path.shift();
    }
    return { x: (p.x - f.x) / (d || 1), y: (p.y - f.y) / (d || 1), done: false };
  }
}
