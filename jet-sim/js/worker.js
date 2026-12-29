// Travail lourd hors du thread principal : tuiles de terrain quantifiées, éclairage
// précalculé (ombre solaire + occlusion), forêts, carte des fonds, textures de bruit.
import { noise, height, clamp, lerp, smooth } from './noise.js';

function bake(x, z, sun) {
  const h0 = height(x, z, 4);
  let s = 1, t = 70;
  const hl = Math.hypot(sun[0], sun[2]) || 1e-3, sx = sun[0] / hl, sz = sun[2] / hl, sl = sun[1] / hl;
  for (let i = 0; i < 14; i++) {
    const d = h0 + 14 + t * sl - height(x + sx * t, z + sz * t, 4);
    s = Math.min(s, .5 + d / (t * .07 + 12));
    if (s <= 0) break;
    t *= 1.36;
  }
  let ao = 0;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, e = (height(x + Math.cos(a) * 260, z + Math.sin(a) * 260, 4) - h0) / 260;
    ao += Math.max(0, e) / Math.sqrt(1 + e * e);
  }
  return [smooth(0, 1, s), clamp(1 - ao / 6 * 1.15, .15, 1)];
}

function chunk({ x, z, s, N, sun }) {
  const n1 = N + 1, st = s / N, W = N + 3, H = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = height(x + (i - 1) * st, z + (j - 1) * st);
  const B = 12, bk = [];
  for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) bk.push(bake(x + i * s / B, z + j * s / B, sun));
  const total = n1 * n1 + 4 * n1, a = new Int16Array(total * 4), nr = new Int8Array(total * 4);
  let lo = 1e9, hi = -1e9;
  const q = h => clamp(Math.round(h / 4000 * 32767), -32767, 32767);
  const at = (i, j) => H[(j + 1) * W + i + 1];
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
    const k = j * n1 + i, h = at(i, j); lo = Math.min(lo, h); hi = Math.max(hi, h);
    // hauteur du niveau parent : cible du morphing entre niveaux de détail
    const oi = i & 1, oj = j & 1;
    const hc = oi && oj ? (at(i - 1, j + 1) + at(i + 1, j - 1)) / 2 : oi ? (at(i - 1, j) + at(i + 1, j)) / 2 : oj ? (at(i, j - 1) + at(i, j + 1)) / 2 : h;
    const bi = i / N * B, bj = j / N * B, i0 = Math.min(B - 1, bi | 0), j0 = Math.min(B - 1, bj | 0), u = bi - i0, v = bj - j0;
    const f = c => lerp(lerp(bk[j0 * (B + 1) + i0][c], bk[j0 * (B + 1) + i0 + 1][c], u), lerp(bk[(j0 + 1) * (B + 1) + i0][c], bk[(j0 + 1) * (B + 1) + i0 + 1][c], u), v);
    a[k * 4] = q(h); a[k * 4 + 1] = q(hc); a[k * 4 + 2] = f(0) * 32767; a[k * 4 + 3] = f(1) * 32767;
    let nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1), ny = 2 * st;
    const l = Math.hypot(nx, ny, nz);
    nr[k * 4] = nx / l * 127; nr[k * 4 + 1] = ny / l * 127; nr[k * 4 + 2] = nz / l * 127;
  }
  for (let e = 0; e < 4; e++) for (let i = 0; i < n1; i++) {
    const src = e === 0 ? i : e === 1 ? N * n1 + i : e === 2 ? i * n1 : i * n1 + N, d = n1 * n1 + e * n1 + i;
    for (let c = 0; c < 4; c++) { a[d * 4 + c] = a[src * 4 + c]; nr[d * 4 + c] = nr[src * 4 + c]; }
  }
  return [{ a, nr, lo, hi }, [a.buffer, nr.buffer]];
}

function rnd(x, y, k) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function trees({ x, z, s, sun }) {
  const G = 24, c = s / G, out = [];
  const B = 6, bk = [];
  for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) bk.push(bake(x + i * s / B, z + j * s / B, sun)[0]);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const cx = Math.round(x / c) + i, cz = Math.round(z / c) + j;
    const px = x + (i + rnd(cx, cz, 1)) * c, pz = z + (j + rnd(cx, cz, 2)) * c;
    if (Math.abs(px) < 430 && Math.abs(pz) < 1950) continue;
    const den = noise(px / 900 + 3, pz / 900) * .8 + noise(px / 210, pz / 210) * .45 + .34;
    if (rnd(cx, cz, 3) > den * 1.9) continue;
    const h = height(px, pz); if (h < 7 || h > 760 + noise(px / 400, pz / 400) * 160) continue;
    const sl = Math.hypot(height(px + 6, pz) - h, height(px, pz + 6) - h) / 6; if (sl > .8) continue;
    const kind = h + noise(px / 700, pz / 700 + 40) * 160 > 170 ? 0 : 1;
    const sh = bk[Math.min(B, Math.round((pz - z) / s * B)) * (B + 1) + Math.min(B, Math.round((px - x) / s * B))];
    out.push(px - x, h - .4, pz - z, (1.15 + rnd(cx, cz, 4) * .95) * (kind ? .8 : 1), kind, sh, rnd(cx, cz, 5));
  }
  // ordre aléatoire : réduire instanceCount éclaircit la forêt sans motif
  const n = out.length / 7, d = new Float32Array(out.length), ord = Array.from({ length: n }, (_, i) => i).sort((p, q) => rnd(p, 7, 9) - rnd(q, 7, 9));
  ord.forEach((o, i) => { for (let k = 0; k < 7; k++) d[i * 7 + k] = out[o * 7 + k]; });
  return [{ d }, [d.buffer]];
}

function map({ x, z, s, R }) {
  const d = new Float32Array(R * R);
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) d[j * R + i] = height(x + (i + .5) / R * s, z + (j + .5) / R * s, 6);
  return [{ d }, [d.buffer]];
}

function tex2({ R }) {
  // RGBA : nuages/météo, macro-variation, roche, grain (tous tuilables). + carte normale/hauteur/AO de détail
  const a = new Uint8Array(R * R * 4), hh = new Float32Array(R * R), b = new Uint8Array(R * R * 4);
  const fbm = (u, v, f, o) => { let s = 0, m = .5; for (let i = 0; i < o; i++) { s += noise(u * f, v * f, f) * m; f *= 2; m *= .5; } return s; };
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
    const u = i / R, v = j / R, k = j * R + i;
    const w = fbm(u, v, 4, 3, 0) * .22;
    let rg = 0, m = .5, f = 6; for (let o = 0; o < 5; o++) { rg += (1 - Math.abs(noise((u + w) * f, (v - w) * f, f))) * m; m *= .5; f *= 2; }
    a[k * 4] = clamp(.5 + fbm(u, v, 5, 5) * .95, 0, 1) * 255;
    a[k * 4 + 1] = clamp(.5 + fbm(u + .37, v + .61, 7, 5) * .95, 0, 1) * 255;
    a[k * 4 + 2] = clamp(rg * 1.7 - .75, 0, 1) * 255;
    const g = fbm(u, v, 32, 3); a[k * 4 + 3] = clamp(.5 + g, 0, 1) * 255;
    hh[k] = rg * 1.25 + g * .3;
  }
  const H = (i, j) => hh[((j + R) % R) * R + (i + R) % R];
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
    const k = j * R + i, sc = R / 42, nx = (H(i - 1, j) - H(i + 1, j)) * sc, ny = (H(i, j - 1) - H(i, j + 1)) * sc, l = Math.hypot(nx, ny, 1);
    const cav = (H(i - 4, j) + H(i + 4, j) + H(i, j - 4) + H(i, j + 4)) / 4 - H(i, j);
    b[k * 4] = (nx / l * .5 + .5) * 255; b[k * 4 + 1] = (ny / l * .5 + .5) * 255;
    b[k * 4 + 2] = clamp(H(i, j) * 1.1 - .35, 0, 1) * 255; b[k * 4 + 3] = clamp(1 - Math.max(0, cav) * 6, 0, 1) * 255;
  }
  return [{ a, b }, [a.buffer, b.buffer]];
}

function tex3({ R }) {
  // R : Perlin-Worley basse fréquence ; G : Worley haute fréquence (érosion des nuages)
  const cells = f => { const p = new Float32Array(f * f * f * 3); for (let i = 0; i < p.length; i++) p[i] = rnd(i, f, 11); return p; };
  const wor = (P, f, x, y, z) => {
    x *= f; y *= f; z *= f; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const i = (((Z + c + f) % f) * f + (Y + b + f) % f) * f + (X + a + f) % f;
      const dx = X + a + P[i * 3] - x, dy = Y + b + P[i * 3 + 1] - y, dz = Z + c + P[i * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d;
    }
    return 1 - Math.min(1, Math.sqrt(m));
  };
  const c1 = cells(4), c2 = cells(8), c3 = cells(14), d = new Uint8Array(R * R * R * 2);
  let k = 0;
  for (let z = 0; z < R; z++) for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
    const u = x / R, v = y / R, w = z / R;
    const p = wor(c2, 8, u, v, w), q = wor(c3, 14, u, v, w);
    d[k++] = clamp(wor(c1, 4, u, v, w) * .68 + p * .27 + q * .1, 0, 1) * 255;
    d[k++] = clamp(p * .55 + q * .45, 0, 1) * 255;
  }
  return [{ d }, [d.buffer]];
}
const jobs = { chunk, trees, map, tex2, tex3 };
onmessage = e => { const [r, t] = jobs[e.data.type](e.data); r.id = e.data.id; postMessage(r, t); };
