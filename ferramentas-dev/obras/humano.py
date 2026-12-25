"""Corpo humano parametrico do MakeHuman (malha base e alvos em CC0, pacote npm makehuman-data 0.0.2).

A variavel de ambiente MAKEHUMAN aponta para a pasta "package" do pacote aberto.
"""
import json
import os

import numpy as np

_cache = {}


def _dados():
    if _cache:
        return _cache
    raiz = os.environ['MAKEHUMAN']
    m = json.load(open(f'{raiz}/public/data/models/human_full_size.json'))
    v = np.array(m['vertices'], float).reshape(-1, 3)
    f = np.array(m['faces']).reshape(-1, 10)
    t = json.load(open(f'{raiz}/src/json/targets/target-list.json'))['targets']
    nomes = sorted(t.keys() if isinstance(t, dict) else t)
    alvos = np.memmap(f'{raiz}/public/data/targets/targets.bin', dtype=np.int16, mode='r').reshape(len(nomes), len(v), 3)
    _cache.update(v=v, q=f[:, 1:5], mat=f[:, 5], nomes=nomes, alvos=alvos, mats=[x['DbgName'] for x in m['materials']])
    return _cache


def corpo(pesos):
    """Soma os alvos pedidos: {'trecho/do/nome': peso}. Devolve todos os vertices."""
    c = _dados()
    v = c['v'].copy()
    for trecho, p in pesos.items():
        achados = [i for i, n in enumerate(c['nomes']) if trecho in n]
        if len(achados) != 1:
            raise SystemExit(f'{trecho}: {len(achados)} alvos {[c["nomes"][i] for i in achados][:4]}')
        v += np.asarray(c['alvos'][achados[0]], float) * 1e-3 * p
    return v


def faces(*grupos):
    c = _dados()
    ids = [i for i, n in enumerate(c['mats']) if n in grupos]
    return c['q'][np.isin(c['mat'], ids)]


def suave(v, q, nivel=2):
    """Catmull-Clark (modificador do Blender) e triangulos."""
    import bpy
    usados, inv = np.unique(q, return_inverse=True)
    me = bpy.data.meshes.new('h')
    me.from_pydata(v[usados].tolist(), [], inv.reshape(q.shape).tolist())
    ob = bpy.data.objects.new('h', me)
    bpy.context.scene.collection.objects.link(ob)
    s = ob.modifiers.new('s', 'SUBSURF')
    s.levels = s.render_levels = nivel
    dg = bpy.context.evaluated_depsgraph_get()
    m2 = ob.evaluated_get(dg).to_mesh()
    m2.calc_loop_triangles()
    vv = np.empty(len(m2.vertices) * 3, np.float32); m2.vertices.foreach_get('co', vv)
    ff = np.empty(len(m2.loop_triangles) * 3, np.int32); m2.loop_triangles.foreach_get('vertices', ff)
    bpy.data.objects.remove(ob)
    return vv.reshape(-1, 3).astype(float), ff.reshape(-1, 3).astype(np.int64)
