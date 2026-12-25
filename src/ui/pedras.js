// Amostras das pedras desenhadas em canvas (uma plaquinha polida de cada uma), sem imagem para baixar.
import { useMemo } from 'react';

const prontas = new Map();
function semente(s) { let v = s >>> 0; return () => ((v = (v * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function amostraDaPedra(p, lado = 160) {
  const chave = p.id + lado;
  if (prontas.has(chave)) return prontas.get(chave);
  const c = document.createElement('canvas'); c.width = c.height = lado;
  const g = c.getContext('2d');
  const r = semente([...p.id].reduce((a, l) => a * 31 + l.charCodeAt(0), 7));
  g.fillStyle = p.color; g.fillRect(0, 0, lado, lado);
  // Nuvens largas de tom
  for (let i = 0; i < 14; i++) {
    const x = r() * lado, y = r() * lado, raio = lado * (0.18 + r() * 0.35);
    const n = g.createRadialGradient(x, y, 0, x, y, raio);
    n.addColorStop(0, p.vein); n.addColorStop(1, p.vein + '00');
    g.globalAlpha = 0.05 + r() * 0.07; g.fillStyle = n; g.fillRect(0, 0, lado, lado);
  }
  if (p.speckled) {
    for (let i = 0; i < lado * 22; i++) {
      const v = r(); g.fillStyle = v < 0.42 ? '#33312f' : v < 0.72 ? '#e2dfd9' : '#77716b';
      g.globalAlpha = 0.4 + r() * 0.5; const t = 0.6 + r() * 2.2; g.fillRect(r() * lado, r() * lado, t, t * (0.6 + r()));
    }
  } else {
    const veios = Math.round(3 + p.veins * 9), inclina = 0.5 + r() * 0.5;
    for (let i = 0; i < veios; i++) {
      let x = r() * lado * 1.5 - lado * 0.4, y = -6; const forte = r() < 0.3;
      g.strokeStyle = p.vein; g.lineCap = 'round';
      while (y < lado + 6) {
        const nx = x + (r() - 0.5 + inclina * 0.5) * lado * 0.11, ny = y + (0.03 + r() * 0.07) * lado;
        g.globalAlpha = (forte ? 0.4 : 0.14) + r() * p.veins * 0.35; g.lineWidth = (forte ? 1.1 : 0.5) + r() * (forte ? 1.5 : 0.8);
        g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        if (r() < 0.13) { g.lineWidth = 0.5; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + (r() - 0.5) * lado * 0.3, ny + r() * lado * 0.14); g.stroke(); }
        x = nx; y = ny;
      }
    }
  }
  g.globalAlpha = 1;
  // Reflexo da janela na placa polida
  const luz = g.createLinearGradient(0, 0, lado, lado);
  luz.addColorStop(0, `rgba(255,255,255,${0.12 + p.finish * 0.3})`); luz.addColorStop(0.42, 'rgba(255,255,255,0)'); luz.addColorStop(1, 'rgba(30,20,10,.16)');
  g.fillStyle = luz; g.fillRect(0, 0, lado, lado);
  const url = c.toDataURL('image/png');
  prontas.set(chave, url);
  return url;
}
export const usePedra = p => useMemo(() => amostraDaPedra(p), [p]);
