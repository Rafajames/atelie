// As cinco ferramentas do escultor. Medidas em voxels (~4,5 mm); força ideal 0–1
// numa pedra de dureza 3. As regras seguem docs/pesquisa/escultura-em-pedra.md.
export const FERRAMENTAS = {
  ponteiro: {
    id: 'ponteiro', nome: 'Ponteiro', no: 'Ponteiro', bate: true, martelo: 'Marreta', madeira: false,
    ideal: 0.68, ritmo: 0.36, margem: 4.2, rugosidade: 1.25, freq: 0.24, acab: 22,
    forma: f => ({ ru: 6 + 8.5 * f, rv: 5 + 6.8 * f, rw: 4.4 + 5.6 * f, fundo: 1.6 + 6.0 * f, ruido: 1.9, freq: 0.23 }),
    cacos: [5, 0.0085], inclina: 0.62,
  },
  gradina: {
    id: 'gradina', nome: 'Gradina', no: 'Gradina', bate: true, martelo: 'Marreta', madeira: false,
    ideal: 0.54, ritmo: 0.28, margem: 1.3, rugosidade: 0.38, freq: 0.42, acab: 76,
    forma: f => ({ ru: 8 + 4.5 * f, rv: 6.5 + 4.2 * f, rw: 4 + 3 * f, fundo: 1.3 + 3.6 * f, quadrado: 0, ruido: 0.45, freq: 0.5 }),
    cacos: [4, 0.0055], inclina: 0.78,
  },
  cinzel: {
    id: 'cinzel', nome: 'Cinzel', no: 'Cinzel', bate: true, martelo: 'Maceta', madeira: true,
    ideal: 0.40, ritmo: 0.23, margem: 0, rugosidade: 0, freq: 0.3, acab: 128,
    forma: f => ({ ru: 6.5 + 4 * f, rv: 5.4 + 3 * f, rw: 3.4 + 2.2 * f, fundo: 0.9 + 3.1 * f, quadrado: 1, ruido: 0 }),
    cacos: [3, 0.0036], inclina: 0.95,
  },
  grosa: { id: 'grosa', nome: 'Grosa', no: 'Grosa', bate: false, ideal: 0.45, raio: 8.5, taxa: 0.14, minimo: 0, ate: 172, desgaste: 0.10, alisar: 0.35, acab: 168 },
  lixa: { id: 'lixa', nome: 'Lixa d’água', no: 'Lixa', bate: false, ideal: 0.40, raio: 9.5, taxa: 0.075, minimo: 150, ate: 255, desgaste: 0, alisar: 0.12, acab: 255 },
};
export const ORDEM = ['ponteiro', 'gradina', 'cinzel', 'grosa', 'lixa'];

// Faixa de força segura (0–1) para a ferramenta nesta pedra e neste nível.
export function faixaForca(id, pedra, nivel = 1) {
  const f = FERRAMENTAS[id] || FERRAMENTAS.ponteiro;
  const c = (v, a, b) => Math.min(b, Math.max(a, v));
  const ideal = c(f.ideal + (pedra.hardness - 3) * 0.055, 0.16, 0.86);
  const meia = c(0.135 - pedra.fragility * 0.05 + (nivel - 1) * 0.006, 0.075, 0.19);
  return { ideal, lo: c(ideal - meia, 0.04, 0.96), hi: c(ideal + meia, 0.06, 0.98) };
}
