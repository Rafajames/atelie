// A tela do jogo: os controles ficam nas bordas e a pedra fica livre no meio.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Check, Crosshair, Lock, Menu, RotateCcw, RotateCw, ScanEye, Undo2, Vibrate, Volume2, Award, HelpCircle, LogOut, RefreshCw } from 'lucide-react';
import { som } from '../atelier/som.js';
import { Botao, Folha, Redondo, Titulo } from './partes.jsx';
import { FerramentaDesenho, Marreta } from './icones.jsx';
import { acharPedra, ETAPAS, FERRAMENTAS } from './motor.js';

const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function Etapas({ etapa, etapas, livre, acabamento }) {
  if (livre) return <div className="etapas unica"><span className="trilho"><i style={{ transform: `scaleX(${lim((acabamento || 0) / 100)})` }} /></span><b>Acabamento da pedra</b></div>;
  return <ol className="etapas" aria-label="Etapas da obra">{ETAPAS.map((e, i) => <li key={e.id} className={i < etapa ? 'feita' : i === etapa ? 'agora' : ''}>
    <span className="trilho"><i style={{ transform: `scaleX(${lim(etapas?.[i] || 0)})` }} /></span><b>{e.nome}</b>
  </li>)}</ol>;
}

// Controle vertical de força. A faixa de giz vermelho é a força certa para a ferramenta nesta pedra.
function Forca({ valor, faixa, pede, travada, aoMudar }) {
  const ref = useRef(null), preso = useRef(false);
  const ler = e => { const b = ref.current.getBoundingClientRect(); aoMudar(lim(1 - (e.clientY - b.top - 20) / (b.height - 40))); };
  const teclas = { ArrowUp: 0.04, ArrowDown: -0.04, PageUp: 0.12, PageDown: -0.12 };
  const lo = lim(faixa?.lo ?? 0.4), hi = lim(faixa?.hi ?? 0.6), certa = valor >= lo && valor <= hi;
  return <div className={`forca ${certa ? 'certa' : ''} ${pede || ''} ${travada ? 'travada' : ''}`}>
    <span className="forcaNome">Força</span>
    <div className="regua" ref={ref} role="slider" tabIndex={0} aria-label="Força do golpe" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(valor * 100)}
      aria-valuetext={`${Math.round(valor * 100)}, ${certa ? 'na faixa certa' : valor < lo ? 'abaixo da faixa certa' : 'acima da faixa certa'}`}
      onPointerDown={e => { if (travada) return; preso.current = true; e.currentTarget.setPointerCapture(e.pointerId); ler(e); }} onPointerMove={e => { if (preso.current) ler(e); }}
      onPointerUp={() => { preso.current = false; }} onPointerCancel={() => { preso.current = false; }}
      onKeyDown={e => { if (teclas[e.key] && !travada) { e.preventDefault(); e.stopPropagation(); aoMudar(lim(valor + teclas[e.key])); } }}>
      <span className="riscos" />
      <span className="curso"><span className="faixa" style={{ bottom: lo * 100 + '%', height: (hi - lo) * 100 + '%' }} /><span className="cursor" style={{ bottom: valor * 100 + '%' }}><Marreta /></span></span>
    </div>
  </div>;
}

function Girar({ dir, at }) {
  const quadro = useRef(0), ultimo = useRef(0);
  const parar = () => { cancelAnimationFrame(quadro.current); quadro.current = 0; };
  useEffect(() => parar, []);
  const comecar = e => {
    e.currentTarget.setPointerCapture?.(e.pointerId); parar(); at.girar(dir * 0.3); ultimo.current = performance.now() + 260;
    const anda = t => { const dt = Math.min(0.05, (t - ultimo.current) / 1000); if (dt > 0) { at.girar(dir * 1.7 * dt); ultimo.current = t; } quadro.current = requestAnimationFrame(anda); };
    quadro.current = requestAnimationFrame(anda);
  };
  return <button type="button" className={'redondo girar ' + (dir < 0 ? 'esq' : 'dir')} aria-label={dir < 0 ? 'Girar a peça para a esquerda' : 'Girar a peça para a direita'}
    onPointerDown={comecar} onPointerUp={parar} onPointerCancel={parar} onContextMenu={e => e.preventDefault()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); at.girar(dir * 0.3); } }}>{dir < 0 ? <RotateCw /> : <RotateCcw />}</button>;
}

// O rolo de linho com as cinco ferramentas. A escolhida sai do bolso.
function Bandeja({ atual, liberadas, sugeridas, travada, aoEscolher }) {
  return <div className={'bandeja' + (travada ? ' travada' : '')} role="radiogroup" aria-label="Ferramentas">{FERRAMENTAS.map(f => {
    const presa = !liberadas.includes(f.id);
    return <button type="button" key={f.id} role="radio" aria-checked={atual === f.id} aria-label={`${f.nome}. ${presa ? 'Ainda não liberada' : f.uso}`} disabled={presa || travada}
      className={`bolso ${atual === f.id ? 'fora' : ''} ${!presa && sugeridas.includes(f.id) ? 'sugerida' : ''}`} onClick={() => aoEscolher(f.id)}>
      <FerramentaDesenho id={f.id} /><span className="pano">{presa ? <Lock /> : null}{f.nome}</span>
    </button>;
  })}</div>;
}

const Dado = ({ nome, children }) => <div><dt>{nome}</dt><dd>{children}</dd></div>;

export default function Bancada({ at, sessao, estado, aviso, pede, carregando, pronta, licao, progresso, ajustes, aoAjustar, aoAvisar, aoSair, aoTerminar, aoRecomecar, aoUsarMolde, dica, aoAjuda, aoFecharDica }) {
  const [ferramenta, setFerramenta] = useState(sessao.ferramentas[0]);
  const [forca, setForca] = useState(0.5);
  const [molde, setMolde] = useState(false);
  const [auto, setAuto] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirma, setConfirma] = useState(false);
  const pedra = acharPedra(sessao.pedraId), livre = sessao.tipo === 'livre', m = estado?.metricas, etapa = estado?.etapa ?? 0;
  const etapaVista = useRef(null), faixaViva = useRef(null);
  faixaViva.current = estado?.faixa;
  // Com o artesão trabalhando, quem manda na ferramenta e na força é o motor.
  const naMao = (auto && estado?.ferramenta) || ferramenta, forcaVista = (auto && estado?.faixa?.ideal) || forca;
  const sugeridas = livre ? [] : estado?.sugerida ? [estado.sugerida] : ETAPAS[etapa].sugeridas;

  // Põe o motor no estado dos controles sempre que uma peça abre.
  useEffect(() => {
    if (carregando) return;
    at.vitrine(false); at.modo('esculpir'); at.molde(false); at.auto(false); at.ferramenta(ferramenta); at.forca(forca);
    return () => { at.auto(false); at.molde(false); at.modo('girar'); };
  }, [carregando]);

  // Ao continuar uma peça, já entrega a ferramenta da etapa em que ela parou.
  useEffect(() => {
    if (carregando || !estado || etapaVista.current !== null) return;
    etapaVista.current = etapa;
    const boa = sugeridas.find(id => sessao.ferramentas.includes(id));
    if (boa && boa !== ferramenta) escolher(boa, true);
    // Começa com a força já certa. Só a lição do golpe deixa isso para o jogador descobrir.
    if (licao?.id !== 'golpe') requestAnimationFrame(() => { const f = faixaViva.current; if (f) mudarForca(f.ideal); });
  }, [estado, carregando]);

  function escolher(id, quieto) {
    if (!quieto) { som.clique(); if (id !== ferramenta) aoAvisar('info', FERRAMENTAS.find(f => f.id === id).uso); }
    setFerramenta(id); at.ferramenta(id);
  }
  const mudarForca = v => { setForca(v); at.forca(v); };
  const verMolde = () => { const v = !molde; setMolde(v); at.molde(v); if (v) aoUsarMolde(); };
  useEffect(() => { if (pronta && auto) largar(); }, [pronta]);
  function largar() { setAuto(false); at.auto(false); setFerramenta(naMao); at.ferramenta(naMao); setForca(forcaVista); at.forca(forcaVista); }
  const trabalhar = () => { const v = !auto; if (v) { setAuto(true); at.auto(true); } else largar(); aoAvisar('info', v ? 'O artesão assumiu a bancada. Toque de novo para voltar a esculpir.' : 'A bancada é sua de novo.'); };

  // Atalhos do computador.
  const atalhos = useRef(null);
  atalhos.current = e => {
    if (menu || carregando || e.ctrlKey || e.metaKey || e.altKey) return;
    const f = FERRAMENTAS[Number(e.key) - 1];
    if (f && sessao.ferramentas.includes(f.id) && !auto) return escolher(f.id);
    const acao = { ArrowLeft: () => at.girar(-0.2), ArrowRight: () => at.girar(0.2), ArrowUp: () => mudarForca(lim(forca + 0.04)), ArrowDown: () => mudarForca(lim(forca - 0.04)), z: () => estado?.podeDesfazer && at.desfazer(), m: () => !livre && verMolde() }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (acao) { e.preventDefault(); acao(); }
  };
  useEffect(() => { const f = e => atalhos.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  return <section className="bancada">
    <div className="faixaTopo"><header className="bTopo">
      <Redondo rotulo="Guardar e voltar" onClick={aoSair}><ArrowLeft /></Redondo>
      <div className="bNome"><h1>{sessao.nome}</h1><p>{pedra.name}</p></div>
      <Redondo rotulo="Menu" onClick={() => { setConfirma(false); setMenu(true); }}><Menu /></Redondo>
    </header>
    <Etapas etapa={etapa} etapas={estado?.etapas} livre={livre} acabamento={m?.finish} /></div>
    {licao && <p className="objetivo"><span><b>Objetivo:</b> {licao.goalText}</span><em>{progresso}</em></p>}
    <div className="avisos" aria-live="polite">{aviso && <p key={aviso.id} className={'aviso ' + aviso.tipo}>{aviso.texto}</p>}</div>

    <div className="ladoEsq">
      <Redondo rotulo="Desfazer o último golpe" onClick={() => at.desfazer()} disabled={!estado?.podeDesfazer || auto}><Undo2 /></Redondo>
      {!livre && <Redondo rotulo="Ver o molde dentro da pedra" ativo={molde} onClick={verMolde} className="comNome"><ScanEye /><small>Molde</small></Redondo>}
      {!licao && !livre && <Redondo rotulo="Deixar o artesão trabalhar sozinho" ativo={auto} onClick={trabalhar} className="comNome"><Bot /><small>Artesão</small></Redondo>}
      {livre && <Redondo rotulo="Terminar a obra" onClick={aoTerminar} disabled={!m?.hits} className="comNome"><Check /><small>Terminar</small></Redondo>}
      <Girar dir={-1} at={at} />
    </div>
    <div className="ladoDir">
      <Forca valor={forcaVista} faixa={estado?.faixa} pede={pede} travada={auto} aoMudar={mudarForca} />
      <Girar dir={1} at={at} />
    </div>
    {pronta && <div className="pronta"><Botao tipo="forte" onClick={aoTerminar}><Award /> {licao ? 'Entregar ao Mestre' : 'Expor a obra'}</Botao></div>}
    <Bandeja atual={naMao} liberadas={sessao.ferramentas} sugeridas={sugeridas} travada={auto} aoEscolher={escolher} />

    {carregando && <div className="carregando"><span className="preparando"><i /> Trazendo o bloco de {pedra.name}</span></div>}
    {dica && !carregando && <div className="dicaGesto" onPointerDown={aoFecharDica}><div className="dicaCaixa">
      <p><span className="gesto esculpe" aria-hidden="true" /><span><b>Arraste na pedra</b> para esculpir.</span></p>
      <p><span className="gesto gira" aria-hidden="true" /><span><b>Arraste fora dela</b> para girar.</span></p>
      <p><span className="gesto dosa" aria-hidden="true" /><span>Deixe a <b>força</b> na faixa vermelha.</span></p>
      <Botao tipo="forte" className="largo" onClick={aoFecharDica}>Começar</Botao>
    </div></div>}

    {menu && <Folha aoFechar={() => setMenu(false)} rotulo="Menu da bancada">
      <Titulo giz>{sessao.nome}</Titulo>
      {m && <dl className="dados">
        {!livre && <Dado nome="Semelhança">{Math.round(m.similarity)}%</Dado>}
        <Dado nome="Acabamento">{Math.round(m.finish)}%</Dado>
        <Dado nome="Golpes certos">{Math.round(m.precise)}%</Dado>
        {!livre && <Dado nome="Nota até aqui">{Math.round(m.score)}</Dado>}
        {livre && <Dado nome="Golpes">{m.hits}</Dado>}
      </dl>}
      {!livre && <p className="menuDica">{ETAPAS[etapa].dica}</p>}
      <div className="menuLista">
        <button type="button" onClick={() => { at.recentrar(); setMenu(false); }}><Crosshair /> Recentrar a vista</button>
        <button type="button" onClick={() => { setMenu(false); aoAjuda(); }}><HelpCircle /> Como se joga</button>
        <button type="button" role="switch" aria-checked={ajustes.som} onClick={() => aoAjustar({ som: !ajustes.som })}><Volume2 /> Som <span className="chave" /></button>
        <button type="button" role="switch" aria-checked={ajustes.vibrar} onClick={() => aoAjustar({ vibrar: !ajustes.vibrar })}><Vibrate /> Vibração <span className="chave" /></button>
        {!licao && <button type="button" onClick={() => { setMenu(false); aoTerminar(); }} disabled={!m?.hits}><Check /> Terminar a obra agora</button>}
        <button type="button" className={confirma ? 'perigo' : ''} onClick={() => { if (!confirma) return setConfirma(true); setMenu(false); aoRecomecar(); }}><RefreshCw /> {confirma ? 'Toque de novo para descartar esta peça' : 'Recomeçar com outro bloco'}</button>
        <button type="button" onClick={() => { setMenu(false); aoSair(); }}><LogOut /> Guardar e sair</button>
      </div>
    </Folha>}
  </section>;
}
