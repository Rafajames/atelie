import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { som } from './atelier/som.js';
import { acharObra, acharPedra, carregarMotor, conceito, ETAPAS, FERRAMENTAS, obras } from './ui/motor.js';
import { bancada, fotos, gravarAjustes, gravarCarreira, gravarJogo, lerAjustes, lerCarreira, lerJogo } from './ui/guardar.js';
import { Tintas } from './ui/icones.jsx';
import { Botao, Folha, Titulo } from './ui/partes.jsx';
import Inicio from './ui/Inicio.jsx';
import NovaObra from './ui/NovaObra.jsx';
import Bancada from './ui/Bancada.jsx';
import Resultado, { Novidades } from './ui/Resultado.jsx';
import Galeria from './ui/Galeria.jsx';
import Aprendizado, { andamento, Escuta, FalaDoMestre, LicaoCumprida, proximaLicao } from './molde/Aprendizado.jsx';
import { lessons, levelTitles, PASS_SCORE, techniques } from './molde/moldeData.js';
import { getMolde, levelFromXp, stars } from './molde/moldeEngine.js';

const VERSAO = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const TODAS = FERRAMENTAS.map(f => f.id);
const LARGA = '(min-width:900px),(orientation:landscape) and (max-height:560px)'; // a mesma regra do style.css
const vagaDe = s => (s.tipo === 'molde' || s.tipo === 'licao' ? 'mestre' : 'obra');
const passageira = s => !!s.licaoId && !lessons.find(l => l.id === s.licaoId)?.graded; // lição curta não ocupa vaga
const espera = ms => new Promise(ok => setTimeout(ok, ms));

// Botão "Instalar", quando o navegador permite (Android e computador).
function useInstalar() {
  const [pedido, setPedido] = useState(null);
  useEffect(() => {
    const guarda = e => { e.preventDefault(); setPedido(e); }, feito = () => setPedido(null);
    window.addEventListener('beforeinstallprompt', guarda); window.addEventListener('appinstalled', feito);
    return () => { window.removeEventListener('beforeinstallprompt', guarda); window.removeEventListener('appinstalled', feito); };
  }, []);
  return pedido && (async () => { pedido.prompt(); await pedido.userChoice.catch(() => {}); setPedido(null); });
}

export default function App() {
  const palco = useRef(null), at = useRef(null), ouvir = useRef(() => {});
  const [motor, setMotor] = useState('ligando'); // ligando | pronto | erro
  const [tela, setTela] = useState('inicio'); // inicio | nova | bancada | resultado | galeria | mestre | escuta
  const [ajustes, setAjustes] = useState(lerAjustes);
  const [jogo, setJogo] = useState(lerJogo);
  const [carreira, setCarreira] = useState(lerCarreira);
  const [pecas, setPecas] = useState({ obra: null, mestre: null }); // guardadas, para continuar depois
  const [ajuda, setAjuda] = useState(false);
  const [sessao, setSessao] = useState(null);
  const [estado, setEstado] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [pede, setPede] = useState(''); // empurrãozinho no controle de força: 'subir' | 'descer'
  const [pronta, setPronta] = useState(false);
  const [quebrou, setQuebrou] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [fala, setFala] = useState(false);
  const [cumprida, setCumprida] = useState(null);
  const [abaMestre, setAbaMestre] = useState('licoes');
  const instalar = useInstalar();

  const vivo = useRef({}); // valores atuais para os ouvintes do motor
  const peca = [pecas.obra, pecas.mestre].filter(Boolean).sort((a, b) => b.quando - a.quando)[0] || null;
  Object.assign(vivo.current, { pecas, peca, tela, sessao, estado, ajustes, jogo, carreira, fala, cumprida, quebrou });
  const aberta = useRef(null), mudou = useRef(false), fotoVelha = useRef(false), inicioEtapas = useRef(null), usouMolde = useRef(false), tAviso = useRef(0), tPede = useRef(0), ultimoAviso = useRef(0), fechando = useRef(false);

  const { level: nivelXp } = levelFromXp(carreira.xp);
  const nivelMotor = Math.max(nivelXp, Math.round((jogo.skill - 1) * 2) + 1);
  const licao = sessao?.licaoId ? lessons.find(l => l.id === sessao.licaoId) : null;

  useEffect(() => gravarAjustes(ajustes), [ajustes]);
  useEffect(() => gravarJogo(jogo), [jogo]);
  useEffect(() => gravarCarreira(carreira), [carreira]);
  useEffect(() => { som.mudo(!ajustes.som); }, [ajustes.som]);
  // Vibração desligada vale para o jogo inteiro, inclusive para o motor, que vibra por conta própria.
  useEffect(() => { try { if (ajustes.vibrar) delete navigator.vibrate; else navigator.vibrate = () => false; } catch { /* navegador sem vibração */ } }, [ajustes.vibrar]);

  // O navegador só libera o áudio depois de um toque.
  useEffect(() => {
    som.ambiente(true);
    const liga = () => som.iniciar();
    window.addEventListener('pointerdown', liga, true); window.addEventListener('pointerup', liga, true); window.addEventListener('keydown', liga, true);
    return () => { window.removeEventListener('pointerdown', liga, true); window.removeEventListener('pointerup', liga, true); window.removeEventListener('keydown', liga, true); };
  }, []);

  // ---------- Motor 3D ----------
  useEffect(() => {
    let ativo = true, meu = null;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'Bancada com a pedra'); palco.current.append(canvas);
    (async () => {
      const criar = await carregarMotor();
      if (!ativo) return;
      meu = await criar({ canvas, aoEvento: e => ouvir.current(e) });
      if (!ativo) return meu.destruir();
      at.current = meu; if (location.search.includes('teste')) window.at = meu; // para os testes automáticos
      const [obra, mestre] = (await Promise.all([bancada.ler('obra'), bancada.ler('mestre')])).map(g => (g?.sessao && g.salvo ? g : null));
      if (!ativo) return;
      vivo.current.peca = [obra, mestre].filter(Boolean).sort((a, b) => b.quando - a.quando)[0] || null;
      setPecas({ obra, mestre });
      await enfeitar();
      if (ativo) setMotor('pronto');
    })().catch(e => { console.error(e); if (ativo) setMotor('erro'); });
    return () => { ativo = false; at.current = null; meu?.destruir(); canvas.remove(); };
  }, []);

  const paraAbrir = s => ({ obraId: s.obraId, pedraId: s.pedraId, nivel: nivelMotor, ferramentas: s.ferramentas, inicio: s.inicio || 'bloco' });
  // Quem chega pela primeira vez vê uma obra já quase pronta no prato.
  async function mostruario() { aberta.current = 'mostruario'; await at.current.abrir({ obraId: obras[0]?.miniatura ? obras[0].id : 'calice', pedraId: 'carrara', nivel: 1, ferramentas: TODAS, inicio: 'chiseled', guia: false }); }
  // O que fica no prato atrás da tela inicial: a última peça guardada ou o mostruário.
  async function enfeitar() {
    const g = vivo.current.peca, chave = g?.sessao.chave || 'mostruario';
    if (aberta.current === chave || aberta.current === 'terminada') return;
    try { if (g) { aberta.current = chave; await at.current.abrir({ ...paraAbrir(g.sessao), salvo: g.salvo }); } else await mostruario(); }
    catch (e) { console.warn('Ateliê: a peça guardada não abriu.', e); if (g) await mostruario(); }
    if (vivo.current.tela !== 'bancada') at.current?.modo('girar');
  }
  useEffect(() => { if (motor === 'pronto' && tela === 'inicio') enfeitar(); }, [tela, motor]);
  const soltarPeca = s => { const v = vagaDe(s); if (vivo.current.pecas[v]?.sessao.chave === s.chave) { bancada.limpar(v); setPecas(p => ({ ...p, [v]: null })); } };

  // Descansa a placa de vídeo quando uma tela cobre a cena inteira.
  useEffect(() => { if (motor === 'pronto') at.current?.pausar(['nova', 'galeria', 'mestre', 'escuta'].includes(tela) && window.innerWidth < 900); }, [tela, motor]);

  // Diz ao motor quanto da tela os controles cobrem, para a pedra ficar no meio do espaço livre.
  const enquadrar = useCallback(() => {
    const m = at.current, t = vivo.current.tela; if (!m?.margens) return;
    const caixa = s => document.querySelector(s)?.getBoundingClientRect(), H = window.innerHeight, larga = matchMedia(LARGA).matches;
    let g = null;
    if (t === 'inicio') { const a = caixa('.letreiro'), b = caixa('.inicioBase'); if (a && b) g = larga ? { topo: 12, base: 60, esq: b.right, dir: 0 } : { topo: a.bottom - 6, base: H - b.top - 62, esq: 0, dir: 0 }; }
    else if (t === 'bancada') { const a = caixa('.faixaTopo'), b = caixa('.bandeja'); if (a && b) g = larga ? { topo: a.bottom, base: 20, esq: b.right, dir: 140 } : { topo: a.bottom, base: b.height - 26, esq: 0, dir: 0 }; }
    else if (t === 'resultado') { const p = caixa('.placa'); if (p) g = larga ? { topo: 10, base: 40, esq: 0, dir: p.width } : { topo: 8, base: p.height, esq: 0, dir: 0 }; }
    if (g) { m.margens(g); m.recentrar(); }
  }, []);
  useEffect(() => {
    if (motor !== 'pronto') return;
    enquadrar(); window.addEventListener('resize', enquadrar);
    return () => window.removeEventListener('resize', enquadrar);
  }, [tela, motor, carregando, !!peca, resultado?.id, licao?.id]);

  const avisar = useCallback((tipo, texto, dura = 1900) => {
    clearTimeout(tAviso.current); ultimoAviso.current = performance.now();
    setAviso({ id: ultimoAviso.current, tipo, texto });
    tAviso.current = setTimeout(() => setAviso(null), dura);
  }, []);

  ouvir.current = e => {
    const v = vivo.current;
    if (e.tipo === 'estado') {
      vivo.current.estado = e; setEstado(e);
      if (v.tela !== 'bancada' || !v.sessao) return;
      const l = lessons.find(x => x.id === v.sessao.licaoId);
      if (l && e.etapas) {
        inicioEtapas.current ||= [...e.etapas];
        if (!v.fala && !v.cumprida && e.metricas.hits > 0 && andamento(l, e, inicioEtapas.current).v >= 1) { if (l.graded) setPronta(true); else if (!fechando.current) cumprir(l, e.metricas); }
        else if (l.graded) setPronta(false);
      }
      const s = e.metricas.streak;
      if (s >= 10 && s % 10 === 0 && s !== v.serie) avisar('bom', `${s} golpes certos seguidos`);
      vivo.current.serie = s;
    } else if (e.tipo === 'golpe') {
      mudou.current = fotoVelha.current = true;
      const certo = e.resultado === 'preciso';
      if (!v.jogoPendente) { v.jogoPendente = true; setTimeout(() => { v.jogoPendente = false; setJogo(j => ({ ...j, skill: Math.min(5, j.skill + v.ganho) })); v.ganho = 0; }, 3000); }
      v.ganho = (v.ganho || 0) + (certo ? 0.0025 : 0.0006);
      if (e.resultado === 'fraco' || e.resultado === 'forte') {
        clearTimeout(tPede.current); setPede(e.resultado === 'fraco' ? 'subir' : 'descer'); tPede.current = setTimeout(() => setPede(''), 900);
        if (performance.now() - ultimoAviso.current > 2600) avisar('info', e.resultado === 'fraco' ? 'Golpe fraco. Suba a força até a faixa vermelha.' : 'Forte demais. Desça a força até a faixa vermelha.');
      } else if (e.texto && !certo) { if (e.resultado !== 'errada') avisar('ruim', e.texto, 2200); else if (performance.now() - ultimoAviso.current > 1800) avisar('info', e.texto, 3600); }
    } else if (e.tipo === 'etapa') {
      // `etapa` é a que acabou de terminar; o motor já tocou o som.
      const prox = ETAPAS[e.etapa + 1];
      if (v.tela === 'bancada' && prox && v.estado?.metricas?.hits) avisar('etapa', `${ETAPAS[e.etapa].nome} pronto. ${prox.dica}`.replace('Forma pronto', 'Forma pronta'), 4600);
    } else if (e.tipo === 'pronto') { if (v.tela === 'bancada') setPronta(true); }
    else if (e.tipo === 'quebrou') { setQuebrou(true); soltarPeca(v.sessao); aberta.current = null; mudou.current = false; }
  };

  // ---------- Guardar a peça ----------
  const guardarPeca = useCallback(async (comFoto = false) => {
    const { sessao: s, estado: e } = vivo.current;
    if (!s || !e || !at.current || !(mudou.current || (comFoto && fotoVelha.current)) || vivo.current.quebrou || passageira(s)) return;
    mudou.current = false; if (comFoto) fotoVelha.current = false;
    try {
      const salvo = await at.current.exportar();
      const foto = comFoto ? await at.current.foto({ largura: 300, altura: 360 }).catch(() => null) : null;
      if (aberta.current !== s.chave) return; // a peça já foi trocada ou entregue
      const vaga = vagaDe(s), antes = vivo.current.pecas[vaga];
      const g = { sessao: s, salvo, metricas: e.metricas, etapa: e.etapa, etapas: e.etapas, quando: Date.now(), usouMolde: usouMolde.current, foto: foto || (antes?.sessao.chave === s.chave ? antes.foto : null) };
      bancada.gravar(vaga, g); setPecas(p => ({ ...p, [vaga]: g }));
    } catch (x) { console.warn('Ateliê: não deu para guardar a peça.', x); mudou.current = true; }
  }, []);
  useEffect(() => {
    let adiadas = 0; // não guarda no meio de um golpe, a não ser que já faça meio minuto
    const t = setInterval(() => { if (vivo.current.tela !== 'bancada') return; if (at.current?.esculpindo && ++adiadas < 6) return; adiadas = 0; guardarPeca(); }, 5000);
    const some = () => { if (document.hidden) guardarPeca(); };
    document.addEventListener('visibilitychange', some);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', some); };
  }, []);

  // ---------- Navegação (o botão voltar do celular também funciona) ----------
  const fundo = () => history.state?.n || 0; // quantas telas há por cima do início
  const ir = (t, trocar) => { history[trocar ? 'replaceState' : 'pushState']({ tela: t, n: Math.max(1, fundo() + (trocar ? 0 : 1)) }, ''); setTela(t); };
  const voltar = () => { if (history.state?.tela) history.back(); else setTela('inicio'); };
  useEffect(() => {
    if (history.state?.tela) history.replaceState(null, '');
    const f = e => {
      const de = vivo.current.tela, para = e.state?.tela || 'inicio';
      if (de === 'bancada') { guardarPeca(true); setFala(false); setCumprida(null); setQuebrou(false); setAviso(null); }
      if (de === 'resultado') { at.current?.vitrine(false); at.current?.modo('girar'); }
      setTela(['bancada', 'resultado', 'escuta'].includes(para) ? 'inicio' : para);
    };
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);

  // ---------- Começar, continuar e terminar ----------
  async function comecar(s, { trocar, salvo, conversa } = {}) {
    const nova = { ferramentas: TODAS, inicio: 'bloco', chave: `${s.obraId}-${Date.now()}`, ...s };
    setSessao(nova); vivo.current.sessao = nova; vivo.current.tela = 'bancada';
    setEstado(null); setPronta(false); setQuebrou(false); setCumprida(null); setResultado(null); setAviso(null); setFala(!!conversa); setCarregando(true);
    inicioEtapas.current = null; usouMolde.current = false; mudou.current = false; fechando.current = false; vivo.current.serie = 0;
    ir('bancada', trocar);
    try {
      at.current.vitrine(false); at.current.pausar(false);
      await at.current.abrir({ ...paraAbrir(nova), salvo });
      aberta.current = nova.chave; setCarregando(false);
    } catch (e) { console.error(e); setCarregando(false); avisar('ruim', 'Não deu para abrir esta peça. Volte e tente outra.', 6000); }
  }
  async function continuar(g = peca) {
    if (aberta.current === g.sessao.chave && vivo.current.estado) {
      setSessao(g.sessao); setCumprida(null); setQuebrou(false); setResultado(null); setAviso(null); setFala(false);
      vivo.current.sessao = g.sessao; inicioEtapas.current = null; mudou.current = false; fechando.current = false; ir('bancada');
    } else await comecar(g.sessao, { salvo: g.salvo });
    usouMolde.current = !!g.usouMolde; setPronta(!!g.etapas && g.etapas.every(x => x >= 0.97));
  }
  const iniciarLicao = (l, trocar) => {
    if (l.kind === 'listen') { setSessao(null); return ir('escuta', trocar); }
    comecar({ tipo: 'licao', licaoId: l.id, obraId: l.molde, pedraId: l.material, nome: l.title, ferramentas: l.tools, inicio: l.start || 'bloco' }, { conversa: true, trocar });
  };
  const iniciarMolde = (mo, pedraId) => comecar({ tipo: 'molde', obraId: mo.id, pedraId, nome: mo.name });

  // Soma experiência e devolve o que o Mestre ensina ao subir de nível.
  function ganharXp(xp, muda = c => c) {
    const c = vivo.current.carreira, novo = levelFromXp(c.xp + xp).level;
    const novas = techniques.filter(t => t.level > Math.max(c.seenLevel || 1, levelFromXp(c.xp).level) && t.level <= novo);
    setCarreira(k => ({ ...muda(k), xp: k.xp + xp, seenLevel: Math.max(k.seenLevel || 1, novo), current: null }));
    return novas;
  }
  const marcarLicao = (l, nota, st = 0) => c => { const antes = c.lessons[l.id]; return { ...c, lessons: { ...c.lessons, [l.id]: { done: true, stars: Math.max(antes?.stars || 0, st), score: Math.max(antes?.score || 0, nota) } } }; };
  const xpDaLicao = (l, st = 0) => (vivo.current.carreira.lessons[l.id]?.done ? Math.round(l.xp * 0.2) : l.xp + st * 30);

  function cumprir(l, m) {
    fechando.current = true; const xp = xpDaLicao(l);
    const novas = ganharXp(xp, marcarLicao(l, Math.round(m?.score ?? 100)));
    mudou.current = false; aberta.current = null;
    setTimeout(() => { som.conquista(); setCumprida({ licao: l, xp, novas }); }, 500);
  }
  function escutaPronta(nota) {
    const l = lessons[0], xp = xpDaLicao(l), novas = ganharXp(xp, marcarLicao(l, nota));
    som.conquista(); setCumprida({ licao: l, xp, novas });
  }

  async function terminar() {
    if (fechando.current) return;
    fechando.current = true;
    const s = vivo.current.sessao, m = vivo.current.estado?.metricas, l = lessons.find(x => x.id === s.licaoId);
    if (!m) { fechando.current = false; return; }
    const nota = Math.round(m.score), st = stars(nota), id = Date.now(), pedra = acharPedra(s.pedraId), livre = s.tipo === 'livre', aprovado = nota >= PASS_SCORE;
    let xp = 0, novas = [];
    if (l) { xp = xpDaLicao(l, st); novas = ganharXp(xp, marcarLicao(l, nota, st)); }
    else if (s.tipo === 'molde') {
      const mo = getMolde(s.obraId), olho = nivelXp >= 9 && !usouMolde.current; xp = aprovado ? Math.round(nota * (1 + mo.level * 0.15) * (olho ? 1.5 : 1)) : 10;
      novas = ganharXp(xp, c => (aprovado ? { ...c, works: [{ id, molde: mo.name, moldeId: mo.id, material: pedra.name, materialId: pedra.id, score: nota, stars: st, date: new Date().toLocaleDateString('pt-BR') }, ...c.works].slice(0, 40) } : c));
    } else if (!livre) { xp = aprovado ? Math.round(nota * (1 + (acharObra(s.obraId)?.dificuldade || 1) * 0.25)) : 15; novas = ganharXp(xp); }
    else { xp = Math.min(40, Math.round(m.hits / 8)); novas = xp ? ganharXp(xp) : []; }
    setPronta(false); setAviso(null); aberta.current = 'terminada'; mudou.current = false; soltarPeca(s);
    setResultado({ id, tipo: s.tipo, licaoId: s.licaoId, obraId: s.obraId, pedraId: s.pedraId, nome: l ? getMolde(l.molde).name : s.nome, nota, estrelas: st, conceito: conceito(nota), m, xp, novas, foto: null });
    const novo = { id, project: l ? getMolde(l.molde).name : s.nome, material: pedra.name, materialId: pedra.id, quality: nota, grade: livre ? 'Livre' : conceito(nota), chips: m.chips, cracks: m.cracks, date: new Date().toLocaleDateString('pt-BR'), obraId: s.obraId, moldeId: s.tipo === 'molde' || l ? s.obraId : undefined, stars: livre ? null : st, livre };
    setJogo(j => { const g = [novo, ...j.gallery]; g.slice(60).forEach(x => fotos.apagar(x.id)); return { ...j, gallery: g.slice(0, 60) }; });
    ir('resultado', true); at.current.vitrine(true); if (!l && m.hits) som.conquista();
    await espera(900);
    try { const foto = await at.current.foto({ largura: 1080, altura: 1350 }); await fotos.gravar(id, foto); setResultado(r => (r?.id === id ? { ...r, foto } : r)); } catch (e) { console.warn('Ateliê: sem foto.', e); }
  }
  const renomear = nome => { setResultado(r => ({ ...r, nome })); setJogo(j => ({ ...j, gallery: j.gallery.map(o => (o.id === resultado.id ? { ...o, project: nome || 'Obra livre' } : o)) })); };
  const recomecar = () => { const { chave, ...mesma } = sessao; comecar(mesma, { trocar: true }); };
  const ajustar = a => setAjustes(v => ({ ...v, ...a }));

  const prog = licao ? andamento(licao, estado, inicioEtapas.current).texto : '';
  const proxima = useMemo(() => proximaLicao(carreira), [carreira]);

  return <div className={'app em-' + tela}>
    <Tintas />
    <div className="palco" ref={palco} />
    {tela === 'inicio' && <Inicio peca={peca} carregando={motor === 'ligando'} erro={motor === 'erro'} nivel={nivelXp} titulo={levelTitles[nivelXp - 1]} obras={jogo.gallery.length} ajustes={ajustes} versao={VERSAO} instalar={instalar}
      aoSom={() => ajustar({ som: !ajustes.som })} aoContinuar={() => continuar()} aoNova={() => ir('nova')} aoAprender={() => ir('mestre')} aoGaleria={() => ir('galeria')} />}
    {tela === 'nova' && <NovaObra temPeca={pecas.obra?.sessao.nome} inicial={pecas.obra?.sessao} aoVoltar={voltar} aoComecar={s => comecar(s, { trocar: true })} />}
    {tela === 'galeria' && <Galeria obras={jogo.gallery} aoVoltar={voltar} aoNova={() => ir('nova', true)} aoApagar={id => { fotos.apagar(id); setJogo(j => ({ ...j, gallery: j.gallery.filter(o => o.id !== id) })); }} />}
    {tela === 'mestre' && <Aprendizado carreira={carreira} aba={abaMestre} aoAba={setAbaMestre} aoVoltar={voltar} aoLicao={l => iniciarLicao(l)} aoMolde={iniciarMolde} guardada={pecas.mestre} aoContinuar={() => continuar(pecas.mestre)} />}
    {tela === 'escuta' && <Escuta licao={lessons[0]} aoPronto={escutaPronta} aoVoltar={voltar} />}
    {tela === 'bancada' && sessao && at.current && <Bancada key={sessao.chave} at={at.current} sessao={sessao} estado={estado} aviso={aviso} pede={pede} carregando={carregando} pronta={pronta && !fala} licao={licao} progresso={prog} ajustes={ajustes}
      aoAjustar={ajustar} aoAvisar={avisar} aoSair={voltar} aoTerminar={terminar} aoRecomecar={recomecar} aoUsarMolde={() => { usouMolde.current = true; }} dica={ajuda || (!ajustes.dicaGesto && !licao)} aoAjuda={() => setAjuda(true)} aoFecharDica={() => { setAjuda(false); ajustar({ dicaGesto: true }); }} />}
    {tela === 'bancada' && fala && licao && !carregando && <FalaDoMestre key={licao.id} licao={licao} aoComecar={() => { setFala(false); ajustar({ dicaGesto: true }); }} aoVoltar={voltar} />}
    {tela === 'resultado' && resultado && <Resultado r={resultado} nivel={nivelXp} aoRenomear={renomear} aoNova={() => { const mestre = resultado.licaoId || resultado.tipo === 'molde'; if (mestre && fundo() > 1) return voltar(); at.current.vitrine(false); ir(mestre ? 'mestre' : 'nova', true); }} aoInicio={() => history.go(-Math.max(1, fundo()))} />}
    {cumprida && ['bancada', 'escuta'].includes(tela) && <LicaoCumprida licao={cumprida.licao} xp={cumprida.xp} nivel={nivelXp} novas={cumprida.novas} proxima={proxima} Novidades={Novidades} aoSeguir={() => { setCumprida(null); iniciarLicao(proxima, true); }} aoVoltar={() => { setCumprida(null); setAbaMestre('licoes'); voltar(); }} />}
    {quebrou && tela === 'bancada' && <Folha className="cumprida" rotulo="A pedra partiu"><Titulo giz>A pedra partiu</Titulo><p>Foram trincas demais. Golpe forte nas partes finas racha a peça de um lado ao outro. Baixe a força quando a forma aparecer.</p><Botao tipo="forte" className="largo" onClick={recomecar}>Tentar com outro bloco</Botao><Botao className="largo" onClick={voltar}>Sair da bancada</Botao></Folha>}
  </div>;
}
