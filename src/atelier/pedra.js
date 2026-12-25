// Material da pedra: mármore "maciço" (os veios atravessam o bloco, então
// aparecem certos por dentro quando se esculpe), marcas de cada ferramenta,
// oclusão por vértice, brilho conforme o polimento e um pouco de luz por dentro.
import * as THREE from 'three';

// Aparência de cada pedra. As regras (dureza etc.) ficam em src/data.js.
export const APARENCIA = {
  carrara: { a: '#e4dfd7', b: '#c0c4c9', veio: '#707985', veio2: '#a9aeb4', escala: 2.3, largura: 0.040, forca: 0.60, fino: 0.26, nuvem: 0.9, polido: 0.13, sss: 1, po: '#f6f4ef' },
  nero: { a: '#141417', b: '#26262b', veio: '#efeae0', veio2: '#8b8a88', escala: 2.0, largura: 0.020, forca: 0.95, fino: 0.5, nuvem: 0.6, polido: 0.09, sss: 0.15, po: '#a5a5aa' },
  rosa: { a: '#ecc9b8', b: '#d9a08c', veio: '#9c5c4c', veio2: '#f6e4da', escala: 2.1, largura: 0.026, forca: 0.55, fino: 0.42, nuvem: 0.95, polido: 0.15, sss: 0.9, po: '#f5e2d8' },
  sabao: { a: '#84917f', b: '#5e6d61', veio: '#3f4d45', veio2: '#a5ae98', escala: 2.6, largura: 0.035, forca: 0.45, fino: 0.5, nuvem: 1, polido: 0.34, sss: 0.35, po: '#c3cabd' },
  granito: { a: '#b3afa9', b: '#8f8b86', veio: '#26241f', veio2: '#e6e1d9', escala: 2.0, largura: 0.0, forca: 0, fino: 0, nuvem: 0.5, polido: 0.16, sss: 0.1, po: '#d8d5cf', granulado: 1 },
};

let _ruido = null;
// Textura 3D periódica: r e g = nuvens (fbm), b = grão médio, a = grão fino.
export function texturaRuido() {
  if (_ruido) return _ruido;
  const N = 64;
  let s = 987654321;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const oitava = per => {
    // gradientes numa malha periódica de lado `per`
    const g = new Float32Array(per ** 3 * 3);
    for (let i = 0; i < per ** 3; i++) {
      const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      g[i * 3] = Math.cos(a) * r; g[i * 3 + 1] = Math.sin(a) * r; g[i * 3 + 2] = z;
    }
    const out = new Float32Array(N ** 3);
    const passo = per / N;
    const X0 = new Int32Array(N), X1 = new Int32Array(N), F = new Float32Array(N), U = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i * passo; X0[i] = Math.floor(x) % per; X1[i] = (X0[i] + 1) % per; F[i] = x - Math.floor(x); const f = F[i]; U[i] = f * f * f * (f * (f * 6 - 15) + 10); }
    let p = 0;
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, p++) {
      const fx = F[i], fy = F[j], fz = F[k], u = U[i], v = U[j], w = U[k];
      const c = (ix, iy, iz, dx, dy, dz) => { const q = (ix + per * (iy + per * iz)) * 3; return g[q] * dx + g[q + 1] * dy + g[q + 2] * dz; };
      const a = c(X0[i], X0[j], X0[k], fx, fy, fz), b = c(X1[i], X0[j], X0[k], fx - 1, fy, fz);
      const d = c(X0[i], X1[j], X0[k], fx, fy - 1, fz), e = c(X1[i], X1[j], X0[k], fx - 1, fy - 1, fz);
      const f = c(X0[i], X0[j], X1[k], fx, fy, fz - 1), h = c(X1[i], X0[j], X1[k], fx - 1, fy, fz - 1);
      const l = c(X0[i], X1[j], X1[k], fx, fy - 1, fz - 1), m = c(X1[i], X1[j], X1[k], fx - 1, fy - 1, fz - 1);
      const x1 = a + (b - a) * u, x2 = d + (e - d) * u, x3 = f + (h - f) * u, x4 = l + (m - l) * u;
      const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
      out[p] = y1 + (y2 - y1) * w;
    }
    return out;
  };
  const o = [oitava(4), oitava(8), oitava(16), oitava(32)];
  const data = new Uint8Array(N ** 3 * 4);
  const id = (i, j, k) => (i & 63) + 64 * ((j & 63) + 64 * (k & 63));
  const cl = v => Math.max(0, Math.min(255, v * 255));
  let p = 0;
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, p++) {
    const q = id(j + 17, k + 41, i + 5);
    data[p * 4] = cl(0.5 + (o[0][p] + o[1][p] * 0.5 + o[2][p] * 0.25 + o[3][p] * 0.125) * 0.62);
    data[p * 4 + 1] = cl(0.5 + (o[0][q] + o[1][q] * 0.5 + o[2][q] * 0.25 + o[3][q] * 0.125) * 0.62);
    data[p * 4 + 2] = cl(0.5 + (o[3][p] * 0.8 + o[2][q] * 0.35));
    data[p * 4 + 3] = rnd() * 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.needsUpdate = true;
  _ruido = t;
  return t;
}

const GLSL = /* glsl */`
precision highp sampler3D;
uniform sampler3D uRuido;
uniform vec3 uCorA, uCorB, uCorVeio, uCorVeio2, uCorPo, uGiz, uLuzCor;
uniform vec3 uLuzDir;
uniform vec4 uVeio;   // escala, largura, força, veios finos
uniform vec4 uPele;   // nuvem, rugosidade polida, sss, granulado
uniform vec2 uGuia;   // intensidade do giz, margem da ferramenta (voxels)
uniform vec4 uTrinca[3];
uniform vec3 uTrincaN[3];
varying vec4 vDados;
varying vec3 vObj;
varying vec3 vNObj;

vec3 corPedra(vec3 p, float f) {
  vec3 q = p * uVeio.x;
  vec3 w = texture(uRuido, q * 0.43).rgb - 0.5;
  if (uPele.w > 0.5) {
    float a = texture(uRuido, p * 11.0).b, b = texture(uRuido, p * 13.7 + 0.37).b;
    vec3 c = mix(uCorA, uCorB, smoothstep(0.35, 0.65, a));
    c = mix(c, uCorVeio2, smoothstep(0.60, 0.66, b));
    c = mix(c, uCorVeio, smoothstep(0.60, 0.65, texture(uRuido, p * 17.0 + 0.7).b));
    return c * (0.93 + 0.14 * (w.x + 0.5));
  }
  vec4 n1 = texture(uRuido, q * 0.62 + w * 0.42);
  vec3 c = mix(uCorA, uCorB, smoothstep(0.36, 0.72, n1.r) * uPele.x);
  // veios principais: riscos longos em diagonal, tortos, que engrossam e somem
  float corre = dot(q, vec3(0.62, 0.93, 0.35)) * 1.9 + w.x * 1.05 + w.y * 0.5 + (n1.g - 0.5) * 0.26;
  float m1 = abs(fract(corre) - 0.5);
  float presenca = smoothstep(0.40, 0.66, texture(uRuido, q * 0.29 + 0.21).r);
  float gross = uVeio.y * (0.25 + 1.7 * presenca * n1.r * 1.6);
  float v1 = (1.0 - smoothstep(gross * 0.12, gross, m1)) * (0.25 + 0.75 * presenca);
  float halo = (1.0 - smoothstep(0.0, 0.17, m1)) * 0.26 * presenca;
  // veios finos cruzados
  float corre2 = dot(q, vec3(-0.75, 0.55, 0.62)) * 2.9 + w.z * 1.3 + (n1.b - 0.5) * 0.08;
  float m2 = abs(fract(corre2) - 0.5);
  float v2 = (1.0 - smoothstep(0.0, uVeio.y * 0.42, m2)) * smoothstep(0.46, 0.70, n1.g);
  c = mix(c, uCorVeio2, v2 * uVeio.w);
  c = mix(c, uCorVeio, clamp(v1 + halo, 0.0, 1.0) * uVeio.z);
  return c * (0.965 + 0.07 * texture(uRuido, p * 24.0).b);
}

vec2 plano(vec3 p, vec3 n) {
  vec3 a = abs(n);
  return a.x > a.y && a.x > a.z ? p.zy : (a.y > a.z ? p.xz : p.xy);
}
float sorteio(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }

// Relevo fino que cada ferramenta deixa, em metros. px = tamanho do pixel na pedra:
// marcas menores que um pixel somem, para não cintilar.
float marcas(vec3 p, vec3 n, float f, float px) {
  float h = 0.0;
  float wp = 1.0 - smoothstep(0.14, 0.24, f);
  float wg = smoothstep(0.14, 0.24, f) * (1.0 - smoothstep(0.36, 0.44, f));
  float wc = smoothstep(0.36, 0.44, f) * (1.0 - smoothstep(0.56, 0.62, f));
  float wr = smoothstep(0.56, 0.62, f) * (1.0 - smoothstep(0.70, 0.86, f));
  if (wp > 0.01) h += wp * ((texture(uRuido, p * 8.0).r - 0.5) * 0.0085 + (texture(uRuido, p * 21.0).b - 0.5) * 0.0019 * (1.0 - smoothstep(0.0006, 0.0022, px)));
  if (wg + wc > 0.01) {
    vec2 q = plano(p, n);
    vec2 t = (texture(uRuido, p * 3.1).rg - 0.5) * 0.05;
    float lado = wg > wc ? 0.044 : 0.036;
    vec2 uv = (q + t) / lado, cel = floor(uv), fr = fract(uv);
    vec2 bo = smoothstep(vec2(0.0), vec2(0.16), fr) * smoothstep(vec2(0.0), vec2(0.16), 1.0 - fr);
    float borda = bo.x * bo.y;
    float a = (sorteio(cel) - 0.5) * 1.5 + 0.9;
    vec2 d = vec2(cos(a), sin(a));
    float r = dot(q, vec2(-d.y, d.x));
    if (wg > 0.01) h += wg * (0.00066 * borda * (1.0 - smoothstep(0.0011, 0.0034, px)) * (abs(sin(r * 3.14159 / 0.0066 + sorteio(cel + 3.0) * 6.0)) - 0.64) + (texture(uRuido, p * 26.0).b - 0.5) * 0.0010 * (1.0 - smoothstep(0.0006, 0.0022, px)));
    if (wc > 0.01) { float x = fract(r / 0.0145 + sorteio(cel + 5.0)); h += wc * (0.00060 * borda * (1.0 - smoothstep(0.0012, 0.0036, px)) * (x < 0.72 ? x / 0.72 - 0.5 : 0.5 - (x - 0.72) / 0.28) + (texture(uRuido, p * 30.0).b - 0.5) * 0.0004 * (1.0 - smoothstep(0.0005, 0.0018, px))); }
  }
  if (wr > 0.01) h += wr * (1.0 - smoothstep(0.0004, 0.0016, px)) * ((texture(uRuido, p * vec3(60.0, 17.0, 60.0)).b - 0.5) * 0.00042 + (texture(uRuido, p * vec3(19.0, 63.0, 29.0) + 0.3).b - 0.5) * 0.00036);
  return h;
}
`;

export function criarMaterialPedra() {
  const u = {
    uRuido: { value: texturaRuido() },
    uCorA: { value: new THREE.Color() }, uCorB: { value: new THREE.Color() }, uCorVeio: { value: new THREE.Color() }, uCorVeio2: { value: new THREE.Color() }, uCorPo: { value: new THREE.Color() },
    uGiz: { value: new THREE.Color('#b0452c') }, uLuzCor: { value: new THREE.Color(1, 1, 1) }, uLuzDir: { value: new THREE.Vector3(0, 1, 0) },
    uVeio: { value: new THREE.Vector4() }, uPele: { value: new THREE.Vector4() }, uGuia: { value: new THREE.Vector2(0, 0) },
    uTrinca: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uTrincaN: { value: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0)] },
  };
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 dados; varying vec4 vDados; varying vec3 vObj; varying vec3 vNObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDados = dados; vObj = position; vNObj = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <map_fragment>', /* glsl */`
        float acab = vDados.x;
        float aoV = vDados.y;
        float sobra = vDados.z * 15.9375 - 4.0;
        vec3 pedra = corPedra(vObj, acab);
        float bruto = 1.0 - smoothstep(0.30, 0.66, acab);
        float polimento = smoothstep(0.66, 0.97, acab);
        // pedra esmagada fica esbranquiçada; polida, funda e viva
        pedra = mix(pedra, uCorPo, bruto * 0.30);
        pedra = mix(pedra, pow(pedra, vec3(1.16)), polimento);
        float gizF = smoothstep(0.55, 1.5, sobra - uGuia.y) * uGuia.x;
        if (gizF > 0.01) {
          float risco = smoothstep(0.35, 0.75, sin((vObj.x + vObj.y * 0.9 + vObj.z) * 330.0) * 0.5 + 0.5) * smoothstep(0.30, 0.62, texture(uRuido, vObj * 9.0).b);
          pedra = mix(pedra, uGiz, gizF * (0.10 + 0.42 * risco));
        }
        for (int i = 0; i < 3; i++) {
          if (uTrinca[i].w > 0.0) {
            vec3 dq = vObj - uTrinca[i].xyz;
            float dd = dot(dq, uTrincaN[i]) + (texture(uRuido, vObj * 3.0 + float(i) * 0.3).r - 0.5) * 0.10 + (texture(uRuido, vObj * 14.0).b - 0.5) * 0.010;
            float fio = (1.0 - smoothstep(0.0004, 0.0021, abs(dd))) * (1.0 - smoothstep(0.55, 1.0, length(dq) / uTrinca[i].w));
            pedra = mix(pedra, vec3(0.03, 0.025, 0.02), fio * 0.9);
          }
        }
        diffuseColor.rgb = pedra;`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`
        float roughnessFactor = mix(0.97, 0.80, smoothstep(0.2, 0.6, acab));
        roughnessFactor = mix(roughnessFactor, uPele.y, polimento * polimento * (3.0 - 2.0 * polimento));
        roughnessFactor += (texture(uRuido, vObj * 6.0).r - 0.5) * 0.10 * polimento;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec3 nLiso = normal;
        {
          float hM = marcas(vObj, vNObj, acab, max(length(dFdx(vObj)), length(dFdy(vObj))));
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          float hx = dFdx(hM), hy = dFdy(hM);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          float dist = 1.0 - smoothstep(1.2, 3.0, length(vViewPosition));
          normal = normalize(abs(det) * normal - grad * (0.55 + 0.45 * dist));
        }`)
      .replace('#include <aomap_fragment>', /* glsl */`
        {
          float ao = clamp(aoV * 1.12, 0.0, 1.0);
          vec3 aoC = pow(vec3(ao), mix(vec3(1.35), vec3(0.95, 1.12, 1.25), uPele.z));
          reflectedLight.indirectDiffuse *= aoC;
          reflectedLight.indirectSpecular *= ao * ao;
          reflectedLight.directDiffuse *= mix(vec3(1.0), aoC, 0.55);
          reflectedLight.directSpecular *= ao;
          // luz que entra no mármore e sai perto da sombra
          float nl = dot(nLiso, uLuzDir);
          float dentro = max(smoothstep(-0.55, 0.65, nl) - clamp(nl, 0.0, 1.0), 0.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * uLuzCor * vec3(1.0, 0.80, 0.62) * dentro * 0.15 * uPele.z * aoC;
        }`);
  };
  m.userData.u = u;
  m.userData.vestir = id => {
    const a = APARENCIA[id] || APARENCIA.carrara;
    u.uCorA.value.set(a.a); u.uCorB.value.set(a.b); u.uCorVeio.value.set(a.veio); u.uCorVeio2.value.set(a.veio2); u.uCorPo.value.set(a.po);
    u.uVeio.value.set(a.escala, a.largura, a.forca, a.fino);
    u.uPele.value.set(a.nuvem, a.polido, a.sss, a.granulado || 0);
  };
  m.userData.vestir('carrara');
  return m;
}

// Fantasma da obra dentro do bloco, em giz vermelho.
export function criarMaterialMolde() {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide,
    uniforms: { uCor: { value: new THREE.Color('#b0452c') }, uForca: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uCor; uniform float uForca; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float linha = pow(f, 2.2);
        float corte = smoothstep(0.82, 1.0, abs(sin(vP.y * 3.14159 / 0.028)));
        float a = (linha * 0.85 + corte * 0.22 * (0.4 + f)) * uForca;
        gl_FragColor = vec4(uCor, a);
        #include <colorspace_fragment>
      }`,
  });
}
