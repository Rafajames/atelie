// Foto para compartilhar: a peça na vitrine com uma plaquinha de museu embaixo.
export async function emoldurar(blob, { nome, pedra, nota }) {
  const img = await createImageBitmap(blob);
  try { await Promise.all([document.fonts.load('600 60px Cinzel'), document.fonts.load('500 34px "Alegreya Sans"')]); } catch { /* usa a fonte do sistema */ }
  const L = 1080, A = 1350, c = document.createElement('canvas'); c.width = L; c.height = A;
  const g = c.getContext('2d'), e = Math.max(L / img.width, A / img.height);
  g.drawImage(img, (L - img.width * e) / 2, (A - img.height * e) / 2, img.width * e, img.height * e);
  const x = 60, y = A - 236, l = L - 120, a = 176;
  g.shadowColor = 'rgba(20,14,8,.45)'; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = '#f4efe6'; g.fillRect(x, y, l, a); g.shadowColor = 'transparent';
  g.fillStyle = '#a8452e'; g.fillRect(x, y, 12, a);
  g.fillStyle = '#2b2723'; g.textBaseline = 'alphabetic';
  let t = 58; do { g.font = `600 ${t}px Cinzel, serif`; t -= 2; } while (g.measureText(nome).width > l - 90 && t > 28);
  g.fillText(nome, x + 48, y + 82);
  g.font = '500 34px "Alegreya Sans", sans-serif'; g.fillStyle = '#5f574d'; g.fillText(nota == null ? pedra : `${pedra}, nota ${nota}`, x + 48, y + 134);
  g.textAlign = 'right'; g.font = '600 26px Cinzel, serif'; g.fillStyle = '#a8452e'; g.fillText('Ateliê', x + l - 40, y + 134);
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
