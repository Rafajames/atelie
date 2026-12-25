"""Desenhos a sanguínea para a parede, feitos a partir dos próprios gessos. uso: python3 esbocos.py <assets>"""
import bpy, sys, math, numpy as np
from mathutils import Vector
from scipy.ndimage import gaussian_filter
from PIL import Image
A = sys.argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(A + '/casts/anat.blend') as (a, b): b.objects = a.objects
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = True
sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = 384, 512
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.9, 0, -.9); sc.collection.objects.link(lo)
r = np.random.default_rng(4)
for i, (n, rot) in enumerate((('busto_m', .6), ('mao', -.4), ('torso_h', -.5))):
    o = next(x for x in b.objects if x.name.startswith(n)); sc.collection.objects.link(o); o.rotation_euler = (0, 0, rot); bpy.context.view_layer.update()
    h = o.dimensions.z; cam.ortho_scale = h * 1.45; co.location = (0, -5, h * .5); co.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.filepath = f'{A}/casts/_e.png'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
    im = np.asarray(Image.open(f'{A}/casts/_e.png').convert('RGBA')).astype(np.float32) / 255
    al = im[..., 3]; lum = im[..., :3].mean(-1); H, W = al.shape
    yy, xx = np.mgrid[0:H, 0:W]
    hx = .5 + .5 * np.sin((xx + yy) * .9 + gaussian_filter(r.normal(0, 1, (H, W)), 6) * 30)
    borda = np.hypot(*np.gradient(gaussian_filter(al, 1.2))) * 7 + np.hypot(*np.gradient(gaussian_filter(lum, 1.0))) * 5 * al
    tom = np.clip((.78 - lum) * 1.7, 0, 1) * al
    tinta = np.clip(borda + tom * (.35 + .65 * hx) , 0, 1) * (.75 + .25 * r.random((H, W)))
    papel = np.array([.80, .735, .61]) * (1 + gaussian_filter(r.normal(0, 1, (H, W)), 14)[..., None] * .5)
    cor = papel * (1 - tinta[..., None]) + np.array([.52, .15, .09]) * tinta[..., None]
    Image.fromarray((np.clip(cor, 0, 1) * 255).astype(np.uint8)).save(f'{A}/casts/esboco{i}.png')
