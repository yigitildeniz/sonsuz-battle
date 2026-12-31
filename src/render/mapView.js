// Yalnızlık Haritası'nın görüntüsü: zemin dokusu, örneklenmiş duvar/çalı/su, çevre.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeRng } from '../core/math.js';
import { MAP_SIZE as N } from '../core/constants.js';
import { T } from '../map/tiles.js';
import { toon } from './toon.js';

export const PAL = {
  ground: '#a9b8a4', groundB: '#9aab9b', path: '#bcc3a9', rock: '#64748c', pillar: '#cdd0ca', ruin: '#c08a5d',
  bush: '#2f8f78', water: '#4d93a8', haze: '#8fa5ae',
};
const PAD = 24;

const paint = (g, color) => {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
};
const at = (g, x, y, z, s = [1, 1, 1], ry = 0) => g.scale(...s).rotateY(ry).translate(x, y, z);

function groundTexture(map, rng) {
  const W = N + PAD * 2, S = 2048, k = S / W, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');
  c.fillStyle = '#7f9490';
  c.fillRect(0, 0, S, S);
  const blob = (x, y, r, col, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, `${col}00`);
    c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
  };
  c.save();
  c.translate(PAD * k, PAD * k);
  c.fillStyle = PAL.ground;
  c.beginPath(); c.roundRect(-0.6 * k, -0.6 * k, (N + 1.2) * k, (N + 1.2) * k, 2 * k); c.fill(); c.clip();
  for (let i = 0; i < 130; i++) blob(rng() * N * k, rng() * N * k, rng.range(3, 9) * k, rng.pick([PAL.path, PAL.groundB, '#b3bfa2', '#93a89e']), 0.5);
  // Eski, silinmiş taş döşeme izleri
  c.strokeStyle = 'rgba(70,90,95,.10)'; c.lineWidth = 1.6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if ((x + y) % 2) { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(x * k, y * k, k, k); }
    if (rng() < 0.12) { c.beginPath(); c.roundRect((x + 0.08) * k, (y + 0.08) * k, k * 0.84, k * 0.84, k * 0.16); c.stroke(); c.fillStyle = 'rgba(235,235,215,.12)'; c.fill(); }
  }
  // Merkezde solmuş halka: haritanın kalbi
  c.strokeStyle = 'rgba(240,236,215,.35)';
  for (const r of [3, 3.5, 8.4]) { c.lineWidth = (r === 3.5 ? 0.08 : 0.2) * k; c.beginPath(); c.arc((N / 2) * k, (N / 2) * k, r * k, 0, 7); c.stroke(); }
  // Engellerin dibine yumuşak gölge
  map.tiles.forEach((t, i) => {
    if (t === T.EMPTY) return;
    const x = ((i % N) + 0.5) * k, y = (Math.floor(i / N) + 0.5) * k;
    blob(x, y, k * 1.05, t === T.BUSH ? '#3d6b5c' : '#3f5260', t === T.WATER ? 0.35 : 0.5);
  });
  c.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class MapView {
  constructor(map) {
    this.map = map;
    this.group = new THREE.Group();
    this.u = { time: { value: 0 }, me: { value: new THREE.Vector3(0, 0, 0) } }; // me.z = çalıda mı (0..1)
    this.slot = new Map(); // karo -> { meshes, i, base }
    this.wobble = new Map();
    const rng = makeRng(map.seed + 9);
    const W = N + PAD * 2;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshLambertMaterial({ map: groundTexture(map, rng) }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(N / 2, 0, N / 2);
    ground.receiveShadow = true;
    this.group.add(ground);

    const by = {};
    map.tiles.forEach((t, i) => { if (t) (by[t] ??= []).push(i); });
    this.#rocks(by[T.ROCK] ?? [], rng);
    this.#ruins(by[T.RUIN] ?? [], rng);
    this.#pillars(by[T.PILLAR] ?? [], rng);
    this.#crates(by[T.CRATE] ?? []);
    this.#bushes(by[T.BUSH] ?? [], rng);
    this.#water(by[T.WATER] ?? []);
    this.#decor(rng);
    this.#surroundings(rng);
  }

  #inst(geo, mat, list, matrixOf, colorOf, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    m.count = list.length;
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    const o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((t, i) => {
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      matrixOf(o, t);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (colorOf) m.setColorAt(i, colorOf(c, t));
      if (typeof t === 'number') {
        if (!this.slot.has(t)) this.slot.set(t, []);
        this.slot.get(t).push({ mesh: m, i, base: o.matrix.clone() });
      }
    });
    this.group.add(m);
    return m;
  }

  #rocks(list, rng) {
    const g = mergeGeometries([
      paint(new RoundedBoxGeometry(1.0, 1.0, 1.0, 2, 0.13).translate(0, 0.5, 0), '#ffffff'),
      paint(new RoundedBoxGeometry(0.86, 0.12, 0.86, 1, 0.05).translate(0, 1.02, 0), '#d7e3ee'),
    ]);
    this.#inst(g, toon(), list, (o, t) => {
      o.position.set((t % N) + 0.5, 0, Math.floor(t / N) + 0.5);
      o.scale.set(1, rng.range(0.98, 1.24), 1);
      o.rotation.y = rng.int(4) * (Math.PI / 2);
    }, (c) => c.set(PAL.rock).offsetHSL(rng.range(-0.015, 0.015), 0, rng.range(-0.03, 0.04)));
  }

  #ruins(list, rng) {
    const parts = [];
    // Tuğla sıraları: kırılabilir olduğu sıcak renginden ve derzlerinden anlaşılır.
    for (let r = 0; r < 3; r++) for (let b = 0; b < 2; b++) {
      const w = r % 2 ? (b ? 0.36 : 0.6) : (b ? 0.6 : 0.36), x = r % 2 ? (b ? 0.31 : -0.19) : (b ? 0.19 : -0.31);
      parts.push(paint(new RoundedBoxGeometry(w, 0.27, 0.92, 1, 0.05).translate(x, 0.145 + r * 0.285, 0), ['#ffffff', '#e9d9c8', '#fff3df'][(r + b) % 3]));
    }
    this.#inst(mergeGeometries(parts), toon(), list, (o, t) => {
      o.position.set((t % N) + 0.5, 0, Math.floor(t / N) + 0.5);
      o.rotation.y = rng.int(2) * Math.PI;
      o.scale.y = rng.range(0.9, 1.06);
    }, (c) => c.set(PAL.ruin).offsetHSL(rng.range(-0.01, 0.01), 0, rng.range(-0.04, 0.03)));
  }

  static pillarGeo() {
    const parts = [
      paint(new RoundedBoxGeometry(0.98, 0.26, 0.98, 1, 0.06).translate(0, 0.13, 0), '#c9c3b2'),
      paint(new THREE.CylinderGeometry(0.33, 0.39, 1.5, 10).translate(0, 0.98, 0), '#ffffff'),
      paint(new RoundedBoxGeometry(0.86, 0.2, 0.86, 1, 0.06).translate(0, 1.8, 0), '#efe9d8'),
    ];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; parts.push(paint(new THREE.CylinderGeometry(0.045, 0.05, 1.46, 5).translate(Math.cos(a) * 0.37, 0.98, Math.sin(a) * 0.37), '#e8e2d0')); }
    return mergeGeometries(parts);
  }

  #pillars(list, rng) {
    this.#inst(MapView.pillarGeo(), toon(), list, (o, t) => {
      o.position.set((t % N) + 0.5, 0, Math.floor(t / N) + 0.5);
      o.scale.y = rng.range(0.85, 1.2);
      o.rotation.y = rng() * 0.3;
    }, (c) => c.set(PAL.pillar).offsetHSL(0, 0, rng.range(-0.04, 0.02)));
  }

  #crates(list) {
    const wood = mergeGeometries([
      paint(new RoundedBoxGeometry(0.88, 0.56, 0.72, 2, 0.06).translate(0, 0.28, 0), '#9a6236'),
      paint(new THREE.CylinderGeometry(0.36, 0.36, 0.88, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0.54, 0), '#b5773f'),
      ...[-0.3, 0.3].map((x) => paint(new RoundedBoxGeometry(0.12, 0.66, 0.78, 1, 0.03).translate(x, 0.33, 0), '#5f6f80')),
    ]);
    const lock = mergeGeometries([
      paint(new RoundedBoxGeometry(0.22, 0.24, 0.1, 1, 0.03).translate(0, 0.5, 0.38), '#ffd257'),
      paint(new THREE.OctahedronGeometry(0.13).translate(0, 0.98, 0), '#ffe28a'),
      paint(new RoundedBoxGeometry(0.62, 0.05, 0.05, 1, 0.02).translate(0, 0.565, 0.355), '#ffc638'),
    ]);
    const place = (o, t) => o.position.set((t % N) + 0.5, 0, Math.floor(t / N) + 0.5);
    this.#inst(wood, toon(), list, place);
    this.#inst(lock, new THREE.MeshBasicMaterial({ vertexColors: true }), list, place, null, false);
  }

  #bushes(list, rng) {
    const parts = [];
    for (const [x, y, z, r, col] of [[0, 0.42, 0, 0.46, '#ffffff'], [0.3, 0.3, 0.24, 0.32, '#dff5e6'], [-0.3, 0.32, 0.22, 0.33, '#c9ead6'], [0.26, 0.34, -0.26, 0.34, '#d6f0de'], [-0.27, 0.3, -0.27, 0.32, '#ecfff0'], [0.04, 0.72, 0.03, 0.25, '#f4ffe9']])
      parts.push(paint(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), col));
    const mat = toon({ side: THREE.FrontSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.u.time; s.uniforms.uMe = this.u.me;
      s.vertexShader = `uniform float uTime; varying vec3 vW;\n${s.vertexShader}`.replace('#include <project_vertex>', `
        vec4 iw = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        iw.x += sin(uTime * 1.6 + iw.x * 0.9 + iw.z * 0.7) * 0.05 * transformed.y;
        iw.z += cos(uTime * 1.3 + iw.x * 0.6) * 0.03 * transformed.y;
        vW = iw.xyz;
        vec4 mvPosition = viewMatrix * iw;
        gl_Position = projectionMatrix * mvPosition;`);
      // Oyuncu çalıdayken çevresi noktalı saydamlaşır (sıralama sorunu olmaz).
      s.fragmentShader = `uniform vec3 uMe; varying vec3 vW;\n${s.fragmentShader}`.replace('void main() {', `void main() {
        float near = (1.0 - smoothstep(1.7, 2.8, distance(vW.xz, uMe.xy))) * uMe.z;
        if (near > 0.0) { vec2 q = mod(gl_FragCoord.xy, 2.0); float d = (q.x < 1.0 ? (q.y < 1.0 ? 0.2 : 0.8) : (q.y < 1.0 ? 0.95 : 0.45)); if (d < near * 0.9) discard; }`);
    };
    this.#inst(mergeGeometries(parts), mat, list, (o, t) => {
      o.position.set((t % N) + 0.5 + rng.range(-0.06, 0.06), 0, Math.floor(t / N) + 0.5 + rng.range(-0.06, 0.06));
      o.rotation.y = rng() * 6.28;
      o.scale.set(1.08, rng.range(0.92, 1.2), 1.08);
    }, (c) => c.set(PAL.bush).offsetHSL(rng.range(-0.02, 0.02), 0, rng.range(-0.03, 0.05)));
  }

  #water(list) {
    if (!list.length) return;
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const edge = new Float32Array(list.length * 4);
    const wet = (x, y) => (this.map.tile(x, y) === T.WATER ? 0 : 1);
    list.forEach((t, i) => { const x = t % N, y = Math.floor(t / N); edge.set([wet(x - 1, y), wet(x + 1, y), wet(x, y - 1), wet(x, y + 1)], i * 4); });
    g.setAttribute('aEdge', new THREE.InstancedBufferAttribute(edge, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.u.time, uC: { value: new THREE.Color(PAL.water) } },
      vertexShader: `attribute vec4 aEdge; varying vec4 vE; varying vec2 vUv; varying vec2 vP;
        void main(){ vE=aEdge; vUv=uv; vec4 w=instanceMatrix*vec4(position,1.); vP=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uC; varying vec4 vE; varying vec2 vUv; varying vec2 vP;
        void main(){ vec2 u=vec2(vUv.x,1.-vUv.y);
          float d=min(min(mix(1.,u.x,vE.x),mix(1.,1.-u.x,vE.y)),min(mix(1.,u.y,vE.z),mix(1.,1.-u.y,vE.w)));
          float w=sin(vP.x*2.3+uTime*.7+sin(vP.y*1.7+uTime*.5)*1.6)*sin(vP.y*2.1-uTime*.45);
          vec3 c=mix(uC*.72,uC,smoothstep(0.,.8,1.-d)); c+=smoothstep(.72,.95,w)*.16;
          float foam=1.-smoothstep(.09,.13,d+sin(uTime*1.5+vP.x*4.+vP.y*3.)*.025);
          c=mix(c,vec3(.8,.9,.9),foam*.75); gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    this.#inst(g, mat, list, (o, t) => o.position.set((t % N) + 0.5, 0.025, Math.floor(t / N) + 0.5), null, false);
  }

  #decor(rng) {
    const spots = [];
    for (let i = 0; i < 620; i++) {
      const x = rng() * N, y = rng() * N;
      if (this.map.tile(x, y) === T.EMPTY) spots.push({ x, y, s: rng.range(0.6, 1.3), r: rng() * 6.28 });
    }
    const blade = (x, z, h, r) => paint(new THREE.ConeGeometry(0.035, h, 3).translate(0, h / 2, 0).rotateZ(r).translate(x, 0, z), '#ffffff');
    const place = (o, p) => { o.position.set(p.x, 0, p.y); o.rotation.y = p.r; o.scale.setScalar(p.s); };
    const cut = Math.floor(spots.length * 0.62);
    this.#inst(mergeGeometries([blade(0, 0, 0.26, 0), blade(0.06, 0.02, 0.2, -0.35), blade(-0.06, 0.02, 0.19, 0.38), blade(0.01, -0.05, 0.17, 0.12)]), toon(), spots.slice(0, cut), place,
      (c) => c.set(rng.pick(['#7f9f84', '#8dab86', '#c2c795'])), false);
    this.#inst(paint(new THREE.IcosahedronGeometry(0.1, 0).scale(1.2, 0.6, 1), '#ffffff'), toon(), spots.slice(cut), place, (c) => c.set(rng.pick(['#8896a0', '#a4a99b', '#75858f'])), false);
  }

  /** Harita dışı: sise gömülen dev kayalar ve tek başına sütunlar. */
  #surroundings(rng) {
    const rocks = [], pillars = [];
    for (let i = 0; i < 210; i++) {
      const side = i % 4, a = rng.range(-6, N + 6), d = rng.range(1.2, 10);
      const p = side === 0 ? [a, -d] : side === 1 ? [a, N + d] : side === 2 ? [-d, a] : [N + d, a];
      (rng() < 0.12 && side !== 1 ? pillars : rocks).push({ x: p[0], y: p[1], d, s: rng.range(0.7, 1.4) + d * 0.09, r: rng() * 6.28, south: side === 1 });
    }
    this.#inst(paint(new THREE.IcosahedronGeometry(1, 0), '#ffffff'), toon(), rocks, (o, p) => {
      o.position.set(p.x, 0, p.y); o.rotation.set(p.r, p.r * 2, 0); o.scale.set(p.s, p.s * (p.south ? 0.6 : 1.1), p.s);
    }, (c, p) => c.set('#5d6d80').lerp(new THREE.Color(PAL.haze), Math.min(0.7, p.d * 0.07)));
    this.#inst(MapView.pillarGeo(), toon(), pillars, (o, p) => {
      o.position.set(p.x, 0, p.y); o.scale.set(1.3, rng.range(1.2, 2.6), 1.3); o.rotation.set(rng.range(-0.08, 0.08), p.r, rng.range(-0.1, 0.1));
    }, (c) => c.set('#b9bbb2'));
  }

  breakTile(i) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const s of this.slot.get(i) ?? []) { s.mesh.setMatrixAt(s.i, zero); s.mesh.instanceMatrix.needsUpdate = true; }
    this.slot.delete(i);
    this.wobble.delete(i);
  }
  hitTile(i) { if (this.slot.has(i)) this.wobble.set(i, 1); }

  update(t, dt, me) {
    this.u.time.value = t;
    if (me) {
      const u = this.u.me.value;
      u.set(me.rx, me.ry, u.z + ((me.alive && me.inBush ? 1 : 0) - u.z) * Math.min(1, dt * 9));
    }
    const m = new THREE.Matrix4(), q = new THREE.Matrix4();
    for (const [i, v] of this.wobble) {
      const n = v - dt * 5;
      const k = n > 0 ? Math.sin(n * 18) * n : 0;
      q.makeScale(1 + k * 0.1, 1 - k * 0.12, 1 + k * 0.1);
      for (const s of this.slot.get(i) ?? []) { s.mesh.setMatrixAt(s.i, m.multiplyMatrices(s.base, q)); s.mesh.instanceMatrix.needsUpdate = true; }
      if (n > 0) this.wobble.set(i, n); else this.wobble.delete(i);
    }
  }

  dispose() {
    this.group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); });
  }
}
