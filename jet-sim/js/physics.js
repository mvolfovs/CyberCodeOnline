// Corps rigide à six degrés de liberté, pas fixe 120 Hz : portance/décrochage, traînée d'onde,
// commandes de vol électriques (demande de vitesse angulaire, limiteur d'incidence et de facteur de charge), train à ressorts.
import * as THREE from 'three';
import { height, clamp, smooth, noise, FIELD } from './noise.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), G = 9.81, MASS = 14000, SW = 50;
const f = V(), r = V(), n = V(), vb = V(), tmp = V(), iq = new THREE.Quaternion(), dq = new THREE.Quaternion(), wr = V(), pv = V(), fb = V(), tq = V(), dir = V(), sd = V();
const GEAR = [V(0, -2.05, -4.6), V(-1.5, -2.05, 1.3), V(1.5, -2.05, 1.3)], HULL = [V(0, -.3, -8.7), V(0, -.75, 0), V(-5.6, 0, 4), V(5.6, 0, 4), V(0, -.55, 7.5), V(0, 1.4, -3.3), V(0, 2.8, 7)];
const INERT = V(1.05e5, 1.2e5, 2.4e4);
export const onRunway = (x, z) => Math.abs(x) < 150 && Math.abs(z) < 1620;
export class Flight {
  constructor() { this.p = V(); this.v = V(); this.q = new THREE.Quaternion(); this.w = V(); this.reset('runway'); this.acc = 0; }
  reset(mode, at) {
    this.w.set(0, 0, 0); this.crashed = false; this.ground = mode === 'runway'; this.flap = 0; this.brake = 0; this.nz = 1; this.alpha = this.beta = 0; this.touch = 0; this.acc = 0; this.gam = null; this.wasG = this.ground; this.stall = this.mach = this.ias = this.slip = 0;
    if (mode === 'runway') { this.p.set(0, FIELD.y + 1.95, 1380); this.v.set(0, 0, 0); this.q.identity(); this.thr = 0; this.eng = .08; this.gearT = this.gear = 1; this.flapT = 1; this.ab = 0; }
    else { this.p.copy(at.p); this.q.copy(at.q); this.v.set(0, 0, -at.v).applyQuaternion(at.q); this.thr = .85; this.eng = .85; this.gearT = this.gear = 0; this.flapT = 0; this.ab = 0; }
  }
  get speed() { return this.v.length(); }
  step(dt, c, assist) { this.acc = Math.min(this.acc + dt, .1); const h = 1 / 120; while (this.acc >= h) { this.acc -= h; this.sub(h, c, assist); if (this.crashed) break; } }
  sub(h, c, assist) {
    const { p, v, q, w } = this, H = Math.max(0, p.y), rho = 1.225 * Math.exp(-H / 9200), a0 = 340 - Math.min(H, 11000) * .0041;
    this.eng += clamp(this.thr - this.eng, -.45 * h, .38 * h); const abT = c.ab && this.eng > .55 ? 1 : 0; this.ab += clamp(abT - this.ab, -3 * h, 2 * h);
    this.gear += clamp(this.gearT - this.gear, -h / 2.6, h / 2.6); this.flap += clamp(this.flapT - this.flap, -h / 2, h / 2); this.brake += clamp((c.brake ? 1 : 0) - this.brake, -h * 3, h * 3);
    iq.copy(q).invert(); f.set(0, 0, -1).applyQuaternion(q); r.set(1, 0, 0).applyQuaternion(q); n.set(0, 1, 0).applyQuaternion(q);
    // turbulence : plus forte près du relief
    const g0 = height(p.x, p.z, 5), agl = p.y - Math.max(0, g0), tb = this.ground ? 0 : 1.1 + 2.4 * smooth(700, 80, 0 + agl) * smooth(80, 500, g0); this.t = (this.t || 0) + h;
    wr.set(noise(this.t * .7, 3) * tb, noise(this.t * .9, 11) * tb, noise(this.t * .6, 23) * tb);
    vb.copy(v).sub(wr).applyQuaternion(iq); const Va = Math.max(vb.length(), .1), al = Math.atan2(-vb.y, -vb.z), be = Math.asin(clamp(vb.x / Va, -1, 1)), Q = .5 * rho * Va * Va, M = Va / a0; this.alpha = Va > 15 ? al : 0; this.beta = be; this.mach = M; this.Q = Q; this.ias = Math.sqrt(2 * Q / 1.225);
    const ac = .4, aa = Math.abs(al); let CL = aa < ac ? 4.3 * al : Math.sign(al) * Math.max(.9 * Math.sin(2 * aa), 1.72 - (aa - ac) * 3.2); this.stall = smooth(.36, .46, aa) * (Va > 25 ? 1 : 0); CL += .38 * this.flap * (aa < .5 ? 1 : 0);
    const CD = .0185 + .108 * CL * CL + .021 * smooth(.92, 1.06, M) - .006 * smooth(1.1, 1.8, M) + .026 * this.gear + .085 * this.brake + .024 * this.flap + 1.3 * Math.sin(al) ** 2 * this.stall + .5 * be * be;
    const sA = Math.sin(al), cA = Math.cos(al), qs = Q * SW; let L = qs * CL; L = clamp(L, -4 * MASS * G, 9.5 * MASS * G);
    dir.copy(vb).divideScalar(Va); fb.set(-qs * 1.3 * be, L * cA, -L * sA).addScaledVector(dir, -qs * CD);
    const T = (this.eng * 92000 + this.ab * 72000) * (.35 + .65 * rho / 1.225) * (1 + .18 * clamp(M, 0, 1.4)); fb.z -= T;
    this.nz += ((this.wasG ? 1 : fb.y / (MASS * G)) - this.nz) * Math.min(1, h * 9);
    // commandes de vol
    const roll = Math.atan2(r.y, n.y), cR = n.y, pit = Math.asin(clamp(f.y, -1, 1)), au = clamp(Q / 6500, 0, 1), grv = G / Math.max(Va, 60); this.roll = -roll; this.pitch = pit;
    const gm = 8.6, qm = Math.min(.85, c.pitch > 0 ? gm * grv : 4 * grv); let qd = c.pitch * qm; const bank = Math.abs(roll);
    if (!this.ground && bank < 2) qd += grv * (1 / Math.max(.22, Math.cos(roll)) - Math.cos(roll)) * Math.cos(pit) * (assist ? 1 : .6);
    // assistance : manche au neutre, la pente de la trajectoire est conservée
    const gam = Math.asin(clamp(v.y / Math.max(v.length(), 1), -1, 1)); if (this.gam === null || !assist || this.ground || Math.abs(c.pitch) > .04 || Math.abs(pit) > 1.1 || bank > 1.4) this.gam = gam; else qd += clamp((this.gam - gam) * 1.1, -.12, .12) * Math.cos(roll);
    qd = Math.min(qd, (.385 - al) * 3.2); qd = Math.max(qd, (-.2 - al) * 3.2);
    let pd = -c.roll * 3.7; if (assist && !this.ground) { const lv = smooth(1.25, .9, Math.abs(pit)); const bm = 1.24 + (Math.acos(1 / (3.2 + 5.6 * Math.max(0, c.pitch))) - 1.24 + clamp(gam * 1.6, -.35, .5)) * Math.abs(c.roll) ** 2; let e = -c.roll * bm - roll;   // plus on tire, plus on s'incline : le virage serré reste en palier
      pd = THREE.MathUtils.lerp(pd, clamp(e * 2.6, -2.8, 2.8), lv); }
    let rd = -c.yaw * .32 - (this.ground ? 0 : grv * Math.sin(-roll) * Math.cos(pit) * .95); if (this.ground) pd = 0;
    tq.set(clamp((qd - w.x) * 7, -4.2, 4.2) * au - al * Math.min(Q * 6e-5, .8) * (1 - au), clamp((rd - w.y) * 4, -1.4, 1.4) * au + -be * Math.min(Q * 3.2e-4, 5), clamp((pd - w.z) * 7, -13, 13) * au).multiply(INERT);
    if (this.stall > .5) tq.z += noise(this.t * 3, 40) * 4e4;
    // train et sol
    const fl = p.y < 14 || agl < 14; this.ground = false; this.slip = 0;
    if (fl) {
      if (this.gear > .9) for (let i = 0; i < 3; i++) {
        tmp.copy(GEAR[i]).applyQuaternion(q); const x = p.x + tmp.x, z = p.z + tmp.z, y = p.y + tmp.y, gh = height(x, z), d = gh - y; if (gh < -.2 || d < 0) continue;
        pv.crossVectors(w, GEAR[i]).applyQuaternion(q).add(v); if (!this.wasG && pv.y < -7.5) return this.crash('Impact trop violent'); if (d > .75) return this.crash('Train brisé');
        if (!this.wasG && pv.y < -.6 && v.length() > 30) { this.touch = 1; this.sink = -pv.y; }
        const N = clamp(d * 4.2e5 - pv.y * 4.6e4, 0, 9e5), st = i ? 0 : -clamp(c.yaw + c.roll, -1, 1) * .55 / (1 + v.length() * .045); sd.set(Math.cos(st), 0, -Math.sin(st)).applyQuaternion(q); sd.y = 0; sd.normalize(); dir.set(-sd.z, 0, sd.x).negate(); if (dir.dot(f) < 0) dir.negate();
        const vs = pv.dot(sd), vf = pv.dot(dir), rough = onRunway(x, z) ? 0 : .06, mu = .018 + rough + (i && c.brake ? .55 : 0) + (this.thr < .05 && v.length() < 3 ? .3 : 0);
        const Fs = -clamp(vs * 2.4e4, -.85 * N, .85 * N), Ff = -clamp(vf * 2e4, -mu * N, mu * N); this.slip = Math.max(this.slip, Math.abs(vs)); this.ground = true;
        n.set(sd.x * Fs + dir.x * Ff, N, sd.z * Fs + dir.z * Ff).applyQuaternion(iq); fb.add(n); tq.add(pv.crossVectors(GEAR[i], n));
      }
      for (const u of HULL) { tmp.copy(u).applyQuaternion(q).add(p); const gh = height(tmp.x, tmp.z); if (tmp.y < Math.max(0, gh) - .05) return this.crash(gh < 0 ? 'Abîmé en mer' : 'Collision avec le relief'); }
    }
    this.wasG = this.ground; if (this.ground) w.y *= 1 - h * 1.5;
    v.addScaledVector(fb.applyQuaternion(q), h / MASS); v.y -= G * h; p.addScaledVector(v, h);
    w.x += tq.x / INERT.x * h; w.y += tq.y / INERT.y * h; w.z += tq.z / INERT.z * h; w.clampLength(0, 5);
    const wl = w.length(); if (wl > 1e-6) { dq.setFromAxisAngle(tmp.copy(w).divideScalar(wl), wl * h); q.multiply(dq).normalize(); }
  }
  crash(why) { this.crashed = true; this.why = why; }
}
