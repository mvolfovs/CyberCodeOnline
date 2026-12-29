// Course : circuit généré sur le relief, trajectoire de courbure minimale pour l'IA, trois rivaux.
import * as THREE from 'three';
import { height, clamp } from './noise.js';
const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const PTS = [[350, 2700], [2700, 3800], [5300, 2900], [8100, 3000], [11000, 2500], [13000, -200], [11700, -2500], [11100, -4600], [10300, -6300], [9300, -7300], [8000, -7850], [6600, -8900], [4000, -9100], [1600, -7900], [-100, -5900], [-300, -3200], [-50, -300]];
export const GATE_R = 75;
export class Race {
  constructor(scene, makeJet, fx) {
    this.scene = scene; this.laps = 1; this.fx = fx;
    this.g = PTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
    // plan : bande élastique, chaque point rejoint le milieu de ses voisins sans sortir de sa porte
    const sub = 10, n = this.g.length * sub, base = new THREE.CatmullRomCurve3(this.g, true, 'centripetal'), P = Array.from({ length: n }, (_, i) => base.getPoint(i / n));
    this.line = P.map(p => p.clone());
    for (let it = 0; it < 260; it++) for (let i = 0; i < n; i++) { const p = this.line[i], q = this.line[(i + 1) % n], r = this.line[(i + n - 1) % n]; v.copy(q).add(r).multiplyScalar(.5).lerp(p, .45); v.sub(P[i]).clampLength(0, i % sub ? 170 : GATE_R * .5).add(P[i]); p.copy(v); }
    for (let it = 0; it < 14; it++) { const c = this.line.map(p => p.clone()); this.line.forEach((p, i) => { p.copy(c[i]).multiplyScalar(.5).addScaledVector(c[(i + 1) % n], .25).addScaledVector(c[(i + n - 1) % n], .25); }); }
    // profil : relief maximal d'un couloir de 260 m, dilaté puis lissé avec la même fenêtre (reste donc au-dessus)
    const top = this.line.map((p, i) => { const q = this.line[(i + 1) % n], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); let m = 0; for (let k = 0; k < 4; k++) for (let j = -2; j < 3; j++) m = Math.max(m, height(p.x + dx * k / 4 - dz / l * j * 65, p.z + dz * k / 4 + dx / l * j * 65, 6)); return m; });
    const W = 3, dil = top.map((_, i) => { let m = 0; for (let k = -W; k <= W; k++) m = Math.max(m, top[(i + k + n) % n]); return m; });
    this.line.forEach((p, i) => { let s = 0, w = 0; for (let k = -W; k <= W; k++) { const c = 1 + Math.cos(k / (W + 1) * Math.PI); s += dil[(i + k + n) % n] * c; w += c; } p.y = s / w + 95; });
    // pente limitée à ~11° : on ne peut que relever le profil, jamais l'enterrer
    for (let k = 0; k < 2 * n; k++) for (const [i, j] of [[k % n, (k + 1) % n], [(2 * n - k) % n, (2 * n - k - 1) % n]]) { const p = this.line[i], q = this.line[j]; q.y = Math.max(q.y, p.y - Math.hypot(p.x - q.x, p.z - q.z) * .2); }
    for (let k = 0; k < 10; k++) { const y = this.line.map(p => p.y); this.line.forEach((p, i) => { p.y = Math.max(y[i], (y[(i + 1) % n] + y[(i + n - 1) % n]) / 2); }); }
    this.g.forEach((g, i) => g.copy(this.line[i * sub]));   // les portes se posent sur la trajectoire finale
    this.curve = new THREE.CatmullRomCurve3(this.line, true, 'centripetal'); this.curve.arcLengthDivisions = 1200; this.len = this.curve.getLength();
    // vitesse admissible par rayon de courbure, puis passe de freinage en sens inverse
    const m = this.m = 700; this.pt = []; this.tan = []; this.vmax = new Float32Array(m); for (let i = 0; i < m; i++) { this.pt.push(this.curve.getPointAt(i / m)); this.tan.push(this.curve.getTangentAt(i / m)); }
    const ds = this.len / m; this.kv = this.tan.map((t, i) => this.tan[(i + 4) % m].clone().sub(this.tan[(i + m - 4) % m]).divideScalar(8 * ds)); for (let i = 0; i < m; i++) this.vmax[i] = Math.min(300, Math.sqrt(5.4 * 9.81 / Math.max(this.kv[i].length(), 1e-6)));
    for (let k = 2 * m; k > 0; k--) { const i = k % m, j = (i + 1) % m; this.vmax[i] = Math.min(this.vmax[i], Math.sqrt(this.vmax[j] ** 2 + 2 * 7 * ds)); }
    this.gs = this.g.map(p => { let bi = 0, bd = 1e9; this.pt.forEach((q, i) => { const d = q.distanceToSquared(p); if (d < bd) { bd = d; bi = i; } }); return bi / m; });
    const tg = new THREE.TorusGeometry(GATE_R, 1.5, 10, 72), t2 = new THREE.TorusGeometry(GATE_R + 5, .5, 6, 72);
    this.hoops = this.g.map((p, i) => { const o = new THREE.Group(), mt = new THREE.MeshBasicMaterial(); o.add(new THREE.Mesh(tg, mt), new THREE.Mesh(t2, mt)); o.position.copy(p); o.lookAt(v.copy(p).add(this.tan[Math.round(this.gs[i] * m) % m])); o.visible = false; scene.add(o); return { o, mt, n: new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion) }; });
    this.riv = [['Autan', 0x3fb2e8, .985, [.2, .55, .9]], ['Sirocco', 0xf2c230, .955, [.95, .75, .15]], ['Levant', 0x57c98a, .925, [.3, .85, .5]]].map(([name, col, sk, sm], i) => { const jet = makeJet(col); jet.visible = false; scene.add(jet); const rb = fx.ribbon(110, sm, .8, 4.5); rb.step = 14; rb.spread = .7; return { name, sk, jet, rb, i, off: (i - 1) * 26, col }; });
    this.on = false;
  }
  at(s) { const u = ((s / this.len) % 1 + 1) % 1 * this.m, i = u | 0, t = u - i, j = (i + 1) % this.m; a.lerpVectors(this.pt[i], this.pt[j], t); b.lerpVectors(this.tan[i], this.tan[j], t).normalize(); return { p: a, t: b, i }; }
  start() {
    this.on = true; this.lap = 1; this.next = 0; this.time = 0; this.count = 4; this.done = false; this.passed = 0; this.miss = 0; const s0 = this.gs[0] * this.len - 2600; this.s0 = s0;
    this.riv.forEach((r, i) => { r.s = s0 + 90 + i * 55; r.v = 215; r.jet.visible = true; r.fin = 0; r.bank = 0; r.rb.pts.length = 0; }); this.hoops.forEach(h => h.o.visible = true); return this.spawn(s0);
  }
  stop() { this.on = false; this.hoops.forEach(h => h.o.visible = false); this.riv.forEach(r => { r.jet.visible = false; r.rb.pts.length = 0; }); }
  spawn(s) { const { p, t } = this.at(s); M.lookAt(p, v.copy(p).add(t), UP); const q = new THREE.Quaternion().setFromRotationMatrix(M); return { p: p.clone(), q, v: 215 }; }
  respawn() { const i = (this.next + this.g.length - 1) % this.g.length; return this.passed ? this.spawn(this.gs[i] * this.len + 60) : this.spawn(this.s0); }
  prog(p) { // abscisse curviligne du joueur, contrainte par la dernière porte franchie
    const n = this.g.length, lapS = Math.floor(this.passed / n), g = this.g[this.next], d = p.distanceTo(g), i = this.next; let sg = this.gs[i] * this.len; if (i === 0 && this.passed > 0) sg += 0; const base = this.gs[0] * this.len; let rel = sg - base; if (rel < 0) rel += this.len; return base + rel + lapS * this.len - d; }
  update(dt, F, prevP, ev) {
    if (!this.on) return; const n = this.g.length;
    if (this.count > 0) { const c = Math.ceil(this.count); this.count -= dt; const d = Math.ceil(this.count); if (d !== c) ev.count(d); } else if (!this.done) this.time += dt;
    const h = this.hoops[this.next], g = this.g[this.next]; this.hoops.forEach((q, i) => { const k = i === this.next && !this.done; const f = k ? 1 + .35 * Math.sin(performance.now() * .006) : 1; q.mt.color.setRGB(k ? 9 * f : 1.1, k ? 2.1 * f : 1.15, k ? .25 : 1.25); });
    if (!this.done && !F.crashed) {
      const d0 = v.copy(prevP).sub(g).dot(h.n), d1 = v.copy(F.p).sub(g).dot(h.n);
      if (d0 < 0 && d1 >= 0) { v.lerpVectors(prevP, F.p, d0 / (d0 - d1)); const r = v.distanceTo(g); if (r < GATE_R + 6) { this.passed++; this.next = (this.next + 1) % n; if (this.passed === n * this.laps + 1) { this.done = true; ev.finish(this.place(F.p), this.time); } else { if (this.passed > 1 && (this.passed - 1) % n === 0) { this.lap++; ev.lap(this.lap); } ev.gate(this.passed); } } else if (r < 3000) { this.time += 3; ev.miss(); this.passed++; this.next = (this.next + 1) % n; if (this.passed === n * this.laps + 1) { this.done = true; ev.finish(this.place(F.p), this.time); } } }
    }
    const ps = this.prog(F.p), end = this.gs[0] * this.len + this.laps * this.len;
    for (const r of this.riv) {
      const q = this.at(r.s), gap = r.s - ps, rub = clamp(1 - gap / 9000, .86, 1.1), vt = this.vmax[(q.i + 3) % this.m] * r.sk * rub; r.v += clamp(vt - r.v, -20 * dt, 12 * dt); r.s += r.v * dt; if (r.s >= end && !r.fin) r.fin = this.time;
      const w = this.at(r.s), t = w.t, p = w.p, kv = this.kv[w.i], off = r.off * (.5 + .5 * Math.sin(r.s / 900 + r.i * 2)), rx = -t.z, rz = t.x, l = Math.hypot(rx, rz) || 1; const lat = (kv.x * rx + kv.z * rz) / l * r.v * r.v; const bk = Math.atan2(lat, 9.81 + kv.y * r.v * r.v * .5); r.bank += (clamp(bk, -1.5, 1.5) - r.bank) * Math.min(1, dt * 3);
      r.jet.position.set(p.x + rx / l * off, p.y + Math.sin(r.s / 500 + r.i) * 6 + r.i * 5, p.z + rz / l * off); M.lookAt(v.set(0, 0, 0), t, UP); r.jet.quaternion.setFromRotationMatrix(M); r.jet.rotateZ(-r.bank); r.jet.rotateX(.05);
      r.jet.updateMatrixWorld(); r.jet.userData.set({ pitch: Math.min(1, Math.abs(r.bank)) * .5, roll: clamp(bk - r.bank, -1, 1), yaw: 0, flap: 0, brake: 0, gear: 0, spin: 0, thr: 1, ab: vt > r.v + 1 ? 1 : .35 });
      this.fx.push(r.rb, v.set(0, 0, 9).applyMatrix4(r.jet.matrixWorld), .42);
    }
  }
  place(p) { const s = this.prog(p); return 1 + this.riv.filter(r => this.done ? r.fin && r.fin < this.time : r.s > s).length; }
}
