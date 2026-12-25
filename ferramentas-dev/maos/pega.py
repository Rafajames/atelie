"""Fecha a mão em volta de um cabo: acha os ângulos dos dedos por contato (cápsulas) e deforma a malha
com quatérnios duais, para os nós dos dedos não murcharem quando dobram."""
import numpy as np
from scipy.optimize import least_squares

DEDOS = (2, 3, 4, 5)


def nrm(a):
    a = np.asarray(a, float)
    return a / max(np.linalg.norm(a), 1e-12)


def rot(eixo, ang):
    x, y, z = nrm(eixo)
    c, s = np.cos(ang), np.sin(ang)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
                     [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
                     [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def rot_entre(a, b):
    a, b = nrm(a), nrm(b)
    e = np.cross(a, b)
    s = np.linalg.norm(e)
    if s < 1e-9:
        return np.eye(3)
    return rot(e / s, np.arctan2(s, a @ b))


def dist_seg(p1, q1, p2, q2):
    """Distância entre dois segmentos."""
    d1, d2, r = q1 - p1, q2 - p2, p1 - p2
    a, e, f = d1 @ d1, d2 @ d2, d2 @ r
    c, b = d1 @ r, d1 @ d2
    den = a * e - b * b
    s = np.clip((b * f - c * e) / den, 0, 1) if den > 1e-14 else 0.0
    t = (b * s + f) / e
    if t < 0:
        t, s = 0.0, np.clip(-c / a, 0, 1)
    elif t > 1:
        t, s = 1.0, np.clip((b - c) / a, 0, 1)
    return np.linalg.norm(p1 + d1 * s - p2 - d2 * t)


def quat(R):
    t = np.trace(R)
    if t > 0:
        s = 2 * np.sqrt(t + 1)
        q = [s / 4, (R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s]
    else:
        i = int(np.argmax(np.diag(R)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = 2 * np.sqrt(max(1 + R[i, i] - R[j, j] - R[k, k], 1e-12))
        q = [0, 0, 0, 0]
        q[0] = (R[k, j] - R[j, k]) / s
        q[1 + i] = s / 4
        q[1 + j] = (R[j, i] + R[i, j]) / s
        q[1 + k] = (R[k, i] + R[i, k]) / s
    return nrm(q)


def qmul(a, b):
    w1, x1, y1, z1 = np.moveaxis(a, -1, 0)
    w2, x2, y2, z2 = np.moveaxis(b, -1, 0)
    return np.stack([w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
                     w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2], -1)


class Mao:
    def __init__(self, braco, lado):
        self.b, self.lado = braco, lado
        s = '.' + lado
        c, t = braco.cabeca, braco.cauda
        self.punho = c['wrist' + s]
        L = nrm(c['finger3-1' + s] - self.punho)
        R = c['finger2-1' + s] - c['finger5-1' + s]
        R = nrm(R - L * (R @ L))
        P = np.cross(L, R) if lado == 'L' else np.cross(R, L)
        self.L, self.R, self.P = L, R, P
        self.j = {k: [c[f'finger{k}-{i}{s}'] for i in (1, 2, 3)] + [t[f'finger{k}-3{s}']] for k in (1, 2, 3, 4, 5)}
        self.meta = {k: (c[f'metacarpal{k-1}{s}'], t[f'metacarpal{k-1}{s}']) for k in DEDOS}
        # cápsula de pele de cada falange: raio e quanto ela fica deslocada do osso para o lado da palma
        self.raio = {1: [.0150, .0115, .0100], 2: [.0110, .0105, .0085], 3: [.0112, .0100, .0080],
                     4: [.0105, .0096, .0078], 5: [.0092, .0082, .0066]}
        self.desvio = {1: [.0, .0, .0], 2: [.0060, .0050, .0], 3: [.0085, .0048, .0],
                       4: [.0080, .0045, .0], 5: [.0053, .0031, .0]}
        self.palma = {2: .0198, 3: .0245, 4: .0240, 5: .0180}
        self.eixo = {}
        for k in DEDOS:
            d = nrm(self.j[k][3] - self.j[k][0])
            pf = nrm(P - d * (P @ d))
            self.eixo[k] = nrm(np.cross(d, pf))
        d = nrm(self.j[1][3] - self.j[1][1])
        # o polegar dobra atravessando a palma, na direção dos dedos menores
        alvo = nrm(-R * 0.75 + P * 0.65)
        self.eixo[1] = nrm(np.cross(d, nrm(alvo - d * (alvo @ d))))

    # ---- cinemática -------------------------------------------------------
    def dedo(self, k, q):
        """q = flexão MCP, abdução MCP, flexão PIP, flexão DIP. Devolve juntas e transformações."""
        j = self.j[k]
        e = self.eixo[k]
        R1 = rot(self.P, q[1]) @ rot(e, q[0])
        R2 = R1 @ rot(e, q[2])
        R3 = R2 @ rot(e, q[3])
        p0 = j[0]
        p1 = p0 + R1 @ (j[1] - j[0])
        p2 = p1 + R2 @ (j[2] - j[1])
        p3 = p2 + R3 @ (j[3] - j[2])
        return [p0, p1, p2, p3], [R1, R2, R3]

    def polegar(self, q):
        """q = rotação livre na base (vetor de rotação), flexão MCP, flexão IP."""
        j = self.j[1]
        ang = np.linalg.norm(q[:3])
        R1 = rot(q[:3], ang) if ang > 1e-9 else np.eye(3)
        R2 = R1 @ rot(self.eixo[1], q[3])
        R3 = R2 @ rot(self.eixo[1], q[4])
        p0 = j[0]
        p1 = p0 + R1 @ (j[1] - j[0])
        p2 = p1 + R2 @ (j[2] - j[1])
        p3 = p2 + R3 @ (j[3] - j[2])
        return [p0, p1, p2, p3], [R1, R2, R3]

    def capsulas(self, k, p, Rs):
        """Segmentos do meio da carne (não do osso) de cada falange."""
        return [(p[i] + Rs[i] @ self.P * self.desvio[k][i], p[i + 1] + Rs[i] @ self.P * self.desvio[k][i]) for i in range(3)]

    def fechar(self, r, inclina=0.25, folga=0.001, polegar='indicador', recuo=-0.012, alinha=0.85, verboso=False):
        """Fecha a mão num cabo de raio r. `inclina` é o ângulo do cabo atravessado na palma e `recuo` a posição
        do cabo em relação à linha dos nós dos dedos (negativo = mais para o punho)."""
        H = nrm(np.cos(inclina) * self.R + np.sin(inclina) * self.L)
        juntas = np.mean([self.j[k][0] for k in DEDOS], 0)
        # altura do cabo: encosta na palma
        a0 = juntas + self.L * recuo
        alt = []
        for k in DEDOS:
            m0, m1 = self.meta[k]
            q = m1 + self.L * recuo
            h = (q - a0) @ H
            alt.append((q - (a0 + H * h)) @ self.P + self.palma[k])
        alt = np.sort(alt)
        altura = r + alt[-2] - 0.002
        c = a0 + self.P * altura
        a, b = c - H * 0.2, c + H * 0.2
        self.cabo, self.H, self.r = (a, b), H, r

        # dedos paralelos, enrolando na perpendicular do cabo
        Lp = nrm(np.cos(inclina) * self.L - np.sin(inclina) * self.R)
        abd = {}
        for k in DEDOS:
            d = self.j[k][3] - self.j[k][0]
            d = nrm(d - self.P * (d @ self.P))
            abd[k] = alinha * np.arctan2(np.cross(d, Lp) @ self.P, d @ Lp)

        def fecha(k, ab):
            """Fecha o dedo aos poucos; cada falange para quando encosta no cabo ou na palma."""
            q = np.array([np.radians(8), ab, np.radians(12), np.radians(8)])
            vel = np.radians([0.9, 0, 1.1, 0.75])
            lim = np.array([np.radians(92), 9, np.radians(108), np.radians(72)])
            livre = [True, True, True]
            for _ in range(400):
                if not any(livre):
                    break
                n = q.copy()
                for g, i in ((0, 0), (1, 2), (2, 3)):
                    if livre[g]:
                        n[i] = min(n[i] + vel[i], lim[i])
                        if n[i] >= lim[i]:
                            livre[g] = False
                pp, RR = self.dedo(k, n)
                cap = self.capsulas(k, pp, RR)
                bateu = False
                for s_ in range(3):
                    d = dist_seg(*cap[s_], a, b) - (r + self.raio[k][s_] - folga)
                    if s_ == 2:
                        for kk in DEDOS:
                            m0, m1 = self.meta[kk]
                            d = min(d, dist_seg(*cap[2], m0, m1 - (m1 - m0) * .15) - (self.palma[kk] + self.raio[k][2] - 0.004))
                    if d < 0:
                        for g in range(s_ + 1):
                            livre[g] = False
                        bateu = True
                if bateu:
                    # tenta de novo só com as juntas que ainda podem andar
                    continue
                q = n
            return q

        self.q, dd = {}, {}
        for k in DEDOS:
            ab = abd[k]
            for _ in range(12):
                q = fecha(k, ab)
                pp, RR = self.dedo(k, q)
                cap = self.capsulas(k, pp, RR)
                if k == 2:
                    break
                falta = min(dist_seg(*cap[i], *dd[k - 1][i]) - (self.raio[k][i] + self.raio[k - 1][i]) for i in range(3))
                if falta > -0.0022:
                    break
                ab += np.radians(1.5) * (1 if np.cross(self.P, self.L) @ self.R < 0 else -1)
            self.q[k], dd[k] = q, cap
        rp = self.raio[1]

        def cpol(x):
            p, _ = self.polegar(x)
            res = []
            if polegar == 'indicador':
                # polpa do polegar por cima da falange média do indicador e do médio
                al = 0.5 * (dd[2][1][0] + dd[2][1][1]) * 0.6 + 0.4 * 0.5 * (dd[3][1][0] + dd[3][1][1])
                fora = nrm(al - (a + H * ((al - a) @ H)))
                alvo = al + fora * (self.raio[2][1] + rp[2] - 0.0015)
                res += list(1.0 * (0.4 * p[2] + 0.6 * p[3] - alvo))
            else:
                # polegar esticado apoiado no cabo, acima do indicador
                h = (dd[2][0][0] - a) @ H
                alvo = a + H * (h + polegar) + nrm(-self.L * 0.8 + self.P * 0.6) * (r + rp[2] - 0.0015)
                res += list(1.0 * (0.45 * p[2] + 0.55 * p[3] - alvo))
            for s in range(3):
                d = dist_seg(p[s], p[s + 1], a, b) - (r + rp[s])
                res.append(5 * min(0, d + 0.002))
                for k in DEDOS:
                    for t in range(3):
                        d = dist_seg(p[s], p[s + 1], *dd[k][t]) - (rp[s] + self.raio[k][t])
                        res.append((1.5 if s == 0 else 5) * min(0, d + 0.0015))
            res += list(0.0035 * np.array(x[:3]))
            res.append(0.004 * (x[3] - 0.4))
            res.append(0.004 * (x[4] - 0.5))
            res.append(0.3 * max(0, np.linalg.norm(x[:3]) - 1.1))
            return np.array(res) * 1000

        melhor = None
        lo, hi = [-1.3] * 3 + [-0.1, -0.1], [1.3] * 3 + [1.0, 1.2]
        for ini in ([0, 0, 0], self.eixo[1] * 0.5, self.eixo[1] * 0.4 + self.L * 0.4, self.eixo[1] * 0.4 - self.L * 0.4,
                    self.R * 0.4 + self.eixo[1] * 0.4, -self.R * 0.4 + self.eixo[1] * 0.4):
            t = least_squares(cpol, np.concatenate([ini, [0.4, 0.5]]), bounds=(lo, hi), max_nfev=200)
            if melhor is None or t.cost < melhor.cost:
                melhor = t
        self.qp = melhor.x
        if verboso:
            print('  polegar %.2f altura %.1f mm' % (melhor.cost, altura * 1000))
            for k in DEDOS:
                print('  dedo', k, np.degrees(self.q[k]).round(0), [round((dist_seg(*dd[k][i], a, b) - r - self.raio[k][i]) * 1000, 1) for i in range(3)])
            print('  polegar', np.degrees(self.qp).round(0))

    # ---- deformação -------------------------------------------------------
    def transformacoes(self, F_mao=None, torcao=0.0):
        """Transformação rígida de cada osso. F_mao: direção punho->cotovelo desejada, no espaço da mão parada."""
        s = '.' + self.lado
        T = {n: (np.eye(3), np.zeros(3)) for n in self.b.nomes}

        def sobre(R, p):
            return R, p - R @ p
        for k in DEDOS:
            p, Rs = self.dedo(k, self.q[k])
            for i in range(3):
                R = Rs[i]
                T[f'finger{k}-{i+1}{s}'] = (R, p[i] - R @ self.j[k][i])
        p, Rs = self.polegar(self.qp)
        for i in range(3):
            T[f'finger1-{i+1}{s}'] = (Rs[i], p[i] - Rs[i] @ self.j[1][i])
        if F_mao is not None:
            cot = self.b.cabeca['lowerarm01' + s]
            F0 = nrm(cot - self.punho)
            Rf = rot(F_mao, torcao) @ rot_entre(F0, F_mao)
            Rm = rot(F_mao, torcao * 0.5) @ rot_entre(F0, F_mao)
            T['lowerarm01' + s] = sobre(Rf, self.punho)
            T['lowerarm02' + s] = sobre(Rm, self.punho)
            for n in ('upperarm01', 'upperarm02'):
                T[n + s] = sobre(Rf, self.punho)
        self.T = T
        return T

    def deformar(self, v=None, W=None):
        v = self.b.v if v is None else v
        W = self.b.W if W is None else W
        qr, qd = [], []
        for n in self.b.nomes:
            R, t = self.T[n]
            q = quat(R)
            if q[0] < 0:
                q = -q
            qr.append(q)
            qd.append(0.5 * qmul(np.array([0, *t]), q))
        qr, qd = np.array(qr), np.array(qd)
        ref = qr[W.argmax(1)]
        sinal = np.sign(np.einsum('ik,jk->ij', ref, qr))
        sinal[sinal == 0] = 1
        w = W * sinal
        br, bd = w @ qr, w @ qd
        n = np.linalg.norm(br, axis=1, keepdims=True)
        br, bd = br / n, bd / n
        vq = np.concatenate([np.zeros((len(v), 1)), v], 1)
        conj = br * np.array([1, -1, -1, -1])
        r = qmul(qmul(br, vq), conj)[:, 1:]
        t = 2 * qmul(bd, conj)[:, 1:]
        return r + t
