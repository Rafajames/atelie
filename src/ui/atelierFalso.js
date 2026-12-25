// Motor de mentira, com a mesma forma do real (src/atelier/index.js). Só existe para dar para
// testar as telas sem ele: um bloco que cede em direção à forma onde o dedo passa.
import * as THREE from 'three';
import { som } from '../atelier/som.js';
import { getMolde, getStone, profileAt } from '../molde/moldeEngine.js';
import { moldes } from '../molde/moldeData.js';
import { amostraDaPedra } from './pedras.js';

const BUSTO = [[0, 0.78], [0.08, 0.78], [0.12, 0.6], [0.18, 0.92], [0.34, 0.86], [0.44, 0.36], [0.52, 0.34], [0.6, 0.5], [0.76, 0.6], [0.9, 0.5], [0.98, 0.2], [1, 0.05]];
const passo = { ponteiro: [0.2, 0.055, 1], gradina: [0.1, 0.05, 0.55], cinzel: [0.07, 0.04, 0.3], grosa: [0.01, 0.06, 0.12], lixa: [0.004, 0.07, 0] };
const ideais = { ponteiro: 0.7, gradina: 0.55, cinzel: 0.4, grosa: 0.4, lixa: 0.35 };
const lim = (v, a, b) => Math.min(b, Math.max(a, v));

export async function criarAtelier({ canvas, aoEvento }) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const cena = new THREE.Scene();
  const fundo = document.createElement('canvas'); fundo.width = 64; fundo.height = 256;
  const pincel = fundo.getContext('2d'); const gr = pincel.createLinearGradient(0, 0, 64, 256);
  gr.addColorStop(0, '#e9e2d3'); gr.addColorStop(0.55, '#d6cab5'); gr.addColorStop(0.7, '#a98f6c'); gr.addColorStop(1, '#7d6446');
  pincel.fillStyle = gr; pincel.fillRect(0, 0, 64, 256);
  const texFundo = new THREE.CanvasTexture(fundo); texFundo.colorSpace = THREE.SRGBColorSpace; cena.background = texFundo;
  const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 20);
  cena.add(new THREE.HemisphereLight('#fff6e8', '#8d7355', 1.5));
  const sol = new THREE.DirectionalLight('#fff3df', 3.2); sol.position.set(-1.2, 1.7, 0.9); sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -0.6, right: 0.6, top: 0.7, bottom: -0.4, near: 0.5, far: 4 }); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.01; cena.add(sol);
  const contra = new THREE.DirectionalLight('#ffd9a8', 1.1); contra.position.set(1.4, 0.9, -1.1); cena.add(contra);
  const prato = new THREE.Group(); cena.add(prato);
  const madeira = new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: 0.8 });
  const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 64), madeira); disco.position.y = -0.0175; disco.receiveShadow = true; prato.add(disco);
  const mesa = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.8), new THREE.MeshStandardMaterial({ color: '#a27a4c', roughness: 0.85 })); mesa.position.y = -0.07; mesa.receiveShadow = true; cena.add(mesa);

  let geo, malha, base, alvo, k, asp, mat, ses = {}, ferr = 'ponteiro', forca = 0.5, modo = 'esculpir', auto = false, vitrine = false, parado = false, vivo = true;
  let m, etapaAnt = 0, desfazer = [], prontoAvisado = false;
  const ray = new THREE.Raycaster();
  const fantasma = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#a8452e', wireframe: true, transparent: true, opacity: 0.22 })); fantasma.visible = false; prato.add(fantasma);

  function aplicar() {
    const p = geo.attributes.position;
    for (let i = 0; i < k.length; i++) {
      const a = Math.min(1, k[i]), jx = Math.sin(i * 12.9) * 0.004 * asp[i];
      p.setXYZ(i, base[i * 3] + (alvo[i * 3] - base[i * 3]) * a + jx, base[i * 3 + 1] + (alvo[i * 3 + 1] - base[i * 3 + 1]) * a, base[i * 3 + 2] + (alvo[i * 3 + 2] - base[i * 3 + 2]) * a + jx);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  }
  const media = v => v.reduce((a, b) => a + b, 0) / v.length;
  function estado() {
    const mk = media(k), ma = media(asp);
    m.similarity = lim(mk * 100, 0, 100); m.finish = lim((1 - ma) * 100, 0, 100); m.precise = m.hits ? (100 * m.certos) / m.hits : 0;
    m.score = lim(0.6 * m.similarity + 0.32 * m.finish + 0.08 * m.precise - m.chips * 1.5, 0, 100); m.maxExcessMm = (1 - Math.min(...k)) * 70; m.meanExcessMm = (1 - mk) * 40; m.maxOverMm = 0;
    const etapas = [lim(mk / 0.5, 0, 1), lim((mk - 0.5) / 0.3, 0, 1), lim((mk - 0.8) / 0.12, 0, 1), mk < 0.92 ? 0 : lim(1 - ma / 0.4, 0, 1)];
    const etapa = etapas.findIndex(e => e < 0.97), et = etapa < 0 ? 3 : etapa, ideal = lim(ideais[ferr] + (getStone(ses.pedraId).hardness - 3) * 0.07, 0.12, 0.9);
    if (et !== etapaAnt) { etapaAnt = et; aoEvento({ tipo: 'etapa', etapa: et }); }
    aoEvento({ tipo: 'estado', metricas: { ...m }, etapa: et, etapas, faixa: { lo: ideal - 0.1, hi: ideal + 0.1, ideal }, podeDesfazer: desfazer.length > 0 });
    if (etapa < 0 && !prontoAvisado) { prontoAvisado = true; aoEvento({ tipo: 'pronto' }); }
  }
  function golpe(ponto) {
    const [tira, raio, marca] = passo[ferr], lixar = ferr === 'grosa' || ferr === 'lixa';
    const ideal = lim(ideais[ferr] + (getStone(ses.pedraId).hardness - 3) * 0.07, 0.12, 0.9);
    desfazer.push([k.slice(), asp.slice()]); if (desfazer.length > 12) desfazer.shift();
    const p = geo.attributes.position; let q = 0;
    for (let i = 0; i < k.length; i++) {
      const d = Math.hypot(p.getX(i) - ponto.x, p.getY(i) - ponto.y, p.getZ(i) - ponto.z); if (d > raio * 1.6) continue;
      const w = Math.exp(-(d * d) / (raio * raio)); q++;
      k[i] = Math.min(ses.obraId === 'livre' ? 3 : 1, k[i] + tira * w * (0.4 + forca)); asp[i] += (marca - asp[i]) * w * (lixar ? 0.35 : 0.7);
    }
    if (!q) return;
    m.hits++; let resultado = 'preciso', texto = 'Golpe preciso.';
    if (forca < ideal - 0.1) { resultado = 'fraco'; texto = 'Fraco: pouca pedra saiu.'; m.streak = 0; }
    else if (forca > ideal + 0.1) { resultado = Math.random() < 0.3 ? 'lasca' : 'forte'; texto = resultado === 'lasca' ? 'Lascou! Força demais.' : 'Forte demais, mas a pedra aguentou.'; m.streak = 0; if (resultado === 'lasca') { m.chips++; som.lasca(0.5); } }
    else { m.streak++; m.certos++; }
    if (lixar) som.raspar({ ferramenta: ferr, velocidade: 0.7 }); else { som.golpe({ ferramenta: ferr, forca, dureza: getStone(ses.pedraId).hardness, madeira: false }); if (Math.random() < 0.5) setTimeout(() => som.cacoCaindo(Math.random() * 0.6), 260); }
    aplicar(); aoEvento({ tipo: 'golpe', resultado, texto }); estado();
  }
  let toque = null, timer = 0;
  const alvoDo = e => {
    const b = canvas.getBoundingClientRect(); ray.setFromCamera({ x: ((e.clientX - b.left) / b.width) * 2 - 1, y: -((e.clientY - b.top) / b.height) * 2 + 1 }, cam);
    const h = malha && ray.intersectObject(malha)[0]; return h ? malha.worldToLocal(h.point.clone()) : null;
  };
  const baixa = e => {
    if (!malha) return; canvas.setPointerCapture(e.pointerId); const p = modo === 'esculpir' && !vitrine ? alvoDo(e) : null;
    toque = { x: e.clientX, e, esculpe: !!p };
    if (p) { golpe(p); timer = setInterval(() => { const a = alvoDo(toque.e); if (a) golpe(a); }, 210); }
  };
  const move = e => { if (!toque) return; if (!toque.esculpe) prato.rotation.y += (e.clientX - toque.x) * 0.009; toque.x = e.clientX; toque.e = e; };
  const sobe = () => { clearInterval(timer); toque = null; };
  canvas.addEventListener('pointerdown', baixa); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', sobe); canvas.addEventListener('pointercancel', sobe);
  function medir(l = canvas.clientWidth, a = canvas.clientHeight) {
    r.setSize(l, a, false); cam.aspect = l / a; const estreita = Math.max(1, 0.62 / cam.aspect);
    cam.position.set(0, 0.62, 1.3 * estreita); cam.lookAt(0, 0.25, 0); cam.updateProjectionMatrix();
  }
  const olho = new ResizeObserver(() => medir()); olho.observe(canvas); medir();
  let antes = performance.now(), tAuto = 0;
  (function quadro(t) {
    if (!vivo) return; requestAnimationFrame(quadro); const dt = Math.min(0.05, ((t || 0) - antes) / 1000); antes = t || 0; if (parado) return;
    if (vitrine) prato.rotation.y += dt * 0.5;
    if (auto && malha && (tAuto += dt) > 0.3) { tAuto = 0; const i = (Math.random() * k.length) | 0, p = geo.attributes.position; ferr = ['ponteiro', 'gradina', 'cinzel', 'lixa'][etapaAnt]; forca = ideais[ferr]; prato.rotation.y += 0.12; golpe(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i))); }
    r.render(cena, cam);
  })(0);

  return {
    async abrir({ obraId, pedraId, salvo, inicio = 'bloco' }) {
      ses = { obraId, pedraId }; if (malha) { prato.remove(malha); geo.dispose(); mat.dispose(); }
      geo = new THREE.BoxGeometry(0.4, 0.56, 0.4, 34, 48, 34).translate(0, 0.28, 0); const p = geo.attributes.position, n = p.count;
      base = Float32Array.from(p.array); alvo = new Float32Array(n * 3);
      const perfil = moldes.some(x => x.id === obraId) ? getMolde(obraId).profile : BUSTO;
      for (let i = 0; i < n; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = Math.hypot(x, z) || 1e-6, quina = Math.max(Math.abs(x), Math.abs(z)) / 0.2, t = profileAt(perfil, y / 0.56) * 0.2 * quina;
        alvo[i * 3] = (x / q) * t; alvo[i * 3 + 1] = y; alvo[i * 3 + 2] = (z / q) * t;
      }
      const s = salvo ? new Float32Array(salvo.slice(0)) : null, ini = { bloco: [0, 1], roughed: [0.62, 0.9], clawed: [0.85, 0.5], chiseled: [1, 0.22] }[inicio] || [0, 1];
      k = Array.from({ length: n }, (_, i) => s?.[i] ?? ini[0]); asp = Array.from({ length: n }, (_, i) => s?.[n + i] ?? ini[1]);
      m = { hits: s?.[2 * n] || 0, certos: s?.[2 * n + 1] || 0, chips: s?.[2 * n + 2] || 0, cracks: 0, streak: 0 }; desfazer = []; etapaAnt = 0; prontoAvisado = false;
      const tex = new THREE.TextureLoader().load(amostraDaPedra(getStone(pedraId), 512)); tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }); malha = new THREE.Mesh(geo, mat); malha.castShadow = malha.receiveShadow = true; prato.add(malha); aplicar();
      fantasma.geometry.dispose(); fantasma.geometry = geo.clone(); fantasma.geometry.attributes.position.array.set(alvo); prato.rotation.y = -0.5; estado();
    },
    ferramenta(id) { ferr = id; if (malha) estado(); }, forca(v) { forca = v; }, modo(v) { modo = v; }, molde(v) { fantasma.visible = v; }, auto(v) { auto = v; },
    desfazer() { const d = desfazer.pop(); if (d) { [k, asp] = d; aplicar(); estado(); } }, girar(a) { prato.rotation.y += a; }, recentrar() { prato.rotation.y = -0.5; },
    vitrine(v) { vitrine = v; cena.background = v ? new THREE.Color('#2a2622') : texFundo; }, pausar(v) { parado = v; },
    async foto({ largura, altura }) { const pr = r.getPixelRatio(); r.setPixelRatio(1); medir(largura, altura); r.render(cena, cam); const b = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.9)); r.setPixelRatio(pr); medir(); r.render(cena, cam); return b; },
    async exportar() { return Float32Array.from([...k, ...asp, m.hits, m.certos, m.chips]).buffer; },
    destruir() { vivo = false; clearInterval(timer); olho.disconnect(); r.dispose(); },
  };
}
