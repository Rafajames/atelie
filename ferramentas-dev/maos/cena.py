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

    def manga(self, ini=0.102, fim=0.56, n=30, semente=1):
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
        an, dob = [], []
        prof = [  # (s, folga sobre o braço) : boca virada para dentro, duas voltas de punho dobrado e corpo da manga
            (.030, .0005), (.012, .0012), (.004, .0030), (.000, .0060), (.0015, .0088), (.007, .0102), (.018, .0108), (.028, .0108), (.0335, .0100), (.0355, .0078),
            (.0370, .0098), (.041, .0126), (.050, .0136), (.060, .0136), (.0665, .0126), (.0690, .0098), (.0705, .0080)]
        corpo = np.linspace(.080, fim - ini, 20)
        for s_, g in prof:
            an.append((ini + s_, g, .35))
        for s_ in corpo:
            an.append((ini + s_, .0095 + .012 * np.clip((s_ - .07) / .15, 0, 1) + .012 * np.clip((s_ - .2) / .3, 0, 1), 1.0))
        out = []
        for s_, g, am in an:
            k = min(s_, .235)
            c = self.punho + F * s_ + U * np.polyval(cx, min(k, .20)) + V * np.polyval(cy, min(k, .20))
            r = raio(s_)
            r = r * (1 - .25 * np.clip((s_ - .2) / .3, 0, 1)) + .25 * np.clip((s_ - .2) / .3, 0, 1) * r.mean()
            d = np.zeros(n)
            for i in range(n):
                p = Vector((np.cos(t[i]) * 1.1 + semente * 7, np.sin(t[i]) * 1.1, s_ * 30 + .8 * np.sin(t[i] + semente)))
                a = noise.noise(p)
                a2 = noise.noise(p * 2.1 + Vector((3, 5, 9)))
                d[i] = .0062 * (1 - abs(a) * 3.2) + .0026 * a2
            r = r + g + d * am * (1 if am == 1 else 1) * np.clip(.35 + (s_ - ini) / .10, 0, 1)
            out.append(c + np.outer(r * np.cos(t), U) + np.outer(r * np.sin(t), V))
        v, f = fer.loft(out, tampa0=False, tampa1=True)
        # orientação das faces para fora
        a, b_, c_ = v[f[n * 20][0]], v[f[n * 20][1]], v[f[n * 20][2]]
        cen = np.mean([v[i] for i in f[n * 20]], 0)
        eixo = self.punho + F * ((cen - self.punho) @ F)
        if np.cross(b_ - a, c_ - a) @ (cen - eixo) < 0:
            f = [x[::-1] for x in f]
        return v, f, U, V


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
    """Mão espalmada por cima do bloco de lixa, dedos levemente dobrados e polegar apoiado do lado."""
    g = np.radians
    m.q = {2: np.array([g(16), g(-4), g(24), g(14)]), 3: np.array([g(20), g(-2), g(26), g(14)]),
           4: np.array([g(20), g(0), g(27), g(14)]), 5: np.array([g(16), g(4), g(26), g(14)])}
    m.qp = np.concatenate([m.eixo[1] * .25 + m.L * (-.35 if m.lado == 'L' else .35), [g(18), g(24)]])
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
    }
    return pecas, bracos
