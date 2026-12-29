// Aérodrome et village : piste peinte dans une texture, bâtiments fusionnés en un seul appel
// de dessin partageant une « trim sheet », balisage lumineux instancié.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { height, FIELD, noise } from './noise.js';

export function runwayTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 4096; const g = c.getContext('2d'), kx = 1024 / 300, kz = 4096 / 3240; g.scale(kx, kz); g.translate(150, 1620);
  const R = (x, z, w, l, f) => { g.fillStyle = f; g.fillRect(x - w / 2, z - l / 2, w, l); };
  R(0, 0, 56, 3080, '#4a4a49'); R(0, 0, 46, 3000, '#343537'); 
  R(95, 0, 18, 2700, '#48494a'); for (const z of [-1340, -500, 500, 1340]) R(55, z, 92, 20, '#48494a'); R(118, 300, 60, 620, '#6d6c68');
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${Math.random() > .5 ? '15,15,15' : '110,108,104'},.05)`; g.fillRect(-23 + Math.random() * 44, -1500 + Math.random() * 2900, 1 + Math.random() * 5, 20 + Math.random() * 90); }
  for (const s of [-1, 1]) for (let i = 0; i < 130; i++) { g.fillStyle = 'rgba(8,8,8,.16)'; g.fillRect((Math.random() > .5 ? 1.6 : -2.4) + (Math.random() - .5) * 5, s * (1180 + (Math.random() - .5) * 420), .8, 60 + Math.random() * 90); }
  const W = '#d9d9d4';
  for (const s of [-1, 1]) { R(s * 21.5, 0, .9, 3000, W); for (let i = 0; i < 6; i++) for (const q of [-1, 1]) R(q * (4 + i * 3), s * 1475, 1.7, 34, W); for (const q of [-1, 1]) { R(q * 9, s * 1190, 5, 50, W); for (let k = 0; k < 3; k++) { R(q * (7 + k * 3), s * 1340, 1.8, 24, W); } } 
    g.save(); g.translate(0, s * 1420); if (s < 0) g.rotate(Math.PI); g.fillStyle = W; g.font = '700 26px "Barlow Condensed",Arial'; g.textAlign = 'center'; g.fillText(s > 0 ? '36' : '18', 0, 12); g.restore(); }
  for (let z = -1360; z <= 1360; z += 50) R(0, z, .9, 30, W); R(95, 0, .5, 2700, '#d8a62a'); for (let i = 0; i < 7; i++) R(122, 60 + i * 80, 40, .6, '#d8a62a');
  const t = new THREE.CanvasTexture(c); t.anisotropy = 16; t.colorSpace = THREE.NoColorSpace; return t;
}
function trim() { // bandes horizontales réutilisées par toutes les façades
  const c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = c.height = e.width = e.height = 512; const g = c.getContext('2d'), h = e.getContext('2d'); h.fillStyle = '#000'; h.fillRect(0, 0, 512, 512);
  g.fillStyle = '#d8cfbd'; g.fillRect(0, 0, 512, 192); g.fillStyle = '#9b4a30'; g.fillRect(0, 192, 512, 96); g.fillStyle = '#a7adb1'; g.fillRect(0, 288, 512, 128); g.fillStyle = '#30414f'; g.fillRect(0, 416, 512, 96);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const x = 14 + i * 64, y = 14 + j * 62; g.fillStyle = '#b8ad98'; g.fillRect(x - 3, y - 3, 38, 44); g.fillStyle = '#2a343c'; g.fillRect(x, y, 32, 38); g.fillStyle = '#4f7276'; g.fillRect(x - 8, y, 7, 38); g.fillRect(x + 33, y, 7, 38); if ((i * 7 + j * 5) % 4 === 0) { h.fillStyle = '#ffb768'; h.fillRect(x, y, 32, 38); } }
  for (let i = 0; i < 40; i++) { g.fillStyle = i & 1 ? '#8c4029' : '#a85539'; g.fillRect(i * 12.8, 192, 12.8, 96); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(i * 12.8, 192, 2, 96); }
  for (let i = 0; i < 32; i++) { g.fillStyle = i & 1 ? '#969da2' : '#b2b8bc'; g.fillRect(i * 16, 288, 16, 128); } for (let i = 0; i < 16; i++) { g.fillStyle = '#4f7286'; g.fillRect(i * 32 + 2, 420, 28, 88); h.fillStyle = '#6a8fa0'; h.fillRect(i * 32 + 2, 420, 28, 88); }
  const m = new THREE.CanvasTexture(c), n = new THREE.CanvasTexture(e); m.colorSpace = n.colorSpace = THREE.SRGBColorSpace; m.wrapS = n.wrapS = THREE.RepeatWrapping; m.anisotropy = 4; return { map: m, emissiveMap: n };
}
const strip = { wall: [.63, .995], roof: [.44, .62], metal: [.195, .43], glass: [.01, .18] };
function quad(P, k, rep) { const g = new THREE.BufferGeometry(), [a, b] = strip[k]; g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, a, rep, a, rep, b, 0, b], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; }
function house(w, d, h, roofH, wall, roof) {
  const x = w / 2, z = d / 2, o = [], r = Math.max(1, Math.round(w / 9)), s = Math.max(1, Math.round(d / 9)), q = wall === 'wall' ? .125 * 3 : 1, y0 = -6;
  o.push(quad([[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]], wall, r * q), quad([[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]], wall, r * q), quad([[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]], wall, s * q), quad([[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]], wall, s * q));
  o.push(quad([[-x, y0, z], [x, y0, z], [x, 0, z], [-x, 0, z]], 'metal', 1), quad([[x, y0, -z], [-x, y0, -z], [-x, 0, -z], [x, 0, -z]], 'metal', 1), quad([[x, y0, z], [x, y0, -z], [x, 0, -z], [x, 0, z]], 'metal', 1), quad([[-x, y0, -z], [-x, y0, z], [-x, 0, z], [-x, 0, -z]], 'metal', 1));
  const e = roofH ? .6 : 0, H = h + roofH; o.push(quad([[-x - e, h - e * .5, z + e], [x + e, h - e * .5, z + e], [x + e, H, 0], [-x - e, H, 0]], roof, r), quad([[x + e, h - e * .5, -z - e], [-x - e, h - e * .5, -z - e], [-x - e, H, 0], [x + e, H, 0]], roof, r));
  if (roofH) o.push(quad([[x, h, z], [x, h, -z], [x, H, 0], [x, H, 0]], 'metal', .2), quad([[-x, h, -z], [-x, h, z], [-x, H, 0], [-x, H, 0]], 'metal', .2)); return mergeGeometries(o);
}
export function airfield(scene, csm) {
  const G = [], put = (g, x, z, r) => G.push(g.rotateY(r).translate(x, height(x, z), z));
  for (let i = 0; i < 5; i++) put(house(56, 62, 15, 9, 'metal', 'metal'), 205, 90 + i * 74, 0);
  put(house(44, 20, 11, 4, 'wall', 'roof'), 200, 500, Math.PI / 2); put(house(9, 9, 27, 0, 'metal', 'metal'), 186, 556, 0); { const t = house(14, 14, 5, 1.6, 'glass', 'metal'); t.translate(0, 27, 0); put(t, 186, 556, .4); }
  // village côtier : maisons groupées là où le terrain s'y prête
  let n = 0, s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 900 && n < 190; i++) { const a = r() * 6.28, d = 80 + 760 * Math.sqrt(r()), x = -1550 + Math.cos(a) * d, z = 900 + Math.sin(a) * d * 1.3, h = height(x, z); if (h < 5 || Math.abs(height(x + 12, z) - h) > 2.5 || noise(x / 160, z / 160) < -.15) continue; put(house(9 + r() * 9, 8 + r() * 5, 5 + r() * 6, 2.6 + r() * 1.6, 'wall', 'roof'), x, z, Math.round(r() * 4) * .785 + noise(x / 500, z / 500)); n++; }
  const m = new THREE.MeshStandardMaterial({ ...trim(), emissive: 0xffffff, emissiveIntensity: 0, roughness: .8 }); csm.setupMaterial(m); const b = new THREE.Mesh(mergeGeometries(G), m); b.castShadow = b.receiveShadow = true; scene.add(b);
  const L = [], add = (x, z, c, k = 1) => L.push([x, z, c, k]);
  for (let z = -1500; z <= 1500; z += 60) for (const q of [-1, 1]) add(q * 24.5, z, [9, 7.6, 5]); for (let i = -7; i <= 7; i++) { add(i * 3.2, 1512, [.6, 9, 2]); add(i * 3.2, -1512, [10, .5, .3]); }
  for (let k = 1; k <= 14; k++) for (let i = -2; i <= 2; i++) add(i * 2.4, 1512 + k * 30, [14, 13, 11]); for (let i = -9; i <= 9; i++) add(i * 2.4, 1512 + 300, [14, 13, 11]); for (let i = 0; i < 4; i++) add(-38 - i * 9, 1200, i < 2 ? [12, 11, 10] : [14, .8, .4], 1.8); for (let z = -1300; z < 1300; z += 60) for (const q of [-1, 1]) add(95 + q * 10, z, [.4, 1, 10], .7);
  const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.3, 0), new THREE.MeshBasicMaterial(), L.length), M = new THREE.Matrix4(), C = new THREE.Color(); L.forEach(([x, z, c, k], i) => { M.makeScale(k, k, k).setPosition(x, Math.max(height(x, z), .5) + .4, z); im.setMatrixAt(i, M); im.setColorAt(i, C.setRGB(...c)); }); im.computeBoundingSphere(); scene.add(im);
  return { setNight: k => { m.emissiveIntensity = k * 2.4; im.material.color.setScalar(.35 + k * 1.1); } };
}
