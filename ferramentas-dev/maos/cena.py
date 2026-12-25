"""Monta braços, mangas e ferramentas em objetos do Blender, nos eixos combinados do jogo."""
import numpy as np
import bpy
from corpo import Braco
from pega import Mao, nrm, rot
import ferramentas as fer


def bl(v):
    """glTF (Y para cima) -> Blender (Z para cima)."""
    v = np.asarray(v, float)
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def gl(v):
    v = np.asarray(v, float)
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def alvos(l):
    return [('macrodetails/caucasian-male-young', .5), ('macrodetails/african-male-young', .5),
            ('macrodetails/universal-male-young-maxmuscle-averageweight', 1.0),
            (f'hands/{l}-hand-fingers-diameter-incr', .6), (f'arms/{l}-lowerarm-muscle-incr', .35)]


class BracoPosado:
    def __init__(self, dados, lado, raio, H, azimute, centro, extensao=.30, ulnar=.12, inclina=.25, pose=None, **kw):
        b = Braco(dados, lado, alvos(lado.lower()))
        m = Mao(b, lado)
        self.b, self.m, self.lado = b, m, lado
        if pose is None:
            m.fechar(raio, inclina=inclina, **kw)
        else:
            pose(m)
        e, u = extensao, ulnar
        Fm = nrm(-m.L * np.cos(e) * np.cos(u) - m.P * np.sin(e) - m.R * np.sin(u))
        m.transformacoes(Fm)
        v = m.deformar()
        # base da mão -> base da ferramenta
        def base(h, f):
            h = nrm(h)
            a = nrm(f - h * (f @ h))
            return np.stack([h, a, np.cross(h, a)], 1)
        M = base(np.asarray(H, float), np.asarray(azimute, float)) @ base(m.H, Fm).T
        c = (m.cabo[0] + m.cabo[1]) / 2
        self.M, self.c0, self.C = M, c, np.asarray(centro, float)
        self.v = (v - c) @ M.T + self.C
        self.F = M @ Fm
        self.punho = M @ (m.punho - c) + self.C
        self.s = (self.v - self.punho) @ self.F     # distância do punho ao longo do antebraço

    def manga(self, ini=0.102, fim=0.56, n=56, semente=1):
        """Manga de linho arregaçada, justa no antebraço e com dobras."""
        from mathutils import noise, Vector
        F = self.F
        U = nrm(np.cross(F, [0, 1, 0.13]))
        V = np.cross(F, U)
        W = self.b.W
        sel = (self.s > .03) & (self.s < .215)
        q = self.v[sel] - self.punho
        s = q @ F
        x, y = q @ U, q @ V
        # centro e raio do antebraço ao longo do comprimento
        cx, cy = np.polyfit(s, x, 2), np.polyfit(s, y, 2)
        px, py = x - np.polyval(cx, s), y - np.polyval(cy, s)
        th, ro = np.arctan2(py, px), np.hypot(px, py)
        def linha(s, th):
            f = [np.ones_like(th), np.cos(th), np.sin(th), np.cos(2 * th), np.sin(2 * th)]
            return np.stack([g * s ** k for g in f for k in (0, 1, 2)], -1)
        co = np.linalg.lstsq(linha(s, th), ro, rcond=None)[0]
        t = np.arange(n) / n * 2 * np.pi
        def raio(s_):
            k = min(s_, .20)
            r = linha(np.full(n, k), t) @ co
            return r
        an = []
        prof = [  # (s, folga sobre o braço): boca virada para dentro, duas voltas de punho dobrado e corpo da manga
            (.030, .0005), (.012, .0012), (.004, .0030), (.000, .0060), (.0015, .0088), (.007, .0104), (.012, .0109), (.018, .0111), (.024, .0111), (.029, .0108), (.0335, .0098), (.0355, .0076),
            (.0370, .0098), (.041, .0127), (.046, .0137), (.052, .0140), (.058, .0139), (.063, .0133), (.0668, .0120), (.0690, .0096), (.0708, .0080)]
        for s_, g in prof:
            an.append((ini + s_, g, .30))
        for s_ in np.linspace(.076, fim - ini, 62):
            an.append((ini + s_, .0088 + .013 * np.clip((s_ - .07) / .15, 0, 1) + .012 * np.clip((s_ - .2) / .3, 0, 1), 1.0))
        out = []
        for s_, g, am in an:
            k = min(s_, .20)
            c = self.punho + F * s_ + U * np.polyval(cx, k) + V * np.polyval(cy, k)
            r = raio(s_)
            z = np.clip((s_ - .2) / .3, 0, 1)
            r = r * (1 - .3 * z) + .3 * z * r.mean()
            d = np.zeros(n)
            for i in range(n):
                g1 = s_ * 17 + .55 * np.sin(t[i] * 2 + semente) + .35 * np.sin(t[i] + 2 * semente)   # dobras tortas em volta do braço
                a = noise.noise(Vector((np.cos(t[i]) * .75 + semente * 7, np.sin(t[i]) * .75, g1)))
                a2 = noise.noise(Vector((np.cos(t[i]) * 1.7 + 3, np.sin(t[i]) * 1.7 + semente * 5, g1 * 1.9)))
                d[i] = .0085 * (max(0, 1 - abs(a) * 4.2) ** 1.5 - .35) + .0034 * a2
            forca = am if am < 1 else np.clip(.35 + (s_ - ini - .07) / .07, 0, 1)
            r = r + g + d * forca
            out.append(c + np.outer(r * np.cos(t), U) + np.outer(r * np.sin(t), V))
        v, f = fer.loft(out, tampa0=False, tampa1=True)
        # UV em tira: volta x comprimento, em metros
        comp = np.concatenate([[0], np.cumsum([np.linalg.norm(out[i + 1] - out[i], axis=1).mean() for i in range(len(out) - 1)])])
        uv = []
        for q in f:
            j = np.array([x % n for x in q], float)
            if len(v) - 1 in q:
                uv.append([(.30 + .0004 * k, comp[-1] + .001 * k) for k in range(len(q))])
                continue
            if j.max() - j.min() > n / 2:
                j[j < n / 2] += n
            uv.append([(j[k] / n * .30, comp[x // n]) for k, x in enumerate(q)])
        # orientação das faces para fora
        a, b_, c_ = v[f[n * 40][0]], v[f[n * 40][1]], v[f[n * 40][2]]
        cen = np.mean([v[i] for i in f[n * 40]], 0)
        eixo = self.punho + F * ((cen - self.punho) @ F)
        if np.cross(b_ - a, c_ - a) @ (cen - eixo) < 0:
            f = [x[::-1] for x in f]
            uv = [x[::-1] for x in uv]
        return v, f, uv


def malha(nome, v, f, suave=True):
    me = bpy.data.meshes.new(nome)
    me.from_pydata([tuple(p) for p in bl(v)], [], f)
    me.validate()
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    if suave:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o


def pose_lixa(m):
    """Mão espalmada por cima do bloco de lixa: dedos passam da borda da frente e dobram, polegar segura o lado."""
    g = np.radians
    ab = {2: 2, 3: 1, 4: 1, 5: 3}
    s = 1 if m.lado == 'L' else -1
    fl = {2: (12, 44, 22), 3: (16, 46, 24), 4: (16, 46, 24), 5: (12, 44, 22)}
    m.q = {k: np.array([g(fl[k][0]), g(ab[k]) * s, g(fl[k][1]), g(fl[k][2])]) for k in fl}
    m.qp = np.concatenate([m.eixo[1] * .30 + m.L * (-.30 * s), [g(12), g(22)]])
    m.H = m.R
    c = np.mean([m.j[k][0] for k in (2, 3, 4, 5)], 0)
    m.cabo = (c, c)


def montar(dados):
    """Devolve dict nome -> lista de (objeto, tipo de material, info)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pecas = {}
    for nome, fn in fer.TODAS.items():
        pecas[nome] = [(malha(f'{nome}_{i}', v, f), mat, None) for i, (v, f, mat) in enumerate(fn())]
    bracos = {
        'MaoCinzel': BracoPosado(dados, 'L', .0090, [0, 1, 0], [-.50, 0, .866], [0, .112, 0]),
        'MaoMartelo': BracoPosado(dados, 'R', .0152, -fer.EIXO, [.0, -.16, .987], np.array([0, fer.ALT, 0]) + fer.EIXO * .172, inclina=.22),
        'MaoLixa': BracoPosado(dados, 'L', .01, [.914, 0, .406], [-.38, .34, .86], [.002, .0555, .006], extensao=.34, ulnar=.05, pose=pose_lixa),
    }
    return pecas, bracos
