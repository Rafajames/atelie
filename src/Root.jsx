import { useEffect, useState } from 'react';
import { GraduationCap, Hammer } from 'lucide-react';
import App from './App.jsx';
import Aprendizado from './molde/Aprendizado.jsx';

const KEY = 'atelie-aba';

// Duas áreas: o Aprendizado (tutorial com moldes e níveis) e a Oficina livre (o beta de pedra).
// Quem nunca jogou começa pelo Aprendizado.
export default function Root() {
  const [tab, setTab] = useState(() => localStorage.getItem(KEY) || 'aprendizado');
  useEffect(() => { localStorage.setItem(KEY, tab); window.scrollTo(0, 0); }, [tab]);
  return <>
    <nav className="tabs">
      <button className={tab === 'aprendizado' ? 'active' : ''} onClick={() => setTab('aprendizado')}><GraduationCap size={15} /> Aprendizado</button>
      <button className={tab === 'oficina' ? 'active' : ''} onClick={() => setTab('oficina')}><Hammer size={15} /> Oficina livre</button>
    </nav>
    {tab === 'aprendizado' ? <Aprendizado /> : <App />}
  </>;
}
