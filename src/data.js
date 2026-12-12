import { Hammer, Drill, Sparkles } from 'lucide-react';

// Pedras do beta. Escalas: dureza 1–5, fragilidade 0–1, acabamento 0–1 (brilho máximo possível).
export const materials = [
  {
    id: 'carrara', name: 'Mármore Carrara', origin: 'Itália', family: 'Mármore', level: 'Equilibrado',
    hardness: 3, fragility: 0.45, finish: 0.95,
    color: '#e9e6df', vein: '#8f949a', veins: 0.55,
    tip: 'O mármore clássico das grandes esculturas. Grão fino, aceita detalhe e polimento alto, mas lasca se você exagerar na força.',
  },
  {
    id: 'nero', name: 'Mármore Nero Marquina', origin: 'Espanha', family: 'Mármore', level: 'Delicado',
    hardness: 3.2, fragility: 0.75, finish: 1,
    color: '#1d1d20', vein: '#e8e4da', veins: 0.75,
    tip: 'Preto intenso com veios brancos. Tem fissuras naturais: golpes fortes nas etapas finas trincam a peça com facilidade. Brilho espetacular.',
  },
  {
    id: 'rosa', name: 'Mármore Rosa Estremoz', origin: 'Portugal', family: 'Mármore', level: 'Firme',
    hardness: 3.6, fragility: 0.35, finish: 0.85,
    color: '#e8c6b6', vein: '#b9897a', veins: 0.4,
    tip: 'Rosado e um pouco mais denso que o Carrara. Perdoa mais os erros, mas pede um pouco mais de força.',
  },
  {
    id: 'sabao', name: 'Pedra-sabão', origin: 'Minas Gerais', family: 'Pedra', level: 'Iniciante',
    hardness: 1.6, fragility: 0.2, finish: 0.45,
    color: '#7d8a78', vein: '#4d5a4b', veins: 0.35,
    tip: 'A pedra dos profetas de Aleijadinho. Macia e muito tolerante, ótima para aprender. O acabamento fica acetinado, nunca espelhado.',
  },
  {
    id: 'granito', name: 'Granito Cinza', origin: 'Espírito Santo', family: 'Pedra', level: 'Difícil',
    hardness: 5, fragility: 0.25, finish: 0.9,
    color: '#9a9894', vein: '#2f2e2c', veins: 0.9, speckled: true,
    tip: 'Muito duro. Golpes fracos quase não fazem efeito e cada etapa exige paciência. Raramente lasca, mas o trabalho é longo.',
  },
];

export const projects = [
  { id: 'bust', name: 'Busto clássico', symbol: '◉' },
  { id: 'eagle', name: 'Pequena águia', symbol: '⌁' },
  { id: 'vase', name: 'Vaso ornamental', symbol: '◌' },
];

// effect: eficiência da ferramenta em cada etapa (desbaste, forma, detalhes, polimento).
// chargeSpeed: quão rápido a barra de força sobe enquanto o botão está pressionado.
export const tools = [
  { id: 'hammer', name: 'Martelo e ponteiro', short: 'Martelo', desc: 'Remove grandes partes', effect: [1, 0.55, 0.15, 0], chargeSpeed: 1.25, Icon: Hammer },
  { id: 'chisel', name: 'Cinzel', short: 'Cinzel', desc: 'Define formas e detalhes', effect: [0.45, 1, 1, 0.15], chargeSpeed: 1, Icon: Drill },
  { id: 'polish', name: 'Lixa e polidor', short: 'Polimento', desc: 'Alisa e dá brilho', effect: [0, 0.05, 0.3, 1], chargeSpeed: 0.8, Icon: Sparkles },
];

// Etapas da obra. idealForce é a força recomendada numa pedra de dureza 3.
// delicacy aumenta o risco de dano quando a força passa do ponto.
export const stages = [
  { id: 'rough', name: 'Desbaste', from: 0, to: 30, idealForce: 72, delicacy: 0.5, bestTool: 'hammer', hint: 'Golpes fortes com o martelo para tirar o excesso do bloco.' },
  { id: 'form', name: 'Forma geral', from: 30, to: 60, idealForce: 52, delicacy: 1, bestTool: 'chisel', hint: 'Use o cinzel com força média para definir volumes.' },
  { id: 'detail', name: 'Detalhes', from: 60, to: 85, idealForce: 30, delicacy: 1.7, bestTool: 'chisel', hint: 'Cinzel com toques leves. Força demais aqui lasca a peça.' },
  { id: 'polish', name: 'Polimento', from: 85, to: 100, idealForce: 42, delicacy: 0.7, bestTool: 'polish', hint: 'Lixa e polidor com pressão moderada e constante.' },
];

export const MAX_CRACKS = 3;
