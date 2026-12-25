// Ateliê: junta pedra, mãos, cenário, partículas, gestos e regras num motor só.
// A interface (React) conversa com ele pelos métodos em português e pelos eventos.
import * as THREE from 'three';
import { Pedra } from './voxels.js';
import { criarMaterialPedra, criarMaterialMolde, APARENCIA } from './pedra.js';
import { Particulas } from './particulas.js';
import { Maos } from './maos.js';
import { Cena } from './cena.js';
import { FERRAMENTAS, faixaForca } from './ferramentas.js';
import { carregarObra } from './carregar.js';
import { arquivo } from '../atualizar.js';
import { materials } from '../data.js';
import { som } from './som.js';

export { som };


const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NOMES = ['desbaste', 'forma', 'detalhe', 'polimento'];
const FIM = 0.90; // a partir daqui o resto da etapa sai sozinho, numa varrida

export async function criarAtelier(op) { const a = new Atelier(op); await a.preparar(); return a; }

class Atelier {
  constructor({ canvas, aoEvento = () => {}, qualidade = 'auto', base = import.meta.env?.BASE_URL ?? './' }) {
    this.canvas = canvas; this.aoEvento = aoEvento; this.base = base; this.qualidade = qualidade;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.dprMax = Math.min(window.devicePixelRatio || 1, 2); this.dpr = this.dprMax;
    if (typeof qualidade === 'number') this.dpr = this.dprMax = qualidade;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#b9ab97');
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 30);
    this.cam = { incl: 0.22, dist: 1.6, y: 0.25 }; this.camAlvo = { ...this.cam };
    this.margensTela = null;
    this.cena = new Cena(r, this.scene, base);
    this.peca = new THREE.Group(); this.cena.giro.add(this.peca);
    this.mat = criarMaterialPedra();
    this.matMolde = criarMaterialMolde();
    this.part = new Particulas(this.scene);
    this.part.aoPousar = s => { const t = performance.now(); if (t - (this._tCaco || 0) > 55) { this._tCaco = t; som.cacoCaindo?.(lim(s / 0.01, 0.1, 1)); } };
    this.maos = new Maos(this.scene);
    this.maos.aoContato = () => this.contato();
    this.maos.descanso = bate => this._descanso(bate);
    this.ang = 0; this.angVel = 0; this.angAlvo = null;
    this.ferr = 'ponteiro'; this.forcaV = 0.65; this.modoV = 'esculpir';
    this.ponteiros = new Map(); this.esculpindo = false; this.mira = null;
    this.raycaster = new THREE.Raycaster();
    this.malhas = [];
    this.tremor = 0; this.guiaAlvo = 0; this.moldeAlvo = 0;
    this.est = null; this.vivo = true; this.pausado = false; this.pronto = false;
    this.tempos = []; this.tUltimo = 0;
    this._gestos();
    this.ro = new ResizeObserver(() => this.tamanho()); this.ro.observe(canvas.parentElement || canvas);
    this.tamanho();
  }

  async preparar() {
    await Promise.all([this.cena.carregar(), this.maos.carregar(arquivo('modelos/maos.glb', this.base))]);
    this.maos.esconder(true); this.maos.escondido = 1;
    this.mat.userData.u.uLuzCor.value.copy(this.cena.chave.color).multiplyScalar(this.cena.chave.intensity / Math.PI);
    this._quadro = t => { if (!this.vivo) return; this._raf = requestAnimationFrame(this._quadro); this.quadro(t); };
    this._raf = requestAnimationFrame(this._quadro);
    if (import.meta.env.DEV) window.atelie = this; // para testar pelo console
  }

  // ---------- peça ----------
  async abrir({ obraId = 'livre', pedraId = 'carrara', salvo = null, nivel = 1, ferramentas = null, inicio = 'bloco', guia = true } = {}) {
    const vez = this._vez = (this._vez || 0) + 1;
    this.pronto = false; this.autoV = false; this.varrendo = null;
    const dados = await carregarObra(obraId, this.base);
    if (vez !== this._vez || !this.vivo) return;
    this.obraId = obraId; this.pedraId = pedraId; this.nivel = nivel; this.permitidas = ferramentas; this.inicio = inicio; this.guia = guia;
    this.dadosPedra = materials.find(m => m.id === pedraId) || materials[0];
    const margens = { ponteiro: FERRAMENTAS.ponteiro.margem, gradina: FERRAMENTAS.gradina.margem };
    this.pedra = new Pedra({ ...dados, margens });
    this.livre = !dados.alvo;
    this.pedra.encher(obraId.length * 3 + pedraId.length);
    const iniciais = { roughed: ['ponteiro'], clawed: ['ponteiro', 'gradina'], chiseled: ['ponteiro', 'gradina', 'cinzel'] }[inicio] || [];
    for (const id of iniciais) { const F = FERRAMENTAS[id]; this.pedra.reduzir({ margem: F.margem, rugosidade: F.rugosidade, freq: F.freq, acab: F.acab }); }
    this.jogo = { hits: 0, precisos: 0, streak: 0, chips: 0, cracks: 0, feitas: [0, 1, 2, 3].map(i => i < iniciais.length), trincas: [], quebrou: false, completo: false };
    if (salvo) {
      try {
        const cab = new DataView(salvo); const n = cab.getUint32(0, true);
        const j = JSON.parse(new TextDecoder().decode(new Uint8Array(salvo, 4, n)));
        if (this.pedra.importar(salvo.slice(4 + n))) { Object.assign(this.jogo, j.jogo); this.ang = j.ang || 0; }
      } catch (e) { console.warn('Peça salva não abriu:', e); }
    } else this.ang = 0;
    this.mat.userData.vestir(pedraId);
    this.part.cor((APARENCIA[pedraId] || APARENCIA.carrara).po); this.part.limpar();
    this._trincas();
    this._novasMalhas();
    this._limparMolde();
    const { nx, ny, nz, h } = this.pedra;
    this.dim = { w: (nx - 4) * h, a: (ny - 4) * h, p: (nz - 4) * h };
    this.recentrar(true);
    this.maos.esconder(false); this.maos.repousar();
    this.ferramenta(this.permitidas && !this.permitidas.includes(this.ferr) ? this.permitidas[0] : this.ferr);
    this.pronto = true;
    this._medir(true);
  }

  _novasMalhas() {
    for (const m of this.malhas) { this.peca.remove(m); m.geometry.dispose(); }
    this.malhas = this.pedra.blocos.map(b => {
      const g = new THREE.BufferGeometry();
      const m = new THREE.Mesh(g, this.mat);
      m.castShadow = m.receiveShadow = true; m.visible = false; m.matrixAutoUpdate = false;
      const c = this.pedra.paraMetros((b.i + 0.5) * 24, (b.j + 0.5) * 24, (b.k + 0.5) * 24);
      g.boundingSphere = new THREE.Sphere(V(...c), 24 * this.pedra.h * 0.95);
      this.peca.add(m); return m;
    });
    this.malhar(1e9);
  }
  // Refaz as malhas marcadas; as próximas ficam para os quadros seguintes.
  malhar(orcamento = 7) {
    const t0 = performance.now(); let fez = 0, atrasada = -1;
    for (let q = 0; q < this.pedra.blocos.length; q++) {
      const b = this.pedra.blocos[q];
      if (b.sujo) { if (performance.now() - t0 > orcamento && fez > 0) continue; this._subir(b, this.malhas[q]); b.sujo = b.tarde = false; fez++; }
      else if (b.tarde && atrasada < 0) atrasada = q;
    }
    if (!fez && atrasada >= 0) { const b = this.pedra.blocos[atrasada]; this._subir(b, this.malhas[atrasada]); b.tarde = false; fez++; }
    if (fez) this._estatVelha = true;
    return fez;
  }
  _subir(b, m) {
    const r = this.pedra.malhar(b), g = m.geometry;
    m.visible = r.ni > 0;
    if (!r.ni) return;
    const at = g.attributes.position;
    if (!at || at.count < r.nv || g.index.count < r.ni) {
      const cv = Math.ceil(r.nv * 1.25) + 64, ci = Math.ceil(r.ni * 1.25) + 192;
      const bs = g.boundingSphere;
      const n = new THREE.BufferGeometry(); n.boundingSphere = bs;
      n.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cv * 3), 3).setUsage(THREE.DynamicDrawUsage));
      n.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(cv * 4), 4, true).setUsage(THREE.DynamicDrawUsage));
      n.setAttribute('dados', new THREE.BufferAttribute(new Uint8Array(cv * 4), 4, true).setUsage(THREE.DynamicDrawUsage));
      n.setIndex(new THREE.BufferAttribute(new Uint16Array(ci), 1).setUsage(THREE.DynamicDrawUsage));
      g.dispose(); m.geometry = n;
    }
    const q = m.geometry, sub = (a, dados, n) => { a.array.set(dados.subarray(0, n)); a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
    sub(q.attributes.position, r.pos, r.nv * 3); sub(q.attributes.normal, r.nor, r.nv * 4); sub(q.attributes.dados, r.dad, r.nv * 4); sub(q.index, r.ind, r.ni);
    q.setDrawRange(0, r.ni);
  }

  // ---------- controles ----------
  ferramenta(id) {
    if (!FERRAMENTAS[id]) return;
    this.ferr = id; this.maos.ferramenta(id); this.semEfeito = 0;
    const F = FERRAMENTAS[id];
    this.mat.userData.u.uGuia.value.y = F.bate ? F.margem : 0;
    this._emitirEstado();
  }
  forca(v) { this.forcaV = lim(v, 0.03, 1); }
  modo(m) { this.modoV = m; if (m === 'girar') this._parar(); }
  molde(liga) { this.moldeAlvo = liga ? 1 : 0; if (liga) this._criarMolde(); }
  guiaVisivel(liga) { this.guia = liga; }
  auto(liga) { this.autoV = !!liga; if (!liga) { this.maos.soltar(); this.maos.repousar(); this.mira = null; this._autoAlvo = null; } }
  desfazer() { if (!this.pedra?.desfazer()) return false; som.clique?.(); this._medirLogo(); return true; }
  girar(rad) { this.angAlvo = (this.angAlvo ?? this.ang) + rad; }
  pausar(p) { this.pausado = p; }
  margens(m) { this.margensTela = m; this.tamanho(); }
  recentrar(ja = false) {
    const a = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight) || 0.5;
    const d = this.dim || { w: 0.4, a: 0.56, p: 0.4 };
    const vf = Math.tan((this.camera.fov * Math.PI) / 360);
    const util = this.margensTela ? 1 - (this.margensTela.topo + this.margensTela.base) / Math.max(1, this.canvas.clientHeight) : a < 0.8 ? 0.62 : 0.72;
    const fw = (d.w * 0.5 * 1.38) / (vf * a) + d.p * 0.35, fh = (d.a * 0.5 * 1.18) / (vf * Math.max(0.4, util)) + d.p * 0.35;
    Object.assign(this.camAlvo, { incl: 0.20, dist: lim(Math.max(fw, fh), 0.8, 2.6), y: d.a * 0.5 });
    this.distBase = this.camAlvo.dist;
    if (ja) Object.assign(this.cam, this.camAlvo);
  }
  vitrine(liga) {
    this.emVitrine = liga; this._parar(); this.maos.esconder(liga); this.cena.vitrine(liga);
    if (liga) {
      if (!this.livre) { this.ang = -0.5; this.angVel = 0; this.angAlvo = null; } // a obra aparece de frente e só depois começa a girar
      this.part.limpar(); this.recentrar(); this.camAlvo.incl = 0.10; this.camAlvo.dist = this.distBase * 0.98; this.autoV = false; this.moldeAlvo = 0;
    } else this.recentrar();
  }
  async foto({ largura = 1080, altura = 1350, tipo = 'image/jpeg', q = 0.92 } = {}) {
    const r = this.renderer, tam = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio();
    const vis = [this.maos.esq.visible, this.maos.dir.visible, this.part.po.visible];
    this.maos.esq.visible = this.maos.dir.visible = this.part.po.visible = false;
    const cam = this.camera.clone(); cam.clearViewOffset(); cam.aspect = largura / altura; cam.fov = 32;
    const d = this.dim, vf = Math.tan((cam.fov * Math.PI) / 360);
    const dist = Math.max((d.w * 0.5 * 1.42) / (vf * cam.aspect), (d.a * 0.5 * 1.38) / vf) + d.p * 0.3;
    cam.position.set(0, d.a * 0.48 + dist * 0.10, dist); cam.lookAt(0, d.a * 0.48, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const guia = this.mat.userData.u.uGuia.value.x; this.mat.userData.u.uGuia.value.x = 0;
    this._luzVista(cam);
    this.cena.fundo.position.copy(cam.position);
    r.setPixelRatio(1); r.setSize(largura, altura, false); r.render(this.scene, cam);
    const blob = await new Promise(ok => this.canvas.toBlob(ok, tipo, q));
    this.mat.userData.u.uGuia.value.x = guia;
    [this.maos.esq.visible, this.maos.dir.visible, this.part.po.visible] = vis;
    r.setPixelRatio(pr); r.setSize(tam.x, tam.y, false); this.tamanho();
    return blob;
  }
  async exportar() {
    const j = new TextEncoder().encode(JSON.stringify({ v: 1, obraId: this.obraId, pedraId: this.pedraId, ang: this.ang, jogo: this.jogo }));
    const c = this.pedra.exportar(), out = new Uint8Array(4 + j.length + c.byteLength);
    new DataView(out.buffer).setUint32(0, j.length, true); out.set(j, 4); out.set(new Uint8Array(c), 4 + j.length);
    return out.buffer;
  }
  destruir() { this.vivo = false; cancelAnimationFrame(this._raf); this.ro.disconnect(); this._soltarGestos?.(); som.pararRaspar?.(); this.renderer.dispose(); }

  // ---------- molde (a obra em giz, vista através do bloco) ----------
  _criarMolde() {
    if (this.grupoMolde || this.livre || !this.pedra) return;
    const { nx, ny, nz, h, alvo } = this.pedra;
    const p = new Pedra({ nx, ny, nz, h }); p.margens = this.pedra.margens;
    for (let i = 0; i < alvo.length; i++) p.d[i] = alvo[i] / 16;
    const g = this.grupoMolde = new THREE.Group();
    for (const b of p.blocos) {
      const r = p.malhar(b); if (!r.ni) continue;
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.BufferAttribute(r.pos.slice(0, r.nv * 3), 3)); q.setAttribute('normal', new THREE.BufferAttribute(r.nor.slice(0, r.nv * 4), 4, true)); q.setIndex(new THREE.BufferAttribute(r.ind.slice(0, r.ni), 1));
      const m = new THREE.Mesh(q, this.matMolde); m.renderOrder = 4; g.add(m);
    }
    this.peca.add(g);
  }
  _limparMolde() { if (this.grupoMolde) { this.peca.remove(this.grupoMolde); this.grupoMolde.traverse(m => m.geometry?.dispose()); this.grupoMolde = null; } if (this.moldeAlvo) this._criarMolde(); }
  _trincas() {
    const u = this.mat.userData.u;
    for (let i = 0; i < 3; i++) { const t = this.jogo.trincas[i]; if (t) { u.uTrinca.value[i].set(...t.o, t.r); u.uTrincaN.value[i].set(...t.n); } else u.uTrinca.value[i].set(0, 0, 0, 0); }
  }

  // ---------- gestos ----------
  _gestos() {
    const c = this.canvas; c.style.touchAction = 'none';
    const pos = e => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, tipo: e.pointerType }; };
    const desce = e => {
      if (!this.pronto || e.button > 0) return;
      try { c.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ }
      const p = pos(e); this.ponteiros.set(e.pointerId, { ...p, x0: p.x, y0: p.y });
      if (this.ponteiros.size === 1) {
        const podeEsculpir = this.modoV === 'esculpir' && !this.emVitrine && !this.autoV && !this.jogo?.quebrou && !this.varrendo;
        const h = podeEsculpir ? this._mirarTela(p) : null;
        if (h) { this.esculpindo = true; this.dedo = p; this.pedra.iniciarTraco(); this.ultimoEsfrego = 0; this._iniciarTrabalho(); }
        else { this.girando = true; this.angVel = 0; this.angAlvo = null; }
      } else if (this.ponteiros.size === 2) { this._parar(); this.girando = false; this.pinca = this._pinca(); }
    };
    const move = e => {
      const a = this.ponteiros.get(e.pointerId);
      const p = pos(e);
      if (!a) { this.sobre = e.pointerType === 'mouse' ? p : null; return; }
      const dx = p.x - a.x, dy = p.y - a.y; a.x = p.x; a.y = p.y;
      if (this.ponteiros.size >= 2 && this.pinca) {
        const n = this._pinca(), o = this.pinca;
        this.camAlvo.dist = lim(this.camAlvo.dist * (o.d / Math.max(20, n.d)), 0.55, 2.7);
        this._rodar((n.x - o.x) * 0.9); this.camAlvo.incl = lim(this.camAlvo.incl + (n.y - o.y) * 0.0032, -0.08, 1.0);
        const vf = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camAlvo.dist) / this.canvas.clientHeight;
        if (o.d !== n.d) { const foco = (this.canvas.clientHeight * 0.45 - n.y) * vf; this.camAlvo.y = lim(this.camAlvo.y + foco * lim((n.d / Math.max(20, o.d) - 1) * 1.1, -0.2, 0.2), 0.04, (this.dim?.a || 0.5) * 0.95); }
        this.pinca = n; return;
      }
      if (this.esculpindo) this.dedo = p;
      else if (this.girando) { this._rodar(dx); this.camAlvo.incl = lim(this.camAlvo.incl + dy * 0.0042, -0.08, 1.0); }
    };
    const sobe = e => {
      this.ponteiros.delete(e.pointerId);
      if (this.ponteiros.size < 2) this.pinca = null;
      if (this.ponteiros.size === 0) { this.girando = false; if (this.esculpindo) this._parar(true); }
    };
    const roda = e => { e.preventDefault(); this.camAlvo.dist = lim(this.camAlvo.dist * Math.exp(e.deltaY * 0.0011), 0.55, 2.7); };
    const nao = e => e.preventDefault();
    c.addEventListener('pointerdown', desce); c.addEventListener('pointermove', move); c.addEventListener('pointerup', sobe); c.addEventListener('pointercancel', sobe);
    c.addEventListener('wheel', roda, { passive: false }); c.addEventListener('contextmenu', nao);
    this._soltarGestos = () => { c.removeEventListener('pointerdown', desce); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', sobe); c.removeEventListener('pointercancel', sobe); c.removeEventListener('wheel', roda); c.removeEventListener('contextmenu', nao); };
  }
  _pinca() { const [a, b] = [...this.ponteiros.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; }
  _rodar(px) { const k = 4.4 / Math.max(280, Math.min(this.canvas.clientWidth, 900)); this.ang += px * k; this.angVel = px * k * 60; this._girou = true; }
  _parar(repousa) {
    this.esculpindo = false; this.maos.soltar(); this.maos.esfregando = 0; som.pararRaspar?.();
    if (repousa) this._tRepouso = performance.now() + 900; else if (this.pronto) this.maos.repousar();
    this.mira = null;
  }

  // Ponto do mundo onde a cabeça do cinzel (ou a lixa) descansa, medido na tela.
  _descanso(bate) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, m = this.margensTela || { topo: 60, base: 150, esq: 0, dir: 0 };
    if (!w || !h) return null;
    const em = w / h < 0.8, livre = w - (m.esq || 0) - (m.dir || 0);
    const x = (m.esq || 0) + livre * (bate ? (em ? 0.25 : 0.40) : 0.72), y = h - Math.max(m.base || 0, 20) - (bate ? (em ? 34 : 70) : 30);
    this.raycaster.setFromCamera({ x: (x / w) * 2 - 1, y: -(y / h) * 2 + 1 }, this.camera);
    const o = this.raycaster.ray.origin, d = this.raycaster.ray.direction, t = (0.44 - o.z) / d.z;
    return t > 0 && t < 4 ? V(o.x + d.x * t, o.y + d.y * t, 0.44) : null;
  }

  // Ponto da pedra sob o dedo. No toque, o golpe sai um pouco acima do dedo para dar para ver.
  _mirarTela(p) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const sobe = p.tipo === 'touch' ? 20 : 0;
    const tenta = dy => {
      this.raycaster.setFromCamera({ x: (p.x / w) * 2 - 1, y: -((p.y - dy) / h) * 2 + 1 }, this.camera);
      return this._raioMundo(this.raycaster.ray);
    };
    return tenta(sobe) || (sobe ? tenta(0) : null);
  }
  _raioMundo(ray) {
    if (!this.pedra) return null;
    const c = Math.cos(-this.ang), s = Math.sin(-this.ang), R = v => [v.x * c + v.z * s, v.y, -v.x * s + v.z * c];
    const h = this.pedra.raio(...R(ray.origin), ...R(ray.direction));
    if (!h) return null;
    return this._paraMundo(h);
  }
  _paraMundo(h) {
    const c = Math.cos(this.ang), s = Math.sin(this.ang), W = v => V(v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c);
    h.pm = W(h.p); h.nm = W(h.nl); return h;
  }

  _iniciarTrabalho() { this._tRepouso = 0; this.mira = this._mirarTela(this.dedo); if (this.mira) this._apontar(this.mira); }
  _apontar(h) {
    this.maos.mirar(h.pm, h.nm);
    const F = FERRAMENTAS[this.ferr];
    if (F.bate) { const T = F.ritmo * (0.82 + 0.42 * this.forcaV); if (this.maos.segurando) this.maos.ajustar(T, this.forcaV); else this.maos.comecar(T, this.forcaV); }
  }

  get faixa() { return faixaForca(this.ferr, this.dadosPedra || materials[0], this.nivel || 1); }

  // O martelo encostou no cinzel: é aqui que a pedra sai.
  contato() {
    if (!this.pronto) return;
    if (this.esculpindo && this.dedo) { const h = this._mirarTela(this.dedo); if (h) this.mira = h; }
    const h = this.mira; if (!h) return;
    const F = FERRAMENTAS[this.ferr], P = this.dadosPedra, fx = this.faixa, J = this.jogo;
    const forca = lim(this.forcaV + (Math.random() - 0.5) * 0.03, 0.02, 1);
    let mul = 1, tipo = 'preciso';
    if (forca < fx.lo - 0.01) { mul = lim(0.3 + 0.6 * (forca / fx.lo), 0.25, 0.9); tipo = 'fraco'; }
    else if (forca > fx.hi + 0.01) { mul = 1.12 + (forca - fx.hi) * 0.5; tipo = 'forte'; }
    const dureza = Math.pow(3 / P.hardness, 0.42);
    const sobra = this.pedra.amostraAlvo(...h.g);
    // direção do corte no espaço da peça
    const c = Math.cos(-this.ang), s = Math.sin(-this.ang), cw = this.maos.corte;
    let t = [cw.x * c + cw.z * s, cw.y, -cw.x * s + cw.z * c];
    const nl = h.nl, dt = t[0] * nl[0] + t[1] * nl[1] + t[2] * nl[2];
    t = t.map((v, i) => v - nl[i] * dt); const m = Math.hypot(...t) || 1; t = t.map(v => v / m);
    const forma = F.forma(forca); forma.fundo *= mul * dureza;
    // golpe perto da base não pode roer o prato
    const r = this.pedra.golpe({ c: h.g, n: nl, t, forma, margem: this.livre ? 0 : F.margem, rugosidade: this.livre ? 0 : F.rugosidade, freq: F.freq, acab: F.acab });
    J.hits++;
    if (tipo === 'preciso') { J.precisos++; if (!this.autoV) J.streak++; } else J.streak = 0;
    let texto = '', lascou = 0;
    const noLimite = !this.livre && r.tirou < 12 && r.alisou < 40;
    if (tipo === 'forte') {
      const exc = forca - fx.hi;
      const risco = lim((exc / 0.30) * (0.35 + P.fragility) * 0.34, 0.015, 0.45);
      const perto = this.livre ? 0.5 : sobra < F.margem + 3.2 ? 1 : 0;
      if (Math.random() < risco * perto) {
        const inv = this.livre ? 0 : F.margem + 1.4 + Math.random() * 2.2;
        const R = 3.6 + Math.random() * 3.4 + exc * 6;
        const jit = () => (Math.random() - 0.5) * 3.5;
        const l = this.pedra.golpe({ c: [h.g[0] + jit(), h.g[1] + jit(), h.g[2] + jit()], n: nl, t, forma: { ru: R * 1.3, rv: R, rw: R * 0.7, fundo: R * 0.55, ruido: 1.2, freq: 0.4 }, margem: 0, invadir: inv, acab: 22 });
        lascou = l.tirou;
        if (l.passou > 10 || this.livre) {
          J.chips++; tipo = 'lasca'; texto = 'Lascou! Força demais para esta ferramenta.';
          if (!this.livre && exc > 0.14 && Math.random() < 0.16 + P.fragility * 0.35) {
            J.cracks++; tipo = 'trinca';
            const n = V(Math.random() - 0.5, (Math.random() - 0.5) * 0.7, Math.random() - 0.5).normalize();
            J.trincas.push({ o: h.p, n: n.toArray(), r: 0.13 + Math.random() * 0.12 }); this._trincas();
            texto = J.cracks >= 3 ? 'A pedra não aguentou.' : `Trincou! ${J.cracks} de 3 trincas.`;
            if (J.cracks >= 3) { J.quebrou = true; this._parar(true); setTimeout(() => this.aoEvento({ tipo: 'quebrou' }), 650); }
          }
        }
      }
    }
    if (!texto && r.passou > 30) { tipo = 'passou'; texto = 'Passou do molde. Vá mais leve aqui.'; }
    if (noLimite && tipo !== 'lasca' && tipo !== 'trinca') {
      this.semEfeito = (this.semEfeito || 0) + 1;
      if (this.semEfeito >= 4) { this.semEfeito = 0; tipo = 'errada'; texto = this._dicaLimite(); }
    } else if (r.tirou > 12) this.semEfeito = 0;
    // sensação: cacos, pó, som, tremor e vibração na medida do que saiu
    const vol = Math.min(1, (r.tirou + lascou) / 900);
    const nm = h.nm, pm = h.pm;
    const q = Math.round(F.cacos[0] * (0.35 + 1.7 * vol) * (0.6 + 0.8 * forca)) + (lascou ? 7 : 0);
    if (r.tirou > 4) this.part.estourar(pm, nm, q, F.cacos[1] * (0.7 + 0.8 * vol), 0.75 + 0.75 * forca);
    this.part.poeira(pm, nm, 2 + Math.round(3 * vol), 0.035 + 0.05 * vol, 0.13 + 0.20 * vol);
    this.tremor = Math.max(this.tremor, 0.25 * forca + (lascou ? 0.9 : 0));
    som.golpe?.({ ferramenta: this.ferr, forca, dureza: P.hardness, madeira: F.madeira });
    if (tipo === 'lasca') som.lasca?.(0.8); if (tipo === 'trinca') som.trinca?.();
    const vib = tipo === 'trinca' ? [60, 35, 90] : tipo === 'lasca' ? [35, 25, 45] : Math.round(5 + 13 * forca);
    try { navigator.vibrate?.(vib); } catch { /* sem vibração */ }
    this._medirLogo();
    this.aoEvento({ tipo: 'golpe', resultado: tipo, texto, forca });
  }
  _dicaLimite() {
    const e = this.etapaAtual(), prox = ['ponteiro', 'gradina', 'cinzel', 'grosa'][e], F = FERRAMENTAS[this.ferr];
    if (prox && prox !== this.ferr && (!this.permitidas || this.permitidas.includes(prox))) return `Aqui o ${F.nome.toLowerCase()} já fez a parte dele. Troque para ${prox === 'cinzel' || prox === 'ponteiro' ? 'o' : 'a'} ${prox}.`.replace('o gradina', 'a gradina');
    return 'Aqui já está pronto para esta ferramenta. Gire a peça e procure o giz vermelho.';
  }

  // Grosa e lixa trabalham enquanto o dedo anda na pedra.
  _esfregar(dt) {
    const h = this.mira; const F = FERRAMENTAS[this.ferr]; if (!h) return;
    this.maos.esfregando += (1 - this.maos.esfregando) * (1 - Math.exp(-dt * 10));
    this.ultimoEsfrego += dt; if (this.ultimoEsfrego < 0.045) return;
    const passo = this.ultimoEsfrego; this.ultimoEsfrego = 0;
    const fx = this.faixa, fo = this.forcaV, J = this.jogo;
    const ef = fo < fx.lo ? 0.45 + 0.5 * (fo / fx.lo) : fo <= fx.hi ? 1 : 1.05;
    const sobra = this.livre ? 0 : this.pedra.amostraAlvo(...h.g);
    const dureza = Math.pow(3 / this.dadosPedra.hardness, 0.35);
    const k = passo * 22 * ef * dureza;
    const r = this.pedra.esfregar({ c: h.g, raio: F.raio * (0.85 + 0.3 * fo), taxa: F.taxa * k, acab: { minimo: F.minimo }, ate: F.ate, desgaste: F.desgaste * k, alisar: F.alisar * (this.livre ? 1 : 0.6) });
    if (Math.random() < 0.5) this.part.poeira(h.pm, h.nm, 1, 0.035, 0.07 + 0.05 * fo, 0.12);
    som.raspar?.({ ferramenta: this.ferr, velocidade: 0.4 + 0.6 * fo });
    J.toques = (J.toques || 0) + passo;
    if (J.toques > 0.5) { J.toques = 0; J.hits++; if (fo >= fx.lo - 0.02 && fo <= fx.hi + 0.02) { J.precisos++; if (!this.autoV) J.streak++; } else J.streak = 0; }
    const agora = performance.now();
    if (agora - (this._tErr || 0) > 2600) {
      if (!this.livre && sobra > 2.4) { this._tErr = agora; this.aoEvento({ tipo: 'golpe', resultado: 'errada', texto: 'Ainda tem pedra sobrando aqui. Volte ao cinzel antes de alisar.' }); }
      else if (r.marca > 60 && r.marca > r.alisou) { this._tErr = agora; this.aoEvento({ tipo: 'golpe', resultado: 'errada', texto: 'Ainda tem marca de ferramenta aqui. Passe a grosa antes da lixa.' }); }
    }
    this._medirLogo();
  }

  // ---------- progresso ----------
  etapas() {
    const p = this.pedra; if (!p || this.livre) return null;
    const e = [0, 1, 2].map(i => (this.jogo.feitas[i] ? 1 : p.total[i] ? 1 - p.resta[i] / p.total[i] : 1));
    e[3] = this.jogo.feitas[3] ? 1 : this.est ? lim(this.est.polido / 0.86, 0, 1) : 0;
    return e;
  }
  etapaAtual() { const e = this.etapas(); if (!e) return 0; const i = e.findIndex((v, k) => !this.jogo.feitas[k]); return i < 0 ? 3 : i; }
  _medirLogo() { this._estatVelha = true; }
  _medir(forcar) {
    const agora = performance.now();
    if (!forcar && (!this._estatVelha || agora - (this._tMed || 0) < 220)) return;
    this._estatVelha = false; this._tMed = agora;
    this.est = this.pedra.retrato();
    if (!this.livre && !this.varrendo) {
      const e = this.etapas(), J = this.jogo;
      for (let i = 0; i < 3; i++) {
        if (J.feitas[i]) continue;
        if (e[i] >= FIM) { this._varrer(i); break; }
        break;
      }
      if (J.feitas[2] && !J.feitas[3] && e[3] >= 0.93) this._varrer(3);
    }
    this._emitirEstado();
  }
  metricas() {
    const s = this.est, J = this.jogo; if (!s) return null;
    const similarity = this.livre ? 0 : lim(100 * (1 - s.erro), 0, 100);
    const finish = lim(100 * lim((s.acab - 0.04) * 1.18 - (s.acab < 0.5 ? 0 : 0.0), 0, 1), 0, 100);
    const precise = J.hits ? (100 * J.precisos) / J.hits : 0;
    const score = lim(0.6 * similarity + 0.32 * finish + 0.08 * precise - J.chips * 1.2 - J.cracks * 4, 0, 100);
    return { similarity, finish, precise, score, maxExcessMm: s.maxExcessMm, meanExcessMm: s.meanExcessMm, maxOverMm: s.maxOverMm, hits: J.hits, chips: J.chips, cracks: J.cracks, streak: J.streak };
  }
  _emitirEstado() {
    if (!this.pronto || !this.est) return;
    const m = this.metricas(); if (!m) return;
    const e = this.etapaAtual();
    this.aoEvento({ tipo: 'estado', metricas: m, etapa: e, etapas: this.etapas(), faixa: this.faixa, podeDesfazer: this.pedra.podeDesfazer, ferramenta: this.ferr, sugerida: this.sugerida(), livre: this.livre });
  }
  sugerida() {
    if (this.livre) return null;
    const e = this.etapaAtual();
    if (e < 3) return ['ponteiro', 'gradina', 'cinzel'][e];
    return this.est && this.est.acab > 0.64 ? 'lixa' : 'grosa';
  }
  // Fim de etapa: o que sobrou cai sozinho, de cima para baixo.
  _varrer(i) {
    this.varrendo = { i, j: this.pedra.ny, t: 0 }; this.esculpindo = false; this.maos.soltar(); this.maos.esfregando = 0; som.pararRaspar?.(); this._tRepouso = performance.now() + 500;
  }
  _passoVarrer(dt) {
    const w = this.varrendo, p = this.pedra; const passo = Math.max(3, Math.round(p.ny * dt / 0.85));
    const j1 = w.j, j0 = Math.max(0, w.j - passo);
    let tirou = 0;
    if (w.i < 3) { const F = FERRAMENTAS[['ponteiro', 'gradina', 'cinzel'][w.i]]; tirou = p.reduzir({ margem: F.margem, rugosidade: F.rugosidade, freq: F.freq, acab: F.acab, j0, j1 }); }
    else { const { nx, nz, ny } = p; for (let k = 0; k < nz; k++) for (let j = j0; j < j1; j++) { const o = nx * (j + ny * k); for (let i = 0; i < nx; i++) if (p.d[o + i] > -3 && p.d[o + i] < 3) p.f[o + i] = 255; } p.sujarCaixa(0, j0 - 2, 0, nx, j1 + 2, nz); }
    const y = (j0 - 2) * p.h;
    if (w.i < 3) for (let q = 0; q < 3; q++) { const a = Math.random() * 6.28, R = this.dim.w * 0.36; const pt = V(Math.cos(a) * R, Math.max(0.01, y), Math.sin(a) * R), n = V(Math.cos(a), 0.2, Math.sin(a)); this.part.estourar(pt, n, tirou > 40 ? 3 : 1, 0.006, 0.6); this.part.poeira(pt, n, 1, 0.07, 0.16); }
    w.j = j0;
    if (j0 <= 0) {
      this.jogo.feitas[w.i] = true; for (let q = 0; q < w.i; q++) this.jogo.feitas[q] = true;
      p.pilha = []; this.varrendo = null; this._estatVelha = true;
      som.conquista?.(); try { navigator.vibrate?.([20, 40, 30]); } catch { /* */ }
      this.malhar(1e9); this._medir(true);
      this.aoEvento({ tipo: 'etapa', etapa: w.i, nome: NOMES[w.i] });
      if (w.i === 3 && !this.jogo.completo) { this.jogo.completo = true; this.autoV = false; setTimeout(() => this.aoEvento({ tipo: 'pronto' }), 500); }
    }
  }

  // ---------- artesão automático ----------
  _artesao(dt) {
    if (this.jogo.quebrou || this.jogo.completo || this.varrendo || this.livre) { this.maos.soltar(); return; }
    const sug = this.sugerida();
    if (sug && sug !== this.ferr && (!this.permitidas || this.permitidas.includes(sug))) { this.maos.soltar(); this.ferramenta(sug); this.aoEvento({ tipo: 'ferramenta', ferramenta: sug }); }
    const F = FERRAMENTAS[this.ferr], fx = this.faixa;
    // o artesão é bom, mas a mão só firma com o nível de quem comanda a oficina
    this.forcaV += (lim(fx.ideal + (this._mao || 0), 0.05, 1) - this.forcaV) * Math.min(1, dt * 14);
    this._tAuto = (this._tAuto || 0) - dt;
    if (this._tAuto <= 0 || !this._autoAlvo) {
      this._tAuto = F.bate ? F.ritmo * 1.0 : 0.16;
      this._mao = (Math.random() + Math.random() + Math.random() - 1.5) * lim(0.23 - 0.02 * (this.nivel || 1), 0.05, 0.21);
      const a = this._procurar(F);
      if (a?.g) { this._autoAlvo = a; this._vazio = 0; }
      else if (a) { // o que falta está do outro lado: gira a peça até lá
        this._autoAlvo = null; this.maos.esfregando *= 0.5;
        let d = -a.az - this.ang; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
        this.angAlvo = this.ang + d; this.camAlvo.incl = a.incl; this._tAuto = 0.35 + Math.abs(d) * 0.16;
      } else { this._autoAlvo = null; this._vazio = (this._vazio || 0) + 1; if (this._vazio > 6) { this._vazio = 0; this._varrerSobra(); } }
    }
    if (this._autoAlvo) {
      const h = this._paraMundo(this._autoAlvo);
      if (h.nm.dot(this._dirCam(h.pm)) < 0.02) { this._autoAlvo = null; return; }
      this.mira = h; this._apontar(h);
      if (!F.bate) this._esfregar(dt);
    }
  }
  _dirCam(p) { return (this._dc = this._dc || V(0, 0, 0)).copy(this.camera.position).sub(p).normalize(); }
  // Procura na malha onde esta ferramenta ainda tem serviço. Devolve um ponto à
  // vista, ou o ângulo do lado que mais precisa de trabalho.
  _procurar(F) {
    const p = this.pedra, c = Math.cos(this.ang), s = Math.sin(this.ang), ult = this._autoAlvo;
    let melhor = null, nota = 0, frente = 0;
    const cp = this.camera.position, cx = cp.x * c - cp.z * s, cz = cp.x * s + cp.z * c, cy = cp.y;
    const vis = this.malhas.filter(m => m.visible && m.geometry.attributes.position);
    const setor = new Float32Array(16), alto = new Float32Array(16), baixo = new Float32Array(16);
    for (let q = 0; q < 640; q++) {
      const g = vis[(Math.random() * vis.length) | 0].geometry, v = g.index.array[(Math.random() * g.drawRange.count) | 0];
      const N = g.attributes.normal.array, D = g.attributes.dados.array, P = g.attributes.position.array;
      const sobra = (D[v * 4 + 2] - 64) / 16, ac = D[v * 4];
      let val = F.bate ? sobra - F.margem - 0.75 : (F.id === 'grosa' ? 160 - ac : 238 - ac) / 40;
      if (val <= 0) continue;
      val = Math.min(val, 3);
      const nx = N[v * 4] / 127, ny = N[v * 4 + 1] / 127, nz0 = N[v * 4 + 2] / 127;
      const az = Math.atan2(Math.abs(ny) > 0.8 ? P[v * 3] : nx, Math.abs(ny) > 0.8 ? P[v * 3 + 2] : nz0), b = ((Math.round((az / (2 * Math.PI)) * 16) % 16) + 16) % 16;
      setor[b] += val; if (ny > 0.75) alto[b] += val; else if (ny < -0.6) baixo[b] += val;
      let vx = cx - P[v * 3], vy = cy - P[v * 3 + 1], vz = cz - P[v * 3 + 2]; const vm = Math.hypot(vx, vy, vz) || 1;
      const nz = (nx * vx + ny * vy + nz0 * vz) / vm;
      if (nz < 0.25) continue;
      frente += val;
      val *= 0.6 + nz * 0.5;
      if (ult) { const d = Math.hypot(P[v * 3] - ult.p[0], P[v * 3 + 1] - ult.p[1], P[v * 3 + 2] - ult.p[2]), w = (d - 0.05) / 0.06; val *= Math.exp(-w * w) + 0.12; }
      if (val > nota) { nota = val; melhor = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; }
    }
    let total = 0, mx = 0, mi = 0;
    for (let i = 0; i < 16; i++) { const v = setor[i] + 0.7 * (setor[(i + 1) & 15] + setor[(i + 15) & 15]); total += setor[i]; if (v > mx) { mx = v; mi = i; } }
    if (total <= 0) return null;
    if (!melhor || frente < total * 0.14) {
      if (performance.now() - (this._tGiro || 0) > 0 || !melhor) {
        const t = setor[mi] || 1;
        return { az: (mi / 16) * 2 * Math.PI, incl: alto[mi] > t * 0.5 ? 0.78 : baixo[mi] > t * 0.5 ? -0.06 : 0.2 };
      }
    }
    const g = p.paraGrade(...melhor);
    return { p: melhor, g, n: p.normal(...g, 1.2), nl: p.normal(...g, 4) };
  }
  // Quando não acha mais nada à vista, termina a etapa em curso.
  _varrerSobra() { const e = this.etapaAtual(); if (!this.varrendo && !this.jogo.feitas[e]) this._varrer(e); }

  // ---------- quadro ----------
  tamanho() {
    const el = this.canvas.parentElement || this.canvas, w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    const c = this.camera; c.aspect = w / h; c.fov = w / h < 0.8 ? 40 : 34;
    const m = this.margensTela || (w / h < 0.8 ? { topo: 60, base: 190, esq: 0, dir: 0 } : { topo: 40, base: 100, esq: 0, dir: 0 });
    c.setViewOffset(w, h, ((m.dir || 0) - (m.esq || 0)) / 2, ((m.base || 0) - (m.topo || 0)) / 2, w, h);
    c.updateProjectionMatrix();
    this.part.poMat.uniforms.uEsc.value = (h * this.dpr) / (2 * Math.tan((c.fov * Math.PI) / 360));
    if (this.dim && this._aspAnt && Math.abs(this._aspAnt - w / h) > 0.05) this.recentrar();
    this._aspAnt = w / h; this.maos.retrato(w / h < 0.8);
    if (this.pronto && !this.esculpindo && !this.autoV) this.maos.repousar();
  }
  _luzVista(cam) { this.mat.userData.u.uLuzDir.value.copy(this.cena.dirLuz).transformDirection(cam.matrixWorldInverse); }
  _qualidade(ms) {
    if (typeof this.qualidade === 'number') return;
    this.tempos.push(ms); if (this.tempos.length < 45) return;
    const o = [...this.tempos].sort((a, b) => a - b), med = o[o.length >> 1]; this.tempos = [];
    if (med > 26 && this.dpr > 0.9) { this.dpr = Math.max(0.85, this.dpr - (med > 42 ? 0.5 : 0.25)); this.tamanho(); this._baixou = performance.now(); }
    else if (med > 38 && this.cena.chave.castShadow) { this.cena.chave.castShadow = false; this._baixou = performance.now(); } // aparelho simples: fica sem sombra projetada
    else if (med < 13 && this.dpr < this.dprMax && performance.now() - (this._baixou || 0) > 15000) { this.dpr = Math.min(this.dprMax, this.dpr + 0.25); this.tamanho(); }
  }
  quadro(t) {
    if (this.pausado || document.hidden) { this.tUltimo = t; return; }
    const bruto = t - (this.tUltimo || t); this.tUltimo = t;
    const dt = Math.min(0.05, bruto / 1000);
    if (bruto > 0 && bruto < 250) this._qualidade(bruto);
    this.simular(dt);
    this.renderer.render(this.scene, this.camera);
  }
  simular(dt) {
    const antes = this.ang;
    if (this.angAlvo != null) { const d = this.angAlvo - this.ang; this.ang += d * (1 - Math.exp(-dt * 7)); if (Math.abs(d) < 0.004) this.angAlvo = null; }
    else if (this.emVitrine && !this.girando) this.ang += dt * 0.32;
    else if (!this.girando && Math.abs(this.angVel) > 0.01) { this.ang += this.angVel * dt; this.angVel *= Math.exp(-dt * 4.2); }
    if (this.girando && !this._girou) this.angVel *= Math.exp(-dt * 12);
    this._girou = false;
    this.cena.giro.rotation.y = this.ang;

    if (this.pronto) {
      if (this.varrendo) this._passoVarrer(dt);
      else if (this.autoV) this._artesao(dt);
      else if (this.esculpindo) {
        const h = this._mirarTela(this.dedo);
        if (h) { this.mira = h; this._apontar(h); if (!FERRAMENTAS[this.ferr].bate) this._esfregar(dt); }
        else { this.maos.esfregando *= 0.8; }
      }
      if (this._tRepouso && performance.now() > this._tRepouso && !this.esculpindo && !this.autoV) { this._tRepouso = 0; this.maos.repousar(); }
    }
    this.maos.atualizar(dt);
    if (this.pronto) { this.malhar(); this._medir(); }
    this.part.atualizar(dt, this.ang - antes);

    const u = this.mat.userData.u, k = 1 - Math.exp(-dt * 6);
    // giz vermelho no que falta tirar: aparece quando a etapa já está adiantada
    const prog = this.pronto && !this.livre ? this.etapas()[Math.min(2, this.etapaAtual())] : 0;
    const querGuia = this.guia && !this.livre && !this.emVitrine && this.pronto && FERRAMENTAS[this.ferr].bate && !this.jogo?.completo ? Math.max(this.moldeAlvo * 0.8, lim((prog - 0.35) / 0.35, 0, 1)) : 0;
    u.uGuia.value.x += (querGuia - u.uGuia.value.x) * k;
    const mu = this.matMolde.uniforms.uForca; mu.value += (this.moldeAlvo - mu.value) * k; if (this.grupoMolde) this.grupoMolde.visible = mu.value > 0.02;

    const c = this.cam, a = this.camAlvo, kc = 1 - Math.exp(-dt * 9);
    c.incl += (a.incl - c.incl) * kc; c.dist += (a.dist - c.dist) * kc; c.y += (a.y - c.y) * kc;
    this.tremor *= Math.exp(-dt * 16);
    const tr = this.tremor * 0.0035;
    this.camera.position.set((Math.random() - 0.5) * tr, c.y + Math.sin(c.incl) * c.dist + (Math.random() - 0.5) * tr, Math.cos(c.incl) * c.dist);
    this.camera.lookAt(0, c.y, 0); this.camera.updateMatrixWorld();
    this.cena.fundo.position.copy(this.camera.position);
    this._luzVista(this.camera);
  }
}
