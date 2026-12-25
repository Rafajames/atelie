// Desenhos das ferramentas (com a ponta para cima, como ficam no rolo de linho do escultor)
// e pequenos sinais da interface. As cores vêm de degradês declarados uma vez em <Tintas />.

export function Tintas() {
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
    <linearGradient id="t-aco" x1="0" x2="1"><stop offset="0" stopColor="#4a4d50" /><stop offset=".22" stopColor="#8b9094" /><stop offset=".42" stopColor="#dfe3e4" /><stop offset=".6" stopColor="#8e9397" /><stop offset="1" stopColor="#3c3e41" /></linearGradient>
    <linearGradient id="t-fio" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6f8f8" /><stop offset="1" stopColor="#9ea4a7" /></linearGradient>
    <linearGradient id="t-pau" x1="0" x2="1"><stop offset="0" stopColor="#6b4526" /><stop offset=".35" stopColor="#c08f58" /><stop offset=".6" stopColor="#a87443" /><stop offset="1" stopColor="#5a381d" /></linearGradient>
    <linearGradient id="t-lixa" x1="0" x2="1"><stop offset="0" stopColor="#3f4042" /><stop offset=".4" stopColor="#6d6f70" /><stop offset="1" stopColor="#38393a" /></linearGradient>
    <pattern id="t-grao" width="5" height="5" patternUnits="userSpaceOnUse"><rect x=".5" y=".6" width="1" height="1" fill="#fff" opacity=".45" /><rect x="3" y="2" width="1" height="1" fill="#fff" opacity=".28" /><rect x="1.4" y="3.6" width="1" height="1" fill="#000" opacity=".4" /></pattern>
    <pattern id="t-dente" width="4.6" height="4.6" patternUnits="userSpaceOnUse"><path d="M.6 3 L2 .8 L3.2 3Z" fill="#f3f5f5" opacity=".75" /><path d="M.6 3h2.6v.8H.6z" fill="#1f2022" opacity=".55" /></pattern>
  </defs></svg>;
}

const corpo = { stroke: '#2f3032', strokeOpacity: 0.55, strokeWidth: 0.8, strokeLinejoin: 'round' };
const desenhos = {
  ponteiro: <><path d="M17 100V38L24 6l7 32v62Z" fill="url(#t-aco)" {...corpo} /><path d="M24 6l-7 32 7 5Z" fill="#fff" opacity=".42" /><path d="M24 6l7 32-7 5Z" fill="#000" opacity=".22" /></>,
  gradina: <><path d="M18 100V50c0-9-7-12-8-22V13l2.6-6 2.6 6 2.7-6 2.7 6L24 7l3.4 6 2.7-6 2.7 6 2.6-6 2.6 6v15c-1 10-8 13-8 22v50Z" fill="url(#t-aco)" {...corpo} /><path d="M10 27h28" stroke="#fff" strokeOpacity=".35" /></>,
  cinzel: <><path d="M18 100V52c0-10-8-13-8.500-24V9h29v19C38 39 30 42 30 52v48Z" fill="url(#t-aco)" {...corpo} /><path d="M9.500 19V8h29v11Z" fill="url(#t-fio)" /><path d="M9.500 8h29" stroke="#fff" strokeWidth="1.600" /></>,
  grosa: <><path d="M13 78V22c0-10 5-16 11-16s11 6 11 16v56l-5 6v16H18V84Z" fill="url(#t-aco)" {...corpo} /><path d="M14.500 76V22c0-9 4.500-14 9.500-14s9.500 5 9.500 14v54Z" fill="url(#t-dente)" /></>,
  lixa: <><rect x="7" y="20" width="34" height="80" rx="2.500" fill="url(#t-pau)" {...corpo} /><path d="M5.500 14.500c0-2 1.500-3.500 3.500-3.500h30c2 0 3.500 1.500 3.500 3.500V46h-37Z" fill="url(#t-lixa)" {...corpo} /><path d="M5.500 14.500c0-2 1.500-3.500 3.500-3.500h30c2 0 3.500 1.500 3.500 3.500V46h-37Z" fill="url(#t-grao)" /><path d="M8 13.500h32" stroke="#fff" strokeOpacity=".3" /></>,
};
export const FerramentaDesenho = ({ id }) => <svg viewBox="0 0 48 100" className="ferro" aria-hidden="true">{desenhos[id]}</svg>;

// Cabeça da marreta: o cursor do controle de força.
export const Marreta = () => <svg viewBox="0 0 48 30" aria-hidden="true"><path d="M7 5.500C7 4 8 3 9.500 3h29C40 3 41 4 41 5.500v19c0 1.500-1 2.500-2.500 2.500h-29C8 27 7 26 7 24.500Z" fill="url(#t-aco)" stroke="#2f3032" strokeOpacity=".6" /><path d="M7 8H4.500v14H7M41 8h2.500v14H41" fill="#6b6f72" stroke="#2f3032" strokeOpacity=".6" /><circle cx="24" cy="15" r="5.500" fill="url(#t-pau)" stroke="#2f3032" strokeOpacity=".5" /><path d="M21.500 15h5" stroke="#3b2413" strokeWidth="1.200" /></svg>;

// Estrela talhada em facetas, como num baixo-relevo.
export function Estrela({ cheia }) {
  const p = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 9.500 : 22; p.push([24 + r * Math.cos(a), 25 + r * Math.sin(a)]); }
  return <svg viewBox="0 0 48 48" className={'estrela' + (cheia ? ' cheia' : '')} aria-hidden="true">{p.map((v, i) => { const n = p[(i + 1) % 10]; return <path key={i} d={`M24 25L${v[0].toFixed(1)} ${v[1].toFixed(1)}L${n[0].toFixed(1)} ${n[1].toFixed(1)}Z`} className={i % 2 ? 'sombra' : 'luz'} />; })}</svg>;
}
export const Estrelas = ({ n, grande }) => <span className={'estrelas' + (grande ? ' grande' : '')} role="img" aria-label={`${n} de 3 estrelas`}>{[0, 1, 2].map(i => <Estrela key={i} cheia={i < n} />)}</span>;

// Traço de giz sanguíneo embaixo dos títulos.
export const Giz = () => <svg className="giz" viewBox="0 0 160 10" preserveAspectRatio="none" aria-hidden="true"><path d="M2 6.500C28 3 52 7.500 80 5s52-2.500 78 .5" /><path d="M10 8.300c30-2 66 .4 118-1.600" /></svg>;

// Bloco bruto, para o "Bloco livre" e para obras ainda sem miniatura.
export const BlocoDesenho = () => <svg viewBox="0 0 120 150" className="bloco" aria-hidden="true"><path d="M22 38 62 22l38 13-3 92-39 14-35-17Z" fill="#efeae0" /><path d="M22 38 62 22l38 13-40 17Z" fill="#fffdf8" /><path d="M60 52l40-17-3 92-39 14Z" fill="#c9bfae" /><path d="M22 38l38 14-2 89-35-17Z" fill="#e6dfd2" /><path d="M30 60l9 4M33 84l12 5M28 104l8 3M70 64l12-6M76 92l14-6M68 118l10-4" stroke="#a69a86" strokeWidth="1.600" strokeLinecap="round" /></svg>;
