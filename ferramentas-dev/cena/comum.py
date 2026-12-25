"""Peças comuns do cenário do Ateliê (Blender 5.2 via `pip install bpy`).

Coordenadas do Blender: X direita, Y para o fundo, Z para cima.
No jogo (glTF): x = X, y = Z, z = -Y. Origem = centro do topo do prato.
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler

ASSETS = None  # pasta com glb/ e casts/


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def colecao(nome):
    c = bpy.data.collections.new(nome)
    bpy.context.scene.collection.children.link(c)
    return c


# ---------------------------------------------------------------- materiais
def _imagens(mat):
    """Separa as texturas de um material importado do glTF: cor, normal, orm."""
    r = {}
    for n in mat.node_tree.nodes:
        if n.type != 'TEX_IMAGE' or not n.image:
            continue
        alvos = {l.to_node.type for o in n.outputs for l in o.links}
        if 'NORMAL_MAP' in alvos:
            r['normal'] = n.image
        elif 'SEPARATE_COLOR' in alvos or 'SEPRGB' in alvos:
            r['orm'] = n.image
        elif n.image.colorspace_settings.name == 'sRGB':
            r.setdefault('cor', n.image)
    return r


_cache = {}


def textura(nome):
    if nome in _cache:
        return _cache[nome]
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{ASSETS}/glb/{nome}.glb')
    novos = [o for o in bpy.data.objects if o not in antes]
    r = {}
    for o in novos:
        if o.type == 'MESH' and o.data.materials:
            r = _imagens(o.data.materials[0])
    for o in novos:
        bpy.data.objects.remove(o)
    _cache[nome] = r
    return r


class Mat:
    """Atalho para montar material com nós."""

    def __init__(self, nome):
        self.m = bpy.data.materials.new(nome)
        self.m.use_nodes = True
        self.nt = self.m.node_tree
        self.n = self.nt.nodes
        self.p = next(x for x in self.n if x.type == 'BSDF_PRINCIPLED')
        self.p.inputs['Roughness'].default_value = 0.8

    def no(self, tipo, **kw):
        x = self.n.new(tipo)
        for k, v in kw.items():
            if k.startswith('_'):
                x.inputs[k[1:]].default_value = v
            else:
                setattr(x, k, v)
        return x

    def liga(self, a, b):
        self.nt.links.new(a, b)

    def coord(self, escala=1.0, rot=(0, 0, 0), tipo='Object'):
        t = self.no('ShaderNodeTexCoord')
        mp = self.no('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (escala,) * 3 if not hasattr(escala, '__len__') else escala
        mp.inputs['Rotation'].default_value = rot
        self.liga(t.outputs[tipo], mp.inputs['Vector'])
        return mp.outputs['Vector']

    def mix(self, a, b, f, modo='MIX'):
        x = self.no('ShaderNodeMix', data_type='RGBA', blend_type=modo)
        for v, s in ((f, 0), (a, 6), (b, 7)):
            if isinstance(v, (int, float)):
                x.inputs[s].default_value = v if s == 0 else (v, v, v, 1)
            elif isinstance(v, tuple):
                x.inputs[s].default_value = (*v, 1) if len(v) == 3 else v
            else:
                self.liga(v, x.inputs[s])
        return x.outputs[2]

    def rampa(self, fac, pts):
        r = self.no('ShaderNodeValToRGB')
        e = r.color_ramp.elements
        while len(e) < len(pts):
            e.new(0.5)
        for el, (p, c) in zip(e, pts):
            el.position = p
            el.color = (c, c, c, 1) if isinstance(c, (int, float)) else (*c, 1)
        self.liga(fac, r.inputs['Fac'])
        return r.outputs['Color']

    def ruido(self, vec, escala, detalhe=4, dist=0.0):
        r = self.no('ShaderNodeTexNoise')
        r.inputs['Scale'].default_value = escala
        r.inputs['Detail'].default_value = detalhe
        r.inputs['Distortion'].default_value = dist
        self.liga(vec, r.inputs['Vector'])
        return r.outputs[0]

    def poeira(self, cor, quanto=0.6, tom=(0.72, 0.69, 0.64)):
        """Pó de pedra acumulado nas faces viradas para cima."""
        g = self.no('ShaderNodeNewGeometry')
        s = self.no('ShaderNodeSeparateXYZ')
        self.liga(g.outputs['Normal'], s.inputs[0])
        cima = self.rampa(s.outputs['Z'], [(0.55, 0.0), (0.95, 1.0)])
        r = self.rampa(self.ruido(self.coord(1.0), 5.0, 6), [(0.35, 0.15), (0.7, 1.0)])
        f = self.no('ShaderNodeMath', operation='MULTIPLY')
        self.liga(cima, f.inputs[0]); self.liga(r, f.inputs[1])
        f2 = self.no('ShaderNodeMath', operation='MULTIPLY')
        self.liga(f.outputs[0], f2.inputs[0]); f2.inputs[1].default_value = quanto
        return self.mix(cor, tom, f2.outputs[0])

    def relevo(self, altura, forca=0.3, dist=0.01):
        b = self.no('ShaderNodeBump')
        b.inputs['Strength'].default_value = forca
        b.inputs['Distance'].default_value = dist
        self.liga(altura, b.inputs['Height'])
        self.liga(b.outputs[0], self.p.inputs['Normal'])

    def cor(self, saida):
        if isinstance(saida, tuple):
            self.p.inputs['Base Color'].default_value = (*saida, 1)
        else:
            self.liga(saida, self.p.inputs['Base Color'])


def mat_textura(nome, tex, tam=1.0, tinta=(1, 1, 1), sat=1.0, val=1.0, rug=0.7, po=0.0, rot=(0, 0, 0), relevo=0.25):
    """Material com textura CC0 projetada em caixa; `tam` = metros por repetição."""
    M = Mat(nome)
    img = textura(tex)
    v = M.coord(1.0 / tam, rot)
    t = M.no('ShaderNodeTexImage', image=img['cor'], projection='BOX', projection_blend=0.15)
    M.liga(v, t.inputs['Vector'])
    h = M.no('ShaderNodeHueSaturation')
    h.inputs['Saturation'].default_value = sat
    h.inputs['Value'].default_value = val
    M.liga(t.outputs['Color'], h.inputs['Color'])
    c = M.mix(h.outputs[0], tinta, 1.0, 'MULTIPLY')
    # variação larga, para quebrar a repetição
    c = M.mix(c, M.rampa(M.ruido(M.coord(1.0), 1.7, 3), [(0.3, 0.78), (0.7, 1.08)]), 0.6, 'MULTIPLY')
    if po:
        c = M.poeira(c, po)
    M.cor(c)
    M.p.inputs['Roughness'].default_value = rug
    if relevo:
        M.relevo(t.outputs['Color'], relevo, 0.006)
    return M.m


def mat_liso(nome, cor, rug=0.6, metal=0.0, po=0.0, manchas=0.15):
    M = Mat(nome)
    c = M.mix(cor, M.rampa(M.ruido(M.coord(1.0), 9.0, 5), [(0.3, 0.6), (0.7, 1.15)]), manchas, 'MULTIPLY')
    if po:
        c = M.poeira(c, po)
    M.cor(c)
    M.p.inputs['Roughness'].default_value = rug
    M.p.inputs['Metallic'].default_value = metal
    return M.m


def mat_gesso(nome, cor=(0.80, 0.765, 0.70), sujeira=0.35):
    M = Mat(nome)
    v = M.coord(1.0)
    c = M.mix(cor, M.rampa(M.ruido(v, 6.0, 6, 0.4), [(0.32, (0.62, 0.55, 0.46)), (0.62, (1, 1, 1))]), sujeira, 'MULTIPLY')
    ao = M.no('ShaderNodeAmbientOcclusion', samples=4)
    ao.inputs['Distance'].default_value = 0.04
    c = M.mix(c, M.rampa(ao.outputs['AO'], [(0.35, (0.50, 0.42, 0.34)), (0.85, (1, 1, 1))]), 0.8, 'MULTIPLY')
    M.cor(c)
    M.p.inputs['Roughness'].default_value = 0.85
    M.relevo(M.ruido(v, 90.0, 3), 0.12, 0.002)
    return M.m


def mat_emissao(nome, cor, forca):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*cor, 1)
    e.inputs['Strength'].default_value = forca
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(e.outputs[0], o.inputs['Surface'])
    return m


# ---------------------------------------------------------------- geometria
def _obj(nome, me, mat, col=None, suave=False):
    o = bpy.data.objects.new(nome, me)
    if mat:
        me.materials.append(mat)
    (col or bpy.context.scene.collection).objects.link(o)
    if suave:
        me.shade_smooth()
    return o


def caixa(nome, lo, hi, mat, bisel=0.0, col=None, rot=None):
    lo, hi = Vector(lo), Vector(hi)
    c = (lo + hi) / 2
    d = hi - lo
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=d, verts=bm.verts)
    if bisel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bisel, min(d) * 0.45), segments=2, affect='EDGES', profile=0.6)
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me); bm.free()
    o = _obj(nome, me, mat, col)
    o.location = c
    if rot:
        o.rotation_euler = rot
    return o


def cilindro(nome, p0, p1, r0, r1, mat, lados=20, col=None, suave=True):
    p0, p1 = Vector(p0), Vector(p1)
    e = p1 - p0
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=lados, radius1=r0, radius2=r1, depth=e.length)
    bm.transform(Matrix.Translation((p0 + p1) / 2) @ e.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me); bm.free()
    o = _obj(nome, me, mat, col)
    if suave:
        for p in me.polygons:
            p.use_smooth = len(p.vertices) == 4
    return o


def torno(nome, perfil, mat, lados=32, col=None, loc=(0, 0, 0)):
    """Sólido de revolução; perfil = [(raio, z), ...] de baixo para cima."""
    vs, fs = [], []
    n = len(perfil)
    for r, z in perfil:
        for i in range(lados):
            a = 2 * math.pi * i / lados
            vs.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(n - 1):
        for i in range(lados):
            k = (i + 1) % lados
            fs.append((j * lados + i, j * lados + k, (j + 1) * lados + k, (j + 1) * lados + i))
    fs.append(tuple(reversed(range(lados))))
    fs.append(tuple((n - 1) * lados + i for i in range(lados)))
    me = bpy.data.meshes.new(nome)
    me.from_pydata(vs, [], fs); me.update()
    o = _obj(nome, me, mat, col)
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4
    o.location = loc
    return o


def pedra_bruta(nome, loc, dim, mat, semente=0, rot=0.0, col=None, rugos=0.05):
    from mathutils import noise
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.05, segments=1, affect='EDGES')
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
    d = Vector(dim)
    for v in bm.verts:
        p = Vector((v.co.x * d.x, v.co.y * d.y, v.co.z * d.z))
        q = p * 4 + Vector((semente * 7.3, semente * 3.1, 0))
        w = noise.noise(q) * rugos * 1.6 + noise.noise(q * 3.1) * rugos * 0.7
        cn = noise.cell(p * 7 + Vector((semente, 0, 0))) * rugos * 0.5
        v.co = p + p.normalized() * (w + cn)
    me = bpy.data.meshes.new(nome)
    bm.to_mesh(me); bm.free()
    o = _obj(nome, me, mat, col)
    o.location = Vector(loc) + Vector((0, 0, d.z / 2))
    o.rotation_euler = (0, 0, rot)
    return o


_modelos = {}


def modelo(nome, loc, rotz=0.0, escala=1.0, col=None):
    """Coloca um modelo CC0 (glb) na cena; repete a malha nas cópias."""
    if nome not in _modelos:
        antes = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{ASSETS}/glb/{nome}.glb')
        bpy.context.view_layer.update()
        novos = [o for o in bpy.data.objects if o not in antes]
        partes = []
        for o in novos:
            if o.type == 'MESH':
                me = o.data.copy()
                me.transform(o.matrix_world)
                partes.append(me)
        for o in novos:
            bpy.data.objects.remove(o)
        _modelos[nome] = partes
    r = []
    for me in _modelos[nome]:
        o = bpy.data.objects.new(nome, me)
        (col or bpy.context.scene.collection).objects.link(o)
        o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rotz, 4, 'Z') @ Matrix.Scale(escala, 4)
        r.append(o)
    return r


_gessos = {}


def carregar_gessos(blend):
    with bpy.data.libraries.load(blend) as (a, b):
        b.objects = a.objects
    for o in b.objects:
        if o and o.type == 'MESH':
            _gessos[o.name.split('.')[0]] = o.data


def gesso(nome, loc, altura, rotz, mat, col=None, rot=None):
    me = _gessos[nome]
    zs = [v.co.z for v in me.vertices]
    h = max(zs) - min(zs)
    o = bpy.data.objects.new('gesso_' + nome, me.copy())
    o.data.materials.clear(); o.data.materials.append(mat)
    (col or bpy.context.scene.collection).objects.link(o)
    s = altura / h
    o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rotz, 4, 'Z') @ (rot or Matrix.Identity(4)) @ Matrix.Scale(s, 4)
    return o
