// Mermi görselleri, parçacıklar, izler ve olay->efekt eşlemesi.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { T } from '../map/tiles.js';
import { DISC_FRAG, GLOW_FRAG, QuadPool, STREAK_FRAG } from './quads.js';
import { PAL } from './mapView.js';

const H = 0.62; // mermi yüksekliği
const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n).rotateX(Math.PI / 2);
const LOOKS = {
  arrow: { geo: () => new THREE.ConeGeometry(0.1, 0.62, 5).rotateX(Math.PI / 2), color: '#eafff6', trail: 1.9, tc: '#7ff0cf', glow: 0.5 },
  ray: { geo: () => cyl(0.16, 0.3, 1.5, 8), color: '#f4fff9', trail: 5, tc: '#6df5c8', glow: 2.2, w: 0.75 },
  dagger: { geo: () => new THREE.ConeGeometry(0.12, 0.5, 4).rotateX(Math.PI / 2).scale(1, 0.4, 1), color: '#e8e4ff', trail: 1, tc: '#a48bff', glow: 0.5, spin: 14 },
  petal: { geo: () => new THREE.SphereGeometry(0.25, 10, 8).scale(1, 0.7, 1.25), color: '#ff7fb0', trail: 1.2, tc: '#ffc0d8', glow: 0.9 },
  nut: { geo: () => new THREE.TorusGeometry(0.17, 0.08, 6, 6).rotateX(Math.PI / 2), color: '#f0b64c', trail: 0.9, tc: '#ffe2a0', glow: 0.5, spin: 16 },
  ice: { geo: () => new THREE.OctahedronGeometry(0.18).scale(0.7, 0.7, 1.7), color: '#c9f4ff', trail: 0.9, tc: '#8fdcff', glow: 0.55 },
  bolt: { geo: () => new THREE.OctahedronGeometry(0.2).scale(0.9, 0.9, 1.5), color: '#fff6b0', trail: 1.8, tc: '#ffdf3a', glow: 1.1, zap: true },
  pellet: { geo: () => new THREE.SphereGeometry(0.13, 8, 6), color: '#ffcf87', trail: 0.8, tc: '#ff9a4d', glow: 0.45 },
  cannon: { geo: () => new THREE.SphereGeometry(0.24, 10, 8), color: '#4a3b40', trail: 1.6, tc: '#ff7a3d', glow: 0.9 },
  feather: { geo: () => new THREE.ConeGeometry(0.12, 0.62, 4).rotateX(Math.PI / 2).scale(1, 0.3, 1), color: '#5b6a99', trail: 1.1, tc: '#9dff6e', glow: 0.5 },
  spark: { geo: () => new THREE.SphereGeometry(0.13, 8, 6), color: '#c4f7ff', trail: 1, tc: '#5fe0f5', glow: 0.6 },
  wave: { geo: () => new RoundedBoxGeometry(1.35, 0.42, 0.34, 1, 0.1), color: '#a4b2bf', trail: 1.5, tc: '#ffcf80', glow: 1.4, w: 1.3, low: true },
  ember: { geo: () => new THREE.IcosahedronGeometry(0.27, 0), color: '#ff8b2b', trail: 0, tc: '#ffb347', glow: 1.2 },
  meteor: { geo: () => new THREE.IcosahedronGeometry(0.46, 0), color: '#6a4038', trail: 0, tc: '#ff7a2e', glow: 2.2 },
};
const FIRE = ['#ffd257', '#ff8a2b', '#ff5a36', '#6b4a4a'];
const pick = (a) => a[(Math.random() * a.length) | 0];

export class Effects {
  constructor(scene, density = 1) {
    this.density = density;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.discs = new QuadPool(220, DISC_FRAG, { order: 2 });
    this.streaks = new QuadPool(420, STREAK_FRAG, { order: 8 });
    this.glows = new QuadPool(320, GLOW_FRAG, { order: 9 });
    this.group.add(this.discs.mesh, this.streaks.mesh, this.glows.mesh);

    this.looks = {};
    for (const [k, l] of Object.entries(LOOKS)) {
      const m = new THREE.InstancedMesh(l.geo(), new THREE.MeshBasicMaterial({ color: l.color }), 70);
      m.frustumCulled = false; m.count = 0;
      this.group.add(m);
      this.looks[k] = { ...l, mesh: m };
    }
    const cap = 700;
    this.cap = cap;
    this.pmesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial(), cap);
    this.pmesh.frustumCulled = false;
    this.pmesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.group.add(this.pmesh);
    this.cubeMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.3).scale(0.85, 1.1, 0.85), new THREE.MeshLambertMaterial({ color: '#c9ff5e', emissive: '#6fbf1f' }), 60);
    this.cubeMesh.frustumCulled = false;
    this.cubeMesh.castShadow = true;
    this.group.add(this.cubeMesh);

    this.parts = [];
    this.fades = []; // kısa ömürlü parıltı/halka/şerit
    this.o = new THREE.Object3D();
    this.c = new THREE.Color();
  }

  burst(x, h, y, { n = 8, color = '#fff', speed = 4, life = 0.45, size = 0.16, up = 3, grav = 12, drag = 2, spread = 0.1 } = {}) {
    n = Math.max(1, Math.round(n * this.density));
    for (let i = 0; i < n && this.parts.length < this.cap; i++) {
      const a = Math.random() * 6.283, s = speed * (0.35 + Math.random() * 0.8);
      this.parts.push({
        x: x + (Math.random() - 0.5) * spread, h, y: y + (Math.random() - 0.5) * spread, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vh: up * (0.4 + Math.random() * 0.8),
        t: 0, life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.8), grav, drag, c: Array.isArray(color) ? pick(color) : color, r: a,
      });
    }
  }
  glow(x, h, y, color, size, life = 0.18, alpha = 0.95) { this.fades.push({ k: 'g', x, h, y, color, size, life, t: 0, alpha }); }
  ring(x, y, r, color, life = 0.45, alpha = 1) { this.fades.push({ k: 'r', x, y, r, color, life, t: 0, alpha }); }
  zap(ax, ah, ay, bx, bh, by, color, life = 0.2, width = 0.22) {
    const n = 5; let px = ax, ph = ah, py = ay;
    for (let i = 1; i <= n; i++) {
      const k = i / n, j = i < n ? 0.5 : 0;
      const x = ax + (bx - ax) * k + (Math.random() - 0.5) * j, h = ah + (bh - ah) * k + (Math.random() - 0.5) * j * 0.6, y = ay + (by - ay) * k + (Math.random() - 0.5) * j;
      this.fades.push({ k: 's', ax: px, ah: ph, ay: py, bx: x, bh: h, by: y, color, width, life, t: 0, alpha: 1 });
      px = x; ph = h; py = y;
    }
  }

  /** Simülasyon olayını görsele çevirir. Sarsıntı şiddetini döndürür. */
  event(e) {
    switch (e.e) {
      case 'shoot': {
        const l = this.looks[e.l] ?? this.looks.ember;
        const a = e.aim ?? 0, x = e.x + Math.cos(a) * 0.7, y = e.y + Math.sin(a) * 0.7;
        this.glow(x, H, y, e.c ? '#ff6fae' : l.tc, e.c ? 1.9 : 1.25, 0.11);
        this.burst(x, H, y, { n: 3, color: l.tc, speed: 3, life: 0.22, size: 0.12, up: 1.2 });
        return 0;
      }
      case 'hit':
        this.burst(e.x, 0.75, e.y, e.d ? { n: 2, color: '#b58cff', speed: 1.5, size: 0.12 } : { n: 7, color: ['#fff', '#ffe08a', '#ff7d5c'], speed: 5, size: 0.15 });
        if (!e.d) this.glow(e.x, 0.8, e.y, '#fff2c4', 1.3, 0.1);
        return 0;
      case 'fizz': { const l = this.looks[e.l]; this.burst(e.x, H, e.y, { n: 4, color: l?.tc ?? '#fff', speed: 2.4, life: 0.25, size: 0.11, up: 1.6 }); return 0; }
      case 'bounce': this.glow(e.x, H, e.y, '#ffe2a0', 0.9, 0.1); this.burst(e.x, H, e.y, { n: 3, color: '#ffe2a0', speed: 3, life: 0.2, size: 0.1 }); return 0;
      case 'boom':
        this.glow(e.x, 0.6, e.y, '#ffb347', e.r * 3.4, 0.24); this.ring(e.x, e.y, e.r * 1.15, '#ffd98f', 0.35);
        this.burst(e.x, 0.3, e.y, { n: e.l === 'meteor' ? 20 : 14, color: FIRE, speed: 6.5, size: 0.3, life: 0.5, up: 4 });
        return e.l === 'meteor' ? 0.4 : 0.2;
      case 'slam':
        this.ring(e.x, e.y, e.r * 1.25, '#fff0c9', 0.5); this.ring(e.x, e.y, e.r * 0.8, '#ffb547', 0.35);
        this.burst(e.x, 0.2, e.y, { n: 26, color: ['#8d9cab', '#64748a', '#c9c3b2'], speed: 8, size: 0.32, life: 0.65, up: 5 });
        return 0.85;
      case 'nova':
        this.ring(e.x, e.y, e.r, '#e3fbff', 0.5); this.ring(e.x, e.y, e.r * 0.75, '#69c6f5', 0.4); this.glow(e.x, 0.5, e.y, '#bff1ff', e.r * 2.4, 0.3);
        this.burst(e.x, 0.5, e.y, { n: 28, color: ['#fff', '#bff1ff', '#69c6f5'], speed: 11, size: 0.22, life: 0.5, up: 2.5 });
        return 0.5;
      case 'blink':
        for (const [x, y] of [[e.x, e.y], [e.tx, e.ty]]) { this.ring(x, y, 1.8, '#a48bff', 0.4); this.burst(x, 0.6, y, { n: 14, color: ['#5a45c4', '#ff6fae', '#241f3d'], speed: 5, size: 0.26, up: 2, grav: 2 }); }
        this.zap(e.x, 0.6, e.y, e.tx, 0.6, e.ty, '#a48bff', 0.25, 0.4);
        return 0.35;
      case 'arc': this.zap(e.x, 0.8, e.y, e.tx, 0.8, e.ty, '#ffe14d', 0.2, 0.26); return 0;
      case 'strike':
        this.zap(e.x + 0.6, 9, e.y - 1.5, e.x, 0.1, e.y, '#ffe14d', 0.2, 0.45); this.glow(e.x, 0.3, e.y, '#fff3a0', 2, 0.16); this.ring(e.x, e.y, 0.9, '#ffe14d', 0.25);
        return 0.12;
      case 'super': this.ring(e.x, e.y, 1.7, '#ffd23f', 0.45); this.glow(e.x, 0.7, e.y, '#ffd23f', 3, 0.25); this.burst(e.x, 0.5, e.y, { n: 12, color: ['#ffd23f', '#fff'], speed: 5, up: 5, size: 0.17 }); return 0.25;
      case 'superready': this.ring(e.x, e.y, 1.3, '#ffd23f', 0.6); this.burst(e.x, 0.4, e.y, { n: 8, color: '#ffd23f', speed: 2, up: 5, size: 0.14, life: 0.6, grav: 4 }); return 0;
      case 'dash': this.burst(e.x, 0.15, e.y, { n: 10, color: ['#dfe6d6', '#b9c4b4'], speed: 3, up: 1.2, size: 0.28, life: 0.4, grav: 1 }); return 0;
      case 'shield': this.ring(e.x, e.y, 1.3, '#8fe3ff', 0.4); return 0;
      case 'shieldbreak': this.burst(e.x, 0.8, e.y, { n: 14, color: ['#8fe3ff', '#fff'], speed: 6, size: 0.18 }); return 0.15;
      case 'heal': this.burst(e.x, 0.4, e.y, { n: 3, color: '#7dff9b', speed: 0.9, up: 2.6, size: 0.14, life: 0.7, grav: 0, spread: 0.8 }); return 0;
      case 'cube': this.ring(e.x, e.y, 1.1, '#c9ff5e', 0.4); this.burst(e.x, 0.5, e.y, { n: 9, color: ['#c9ff5e', '#f4ffd0'], speed: 2.5, up: 4.5, size: 0.14, life: 0.5 }); return 0;
      case 'tilehit': this.burst(e.x, 0.6, e.y, { n: 4, color: '#d9b08a', speed: 3, size: 0.13 }); return 0;
      case 'tilebreak': {
        const col = e.k === T.CRATE ? ['#9a6236', '#b5773f', '#ffd257'] : e.k === T.RUIN ? [PAL.ruin, '#e0bd97', '#8f6343'] : [PAL.rock, '#8296aa', '#4c5a70'];
        this.burst(e.x, 0.5, e.y, { n: 16, color: col, speed: 5, size: 0.3, life: 0.65, up: 5, spread: 0.6 });
        if (e.k === T.CRATE) this.glow(e.x, 0.6, e.y, '#ffd257', 2.2, 0.2);
        return 0.15;
      }
      case 'miniondeath': this.burst(e.x, 0.6, e.y, { n: 12, color: e.k === 'raven' ? ['#2f3856', '#9dff6e'] : ['#e0a13a', '#6d7f8c', '#ff8a2b'], speed: 4.5, size: 0.22 }); return 0.05;
      case 'death':
        this.ring(e.x, e.y, 2.6, '#ffffff', 0.6); this.glow(e.x, 0.8, e.y, '#ffffff', 4, 0.25);
        this.burst(e.x, 0.7, e.y, { n: 30, color: ['#fff', e.color ?? '#9bb', '#dfe6ea'], speed: 7, size: 0.3, life: 0.8, up: 6 });
        // Yalnız kalan ruh: yavaşça yükselen ışık
        this.burst(e.x, 0.6, e.y, { n: 10, color: '#e8fbff', speed: 0.6, up: 2.2, size: 0.16, life: 1.7, grav: -0.5, spread: 0.6 });
        return 0.45;
      default: return 0;
    }
  }

  /** view: oturum görünümü. meId: dost/düşman renkleri için. */
  update(t, dt, view, cam, meId) {
    const { discs, streaks, glows, o } = this;
    discs.begin(); streaks.begin(); glows.begin();
    const counts = {};
    const place = (look, x, h, y, ry, s = 1, rx = 0) => {
      const l = this.looks[look] ?? this.looks.spark, i = counts[look] ?? 0;
      if (i >= 70) return l;
      o.position.set(x, h, y); o.rotation.set(rx, ry, 0, 'YXZ'); o.scale.setScalar(s); o.updateMatrix();
      l.mesh.setMatrixAt(i, o.matrix);
      counts[look] = i + 1;
      return l;
    };

    if (view) {
      for (const p of view.projectiles) {
        const sp = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / sp, uy = p.vy / sp;
        const l0 = this.looks[p.look] ?? this.looks.spark, h = l0.low ? 0.24 : H;
        const l = place(p.look, p.rx, h, p.ry, l0.spin ? t * l0.spin : Math.atan2(ux, uy));
        const len = Math.min(l.trail, p.travel ?? 9);
        const foe = p.ownerId !== meId;
        discs.flat(p.rx, p.ry, 0.04, 0.34, '#22303a', 0.35, 2);
        if (len > 0.1) streaks.streak(p.rx - ux * len, h, p.ry - uy * len, p.rx, h, p.ry, l.w ?? 0.3, l.tc, 0.85, cam);
        glows.billboard(p.rx, h, p.ry, l.glow * 1.5, foe ? '#ff5a4a' : l.tc, 0.55, cam);
        if (l.zap && Math.random() < 0.5) this.burst(p.rx, h, p.ry, { n: 1, color: '#fff2a0', speed: 2, size: 0.09, life: 0.2, up: 1 });
      }
      for (const l of view.lobs) {
        const k = Math.min(1, l.rt / l.dur), mine = l.ownerId === meId;
        const x = l.sky ? l.tx + (1 - k) * 4 : l.fx + (l.tx - l.fx) * k, y = l.sky ? l.ty - (1 - k) * 3 : l.fy + (l.ty - l.fy) * k;
        const h = l.sky ? (1 - k) * 14 + 0.3 : 0.6 + Math.sin(k * Math.PI) * 3.2;
        place(l.look, x, h, y, t * 9, 1, t * 7);
        glows.billboard(x, h, y, this.looks[l.look].glow * 1.6, '#ff9a3d', 0.7, cam);
        discs.flat(l.tx, l.ty, 0.05, l.r, mine ? '#ffe9b0' : '#ff4a3d', 0.75, 0, k);
        if (Math.random() < 0.7) this.burst(x, h, y, { n: 1, color: FIRE, speed: 0.6, size: 0.24, life: 0.35, up: 0.4, grav: 0 });
      }
      for (const a of view.areas) {
        const col = a.kind === 'garden' ? '#7be08a' : a.kind === 'storm' ? '#ffe14d' : '#ff7a2e';
        const fade = Math.min(1, (a.dur - a.t) * 2, a.t * 5 + 0.2);
        discs.flat(a.rx, a.ry, 0.045, a.r, col, 0.8 * fade, 4, t * 0.25);
        if (Math.random() < dt * 26 * this.density) {
          const q = Math.random() * 6.283, d = Math.sqrt(Math.random()) * a.r, x = a.rx + Math.cos(q) * d, y = a.ry + Math.sin(q) * d;
          if (a.kind === 'garden') this.burst(x, 0.1, y, { n: 1, color: pick(['#ff8fb8', '#ffb3cf', '#a5f0a0']), speed: 0.4, up: 1.6, grav: 0, life: 0.9, size: 0.17 });
          else if (a.kind === 'burn') this.burst(x, 0.1, y, { n: 1, color: FIRE, speed: 0.4, up: 2.4, grav: 0, life: 0.5, size: 0.24 });
          else this.zap(a.rx, 1.4, a.ry, x, 0.2, y, '#ffe14d', 0.12, 0.14);
        }
      }
      let n = 0;
      for (const c of view.cubes) {
        if (n >= 60) break;
        o.position.set(c.rx, 0.5 + Math.sin(t * 3 + c.id) * 0.1, c.ry); o.rotation.set(0, t * 2 + c.id, 0); o.scale.setScalar(1); o.updateMatrix();
        this.cubeMesh.setMatrixAt(n++, o.matrix);
        discs.flat(c.rx, c.ry, 0.04, 0.5, '#c9ff5e', 0.6, 2);
        glows.billboard(c.rx, 0.55, c.ry, 1.5, '#c9ff5e', 0.4, cam);
      }
      this.cubeMesh.count = n;
      this.cubeMesh.instanceMatrix.needsUpdate = true;
    }
    for (const [k, l] of Object.entries(this.looks)) { l.mesh.count = counts[k] ?? 0; l.mesh.visible = l.mesh.count > 0; l.mesh.instanceMatrix.needsUpdate = true; }

    this.fades = this.fades.filter((f) => {
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) return false;
      if (f.k === 'g') glows.billboard(f.x, f.h, f.y, f.size * (0.7 + k * 0.5), f.color, f.alpha * (1 - k), cam);
      else if (f.k === 'r') { const e = 1 - (1 - k) ** 3; discs.flat(f.x, f.y, 0.07, f.r * (0.2 + e * 0.8), f.color, f.alpha, 1, k); }
      else streaks.streak(f.ax, f.ah, f.ay, f.bx, f.bh, f.by, f.width, f.color, 1 - k * k, cam, 1);
      return true;
    });

    let i = 0;
    this.parts = this.parts.filter((p) => {
      p.t += dt;
      if (p.t >= p.life) return false;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy *= dr; p.vh -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt;
      if (p.h < 0.06) { p.h = 0.06; p.vh *= -0.35; }
      const k = p.t / p.life;
      o.position.set(p.x, p.h, p.y); o.rotation.set(p.r + p.t * 5, p.r, 0); o.scale.setScalar(p.size * (1 - k * k)); o.updateMatrix();
      this.pmesh.setMatrixAt(i, o.matrix);
      this.pmesh.setColorAt(i, this.c.set(p.c));
      i++;
      return true;
    });
    this.pmesh.count = i;
    this.pmesh.visible = i > 0;
    this.pmesh.instanceMatrix.needsUpdate = true;
    this.pmesh.instanceColor.needsUpdate = true;
  }
  /** Diskler dövüşçü halkalarını da içerir; hepsi eklendikten sonra çağrılır. */
  commit() { this.discs.end(); this.streaks.end(); this.glows.end(); }

  dispose() {
    this.group.removeFromParent();
    for (const p of [this.discs, this.streaks, this.glows]) p.dispose();
    this.group.traverse((m) => { if (m.isInstancedMesh) { m.geometry.dispose(); m.material.dispose(); m.dispose(); } });
  }
}
