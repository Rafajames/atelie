"""Monta a sala do ateliê de escultura e renderiza o panorama e o HDR.

uso: python3 atelier.py <assets> <saida.exr> [pano|hdr|previa] [amostras] [escala]
"""
import sys, os, math, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector, Matrix
import comum as C
from comum import Mat, caixa, cilindro, torno, modelo, gesso, pedra_bruta, mat_textura, mat_liso, mat_gesso, mat_emissao

ZF, ZC = -0.95, 2.85          # piso e forro
XL, XR = -2.15, 3.05          # paredes laterais
YB, YF = 3.4, -3.5            # fundo e parede atrás da câmera
CAM = Vector((0, -1.30, 0.62))  # câmera do jogo (0, 0.62, 1.30)
SOL = Vector((1.0, 0.50, -0.70)).normalized()
VAOS = [(-2.35, -0.85), (-0.50, 1.00), (1.35, 2.75)]  # janelas na parede esquerda
ZJ0, ZJ1 = 0.02, 2.40


TESTE = os.environ.get('TESTE')  # 'bustos' = só um close dos gessos


def materiais():
    R = {}
    # parede: reboco de cal, com barrado mais escuro atrás da pedra
    M = Mat('parede')
    img = C.textura('wall.plaster-white')
    v = M.coord(1 / 1.6)
    t = M.no('ShaderNodeTexImage', image=img['cor'], projection='BOX', projection_blend=0.1)
    M.liga(v, t.inputs['Vector'])
    pos = M.no('ShaderNodeNewGeometry')
    s = M.no('ShaderNodeSeparateXYZ'); M.liga(pos.outputs['Position'], s.inputs[0])
    vv = M.coord(1.0)
    n = M.ruido(vv, 2.2, 6, 0.3)
    alt = M.no('ShaderNodeMath', operation='MULTIPLY_ADD'); M.liga(n, alt.inputs[0]); alt.inputs[1].default_value = 0.10; M.liga(s.outputs['Z'], alt.inputs[2])
    faixa = M.rampa(alt.outputs[0], [(0.150, 0.0), (0.158, 1.0)])
    cal = M.mix((0.56, 0.465, 0.345), (0.68, 0.585, 0.455), M.rampa(n, [(0.35, 0), (0.65, 1)]))
    bar = M.mix((0.150, 0.165, 0.138), (0.235, 0.240, 0.198), M.rampa(M.ruido(vv, 3.5, 6, 0.6), [(0.35, 0), (0.7, 1)]))
    # filete sanguínea que separa as duas cores
    fil = M.rampa(alt.outputs[0], [(0.150, 0.0), (0.153, 1.0), (0.172, 1.0), (0.176, 0.0)])
    c = M.mix(bar, cal, faixa)
    c = M.mix(c, (0.40, 0.13, 0.075), fil)
    # desgaste
    c = M.mix(c, (0.58, 0.51, 0.41), M.rampa(M.ruido(vv, 7.0, 8, 0.8), [(0.62, 0), (0.70, 0.45)]))
    g = M.no('ShaderNodeRGBToBW'); M.liga(t.outputs['Color'], g.inputs[0])
    c = M.mix(c, M.rampa(g.outputs[0], [(0.45, 0.72), (0.9, 1.12)]), 0.8, 'MULTIPLY')
    M.cor(c); M.p.inputs['Roughness'].default_value = 0.92
    M.relevo(M.ruido(vv, 14.0, 8), 0.35, 0.02)
    R['parede'] = M.m

    R['piso'] = mat_textura('piso', 'floor.oak', 1.5, (0.80, 0.71, 0.61), 0.62, 0.62, 0.55, 0.25, relevo=0.5)
    R['forro'] = mat_liso('forro', (0.74, 0.69, 0.60), 0.9)
    R['viga'] = mat_textura('viga', 'timber.grey-oak', 1.0, (0.62, 0.47, 0.34), 0.9, 0.85, 0.75, 0.0)
    R['madeira'] = mat_textura('madeira', 'floor.oak', 1.1, (0.86, 0.66, 0.47), 0.95, 0.80, 0.6, 0.45)
    R['madeira2'] = mat_textura('madeira2', 'floor.walnut', 0.9, (1.0, 0.86, 0.72), 0.85, 1.15, 0.6, 0.35)
    R['caixilho'] = mat_liso('caixilho', (0.56, 0.54, 0.47), 0.55, 0, 0.3)
    R['gesso'] = mat_gesso('gesso')
    R['gesso2'] = mat_gesso('gesso2', (0.70, 0.60, 0.47), 0.6)
    R['terracota'] = mat_gesso('terracota', (0.50, 0.225, 0.13), 0.4)
    R['bronze'] = mat_liso('bronze', (0.20, 0.13, 0.07), 0.38, 0.85)
    R['marmore'] = mat_marmore('marmore', (0.80, 0.775, 0.73), (0.44, 0.43, 0.42))
    R['pedra'] = mat_marmore('pedra', (0.60, 0.52, 0.41), (0.36, 0.29, 0.21), 0.5)
    R['ferro'] = mat_liso('ferro', (0.13, 0.125, 0.12), 0.45, 0.9, 0.25)
    R['aco'] = mat_liso('aco', (0.42, 0.41, 0.39), 0.35, 1.0)
    R['saco'] = mat_liso('saco', (0.47, 0.35, 0.215), 0.95, 0, 0.35, 0.5)
    R['linho'] = mat_textura('linho', 'fabric.linen', 0.45, (0.96, 0.92, 0.84), 0.6, 1.15, 0.95, 0, relevo=0.4)
    R['couro'] = mat_textura('couro', 'fabric.leather', 0.5, (0.85, 0.62, 0.45), 1.0, 0.9, 0.6, 0.2)
    R['papel'] = mat_liso('papel', (0.78, 0.71, 0.58), 0.9)
    R['sanguinea'] = mat_liso('sanguinea', (0.40, 0.10, 0.055), 0.8, 0, 0.3)
    return R


def mat_marmore(nome, base, veio, rel=0.3):
    M = Mat(nome)
    v = M.coord(1.0, (.5, .3, .2))
    n = M.ruido(v, 3.2, 8, 2.2)
    c = M.mix(base, veio, M.rampa(n, [(0.44, 0), (0.495, 0.85), (0.53, 0)]))
    c = M.mix(c, M.rampa(M.ruido(v, 11.0, 6), [(0.3, 0.72), (0.7, 1.1)]), .7, 'MULTIPLY')
    M.cor(M.poeira(c, .35)); M.p.inputs['Roughness'].default_value = .85
    M.relevo(M.ruido(v, 26.0, 8), rel, .02)
    return M.m


def sala(R):
    p = R['parede']
    caixa('piso', (XL - .3, YF - .3, ZF - .2), (XR + .3, YB + .3, ZF), R['piso'])
    caixa('forro', (XL - .3, YF - .3, ZC), (XR + .3, YB + .3, ZC + .2), R['forro'])
    caixa('fundo', (XL - .3, YB, ZF - .1), (XR + .3, YB + .25, ZC + .1), p)
    caixa('direita', (XR, YF - .3, ZF - .1), (XR + .25, YB + .3, ZC + .1), p)
    caixa('frente', (XL - .3, YF - .25, ZF - .1), (XR + .3, YF, ZC + .1), p)
    # parede das janelas
    e = XL - 0.26
    caixa('peitoril', (e, YF - .2, ZF - .1), (XL, YB + .2, ZJ0), p)
    caixa('verga', (e, YF - .2, ZJ1), (XL, YB + .2, ZC + .1), p)
    ys = [YF - .2] + [y for v in VAOS for y in v] + [YB + .2]
    for i in range(0, len(ys), 2):
        caixa('pilar', (e, ys[i], ZJ0), (XL, ys[i + 1], ZJ1), p)
    k = R['caixilho']
    for y0, y1 in VAOS:
        x0, x1 = XL - 0.19, XL - 0.14
        for a, b in ((y0, y0 + .06), (y1 - .06, y1)):
            caixa('cx', (x0, a, ZJ0), (x1 + .02, b, ZJ1), k, .006)
        for a, b in ((ZJ0, ZJ0 + .07), (ZJ1 - .06, ZJ1)):
            caixa('cx', (x0, y0, a), (x1 + .02, y1, b), k, .006)
        for i in range(1, 3):
            y = y0 + (y1 - y0) * i / 3
            caixa('mv', (x0 + .01, y - .017, ZJ0), (x1, y + .017, ZJ1), k)
        for j in range(1, 5):
            z = ZJ0 + (ZJ1 - ZJ0) * j / 5
            caixa('mh', (x0 + .01, y0, z - .015), (x1, y1, z + .015), k)
        caixa('soleira', (XL - .13, y0 - .05, ZJ0 - .045), (XL + .10, y1 + .05, ZJ0 + .004), R['madeira'], .008)
    # vigas
    for y in (-2.6, -1.2, 0.2, 1.6, 3.0):
        caixa('viga', (XL, y - .085, ZC - .20), (XR, y + .085, ZC), R['viga'], .012)
    caixa('viga', (0.35, YF, ZC - .36), (0.57, YB, ZC - .20), R['viga'], .014)
    caixa('rodape', (XL, YB - .025, ZF), (XR, YB, ZF + .14), R['madeira2'], .006)
    caixa('rodape', (XR - .025, YF, ZF), (XR, YB, ZF + .14), R['madeira2'], .006)


def ferramenta_pendurada(tipo, x, y, z, R):
    """Silhuetas simples; no panorama ficam desfocadas."""
    m, a, f = R['madeira'], R['aco'], R['ferro']
    j = random.uniform(-.05, .05)
    if tipo == 'cinzel':
        L = random.uniform(.17, .24)
        cilindro('t', (x, y, z), (x + j * .2, y, z - L), .008, .007, a, 8)
        caixa('t', (x - .011 + j * .2, y - .003, z - L - .03), (x + .011 + j * .2, y + .003, z - L + .01), a)
    elif tipo == 'grosa':
        cilindro('t', (x, y, z), (x, y, z - .10), .014, .011, m, 10)
        caixa('t', (x - .012, y - .004, z - .33), (x + .012, y + .004, z - .10), f)
    elif tipo == 'maceta':
        cilindro('t', (x, y, z), (x, y, z - .20), .013, .016, m, 10)
        cilindro('t', (x, y, z - .20), (x, y, z - .33), .042, .058, m, 18)
    elif tipo == 'marreta':
        cilindro('t', (x, y, z), (x, y, z - .24), .012, .014, m, 10)
        caixa('t', (x - .055, y - .024, z - .285), (x + .055, y + .024, z - .235), f, .008)
    elif tipo == 'compasso':
        for s in (-1, 1):
            pts = [(x, z), (x + s * .055, z - .10), (x + s * .06, z - .20), (x + s * .012, z - .30)]
            for (xa, za), (xb, zb) in zip(pts, pts[1:]):
                cilindro('t', (xa, y, za), (xb, y, zb), .0055, .005, a, 6)
    elif tipo == 'serra':
        caixa('t', (x - .055, y - .002, z - .46), (x + .055, y + .002, z - .10), a, rot=(0, .06, 0))
        caixa('t', (x - .05, y - .012, z - .12), (x + .05, y + .012, z), m, .015)
    elif tipo == 'esquadro':
        caixa('t', (x - .015, y - .004, z - .40), (x + .015, y + .004, z), m)
        caixa('t', (x, y - .003, z - .40), (x + .22, y + .003, z - .372), a)


def prateleira(x0, x1, z, prof, R, maos=True):
    caixa('prat', (x0, YB - prof, z - .038), (x1, YB, z), R['madeira'], .006)
    n = max(2, int((x1 - x0) / .9) + 1)
    for i in range(n):
        x = x0 + .12 + (x1 - x0 - .24) * i / (n - 1)
        if maos:
            caixa('mf', (x - .016, YB - prof * .85, z - .07), (x + .016, YB, z - .038), R['madeira2'], .004)
            caixa('mf', (x - .016, YB - .03, z - .28), (x + .016, YB, z - .038), R['madeira2'], .004)
            cilindro('mf', (x, YB - prof * .75, z - .06), (x, YB - .02, z - .26), .011, .011, R['madeira2'], 8)


def cavalete(x, y, topo, R, r=.23):
    """Cavalete de modelagem com prato e três pés."""
    caixa('cav', (x - r, y - r, topo - .035), (x + r, y + r, topo), R['madeira'], .006)
    cilindro('cav', (x, y, topo - .035), (x, y, ZF + .42), .024, .024, R['ferro'], 14)
    for i in range(3):
        a = 2 * math.pi * i / 3 + .5
        px, py = x + math.cos(a) * r * 1.15, y + math.sin(a) * r * 1.15
        cilindro('cav', (x + math.cos(a) * .06, y + math.sin(a) * .06, topo - .10), (px, py, ZF), .02, .018, R['madeira'], 10)
        cilindro('cav', (x, y, ZF + .30), (x + math.cos(a) * r * .95, y + math.sin(a) * r * .95, ZF + .30), .012, .012, R['madeira'], 8)


def olhos(o, nome):
    """Fecha o vazio dos olhos com globos lisos, como nos gessos antigos."""
    from mathutils.bvhtree import BVHTree
    ez = {'busto_h': .277, 'busto_m': .247}.get(nome)
    if ez is None:
        return
    me = o.data
    arv = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
    for s in (-1, 1):
        prof = []
        for i in range(29):
            for k in range(17):
                x, z = s * (.014 + .038 * i / 28), ez - .014 + .028 * k / 16
                h = arv.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
                if h[0]: prof.append((h[0].y, x, z))
        ys = sorted(p[0] for p in prof); med = ys[len(ys) // 2]
        furo = [p for p in prof if p[0] > med + .016]
        if len(furo) < 3:
            continue
        cx = sum(p[1] for p in furo) / len(furo); cz = sum(p[2] for p in furo) / len(furo)
        borda = min(p[0] for p in prof if abs(p[1] - cx) < .02 and p not in furo)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=.0145)
        e = bpy.context.object
        for p in e.data.polygons:
            p.use_smooth = True
        e.data.materials.append(me.materials[0])
        e.matrix_world = o.matrix_world @ Matrix.Translation((cx, borda + (.0275 if nome == 'busto_h' else .0205), cz))


def cabelo(o, nome):
    """Cachos em relevo, para os bustos parecerem gessos clássicos."""
    import bmesh
    from mathutils import noise
    olho = {'busto_h': .277, 'busto_m': .247}.get(nome)
    if olho is None:
        return
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    def faixa(z, f):
        ys = [v.co.y for v in bm.verts if abs(v.co.z - z) < .012 and abs(v.co.x) < .03]
        return f(ys)
    a = Vector((0, faixa(olho + .058, min), olho + .058)); b = Vector((0, faixa(olho - .062, max), olho - .062))
    d = (b - a).normalized(); n = Vector((0, -d.z, d.y))
    if n.z < 0: n = -n
    dentro = lambda p: (p - a).dot(n) + .012 * (abs(p.x) / .07) ** 2 * (1 if p.y < 0 else 0)
    for _ in range(2 if nome == 'busto_h' else 1):
        es = [e for e in bm.edges if all(dentro(v.co) > -.012 for v in e.verts)]
        bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True, smooth=.6)
    bm.normal_update()
    esc_ = 46 if nome == 'busto_h' else 40
    novo = []
    for v in bm.verts:
        t = min(1, max(0, dentro(v.co) / .016)); t = t * t * (3 - 2 * t)
        if t <= 0: continue
        q = v.co * esc_
        if nome == 'busto_m': q = Vector((q.x, q.y * .38, q.z * .55))
        dist = noise.voronoi(q)[0]
        cacho = max(0, 1 - dist[0] * 1.25) ** .7
        novo.append((v, v.co + v.normal * t * (.008 + .017 * cacho + .004 * noise.noise(q * 2.3))))
    for v, c in novo: v.co = c
    if nome == 'busto_m':
        # coque atrás
        y = max(v.co.y for v in bm.verts if v.co.z > olho - .02)
        r = bmesh.ops.create_icosphere(bm, subdivisions=4, radius=.042, matrix=Matrix.Translation((0, y + .012, olho + .012)))
        for v in r['verts']:
            c0 = Vector((0, y + .012, olho + .012)); e = v.co - c0
            v.co = c0 + e * (1 + .20 * math.sin(math.atan2(e.x, e.z) * 7 + e.y * 90))
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = len(p.vertices) < 6


def busto(nome, loc, h, rot, mat, R, base=None):
    x, y, z = loc
    if base:
        torno('base', [(h * .20, 0), (h * .20, .02), (h * .15, .035), (h * .11, .06), (h * .11, base - .02), (h * .15, base)], mat, 28, loc=loc)
        z += base - .004
    o = gesso(nome, (x, y, z), h, rot, mat)
    olhos(o, nome)
    cabelo(o, nome)
    return o


def jarro(x, y, z, r, h, mat):
    torno('jarro', [(r * .55, 0), (r * .8, h * .1), (r, h * .38), (r * .9, h * .62), (r * .5, h * .82), (r * .46, h * .92), (r * .6, h)], mat, 24, loc=(x, y, z))


def pinceis(x, y, z, R):
    jarro(x, y, z, .05, .12, R['terracota'])
    for i in range(6):
        a = random.uniform(0, 6.28); t = random.uniform(.02, .05)
        cilindro('pinc', (x, y, z + .03), (x + math.cos(a) * t, y + math.sin(a) * t, z + random.uniform(.24, .32)), .005, .004, R['madeira'], 6)


def objetos(R):
    g, g2 = R['gesso'], R['gesso2']
    dp = .30
    # prateleira longa do fundo, com os gessos
    zp = 1.30
    prateleira(-1.15, 2.75, zp, dp, R)
    y = YB - dp * .52
    busto('busto_m', (-.86, y, zp), .36, .35, g, R, .10)
    jarro(-.52, y, zp, .085, .25, R['terracota'])
    busto('torso_h', (-.12, y, zp), .46, -.35, g, R, None)
    gesso('mao', (.27, y, zp), .30, .4, g)
    busto('busto_h', (.66, y, zp), .40, -.45, g2, R, .09)
    gesso('cranio', (1.03, y, zp), .20, -.6, g)
    gesso('pe', (1.35, y, zp), .24, -1.0, g)
    busto('ecorche', (1.78, y, zp), .50, -.5, g2, R, None)
    modelo('decor.vase-ceramic', (2.14, y, zp), 0, .8)
    jarro(2.42, y, zp, .10, .22, R['terracota'])
    # prateleira de cima
    zt = 1.98
    prateleira(.55, 2.75, zt, .26, R)
    for i, x in enumerate((.72, 1.05, 1.62, 2.30)):
        jarro(x, YB - .14, zt, .07 + .02 * (i % 2), .18 + .06 * ((i * 7) % 3), [g, R['terracota'], g2, R['bronze']][i])
    modelo('decor.books', (1.98, YB - .13, zt), 0, .55)
    # ferramentas penduradas sob a prateleira
    zg = zp - .12
    caixa('ripa', (-1.05, YB - .03, zg - .02), (.62, YB, zg + .035), R['madeira2'], .004)
    lista = ['serra', 'maceta', 'cinzel', 'cinzel', 'cinzel', 'compasso', 'cinzel', 'cinzel', 'grosa', 'grosa', 'marreta', 'cinzel', 'cinzel', 'maceta']
    for i, t in enumerate(lista):
        ferramenta_pendurada(t, -.98 + i * .118, YB - .045, zg, R)
    # segunda prateleira, à direita, mais baixa
    zq = .66
    prateleira(1.02, 2.75, zq, .34, R)
    y = YB - .18
    busto('busto_m', (1.28, y, zq), .33, -.25, g2, R, .08)
    pinceis(1.60, y, zq, R)
    gesso('mao', (1.84, y, zq), .27, -1.2, g)
    busto('busto_h', (2.18, y, zq), .37, -.6, g, R, .08)
    jarro(2.52, y, zq, .08, .20, R['bronze'])
    # esboços a sanguínea presos na parede
    for i, (x, z, w, h, r) in enumerate(((-.62, .62, .34, .46, .02), (-.14, .66, .30, .42, -.03), (.36, .60, .40, .52, .015))):
        o = caixa('papel', (x - w / 2, YB - .012, z - h / 2), (x + w / 2, YB - .008, z + h / 2), R['esboco%d' % i], rot=(0, r, 0))
        cilindro('tacha', (x, YB - .02, z + h / 2 - .02), (x, YB - .01, z + h / 2 - .02), .008, .008, R['sanguinea'], 8)
    # bancada baixa ao longo do fundo, à direita
    caixa('banc2', (.92, YB - .62, -.13), (2.85, YB - .02, -.08), R['madeira'], .008)
    for x in (1.0, 1.9, 2.75):
        caixa('pe', (x - .035, YB - .58, ZF), (x + .035, YB - .51, -.13), R['madeira2'], .005)
        caixa('pe', (x - .035, YB - .12, ZF), (x + .035, YB - .05, -.13), R['madeira2'], .005)
    caixa('banc2b', (.95, YB - .55, ZF + .22), (2.82, YB - .05, ZF + .25), R['madeira2'], .005)
    pedra_bruta('b1', (1.28, YB - .33, -.08), (.26, .24, .30), R['marmore'], 3, .3)
    pedra_bruta('b2', (1.62, YB - .30, -.08), (.20, .20, .17), R['pedra'], 5, .9)
    busto('ecorche', (2.05, YB - .30, -.08), .46, -.5, R['terracota'], R, None)
    pedra_bruta('b3', (2.48, YB - .32, -.08), (.30, .26, .24), R['pedra'], 8, -.2)
    for i in range(5):
        pedra_bruta('c%d' % i, (1.1 + i * .36, YB - .30, ZF + .25), (.24, .26, .16 + .05 * (i % 3)), R['pedra' if i % 2 else 'marmore'], 11 + i, i * .4)
    # blocos, sacos e pranchas no chão, à esquerda do fundo
    pedra_bruta('g1', (-1.62, 2.86, ZF), (.52, .46, 1.12), R['marmore'], 21, .22, rugos=.035)
    pedra_bruta('g2', (-1.06, 2.98, ZF), (.46, .42, .74), R['pedra'], 23, -.18)
    pedra_bruta('g3', (-1.22, 2.42, ZF), (.40, .36, .42), R['marmore'], 27, .5)
    for i, (x, yy, w) in enumerate(((.80, 2.62, .50), (1.12, 2.40, .46))):
        saco((x, yy, ZF), w, R['saco'], i)
    saco((.88, 2.60, ZF + .19), .46, R['saco'], 5)
    caixa('prancha', (-.98, YB - .16, ZF), (-.78, YB - .12, .46), R['madeira2'], .004, rot=(-.07, 0, 0))
    caixa('prancha', (-.74, YB - .13, ZF), (-.60, YB - .09, .24), R['viga'], .004, rot=(-.05, 0, 0))
    # cavaletes de modelagem: esquerda (contraluz) e direita (sob a luminária)
    cavalete(-1.42, 1.62, .10, R)
    busto('busto_m', (-1.42, 1.62, .10), .52, .85, g, R, .12)
    cavalete(1.72, 1.50, .02, R)
    # obra em andamento: a cabeça saindo do bloco ainda bruto
    pedra_bruta('obra', (1.72, 1.54, .02), (.40, .34, .27), R['marmore'], 31, -.45, rugos=.045)
    busto('busto_m', (1.72, 1.50, .075), .50, -.55, R['marmore'], R, None)
    # janela: plantas e potes na soleira
    modelo('plant.table', (XL + .0, 1.62, ZJ0), 0, 1.0)
    modelo('plant.floor-02', (XL + .02, .60, ZJ0), .6, .36)
    modelo('plant.floor-tall', (XL + .42, .15, ZF), 0, .95)
    pinceis(XL + .02, 2.05, ZJ0, R)
    jarro(XL + .02, 2.42, ZJ0, .06, .16, R['terracota'])
    # parede direita: placas de mármore encostadas, avental e estante
    for i, (y0, w, h) in enumerate(((1.9, .62, 1.45), (2.25, .55, 1.15), (1.45, .5, .95))):
        caixa('placa', (XR - .16 - .05 * i, y0 - w / 2, ZF), (XR - .13 - .05 * i, y0 + w / 2, ZF + h), R['marmore' if i != 1 else 'pedra'], .004, rot=(0, .09, 0))
    modelo('shelf.steel-frame', (XR - .32, .30, ZF), math.pi / 2, 1.0)
    for i, z in enumerate((-.92, -.45, .02, .5)):
        busto(['cranio', 'busto_m', 'mao', 'pe'][i], (XR - .32, .30, z + .03), [.2, .34, .28, .24][i], -1.3, g, R)
    caixa('gancho', (XR - .03, .85, 1.05), (XR, 1.35, 1.12), R['madeira2'], .004)
    avental(XR - .05, 1.10, 1.08, R)
    # atrás da câmera: armário, porta e mesa (aparecem no HDR)
    caixa('porta', (1.2, YF, ZF), (2.2, YF + .06, 1.25), R['madeira2'], .01)
    caixa('armario', (-1.9, YF, ZF), (-.3, YF + .55, .95), R['madeira'], .01)
    busto('busto_h', (-1.4, YF + .3, .95), .45, math.pi, g, R, .1)
    jarro(-.8, YF + .3, .95, .12, .32, R['terracota'])


def saco(loc, w, mat, sem):
    from mathutils import noise
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True)
    for v in bm.verts:
        p = v.co.copy()
        sx = 1 - .55 * abs(p.x * 2) ** 5; sy = 1 - .5 * abs(p.y * 2) ** 4
        z = p.z * .42 * w * (1 - .75 * abs(p.x * 2) ** 3) * (1 - .55 * abs(p.y * 2) ** 3)
        n = noise.noise(Vector((p.x * 5 + sem * 9, p.y * 7, p.z * 5))) * .035
        v.co = Vector((p.x * w * 1.25 * (.86 + .14 * sy), p.y * w * .8 * (.8 + .2 * sx), z + n * (1 if p.z > 0 else .3)))
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= zmin
    me = bpy.data.meshes.new('saco'); bm.to_mesh(me); bm.free()
    o = C._obj('saco', me, mat, None, True); o.location = loc; o.rotation_euler = (0, 0, .25 - sem * .3)


def avental(x, y, z, R):
    import bmesh
    vs, fs = [], []
    N, K = 24, 18
    for j in range(K + 1):
        t = j / K
        for i in range(N + 1):
            u = i / N - .5
            larg = .16 + .34 * min(1, t * 1.6)
            d = .028 * math.sin(u * 26 + t * 2) * (.4 + t)
            vs.append((x - .03 - abs(d) - .02 * t, y + u * larg, z - t * .92))
    for j in range(K):
        for i in range(N):
            a = j * (N + 1) + i
            fs.append((a, a + 1, a + N + 2, a + N + 1))
    me = bpy.data.meshes.new('avental'); me.from_pydata(vs, [], fs); me.update()
    C._obj('avental', me, R['couro'], None, True)


def luzes(R, volume=True):
    esc = bpy.context.scene
    # céu lá fora: visível para a câmera e nos reflexos, sem bloquear o sol
    M = Mat('ceu'); nt = M.nt
    em = M.no('ShaderNodeEmission'); em.inputs['Strength'].default_value = 5.0
    pos = M.no('ShaderNodeNewGeometry'); s = M.no('ShaderNodeSeparateXYZ'); M.liga(pos.outputs['Position'], s.inputs[0])
    mr = M.no('ShaderNodeMapRange'); M.liga(s.outputs['Z'], mr.inputs[0]); mr.inputs[1].default_value = -.6; mr.inputs[2].default_value = 3.2
    ceu = M.rampa(mr.outputs[0], [(0.0, (.30, .36, .20)), (.24, (.52, .58, .38)), (.36, (.93, .93, .86)), (1.0, (.74, .87, 1.0))])
    folh = M.rampa(M.ruido(M.coord(1.0), 2.6, 5, .5), [(.42, (.55, .66, .36)), (.62, (1, 1, 1))])
    M.liga(M.mix(ceu, folh, .55, 'MULTIPLY'), em.inputs['Color'])
    out = next(n for n in M.n if n.type == 'OUTPUT_MATERIAL'); M.liga(em.outputs[0], out.inputs['Surface'])
    o = caixa('ceu', (XL - 1.62, -6, -3), (XL - 1.60, 7, 5.5), M.m)
    o.visible_shadow = False; o.visible_diffuse = False
    # luz difusa das janelas
    for y0, y1 in VAOS:
        l = bpy.data.lights.new('janela', 'AREA'); l.shape = 'RECTANGLE'
        l.size = ZJ1 - ZJ0 - .1; l.size_y = y1 - y0 - .1
        l.color = (.86, .93, 1.0); l.energy = 62 * (y1 - y0) / 1.5
        l.spread = math.radians(170)
        b = bpy.data.objects.new('janela', l); esc.collection.objects.link(b)
        b.location = (XL - .10, (y0 + y1) / 2, (ZJ0 + ZJ1) / 2); b.rotation_euler = (0, -math.pi / 2, 0)
        b.visible_camera = False
    # sol
    l = bpy.data.lights.new('sol', 'SUN'); l.energy = 15.0; l.angle = math.radians(1.6); l.color = (1.0, .84, .62)
    b = bpy.data.objects.new('sol', l); esc.collection.objects.link(b); b.rotation_euler = SOL.to_track_quat('-Z', 'Y').to_euler()
    # luminária quente à direita e atrás (contraluz do jogo)
    lx, ly, lz = 1.42, 1.12, .92
    modelo('light.pendant-industrial', (lx, ly, lz), .4, 1.0)
    cilindro('fio', (lx, ly, lz + 1.34), (lx, ly, ZC), .006, .006, R['ferro'], 6)
    l = bpy.data.lights.new('lampada', 'POINT'); l.energy = 95; l.color = (1.0, .60, .28); l.shadow_soft_size = .05
    b = bpy.data.objects.new('lampada', l); esc.collection.objects.link(b); b.location = (lx, ly, lz + .02)
    bulbo = mat_emissao('bulbo', (1.0, .66, .32), 40)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=.052, location=(lx, ly, lz + .035))
    q = bpy.context.object; q.data.materials.append(bulbo); q.visible_shadow = False; q.visible_diffuse = False
    # preenchimento suave
    w = bpy.data.worlds.new('w'); esc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.9, .93, 1.0, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .0
    l = bpy.data.lights.new('fill', 'AREA'); l.size = 4.2; l.energy = 15; l.color = (1.0, .92, .82)
    b = bpy.data.objects.new('fill', l); esc.collection.objects.link(b); b.location = (.5, -.6, ZC - .42); b.visible_camera = False; b.visible_glossy = False
    if volume:
        feixes()


def feixes():
    """Feixes de sol com poeira: prismas de emissão homogênea (não geram ruído)."""
    m = bpy.data.materials.new('feixe'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (1.0, .86, .66, 1); e.inputs['Strength'].default_value = .050
    o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs['Volume'])
    for y0, y1 in VAOS[1:]:
        for i in range(3):
            a = y0 + (y1 - y0) * (i + .06) / 3; b = y0 + (y1 - y0) * (i + .94) / 3
            z0, z1 = ZJ0 + .06, ZJ1 - .06
            x = XL - .02
            def fim(p):
                t = min((ZF - p.z) / SOL.z, (YB - p.y) / SOL.y, (XR - p.x) / SOL.x)
                return p + SOL * t * .995
            c = [Vector((x, a, z0)), Vector((x, b, z0)), Vector((x, b, z1)), Vector((x, a, z1))]
            # fatias ao longo do feixe para acompanhar piso e parede
            vs, fs = [], []
            N = 14
            for k in range(N + 1):
                for p in c:
                    vs.append(p + (fim(p) - p) * (k / N))
            for k in range(N):
                for q in range(4):
                    r = (q + 1) % 4
                    fs.append((k * 4 + q, k * 4 + r, k * 4 + 4 + r, k * 4 + 4 + q))
            fs.append((3, 2, 1, 0)); fs.append((N * 4, N * 4 + 1, N * 4 + 2, N * 4 + 3))
            me = bpy.data.meshes.new('feixe'); me.from_pydata([tuple(v) for v in vs], [], fs); me.update()
            ob = C._obj('feixe', me, m)
            ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = ob.visible_transmission = False


def esbocos(R, pasta):
    for i in range(3):
        f = f'{pasta}/esboco{i}.png'
        M = Mat('esboco%d' % i)
        if os.path.exists(f):
            img = bpy.data.images.load(f)
            t = M.no('ShaderNodeTexImage', image=img)
            v = M.no('ShaderNodeTexCoord'); mp = M.no('ShaderNodeMapping')
            mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
            M.liga(v.outputs['Generated'], mp.inputs['Vector'])
            s = M.no('ShaderNodeSeparateXYZ'); M.liga(v.outputs['Generated'], s.inputs[0])
            cb = M.no('ShaderNodeCombineXYZ'); M.liga(s.outputs['X'], cb.inputs['X']); M.liga(s.outputs['Z'], cb.inputs['Y'])
            M.liga(cb.outputs[0], t.inputs['Vector']); M.cor(t.outputs['Color'])
        else:
            M.cor((.78, .71, .58))
        M.p.inputs['Roughness'].default_value = .9
        R['esboco%d' % i] = M.m


def montar(assets, volume=True):
    C.ASSETS = assets
    random.seed(7)
    C.limpar()
    R = materiais(); esbocos(R, assets + '/casts')
    C.carregar_gessos(assets + '/casts/anat.blend')
    if os.path.exists(assets + '/casts/scans.blend'):
        C.carregar_gessos(assets + '/casts/scans.blend')
    sala(R); objetos(R); luzes(R, volume)
    return R


def render(saida, modo='pano', amostras=64, escala=1.0):
    esc = bpy.context.scene
    esc.render.engine = 'CYCLES'
    c = esc.cycles
    c.samples = amostras; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 7; c.diffuse_bounces = 4; c.glossy_bounces = 3; c.transmission_bounces = 2; c.volume_bounces = 0
    c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False
    c.use_light_tree = True
    cam = bpy.data.cameras.new('cam'); cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'
    ob = bpy.data.objects.new('cam', cam); esc.collection.objects.link(ob); esc.camera = ob
    g = math.radians
    if modo == 'hdr':
        # three.js: o centro da imagem equiretangular aponta para +X
        ob.location = (0, 0, .30); ob.rotation_euler = (g(90), 0, g(-90))
        esc.render.resolution_x, esc.render.resolution_y = 512, 256
    else:
        ob.location = CAM; ob.rotation_euler = (g(90), 0, 0)
        cam.longitude_min, cam.longitude_max = g(-65), g(65)
        cam.latitude_min, cam.latitude_max = g(-60), g(50)
        esc.render.resolution_x, esc.render.resolution_y = 2080, 1760
        cam.lens = 50; cam.dof.use_dof = True; cam.dof.focus_distance = 1.35; cam.dof.aperture_fstop = 2.8
        cam.dof.aperture_blades = 7
    esc.render.resolution_percentage = int(100 * escala)
    esc.render.image_settings.file_format = 'OPEN_EXR'
    esc.render.image_settings.color_depth = '16'
    esc.render.image_settings.exr_codec = 'ZIP'
    esc.view_settings.view_transform = 'Standard'
    esc.render.filepath = saida
    t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', modo, round(time.time() - t, 1), 's', flush=True)


if __name__ == '__main__' and TESTE:
    C.ASSETS = sys.argv[1]; C.limpar(); C.carregar_gessos(sys.argv[1] + '/casts/anat.blend'); g = mat_gesso('gesso')
    for i, (n, r_) in enumerate((('busto_m', .85), ('busto_h', -.55), ('busto_m', -.3), ('busto_h', .4))):
        busto(n, (i * .5 - .75, 0, 0), .5, r_, g, {}, .12)
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.4; b = bpy.data.objects.new('s', l); b.rotation_euler = (.9, 0, -.8); bpy.context.scene.collection.objects.link(b)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.3, .3, .32, 1)
    k = bpy.data.cameras.new('c'); k.type = 'ORTHO'; k.ortho_scale = 2.1; q = bpy.data.objects.new('c', k); q.location = (0, -5, .33); q.rotation_euler = (math.pi / 2, 0, 0); bpy.context.scene.collection.objects.link(q)
    e = bpy.context.scene; e.camera = q; e.render.engine = 'CYCLES'; e.cycles.samples = 12; e.cycles.use_denoising = True; e.render.resolution_x, e.render.resolution_y = 1000, 340
    e.render.filepath = sys.argv[2]; bpy.ops.render.render(write_still=True)
elif __name__ == '__main__':
    a = sys.argv[1:]
    modo = a[2] if len(a) > 2 else 'pano'
    t = time.time(); montar(a[0], volume=modo != 'hdr'); print('MONTAGEM', round(time.time() - t, 1), 's', flush=True)
    render(a[1], modo, int(a[3]) if len(a) > 3 else 64, float(a[4]) if len(a) > 4 else 1.0)
