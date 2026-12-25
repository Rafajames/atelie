"""Fundo da vitrine: galeria de museu à noite, parede sanguínea e gessos em nichos.

uso: python3 galeria.py <assets> <saida.exr> [amostras] [escala]
"""
import sys, os, math, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
import comum as C
import atelier as A
from comum import Mat, caixa, cilindro, torno, mat_gesso, mat_liso, mat_emissao

ZF, ZC, YB, XP = -0.95, 3.3, 5.0, 3.6
NICHOS = (-1.62, 1.62)


def parede_mat(nome, cor, esc=.8):
    M = Mat(nome); v = M.coord(1.0)
    c = M.mix(cor, tuple(x * .55 for x in cor), M.rampa(M.ruido(v, 1.6, 6, .5), [(.3, 0), (.75, 1)]))
    c = M.mix(c, M.rampa(M.ruido(v, 55, 4), [(.3, .8), (.7, 1.1)]), .5, 'MULTIPLY')
    M.cor(c); M.p.inputs['Roughness'].default_value = esc
    M.relevo(M.ruido(v, 40, 5), .12, .004)
    return M.m


def nicho(x, mat, moldura, r=.52, base=-.35, alto=1.15):
    """Nicho em arco: caixa funda com fundo curvo e moldura saliente."""
    N = 22
    arco = [(x + r * math.cos(math.pi - math.pi * i / N), alto + r * math.sin(math.pi - math.pi * i / N)) for i in range(N + 1)]
    perfil = [(x - r, base)] + arco + [(x + r, base)]
    vs, fs = [], []
    M = 12
    # interior semicilíndrico com meia cúpula
    for k in range(M + 1):
        a = math.pi * k / M
        for (px, pz) in perfil:
            dx = px - x
            vs.append((x + dx * abs(math.cos(a)) * (1 if True else 0) if False else x + dx * math.cos(a / 2), YB + r * .95 * math.sin(a / 2), pz))
    n = len(perfil)
    for k in range(M):
        for i in range(n - 1):
            fs.append((k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i))
    me = bpy.data.meshes.new('nicho'); me.from_pydata(vs, [], fs); me.update(); o = C._obj('nicho', me, mat, None, True)
    caixa('nb', (x - r, YB - .06, base - .07), (x + r, YB + r, base), moldura, .012)
    # moldura
    for i in range(len(perfil) - 1):
        (xa, za), (xb, zb) = perfil[i], perfil[i + 1]
        cilindro('mold', (xa, YB - .012, za), (xb, YB - .012, zb), .034, .034, moldura, 10)
    for px, pz in perfil[1:-1]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=.034, location=(px, YB - .012, pz)); q = bpy.context.object; q.data.materials.append(moldura); q.data.shade_smooth()
    return perfil


def parede_furada(mat):
    """Parede do fundo com os vãos dos nichos, feita em faixas (sem booleana)."""
    r, base, alto = .52, -.35, 1.15
    xs = sorted({-XP, XP, *[n + s * r for n in NICHOS for s in (-1, 1)]})
    bm = bmesh.new()
    def quad(a, b, c, d): bm.faces.new([bm.verts.new(p) for p in (a, b, c, d)])
    for i in range(len(xs) - 1):
        x0, x1 = xs[i], xs[i + 1]; m = (x0 + x1) / 2
        n = next((k for k in NICHOS if abs(m - k) < r), None)
        if n is None:
            quad((x0, YB, ZF), (x1, YB, ZF), (x1, YB, ZC), (x0, YB, ZC)); continue
        quad((x0, YB, ZF), (x1, YB, ZF), (x1, YB, base), (x0, YB, base))
        N = 22
        for k in range(N):
            a, b = math.pi - math.pi * k / N, math.pi - math.pi * (k + 1) / N
            p, q = (n + r * math.cos(a), YB, alto + r * math.sin(a)), (n + r * math.cos(b), YB, alto + r * math.sin(b))
            quad(p, q, (q[0], YB, ZC), (p[0], YB, ZC))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('fundo'); bm.to_mesh(me); bm.free(); C._obj('fundo', me, mat)


def foco(p, alvo, energia, ang, cor=(1.0, .80, .58), raio=.05, cone=0.0):
    l = bpy.data.lights.new('foco', 'SPOT'); l.energy = energia; l.spot_size = math.radians(ang); l.spot_blend = .75; l.color = cor; l.shadow_soft_size = raio
    o = bpy.data.objects.new('foco', l); bpy.context.scene.collection.objects.link(o); o.location = p
    d = (Vector(alvo) - Vector(p)); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if cone:
        m = bpy.data.materials.new('cone'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*cor, 1); e.inputs[1].default_value = cone
        s = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], s.inputs['Volume'])
        c = cilindro('cone', p, Vector(p) + d * .98, .03, math.tan(math.radians(ang * .30)) * d.length, m, 40)
        c.visible_diffuse = c.visible_glossy = c.visible_shadow = False
    return o


def montar(assets):
    C.ASSETS = assets; random.seed(3); C.limpar(); C.carregar_gessos(assets + '/casts/anat.blend')
    sang = parede_mat('sanguinea', (.150, .030, .018)); esc = parede_mat('escuro', (.045, .020, .016))
    mold = mat_liso('moldura', (.30, .235, .17), .5); gess = mat_gesso('gesso', (.80, .76, .69)); bron = mat_liso('bronze', (.16, .095, .05), .32, .9)
    corda = mat_liso('corda', (.20, .03, .02), .85)
    piso = C.mat_textura('piso', 'floor.walnut', 1.3, (.42, .30, .24), .9, .55, .16, 0, relevo=.05)
    caixa('piso', (-XP - .3, -4.2, ZF - .1), (XP + .3, YB + 1.2, ZF), piso)
    caixa('forro', (-XP - .3, -4.2, ZC), (XP + .3, YB + 1.2, ZC + .1), esc)
    caixa('frente', (-XP - .3, -4.3, ZF), (XP + .3, -4.0, ZC), esc)
    for s in (-1, 1): caixa('lado', (min(s * XP, s * (XP + .2)), -4.2, ZF), (max(s * XP, s * (XP + .2)), YB + 1.2, ZC), sang)
    parede_furada(sang)
    for x in NICHOS: nicho(x, esc, mold)
    # rodapé, lambri e cornija
    for z0, z1, e in ((ZF, ZF + .20, .05), (-.40, -.355, .045), (2.55, 2.62, .06), (2.62, 2.74, .11), (2.74, 2.80, .17)):
        caixa('fr', (-XP, YB - e, z0), (XP, YB + .02, z1), mold if z0 != ZF else esc, .010)
        for s in (-1, 1): caixa('frl', (min(s * XP, s * (XP - e)), -4, z0), (max(s * XP, s * (XP - e)), YB, z1), mold if z0 != ZF else esc, .010)
    # painéis do lambri
    for i in range(7):
        x = -XP + .55 + i * (2 * XP - 1.1) / 6
        for a, b in (((x - .40, ZF + .28), (x + .40, ZF + .30)), ((x - .40, -.50), (x + .40, -.48)), ((x - .40, ZF + .28), (x - .38, -.48)), ((x + .38, ZF + .28), (x + .40, -.48))):
            caixa('pn', (a[0], YB - .02, a[1]), (b[0], YB + .01, b[1]), mold)
    # obras nos nichos e em pedestais laterais
    A.busto('busto_m', (NICHOS[0], YB + .16, -.35), .62, .35, gess, {}, .22)
    A.busto('torso_h', (NICHOS[1], YB + .16, -.35), .86, -.35, gess, {}, None)
    for x, y, n, h, r in ((-2.55, 2.55, 'torso_h', .78, .7), (2.55, 2.35, 'busto_m', .58, -.8)):
        caixa('ped', (x - .23, y - .23, ZF), (x + .23, y + .23, .02), esc, .01); caixa('ped', (x - .27, y - .27, ZF), (x + .27, y + .27, ZF + .10), esc, .012); caixa('ped', (x - .26, y - .26, .02), (x + .26, y + .26, .06), esc, .010)
        A.busto(n, (x, y, .06), h, r, gess, {}, .14 if n != 'torso_h' else None)
        foco((x * .72, y - 1.5, ZC - .1), (x, y, .40), 1350, 26, cone=.07)
    # cordão de museu
    P = [(-1.55, 3.6), (-.52, 3.75), (.52, 3.75), (1.55, 3.6)]
    for x, y in P:
        torno('poste', [(.135, 0), (.135, .012), (.05, .03), (.018, .05), (.016, .80), (.026, .82), (.026, .86), (.018, .875), (.030, .90), (.030, .925), (.012, .95)], bron, 20, loc=(x, y, ZF))
    for (xa, ya), (xb, yb) in zip(P, P[1:]):
        ant = None
        for k in range(17):
            t = k / 16; p = Vector((xa + (xb - xa) * t, ya + (yb - ya) * t, ZF + .84 - .24 * (1 - (2 * t - 1) ** 2)))
            if ant is not None: cilindro('corda', ant, p, .017, .017, corda, 10)
            ant = p
    # luzes
    for x in NICHOS: foco((x * .8, YB - 2.1, ZC - .1), (x, YB + .2, .25), 1700, 26, cone=.08)
    foco((0, YB - 2.3, ZC - .1), (0, YB, .55), 6200, 88, raio=.35, cone=0).data.spot_blend = 1.0
    foco((-1.0, .6, ZC - .1), (0, 1.8, ZF), 1700, 70, (1.0, .74, .50), .2)
    for x in (-2.2, -.75, .75, 2.2):  # trilho de luz no teto
        cilindro('spot', (x, YB - 2.2, ZC - .02), (x, YB - 2.1, ZC - .20), .05, .065, esc, 16)
        cilindro('lente', (x, YB - 2.099, ZC - .2005), (x, YB - 2.095, ZC - .208), .052, .052, mat_emissao('l%d' % int(x * 10), (1, .82, .6), 300), 16)
    l = bpy.data.lights.new('ar', 'AREA'); l.size = 5; l.energy = 260; l.color = (.62, .70, 1.0)
    o = bpy.data.objects.new('ar', l); o.location = (0, -1.5, ZC - .15); bpy.context.scene.collection.objects.link(o); o.visible_camera = False; o.visible_glossy = False
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w


if __name__ == '__main__':
    a = sys.argv[1:]; montar(a[0]); A.render(a[1], 'pano', int(a[2]) if len(a) > 2 else 32, float(a[3]) if len(a) > 3 else .6)
