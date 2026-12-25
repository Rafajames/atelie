import { useEffect, useState } from 'react';
import { Download, GraduationCap, Hammer, Images, Volume2, VolumeX } from 'lucide-react';
import { Botao, Foto, Barra, Folha, Redondo, Titulo } from './partes.jsx';
import { acharPedra, ETAPAS } from './motor.js';

export default function Inicio({ peca, carregando, erro, nivel, titulo, obras, ajustes, aoSom, instalar, aoContinuar, aoNova, aoAprender, aoGaleria, versao }) {
  const [creditos, setCreditos] = useState(false);
  // Os créditos entram no histórico: assim o botão voltar do celular fecha a folha em vez de sair do jogo.
  const abrirCreditos = () => { history.pushState({ creditos: true }, ''); setCreditos(true); };
  const fecharCreditos = () => { setCreditos(false); if (history.state?.creditos) history.back(); };
  useEffect(() => {
    if (!creditos) return;
    const f = () => setCreditos(false);
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, [creditos]);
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
          <span className="continuarTexto"><b>Continuar</b><span>{peca.sessao.nome}</span><small>{etapa.nome}</small>{peca.etapas && <Barra v={peca.etapas.reduce((a, b) => a + b, 0) / 4} />}</span>
          <Hammer className="continuarIcone" />
        </button>}
        <Botao tipo={peca ? 'claro' : 'forte'} className="largo" onClick={aoNova} disabled={carregando}><Hammer /> Nova obra</Botao>
        <div className="dupla">
          <Botao onClick={aoAprender} className="comLinha"><GraduationCap /><span>Aprender<small>{titulo}, nível {nivel}</small></span></Botao>
          <Botao onClick={aoGaleria} className="comLinha"><Images /><span>Galeria<small>{obras === 0 ? 'Vazia ainda' : obras === 1 ? '1 obra' : `${obras} obras`}</small></span></Botao>
        </div>
      </>}
      <p className="versao">{carregando && !erro ? <span className="preparando"><i /> Preparando a bancada</span> : <>Versão {versao} <button type="button" className="linkCreditos" onClick={abrirCreditos}>Créditos</button></>}</p>
    </div>
    {creditos && <Folha rotulo="Créditos" aoFechar={fecharCreditos}>
      <Titulo giz>Créditos</Titulo>
      <p>Obras, bancada, ferramentas, telas e sons feitos para o Ateliê. O Davi, a Vênus e a Nefertiti são estudos inspirados nos originais, não cópias escaneadas.</p>
      <p>Gessos do cenário: BodyParts3D © The Database Center for Life Science, <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br" target="_blank" rel="noreferrer">CC BY 4.0</a>, adaptado por open-anatomy-3d.</p>
      <p>Malha base das mãos e dos bustos: MakeHuman Community, CC0. Objetos e texturas do cenário: Poly Haven, CC0. Letras: Cinzel e Alegreya Sans, licença OFL.</p>
    </Folha>}
  </section>;
}
