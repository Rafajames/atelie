"""Pinta o atlas: rasteriza as malhas no espaço UV e calcula cor, relevo, rugosidade e metal de cada texel em numpy."""
import numpy as np


# ---------- ruído -----------------------------------------------------------
_rng = np.random.default_rng(42)
_perm = np.concatenate([_rng.permutation(256)] * 2).astype(np.int32)
_g = _rng.normal(size=(256, 3))
_g = (_g / np.linalg.norm(_g, axis=1, keepdims=True)).astype(np.float32)


def ruido(p):
    p = np.asarray(p, np.float32)
    i = np.floor(p).astype(np.int32)
    f = p - i
    u = f * f * f * (f * (f * 6 - 15) + 10)
    i &= 255
    out = 0
    for dx in (0, 1):
        a = _perm[(i[:, 0] + dx) & 255]
        wx = u[:, 0] if dx else 1 - u[:, 0]
        for dy in (0, 1):
            b = _perm[(a + i[:, 1] + dy) & 255]
            wy = u[:, 1] if dy else 1 - u[:, 1]
            for dz in (0, 1):
                g = _g[_perm[(b + i[:, 2] + dz) & 255]]
                wz = u[:, 2] if dz else 1 - u[:, 2]
                out = out + wx * wy * wz * (g[:, 0] * (f[:, 0] - dx) + g[:, 1] * (f[:, 1] - dy) + g[:, 2] * (f[:, 2] - dz))
    return out * 1.5


def fbm(p, o=4, g=.5):
    s, a = 0, 1
    for k in range(o):
        s = s + a * ruido(p * 2 ** k + k * 17.3)
        a *= g
    return s


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)[:, None]
    return a * (1 - t) + np.asarray(b, np.float32) * t


# ---------- rasterização ----------------------------------------------------
def rasterizar(uv, res, folga=True):
    """uv: (T,3,2). Devolve índice de triângulo (-1 = vazio) e baricêntricas por texel.
    Texels a menos de 1 px da borda também entram, para lascas finas não pegarem a cor do vizinho."""
    tid = np.full((res, res), -1, np.int32)
    bar = np.zeros((res, res, 3), np.float32)
    tid2 = tid.copy()
    bar2 = bar.copy()
    q = uv * res - 0.5
    mn = np.floor(q.min(1)).astype(int) - 1
    mx = np.ceil(q.max(1)).astype(int) + 1
    for t in range(len(q)):
        x0, y0 = max(mn[t, 0], 0), max(mn[t, 1], 0)
        x1, y1 = min(mx[t, 0], res - 1), min(mx[t, 1], res - 1)
        if x1 < x0 or y1 < y0:
            continue
        a, b, c = q[t]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-7:
            continue
        X, Y = np.arange(x0, x1 + 1)[None, :], np.arange(y0, y1 + 1)[:, None]
        w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
        w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        w0 = 1 - w1 - w2
        m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        W = np.stack([w0, w1, w2], -1)
        if m.any():
            tid[y0:y1 + 1, x0:x1 + 1][m] = t
            bar[y0:y1 + 1, x0:x1 + 1][m] = W[m]
        if not folga:
            continue
        k = 1.0 / abs(d)
        f = (w0 >= -k * np.hypot(*(c - b))) & (w1 >= -k * np.hypot(*(c - a))) & (w2 >= -k * np.hypot(*(b - a)))
        sub = tid2[y0:y1 + 1, x0:x1 + 1]
        f &= sub < 0
        if f.any():
            sub[f] = t
            C = np.clip(W[f], 0, 1)
            bar2[y0:y1 + 1, x0:x1 + 1][f] = C / C.sum(1, keepdims=True)
    v = (tid < 0) & (tid2 >= 0)
    tid[v], bar[v] = tid2[v], bar2[v]
    return tid, bar


def dilatar(img, cheio, n=24):
    from scipy.ndimage import distance_transform_edt
    idx = distance_transform_edt(~cheio, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


# ---------- relevo -> normal ------------------------------------------------
def normal_de_altura(alt, P, N, cheio, grupo):
    """Normal tangente (glTF, +Y para cima) a partir da altura em metros, posição e normal por texel (linha 0 = v 0)."""
    def dif(A, ax):
        f = np.roll(A, -1, ax) - A
        b = A - np.roll(A, 1, ax)
        okf = cheio & np.roll(cheio, -1, ax) & (grupo == np.roll(grupo, -1, ax))
        okb = cheio & np.roll(cheio, 1, ax) & (grupo == np.roll(grupo, 1, ax))
        if A.ndim == 3:
            of, ob = okf[..., None], okb[..., None]
        else:
            of, ob = okf, okb
        s = np.where(of, f, 0) + np.where(ob, b, 0)
        return s / np.maximum(of.astype(np.float32) + ob, 1)
    Pu, Pv = dif(P, 1), dif(P, 0)
    hu, hv = dif(alt, 1), dif(alt, 0)
    lim = 0.02
    for D in (Pu, Pv):
        D[np.linalg.norm(D, axis=2) > lim] = 0
    R1 = np.cross(Pv, N)
    R2 = np.cross(N, Pu)
    det = (Pu * R1).sum(2)
    g = np.sign(det)[..., None] * (hu[..., None] * R1 + hv[..., None] * R2)
    n = np.abs(det)[..., None] * N - g
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-12)
    T = Pu - N * (Pu * N).sum(2, keepdims=True)
    T /= np.maximum(np.linalg.norm(T, axis=2, keepdims=True), 1e-12)
    B = np.cross(N, T)
    B *= np.sign((B * Pv).sum(2, keepdims=True) + 1e-20)
    o = np.stack([(n * T).sum(2), (n * B).sum(2), (n * N).sum(2)], 2)
    ruim = (~cheio) | (np.abs(det) < 1e-14) | (o[..., 2] < .15)
    o[ruim] = (0, 0, 1)
    return o


# ---------- materiais -------------------------------------------------------
def srgb(*c):
    return np.array(c, np.float32)


def pele(rep, mao, unha, ao, sem):
    """rep: posição na mão parada (antes de fechar), para o desenho da pele acompanhar os dedos."""
    n = len(rep)
    mm = 1000.0
    # segmento de dedo mais próximo
    segs = []
    for k in (1, 2, 3, 4, 5):
        for i in range(3):
            segs.append((k, i, mao.j[k][i] + mao.P * mao.desvio[k][i] * .6, mao.j[k][i + 1] + mao.P * mao.desvio[k][i] * .6))
    D = np.empty((len(segs), n), np.float32)
    T = np.empty((len(segs), n), np.float32)
    for q, (k, i, a, b) in enumerate(segs):
        ab = b - a
        t = ((rep - a) @ ab) / (ab @ ab)
        D[q] = np.linalg.norm(rep - a - np.outer(np.clip(t, 0, 1), ab), axis=1)
        T[q] = t * np.linalg.norm(ab)
    qual = D.argmin(0)
    dedo = np.array([s[0] for s in segs])[qual]
    dist = D.min(0)
    punho = mao.punho
    Lh, Rh, Ph = mao.L, mao.R, mao.P
    l = (rep - punho) @ Lh
    # dorso (+1) ou palma (-1), pela normal da mão parada aproximada: lado do osso
    cor = np.tile(srgb(.640, .430, .312), (n, 1))
    perto = suave(.0235, .0140, dist)          # some longe dos dedos, para a ruga não atravessar a mão
    alt = np.zeros(n, np.float32)
    rug = np.full(n, .56, np.float32)
    n1 = fbm(rep * 70 + sem, 4)
    n2 = fbm(rep * 420 + sem, 3)
    n3 = ruido(rep * 1500 + sem)
    dors = np.zeros(n, np.float32)
    verm = np.zeros(n, np.float32)
    ruga = np.zeros(n, np.float32)
    claro = np.zeros(n, np.float32)
    for k in (1, 2, 3, 4, 5):
        sel = np.where(dedo == k)[0]
        if not len(sel):
            continue
        p = rep[sel]
        Pd = Ph if k > 1 else np.cross(mao.eixo[1], (mao.j[1][3] - mao.j[1][1]) / np.linalg.norm(mao.j[1][3] - mao.j[1][1]))
        j = mao.j[k]
        eixo_d = [(j[i + 1] - j[i]) / np.linalg.norm(j[i + 1] - j[i]) for i in range(3)]
        # lado: positivo = costas do dedo
        q3 = qual[sel] - (k - 1) * 3
        A = np.array([segs[(k - 1) * 3 + i][2] for i in range(3)])[q3]
        E = np.array(eixo_d)[q3]
        w = p - A
        w = w - E * (w * E).sum(1, keepdims=True)
        w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-9)
        lado = -(w @ Pd)
        ds = suave(.05, .55, lado)
        pal = suave(.05, .55, -lado)
        dors[sel] = lado
        for i, linhas, larg, forca in ((1, (-6.5, -3.6, -1.2, 1.4, 4.0, 6.4), .62, 1.0), (2, (-3.0, -1.0, 1.2, 3.0), .5, .8)):
            d = (eixo_d[i] + eixo_d[i - 1])
            d /= np.linalg.norm(d)
            t = ((p - j[i]) @ d) * mm + 1.3 * ruido(p * 260 + sem + i) + .5 * ruido(p * 700)
            r = sum(np.exp(-((t - x) / larg) ** 2) for x in linhas)
            env = np.exp(-(t / 7.5) ** 2)
            fr = forca * (.30 if k == 1 and i == 1 else .62)
            ruga[sel] += r * ds * fr * env * perto[sel]
            verm[sel] += ds * np.exp(-(t / 8.5) ** 2) * .75 * perto[sel]
            r = sum(np.exp(-((t - x) / .55) ** 2) for x in (-1.2, 1.0))
            ruga[sel] += r * pal * .55 * perto[sel]
        ponta = ((p - j[3]) @ eixo_d[2]) * mm
        verm[sel] += suave(-16, 2, ponta) * .55 * perto[sel]
        claro[sel] += pal * .55 * perto[sel]
    # costas da mão e nós
    for k in (2, 3, 4, 5):
        d = np.linalg.norm(rep - (mao.j[k][0] - Ph * .008), axis=1) * mm
        verm += np.exp(-(d / 13) ** 2) * .62
    pal_g = suave(.0, .012, (rep - punho) @ Ph - .010) * suave(.0, .03, l)
    claro = np.maximum(claro, pal_g * .6 * (dist > .012))
    cor = mix(cor, srgb(.745, .540, .425), np.clip(claro, 0, .8))
    cor = mix(cor, srgb(.640, .330, .245), np.clip(verm * .55, 0, .48))
    cor *= (1 + .075 * n1 + .05 * n2)[:, None]
    # manchas quentes e pintas
    cor = mix(cor, srgb(.60, .36, .25), suave(.25, .8, fbm(rep * 38 + 9 + sem, 3)) * .35)
    pin = suave(.60, .74, ruido(rep * 210 + 31 + sem)) * (l < .12)
    cor = mix(cor, srgb(.42, .25, .17), pin * .35)
    cor *= (1 - .30 * np.clip(ruga, 0, 1))[:, None]
    alt += -.00026 * np.clip(ruga, 0, 1.3) + .00004 * n3 + .00005 * n2
    # tendões e nós nas costas da mão, para o punho fechado não parecer liso
    ten = np.zeros(n, np.float32)
    no = np.zeros(n, np.float32)
    for k in (2, 3, 4, 5):
        A = mao.j[k][0]
        B = punho + (A - punho) * .12
        ab = A - B
        t = np.clip(((rep - B) @ ab) / (ab @ ab), 0, 1.04)
        c = rep - B - np.outer(t, ab)
        cp = c @ Ph
        lat = np.linalg.norm(c - np.outer(cp, Ph), axis=1)
        costas = suave(.001, -.0045, cp)
        ten = np.maximum(ten, np.exp(-(lat / .0026) ** 2) * suave(.15, .80, t) * costas)
        no = np.maximum(no, np.exp(-(np.linalg.norm(rep - (A - Ph * .006), axis=1) / .0085) ** 2) * suave(.002, -.003, (rep - A) @ Ph))
    alt += .00075 * ten + .0013 * no
    cor *= (1 + .07 * ten - .035 * (1 - ten) * suave(.02, .06, l) * suave(.125, .09, l))[:, None]
    # unhas
    u = np.clip(unha, 0, 1)
    borda = np.clip(u * (1 - u) * 4, 0, 1)
    cor = mix(cor, srgb(.835, .635, .545), suave(.35, .75, u))
    for k in (1, 2, 3, 4, 5):
        e = (mao.j[k][3] - mao.j[k][2]) / np.linalg.norm(mao.j[k][3] - mao.j[k][2])
        t = ((rep - mao.j[k][3]) @ e) * mm
        cor = mix(cor, srgb(.90, .82, .72), suave(-1.0, .6, t) * suave(.5, .8, u) * (dedo == k) * .75)
    cor *= (1 - .38 * borda)[:, None]
    rug = np.where(u > .5, .38, rug)
    # sombra avermelhada nas dobras
    a = np.clip(ao, .02, 1)
    cor *= np.stack([a ** .42, a ** .72, a ** .80], 1)
    # pó de pedra: véu fino, mais forte nos nós e nas pontas dos dedos, sem virar mancha
    veu = suave(-.35, .75, fbm(rep * 60 + 5 + sem, 4)) * (.75 + .5 * suave(-.2, .6, fbm(rep * 700 + sem, 2)))
    po = veu * (.13 + .42 * np.clip(verm, 0, 1) + .20 * perto + .22 * no) * (1 - .6 * suave(.4, .7, u)) * suave(-.10, .02, l)
    po = np.clip(po + .22 * np.clip(ruga, 0, 1) * veu, 0, .42)
    cor = mix(cor, srgb(.840, .800, .745), po)
    rug = np.clip(rug + .30 * po - .06 * n2, .3, .95)
    return cor, alt, rug, np.zeros(n, np.float32)


def linho(uvm, P, ao, sem):
    """uvm: (volta em metros, comprimento em metros) para a trama acompanhar a manga."""
    n = len(P)
    a, b = uvm[:, 0], uvm[:, 1]
    pas = .0017
    z0 = np.zeros(n)
    fio1 = np.sin(a / pas * np.pi) ** 2
    fio2 = np.sin(b / pas * np.pi) ** 2
    xadrez = (np.floor(a / pas) + np.floor(b / pas)) % 2
    trama = np.where(xadrez > 0, fio1, fio2)
    e1 = ruido(np.stack([np.floor(a / pas) * .37 + sem, b * 28, z0], 1))
    e2 = ruido(np.stack([a * 28, np.floor(b / pas) * .37 + sem, z0 + 5], 1))
    esc = np.where(xadrez > 0, e1, e2)
    cor = np.tile(srgb(.715, .640, .545), (n, 1))
    cor *= (1 + .13 * esc + .05 * (trama - .5) + .06 * fbm(P * 24 + sem, 3))[:, None]
    q = np.clip(ao, .02, 1)
    cor *= np.stack([q ** .62, q ** .72, q ** .82], 1)
    po = suave(-.2, .9, fbm(P * 26 + 11 + sem, 4)) * .30
    cor = mix(cor, srgb(.86, .84, .80), po)
    alt = .00022 * trama + .00012 * esc + .0006 * fbm(P * 50 + sem, 3)
    return cor, alt, np.full(n, .93, np.float32), np.zeros(n, np.float32)


def madeira(P, eixo, o, ao, sem, escuro=0.0, pega=None, batida=None):
    """Veio ao longo do eixo. pega = (início, fim) da parte engordurada pela mão."""
    e = eixo / np.linalg.norm(eixo)
    h = (P - o) @ e
    w = (P - o) - np.outer(h, e)
    n = len(P)
    q = w * 1.0 + np.outer(h, e) * .045
    an = fbm(q * 120 + sem, 3)
    aneis = np.sin((np.linalg.norm(w + .006 * an[:, None] * .5 + np.array([.004, .0, .003]), axis=1) * 2600 + an * 5 + h * 9))
    poro = fbm(np.stack([w[:, 0] * 1400, w[:, 1] * 1400, h * 40], 1) + w[:, 2:3] * 1400 + sem, 2)
    base = srgb(.700, .500, .315) * (1 - escuro)
    cor = np.tile(base, (n, 1))
    cor = mix(cor, srgb(.500, .310, .170) * (1 - escuro * .8), .5 + .5 * aneis * .62 + .22 * an)
    cor *= (1 + .10 * an - .22 * suave(.25, .8, poro))[:, None]
    rug = np.full(n, .58, np.float32) + .10 * an
    alt = -.00010 * suave(.2, .8, poro) + .00004 * aneis
    if pega:
        g = suave(pega[0], pega[0] + .03, h) * suave(pega[1], pega[1] - .03, h)
        cor *= (1 - .26 * g)[:, None]
        rug -= .14 * g
    if batida is not None:
        am = suave(.0, .5, fbm(P * 160 + 3, 3) + .15) * batida
        cor = mix(cor, srgb(.80, .67, .50), am * .55)
        alt -= .0006 * am
        rug += .15 * am
    a = np.clip(ao, .02, 1)
    cor *= np.stack([a ** .55, a ** .68, a ** .78], 1)
    po = suave(-.1, .95, fbm(P * 60 + 21 + sem, 4)) * .20
    cor = mix(cor, srgb(.86, .83, .78), po)
    return cor, alt, np.clip(rug + .2 * po, .3, .95), np.zeros(n, np.float32)


def aco(P, ao, borda, sem, fio=None, topo=None, tom=1.0, dentes=None):
    """Aço forjado escuro, com quinas e fio gastos e brilhantes."""
    n = len(P)
    n1 = fbm(P * 130 + sem, 4)
    n2 = fbm(P * 520 + sem, 3)
    risco = ruido(np.stack([P[:, 0] * 1900, P[:, 1] * 60, P[:, 2] * 1900], 1) + sem)
    cor = np.tile(srgb(.560, .550, .540) * tom, (n, 1))
    cor *= (1 + .20 * n1 + .10 * n2)[:, None]
    cor = mix(cor, srgb(.440, .330, .255), suave(.30, .95, fbm(P * 85 + 40 + sem, 4)) * .34)
    rug = .50 + .16 * n1 + .05 * n2
    vivo = suave(.25, .75, borda + .35 * n1)
    if fio is not None:
        vivo = np.maximum(vivo, fio)
    if topo is not None:
        vivo = np.maximum(vivo, topo * (.75 + .35 * n1))
    cor = mix(cor, srgb(.830, .822, .810), np.clip(vivo, 0, 1) * .85)
    rug = rug * (1 - vivo * .42)
    alt = .00012 * n1 + .00004 * n2 + .00002 * risco * (.3 + vivo)
    if dentes is not None:
        alt += dentes
    a = np.clip(ao, .02, 1)
    cor *= (a ** .55)[:, None]
    po = suave(.0, 1.0, fbm(P * 70 + 61 + sem, 4)) * .14
    cor = mix(cor, srgb(.84, .82, .78), po)
    return cor, alt, np.clip(rug + .35 * po, .22, .95), np.clip(.96 - po * 1.6, 0, 1).astype(np.float32)


def folha_lixa(P, ao, sem):
    n = len(P)
    g = ruido(P * 2600 + sem)
    g2 = ruido(P * 1300 + sem)
    cor = np.tile(srgb(.215, .220, .235), (n, 1)) * (1 + .55 * g + .2 * g2)[:, None]
    po = suave(.05, .8, fbm(P * 70 + sem, 4) + .15) * .55
    cor = mix(cor, srgb(.80, .79, .77), po)
    cor *= (np.clip(ao, .02, 1) ** .6)[:, None]
    return cor, .00012 * g + .00008 * g2, np.full(n, .88, np.float32), np.zeros(n, np.float32)


def cortica(P, ao, sem):
    n = len(P)
    g = fbm(P * 260 + sem, 3)
    cor = np.tile(srgb(.680, .490, .320), (n, 1)) * (1 + .22 * g)[:, None]
    cor = mix(cor, srgb(.36, .22, .13), suave(.32, .6, ruido(P * 420 + 7 + sem)) * .8)
    cor *= (np.clip(ao, .02, 1) ** .6)[:, None]
    return cor, -.0003 * suave(.3, .6, ruido(P * 420 + 7 + sem)), np.full(n, .85, np.float32), np.zeros(n, np.float32)
