// "Kara Sis": güvenli alanın dışını kaplayan, katmanlı ve hareketli sis.
import * as THREE from 'three';
import { MAP_SIZE as N } from '../core/constants.js';

const FRAG = `uniform float uTime,uR,uLayer,uNr; uniform vec2 uC,uNc; varying vec2 vP;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1+3.7)*.3+n(p*4.3+9.1)*.15;}
void main(){
  float d=distance(vP,uC)-uR;
  vec2 q=vP*(.32+uLayer*.06)+vec2(uTime*.11,-uTime*.07)*(1.+uLayer*.6)+uLayer*17.;
  float f=fbm(q+fbm(q*.7)*.9);
  float edge=smoothstep(-.4,2.6,d+(f-.5)*2.4);
  vec3 c=mix(vec3(.20,.10,.34),vec3(.52,.34,.72),f);
  float a=edge*(uLayer<.5?.60:.12+f*.34);
  if(uLayer<.5){
    float line=1.-smoothstep(.04,.16,abs(d)); c=mix(c,vec3(.93,.72,1.),line); a=max(a,line*.85);
    float nd=abs(distance(vP,uNc)-uNr); float ang=atan(vP.y-uNc.y,vP.x-uNc.x);
    float nl=(1.-smoothstep(.03,.1,nd))*step(.5,fract(ang*uNr*.25+uTime*.15))*step(.6,uNr);
    c=mix(c,vec3(1.),nl); a=max(a,nl*.55);
  }
  if(a<.004)discard;
  gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
}`;

export class ZoneFog {
  constructor(layers = 3) {
    this.group = new THREE.Group();
    this.u = { uTime: { value: 0 }, uR: { value: 99 }, uNr: { value: 0 }, uC: { value: new THREE.Vector2() }, uNc: { value: new THREE.Vector2() } };
    const g = new THREE.PlaneGeometry(N + 60, N + 60).rotateX(-Math.PI / 2);
    for (let i = 0; i < layers; i++) {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { ...this.u, uLayer: { value: i } }, transparent: true, depthWrite: false,
        vertexShader: 'varying vec2 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: FRAG,
      }));
      m.position.set(N / 2, 0.06 + i * 0.85, N / 2);
      m.renderOrder = 4 + i;
      this.group.add(m);
    }
  }
  update(t, z) {
    const u = this.u;
    u.uTime.value = t; u.uR.value = z.r; u.uC.value.set(z.x, z.y); u.uNr.value = z.nr; u.uNc.value.set(z.nx, z.ny);
  }
  dispose() { this.group.children[0].geometry.dispose(); for (const m of this.group.children) m.material.dispose(); }
}
