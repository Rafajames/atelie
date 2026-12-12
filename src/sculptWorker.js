import { shapeSDF, meshSDF } from './sculpt.js';

self.onmessage = e => {
  const { id, projectId, progress, chips, res } = e.data;
  const { positions, indices } = meshSDF(shapeSDF(projectId, progress, chips), res);
  const n = positions.length / 3;
  const uvs = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    uvs[i * 2] = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
    uvs[i * 2 + 1] = (y + 1.2) / 2.4;
  }
  self.postMessage({ id, positions, indices, uvs }, [positions.buffer, indices.buffer, uvs.buffer]);
};
