// Ana menü sahnesi: sisin ortasında tek başına duran karakter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp, makeRng } from '../core/math.js';
import { buildModel } from './models.js';
import { MapView } from './mapView.js';
import { toon } from './toon.js';

export class MenuScene {
  constructor() {
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color('#9fb4ba');
    s.fog = new THREE.Fog('#9fb4ba', 7, 30);
    s.add(new THREE.HemisphereLight('#e8f6ff', '#6d7f78', 1.9));
    const sun = new THREE.DirectionalLight('#ffe6bd', 2.6);
    sun.position.set(-5, 8, 5); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
    s.add(sun);
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 80);

    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8fa395' }));
    ground.receiveShadow = true;
    s.add(ground);
    const tone = (g, c) => { g = g.toNonIndexed(); const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const plinth = new THREE.Mesh(mergeGeometries([tone(new THREE.CylinderGeometry(1.45, 1.6, 0.26, 40).translate(0, 0.13, 0), '#d9d3c1'), tone(new THREE.CylinderGeometry(1.8, 1.95, 0.14, 40).translate(0, 0.07, 0), '#b9b6a8')]), toon());
    plinth.receiveShadow = plinth.castShadow = true;
    s.add(plinth);

    const rng = makeRng(11), geo = MapView.pillarGeo(), mat = toon();
    for (const [x, z, h, tilt] of [[-4.6, -3.5, 2.3, 0.03], [4.4, -5, 2.9, -0.05], [-8, -9, 3.4, 0], [8.6, -10, 2.2, 0.12], [-2.4, -12, 3, 0], [3, -16, 3.6, 0], [-13, -15, 4, 0.04], [14, -18, 4, 0]]) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, 0, z); m.scale.set(1.25, h * 0.9, 1.25); m.rotation.set(0, rng() * 3, tilt); m.castShadow = true;
      s.add(m);
    }
    const rock = new THREE.IcosahedronGeometry(1, 0), rmat = new THREE.MeshLambertMaterial({ color: '#66788c', flatShading: true });
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(rock, rmat), a = rng.range(-2.9, -0.25), d = rng.range(5, 18);
      m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); m.scale.set(rng.range(0.3, 1.1), rng.range(0.3, 0.9), rng.range(0.3, 1)); m.rotation.y = rng() * 6;
      s.add(m);
    }
    // Süzülen sis şeritleri
    this.mist = [];
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(235,245,246,.5)'); g.addColorStop(1, 'rgba(235,245,246,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.6 }));
      m.scale.set(rng.range(7, 13), rng.range(1.6, 3), 1); m.position.set(rng.range(-12, 12), rng.range(0.2, 1.3), rng.range(-10, -1.5)); m.userData.v = rng.range(0.12, 0.4);
      s.add(m); this.mist.push(m);
    }
    this.spin = 0; this.spinV = 0; this.pop = 1; this.offset = 0; this.offsetNow = 0;
  }
  setCharacter(id) {
    if (this.charId === id) return;
    this.charId = id;
    if (this.model) { this.scene.remove(this.model.root); this.model.dispose(); }
    this.model = id ? buildModel(id) : null;
    if (this.model) { this.model.root.position.y = 0.26; this.scene.add(this.model.root); this.pop = 0; }
  }
  drag(dx) { this.spin += dx * 0.011; this.spinV = 0; }
  resize(w, h) {
    this.w = w; this.h = h;
    this.cam.aspect = w / h;
    this.narrow = w / h < 0.95;
    this.cam.updateProjectionMatrix();
  }
  update(t, dt) {
    for (const m of this.mist) { m.position.x += m.userData.v * dt; if (m.position.x > 14) m.position.x = -14; }
    this.offsetNow += (this.offset - this.offsetNow) * damp(6, dt);
    const d = this.narrow ? 11 : 6.6;
    this.cam.position.set(Math.sin(t * 0.12) * 0.25, 1.75, d);
    this.cam.lookAt(0, this.narrow ? -0.35 : 0.98, 0);
    if (this.offsetNow) this.cam.setViewOffset(this.w, this.h, -this.offsetNow * this.w, 0, this.w, this.h);
    if (!this.model) return;
    this.pop = Math.min(1, this.pop + dt * 3);
    const q = this.pop, s = 1.12 * (q < 1 ? 1 + Math.sin(q * Math.PI * 2.2) * (1 - q) * 0.5 : 1) * Math.min(1, q * 4);
    this.model.root.scale.setScalar(s);
    this.model.root.rotation.y = this.spin + Math.sin(t * 0.5) * 0.18;
    this.model.pose(t, dt, 0);
  }
}
