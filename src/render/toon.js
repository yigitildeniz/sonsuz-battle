import * as THREE from 'three';

/** Üç basamaklı toon rampası; tüm modeller paylaşır. */
const ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export const toon = (opts = {}) => new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, ...opts });

/** Ters-kabuk kontur: geometriyi normal boyunca şişirip arka yüzünü çizer. */
export function outlineMaterial(width = 0.028, color = 0x15202b) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${width.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => `outline${width}`;
  return m;
}
