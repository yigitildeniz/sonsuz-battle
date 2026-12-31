// Prosedürel, chibi oranlı karakter modelleri. Dış dosya yok; her parça temel
// geometrilerden kurulur ve az çizim çağrısı için gruplar halinde birleştirilir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getCharacter } from '../characters/registry.js';
import { newcomerDress } from './newcomerDress.js';
import { outlineMaterial, toon } from './toon.js';

const PIVOT = { body: [0, 0, 0], armL: [0.4, 0.74, 0], armR: [-0.4, 0.74, 0], legL: [0.17, 0.34, 0], legR: [-0.17, 0.34, 0] };
const sphere = (r, d = 14) => new THREE.SphereGeometry(r, d, Math.round(d * 0.7));
const caps = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n);
const box = (x, y, z, r = 0.05) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.1, y / 2.1, z / 2.1));
const torus = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 20, arc);

class Rig {
  parts = {};
  /** part: body|armL|armR|legL|legR, "+glow" eki ışıklı malzemeye yönlendirir. */
  add(part, geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    g.applyMatrix4(m);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    (this.parts[part] ??= []).push(g);
    return this;
  }
  pair(part, geo, color, p, r = [0, 0, 0], s = 1) {
    this.add(part, geo.clone(), color, p, r, s);
    return this.add(part, geo, color, [-p[0], p[1], p[2]], [r[0], -r[1], -r[2]], s);
  }
  build() {
    const out = {};
    for (const [k, list] of Object.entries(this.parts)) out[k] = mergeGeometries(list);
    return out;
  }
}

const SKIN = { a: '#f2c6a0', b: '#c98d62', c: '#8d5a3b', d: '#e8b48c' };

function eyes(rig, y, z, dx = 0.12, col = '#1d2430') {
  rig.pair('body', sphere(0.078, 10), '#ffffff', [dx, y, z], [0, 0, 0], [0.85, 1.15, 0.5]);
  rig.pair('body', sphere(0.045, 8), col, [dx * 0.92, y - 0.01, z + 0.036], [0, 0, 0], [0.9, 1.15, 0.5]);
}
function legs(rig, pants, boots) {
  for (const l of ['legL', 'legR']) {
    rig.add(l, caps(0.1, 0.12), pants, [0, -0.1, 0]);
    rig.add(l, box(0.2, 0.14, 0.3, 0.06), boots, [0, -0.26, 0.04]);
  }
}
function arms(rig, sleeve, hand, r = 0.09) {
  for (const a of ['armL', 'armR']) {
    rig.add(a, caps(r, 0.16), sleeve, [0, -0.1, 0.08], [-0.75, 0, 0]);
    rig.add(a, sphere(r * 1.25, 10), hand, [0, -0.22, 0.22]);
  }
}
const torso = (rig, color, w = 1, h = 1) => rig.add('body', caps(0.27, 0.2), color, [0, 0.58, 0], [0, 0, 0], [w, h, w * 0.88]);
const head = (rig, color, r = 0.33) => rig.add('body', sphere(r, 18), color, [0, 1.1, 0.02], [0, 0, 0], [1, 0.95, 0.96]);

const DRESS = {
  kadim(g) {
    const st = '#8d9cab', dk = '#64748a', moss = '#6e9f6a';
    for (const l of ['legL', 'legR']) g.add(l, box(0.28, 0.36, 0.32, 0.08), dk, [0, -0.15, 0.02]);
    g.add('body', box(0.86, 0.66, 0.62, 0.16), st, [0, 0.74, 0]);
    g.add('body', box(0.56, 0.42, 0.48, 0.12), '#a5b3bf', [0, 1.24, 0.1]);
    g.add('body', box(0.62, 0.1, 0.2, 0.05), dk, [0, 1.34, 0.3]);
    g.add('body', sphere(0.2, 8), moss, [0.3, 1.08, -0.02], [0, 0, 0], [1.3, 0.5, 1.2]);
    g.add('body', sphere(0.17, 8), moss, [-0.12, 1.46, 0.02], [0, 0, 0], [1.4, 0.45, 1.2]);
    g.add('body', cone(0.07, 0.24, 6), moss, [-0.14, 1.58, 0.02], [0, 0, 0.3]);
    g.pair('body+glow', box(0.13, 0.08, 0.05, 0.02), '#ffc46b', [0.13, 1.24, 0.34]);
    g.add('body+glow', new THREE.OctahedronGeometry(0.12), '#ffb547', [0, 0.78, 0.31], [0, 0, 0], [1, 1.3, 0.4]);
    for (const a of ['armL', 'armR']) {
      const s = a === 'armL' ? 1 : -1;
      g.add(a, box(0.26, 0.34, 0.28, 0.08), dk, [0.12 * s, -0.04, 0.03]);
      g.add(a, box(0.4, 0.38, 0.4, 0.11), st, [0.16 * s, -0.28, 0.2]);
      g.add(a, box(0.42, 0.08, 0.42, 0.03), '#ffb547', [0.16 * s, -0.2, 0.2]);
    }
  },
  mira(g) {
    legs(g, '#3f5a52', '#6b4a35'); arms(g, '#4aa88c', SKIN.b); torso(g, '#4aa88c', 0.92);
    head(g, SKIN.b, 0.31); eyes(g, 1.1, 0.29);
    g.add('body', sphere(0.37, 16), '#2f7f6b', [0, 1.15, -0.06], [0, 0, 0], [1, 1, 0.98]);
    g.add('body', cone(0.24, 0.42), '#2f7f6b', [0, 1.38, -0.26], [-1.0, 0, 0]);
    g.add('body', box(0.44, 0.09, 0.1, 0.04), '#f4f1de', [0, 1.3, 0.27], [-0.25, 0, 0]);
    g.add('body', cone(0.42, 0.66, 12), '#2f7f6b', [0, 0.62, -0.1], [0.12, 0, 0]);
    g.add('body', cyl(0.09, 0.07, 0.5), '#8a5a3a', [0.16, 0.86, -0.32], [0, 0, -0.45]);
    for (const x of [-0.04, 0.03]) g.add('body', cone(0.05, 0.14, 5), '#f4f1de', [0.27 + x, 1.12, -0.33], [0, 0, -0.45]);
    g.add('armR', torus(0.44, 0.032, Math.PI * 0.86), '#a86f42', [0, -0.2, 0.22], [Math.PI / 2, 0, 0.22]);
    g.add('armR', cyl(0.008, 0.008, 0.82, 4), '#ffffff', [0, -0.2, 0.3], [0, 0, Math.PI / 2]);
    g.add('armR+glow', cyl(0.018, 0.018, 0.6, 6), '#c9fff0', [0, -0.2, 0.42], [Math.PI / 2, 0, 0]);
  },
  golge(g) {
    legs(g, '#2c2748', '#1d1a30'); arms(g, '#3b3363', '#54498a'); torso(g, '#3b3363', 0.88);
    head(g, '#241f3d', 0.3);
    g.add('body', sphere(0.37, 16), '#5a45c4', [0, 1.14, -0.07]);
    g.add('body', cone(0.2, 0.5), '#5a45c4', [0, 1.4, -0.32], [-1.15, 0, 0]);
    g.add('body', torus(0.26, 0.1), '#ff6fae', [0, 0.84, 0.02], [Math.PI / 2, 0, 0], [1, 1, 0.8]);
    g.add('body', box(0.14, 0.05, 0.62, 0.02), '#ff6fae', [0.14, 0.78, -0.5], [0.35, 0.25, 0]);
    g.pair('body+glow', sphere(0.06, 8), '#ff9ccb', [0.11, 1.1, 0.29], [0, 0, 0.35], [1.35, 0.7, 0.5]);
    for (const a of ['armL', 'armR']) {
      g.add(a, box(0.07, 0.07, 0.14, 0.02), '#ff6fae', [0, -0.22, 0.32]);
      g.add(a, cone(0.065, 0.46, 4), '#dfe6ff', [0, -0.22, 0.6], [Math.PI / 2, 0, 0], [1, 1, 0.45]);
    }
  },
  nilufer(g) {
    legs(g, '#6fbf73', '#4d8f57'); arms(g, '#ffd7e6', SKIN.a, 0.075);
    g.add('body', cone(0.42, 0.72, 14), '#ff8fb8', [0, 0.6, 0]);
    g.add('body', torus(0.36, 0.06), '#ffffff', [0, 0.28, 0], [Math.PI / 2, 0, 0]);
    head(g, SKIN.a, 0.32); eyes(g, 1.08, 0.3);
    g.pair('body', sphere(0.05, 8), '#ff9db0', [0.2, 0.99, 0.26], [0, 0, 0], [1.1, 0.7, 0.4]);
    g.add('body', sphere(0.34, 14), '#5fae66', [0, 1.17, -0.07]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283;
      g.add('body', sphere(0.17, 10), i % 2 ? '#ff8fb8' : '#ffb3cf', [Math.cos(a) * 0.23, 1.46, Math.sin(a) * 0.23 - 0.04], [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6], [0.95, 0.42, 0.95]);
    }
    g.add('body+glow', sphere(0.12, 10), '#ffe27a', [0, 1.52, -0.04]);
    g.add('armR', cyl(0.03, 0.035, 0.95, 8), '#7aa05a', [0, -0.18, 0.26], [0.35, 0, 0]);
    g.add('armR+glow', sphere(0.12, 10), '#ffc2dc', [0, 0.32, 0.44]);
    g.add('armR', torus(0.16, 0.035), '#8be28b', [0, 0.32, 0.44], [0.3, 0, 0]);
  },
  volkan(g) {
    legs(g, '#4a3a3a', '#2d2526'); arms(g, SKIN.c, SKIN.c, 0.115); torso(g, '#e8542b', 1.18, 0.98);
    g.add('body', box(0.42, 0.44, 0.1, 0.05), '#5b3a2c', [0, 0.55, 0.24], [-0.05, 0, 0]);
    head(g, SKIN.c, 0.32); eyes(g, 1.14, 0.29);
    for (const [x, y, r] of [[-0.17, 0.95, 0.13], [0.17, 0.95, 0.13], [-0.09, 0.85, 0.15], [0.09, 0.85, 0.15], [0, 0.76, 0.13]]) g.add('body', sphere(r, 10), '#d9531f', [x, y, 0.21]);
    g.pair('body', caps(0.045, 0.09), '#ff8a2a', [0.075, 0.99, 0.34], [0, 0, 1.2]);
    g.add('body', sphere(0.06, 8), '#a76c49', [0, 1.06, 0.34]);
    g.pair('body', box(0.13, 0.045, 0.05, 0.015), '#d9531f', [0.12, 1.26, 0.3], [0, 0, 0.25]);
    for (const [x, h, z] of [[0, 0.42, 0], [0.14, 0.3, -0.03], [-0.14, 0.32, -0.03], [0, 0.3, -0.16]]) g.add('body', cone(0.12, h, 7), '#ff8a2a', [x, 1.42 + h / 4, z], [-0.15, 0, -x * 1.6]);
    g.add('body+glow', cone(0.07, 0.24, 6), '#ffe15a', [0, 1.52, 0.05], [-0.1, 0, 0]);
    g.add('armR', cyl(0.17, 0.13, 0.52, 12), '#544a50', [0, -0.14, 0.38], [Math.PI / 2, 0, 0]);
    g.add('armR', torus(0.17, 0.045), '#ffd23f', [0, -0.14, 0.63]);
    g.add('armR+glow', cyl(0.12, 0.12, 0.03, 12), '#ff8b2b', [0, -0.14, 0.645], [Math.PI / 2, 0, 0]);
  },
  disli(g) {
    legs(g, '#5a5148', '#3b342e'); arms(g, '#f1e4c4', '#8a6a3b'); torso(g, '#e0a13a', 1);
    g.add('body', box(0.4, 0.34, 0.1, 0.04), '#9a6325', [0, 0.52, 0.23]);
    head(g, SKIN.d, 0.32); eyes(g, 1.06, 0.3);
    g.add('body', sphere(0.34, 16), '#8a5a2c', [0, 1.18, -0.04], [0, 0, 0], [1, 0.9, 1]);
    g.add('body', cyl(0.2, 0.22, 0.05, 14), '#8a5a2c', [0, 1.26, 0.26], [0.2, 0, 0]);
    g.pair('body', torus(0.1, 0.035), '#d8a24a', [0.12, 1.36, 0.27], [-0.5, 0, 0]);
    g.pair('body+glow', cyl(0.09, 0.09, 0.03, 12), '#7fe9f7', [0.12, 1.36, 0.27], [1.07, 0, 0]);
    g.add('body', box(0.46, 0.46, 0.24, 0.06), '#7d6a55', [0, 0.68, -0.34]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.add('body', box(0.09, 0.09, 0.06, 0.01), '#d8a24a', [Math.cos(a) * 0.21, 0.72 + Math.sin(a) * 0.21, -0.5], [0, 0, a]); }
    g.add('body', cyl(0.19, 0.19, 0.06, 14), '#d8a24a', [0, 0.72, -0.5], [Math.PI / 2, 0, 0]);
    g.add('armR', box(0.18, 0.2, 0.44, 0.05), '#6d7f8c', [0, -0.16, 0.36]);
    g.add('armR', cyl(0.06, 0.08, 0.24, 6), '#d8a24a', [0, -0.14, 0.66], [Math.PI / 2, 0, 0]);
    g.add('armR+glow', box(0.05, 0.05, 0.26, 0.02), '#7fe9f7', [0, -0.03, 0.36]);
  },
  ayaz(g) {
    legs(g, '#33557a', '#22384f'); arms(g, '#4a8fc7', '#e9f5ff', 0.105); torso(g, '#4a8fc7', 1.08);
    g.add('body', cone(0.44, 0.5, 14), '#3f7db3', [0, 0.46, 0]);
    g.add('body', torus(0.37, 0.075), '#f4fbff', [0, 0.27, 0], [Math.PI / 2, 0, 0]);
    head(g, SKIN.a, 0.31); eyes(g, 1.12, 0.28);
    g.add('body', sphere(0.37, 16), '#4a8fc7', [0, 1.15, -0.09]);
    g.add('body', torus(0.31, 0.085), '#f4fbff', [0, 1.12, 0.15]);
    g.add('body', sphere(0.22, 12), '#f4fbff', [0, 0.92, 0.2], [0, 0, 0], [1.05, 0.9, 0.7]);
    g.add('body', cone(0.13, 0.28, 8), '#f4fbff', [0, 0.76, 0.27], [Math.PI - 0.2, 0, 0]);
    g.add('body', sphere(0.1, 8), '#f4fbff', [0, 1.54, -0.14]);
    g.add('armR', cyl(0.035, 0.035, 0.9, 8), '#6b7f95', [0, -0.16, 0.26], [0.5, 0, 0]);
    g.add('armR+glow', new THREE.OctahedronGeometry(0.17), '#bff1ff', [0, 0.3, 0.52], [0.5, 0, 0], [0.8, 1.6, 0.8]);
  },
  simsek(g) {
    legs(g, '#2d3a7d', '#ffffff'); arms(g, '#4a6bff', '#ffd93b'); torso(g, '#4a6bff', 0.92);
    g.add('body', box(0.1, 0.42, 0.08, 0.02), '#ffd93b', [0, 0.6, 0.24]);
    head(g, SKIN.d, 0.32); eyes(g, 1.08, 0.3, 0.12, '#27368a');
    g.add('body', sphere(0.34, 14), '#ffd93b', [0, 1.17, -0.07]);
    for (const [x, y, z, rx, rz, h] of [[0, 1.52, 0, 0.2, 0, 0.46], [0.2, 1.46, -0.02, 0, -0.75, 0.4], [-0.2, 1.46, -0.02, 0, 0.75, 0.4], [0.1, 1.42, -0.24, -0.9, -0.3, 0.42], [-0.1, 1.42, -0.24, -0.9, 0.3, 0.42], [0.08, 1.38, 0.24, 1.1, -0.3, 0.28], [-0.1, 1.38, 0.24, 1.1, 0.4, 0.26]])
      g.add('body', cone(0.11, h, 6), '#ffd93b', [x, y, z], [rx, 0, rz]);
    g.add('body', torus(0.24, 0.06), '#ffffff', [0, 0.85, 0], [Math.PI / 2, 0, 0]);
    for (const a of ['armL', 'armR']) g.add(`${a}+glow`, new THREE.OctahedronGeometry(0.09), '#fff6a8', [0, -0.2, 0.38]);
  },
  barut(g) {
    legs(g, '#3a3344', '#241e27'); arms(g, '#b0412f', SKIN.d, 0.105); torso(g, '#b0412f', 1.12);
    g.add('body', box(0.26, 0.42, 0.08, 0.03), '#f2d6a2', [0, 0.6, 0.25]);
    g.add('body', torus(0.29, 0.05), '#33262a', [0, 0.45, 0], [Math.PI / 2, 0, 0]);
    g.add('body', box(0.13, 0.1, 0.06, 0.02), '#ffd23f', [0, 0.45, 0.29]);
    head(g, SKIN.d, 0.32); eyes(g, 1.08, 0.3);
    g.add('body', cyl(0.11, 0.11, 0.05, 12), '#1f1a22', [0.12, 1.09, 0.32], [Math.PI / 2, 0, 0]);
    g.add('body', sphere(0.25, 12), '#4a2f28', [0, 0.93, 0.14], [0, 0, 0], [1.05, 0.7, 0.78]);
    g.add('body', sphere(0.33, 14), '#2f2838', [0, 1.3, -0.02], [0, 0, 0], [1, 0.72, 1]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + Math.PI / 6; g.add('body', box(0.72, 0.24, 0.08, 0.04), '#2f2838', [Math.sin(a + Math.PI / 6) * 0.24, 1.33, Math.cos(a + Math.PI / 6) * 0.24], [-0.0, a + Math.PI / 6, 0]); }
    g.add('body', sphere(0.075, 8), '#fff5e0', [0, 1.35, 0.3]);
    g.add('armR', cyl(0.065, 0.065, 0.5, 10), '#7a4a2c', [0, -0.18, 0.3], [Math.PI / 2, 0, 0]);
    g.add('armR', cyl(0.17, 0.07, 0.3, 12), '#c9a14a', [0, -0.18, 0.66], [Math.PI / 2, 0, 0]);
    g.add('armR', cyl(0.12, 0.12, 0.02, 12), '#241e27', [0, -0.18, 0.815], [Math.PI / 2, 0, 0]);
  },
  kuzgun(g) {
    legs(g, '#2a3048', '#d9a441'); arms(g, '#3f4a6b', '#2a3048'); torso(g, '#3f4a6b', 0.92);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283 + r * 0.35;
      g.add('body', cone(0.12, 0.44, 5), r ? '#4f5d88' : '#2f3856', [Math.sin(a) * (0.3 - r * 0.05), 0.5 + r * 0.26, Math.cos(a) * (0.27 - r * 0.05)], [Math.PI - Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28]);
    }
    head(g, '#2f3856', 0.33);
    g.add('body', cone(0.13, 0.5, 8), '#e8b54a', [0, 1.02, 0.48], [Math.PI / 2 + 0.22, 0, 0]);
    g.pair('body', cyl(0.115, 0.115, 0.06, 14), '#e9e2cf', [0.14, 1.15, 0.29], [Math.PI / 2, 0, -0.25]);
    g.pair('body+glow', cyl(0.07, 0.07, 0.07, 12), '#9dff6e', [0.14, 1.15, 0.3], [Math.PI / 2, 0, -0.25]);
    for (const [x, rz, h] of [[0, 0, 0.42], [0.14, -0.5, 0.36], [-0.14, 0.5, 0.36]]) g.add('body', cone(0.08, h, 5), '#4f5d88', [x, 1.5, -0.12], [-0.55, 0, rz]);
    g.add('armR', cyl(0.025, 0.035, 0.95, 7), '#5a4636', [0, -0.16, 0.26], [0.35, 0, 0]);
    g.add('armR+glow', sphere(0.1, 8), '#9dff6e', [0, 0.34, 0.45]);
    g.add('armR', torus(0.15, 0.03, 4.4), '#5a4636', [0, 0.34, 0.45], [0, 0, 0.9]);
  },
};

Object.assign(DRESS, newcomerDress({ sphere, caps, cyl, cone, box, torus, eyes, legs, arms, torso, head, SKIN }));

const geoCache = new Map();
const outline = outlineMaterial();

/** Karakter modeli: { root, parts, mats, setFlash, setOpacity, pose }. */
export function buildModel(charId) {
  const id = getCharacter(charId).id;
  if (!geoCache.has(id)) { const rig = new Rig(); DRESS[id](rig); geoCache.set(id, rig.build()); }
  const geos = geoCache.get(id);
  const mat = toon();
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const root = new THREE.Group(), parts = {}, lines = [];
  for (const k of Object.keys(PIVOT)) {
    const pivot = new THREE.Group();
    pivot.position.set(...PIVOT[k]);
    parts[k] = pivot;
    root.add(pivot);
    if (geos[k]) {
      const m = new THREE.Mesh(geos[k], mat);
      m.castShadow = true;
      const o = new THREE.Mesh(geos[k], outline);
      lines.push(o);
      pivot.add(m, o);
    }
    if (geos[`${k}+glow`]) pivot.add(new THREE.Mesh(geos[`${k}+glow`], glow));
  }
  const model = {
    root, parts, walk: 0, recoil: 0,
    setFlash(v, color = 0xffffff) { mat.emissive.set(color).multiplyScalar(v); },
    setOpacity(o) {
      const t = o < 0.99;
      if (mat.transparent !== t) { mat.transparent = glow.transparent = t; mat.needsUpdate = glow.needsUpdate = true; for (const l of lines) l.visible = !t; }
      mat.opacity = glow.opacity = o;
    },
    /** Yürüme, nefes ve geri tepme animasyonu. speed: karo/sn. */
    pose(t, dt, speed) {
      const mv = Math.min(1, speed / 3.5);
      model.walk += dt * (4 + speed * 2.1);
      model.recoil = Math.max(0, model.recoil - dt * 5.5);
      const s = Math.sin(model.walk), r = model.recoil * model.recoil;
      parts.legL.rotation.x = s * 0.85 * mv;
      parts.legR.rotation.x = -s * 0.85 * mv;
      parts.body.position.y = Math.abs(Math.cos(model.walk)) * 0.07 * mv + Math.sin(t * 2.4) * 0.012 * (1 - mv);
      parts.body.rotation.x = 0.1 * mv - r * 0.16;
      parts.body.rotation.z = s * 0.05 * mv;
      parts.armL.rotation.x = -s * 0.4 * mv - r * 0.2;
      parts.armR.rotation.x = s * 0.14 * mv - r * 0.75;
      parts.armR.position.z = -r * 0.16;
      parts.armL.position.y = parts.armR.position.y = PIVOT.armL[1] + parts.body.position.y;
    },
    dispose() { mat.dispose(); glow.dispose(); },
  };
  return model;
}

/** Dişli'nin kulesi ve kuzgun gibi yardımcı modeller. */
const minionGeo = {};
export function buildMinion(kind) {
  if (!minionGeo[kind]) {
    const g = new Rig();
    if (kind === 'turret') {
      g.add('base', cyl(0.36, 0.46, 0.26, 8), '#7d6a55', [0, 0.13, 0]).add('base', cyl(0.12, 0.16, 0.34, 8), '#5a5148', [0, 0.4, 0]);
      g.add('top', box(0.5, 0.36, 0.5, 0.1), '#e0a13a', [0, 0.72, 0]).add('top', cyl(0.08, 0.1, 0.46, 10), '#6d7f8c', [0, 0.74, 0.42], [Math.PI / 2, 0, 0]);
      g.add('top', cyl(0.12, 0.12, 0.08, 10), '#d8a24a', [0, 0.74, 0.64], [Math.PI / 2, 0, 0]).add('top+glow', sphere(0.09, 8), '#7fe9f7', [0, 0.95, 0]);
    } else {
      g.add('top', sphere(0.2, 10), '#2f3856', [0, 0, 0], [0, 0, 0], [0.8, 0.75, 1.3]).add('top', sphere(0.13, 10), '#2f3856', [0, 0.07, 0.27]);
      g.add('top', cone(0.05, 0.18, 6), '#e8b54a', [0, 0.05, 0.44], [Math.PI / 2, 0, 0]).add('top', cone(0.13, 0.32, 4), '#222941', [0, 0, -0.34], [-Math.PI / 2, 0, 0], [1, 1, 0.35]);
      g.pair('top+glow', sphere(0.035, 6), '#9dff6e', [0.07, 0.11, 0.36]);
      g.add('wing', box(0.52, 0.04, 0.26, 0.015), '#3f4a6b', [0.3, 0, 0]);
    }
    minionGeo[kind] = g.build();
  }
  const G = minionGeo[kind], root = new THREE.Group(), top = new THREE.Group(), mat = toon();
  const mesh = (geo, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m, new THREE.Mesh(geo, outline)); };
  root.add(top);
  if (G.base) mesh(G.base, root);
  mesh(G.top, top);
  top.add(new THREE.Mesh(G['top+glow'], new THREE.MeshBasicMaterial({ vertexColors: true })));
  const wings = [];
  if (G.wing) for (const s of [1, -1]) { const w = new THREE.Group(); mesh(G.wing, w); w.rotation.y = s > 0 ? 0 : Math.PI; top.add(w); wings.push(w); }
  return { root, top, wings, mat };
}
