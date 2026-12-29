// Bruit de gradient et fonction de hauteur du monde. Partagé entre le thread principal
// (collisions, IA, occlusion) et les workers (maillage, arbres, éclairage précalculé).
const P = new Uint8Array(512);
{
  let s = 90417;
  const r = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
  const a = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 0; i < 512; i++) P[i] = a[i & 255];
}
const GX = new Float64Array(16), GY = new Float64Array(16);
for (let i = 0; i < 16; i++) { GX[i] = Math.cos(i * Math.PI / 8) * 1.42; GY[i] = Math.sin(i * Math.PI / 8) * 1.42; }

/** Perlin 2D, environ [-1, 1]. `per` : période entière (0 = infini). */
export function noise(x, y, per = 0) {
  const fx = Math.floor(x), fy = Math.floor(y);
  const u = x - fx, v = y - fy;
  let x0 = fx, y0 = fy, x1 = fx + 1, y1 = fy + 1;
  if (per) { x0 = ((x0 % per) + per) % per; y0 = ((y0 % per) + per) % per; x1 = ((x1 % per) + per) % per; y1 = ((y1 % per) + per) % per; }
  const pa = P[x0 & 255], pb = P[x1 & 255];
  const a = P[pa + (y0 & 255)] & 15, b = P[pb + (y0 & 255)] & 15, c = P[pa + (y1 & 255)] & 15, d = P[pb + (y1 & 255)] & 15;
  const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
  const n0 = GX[a] * u + GY[a] * v, n1 = GX[b] * (u - 1) + GY[b] * v;
  const n2 = GX[c] * u + GY[c] * (v - 1), n3 = GX[d] * (u - 1) + GY[d] * (v - 1);
  const l = n0 + (n1 - n0) * su, m = n2 + (n3 - n2) * su;
  return l + (m - l) * sv;
}
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const FIELD = { y: 16, halfL: 1500, halfW: 24 };   // piste le long de Z, centrée à l'origine

/** Altitude du terrain (m). Continent déformé (domain warping) + crêtes fractales. */
export function height(x, z, oct = 8) {
  const wx = noise(x / 5200 + 7.3, z / 5200 - 2.1) * 1500, wz = noise(x / 5200 - 4.7, z / 5200 + 9.2) * 1500;
  const X = x + wx, Z = z + wz;
  let land = noise(X / 13000 + 3.1, Z / 13000 + 8.4) * .75 + noise(X / 5400 - 11, Z / 5400 + 5) * .3 + noise(X / 2100, Z / 2100) * .09;
  const ix = x - 5200, iz = z + 1500;
  land += .62 * Math.exp(-(ix * ix + iz * iz) / 6.2e7) - .06;
  let h = land > 0 ? land * 190 : land * 460;
  const m = smooth(.12, .62, land);
  if (m > 0) {
    let f = 1 / 4300, a = 1, w = 1, sum = 0;
    for (let i = 0; i < oct; i++) {
      let n = 1 - Math.abs(noise(X * f + i * 17.7, Z * f - i * 9.1));
      n *= n; n *= w; w = clamp(n * 1.9, 0, 1);
      sum += n * a; a *= .47; f *= 2.07;
    }
    h += m * Math.pow(sum * .62, 2.1) * 2050;
  }
  if (oct > 4 && land > -.05) h += (noise(x / 620, z / 620) * 16 + noise(x / 190, z / 190) * 4.5) * smooth(-.05, .12, land);
  // aérodrome et couloir d'approche
  const ax = Math.abs(x), az = Math.abs(z);
  const c = 1 - smooth(700, 2600, ax) * 1 ;
  const corr = c * (1 - smooth(5200, 9000, az));
  if (corr > 0 && h > 40) h = lerp(h, 40 + (h - 40) * .07, corr);
  const dx = Math.max(0, ax - 420), dz = Math.max(0, az - 1800);
  const t = smooth(0, 900, Math.sqrt(dx * dx + dz * dz));
  return t < 1 ? lerp(FIELD.y, h, t) : h;
}
