"""Transforma uma malha (escaneamento 3D ou modelo) na grade que o motor revela na pedra.

A saida e um gzip de Int8Array com nx*ny*nz valores, indice x + nx*(y + ny*z).
Valor = clamp(round(dist / h * 16), -127, 127), negativo dentro da obra.
Amostra no CENTRO do voxel: x = (i + 0.5 - nx/2)*h, y = (j + 0.5 - 2)*h, z = (k + 0.5 - nz/2)*h.
"""
import gzip

import igl
import numpy as np
import trimesh
from scipy import ndimage as ndi
from skimage import measure

FOLGA = 2  # voxels de ar em volta do bloco
SOBRA = 2  # voxels de pedra entre a obra e a face do bloco


def rot(eixo, graus):
    a = np.radians(graus)
    c, s = np.cos(a), np.sin(a)
    return {
        'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]),
        'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]),
        'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]),
    }[eixo]


def carregar(caminho, giros=(), max_faces=600_000):
    """Le a malha, junta tudo, gira para Y para cima / frente em +Z e reduz se for enorme."""
    m = trimesh.load(caminho, force='mesh', process=False)
    v = np.asarray(m.vertices, dtype=np.float64)
    f = np.asarray(m.faces, dtype=np.int64)
    # junta vertices repetidos (STL traz 3 por triangulo)
    escala = np.ptp(v, axis=0).max()
    chave = np.round((v - v.min(0)) / escala * 2**20).astype(np.int64)
    _, prim, inv = np.unique(chave, axis=0, return_index=True, return_inverse=True)
    v, f = v[prim], inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    if len(f) > max_faces:
        import fast_simplification
        v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), 1 - max_faces / len(f))
        v, f = v2.astype(np.float64), f2.astype(np.int64)
    for eixo, g in giros:
        v = v @ rot(eixo, g).T
    return v, f


def distancia(v, f, pts):
    """Distancia com sinal robusta a buracos: o sinal vem do numero de voltas (winding number)."""
    d = igl.signed_distance(pts, v, f, igl.SignedDistanceType.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0]
    return np.asarray(d)


def distancia_na_grade(v, f, x, y, z, h):
    """Distancia na grade fina: calcula tudo na grade do jogo e refina so perto da superficie."""
    c = [a.reshape(-1, 2).mean(1) for a in (x, y, z)]
    P = np.stack(np.meshgrid(*c, indexing='ij'), -1).reshape(-1, 3)
    grossa = distancia(v, f, P).reshape([len(a) for a in c])
    fina = ndi.zoom(grossa, 2, order=1, mode='nearest', grid_mode=True)
    perto = np.abs(fina) < 2.2 * h
    i = np.argwhere(perto)
    fina[perto] = distancia(v, f, np.stack([x[i[:, 0]], y[i[:, 1]], z[i[:, 2]]], 1))
    return fina


def realcar(d, h, forca=0.5, raio=2.2):
    """Realca sulcos e cristas para o detalhe sobreviver ao tamanho do voxel."""
    if not forca:
        return d
    lim = np.clip(d, -6 * h, 6 * h)
    dif = np.clip(lim - ndi.gaussian_filter(lim, raio), -1.2 * h, 1.2 * h)
    return d + forca * dif * np.clip(1 - np.abs(d) / (5 * h), 0, 1)


def malha_da_grade(d, h, ny_folga=FOLGA):
    """Marching cubes da grade [x, y, z] em metros, na posicao do jogo."""
    nx, ny, nz = d.shape
    vol = np.pad(d, 1, constant_values=max(d.max(), h))
    v, f, n, _ = measure.marching_cubes(vol, 0.0, spacing=(h, h, h))
    v = v - h  # tira o pad
    v += np.array([(0.5 - nx / 2) * h, (0.5 - ny_folga) * h, (0.5 - nz / 2) * h])
    # junta vertices quase iguais, que deixariam manchas na sombra
    _, prim, inv = np.unique(np.round(v / (h * 0.06)).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    v, f = v[prim], inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return v, f, None


def smin(a, b, k):
    t = np.clip(k - np.abs(a - b), 0, None) / k
    return np.minimum(a, b) - t * t * k * 0.25


def caixa(X, Y, Z, c, m, r):
    q = [np.abs(X - c[0]) - m[0] + r, np.abs(Y - c[1]) - m[1] + r, np.abs(Z - c[2]) - m[2] + r]
    fora = np.sqrt(sum(np.clip(i, 0, None) ** 2 for i in q))
    return fora + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r


def cilindro(X, Y, Z, y0, y1, raio, r=0.004, cx=0.0, cz=0.0):
    a = np.hypot(X - cx, Z - cz) - raio + r
    b = np.abs(Y - (y0 + y1) / 2) - (y1 - y0) / 2 + r
    return np.minimum(np.maximum(a, b), 0) + np.hypot(np.clip(a, 0, None), np.clip(b, 0, None)) - r


def redistancia(d, h, supera=1):
    """Refaz a distancia (em metros) a partir do sinal, mantendo a precisao perto da superficie."""
    dentro = d < 0
    fora_d = ndi.distance_transform_edt(~dentro) - 0.5
    dentro_d = ndi.distance_transform_edt(dentro) - 0.5
    longe = np.where(dentro, -dentro_d, fora_d) * h
    perto = np.abs(d) < 1.6 * h
    return np.where(perto, d, np.where(np.abs(longe) < 1.2 * h, np.sign(longe) * np.maximum(np.abs(longe), np.minimum(np.abs(d), 3 * h)), longe))


def limpar(d, h, min_parede=3.0, relato=None):
    """Tampa vazios internos, tira pedacos soltos e engrossa paredes finas demais."""
    relato = relato if relato is not None else {}
    solido = d < 0
    # vazios que o cinzel nunca alcanca viram pedra
    ar, _ = ndi.label(~solido)
    fora = ar == ar[0, -1, 0]
    vazio = ~solido & ~fora
    relato['vazios'] = int(vazio.sum())
    if vazio.any():
        d = np.where(vazio, -h, d)
        solido = d < 0
    # so a peca maior fica
    pecas, n = ndi.label(solido)
    if n > 1:
        tam = ndi.sum(solido, pecas, range(1, n + 1))
        fica = pecas == 1 + int(np.argmax(tam))
        relato['soltos'] = int(n - 1)
        d = np.where(solido & ~fica, h, d)
        solido = d < 0
    if not min_parede:
        return d, relato
    # paredes finas: o que some numa abertura de raio min_parede/2 e engrossado
    raio = min_parede / 2
    r = int(np.ceil(raio))
    g = np.mgrid[-r:r + 1, -r:r + 1, -r:r + 1]
    bola = (g ** 2).sum(0) <= raio ** 2 + 1e-6
    aberto = ndi.binary_opening(np.pad(solido, r), bola)[r:-r, r:-r, r:-r]
    fino = solido & ~aberto
    # so conta como parede fina o que fica longe da massa que sobra
    longe = ndi.distance_transform_edt(~aberto)
    fino &= longe > 1.8
    relato['finos'] = int(fino.sum())
    if fino.any():
        perto_fino = ndi.distance_transform_edt(~fino)
        ganho = np.clip(1 - perto_fino / 5.0, 0, 1) * h * 1.1
        d = d - ndi.gaussian_filter(ganho, 1.0)
        # o engrosso pode soltar um grao novo: confere de novo
        pecas, n = ndi.label(d < 0)
        if n > 1:
            tam = ndi.sum(d < 0, pecas, range(1, n + 1))
            d = np.where((d < 0) & (pecas != 1 + int(np.argmax(tam))), h, d)
    return d, relato


def codificar(d, h):
    """[x, y, z] em metros -> bytes na ordem x + nx*(y + ny*z)."""
    q = np.clip(np.round(d / h * 16), -127, 127).astype(np.int8)
    # zero exato gera triangulos degenerados em qualquer extrator de malha; o sinal fica como estava
    q[q == 0] = np.where(d[q == 0] < 0, -1, 1)
    return np.transpose(q, (2, 1, 0)).tobytes(), q


def decodificar(caminho, nx, ny, nz, h):
    q = np.frombuffer(gzip.decompress(open(caminho, 'rb').read()), dtype=np.int8)
    assert q.size == nx * ny * nz, (q.size, nx * ny * nz)
    return np.transpose(q.reshape(nz, ny, nx), (2, 1, 0)).astype(np.float64) / 16 * h


def eixos(nx, ny, nz, h, fino=1):
    """Coordenadas dos centros dos voxels (fino=2 da a grade com o dobro da resolucao)."""
    hf = h / fino
    x = (np.arange(nx * fino) + 0.5) * hf - nx * h / 2
    y = (np.arange(ny * fino) + 0.5) * hf - FOLGA * h
    z = (np.arange(nz * fino) + 0.5) * hf - nz * h / 2
    return x, y, z


def reduzir(d2):
    """Media 2x2x2: anti-aliasing da grade fina para a grade do jogo."""
    a = d2.reshape(d2.shape[0] // 2, 2, d2.shape[1] // 2, 2, d2.shape[2] // 2, 2)
    return a.mean(axis=(1, 3, 5))


def salvar(caminho, d, h):
    b, q = codificar(d, h)
    with open(caminho, 'wb') as fp:
        fp.write(gzip.compress(b, 9, mtime=0))
    return q


def conferir(q, h):
    """Regras do plano: folga, sobra de pedra, base plana, peca unica."""
    nx, ny, nz = q.shape
    s = q < 0
    onde = np.argwhere(s)
    lo, hi = onde.min(0), onde.max(0)
    n = ndi.label(s)[1]
    base = s[:, FOLGA, :].sum()
    return {
        'voxels': int(q.size),
        'solido': round(float(s.mean()), 3),
        'pecas': int(n),
        'sobra_x': (int(lo[0]) - FOLGA, nx - 1 - FOLGA - int(hi[0])),
        'sobra_z': (int(lo[2]) - FOLGA, nz - 1 - FOLGA - int(hi[2])),
        'sobra_topo': ny - 1 - FOLGA - int(hi[1]),
        'base_j': int(lo[1]),
        'area_base': int(base),
    }
