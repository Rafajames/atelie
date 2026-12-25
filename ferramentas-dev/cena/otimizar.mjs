// Compacta a bancada: quantização e texturas webp. O three.js lê os dois sem decodificador extra.
// uso: node otimizar.mjs entrada.glb saida.glb [qualidade]
// depende de: @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions sharp
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const req = createRequire((process.env.MODULOS || process.cwd()) + '/x.js');
const imp = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await imp('@gltf-transform/core');
const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions');
const { quantize, dedup, prune, weld, textureCompress } = await imp('@gltf-transform/functions');
const sharp = (await imp('sharp')).default;
const [ent, sai, q = '80'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(ent);
for (const t of doc.getRoot().listTextures()) {
  const n = t.getName() || t.getURI();
  const qual = /cor/.test(n) ? +q : /normal/.test(n) ? Math.min(+q, 78) : 70;
  t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).webp({ quality: qual, effort: 6, smartSubsample: /normal/.test(n) }).toBuffer())).setMimeType('image/webp');
}
const { EXTTextureWebP } = await imp('@gltf-transform/extensions');
doc.createExtension(EXTTextureWebP).setRequired(true);
await doc.transform(dedup(), weld(), quantize({ pattern: /^(NORMAL|TEXCOORD)/, quantizeNormal: 8, quantizeTexcoord: 12 }), prune());
await io.write(sai, doc);
for (const t of doc.getRoot().listTextures()) console.log(t.getName(), t.getSize(), (t.getImage().byteLength / 1024) | 0, 'KB');
for (const n of doc.getRoot().listNodes()) console.log('nó', n.getName(), n.getTranslation(), n.getScale(), n.getMesh() && n.getMesh().listPrimitives().map((p) => p.getAttribute('POSITION').getCount()));
console.log(sai, (fs.statSync(sai).size / 1024) | 0, 'KB');
