import { useState } from 'react';
import { Share2, Trash2 } from 'lucide-react';
import { Botao, Folha, Foto, Tela, Titulo } from './partes.jsx';
import { Estrelas } from './icones.jsx';
import { fotos } from './guardar.js';
import { compartilhar } from './foto.js';

export default function Galeria({ obras, aoVoltar, aoNova, aoApagar }) {
  const [aberta, setAberta] = useState(null);
  const [certeza, setCerteza] = useState(false);
  const [recado, setRecado] = useState('');
  const o = obras.find(x => x.id === aberta);
  const abrir = id => { setCerteza(false); setRecado(''); setAberta(id); };
  async function mandar() {
    const b = await fotos.ler(o.id);
    if (!b) return setRecado('Esta obra é de uma versão antiga e não tem foto.');
    try { const como = await compartilhar(b, { nome: o.project, pedra: o.material, nota: o.livre ? null : o.quality }); setRecado(como === 'baixada' ? 'Foto salva nos seus arquivos.' : ''); }
    catch { setRecado('Não deu para gerar a foto. Tente de novo.'); }
  }
  return <Tela titulo="Galeria" aoVoltar={aoVoltar} className="galeria">
    {obras.length === 0 ? <div className="vazio"><Titulo giz>Nenhuma obra ainda</Titulo><p>Quando você terminar uma peça, a foto dela aparece aqui.</p><Botao tipo="forte" onClick={aoNova}>Começar uma obra</Botao></div>
      : <ul className="quadros">{obras.map(x => <li key={x.id}><button type="button" onClick={() => abrir(x.id)}><Foto id={x.id} obra={x} /><b>{x.project}</b><small>{x.material}</small>{x.stars != null && !x.livre && <Estrelas n={x.stars} />}</button></li>)}</ul>}
    {o && <Folha aoFechar={() => setAberta(null)} className="quadroAberto" rotulo={o.project}>
      <Foto id={o.id} obra={o} />
      <Titulo giz>{o.project}</Titulo>
      <p>{o.material}, {o.date}{o.livre ? '' : `. Nota ${o.quality}, ${String(o.grade).toLowerCase()}`}.</p>
      <div className="dupla"><Botao tipo="forte" onClick={mandar}><Share2 /> Compartilhar</Botao>
        <Botao className={certeza ? 'perigo' : ''} onClick={() => { if (!certeza) return setCerteza(true); setAberta(null); aoApagar(o.id); }}><Trash2 /> {certeza ? 'Apagar mesmo' : 'Apagar'}</Botao></div>
      {recado && <p className="recado" role="status">{recado}</p>}
    </Folha>}
  </Tela>;
}
