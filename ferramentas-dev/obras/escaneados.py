"""Prepara os escaneamentos: gira, corta, escala, apoia num plinto e mede a distancia."""
import os

import numpy as np

import grade as g


def montar(id, r, stl_dir, x, y, z):
    h = r['h']
    v, f = g.carregar(os.path.join(stl_dir, r['arquivo']), r.get('giros', []))
    # normaliza: altura total 1, base em 0, centro do miolo em x=z=0
    v = v - [0, v[:, 1].min(), 0]
    v = v / v[:, 1].max()
    y0, y1 = r.get('corte', [0.0, 1.0])  # trecho da altura que vai para a pedra
    faixa = v[(v[:, 1] >= y0) & (v[:, 1] <= y1)]
    cx = (np.percentile(faixa[:, 0], 0.2) + np.percentile(faixa[:, 0], 99.8)) / 2
    cz = (np.percentile(faixa[:, 2], 0.2) + np.percentile(faixa[:, 2], 99.8)) / 2
    esc = r['altura'] / (y1 - y0)
    piso = r.get('piso', 0.0)  # altura do topo do plinto, em metros
    dx, dz = r.get('desvio', [0, 0])
    v = (v - [cx, y0, cz]) * esc + [dx, piso, dz]
    d = g.distancia_na_grade(v, f, x, y, z, h)
    d = g.realcar(d, h / 2, r.get('realce', 0.5), 4.0)
    X, Y, Z = np.meshgrid(x, y, z, indexing='ij', sparse=True)
    if y0 > 0 or r.get('chapado'):
        d = np.maximum(d, piso - 0.5 * h - Y)  # corte plano, um tico para dentro do plinto
    for b in r.get('base', []):
        if b['tipo'] == 'caixa':
            m = g.caixa(X, Y, Z, (b.get('cx', 0), (b['y0'] + b['y1']) / 2, b.get('cz', 0)), (b['mx'], (b['y1'] - b['y0']) / 2, b['mz']), b.get('r', 0.004))
        else:
            m = g.cilindro(X / b.get('sx', 1), Y, Z / b.get('sz', 1), b['y0'], b['y1'], b['raio'], b.get('r', 0.004), b.get('cx', 0), b.get('cz', 0))
        d = g.smin(d, m, b['liga']) if b.get('liga') else np.minimum(d, m)
    return d
