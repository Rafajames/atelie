// Tudo que o jogo guarda no aparelho.
// localStorage: 'atelie-save-v2' (galeria e proficiência) e 'atelie-carreira-v1' (lições e XP),
// no mesmo formato das versões anteriores, mais 'atelie-ajustes-v1' (som, vibração, dicas vistas).
// IndexedDB: a pedra que está na bancada e as fotos das obras, que não cabem no localStorage.

const JOGO = 'atelie-save-v2', CARREIRA = 'atelie-carreira-v1', AJUSTES = 'atelie-ajustes-v1';

function ler(chave, padrao) {
  try {
    const v = JSON.parse(localStorage.getItem(chave));
    return v && typeof v === 'object' ? { ...padrao, ...v } : { ...padrao };
  } catch { return { ...padrao }; }
}
function gravar(chave, v) {
  try { localStorage.setItem(chave, JSON.stringify(v)); } catch { /* sem espaço: segue sem salvar */ }
}

export const lerJogo = () => { const s = ler(JOGO, { piece: null, skill: 1, gallery: [] }); return { ...s, skill: Number(s.skill) || 1, gallery: Array.isArray(s.gallery) ? s.gallery : [] }; };
export const gravarJogo = v => gravar(JOGO, v);
export const lerCarreira = () => { const s = ler(CARREIRA, { xp: 0, lessons: {}, works: [], seenLevel: 1, current: null }); return { ...s, xp: Number(s.xp) || 0, lessons: s.lessons || {}, works: Array.isArray(s.works) ? s.works : [] }; };
export const gravarCarreira = v => gravar(CARREIRA, v);
export const lerAjustes = () => ler(AJUSTES, { som: true, vibrar: true, dicaGesto: false, dicaForca: false });
export const gravarAjustes = v => gravar(AJUSTES, v);

let banco = null;
function abrirBanco() {
  banco ||= new Promise((ok, falha) => {
    const p = indexedDB.open('atelie', 1);
    p.onupgradeneeded = () => { p.result.createObjectStore('fotos'); p.result.createObjectStore('bancada'); };
    p.onsuccess = () => ok(p.result);
    p.onerror = () => falha(p.error);
  });
  banco.catch(() => { banco = null; });
  return banco;
}
async function com(loja, modo, fn) {
  const b = await abrirBanco();
  return new Promise((ok, falha) => {
    const t = b.transaction(loja, modo);
    const r = fn(t.objectStore(loja));
    t.oncomplete = () => ok(r?.result ?? null);
    t.onerror = t.onabort = () => falha(t.error);
  });
}
const calmo = (p, padrao = null) => p.catch(e => { console.warn('Ateliê: não deu para usar o armazenamento.', e); return padrao; });

// Peças em andamento: { sessao, salvo: ArrayBuffer, metricas, etapa, etapas, quando, foto: Blob }.
// Há duas vagas, 'obra' e 'mestre' (moldes e prova), para uma não apagar a outra.
export const bancada = {
  ler: vaga => calmo(com('bancada', 'readonly', s => s.get(vaga))),
  gravar: (vaga, v) => calmo(com('bancada', 'readwrite', s => s.put(v, vaga)).then(() => true), false),
  limpar: vaga => calmo(com('bancada', 'readwrite', s => s.delete(vaga))),
};
export const fotos = {
  ler: id => calmo(com('fotos', 'readonly', s => s.get(String(id)))),
  gravar: (id, blob) => calmo(com('fotos', 'readwrite', s => s.put(blob, String(id))).then(() => true), false),
  apagar: id => calmo(com('fotos', 'readwrite', s => s.delete(String(id)))),
};
