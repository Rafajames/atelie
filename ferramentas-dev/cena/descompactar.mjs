import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const S = process.argv[2], out = process.argv[3];
async function go(bytes, dst) {
  const doc = await io.readBinary(bytes);
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
  await doc.transform(dequantize());
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'KHR_mesh_quantization') e.dispose();
  await io.write(dst, doc);
}
const M = S + '/fitout-assets/package/models/';
for (const f of fs.readdirSync(M)) {
  if (!f.endsWith('.js') || f.includes('-lite')) continue;
  const s = fs.readFileSync(M + f, 'utf8'); const m = s.match(/"([A-Za-z0-9+/=]{100,})"/); if (!m) { console.log('sem base64', f); continue; }
  try { await go(new Uint8Array(Buffer.from(m[1], 'base64')), out + '/' + f.replace(/\.js$/, '.glb')); } catch (e) { console.log('ERRO', f, e.message); }
}
for (const f of ['male', 'female']) await go(new Uint8Array(fs.readFileSync(S + `/open-anatomy-3d/package/models/anatomy-${f}.glb`)), out + `/anatomy-${f}.glb`);
