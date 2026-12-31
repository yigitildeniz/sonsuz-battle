// Nişan göstergesi: saldırının gerçek şeklini (şerit, yelpaze, daire) yere çizer.
import * as THREE from 'three';

export class AimGuide {
  constructor() {
    this.group = new THREE.Group();
    this.mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, depthWrite: false });
    this.edge = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });
    this.key = '';
  }
  #build(shape, a, b) {
    for (const m of [...this.group.children]) { m.geometry.dispose(); m.removeFromParent(); }
    const add = (g, mat) => { const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), mat); m.renderOrder = 3; this.group.add(m); return m; };
    if (shape === 'line') { add(new THREE.PlaneGeometry(a, b).translate(a / 2 + 0.4, 0, 0), this.mat); add(new THREE.PlaneGeometry(0.1, b).translate(a + 0.4, 0, 0), this.edge); }
    if (shape === 'cone') { add(new THREE.CircleGeometry(a, 24, -b / 2, b), this.mat); add(new THREE.RingGeometry(a - 0.1, a, 24, 1, -b / 2, b), this.edge); }
    if (shape === 'ring') { add(new THREE.CircleGeometry(a, 40), this.mat); add(new THREE.RingGeometry(a - 0.1, a, 40), this.edge); }
    if (shape === 'spot') {
      this.spot = [add(new THREE.CircleGeometry(b, 32), this.mat), add(new THREE.RingGeometry(b - 0.1, b, 32), this.edge)];
      add(new THREE.RingGeometry(a - 0.05, a, 56), this.mat);
    }
  }
  dispose() { for (const m of this.group.children) m.geometry.dispose(); this.mat.dispose(); this.edge.dispose(); }
  update(f, aim, dist, isSuper, strong) {
    const d = f.def, s = isSuper ? d.super : d.attack, range = s.range ?? d.range;
    let shape = 'line', a = range, b = (s.r ?? 0.2) * 2 + 0.25;
    if (s.kind === 'bullets' && s.spread > 0.2) { shape = 'cone'; b = s.spread + 0.14; }
    else if (s.kind === 'nova' || s.kind === 'decree' || s.follow) { shape = 'ring'; a = s.r; }
    else if (['lob', 'leap', 'blink', 'area', 'meteors'].includes(s.kind)) { shape = 'spot'; b = s.r + (s.spread ?? 0); }
    else if (s.kind === 'summon') { shape = 'spot'; b = 0.6; }
    const key = `${shape}${a}${b}`;
    if (key !== this.key) { this.key = key; this.#build(shape, a, b); }
    if (shape === 'spot') { const q = Math.min(dist, a); for (const m of this.spot) m.position.x = q; }
    this.group.position.set(f.rx, 0.055, f.ry);
    this.group.rotation.y = -aim;
    const col = isSuper ? '#ffd23f' : '#ffffff';
    this.mat.color.set(col); this.edge.color.set(col);
    this.mat.opacity = strong ? 0.28 : 0.11;
    this.edge.opacity = strong ? 0.7 : 0.28;
  }
}
