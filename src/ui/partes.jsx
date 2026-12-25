// Peças pequenas usadas por várias telas.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { som } from '../atelier/som.js';
import { fotos } from './guardar.js';
import { BlocoDesenho, Giz } from './icones.jsx';
import { acharObra, acharPedra, urlPublica } from './motor.js';
import { usePedra } from './pedras.js';
import { targetRadii, rowY, getMolde } from '../molde/moldeEngine.js';

export function Botao({ tipo = 'claro', className = '', onClick, children, ...p }) {
  return <button type="button" className={`botao ${tipo} ${className}`} onClick={e => { som.clique(); onClick?.(e); }} {...p}>{children}</button>;
}
export function Redondo({ rotulo, ativo, className = '', onClick, children, ...p }) {
  return <button type="button" className={`redondo ${ativo ? 'ativo' : ''} ${className}`} aria-label={rotulo} title={rotulo} aria-pressed={ativo === undefined ? undefined : !!ativo} onClick={e => { som.clique(); onClick?.(e); }} {...p}>{children}</button>;
}

// Tela de papel por cima da cena: cabeçalho fixo, miolo que rola e rodapé opcional.
export function Tela({ titulo, aoVoltar, extra, rodape, children, className = '' }) {
  return <section className={'tela ' + className}>
    <header className="telaTopo"><Redondo rotulo="Voltar" onClick={aoVoltar}><ArrowLeft /></Redondo><h1>{titulo}</h1><div className="telaExtra">{extra}</div></header>
    <div className="telaMiolo">{children}</div>
    {rodape && <footer className="telaRodape">{rodape}</footer>}
  </section>;
}

// Folha que sobe de baixo. Com aoFechar, tocar fora fecha.
export function Folha({ aoFechar, children, className = '', rotulo }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    const esc = e => { if (e.key === 'Escape') aoFechar?.(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  return <div className="veu" onPointerDown={e => { if (e.target === e.currentTarget) aoFechar?.(); }}>
    <div className={'folha ' + className} role="dialog" aria-modal="true" aria-label={rotulo} tabIndex={-1} ref={ref}>
      {aoFechar && <button type="button" className="fechar" aria-label="Fechar" onClick={() => { som.clique(); aoFechar(); }}><X /></button>}
      {children}
    </div>
  </div>;
}

export const Titulo = ({ children, giz }) => <h2 className="titulo">{children}{giz && <Giz />}</h2>;

export function Barra({ v, className = '' }) { return <span className={'barra ' + className}><i style={{ transform: `scaleX(${Math.min(1, Math.max(0, v || 0))})` }} /></span>; }

// Grau de 0 a 5, em marcas de cinzel.
export const Marcas = ({ n, max = 5 }) => <span className="marcas" role="img" aria-label={`${n} de ${max}`}>{Array.from({ length: max }, (_, i) => <i key={i} className={i < Math.round(n) ? 'on' : ''} />)}</span>;

// Perfil torneado de um molde do aprendizado, em gesso.
export function Maquete({ moldeId }) {
  const m = getMolde(moldeId), t = targetRadii(moldeId), H = m.height;
  const d = t.map((r, i) => `${r.toFixed(3)},${((1 - rowY(i)) * H).toFixed(3)}`), e = [...t].reverse().map((r, k) => `${(-r).toFixed(3)},${((1 - rowY(t.length - 1 - k)) * H).toFixed(3)}`);
  const pts = [`${-t[0]},${H}`, `${t[0]},${H}`, ...d, `${t.at(-1)},0`, `${-t.at(-1)},0`, ...e].join(' ');
  return <svg viewBox={`-1.05 -0.05 2.1 ${H + 0.1}`} className="maquete" aria-hidden="true"><defs><linearGradient id="gessoMaq" x1="0" x2="1"><stop offset="0" stopColor="#d5cab7" /><stop offset=".3" stopColor="#fffdf8" /><stop offset=".62" stopColor="#ece4d6" /><stop offset="1" stopColor="#a99d88" /></linearGradient></defs><polygon points={pts} fill="url(#gessoMaq)" stroke="#8a7d68" strokeOpacity=".5" strokeWidth=".018" /></svg>;
}

// Miniatura da obra tingida com a pedra escolhida.
export function Miniatura({ obraId, pedraId }) {
  const o = acharObra(obraId), pedra = acharPedra(pedraId), textura = usePedra(pedra);
  const [falhou, setFalhou] = useState(false);
  if (!o) return <span className="mini"><Maquete moldeId={obraId} /></span>;
  if (!o.miniatura || falhou) return <span className="mini"><BlocoDesenho /></span>;
  const url = urlPublica(o.miniatura);
  return <span className="mini"><img src={url} alt="" loading="lazy" onError={() => setFalhou(true)} /><i style={{ backgroundImage: `url(${textura})`, WebkitMaskImage: `url(${url})`, maskImage: `url(${url})` }} /></span>;
}

// Foto guardada no aparelho; sem foto (obras das versões antigas), mostra a pedra e o molde.
export function Foto({ id, obra, blob }) {
  const [url, setUrl] = useState(null);
  const pedra = acharPedra(obra?.materialId), textura = usePedra(pedra);
  useEffect(() => {
    let vivo = true, u = null;
    (blob ? Promise.resolve(blob) : fotos.ler(id)).then(b => { if (b && vivo) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { vivo = false; if (u) URL.revokeObjectURL(u); };
  }, [id, blob]);
  if (url) return <img className="foto" src={url} alt={obra ? `${obra.project} em ${obra.material}` : ''} />;
  return <span className="foto semFoto" style={{ backgroundImage: `url(${textura})` }}>{obra?.moldeId && <Maquete moldeId={obra.moldeId} />}</span>;
}
