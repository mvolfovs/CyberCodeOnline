// Chaîne HDR : scène → nuages raymarchés (demi-résolution, accumulation temporelle) → brume et composition
// → flou de mouvement + brume de chaleur → bloom + rayons crépusculaires → ACES, étalonnage.
import * as THREE from 'three';
import { U, COMMON, CLOUD_FN } from './glsl.js';

const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class FSQ {
  constructor(fs, uniforms, opt = {}) {
    this.m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...opt });
    this.q = new THREE.Mesh(tri, this.m); this.q.frustumCulled = false; this.u = uniforms;
  }
  render(r, t) { r.setRenderTarget(t); r.render(this.q, oc); r.setRenderTarget(null); }
}
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
const V = v => ({ value: v });
const RAY = `uniform mat4 uIP,uCW; uniform sampler2D tD; varying vec2 vUv;
vec3 viewP(vec2 uv,float z){ vec4 p=uIP*vec4(vec3(uv,z)*2.-1.,1.); return p.xyz/p.w; }`;
const FOG = `vec3 fogT(float d,float y0,float y1){ float a=min(y0,y1),b=max(max(y0,y1),a+1.),dh=b-a; float m=1100.*(exp(-max(a,0.)/1100.)-exp(-max(b,0.)/1100.))/dh, r=7000.*(exp(-max(a,0.)/7000.)-exp(-max(b,0.)/7000.))/dh; return exp(-d*(vec3(7.5e-6,15e-6,31e-6)*r+2.1e-5*m)); }
vec3 fogC(vec3 d){ return skyAt(normalize(vec3(d.x,max(d.y,0.)*.6+.025,d.z))); }`;

export class Post {
  constructor(renderer, Q) {
    this.r = renderer; this.Q = Q; this.f = 0; this.prev = new THREE.Matrix4(); this.jp = new THREE.Matrix4(); this.hist = 0;
    const cam = this.cam = { uIP: V(new THREE.Matrix4()), uCW: V(new THREE.Matrix4()), uPV: V(new THREE.Matrix4()), tD: V(null) };
    this.clouds = new FSQ(COMMON + CLOUD_FN + RAY + FOG + /* glsl */`
      uniform mat4 uPV; uniform sampler2D tH; uniform float uF,uKeep; uniform vec2 uRes; const int N=${Q.cloudSteps};
      float hg(float m,float g){ return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5); }
      void main(){
        float z=texture2D(tD,vUv).r; vec3 vp=viewP(vUv,min(z,.99999)); float sd=z>=1.?1e9:length(vp); vec3 rd=normalize(mat3(uCW)*vp), ro=uCam;
        float iy=abs(rd.y)<1e-4?1e4:1./rd.y, a=(CB-ro.y)*iy, b=(CT-ro.y)*iy; float t0=max(min(a,b),0.), t1=min(min(max(a,b),sd),46000.);
        vec4 res=vec4(0.,0.,0.,1.); 
        if(t1>t0){
          float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uF*.61803399);
          float mu=dot(rd,uSunDir), ph=mix(hg(mu,.72),hg(mu,-.18),.42)*1.7+.035; vec3 sun=uSunCol; float dt=70.+t0*.024; float t=t0+dt*jit, wd=0., wt=0.;
          for(int i=0;i<N;i++){ if(t>t1||res.a<.02) break; vec3 p=ro+rd*t; float d=cloudD(p,true);
            if(d>.003){ float ls=0.,l=45.; vec3 q=p; for(int j=0;j<${Q.cloudLight};j++){ q+=uSunDir*l; ls+=cloudD(q,j<2)*l; l*=1.9; }
              float sg=d*.021, h=(p.y-CB)/(CT-CB); float bz=exp(-ls*.021), ms=exp(-ls*.0045)*.28; float pw=1.-exp(-d*5.); 
              vec3 S=sun*(bz*ph*mix(pw,1.,.45)*3.2+ms*.16)+uAmb*(.34+.66*h)*.85; float T=exp(-sg*dt); res.rgb+=res.a*(1.-T)*S; float w=res.a*(1.-T); wd+=t*w; wt+=w; res.a*=T; }
            t+=dt; dt=70.+t*.034; }
          if(wt>0.){ float D=wd/wt; vec3 T=fogT(D,ro.y,ro.y+rd.y*D); res.rgb=res.rgb*T+fogC(rd)*(1.-T)*(1.-res.a); float fd=smoothstep(30000.,46000.,D); res=mix(res,vec4(0.,0.,0.,1.),fd); }
          // reprojection temporelle sur la couche nuageuse
          vec3 wp=ro+rd*(wt>0.?wd/wt:t0+400.); vec4 pc=uPV*vec4(wp,1.); vec2 pu=pc.xy/pc.w*.5+.5;
          if(uKeep>0.&&pc.w>0.&&pu.x>0.&&pu.y>0.&&pu.x<1.&&pu.y<1.){ vec4 h=texture2D(tH,pu); res=mix(res,h,uKeep*(1.-smoothstep(.25,.9,abs(h.a-res.a))*.5)); }
        }
        gl_FragColor=res; }`, { ...U, ...cam, tH: V(null), uF: V(0), uKeep: V(0), uRes: V(new THREE.Vector2()) });
    this.comp = new FSQ(COMMON + RAY + FOG + /* glsl */`
      uniform sampler2D tS,tC; uniform vec2 uCR;
      void main(){ float z=texture2D(tD,vUv).r; vec3 c=texture2D(tS,vUv).rgb; vec3 vp=viewP(vUv,min(z,.99999)); vec3 rd=mat3(uCW)*vp; float d=length(rd); rd/=d;
        if(z<1.){ vec3 T=fogT(d,uCam.y,uCam.y+rd.y*d); c=c*T+fogC(rd)*(1.-T); }
        vec4 k=texture2D(tC,vUv)*.4+(texture2D(tC,vUv+uCR*vec2(1.,.5))+texture2D(tC,vUv+uCR*vec2(-.5,1.))+texture2D(tC,vUv+uCR*vec2(-1.,-.5))+texture2D(tC,vUv+uCR*vec2(.5,-1.)))*.15;
        if(d<120.&&z<1.) k=mix(vec4(0.,0.,0.,1.),k,smoothstep(20.,120.,d));
        gl_FragColor=vec4(min(c*k.a+k.rgb,vec3(200.)),z<1.?0.:k.a); }`, { ...U, ...cam, tS: V(null), tC: V(null), uCR: V(new THREE.Vector2()) });
    this.blur = new FSQ(RAY + /* glsl */`
      uniform sampler2D tA; uniform mat4 uPV,uJI,uJM; uniform float uAmt,uTime,uHeat; uniform vec3 uCam; uniform vec4 uN0,uN1; uniform float uAsp;
      void main(){ vec2 uv=vUv; 
        if(uHeat>.01&&uN0.w>0.&&uN1.w>0.){ // brume de chaleur dans le sillage des tuyères
          vec2 a=uN0.xy,b=uN1.xy,pa=(uv-a)*vec2(uAsp,1.),ba=(b-a)*vec2(uAsp,1.); float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.); float r=mix(uN0.z,uN1.z,h); float k=smoothstep(r,r*.3,length(pa-ba*h))*(1.-h*.8);
          vec3 o=viewP(uv,texture2D(tD,uv).r); if(-o.z>uN0.w-1.){ vec2 q=uv*vec2(uAsp,1.)/max(uN0.z,.004); uv+=k*uHeat*uN0.z*.09*vec2(sin(q.y*9.+uTime*41.)+sin(q.x*13.-uTime*33.),cos(q.x*11.+uTime*37.)+sin(q.y*17.-uTime*47.)); } }
        vec4 c=texture2D(tA,uv); 
        if(uAmt>.01){ float z=texture2D(tD,uv).r; vec3 vp=viewP(uv,min(z,.99998)); vec3 w=(uCW*vec4(vp,1.)).xyz; vec3 l=(uJI*vec4(w,1.)).xyz; bool jet=all(lessThan(abs(l-vec3(0.,.4,.2)),vec3(6.2,3.2,9.6)));
          if(jet) w=(uJM*vec4(l,1.)).xyz;     // mouvement propre de l'appareil, distinct du décor
          vec4 q=uPV*vec4(w,1.); vec2 v=(uv-(q.xy/q.w*.5+.5))*uAmt; float ln=length(v); v*=min(1.,.035/max(ln,1e-5));
          if(ln>.0006){ float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5; vec3 s=c.rgb; float n=1.; float zc=-vp.z;
            for(int i=0;i<8;i++){ vec2 u=uv+v*((float(i)+.5+j)/8.-.5); float sz=-viewP(u,min(texture2D(tD,u).r,.99998)).z; float k=(!jet&&sz<zc*.4&&sz<60.)||(jet&&sz>zc*2.5)?0.:1.; s+=texture2D(tA,u).rgb*k; n+=k; } c.rgb=s/n; } }
        gl_FragColor=c; }`, { ...cam, tA: V(null), uJI: V(new THREE.Matrix4()), uJM: V(new THREE.Matrix4()), uAmt: V(1), uTime: U.uTime, uHeat: V(0), uCam: U.uCam, uN0: V(new THREE.Vector4()), uN1: V(new THREE.Vector4()), uAsp: V(1) });
    this.down = new FSQ(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float uFirst; void main(){ vec3 s=texture2D(t,vUv).rgb*4.; s+=texture2D(t,vUv+px*vec2(1.,1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv-px).rgb; s/=8.; if(uFirst>.5){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(1.6,5.,l); s=min(s,vec3(40.)); } gl_FragColor=vec4(s,1.); }`, { t: V(null), px: V(new THREE.Vector2()), uFirst: V(0) });
    this.up = new FSQ(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 s=(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb)*.25; gl_FragColor=vec4(s*.85,1.); }`, { t: V(null), px: V(new THREE.Vector2()) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.rays = new FSQ(`varying vec2 vUv; uniform sampler2D tA; uniform vec2 uSun; uniform float uP; void main(){ vec3 s=vec3(0.); vec2 d=(uSun-vUv)/28.*.9; vec2 u=vUv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); float w=1.; for(int i=0;i<28;i++){ vec4 c=texture2D(tA,clamp(u,0.,1.)); s+=min(c.rgb,vec3(6.))*c.a*w*smoothstep(.6,.0,length(u-uSun)); u+=d; w*=.955; } gl_FragColor=vec4(s/28.*uP,1.); }`, { tA: V(null), uSun: V(new THREE.Vector2()), uP: V(0) });
    this.fin = new FSQ(/* glsl */`varying vec2 vUv; uniform sampler2D tA,tB,tR; uniform float uExp,uTime,uG,uAsp,uFl; uniform vec2 uSun; uniform vec3 uTint;
      vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      void main(){ vec2 q=vUv-.5; float r2=dot(q*vec2(min(uAsp,1.6),1.),q*vec2(min(uAsp,1.6),1.)); vec3 c=texture2D(tA,vUv).rgb; c+=texture2D(tB,vUv).rgb*.11+texture2D(tR,vUv).rgb;
        if(uFl>0.){ vec2 s=(uSun-.5); float f=0.; for(int i=1;i<5;i++){ float k=float(i)*-.42+.35; vec2 d=(q-s*k)*vec2(uAsp,1.); f+=smoothstep(.05+.018*float(i),.045+.012*float(i),length(d))*.012; } c+=f*uFl*vec3(1.,.8,.55); }
        c*=uExp; c*=1.-r2*.55; c=aces(c*1.35); 
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.12); c=mix(c,c*uTint,smoothstep(.75,.0,l)); 
        float gv=smoothstep(.0,1.,uG)*smoothstep(.02,.35,r2+uG*.18); c=mix(c,vec3(l*.35),clamp(gv,0.,1.)*.94);
        c=pow(max(c,0.),vec3(1./2.2)); c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018; gl_FragColor=vec4(c,1.); }`, { tA: V(null), tB: V(null), tR: V(null), uExp: V(.62), uTime: U.uTime, uG: V(0), uAsp: V(1), uFl: V(0), uSun: V(new THREE.Vector2()), uTint: V(new THREE.Vector3(.93, .98, 1.07)) });
    this.sun = new THREE.Vector3(); this.n0 = new THREE.Vector3();
  }
  size(w, h) {
    this.w = w; this.h = h; for (const k of ['S', 'A', 'B', 'c0', 'c1', 'R']) this[k]?.dispose(); this.S?.depthTexture?.dispose(); this.ch?.forEach(t => t.dispose());
    this.S = RT(w, h, { depthBuffer: true, samples: this.Q.samples }); this.S.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.A = RT(w, h); this.B = RT(w, h); const s = this.Q.cloudScale, cw = Math.ceil(w * s), ch = Math.ceil(h * s); this.c0 = RT(cw, ch); this.c1 = RT(cw, ch); this.R = RT(Math.ceil(w / 4), Math.ceil(h / 4));
    this.ch = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.ch.push(RT(a, b)); }
    this.comp.u.uCR.value.set(.7 / cw, .7 / ch); this.hist = 0;
  }
  render(scene, cam, o) {
    const r = this.r, c = this.cam; r.setRenderTarget(this.S); r.clear(); r.render(scene, cam); r.setRenderTarget(null);
    c.uIP.value.copy(cam.projectionMatrixInverse); c.uCW.value.copy(cam.matrixWorld); c.uPV.value.copy(this.prev); c.tD.value = this.S.depthTexture;
    const k = this.clouds.u; k.tH.value = this.c1.texture; k.uF.value = this.f++ % 64; k.uKeep.value = this.hist++ > 0 && !o.cut ? .86 : 0; this.clouds.render(r, this.c0);
    this.comp.u.tS.value = this.S.texture; this.comp.u.tC.value = this.c0.texture; this.comp.render(r, this.A);
    const asp = this.w / this.h, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let src = this.A;
    if (this.Q.blur) {
      const b = this.blur.u; b.tA.value = this.A.texture; b.uJI.value.copy(o.jet).invert(); b.uJM.value.copy(this.jp); b.uAmt.value = o.cut || this.hist < 3 ? 0 : o.blur; b.uHeat.value = o.heat; b.uAsp.value = asp;
      for (const [u, z, rad] of [[b.uN0, 8.6, 1.5], [b.uN1, 24, 2.6]]) { this.n0.set(0, .05, z).applyMatrix4(o.jet); const d = -this.sun.copy(this.n0).applyMatrix4(cam.matrixWorldInverse).z; this.n0.applyMatrix4(vp); u.value.set(this.n0.x * .5 + .5, this.n0.y * .5 + .5, rad * cam.projectionMatrix.elements[5] / Math.max(d, .5) * .5, d); }
      this.blur.render(r, this.B); src = this.B;
    }
    let p = src, pw = this.w, ph = this.h; this.ch.forEach((t, i) => { this.down.u.t.value = p.texture; this.down.u.px.value.set(1 / pw, 1 / ph); this.down.u.uFirst.value = i ? 0 : 1; this.down.render(r, t); p = t; pw = t.width; ph = t.height; });
    const ac = r.autoClear; r.autoClear = false; for (let i = 5; i > 0; i--) { this.up.u.t.value = this.ch[i].texture; this.up.u.px.value.set(1 / this.ch[i].width, 1 / this.ch[i].height); this.up.render(r, this.ch[i - 1]); } r.autoClear = ac;
    const s = this.sun.copy(U.uSunDir.value).multiplyScalar(1e4).add(cam.position).applyMatrix4(vp), fw = cam.matrixWorld.elements, fr = -(U.uSunDir.value.x * fw[8] + U.uSunDir.value.y * fw[9] + U.uSunDir.value.z * fw[10]);
    const vis = THREE.MathUtils.smoothstep(fr, .25, .6); this.rays.u.uSun.value.set(s.x * .5 + .5, s.y * .5 + .5); this.rays.u.tA.value = this.A.texture; this.rays.u.uP.value = vis * .42; this.rays.render(r, this.R);
    const f = this.fin.u; f.tA.value = src.texture; f.tB.value = this.ch[0].texture; f.tR.value = this.R.texture; f.uAsp.value = asp; f.uG.value = o.g; f.uSun.value.copy(this.rays.u.uSun.value); f.uFl.value = vis * o.flare * (Math.abs(s.x) < 1 && Math.abs(s.y) < 1 ? 1 : 0); this.fin.render(r, null);
    [this.c0, this.c1] = [this.c1, this.c0]; this.prev.copy(vp); this.jp.copy(o.jet);
  }
}
