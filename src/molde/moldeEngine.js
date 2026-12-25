// Motor do modo molde: a pedra é medida em faixas de altura (como as passadas da
// máquina de pontos). Em cada faixa guardamos o raio atual, a marca deixada pela
// ferramenta, o último grão de lixa e os machucados. Tudo puro, sem React.
import { moldes, chisels, grits, ROWS, MARGIN, TOLERANCE, MM_PER_UNIT, levelXp, STAR_CUTS } from './moldeData.js';
import { materials } from '../data.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const getMolde = id => moldes.find(m => m.id === id) || moldes[0];
export const getChisel = id => chisels.find(c => c.id === id) || chisels[0];
export const getStone = id => materials.find(m => m.id === id) || materials[0];

export function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Altura (0–1) do centro de cada faixa.
export const rowY = i => (i + 0.5) / ROWS;

// Interpola o perfil com cosseno, para as curvas ficarem suaves.
export function profileAt(profile, y) {
  if (y <= profile[0][0]) return profile[0][1];
  for (let k = 1; k < profile.length; k++) {
    const [y1, r1] = profile[k];
    const [y0, r0] = profile[k - 1];
    if (y <= y1) {
      const t = (y - y0) / Math.max(1e-6, y1 - y0);
      const s = (1 - Math.cos(t * Math.PI)) / 2;
      return r0 + (r1 - r0) * s;
    }
  }
  return profile[profile.length - 1][1];
}

export const targetRadii = moldeId => {
  const m = getMolde(moldeId);
  return Array.from({ length: ROWS }, (_, i) => profileAt(m.profile, rowY(i)));
};

// Veios: faixas fracas da pedra. Mármores têm mais; granito e pedra-sabão quase nenhum.
function veinRows(stone) {
  const r = seeded(stone.id.length * 131 + 7);
  const n = stone.speckled ? 0 : Math.round(stone.veins * stone.fragility * 7);
  const out = new Set();
  for (let k = 0; k < n; k++) out.add(Math.floor(r() * ROWS));
  return [...out];
}

// start: 'block' (bloco bruto), 'roughed' (já desbastado), 'clawed' (já com gradina), 'chiseled' (forma pronta).
export function newWork({ moldeId, materialId, start = 'block', lessonId = null }) {
  const target = targetRadii(moldeId);
  const stone = getStone(materialId);
  const rr = seeded(moldeId.length * 977 + materialId.length);
  const r = target.map(t => {
    if (start === 'roughed') return t + MARGIN * (0.85 + rr() * 0.25);
    if (start === 'clawed') return t + 0.045 + rr() * 0.03;
    if (start === 'chiseled') return t + rr() * 0.008;
    return 1;
  });
  const rough = target.map(() => (start === 'roughed' ? 0.85 + rr() * 0.1 : start === 'clawed' ? 0.45 + rr() * 0.05 : start === 'chiseled' ? 0.22 : 1));
  return {
    moldeId, materialId, lessonId, start,
    r, rough,
    grit: target.map(() => -1),
    bruise: target.map(() => 0),
    veins: veinRows(stone),
    hits: 0, precise: 0, streak: 0, chips: 0, skipped: 0,
    done: false,
  };
}

// Faixa de força ideal para a ferramenta nesta pedra.
export function forceWindow(chiselId, materialId, level = 1) {
  const c = getChisel(chiselId);
  const s = getStone(materialId);
  const ideal = clamp(c.ideal + (s.hardness - 3) * 7, 12, 90);
  const half = clamp(12 - s.fragility * 5 + (level - 1) * 0.6, 6, 18);
  return { ideal, lo: clamp(ideal - half, 0, 100), hi: clamp(ideal + half, 0, 100) };
}

// Aplica um golpe na faixa `row`. Retorna { work, event }.
export function carve(work, { row, chiselId, force, angle = 'normal', gritIndex = 0, level = 1, rng = Math.random }) {
  const c = getChisel(chiselId);
  const s = getStone(work.materialId);
  const target = targetRadii(work.moldeId);
  const win = forceWindow(chiselId, work.materialId, level);
  const next = {
    ...work, r: [...work.r], rough: [...work.rough], grit: [...work.grit], bruise: [...work.bruise],
    hits: work.hits + 1,
  };

  let mul, kind;
  if (force < win.lo) { mul = clamp(0.15 + 0.65 * (force / Math.max(1, win.lo)), 0.1, 0.8); kind = 'weak'; }
  else if (force <= win.hi) { mul = 1; kind = 'precise'; }
  else { mul = 1.25 + (force - win.hi) / 100; kind = 'strong'; }

  if (kind === 'precise') { next.precise += 1; next.streak = work.streak + 1; } else next.streak = 0;

  // Lixa: só funciona numa superfície já sem marcas de ferramenta, e na ordem dos grãos.
  if (c.id === 'lixa') {
    const g = grits[gritIndex];
    let skipped = false, tooRough = false, worked = 0;
    for (let j = 0; j < ROWS; j++) {
      const w = Math.exp(-(((j - row) / c.width) ** 2) / 2);
      if (w < 0.25) continue;
      if (next.rough[j] > 0.16) { tooRough = true; continue; }
      if (next.grit[j] < gritIndex - 1) {
        skipped = true;
        next.rough[j] = Math.max(next.rough[j], g.floor + 0.05);
        continue;
      }
      const eff = (kind === 'weak' ? 0.35 : 0.6) * w;
      next.rough[j] = Math.max(g.floor, next.rough[j] - (next.rough[j] - g.floor) * eff);
      next.bruise[j] = Math.max(0, next.bruise[j] - 0.04 * w);
      if (next.rough[j] <= g.floor + 0.005) next.grit[j] = Math.max(next.grit[j], gritIndex);
      next.r[j] = Math.max(0, next.r[j] - c.depth * w);
      worked++;
    }
    if (skipped) next.skipped += 1;
    let text;
    if (tooRough && !worked) text = 'Ainda tem marca de ferramenta aqui. Passe a grosa antes da lixa.';
    else if (skipped) text = `Pulou grão! Antes do ${g.grit}, passe o ${grits[gritIndex - 1].grit} aqui.`;
    else if (kind === 'strong') { text = 'Pressão demais na lixa: arranhou.'; for (let j = Math.max(0, row - 1); j <= Math.min(ROWS - 1, row + 1); j++) next.rough[j] = Math.min(1, next.rough[j] + 0.03); }
    else text = kind === 'precise' ? `Lixa ${g.grit} correndo por igual.` : 'Pressão fraca: a lixa mal pegou.';
    return { work: next, event: { kind: skipped || tooRough ? 'wrong' : kind, text } };
  }

  const hardF = Math.pow(3 / s.hardness, 0.45);
  let depth = c.depth * mul * hardF * (1 + (level - 1) * 0.03);
  let bruiseHit = 0;
  if (c.angled && angle === 'steep') { depth *= 1.4; if (s.family === 'Mármore') bruiseHit = 0.35; }
  if (c.angled && angle === 'flat') depth *= 0.7;

  let removedPast = 0;
  for (let j = 0; j < ROWS; j++) {
    const w = Math.exp(-(((j - row) / c.width) ** 2) / 2);
    if (w < 0.1) continue;
    const before = next.r[j];
    next.r[j] = Math.max(0, before - depth * w);
    if (before - next.r[j] > 0.0005) {
      // A ferramenta deixa sua marca; ferramentas finas alisam a marca de antes.
      next.rough[j] = c.roughFloor >= next.rough[j]
        ? Math.max(next.rough[j], c.roughFloor * (0.6 + 0.4 * w))
        : next.rough[j] - (next.rough[j] - c.roughFloor) * c.smooth * w;
      if (kind === 'strong' && s.family === 'Mármore' && c.angled) next.bruise[j] = Math.min(1, next.bruise[j] + 0.15 * w);
      if (bruiseHit) next.bruise[j] = Math.min(1, next.bruise[j] + bruiseHit * w * (rng() < 0.5 ? 1 : 0.4));
    }
    removedPast += Math.max(0, target[j] - next.r[j]) - Math.max(0, target[j] - before);
  }

  // Força demais lasca: sai um pedaço a mais, maior em cima de veio.
  let text;
  if (kind === 'strong') {
    const onVein = next.veins.some(v => Math.abs(v - row) <= 1);
    const risk = clamp(((force - win.hi) / 30) * (0.35 + s.fragility) + (onVein ? 0.5 : 0), 0.1, 0.95);
    if (rng() < risk) {
      const span = onVein ? 2 : 1;
      const chunk = (0.03 + rng() * 0.04) * (onVein ? 1.6 : 1) * (c.id === 'ponteiro' ? 1.3 : 1);
      for (let j = Math.max(0, row - span); j <= Math.min(ROWS - 1, row + span); j++) {
        const before = next.r[j];
        next.r[j] = Math.max(0, before - chunk * (j === row ? 1 : 0.55));
        next.rough[j] = Math.max(next.rough[j], 0.9);
        removedPast += Math.max(0, target[j] - next.r[j]) - Math.max(0, target[j] - before);
      }
      next.chips += 1;
      kind = 'chip';
      text = onVein ? 'Lascou no veio! Golpe forte em cima de veio abre a pedra.' : 'Lascou! Força demais para esta ferramenta.';
    } else text = 'Forte demais, mas a pedra aguentou.';
  } else if (kind === 'weak') text = force < 8 ? 'Quase nada aconteceu. Segure mais para ganhar força.' : 'Golpe fraco: pouca pedra saiu.';
  else text = bruiseHit ? 'Golpe em pé: tirou bastante, mas pode machucar o mármore.' : 'Golpe preciso.';

  const overMm = removedPast * MM_PER_UNIT;
  if (overMm > 0.8 && kind !== 'chip') { text = `Passou do molde em ${overMm.toFixed(0)} mm. Pedra não volta: vá mais leve aqui.`; kind = 'over'; }
  return { work: next, event: { kind, text } };
}

// Métricas da obra, todas de 0 a 100 ou em milímetros.
export function metrics(work) {
  const target = targetRadii(work.moldeId);
  let err = 0, excessMax = 0, overMax = 0, excessSum = 0, rough = 0, bruise = 0;
  for (let j = 0; j < ROWS; j++) {
    const d = work.r[j] - target[j];
    if (d > 0) { excessMax = Math.max(excessMax, d); excessSum += d; }
    else overMax = Math.max(overMax, -d);
    const e = Math.max(0, Math.abs(d) - TOLERANCE) * (d < 0 ? 1.6 : 1);
    err += Math.min(1, e / 0.15);
    rough += work.rough[j];
    bruise += work.bruise[j];
  }
  const similarity = 100 * (1 - err / ROWS);
  const finish = 100 * (1 - rough / ROWS) - (bruise / ROWS) * 25;
  const precise = work.hits ? (100 * work.precise) / work.hits : 0;
  const score = 0.6 * similarity + 0.32 * Math.max(0, finish) + 0.08 * precise - work.chips * 1.5;
  return {
    similarity: Math.max(0, similarity),
    finish: Math.max(0, finish),
    precise,
    score: clamp(score, 0, 100),
    maxExcessMm: excessMax * MM_PER_UNIT,
    meanExcessMm: (excessSum / ROWS) * MM_PER_UNIT,
    maxOverMm: overMax * MM_PER_UNIT,
    hits: work.hits, chips: work.chips, streak: work.streak, skipped: work.skipped,
  };
}

export const stars = score => STAR_CUTS.filter(c => score >= c).length;

export function levelFromXp(xp) {
  let lv = 1;
  for (let i = 0; i < levelXp.length; i++) if (xp >= levelXp[i]) lv = i + 1;
  const cur = levelXp[lv - 1];
  const nxt = levelXp[lv] ?? null;
  return { level: lv, cur, next: nxt, frac: nxt ? (xp - cur) / (nxt - cur) : 1 };
}

// Dica do Mestre conforme o estado da peça: diz qual ferramenta faz sentido agora.
export function masterHint(work, m, tools) {
  const has = id => tools.includes(id);
  if (m.maxExcessMm > MARGIN * MM_PER_UNIT + 6 && has('ponteiro')) return 'Ainda tem muito bloco: ponteiro, golpes firmes, até a margem tracejada.';
  if (m.maxExcessMm > 8 && has('gradina')) return 'Perto da margem: troque para a gradina e cruze os sulcos.';
  if (m.maxExcessMm > 2.5 && has('cinzel')) return 'Faltam poucos milímetros: cinzel plano, golpes leves e precisos.';
  if (m.finish < 85 && has('grosa') && work.rough.some(r => r > 0.16)) return 'A forma chegou. Grosa para apagar as marcas do cinzel.';
  if (m.finish < 97 && has('lixa')) return 'Lixa d\'água, do grão grosso ao fino, em toda a peça.';
  return 'Confira a peça de todos os lados. Se estiver boa, entregue.';
}
