// Foto para compartilhar: a peça na vitrine, num passe-partout de gesso com a legenda embaixo.
export async function emoldurar(blob, { nome, pedra, nota }) {
  const img = await createImageBitmap(blob);
  try { await Promise.all([document.fonts.load('600 60px Cinzel'), document.fonts.load('500 34px "Alegreya Sans"')]); } catch { /* usa a fonte do sistema */ }
  const L = 1080, M = 46, l = L - 2 * M, a = Math.round(l * 1.25), A = M + a + 196, c = document.createElement('canvas'); c.width = L; c.height = A;
  const g = c.getContext('2d'), e = Math.max(l / img.width, a / img.height), sl = l / e, sa = a / e;
  g.fillStyle = '#f4efe6'; g.fillRect(0, 0, L, A);
  g.drawImage(img, (img.width - sl) / 2, (img.height - sa) / 2, sl, sa, M, M, l, a);
  g.strokeStyle = 'rgba(74,58,38,.35)'; g.lineWidth = 2; g.strokeRect(M - 1, M - 1, l + 2, a + 2);
  const y = M + a;
  let t = 58; do { g.font = `600 ${t}px Cinzel, serif`; t -= 2; } while (g.measureText(nome).width > l - 200 && t > 28);
  g.fillStyle = '#2b2723'; g.fillText(nome, M, y + 82);
  const w = Math.min(320, g.measureText(nome).width);
  g.strokeStyle = '#a8452e'; g.lineCap = 'round'; g.lineWidth = 5; g.beginPath(); g.moveTo(M + 3, y + 104); g.bezierCurveTo(M + w * 0.3, y + 97, M + w * 0.6, y + 108, M + w, y + 100); g.stroke();
  g.font = '500 34px "Alegreya Sans", sans-serif'; g.fillStyle = '#574f45'; g.fillText(nota == null ? pedra : `${pedra}, nota ${nota}`, M, y + 152);
  g.textAlign = 'right'; g.font = '600 30px Cinzel, serif'; g.fillStyle = '#a8452e'; g.fillText('Ateliê', L - M, y + 152);
  img.close?.();
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
}

export async function compartilhar(blob, info) {
  const pronta = await emoldurar(blob, info);
  const nomeArq = `atelie-${info.nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'obra'}.jpg`;
  const arq = new File([pronta], nomeArq, { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq], title: info.nome, text: `${info.nome} em ${info.pedra}, esculpida no Ateliê.` }); return 'enviada'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelada'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(pronta); a.download = nomeArq; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'baixada';
}
