import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { Hammer, RotateCcw, Play, Pause, Gem, Save, Info, Award, X, Download } from 'lucide-react';
import { materials, projects, tools, stages, MAX_CRACKS } from './data.js';
import { newPiece, strike, autoChoice, forceWindow, stageIndexAt, getMaterial, getTool, grade } from './engine.js';

const KEY = 'atelie-save-v2';
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

// Botão "Instalar" quando o navegador permite (Android/Chrome e computador).
function useInstall() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
  useEffect(() => {
    const onPrompt = e => { e.preventDefault(); setPrompt(e); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  const install = async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice.catch(() => {}); setPrompt(null); };
  return { canInstall: !!prompt && !installed, installed, install };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.piece) return s;
  } catch { /* save corrompido: começa do zero */ }
  return { piece: newPiece('carrara', 'bust'), skill: 1, gallery: [] };
}

// Gerador pseudoaleatório com semente, para os veios ficarem iguais a cada recarga.
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function useStoneTexture(material, cracks, chips) {
  return useMemo(() => {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = seeded(material.id.length * 7919 + 13);
    g.fillStyle = material.color;
    g.fillRect(0, 0, size, size);
    if (material.speckled) {
      for (let i = 0; i < 9000; i++) {
        const v = r();
        g.fillStyle = v < 0.45 ? '#2b2a28' : v < 0.7 ? '#d9d6d0' : '#6f6a64';
        g.globalAlpha = 0.55 + r() * 0.4;
        g.fillRect(r() * size, r() * size, 1 + r() * 3, 1 + r() * 3);
      }
      g.globalAlpha = 1;
    } else {
      const n = Math.round(6 + material.veins * 14);
      for (let i = 0; i < n; i++) {
        g.strokeStyle = material.vein;
        g.globalAlpha = 0.18 + r() * material.veins * 0.6;
        g.lineWidth = 0.6 + r() * 2.4;
        g.beginPath();
        let x = r() * size, y = 0;
        g.moveTo(x, y);
        while (y < size) {
          x += (r() - 0.5) * 70;
          y += 20 + r() * 40;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    // Trincas: linhas escuras e quebradas.
    const rc = seeded(991 + cracks);
    for (let i = 0; i < cracks; i++) {
      g.strokeStyle = '#120f0c';
      g.globalAlpha = 0.85;
      g.lineWidth = 3;
      g.beginPath();
      let x = 120 + rc() * 270, y = 60 + rc() * 120;
      g.moveTo(x, y);
      for (let k = 0; k < 9; k++) { x += (rc() - 0.5) * 60; y += 18 + rc() * 22; g.lineTo(x, y); }
      g.stroke();
    }
    // Lascas: manchas claras de pedra exposta.
    const rl = seeded(313 + chips);
    for (let i = 0; i < chips; i++) {
      g.fillStyle = '#ffffff';
      g.globalAlpha = 0.25;
      g.beginPath();
      g.ellipse(rl() * size, rl() * size, 10 + rl() * 16, 6 + rl() * 10, rl() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }, [material, cracks, chips]);
}

// A malha da escultura é gerada num worker para não travar o toque no celular.
function useSculpture(projectId, progress, chips) {
  const [geometry, setGeometry] = useState(null);
  const worker = useRef(null);
  const last = useRef(0);
  useEffect(() => {
    const w = new Worker(new URL('./sculptWorker.js', import.meta.url), { type: 'module' });
    w.onmessage = e => {
      const { id, positions, indices, uvs } = e.data;
      if (id !== last.current) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setIndex(new THREE.BufferAttribute(indices, 1));
      g.computeVertexNormals();
      setGeometry(old => { old?.dispose(); return g; });
    };
    worker.current = w;
    return () => w.terminate();
  }, []);
  // Arredonda o progresso para não gerar malha nova a cada fração.
  const step = Math.round(progress * 2) / 2;
  useEffect(() => {
    const id = ++last.current;
    const res = window.innerWidth < 600 ? 60 : 72;
    worker.current?.postMessage({ id, projectId, progress: step, chips, res });
  }, [projectId, step, chips]);
  return geometry;
}

function Stone({ piece, hitTick }) {
  const material = getMaterial(piece.materialId);
  const map = useStoneTexture(material, piece.cracks, piece.chips);
  const geometry = useSculpture(piece.projectId, piece.progress, piece.chips);
  const group = useRef();
  const shake = useRef(0);
  useEffect(() => { if (hitTick) shake.current = 1; }, [hitTick]);
  useFrame((_, dt) => {
    if (!group.current) return;
    shake.current = Math.max(0, shake.current - dt * 5);
    const s = shake.current * 0.04;
    group.current.position.x = (Math.random() - 0.5) * s;
    group.current.position.z = (Math.random() - 0.5) * s;
  });
  const p = piece.progress;
  const polish = Math.max(0, (p - 85) / 15);
  const roughness = THREE.MathUtils.lerp(0.9, 1 - material.finish * 0.85, polish);
  return <group ref={group}>
    {geometry && <mesh geometry={geometry} castShadow receiveShadow rotation={piece.broken ? [0.12, 0, 0.3] : [0, 0, 0]}>
      <meshStandardMaterial key={p < 30 ? 'flat' : 'smooth'} map={map} roughness={roughness} metalness={0.02} flatShading={p < 30} />
    </mesh>}
    <mesh position={[0, -1.23, 0]} receiveShadow><cylinderGeometry args={[1.35, 1.45, .22, 48]} /><meshStandardMaterial color="#5a4634" /></mesh>
  </group>;
}

function Scene({ piece, hitTick }) {
  return <Canvas camera={{ position: [2.9, 1.7, 3.9], fov: 38 }} shadows dpr={[1, 1.5]}>
    <color attach="background" args={['#25221d']} /><ambientLight intensity={1.1} /><directionalLight position={[4, 6, 4]} intensity={2.4} castShadow />
    <Stone piece={piece} hitTick={hitTick} /><ContactShadows position={[0, -1.35, 0]} opacity={.45} scale={5} blur={2.5} /><OrbitControls target={[0, -0.2, 0]} enablePan={false} minDistance={2.4} maxDistance={8} />
  </Canvas>;
}

function ForceMeter({ force, win }) {
  return <div className="meter" aria-label="Força">
    <div className="zone" style={{ left: win.lo + '%', width: (win.hi - win.lo) + '%' }} />
    <div className="needle" style={{ left: force + '%' }} />
    <span className="mlabel l">LEVE</span><span className="mlabel r">FORTE</span>
  </div>;
}

function Bars({ value, max = 5 }) {
  return <span className="bars">{Array.from({ length: max }, (_, i) => <i key={i} className={i < Math.round(value) ? 'on' : ''} />)}</span>;
}

export default function App() {
  const [initial] = useState(load);
  const { canInstall, install } = useInstall();
  const [piece, setPiece] = useState(initial.piece);
  const [skill, setSkill] = useState(initial.skill);
  const [gallery, setGallery] = useState(initial.gallery);
  const [toolId, setToolId] = useState('hammer');
  const [mode, setMode] = useState('manual');
  const [auto, setAuto] = useState(false);
  const [force, setForce] = useState(0);
  const [charging, setCharging] = useState(false);
  const [hitTick, setHitTick] = useState(0);
  const [notice, setNotice] = useState({ kind: 'info', text: 'Escolha a pedra e segure o botão de golpe para carregar a força.' });
  const [infoMat, setInfoMat] = useState(null);
  const charge = useRef({ start: 0, raf: 0, force: 0 });
  const pieceRef = useRef(piece);
  pieceRef.current = piece;

  const material = getMaterial(piece.materialId);
  const project = projects.find(p => p.id === piece.projectId) || projects[0];
  const tool = getTool(toolId);
  const si = stageIndexAt(piece.progress);
  const stage = stages[si];
  const win = forceWindow(piece, skill);
  const started = piece.progress > 0 || piece.hits > 0;
  const finished = piece.done || piece.broken;

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ piece, skill, gallery })); }, [piece, skill, gallery]);

  function apply(toolIdUsed, f) {
    const res = strike(pieceRef.current, { toolId: toolIdUsed, force: f, skill });
    setPiece(res.piece);
    setSkill(s => Math.min(5, s + res.skillGain));
    setHitTick(t => t + 1);
    let text = res.event.text;
    if (res.event.stageChanged && !res.piece.done) text += ` Etapa concluída: agora, ${stages[stageIndexAt(res.piece.progress)].name.toLowerCase()}.`;
    setNotice({ kind: res.event.kind, text });
    const buzz = { crack: [70, 40, 70], chip: 45, precise: 12, strong: 20 }[res.event.kind];
    if (buzz && navigator.vibrate) navigator.vibrate(buzz);
    if (res.piece.done && !pieceRef.current.done) {
      setAuto(false);
      setGallery(g => [{ id: Date.now(), project: project.name, material: material.name, materialId: material.id, quality: Math.round(res.piece.quality), grade: grade(res.piece.quality), chips: res.piece.chips, cracks: res.piece.cracks, date: new Date().toLocaleDateString('pt-BR') }, ...g].slice(0, 30));
    }
    if (res.piece.broken) setAuto(false);
  }

  // Segurar para carregar: a força sobe e desce em vaivém; ao soltar, o golpe sai.
  function startCharge(e) {
    e.preventDefault();
    if (finished || auto) return;
    if (e.pointerId !== undefined) e.currentTarget.setPointerCapture?.(e.pointerId);
    charge.current.start = performance.now();
    charge.current.force = 0;
    setCharging(true);
    const loop = now => {
      const t = ((now - charge.current.start) / 1000) * tool.chargeSpeed * 100;
      const v = t % 200;
      charge.current.force = v <= 100 ? v : 200 - v;
      setForce(charge.current.force);
      charge.current.raf = requestAnimationFrame(loop);
    };
    charge.current.raf = requestAnimationFrame(loop);
  }
  function release() {
    if (!charging) return;
    cancelAnimationFrame(charge.current.raf);
    setCharging(false);
    apply(toolId, charge.current.force);
  }
  useEffect(() => () => cancelAnimationFrame(charge.current.raf), []);
  // No computador, a barra de espaço funciona como o botão de golpe.
  const keyHandlers = useRef({});
  keyHandlers.current = { startCharge, release };
  useEffect(() => {
    const down = e => { if (e.code === 'Space' && !e.repeat && mode === 'manual') keyHandlers.current.startCharge(e); };
    const up = e => { if (e.code === 'Space') { e.preventDefault(); keyHandlers.current.release(); } };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [mode]);

  useEffect(() => {
    if (!auto || finished) return;
    const timer = setInterval(() => {
      const c = autoChoice(pieceRef.current, skill);
      setToolId(c.toolId);
      setForce(c.force);
      apply(c.toolId, c.force);
    }, 900);
    return () => clearInterval(timer);
  }, [auto, finished, skill]);

  function reset(materialId = piece.materialId, projectId = piece.projectId) {
    setPiece(newPiece(materialId, projectId));
    setAuto(false);
    setForce(0);
    setToolId('hammer');
    setNotice({ kind: 'info', text: `Novo bloco de ${getMaterial(materialId).name} na bancada.` });
  }
  function chooseMaterial(id) {
    if (started && !finished && !window.confirm('Trocar a pedra descarta a peça atual. Continuar?')) return;
    reset(id, piece.projectId);
  }
  function chooseProject(id) {
    if (started && !finished && !window.confirm('Trocar o projeto descarta a peça atual. Continuar?')) return;
    reset(piece.materialId, id);
  }

  const toolFits = tool.effect[si] >= 0.9 ? 'good' : tool.effect[si] === 0 ? 'bad' : 'meh';

  return <main className="shell">
    <header className="top"><div className="brand"><span className="mark"><Gem size={19} /></span><span>ATELIÊ<small>OFICINA DE ESCULTURA</small></span></div><div className="topmeta"><i /> BETA {VERSION} · PEDRA {canInstall ? <button className="install" onClick={install}><Download size={14} /> Instalar</button> : <span><Save size={14} /> Salvamento local</span>}</div></header>
    <section className="intro"><div><label>SEU ESPAÇO CRIATIVO</label><h1>Da matéria à <em>obra.</em></h1><p>Escolha a pedra, sinta a força de cada golpe e leve a peça do bloco bruto ao polimento.</p></div><div className="level"><label>PROFICIÊNCIA</label><strong>{Math.floor(skill)} <small>/ 5</small></strong><div className="track"><i style={{ width: (skill >= 5 ? 100 : skill % 1 * 100) + '%' }} /></div><small>{skill < 2 ? 'Aprendiz' : skill < 3 ? 'Iniciante' : skill < 4 ? 'Artesão' : skill < 5 ? 'Especialista' : 'Mestre'}</small></div></section>
    <section className="workspace">
      <div className="scenePanel">
        <div className="sceneTitle"><div><label>BANCADA DE TRABALHO</label><h2>{project.name}</h2></div><span className="tag" style={{ '--sw': material.color }}><i className="swatch" />{material.name.toUpperCase()}</span></div>
        <div className="scene">
          <Scene piece={piece} hitTick={hitTick} />
          <span className="hint">ARRASTE PARA GIRAR · PINCE PARA APROXIMAR</span>
          <div className="pct"><label>QUALIDADE</label><strong>{Math.round(piece.quality)}</strong></div>
          {piece.done && <div className="result"><Award size={26} /><label>OBRA CONCLUÍDA</label><h3>{grade(piece.quality)}</h3><p>{project.name} em {material.name} · qualidade {Math.round(piece.quality)} · {piece.chips} lascas · {piece.cracks} trincas</p><p className="small">Guardada na sua galeria.</p><button className="primary" onClick={() => reset()}>Novo bloco</button></div>}
          {piece.broken && <div className="result bad"><X size={26} /><label>A PEDRA QUEBROU</label><h3>{MAX_CRACKS} trincas</h3><p>Força demais nas etapas delicadas. Tente golpes mais leves nos detalhes.</p><button className="primary" onClick={() => reset()}>Tentar de novo</button></div>}
        </div>
        <div className="stages">{stages.map((s, i) => <div key={s.id} className={'stage ' + (i < si || piece.done ? 'past' : i === si && !finished ? 'now' : '')}><i style={{ width: (Math.min(1, Math.max(0, (piece.progress - s.from) / (s.to - s.from))) * 100) + '%' }} /><span>{s.name}</span></div>)}</div>
        <div className="controls">
          <p className="stagehint"><b>{stage.name}:</b> {stage.hint}</p>
          <div className="tools">{tools.map(t => { const Icon = t.Icon; const e = t.effect[si]; return <button key={t.id} className={'tool ' + (toolId === t.id ? 'chosen' : '')} onClick={() => setToolId(t.id)} disabled={auto}><Icon size={18} /><b>{t.short}</b><small>{e >= 0.9 ? 'Ideal agora' : e === 0 ? 'Não serve agora' : e >= 0.4 ? 'Funciona' : 'Pouco efeito'}</small></button>; })}</div>
          <ForceMeter force={force} win={win} />
          <div className={'notice ' + notice.kind}>{notice.text}</div>
          {mode === 'manual'
            ? <button className={'strike ' + (charging ? 'charging' : '') + ' ' + toolFits} disabled={finished} onPointerDown={startCharge} onPointerUp={release} onPointerCancel={release} onContextMenu={e => e.preventDefault()}><Hammer size={18} /> {charging ? `Força ${Math.round(force)} · solte para golpear` : 'Segure para golpear'}</button>
            : <button className="strike" disabled={finished} onClick={() => { setAuto(!auto); setNotice({ kind: 'info', text: auto ? 'Produção pausada.' : 'O artesão começou a trabalhar.' }); }}>{auto ? <Pause size={18} /> : <Play size={18} />} {auto ? 'Pausar o artesão' : 'Deixar o artesão trabalhar'}</button>}
          <div className="sceneFoot"><span>{Math.round(piece.progress)}% da obra · {piece.cracks}/{MAX_CRACKS} trincas</span><button className="link" onClick={() => (!started || finished || window.confirm('Descartar a peça atual?')) && reset()}><RotateCcw size={14} /> Reiniciar peça</button></div>
        </div>
      </div>
      <aside className="panel">
        <section><label>01 / PEDRA</label><h3>Escolha o material</h3>
          <div className="mats">{materials.map(m => <div key={m.id} className={'mat ' + (piece.materialId === m.id ? 'chosen' : '')}>
            <button className="matmain" onClick={() => chooseMaterial(m.id)}><span className="stone" style={{ background: m.speckled ? `radial-gradient(circle at 30% 30%, ${m.color}, ${m.vein})` : `linear-gradient(135deg, ${m.color} 55%, ${m.vein})` }} /><span className="mtxt"><b>{m.name}</b><small>{m.origin} · {m.level}</small></span></button>
            <button className="infobtn" aria-label={'Sobre ' + m.name} onClick={() => setInfoMat(infoMat === m.id ? null : m.id)}><Info size={15} /></button>
            {infoMat === m.id && <div className="matinfo"><p>{m.tip}</p><div className="props"><span>Dureza <Bars value={m.hardness} /></span><span>Fragilidade <Bars value={m.fragility * 5} /></span><span>Brilho final <Bars value={m.finish * 5} /></span></div></div>}
          </div>)}</div>
        </section>
        <section><label>02 / PROJETO</label><h3>O que vamos criar?</h3><div className="projects">{projects.map(p => <button key={p.id} className={'project ' + (piece.projectId === p.id ? 'chosen' : '')} onClick={() => chooseProject(p.id)}><span className="symbol">{p.symbol}</span><span><b>{p.name}</b><small>Escultura em {material.family.toLowerCase()}</small></span></button>)}</div></section>
        <section><label>03 / MODO DE PRODUÇÃO</label><div className="switch"><button className={mode === 'manual' ? 'active' : ''} onClick={() => { setMode('manual'); setAuto(false); }}>Manual</button><button className={mode === 'auto' ? 'active' : ''} onClick={() => { setMode('auto'); setAuto(false); }}>Automático</button></div><p className="desc">{mode === 'manual' ? 'Segure o botão de golpe: a força sobe e desce. Solte dentro da faixa clara para um golpe preciso.' : 'O artesão escolhe a ferramenta e a força sozinho. Com pouca proficiência ele erra mais e pode lascar a pedra.'}</p></section>
        <section><label>04 / GALERIA</label><h3>Suas obras</h3>{gallery.length === 0 ? <p className="desc">Nenhuma obra concluída ainda. A primeira vai aparecer aqui.</p> : <div className="gallery">{gallery.map(w => { const m = getMaterial(w.materialId); return <div key={w.id} className="work"><span className="stone" style={{ background: `linear-gradient(135deg, ${m.color} 55%, ${m.vein})` }} /><span className="mtxt"><b>{w.project}</b><small>{w.material} · {w.date}</small></span><span className="wgrade"><b>{w.grade}</b><small>{w.quality} pts</small></span></div>; })}</div>}</section>
      </aside>
    </section>
    <footer><span>Beta de teste: o progresso fica salvo só neste navegador.</span><span>FEITO PARA CRIAR SEM PRESSA</span></footer>
  </main>;
}
