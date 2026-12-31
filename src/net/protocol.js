// Anlık görüntü kodlaması: küçük JSON dizileri. Sunucu encode, istemci decode eder.
import { VIEW_DIST } from '../core/constants.js';

const LOOKS = ['arrow', 'ray', 'dagger', 'petal', 'nut', 'ice', 'bolt', 'pellet', 'cannon', 'feather', 'spark', 'wave', 'ember', 'meteor'];
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const FLAG = { invis: 1, bush: 2, shield: 4, stun: 8, poison: 16, alive: 32 };
const REACH = VIEW_DIST + 4;

/** viewer'ın göremediği düşmanlar pakete hiç girmez (çalı hilesi engeli). */
export function encodeSnapshot(w, viewer, me, ack, events) {
  const near = (x, y, pad = 0) => Math.abs(x - viewer.x) < REACH + pad && Math.abs(y - viewer.y) < REACH + pad;
  const z = w.zone;
  return {
    t: 's', w: r3(w.t), k: ack, st: w.state, v: viewer.id,
    z: [r2(z.x), r2(z.y), r2(z.r), r2(z.nx), r2(z.ny), r2(z.nr), r2(z.timeLeft), z.shrinking ? 1 : 0],
    f: w.fighters.filter((f) => f === me || (f.alive && near(f.x, f.y) && w.canSee(viewer, f))).map((f) => [
      f.id, r2(f.x), r2(f.y), r2(f.z), r2(f.aim), Math.ceil(f.hp), f.maxHp, f.cubes,
      (f.invisT > 0 ? FLAG.invis : 0) | (f.inBush ? FLAG.bush : 0) | (f.shieldT > 0 ? FLAG.shield : 0) | (f.stunT > 0 ? FLAG.stun : 0) | (f.poisonT > 0 ? FLAG.poison : 0) | (f.alive ? FLAG.alive : 0),
      Math.round(f.shieldHp),
    ]),
    me: me && {
      x: r3(me.x), y: r3(me.y), vx: r3(me.vx), vy: r3(me.vy), kx: r3(me.kx), ky: r3(me.ky), dashT: r3(me.dashT), dashX: r3(me.dashX), dashY: r3(me.dashY),
      leap: me.leap && Object.fromEntries(Object.entries(me.leap).map(([k, v]) => [k, r3(v)])),
      stunT: r3(me.stunT), speedMul: r3(me.speedMul), utilCd: r3(me.utilCd), ammo: r2(me.ammo), superCharge: r3(me.superCharge),
    },
    p: w.projectiles.filter((p) => near(p.x, p.y)).map((p) => [p.id, r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), LOOKS.indexOf(p.look), p.owner.id, r2(p.travel)]),
    l: w.lobs.filter((l) => near(l.tx, l.ty, 3)).map((l) => [l.id, r2(l.fx), r2(l.fy), r2(l.tx), r2(l.ty), r2(l.t), r2(l.dur), l.r, LOOKS.indexOf(l.look), l.sky ? 1 : 0, l.owner.id]),
    a: w.areas.filter((a) => near(a.x, a.y, 4)).map((a) => [a.id, r2(a.x), r2(a.y), a.kind, a.r, r2(a.t), a.dur, a.owner.id]),
    m: w.minions.filter((m) => near(m.x, m.y)).map((m) => [m.id, r2(m.x), r2(m.y), r2(m.aim), Math.ceil(m.hp), m.maxHp, m.kind, m.owner.id]),
    c: w.cubes.filter((c) => near(c.x, c.y)).map((c) => [c.id, r2(c.x), r2(c.y)]),
    s: w.fighters.map((f) => [f.alive ? 1 : 0, f.kills, f.rank, Math.round(f.damage), f.cubes]),
    e: events.filter((e) => e.g || near(e.x, e.y)).map((e) => ({ ...e, ...(e.x !== undefined && { x: r2(e.x), y: r2(e.y) }) })),
  };
}

const byId = (list) => new Map(list.map((o) => [o.id, o]));
export function decodeSnapshot(m) {
  const [x, y, r, nx, ny, nr, timeLeft, sh] = m.z;
  return {
    t: m.w, ack: m.k, state: m.st, viewer: m.v, me: m.me, stats: m.s, events: m.e,
    zone: { x, y, r, nx, ny, nr, timeLeft, shrinking: !!sh },
    fighters: byId(m.f.map((f) => ({
      id: f[0], x: f[1], y: f[2], z: f[3], aim: f[4], hp: f[5], maxHp: f[6], cubes: f[7], invisT: f[8] & FLAG.invis, inBush: !!(f[8] & FLAG.bush), shieldT: f[8] & FLAG.shield, stunT: f[8] & FLAG.stun, poisonT: f[8] & FLAG.poison, shieldHp: f[9],
    }))),
    projectiles: byId(m.p.map((p) => ({ id: p[0], x: p[1], y: p[2], vx: p[3], vy: p[4], look: LOOKS[p[5]], ownerId: p[6], travel: p[7] }))),
    lobs: m.l.map((l) => ({ id: l[0], fx: l[1], fy: l[2], tx: l[3], ty: l[4], t: l[5], dur: l[6], r: l[7], look: LOOKS[l[8]], sky: !!l[9], ownerId: l[10] })),
    areas: byId(m.a.map((a) => ({ id: a[0], x: a[1], y: a[2], kind: a[3], r: a[4], t: a[5], dur: a[6], ownerId: a[7] }))),
    minions: byId(m.m.map((n) => ({ id: n[0], x: n[1], y: n[2], aim: n[3], hp: n[4], maxHp: n[5], kind: n[6], ownerId: n[7] }))),
    cubes: byId(m.c.map((c) => ({ id: c[0], x: c[1], y: c[2] }))),
  };
}

const num = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : 0); // NaN/Infinity -> 0
export const encodeInput = (i) => [r2(i.mx), r2(i.my), r3(i.aim), r2(i.dist), (i.fire ? 1 : 0) | (i.super ? 2 : 0) | (i.util ? 4 : 0)];
/** Güvenilmeyen istemci girdisini doğrular. */
export function decodeInput(a) {
  if (!Array.isArray(a)) return null;
  const b = a[4] | 0;
  return { mx: num(a[0], -1, 1), my: num(a[1], -1, 1), aim: num(a[2], -10, 10), dist: num(a[3], 0, 60), fire: !!(b & 1), super: !!(b & 2), util: !!(b & 4) };
}
