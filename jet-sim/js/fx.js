// Effets : particules instanciées recyclées, rubans de condensation, cône de vapeur raymarché,
// lignes de vitesse, débris en corps rigides.
import * as THREE from 'three';
import { U, COMMON } from './glsl.js';
import { height } from './noise.js';
const MAX = 1400, v = new THREE.Vector3(), w = new THREE.Vector3(), t = new THREE.Vector3();
export class FX {
  constructor(scene, csm) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(MAX * 4); this.b = new Float32Array(MAX * 4); this.c = new Float32Array(MAX * 2);
    this.A = new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage); this.B = new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage); this.C = new THREE.InstancedBufferAttribute(this.c, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C);
    this.pool = Array.from({ length: MAX }, () => ({ life: 0 })); this.head = 0;
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iA,iB; attribute vec2 iC; varying vec2 vU; varying vec4 vC; varying vec2 vK; varying vec3 vR,vT; void main(){ vU=position.xy; vC=iB; vK=iC; float s=sin(iC.x),c=cos(iC.x); vec2 q=mat2(c,s,-s,c)*position.xy*iA.w; vR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vT=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec4 p=viewMatrix*vec4(iA.xyz,1.); p.xy+=q; gl_Position=projectionMatrix*p; }`,
      fragmentShader: COMMON + `uniform sampler2D uNoise; varying vec2 vU; varying vec4 vC; varying vec2 vK; varying vec3 vR,vT; void main(){ float r=dot(vU,vU); if(r>1.) discard; float n=texture2D(uNoise,vU*.13+vK.x*1.7).b; float a=vC.a*smoothstep(1.,.1,r+(n-.5)*.9*(1.-vK.y)); vec3 N=normalize(vR*vU.x+vT*vU.y+cross(vR,vT)*sqrt(1.-r)); vec3 lit=vC.rgb*(uSunCol*(max(dot(N,uSunDir)*.5+.5,0.))*.3+uAmb); gl_FragColor=vec4(mix(lit*a,vC.rgb*a,vK.y),a*(1.-vK.y)); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 6; scene.add(this.mesh);
    // rubans : tourbillons marginaux + fumigènes
    this.rib = []; this.scene = scene;
    // cône de vapeur transsonique
    this.vap = new THREE.Mesh(new THREE.BoxGeometry(13, 7, 11), new THREE.ShaderMaterial({ uniforms: { ...U, uI: { value: 0 }, uInv: { value: new THREE.Matrix4() }, uCone: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: COMMON + `uniform sampler2D uNoise; uniform highp sampler3D uN3; uniform float uI,uCone; uniform mat4 uInv; varying vec3 vP; void main(){ vec3 ro=(uInv*vec4(uCam,1.)).xyz, rd=normalize(vP-ro), iv=1./rd, h=vec3(6.5,3.5,5.5), a=(-h-ro)*iv,b=(h-ro)*iv, mn=min(a,b), mx=max(a,b); float t0=max(max(mn.x,max(mn.y,mn.z)),0.), t1=min(mx.x,min(mx.y,mx.z)); if(t1<=t0) discard; float dt=(t1-t0)/22., j=fract(52.98*fract(dot(gl_FragCoord.xy+uTime*77.,vec2(.0671,.00584)))), al=1.;
        for(int i=0;i<22;i++){ vec3 p=ro+rd*(t0+dt*(float(i)+j)); float z=(p.z+5.5)/11.; float n=texture(uN3,vec3(p.xy*.09,p.z*.05-uTime*3.)).g; 
          float R=length(p.xy*vec2(.62,1.)); float cone=exp(-pow((R-.9-z*2.4)*2.2,2.))*smoothstep(.12,.3,z)*smoothstep(.8,.55,z); float wing=exp(-pow((p.y-.55-n*.7)*2.1,2.))*smoothstep(5.8,4.,abs(p.x))*smoothstep(.9,1.6,abs(p.x))*smoothstep(.25,.45,z-abs(p.x)*.035)*smoothstep(1.,.6,z);
          float d=mix(wing,cone,uCone)*smoothstep(.15,.7,n+.18)*uI; al*=exp(-d*dt*1.5); } vec3 c=uSunCol*.26+uAmb*.8; gl_FragColor=vec4(c*(1.-al),1.-al); }` })); this.vap.position.z = 1.8; this.vap.layers.set(1); this.vap.renderOrder = 5; this.vap.visible = false;
    // poussières en suspension : sensation de vitesse
    const N = 260, ap = new Float32Array(N * 6), ae = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); ap.set([a, b, c, a, b, c], i * 6); ae[i * 2 + 1] = 1; }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(ap, 3)); lg.setAttribute('e', new THREE.BufferAttribute(ae, 1));
    this.dust = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ uniforms: { ...U, uV: { value: new THREE.Vector3() }, uK: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: COMMON + `attribute float e; uniform vec3 uV; varying float vA; void main(){ vec3 p=mod(position*90.-uCam,90.)-45.; vA=smoothstep(45.,20.,length(p))*smoothstep(4.,12.,length(p)); p+=uV*e*.011; gl_Position=projectionMatrix*viewMatrix*vec4(p+uCam,1.); }`, fragmentShader: COMMON + `uniform float uK; varying float vA; void main(){ gl_FragColor=vec4(uSunCol*.12+uAmb,vA*uK); }` })); this.dust.frustumCulled = false; this.dust.layers.set(1); scene.add(this.dust);
    this.deb = []; const dm = new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: .5, roughness: .5 }); csm.setupMaterial(dm); for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.4 + Math.random() * 1.8, .08 + Math.random() * .4, .4 + Math.random() * 2.2), dm); m.visible = false; m.castShadow = true; scene.add(m); this.deb.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), on: false }); }
  }
  emit(o) { const p = this.pool[this.head++ % MAX]; p.x = o.p.x; p.y = o.p.y; p.z = o.p.z; p.vx = o.v?.x || 0; p.vy = o.v?.y || 0; p.vz = o.v?.z || 0; p.life = p.max = o.life; p.s = o.s; p.gs = o.gs || 0; p.r = o.c[0]; p.g = o.c[1]; p.b = o.c[2]; p.a = o.a; p.e = o.e || 0; p.dr = o.drag || 0; p.gy = o.g || 0; p.rot = Math.random() * 6.28; }
  ribbon(n, color, wd, life) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), al = new Float32Array(n * 2), ix = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('al', new THREE.BufferAttribute(al, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('sd', new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => i & 1 ? 1 : -1), 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Vector3(...color) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float al,sd; varying float vA,vS; void main(){ vA=al; vS=sd; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: COMMON + 'uniform vec3 uC; varying float vA,vS; void main(){ gl_FragColor=vec4(uC*(uSunCol*.24+uAmb),vA*(1.-vS*vS)); }' }));
    m.frustumCulled = false; m.layers.set(1); m.renderOrder = 5; this.scene.add(m); const r = { m, n, pts: [], wd, life, pos, al }; this.rib.push(r); return r;
  }
  push(r, p, a) { const l = r.pts[0]; r.tip = { x: p.x, y: p.y, z: p.z, a, t: 0 }; if (!l || Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) > r.step) { r.pts.unshift(r.tip); if (r.pts.length > r.n - 1) r.pts.pop(); } }
  clear() { this.rib.forEach(r => r.pts.length = 0); this.pool.forEach(p => p.life = 0); this.deb.forEach(d => { d.on = d.m.visible = false; }); }
  explode(p, vel, sea) {
    for (let i = 0; i < (sea ? 20 : 70); i++) { v.set(Math.random() - .5, Math.random() * .9, Math.random() - .5).multiplyScalar(26 + Math.random() * 30); this.emit({ p, v, life: .5 + Math.random() * .9, s: 3, gs: 10, c: [14, 4.5 + Math.random() * 3, .8], a: .55, e: 1, drag: 2.4 }); }
    for (let i = 0; i < 90; i++) { v.set(Math.random() - .5, Math.random() * (sea ? 2 : .9), Math.random() - .5).multiplyScalar(18 + Math.random() * 26); this.emit({ p, v, life: 2.5 + Math.random() * 4, s: 4, gs: sea ? 4 : 7, c: sea ? [.8, .85, .9] : [.05, .05, .055], a: .5, drag: 1.3, g: sea ? -9 : 3 }); }
    for (const d of this.deb) { d.on = d.m.visible = true; d.m.position.copy(p).add(v.set(Math.random() - .5, .3 + Math.random(), Math.random() - .5).multiplyScalar(4)); d.v.copy(vel).multiplyScalar(.35 * Math.random()); d.v.y = Math.abs(d.v.y) * .3; d.v.add(v.set(Math.random() - .5, Math.random(), Math.random() - .5).multiplyScalar(44)); d.w.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(18); }
  }
  update(dt, cam) {
    let n = 0; const { a, b, c } = this;
    for (const p of this.pool) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) continue; const k = Math.exp(-p.dr * dt); p.vx *= k; p.vy = p.vy * k + p.gy * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.gs * dt; const l = p.life / p.max, f = l * Math.min(1, (1 - l) * 12);
      const i = n * 4; a[i] = p.x; a[i + 1] = p.y; a[i + 2] = p.z; a[i + 3] = p.s; const e = p.e ? l * l : 1; b[i] = p.r * e; b[i + 1] = p.g * e * (p.e ? l : 1); b[i + 2] = p.b * e; b[i + 3] = p.a * f; c[n * 2] = p.rot; c[n * 2 + 1] = p.e; n++; }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
    for (const r of this.rib) {
      for (const p of r.pts) p.t += dt; while (r.pts.length && r.pts[r.pts.length - 1].t > r.life) r.pts.pop();
      const L = r.tip && r.pts.length ? [r.tip, ...r.pts] : [], m = L.length; r.m.visible = m > 2; if (m < 3) continue;
      for (let i = 0; i < m; i++) { const p = L[i], o = L[Math.max(0, i - 1)], q = L[Math.min(m - 1, i + 1)]; v.set(o.x - q.x, o.y - q.y, o.z - q.z); w.set(p.x - cam.x, p.y - cam.y, p.z - cam.z); t.crossVectors(v, w).normalize().multiplyScalar(r.wd * (1 + p.t * r.spread)); const k = i * 6; r.pos[k] = p.x - t.x; r.pos[k + 1] = p.y - t.y; r.pos[k + 2] = p.z - t.z; r.pos[k + 3] = p.x + t.x; r.pos[k + 4] = p.y + t.y; r.pos[k + 5] = p.z + t.z; r.al[i * 2] = r.al[i * 2 + 1] = p.a * (1 - p.t / r.life) ** 1.4; }
      r.m.geometry.setDrawRange(0, (m - 1) * 6); r.m.geometry.attributes.position.needsUpdate = r.m.geometry.attributes.al.needsUpdate = true;
    }
    for (const d of this.deb) { if (!d.on) continue; const p = d.m.position; d.v.y -= 9.8 * dt; p.addScaledVector(d.v, dt); const g = height(p.x, p.z, 8);
      if (g < 0 && p.y < 0) { d.v.multiplyScalar(.9); d.w.multiplyScalar(.95); if (p.y < -6) d.on = d.m.visible = false; }
      else if (p.y < g + .2) { const e = 1.5; v.set(height(p.x - e, p.z) - height(p.x + e, p.z), 2 * e, height(p.x, p.z - e) - height(p.x, p.z + e)).normalize(); const vn = d.v.dot(v); if (vn < 0) d.v.addScaledVector(v, -1.38 * vn).multiplyScalar(.74); d.w.multiplyScalar(.7); p.y = g + .2; if (d.v.length() < 1) d.on = false; }
      const l = d.w.length(); if (l > .01) d.m.rotateOnAxis(v.copy(d.w).divideScalar(l), l * dt); }
  }
}
