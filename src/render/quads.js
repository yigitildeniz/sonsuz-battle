// Her kare yeniden doldurulan örneklenmiş dörtgen havuzları (disk, parıltı, iz).
import * as THREE from 'three';

const M = new THREE.Matrix4(), C = new THREE.Color();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3();

export class QuadPool {
  constructor(cap, frag, { order = 5, depthTest = true } = {}) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.arg = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aCol', this.col);
    g.setAttribute('aArg', this.arg);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aCol; attribute vec2 aArg; varying vec4 vC; varying vec2 vU; varying vec2 vA;
        void main(){ vC=aCol; vA=aArg; vU=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec4 vC; varying vec2 vU; varying vec2 vA;
        void main(){ vec3 c=vC.rgb; float a=vC.a; ${frag} if(a<.004)discard; gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.cap = cap;
    this.n = 0;
  }
  begin() { this.n = 0; }
  #put(color, alpha, a0, a1) {
    const i = this.n++;
    C.set(color);
    this.mesh.setMatrixAt(i, M);
    this.col.setXYZW(i, C.r, C.g, C.b, alpha);
    this.arg.setXY(i, a0, a1);
  }
  /** Yere yatık kare. */
  flat(x, z, h, r, color, alpha, style = 0, prog = 0) {
    if (this.n >= this.cap) return;
    M.set(2 * r, 0, 0, x, 0, 0, 1, h, 0, -2 * r, 0, z, 0, 0, 0, 1);
    this.#put(color, alpha, style, prog);
  }
  /** Kameraya bakan kare. */
  billboard(x, y, z, size, color, alpha, cam) {
    if (this.n >= this.cap) return;
    M.copy(cam.matrixWorld).scale(P.set(size, size, 1)).setPosition(x, y, z);
    this.#put(color, alpha, 0, 0);
  }
  /** a->b boyunca, kameraya dönük şerit. */
  streak(ax, ay, az, bx, by, bz, width, color, alpha, cam, style = 0) {
    if (this.n >= this.cap) return;
    X.set(bx - ax, by - ay, bz - az);
    P.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    Z.copy(cam.position).sub(P).normalize();
    Y.crossVectors(Z, X).normalize().multiplyScalar(width);
    M.makeBasis(X, Y, Z).setPosition(P);
    this.#put(color, alpha, style, 0);
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.col.needsUpdate = this.arg.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

// style: 0 telgraf (prog = dolum), 1 şok halkası (prog 0..1), 2 yumuşak gölge, 3 dövüşçü halkası, 4 alan
export const DISC_FRAG = `float d=length(vU); float w=fwidth(d); float e=1.-smoothstep(1.-w*1.5,1.,d);
  if(vA.x<.5){ float ring=smoothstep(.90,.93,d); float fill=1.-smoothstep(vA.y-.02,vA.y+.02,d); a*=e*(ring+(1.-ring)*(.16+fill*.34)); }
  else if(vA.x<1.5){ float th=.45*(1.-vA.y)+.02; a*=e*smoothstep(1.-th,1.,d)*(1.-vA.y); }
  else if(vA.x<2.5){ a*=1.-smoothstep(.2,1.,d); }
  else if(vA.x<3.5){ a*=e*smoothstep(.80,.84,d)+(1.-smoothstep(.8,.82,d))*.22; }
  else { float ang=atan(vU.y,vU.x); float dash=step(.35,fract(ang*3.82+vA.y)); float ring=smoothstep(.94,.955,d); a*=e*(ring*(.35+.65*dash)+(1.-ring)*(.22+.18*d)); }`;
export const GLOW_FRAG = 'float d=length(vU); float k=1.-smoothstep(0.,1.,d); a*=k*k; c=mix(c,vec3(1.),smoothstep(.55,.95,k));';
export const STREAK_FRAG = `float s=1.-abs(vU.y); float l=vU.x*.5+.5; if(vA.x>.5) l=1.; a*=l*smoothstep(0.,.45,s); c=mix(c,vec3(1.),smoothstep(.55,1.,s)*l*.7);`;
