// Cacos de pedra que voam e se acumulam no prato, e o pó que sobe a cada golpe.
import * as THREE from 'three';

const MAX_CACOS = 220;
const MAX_PO = 90;
const G = 9.2;

function geometriaCaco() {
  // lasca irregular: um octaedro achatado e torto
  const g = new THREE.OctahedronGeometry(1, 0);
  const p = g.attributes.position;
  const mapa = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join();
    if (!mapa.has(k)) mapa.set(k, [0.7 + Math.random() * 0.7, 0.25 + Math.random() * 0.3, 0.6 + Math.random() * 0.6]);
    const s = mapa.get(k);
    p.setXYZ(i, p.getX(i) * s[0], p.getY(i) * s[1], p.getZ(i) * s[2]);
  }
  g.computeVertexNormals();
  return g;
}

export class Particulas {
  // cena: onde ficam os cacos no ar; prato: raio e altura onde eles pousam
  constructor(cena, { raioPrato = 0.30, chao = -0.035, raioBancada = 0.62 } = {}) {
    this.raioPrato = raioPrato; this.chao = chao; this.raioBancada = raioBancada;
    this.mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, flatShading: true });
    this.cacos = new THREE.InstancedMesh(geometriaCaco(), this.mat, MAX_CACOS);
    this.cacos.frustumCulled = false; this.cacos.castShadow = true; this.cacos.receiveShadow = true;
    this.cacos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cacos.count = MAX_CACOS;
    this.lista = Array.from({ length: MAX_CACOS }, () => ({ vivo: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 0, parado: false, noPrato: false, t: 0 }));
    this.prox = 0;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_CACOS; i++) this.cacos.setMatrixAt(i, zero);
    cena.add(this.cacos);

    // pó: pontos grandes e macios
    const g = new THREE.BufferGeometry();
    this.poPos = new Float32Array(MAX_PO * 3); this.poDad = new Float32Array(MAX_PO * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.poPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('dado', new THREE.BufferAttribute(this.poDad, 2).setUsage(THREE.DynamicDrawUsage));
    this.poMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uCor: { value: new THREE.Color('#f3efe6') }, uEsc: { value: 900 }, uLuz: { value: 0.95 } },
      vertexShader: 'attribute vec2 dado; varying float vA; uniform float uEsc; void main(){ vA = dado.y; vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(dado.x * uEsc / -mv.z, 300.); }',
      fragmentShader: `uniform vec3 uCor; uniform float uLuz; varying float vA;
        void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p,p); if (r > 1.) discard; float a = (1. - r); a *= a; gl_FragColor = vec4(uCor * uLuz, a * vA);
        #include <colorspace_fragment>
        }`,
    });
    this.po = new THREE.Points(g, this.poMat);
    this.po.frustumCulled = false; this.po.renderOrder = 5;
    this.poLista = Array.from({ length: MAX_PO }, () => ({ t: 1, dur: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s0: 0, s1: 0, a: 0 }));
    this.poProx = 0;
    cena.add(this.po);
    this._m = new THREE.Matrix4(); this._s = new THREE.Vector3(); this._dq = new THREE.Quaternion(); this._e = new THREE.Vector3();
    this.aoPousar = null;
    this.sujo = true;
  }

  cor(c) { this.mat.color.set(c); this.poMat.uniforms.uCor.value.set(c).lerp(new THREE.Color('#ffffff'), 0.25); }

  // p: ponto do golpe, n: direção para fora, q: quantidade, tam: tamanho médio em metros
  estourar(p, n, qtd, tam, vel = 1) {
    for (let i = 0; i < qtd; i++) {
      const c = this.lista[this.prox]; this.prox = (this.prox + 1) % MAX_CACOS;
      c.vivo = true; c.parado = false; c.noPrato = false; c.t = 0;
      c.p.copy(p).addScaledVector(n, 0.006 + Math.random() * 0.012);
      c.p.x += (Math.random() - 0.5) * 0.02; c.p.y += (Math.random() - 0.5) * 0.02; c.p.z += (Math.random() - 0.5) * 0.02;
      const f = (0.35 + Math.random() * 0.95) * vel;
      c.v.set((Math.random() - 0.5) * 1.1, 0.25 + Math.random() * 0.95, (Math.random() - 0.5) * 1.1).multiplyScalar(0.75 * vel).addScaledVector(n, f);
      c.q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      c.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(36);
      const r = Math.random();
      c.s = tam * (0.28 + r * r * r * 1.7);
    }
    this.sujo = true;
  }
  poeira(p, n, qtd, tam, alfa = 0.3, vel = 0.25) {
    for (let i = 0; i < qtd; i++) {
      const c = this.poLista[this.poProx]; this.poProx = (this.poProx + 1) % MAX_PO;
      c.t = 0; c.dur = 0.65 + Math.random() * 0.9;
      c.p.copy(p).addScaledVector(n, 0.004); c.p.x += (Math.random() - 0.5) * 0.02; c.p.y += (Math.random() - 0.5) * 0.02;
      c.v.copy(n).multiplyScalar(vel * (0.4 + Math.random())); c.v.x += (Math.random() - 0.5) * vel; c.v.y += 0.05 + Math.random() * 0.1; c.v.z += (Math.random() - 0.5) * vel;
      c.s0 = tam * (0.3 + Math.random() * 0.4); c.s1 = tam * (1 + Math.random() * 1.3); c.a = alfa * (0.6 + Math.random() * 0.6);
    }
  }

  // giro: quanto o prato girou neste quadro (os cacos pousados giram junto)
  atualizar(dt, giro) {
    dt = Math.min(dt, 0.04);
    const cg = Math.cos(giro), sg = Math.sin(giro);
    let mexeu = this.sujo || giro !== 0;
    if (giro !== 0) this._dq.setFromAxisAngle(this._e.set(0, 1, 0), giro);
    for (let i = 0; i < MAX_CACOS; i++) {
      const c = this.lista[i];
      if (!c.vivo) continue;
      c.t += dt;
      if (!c.parado) {
        mexeu = true;
        c.v.y -= G * dt;
        c.p.addScaledVector(c.v, dt);
        const wl = c.w.length();
        if (wl > 0.01) { this._e.copy(c.w).divideScalar(wl); this._m.makeRotationAxis(this._e, wl * dt); const q = new THREE.Quaternion().setFromRotationMatrix(this._m); c.q.premultiply(q); }
        const r = Math.hypot(c.p.x, c.p.z);
        const piso = r < this.raioPrato ? 0 : r < this.raioBancada ? this.chao : -3;
        const base = piso + c.s * 0.32;
        if (c.p.y < base && c.v.y < 0) {
          if (c.v.y < -0.75) { this.aoPousar?.(c.s); }
          c.p.y = base; c.v.y *= -0.28; c.v.x *= 0.52; c.v.z *= 0.52; c.w.multiplyScalar(0.4);
          if (Math.abs(c.v.y) < 0.16) { c.parado = true; c.noPrato = piso === 0; }
        }
        if (c.p.y < -1.2) { c.vivo = false; this.cacos.setMatrixAt(i, this._m.makeScale(0, 0, 0)); continue; }
      } else if (c.noPrato && giro !== 0) {
        const x = c.p.x * cg + c.p.z * sg, z = -c.p.x * sg + c.p.z * cg;
        c.p.x = x; c.p.z = z; c.q.premultiply(this._dq);
      }
      let s = c.s;
      if (c.t > 26) { s *= Math.max(0, 1 - (c.t - 26) / 2.5); mexeu = true; if (s <= 0) { c.vivo = false; } }
      this._m.compose(c.p, c.q, this._s.set(s, s, s));
      this.cacos.setMatrixAt(i, this._m);
    }
    if (mexeu) this.cacos.instanceMatrix.needsUpdate = true;
    this.sujo = false;
    let ativo = false;
    for (let i = 0; i < MAX_PO; i++) {
      const c = this.poLista[i];
      if (c.t < c.dur) {
        ativo = true;
        c.t += dt; const k = Math.min(1, c.t / c.dur);
        c.p.addScaledVector(c.v, dt); c.v.multiplyScalar(1 - 1.9 * dt);
        this.poPos[i * 3] = c.p.x; this.poPos[i * 3 + 1] = c.p.y; this.poPos[i * 3 + 2] = c.p.z;
        this.poDad[i * 2] = c.s0 + (c.s1 - c.s0) * Math.sqrt(k); this.poDad[i * 2 + 1] = c.a * (1 - k) * Math.min(1, k * 9);
      } else this.poDad[i * 2 + 1] = 0;
    }
    if (ativo || this.poAtivo) { this.po.geometry.attributes.position.needsUpdate = true; this.po.geometry.attributes.dado.needsUpdate = true; }
    this.po.visible = ativo; this.poAtivo = ativo;
    return ativo || mexeu;
  }
  limpar() {
    this._m.makeScale(0, 0, 0);
    for (let i = 0; i < MAX_CACOS; i++) { this.lista[i].vivo = false; this.cacos.setMatrixAt(i, this._m); }
    this.cacos.instanceMatrix.needsUpdate = true;
    for (const c of this.poLista) c.t = c.dur = 1;
  }
}
