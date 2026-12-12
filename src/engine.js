import { materials, tools, stages, MAX_CRACKS } from './data.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const getMaterial = id => materials.find(m => m.id === id) || materials[0];
export const getTool = id => tools.find(t => t.id === id) || tools[0];
export const stageIndexAt = progress => {
  const i = stages.findIndex(s => progress < s.to);
  return i === -1 ? stages.length - 1 : i;
};

export function newPiece(materialId, projectId) {
  return { materialId, projectId, progress: 0, quality: 70, cracks: 0, chips: 0, hits: 0, precise: 0, broken: false, done: false };
}

// Faixa de força recomendada para a etapa atual, considerando pedra e proficiência.
export function forceWindow(piece, skill) {
  const m = getMaterial(piece.materialId);
  const st = stages[stageIndexAt(piece.progress)];
  const ideal = clamp(st.idealForce + (m.hardness - 3) * 8, 12, 92);
  const half = 13 - m.fragility * 6 + (skill - 1) * 1.5;
  return { ideal, lo: clamp(ideal - half, 0, 100), hi: clamp(ideal + half, 0, 100) };
}

export function grade(quality) {
  if (quality >= 92) return 'Obra-prima';
  if (quality >= 80) return 'Excelente';
  if (quality >= 62) return 'Boa';
  return 'Rústica';
}

// Aplica um golpe. Retorna a peça nova, o ganho de proficiência e um evento para a interface.
export function strike(piece, { toolId, force, skill, rng = Math.random }) {
  if (piece.done || piece.broken) return { piece, skillGain: 0, event: { kind: 'idle', text: 'Esta peça já terminou.' } };
  const m = getMaterial(piece.materialId);
  const tool = getTool(toolId);
  const si = stageIndexAt(piece.progress);
  const st = stages[si];
  const eff = tool.effect[si];
  const win = forceWindow(piece, skill);
  const next = { ...piece, hits: piece.hits + 1 };

  if (eff === 0) {
    return { piece: next, skillGain: 0, event: { kind: 'wrongTool', text: `${tool.short} não serve na etapa de ${st.name.toLowerCase()}.` } };
  }

  let forceMul, kind;
  if (force < win.lo) {
    forceMul = Math.max(0.1, 1 - (win.lo - force) / 35);
    kind = 'weak';
  } else if (force <= win.hi) {
    forceMul = 1.15;
    kind = 'precise';
  } else {
    forceMul = 1.25;
    kind = 'strong';
  }

  const gain = 6.5 * eff * Math.pow(3 / m.hardness, 0.8) * (1 + (skill - 1) * 0.1) * forceMul;
  const cap = st.to === 100 ? 100 : st.to;
  next.progress = Math.min(cap, piece.progress + gain);
  let skillGain = 0.01;
  let text;

  if (kind === 'precise') {
    next.precise += 1;
    next.quality = Math.min(100, next.quality + 1.6 * gain / 6.5);
    skillGain = 0.03;
    text = 'Golpe preciso.';
  } else if (kind === 'weak') {
    text = force < 8 ? 'Quase nada aconteceu. Segure mais para ganhar força.' : 'Golpe fraco: pouco material saiu.';
  } else {
    const excess = force - win.hi;
    const risk = clamp((excess / 35) * (0.4 + m.fragility) * st.delicacy, 0.05, 0.95);
    if (rng() < risk) {
      if (excess * m.fragility * st.delicacy > 14) {
        next.cracks += 1;
        next.quality = Math.max(0, next.quality - 14);
        kind = 'crack';
        text = next.cracks >= MAX_CRACKS ? 'A pedra partiu ao meio.' : `Trincou! (${next.cracks}/${MAX_CRACKS} trincas)`;
      } else {
        next.chips += 1;
        next.quality = Math.max(0, next.quality - 6);
        kind = 'chip';
        text = st.id === 'polish' ? 'Pressão demais: a superfície riscou.' : 'Lascou! Força demais para esta etapa.';
      }
    } else {
      text = 'Forte demais, mas por sorte a pedra aguentou.';
    }
  }

  if (next.cracks >= MAX_CRACKS) next.broken = true;
  if (next.progress >= 100 && !next.broken) next.done = true;
  const stageChanged = !next.broken && stageIndexAt(next.progress) !== si;
  return { piece: next, skillGain, event: { kind, text, force, stageChanged } };
}

// No modo automático o artesão escolhe a ferramenta certa e mira na força ideal,
// errando mais quando a proficiência é baixa.
export function autoChoice(piece, skill, rng = Math.random) {
  const st = stages[stageIndexAt(piece.progress)];
  const { ideal } = forceWindow(piece, skill);
  const spread = (5.5 - skill) * 6.5;
  return { toolId: st.bestTool, force: clamp(ideal + (rng() * 2 - 1) * spread, 0, 100) };
}
