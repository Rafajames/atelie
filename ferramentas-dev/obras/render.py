"""Renderiza uma malha .npz (v, f) em marmore claro, com fundo transparente (Blender Cycles).

Uso: python3 render.py malha.npz saida.webp [largura altura amostras giro_graus]
"""
import sys

import bpy
import numpy as np
from mathutils import Vector

ent, sai = sys.argv[1], sys.argv[2]
L, A, N, GIRO = (list(map(float, sys.argv[3:7])) + [480, 600, 64, 0][len(sys.argv[3:7]):])
dados = np.load(ent)
v, f = dados['v'], dados['f']

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
me = bpy.data.meshes.new('obra')
# jogo: Y para cima, frente +Z -> Blender: Z para cima, frente -Y
vb = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
me.from_pydata(vb.tolist(), [], f.tolist())
me.polygons.foreach_set('use_smooth', np.ones(len(f), dtype=bool))
me.update()
ob = bpy.data.objects.new('obra', me)
ob.rotation_euler = (0, 0, np.radians(GIRO))
cena.collection.objects.link(ob)

mat = bpy.data.materials.new('marmore')
mat.use_nodes = True
nos, lig = mat.node_tree.nodes, mat.node_tree.links
b = nos['Principled BSDF']
b.inputs['Base Color'].default_value = (0.83, 0.81, 0.77, 1)
b.inputs['Roughness'].default_value = 0.42
for nome, val in (('Subsurface Weight', 0.12), ('Subsurface Scale', 0.012), ('Specular IOR Level', 0.45)):
    if nome in b.inputs:
        b.inputs[nome].default_value = val
if 'Subsurface Radius' in b.inputs:
    b.inputs['Subsurface Radius'].default_value = (1.0, 0.75, 0.55)
# veios suaves
tex = nos.new('ShaderNodeTexCoord')
onda = nos.new('ShaderNodeTexNoise')
onda.inputs['Scale'].default_value = 5.5
onda.inputs['Detail'].default_value = 9
onda.inputs['Distortion'].default_value = 1.6
rampa = nos.new('ShaderNodeValToRGB')
rampa.color_ramp.elements[0].position = 0.40
rampa.color_ramp.elements[0].color = (0.60, 0.595, 0.585, 1)
rampa.color_ramp.elements[1].position = 0.56
rampa.color_ramp.elements[1].color = (0.86, 0.84, 0.80, 1)
lig.new(tex.outputs['Object'], onda.inputs['Vector'])
lig.new(onda.outputs['Fac'] if 'Fac' in onda.outputs else onda.outputs[0], rampa.inputs['Fac'])
lig.new(rampa.outputs['Color'], b.inputs['Base Color'])
me.materials.append(mat)


def area(pos, alvo, tam, forca, cor):
    luz = bpy.data.lights.new('luz', 'AREA')
    luz.size, luz.energy, luz.color = tam, forca, cor
    o = bpy.data.objects.new('luz', luz)
    o.location = pos
    o.rotation_euler = (Vector(alvo) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cena.collection.objects.link(o)


alt = float(v[:, 1].max())
meio = (0, 0, alt * 0.5)
area((-1.25, -0.80, 1.20), meio, 0.42, 25, (1.0, 0.965, 0.91))
area((1.25, 0.75, 0.9), meio, 0.5, 20, (1.0, 0.78, 0.56))
area((1.3, -1.2, 0.35), meio, 1.4, 1.5, (0.74, 0.85, 1.0))
mundo = bpy.data.worlds.new('m')
mundo.use_nodes = True
mundo.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.80, 0.88, 1)
mundo.node_tree.nodes['Background'].inputs[1].default_value = 0.10
cena.world = mundo

cam = bpy.data.cameras.new('cam')
cam.sensor_fit = 'VERTICAL'
cam.angle_y = np.radians(24)
oc = bpy.data.objects.new('cam', cam)
larg = max(np.ptp(v[:, 0]), np.ptp(v[:, 2]) * 0.8)
precisa = max(alt * 1.12, larg * 1.16 * A / L)
dist = precisa / 2 / np.tan(np.radians(12)) + float(v[:, 2].max()) * 0.6
oc.location = (0, -dist * np.cos(np.radians(9)), alt * 0.5 + dist * np.sin(np.radians(9)))
oc.rotation_euler = (Vector((0, 0, alt * 0.485)) - oc.location).to_track_quat('-Z', 'Y').to_euler()
cena.collection.objects.link(oc)
cena.camera = oc

cena.render.engine = 'CYCLES'
cena.cycles.device = 'CPU'
cena.cycles.samples = int(N)
cena.cycles.use_denoising = True
cena.cycles.max_bounces = 5
cena.render.film_transparent = True
cena.render.resolution_x, cena.render.resolution_y = int(L), int(A)
cena.render.resolution_percentage = 100
cena.view_settings.view_transform = 'Filmic'
cena.view_settings.look = 'High Contrast'
cena.view_settings.exposure = 0.55
fmt = 'WEBP' if sai.endswith('.webp') else 'PNG'
cena.render.image_settings.file_format = fmt
cena.render.image_settings.color_mode = 'RGBA'
if fmt == 'WEBP':
    cena.render.image_settings.quality = 86
cena.render.filepath = sai
bpy.ops.render.render(write_still=True)
print('ok', sai)
