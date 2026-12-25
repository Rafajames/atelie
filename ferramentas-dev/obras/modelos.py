"""Obras modeladas por nos (sem escaneamento), como funcoes de distancia em metros."""
import numpy as np
from scipy import ndimage as ndi
from skimage.draw import polygon

from grade import caixa, cilindro, smin


def elipsoide(X, Y, Z, c, r, giro_z=0.0, giro_x=0.0, giro_y=0.0):
    x, y, z = X - c[0], Y - c[1], Z - c[2]
    if giro_z:
        a = np.radians(giro_z); x, y = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
    if giro_x:
        a = np.radians(giro_x); y, z = y * np.cos(a) + z * np.sin(a), -y * np.sin(a) + z * np.cos(a)
    if giro_y:
        a = np.radians(giro_y); x, z = x * np.cos(a) - z * np.sin(a), x * np.sin(a) + z * np.cos(a)
    px, py, pz = x / r[0], y / r[1], z / r[2]
    k0 = np.sqrt(px * px + py * py + pz * pz)
    k1 = np.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2) + 1e-9
    return k0 * (k0 - 1) / k1


def capsula(X, Y, Z, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.array(a, float), np.array(b, float)
    e = b - a
    t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1] + (Z - a[2]) * e[2]) / (e @ e), 0, 1)
    return np.sqrt((X - a[0] - e[0] * t) ** 2 + (Y - a[1] - e[1] * t) ** 2 + (Z - a[2] - e[2] * t) ** 2) - (ra + (rb - ra) * t)


def fio(X, Y, Z, pts, raio):
    d = None
    for a, b in zip(pts[:-1], pts[1:]):
        c = capsula(X, Y, Z, a, b, raio)
        d = c if d is None else np.minimum(d, c)
    return d


def curva(pts, n=8):
    """Catmull-Rom por varios pontos."""
    p = np.array([pts[0], *pts, pts[-1]], float)
    s = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            s.append(0.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t ** 2
                            + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    s.append(p[-2])
    return np.array(s)


def torneado(X, Y, Z, perfil):
    """Solido de revolucao: distancia 2D exata do perfil (raio, altura), lida em (hypot(x,z), y)."""
    u = 0.0005
    p = np.array(perfil, float)
    W, H = int(0.30 / u), int(0.70 / u)
    m = np.zeros((H, 2 * W), bool)
    r = np.r_[p[:, 0], -p[::-1, 0]]; y = np.r_[p[:, 1], p[::-1, 1]]
    rr, cc = polygon((y + 0.05) / u, r / u + W, m.shape)
    m[rr, cc] = True
    d = (ndi.distance_transform_edt(~m) - ndi.distance_transform_edt(m)) * u
    d = ndi.gaussian_filter(d, 2.5)  # tira os degraus do desenho em pixels
    R = np.hypot(X, Z)
    return ndi.map_coordinates(d.astype(np.float32), [(Y + 0.05) / u, R / u + W], order=1, mode='nearest').astype(np.float64)


def vaso(X, Y, Z):
    """Vaso de jardim a moda do Vaso Medici: gomos embaixo, guirlanda, alcas e boca aberta."""
    R = np.hypot(X, Z)
    T = np.arctan2(X, Z)  # 0 = frente
    perfil = [(0, 0.05), (0.098, 0.05), (0.104, 0.058), (0.104, 0.070), (0.096, 0.079), (0.076, 0.086), (0.058, 0.100), (0.049, 0.122),
              (0.049, 0.142), (0.060, 0.150), (0.064, 0.158), (0.060, 0.166), (0.055, 0.170), (0.085, 0.182), (0.115, 0.202), (0.133, 0.228),
              (0.141, 0.256), (0.142, 0.272), (0.150, 0.277), (0.151, 0.289), (0.143, 0.295), (0.133, 0.300), (0.130, 0.320), (0.129, 0.360),
              (0.132, 0.400), (0.139, 0.436), (0.150, 0.468), (0.163, 0.490), (0.176, 0.503), (0.183, 0.515), (0.183, 0.530), (0.176, 0.540), (0.160, 0.541)]
    d = torneado(X, Y, Z, [*perfil, (0, 0.541)])
    jan = np.clip(np.minimum((Y - 0.172) / 0.03, (0.274 - Y) / 0.012), 0, 1)
    d = d - jan * (0.0125 * np.abs(np.cos(T * 11)) ** 0.8 - 0.004)
    ovos = np.clip(1 - np.abs(Y - 0.520) / 0.016, 0, 1) ** 0.5 * (R > 0.15)
    d = d - ovos * 0.0065 * np.abs(np.cos(T * 15)) ** 1.2
    # guirlandas: quatro arcos de folhas entre rosetas
    t = (T + np.pi / 4) % (np.pi / 2) - np.pi / 4
    Rg = 0.1325 + 0.004
    yg = 0.352 + 0.052 * (t / (np.pi / 4)) ** 2
    grosso = 0.0165 - 0.0055 * (np.abs(t) / (np.pi / 4)) ** 1.5
    folhas = 0.0045 * np.sin(np.abs(t) * 46) * np.cos((Y - yg) * 150)
    g = np.sqrt((R - Rg) ** 2 + ((Y - yg) * 0.93) ** 2) - grosso - folhas
    d = smin(d, g * 0.85, 0.004)
    tr = T % (np.pi / 2) - np.pi / 4
    a, b = tr * Rg, Y - 0.408
    rr = np.hypot(a, b)
    ros = np.maximum(rr - (0.021 + 0.0045 * np.cos(6 * np.arctan2(b, a))), np.abs(R - Rg - 0.002) - 0.011)
    ros = np.minimum(ros, np.sqrt(rr ** 2 + (R - Rg - 0.012) ** 2) - 0.009)
    d = smin(d, ros * 0.85, 0.003)
    # fitas que caem das rosetas
    fita = np.sqrt((a - 0.006 * np.sin((Y - 0.40) * 70)) ** 2 + (R - Rg) ** 2) - 0.0085
    fita = np.maximum(fita, np.maximum(Y - 0.40, 0.318 - Y))
    d = smin(d, fita * 0.85, 0.003)
    # boca oca
    boca = torneado(X, Y, Z, [(0, 0.415), (0.075, 0.418), (0.103, 0.440), (0.116, 0.470), (0.130, 0.500), (0.150, 0.530), (0.160, 0.56), (0, 0.56)])
    d = np.maximum(d, -boca)
    # alcas em voluta, dos dois lados
    AX = np.abs(X)
    alca = curva([(0.118, 0.222), (0.150, 0.216), (0.181, 0.232), (0.196, 0.268), (0.190, 0.306), (0.168, 0.330), (0.146, 0.322), (0.130, 0.312)], 7)
    d = smin(d, fio(AX, Y, Z, [(px, py, 0) for px, py in alca], 0.0128), 0.008)
    for cx, cy in ((0.170, 0.303),):
        d = smin(d, np.maximum(np.hypot(AX - cx, Y - cy) - 0.013, np.abs(Z) - 0.013), 0.006)
    # plinto quadrado
    d = np.minimum(d, caixa(X, Y, Z, (0, 0.0265, 0), (0.118, 0.0265, 0.118), 0.004))
    return d


def muiraquita(X, Y, Z):
    """Sapo-amuleto do Tapajos, em pe sobre um seixo, com os sulcos retos da pedra verde."""
    Z = Z + 0.018  # centraliza no bloco
    AX = np.abs(X)
    corpo = elipsoide(X, Y, Z, (0, 0.215, -0.005), (0.122, 0.165, 0.092))
    peito = elipsoide(X, Y, Z, (0, 0.300, 0.012), (0.112, 0.090, 0.080))
    d = smin(corpo, peito, 0.05)
    cab = elipsoide(X, Y, Z, (0, 0.418, 0.012), (0.116, 0.078, 0.082))
    foc = elipsoide(X, Y, Z, (0, 0.402, 0.052), (0.082, 0.050, 0.062))
    d = smin(d, smin(cab, foc, 0.03), 0.022)
    # olhos saltados com anel
    olho = elipsoide(AX, Y, Z, (0.068, 0.472, 0.040), (0.040, 0.038, 0.038))
    d = smin(d, olho, 0.012)
    no = np.array([0.55, 0.38, 0.74]); no /= np.linalg.norm(no)
    ox, oy, oz = AX - 0.068, Y - 0.472, Z - 0.040
    ao_longo = ox * no[0] + oy * no[1] + oz * no[2]
    raio = np.sqrt(np.clip(ox ** 2 + oy ** 2 + oz ** 2 - ao_longo ** 2, 0, None))
    anel = np.sqrt((raio - 0.0235) ** 2 + (ao_longo - 0.030) ** 2) - 0.0052
    d = np.maximum(d, -anel)
    # boca larga
    yb = 0.386 + 0.030 * (AX / 0.10) ** 2
    boca = np.sqrt((Y - yb) ** 2 + np.minimum(d + 0.0005, 0) ** 2 * 0.6) - 0.0060
    boca = np.maximum(boca, np.maximum(0.02 - Z, AX - 0.098))
    d = np.maximum(d, -boca)
    nar = np.sqrt((AX - 0.016) ** 2 + (Y - 0.424) ** 2 + (Z - 0.106) ** 2) - 0.0085
    d = np.maximum(d, -nar)
    # pernas de tras dobradas
    coxa = elipsoide(AX, Y, Z, (0.112, 0.150, 0.012), (0.050, 0.098, 0.078), giro_z=14)
    d = np.minimum(np.maximum(d, -np.maximum(np.abs(coxa) - 0.0045, -d - 0.010)), coxa)  # sulco raso: a coxa continua presa ao corpo
    canela = capsula(AX, Y, Z, (0.134, 0.090, 0.040), (0.082, 0.074, 0.088), 0.026, 0.022)
    pe = elipsoide(AX, Y, Z, (0.066, 0.066, 0.100), (0.044, 0.020, 0.034), giro_y=-14)
    d = smin(d, smin(canela, pe, 0.012), 0.006)
    for dx in (-0.018, 0.004, 0.026):
        ded = capsula(AX, Y, Z, (0.066 + dx, 0.088, 0.098), (0.066 + dx * 1.35, 0.070, 0.140), 0.0042)
        d = np.maximum(d, -ded)
    # bracos cruzados no peito
    br = np.minimum(capsula(AX, Y, Z, (0.108, 0.318, 0.020), (0.131, 0.248, 0.056), 0.031, 0.025),
                    capsula(AX, Y, Z, (0.131, 0.248, 0.056), (0.052, 0.236, 0.096), 0.025, 0.022))
    mao = elipsoide(AX, Y, Z, (0.040, 0.238, 0.098), (0.030, 0.028, 0.018))
    br = smin(br, mao, 0.012)
    d = np.minimum(np.maximum(d, -np.maximum(np.abs(br) - 0.0045, -d - 0.010)), br)  # idem: sulco fundo soltaria o braco
    for dy in (-0.012, 0.004, 0.018):
        ded = capsula(AX, Y, Z, (0.050, 0.236 + dy, 0.116), (0.006, 0.236 + dy * 1.2, 0.116), 0.0040)
        d = np.maximum(d, -ded)
    # sulcos geometricos do ventre
    for y0 in (0.190, 0.160, 0.130):
        s = np.sqrt((Y - y0 - 0.42 * AX) ** 2 + np.minimum(d + 0.0012, 0) ** 2 * 0.35) - 0.0054
        s = np.maximum(s, np.maximum(0.03 - Z, AX - 0.052))
        d = np.maximum(d, -s)
    # costas: espinha e sulcos
    esp = np.sqrt(X ** 2 + np.minimum(d + 0.0012, 0) ** 2 * 0.35) - 0.0058
    d = np.maximum(d, -np.maximum(esp, np.maximum(Z + 0.02, np.maximum(0.12 - Y, Y - 0.43))))
    for y0 in (0.215, 0.265, 0.315):
        s = np.sqrt((Y - y0 + 0.55 * AX) ** 2 + np.minimum(d + 0.0012, 0) ** 2 * 0.35) - 0.0058
        d = np.maximum(d, -np.maximum(s, np.maximum(Z + 0.03, AX - 0.085)))
    # base de seixo, chata embaixo
    base = elipsoide(X, Y, Z, (0, 0.030, 0.022), (0.172, 0.040, 0.140))
    base = smin(base, cilindro(X / 1.18, Y, Z, 0.0, 0.040, 0.128, 0.010, cz=0.022), 0.012)
    d = smin(d, base, 0.006)
    return np.maximum(d, -Y)


def _girar_y(X, Z, cx, cz, graus):
    a = np.radians(graus)
    x, z = X - cx, Z - cz
    return x * np.cos(a) - z * np.sin(a), x * np.sin(a) + z * np.cos(a)


def onca(X, Y, Z):
    """Onca-pintada deitada, cabeca virada para quem olha, rosetas em sulco no pelo."""
    k = 0.0043 / 0.0045  # cabe em 0,49 m de bloco
    return _onca(X / k, Y / k, Z / k) * k


def _onca(X, Y, Z):
    AZ = np.abs(Z)
    # tronco
    d = elipsoide(X, Y, Z, (-0.045, 0.138, 0), (0.160, 0.076, 0.070))
    d = smin(d, elipsoide(X, Y, Z, (0.075, 0.158, 0), (0.090, 0.092, 0.074)), 0.05)
    d = smin(d, elipsoide(X, Y, AZ, (-0.135, 0.128, 0.040), (0.080, 0.086, 0.050), giro_z=-12), 0.018)
    ombro = elipsoide(X, Y, AZ, (0.082, 0.140, 0.050), (0.052, 0.078, 0.036), giro_z=14)
    d = smin(d, ombro, 0.014)
    # pescoco
    d = smin(d, capsula(X, Y, Z, (0.085, 0.190, 0.004), (0.118, 0.262, 0.026), 0.070, 0.056), 0.035)
    # patas da frente
    perna = smin(capsula(X, Y, AZ, (0.080, 0.082, 0.056), (0.182, 0.066, 0.056), 0.030, 0.025),
                 elipsoide(X, Y, AZ, (0.204, 0.062, 0.056), (0.036, 0.024, 0.029)), 0.012)
    d = smin(d, perna, 0.008)
    # patas de tras
    tras = smin(capsula(X, Y, AZ, (-0.150, 0.068, 0.074), (-0.066, 0.060, 0.082), 0.026, 0.021),
                elipsoide(X, Y, AZ, (-0.046, 0.058, 0.083), (0.032, 0.020, 0.025)), 0.012)
    d = smin(d, tras, 0.008)
    # cauda enrolada na frente
    cauda = curva([(-0.196, 0.110, -0.010), (-0.222, 0.074, 0.030), (-0.205, 0.060, 0.082), (-0.150, 0.056, 0.112), (-0.085, 0.056, 0.118), (-0.040, 0.058, 0.114)], 6)
    d = smin(d, fio(X, Y, Z, cauda, 0.0170), 0.008)
    # rosetas: aneis em sulco espalhados pelo corpo
    rng = np.random.default_rng(7)
    pts = []
    for _ in range(4000):
        c = np.array([rng.uniform(-0.20, 0.125), rng.uniform(0.085, 0.245), 0.0])
        if all(np.hypot(*(c - q)[:2]) > 0.044 for q in pts):
            pts.append(c)
    sul = np.full(np.broadcast(X, Y, Z).shape, 1.0)
    for c in pts:
        rr = np.hypot(X - c[0], Y - c[1])
        sul = np.minimum(sul, np.abs(rr - 0.0130) - 0.0043)
    pele = np.clip((AZ - 0.022) / 0.02, 0, 1)
    livre = np.clip(np.minimum(perna, tras) / 0.008, 0, 1) * np.clip((0.235 - Y) / 0.02, 0, 1)
    d = d + 0.0062 * np.clip(-sul / 0.0034, 0, 1) * pele * livre
    # cabeca, no sistema dela: +w para frente
    u, w = _girar_y(X, Z, 0.132, 0.040, -38)
    U, H = np.abs(u), Y - 0.300
    c = elipsoide(u, H, w, (0, 0.006, 0), (0.063, 0.057, 0.064))
    c = smin(c, elipsoide(U, H, w, (0.036, -0.014, 0.026), (0.030, 0.030, 0.034)), 0.020)
    foc = smin(elipsoide(U, H, w, (0.017, -0.018, 0.074), (0.024, 0.021, 0.026)), elipsoide(u, H, w, (0, 0.000, 0.060), (0.021, 0.024, 0.040)), 0.012)
    foc = smin(foc, elipsoide(u, H, w, (0, -0.040, 0.066), (0.021, 0.014, 0.022)), 0.008)
    c = smin(c, foc, 0.016)
    c = smin(c, elipsoide(U, H, w, (0.026, 0.028, 0.048), (0.021, 0.009, 0.014), giro_z=16), 0.010)
    ore = elipsoide(U, H, w, (0.047, 0.060, -0.004), (0.022, 0.024, 0.0115), giro_z=-24)
    ore = np.maximum(ore, -elipsoide(U, H, w, (0.047, 0.061, 0.010), (0.013, 0.015, 0.0095), giro_z=-24))
    c = smin(c, ore, 0.010)
    orb = elipsoide(U, H, w, (0.029, 0.012, 0.064), (0.0190, 0.0130, 0.0150), giro_z=14)
    c = np.maximum(c, -orb)
    c = smin(c, elipsoide(U, H, w, (0.028, 0.011, 0.052), (0.0112, 0.0082, 0.0105)), 0.002)
    nariz = elipsoide(u, H, w, (0, 0.004, 0.096), (0.0145, 0.0095, 0.0085))
    c = smin(c, nariz, 0.004)
    corte = np.maximum(np.abs(u) - 0.0042, np.maximum(H + 0.004, -0.030 - H))
    boca = np.abs(H + 0.031 - 0.20 * U) - 0.0050
    c = np.maximum(c, -np.maximum(np.maximum(boca, U - 0.038), 0.050 - w))
    c = np.maximum(c, -np.maximum(corte, 0.092 - w))
    for hx, hy in ((0.014, 0.046), (0.034, 0.045), (0.0, 0.058)):
        c = np.maximum(c, -np.maximum(np.sqrt((U - hx) ** 2 + (H - hy) ** 2) - 0.0055, -w) - 0.0) if hx else c
    d = smin(d, c, 0.012)
    # dedos
    for dz in (-0.0095, 0.0095):
        ded = capsula(X, Y, AZ, (0.214, 0.078, 0.056 + dz), (0.246, 0.056, 0.056 + dz * 1.2), 0.0046)
        d = np.maximum(d, -ded)
    d = np.minimum(d, caixa(X, Y, Z, (0, 0.022, 0.012), (0.244, 0.022, 0.128), 0.006))
    return np.maximum(d, -Y)
