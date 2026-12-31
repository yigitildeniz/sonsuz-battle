// Dövüşçü ve yardımcıların sahnedeki temsili: poz, saydamlık, kalkan, donma.
import * as THREE from 'three';
import { damp, lerpAngle } from '../core/math.js';
import { buildMinion, buildModel } from './models.js';

const bubbleGeo = new THREE.SphereGeometry(0.95, 20, 14);
const iceGeo = new THREE.IcosahedronGeometry(0.92, 0).scale(0.95, 1.15, 0.95);

export class FighterView {
  constructor(f, scene) {
    this.model = buildModel(f.charId);
    this.scene = scene;
    this.flash = 0; this.pop = 0; this.op = 1; this.dead = 0; this.turn = f.aim;
    this.bubble = new THREE.Mesh(bubbleGeo, new THREE.MeshBasicMaterial({ color: '#8fe3ff', transparent: true, opacity: 0.3, depthWrite: false }));
    this.ice = new THREE.Mesh(iceGeo, new THREE.MeshBasicMaterial({ color: '#c4f2ff', transparent: true, opacity: 0.55, depthWrite: false }));
    this.bubble.position.y = this.ice.position.y = 0.75;
    this.bubble.renderOrder = this.ice.renderOrder = 6;
    this.model.root.add(this.bubble, this.ice);
    scene.add(this.model.root);
  }
  onShoot() { this.model.recoil = 1; }
  onHit(dot) { this.flash = dot ? 0.35 : 1; if (!dot) this.pop = 1; }

  update(f, t, dt, visible, isMe, discs) {
    const { root } = this.model;
    // Ölümde kısa bir büzülme, sonra kaybolma.
    this.dead = f.alive ? 0 : Math.min(1, this.dead + dt * 4);
    root.visible = (visible || isMe) && this.dead < 1;
    if (!root.visible) { this.op = 0.2; return; }
    this.turn = lerpAngle(this.turn, f.aim, damp(isMe ? 28 : 16, dt));
    root.position.set(f.rx, f.z ?? 0, f.ry);
    root.rotation.y = Math.PI / 2 - this.turn;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.pop = Math.max(0, this.pop - dt * 7);
    const grow = 1 + Math.min(f.cubes, 10) * 0.018, s = grow * (1 - this.dead), p = this.pop * 0.1;
    root.scale.set(s * (1 + p), s * (1 - p), s * (1 + p));
    this.model.pose(t + f.id * 3, dt, f.alive ? Math.hypot(f.vx, f.vy) : 0);
    this.model.setFlash(this.flash * 0.85, f.poisonT > 0 ? 0x9dff6e : 0xffffff);
    const want = f.invisT > 0 ? 0.35 : f.inBush ? 0.62 : 1;
    this.op += (want - this.op) * damp(12, dt);
    this.model.setOpacity(this.op);
    this.bubble.visible = f.shieldT > 0;
    if (this.bubble.visible) this.bubble.scale.setScalar(1 + Math.sin(t * 9) * 0.03);
    this.ice.visible = f.stunT > 0.05;
    if (f.alive) {
      discs.flat(f.rx, f.ry, 0.05, 0.62 * grow, isMe ? '#3dd9ff' : '#ff4d42', f.invisT > 0 ? 0.35 : 0.9, 3);
      if (isMe && f.superCharge >= 1) discs.flat(f.rx, f.ry, 0.048, 0.95 + Math.sin(t * 6) * 0.06, '#ffd23f', 0.75, 1, 0.35);
    }
  }
  dispose() { this.scene.remove(this.model.root); this.model.dispose(); this.bubble.material.dispose(); this.ice.material.dispose(); }
}

export class MinionView {
  constructor(m, scene) { this.v = buildMinion(m.kind); this.kind = m.kind; this.scene = scene; this.age = 0; scene.add(this.v.root); }
  update(m, t, dt, discs, mine) {
    this.age += dt;
    const { root, top, wings } = this.v, s = Math.min(1, this.age * 5);
    root.scale.setScalar(s);
    root.position.set(m.rx, this.kind === 'raven' ? 1.25 + Math.sin(t * 5 + m.id) * 0.12 : 0, m.ry);
    top.rotation.y = lerpAngle(top.rotation.y, Math.PI / 2 - m.aim, damp(12, dt));
    wings.forEach((w, i) => { w.rotation.z = Math.sin(t * 19 + m.id) * 0.75 * (i ? -1 : 1); });
    discs.flat(m.rx, m.ry, 0.05, this.kind === 'raven' ? 0.36 : 0.62, mine ? '#3dd9ff' : '#ff4d42', 0.7, 3);
  }
  dispose() { this.scene.remove(this.v.root); this.v.mat.dispose(); }
}
