// Görüntü yöneticisi: tek WebGL bağlamı, menü ve maç sahneleri, kamera, kalite.
import * as THREE from 'three';
import { damp } from '../core/math.js';
import { CRATE_HP, RUIN_HP } from '../core/constants.js';
import { T } from '../map/tiles.js';
import { AimGuide } from './aimGuide.js';
import { Effects } from './effects.js';
import { FighterView, MinionView } from './fighterView.js';
import { MapView, PAL } from './mapView.js';
import { MenuScene } from './menuScene.js';
import { Overlay } from './overlay.js';
import { ZoneFog } from './zoneFog.js';

const QUALITY = {
  low: { pr: 1, shadow: 0, fog: 1, density: 0.5 },
  medium: { pr: 1.25, shadow: 1024, fog: 2, density: 0.8 },
  high: { pr: 2, shadow: 2048, fog: 3, density: 1 },
};

export class GameRenderer {
  constructor(canvas, overlayCanvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.overlay = new Overlay(overlayCanvas);
    this.menu = new MenuScene();
    this.match = null;
    this.t = 0;
    this.setQuality('high');
    addEventListener('resize', () => this.resize());
  }
  setQuality(q, auto = false) {
    this.auto = auto;
    this.q = QUALITY[q] ?? QUALITY.high;
    this.scale = 1;
    this.gl.shadowMap.enabled = this.q.shadow > 0;
    this.slow = 0;
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1;
    this.w = w; this.h = h;
    this.gl.setPixelRatio(Math.min(dpr, this.q.pr) * this.scale);
    this.gl.setSize(w, h, false);
    this.overlay.resize(w, h, Math.min(dpr, 2));
    this.menu.resize(w, h);
    if (this.match) this.#fitCamera();
  }

  startMatch(session) {
    this.endMatch();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PAL.haze);
    scene.fog = new THREE.Fog(PAL.haze, 30, 52);
    scene.add(new THREE.HemisphereLight('#eef8ff', '#7d8f80', 1.75));
    const sun = new THREE.DirectionalLight('#ffe9c4', 2.5);
    sun.castShadow = this.q.shadow > 0;
    if (sun.castShadow) {
      sun.shadow.mapSize.set(this.q.shadow, this.q.shadow);
      Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 17, bottom: -17, near: 1, far: 60 });
      sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
    }
    scene.add(sun, sun.target);
    const cam = new THREE.PerspectiveCamera(36, 1, 1, 90);
    const m = (this.match = {
      session, scene, cam, sun, map: new MapView(session.map), zone: new ZoneFog(this.q.fog), fx: new Effects(scene, this.q.density),
      aim: new AimGuide(), fighters: new Map(), minions: new Map(), tileHp: new Map(), shake: 0, focus: new THREE.Vector2(), look: new THREE.Vector2(), started: false,
    });
    scene.add(m.map.group, m.zone.group, m.aim.group);
    for (const f of session.fighters) m.fighters.set(f.id, new FighterView(f, scene));
    this.#fitCamera();
  }
  endMatch() {
    const m = this.match;
    if (!m) return;
    m.map.dispose(); m.zone.dispose(); m.fx.dispose(); m.aim.dispose();
    for (const v of m.fighters.values()) v.dispose();
    for (const v of m.minions.values()) v.dispose();
    m.sun.shadow.map?.dispose();
    this.match = null;
    this.overlay.clear();
  }
  #fitCamera() {
    const { cam } = this.match, a = this.w / this.h;
    cam.aspect = a;
    // Dar ekranlarda uzaklaşarak yatay görüşü koru.
    this.match.dist = a >= 1.5 ? 24 : a >= 1 ? 24 + (1.5 - a) * 8 : 29;
    cam.updateProjectionMatrix();
  }

  /** Ekran noktasını zemin düzlemine izdüşürür (fare nişanı). */
  screenToGround(sx, sy) {
    if (!this.match?.started) return null; // kamera henüz konumlanmadı
    const { cam } = this.match, v = new THREE.Vector3((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(cam).sub(cam.position);
    const k = (0.5 - cam.position.y) / v.y;
    return { x: cam.position.x + v.x * k, y: cam.position.z + v.z * k };
  }
  shake(v) { if (this.match) this.match.shake = Math.min(1, Math.max(this.match.shake, v)); }

  /** Olayları görselleştirir. */
  event(e, s) {
    const m = this.match, f = s.byId(e.id);
    if (!m) return;
    const seen = !f || s.visible(f);
    if (e.e === 'tilebreak') { m.map.breakTile(e.i); m.tileHp.delete(e.i); }
    if (e.e === 'tilehit') {
      const crate = s.map.tiles[e.i] === T.CRATE;
      m.map.hitTile(e.i);
      m.tileHp.set(e.i, { x: e.x, y: e.y, h: e.h, max: crate ? CRATE_HP : RUIN_HP, crate, t: 1.6 });
    }
    if (e.e === 'shoot') { e.aim = f?.aim ?? m.minions.get(e.id)?.lastAim ?? 0; m.fighters.get(e.id)?.onShoot(); }
    if (e.e === 'death') e.color = f?.def.color;
    if (!seen && ['heal', 'superready', 'dash', 'cube'].includes(e.e)) return;
    const me = s.focus;
    if (e.e === 'hit') {
      m.fighters.get(e.id)?.onHit(e.d);
      if (seen) {
        if (e.id === me?.id) { this.overlay.number(e, 'take'); this.shake(Math.min(0.5, 0.12 + e.a / 4500) * (e.d ? 0.3 : 1)); }
        else if (e.s === me?.id) this.overlay.number(e, e.d ? 'dot' : 'deal');
      }
    }
    if (e.e === 'heal' && e.id === me?.id) this.overlay.number(e, 'heal');
    if (e.x === undefined) return; // 'go', 'zone', 'over' konumsuzdur
    const d = me ? Math.hypot(e.x - me.rx, e.y - me.ry) : 0;
    if (d > 26) return;
    this.shake(m.fx.event(e) * Math.max(0, 1 - d / 15));
  }

  /** aim: { angle, dist, isSuper, strong } | null */
  render(dt, aim) {
    this.t += dt;
    this.#adapt(dt);
    const m = this.match;
    if (!m) {
      this.menu.update(this.t, dt);
      this.gl.render(this.menu.scene, this.menu.cam);
      return;
    }
    const s = m.session, me = s.focus, { cam } = m;
    if (me) {
      const lx = aim ? Math.cos(aim.angle) * Math.min(aim.dist, 8) * 0.13 : 0, ly = aim ? Math.sin(aim.angle) * Math.min(aim.dist, 8) * 0.13 : 0;
      const k = m.started ? damp(4, dt) : 1;
      m.look.x += (lx - m.look.x) * k; m.look.y += (ly - m.look.y) * k;
      const fk = m.started ? damp(s.me?.alive ? 14 : 4, dt) : 1;
      m.focus.x += (me.rx - m.focus.x) * fk; m.focus.y += (me.ry - m.focus.y) * fk;
      m.started = true;
    }
    m.shake = Math.max(0, m.shake - dt * 1.9);
    const q = m.shake * m.shake * (this.noShake ? 0 : 1), t = this.t;
    const sx = q * 0.75 * Math.sin(t * 61), sy = q * 0.75 * Math.sin(t * 53 + 2);
    // Geri sayımda kamera uzaktan yaklaşır.
    const intro = s.t < 0 ? 1 + Math.min(1, -s.t / 3) ** 2 * 0.45 : 1, D = m.dist * intro;
    const cx = m.focus.x + m.look.x + sx, cz = m.focus.y + m.look.y + sy;
    cam.position.set(cx, D * 0.835, cz + D * 0.55);
    cam.lookAt(cx, 0, cz);
    cam.updateMatrixWorld();
    m.sun.position.set(cx - 9, 20, cz + 6);
    m.sun.target.position.set(cx, 0, cz);

    m.map.update(this.t, dt, me);
    m.zone.update(this.t, s.zone);
    m.fx.update(this.t, dt, s, cam, me?.id);
    for (const f of s.fighters) m.fighters.get(f.id).update(f, this.t, dt, s.visible(f), f === me, m.fx.discs);
    const live = new Set();
    for (const n of s.minions) {
      live.add(n.id);
      if (!m.minions.has(n.id)) m.minions.set(n.id, new MinionView(n, m.scene));
      const v = m.minions.get(n.id);
      v.lastAim = n.aim;
      v.update(n, this.t, dt, m.fx.discs, n.ownerId === me?.id);
    }
    for (const [id, v] of m.minions) if (!live.has(id)) { v.dispose(); m.minions.delete(id); }
    m.fx.commit();
    m.aim.group.visible = !!aim && !!s.me?.alive && s.t >= 0;
    if (m.aim.group.visible) m.aim.update(s.me, aim.angle, aim.dist, aim.isSuper, aim.strong);
    this.gl.render(m.scene, cam);
    this.overlay.draw(s, cam, dt, me, (f) => s.visible(f), m.tileHp);
  }

  /** Otomatik kalite: sürekli düşük FPS'te çözünürlüğü kademeli azaltır. */
  #adapt(dt) {
    // İlk saniyelerdeki gölgelendirici derleme takılmaları sayılmaz.
    this.warm = this.match ? (this.warm ?? 0) + dt : 0;
    if (!this.auto || document.hidden || dt >= 0.1 || this.warm < 5) return;
    this.slow = dt > 1 / 45 ? this.slow + dt : Math.max(0, this.slow - dt * 0.7);
    if (this.slow > 1.5 && this.scale > 0.55) { this.scale -= 0.15; this.slow = 0; this.resize(); }
  }
}
