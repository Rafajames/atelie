// Confere cada obra do catalogo contra as regras do motor: tamanho, folga, base, bloco e campos.
// Uso: node ferramentas-dev/obras/conferir.mjs
import fs from 'fs'; import z from 'zlib';
const { obras } = await import(new URL('../../src/atelier/obras.js', import.meta.url));
const raiz = new URL('../../public/', import.meta.url).pathname;
let ruim = 0;
for (const o of obras) {
  const b = z.gunzipSync(fs.readFileSync(raiz + o.arquivo)); const a = new Int8Array(b.buffer, b.byteOffset, b.length);
  const { nx, ny, nz } = o, lim = [1e9, -1, 1e9, -1, 1e9, -1]; let zeros = 0;
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) { const v = a[i]; if (v === 0) zeros++; if (v < 0) { lim[0] = Math.min(lim[0], x); lim[1] = Math.max(lim[1], x); lim[2] = Math.min(lim[2], j); lim[3] = Math.max(lim[3], j); lim[4] = Math.min(lim[4], k); lim[5] = Math.max(lim[5], k); } }
  const s = [lim[0] - 2, nx - 3 - lim[1], ny - 3 - lim[3], lim[4] - 2, nz - 3 - lim[5]], bl = [(nx - 4) * o.h, (ny - 4) * o.h, (nz - 4) * o.h];
  const ok = a.length === nx * ny * nz && a.length <= 1.2e6 && !zeros && lim[2] === 2 && s.every((q) => q >= 2) && bl[0] <= 0.5 && bl[1] <= 0.58 && bl[2] <= 0.5 && fs.existsSync(raiz + o.miniatura) && ['id', 'nome', 'autor', 'epoca', 'texto', 'fonte', 'licenca'].every((c) => o[c]) && o.dificuldade >= 1 && o.dificuldade <= 5;
  if (!ok) ruim++; console.log(ok ? 'ok  ' : 'RUIM', o.id, 'sobras x-,x+,topo,z-,z+:', s.join(','), 'base j', lim[2], 'bloco', bl.map((q) => q.toFixed(3)).join(' x '), 'voxels', a.length);
}
console.log(ruim ? ruim + ' com problema' : 'todas passaram'); process.exit(ruim ? 1 : 0);
