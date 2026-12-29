// Forêts : maillages instanciés près de la caméra, imposteurs « billboard » au loin
// (l'atlas est rendu au démarrage à partir des mêmes maillages).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON, CLOUD_FN } from './glsl.js';
import { run, pending } from './jobs.js';
import { noise } from './noise.js';

const paint = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
function conifer() {
  const parts = [paint(new THREE.CylinderGeometry(.12, .28, 3, 6).toNonIndexed().translate(0, 1.5, 0), () => [.09, .06, .04])];
  for (let i = 0; i < 6; i++) {
    const r = 2.6 * (1 - i / 6.8), g = new THREE.ConeGeometry(r, 3.4, 11, 2, true).toNonIndexed().translate(0, 3 + i * 1.75, 0), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), n = 1 + noise(x * 1.7 + i * 9, z * 1.7) * .45; p.setXYZ(k, x * n, y - (1 - n) * .8, z * n); }
    g.computeVertexNormals(); parts.push(paint(g, (x, y, z) => { const e = Math.min(1, Math.hypot(x, z) / r); return [.018 + .035 * e, .04 + .06 * e, .018 + .018 * e]; }));
  }
  return mergeGeometries(parts);
}
function broadleaf() {
  const parts = [paint(new THREE.CylinderGeometry(.2, .4, 4, 6).toNonIndexed().translate(0, 2, 0), () => [.1, .075, .05])];
  [[0, 6.2, 0, 3], [1.9, 5.2, .6, 2.1], [-1.7, 5, 1, 2.2], [.2, 5, -2, 2.1], [.4, 8, .2, 2]].forEach(([a, b, c, r], i) => {
    const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), n = 1 + noise(x * 1.3 + i * 5 + z, y * 1.3 + z * .7) * .38; p.setXYZ(k, x * n, y * n * .82, z * n); }
    g.translate(a, b, c).computeVertexNormals(); parts.push(paint(g, (x, y) => { const e = THREE.MathUtils.clamp((y - 3) / 6, 0, 1); return [.035 + .06 * e, .06 + .075 * e, .016 + .012 * e]; }));
  });
  parts.forEach(g => g.deleteAttribute('uv')); return mergeGeometries(parts);
}
const CELL = 512;
export class Trees {
  constructor(renderer, scene, Q, csm) {
    this.scene = scene; this.Q = Q; this.cells = new Map(); this.free = []; this.last = new THREE.Vector3(1e9, 0, 0); this.near = Q.nearTrees;
    const gs = [conifer(), broadleaf()]; gs.forEach(g => g.deleteAttribute('uv'));
    // atlas d'imposteurs
    const rt = this.rt = new THREE.WebGLRenderTarget(512, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace });
    const bs = new THREE.Scene(), bm = new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, vertexShader: 'varying vec3 c; void main(){ c=color*(.75+.35*normal.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 c; void main(){ gl_FragColor=vec4(sqrt(c*2.),1.); }' });
    gs.forEach((g, i) => { const m = new THREE.Mesh(g, bm); m.position.x = i * 14; bs.add(m); });
    const oc = new THREE.OrthographicCamera(-7, 21, 14, 0, .1, 60); oc.position.z = 30;
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0x2c3c18, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(bs, oc); renderer.setRenderTarget(null); renderer.setClearColor(cc, ca);
    // maillages proches
    this.mesh = gs.map((g, k) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }); csm.setupMaterial(m); const b = m.onBeforeCompile;
      m.customProgramCacheKey = () => 'tree';
      m.onBeforeCompile = (s, r) => { b.call(m, s, r); s.uniforms.uSunV = U.uSunV ||= { value: new THREE.Vector3() }; s.uniforms.uSunCol = U.uSunCol;
        // translucidité du feuillage à contre-jour
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunV,uSunCol;').replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.3,1.5,.5)*uSunCol*.16*pow(max(dot(normalize(vViewPosition),-uSunV),0.),3.);'); };
      const im = new THREE.InstancedMesh(g, m, Q.treeCap); im.count = 0; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im;
    });
    const quad = new THREE.PlaneGeometry(14, 14).translate(0, 7, 0); this.quad = quad;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uAtlas: { value: rt.texture }, uNear: { value: this.near }, uFar: { value: Q.treeR } },
      vertexShader: COMMON + `attribute vec3 iP; attribute vec4 iD; uniform float uNear,uFar; varying vec2 vUv; varying vec3 vW,vF; varying float vS,vR;
      void main(){ vec3 o=(modelMatrix*vec4(iP,1.)).xyz; vec3 v=uCam-o; float d=length(v); float vis=step(uNear,d)*(1.-smoothstep(uFar*.8,uFar,d)); vec3 f=normalize(vec3(v.x,0.,v.z)); vec3 r=vec3(f.z,0.,-f.x);
        vec3 up=normalize(vec3(0.,1.,0.)-f*clamp(v.y/d,0.,.95)*.9); float s=iD.x*vis; vW=o+(r*position.x*(iD.w>.5?1.:-1.)+up*position.y)*s; vUv=vec2((uv.x+iD.y)*.5,uv.y); vS=iD.z; vR=.75+.5*fract(iD.w*7.3); vF=normalize(r*(uv.x-.5)*1.6+vec3(0.,.55,0.)+f*.5);
        gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: COMMON + CLOUD_FN + `uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vW,vF; varying float vS,vR;
      void main(){ vec4 t=texture2D(uAtlas,vUv); if(t.a<.38) discard; vec3 a=t.rgb*t.rgb*.8*vR; float sh=vS*cloudShadow(vW); float nl=max(dot(normalize(vF),uSunDir)*.75+.25,0.); float bt=pow(max(dot(normalize(vW-uCam),uSunDir),0.),4.);
        gl_FragColor=vec4(a*(uSunCol*sh*(nl*.33+bt*.22)+uAmb*.9*(.4+.6*vUv.y)),1.); }`,
    });
  }
  update(cam, frame) {
    const R = this.Q.treeR, x0 = Math.floor((cam.x - R) / CELL), x1 = Math.floor((cam.x + R) / CELL), z0 = Math.floor((cam.z - R) / CELL), z1 = Math.floor((cam.z + R) / CELL);
    if (frame % 6 === 0) {
      for (const [k, c] of this.cells) if (Math.hypot(c.x + 256 - cam.x, c.z + 256 - cam.z) > R + 1100 || c.ver !== this.ver) { c.dead = true; if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); } this.cells.delete(k); }
      if (cam.y < 5000) for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const k = i + ',' + j; if (this.cells.has(k) || pending() > 18 || Math.hypot((i + .5) * CELL - cam.x, (j + .5) * CELL - cam.z) > R + 360) continue;
        const c = { x: i * CELL, z: j * CELL, ver: this.ver }; this.cells.set(k, c);
        run('trees', { x: c.x, z: c.z, s: CELL, sun: U.uSunDir.value.toArray() }).then(r => {
          if (c.dead) return; c.d = r.d; const n = r.d.length / 7; if (!n) return;
          const g = new THREE.InstancedBufferGeometry(); g.index = this.quad.index; g.attributes.position = this.quad.attributes.position; g.attributes.uv = this.quad.attributes.uv;
          const b = new THREE.InstancedInterleavedBuffer(r.d, 7); g.setAttribute('iP', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('iD', new THREE.InterleavedBufferAttribute(b, 4, 3)); g.instanceCount = Math.floor(n * this.Q.treeDensity);
          let lo = 1e9, hi = -1e9; for (let q = 1; q < r.d.length; q += 7) { lo = Math.min(lo, r.d[q]); hi = Math.max(hi, r.d[q]); }
          g.boundingSphere = new THREE.Sphere(new THREE.Vector3(256, (lo + hi) / 2 + 8, 256), 380 + (hi - lo) / 2);
          c.mesh = new THREE.Mesh(g, this.mat); c.mesh.position.set(c.x, 0, c.z); this.scene.add(c.mesh); this.last.x = 1e9;
        }, () => {});
      }
    }
    if (this.last.distanceTo(cam) > 45) {
      this.last.copy(cam); const n = [0, 0], M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), R2 = (this.near + 50) ** 2;
      for (const c of this.cells.values()) {
        if (!c.mesh || Math.hypot(c.x + 256 - cam.x, c.z + 256 - cam.z) > this.near + 420) continue;
        for (let i = 0, e = c.mesh.geometry.instanceCount; i < e; i++) {
          const o = i * 7, k = c.d[o + 4]; p.set(c.x + c.d[o], c.d[o + 1], c.z + c.d[o + 2]); if (p.distanceToSquared(cam) > R2 || n[k] >= this.Q.treeCap) continue;
          q.setFromAxisAngle(Y, c.d[o + 6] * 6.28); s.setScalar(c.d[o + 3]); this.mesh[k].setMatrixAt(n[k]++, M.compose(p, q, s));
        }
      }
      this.mesh.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; m.visible = n[k] > 0; });
    }
  }
}
