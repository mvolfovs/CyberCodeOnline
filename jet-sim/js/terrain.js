// Terrain infini : quadtree LOD, morphing entre niveaux, sommets quantifiés (Int16/Int8),
// géométries recyclées, éclairage précalculé, occlusion par l'horizon.
import * as THREE from 'three';
import { U, COMMON, CLOUD_FN } from './glsl.js';
import { height } from './noise.js';
import { run, pending } from './jobs.js';

const ROOT = 16384;
export class Terrain {
  constructor(scene, Q, csm, runwayTex) {
    this.scene = scene; this.N = Q.grid; this.leaf = Q.leaf; this.K = 1.6; this.view = 42000;
    this.nodes = new Map(); this.free = []; this.frame = 0; this.leaves = []; this.oc = 0; this.stats = { tiles: 0, occ: 0 };
    const N = this.N, n1 = N + 1, pos = new Int16Array((n1 * n1 + 4 * n1) * 3), idx = [];
    for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) { const k = (j * n1 + i) * 3; pos[k] = i; pos[k + 2] = j; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * n1 + i; idx.push(a, a + n1, a + 1, a + 1, a + n1, a + n1 + 1); }
    for (let e = 0; e < 4; e++) for (let i = 0; i < n1; i++) {
      const s = e === 0 ? i : e === 1 ? N * n1 + i : e === 2 ? i * n1 : i * n1 + N, d = n1 * n1 + e * n1 + i;
      pos[d * 3] = pos[s * 3]; pos[d * 3 + 1] = 1; pos[d * 3 + 2] = pos[s * 3 + 2];
      if (i < N) { const s2 = s + (e < 2 ? 1 : n1); (e === 0 || e === 3) ? idx.push(s, s2, d, s2, d + 1, d) : idx.push(s, d, s2, s2, d, d + 1); }
    }
    this.pos = new THREE.BufferAttribute(pos, 3); this.idx = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    this.mat = this.material(csm, runwayTex, Q);
  }
  material(csm, runway, Q) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    csm.setupMaterial(m); const base = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'terrain' + Q.pom;
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r); Object.assign(s.uniforms, U, { uRunway: { value: runway } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aH; attribute vec3 aN; uniform vec3 uCam; varying vec3 vW; varying vec2 vBk; varying vec3 vNw; const float QN=${this.N}.0;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(aN);')
        .replace('#include <begin_vertex>', `float S=modelMatrix[0][0]; vec2 g=position.xz; vec2 wxz=modelMatrix[3].xz+g*S; float sz=S*QN;
          float dc=length(vec3(wxz.x,aH.x*4000.,wxz.y)-uCam); float mo=smoothstep(sz*${(2 * this.K * .72).toFixed(3)},sz*${(2 * this.K * .98).toFixed(3)},dc);
          vec2 od=mod(g,2.); g-=od*mo*0.; float hh=mix(aH.x,aH.y,mo)*4000.;
          vec3 transformed=vec3(g.x,hh-position.y*(S*3.+8.),g.y); vW=vec3(wxz.x,transformed.y,wxz.y); vBk=aH.zw; vNw=objectNormal;`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=mat3(viewMatrix)*objectNormal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec2 vBk; varying vec3 vNw; uniform sampler2D uDetail,uRunway; ${COMMON} ${CLOUD_FN}
        float gR,gAO; vec3 gN;`)
        .replace('#include <map_fragment>', /* glsl */`
        vec3 N0=normalize(vNw); float dist=length(vW-uCam); vec2 p=vW.xz; float slope=1.-N0.y;
        vec4 mac=texture2D(uNoise,p/2600.), mid=texture2D(uNoise,mat2(.83,.56,-.56,.83)*p/310.); { float ff=smoothstep(2500.,9000.,dist); mid=mix(mid,texture2D(uNoise,mat2(.6,.8,-.8,.6)*p/5300.),ff*.85); mac=mix(mac,texture2D(uNoise,mat2(.8,-.6,.6,.8)*p/17000.),smoothstep(5000.,16000.,dist)*.7); }
        vec2 uv=p/23.;
        ${Q.pom ? `if(dist<260.&&N0.y>.4){ vec3 V=normalize(uCam-vW); vec2 st=-V.xz/max(V.y,.25)*.045/8.*(1.-dist/260.); float hr=1.; for(int i=0;i<8;i++){ if(texture2D(uDetail,uv).b>hr) break; hr-=.125; uv+=st; } }` : ''}
        vec4 d1=texture2D(uDetail,uv), d2=mix(texture2D(uDetail,mat2(.92,-.39,.39,.92)*p/171.),vec4(.5,.5,.62,.95),smoothstep(2500.,8000.,dist)), d3=texture2D(uDetail,vec2(p.x+p.y,vW.y*1.3)/260.);
        float near=1.-smoothstep(250.,2600.,dist);
        float rockF=smoothstep(.16,.34,slope+(mid.b-.5)*.16+(d2.b-.5)*.1);
        float hN=vW.y+(mac.r-.5)*420.+(mid.g-.5)*110.;
        vec3 grass=mix(vec3(.085,.135,.035),vec3(.19,.18,.07),smoothstep(.35,.7,mac.g)); grass=mix(grass,vec3(.05,.088,.028),smoothstep(.45,.62,mid.r)*.7);
        grass=mix(grass,vec3(.2,.175,.105),smoothstep(260.,760.,hN)); grass*=.72+.56*mix(.5,d1.b,near);
        float strata=texture2D(uNoise,vec2(p.x*.00015,vW.y/420.)).a;
        vec3 rock=mix(vec3(.22,.195,.175),vec3(.4,.35,.29),strata*.55+d3.b*.6); rock*=.65+.6*mix(.55,d1.b,near);
        vec3 col=mix(grass,rock,rockF); gR=mix(.93,.8,rockF);
        float sand=(1.-smoothstep(3.,9.,vW.y+(mid.r-.5)*7.))*(1.-rockF*.7); col=mix(col,vec3(.47,.39,.27)*(.82+.3*d1.a),sand); 
        float wet=1.-smoothstep(.2,2.2,vW.y); col*=1.-.55*wet; gR=mix(gR,.35,wet);
        float snow=smoothstep(880.,1120.,hN)*(1.-smoothstep(.3,.5,slope+(d2.b-.5)*.22)); col=mix(col,vec3(.8,.84,.9),snow); gR=mix(gR,.55,snow);
        float ds=mix(.9,.25,snow)*mix(.55,1.,rockF); vec2 nd=((d1.xy-.5)*near*.9+(d2.xy-.5)*1.1+(d3.xy-.5)*rockF*.6)*ds*(1.-sand*.6);
        gAO=mix(1.,d1.a*d2.a,.65);
        vec2 ap=abs(p); 
        if(ap.x<150.&&ap.y<1620.){ vec4 rw=texture2D(uRunway,vec2(p.x/300.+.5,.5-p.y/3240.)); float k=rw.a; float cr=.86+.24*d1.b; col=mix(col,rw.rgb*rw.rgb*cr*1.9,k); gR=mix(gR,.74-.25*rw.r,k); nd*=1.-.8*k; }
        gN=normalize(N0+vec3(nd.x,0.,nd.y)); diffuseColor.rgb=col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
        .replace('#include <normal_fragment_maps>', 'normal=normalize(mat3(viewMatrix)*gN);')
        .replace('#include <aomap_fragment>', `float shd=vBk.x*cloudShadow(vW); reflectedLight.directDiffuse*=shd; reflectedLight.directSpecular*=shd*.5; reflectedLight.indirectDiffuse*=vBk.y*gAO; reflectedLight.indirectSpecular*=vBk.y*gAO*.5;`);
    };
    return m;
  }
  make(x, z, s) { const n = { x, z, s, kids: null, mesh: null, state: 0, lo: 0, hi: 0, used: 0, occ: false }; return n; }
  request(n, prio) {
    if (n.state === 1 || (!prio && pending() > 24)) return;
    n.state = 1; const ver = this.ver;
    run('chunk', { x: n.x, z: n.z, s: n.s, N: this.N, sun: U.uSunDir.value.toArray() }).then(r => {
      if (n.dead) return;
      n.state = 2; n.lo = r.lo; n.hi = r.hi; n.ver = ver;
      if (!n.mesh) {
        n.mesh = this.free.pop();
        if (!n.mesh) {
          const g = new THREE.BufferGeometry(); g.setAttribute('position', this.pos); g.setIndex(this.idx);
          g.setAttribute('aH', new THREE.BufferAttribute(r.a, 4, true)); g.setAttribute('aN', new THREE.BufferAttribute(r.nr, 4, true));
          g.boundingSphere = new THREE.Sphere(); n.mesh = new THREE.Mesh(g, this.mat); n.mesh.receiveShadow = true; n.mesh.matrixAutoUpdate = false; this.scene.add(n.mesh);
        }
        n.mesh.visible = false;
      }
      const g = n.mesh.geometry, k = n.s / this.N;
      g.attributes.aH.array = r.a; g.attributes.aN.array = r.nr; g.attributes.aH.needsUpdate = g.attributes.aN.needsUpdate = true;
      n.mesh.matrix.makeScale(k, 1, k).setPosition(n.x, 0, n.z); n.mesh.matrixWorldNeedsUpdate = true;
      // sphère englobante exprimée en espace local (x,z sont mis à l'échelle par k)
      const c = g.boundingSphere, hy = (r.hi - r.lo) / 2 + 40; c.center.set(this.N / 2, (r.lo + r.hi) / 2, this.N / 2); c.radius = Math.hypot(n.s * .71, hy) / Math.min(1, 1 / 1) / Math.max(k, 1);
    }, e => { this.error = e; });
  }
  drop(n) { n.dead = true; if (n.mesh) { n.mesh.visible = false; this.free.length < 80 ? this.free.push(n.mesh) : (this.scene.remove(n.mesh), n.mesh.geometry.dispose()); n.mesh = null; } n.kids?.forEach(k => this.drop(k)); }
  rebake() { this.ver = (this.ver || 0) + 1; }
  visit(n, cam) {
    if (n.mesh) n.mesh.visible = false;
    if (n.state === 2 && n.ver !== this.ver) this.request(n);
    if (!n.mesh) { this.request(n, n.s === ROOT); return; }
    const dx = Math.max(n.x - cam.x, 0, cam.x - n.x - n.s), dz = Math.max(n.z - cam.z, 0, cam.z - n.z - n.s), dy = Math.max(0, cam.y - n.hi);
    const d = Math.sqrt(dx * dx + dz * dz + dy * dy);
    if (n.s > this.leaf && d < n.s * this.K) {
      const h = n.s / 2; n.kids ||= [0, 1, 2, 3].map(i => this.make(n.x + (i & 1) * h, n.z + (i >> 1) * h, h));
      let ok = true; for (const k of n.kids) if (!k.mesh) { this.request(k); ok = false; }
      if (ok) { for (const k of n.kids) this.visit(k, cam); return; }
    } else if (n.kids && (d > n.s * this.K * 1.12)) { n.kids.forEach(k => this.drop(k)); n.kids = null; }
    if (n.hi < -22 && n.s <= 4096) return;          // fond marin : l'océan opaque le masque toujours
    n.mesh.visible = !n.occ; n.d = d; this.leaves.push(n); if (n.occ) this.stats.occ++;
  }
  update(cam) {
    this.ver ||= 1; this.leaves.length = 0; this.stats.occ = 0;
    const R = this.view, x0 = Math.floor((cam.x - R) / ROOT), x1 = Math.floor((cam.x + R) / ROOT), z0 = Math.floor((cam.z - R) / ROOT), z1 = Math.floor((cam.z + R) / ROOT);
    const live = new Set();
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const k = i + ',' + j; live.add(k); let n = this.nodes.get(k); if (!n) this.nodes.set(k, n = this.make(i * ROOT, j * ROOT, ROOT)); this.visit(n, cam); }
    for (const [k, n] of this.nodes) if (!live.has(k)) { this.drop(n); this.nodes.delete(k); }
    this.stats.tiles = this.leaves.length;
    // occlusion par l'horizon, répartie sur plusieurs images
    for (let q = 0; q < 6 && this.leaves.length; q++) { const n = this.leaves[this.oc++ % this.leaves.length]; n.occ = n.d > 2500 && n.s <= 8192 && this.hidden(n, cam); }
  }
  hidden(n, cam) {
    const top = n.hi + 40; if (cam.y > top + 900) return false;
    for (const [u, v] of [[.5, .5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
      const tx = n.x + u * n.s, tz = n.z + v * n.s; let blk = false;
      for (let i = 1; i < 12 && !blk; i++) { const t = i / 12 * .94; blk = height(cam.x + (tx - cam.x) * t, cam.z + (tz - cam.z) * t, 3) - 130 > cam.y + (top - cam.y) * t; }
      if (!blk) return false;
    }
    return true;
  }
}
