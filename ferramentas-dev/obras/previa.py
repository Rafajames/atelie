"""Folha de previas rapida (sem Blender): 6 vistas ortograficas de um .stl/.npz, com sombreado simples.

Uso: python3 previa.py malha saida.png [giros, ex.: x-90,y180]
"""
import sys

import numpy as np
from PIL import Image, ImageDraw

import grade as g


def pontos(v, f, n=1_600_000, semente=1):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    nn = np.cross(b - a, c - a)
    area = np.linalg.norm(nn, axis=1)
    rng = np.random.default_rng(semente)
    i = rng.choice(len(f), n, p=area / area.sum())
    u = np.sqrt(rng.random(n)); w = rng.random(n)
    p = (1 - u)[:, None] * a[i] + (u * (1 - w))[:, None] * b[i] + (u * w)[:, None] * c[i]
    return p, nn[i] / (area[i][:, None] + 1e-30)


def vista(p, n, direita, cima, tam=420, luz=(-0.55, 0.55, 0.63)):
    d, c = np.array(direita, float), np.array(cima, float)
    fr = np.cross(d, c)
    s = np.stack([p @ d, p @ c, p @ fr], 1)
    q = np.stack([n @ d, n @ c, n @ fr], 1)
    lo, hi = s.min(0), s.max(0)
    k = (tam - 20) / max(hi[0] - lo[0], hi[1] - lo[1])
    x = ((s[:, 0] - (lo[0] + hi[0]) / 2) * k + tam / 2).astype(int)
    y = (tam / 2 - (s[:, 1] - (lo[1] + hi[1]) / 2) * k).astype(int)
    q = np.where(q[:, 2:3] < 0, -q, q)
    l = np.array(luz) / np.linalg.norm(luz)
    tom = np.clip(q @ l, 0, 1) * 0.82 + 0.14 + 0.06 * q[:, 2]
    o = np.argsort(s[:, 2])
    img = np.full((tam, tam), 0.12)
    z = np.full((tam, tam), -1e9)
    np.maximum.at(z, (y, x), s[:, 2])
    perto = s[:, 2] > z[y, x] - 2.5 / k
    soma = np.zeros((tam, tam)); cont = np.zeros((tam, tam))
    np.add.at(soma, (y[perto], x[perto]), tom[perto]); np.add.at(cont, (y[perto], x[perto]), 1)
    img = np.where(cont > 0, soma / np.maximum(cont, 1), img)
    return (np.clip(img, 0, 1) * 255).astype(np.uint8)


def folha(v, f, saida, titulos=True):
    p, n = pontos(v, f)
    vs = [('+Z frente', (1, 0, 0), (0, 1, 0)), ('+X', (0, 0, -1), (0, 1, 0)), ('-Z', (-1, 0, 0), (0, 1, 0)),
          ('-X', (0, 0, 1), (0, 1, 0)), ('+Y cima', (1, 0, 0), (0, 0, -1)), ('-Y baixo', (1, 0, 0), (0, 0, 1))]
    t = 420
    im = Image.new('L', (t * 3, t * 2))
    dr = ImageDraw.Draw(im)
    for i, (nome, d, c) in enumerate(vs):
        im.paste(Image.fromarray(vista(p, n, d, c, t)), ((i % 3) * t, (i // 3) * t))
        dr.text(((i % 3) * t + 6, (i // 3) * t + 4), nome, fill=255)
    im.save(saida)


if __name__ == '__main__':
    if sys.argv[1].endswith('.npz'):
        q = np.load(sys.argv[1]); v, f = q['v'], q['f']
    else:
        giros = [(s[0], float(s[1:])) for s in sys.argv[3].split(',')] if len(sys.argv) > 3 else []
        v, f = g.carregar(sys.argv[1], giros)
    print(sys.argv[1], 'verts', len(v), 'faces', len(f), 'min', v.min(0).round(3), 'max', v.max(0).round(3))
    folha(v, f, sys.argv[2])
