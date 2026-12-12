import React from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root.jsx';
import './style.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><Root /></React.StrictMode>);

// Versão instalável: o service worker guarda o jogo para abrir offline
// e busca a versão nova sempre que houver internet.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      reg.update();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update(); });
    }).catch(() => {});
  });
}
