// Liga a interface ao motor 3D (src/atelier/index.js) e à lista de obras (src/atelier/obras.js).
import { materials } from '../data.js';
import { moldes } from '../molde/moldeData.js';
import { obras } from '../atelier/obras.js';
import { arquivo } from '../atualizar.js';

export { obras };
// O motor (com o three.js) vem num arquivo à parte, para a tela de início aparecer logo.
export const carregarMotor = async () => (await import('../atelier/index.js')).criarAtelier;

export const pedras = materials;
export const LIVRE = { id: 'livre', nome: 'Bloco livre', autor: 'Você', epoca: '', texto: 'Só a pedra e as ferramentas. Sem molde e sem nota: esculpa o que quiser.', dificuldade: 0 };

export const acharPedra = id => pedras.find(p => p.id === id) || pedras[0];
export const acharObra = id => (id === 'livre' ? LIVRE : obras.find(o => o.id === id)) || null;
export const nomeDaObra = id => acharObra(id)?.nome || moldes.find(m => m.id === id)?.name || 'Obra';
export const urlPublica = caminho => (caminho ? arquivo(caminho.replace(/^\//, '')) : '');

export const FERRAMENTAS = [
  { id: 'ponteiro', nome: 'Ponteiro', uso: 'Tira volume rápido e deixa a pedra marcada. Para o desbaste.' },
  { id: 'gradina', nome: 'Gradina', uso: 'O cinzel de dentes. Cruza os sulcos e aproxima da forma.' },
  { id: 'cinzel', nome: 'Cinzel', uso: 'Fio reto. Tira pouco por golpe e define os detalhes.' },
  { id: 'grosa', nome: 'Grosa', uso: 'Lima grossa. Apaga as marcas do cinzel.' },
  { id: 'lixa', nome: 'Lixa', uso: "Lixa d'água. Alisa e dá brilho no final." },
];
export const ETAPAS = [
  { id: 'desbaste', nome: 'Desbaste', sugeridas: ['ponteiro'], dica: 'Ponteiro e golpes firmes, para tirar o excesso do bloco.' },
  { id: 'forma', nome: 'Forma', sugeridas: ['gradina'], dica: 'Agora a gradina: cruze os sulcos e chegue perto da forma.' },
  { id: 'detalhe', nome: 'Detalhe', sugeridas: ['cinzel'], dica: 'Cinzel com golpes leves, sem passar do molde.' },
  { id: 'polimento', nome: 'Polimento', sugeridas: ['grosa', 'lixa'], dica: 'Grosa para apagar as marcas e lixa para dar brilho.' },
];

export function conceito(nota) {
  if (nota >= 96) return 'Obra-prima';
  if (nota >= 88) return 'Excelente';
  if (nota >= 75) return 'Muito boa';
  if (nota >= 60) return 'Boa';
  return 'Rústica';
}
