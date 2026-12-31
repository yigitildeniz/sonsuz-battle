// Karakter portreleri: 3B modeller bir kez küçük tuvale çizilir, UI'da resim olarak kullanılır.
import * as THREE from 'three';
import { CHARACTERS } from '../characters/registry.js';
import { buildModel } from './models.js';

const cache = {};
export const portrait = (id) => cache[id] ?? '';

export function renderPortraits(size = 256) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false);
  r.setClearColor(0, 0);
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  s.add(new THREE.HemisphereLight('#ffffff', '#8a98a5', 2.1));
  const sun = new THREE.DirectionalLight('#fff0d5', 2.6);
  sun.position.set(-3, 5, 4); s.add(sun);
  cam.position.set(0, 1.35, 4.35); cam.lookAt(0, 0.92, 0);
  for (const c of CHARACTERS) {
    const m = buildModel(c.id);
    m.pose(0.4, 0, 0);
    m.root.rotation.y = 0.32;
    s.add(m.root);
    r.render(s, cam);
    cache[c.id] = r.domElement.toDataURL('image/png');
    s.remove(m.root);
    m.dispose();
  }
  r.dispose();
  r.forceContextLoss();
}
