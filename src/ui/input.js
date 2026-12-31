// Girdi: masaüstü (WASD + fare) ve dokunmatik çift joystick tek biçime indirgenir.
import { clamp } from '../core/math.js';
import { h, icon } from './dom.js';

const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const STICK = 56;

export class Input {
  touch = matchMedia('(pointer: coarse)').matches;
  active = false;
  constructor() {
    this.keys = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, fire: false };
    this.edge = { fire: false, super: false, util: false };
    this.superHeld = false;
    this.aim = 0; this.dist = 4;
    addEventListener('keydown', (e) => {
      if (!this.active || e.repeat || e.target.matches?.('input')) return;
      if (KEYS[e.code] || e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'ShiftLeft') this.edge.util = true;
      if (e.code === 'KeyQ') this.superHeld = true;
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'KeyQ') this.#releaseSuper(); });
    addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    addEventListener('mousedown', (e) => {
      if (!this.active || this.touch || e.target.closest('button,.panel')) return;
      if (e.button === 0) { this.mouse.fire = true; this.edge.fire = true; }
      if (e.button === 2) this.superHeld = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.fire = false; if (e.button === 2) this.#releaseSuper(); });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('blur', () => this.reset());
    // Dokunma ilk kez gelirse arayüzü dokunmatiğe geçir (hibrit cihazlar).
    addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; this.onTouchMode?.(); } }, { passive: true });
  }
  reset() { this.keys.clear(); this.mouse.fire = false; this.superHeld = false; this.edge = { fire: false, super: false, util: false }; for (const s of this.sticks ?? []) s.cancel(); }
  #releaseSuper() { if (this.active && this.superHeld) this.edge.super = true; this.superHeld = false; }

  /** Dokunmatik kontrolleri HUD'a kurar. */
  mountTouch(root) {
    const make = (cls, ic, dynamic) => {
      const knob = h('i'), el = h(`div.stick.${cls}`, {}, knob, ic && icon(ic));
      const zone = dynamic ? h('div.stick-zone', {}, el) : el;
      const st = { el, x: 0, y: 0, on: false, id: null, moved: false, cancel() { st.on = false; st.id = null; st.x = st.y = 0; knob.style.transform = ''; el.classList.remove('on'); } };
      let cx = 0, cy = 0;
      zone.addEventListener('pointerdown', (e) => {
        if (st.on) return;
        e.preventDefault();
        zone.setPointerCapture(e.pointerId);
        if (dynamic) { const r = zone.getBoundingClientRect(); el.style.left = `${e.clientX - r.left}px`; el.style.top = `${e.clientY - r.top}px`; cx = e.clientX; cy = e.clientY; } else { const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
        st.on = true; st.id = e.pointerId; st.moved = false; el.classList.add('on');
      });
      zone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== st.id) return;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const l = Math.hypot(dx, dy);
        if (l > STICK) { dx *= STICK / l; dy *= STICK / l; }
        st.x = dx / STICK; st.y = dy / STICK;
        if (l > 12) st.moved = true;
        knob.style.transform = `translate(${dx}px,${dy}px)`;
      });
      zone.addEventListener('pointerup', (e) => { if (e.pointerId === st.id) { st.release?.(); st.cancel(); } });
      zone.addEventListener('pointercancel', (e) => { if (e.pointerId === st.id) st.cancel(); });
      root.append(zone);
      return st;
    };
    const move = make('move', null, true), fire = make('fire', null), sup = make('super', 'star');
    // Bırakınca ateş eder; hiç sürüklenmediyse en yakın hedefe otomatik nişan alır.
    const release = (st, key) => () => {
      const pull = Math.hypot(st.x, st.y);
      if (st.moved && pull < 0.25) return; // merkeze geri çekmek iptaldir
      if (!st.moved) { const a = this.autoAim?.(key === 'super'); if (a) { this.aim = a.angle; this.dist = a.dist; } }
      this.edge[key] = true;
    };
    fire.release = release(fire, 'fire');
    sup.release = release(sup, 'super');
    this.sticks = [move, fire, sup];
    return { superEl: sup.el };
  }

  /** me: dövüşçü, toGround: ekran->zemin, rangeOf(isSuper): menzil. */
  read(me, toGround, rangeOf) {
    let mx = 0, my = 0, guide = null;
    const charged = me?.superCharge >= 1;
    for (const k of this.keys) if (KEYS[k]) { mx += KEYS[k][0]; my += KEYS[k][1]; }
    if (this.touch && this.sticks) {
      const [mv, fr, sp] = this.sticks;
      if (mv.on) { mx = mv.x; my = mv.y; }
      const st = sp.on && charged ? sp : fr;
      if (st.on && st.moved && Math.hypot(st.x, st.y) >= 0.25) {
        this.aim = Math.atan2(st.y, st.x);
        this.dist = clamp((Math.hypot(st.x, st.y) - 0.1) / 0.9, 0.1, 1) * (rangeOf(st === sp) || 4);
        guide = { angle: this.aim, dist: this.dist, isSuper: st === sp, strong: true };
      } else if (!fr.on && Math.hypot(mx, my) > 0.2 && !this.edge.fire && !this.edge.super) this.aim = Math.atan2(my, mx);
    } else if (me) {
      const g = toGround(this.mouse.x, this.mouse.y);
      if (g) { this.aim = Math.atan2(g.y - me.ry, g.x - me.rx); this.dist = Math.hypot(g.x - me.rx, g.y - me.ry); }
      guide = { angle: this.aim, dist: this.dist, isSuper: this.superHeld && charged, strong: this.mouse.fire || (this.superHeld && charged) };
    }
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    const out = { mx, my, aim: this.aim, dist: this.dist, fire: this.edge.fire || (!this.touch && this.mouse.fire), super: this.edge.super, util: this.edge.util, guide };
    this.edge = { fire: false, super: false, util: false };
    return out;
  }
}
