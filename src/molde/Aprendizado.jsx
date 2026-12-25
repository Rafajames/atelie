// Aprender com o Mestre: lições, moldes e técnicas. O trabalho na pedra acontece na bancada 3D
// (src/ui/Bancada.jsx); aqui ficam a lista, a conversa do Mestre e a lição de escuta.
import { useState } from 'react';
import { Check, ChevronRight, Hammer, Lock } from 'lucide-react';
import { moldes, lessons, techniques, levelTitles } from './moldeData.js';
import { getMolde, levelFromXp, stars } from './moldeEngine.js';
import { som } from '../atelier/som.js';
import { Barra, Botao, Folha, Maquete, Tela, Titulo } from '../ui/partes.jsx';
import { Estrelas } from '../ui/icones.jsx';
import { acharPedra, pedras } from '../ui/motor.js';
import { usePedra } from '../ui/pedras.js';

export const proximaLicao = carreira => lessons.find(l => !carreira.lessons[l.id]?.done) || null;

// Quanto da lição já foi cumprido (0 a 1) e o texto que aparece ao lado do objetivo.
export function andamento(licao, estado, inicio) {
  const m = estado?.metricas, meta = licao?.meta;
  if (!m || !meta || !estado.etapas) return { v: 0, texto: '' };
  if (meta.precisos) return { v: Math.min(1, m.streak / meta.precisos), texto: `${Math.min(m.streak, meta.precisos)} de ${meta.precisos}` };
  if (meta.nota) return { v: Math.min(1, m.score / meta.nota), texto: `nota ${Math.round(m.score)}` };
  const v0 = inicio?.[meta.etapa] ?? 0, v = estado.etapas[meta.etapa];
  const feito = Math.max(0, Math.min(1, (v - v0) / Math.max(0.01, (1 - v0) * meta.valor)));
  return { v: feito, texto: `${Math.floor(feito * 100)}%` };
}

function PedraChip({ p, escolhida, onClick }) {
  const url = usePedra(p);
  return <button type="button" className={'pedra ' + (escolhida ? 'escolhida' : '')} aria-pressed={escolhida} onClick={onClick}><span style={{ backgroundImage: `url(${url})` }} /><b>{p.name.replace('Mármore ', '').replace(' Cinza', '')}</b></button>;
}

export default function Aprendizado({ carreira, aba, aoAba, aoVoltar, aoLicao, aoMolde, guardada, aoContinuar }) {
  const lv = levelFromXp(carreira.xp), level = lv.level;
  const atual = lessons.findIndex(l => !carreira.lessons[l.id]?.done), acabou = atual === -1;
  const [pedraId, setPedra] = useState('sabao');
  const abas = [['licoes', 'Lições'], ['moldes', 'Moldes'], ['tecnicas', 'Técnicas']];
  return <Tela titulo="O Mestre" aoVoltar={aoVoltar} className="mestre">
    <div className="nivel"><div><b>Nível {level}, {levelTitles[level - 1]}</b><span>{lv.next ? `${carreira.xp} de ${lv.next}` : carreira.xp} de experiência</span></div><Barra v={lv.frac} /></div>
    <div className="abas" role="tablist">{abas.map(([id, nome]) => <button type="button" key={id} role="tab" aria-selected={aba === id} onClick={() => { som.clique(); aoAba(id); }}>{nome}</button>)}</div>

    {guardada && aba !== 'tecnicas' && <Botao tipo="forte" className="largo retomar" onClick={aoContinuar}><Hammer /> Continuar {guardada.sessao.nome}</Botao>}

    {aba === 'licoes' && <>
      <p className="falaCurta">{acabou ? 'Você cumpriu todas as lições. Agora é praticar nos moldes e nas obras.' : 'Uma ideia de cada vez, na ordem em que se aprende num ateliê de verdade.'}</p>
      <ol className="licoes">{lessons.map((l, i) => {
        const f = carreira.lessons[l.id], presa = !acabou && i > atual;
        return <li key={l.id}><button type="button" className={i === atual ? 'agora' : ''} disabled={presa} onClick={() => { som.clique(); aoLicao(l); }}>
          <span className={'selo ' + (f?.done ? 'feita' : '')}>{f?.done ? <Check /> : presa ? <Lock /> : i + 1}</span>
          <span className="itemTexto"><b>{l.title}</b><small>Objetivo: {l.goalText.charAt(0).toLowerCase() + l.goalText.slice(1)}</small></span>
          {l.graded && f?.done ? <Estrelas n={f.stars || 0} /> : f?.done ? null : <em>+{l.xp}</em>}
        </button></li>;
      })}</ol>
    </>}

    {aba === 'moldes' && <>
      <p className="falaCurta">Peças torneadas para treinar a mão. Cada nível abre um molde novo.</p>
      <div className="pedras">{pedras.map(p => <PedraChip key={p.id} p={p} escolhida={p.id === pedraId} onClick={() => { som.golpe({ ferramenta: 'cinzel', forca: 0.35, dureza: p.hardness }); setPedra(p.id); }} />)}</div>
      <ul className="moldes">{moldes.map(mo => {
        const presa = mo.level > level, melhor = carreira.works.filter(w => w.moldeId === mo.id).reduce((a, w) => Math.max(a, w.score), 0);
        return <li key={mo.id}><button type="button" disabled={presa} onClick={() => { som.clique(); aoMolde(mo, pedraId); }}>
          <Maquete moldeId={mo.id} /><b>{mo.name}</b>{presa ? <small><Lock /> Nível {mo.level}</small> : melhor ? <Estrelas n={stars(melhor)} /> : <small>{acharPedra(pedraId).name}</small>}
        </button></li>;
      })}</ul>
    </>}

    {aba === 'tecnicas' && <ul className="tecnicas">{techniques.map(t => {
      const presa = t.level > level;
      return <li key={t.id} className={presa ? 'presa' : ''}><h3>{presa && <Lock />}{t.name}<small>nível {t.level}</small></h3>{!presa && <p>{t.text}</p>}</li>;
    })}</ul>}
  </Tela>;
}

// A conversa antes da lição, por cima da bancada com a peça já no prato.
export function FalaDoMestre({ licao, aoComecar, aoVoltar }) {
  const [i, setI] = useState(0), fim = i >= licao.intro.length - 1;
  return <Folha className="fala" aoFechar={aoVoltar} rotulo={licao.title}>
    <p className="falaQuem">Lição {lessons.indexOf(licao) + 1} de {lessons.length}</p>
    <Titulo giz>{licao.title}</Titulo>
    {licao.molde && i === 0 && <div className="falaMaquete"><Maquete moldeId={licao.molde} /><small>{getMolde(licao.molde).name}</small></div>}
    <blockquote key={i}>{licao.intro[i]}</blockquote>
    <div className="falaPe"><span className="pontos" aria-hidden="true">{licao.intro.map((_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</span>
      <Botao tipo="forte" onClick={() => (fim ? aoComecar() : setI(i + 1))}>{fim ? 'Começar' : 'Continuar'} <ChevronRight /></Botao></div>
  </Folha>;
}

// Lição 1: bater de leve em três blocos e descobrir qual tem trinca escondida.
export function Escuta({ licao, aoPronto, aoVoltar }) {
  const [ruim] = useState(() => Math.floor(Math.random() * 3));
  const [ouvidos, setOuvidos] = useState([false, false, false]);
  const [ultimo, setUltimo] = useState(null);
  const [errou, setErrou] = useState(false);
  const [recado, setRecado] = useState('Toque em cada bloco para bater de leve e ouvir.');
  const todos = ouvidos.every(Boolean), pedra = usePedra(acharPedra('sabao'));
  function bater(i) {
    som.bater(i !== ruim, i); navigator.vibrate?.(i === ruim ? [40, 30, 40] : 12);
    setOuvidos(o => o.map((v, k) => v || k === i)); setUltimo({ i, n: (ultimo?.n || 0) + 1 });
    setRecado(i === ruim ? `Bloco ${i + 1}: "tum". Som surdo e abafado.` : `Bloco ${i + 1}: "tim!" Som claro, a pedra canta.`);
  }
  function escolher(i) {
    if (i !== ruim) return aoPronto(errou ? 80 : 100);
    setErrou(true); som.trinca(); setRecado('Esse é o de som surdo: tem trinca escondida. Bata de novo e escolha um que cante.');
  }
  return <Tela titulo={licao.title} aoVoltar={aoVoltar} className="escuta">
    <p className="recadoEscuta" aria-live="polite">{recado}</p>
    <div className="blocos">{[0, 1, 2].map(i => <div key={i}>
      <button type="button" key={ultimo?.i === i ? ultimo.n : 'q'} className={`pedraBruta b${i} ${ouvidos[i] ? 'ouvida' : ''} ${ultimo?.i === i ? (i === ruim ? 'surda' : 'canta') : ''}`} style={{ backgroundImage: `url(${pedra})` }} onClick={() => bater(i)} aria-label={`Bater no bloco ${i + 1}`} />
      <Botao disabled={!todos} onClick={() => escolher(i)}>Escolher o {i + 1}</Botao>
    </div>)}</div>
    <p className="falaCurta">{todos ? 'Já ouviu os três. Qual deles você leva para a bancada?' : 'Bata nos três antes de escolher.'}</p>
  </Tela>;
}

export function LicaoCumprida({ licao, xp, nivel, novas, proxima, aoSeguir, aoVoltar, Novidades }) {
  return <Folha className="cumprida" rotulo="Lição cumprida">
    <span className="selo grande feita"><Check /></span>
    <Titulo giz>Lição cumprida</Titulo>
    <p>{licao.title}</p>
    <p className="xp">+{xp} de experiência</p>
    <Novidades nivel={nivel} novas={novas} />
    {proxima && <Botao tipo="forte" className="largo" onClick={aoSeguir}>Próxima: {proxima.title} <ChevronRight /></Botao>}
    <Botao className="largo" onClick={aoVoltar}>Voltar às lições</Botao>
  </Folha>;
}
