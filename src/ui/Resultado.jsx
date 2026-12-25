import { useState } from 'react';
import { Hammer, Home, Share2 } from 'lucide-react';
import { Botao, Titulo } from './partes.jsx';
import { Estrelas } from './icones.jsx';
import { acharPedra } from './motor.js';
import { compartilhar } from './foto.js';
import { levelTitles, PASS_SCORE } from '../molde/moldeData.js';

export function Novidades({ nivel, novas }) {
  if (!novas?.length) return null;
  return <div className="novidades"><h3>Nível {nivel}: {levelTitles[nivel - 1]}</h3>{novas.map(t => <div key={t.id}><b>O Mestre ensina: {t.name}</b><p>{t.text}</p></div>)}</div>;
}

export default function Resultado({ r, nivel, aoRenomear, aoNova, aoInicio }) {
  const [recado, setRecado] = useState('');
  const pedra = acharPedra(r.pedraId), livre = r.tipo === 'livre';
  async function mandar() {
    setRecado('Preparando a foto');
    try { const como = await compartilhar(r.foto, { nome: r.nome, pedra: pedra.name, nota: livre ? null : r.nota }); setRecado(como === 'baixada' ? 'Foto salva nos seus arquivos.' : ''); }
    catch { setRecado('Não deu para gerar a foto. Tente de novo.'); }
  }
  return <section className="resultado">
    <div className="placa">
      {!livre && <Estrelas n={r.estrelas} grande />}
      {livre ? <label className="batizar"><span>Dê um nome à obra</span><input value={r.nome} maxLength={40} onChange={e => aoRenomear(e.target.value)} onFocus={e => e.target.select()} /></label> : <Titulo giz>{r.nome}</Titulo>}
      <p className="placaPedra">{pedra.name}</p>
      {!livre && <p className="nota"><b>{r.nota}</b><span>{r.conceito}{r.nota < PASS_SCORE && (r.licaoId || r.tipo === 'molde') ? '. O Mestre pede outra.' : ''}</span></p>}
      <dl className="dados">
        {!livre && <div><dt>Semelhança</dt><dd>{Math.round(r.m.similarity)}%</dd></div>}
        <div><dt>Acabamento</dt><dd>{Math.round(r.m.finish)}%</dd></div>
        <div><dt>Golpes certos</dt><dd>{Math.round(r.m.precise)}%</dd></div>
        <div><dt>Lascas</dt><dd>{r.m.chips}</dd></div>
      </dl>
      {r.xp > 0 && <p className="xp">+{r.xp} de experiência{r.novas?.length ? `. Você chegou ao nível ${nivel}!` : ''}</p>}
      <Botao tipo="forte" className="largo" onClick={mandar} disabled={!r.foto}><Share2 /> Compartilhar foto</Botao>
      <div className="dupla"><Botao onClick={aoNova}><Hammer /> {r.licaoId ? 'Lições' : 'Nova obra'}</Botao><Botao onClick={aoInicio}><Home /> Início</Botao></div>
      <p className="recado" role="status">{recado || 'Guardada na sua galeria.'}</p>
      <Novidades nivel={nivel} novas={r.novas} />
    </div>
  </section>;
}
