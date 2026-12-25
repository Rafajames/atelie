"""Lê a malha humana CC0 do MakeHuman (MPFB2) e devolve um braço (mão + antebraço) pronto para posar.

Tudo sai em metros, com Y para cima. A pasta de dados vem do pacote `anny` do PyPI (anny/data/mpfb2, CC0).
"""
import gzip
import json
import numpy as np


def ler_obj(caminho):
    v, vt, faces, fuv, grupo_face = [], [], [], [], []
    g = ''
    for l in open(caminho):
        if l.startswith('v '):
            v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '):
            vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '):
            g = l.split()[1]
        elif l.startswith('f '):
            it = [p.split('/') for p in l.split()[1:]]
            faces.append([int(p[0]) - 1 for p in it])
            fuv.append([int(p[1]) - 1 if len(p) > 1 and p[1] else -1 for p in it])
            grupo_face.append(g)
    return np.array(v), np.array(vt), faces, fuv, grupo_face


def aplicar(v, pasta, alvo, peso):
    with gzip.open(f'{pasta}/targets/{alvo}.target.gz', 'rt') as f:
        for l in f:
            l = l.strip()
            if not l or l[0] == '#':
                continue
            i, x, y, z = l.split()
            v[int(i)] += peso * np.array([float(x), float(y), float(z)])


class Braco:
    """Malha do antebraço até a ponta dos dedos, com esqueleto e pesos."""

    def __init__(self, pasta, lado, alvos):
        v, vt, faces, fuv, gr = ler_obj(f'{pasta}/3dobjs/base.obj')
        for a, p in alvos:
            aplicar(v, pasta, a, p)
        v = v * 0.1  # MakeHuman usa decímetros
        rig = json.load(open(f'{pasta}/rigs/standard/rig.default.json'))
        pesos = json.load(open(f'{pasta}/rigs/standard/weights.default.json'))['weights']
        # cubos das juntas
        cubos = {}
        for f, g in zip(faces, gr):
            if g.startswith('joint-'):
                cubos.setdefault(g, set()).update(f)

        def ponto(d):
            e = d.get('strategy')
            if e == 'CUBE' and d['cube_name'] in cubos:
                return v[list(cubos[d['cube_name']])].mean(0)
            if e == 'VERTEX':
                return v[d['vertex_index']]
            if e == 'MEAN':
                return v[d['vertex_indices']].mean(0)
            x, y, z = d['default_position']
            return np.array([x, z, -y]) 

        s = '.' + lado
        self.nomes = [n for n in rig if n.endswith(s) and (n.startswith(('finger', 'metacarpal', 'wrist', 'lowerarm', 'upperarm')))]
        self.cabeca = {n: ponto(rig[n]['head']) for n in self.nomes}
        self.cauda = {n: ponto(rig[n]['tail']) for n in self.nomes}
        self.pai = {n: rig[n]['parent'] for n in self.nomes}
        W = np.zeros((len(v), len(self.nomes)))
        for j, n in enumerate(self.nomes):
            for i, p in pesos.get(n, []):
                W[i, j] = p
        corpo = [(f, u) for f, u, g in zip(faces, fuv, gr) if g == 'body']
        manter = np.array([W[f].sum(1).min() > 0.5 for f, _ in corpo])
        usados = sorted({i for (f, _), m in zip(corpo, manter) if m for i in f})
        mapa = {i: k for k, i in enumerate(usados)}
        self.idx = np.array(usados)
        self.v = v[usados]
        self.faces = [[mapa[i] for i in f] for (f, _), m in zip(corpo, manter) if m]
        self.uv = [[vt[k] for k in u] for (_, u), m in zip(corpo, manter) if m]
        W = W[usados]
        self.W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
