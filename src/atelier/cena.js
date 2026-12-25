// O ateliê em volta: fundo panorâmico, luz da janela, bancada e prato giratório.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { arquivo } from '../atualizar.js';

const LUZ = new THREE.Vector3(-1.2, 1.7, 0.9);

// Reserva: um ateliê abstrato, só com luz de janela, se os arquivos não vierem.
function fundoReserva() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const l = g.createLinearGradient(0, 0, 0, 512);
  l.addColorStop(0, '#d8cdb9'); l.addColorStop(0.55, '#b9a88f'); l.addColorStop(1, '#6d5b49');
  g.fillStyle = l; g.fillRect(0, 0, 512, 512);
  const j = g.createRadialGradient(90, 150, 10, 90, 150, 260);
  j.addColorStop(0, '#fffaf0'); j.addColorStop(0.35, '#fff3dccc'); j.addColorStop(1, '#fff3dc00');
  g.fillStyle = j; g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function ambienteReserva() {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#7d7264');
  const sala = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 8), new THREE.MeshBasicMaterial({ color: '#9a8d7b', side: THREE.BackSide })); sala.position.y = 1; s.add(sala);
  const p = (w, h, cor, i, pos) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0.3, 0); s.add(m); };
  p(2.2, 2.8, '#eaf2ff', 11, [-3.2, 2, 1.6]); p(1.4, 1.2, '#ffcf96', 4, [3.2, 1.6, -2.4]); p(6, 6, '#fff6e6', 0.9, [0, 3.4, 0]); p(8, 8, '#5b4736', 0.6, [0, -1.4, 0]);
  return s;
}

export class Cena {
  constructor(renderer, scene, base) {
    this.renderer = renderer; this.scene = scene; this.base = base;
    this.giro = new THREE.Group(); scene.add(this.giro);
    const chave = this.chave = new THREE.DirectionalLight('#fff1dd', 2.35);
    chave.position.copy(LUZ).multiplyScalar(1.1); chave.target.position.set(0, 0.24, 0);
    chave.castShadow = true; chave.shadow.mapSize.set(1024, 1024);
    const c = chave.shadow.camera; c.left = -0.62; c.right = 0.62; c.top = 0.62; c.bottom = -0.62; c.near = 0.3; c.far = 4.5;
    chave.shadow.bias = -0.0006; chave.shadow.normalBias = 0.006; chave.shadow.radius = 5;
    const contra = this.contra = new THREE.DirectionalLight('#ffb877', 1.4); contra.position.set(1.4, 0.9, -1.1);
    scene.add(chave, chave.target, contra);
    this.fundo = new THREE.Group(); scene.add(this.fundo);
    this.dirLuz = LUZ.clone().normalize();
  }
  esfera(tex) {
    const R = 6, g = Math.PI / 180;
    // recorte equiretangular: longitude -65..65 (0 = -Z), latitude -60..50
    const geo = new THREE.SphereGeometry(R, 48, 32, (90 - 65) * g + Math.PI, 130 * g, (90 - 50) * g, 110 * g);
    const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
    const o = new THREE.Mesh(geo, m); o.renderOrder = -10; o.frustumCulled = false;
    return o;
  }
  async carregar() {
    const url = n => arquivo('cena/' + n, this.base);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const tl = new THREE.TextureLoader();
    const tenta = p => p.then(v => v, () => null);
    const [fundo, luz, bancada] = await Promise.all([
      tenta(tl.loadAsync(url('fundo.jpg'))), tenta(new RGBELoader().loadAsync(url('luz.hdr'))), tenta(new GLTFLoader().loadAsync(url('bancada.glb'))),
    ]);
    if (fundo) { fundo.colorSpace = THREE.SRGBColorSpace; fundo.generateMipmaps = false; fundo.minFilter = THREE.LinearFilter; this.fundoMesh = this.esfera(fundo); }
    else { this.fundoMesh = this.esfera(fundoReserva()); }
    // a imagem é vista por dentro da esfera: espelha no eixo horizontal
    this.fundoMesh.scale.x = -1;
    this.fundo.add(this.fundoMesh);
    if (luz) { luz.mapping = THREE.EquirectangularReflectionMapping; this.env = pmrem.fromEquirectangular(luz).texture; luz.dispose(); }
    else this.env = pmrem.fromScene(ambienteReserva(), 0.03).texture;
    this.scene.environment = this.env;
    this.scene.environmentIntensity = luz ? 0.5 : 1;
    pmrem.dispose();
    if (bancada && bancada.scene.getObjectByName('Prato')) {
      const b = bancada.scene.getObjectByName('Bancada'), p = bancada.scene.getObjectByName('Prato');
      bancada.scene.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = false; } });
      // na vitrine, o pedestal de museu entra no lugar da bancada
      this.bancada = b; this.pedestal = bancada.scene.getObjectByName('Pedestal');
      if (this.pedestal) { this.pedestal.visible = false; this.scene.add(this.pedestal); }
      if (b) this.scene.add(b); this.giro.add(p);
    } else {
      const mad = new THREE.MeshStandardMaterial({ color: '#8b6a49', roughness: 0.8 }), mad2 = new THREE.MeshStandardMaterial({ color: '#a07c57', roughness: 0.75 });
      const t = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.95), mad); t.position.set(0, -0.06, 0.02); t.receiveShadow = true;
      const pr = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.035, 72), mad2); pr.position.y = -0.0175; pr.receiveShadow = true;
      this.scene.add(t); this.giro.add(pr);
    }
  }
  async vitrine(liga) {
    if (liga && !this.fundoV) {
      const t = await new THREE.TextureLoader().loadAsync(arquivo('cena/fundo-vitrine.jpg', this.base)).catch(() => null);
      if (t) { t.colorSpace = THREE.SRGBColorSpace; this.fundoV = this.esfera(t); this.fundoV.scale.x = -1; this.fundo.add(this.fundoV); }
    }
    if (this.fundoV) { this.fundoV.visible = liga; this.fundoMesh.visible = !liga; }
    if (this.pedestal && this.bancada) { this.pedestal.visible = liga; this.bancada.visible = !liga; }
  }
}
