// Liga a interface ao motor 3D (src/atelier/index.js) e à lista de obras (src/atelier/obras.js).
// Enquanto um dos dois não existir no branch, usa o motor de mentira para dar para testar as telas.
import { materials } from '../data.js';
import { moldes } from '../molde/moldeData.js';

const motorReal = Object.values(import.meta.glob('../atelier/index.js'))[0];
const listaReal = Object.values(import.meta.glob('../atelier/obras.js', { eager: true }))[0];

export async function carregarMotor() {
  if (motorReal && !location.search.includes('motor=falso')) {
    const m = await motorReal();
    if (m.criarAtelier) return m.criarAtelier;
  }
  return (await import('./atelierFalso.js')).criarAtelier;
}

const provisorias = [
  { id: 'davi', nome: 'Davi', autor: 'Michelangelo', epoca: '1504', texto: 'O busto do gigante de Florença, com o olhar tenso de antes da luta.', dificuldade: 4 },
  { id: 'venus', nome: 'Vênus de Milo', autor: 'Alexandre de Antioquia', epoca: 'c. 130 a.C.', texto: 'O torso mais conhecido da Grécia antiga.', dificuldade: 3 },
  { id: 'leao', nome: 'Leão deitado', autor: 'Escola romana', epoca: 'Séc. II', texto: 'Um leão em repouso, com a juba em mechas largas.', dificuldade: 3 },
  { id: 'anfora-real', nome: 'Ânfora', autor: 'Oficina grega', epoca: 'Séc. V a.C.', texto: 'Barriga redonda, gargalo fino e duas alças.', dificuldade: 2 },
];

export const obras = listaReal?.obras?.length ? listaReal.obras : provisorias;
export const pedras = materials;
export const LIVRE = { id: 'livre', nome: 'Bloco livre', autor: 'Você', epoca: '', texto: 'Só a pedra e as ferramentas. Sem molde e sem nota: esculpa o que quiser.', dificuldade: 0 };

export const acharPedra = id => pedras.find(p => p.id === id) || pedras[0];
export const acharObra = id => (id === 'livre' ? LIVRE : obras.find(o => o.id === id)) || null;
export const nomeDaObra = id => acharObra(id)?.nome || moldes.find(m => m.id === id)?.name || 'Obra';
export const urlPublica = caminho => (caminho ? import.meta.env.BASE_URL + caminho.replace(/^\//, '') : '');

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
