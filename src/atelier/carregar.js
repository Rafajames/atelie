// Carrega a obra que está "guardada" dentro do bloco: um arquivo de grade (.bin),
// um molde de torno (perfil girado) ou nada, no bloco livre.
import { moldes } from '../molde/moldeData.js';

const mod = import.meta.glob('./obras.js', { eager: true })['./obras.js'];
export const obras = mod?.obras || [];
const cache = new Map();

async function abrirBin(url, n) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Não consegui baixar ' + url);
  let b = new Uint8Array(await r.arrayBuffer());
  if (b[0] === 0x1f && b[1] === 0x8b) {
    const s = new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
    b = new Uint8Array(await new Response(s).arrayBuffer());
  }
  if (b.length !== n) throw new Error(`Grade com tamanho errado: ${b.length} em vez de ${n}`);
  return new Int8Array(b.buffer, b.byteOffset, b.length);
}

// Perfil [altura 0–1, raio 0–1] vira uma peça de revolução.
function girarPerfil(m) {
  const R = 0.15, h = 0.0036, alt = m.height * R;
  const nx = Math.round((2 * R) / h) + 4, nz = nx, ny = Math.round(alt / h) + 4;
  const pts = [];
  const P = m.profile;
  for (let k = 0; k <= 160; k++) {
    const y = k / 160; let r = P[P.length - 1][1];
    for (let i = 1; i < P.length; i++) if (y <= P[i][0]) { const [y0, r0] = P[i - 1], [y1, r1] = P[i]; const t = (y - y0) / Math.max(1e-6, y1 - y0); r = r0 + (r1 - r0) * ((1 - Math.cos(t * Math.PI)) / 2); break; }
    pts.push([(r * R * 0.95) / h, (y * (alt - 2.5 * h)) / h]);
  }
  const topo = pts[pts.length - 1];
  const nr = Math.ceil(nx * 0.75) + 2, tab = new Float32Array(nr * ny);
  for (let j = 0; j < ny; j++) {
    const y = j - 1.5;
    for (let q = 0; q < nr; q++) {
      let d = 1e9;
      const seg = (ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay; const t = Math.min(1, Math.max(0, ((q - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))); d = Math.min(d, Math.hypot(q - ax - vx * t, y - ay - vy * t)); };
      for (let i = 1; i < pts.length; i++) seg(...pts[i - 1], ...pts[i]);
      seg(topo[0], topo[1], 0, topo[1]);
      const f = (Math.max(0, Math.min(1, y / topo[1]))) * 160, i0 = Math.min(159, Math.floor(f));
      const r = pts[i0][0] + (pts[i0 + 1][0] - pts[i0][0]) * (f - i0);
      if (y < 0) d = Math.max(0.01, Math.abs(q - pts[0][0]));
      tab[q + nr * j] = q < r && y < topo[1] ? -d : d;
    }
  }
  const alvo = new Int8Array(nx * ny * nz);
  for (let k = 0, p = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, p++) {
    const r = Math.min(nr - 1.001, Math.hypot(i + 0.5 - nx / 2, k + 0.5 - nz / 2)), a = Math.floor(r), t = r - a;
    const v = tab[a + nr * j] * (1 - t) + tab[a + 1 + nr * j] * t;
    alvo[p] = Math.max(-127, Math.min(127, Math.round(v * 16)));
  }
  return { nx, ny, nz, h, alvo };
}

export async function carregarObra(id, base = './') {
  if (id === 'livre') { const h = 0.0042; return { nx: 90, ny: 122, nz: 90, h, alvo: null }; }
  if (cache.has(id)) return cache.get(id);
  let d;
  const o = obras.find(x => x.id === id), m = moldes.find(x => x.id === id);
  if (o) d = { nx: o.nx, ny: o.ny, nz: o.nz, h: o.h, alvo: await abrirBin(base + o.arquivo, o.nx * o.ny * o.nz) };
  else if (m) d = girarPerfil(m);
  else throw new Error('Obra desconhecida: ' + id);
  cache.set(id, d);
  if (cache.size > 3) cache.delete(cache.keys().next().value);
  return d;
}
