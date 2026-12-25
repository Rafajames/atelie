// As mãos do escultor: a esquerda firma o cinzel no ponto do golpe, a direita
// levanta e desce o martelo. Tudo vive no espaço do mundo (a câmera é fixa e a
// pedra é que gira). O contato do martelo com o cinzel é quem dispara o golpe.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FERRAMENTAS } from './ferramentas.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const easeOut = x => 1 - (1 - x) * (1 - x);
const COMPRIMENTO = 0.20;
const EIXO_X = new THREE.Vector3(1, 0, 0), EIXO_Y = new THREE.Vector3(0, 1, 0);
// centro da mão e direção do antebraço no espaço da ferramenta, e onde fica cada cotovelo
const ANTE_E = { m: V(-0.03, 0.10, 0.02), d: V(-0.29, -0.21, 0.59).normalize() };
const ANTE_D = { m: V(0.17, 0.0, 0.0), d: V(0.10, -0.09, 0.69).normalize() };
const ANTE_L = { m: V(-0.01, 0.05, 0.02), d: V(-0.25, 0.17, 0.59).normalize() }, COTOVELO_L = V(0.10, 0.12, 1.0);
const COTOVELO_E = V(-0.36, -0.30, 0.95), COTOVELO_D = V(0.42, -0.30, 0.95);

// ---------- modelo simples, usado só se o GLB não carregar ----------
function modeloSimples() {
  const g = new THREE.Group();
  const aco = new THREE.MeshStandardMaterial({ color: '#8d9298', metalness: 0.85, roughness: 0.38 });
  const mad = new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.75 });
  const pele = new THREE.MeshStandardMaterial({ color: '#b98262', roughness: 0.7 });
  const linho = new THREE.MeshStandardMaterial({ color: '#d9cfbd', roughness: 0.95 });
  const no = (nome, ...ms) => { const o = new THREE.Group(); o.name = nome; ms.forEach(m => o.add(m)); g.add(o); return o; };
  const M = (geo, mat, p, r) => { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = m.receiveShadow = true; return m; };
  const haste = r => M(new THREE.CylinderGeometry(r, r, 0.15, 10), aco, [0, 0.125, 0]);
  no('Ponteiro', haste(0.0085), M(new THREE.ConeGeometry(0.0085, 0.05, 6), aco, [0, 0.025, 0], [Math.PI, 0, 0]));
  no('Gradina', haste(0.0085), M(new THREE.BoxGeometry(0.026, 0.05, 0.007), aco, [0, 0.025, 0]));
  no('Cinzel', haste(0.0085), M(new THREE.BoxGeometry(0.025, 0.05, 0.005), aco, [0, 0.025, 0]));
  no('Grosa', M(new THREE.BoxGeometry(0.024, 0.15, 0.007), aco, [0, 0.075, 0]), M(new THREE.CylinderGeometry(0.012, 0.014, 0.1, 10), mad, [0, 0.2, 0]));
  no('Lixa', M(new THREE.BoxGeometry(0.09, 0.028, 0.06), new THREE.MeshStandardMaterial({ color: '#4a4744', roughness: 1 }), [0, 0.014, 0]));
  const punho = (nome, lado, cx, cy, cz) => {
    const ms = [M(new THREE.SphereGeometry(0.043, 18, 14), pele, [cx + lado * 0.012, cy, cz + 0.02])];
    for (let i = 0; i < 4; i++) ms.push(M(new THREE.CapsuleGeometry(0.0105, 0.045, 4, 10), pele, [cx - lado * 0.002, cy + 0.032 - i * 0.021, cz - 0.016], [0, 0, Math.PI / 2]));
    const a = V(cx + lado * 0.03, cy - 0.02, cz + 0.04), b = V(cx + lado * 0.26, cy - 0.2, cz + 0.42);
    const dir = b.clone().sub(a), ante = M(new THREE.CylinderGeometry(0.05, 0.033, dir.length(), 16), linho);
    ante.position.copy(a).add(b).multiplyScalar(0.5); ante.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize()); ms.push(ante);
    no(nome, ...ms);
  };
  punho('MaoCinzel', -1, 0, 0.115, 0);
  punho('MaoMartelo', 1, 0.19, 0.045, 0.02);
  no('Marreta', M(new THREE.BoxGeometry(0.044, 0.1, 0.044), aco, [0, 0.05, 0]), M(new THREE.CylinderGeometry(0.011, 0.013, 0.26, 12), mad, [0.12, 0.05, 0.01], [0, 0, Math.PI / 2]));
  no('Maceta', M(new THREE.CylinderGeometry(0.045, 0.036, 0.12, 24), mad, [0, 0.06, 0]), M(new THREE.CylinderGeometry(0.012, 0.014, 0.26, 12), mad, [0.12, 0.06, 0.01], [0, 0, Math.PI / 2]));
  return g;
}

export class Maos {
  constructor(cena) {
    this.cena = cena;
    this.esq = new THREE.Group(); this.dir = new THREE.Group(); this.balanco = new THREE.Group();
    this.dir.add(this.balanco);
    cena.add(this.esq, this.dir);
    this.nos = {};
    this.ferr = 'ponteiro';
    this.p = V(-0.2, 0.05, 0.4); this.alvoP = this.p.clone();
    this.q = new THREE.Quaternion(); this.alvoQ = new THREE.Quaternion();
    this.eixo = V(0, 1, 0);
    this.recuo = 0; this.velRecuo = 0;
    this.phi = 0.4; this.phiMax = 0.7; this.c = -1; this.periodo = 0.33;
    this.ativo = false; this.querBater = 0; this.segurando = false;
    this.amplitude = 1; this.cotD = COTOVELO_D.clone(); this.escondido = 0; this.alvoEscondido = 0; this.t = 0; this.chegada = 0;
    this.aoContato = null;
    this.esfregando = 0;
    this.yawE = 0; this.yawD = 0; this.yawL = 0; this.ergue = 0; this._qy = new THREE.Quaternion(); this._qx = new THREE.Quaternion();
    this.uMaoE = { value: V() }; this.uMaoD = { value: V() };
    this._x = V(); this._y = V(); this._z = V(); this._m = new THREE.Matrix4(); this._v = V(); this._u = V();
    this.repousar(true);
  }

  async carregar(url) {
    let raiz;
    try {
      const gltf = await new GLTFLoader().loadAsync(url);
      raiz = gltf.scene;
      if (!raiz.getObjectByName('MaoMartelo')) throw new Error('GLB sem mãos');
      this.real = true;
    } catch (e) { console.warn('Mãos: usando o modelo simples.', e?.message || e); raiz = modeloSimples(); this.real = false; }
    for (const n of ['Ponteiro', 'Gradina', 'Cinzel', 'Grosa', 'Lixa', 'MaoCinzel', 'MaoLixa', 'Marreta', 'Maceta', 'MaoMartelo']) {
      const o = raiz.getObjectByName(n);
      if (!o) continue;
      this.nos[n] = o;
    }
    for (const [n, o] of Object.entries(this.nos)) {
      const previas = [];
      o.traverse(m => {
        if (!m.isMesh) return;
        m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
        if (n.startsWith('Mao')) {
          const uMao = n === 'MaoMartelo' ? this.uMaoD : this.uMaoE;
          m.material = this._manga(m.material, uMao); m.renderOrder = 6;
          m.customDepthMaterial = this._sombraMao(uMao);
          // antes da cor, só a profundidade: a manga translúcida não mostra o próprio avesso
          const antes = new THREE.Mesh(m.geometry, this._sombraMao(uMao, 0.41, { colorWrite: false, transparent: true }));
          antes.position.copy(m.position); antes.quaternion.copy(m.quaternion); antes.scale.copy(m.scale);
          antes.renderOrder = 5; antes.frustumCulled = false; previas.push([m.parent, antes]);
        }
      });
      previas.forEach(([pai, m]) => pai.add(m));
      (['Marreta', 'Maceta', 'MaoMartelo'].includes(n) ? this.balanco : this.esq).add(o);
    }
    this.ferramenta(this.ferr);
  }

  // O antebraço passa na frente da pedra mesmo quando a mão trabalha num buraco:
  // só a profundidade muda, e só longe dos dedos.
  _frente(s, uMao) {
    s.uniforms.uMao = uMao;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo; uniform vec3 uMao;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #ifndef SO_SOMBRA
        { float recua = 0.16 * smoothstep(0.055, 0.17, distance(vMundo, uMao));
          vec4 perto = projectionMatrix * vec4(mvPosition.xyz * (1.0 - recua / max(0.2, length(mvPosition.xyz))), 1.0);
          gl_Position.z = perto.z / perto.w * gl_Position.w; }
        #endif`);
  }

  // Tecido da manga que se desfaz com a distância da mão.
  _manga(mat, uMao) {
    const m = mat.clone(); m.transparent = true;
    m.onBeforeCompile = s => {
      this._frente(s, uMao);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo; uniform vec3 uMao;').replace('#include <opaque_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(0.235, 0.42, distance(vMundo, uMao));\nif (diffuseColor.a < 0.01) discard;\n#include <opaque_fragment>');
    };
    return m;
  }

  // A sombra do braço também termina na manga.
  _sombraMao(uMao, ate = 0.27, op = {}) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...op });
    if (!op.transparent) m.defines = { SO_SOMBRA: 1 };
    m.onBeforeCompile = s => {
      this._frente(s, uMao);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo; uniform vec3 uMao;').replace('void main() {', 'void main() {\nif (distance(vMundo, uMao) > ' + ate.toFixed(3) + ') discard;');
    };
    return m;
  }

  ferramenta(id) {
    this.ferr = id;
    const f = FERRAMENTAS[id];
    const v = n => { if (this.nos[n]) this.nos[n].visible = false; };
    Object.keys(this.nos).forEach(v);
    const mostra = n => { if (this.nos[n]) this.nos[n].visible = true; };
    mostra(f.no);
    if (f.bate) { mostra('MaoCinzel'); mostra(f.martelo); mostra('MaoMartelo'); }
    else if (id === 'lixa' && this.nos.MaoLixa) mostra('MaoLixa');
    else mostra('MaoCinzel');
    this.dir.visible = f.bate;
    this.troca = 1;
  }

  // Coloca a ponta da ferramenta em `ponto`, inclinada a partir da normal.
  mirar(ponto, normal, rapido = false) {
    const f = FERRAMENTAS[this.ferr];
    const u = this._u.set(-0.05, 0.62, 0.74);
    if (this.ferr === 'grosa') u.set(0.75, 0.45, 0.45);
    u.addScaledVector(normal, -u.dot(normal));
    if (u.lengthSq() < 0.02) u.set(0, 1, 0).addScaledVector(normal, -normal.y);
    u.normalize();
    const T = f.bate ? f.inclina : this.ferr === 'grosa' ? 1.22 : 0;
    const a = this._y.copy(normal).multiplyScalar(Math.cos(T)).addScaledVector(u, Math.sin(T));
    if (f.bate) { a.z += 0.18; if (a.y < 0.18) a.y = 0.18; if (a.z < 0.35) a.z = 0.35; }
    a.normalize();
    this.eixo.copy(a);
    this.corte = this.corte || V();
    this.corte.copy(u).multiplyScalar(-1);
    const x = this._x.set(1, 0, 0).addScaledVector(a, -a.x).normalize();
    const z = this._z.crossVectors(x, a);
    this._m.makeBasis(x, a, z);
    this.alvoQ.setFromRotationMatrix(this._m);
    this.alvoP.copy(ponto);
    this.normal = this.normal || V(); this.normal.copy(normal);
    this.trabalhando = true;
    if (rapido) { this.p.copy(this.alvoP); this.q.copy(this.alvoQ); }
  }
  repousar(ja = false) {
    this.trabalhando = false;
    const f = FERRAMENTAS[this.ferr];
    const a = this._y.set(0, 0.62, 0.78).normalize();
    // o motor diz onde a mão descansa na tela, logo acima da bandeja de ferramentas
    const d = this.descanso?.(f.bate);
    if (d) this.alvoP.copy(d).addScaledVector(a, f.bate ? -COMPRIMENTO : 0);
    else this.alvoP.set(f.bate ? -0.10 : 0.10, -0.045, 0.35);
    const x = this._x.set(1, 0, 0).addScaledVector(a, -a.x).normalize();
    const z = this._z.crossVectors(x, a);
    this._m.makeBasis(x, a, z);
    this.alvoQ.setFromRotationMatrix(this._m);
    if (ja) { this.p.copy(this.alvoP); this.q.copy(this.alvoQ); }
  }
  // Celular em pé: gesto mais curto e braço mais junto do corpo, para o martelo caber na tela.
  retrato(sim) { this.amplitude = sim ? 0.66 : 1; this.cotD.x = sim ? 0.22 : COTOVELO_D.x; }
  esconder(sim) { this.alvoEscondido = sim ? 1 : 0; }

  // Começa a bater: periodo em segundos, forca 0..1.
  comecar(periodo, forca) {
    this.periodo = periodo; this.phiMax = this.amplitude * (0.30 + 0.62 * forca); this.forca = forca;
    if (!this.segurando) { this.querBater = Math.max(this.querBater, 1); this.segurando = true; if (this.c < 0) { this.c = 0.70; this.espera = 0.05; } }
  }
  ajustar(periodo, forca) { this.periodo = periodo; this.phiMax = this.amplitude * (0.30 + 0.62 * forca); this.forca = forca; }
  soltar() { this.segurando = false; }
  get ocupado() { return this.c >= 0; }

  // Ângulo em volta do cabo que melhor alinha o antebraço com o cotovelo.
  _virar(atual, ante, cotovelo, base, min, max, dt, passos = 14) {
    let melhor = atual, nota = -9;
    for (let i = 0; i <= passos; i++) {
      const th = min + ((max - min) * i) / passos, c = Math.cos(th), s = Math.sin(th);
      const m = this._v.set(ante.m.x * c + ante.m.z * s, ante.m.y, -ante.m.x * s + ante.m.z * c).applyQuaternion(this.q).add(base);
      const d = this._u.set(ante.d.x * c + ante.d.z * s, ante.d.y, -ante.d.x * s + ante.d.z * c).applyQuaternion(this.q);
      const n = d.dot(m.subVectors(cotovelo, m).normalize());
      if (n > nota) { nota = n; melhor = th; }
    }
    if (max > 3) { while (melhor - atual > Math.PI) melhor -= 2 * Math.PI; while (melhor - atual < -Math.PI) melhor += 2 * Math.PI; }
    return atual + (melhor - atual) * (1 - Math.exp(-dt * 10));
  }

  atualizar(dt) {
    this.t += dt;
    const f = FERRAMENTAS[this.ferr];
    const perto = this.p.distanceTo(this.alvoP);
    const k = 1 - Math.exp(-dt * (this.trabalhando ? 26 : 9));
    this.p.lerp(this.alvoP, k); this.q.slerp(this.alvoQ, 1 - Math.exp(-dt * (this.trabalhando ? 17 : 8)));
    this.escondido += (this.alvoEscondido - this.escondido) * (1 - Math.exp(-dt * 7));

    // ciclo da martelada: 0 = contato, sobe, segura, desce até 1 = próximo contato
    let alvoPhi = 0.30 + Math.sin(this.t * 1.3) * 0.015;
    if (f.bate && this.c >= 0) {
      if (this.espera > 0 || (perto > 0.03 && this.c >= 0.70 && this.c < 0.76)) { this.espera -= dt; alvoPhi = this.phiMax; this.phi += (alvoPhi - this.phi) * (1 - Math.exp(-dt * 30)); }
      else {
        this.c += dt / this.periodo;
        if (this.c >= 1) {
          this.c -= 1; this.phi = 0;
          this.recuo = 0.0055 * (0.5 + this.forca); this.querBater = Math.max(0, this.querBater - 1);
          this.aoContato?.();
          if (!this.segurando && this.querBater <= 0) this.c = -1;
        }
        if (this.c >= 0) {
          const c = this.c;
          if (c < 0.58) this.phi = this.phiMax * easeOut(c / 0.58);
          else if (c < 0.72) this.phi = this.phiMax;
          else { const x = (c - 0.72) / 0.28; this.phi = this.phiMax * (1 - x * x * x); }
        }
      }
    } else this.phi += (alvoPhi - this.phi) * (1 - Math.exp(-dt * 11));

    this.recuo *= Math.exp(-dt * 24);
    const some = this.escondido * 0.85;
    const vai = V();
    if (!f.bate && this.esfregando > 0.01) {
      const w = this.t * 15, a = 0.017 * this.esfregando;
      if (this.ferr === 'lixa') { const x = V(1, 0, 0).applyQuaternion(this.q), z = V(0, 0, 1).applyQuaternion(this.q); vai.addScaledVector(x, Math.cos(w) * a).addScaledVector(z, Math.sin(w) * a); }
      else vai.addScaledVector(this.eixo, Math.sin(w) * a * 1.5);
    }
    const sx = Math.sin(this.t * 0.9) * 0.0012, sy = Math.sin(this.t * 1.35) * 0.0016;
    this.esq.position.copy(this.p).add(vai).addScaledVector(this.eixo, -this.recuo);
    this.esq.position.y -= some; this.esq.position.z += some * 0.4;
    if (!this.trabalhando) { this.esq.position.x += sx; this.esq.position.y += sy; }
    this.esq.quaternion.copy(this.q);
    this.esq.visible = this.escondido < 0.97;
    this.dir.visible = f.bate && this.escondido < 0.97;
    // cada mão gira em volta da ferramenta até o antebraço apontar para o cotovelo
    this.yawE = this._virar(this.yawE, ANTE_E, COTOVELO_E, this.esq.position, -0.9, 0.9, dt);
    if (this.nos.MaoCinzel) {
      const m = this.nos.MaoCinzel; m.quaternion.setFromAxisAngle(EIXO_Y, this.yawE).multiply(this._qx.setFromAxisAngle(EIXO_X, -this.ergue * 0.8));
      const y0 = this.ferr === 'grosa' ? 0.065 : 0; m.position.set(0, y0 + 0.10, 0).sub(this._v.set(0, 0.10, 0).applyQuaternion(m.quaternion));
    }
    if (this.nos.MaoLixa && this.ferr === 'lixa') {
      this.yawL = this._virar(this.yawL, ANTE_L, COTOVELO_L, this.esq.position, -3.1, 3.1, dt, 40);
      this.nos.MaoLixa.rotation.y = this.yawL; if (this.nos.Lixa) this.nos.Lixa.rotation.y = this.yawL;
    }
    // perto da base o antebraço levanta para não entrar na bancada
    const baixo = Math.min(1, Math.max(0, (0.30 - this.esq.position.y) / 0.26));
    this.ergue += (baixo * 0.42 - this.ergue) * (1 - Math.exp(-dt * 10));
    // as mangas somem aos poucos, para o braço nunca tapar a pedra
    this.uMaoE.value.copy(this._v.set(0, 0.10, 0).applyQuaternion(this.q)).add(this.esq.position);
    if (f.bate) {
      // o martelo acompanha a cabeça do cinzel e gira em torno do antebraço
      const topo = V(0, COMPRIMENTO, 0).applyQuaternion(this.q).add(this.esq.position);
      this.uMaoD.value.set(0.17, 0, 0).applyQuaternion(this.dir.quaternion).add(topo);
      this.dir.position.copy(topo);
      this.yawD = this._virar(this.yawD, ANTE_D, this.cotD, topo, -1.0, 0.55, dt);
      this.dir.quaternion.copy(this.q).multiply(this._qy.setFromAxisAngle(EIXO_Y, this.yawD)).multiply(this._qx.setFromAxisAngle(EIXO_X, -this.ergue));
      // o martelo gira no punho e a mão sobe um pouco: assim o braço não sai da tela
      const px = 0.205, py = -0.01, a = -this.phi;
      const c = Math.cos(a), s = Math.sin(a);
      this.balanco.position.set(px - (px * c - py * s) - this.phi * 0.012, py - (px * s + py * c) + this.phi * 0.075, this.phi * 0.02);
      this.balanco.rotation.set(0, 0, a);
    }
    return this.c >= 0 || perto > 0.001;
  }
}
