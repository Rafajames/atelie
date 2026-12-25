import { Download, GraduationCap, Hammer, Images, Volume2, VolumeX } from 'lucide-react';
import { Botao, Foto, Barra, Redondo } from './partes.jsx';
import { acharPedra, ETAPAS } from './motor.js';

export default function Inicio({ peca, carregando, erro, nivel, titulo, obras, ajustes, aoSom, instalar, aoContinuar, aoNova, aoAprender, aoGaleria, versao }) {
  const etapa = peca && ETAPAS[peca.etapa || 0];
  return <section className="inicio">
    <div className="inicioTopo">
      <Redondo rotulo={ajustes.som ? 'Desligar o som' : 'Ligar o som'} onClick={aoSom}>{ajustes.som ? <Volume2 /> : <VolumeX />}</Redondo>
      {instalar && <button type="button" className="pastilha" onClick={instalar}><Download /> Instalar</button>}
    </div>
    <div className="letreiro"><h1>Ateliê</h1><p>Oficina de escultura em pedra</p></div>
    <div className="inicioBase">
      {erro ? <div className="avisoErro" role="alert"><b>A bancada 3D não abriu.</b><p>Feche outros aplicativos ou atualize o navegador e tente de novo.</p><Botao tipo="forte" onClick={() => location.reload()}>Tentar de novo</Botao></div> : <>
        {peca && <button type="button" className="continuar" onClick={aoContinuar} disabled={carregando}>
          <span className="continuarFoto"><Foto id="bancada" blob={peca.foto} obra={{ project: peca.sessao.nome, material: acharPedra(peca.sessao.pedraId).name, materialId: peca.sessao.pedraId, moldeId: peca.sessao.tipo === 'molde' || peca.sessao.tipo === 'licao' ? peca.sessao.obraId : undefined }} /></span>
          <span className="continuarTexto"><b>Continuar</b><span>{peca.sessao.nome}</span><small>{etapa.nome}</small><Barra v={(peca.etapas || [0, 0, 0, 0]).reduce((a, b) => a + b, 0) / 4} /></span>
          <Hammer className="continuarIcone" />
        </button>}
        <Botao tipo={peca ? 'claro' : 'forte'} className="largo" onClick={aoNova} disabled={carregando}><Hammer /> Nova obra</Botao>
        <div className="dupla">
          <Botao onClick={aoAprender} className="comLinha"><GraduationCap /><span>Aprender<small>{titulo}, nível {nivel}</small></span></Botao>
          <Botao onClick={aoGaleria} className="comLinha"><Images /><span>Galeria<small>{obras === 0 ? 'Vazia ainda' : obras === 1 ? '1 obra' : `${obras} obras`}</small></span></Botao>
        </div>
      </>}
      <p className="versao">{carregando && !erro ? <span className="preparando"><i /> Preparando a bancada</span> : `Versão ${versao}`}</p>
    </div>
  </section>;
}
