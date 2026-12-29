// Ciel : diffusion simple Rayleigh + Mie intégrée dans une table HDR, réutilisée par
// le dôme, l'océan, la brume, les nuages et la carte d'environnement (éclairage indirect).
import * as THREE from 'three';
import { U, COMMON } from './glsl.js';
import { FSQ } from './post.js';

const LUT = /* glsl */`
varying vec2 vUv; uniform vec3 uSunDir;
const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6); const float bM=9e-6; const float R0=6.36e6, R1=6.42e6;
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c; if(h<0.)return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h);}
vec3 trans(vec3 p){ float l=sph(p,uSunDir,R1).y/8.; vec2 o=vec2(0.); for(int i=0;i<8;i++){float h=max(0.,length(p+uSunDir*l*(float(i)+.5))-R0); o+=vec2(exp(-h/8000.),exp(-h/1200.))*l;} return exp(-(bR*o.x+bM*1.1*o.y+vec3(.65,1.88,.085)*1e-6*o.x)); }
void main(){
  float az=(vUv.x-.5)*6.2831853, s=vUv.y*2.-1., e=sign(s)*s*s*1.5707963;
  vec3 d=vec3(cos(e)*cos(az),sin(e),cos(e)*sin(az)), o=vec3(0.,R0+700.,0.);
  float tm=sph(o,d,R1).y; vec2 g=sph(o,d,R0); bool hit=g.x>0.&&g.x<1e8; if(hit) tm=g.x;
  float mu=dot(d,uSunDir), pR=.0596831*(1.+mu*mu), gg=.78, pM=.1193662*(1.-gg*gg)*(1.+mu*mu)/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*mu,1.5));
  vec3 L=vec3(0.),ms=vec3(0.); vec2 od=vec2(0.); float t0=0.;
  for(int i=0;i<40;i++){ float t1=tm*pow(float(i+1)/40.,1.8), dt=t1-t0; vec3 p=o+d*(t0+dt*.5); t0=t1; float h=max(0.,length(p)-R0);
    vec2 dn=vec2(exp(-h/8000.),exp(-h/1200.))*dt; od+=dn; vec3 T=exp(-(bR*od.x+bM*1.1*od.y+vec3(.65,1.88,.085)*1e-6*od.x));
    float sh=smoothstep(-.12,.06,dot(normalize(p),uSunDir)); vec3 S=trans(p)*sh;
    L+=T*S*(bR*dn.x*pR+bM*dn.y*pM); ms+=T*(S*.5+vec3(.02,.03,.05)*sh)*(bR*dn.x+bM*dn.y)*.0796; }
  vec3 c=(L+ms*1.6)*13.;
  if(hit) c+=vec3(.03,.045,.06)*trans(o)*max(uSunDir.y,0.)*3.*exp(-(bR*od.x+bM*od.y));
  gl_FragColor=vec4(c,1.);
}`;

export function sunTransmittance(y) {
  const m = 1 / (Math.max(y, .01) + .15 * Math.pow(93.885 - Math.acos(Math.max(y, 0)) * 57.2958, -1.253));
  return [5.8e-6 * 8000 + .65e-6 * 8000, 13.5e-6 * 8000 + 1.88e-6 * 8000, 33.1e-6 * 8000 + .085e-6 * 8000].map(b => Math.exp(-(b + 9.9e-6 * 1200) * m));
}

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene;
    this.rt = new THREE.WebGLRenderTarget(384, 192, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, depthBuffer: false });
    this.q = new FSQ(LUT, { uSunDir: U.uSunDir });
    U.uSky.value = this.rt.texture;
    const vs = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.); gl_Position=p.xyww; }`;
    const fs = COMMON + `varying vec3 vD; void main(){ vec3 d=normalize(vD); float m=dot(d,uSunDir); vec3 c=skyAt(d);
      c+=uSunCol*(smoothstep(.99996,.99999,m)*60.+exp((m-1.)*2600.)*1.2)*smoothstep(-.02,.01,d.y); gl_FragColor=vec4(c,1.); }`;
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: U, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    // scène minimale pour générer la carte d'environnement préfiltrée (PMREM)
    this.env = new THREE.Scene();
    const ef = COMMON + `varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyAt(d); if(d.y<0.){ vec3 g=vec3(.07,.085,.07)*(uSunCol*max(uSunDir.y,0.)/3.14+uAmb); c=mix(skyAt(normalize(vec3(d.x,.03,d.z))),g,smoothstep(0.,-.22,d.y)); } gl_FragColor=vec4(min(c,vec3(12.)),1.); }`;
    this.env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: ef, uniforms: U, side: THREE.BackSide })));
    this.pm = new THREE.PMREMGenerator(renderer);
  }
  set(elev, azim) {
    const e = elev * Math.PI / 180, a = azim * Math.PI / 180;
    U.uSunDir.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a));
    const t = sunTransmittance(Math.sin(e));
    U.uSunCol.value.set(t[0], t[1], t[2]).multiplyScalar(13);
    const s = Math.sin(e); U.uAmb.value.set(.16 + .22 * s, .22 + .32 * s, .34 + .46 * s);
    this.q.render(this.r, this.rt);
    this.envRT?.dispose(); this.envRT = this.pm.fromScene(this.env, 0, .1, 100);
    this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 1;
  }
}
