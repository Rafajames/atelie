// Som do ateliê, todo sintetizado em Web Audio: nenhum arquivo para baixar.
//
// Cada timbre é calculado uma vez, amostra por amostra, em variações curtas
// (aço, corpo da pedra, madeira, estalos). Na hora do golpe só tocamos três ou
// quatro dessas amostras com afinação, brilho e volume um pouco diferentes, o que
// é leve no celular e não cansa o ouvido.

const R = (a, b) => a + Math.random() * (b - a);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const sorteia = lista => lista[(Math.random() * lista.length) | 0];

// ---------- Síntese das amostras ----------

const SR = 44100;
function amostra(dur, pintar) {
  const b = new AudioBuffer({ length: Math.max(1, Math.ceil(dur * SR)), sampleRate: SR });
  pintar(b.getChannelData(0), SR);
  return b;
}

// Soma de modos que decaem, como uma barra ou bloco percutido: [Hz, ganho, segundos até -60 dB].
function somarModos(d, sr, modos, inicio = 0, ataque = 0.0005) {
  const i0 = Math.floor(inicio * sr);
  for (const [f, g, dec] of modos) {
    if (f > sr * 0.45) continue;
    const w = (2 * Math.PI * f) / sr;
    const k = Math.exp(-6.9 / (dec * sr));
    const fim = Math.min(d.length, i0 + Math.ceil(dec * 1.15 * sr));
    const na = Math.max(1, ataque * sr);
    // Oscilador recursivo: muito mais barato que chamar Math.sin a cada amostra.
    const c2 = 2 * Math.cos(w);
    const fase = Math.random() * 0.6;
    let y1 = Math.sin(fase - w), y2 = Math.sin(fase - 2 * w), env = g;
    for (let i = i0, j = 0; i < fim; i++, j++) {
      const y = c2 * y1 - y2; y2 = y1; y1 = y;
      d[i] += y * env * (j < na ? j / na : 1);
      env *= k;
    }
  }
}

// Um grão de pedra: ruído curtíssimo passando por um ressonador.
function somarGrao(d, sr, inicio, f, dec, g) {
  const w = (2 * Math.PI * f) / sr, r = Math.exp(-6.9 / (dec * sr));
  const a1 = 2 * r * Math.cos(w), a2 = -r * r;
  const i0 = Math.floor(inicio * sr), n = Math.min(d.length - i0, Math.ceil(dec * 1.3 * sr));
  const nx = Math.max(2, 0.0007 * sr);
  let y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const x = i < nx ? (Math.random() * 2 - 1) * (1 - i / nx) : 0;
    const y = x + a1 * y1 + a2 * y2; y2 = y1; y1 = y;
    d[i0 + i] += y * g;
  }
}

function normalizar(d, pico) {
  let m = 0;
  for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= pico / m;
}

const BARRA = [1, 2.756, 5.404, 8.933]; // modos de flexão de uma barra livre

// Aço no aço: a marreta na cabeça do cinzel. A mão segura o ferro, então o som é curto.
function pintarAco(base) {
  return (d, sr) => {
    const jogo = R(0.97, 1.03);
    const cinzel = BARRA.map((m, i) => [base * m * jogo * R(0.992, 1.008), [0.75, 1, 0.5, 0.16][i] * R(0.7, 1.2), [0.2, 0.15, 0.08, 0.04][i] * R(0.85, 1.15)]);
    const cabeca = [[2950, 0.32, 0.11], [4380, 0.26, 0.08], [6900, 0.13, 0.05]].map(([f, g, t]) => [f * R(0.98, 1.02), g * R(0.6, 1.3), t]);
    somarModos(d, sr, [...cinzel, ...cabeca], 0, 0.0004);
    const n = Math.floor(0.0016 * sr); // contato
    for (let i = 0; i < n; i++) d[i] += (Math.random() * 2 - 1) * 0.6 * (1 - i / n);
    normalizar(d, 0.9);
  };
}

// O corpo do bloco apoiado na bancada: um "tum" curto que dá peso ao golpe.
function pintarCorpo(d, sr) {
  const j = R(0.94, 1.07);
  somarModos(d, sr, [[104 * j, 0.5, 0.15], [176 * j, 0.62, 0.13], [298 * j, 0.7, 0.1], [520 * j, 0.95, 0.075], [905 * j, 0.85, 0.052], [1510 * j, 0.5, 0.036], [2240 * j, 0.22, 0.024]], 0, 0.0012);
  normalizar(d, 0.9);
}

// Maceta de madeira: "toc" cheio, sem brilho de metal.
function pintarMadeira(d, sr) {
  const j = R(0.95, 1.06);
  somarModos(d, sr, [[208 * j, 0.42, 0.12], [452 * j, 0.9, 0.11], [735 * j, 1, 0.085], [1160 * j, 0.72, 0.06], [1740 * j, 0.42, 0.04], [2620 * j, 0.18, 0.026]], 0, 0.0009);
  let y = 0;
  const n = Math.floor(0.004 * sr);
  for (let i = 0; i < n; i++) { y += ((Math.random() * 2 - 1) - y) * 0.25; d[i] += y * 0.7 * (1 - i / n); }
  normalizar(d, 0.9);
}

// Estalo da pedra cedendo: uma chuva de grãos logo depois do golpe.
function pintarEstalo(graos, espalha, lo, hi) {
  return (d, sr) => {
    somarGrao(d, sr, 0, R(lo, hi) * 0.8, 0.012, 1.5);
    for (let k = 0; k < graos; k++) {
      const t = Math.min(espalha * 3, -Math.log(1 - Math.random() * 0.96) * espalha);
      somarGrao(d, sr, t, R(lo, hi), R(0.003, 0.011), R(0.25, 1) * Math.exp(-t / (espalha * 2.2)));
    }
    normalizar(d, 0.85);
  };
}

// Cacos na madeira e no chão: quiques cada vez mais curtos.
function pintarCaco(grande) {
  return (d, sr) => {
    let t = 0, passo = R(0.075, 0.13), g = 1;
    const f = grande ? R(900, 1500) : R(2100, 3600);
    const n = grande ? 3 + ((Math.random() * 2) | 0) : 3 + ((Math.random() * 4) | 0);
    for (let k = 0; k < n; k++) {
      const v = f * R(0.86, 1.16);
      somarModos(d, sr, [[v, 0.8 * g, 0.03], [v * 1.83, 0.45 * g, 0.018], [grande ? 210 : 420, (grande ? 0.8 : 0.28) * g, 0.04]], t, 0.0004);
      somarGrao(d, sr, t, v * 1.4, 0.006, 0.5 * g);
      t += passo; passo *= R(0.55, 0.78); g *= R(0.45, 0.7);
    }
    normalizar(d, 0.8);
  };
}

// Grosa: dentes passando na pedra. Lixa: um chiado liso.
function pintarGrosa(d, sr) {
  const dur = d.length / sr;
  for (let t = 0; t < dur - 0.02; t += R(0.0045, 0.0095)) somarGrao(d, sr, t, R(1100, 3100), R(0.003, 0.009), R(0.35, 1));
  let y = 0;
  for (let i = 0; i < d.length; i++) { y += ((Math.random() * 2 - 1) - y) * 0.35; d[i] += y * 0.12; }
  emendar(d, sr); normalizar(d, 0.8);
}
function pintarLixa(d, sr) {
  let a = 0, b = 0, onda = 0;
  for (let i = 0; i < d.length; i++) {
    const x = Math.random() * 2 - 1;
    a += (x - a) * 0.62; b += (x - b) * 0.16; // passa-banda simples
    onda += (Math.random() * 2 - 1 - onda) * 0.0016;
    d[i] = (a - b) * (0.75 + onda * 6);
  }
  emendar(d, sr); normalizar(d, 0.8);
}
// Cruza o fim com o começo para o laço não estalar.
function emendar(d, sr) {
  const n = Math.floor(0.03 * sr), f = d.length - n;
  for (let i = 0; i < n; i++) { const k = i / n; d[f + i] = d[f + i] * (1 - k) + d[i] * k * (i / n); }
}

function pintarSala(d, sr) {
  let y = 0;
  const dur = d.length / sr;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    y += ((Math.random() * 2 - 1) - y) * limitar(0.75 - t * 1.1, 0.12, 1); // escurece enquanto morre
    d[i] = y * Math.exp((-6.2 * t) / dur) * (t < 0.006 ? t / 0.006 : 1);
  }
  for (const [t, g] of [[0.011, 0.9], [0.017, 0.6], [0.026, 0.55], [0.037, 0.35]]) d[Math.floor(t * sr)] += g;
}

// As amostras são calculadas aos poucos, com o jogo parado, para o primeiro toque não engasgar.
const receitas = [
  ...[['ponteiro', 1960], ['gradina', 1690], ['cinzel', 1480]].map(([id, f]) => ['aco', id, 4, 0.26, () => pintarAco(f)]),
  ['corpo', null, 3, 0.2, () => pintarCorpo], ['madeira', null, 4, 0.16, () => pintarMadeira],
  ['estalo', 'ponteiro', 5, 0.2, () => pintarEstalo(13, 0.022, 1500, 5200)], ['estalo', 'gradina', 5, 0.2, () => pintarEstalo(20, 0.026, 1900, 6000)], ['estalo', 'cinzel', 5, 0.14, () => pintarEstalo(7, 0.012, 2400, 6800)],
  ['lasca', null, 3, 0.34, () => pintarEstalo(34, 0.042, 1000, 4600)],
  ['cacoP', null, 5, 0.5, () => pintarCaco(false)], ['cacoG', null, 4, 0.5, () => pintarCaco(true)],
  ['grosa', 1, 1, 1.1, () => pintarGrosa], ['lixa', 1, 1, 1.3, () => pintarLixa],
];
const prontas = {};
function cozinhar() {
  const [nome, sub, n, dur, fn] = receitas.shift();
  const lista = Array.from({ length: n }, () => amostra(dur, fn()));
  if (sub === 1) prontas[nome] = lista[0]; else if (sub) (prontas[nome] ||= {})[sub] = lista; else prontas[nome] = lista;
}
function banco() { while (receitas.length) cozinhar(); return prontas; }
if (typeof window !== 'undefined' && window.AudioBuffer) {
  const folga = window.requestIdleCallback || (f => setTimeout(f, 60));
  const passo = () => { try { if (receitas.length) { cozinhar(); folga(passo); } } catch { /* sem áudio neste navegador */ } };
  setTimeout(() => folga(passo), 1200);
}

// ---------- Mesa de som ----------

export function montar(c) {
  const g = { c };
  g.volume = c.createGain();
  g.saida = c.createDynamicsCompressor();
  g.saida.threshold.value = -13; g.saida.knee.value = 9; g.saida.ratio.value = 5;
  g.saida.attack.value = 0.002; g.saida.release.value = 0.11;
  g.seco = c.createGain();
  g.eco = c.createGain(); g.eco.gain.value = 0.5;
  const sala = c.createConvolver();
  const ir = c.createBuffer(2, Math.ceil(0.75 * c.sampleRate), c.sampleRate);
  pintarSala(ir.getChannelData(0), c.sampleRate); pintarSala(ir.getChannelData(1), c.sampleRate);
  sala.buffer = ir;
  g.seco.connect(g.saida); g.eco.connect(sala).connect(g.saida);
  g.saida.connect(g.volume).connect(c.destination);

  Object.assign(g, banco());
  return g;
}

function tocar(g, buf, t, { ganho = 1, tom = 1, corte = 0, eco = 0.2, lado = 0 } = {}) {
  const { c } = g;
  const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = tom;
  const a = c.createGain(); a.gain.value = ganho;
  let no = s;
  if (corte) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = corte; f.Q.value = 0.4; no = no.connect(f); }
  no = no.connect(a);
  if (lado && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = lado; no = no.connect(p); }
  no.connect(g.seco);
  if (eco > 0) { const e = c.createGain(); e.gain.value = eco; no.connect(e).connect(g.eco); }
  s.start(t);
  return s;
}

function nota(g, t, f, ganho, dec, { tipo = 'sine', eco = 0.4, ate } = {}) {
  const { c } = g;
  const o = c.createOscillator(), a = c.createGain(), e = c.createGain();
  o.type = tipo; o.frequency.setValueAtTime(f, t);
  if (ate) o.frequency.exponentialRampToValueAtTime(ate, t + dec * 0.8);
  a.gain.setValueAtTime(0.0001, t);
  a.gain.exponentialRampToValueAtTime(ganho, t + 0.004);
  a.gain.exponentialRampToValueAtTime(0.0001, t + dec);
  e.gain.value = eco;
  o.connect(a); a.connect(g.seco); a.connect(e).connect(g.eco);
  o.start(t); o.stop(t + dec + 0.02);
}

// ---------- Vozes ----------

export const vozes = {
  golpe(g, t, { ferramenta = 'ponteiro', forca = 0.6, dureza = 3, madeira = false } = {}) {
    const id = g.aco[ferramenta] ? ferramenta : 'cinzel';
    const f = limitar(forca, 0, 1), duro = limitar((dureza - 1) / 4, 0, 1);
    const v = 0.2 + 0.8 * Math.pow(f, 1.25);
    const lado = R(-0.1, 0.1);
    const brilho = 1900 + 9500 * f * (0.55 + duro * 0.6);
    const tom = R(0.965, 1.035);
    if (madeira) {
      tocar(g, sorteia(g.madeira), t, { ganho: 1.9 * v * R(0.9, 1.08), tom: tom * (0.94 + f * 0.09), corte: 3000 + 4200 * f, eco: 0.28, lado });
      tocar(g, sorteia(g.aco[id]), t, { ganho: 0.3 * v * R(0.7, 1.2), tom, corte: brilho * 0.8, eco: 0.3, lado });
    } else {
      tocar(g, sorteia(g.aco[id]), t, { ganho: 1.25 * v * (0.8 + duro * 0.35) * R(0.82, 1.12), tom, corte: brilho, eco: 0.34, lado });
    }
    tocar(g, sorteia(g.corpo), t, { ganho: 1.3 * v * R(0.88, 1.08), tom: R(0.95, 1.05) * (0.9 + duro * 0.16), eco: 0.16, lado });
    // Pedra mole esfarela abafada; pedra dura estala claro.
    tocar(g, sorteia(g.estalo[id]), t + R(0.001, 0.004), { ganho: (0.6 + 0.9 * f) * v * R(0.75, 1.2), tom: (0.72 + duro * 0.42) * R(0.93, 1.07), corte: 2600 + 8200 * (0.3 + duro * 0.7), eco: 0.26, lado: lado + R(-0.12, 0.12) });
  },
  lasca(g, t, tamanho = 0.5) {
    const s = limitar(tamanho, 0, 1);
    tocar(g, sorteia(g.lasca), t, { ganho: 1.3 + s * 0.8, tom: 1.2 - s * 0.35, eco: 0.42, lado: R(-0.25, 0.25) });
    tocar(g, sorteia(g.corpo), t, { ganho: 0.5 + s * 0.6, tom: 1.35 - s * 0.4, eco: 0.25 });
    vozes.cacoCaindo(g, t + R(0.2, 0.32), s);
  },
  trinca(g, t) {
    tocar(g, sorteia(g.corpo), t, { ganho: 1.5, tom: 0.7, eco: 0.5 });
    tocar(g, sorteia(g.lasca), t, { ganho: 1.7, tom: 0.72, eco: 0.55, lado: -0.15 });
    tocar(g, sorteia(g.lasca), t + 0.085, { ganho: 1.3, tom: 0.58, eco: 0.55, lado: 0.2 });
    tocar(g, sorteia(g.corpo), t + 0.12, { ganho: 0.6, tom: 0.5, eco: 0.5 });
    tocar(g, sorteia(g.estalo.ponteiro), t + 0.23, { ganho: 0.4, tom: 0.6, eco: 0.6 });
  },
  cacoCaindo(g, t, tamanho = 0.3) {
    const s = limitar(tamanho, 0, 1);
    tocar(g, sorteia(s > 0.55 ? g.cacoG : g.cacoP), t, { ganho: 0.14 + s * 0.3, tom: R(0.85, 1.25) * (1.15 - s * 0.3), eco: 0.35, lado: R(-0.55, 0.55) });
  },
  clique(g, t) {
    tocar(g, sorteia(g.madeira), t, { ganho: 0.3, tom: R(1.7, 1.9), corte: 5200, eco: 0.12 });
  },
  // Litofone: barras de pedra afinadas em ré maior.
  conquista(g, t) {
    [[293.66, 0], [440, 0.1], [587.33, 0.2], [739.99, 0.31], [880, 0.43], [1174.66, 0.6]].forEach(([f, d], i) => {
      const longo = i === 5 ? 1.7 : 0.95, v = i === 5 ? 0.16 : 0.12;
      nota(g, t + d, f, v, longo);
      nota(g, t + d, f * 2.756, v * 0.3, longo * 0.35);
      nota(g, t + d, f * 5.404, v * 0.1, 0.09);
      tocar(g, sorteia(g.madeira), t + d, { ganho: 0.07, tom: 2.1, eco: 0.2 });
    });
  },
  passaro(g, t) {
    const base = R(2900, 4300), n = 2 + ((Math.random() * 4) | 0);
    let q = t;
    for (let i = 0; i < n; i++) {
      const d = R(0.05, 0.11), sobe = Math.random() < 0.6;
      nota(g, q, base * (sobe ? R(0.85, 0.97) : R(1.05, 1.2)), R(0.004, 0.009), d, { ate: base * (sobe ? R(1.08, 1.3) : R(0.8, 0.95)), eco: 1.6 });
      q += d + R(0.03, 0.12);
    }
  },
};

// ---------- O que o jogo usa ----------

let g = null, calado = false, querAmbiente = false, ar = null, tPassaro = 0, raspa = null, tRaspa = 0, ultimoCaco = 0;

const vivo = () => g && !calado && g.c.state === 'running';
const agora = () => g.c.currentTime + 0.002;

function pararAr() {
  clearTimeout(tPassaro);
  if (!ar) return;
  const { fonte, vol } = ar; ar = null;
  try { vol.gain.setTargetAtTime(0, g.c.currentTime, 0.3); fonte.stop(g.c.currentTime + 1.6); } catch { /* já parou */ }
}
function ligarAr() {
  if (!g || ar || calado || !querAmbiente) return;
  const { c } = g;
  const buf = amostra(5, (d, sr) => {
    let y = 0;
    for (let i = 0; i < d.length; i++) { y = y * 0.997 + (Math.random() * 2 - 1) * 0.03; d[i] = y * (0.8 + 0.2 * Math.sin((2 * Math.PI * i) / d.length)); }
    emendar(d, sr); normalizar(d, 0.7);
  });
  const fonte = c.createBufferSource(); fonte.buffer = buf; fonte.loop = true;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
  const vol = c.createGain(); vol.gain.value = 0; vol.gain.setTargetAtTime(0.035, c.currentTime, 1.5);
  fonte.connect(f).connect(vol).connect(g.seco); fonte.start();
  ar = { fonte, vol };
  const canto = () => { if (vivo() && !document.hidden) vozes.passaro(g, agora()); tPassaro = setTimeout(canto, R(7000, 21000)); };
  tPassaro = setTimeout(canto, R(2500, 7000));
}

const seguro = fn => (...a) => { try { return fn(...a); } catch { /* som nunca pode derrubar o jogo */ } };

export const som = {
  // Precisa ser chamado dentro de um toque: o navegador só libera áudio assim.
  iniciar: seguro(() => {
    if (!g) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      g = montar(new AC({ latencyHint: 'interactive' }));
      g.volume.gain.value = calado ? 0 : 1;
      document.addEventListener('visibilitychange', seguro(() => (document.hidden ? g.c.suspend() : g.c.resume())));
    }
    if (g.c.state !== 'running') g.c.resume();
    ligarAr();
  }),
  golpe: seguro(o => { if (vivo()) vozes.golpe(g, agora(), o); }),
  lasca: seguro(t => { if (vivo()) vozes.lasca(g, agora(), t); }),
  trinca: seguro(() => { if (vivo()) vozes.trinca(g, agora()); }),
  cacoCaindo: seguro(t => {
    if (!vivo() || g.c.currentTime - ultimoCaco < 0.05) return; // muitos cacos juntos viram chiado
    ultimoCaco = g.c.currentTime; vozes.cacoCaindo(g, agora(), t);
  }),
  clique: seguro(() => { if (vivo()) vozes.clique(g, agora()); }),
  conquista: seguro(() => { if (vivo()) vozes.conquista(g, agora()); }),
  // Chame a cada quadro enquanto a grosa ou a lixa anda. Sem chamada nova, o som morre sozinho.
  raspar: seguro(({ ferramenta = 'grosa', velocidade = 0.5 } = {}) => {
    if (!vivo()) return;
    const { c } = g, v = limitar(velocidade, 0, 1), id = ferramenta === 'lixa' ? 'lixa' : 'grosa';
    if (raspa && raspa.id !== id) som.pararRaspar();
    if (!raspa) {
      const s = c.createBufferSource(); s.buffer = g[id]; s.loop = true;
      const f = c.createBiquadFilter(); f.type = id === 'lixa' ? 'bandpass' : 'lowpass'; f.Q.value = id === 'lixa' ? 0.5 : 0.3;
      const a = c.createGain(); a.gain.value = 0;
      const e = c.createGain(); e.gain.value = 0.22;
      s.connect(f).connect(a); a.connect(g.seco); a.connect(e).connect(g.eco);
      s.start(0, Math.random());
      raspa = { id, s, f, a };
    }
    const t = c.currentTime;
    raspa.a.gain.setTargetAtTime((id === 'lixa' ? 0.42 : 0.55) * (v < 0.02 ? 0 : 0.25 + 0.75 * v), t, 0.03);
    raspa.f.frequency.setTargetAtTime(id === 'lixa' ? 2600 + 3400 * v : 1800 + 4200 * v, t, 0.04);
    raspa.s.playbackRate.setTargetAtTime(id === 'lixa' ? 0.85 + 0.3 * v : 0.6 + 0.7 * v, t, 0.05);
    clearTimeout(tRaspa); tRaspa = setTimeout(som.pararRaspar, 140);
  }),
  pararRaspar: seguro(() => {
    clearTimeout(tRaspa);
    if (!raspa) return;
    const r = raspa; raspa = null;
    r.a.gain.cancelScheduledValues(g.c.currentTime);
    r.a.gain.setTargetAtTime(0, g.c.currentTime, 0.035);
    r.s.stop(g.c.currentTime + 0.3);
  }),
  ambiente: seguro(ligado => { querAmbiente = !!ligado; if (querAmbiente) ligarAr(); else pararAr(); }),
  mudo: seguro(m => {
    calado = !!m;
    if (!g) return;
    g.volume.gain.setTargetAtTime(calado ? 0 : 1, g.c.currentTime, 0.02);
    if (calado) { som.pararRaspar(); pararAr(); } else ligarAr();
  }),
  // Lição de escuta: pedra sã canta, pedra trincada responde surda.
  bater: seguro((sa, i = 0) => {
    if (!vivo()) return;
    const t = agora();
    if (sa) {
      const f = 1240 + i * 130;
      nota(g, t, f, 0.32, 0.75); nota(g, t, f * 2.756, 0.13, 0.34); nota(g, t, f * 5.404, 0.05, 0.12);
      tocar(g, sorteia(g.madeira), t, { ganho: 0.18, tom: 1.5, eco: 0.3 });
    } else {
      tocar(g, sorteia(g.corpo), t, { ganho: 0.85, tom: 0.78, corte: 600, eco: 0.12 });
      tocar(g, sorteia(g.estalo.cinzel), t + 0.012, { ganho: 0.1, tom: 0.45, corte: 900, eco: 0.05 });
    }
  }),
};
