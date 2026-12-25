"""Gera public/modelos/maos.glb. Uso: python3 gerar.py <pasta mpfb2> <saida.glb> [--simples] [--res 2048]"""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
import cena
from cena import malha, gl, bl

ARG = sys.argv[1:]
DADOS, SAIDA = ARG[0], ARG[1]
SIMPLES = '--simples' in ARG
RES = int(ARG[ARG.index('--res') + 1]) if '--res' in ARG else 2048
TMP = os.environ.get('TMPDIR_MAOS', '/tmp')
t0 = time.time()


def diz(*a):
    print('[%5.1fs]' % (time.time() - t0), *a, flush=True)


CORES = {'aco': (.36, .355, .35), 'aco_grosa': (.30, .30, .31), 'latao': (.60, .45, .20), 'madeira': (.45, .24, .10), 'madeira_cabeca': (.33, .17, .08),
         'ferro': (.17, .17, .18), 'cortica': (.45, .28, .14), 'lixa': (.05, .05, .06), 'pele': (.44, .20, .115), 'linho': (.50, .40, .27)}
METAL = ('aco', 'aco_grosa', 'latao', 'ferro')


def aplicar_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear()
    o.data = me


def objetos():
    """nome do nó -> [(objeto, material, info)]"""
    pecas, bracos = cena.montar(DADOS)
    for n, l in pecas.items():
        for o, m, _ in l:
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.normals_make_consistent(inside=False)
            bpy.ops.object.mode_set(mode='OBJECT')
            if m in ('aco', 'ferro', 'aco_grosa'):
                o.data.set_sharp_from_angle(angle=math.radians(32))
    for n, b in bracos.items():
        faces, uvs = [], []
        for f, u in zip(b.b.faces, b.b.uv):
            if b.s[f].max() < .140:
                faces.append(f)
                uvs.append(u)
        usados = sorted({i for f in faces for i in f})
        mp = {i: k for k, i in enumerate(usados)}
        o = malha(n + '_pele', b.v[usados], [[mp[i] for i in f] for f in faces])
        me = o.data
        at = me.attributes.new('rep', 'FLOAT_VECTOR', 'POINT')
        at.data.foreach_set('vector', (b.b.v[usados] * 10).astype(np.float32).ravel())
        uv = me.uv_layers.new(name='mh')
        uv.data.foreach_set('uv', np.array([c for u in uvs for c in u], np.float32).ravel())
        s = o.modifiers.new('s', 'SUBSURF')
        s.levels = s.render_levels = 2
        aplicar_mods(o)
        d = o.modifiers.new('d', 'DECIMATE')
        d.ratio = 5600 / (len(o.data.polygons) * 2)
        aplicar_mods(o)
        o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
        v, f, uvm = b.manga(semente={'MaoCinzel': 1, 'MaoMartelo': 2}.get(n, 3))
        m = malha(n + '_manga', v, f)
        uv = m.data.uv_layers.new(name='mh')
        uv.data.foreach_set('uv', np.array([c for u in uvm for c in u], np.float32).ravel())
        d = m.modifiers.new('d', 'DECIMATE')
        d.ratio = 2800 / (len(m.data.polygons) * 2)
        aplicar_mods(m)
        m.data.polygons.foreach_set('use_smooth', [True] * len(m.data.polygons))
        for x in (o, m):
            x.modifiers.new('t', 'TRIANGULATE')
            aplicar_mods(x)
        pecas[n] = [(o, 'pele', b), (m, 'linho', b)]
        diz(n, 'pele', len(o.data.polygons), 'manga', len(m.data.polygons))
    return pecas, bracos


def exportar(pecas, caminho):
    for n, l in pecas.items():
        obs = [x[0] for x in l]
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        if len(obs) > 1:
            bpy.ops.object.join()
        # nó com o nome combinado, sem transformação; a malha vai dentro dele (a compactação mexe na escala da malha)
        obs[0].name = n + '_malha'
        obs[0].data.name = n
        no = bpy.data.objects.new(n, None)
        bpy.context.scene.collection.objects.link(no)
        obs[0].parent = no
        for a in ('rep',):
            if a in obs[0].data.attributes:
                obs[0].data.attributes.remove(obs[0].data.attributes[a])
        if 'mh' in obs[0].data.uv_layers:
            obs[0].data.uv_layers.remove(obs[0].data.uv_layers['mh'])
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=caminho, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_normals=True,
                              export_texcoords=not SIMPLES, export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False,
                              export_vertex_color='NONE', export_extras=False)
    diz('exportou', caminho, os.path.getsize(caminho) // 1024, 'KB')


if __name__ == '__main__':
    pecas, bracos = objetos()
    if SIMPLES:
        mats = {}
        for l in pecas.values():
            for o, m, _ in l:
                if m not in mats:
                    k = bpy.data.materials.new(m)
                    k.use_nodes = True
                    b = k.node_tree.nodes['Principled BSDF']
                    b.inputs['Base Color'].default_value = (*CORES[m], 1)
                    b.inputs['Metallic'].default_value = .9 if m in METAL else 0
                    b.inputs['Roughness'].default_value = {'pele': .6, 'linho': .95, 'madeira': .6}.get(m, .5)
                    mats[m] = k
                o.data.materials.clear()
                o.data.materials.append(mats[m])
        exportar(pecas, SAIDA)
    else:
        import atlas
        atlas.pintar(pecas, bracos, DADOS, RES, TMP, diz)
        exportar(pecas, SAIDA)
