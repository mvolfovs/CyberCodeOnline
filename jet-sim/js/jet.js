// Appareil : fuselage lofté, voilures profilées, gouvernes et train animés, livrée dessinée sur canvas,
// peinture vernie (clearcoat) pailletée, postcombustion en raymarching avec couleur de corps noir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON, BLACKBODY } from './glsl.js';

const S = Math.sin, C = Math.cos, PI = Math.PI;
const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
/** Loft : sections [z, y, demi-largeur, haut, bas, exposant, x] interpolées en Catmull-Rom. */
function loft(st, seg, rings, caps = true) {
  const n = st.length, p = [], uv = [], ix = [];
  for (let j = 0; j <= rings; j++) {
    const f = j / rings * (n - 1), i = Math.min(n - 2, f | 0), t = f - i, A = st[Math.max(0, i - 1)], B = st[i], D = st[i + 1], E = st[Math.min(n - 1, i + 2)];
    const v = B.map((_, k) => k === 0 ? THREE.MathUtils.lerp(B[0], D[0], t) : cr(A[k], B[k], D[k], E[k], t)), e = 2 / Math.max(1.2, v[5]);
    for (let s = 0; s <= seg; s++) {
      const a = s / seg * 2 * PI, c = S(a), d = -C(a), x = Math.sign(c) * Math.abs(c) ** e * Math.max(v[2], .001), y = Math.sign(d) * Math.abs(d) ** e * Math.max(d > 0 ? v[3] : v[4], .001);
      p.push(x + (v[6] || 0), y + v[1], v[0]); uv.push(s / seg, (v[0] + 9) / 18);
    }
  }
  for (let j = 0; j < rings; j++) for (let s = 0; s < seg; s++) { const a = j * (seg + 1) + s, b = a + seg + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  if (caps) for (const j of [0, rings]) { const o = p.length / 3, b = j * (seg + 1); let y = 0, x = 0; for (let s = 0; s < seg; s++) { x += p[(b + s) * 3]; y += p[(b + s) * 3 + 1]; } p.push(x / seg, y / seg, p[b * 3 + 2]); uv.push(.5, uv[b * 2 + 1]); for (let s = 0; s < seg; s++) j ? ix.push(b + s, o, b + s + 1) : ix.push(b + s, b + s + 1, o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  // couture du loft : normales égales sur les deux bords
  const N = g.attributes.normal; for (let j = 0; j <= rings; j++) { const a = j * (seg + 1), b = a + seg, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
/** Panneau profilé entre emplanture et saumon, de la fraction de corde f0 à f1. */
function panel(rl, rt, tl, tt, tr, tk, up, f0, f1, q = 1) {
  const nc = Math.max(4, Math.round(18 * q)), ns = Math.max(2, Math.round(12 * q)), p = [], uv = [], ix = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const th = x => 5 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4) + .0012;
  for (let j = 0; j <= ns; j++) { const s = j / ns, T = tr + (tk - tr) * s; a.lerpVectors(rl, tl, s); b.lerpVectors(rt, tt, s);
    for (let i = 0; i <= 2 * nc; i++) { const w = i <= nc ? 1 - i / nc : (i - nc) / nc, fr = f0 + (f1 - f0) * (f0 === 0 ? w * w * .5 + w * .5 : w), sg = i <= nc ? 1 : -1; c.lerpVectors(a, b, fr).addScaledVector(up, sg * th(fr) * T * a.distanceTo(b)); p.push(c.x, c.y, c.z); uv.push(Math.abs(up.x) > .5 ? .5 + (c.y - 1) / 12 : .5 + c.x / 12, .5 + c.z / 18); } }
  const w = 2 * nc + 1; for (let j = 0; j < ns; j++) for (let i = 0; i < w; i++) { const k = (i + 1) % w, A = j * w + i, B = j * w + k; ix.push(A, B, A + w, B, B + w, A + w); }
  for (const j of [0, ns]) for (let i = 0; i < nc; i++) { const A = j * w + i, B = A + 1, D = j * w + 2 * nc - i, E = D - 1; j ? ix.push(A, B, D, B, E, D) : ix.push(A, D, B, B, D, E); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  // orientation cohérente quel que soit le côté
  const v = i => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), m = w * (ns >> 1) + (nc >> 1), nrm = v(m + 1).sub(v(m)).cross(v(m + w).sub(v(m)));
  if (nrm.dot(up) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); }
  g.computeVertexNormals(); return g;
}
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function livery(kind, size) {
  const c = document.createElement('canvas'), h = document.createElement('canvas'); c.width = c.height = h.width = h.height = size; const g = c.getContext('2d'), b = h.getContext('2d'); g.scale(size / 1024, size / 1024); b.scale(size / 1024, size / 1024);
  // v : 0 au nez → 1 à la queue (flipY : y = 1024·(1−v))
  const Y = z => 1024 * (1 - (z + 9) / 18), X = x => 1024 * (.5 + x / 12);
  g.fillStyle = '#e9ebec'; g.fillRect(0, 0, 1024, 1024);
  if (kind === 'body') {
    // u = 0/1 ventre, .5 dos
    g.fillStyle = '#26364a'; g.fillRect(0, 0, 215, 1024); g.fillRect(809, 0, 215, 1024);
    g.fillStyle = '#ff4b1f'; for (const s of [0, 1]) { g.save(); if (s) { g.translate(1024, 0); g.scale(-1, 1); } g.beginPath(); g.moveTo(215, Y(-9)); g.lineTo(240, Y(-9)); g.bezierCurveTo(270, Y(-3), 300, Y(2), 420, Y(9)); g.lineTo(215, Y(9)); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(240, Y(-9)); g.lineTo(247, Y(-9)); g.bezierCurveTo(280, Y(-3), 316, Y(2), 442, Y(9)); g.lineTo(420, Y(9)); g.bezierCurveTo(300, Y(2), 270, Y(-3), 240, Y(-9)); g.fill(); g.fillStyle = '#ff4b1f'; g.restore(); }
    g.fillStyle = '#1b1e22'; g.fillRect(0, Y(-7.9), 1024, 200); g.fillRect(430, Y(-4.9), 164, Y(-7.9) - Y(-4.9));  // radôme, antireflet
    g.fillStyle = '#26364a'; g.font = '700 44px "Barlow Condensed",sans-serif'; g.textAlign = 'center';
    for (const [x, a] of [[318, 1], [706, -1]]) { g.save(); g.translate(x, Y(-4.6)); g.rotate(a * PI / 2); g.fillText('07', 0, 14); g.restore(); }
    g.fillStyle = '#5b5f63'; g.fillRect(0, 0, 1024, Y(6.9)); 
  } else {
    g.fillStyle = '#ff4b1f'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 3.9), Y(-2)); g.lineTo(X(s * 6), Y(-2)); g.lineTo(X(s * 6), Y(9)); g.lineTo(X(s * 4.5), Y(9)); g.fill(); g.fillStyle = '#26364a'; g.beginPath(); g.moveTo(X(s * 3.55), Y(-2)); g.lineTo(X(s * 3.75), Y(-2)); g.lineTo(X(s * 4.35), Y(9)); g.lineTo(X(s * 4.15), Y(9)); g.fill(); g.fillStyle = '#ff4b1f'; }
  }
  b.fillStyle = '#c8c8c8'; b.fillRect(0, 0, 1024, 1024);
  const line = (x0, y0, x1, y1) => { b.strokeStyle = '#303030'; b.lineWidth = 1.6; b.beginPath(); b.moveTo(x0, y0); b.lineTo(x1, y1); b.stroke(); g.strokeStyle = 'rgba(20,28,38,.34)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); const n = Math.hypot(x1 - x0, y1 - y0) / 9; b.fillStyle = '#efefef'; for (let i = 1; i < n; i++) { b.beginPath(); b.arc(x0 + (x1 - x0) * i / n + 4, y0 + (y1 - y0) * i / n + 4, 1, 0, 7); b.fill(); } };
  let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 17; i++) { const y = 60 + i * 56 + r() * 18; line(0, y, 1024, y + (kind === 'body' ? 0 : r() * 30 - 15)); }
  for (let i = 0; i < 26; i++) { const x = 20 + i * 39 + r() * 12, y = r() * 700; line(x, y, x, y + 120 + r() * 300); }
  for (let i = 0; i < 26; i++) { const x = r() * 980, y = r() * 960, w = 14 + r() * 34, q = 12 + r() * 30; b.strokeStyle = '#404040'; b.strokeRect(x, y, w, q); g.strokeStyle = 'rgba(20,28,38,.3)'; g.strokeRect(x, y, w, q); }
  for (let i = 0; i < 90; i++) { const x = r() * 1024, y = r() * 900, gr = g.createLinearGradient(0, y + 110, 0, y); gr.addColorStop(0, 'rgba(40,40,45,.10)'); gr.addColorStop(1, 'rgba(40,40,45,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 7, 110); }
  // relief → carte normale + rugosité
  const R = h.width, d = b.getImageData(0, 0, R, R).data, nm = new Uint8Array(R * R * 4), H = (x, y) => d[(((y + R) % R) * R + (x + R) % R) * 4] / 255;
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const nx = (H(x - 1, y) - H(x + 1, y)) * .7, ny = (H(x, y + 1) - H(x, y - 1)) * .7, l = Math.hypot(nx, ny, 1), k = ((R - 1 - y) * R + x) * 4; nm[k] = (nx / l * .5 + .5) * 255; nm[k + 1] = (-ny / l * .5 + .5) * 255; nm[k + 2] = (1 / l * .5 + .5) * 255; nm[k + 3] = 255; }
  const n = new THREE.DataTexture(nm, R, R); n.generateMipmaps = true; n.minFilter = THREE.LinearMipmapLinearFilter; n.magFilter = THREE.LinearFilter; n.needsUpdate = true;
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = n.anisotropy = 8; map.wrapS = THREE.RepeatWrapping; return { map, normalMap: n };
}
let MAT;
function materials(csm) {
  if (MAT) return MAT;
  const paint = (kind, tint) => {
    const m = new THREE.MeshPhysicalMaterial({ ...paint[kind] ||= livery(kind, 1024), color: tint || 0xffffff, metalness: .12, roughness: .42, clearcoat: 1, clearcoatRoughness: .06, normalScale: new THREE.Vector2(.55, .55) }); paint[kind] = { map: m.map, normalMap: m.normalMap };
    csm.setupMaterial(m); const b = m.onBeforeCompile; m.customProgramCacheKey = () => 'paint';
    m.onBeforeCompile = (s, r) => { b.call(m, s, r);   // paillettes métalliques sous le vernis
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; vec3 h3(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n float fk=1.-smoothstep(12.,34.,length(vViewPosition)); normal=normalize(normal+(h3(floor(vO*170.))-.5)*.045*fk);'); };
    return m;
  };
  const std = o => { const m = new THREE.MeshPhysicalMaterial(o); csm.setupMaterial(m); return m; };
  return MAT = { paint, body: paint('body'), wing: paint('wing'), metal: std({ color: 0x6b6660, metalness: .95, roughness: .34 }), dark: std({ color: 0x14161a, roughness: .7 }), tire: std({ color: 0x0c0c0d, roughness: .9 }), white: std({ color: 0xdadcdc, roughness: .4, metalness: .3 }), helmet: std({ color: 0xff4b1f, roughness: .25, clearcoat: 1 }), visor: std({ color: 0x050608, roughness: .08, metalness: .6 }),
    glass: std({ color: 0x9a7a45, roughness: .04, metalness: .9, transparent: true, opacity: .5, clearcoat: 1, clearcoatRoughness: .02, side: THREE.FrontSide, depthWrite: false }) };
}
function plumeMaterial() {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uP: { value: 0 }, uInv: { value: new THREE.Matrix4() } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: COMMON + BLACKBODY + `uniform float uP; uniform mat4 uInv; varying vec3 vP;
      void main(){ vec3 ro=(uInv*vec4(uCam,1.)).xyz, rd=normalize(vP-ro); vec3 iv=1./rd, a=(vec3(-.8,-.8,0.)-ro)*iv, b=(vec3(.8,.8,9.)-ro)*iv; vec3 mn=min(a,b),mx=max(a,b); float t0=max(max(mn.x,max(mn.y,mn.z)),0.),t1=min(mx.x,min(mx.y,mx.z)); if(t1<=t0) discard;
        float dt=(t1-t0)/26., j=fract(52.98*fract(dot(gl_FragCoord.xy+uTime*60.,vec2(.0671,.00584)))); vec3 c=vec3(0.); float L=2.4+uP*6.;
        for(int i=0;i<26;i++){ vec3 p=ro+rd*(t0+dt*(float(i)+j)); float z=p.z/L; if(z>1.) continue; float r=length(p.xy)/(.5*(1.-z*.72)+.02); float fl=.86+.14*sin(p.z*11.-uTime*90.)*sin(p.x*14.+uTime*57.);
          float core=exp(-r*r*3.2), sh=pow(abs(cos(p.z*2.35)),7.)*exp(-r*r*9.)*(1.-z); float d=core*pow(1.-z,1.7)*fl; float T=1150.+1500.*core*(1.-z)+1900.*sh; 
          c+=(blackbody(T)*d*1.5+vec3(.18,.3,1.)*exp(-pow(r-.75,2.)*16.)*(1.-z)*.35*fl+blackbody(T+900.)*sh*4.)*dt; }
        gl_FragColor=vec4(c*uP*7.,1.); }` });
}

export function buildJet(csm, detail = 1, tint = null) {
  const M = materials(csm), J = new THREE.Group(), q = detail, bodyM = tint ? M.paint('body', tint) : M.body, wingM = tint ? M.paint('wing', tint) : M.wing;
  const add = (g, m, p = J) => { const o = new THREE.Mesh(g, m); o.castShadow = q > .5; o.receiveShadow = q > .5; p.add(o); return o; };
  const sg = Math.round(72 * q), rg = Math.round(150 * q);
  // fuselage à arêtes (chines) et bossage dorsal
  const fus = loft([[-8.9, -.12, .015, .015, .015, 2], [-8.2, -.1, .2, .17, .15, 2], [-7, -.05, .46, .38, .32, 2.05], [-5.6, 0, .7, .54, .48, 2.1], [-4.2, .02, .86, .62, .6, 2.2], [-2.6, .03, 1.02, .72, .68, 2.4], [-.6, .03, 1.22, .78, .7, 2.7], [1.6, .03, 1.38, .74, .68, 3], [4, .03, 1.4, .66, .64, 3.2], [6, .04, 1.36, .58, .58, 3.3], [7.5, .05, 1.26, .52, .52, 3.2]], sg, rg);
  const parts = [fus];
  for (const s of [-1, 1]) {
    // entrées d'air et leur conduit
    parts.push(loft([[-2.7, -.1, .34, .5, .5, 5, s * 1.16], [-1.6, -.1, .38, .52, .52, 5, s * 1.2], [.6, -.08, .4, .5, .52, 4, s * 1.16], [3, -.04, .3, .42, .44, 3, s * 1.12], [5, 0, .1, .2, .2, 2, s * 1.1]], Math.round(40 * q), Math.round(40 * q), false)); { const t = parts.at(-1).attributes.uv; for (let i = 0; i < t.count; i++) t.setX(i, .5 + (t.getX(i) - .5) * .18); }
    const lip = loft([[-2.71, -.1, .3, .45, .45, 5, s * 1.16], [-1.2, -.1, .22, .34, .34, 4, s * 1.12]], Math.max(12, Math.round(32 * q)), 4); lip.index.array.reverse(); lip.computeVertexNormals(); add(lip, M.dark);
    const cap = new THREE.PlaneGeometry(.62, .92).rotateY(PI).translate(s * 1.16, -.1, -2.45); add(cap, M.dark);
    // apex (LERX)
    parts.push(panel(v3(s * .7, .12, -4.6), v3(s * .7, .12, .4), v3(s * 1.62, .1, -1.1), v3(s * 1.62, .1, .4), .035, .05, v3(0, 1, 0), 0, 1, q));
  }
  add(mergeGeometries(parts), bodyM);
  const up = v3(0, 1, 0), wingP = [], ctl = {};
  const surf = (name, g, m, hinge, axis) => { const gr = new THREE.Group(); gr.position.copy(hinge); g.translate(-hinge.x, -hinge.y, -hinge.z); gr.userData.axis = axis.normalize(); add(g, m, gr); J.add(gr); ctl[name] = gr; };
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'L' : 'R', rl = v3(s * 1.2, .08, -1.4), rt = v3(s * 1.2, .08, 4.7), tl = v3(s * 5.6, .02, 2.75), tt = v3(s * 5.6, .02, 4.75), L = (a, b, t) => v3().lerpVectors(a, b, t);
    wingP.push(panel(rl, rt, tl, tt, .055, .045, up, 0, .795, q));
    const a = L(rl, tl, .1), b = L(rt, tt, .1), c = L(rl, tl, .54), d = L(rt, tt, .54), e = L(rl, tl, .555), f = L(rt, tt, .555), g = L(rl, tl, .97), h = L(rt, tt, .97);
    surf('flap' + k, panel(a, b, c, d, .055, .05, up, .803, 1, q), wingM, L(a, b, .8), L(c, d, .8).sub(L(a, b, .8)).multiplyScalar(s));
    surf('ail' + k, panel(e, f, g, h, .05, .045, up, .803, 1, q), wingM, L(e, f, .8), L(g, h, .8).sub(L(e, f, .8)).multiplyScalar(s));
    wingP.push(loft([[2.1, .02, .015, .015, .015, 2, s * 5.66], [2.5, .02, .07, .07, .07, 2, s * 5.66], [4.6, .02, .07, .07, .07, 2, s * 5.66], [5, .02, .02, .02, .02, 2, s * 5.66]], 12, 12));
    surf('stab' + k, panel(v3(s * 1.28, .05, 5.5), v3(s * 1.28, .05, 8.3), v3(s * 3.5, 0, 7.5), v3(s * 3.5, 0, 8.75), .045, .035, up, 0, 1, q), wingM, v3(s * 1.28, .05, 7.1), v3(1, 0, 0));
    const cant = .42, n = v3(s * C(cant), -S(cant), 0), T = (u, z) => v3(s * (.98 + u * S(cant)), .42 + u * C(cant), z), fl = T(0, 3.3), ft = T(0, 6.9), gl = T(2.75, 6), gt = T(2.75, 7.75);
    wingP.push(panel(fl, ft, gl, gt, .045, .035, n, 0, .7, q)); surf('rud' + k, panel(L(fl, gl, .08), L(ft, gt, .08), L(fl, gl, .94), L(ft, gt, .94), .045, .035, n, .71, 1, q), wingM, L(fl, ft, .7), L(gl, gt, .7).sub(L(fl, ft, .7)));
    // tuyères
    const nz = new THREE.Group(); nz.position.set(s * .62, .05, 7.4); J.add(nz);
    const ln = new THREE.LatheGeometry([[.56, 0], [.6, .3], [.58, .7], [.5, 1.15], [.46, 1.2], [.44, 1.1], [.5, .5], [.42, .1], [0, .1]].map(p => new THREE.Vector2(...p)), Math.round(48 * q)).rotateX(PI / 2); const p = ln.attributes.position; for (let i = 0; i < p.count; i++) { const an = Math.atan2(p.getY(i), p.getX(i)), z = p.getZ(i), r = 1 - .035 * Math.abs(S(an * 9)) * Math.min(1, z * 1.4); p.setXY(i, p.getX(i) * r, p.getY(i) * r); } ln.computeVertexNormals();
    const mm = M.metal; mm.side = THREE.DoubleSide; add(ln, mm, nz);
    const glow = add(new THREE.CircleGeometry(.43, 24).translate(0, 0, .3), new THREE.MeshBasicMaterial({ color: 0 }), nz); glow.castShadow = false; (J.userData.glow ||= []).push(glow.material);
    const pl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 9).translate(0, 0, 4.5), plumeMaterial()); pl.position.z = 1.05; pl.layers.set(1); pl.renderOrder = 5; nz.add(pl); (J.userData.plume ||= []).push(pl);
    const nav = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(s < 0 ? 30 : .3, s < 0 ? .4 : 22, s < 0 ? .3 : 4) })); nav.position.set(s * 5.72, .02, 3); J.add(nav);
  }
  add(mergeGeometries(wingP), wingM);
  J.userData.strobe = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0 })); J.userData.strobe.position.set(0, .82, -.2); J.add(J.userData.strobe);
  const cock = new THREE.Group(); J.add(cock);
  if (q > .5) {
    add(loft([[-5.6, .42, .3, .02, .1, 2], [-5.1, .44, .42, .2, .1, 2], [-1.9, .5, .46, .3, .1, 2], [-1.4, .5, .35, .22, .1, 2]], 32, 16), M.dark, cock);
    const he = add(new THREE.SphereGeometry(.17, 24, 18), M.helmet, cock); he.position.set(0, .98, -3.7); const vi = add(new THREE.SphereGeometry(.165, 24, 14, PI * 1.15, PI * .7, PI * .3, PI * .38), M.visor, cock); vi.position.set(0, .98, -3.735); add(new THREE.BoxGeometry(.42, .55, .3).translate(0, .66, -3.62), M.dark, cock); add(new THREE.BoxGeometry(.34, .6, .14).rotateX(.28).translate(0, .78, -3.36), M.dark, cock);
    const gl = add(loft([[-6.1, .4, .06, .04, .02, 2], [-5.4, .42, .4, .36, .1, 2], [-4.4, .46, .53, .72, .1, 2.05], [-3.3, .48, .55, .82, .1, 2.05], [-2.2, .5, .5, .58, .1, 2], [-1, .52, .3, .24, .1, 2], [-.2, .54, .08, .1, .05, 2]], 48, 48), M.glass, cock); gl.renderOrder = 4; gl.castShadow = false;
    const fr = add(new THREE.TorusGeometry(.53, .022, 6, 28, PI).scale(1, 1.36, 1).rotateX(-.35).translate(0, .47, -4.75), M.dark, cock);
  } else add(loft([[-6.1, .4, .06, .04, .02, 2], [-4.4, .46, .53, .72, .1, 2], [-3.3, .48, .55, .82, .1, 2], [-1, .52, .3, .24, .1, 2]], 14, 10), M.visor);
  // train
  const gear = []; if (q > .5) for (const [x, z, w, r] of [[0, -4.6, 2, .3], [-1.5, 1.3, 1, .42], [1.5, 1.3, 1, .42]]) {
    const g = new THREE.Group(); g.position.set(x * .8, -.45, z); const len = 1.6 - r; add(new THREE.CylinderGeometry(.075, .095, len * .62, 12).translate(0, -len * .3, 0), M.white, g); add(new THREE.CylinderGeometry(.05, .05, len, 12).translate(0, -len / 2, 0), M.metal, g); add(new THREE.CylinderGeometry(.04, .04, 1, 8).rotateX(.7).translate(0, -.42, .35), M.white, g);
    const wh = new THREE.Group(); wh.position.set(x * .2, -len, 0); g.add(wh); for (let i = 0; i < w; i++) { const ox = w > 1 ? (i - .5) * .3 : 0; add(new THREE.TorusGeometry(r - .1, .1, 12, 28).rotateY(PI / 2).translate(ox, 0, 0), M.tire, wh); add(new THREE.CylinderGeometry(r - .12, r - .12, .13, 20).rotateZ(PI / 2).translate(ox, 0, 0), M.metal, wh); }
    if (!x) { const l = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(40, 38, 32) })); l.position.set(0, -.55, -.12); g.add(l); }
    J.add(g); gear.push({ g, wh, x });
  }
  J.userData.set = o => {
    const rot = (n, a) => { const g = ctl[n]; g.quaternion.setFromAxisAngle(g.userData.axis, a); };
    rot('ailL', o.roll * -.38 - o.flap * .2); rot('ailR', o.roll * .38 - o.flap * .2); rot('flapL', -o.flap * .6); rot('flapR', -o.flap * .6); rot('stabL', -o.pitch * .36 - o.roll * .1); rot('stabR', -o.pitch * .36 + o.roll * .1); rot('rudL', o.yaw * .42 + o.brake * .5); rot('rudR', -(-o.yaw * .42 + o.brake * .5) * 1);
    for (const w of gear) { w.g.visible = o.gear > .02; const e = o.gear * o.gear * (3 - 2 * o.gear); w.g.rotation.x = w.x ? 0 : (1 - e) * 1.6; w.g.rotation.z = w.x ? -Math.sign(w.x) * (1 - e) * 1.6 : 0; w.wh.rotation.x -= o.spin; }
    const t = o.thr, ab = o.ab; for (const g of J.userData.glow) g.color.setRGB(.5 * t * t + 9 * ab, .1 * t * t + 4.2 * ab, .02 * t + 2 * ab);
    for (const p of J.userData.plume) { p.visible = ab > .02; if (p.visible) { p.material.uniforms.uP.value = ab; p.updateWorldMatrix(true, false); p.material.uniforms.uInv.value.copy(p.matrixWorld).invert(); } }
    const st = (U.uTime.value % 1.3) < .06 ? 60 : 0; J.userData.strobe.material.color.setRGB(st, st * .1, st * .06);
  };
  J.userData.cock = cock; return J;
}
