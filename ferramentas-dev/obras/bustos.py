"""Bustos: corpo do MakeHuman (CC0) com cabelo, coroa e panejamento esculpidos por funcao de distancia.

As contas do cabelo usam a "medida da cabeca": decimetros a partir do meio dos olhos
(u = lado, e = altura, w = frente), depois escaladas para o bloco.
"""
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

import grade as g
import humano as hm
from modelos import capsula, curva, elipsoide, fio


def degrau(a, b, t):
    k = np.clip((t - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


class Cabeca:
    def __init__(self, pesos, esc, olho, x, y, z, h, giro=0.0, inclina=0.0):
        v = hm.corpo(pesos)
        o = np.unique(hm.faces('helper-l-eye', 'helper-r-eye'))
        c = (v[o].min(0) + v[o].max(0)) / 2
        vv, ff = hm.suave(v, hm.faces('body', 'helper-l-eye', 'helper-r-eye'), 1)
        vv = vv - c
        # vira so a cabeca, com o pescoco acompanhando
        if giro or inclina:
            k = degrau(-1.9, -1.0, vv[:, 1])
            eixo = np.array([0, -1.0, -0.85])
            q = vv - eixo
            a = np.radians(giro) * k
            q = np.stack([q[:, 0] * np.cos(a) + q[:, 2] * np.sin(a), q[:, 1], -q[:, 0] * np.sin(a) + q[:, 2] * np.cos(a)], 1)
            a = np.radians(inclina) * k
            q = np.stack([q[:, 0] * np.cos(a) - q[:, 1] * np.sin(a), q[:, 0] * np.sin(a) + q[:, 1] * np.cos(a), q[:, 2]], 1)
            vv = q + eixo
        self.esc, self.olho, self.h = esc, np.array(olho, float), h
        self.v, self.f = vv, ff
        self.giro, self.inclina = giro, inclina
        m = vv * esc + self.olho
        self.d = g.distancia_na_grade(m, ff, x, y, z, h) / esc
        X, Y, Z = np.meshgrid(x, y, z, indexing='ij')
        self.U, self.E, self.W = [((A - s) / esc) for A, s in zip((X, Y, Z), self.olho)]
        self.metros = (X, Y, Z)
        u, e, w = self.locais()
        self.d = np.minimum(self.d, elipsoide(np.abs(u), e, w, (0.29, 0.0, -0.02), (0.25, 0.15, 0.125)))
        self.d = np.minimum(self.d, elipsoide(np.abs(u), e, w, (0.185, -0.005, 0.015), (0.10, 0.065, 0.095)))
        # fecha a fresta do canto interno dos olhos
        canto = elipsoide(np.abs(u), e, w, (0.165, -0.01, 0.10), (0.085, 0.07, 0.12)) < 0
        cheio = ndi.maximum_filter(ndi.minimum_filter(self.d, 5), 5)
        self.d = np.where(canto, np.minimum(self.d, cheio), self.d)

    def locais(self):
        """Coordenadas presas a cabeca (desfaz o giro), para a linha do cabelo acompanhar."""
        if not (self.giro or self.inclina):
            return self.U, self.E, self.W
        q = np.stack([self.U, self.E + 1.0, self.W + 0.85])
        a = np.radians(-self.inclina)
        u, e, w = q[0] * np.cos(a) - q[1] * np.sin(a), q[0] * np.sin(a) + q[1] * np.cos(a), q[2]
        a = np.radians(-self.giro)
        return u * np.cos(a) + w * np.sin(a), e - 1.0, -u * np.sin(a) + w * np.cos(a) - 0.85

    def pontos_locais(self):
        v = self.v
        if not (self.giro or self.inclina):
            return v
        q = v - [0, -1.0, -0.85]
        a = np.radians(-self.inclina)
        q = np.stack([q[:, 0] * np.cos(a) - q[:, 1] * np.sin(a), q[:, 0] * np.sin(a) + q[:, 1] * np.cos(a), q[:, 2]], 1)
        a = np.radians(-self.giro)
        return np.stack([q[:, 0] * np.cos(a) + q[:, 2] * np.sin(a), q[:, 1], -q[:, 0] * np.sin(a) + q[:, 2] * np.cos(a)], 1) + [0, -1.0, -0.85]


def smax(a, b, k):
    return -g.smin(-a, -b, k)


def linha(w, pts):
    p = np.array(pts, float)
    return np.interp(w, p[:, 0], p[:, 1])


def cachos(C, U, E, W, linha_cabelo, orelha, passo=0.27, raio=0.200, alto=0.10, semente=3, perto=0.5):
    """Cabelo em mechas enroladas, cada uma um caracol com sulco em espiral."""
    v = C.pontos_locais()
    a, b, c = v[C.f[:, 0]], v[C.f[:, 1]], v[C.f[:, 2]]
    m = (a + b + c) / 3
    n = np.cross(b - a, c - a)
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    ok = (m[:, 1] > linha(m[:, 2], linha_cabelo)) & (m[:, 1] > -1.3) & ~orelha(m[:, 0], m[:, 1], m[:, 2])
    m, n = m[ok], n[ok]
    rng = np.random.default_rng(semente)
    ordem = rng.permutation(len(m))
    P, N = [], []
    for i in ordem:
        if all(((m[i] - q) ** 2).sum() > passo ** 2 for q in P):
            P.append(m[i]); N.append(n[i])
    P, N = np.array(P), np.array(N)
    P = P + N * alto
    # eixos no plano da pele: um aponta para baixo, com variacao
    ref = np.tile([0.0, -1.0, 0.15], (len(P), 1))
    A = ref - (ref * N).sum(1)[:, None] * N
    A /= np.linalg.norm(A, axis=1)[:, None] + 1e-9
    B = np.cross(N, A)
    fase = rng.uniform(0, 2 * np.pi, len(P))
    sent = np.where(rng.random(len(P)) < 0.5, -1.0, 1.0)
    R = raio * rng.uniform(0.88, 1.16, len(P))
    d = np.full(U.shape, 9.0)
    zona = np.abs(C.d) < perto
    Q = np.stack([U[zona], E[zona], W[zona]], 1)
    _, viz = cKDTree(P).query(Q, k=5)
    s = np.full(len(Q), 9.0)
    for k in range(5):
        i = viz[:, k]
        q = Q - P[i]
        qa, qb, qn = (q * A[i]).sum(1), (q * B[i]).sum(1), (q * N[i]).sum(1)
        ro = np.hypot(qa * 0.92, qb) / R[i]
        fi = np.arctan2(qb, qa)
        base = (np.sqrt(ro ** 2 + (qn / (R[i] * 0.72)) ** 2) - 1) * R[i] * 0.78
        sulco = np.cos(fi * sent[i] + ro * 7.2 + fase[i])
        base = base + 0.062 * degrau(0.05, 0.90, -sulco) * degrau(-0.06, 0.05, qn) * degrau(1.25, 0.85, ro)
        s = g.smin(s, base, 0.03)
    d[zona] = s
    return d


def socalo(X, Y, Z, alto, raio, sx=1.0, sz=1.0, cz=0.0):
    """Pe redondo de busto: plinto baixo, escocia e colarinho."""
    p = g.cilindro(X / sx, Y, (Z - cz) / sz, 0.0, alto * 0.36, raio, 0.005)
    m = g.cilindro(X / sx, Y, (Z - cz) / sz, 0.0, alto, raio * 0.70, 0.004)
    t = np.sqrt((np.hypot(X / sx, (Z - cz) / sz) - raio * 0.74) ** 2 + (Y - alto * 0.86) ** 2) - alto * 0.14
    return g.smin(np.minimum(p, t), m, 0.012)


def davi(x, y, z, h):
    pesos = {
        'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-maxmuscle-averageweight': 0.85,
        'macrodetails/universal-male-young-averagemuscle-averageweight': 0.15,
        'nose-greek-moregreek': 0.55, 'chin-prominent-more': 0.25, 'neck-scale-horiz-more': 0.25}
    C = Cabeca(pesos, 0.146, (-0.010, 0.345, 0.114), x, y, z, h, giro=26, inclina=-4)
    X, Y, Z = C.metros
    U, E, W = C.locais()
    AU = np.abs(U)
    d = g.realcar(C.d * C.esc, h / 2, 0.7, 4.5) / C.esc
    # olhar: sobrancelha marcada e pupila furada
    for s in (-1, 1):
        pup = np.sqrt((U - s * 0.300) ** 2 + (E - 0.012) ** 2 + (W - 0.165) ** 2) - 0.052
        d = np.maximum(d, -pup)
    lc = [(-2.2, -0.86), (-1.75, -0.80), (-1.30, -0.62), (-1.12, -0.20), (-0.86, -0.02), (-0.74, -0.18), (-0.62, -0.05), (-0.50, 0.24), (-0.30, 0.46), (-0.05, 0.56), (0.5, 0.60)]
    ore = lambda u, e, w: (np.abs(u) > 0.66) & (((e + 0.17) / 0.27) ** 2 + ((w + 0.92) / 0.24) ** 2 < 1)
    pele = degrau(-0.04, 0.10, E - linha(W, lc)) * (1 - degrau(0.30, 0.0, np.sqrt(((E + 0.17) / 1.05) ** 2 + (W + 0.92) ** 2)) * degrau(0.60, 0.70, AU))
    pele = pele * degrau(-1.35, -1.15, E)
    touca = d - 0.11 * pele
    cab = cachos(C, U, E, W, lc, ore, passo=0.235, raio=0.205, alto=0.075)
    d = g.smin(touca, cab, 0.035)
    # busto: peito cortado em curva sobre o pe
    corte = elipsoide(X, Y, Z, (0, 0.180, 0.000), (0.150, 0.114, 0.098))
    corte = g.smin(corte, elipsoide(X, Y, Z, (0, 0.385, 0.02), (0.30, 0.25, 0.30)), 0.01)
    d = smax(d * C.esc, corte, 0.006)
    pe = socalo(X, Y, Z, 0.080, 0.098)
    return g.smin(d, pe, 0.008)


def trancado(U, E, W, pts, raio, passo=0.60, fios=3, fundo=0.30, afina=0.55):
    """Rolo de cabelo torcido ao longo de uma curva; afina para a ponta final."""
    p = curva(pts, 40)
    seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
    s = np.r_[0, np.cumsum(seg)]
    T = np.gradient(p, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
    N = [np.cross(T[0], [0.0, 0.0, 1.0])]
    for t in T[1:]:
        n = N[-1] - (N[-1] @ t) * t
        N.append(n / (np.linalg.norm(n) + 1e-9))
    N = np.array(N)
    B = np.cross(T, N)
    q = np.stack([U, E, W], -1).reshape(-1, 3)
    lo, hi = p.min(0) - 3 * raio, p.max(0) + 3 * raio
    perto = ((q > lo) & (q < hi)).all(1)
    dist, i = cKDTree(p).query(q[perto])
    o = q[perto] - p[i]
    ang = np.arctan2((o * B[i]).sum(1), (o * N[i]).sum(1))
    r = raio * (1 - (1 - afina) * degrau(0.55, 1.0, s[i] / s[-1]))
    onda = np.abs(np.cos((ang + 2 * np.pi * s[i] / passo) * fios / 2)) ** 0.75
    d = np.full(len(q), 9.0)
    d[perto] = (dist - r * (1 - fundo + fundo * onda)) * 0.85
    return d.reshape(U.shape)


def venus(x, y, z, h):
    pesos = {'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-averagemuscle-averageweight': 1,
             'nose-greek-moregreek': 0.75, 'head/head-oval': 0.5, 'chin/chin-prominent-more': 0.15, 'chin/chin-width-max': 0.25,
             'neck/neck-scale-horiz-more': 0.35, 'neck/neck-scale-depth-more': 0.25}
    C = Cabeca(pesos, 0.126, (0.004, 0.383, 0.082), x, y, z, h, giro=-20, inclina=5)
    X, Y, Z = C.metros
    U, E, W = C.locais()
    AU = np.abs(U)
    corpo = g.realcar(C.d * C.esc, h / 2, 0.6, 4.5) / C.esc
    # cabelo repartido no meio, em ondas, cobrindo o alto das orelhas
    lc = [(-2.4, -0.62), (-1.60, -0.58), (-1.15, -0.42), (-0.85, -0.16), (-0.62, 0.02), (-0.42, 0.28), (-0.22, 0.52), (0.02, 0.66), (0.5, 0.74)]
    borda = E - linha(W, lc)
    pele = degrau(-0.03, 0.13, borda) * degrau(-1.25, -1.05, E)
    # do alto para a nuca: mechas em leque que se juntam no coque
    fi = np.arctan2(U, E + 0.05)
    sul = degrau(0.0, 1.0, np.abs(np.sin(fi * 6.0 + 0.45 * np.sin(W * 4.2 + np.abs(fi) * 1.2) + np.pi / 2)) ** 0.7)
    vol = 0.17 + 0.05 * degrau(0.25, 0.62, AU) * degrau(-1.5, -0.7, W)
    d = corpo - pele * (vol - 0.095 * (1 - sul))
    # rolo torcido que contorna o rosto, da risca ate o coque, de cada lado
    rolo = [(0.0, 0.745, 0.140), (0.24, 0.715, 0.105), (0.47, 0.560, -0.040), (0.655, 0.330, -0.290), (0.755, 0.090, -0.620), (0.770, -0.070, -0.980), (0.640, -0.150, -1.330), (0.360, -0.120, -1.600)]
    d = g.smin(d, trancado(AU, E, W, rolo, 0.185), 0.03)
    # coque baixo com caracol
    qx, qy, qz = U / 0.47, (E + 0.08) / 0.43, (W + 1.76) / 0.42
    ro = np.hypot(qx, qy)
    coq = (np.sqrt(ro ** 2 + qz ** 2) - 1) * 0.42
    coq = coq + 0.060 * degrau(0.1, 0.95, np.cos(np.arctan2(qy, qx) + ro * 9.0)) * degrau(1.2, 0.9, ro) * (qz < 0.4)
    d = g.smin(d, coq, 0.05)
    Uo, Eo, Wo = C.U, C.E, C.W
    # manto em diagonal, com dobras que acompanham a borda
    decote = Eo + 1.60 + 0.16 * Uo + 0.36 * np.exp(-(Uo / 0.62) ** 2) * degrau(-1.3, -0.7, Wo) + 0.10 * degrau(-0.8, -1.3, Wo)
    man = degrau(0.04, -0.10, decote)
    dobra = 0.5 + 0.5 * np.cos(decote * 19 + 0.8 * np.sin(Uo * 3.1) + 0.5 * np.sin(Wo * 4.0))
    d = np.minimum(d, corpo - man * (0.070 + 0.150 * dobra ** 1.4))
    corte = elipsoide(X, Y, Z, (0, 0.182, -0.026), (0.190, 0.126, 0.116))
    corte = g.smin(corte, elipsoide(X, Y, Z, (0, 0.440, -0.01), (0.30, 0.26, 0.30)), 0.012)
    d = smax(d * C.esc, corte, 0.006)
    return g.smin(d, socalo(X, Y, Z, 0.070, 0.100, cz=-0.018), 0.008)


def nefertiti(x, y, z, h):
    pesos = {'macrodetails/caucasian-female-young': 0.45, 'macrodetails/african-female-young': 0.55,
             'macrodetails/universal-female-young-averagemuscle-averageweight': 0.55, 'macrodetails/universal-female-young-averagemuscle-minweight': 0.45,
             'neck/neck-scale-vert-more': 0.9, 'neck/neck-scale-horiz-less': 0.55, 'l-cheek-bones-out': 0.5, 'r-cheek-bones-out': 0.5,
             'nose-width2-min': 0.4, 'nose-scale-horiz-decr': 0.5, 'nose-greek-moregreek': 0.35, 'chin/chin-prominent-more': 0.3, 'head/head-oval': 0.6}
    C = Cabeca(pesos, 0.104, (0.0, 0.311, 0.100), x, y, z, h)
    X, Y, Z = C.metros
    U, E, W = C.U, C.E, C.W
    AU = np.abs(U)
    corpo = g.realcar(C.d * C.esc, h / 2, 0.8, 4.5) / C.esc
    d = corpo
    # sobrancelhas e contorno dos olhos em leve relevo
    sob = np.sqrt((E - 0.235 + 0.55 * (AU - 0.30) ** 2) ** 2 + np.maximum(np.abs(AU - 0.32) - 0.20, 0) ** 2) - 0.027
    d = np.minimum(d, np.maximum(sob, corpo - 0.036))
    # contorno alongado dos olhos, como a pintura do original
    lin = np.sqrt(((AU - 0.30) / 0.235) ** 2 + ((E - 0.005 + 0.10 * (AU - 0.30)) / 0.115) ** 2)
    risco = np.maximum(np.abs(lin - 1.0) * 0.12 - 0.020, np.abs(corpo) - 0.05)
    d = np.maximum(d, -np.maximum(risco, 0.02 - W))
    # coroa: tronco de cone inclinado para tras, topo plano
    eixo, plano = np.array([0.866, -0.500]), np.array([0.500, 0.866])
    base, alto = np.array([0.115, -0.760]), 1.72
    e, w = E - base[0], W - base[1]
    s = (e * eixo[0] + w * eixo[1]) / alto
    v = e * plano[0] + w * plano[1]
    t = np.clip(s, 0, 1)
    ru = 0.815 + 0.02 * t + 0.27 * t ** 1.6
    rv = 1.040 + 0.03 * t + 0.20 * t ** 1.5
    lado = (np.hypot(U / ru, v / rv) - 1) * ru
    faixa = lambda a, b, k: k * degrau(a - 0.022, a + 0.014, s) * degrau(b + 0.022, b - 0.014, s)
    ang = np.arctan2(U, v)
    fit = faixa(0.40, 0.55, 0.050) - faixa(0.425, 0.525, 0.030) * degrau(-0.2, 0.5, np.cos(ang * 18))
    lado = lado - faixa(-0.02, 0.085, 0.050) - fit
    coroa = np.maximum(lado, np.maximum(-s * alto, (s - 1) * alto))
    d = g.smin(d, coroa, 0.012)
    # serpente (uraeus) na frente da coroa
    p = curva([(0.0, 0.66, 0.175), (0.0, 0.84, 0.100), (0.0, 1.04, 0.000), (0.0, 1.27, -0.110)], 5)
    d = g.smin(d, fio(U, E, W, p, 0.075), 0.03)
    d = g.smin(d, elipsoide(U, E, W, (0, 0.88, 0.120), (0.125, 0.190, 0.085)), 0.02)
    # colar largo de contas
    r = np.hypot(U, (W + 0.80) * 1.05)
    desce = -E - 1.55
    colar = degrau(0.05, 0.13, desce) * degrau(1.75, 1.60, r)
    aneis = np.abs(np.sin((r + desce * 0.55) * 9.0))
    gotas = 0.5 + 0.5 * np.cos(np.arctan2(U, W + 0.80) * 22)
    d = np.minimum(d, corpo - colar * (0.025 + 0.085 * degrau(0.20, 0.75, aneis) * (0.70 + 0.30 * gotas)))
    d = d * C.esc
    # corte reto dos ombros, como no original
    corte = g.caixa(X, Y, Z, (0, 0.24, C.olho[2] - 0.092), (0.148, 0.30, 0.108), 0.022)
    corte = np.where(Y > 0.150, np.minimum(corte, 0.150 - Y), corte)
    d = np.maximum(d, corte)
    d = np.maximum(d, 0.020 - Y)
    return np.minimum(d, g.caixa(X, Y, Z, (0, 0.013, C.olho[2] - 0.092), (0.152, 0.013, 0.112), 0.004))
