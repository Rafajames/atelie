"""Ferramentas de pedra modeladas por código: ponteiro, gradina, cinzel, grosa, lixa, marreta e maceta.
Metros, Y para cima, ponta (ou face que bate) na origem. Cada peça é (vértices, faces, material)."""
import numpy as np

INCL = np.radians(9)                     # queda do cabo da marreta para +Z
EIXO = np.array([np.cos(INCL), 0, np.sin(INCL)])
ALT = 0.044                              # altura do eixo do cabo acima da face que bate
CABO_R = 0.0150


def anel_oct(a, b, quad=0.0, n=16, giro=0.0):
    """Anel de n pontos: octógono (quad=0) que vira retângulo (quad=1). a, b = meias larguras em x e z."""
    t = np.arange(n) / n * 2 * np.pi + giro
    c, s = np.cos(t), np.sin(t)
    # distância até a borda do octógono regular de meia largura 1
    ang = (t + np.pi / 8) % (np.pi / 4) - np.pi / 8
    ro = 1 / np.cos(ang)
    rq = 1 / np.maximum(np.abs(c), np.abs(s))
    r = ro * (1 - quad) + rq * quad
    return np.stack([a * r * c, b * r * s], 1)


def loft(aneis, tampa0=True, tampa1=True):
    """aneis: lista de matrizes (n,3). Devolve vértices e faces."""
    n = len(aneis[0])
    v = np.concatenate(aneis)
    f = []
    for i in range(len(aneis) - 1):
        for j in range(n):
            k = (j + 1) % n
            f.append([i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k])
    if tampa0:
        c = len(v)
        v = np.vstack([v, aneis[0].mean(0)])
        f += [[c, j, (j + 1) % n] for j in range(n)]
    if tampa1:
        c = len(v)
        v = np.vstack([v, aneis[-1].mean(0)])
        b = (len(aneis) - 1) * n
        f += [[c, b + (j + 1) % n, b + j] for j in range(n)]
    return v, f


def ao_longo_y(secoes, n=16):
    """secoes: (y, meia largura x, meia largura z, quadrado 0..1, desvio z)."""
    out = []
    for s in secoes:
        y, a, b, q = s[:4]
        dz = s[4] if len(s) > 4 else 0
        r = anel_oct(a, b, q, n)
        out.append(np.stack([r[:, 0], np.full(n, y), r[:, 1] + dz], 1))
    return loft(out)


def cabeca_batida(rng, r):
    """Topo do cinzel amassado pelas marretadas."""
    n = 16
    o = []
    for y, k, am in ((0.178, 1.0, 0), (0.186, 1.03, .01), (0.191, 1.16, .04), (0.1945, 1.33, .10), (0.1972, 1.36, .12), (0.1992, 1.2, .08), (0.2, .92, .03), (0.2003, .45, 0)):
        a = anel_oct(r * k, r * k, 0, n)
        a = a * (1 + am * rng.uniform(-1, 1, (n, 1)))
        dy = rng.uniform(-1, 1, n) * am * .006
        if y > .1985:
            dy *= .2
        o.append(np.stack([a[:, 0], y + dy, a[:, 1]], 1))
    return o


def cinzel_base(ponta, rng, r=0.0090):
    n = 16
    an = []
    for s in ponta:
        y, a, b, q = s[:4]
        c = anel_oct(a, b, q, n)
        an.append(np.stack([c[:, 0], np.full(n, y), c[:, 1]], 1))
    for y in (0.075, 0.12, 0.165):
        c = anel_oct(r, r, 0, n)
        an.append(np.stack([c[:, 0], np.full(n, y), c[:, 1]], 1))
    an += cabeca_batida(rng, r)
    return loft(an)


def ponteiro():
    rng = np.random.default_rng(3)
    s = [(0.0, .0006, .0006, 1), (0.004, .0021, .0021, 1), (0.014, .0050, .0050, 1), (0.026, .0078, .0078, .85), (0.036, .0089, .0089, .35), (0.046, .0090, .0090, 0)]
    return [(*cinzel_base(s, rng), 'aco')]


def cinzel():
    rng = np.random.default_rng(5)
    s = [(0.0, .0125, .00035, 1), (0.0045, .0126, .0012, 1), (0.012, .0125, .0030, 1), (0.026, .0116, .0048, .9), (0.042, .0100, .0078, .5), (0.056, .0090, .0090, 0)]
    return [(*cinzel_base(s, rng), 'aco')]


def gradina():
    rng = np.random.default_rng(8)
    s = [(0.0105, .0136, .0027, 1), (0.012, .0137, .0030, 1), (0.026, .0122, .0048, .9), (0.042, .0102, .0078, .5), (0.056, .0090, .0090, 0)]
    pecas = [(*cinzel_base(s, rng), 'aco')]
    for i in range(5):
        x = (i - 2) * 0.00560
        an = []
        for y, a, b in ((0.0, .00055, .00045), (0.0035, .00135, .0011), (0.0085, .0021, .0021), (0.0125, .0023, .0027)):
            c = anel_oct(a, b, 1, 8)
            an.append(np.stack([c[:, 0] + x, np.full(8, y), c[:, 1]], 1))
        pecas.append((*loft(an), 'aco'))
    return pecas


def torno(perfil, n=20, eixo='y', dz=None):
    """perfil: (posição no eixo, raio) ou (posição, raio1, raio2)."""
    t = np.arange(n) / n * 2 * np.pi
    an = []
    for p in perfil:
        y, a = p[0], p[1]
        b = p[2] if len(p) > 2 else a
        an.append(np.stack([a * np.cos(t), np.full(n, y), b * np.sin(t)], 1))
    return loft(an)


def grosa():
    n = 16
    t = np.arange(n) / n * 2 * np.pi
    an = []
    def zc(y):  # curva leve da lima
        return 0.012 * np.sin(np.clip(y / 0.13, 0, 1) * np.pi) 
    for y, w, h in ((0.0, .0030, .0014), (0.004, .0062, .0026), (0.016, .0090, .0038), (0.04, .0112, .0048), (0.07, .0120, .0052), (0.10, .0118, .0052), (0.116, .0095, .0048), (0.124, .0055, .0040), (0.134, .0050, .0038)):
        c, s = np.cos(t), np.sin(t)
        k = 1 / np.maximum(np.abs(c) ** 4 + np.abs(s) ** 4, 1e-9) ** .25
        x = w * np.sign(c) * np.abs(c) ** .8
        z = np.where(s > 0, h * 1.25 * s, h * .55 * np.clip(s * 2.2, -1, 0))
        an.append(np.stack([x, np.full(n, y), z + zc(y)], 1))
    lamina = loft(an)
    virola = torno([(0.1285, .0090), (0.1290, .0100), (0.1420, .0104), (0.1425, .0098)], 20)
    cabo = torno([(0.1400, .0098), (0.1440, .0106), (0.1520, .0118), (0.1700, .0128), (0.1900, .0130), (0.2080, .0126), (0.2220, .0132), (0.2320, .0138), (0.2375, .0122), (0.2400, .0080), (0.2405, .003)], 20)
    return [(*lamina, 'aco_grosa'), (*virola, 'latao'), (*cabo, 'madeira')]


def caixa(lx, y0, y1, lz, r, n=3):
    """Caixa de cantos arredondados."""
    import itertools
    an = []
    m = 24
    t = (np.arange(m) + .5) / m * 2 * np.pi
    c, s = np.cos(t), np.sin(t)
    for y, enc in ((y0, r), (y0 + r * .3, r * .3), (y0 + r, 0), (y1 - r, 0), (y1 - r * .3, r * .3), (y1, r)):
        a, b = lx / 2 - enc, lz / 2 - enc
        cr = r * 1.2
        x = np.sign(c) * (a - cr) + cr * c
        z = np.sign(s) * (b - cr) + cr * s
        # espalha os pontos nos lados retos
        an.append(np.stack([x, np.full(m, y), z], 1))
    return loft(an)


def lixa():
    bloco = caixa(.0885, .0035, .034, .0585, .003)
    folha = caixa(.090, 0.0, .021, .0602, .0022)
    return [(*bloco, 'cortica'), (*folha, 'lixa')]


def no_cabo(v):
    """Leva uma peça torneada em Y para o eixo do cabo (Y -> EIXO), mantendo o alto para cima."""
    Z = np.cross(EIXO, [0, 1, 0])
    M = np.stack([Z, EIXO, np.cross(Z, EIXO)], 1)
    if np.linalg.det(M) < 0:
        M[:, 0] *= -1
    return v @ M.T + np.array([0, ALT, 0])


def cabo_marreta(ini, passa=None):
    r = CABO_R
    # (posição ao longo do cabo, raio lateral, raio vertical)
    p = [(ini, .0092, .0125), (0.018, .0100, .0135), (0.045, .0112, .0140), (0.085, .0124, .0146), (0.125, .0140, .0154), (0.165, .0148, .0158), (0.205, .0146, .0157),
         (0.232, .0150, .0162), (0.248, .0160, .0172), (0.257, .0150, .0162), (0.2605, .0100, .0110), (0.261, .004, .004)]
    v, f = torno(p, 20)
    return no_cabo(v), f


def marreta():
    n = 16
    an = []
    rng = np.random.default_rng(11)
    H = 2 * ALT
    for y, a, q in ((0.0, .0165, 0), (0.0012, .0188, 0), (0.006, .0212, 0), (0.020, .0222, 0), (0.030, .0232, 0), (0.044, .0235, 0), (0.058, .0232, 0), (0.068, .0222, 0), (H - .006, .0212, 0), (H - .0012, .0188, 0), (H, .0165, 0)):
        c = anel_oct(a, a * .95, q, n)
        # gira a cabeça para acompanhar o cabo
        x = c[:, 0] * EIXO[0] - c[:, 1] * EIXO[2]
        z = c[:, 0] * EIXO[2] + c[:, 1] * EIXO[0]
        am = .0006 if y < .008 or y > H - .008 else .0002
        an.append(np.stack([x, np.full(n, y), z], 1) + rng.uniform(-am, am, (n, 3)) * [1, .4, 1])
    cab = loft(an)
    cabo = cabo_marreta(-0.029)
    cunha = (no_cabo(np.array([[-.0014, -.0305, -.009], [.0014, -.0305, -.009], [.0014, -.0305, .009], [-.0014, -.0305, .009],
                               [-.0014, -.026, -.009], [.0014, -.026, -.009], [.0014, -.026, .009], [-.0014, -.026, .009]])),
             [[0, 1, 2, 3], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]])
    return [(*cab, 'ferro'), (*cabo, 'madeira'), (*cunha, 'aco')]


def maceta():
    R = ALT
    p = [(-.0560, .010), (-.0565, .024), (-.0550, .0340), (-.0500, .0392), (-.0380, .0420), (-.0180, .0437), (0.0, R), (.0200, .0436), (.0380, .0412), (.0500, .0370), (.0580, .0310), (.0630, .0235), (.0655, .0160), (.0665, .0125)]
    v, f = torno(p, 28)
    cab = (no_cabo(v), f)
    r = CABO_R
    p = [(0.050, .0122, .0122), (0.085, .0128, .0138), (0.125, .0140, .0152), (0.165, .0148, .0158), (0.205, .0146, .0157),
         (0.232, .0152, .0164), (0.247, .0164, .0176), (0.257, .0152, .0164), (0.2605, .0100, .0110), (0.261, .004, .004)]
    v, f = torno(p, 20)
    return [(*cab, 'madeira_cabeca'), (no_cabo(v), f, 'madeira')]


TODAS = {'Ponteiro': ponteiro, 'Gradina': gradina, 'Cinzel': cinzel, 'Grosa': grosa, 'Lixa': lixa, 'Marreta': marreta, 'Maceta': maceta}
