// Escultura procedural: cada obra é uma função de distância (SDF).
// A forma exibida mistura o bloco bruto com a obra final conforme o progresso,
// e a malha é gerada com "surface nets" a cada golpe.

const { sqrt, min, max, abs, sin, cos, hypot } = Math;

// ---------- primitivas ----------
const sphere = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;
function ellipsoid(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = sqrt(px * px + py * py + pz * pz);
  const qx = px / rx, qy = py / ry, qz = pz / rz;
  const k1 = sqrt(qx * qx + qy * qy + qz * qz) || 1e-6;
  return (k0 * (k0 - 1)) / k1;
}
function capsule(x, y, z, ax, ay, az, bx, by, bz, r) {
  const pax = x - ax, pay = y - ay, paz = z - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = Math.min(1, Math.max(0, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)));
  return hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r;
}
// cone arredondado entre a (raio ra) e b (raio rb), aproximado
function cone(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const pax = x - ax, pay = y - ay, paz = z - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = Math.min(1, Math.max(0, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)));
  return hypot(pax - bax * h, pay - bay * h, paz - baz * h) - (ra + (rb - ra) * h);
}
function roundBox(x, y, z, cx, cy, cz, hx, hy, hz, r) {
  const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r, qz = abs(z - cz) - hz + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, max(qy, qz)), 0) - r;
}
function torusY(x, y, z, cx, cy, cz, R, r) {
  const q = hypot(x - cx, z - cz) - R;
  return hypot(q, y - cy) - r;
}
// toro "em pé" (plano XY), para as alças do vaso
function torusZ(x, y, z, cx, cy, cz, R, r) {
  const q = hypot(x - cx, y - cy) - R;
  return hypot(q, z - cz) - r;
}
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const sub = (a, b) => max(a, -b);
const rotX = (y, z, a) => [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
const rotZ = (x, y, a) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];

// Bloco bruto sobre a bancada (topo da base em y = -1.12).
const BLOCK = (x, y, z) => roundBox(x, y, z, 0, -0.06, 0, 0.82, 1.06, 0.74, 0.06);

// Cada obra tem: "form" (volumes gerais) e "detail" (obra completa).
const works = {
  bust: {
    form(x, y, z) {
      let d = roundBox(x, y, z, 0, -1.02, 0, 0.42, 0.1, 0.32, 0.03);
      d = smin(d, ellipsoid(x, y, z, 0, -0.56, -0.02, 0.72, 0.4, 0.36), 0.12);
      d = smin(d, capsule(x, y, z, 0, -0.3, 0, 0, 0.1, 0.02, 0.16), 0.1);
      d = smin(d, ellipsoid(x, y, z, 0, 0.36, 0.02, 0.31, 0.4, 0.35), 0.1);
      return d;
    },
    detail(x, y, z, base) {
      let d = base;
      d = smin(d, ellipsoid(x, y, z, 0, 0.5, -0.06, 0.34, 0.33, 0.36), 0.05); // cabelo
      d = smin(d, cone(x, y, z, 0, 0.42, 0.31, 0, 0.29, 0.43, 0.035, 0.06), 0.03); // nariz
      d = smin(d, ellipsoid(x, y, z, 0.31, 0.34, 0.0, 0.05, 0.1, 0.07), 0.03); // orelhas
      d = smin(d, ellipsoid(x, y, z, -0.31, 0.34, 0.0, 0.05, 0.1, 0.07), 0.03);
      d = smin(d, capsule(x, y, z, -0.17, 0.5, 0.31, -0.04, 0.52, 0.34, 0.025), 0.02); // sobrancelhas
      d = smin(d, capsule(x, y, z, 0.17, 0.5, 0.31, 0.04, 0.52, 0.34, 0.025), 0.02);
      d = sub(d, sphere(x, y, z, 0.11, 0.43, 0.37, 0.05)); // olhos
      d = sub(d, sphere(x, y, z, -0.11, 0.43, 0.37, 0.05));
      d = sub(d, capsule(x, y, z, -0.07, 0.17, 0.36, 0.07, 0.17, 0.36, 0.018)); // boca
      d = smin(d, ellipsoid(x, y, z, 0, 0.06, 0.26, 0.11, 0.07, 0.07), 0.05); // queixo
      // ondas do cabelo
      if (y > 0.45) d += 0.008 * sin(x * 40 + y * 12) * sin(z * 30);
      // dobras da roupa no peito
      if (y < -0.35 && y > -0.9) d += 0.012 * sin(x * 18 + y * 6);
      return d;
    },
  },
  eagle: {
    form(x, y, z) {
      let d = ellipsoid(x, y, z, 0, -0.92, 0, 0.62, 0.22, 0.5); // rocha
      const [by, bz] = rotX(y + 0.15, z, -0.25);
      d = smin(d, ellipsoid(x, by, bz, 0, 0, 0, 0.3, 0.5, 0.28), 0.1); // corpo
      d = smin(d, sphere(x, y, z, 0, 0.45, 0.1, 0.2), 0.1); // cabeça
      for (const s of [1, -1]) {
        const [wx, wy] = rotZ(x - s * 0.42, y - 0.1, s * 0.55);
        d = smin(d, ellipsoid(wx, wy, z, 0, 0, -0.08, 0.5, 0.26, 0.09), 0.08); // asas
      }
      return d;
    },
    detail(x, y, z, base) {
      let d = base;
      d = smin(d, cone(x, y, z, 0, 0.47, 0.24, 0, 0.36, 0.42, 0.085, 0.02), 0.03); // bico
      d = sub(d, sphere(x, y, z, 0.1, 0.52, 0.24, 0.035)); // olhos
      d = sub(d, sphere(x, y, z, -0.1, 0.52, 0.24, 0.035));
      d = smin(d, roundBox(x, y, z, 0, -0.62, -0.32, 0.16, 0.18, 0.035, 0.02), 0.05); // cauda
      for (const s of [1, -1]) {
        d = smin(d, capsule(x, y, z, s * 0.1, -0.6, 0.12, s * 0.12, -0.72, 0.22, 0.04), 0.03); // garras
        // penas das asas: sulcos
        if (abs(x) > 0.28) d += 0.012 * abs(sin(abs(x) * 26 + y * 4));
      }
      if (abs(x) <= 0.28 && y > -0.6 && y < 0.3) d += 0.006 * sin(y * 50) * sin(x * 30); // plumagem
      if (y < -0.7) d += 0.015 * sin(x * 9) * sin(z * 11); // textura da rocha
      return d;
    },
  },
  vase: {
    form(x, y, z) {
      const r = hypot(x, z);
      const t = (y + 1.12) / 2.1; // 0 na base, 1 no topo
      const R = 0.2 + 0.42 * sin(Math.PI * min(1, max(0, t * 1.05))) ** 1.3 + (t > 0.82 ? (t - 0.82) * 0.9 : 0);
      let d = (r - R) * 0.8;
      d = max(d, abs(y + 0.07) - 1.02);
      d = smin(d, roundBox(x, y, z, 0, -1.05, 0, 0.3, 0.07, 0.3, 0.05), 0.08); // pé
      return d;
    },
    detail(x, y, z, base) {
      const r = hypot(x, z);
      let d = base;
      d = smin(d, torusY(x, y, z, 0, 0.93, 0, 0.36, 0.045), 0.03); // borda
      d = sub(d, max(r - 0.27, -(y - 0.2))); // boca oca
      for (const s of [1, -1]) d = smin(d, torusZ(x, y, z, s * 0.55, 0.45, 0, 0.17, 0.035), 0.03); // alças
      d = sub(d, torusY(x, y, z, 0, -0.1, 0, 0.6, 0.018)); // frisos
      d = sub(d, torusY(x, y, z, 0, 0.12, 0, 0.6, 0.018));
      if (y > -0.08 && y < 0.1) d += 0.012 * abs(sin(Math.atan2(z, x) * 12)); // ornamento
      return d;
    },
  },
};

// Marcas de ponteiro e cinzel: sulcos irregulares em várias direções.
function chiselNoise(x, y, z) {
  const a = abs(sin(x * 9.1 + y * 5.3 + z * 2.1));
  const b = abs(sin(y * 8.3 - z * 6.7 + x * 1.3));
  const c = abs(sin(z * 10.7 + x * 4.9 - y * 3.1));
  return (min(a, min(b, c)) - 0.35) * 1.4;
}

// Posições das lascas: pontos fixos por obra, sorteados de forma determinística.
function chipCenters(seed, n) {
  const out = [];
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, y = -0.6 + r() * 1.2;
    out.push([cos(a), y, sin(a), 0.06 + r() * 0.05]);
  }
  return out;
}

// Obra final, sem marcas de ferramenta nem lascas (para comparar com um molde).
export function targetSDF(projectId) {
  const w = works[projectId] || works.bust;
  return (x, y, z) => w.detail(x, y, z, w.form(x, y, z));
}

export function shapeSDF(projectId, progress, chips) {
  const w = works[projectId] || works.bust;
  const p = progress;
  const tRough = min(1, p / 30);
  const tForm = min(1, max(0, (p - 30) / 30));
  const tDetail = min(1, max(0, (p - 60) / 25));
  const noiseAmp = 0.03 * (1 - min(1, p / 85)) + (p < 85 ? 0.004 : 0);
  const smooth = x => x * x * (3 - 2 * x);
  const chipList = chipCenters(projectId.length * 977 + 7, chips);
  return (x, y, z) => {
    const block = BLOCK(x, y, z);
    const form = w.form(x, y, z);
    const envelope = max(form - 0.2, block); // forma geral grosseira, ainda limitada pelo bloco
    let d;
    if (tForm === 0) d = block + (envelope - block) * smooth(tRough);
    else if (tDetail === 0) d = envelope + (form - envelope) * smooth(tForm);
    else d = form + (w.detail(x, y, z, form) - form) * smooth(tDetail);
    d += noiseAmp * chiselNoise(x * 2.2, y * 2.2, z * 2.2);
    for (const [cx, cy, cz, cr] of chipList) {
      // a lasca fica na superfície: projeta o centro na direção radial
      const k = 0.62 + (p < 30 ? 0.2 : 0);
      d = max(d, -sphere(x, y, z, cx * k, cy, cz * k, cr));
    }
    return d;
  };
}

// Bounds da grade de amostragem.
const B = { x0: -1.05, x1: 1.05, y0: -1.13, y1: 1.06, z0: -0.95, z1: 0.95 };

// Surface nets: retorna posições (Float32Array) e índices (Uint32Array).
export function meshSDF(sdf, res = 56) {
  const nx = res, ny = Math.round(res * (B.y1 - B.y0) / (B.x1 - B.x0)), nz = Math.round(res * (B.z1 - B.z0) / (B.x1 - B.x0));
  const dx = (B.x1 - B.x0) / (nx - 1), dy = (B.y1 - B.y0) / (ny - 1), dz = (B.z1 - B.z0) / (nz - 1);
  const field = new Float32Array(nx * ny * nz);
  const idx = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let v = sdf(B.x0 + i * dx, B.y0 + j * dy, B.z0 + k * dz);
    // fecha a malha nas bordas da grade (exceto embaixo, apoiado na base)
    if (i === 0 || i === nx - 1 || j === ny - 1 || k === 0 || k === nz - 1) v = max(v, 0.001);
    if (j === 0) v = max(v, 0.001);
    field[idx(i, j, k)] = v;
  }
  const vertIndex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cidx = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const vals = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      const [a, b, e] = corners[c];
      vals[c] = field[idx(i + a, j + b, k + e)];
      if (vals[c] < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = vals[a], vb = vals[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      const ca = corners[a], cb = corners[b];
      sx += ca[0] + (cb[0] - ca[0]) * t;
      sy += ca[1] + (cb[1] - ca[1]) * t;
      sz += ca[2] + (cb[2] - ca[2]) * t;
      n++;
    }
    vertIndex[cidx(i, j, k)] = pos.length / 3;
    pos.push(B.x0 + (i + sx / n) * dx, B.y0 + (j + sy / n) * dy, B.z0 + (k + sz / n) * dz);
  }
  const ind = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) ind.push(a, c, b, a, d, c); else ind.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = field[idx(i, j, k)] < 0, b = field[idx(i + 1, j, k)] < 0;
    if (a === b) continue;
    quad(vertIndex[cidx(i, j - 1, k - 1)], vertIndex[cidx(i, j, k - 1)], vertIndex[cidx(i, j, k)], vertIndex[cidx(i, j - 1, k)], b);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = field[idx(i, j, k)] < 0, b = field[idx(i, j + 1, k)] < 0;
    if (a === b) continue;
    quad(vertIndex[cidx(i - 1, j, k - 1)], vertIndex[cidx(i - 1, j, k)], vertIndex[cidx(i, j, k)], vertIndex[cidx(i, j, k - 1)], b);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = field[idx(i, j, k)] < 0, b = field[idx(i, j, k + 1)] < 0;
    if (a === b) continue;
    quad(vertIndex[cidx(i - 1, j - 1, k)], vertIndex[cidx(i, j - 1, k)], vertIndex[cidx(i, j, k)], vertIndex[cidx(i - 1, j, k)], b);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(ind) };
}
