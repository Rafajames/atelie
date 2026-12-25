"""Fecha vaos finos e fundos demais para a malha do jogo.

Vaos mais estreitos que duas vezes o raio viram sulcos rasos: o braco continua separado do corpo
por um risco, mas sem a fenda escura e serrilhada que aparecia no jogo. O resto da superficie nao muda.
O gerar.py chama isto para as obras com "fechar" em receitas.json. Para usar num .bin ja pronto:
  python3 ferramentas-dev/obras/fechar.py <obra> <nx> <ny> <nz> [raio] [profundidade]   (em voxels)
"""
import gzip
import sys

import numpy as np
from scipy import ndimage as nd


def fechar(s, raio=2.4, profundidade=1.8, fino=3):
    """s: distancia com sinal em voxels, com y no eixo 1. Devolve o campo com os vaos fechados."""
    g = np.meshgrid(*[(np.arange(n * fino) + .5) / fino - .5 for n in s.shape], indexing='ij')
    alto = nd.map_coordinates(s, g, order=1, mode='nearest')
    dentro = (nd.distance_transform_edt(alto < raio) - .5) / fino  # quanto falta para sair da pedra engordada
    a, b, c = s.shape
    fechado = (raio - dentro).reshape(a, fino, b, fino, c, fino).mean((1, 3, 5))
    novo = np.minimum(s, fechado + profundidade)
    mexeu = nd.binary_dilation(novo < s - .02)
    novo = np.where(mexeu, np.minimum(s, nd.gaussian_filter(novo, .6)), s)
    novo[:, :2] = np.maximum(novo[:, :2], s[:, :2])  # a base continua plana
    return novo


if __name__ == '__main__':
    arq = f'public/obras/{sys.argv[1]}.bin'
    nx, ny, nz = map(int, sys.argv[2:5])
    s = np.frombuffer(gzip.open(arq).read(), np.int8).reshape(nz, ny, nx).astype(np.float32) / 16
    q = np.clip(np.round(fechar(s, *map(float, sys.argv[5:7])) * 16), -127, 127).astype(np.int8)
    q[q == 0] = 1
    print(sys.argv[1], 'voxels que viraram pedra:', int(((q < 0) & (s >= 0)).sum()), 'de', int((s < 0).sum()))
    with open(arq, 'wb') as f, gzip.GzipFile(fileobj=f, mode='wb', compresslevel=9, mtime=0) as z:
        z.write(q.tobytes())
