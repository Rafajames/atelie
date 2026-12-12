import { useEffect, useMemo, useRef, useState } from 'react';
import { Hammer, Lock, Check, Star, ArrowLeft, GraduationCap, Ruler, Eye, Award, ChevronRight, Volume2 } from 'lucide-react';
import { moldes, chisels, grits, lessons, techniques, levelTitles, ROWS, MARGIN, MM_PER_UNIT, PASS_SCORE, STAR_CUTS } from './moldeData.js';
import { newWork, carve, metrics, forceWindow, targetRadii, rowY, getMolde, getChisel, getStone, stars, levelFromXp, masterHint, seeded } from './moldeEngine.js';
import { materials } from '../data.js';
import './molde.css';

const KEY = 'atelie-carreira-v1';
const blank = { xp: 0, lessons: {}, works: [], seenLevel: 1, current: null };

function loadCareer() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s.xp === 'number') return { ...blank, ...s };
  } catch { /* save corrompido: começa do zero */ }
  return blank;
}

const fmtMm = v => (v < 1 ? '0' : Math.round(v).toString());

// ---------- Desenho da pedra (SVG, vista de frente) ----------
function StoneView({ work, level, showMolde, showMargin, selRow, chisel, onPress, onRelease, charging }) {
  const molde = getMolde(work.moldeId);
  const stone = getStone(work.materialId);
  const target = useMemo(() => targetRadii(work.moldeId), [work.moldeId]);
  const H = molde.height;
  const yOf = i => (1 - rowY(i)) * H;
  const svgRef = useRef();
  const noise = useMemo(() => { const r = seeded(work.moldeId.length * 31 + 5); return Array.from({ length: ROWS }, () => r() * 2 - 1); }, [work.moldeId]);

  const side = (radii, jitter) => radii.map((r, i) => [Math.max(0, r + (jitter ? jitter[i] : 0)), yOf(i)]);
  const outline = (pts, topY, botY) => {
    const right = pts.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`);
    const left = [...pts].reverse().map(([x, y]) => `${(-x).toFixed(3)},${y.toFixed(3)}`);
    const first = pts[0], last = pts[pts.length - 1];
    return `M${(-first[0]).toFixed(3)},${botY} L${first[0].toFixed(3)},${botY} L${right.join(' L')} L${last[0].toFixed(3)},${topY} L${(-last[0]).toFixed(3)},${topY} L${left.join(' L')} Z`;
  };
  const jit = work.rough.map((r, i) => r * 0.022 * noise[i]);
  const stonePath = outline(side(work.r, jit), 0, H);
  const moldeRight = target.map((t, i) => `${t.toFixed(3)},${yOf(i).toFixed(3)}`);
  const moldeLeft = target.map((t, i) => `${(-t).toFixed(3)},${yOf(i).toFixed(3)}`);
  const marginPath = outline(side(target.map(t => t + MARGIN)), 0, H);
  const moldePath = outline(side(target), 0, H);
  const meanRough = work.rough.reduce((a, b) => a + b, 0) / ROWS;
  const sheen = Math.max(0, 1 - meanRough * 6) * stone.finish;
  const veinsVisible = level >= 8;

  function rowFromEvent(e) {
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const yy = 1 - p.y / H;
    return Math.max(0, Math.min(ROWS - 1, Math.floor(yy * ROWS)));
  }

  const c = getChisel(chisel);
  const reach = Math.max(1, Math.round(c.width * 1.6));
  const sel = selRow ?? null;
  const d = sel != null ? (work.r[sel] - target[sel]) * MM_PER_UNIT : 0;
  const exact = level >= 6;
  const readout = sel == null ? '' : d > 0.8 ? `faltam ${exact ? fmtMm(d) : Math.max(5, Math.round(d / 5) * 5)} mm` : d < -0.8 ? `passou ${fmtMm(-d)} mm` : 'no molde';

  return <svg ref={svgRef} className="stoneSvg" viewBox={`-1.25 -0.12 2.5 ${H + 0.42}`} preserveAspectRatio="xMidYMid meet"
    onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); onPress(rowFromEvent(e)); }}
    onPointerUp={onRelease} onPointerCancel={onRelease} onContextMenu={e => e.preventDefault()}>
    <defs>
      <linearGradient id="stoneShade" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#000" stopOpacity=".42" /><stop offset=".32" stopColor="#000" stopOpacity="0" />
        <stop offset=".62" stopColor="#fff" stopOpacity={0.05 + sheen * 0.25} /><stop offset="1" stopColor="#000" stopOpacity=".5" />
      </linearGradient>
      <clipPath id="stoneClip"><path d={stonePath} /></clipPath>
    </defs>
    <rect x="-1.25" y={H} width="2.5" height=".12" fill="#5a4634" />
    <path d={stonePath} fill={stone.color} />
    <g clipPath="url(#stoneClip)">
      {/* Marcas de ferramenta: quanto mais áspero, mais sulcos visíveis. */}
      {work.rough.map((r, i) => r > 0.05 && <g key={i} opacity={Math.min(0.55, r * 0.6)}>
        {[0, 1, 2].map(k => <line key={k} x1={-1.1 + ((i * 7 + k * 13) % 9) * 0.05} x2={-0.4 + ((i * 5 + k * 11) % 13) * 0.11} y1={yOf(i) - 0.03 + k * 0.025} y2={yOf(i) + 0.01 + k * 0.02} stroke={stone.vein} strokeWidth={0.006 + r * 0.012} />)}
      </g>)}
      {work.bruise.map((b, i) => b > 0.05 && <ellipse key={'b' + i} cx={noise[i] * 0.4} cy={yOf(i)} rx={0.05 + b * 0.08} ry={0.025} fill="#fff" opacity={Math.min(0.7, b)} />)}
      {veinsVisible && work.veins.map(v => <line key={'v' + v} x1="-1.2" x2="1.2" y1={yOf(v) - 0.04} y2={yOf(v) + 0.05} stroke="#e8a35a" strokeWidth=".012" strokeDasharray=".05 .03" opacity=".85" />)}
      <rect x="-1.25" y="0" width="2.5" height={H} fill="url(#stoneShade)" />
    </g>
    {showMargin && <path d={marginPath} fill="none" stroke="#e9dcc0" strokeOpacity=".55" strokeWidth=".012" strokeDasharray=".04 .04" />}
    {showMolde && <>
      <path d={moldePath} fill="#c7a879" fillOpacity=".1" stroke="none" />
      <polyline points={moldeRight.join(' ')} fill="none" stroke="#f0c674" strokeWidth=".02" strokeDasharray=".07 .04" />
      <polyline points={moldeLeft.join(' ')} fill="none" stroke="#f0c674" strokeWidth=".02" strokeDasharray=".07 .04" />
      {exact && target.map((t, i) => i % 2 === 0 && <circle key={'p' + i} cx={t} cy={yOf(i)} r=".014" fill="#f0c674" />)}
    </>}
    {sel != null && <g pointerEvents="none">
      <rect x="-1.22" y={yOf(Math.min(ROWS - 1, sel + reach)) - H / ROWS / 2} width="2.44" height={(Math.min(ROWS - 1, sel + reach) - Math.max(0, sel - reach) + 1) * H / ROWS} fill="#fff" opacity={charging ? 0.1 : 0.05} />
      <line x1="-1.22" x2="1.22" y1={yOf(sel)} y2={yOf(sel)} stroke="#fff" strokeWidth=".01" opacity=".8" />
      <text x="1.2" y={yOf(sel) - 0.04} textAnchor="end" className="readout" fill={d < -0.8 ? '#f3a08d' : d <= 0.8 ? '#bfe0a0' : '#fff'}>{readout}</text>
    </g>}
  </svg>;
}

// Miniatura da maquete (o modelo de gesso que o escultor copia).
function Maquette({ moldeId, size = 46 }) {
  const m = getMolde(moldeId);
  const t = targetRadii(moldeId);
  const H = m.height;
  const pts = t.map((r, i) => `${r.toFixed(3)},${((1 - rowY(i)) * H).toFixed(3)}`);
  const ptsL = [...t].reverse().map((r, k) => `${(-r).toFixed(3)},${((1 - rowY(ROWS - 1 - k)) * H).toFixed(3)}`);
  return <svg viewBox={`-1 0 2 ${H}`} style={{ height: size, width: size * 0.7 }} className="maquette"><polygon points={[`${(-t[0]).toFixed(3)},${H}`, `${t[0].toFixed(3)},${H}`, ...pts, `${t[ROWS - 1].toFixed(3)},0`, `${(-t[ROWS - 1]).toFixed(3)},0`, ...ptsL].join(' ')} fill="#e9e3d6" /></svg>;
}

function MeterBar({ force, win }) {
  return <div className="meter" aria-label="Força">
    <div className="zone" style={{ left: win.lo + '%', width: (win.hi - win.lo) + '%' }} />
    <div className="needle" style={{ left: force + '%' }} />
    <span className="mlabel l">LEVE</span><span className="mlabel r">FORTE</span>
  </div>;
}

function Stars({ n, size = 13 }) {
  return <span className="stars">{[0, 1, 2].map(i => <Star key={i} size={size} className={i < n ? 'on' : ''} />)}</span>;
}

// ---------- Lição de escuta ----------
function ListenLesson({ onDone, onExit }) {
  const [bad] = useState(() => Math.floor(Math.random() * 3));
  const [tapped, setTapped] = useState([false, false, false]);
  const [msg, setMsg] = useState('Toque em cada bloco para bater de leve e ouvir.');
  const [wrong, setWrong] = useState(false);
  const ctx = useRef(null);
  function knock(i) {
    try {
      ctx.current = ctx.current || new (window.AudioContext || window.webkitAudioContext)();
      const a = ctx.current, o = a.createOscillator(), g = a.createGain();
      o.type = i === bad ? 'triangle' : 'sine';
      o.frequency.value = i === bad ? 140 : 1250 + i * 120;
      g.gain.setValueAtTime(0.4, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + (i === bad ? 0.12 : 0.45));
      o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.5);
    } catch { /* sem áudio: vale o texto */ }
    navigator.vibrate?.(i === bad ? [40, 30, 40] : 12);
    setTapped(t => t.map((v, k) => v || k === i));
    setMsg(i === bad ? `Bloco ${i + 1}: "tum"... som surdo e abafado.` : `Bloco ${i + 1}: "tim!" som claro, a pedra canta.`);
  }
  const all = tapped.every(Boolean);
  return <div className="lessonBody">
    <p className="notice info">{msg}</p>
    <div className="blocks">{[0, 1, 2].map(i => <div key={i} className="blockCard">
      <button className={'rawBlock ' + (tapped[i] ? 'tapped' : '')} onClick={() => knock(i)} aria-label={'Bater no bloco ' + (i + 1)}><Volume2 size={18} /></button>
      <small>Bloco {i + 1}</small>
      <button className="choose" disabled={!all} onClick={() => { if (i === bad) { setWrong(true); setMsg('Esse é o bloco de som surdo: tem trinca escondida. Bata de novo e escolha um que cante.'); } else onDone({ score: wrong ? 80 : 100 }); }}>Escolher</button>
    </div>)}</div>
    {!all && <p className="desc">Bata nos três antes de escolher.</p>}
    <button className="link" onClick={onExit}><ArrowLeft size={14} /> Voltar</button>
  </div>;
}

// ---------- Bancada do molde ----------
function Bench({ setup, career, level, onFinish, onExit, onSave }) {
  const lesson = setup.lessonId ? lessons.find(l => l.id === setup.lessonId) : null;
  const [work, setWork] = useState(() => setup.work || newWork({ moldeId: setup.moldeId, materialId: setup.materialId, start: lesson?.start, lessonId: setup.lessonId }));
  const toolIds = lesson ? lesson.tools : chisels.filter(c => c.level <= level).map(c => c.id);
  const maxGrit = lesson?.maxGrit ?? grits.filter(g => g.level <= level).length - 1;
  const [tool, setTool] = useState(setup.tool || toolIds[0]);
  const [gritIndex, setGritIndex] = useState(0);
  const [angle, setAngle] = useState('normal');
  const [eyeMode, setEyeMode] = useState(!!setup.eyeMode);
  const [sel, setSel] = useState(null);
  const [force, setForce] = useState(0);
  const [charging, setCharging] = useState(false);
  const [notice, setNotice] = useState({ kind: 'info', text: 'Segure o dedo na pedra, onde quer bater. Solte na faixa clara da barra.' });
  const [doneShown, setDoneShown] = useState(false);
  const ch = useRef({ raf: 0, start: 0, force: 0, row: null });
  const workRef = useRef(work); workRef.current = work;

  const m = metrics(work);
  const molde = getMolde(work.moldeId);
  const stone = getStone(work.materialId);
  const win = forceWindow(tool, work.materialId, level);
  const c = getChisel(tool);
  const goalMet = lesson ? lesson.goal(m) : m.score >= PASS_SCORE;
  const showMargin = lesson ? !!lesson.margin : level <= 3;
  const canAngle = !lesson && level >= 5 && c.angled;
  const canEye = !lesson && level >= 9;

  useEffect(() => { onSave?.({ ...setup, work, tool, eyeMode }); }, [work]);

  // Lições sem nota terminam sozinhas ao cumprir o objetivo.
  useEffect(() => {
    if (lesson && !lesson.graded && goalMet && !doneShown) { setDoneShown(true); navigator.vibrate?.([20, 40, 60]); }
  }, [goalMet]);

  function press(row) {
    if (doneShown) return;
    setSel(row);
    ch.current.row = row;
    ch.current.start = performance.now();
    ch.current.force = 0;
    ch.current.active = true;
    setCharging(true);
    cancelAnimationFrame(ch.current.raf);
    const loop = now => {
      const t = ((now - ch.current.start) / 1000) * 105;
      const v = t % 200;
      ch.current.force = v <= 100 ? v : 200 - v;
      setForce(ch.current.force);
      ch.current.raf = requestAnimationFrame(loop);
    };
    ch.current.raf = requestAnimationFrame(loop);
  }
  function release() {
    if (!ch.current.active) return;
    ch.current.active = false;
    cancelAnimationFrame(ch.current.raf);
    ch.current.raf = 0;
    setCharging(false);
    if (ch.current.row == null) return;
    const res = carve(workRef.current, { row: ch.current.row, chiselId: tool, force: ch.current.force, angle, gritIndex, level });
    setWork(res.work);
    setNotice({ kind: res.event.kind, text: res.event.text });
    const buzz = { chip: [60, 30, 60], over: [40, 30, 40], precise: 10, strong: 20 }[res.event.kind];
    if (buzz) navigator.vibrate?.(buzz);
  }
  useEffect(() => () => cancelAnimationFrame(ch.current.raf), []);
  // Barra de espaço no computador: golpeia a faixa selecionada.
  const keys = useRef({}); keys.current = { press, release, sel };
  useEffect(() => {
    const down = e => { if (e.code === 'Space' && !e.repeat && keys.current.sel != null) { e.preventDefault(); keys.current.press(keys.current.sel); } };
    const up = e => { if (e.code === 'Space') { e.preventDefault(); keys.current.release(); } };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  const finalStars = stars(m.score);
  function deliver() {
    onFinish({ lesson, work, metrics: m, stars: lesson && !lesson.graded ? 0 : finalStars, eyeMode });
  }

  return <section className="bench">
    <div className="benchHead">
      <button className="link" onClick={onExit}><ArrowLeft size={14} /> Sair</button>
      <div><label>{lesson ? 'LIÇÃO DO MESTRE' : 'MOLDE DO ATELIÊ'}</label><h2>{lesson ? lesson.title : molde.name}</h2></div>
      <span className="tag" style={{ '--sw': stone.color }}><i className="swatch" />{stone.name.toUpperCase()}</span>
    </div>
    {lesson && <div className={'goal ' + (goalMet ? 'met' : '')}>{goalMet ? <Check size={14} /> : <GraduationCap size={14} />} <b>Objetivo:</b> {lesson.goalText}</div>}
    <div className="benchGrid">
      <div className="stoneBox">
        <StoneView work={work} level={level} showMolde={!eyeMode} showMargin={showMargin && !eyeMode} selRow={sel} chisel={tool} onPress={press} onRelease={release} charging={charging} />
        <div className="hud"><MeterBar force={force} win={win} /><div className={'notice ' + notice.kind}>{notice.text}</div></div>
        <div className="maqBox"><label>MAQUETE</label><Maquette moldeId={work.moldeId} size={64} /></div>
        {doneShown && <div className="result"><Award size={24} /><label>LIÇÃO CUMPRIDA</label><h3>{lesson.title}</h3><p>Semelhança {Math.round(m.similarity)}% · acabamento {Math.round(m.finish)}% · {m.hits} golpes</p><button className="primary" onClick={deliver}>Continuar</button></div>}
      </div>
      <div className="benchSide">
        <div className="metrics">
          <div><label>SEMELHANÇA</label><strong>{Math.round(m.similarity)}%</strong></div>
          <div><label>ACABAMENTO</label><strong>{Math.round(m.finish)}%</strong></div>
          <div><label>FALTA TIRAR</label><strong>{fmtMm(m.maxExcessMm)}<small> mm</small></strong></div>
          <div className={m.maxOverMm > 1 ? 'warn' : ''}><label>PASSOU DO MOLDE</label><strong>{fmtMm(m.maxOverMm)}<small> mm</small></strong></div>
          <div><label>GOLPES PRECISOS</label><strong>{Math.round(m.precise)}%</strong></div>
          <div><label>NOTA</label><strong>{Math.round(m.score)}</strong><Stars n={finalStars} size={10} /></div>
        </div>
        <p className="masterTip"><GraduationCap size={14} /> {masterHint(work, m, toolIds)}</p>
        <div className="tools chisels">{toolIds.map(id => { const t = getChisel(id); return <button key={id} className={'tool ' + (tool === id ? 'chosen' : '')} onClick={() => setTool(id)}><Hammer size={16} /><b>{t.name}</b><small>{t.desc.split('.')[0]}</small></button>; })}</div>
        {tool === 'lixa' && <div className="grits"><label>GRÃO</label>{grits.map((g, i) => i <= maxGrit && <button key={g.grit} className={gritIndex === i ? 'chosen' : ''} onClick={() => setGritIndex(i)}>{g.grit}</button>)}</div>}
        {canAngle && <div className="switch three"><button className={angle === 'flat' ? 'active' : ''} onClick={() => setAngle('flat')}>Deitado</button><button className={angle === 'normal' ? 'active' : ''} onClick={() => setAngle('normal')}>45°</button><button className={angle === 'steep' ? 'active' : ''} onClick={() => setAngle('steep')}>Em pé</button></div>}
        {canEye && <button className={'eye ' + (eyeMode ? 'chosen' : '')} onClick={() => setEyeMode(!eyeMode)}><Eye size={14} /> Olho treinado {eyeMode ? '(ligado, +50% XP)' : ''}</button>}
        <button className={'strike ' + (charging ? 'charging' : '')} disabled={sel == null || doneShown}
          onPointerDown={e => { e.preventDefault(); if (sel != null) press(sel); }} onPointerUp={release} onPointerCancel={release} onContextMenu={e => e.preventDefault()}>
          <Hammer size={18} /> {sel == null ? 'Toque na pedra para escolher onde bater' : charging ? `Força ${Math.round(force)} · solte` : 'Segure para bater de novo aqui'}
        </button>
        {(!lesson || lesson.graded) && <button className="primary deliver" disabled={m.score < PASS_SCORE * 0.5} onClick={deliver}>
          Entregar obra · nota {Math.round(m.score)} {m.score >= PASS_SCORE ? '' : `(precisa de ${PASS_SCORE} para aprovar)`}
        </button>}
      </div>
    </div>
  </section>;
}

// ---------- Tela principal do aprendizado ----------
export default function Aprendizado() {
  const [career, setCareer] = useState(loadCareer);
  const [screen, setScreen] = useState(() => (loadCareer().current ? 'resume' : 'home'));
  const [setup, setSetup] = useState(null);
  const [intro, setIntro] = useState(0);
  const [result, setResult] = useState(null);
  const [materialId, setMaterialId] = useState('sabao');
  const lv = levelFromXp(career.xp);
  const level = lv.level;

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(career)); }, [career]);

  const lessonIndex = lessons.findIndex(l => !career.lessons[l.id]?.done);
  const tutorialDone = lessonIndex === -1;
  const nextTech = techniques.find(t => t.level > level);
  const newTechs = techniques.filter(t => t.level > career.seenLevel && t.level <= level);

  function startLesson(l) {
    setSetup({ lessonId: l.id, moldeId: l.molde, materialId: l.material });
    setIntro(0);
    setScreen('intro');
  }
  function startMolde(mo) {
    setSetup({ moldeId: mo.id, materialId });
    setScreen('bench');
  }
  function finish({ lesson, metrics: m, stars: st, eyeMode, score }) {
    let gain, title, sub;
    if (lesson) {
      const prev = career.lessons[lesson.id];
      gain = prev?.done ? Math.round(lesson.xp * 0.2) : lesson.xp + (lesson.graded ? st * 30 : 0);
      title = lesson.title;
      sub = lesson.graded ? `Nota ${Math.round(m.score)}` : 'Lição cumprida';
      setCareer(c => ({ ...c, xp: c.xp + gain, current: null, lessons: { ...c.lessons, [lesson.id]: { done: true, stars: Math.max(prev?.stars || 0, st), score: Math.max(prev?.score || 0, Math.round(m?.score ?? score ?? 100)) } } }));
    } else {
      const mo = getMolde(setup.moldeId);
      const pass = m.score >= PASS_SCORE;
      gain = pass ? Math.round(m.score * (1 + mo.level * 0.15) * (eyeMode ? 1.5 : 1)) : 10;
      title = mo.name;
      sub = pass ? `Nota ${Math.round(m.score)}` : `Nota ${Math.round(m.score)}: abaixo de ${PASS_SCORE}, o Mestre pede outra.`;
      const stoneName = getStone(setup.materialId).name;
      setCareer(c => ({ ...c, xp: c.xp + gain, current: null, works: pass ? [{ id: Date.now(), molde: mo.name, moldeId: mo.id, material: stoneName, materialId: setup.materialId, score: Math.round(m.score), stars: st, date: new Date().toLocaleDateString('pt-BR') }, ...c.works].slice(0, 40) : c.works }));
    }
    setResult({ title, sub, gain, stars: st, m });
    setScreen('result');
  }
  function exitBench() {
    setScreen('home');
  }

  if (screen === 'resume' && career.current) {
    const cur = career.current;
    return <main className="shell aprendiz"><div className="card center">
      <label>PEÇA EM ANDAMENTO</label><h2>{cur.lessonId ? lessons.find(l => l.id === cur.lessonId)?.title : getMolde(cur.moldeId).name}</h2>
      <p className="desc">Você deixou uma peça na bancada.</p>
      <button className="primary" onClick={() => { setSetup(cur); setScreen('bench'); }}>Continuar a peça</button>
      <button className="link" onClick={() => { setCareer(c => ({ ...c, current: null })); setScreen('home'); }}>Descartar e ir ao início</button>
    </div></main>;
  }

  if (screen === 'intro' && setup) {
    const l = lessons.find(x => x.id === setup.lessonId);
    const last = intro >= l.intro.length - 1;
    return <main className="shell aprendiz"><div className="card master">
      <button className="link" onClick={() => setScreen('home')}><ArrowLeft size={14} /> Voltar</button>
      <label>O MESTRE · LIÇÃO {lessons.indexOf(l) + 1} DE {lessons.length}</label><h2>{l.title}</h2>
      {l.molde && <div className="introMaq"><Maquette moldeId={l.molde} size={90} /><small>Maquete: {getMolde(l.molde).name}</small></div>}
      <p className="speech">“{l.intro[intro]}”</p>
      <div className="dots">{l.intro.map((_, i) => <i key={i} className={i <= intro ? 'on' : ''} />)}</div>
      <button className="primary" onClick={() => (last ? setScreen(l.kind === 'listen' ? 'listen' : 'bench') : setIntro(intro + 1))}>{last ? 'Começar' : 'Continuar'} <ChevronRight size={14} /></button>
    </div></main>;
  }

  if (screen === 'listen') {
    const l = lessons.find(x => x.id === setup.lessonId);
    return <main className="shell aprendiz"><div className="card"><label>LIÇÃO DO MESTRE</label><h2>{l.title}</h2>
      <ListenLesson onExit={() => setScreen('home')} onDone={({ score }) => finish({ lesson: l, metrics: null, stars: 0, score })} />
    </div></main>;
  }

  if (screen === 'bench' && setup) {
    return <main className="shell aprendiz">
      <Bench key={(setup.lessonId || setup.moldeId) + (setup.work ? 'r' : 'n')} setup={setup} career={career} level={level} onFinish={finish} onExit={exitBench}
        onSave={s => setCareer(c => ({ ...c, current: s }))} />
    </main>;
  }

  if (screen === 'result' && result) {
    return <main className="shell aprendiz"><div className="card center">
      <Award size={30} className="gold" /><label>ENTREGUE AO MESTRE</label><h2>{result.title}</h2>
      <p className="desc">{result.sub}</p>
      {result.m && <div className="metrics compact">
        <div><label>SEMELHANÇA</label><strong>{Math.round(result.m.similarity)}%</strong></div>
        <div><label>ACABAMENTO</label><strong>{Math.round(result.m.finish)}%</strong></div>
        <div><label>PRECISÃO</label><strong>{Math.round(result.m.precise)}%</strong></div>
        <div><label>GOLPES</label><strong>{result.m.hits}</strong></div>
      </div>}
      {result.stars > 0 && <Stars n={result.stars} size={22} />}
      <p className="xpGain">+{result.gain} de experiência</p>
      {newTechs.length > 0 && <div className="levelUp"><label>NÍVEL {level} · {levelTitles[level - 1].toUpperCase()}</label>
        {newTechs.map(t => <div key={t.id} className="tech new"><b>O Mestre ensina: {t.name}</b><p>{t.text}</p></div>)}</div>}
      <button className="primary" onClick={() => { setCareer(c => ({ ...c, seenLevel: level })); setScreen('home'); }}>Voltar ao ateliê</button>
    </div></main>;
  }

  // Início
  return <main className="shell aprendiz">
    <section className="intro"><div><label>APRENDIZADO</label><h1>Do bloco ao <em>molde.</em></h1><p>O Mestre ensina o ofício como nos ateliês de verdade: ler a pedra, desbastar, medir e chegar na forma da maquete.</p></div>
      <div className="level"><label>NÍVEL</label><strong>{level} <small>/ 10</small></strong><div className="track"><i style={{ width: lv.frac * 100 + '%' }} /></div><small>{levelTitles[level - 1]} · {career.xp}{lv.next ? ` / ${lv.next}` : ''} XP</small></div>
    </section>
    <div className="apGrid">
      <section className="card"><label>01 / LIÇÕES DO MESTRE</label><h3>{tutorialDone ? 'Tutorial concluído' : 'Comece por aqui'}</h3>
        <div className="lessonList">{lessons.map((l, i) => { const st = career.lessons[l.id]; const locked = i > (lessonIndex === -1 ? lessons.length : lessonIndex); return <button key={l.id} className={'lessonItem ' + (i === lessonIndex ? 'chosen' : '')} disabled={locked} onClick={() => startLesson(l)}>
          <span className="num">{st?.done ? <Check size={14} /> : locked ? <Lock size={13} /> : i + 1}</span>
          <span className="mtxt"><b>{l.title}</b><small>{l.kind === 'listen' ? 'Escutar a pedra' : l.goalText}</small></span>
          {l.graded && st?.done ? <Stars n={st.stars} /> : <small className="xp">+{l.xp} XP</small>}
        </button>; })}</div>
      </section>
      <section className="card"><label>02 / MOLDES DO ATELIÊ</label><h3>Pratique e ganhe experiência</h3>
        {!tutorialDone && <p className="desc">Liberados por nível. Termine as lições para subir mais rápido.</p>}
        <div className="matRow">{materials.map(mt => <button key={mt.id} className={'matChip ' + (materialId === mt.id ? 'chosen' : '')} onClick={() => setMaterialId(mt.id)} title={mt.name}><span className="stone" style={{ background: mt.speckled ? `radial-gradient(circle at 30% 30%, ${mt.color}, ${mt.vein})` : `linear-gradient(135deg, ${mt.color} 55%, ${mt.vein})` }} /><small>{mt.name.replace('Mármore ', '')}</small></button>)}</div>
        <div className="moldeList">{moldes.map(mo => { const locked = mo.level > level; const best = career.works.filter(w => w.moldeId === mo.id).reduce((a, w) => Math.max(a, w.score), 0); return <button key={mo.id} className="moldeItem" disabled={locked} onClick={() => startMolde(mo)}>
          <Maquette moldeId={mo.id} size={44} />
          <span className="mtxt"><b>{mo.name}</b><small>{locked ? `Nível ${mo.level}` : mo.desc}</small></span>
          {locked ? <Lock size={14} /> : best ? <span className="best">{best}<Stars n={stars(best)} size={9} /></span> : <ChevronRight size={14} />}
        </button>; })}</div>
      </section>
      <section className="card"><label>03 / TÉCNICAS</label><h3>O que você já aprendeu</h3>
        {nextTech && <p className="desc">Próxima, no nível {nextTech.level}: <b>{nextTech.name}</b>.</p>}
        <div className="techList">{techniques.map(t => <details key={t.id} className={'tech ' + (t.level <= level ? '' : 'locked')}>
          <summary>{t.level <= level ? <Ruler size={13} /> : <Lock size={13} />} <b>{t.name}</b> <small>nível {t.level}</small></summary>
          {t.level <= level ? <p>{t.text}</p> : <p>Liberada no nível {t.level}.</p>}
        </details>)}</div>
      </section>
      <section className="card"><label>04 / OBRAS DO APRENDIZADO</label><h3>Entregues ao Mestre</h3>
        {career.works.length === 0 ? <p className="desc">Nenhuma obra de molde ainda.</p> : <div className="gallery">{career.works.map(w => { const mt = getStone(w.materialId); return <div key={w.id} className="work"><Maquette moldeId={w.moldeId} size={34} /><span className="mtxt"><b>{w.molde}</b><small>{w.material} · {w.date}</small></span><span className="wgrade"><b>{w.score} pts</b><Stars n={w.stars} size={9} /></span></div>; })}</div>}
      </section>
    </div>
  </main>;
}
