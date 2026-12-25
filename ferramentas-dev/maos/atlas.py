"""UV, oclusão e pintura do atlas único usado por todas as peças."""
import os
import numpy as np
import bpy
import cena
from cena import gl
import ferramentas as fer
import pintura as pt

# densidade relativa de textura de cada material
DENS = {'pele': 1.0, 'linho': .50, 'aco': 1.0, 'ferro': .95, 'aco_grosa': 1.0, 'latao': .9, 'madeira': .75, 'madeira_cabeca': .8, 'cortica': .6, 'lixa': .7}


def area_uv_3d(o, uvn):
    me = o.data
    me.calc_loop_triangles()
    tl = np.empty(len(me.loop_triangles) * 3, int)
    me.loop_triangles.foreach_get('loops', tl)
    tv = np.empty(len(me.loop_triangles) * 3, int)
    me.loop_triangles.foreach_get('vertices', tv)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)[tv].reshape(-1, 3, 3)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[uvn].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)[tl].reshape(-1, 3, 2)
    a3 = np.linalg.norm(np.cross(co[:, 1] - co[:, 0], co[:, 2] - co[:, 0]), axis=1).sum() / 2
    e, f = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    a2 = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum() / 2
    return a3, a2


def esticamento(o):
    """Por triângulo: razão comprimento UV / comprimento 3D de cada aresta e área UV com sinal."""
    me = o.data
    vi = np.empty(len(me.loops), int)
    me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers['UVMap'].data.foreach_get('uv', uv)
    co, uv = co.reshape(-1, 3)[vi].reshape(-1, 3, 3), uv.reshape(-1, 3, 2)
    e, f = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    sa = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]
    l3 = np.maximum(np.linalg.norm(co - np.roll(co, -1, 1), axis=2), 1e-6)
    return np.linalg.norm(uv - np.roll(uv, -1, 1), axis=2) / l3, sa, uv


def tortos(o):
    """Triângulos que a redução da malha deixou atravessados na costura do UV: virados ou esticados demais."""
    r, sa, _ = esticamento(o)
    md = np.median(r)
    return (np.sign(sa) != np.sign(np.median(sa))) | (r.max(1) > 2.6 * md) | (np.abs(sa) < 1e-12), md


def abrir_uv(pecas):
    bpy.ops.object.select_all(action='DESELECT')
    for n, l in pecas.items():
        for o, m, b in l:
            me = o.data
            uv = me.uv_layers.new(name='UVMap')
            if m in ('pele', 'linho'):
                k = np.empty(len(me.loops) * 2, np.float32)
                me.uv_layers['mh'].data.foreach_get('uv', k)
                me.uv_layers['UVMap'].data.foreach_set('uv', k)
            me.uv_layers.active = me.uv_layers['UVMap']
            me.uv_layers['UVMap'].active_render = True
            if m in ('pele', 'linho'):
                ruim, md = tortos(o)
                bpy.ops.object.select_all(action='DESELECT')
                o.select_set(True)
                bpy.context.view_layer.objects.active = o
                bpy.context.tool_settings.mesh_select_mode = (False, False, True)
                bpy.ops.object.mode_set(mode='EDIT')
                bpy.ops.mesh.select_all(action='DESELECT')
                bpy.ops.object.mode_set(mode='OBJECT')
                me.polygons.foreach_set('select', ruim)
                bpy.ops.object.mode_set(mode='EDIT')
                bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=0.0, scale_to_bounds=False)
                bpy.ops.object.mode_set(mode='OBJECT')
                r, _, k = esticamento(o)
                k[ruim] *= md / max(np.median(r[ruim]), 1e-9)
                me.uv_layers['UVMap'].data.foreach_set('uv', k.astype(np.float32).ravel())
                print('   costura refeita:', n, m, int(ruim.sum()), 'de', len(ruim))
    # ferramentas: projeção automática
    for n, l in pecas.items():
        for o, m, b in l:
            if m in ('pele', 'linho'):
                continue
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=np.radians(50), island_margin=0.0, scale_to_bounds=False)
            bpy.ops.object.mode_set(mode='OBJECT')
    # iguala densidade
    for n, l in pecas.items():
        for o, m, b in l:
            a3, a2 = area_uv_3d(o, 'UVMap')
            f = DENS[m] * np.sqrt(a3 / max(a2, 1e-12))
            k = np.empty(len(o.data.loops) * 2, np.float32)
            o.data.uv_layers['UVMap'].data.foreach_get('uv', k)
            o.data.uv_layers['UVMap'].data.foreach_set('uv', k * f)
    # empacota tudo junto
    bpy.ops.object.select_all(action='DESELECT')
    todos = [x[0] for l in pecas.values() for x in l]
    for o in todos:
        o.select_set(True)
    bpy.context.view_layer.objects.active = todos[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.0025, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def triangulos(o, extras=()):
    me = o.data
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    tl = np.empty(nt * 3, int)
    me.loop_triangles.foreach_get('loops', tl)
    tv = np.empty(nt * 3, int)
    me.loop_triangles.foreach_get('vertices', tv)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    no = np.empty(len(me.loops) * 3)
    me.corner_normals.foreach_get('vector', no)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers['UVMap'].data.foreach_get('uv', uv)
    d = {'P': gl(co.reshape(-1, 3))[tv].reshape(nt, 3, 3), 'N': gl(no.reshape(-1, 3))[tl].reshape(nt, 3, 3), 'uv': uv.reshape(-1, 2)[tl].reshape(nt, 3, 2)}
    if 'rep' in me.attributes:
        r = np.empty(len(me.vertices) * 3)
        me.attributes['rep'].data.foreach_get('vector', r)
        d['rep'] = (r.reshape(-1, 3) / 10)[tv].reshape(nt, 3, 3)
    if 'mh' in me.uv_layers:
        k = np.empty(len(me.loops) * 2)
        me.uv_layers['mh'].data.foreach_get('uv', k)
        d['mh'] = k.reshape(-1, 2)[tl].reshape(nt, 3, 2)
    return d


def assar_ao(pecas, res, amostras, diz):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = amostras
    sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.light_settings.distance = .07
    img = bpy.data.images.new('ao', res, res, float_buffer=True, is_data=True)
    img.generated_color = (1, 1, 1, 1)
    mt = bpy.data.materials.new('assa')
    mt.use_nodes = True
    t = mt.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = img
    mt.node_tree.nodes.active = t
    # quem faz sombra em quem
    junto = {'MaoCinzel': ['Cinzel'], 'MaoMartelo': ['Marreta'], 'MaoLixa': ['Lixa'], 'Marreta': [], 'Maceta': []}
    limpa = True
    for n, l in pecas.items():
        vis = {n, *junto.get(n, [])}
        for k, ll in pecas.items():
            for o, _, _ in ll:
                o.hide_render = k not in vis
        for o, m, _ in l:
            o.data.materials.clear()
            o.data.materials.append(mt)
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type='AO', margin=0, use_clear=limpa)
            limpa = False
    for ll in pecas.values():
        for o, _, _ in ll:
            o.hide_render = False
    a = np.empty(res * res * 4, np.float32)
    img.pixels.foreach_get(a)
    diz('oclusão assada')
    a = a.reshape(res, res, 4)
    return a[..., 0], a[..., 3] > .5


def metade(a, normal=False):
    a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    if normal:
        n = a * 2 - 1
        a = n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5
    return a


def salvar(nome, arr, tmp, dados=False):
    from PIL import Image
    a = (np.clip(arr, 0, 1) * 255 + .5).astype(np.uint8)
    f = f'{tmp}/{nome}.png'
    Image.fromarray(a[::-1]).save(f)
    im = bpy.data.images.load(f, check_existing=False)
    im.name = nome
    if dados:
        im.colorspace_settings.name = 'Non-Color'
    return im


def pintar(pecas, bracos, dados, res, tmp, diz):
    from PIL import Image
    from scipy.ndimage import gaussian_filter, map_coordinates
    abrir_uv(pecas)
    diz('uv pronta')
    lista, tris = [], []
    for n, l in pecas.items():
        for o, m, b in l:
            d = triangulos(o)
            d.update(no=n, mat=m, b=b, ini=sum(len(x['uv']) for x in tris))
            tris.append(d)
    uv = np.concatenate([d['uv'] for d in tris])
    P3 = np.concatenate([d['P'] for d in tris])
    N3 = np.concatenate([d['N'] for d in tris])
    dono = np.concatenate([np.full(len(d['uv']), i) for i, d in enumerate(tris)])
    tid, bar = pt.rasterizar(uv, res)
    cheio = tid >= 0
    diz('rasterizou', len(uv), 'triângulos, ocupação %.2f' % cheio.mean())
    ares = res // 2
    ao, escrito = assar_ao(pecas, ares, 48, diz)
    # só vale o texel que o Blender pintou de verdade; o resto (borda das ilhas) vem do vizinho mais próximo
    dentro = pt.rasterizar(uv, ares, folga=False)[0]
    ch = (dentro >= 0) & escrito & (ao > 0)
    # tira o granulado sem vazar para fora das ilhas
    pes = gaussian_filter(ch.astype(np.float32), 1.0)
    ao = np.where(ch, gaussian_filter(ao * ch, 1.0) / np.maximum(pes, 1e-4), 1)
    ao = pt.dilatar(ao, ch)
    if res != ares:
        c = (np.arange(res) + .5) * ares / res - .5
        ao = map_coordinates(ao, np.meshgrid(c, c, indexing='ij'), order=1, mode='nearest')
    P = np.zeros((res, res, 3), np.float32)
    N = np.zeros((res, res, 3), np.float32)
    N[..., 2] = 1
    t, w = tid[cheio], bar[cheio]
    P[cheio] = np.einsum('ij,ijk->ik', w, P3[t])
    q = np.einsum('ij,ijk->ik', w, N3[t])
    N[cheio] = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
    grupo = np.full((res, res), -1, np.int32)
    grupo[cheio] = dono[t]
    cor = np.zeros((res, res, 3), np.float32)
    alt = np.zeros((res, res), np.float32)
    rug = np.full((res, res), .7, np.float32)
    met = np.zeros((res, res), np.float32)
    msk = np.asarray(Image.open(f'{dados}/textures/mpfb_fingernails.jpg').convert('L'), np.float32)[::-1] / 255
    for i, d in enumerate(tris):
        s = grupo == i
        if not s.any():
            continue
        p, a = P[s], ao[s]
        tl = tid[s] - d['ini']
        wl = bar[s]
        m = d['mat']
        sem = i * 3.7
        if m == 'pele':
            rep = np.einsum('ij,ijk->ik', wl, d['rep'][tl])
            mh = np.einsum('ij,ijk->ik', wl, d['mh'][tl])
            h, L = msk.shape
            x, y = np.clip(mh[:, 0] * L - .5, 0, L - 1.01), np.clip(mh[:, 1] * h - .5, 0, h - 1.01)
            x0, y0 = x.astype(int), y.astype(int)
            fx, fy = x - x0, y - y0
            un = (msk[y0, x0] * (1 - fx) + msk[y0, x0 + 1] * fx) * (1 - fy) + (msk[y0 + 1, x0] * (1 - fx) + msk[y0 + 1, x0 + 1] * fx) * fy
            r = pt.pele(rep, d['b'].m, un, a, sem)
        elif m == 'linho':
            uvm = np.einsum('ij,ijk->ik', wl, d['mh'][tl])
            r = pt.linho(uvm, p, a, sem)
        elif m == 'madeira':
            if d['no'] == 'Grosa':
                r = pt.madeira(p, np.array([0, 1., 0]), np.zeros(3), a, sem, .12)
            else:
                r = pt.madeira(p, fer.EIXO, np.array([0, fer.ALT, 0]), a, sem, .04, pega=(.115, .25))
        elif m == 'madeira_cabeca':
            bat = np.exp(-(p[:, 0] / .034) ** 2) * pt.suave(.030, .004, np.abs(p[:, 1]))
            r = pt.madeira(p, fer.EIXO, np.array([0, fer.ALT, 0]), a, sem, .20, batida=bat)
        elif m in ('aco', 'ferro', 'aco_grosa', 'latao'):
            y = p[:, 1]
            borda = np.zeros(len(p), np.float32)
            fio = topo = dentes = None
            tom = 1.0
            if m == 'ferro':
                H = 2 * fer.ALT
                k = np.minimum(y, H - y)
                topo = pt.suave(.0085, .0025, k)
                ang = np.arctan2(p[:, 2] * fer.EIXO[0] - p[:, 0] * fer.EIXO[2], p[:, 0] * fer.EIXO[0] + p[:, 2] * fer.EIXO[2])
                f8 = np.abs(((ang + np.pi / 8) % (np.pi / 4)) - np.pi / 8) / (np.pi / 8)
                borda = pt.suave(.80, 1.0, f8) * .75
                tom = .72
            elif m == 'aco' and d['no'] in ('Ponteiro', 'Cinzel', 'Gradina'):
                fio = pt.suave(.034, .010, y) * .85
                topo = pt.suave(.1900, .1965, y)
                ang = np.arctan2(p[:, 2], p[:, 0])
                f8 = np.abs(((ang + np.pi / 8) % (np.pi / 4)) - np.pi / 8) / (np.pi / 8)
                borda = pt.suave(.82, 1.0, f8) * .55 * pt.suave(.045, .06, y)
                tom = .88
            elif m == 'aco_grosa':
                # dentes da grosa em fileiras alternadas
                u1, v1 = p[:, 0] / .0021, y / .0030
                li = np.floor(v1)
                du = (u1 + .5 * (li % 2)) % 1 - .5
                dv = v1 % 1 - .35
                g = np.exp(-(du / .22) ** 2 - (dv / .24) ** 2)
                dentes = .00055 * g * pt.suave(.118, .110, y)
                borda = g * .9
                tom = .85
            r = pt.aco(p, a, borda, sem, fio, topo, tom, dentes)
            if m == 'latao':
                c = r[0] * np.array([1.45, 1.12, .62], np.float32)
                r = (np.clip(c, 0, .95), *r[1:])
        elif m == 'lixa':
            r = pt.folha_lixa(p, a, sem)
        else:
            r = pt.cortica(p, a, sem)
        cor[s], alt[s], rug[s], met[s] = r[0], r[1], r[2], r[3]
    diz('pintou')
    nor = pt.normal_de_altura(alt, P, N, cheio, grupo)
    diz('relevo')
    cor = pt.dilatar(cor, cheio)
    orm = pt.dilatar(np.stack([.25 + .75 * np.clip(ao, 0, 1), rug, met], 2), cheio)
    nor = pt.dilatar(nor, cheio) * .5 + .5
    if res > 1024:
        orm, nor = metade(orm), metade(nor, True)
    ic = salvar('cor', cor, tmp)
    io = salvar('orm', orm, tmp, True)
    inn = salvar('nor', nor, tmp, True)
    m = bpy.data.materials.new('atelie_maos')
    m.use_nodes = True
    m.use_backface_culling = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    def tex(im):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = im
        return t
    nt.links.new(tex(ic).outputs['Color'], b.inputs['Base Color'])
    s = nt.nodes.new('ShaderNodeSeparateColor')
    to = tex(io)
    nt.links.new(to.outputs['Color'], s.inputs['Color'])
    nt.links.new(s.outputs['Green'], b.inputs['Roughness'])
    nt.links.new(s.outputs['Blue'], b.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tex(inn).outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    # oclusão no canal R, no formato que o exportador glTF reconhece
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gn = nt.nodes.new('ShaderNodeGroup')
    gn.node_tree = g
    nt.links.new(s.outputs['Red'], gn.inputs['Occlusion'])
    for l in pecas.values():
        for o, _, _ in l:
            o.data.materials.clear()
            o.data.materials.append(m)
    diz('material pronto')
