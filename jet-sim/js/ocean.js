// Océan : spectre JONSWAP échantillonné sur 56 ondes tuilables, évalué sur GPU dans une
// texture hauteur+pente (displacement mapping), réflexions planaires, écume, diffusion sous la crête.
import * as THREE from 'three';
import { U, COMMON, CLOUD_FN } from './glsl.js';
import { FSQ } from './post.js';
import { run } from './jobs.js';

const L = 420, NW = 56;
export class Ocean {
  constructor(renderer, scene, Q) {
    this.r = renderer; this.scene = scene; this.Q = Q;
    // spectre : ω = √(gk), amplitude a = √(2 S(ω) Δω)
    const w = [], g = 9.81, U10 = 11, F = 9e4, wp = 22 * Math.cbrt(g * g / (U10 * F)), al = .076 * Math.pow(U10 * U10 / (F * g), .22);
    let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < NW; i++) {
      const lam = L / 3 * Math.pow(.0165, (i + rnd() * .7) / NW), th = (rnd() + rnd() + rnd() - 1.5) * 1.5 + .6, k = 2 * Math.PI / lam;
      const nx = Math.round(k * Math.cos(th) * L / 6.2832), nz = Math.round(k * Math.sin(th) * L / 6.2832), kk = Math.hypot(nx, nz) * 6.2832 / L || .02, om = Math.sqrt(g * kk);
      const sg = om <= wp ? .07 : .09, r = Math.exp(-((om - wp) ** 2) / (2 * sg * sg * wp * wp)), S = al * g * g / om ** 5 * Math.exp(-1.25 * (wp / om) ** 4) * 3.3 ** r, dw = om * .5 * Math.log(1 / .0165) / NW;
      w.push(new THREE.Vector4(nx * 6.2832, nz * 6.2832, Math.sqrt(2 * S * dw), rnd() * 6.28));
    }
    this.fft = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: 4 });
    this.sim = new FSQ(`varying vec2 vUv; uniform vec4 W[${NW}]; uniform float uTime; void main(){ float h=0.,j=0.; vec2 s=vec2(0.); for(int i=0;i<${NW};i++){ vec4 w=W[i]; vec2 k=w.xy/${L}.; float kk=length(k), ph=dot(w.xy,vUv)-sqrt(9.81*kk)*uTime+w.w; float c=cos(ph),n=sin(ph); h+=w.z*c; s-=w.z*k*n; j+=w.z*kk*c; } gl_FragColor=vec4(h,s,j); }`, { W: { value: w }, uTime: U.uTime });
    // grille polaire centrée caméra, resserrée au premier plan
    const A = Q.oceanA, R = Q.oceanR, p = [], ix = [];
    for (let j = 0; j <= R; j++) { const d = j ? 3 * Math.pow(70000 / 3, Math.pow(j / R, .92)) : 0; for (let i = 0; i < A; i++) p.push(Math.cos(i / A * 6.2832) * d, 0, Math.sin(i / A * 6.2832) * d); }
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A; ix.push(a, b, a + A, b, b + A, a + A); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(ix);
    this.refl = new THREE.WebGLRenderTarget(Q.reflSize || 4, Q.reflSize || 4, { type: THREE.HalfFloatType });
    this.vc = new THREE.PerspectiveCamera(); this.tm = new THREE.Matrix4();
    this.u = { ...U, uW: { value: this.fft.texture }, uRefl: { value: this.refl.texture }, uTM: { value: this.tm }, uHasR: { value: 0 }, uO: { value: new THREE.Vector2() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: COMMON + `uniform sampler2D uW,uMap; uniform vec3 uMapO; uniform vec2 uO; uniform mat4 uTM; varying vec3 vW; varying vec4 vR; varying float vH;
      float dep(vec2 p){ vec2 q=(p-uMapO.xy)/uMapO.z; return any(greaterThan(abs(q-.5),vec2(.49)))?-90.:texture2D(uMap,q).r; }
      void main(){ vec3 p=position+vec3(uO.x,0.,uO.y); float d=length(position.xz); float f=1.-smoothstep(900.,3200.,d); float h=0.;
        if(f>0.){ float lod=log2(max(d,30.)/60.); h=(texture2DLodEXT(uW,p.xz/${L}.,max(lod,0.)).x)*f*smoothstep(3.,-14.,dep(p.xz)); }
        p.y=h; vH=h; vW=p; vR=uTM*vec4(p.x,0.,p.z,1.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`.replace('texture2DLodEXT', 'textureLod'),
      fragmentShader: COMMON + CLOUD_FN + `uniform sampler2D uW,uMap,uRefl; uniform vec3 uMapO; uniform float uHasR; varying vec3 vW; varying vec4 vR; varying float vH;
      void main(){
        vec3 V=uCam-vW; float dist=length(V); V/=dist; vec2 p=vW.xz;
        vec4 a=texture2D(uW,p/${L}.), b=texture2D(uW,mat2(.8,-.6,.6,.8)*p/97.), c=texture2D(uW,mat2(.6,.8,-.8,.6)*p/1910.);
        float nf=1.-smoothstep(200.,2500.,dist); vec2 sl=a.yz+(mat2(.8,.6,-.6,.8)*b.yz)*.33*nf+c.yz*.5;
        float gust=.65+.7*texture2D(uNoise,p/5200.+uTime*.002).g; sl*=gust;
        vec3 N=normalize(vec3(-sl.x,1.,-sl.y)); float nv=max(dot(N,V),.02);
        float rough=mix(.075,.26,smoothstep(80.,9000.,dist));
        float F=.02+.98*pow(1.-nv,5.)/(1.+rough*9.); 
        vec3 R=reflect(-V,N); R.y=abs(R.y)+.015; R=normalize(R); vec3 sky=skyAt(R);
        float cl=cloudWeather(p+R.xz/max(R.y,.08)*(CB-0.))*smoothstep(.02,.15,R.y); sky=mix(sky,(uSunCol*.09+uAmb),cl*.55);
        if(uHasR>0.){ vec2 q=vR.xy/vR.w+sl*vec2(.10,.16)*(1.-smoothstep(1500.,9000.,dist)*.7); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) sky=mix(sky,texture2D(uRefl,q).rgb,uHasR*.92); }
        float sh=cloudShadow(vec3(p.x,0.,p.y));
        vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.), al=rough*rough*1.6, dd=nh*nh*(al*al-1.)+1., D=al*al/(3.1416*dd*dd);
        float hv=max(dot(H,V),0.); vec3 spec=uSunCol*D*(.02+.98*pow(1.-hv,5.))*max(dot(N,uSunDir),0.)*.25/max(nv*max(uSunDir.y,.1),.08)*sh;
        vec2 mq=(p-uMapO.xy)/uMapO.z; float e=max(abs(mq.x-.5),abs(mq.y-.5)); float depth=mix(-texture2D(uMap,mq).r,90.,smoothstep(.4,.49,e)); 
        vec3 light=uSunCol*max(uSunDir.y,0.)*.32*sh+uAmb; 
        vec3 ext=exp(-max(depth,0.)*vec3(.42,.11,.085)*1.3); vec3 deep=vec3(.004,.022,.036), bed=vec3(.42,.38,.27);
        vec3 body=light*(deep*(1.-ext)*1.5+bed*ext*.5+vec3(0.,.05,.045)*(1.-ext)*exp(-max(depth,0.)*.06));
        float sss=pow(max(dot(-V,vec3(uSunDir.x,0.,uSunDir.z)),0.),3.)*max(vH*.5+.25,0.)*nf; body+=uSunCol*vec3(.004,.05,.04)*sss*sh;   // lumière à travers les crêtes
        vec3 col=body*(1.-F)+sky*F+min(spec,vec3(30.));
        float fn=texture2D(uNoise,p/61.+uTime*.004).b*.7+texture2D(uNoise,p/13.-uTime*.01).a*.5;
        float cap=smoothstep(.34,.62,a.w*gust+(fn-.6)*.45); float band=sin(depth*1.1+uTime*.9+fn*3.)*.5+.5;
        float shore=smoothstep(4.5,.3,depth)*smoothstep(.35,.9,fn*.75+band*.45+smoothstep(1.6,0.,depth)*.4);
        float foam=clamp(cap*.75*(1.-smoothstep(1500.,6000.,dist))+shore,0.,1.); col=mix(col,light*.62,foam*.85);
        gl_FragColor=vec4(col,1.); }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.layers.set(1); scene.add(this.mesh);
    this.map = new THREE.DataTexture(new Float32Array(4).fill(-90), 2, 2, THREE.RedFormat, THREE.FloatType); this.map.needsUpdate = true; U.uMap.value = this.map; this.mc = null;
  }
  async updateMap(cam, force) {
    if (this.busy || (!force && this.mc && Math.hypot(cam.x - this.mc[0], cam.z - this.mc[1]) < 2600)) return;
    this.busy = true; const S = 20480, R = 384, q = S / R, x = Math.round(cam.x / q) * q - S / 2, z = Math.round(cam.z / q) * q - S / 2;
    try {
      const { d } = await run('map', { x, z, s: S, R }), h = new Uint16Array(d.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(d[i]);
      const t = new THREE.DataTexture(h, R, R, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
      this.map.dispose(); this.map = t; U.uMap.value = t; U.uMapO.value.set(x, z, S); this.mc = [x + S / 2, z + S / 2]; this.data = d; this.R = R; this.S = S; this.onmap?.();
    } finally { this.busy = false; }
  }
  render(cam) {
    this.sim.render(this.r, this.fft); this.u.uO.value.set(cam.position.x, cam.position.z);
    const on = this.Q.reflSize && cam.position.y < 1600 && cam.position.y > .6; this.u.uHasR.value = on ? 1 - THREE.MathUtils.smoothstep(cam.position.y, 900, 1600) : 0; if (!on) return;
    const v = this.vc, e = cam.matrixWorld.elements; v.position.set(cam.position.x, -cam.position.y, cam.position.z);
    v.up.set(e[4], -e[5], e[6]); v.lookAt(cam.position.x - e[8], -cam.position.y + e[9], cam.position.z - e[10]); v.updateMatrixWorld(); v.far = cam.far; v.projectionMatrix.copy(cam.projectionMatrix); v.matrixWorldInverse.copy(v.matrixWorld).invert();
    this.tm.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // plan de coupe oblique au niveau de l'eau
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), .3).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = v.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w;
    const a = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; this.r.setRenderTarget(this.refl); this.r.clear(); this.r.render(this.scene, v); this.r.shadowMap.autoUpdate = a; this.r.setRenderTarget(null);
  }
}
