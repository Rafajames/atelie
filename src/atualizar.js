// Versão instalável que se atualiza sozinha.
import { obras } from './atelier/obras.js';

export const VERSAO = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
// Endereço de um arquivo de public/. A versão no fim evita servir arquivo velho do cache.
export const arquivo = (caminho, base = import.meta.env.BASE_URL) => `${base}${caminho}?v=${VERSAO}`;

const meuCodigo = () => document.querySelector('script[type=module][src]')?.getAttribute('src')?.split('/').pop();
let nova = false, ultima = 0;

// Compara o código desta página com o que está publicado agora.
async function conferir() {
  if (nova || !navigator.onLine || Date.now() - ultima < 5 * 60e3) return;
  ultima = Date.now();
  try {
    const r = await fetch('./index.html?agora=' + ultima, { cache: 'no-store' });
    if (!r.ok) return;
    const m = (await r.text()).match(/assets\/(index-[\w-]+\.js)/);
    if (m && meuCodigo() && m[1] !== meuCodigo()) nova = true;
  } catch { /* sem internet: fica para a próxima */ }
}

export function manterAtualizado() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('./sw.js?v=' + VERSAO);
      const reg = await navigator.serviceWorker.ready;
      // Instalado na tela inicial: baixa logo tudo, para jogar sem internet.
      const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
      if (instalado) setTimeout(() => reg.active?.postMessage({ tipo: 'guardar', arquivos: ['modelos/maos.glb', 'cena/fundo.jpg', 'cena/luz.hdr', 'cena/bancada.glb', 'cena/fundo-vitrine.jpg', ...obras.flatMap(o => [o.arquivo, o.miniatura])].map(c => arquivo(c)) }), 8000);
    } catch { /* navegador sem suporte: o jogo segue normal */ }
  });
  ultima = Date.now();
  document.addEventListener('visibilitychange', () => {
    // Troca de versão só com o jogo fora da tela; a peça já foi guardada.
    if (document.visibilityState === 'hidden') { if (nova) setTimeout(() => { if (document.hidden) location.reload(); }, 2500); }
    else conferir();
  });
}
