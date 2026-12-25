import { useState } from 'react';
import { Hammer } from 'lucide-react';
import { Botao, Marcas, Miniatura, Tela } from './partes.jsx';
import { LIVRE, obras, pedras, acharPedra, acharObra } from './motor.js';
import { usePedra } from './pedras.js';
import { som } from '../atelier/som.js';

const curto = n => n.replace('Mármore ', '').replace(' Cinza', '');

function Pedra({ p, escolhida, onClick }) {
  const url = usePedra(p);
  return <button type="button" className={'pedra ' + (escolhida ? 'escolhida' : '')} aria-pressed={escolhida} onClick={onClick}><span style={{ backgroundImage: `url(${url})` }} /><b>{curto(p.name)}</b></button>;
}

export default function NovaObra({ temPeca, inicial, aoVoltar, aoComecar }) {
  const [pedraId, setPedra] = useState(inicial?.pedraId || 'carrara');
  const [obraId, setObra] = useState(() => (acharObra(inicial?.obraId) ? inicial.obraId : obras[0]?.id || 'livre'));
  const p = acharPedra(pedraId), o = acharObra(obraId) || LIVRE;
  return <Tela titulo="Nova obra" aoVoltar={aoVoltar} className="nova" rodape={<>
    {temPeca && <p className="alerta">{temPeca} ainda está na bancada e vai ser descartada.</p>}
    <Botao tipo="forte" className="largo" onClick={() => aoComecar({ tipo: o.id === 'livre' ? 'livre' : 'obra', obraId: o.id, pedraId, nome: o.nome })}><Hammer /> Esculpir {o.id === 'livre' ? 'um bloco livre' : o.nome} em {curto(p.name)}</Botao>
  </>}>
    <h2 className="secao">Escolha a pedra</h2>
    <div className="pedras">{pedras.map(x => <Pedra key={x.id} p={x} escolhida={x.id === pedraId} onClick={() => { som.golpe({ ferramenta: 'cinzel', forca: 0.35, dureza: x.hardness }); setPedra(x.id); }} />)}</div>
    <div className="fichaPedra">
      <p><b>{p.name}</b>, {p.origin}. {p.tip}</p>
      <dl><div><dt>Dureza</dt><dd><Marcas n={p.hardness} /></dd></div><div><dt>Fragilidade</dt><dd><Marcas n={p.fragility * 5} /></dd></div><div><dt>Brilho</dt><dd><Marcas n={p.finish * 5} /></dd></div></dl>
    </div>
    <h2 className="secao">Escolha a obra</h2>
    <div className="obras">{[...obras, LIVRE].map(x => <button type="button" key={x.id} className={'obra ' + (x.id === obraId ? 'escolhida' : '')} aria-pressed={x.id === obraId} onClick={() => { som.clique(); setObra(x.id); }}>
      <Miniatura obraId={x.id} pedraId={pedraId} />
      <span className="obraTexto"><b>{x.nome}</b><small>{x.id === 'livre' ? 'Sem molde e sem nota' : [x.autor, x.epoca].filter(Boolean).join(', ')}</small>{x.dificuldade > 0 && <Marcas n={x.dificuldade} />}</span>
    </button>)}</div>
    <p className="textoObra">{o.texto}</p>
  </Tela>;
}
