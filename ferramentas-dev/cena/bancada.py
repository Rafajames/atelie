"""Bancada do escultor e prato giratório, com textura e oclusão assadas.

uso: python3 bancada.py <assets> <saida.glb> [pasta_trabalho]
Depois: node otimizar.mjs <saida.glb> <final.glb>
"""
import sys, os, math, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, noise
import comum as C
from comum import caixa, cilindro, torno

TOPO = -0.036          # altura do tampo; o prato (3,5 cm) assenta em cima
FRENTE, FUNDO, LADO = -0.44, 0.47, 0.68


# ------------------------------------------------------------------ materiais (cor, rugosidade, metal)
class Mb(C.Mat):
    def fim(self, cor, rug, metal, po=0.0):
        """Guarda as entradas para as passadas de bake."""
        self.saida = (cor, rug, metal)
        self.m['ok'] = 1
        MATS[self.m.name] = self
        return self.m


MATS = {}


def mult(M, a, b):
    n = M.no('ShaderNodeMath', operation='MULTIPLY')
    for v, i in ((a, 0), (b, 1)):
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: M.liga(v, n.inputs[i])
    return n.outputs[0]


def usinado(M, cor, forca=.55, dist=.006):
    """Quinas gastas mais claras."""
    ao = M.no('ShaderNodeAmbientOcclusion', samples=8, inside=True, only_local=True)
    ao.inputs['Distance'].default_value = dist
    f = M.rampa(ao.outputs['AO'], [(0.45, 1.0), (0.80, 0.0)])
    r = M.rampa(M.ruido(M.coord(1.0), 22.0, 5), [(0.35, 0.1), (0.65, 1.0)])
    return M.mix(cor, (0.70, 0.55, 0.38), mult(M, mult(M, f, r), forca))


def madeira(nome, claro, escuro, eixo='X', po=.4, uso=.5, quinas=.5, escala=1.0):
    """Madeira procedural com veio, fibras, riscos de uso e pó de pedra."""
    M = Mb(nome)
    g = (1.6, 26, 26) if eixo == 'X' else (26, 1.6, 26) if eixo == 'Y' else (26, 26, 1.6)
    at = M.no('ShaderNodeAttribute', attribute_name='tabua', attribute_type='GEOMETRY')
    tc = M.no('ShaderNodeTexCoord')
    ad = M.no('ShaderNodeVectorMath', operation='ADD')
    M.liga(tc.outputs['Object'], ad.inputs[0]); M.liga(at.outputs['Vector'], ad.inputs[1])
    def mapa(e):
        mp = M.no('ShaderNodeMapping'); mp.inputs['Scale'].default_value = e; M.liga(ad.outputs[0], mp.inputs['Vector']); return mp.outputs['Vector']
    veio = M.ruido(mapa(tuple(x * .42 * escala for x in g)), 1.0, 5, 1.6)
    fibra = M.ruido(mapa(tuple(x * 9 * escala for x in g)), 1.0, 3, .2)
    fina = M.ruido(mapa(tuple((x * 30 if x > 2 else x * 5) * escala for x in g)), 1.0, 2, 0)
    c = M.mix(escuro, claro, M.rampa(veio, [(0.34, 0), (0.46, .75), (0.52, .35), (0.68, 1)]))
    c = M.mix(c, M.rampa(fibra, [(0.30, .58), (0.62, 1.10)]), .85, 'MULTIPLY')
    c = M.mix(c, M.rampa(fina, [(0.30, .70), (0.60, 1.08)]), .7, 'MULTIPLY')
    # tom próprio de cada tábua
    sp = M.no('ShaderNodeSeparateXYZ'); M.liga(at.outputs['Vector'], sp.inputs[0])
    fr = M.no('ShaderNodeMath', operation='FRACT'); M.liga(sp.outputs[2], fr.inputs[0])
    c = M.mix(c, M.rampa(fr.outputs[0], [(0, (.74, .72, .70)), (1, (1.14, 1.08, 1.0))]), .9, 'MULTIPLY')
    # manchas e riscos
    v = M.coord(1.0)
    c = M.mix(c, (.10, .065, .04), mult(M, M.rampa(M.ruido(v, 5.5, 7, .9), [(.60, 0), (.72, .62)]), uso))
    for k, rot in enumerate(((0, 0, .5), (0, 0, 1.9), (0, 0, -.7))):
        mp = M.no('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = rot; mp.inputs['Scale'].default_value = (3.2, 150, 1); mp.inputs['Location'].default_value = (k * 3.1, k * 1.7, 0)
        M.liga(tc.outputs['Object'], mp.inputs['Vector'])
        risco = M.rampa(M.ruido(mp.outputs[0], 1.0, 1), [(.70, 0), (.735, 1)])
        c = M.mix(c, (.75, .62, .46) if k % 2 == 0 else (.12, .08, .05), mult(M, risco, uso * .75))
    if quinas: c = usinado(M, c, quinas)
    altura = M.mix(fibra, veio, .35)
    rug = M.rampa(fibra, [(0.3, .82), (0.7, .60)])
    if po:
        n = M.no('ShaderNodeNewGeometry'); s = M.no('ShaderNodeSeparateXYZ'); M.liga(n.outputs['Normal'], s.inputs[0])
        cima = M.rampa(s.outputs['Z'], [(.7, 0), (.97, 1)])
        # mais pó perto do prato, com sopros irregulares
        p = M.no('ShaderNodeSeparateXYZ'); M.liga(n.outputs['Position'], p.inputs[0])
        cb = M.no('ShaderNodeCombineXYZ'); M.liga(p.outputs[0], cb.inputs[0]); M.liga(p.outputs[1], cb.inputs[1])
        L = M.no('ShaderNodeVectorMath', operation='LENGTH'); M.liga(cb.outputs[0], L.inputs[0])
        perto = M.rampa(L.outputs['Value'], [(.26, 1), (.40, .70), (.66, .20)])
        a = M.rampa(M.ruido(v, 7.0, 9, .6), [(.36, 0), (.66, 1)])
        b = M.rampa(M.ruido(v, 260.0, 2), [(.54, 0), (.64, 1)])
        gr = M.mix(a, b, .38)
        f = mult(M, mult(M, mult(M, cima, perto), gr), po)
        c = M.mix(c, (.66, .63, .575), f)
        rug = M.mix(rug, .95, f)
    M.relevo(altura, .8, .006)
    return M.fim(c, rug, 0.0)


def simples(nome, cor, rug=.6, metal=0.0, var=.5, esc=30.0, quinas=0.0, alvo=None):
    M = Mb(nome); v = M.coord(1.0)
    n = M.ruido(v, esc, 6, .4)
    c = M.mix(cor, M.rampa(n, [(.3, .55), (.7, 1.2)]), var, 'MULTIPLY')
    if alvo: c = M.mix(c, alvo, M.rampa(M.ruido(v, esc * 2.2, 6), [(.52, 0), (.66, .8)]))
    if quinas:
        ao = M.no('ShaderNodeAmbientOcclusion', samples=8, inside=True, only_local=True); ao.inputs['Distance'].default_value = .004
        c = M.mix(c, tuple(min(1, x * 2.2 + .1) for x in cor), M.rampa(ao.outputs['AO'], [(.5, quinas), (.85, 0)]))
    M.relevo(n, .3, .001)
    r = M.rampa(n, [(.3, min(1, rug * 1.2)), (.7, rug * .85)])
    return M.fim(c, r, metal)


def tampo_prato():
    """Tampo do prato: tábuas coladas, marcas de graus queimadas e um traço de sanguínea na frente."""
    m = madeira('prato', (.315, .180, .092), (.135, .066, .030), 'X', po=.36, uso=.5, quinas=0)
    M = MATS['prato']; c, rug, met = M.saida
    n = M.no('ShaderNodeNewGeometry'); s = M.no('ShaderNodeSeparateXYZ'); M.liga(n.outputs['Position'], s.inputs[0])
    at = M.no('ShaderNodeMath', operation='ARCTAN2'); M.liga(s.outputs[0], at.inputs[0]); M.liga(s.outputs[1], at.inputs[1])
    cb = M.no('ShaderNodeCombineXYZ'); M.liga(s.outputs[0], cb.inputs[0]); M.liga(s.outputs[1], cb.inputs[1])
    L = M.no('ShaderNodeVectorMath', operation='LENGTH'); M.liga(cb.outputs[0], L.inputs[0]); R = L.outputs['Value']
    def m2(op, a, b=0.0, cc=0.0):
        x = M.no('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b, cc)):
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: M.liga(v, x.inputs[i])
        return x.outputs[0]
    def marcas(n_, larg, r0, r1):
        passo = 2 * math.pi / n_
        d = m2('ABSOLUTE', m2('SUBTRACT', m2('FRACT', m2('ADD', m2('DIVIDE', at.outputs[0], passo), .5)), .5))
        arco = m2('MULTIPLY', m2('MULTIPLY', d, passo), R)
        return m2('MULTIPLY', m2('LESS_THAN', arco, larg), m2('MULTIPLY', m2('GREATER_THAN', R, r0), m2('LESS_THAN', R, r1)))
    f = m2('MAXIMUM', marcas(72, .0008, .272, .284), m2('MAXIMUM', marcas(24, .0011, .262, .284), marcas(4, .0018, .236, .284)))
    # círculos riscados no torno
    for r0 in (.12, .20, .2565):
        f = m2('MAXIMUM', f, m2('MULTIPLY', m2('LESS_THAN', m2('ABSOLUTE', m2('SUBTRACT', R, r0)), .0008), .8))
    n2 = M.rampa(M.ruido(M.coord(1.0), 60, 4), [(.3, .45), (.6, 1)])
    c = M.mix(c, (.045, .028, .018), mult(M, f, mult(M, n2, .85)))
    # traço de giz vermelho marcando a frente
    fr = m2('MULTIPLY', m2('LESS_THAN', m2('ABSOLUTE', s.outputs[0]), .0042), m2('MULTIPLY', m2('LESS_THAN', s.outputs[1], -.225), m2('GREATER_THAN', s.outputs[1], -.262)))
    giz = M.rampa(M.ruido(M.coord(1.0), 420, 2), [(.40, .15), (.55, 1)])
    c = M.mix(c, (.46, .10, .055), mult(M, fr, mult(M, giz, .9)))
    M.saida = (c, rug, met)
    return m


# ------------------------------------------------------------------ geometria
def tabua(o, sem):
    r = random.Random(sem)
    v = (r.uniform(-9, 9), r.uniform(-9, 9), r.uniform(-9, 9))
    a = o.data.attributes.new('tabua', 'FLOAT_VECTOR', 'FACE')
    a.data.foreach_set('vector', list(v) * len(o.data.polygons))
    return o


def lasca(x, y, r, mat, sem, z=TOPO):
    rr = random.Random(sem)
    bm = bmesh.new()
    pts = [Vector((rr.uniform(-1, 1), rr.uniform(-.8, .8), rr.uniform(0, .75))) * r for _ in range(9)]
    for p in pts: bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    zm = min(v.co.z for v in bm.verts)
    bm.transform(Matrix.Translation((x, y, z - zm - r * .04)) @ Matrix.Rotation(rr.uniform(0, 6), 4, 'Z'))
    me = bpy.data.meshes.new('lasca'); bm.to_mesh(me); bm.free()
    return C._obj('lasca', me, mat)


def construir():
    P = []  # partes da bancada
    tp = madeira('tampo', (.335, .205, .108), (.135, .072, .034), 'X', po=.40, uso=.75, quinas=.5)
    pe = madeira('pes', (.29, .18, .095), (.125, .07, .034), 'Z', po=0, uso=.5, quinas=.5)
    tr = madeira('travessa', (.29, .18, .095), (.125, .07, .034), 'X', po=.2, uso=.5, quinas=.5)
    cabo = madeira('cabo', (.46, .27, .12), (.26, .13, .052), 'X', po=.10, uso=.2, quinas=0, escala=2.0)
    aco = simples('aco', (.46, .455, .44), .40, 1.0, .5, 60, .5, (.20, .13, .085))
    ferro = simples('ferro', (.115, .11, .105), .52, .9, .5, 40, .7, (.21, .105, .05))
    couro = simples('couro', (.185, .078, .036), .62, 0, .6, 34, .12)
    linho = simples('linho', (.70, .63, .52), .95, 0, .35, 60)
    esp = simples('esponja', (.56, .36, .125), .98, 0, .7, 90)
    cerda = simples('cerda', (.62, .49, .30), .9, 0, .7, 160)
    marm = simples('caco', (.82, .80, .765), .72, 0, .22, 24)
    giz = simples('giz', (.47, .10, .055), .9, 0, .4, 80)
    cer = simples('ceramica', (.62, .585, .50), .35, 0, .3, 14, .6, (.44, .33, .22))
    agua = simples('agua', (.44, .46, .42), .08, 0, .05, 5)
    # tampo: 5 tábuas grossas
    n = 5; L = (FUNDO - FRENTE) / n
    rr = random.Random(5)
    for i in range(n):
        y0 = FRENTE + i * L
        dx0, dx1 = rr.uniform(-.012, .012), rr.uniform(-.012, .012); dz = rr.uniform(-.0008, .0)
        o = caixa('t%d' % i, (-LADO + dx0, y0 + .0014, TOPO - .062), (LADO + dx1, y0 + L - .0014, TOPO + dz), tp, .0035)
        P.append(tabua(o, 100 + i))
    # travessas e cavaletes
    for x in (-.50, .50):
        P.append(tabua(caixa('tv', (x - .045, FRENTE + .03, TOPO - .125), (x + .045, FUNDO - .03, TOPO - .062), madeira('tv%d' % (x > 0), (.29, .18, .095), (.125, .07, .034), 'Y', po=0, uso=.5, quinas=.5), .005), int(x * 10) + 40))
        for y, s in ((FRENTE + .10, -1), (FUNDO - .10, 1)):
            for k in (-1, 1):
                o = cilindro('pe', (x + k * .02, y, TOPO - .10), (x + k * .10, y + s * .07, -.95), .036, .032, pe, 6, suave=False); P.append(tabua(o, int(k * 3 + s * 7 + x * 20) + 80))
        P.append(tabua(caixa('br', (x - .09, FRENTE + .04, -.70), (x + .09, FUNDO - .04, -.655), tr, .004), int(x * 9) + 60))
    P.append(tabua(caixa('br2', (-.50, -.035, -.655), (.50, .055, -.61), tr, .004), 77))
    # pregos
    for i in range(n):
        for x in (-.50, .50):
            for dx in (-.018, .02):
                P.append(cilindro('prego', (x + dx, FRENTE + (i + .5) * L + dx, TOPO - .004), (x + dx, FRENTE + (i + .5) * L + dx, TOPO + .0012), .0052, .0046, ferro, 8))
    # estojo de couro com cinzéis, à esquerda
    ex, ey, ea = -.505, -.12, .22
    M0 = Matrix.Translation((ex, ey, TOPO)) @ Matrix.Rotation(ea, 4, 'Z')
    vs, fs = [], []; NX, NY = 14, 6
    for j in range(NY + 1):
        for i in range(NX + 1):
            u, v = i / NX - .5, j / NY - .5
            vs.append(M0 @ Vector((u * .235, v * .285, .0035 + .0022 * math.sin(u * 19 + v * 3) + (.012 * max(0, abs(u) - .42) * 12 * .5))))
    for j in range(NY):
        for i in range(NX): a = j * (NX + 1) + i; fs.append((a, a + 1, a + NX + 2, a + NX + 1))
    me = bpy.data.meshes.new('estojo'); me.from_pydata(vs, [], fs); me.update(); P.append(C._obj('estojo', me, couro, None, True))
    for i, (t, w) in enumerate((('p', .0075), ('g', .010), ('c', .008), ('m', .0085))):
        x = -.082 + i * .053; q = rr.uniform(-.012, .012)
        a, b = M0 @ Vector((x, .115 + q, .0165)), M0 @ Vector((x + q * .5, -.055 + q, .0135))
        P.append(cilindro('cz', a, b, w, w * .8, aco if i != 3 else cabo, 10))
        d = (b - a).normalized(); s = d.cross(Vector((0, 0, 1))).normalized()
        if i == 3: P.append(cilindro('cz', b, b + d * .07, .0052, .0045, aco, 8))
        else:
            bm = bmesh.new(); larg = {'p': .004, 'g': .012, 'c': .014}[t]; esp_ = .003
            c0 = [b + s * w * .7 + Vector((0, 0, .005)), b - s * w * .7 + Vector((0, 0, .005)), b - s * w * .7 - Vector((0, 0, .005)), b + s * w * .7 - Vector((0, 0, .005))]
            e = b + d * .045; c1 = [e + s * larg + Vector((0, 0, .0012)), e - s * larg + Vector((0, 0, .0012)), e - s * larg - Vector((0, 0, esp_ * .4)), e + s * larg - Vector((0, 0, esp_ * .4))]
            V = [bm.verts.new(p) for p in c0 + c1]
            for q4 in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)): bm.faces.new([V[k] for k in q4])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            me = bpy.data.meshes.new('fio'); bm.to_mesh(me); bm.free(); P.append(C._obj('fio', me, aco))
    # maceta de madeira deitada, atrás à esquerda
    a = Vector((-.50, .30, TOPO + .046)); d = Vector((math.cos(.5), math.sin(.5) * -1, 0)); d.normalize()
    P.append(torno('maceta', [(.036, 0), (.044, .012), (.047, .05), (.044, .088), (.036, .10)], madeira('maceta', (.40, .24, .115), (.21, .11, .048), 'Z', po=.12, uso=.5, quinas=.3, escala=1.5), 20))
    P[-1].matrix_world = Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    P.append(cilindro('cabo', a + d * .095, a + d * .235 - Vector((0, 0, .030)), .0125, .0155, cabo, 12))
    # pincel, esponja e tigela à direita, atrás
    a = Vector((.46, .27, TOPO + .014)); d = Vector((math.cos(2.5), math.sin(2.5), 0))
    P.append(torno('pincel', [(.007, 0), (.0105, .03), (.012, .07), (.009, .10), (.013, .112)], cabo, 12)); P[-1].matrix_world = Matrix.Translation(a) @ (-d).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    b = a - d * .110
    o = caixa('cerdas', (-.026, -.010, 0), (.026, .010, .058), cerda, .005); o.matrix_world = Matrix.Translation(b) @ (-d).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Translation((0, 0, .029)); P.append(o)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
    for v in bm.verts:
        p = v.co.normalized() * .62; q = v.co.lerp(p, .42); w = noise.noise(q * 5.5) * .07 + noise.noise(q * 14) * .03
        v.co = Vector((q.x * .115, q.y * .080, q.z * .055)) * (1 + w)
    bm.transform(Matrix.Translation((.545, -.02, TOPO + .026)) @ Matrix.Rotation(.4, 4, 'Z')); me = bpy.data.meshes.new('esponja'); bm.to_mesh(me); bm.free(); P.append(C._obj('esponja', me, esp, None, True))
    P.append(torno('tigela', [(.040, 0), (.046, .004), (.064, .022), (.074, .046), (.077, .052), (.073, .052), (.066, .030), (.066, .0301)], cer, 28, loc=(.555, .185, TOPO)))
    P.append(cilindro('agua', (.555, .185, TOPO + .026), (.555, .185, TOPO + .0365), .064, .0685, agua, 28))
    # compasso de ferro à direita, na frente
    cx, cy = .50, -.235
    for s in (-1, 1):
        pts = [Vector((cx + .085, cy + s * .002, TOPO + .0055)), Vector((cx + .045, cy + s * .034, TOPO + .0052)), Vector((cx - .01, cy + s * .043, TOPO + .0050)), Vector((cx - .062, cy + s * .030, TOPO + .0046)), Vector((cx - .098, cy + s * .010, TOPO + .0040))]
        R3 = Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(.75, 4, 'Z') @ Matrix.Translation((-cx, -cy, 0))
        for p0, p1 in zip(pts, pts[1:]): P.append(cilindro('comp', R3 @ p0, R3 @ p1, .0042, .0038, aco, 8))
    P.append(cilindro('comp', R3 @ Vector((cx + .085, cy, TOPO + .0005)), R3 @ Vector((cx + .085, cy, TOPO + .012)), .0095, .0095, ferro, 14))
    # giz de sanguínea e pano dobrado
    P.append(cilindro('giz', (.365, -.315, TOPO + .0058), (.425, -.338, TOPO + .0058), .0058, .0050, giz, 9))
    P.append(cilindro('giz', (-.335, -.345, TOPO + .0052), (-.300, -.330, TOPO + .0052), .0052, .0046, giz, 9))
    for k in range(3):
        vs, fs = [], []; NX, NY = 12, 9
        for j in range(NY + 1):
            for i in range(NX + 1):
                u, v = i / NX - .5, j / NY - .5
                bz = max(abs(u), abs(v)) * 2
                vs.append((u * (.20 - .008 * k) + .006 * noise.noise(Vector((v * 6, k, 0))), v * (.15 - .006 * k) + .006 * noise.noise(Vector((u * 6, k, 3))), .0065 * (k + 1) + .004 * noise.noise(Vector((u * 7, v * 7, k * 2.0))) - (.0075 * max(0, bz - .82) / .18)))
        for j in range(NY):
            for i in range(NX): a_ = j * (NX + 1) + i; fs.append((a_, a_ + 1, a_ + NX + 2, a_ + NX + 1))
        me = bpy.data.meshes.new('pano'); me.from_pydata(vs, [], fs); me.update()
        o = C._obj('pano', me, linho, None, True); o.matrix_world = Matrix.Translation((.10, .395, TOPO)) @ Matrix.Rotation(.12 + .03 * k, 4, 'Z'); P.append(o)
    # cacos de pedra
    rr = random.Random(12)
    for i in range(46):
        a = rr.uniform(0, 6.283); r = .315 + abs(rr.gauss(0, .085)); x, y = math.sin(a) * r * 1.15, -math.cos(a) * r
        if not (-LADO + .03 < x < LADO - .03 and FRENTE + .02 < y < FUNDO - .02): continue
        t = rr.choice((.004, .005, .006, .008, .010, .014)) * (1.25 if r > .36 else .9)
        P.append(lasca(x, y, t, marm, 200 + i))
    # prato
    D = []
    lados = 72
    disco = torno('Prato', [(.292, -.035), (.300, -.031), (.300, -.0045), (.2965, -.0008), (.294, 0)], tampo_prato(), lados)
    D.append(disco)
    arame = torno('aro', [(.3004, -.0245), (.3018, -.0235), (.3018, -.0125), (.3004, -.0115)], ferro, lados); D.append(arame)
    return P, D


def juntar(objs, nome):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        o.data = o.data.copy() if o.data.users > 1 else o.data
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = nome; o.data.name = nome
    return o


def uvs(o, peso):
    """Desdobra e dá mais resolução ao que fica à vista. peso(face) -> escala."""
    me = o.data
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, scale_to_bounds=False, correct_aspect=True)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
    bm = bmesh.from_edit_mesh(me); uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        w = peso(f)
        for l in f.loops: l[uv].uv = l[uv].uv * w
    bmesh.update_edit_mesh(me)
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='AXIS_ALIGNED', margin_method='ADD', margin=0.0022, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def assar(o, tam, passo, amostras):
    img = bpy.data.images.new(f'{o.name}_{passo}', tam, tam, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    for sl in o.material_slots:
        M = MATS[sl.material.name]; nt = M.nt
        out = next(n for n in M.n if n.type == 'OUTPUT_MATERIAL')
        t = M.n.get('ALVO') or M.n.new('ShaderNodeTexImage'); t.name = 'ALVO'; t.image = img; M.n.active = t; t.select = True
        cor, rug, metal = M.saida
        if passo == 'normal':
            nt.links.new(M.p.outputs[0], out.inputs['Surface']); continue
        em = M.n.get('EMI') or M.n.new('ShaderNodeEmission'); em.name = 'EMI'
        if passo == 'cor':
            ao = M.no('ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = .16
            k = M.rampa(ao.outputs['AO'], [(0, (.10, .075, .06)), (.45, (.50, .45, .41)), (.92, (1, 1, 1))])
            nt.links.new(M.mix(cor, k, 1.0, 'MULTIPLY'), em.inputs['Color'])
        else:
            cb = M.no('ShaderNodeCombineColor'); cb.inputs[0].default_value = 1
            for v, i in ((rug, 1), (metal, 2)):
                if isinstance(v, (int, float)): cb.inputs[i].default_value = v
                else: nt.links.new(v, cb.inputs[i])
            nt.links.new(cb.outputs[0], em.inputs['Color'])
        nt.links.new(em.outputs[0], out.inputs['Surface'])
    sc = bpy.context.scene; sc.cycles.samples = amostras; sc.cycles.use_denoising = False
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    t0 = time.time()
    bpy.ops.object.bake(type='NORMAL' if passo == 'normal' else 'EMIT', margin=6, use_clear=True)
    a = np.empty(tam * tam * 4, np.float32); img.pixels.foreach_get(a)
    print('BAKE', o.name, passo, tam, round(time.time() - t0, 1), 's', flush=True)
    return a.reshape(tam, tam, 4)[::-1, :, :3].copy()


def srgb(x):
    x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)


def main():
    from PIL import Image
    assets, saida = sys.argv[1:3]; W = sys.argv[3] if len(sys.argv) > 3 else os.path.dirname(saida)
    C.ASSETS = assets; C.limpar(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'
    w = bpy.data.worlds.new('w'); sc.world = w
    P, D = construir()
    b = juntar(P, 'Bancada'); p = juntar(D, 'Prato')
    for o, esconde in ((b, lambda c, n: n.z < -.9 and c.z < TOPO - .05 and c.z > TOPO - .066), (p, lambda c, n: n.z < -.5 or (n.xy.dot(c.xy) < 0 and abs(n.z) < .5))):
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if esconde(f.calc_center_median(), f.normal)], context='FACES')
        bm.to_mesh(o.data); bm.free()
    print('triângulos', {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in (b, p)}, flush=True)
    def pb(f):
        c = f.calc_center_median(); n = f.normal
        if c.z < TOPO - .07: return .30
        if abs(c.z - TOPO) < .003 and n.z > .9 and f.calc_area() > .05: return 1.5
        if c.z < TOPO - .004: return .55 if n.y > -.5 else .8
        return 1.25
    uvs(b, pb); uvs(p, lambda f: 1.0 if f.normal.z > -.5 else .22)
    cfg = {'Bancada': (1024, 1024, 512), 'Prato': (1024, 512, 512)}
    for o in (b, p):
        tc, tn, to = cfg[o.name]
        cor = assar(o, tc, 'cor', 24); orm = assar(o, to, 'orm', 4); nor = assar(o, tn, 'normal', 4)
        for n, a in (('cor', srgb(cor)), ('orm', orm), ('normal', nor)):
            Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{W}/{o.name}_{n}.png')
        m = bpy.data.materials.new(o.name); m.use_nodes = True; nt = m.node_tree; pr = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
        def im(n, cs):
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{W}/{o.name}_{n}.png'); t.image.colorspace_settings.name = cs; return t
        nt.links.new(im('cor', 'sRGB').outputs[0], pr.inputs['Base Color'])
        s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(im('orm', 'Non-Color').outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], pr.inputs['Roughness']); nt.links.new(s.outputs[2], pr.inputs['Metallic'])
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(im('normal', 'Non-Color').outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], pr.inputs['Normal'])
        o['mat_final'] = m.name
    for o in (b, p):
        o.data.materials.clear(); o.data.materials.append(bpy.data.materials[o['mat_final']])
        for f in o.data.polygons: f.material_index = 0
        del o['mat_final']
        for a in [a.name for a in o.data.attributes if a.name == 'tabua']: o.data.attributes.remove(o.data.attributes[a])
    # pedestal de museu para a vitrine: fica no arquivo, e o jogo mostra quando esconde a bancada
    mp = bpy.data.materials.new('Pedestal'); mp.use_nodes = True; pr = next(x for x in mp.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    pr.inputs['Base Color'].default_value = (.040, .021, .017, 1); pr.inputs['Roughness'].default_value = .42
    q = [caixa('p', (-w, -w, z0), (w, w, z1), mp, bs) for w, z0, z1, bs in ((.285, TOPO - .030, TOPO, .008), (.262, TOPO - .052, TOPO - .030, .010), (.232, -.86, TOPO - .052, .006), (.262, -.885, -.86, .010), (.30, -.95, -.885, .010))]
    ped = juntar(q, 'Pedestal')
    for f in ped.data.polygons: f.use_smooth = False
    bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); p.select_set(True); ped.select_set(True)
    bpy.ops.export_scene.gltf(filepath=saida, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_tangents=False, export_image_format='AUTO')
    print('GLB', os.path.getsize(saida) // 1024, 'KB')


main()
