"""Gera public/obras/<id>.bin a partir dos escaneamentos e modelos.

Uso: python3 gerar.py <pasta dos .stl> <pasta de trabalho> [id ...]
"""
import json
import multiprocessing as mp
import os
import sys
import time

import numpy as np

import grade as g
import modelos
from fechar import fechar

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.normpath(os.path.join(AQUI, '..', '..', 'public', 'obras'))
RECEITAS = json.load(open(os.path.join(AQUI, 'receitas.json'), encoding='utf8'))


def fatia(nome, x, y, z):
    X, Y, Z = np.meshgrid(x, y, z, indexing='ij', sparse=False)
    return getattr(modelos, nome)(X, Y, Z)


def montar(id, stl_dir):
    r = RECEITAS[id]
    nx, ny, nz, h = r['nx'], r['ny'], r['nz'], r['h']
    x, y, z = g.eixos(nx, ny, nz, h, 2)
    if 'modelo' in r:
        fatias = np.array_split(z, 12)
        with mp.get_context('fork').Pool(r.get('processos', 4)) as p:
            partes = p.starmap(fatia, [(r['modelo'], x, y, zz) for zz in fatias])
        return np.concatenate(partes, 2), r
    if 'busto' in r:
        import bustos
        return getattr(bustos, r['busto'])(x, y, z, h), r
    import escaneados
    return escaneados.montar(id, r, stl_dir, x, y, z), r


def gerar(id, stl_dir, trab):
    t = time.time()
    d2, r = montar(id, stl_dir)
    nx, ny, nz, h = r['nx'], r['ny'], r['nz'], r['h']
    # nada abaixo da bancada nem encostado na face do bloco
    x, y, z = g.eixos(nx, ny, nz, h, 2)
    d2 = np.maximum(d2, -y[None, :, None])
    d = g.realcar(g.reduzir(d2), h, r.get('nitidez', 0.3), 1.6)  # devolve a nitidez perdida na reducao
    d, rel = g.limpar(d, h, r.get('parede', 3.0))
    d = np.maximum(d, -g.eixos(nx, ny, nz, h)[1][None, :, None])
    d, _ = g.limpar(d, h, 0)
    d = g.redistancia(d, h)
    if 'fechar' in r:
        d = fechar(d / h, *r['fechar']) * h  # braco e corpo quase encostados viram sulco raso
    # a limpeza tira graos soltos, mas nunca pode levar um braco junto
    perdido = int(((g.reduzir(d2) < -1.2 * h) & (d > 0)).sum())
    if perdido > 20:
        raise SystemExit(f'{id}: a limpeza removeu {perdido} voxels do modelo; ha uma parte solta')
    rel['perdido'] = perdido
    os.makedirs(SAIDA, exist_ok=True)
    os.makedirs(trab, exist_ok=True)
    arq = os.path.join(SAIDA, id + '.bin')
    q = g.salvar(arq, d, h)
    volta = g.decodificar(arq, nx, ny, nz, h)
    v, f, _ = g.malha_da_grade(volta, h)
    np.savez(os.path.join(trab, id + '.npz'), v=v, f=f)
    # versao fina (dobro da resolucao) para a miniatura
    solto = volta.repeat(2, 0).repeat(2, 1).repeat(2, 2) < 3 * h
    v2, f2, _ = g.malha_da_grade(np.where(solto, d2, np.abs(d2) + h), h / 2, 2 * g.FOLGA)
    np.savez(os.path.join(trab, id + '_fino.npz'), v=v2, f=f2)
    print(id, json.dumps(g.conferir(q, h)), rel, f'{os.path.getsize(arq) / 1024:.0f} KB', f'{time.time() - t:.1f}s', flush=True)


if __name__ == '__main__':
    ids = sys.argv[3:] or list(RECEITAS)
    for i in ids:
        gerar(i, sys.argv[1], sys.argv[2])
