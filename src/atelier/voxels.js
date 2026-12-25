// Motor de escultura: a pedra é um campo de distância numa grade de voxels.
// Negativo = dentro da pedra. Cada golpe subtrai o formato da ferramenta do campo,
// respeitando a obra que está "guardada" lá dentro, e só os blocos tocados são
// malhados de novo (surface nets). Distâncias em voxels; posições em metros.

export const LADO = 24; // células por lado de cada bloco da malha
export const AR = 12; // valor usado para "longe da pedra"

const { abs, min, max, sqrt, floor, round } = Math;
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- ruído barato (tabela periódica 32³) ----------
const RN = 32;
const tabela = new Float32Array(RN * RN * RN);
{
  let s = 20261225;
  for (let i = 0; i < tabela.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    tabela[i] = (s / 4294967296) * 2 - 1;
  }
}
export function ruido(x, y, z) {
  const xi = floor(x), yi = floor(y), zi = floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const x0 = xi & 31, x1 = (xi + 1) & 31, y0 = (yi & 31) << 5, y1 = ((yi + 1) & 31) << 5, z0 = (zi & 31) << 10, z1 = ((zi + 1) & 31) << 10;
  const a = tabela[x0 | y0 | z0], b = tabela[x1 | y0 | z0], c = tabela[x0 | y1 | z0], d = tabela[x1 | y1 | z0];
  const e = tabela[x0 | y0 | z1], f = tabela[x1 | y0 | z1], g = tabela[x0 | y1 | z1], h = tabela[x1 | y1 | z1];
  const p = a + (b - a) * fx, q = c + (d - c) * fx, r = e + (f - e) * fx, t = g + (h - g) * fx;
  const u = p + (q - p) * fy, v = r + (t - r) * fy;
  return u + (v - u) * fz;
}

// Direções usadas para medir a oclusão de cada vértice.
const DIRS = [];
for (let i = 0; i < 26; i++) {
  const y = 1 - (2 * (i + 0.5)) / 26, r = sqrt(1 - y * y), a = i * 2.399963;
  DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]);
}

const CANTO = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
const ARESTA = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

// Vértices temporários de um bloco.
const MAXV = 24000;
const tPos = new Float32Array(MAXV * 3);
const tNor = new Int8Array(MAXV * 4);
const tDad = new Uint8Array(MAXV * 4);
const tInd = new Uint16Array(MAXV * 9);
const tIdx = new Int32Array((LADO + 1) ** 3);
const v8 = new Float32Array(8);

export const HIST = 40; // faixas do histograma de sobra (0 a 8 voxels)

export class Pedra {
  // alvo: Int8Array com a obra (1/16 de voxel) ou null no bloco livre.
  constructor({ nx, ny, nz, h, alvo = null, margens }) {
    this.nx = nx; this.ny = ny; this.nz = nz; this.h = h;
    this.sx = 1; this.sy = nx; this.sz = nx * ny;
    const n = nx * ny * nz;
    this.d = new Float32Array(n);
    this.f = new Uint8Array(n);
    this.alvo = alvo;
    this.margens = margens || { ponteiro: 4.2, gradina: 1.3 };
    this.bx = Math.ceil((nx - 1) / LADO); this.by = Math.ceil((ny - 1) / LADO); this.bz = Math.ceil((nz - 1) / LADO);
    this.blocos = [];
    for (let k = 0; k < this.bz; k++) for (let j = 0; j < this.by; j++) for (let i = 0; i < this.bx; i++) {
      this.blocos.push({ i, j, k, sujo: true, tarde: false, nv: 0, ni: 0, dados: null, est: null });
    }
    this.total = [0, 0, 0];
    this.resta = [0, 0, 0];
    this.passou = 0;
    this.pilha = [];
  }

  idx(i, j, k) { return i + this.nx * (j + this.ny * k); }
  // metros <-> coordenadas de amostra
  paraGrade(x, y, z, o = []) {
    o[0] = x / this.h + this.nx / 2 - 0.5;
    o[1] = y / this.h + 1.5;
    o[2] = z / this.h + this.nz / 2 - 0.5;
    return o;
  }
  paraMetros(i, j, k, o = []) {
    o[0] = (i + 0.5 - this.nx / 2) * this.h;
    o[1] = (j - 1.5) * this.h;
    o[2] = (k + 0.5 - this.nz / 2) * this.h;
    return o;
  }

  classe(a) { // a = distância até a obra em voxels
    const m = this.margens;
    if (a > m.ponteiro + 1.5) return 0;
    if (a > m.gradina + 0.75) return 1;
    if (a > 0.35) return 2;
    return -1;
  }

  // Bloco bruto, com faces serradas levemente irregulares e quinas gastas.
  encher(semente = 1) {
    const { nx, ny, nz, d, f, alvo } = this;
    const hx = (nx - 4) / 2, hy = (ny - 4) / 2, hz = (nz - 4) / 2;
    this.total = [0, 0, 0]; this.passou = 0;
    let p = 0;
    for (let k = 0; k < nz; k++) {
      const z = k + 0.5 - nz / 2;
      for (let j = 0; j < ny; j++) {
        const y = j + 0.5 - ny / 2;
        for (let i = 0; i < nx; i++, p++) {
          const x = i + 0.5 - nx / 2;
          const qx = abs(x) - hx, qy = abs(y) - hy, qz = abs(z) - hz;
          const m = max(qx, qy, qz);
          let v;
          if (m > -7) {
            // quinas: onde duas faces se encontram, a pedra lasca
            const s1 = max(min(qx, qz), min(qx, qy), min(qy, qz));
            const r = ruido(x * 0.17 + semente, y * 0.17, z * 0.17) * 0.6 + ruido(x * 0.41, y * 0.41 + semente, z * 0.41) * 0.4;
            const quina = lim(1 + (s1 + 1.5) / 5, 0, 1);
            const R = 1.3;
            const ax = max(qx + R, 0), ay = max(qy + R, 0), az = max(qz + R, 0);
            v = sqrt(ax * ax + ay * ay + az * az) + min(max(qx, qy, qz) + R, 0) - R;
            v += 0.22 * r + quina * quina * (0.9 + 1.5 * r);
            if (j < 4) v = max(v, -y - hy); // base plana no prato
          } else v = m;
          // a obra nunca pode ficar para fora do bloco
          if (alvo) { const a = alvo[p] / 16; if (v > a - 0.6) v = a - 0.6 < v ? min(v, max(a, v - 3)) : v; }
          v = lim(v, -AR, AR);
          d[p] = v;
          f[p] = 6;
          if (alvo && v < 0) { const c = this.classe(alvo[p] / 16); if (c >= 0) this.total[c]++; }
        }
      }
    }
    this.resta = [...this.total];
    this.pilha = [];
    for (const b of this.blocos) b.sujo = true;
  }

  // Leva a peça inteira até o limite de uma ferramenta (início de lição ou fim de etapa).
  // j0..j1: camadas a processar, para poder animar de cima para baixo.
  reduzir({ margem, rugosidade = 0, freq = 0.3, acab, j0 = 0, j1 = this.ny }) {
    const { nx, ny, nz, d, f, alvo } = this;
    if (!alvo) return 0;
    let tirou = 0;
    for (let k = 0; k < nz; k++) for (let j = j0; j < j1; j++) {
      let p = nx * (j + ny * k);
      for (let i = 0; i < nx; i++, p++) {
        const a = alvo[p] / 16;
        if (a < margem - 3) continue;
        let q = a - margem;
        if (rugosidade) q -= rugosidade * ruido(i * freq, j * freq, k * freq);
        const old = d[p];
        if (q > old) {
          d[p] = q > AR ? AR : q;
          if (old < 0 && q >= 0) { tirou++; const c = this.classe(a); if (c >= 0) this.resta[c]--; }
          if (q < 3 && old < q - 0.02) f[p] = acab;
        }
      }
    }
    this.sujarCaixa(0, j0 - 2, 0, nx, j1 + 2, nz);
    return tirou;
  }

  sujarCaixa(i0, j0, k0, i1, j1, k1, tarde = false) {
    const a = max(0, floor(i0 / LADO)), b = min(this.bx - 1, floor(i1 / LADO));
    const c = max(0, floor(j0 / LADO)), e = min(this.by - 1, floor(j1 / LADO));
    const g = max(0, floor(k0 / LADO)), l = min(this.bz - 1, floor(k1 / LADO));
    for (let k = g; k <= l; k++) for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) {
      const bl = this.blocos[i + this.bx * (j + this.by * k)];
      if (tarde) { if (!bl.sujo) bl.tarde = true; } else bl.sujo = true;
    }
  }

  // Guarda uma cópia da região antes de mexer, para desfazer.
  iniciarTraco() { this.pilha.push([]); if (this.pilha.length > 24) this.pilha.shift(); }
  guardar(i0, j0, k0, i1, j1, k1) {
    if (!this.pilha.length) this.iniciarTraco();
    const traco = this.pilha[this.pilha.length - 1];
    if (traco.length > 160) return;
    const w = i1 - i0, hh = j1 - j0, dd = k1 - k0;
    const cd = new Float32Array(w * hh * dd), cf = new Uint8Array(w * hh * dd);
    let q = 0;
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
      const p = i0 + this.nx * (j + this.ny * k);
      cd.set(this.d.subarray(p, p + w), q); cf.set(this.f.subarray(p, p + w), q); q += w;
    }
    traco.push({ i0, j0, k0, i1, j1, k1, cd, cf });
  }
  desfazer() {
    let traco;
    while (this.pilha.length && !(traco = this.pilha.pop()).length);
    if (!traco || !traco.length) return false;
    for (let t = traco.length - 1; t >= 0; t--) {
      const { i0, j0, k0, i1, j1, k1, cd, cf } = traco[t];
      const w = i1 - i0; let q = 0;
      for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
        let p = i0 + this.nx * (j + this.ny * k);
        for (let i = 0; i < w; i++, p++, q++) {
          if (this.alvo && this.d[p] >= 0 && cd[q] < 0) { const a = this.alvo[p] / 16; const c = this.classe(a); if (c >= 0) this.resta[c]++; else if (a < -0.4) this.passou--; }
          this.d[p] = cd[q]; this.f[p] = cf[q];
        }
      }
      this.sujarCaixa(i0 - 1, j0 - 1, k0 - 1, i1 + 1, j1 + 1, k1 + 1);
    }
    return true;
  }
  get podeDesfazer() { return this.pilha.some(t => t.length); }

  // Aplica uma ferramenta de percussão. Tudo em voxels, no sistema da grade.
  // c: centro na superfície; n: normal; t: direção do corte (tangente).
  // forma: { ru, rv, rw, fundo, quadrado, ruido } ; margem: quanto fica acima da obra.
  golpe({ c, n, t, forma, margem = 0, rugosidade = 0, freq = 0.3, acab, invadir = 0 }) {
    const { nx, ny, nz, d, f, alvo } = this;
    const sx = n[1] * t[2] - n[2] * t[1], sy = n[2] * t[0] - n[0] * t[2], sz = n[0] * t[1] - n[1] * t[0];
    const { ru, rv, rw, fundo } = forma;
    const R = max(ru, rv, rw) + 3;
    // centro do elipsoide fica acima da superfície: a profundidade no meio é `fundo`
    const up = rw - fundo;
    const ox = c[0] + n[0] * up, oy = c[1] + n[1] * up, oz = c[2] + n[2] * up;
    const i0 = max(1, floor(ox - R)), i1 = min(nx - 1, Math.ceil(ox + R) + 1);
    const j0 = max(0, floor(oy - R)), j1 = min(ny - 1, Math.ceil(oy + R) + 1);
    const k0 = max(1, floor(oz - R)), k1 = min(nz - 1, Math.ceil(oz + R) + 1);
    if (i0 >= i1 || j0 >= j1 || k0 >= k1) return { tirou: 0, passou: 0, alisou: 0 };
    this.guardar(i0, j0, k0, i1, j1, k1);
    const menor = min(ru, rv, rw);
    const iru = 1 / ru, irv = 1 / rv, irw = 1 / rw;
    const quad = forma.quadrado || 0, amp = forma.ruido || 0, fr = forma.freq || 0.28;
    let tirou = 0, passou = 0, alisou = 0;
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
      let p = i0 + nx * (j + ny * k);
      const dy = j - oy, dz = k - oz;
      for (let i = i0; i < i1; i++, p++) {
        const dx = i - ox;
        const w = dx * n[0] + dy * n[1] + dz * n[2];
        const old = d[p];
        if (old > 4) continue;
        const u = (dx * t[0] + dy * t[1] + dz * t[2]) * iru, v = (dx * sx + dy * sy + dz * sz) * irv, ww = w * irw;
        // o formato: elipsoide, ou uma "almofada" de fundo chato para o cinzel
        let r;
        if (quad) { const uu = u * u, vv = v * v; r = sqrt(sqrt(uu * uu + vv * vv) + ww * ww); } else r = sqrt(u * u + v * v + ww * ww);
        let b = (r - 1) * menor;
        if (b > 3) continue;
        if (amp) b += amp * ruido(i * fr, j * fr + 7, k * fr);
        let novo = -b;
        let q = AR;
        if (alvo) {
          const a = alvo[p] / 16;
          q = a - margem + invadir;
          if (rugosidade) q -= rugosidade * ruido(i * freq, j * freq, k * freq);
          if (q < novo) novo = q;
        }
        if (j <= 1 && novo > old && j < 1) novo = old;
        if (novo > old + 0.001) {
          d[p] = novo;
          if (old < 0 && novo >= 0) {
            tirou++;
            if (alvo) { const a = alvo[p] / 16; const cl = this.classe(a); if (cl >= 0) this.resta[cl]--; else if (a < -0.4) passou++; }
          }
        }
        // marca da ferramenta na pele da pedra
        const dn = d[p];
        if (b < 1.6 && dn > -2.6 && dn < 2.6) {
          if (novo > old + 0.02) f[p] = acab;
          else if (f[p] < acab && q < 1.6) { f[p] = min(acab, f[p] + 90); alisou++; }
        }
      }
    }
    this.passou += passou;
    this.sujarCaixa(i0 - 2, j0 - 2, k0 - 2, i1 + 1, j1 + 1, k1 + 1);
    this.sujarCaixa(i0 - 8, j0 - 8, k0 - 8, i1 + 7, j1 + 7, k1 + 7, true);
    return { tirou, passou, alisou };
  }

  // Grosa e lixa: esfrega a superfície. força 0..1, acab alvo, taxa por passada.
  esfregar({ c, raio, taxa, acab, ate, desgaste = 0, alisar = 0 }) {
    const { nx, ny, nz, d, f, alvo, sy: SY, sz: SZ } = this;
    const R = raio + 1.5;
    const i0 = max(2, floor(c[0] - R)), i1 = min(nx - 2, Math.ceil(c[0] + R) + 1);
    const j0 = max(1, floor(c[1] - R)), j1 = min(ny - 2, Math.ceil(c[1] + R) + 1);
    const k0 = max(2, floor(c[2] - R)), k1 = min(nz - 2, Math.ceil(c[2] + R) + 1);
    if (i0 >= i1 || j0 >= j1 || k0 >= k1) return { tirou: 0, passou: 0, alisou: 0, marca: 0 };
    this.guardar(i0, j0, k0, i1, j1, k1);
    let tirou = 0, alisou = 0, marca = 0;
    const ir = 1 / raio;
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
      let p = i0 + nx * (j + ny * k);
      const dy = (j - c[1]) * ir, dz = (k - c[2]) * ir;
      for (let i = i0; i < i1; i++, p++) {
        const old = d[p];
        if (old > 2.5 || old < -3) continue;
        const dx = (i - c[0]) * ir;
        const r2 = dx * dx + dy * dy + dz * dz;
        if (r2 >= 1) continue;
        const w = 1 - r2 * r2;
        let novo = old;
        if (alisar) {
          const m = (d[p - 1] + d[p + 1] + d[p - SY] + d[p + SY] + d[p - SZ] + d[p + SZ]) / 6;
          novo += (m - old) * alisar * w;
        }
        novo += desgaste * w;
        if (alvo) {
          const a = alvo[p] / 16;
          // nunca passa da obra; onde já chegou, só muda a pele
          if (old >= a - 0.02) novo = old; else if (novo > a) novo = a;
          if (novo < old) novo = old;
        }
        if (novo !== old) {
          d[p] = novo;
          if (old < 0 && novo >= 0) { tirou++; if (alvo) { const cl = this.classe(alvo[p] / 16); if (cl >= 0) this.resta[cl]--; } }
        }
        const fo = f[p];
        if (fo < ate) {
          // por cima da marca do cinzel a lixa até pega, mas rende bem menos
          let inc = taxa * w * 255;
          if (fo < acab.minimo) { marca++; inc *= 0.3; } else alisou++;
          f[p] = min(ate, fo + max(1, inc));
        }
      }
    }
    this.sujarCaixa(i0 - 2, j0 - 2, k0 - 2, i1 + 1, j1 + 1, k1 + 1);
    return { tirou, passou: 0, alisou, marca };
  }

  amostra(x, y, z) {
    const { nx, ny, nz, d } = this;
    if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return AR;
    const i = x | 0, j = y | 0, k = z | 0, fx = x - i, fy = y - j, fz = z - k;
    const p = i + nx * (j + ny * k), q = p + this.sz;
    const a = d[p] + (d[p + 1] - d[p]) * fx, b = d[p + nx] + (d[p + nx + 1] - d[p + nx]) * fx;
    const c = d[q] + (d[q + 1] - d[q]) * fx, e = d[q + nx] + (d[q + nx + 1] - d[q + nx]) * fx;
    const g = a + (b - a) * fy, l = c + (e - c) * fy;
    return g + (l - g) * fz;
  }
  amostraAlvo(x, y, z) {
    if (!this.alvo) return AR;
    const { nx, ny, nz } = this;
    const i = lim(round(x), 0, nx - 1), j = lim(round(y), 0, ny - 1), k = lim(round(z), 0, nz - 1);
    return this.alvo[i + nx * (j + ny * k)] / 16;
  }

  normal(x, y, z, e = 1.2, o = []) {
    const a = this.amostra(x + e, y, z) - this.amostra(x - e, y, z);
    const b = this.amostra(x, y + e, z) - this.amostra(x, y - e, z);
    const c = this.amostra(x, y, z + e) - this.amostra(x, y, z - e);
    const m = sqrt(a * a + b * b + c * c) || 1;
    o[0] = a / m; o[1] = b / m; o[2] = c / m;
    return o;
  }

  // Encontra onde um raio (em metros, espaço da peça) toca a pedra.
  raio(ox, oy, oz, dx, dy, dz) {
    const o = this.paraGrade(ox, oy, oz);
    let t0 = 0, t1 = 1e9;
    const N = [this.nx - 1, this.ny - 1, this.nz - 1], D = [dx, dy, dz];
    for (let a = 0; a < 3; a++) {
      if (abs(D[a]) < 1e-9) { if (o[a] < 0 || o[a] > N[a]) return null; continue; }
      let a0 = (0 - o[a]) / D[a], a1 = (N[a] - o[a]) / D[a];
      if (a0 > a1) { const s = a0; a0 = a1; a1 = s; }
      t0 = max(t0, a0); t1 = min(t1, a1);
    }
    if (t0 >= t1) return null;
    let ant = AR;
    for (let t = t0; t <= t1; t += 0.6) {
      const v = this.amostra(o[0] + dx * t, o[1] + dy * t, o[2] + dz * t);
      if (v < 0) {
        const tt = t - 0.6 * (v / (v - ant || -1));
        const g = [o[0] + dx * tt, o[1] + dy * tt, o[2] + dz * tt];
        return { g, p: this.paraMetros(g[0], g[1], g[2]), n: this.normal(g[0], g[1], g[2], 1.2), nl: this.normal(g[0], g[1], g[2], 4), t: tt * this.h };
      }
      ant = v;
    }
    return null;
  }

  // Malha um bloco. Devolve contagens; os dados ficam nos buffers temporários.
  malhar(b) {
    const { nx, ny, nz, d, f, alvo, h } = this;
    const SY = this.sy, SZ = this.sz;
    const i0 = b.i * LADO, i1 = min(i0 + LADO, nx - 1), j0 = b.j * LADO, j1 = min(j0 + LADO, ny - 1), k0 = b.k * LADO, k1 = min(k0 + LADO, nz - 1);
    const L = LADO + 1, L2 = L * L;
    tIdx.fill(-1);
    let nv = 0, ni = 0;
    const est = { n: 0, soma: 0, somaErro: 0, acab: 0, polido: 0, hist: new Uint16Array(HIST), fundo: new Uint16Array(HIST) };
    const cx = 0.5 - nx / 2, cy = -1.5, cz = 0.5 - nz / 2;
    const mm = h * 1000;
    const limDesb = this.margens.ponteiro + 1.9;
    for (let k = max(0, k0 - 1); k < k1; k++) for (let j = max(0, j0 - 1); j < j1; j++) {
      let p = max(0, i0 - 1) + nx * (j + ny * k);
      for (let i = max(0, i0 - 1); i < i1; i++, p++) {
        const a0 = d[p], a1 = d[p + 1], a2 = d[p + SY], a3 = d[p + SY + 1], a4 = d[p + SZ], a5 = d[p + SZ + 1], a6 = d[p + SZ + SY], a7 = d[p + SZ + SY + 1];
        const m = (a0 < 0 ? 1 : 0) | (a1 < 0 ? 2 : 0) | (a2 < 0 ? 4 : 0) | (a3 < 0 ? 8 : 0) | (a4 < 0 ? 16 : 0) | (a5 < 0 ? 32 : 0) | (a6 < 0 ? 64 : 0) | (a7 < 0 ? 128 : 0);
        if (m === 0 || m === 255) continue;
        if (nv >= MAXV - 1) continue;
        v8[0] = a0; v8[1] = a1; v8[2] = a2; v8[3] = a3; v8[4] = a4; v8[5] = a5; v8[6] = a6; v8[7] = a7;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let e = 0; e < 24; e += 2) {
          const ca = ARESTA[e], cb = ARESTA[e + 1], va = v8[ca], vb = v8[cb];
          if ((va < 0) === (vb < 0)) continue;
          const t = va / (va - vb), A = CANTO[ca], B = CANTO[cb];
          sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++;
        }
        const x = i + sx / n, y = j + sy / n, z = k + sz / n;
        const o = nv * 3, o4 = nv * 4;
        tPos[o] = (x + cx) * h; tPos[o + 1] = (y + cy) * h; tPos[o + 2] = (z + cz) * h;
        // normal pelo gradiente
        const E = 1.05;
        let gx = this.amostra(x + E, y, z) - this.amostra(x - E, y, z);
        let gy = this.amostra(x, y + E, z) - this.amostra(x, y - E, z);
        let gz = this.amostra(x, y, z + E) - this.amostra(x, y, z - E);
        const gm = sqrt(gx * gx + gy * gy + gz * gz) || 1;
        gx /= gm; gy /= gm; gz /= gm;
        tNor[o4] = gx * 127; tNor[o4 + 1] = gy * 127; tNor[o4 + 2] = gz * 127; tNor[o4 + 3] = 0;
        // oclusão: quanta pedra existe em volta, no hemisfério da normal
        let oc = 0, tot = 0;
        const bx = x + gx * 1.2, by = y + gy * 1.2, bz = z + gz * 1.2;
        for (let q = 0; q < 26; q++) {
          const D = DIRS[q];
          const dn = D[0] * gx + D[1] * gy + D[2] * gz;
          if (dn < 0.12) continue;
          tot += dn * 1.7;
          let r = 2.6;
          for (let s = 0; s < 2; s++) {
            const ii = (bx + D[0] * r + 0.5) | 0, jj = (by + D[1] * r + 0.5) | 0, kk = (bz + D[2] * r + 0.5) | 0;
            if (jj < 1) oc += dn * (s ? 0.7 : 1); // o prato embaixo também faz sombra
            else if (ii >= 0 && kk >= 0 && ii < nx && jj < ny && kk < nz) {
              const vv = d[ii + nx * (jj + ny * kk)];
              if (vv < 0.4) oc += dn * (s ? 0.7 : 1) * lim(0.5 - vv, 0, 1);
            }
            r = 7.5;
          }
        }
        const ao = 1 - lim(oc / (tot || 1), 0, 1);
        // acabamento: média dos cantos de pedra
        let fs = 0, fn = 0;
        if (m & 1) { fs += f[p]; fn++; } if (m & 2) { fs += f[p + 1]; fn++; } if (m & 4) { fs += f[p + SY]; fn++; } if (m & 8) { fs += f[p + SY + 1]; fn++; }
        if (m & 16) { fs += f[p + SZ]; fn++; } if (m & 32) { fs += f[p + SZ + 1]; fn++; } if (m & 64) { fs += f[p + SZ + SY]; fn++; } if (m & 128) { fs += f[p + SZ + SY + 1]; fn++; }
        const ac = fs / fn;
        let sobra = 0;
        if (alvo) {
          sobra = (alvo[p] + alvo[p + 1] + alvo[p + SY] + alvo[p + SY + 1] + alvo[p + SZ] + alvo[p + SZ + 1] + alvo[p + SZ + SY] + alvo[p + SZ + SY + 1]) / 128;
          if (i >= i0 && j >= j0 && k >= k0 && j > 2) {
            est.n++;
            const smm = sobra * mm;
            const er = max(0, abs(smm) - 1.4) / 30;
            est.somaErro += min(1, er) * (sobra < 0 ? 1.6 : 1);
            if (sobra > 0) { est.soma += sobra; est.hist[min(HIST - 1, (sobra * 5) | 0)]++; } else { est.hist[0]++; est.fundo[min(HIST - 1, (-sobra * 5) | 0)]++; }
            if (sobra < limDesb) est.acab += ac;
            if (sobra < 1.3 && ac > 168) est.polido += (ac - 168) / 72 > 1 ? 1 : (ac - 168) / 72;
          }
        } else if (i >= i0 && j >= j0 && k >= k0) { est.n++; est.acab += ac; if (ac > 168) est.polido += min(1, (ac - 168) / 72); }
        tDad[o4] = ac; tDad[o4 + 1] = ao * 255; tDad[o4 + 2] = lim(sobra * 16 + 64, 0, 255); tDad[o4 + 3] = 0;
        tIdx[(i - i0 + 1) + L * (j - j0 + 1) + L2 * (k - k0 + 1)] = nv;
        nv++;
      }
    }
    // faces
    const I = (i, j, k) => tIdx[(i - i0 + 1) + L * (j - j0 + 1) + L2 * (k - k0 + 1)];
    const quad = (a, b2, c, e, virar) => {
      if (a < 0 || b2 < 0 || c < 0 || e < 0) return;
      if (virar) { tInd[ni++] = a; tInd[ni++] = c; tInd[ni++] = b2; tInd[ni++] = a; tInd[ni++] = e; tInd[ni++] = c; } else { tInd[ni++] = a; tInd[ni++] = b2; tInd[ni++] = c; tInd[ni++] = a; tInd[ni++] = c; tInd[ni++] = e; }
    };
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) {
      let p = i0 + nx * (j + ny * k);
      for (let i = i0; i < i1; i++, p++) {
        const s = d[p] < 0;
        if (j > 0 && k > 0) { const s2 = d[p + 1] < 0; if (s !== s2) quad(I(i, j - 1, k - 1), I(i, j, k - 1), I(i, j, k), I(i, j - 1, k), s2); }
        if (i > 0 && k > 0 && j > 1) { const s2 = d[p + SY] < 0; if (s !== s2) quad(I(i - 1, j, k - 1), I(i - 1, j, k), I(i, j, k), I(i, j, k - 1), s2); }
        if (i > 0 && j > 0) { const s2 = d[p + SZ] < 0; if (s !== s2) quad(I(i - 1, j - 1, k), I(i, j - 1, k), I(i, j, k), I(i - 1, j, k), s2); }
      }
    }
    b.nv = nv; b.ni = ni; b.est = est;
    return { nv, ni, pos: tPos, nor: tNor, dad: tDad, ind: tInd };
  }

  // Junta as estatísticas dos blocos num retrato da obra.
  retrato() {
    let n = 0, soma = 0, erro = 0, acab = 0, polido = 0;
    const hist = new Float64Array(HIST), fundo = new Float64Array(HIST);
    for (const b of this.blocos) {
      const e = b.est; if (!e || !e.n) continue;
      n += e.n; soma += e.soma; erro += e.somaErro; acab += e.acab; polido += e.polido;
      for (let i = 0; i < HIST; i++) { hist[i] += e.hist[i]; fundo[i] += e.fundo[i]; }
    }
    n = n || 1;
    let ac = 0, p98 = 0;
    for (let i = 0; i < HIST; i++) { ac += hist[i]; if (ac >= n * 0.985) { p98 = i === 0 ? 0 : (i + 0.5) / 5; break; } }
    // passou do molde: só conta quando um trecho inteiro afundou, não um vértice perdido
    let af = 0, maxP = 0;
    for (let i = HIST - 1; i > 0; i--) { af += fundo[i]; if (af >= 14) { maxP = Math.max(0, (i + 1) / 5 - 0.8); break; } }
    const mm = this.h * 1000;
    return { n, meanExcessMm: (soma / n) * mm, maxExcessMm: p98 * mm, maxOverMm: maxP * mm, erro: erro / n, acab: acab / n / 255, polido: polido / n };
  }

  exportar() {
    const n = this.d.length;
    const cab = 64;
    const buf = new ArrayBuffer(cab + n * 2);
    const v = new DataView(buf);
    v.setUint32(0, 0x4154454c, true); v.setUint16(4, 1, true);
    v.setUint16(6, this.nx, true); v.setUint16(8, this.ny, true); v.setUint16(10, this.nz, true); v.setFloat32(12, this.h, true);
    v.setUint32(16, this.passou, true);
    const q = new Int8Array(buf, cab, n), g = new Uint8Array(buf, cab + n, n);
    for (let i = 0; i < n; i++) q[i] = lim(round(this.d[i] * 16), -127, 127);
    g.set(this.f);
    return buf;
  }
  importar(buf) {
    const v = new DataView(buf);
    if (v.getUint32(0, true) !== 0x4154454c || v.getUint16(6, true) !== this.nx || v.getUint16(8, true) !== this.ny || v.getUint16(10, true) !== this.nz) return false;
    const n = this.d.length;
    const q = new Int8Array(buf, 64, n), g = new Uint8Array(buf, 64 + n, n);
    this.passou = v.getUint32(16, true);
    this.resta = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      this.d[i] = q[i] / 16;
      if (this.alvo && q[i] < 0) { const c = this.classe(this.alvo[i] / 16); if (c >= 0) this.resta[c]++; }
    }
    this.f.set(g);
    this.pilha = [];
    for (const b of this.blocos) b.sujo = true;
    return true;
  }
}
