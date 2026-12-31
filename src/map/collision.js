import { FIGHTER_R } from '../core/constants.js';
import { clamp } from '../core/math.js';

/** Daireyi katı karolardan dışarı iter; duvar boyunca doğal kayma sağlar. */
export function resolveCircle(map, e, r = FIGHTER_R) {
  e.x = clamp(e.x, r, map.size - r);
  e.y = clamp(e.y, r, map.size - r);
  for (let pass = 0; pass < 2; pass++) {
    const cx = Math.floor(e.x), cy = Math.floor(e.y);
    // Önce kenar komşuları, sonra köşeler: düz duvarda köşeye takılmayı önler.
    for (const [dx, dy] of ORDER) {
      const tx = cx + dx, ty = cy + dy;
      if (!map.blocksMove(tx, ty)) continue;
      const nx = clamp(e.x, tx, tx + 1), ny = clamp(e.y, ty, ty + 1);
      let ox = e.x - nx, oy = e.y - ny;
      const d = Math.hypot(ox, oy);
      if (d >= r) continue;
      if (d < 1e-6) {
        // Merkez karonun içinde: en yakın kenardan çıkar.
        const l = e.x - tx, rr = tx + 1 - e.x, t = e.y - ty, b = ty + 1 - e.y;
        const m = Math.min(l, rr, t, b);
        if (m === l) e.x = tx - r; else if (m === rr) e.x = tx + 1 + r;
        else if (m === t) e.y = ty - r; else e.y = ty + 1 + r;
        continue;
      }
      ox /= d; oy /= d;
      e.x = nx + ox * r;
      e.y = ny + oy * r;
    }
  }
}
const ORDER = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Işın boyunca engel var mı? kind: 'shot' | 'move'. pad ile kalınlık verilir. */
export function lineClear(map, ax, ay, bx, by, kind = 'shot', pad = 0) {
  const d = Math.hypot(bx - ax, by - ay);
  if (d < 0.001) return true;
  const n = Math.ceil(d / 0.22), ux = (bx - ax) / d, uy = (by - ay) / d;
  const test = kind === 'shot' ? (x, y) => map.blocksShot(x, y) : (x, y) => map.blocksMove(x, y);
  for (let i = 1; i <= n; i++) {
    const x = ax + (bx - ax) * (i / n), y = ay + (by - ay) * (i / n);
    if (pad) {
      if (test(Math.floor(x - uy * pad), Math.floor(y + ux * pad))) return false;
      if (test(Math.floor(x + uy * pad), Math.floor(y - ux * pad))) return false;
    } else if (test(Math.floor(x), Math.floor(y))) return false;
  }
  return true;
}

/** (x,y)'ye en yakın yürünebilir nokta. */
export function findFree(map, x, y) {
  x = clamp(x, 0.5, map.size - 0.5);
  y = clamp(y, 0.5, map.size - 0.5);
  const cx = Math.floor(x), cy = Math.floor(y);
  if (!map.blocksMove(cx, cy)) return { x, y };
  let best = null, bd = Infinity;
  for (let r = 1; r < 8 && !best; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (map.blocksMove(cx + dx, cy + dy)) continue;
      const d = Math.hypot(cx + dx + 0.5 - x, cy + dy + 0.5 - y);
      if (d < bd) { bd = d; best = { x: cx + dx + 0.5, y: cy + dy + 0.5 }; }
    }
  }
  return best ?? { x: map.size / 2, y: map.size / 2 };
}
