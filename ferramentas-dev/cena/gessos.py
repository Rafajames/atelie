"""Recorta gessos (bustos, torso, mão, pé, crânio) e o écorché das figuras anatômicas. uso: python3 gessos.py ASSETS"""
import bpy,bmesh,sys,os
from mathutils import Vector,Matrix
S=sys.argv[-1]
os.makedirs(S+'/casts',exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(f):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f); bpy.context.view_layer.update()
    return {o.name:o for o in bpy.data.objects if o not in before and o.type=='MESH'}
def world_bm(objs,fill=False):
    bm=bmesh.new()
    for o in objs:
        me=o.data.copy(); me.transform(o.matrix_world); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=0.0002)
    if fill: bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
    return bm
def cut(bm,co,no,fill=True):  # remove o lado para onde no aponta
    g=bm.verts[:]+bm.edges[:]+bm.faces[:]
    r=bmesh.ops.bisect_plane(bm,geom=g,plane_co=Vector(co),plane_no=Vector(no).normalized(),clear_outer=True)
    if fill:
        e=[x for x in r['geom_cut'] if isinstance(x,bmesh.types.BMEdge)]
        try: bmesh.ops.holes_fill(bm,edges=e,sides=0)
        except Exception as ex: print('fill',ex)
out={}
def save(bm,name,rot=None,smooth=True):
    if rot is not None: bm.transform(rot)
    lo=Vector([min(v.co[k] for v in bm.verts) for k in range(3)]); hi=Vector([max(v.co[k] for v in bm.verts) for k in range(3)])
    c=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z)); bm.transform(Matrix.Translation(-c))
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=smooth
    o=bpy.data.objects.new(name,me); out[name]=o; print(name,len(me.polygons),[round(x,3) for x in (hi-lo)])
m=imp(f'{S}/glb/anatomy-male.glb')
sk=[o for n,o in m.items() if n.startswith('skin')]
def bust(objs,name,z0,xw,slope,back=None):
    bm=world_bm(objs,True)
    cut(bm,(0,0,z0),(0,0,-1))
    cut(bm,(xw,0,z0+0.05),(1,0,-slope)); cut(bm,(-xw,0,z0+0.05),(-1,0,-slope))
    save(bm,name)
bust(sk,'busto_h',1.32,0.165,0.55)
bm=world_bm(sk); cut(bm,(0,0,0.93),(0,0,-1)); cut(bm,(0,0,1.49),(0,0.25,1)); cut(bm,(0.185,0,1.25),(1,0,-0.12)); cut(bm,(-0.185,0,1.25),(-1,0,-0.12)); save(bm,'torso_h')
bm=world_bm(sk); cut(bm,(0,0,0.985),(0,0,1)); cut(bm,(0.2,0,0),(-1,0,0),fill=False); save(bm,'mao',Matrix.Rotation(3.14159,4,'Y'))
bm=world_bm(sk); cut(bm,(0,0,0.24),(0,0,1)); cut(bm,(0,0,0),(-1,0,0),fill=False); save(bm,'pe')
sku=[m[n] for n in ('skull','mandible','teeth')]
save(world_bm(sku),'cranio')
mus=[o for n,o in m.items() if any(k in n for k in ('muscles','deltoid','trapezius','clavicle','sternum','ribs','skull','mandible','teeth','eye_','spine_cervical','spine_thoracic','rotator','scapula','larynx','salivary','intercostals')) and not any(k in n for k in ('foot','shin','hand','forearm'))]
bm=world_bm(mus); cut(bm,(0,0,1.12),(0,0,-1),fill=False); cut(bm,(0.2,0,1.2),(1,0,-0.1),fill=False); cut(bm,(-0.2,0,1.2),(-1,0,-0.1),fill=False); save(bm,'ecorche')
for o in list(m.values()): bpy.data.objects.remove(o)
f=imp(f'{S}/glb/anatomy-female.glb')
sf=[o for n,o in f.items() if n.startswith('skin')]
pts=[o.matrix_world@Vector(c) for o in sf for c in o.bound_box]; H=max(p.z for p in pts); print('altura f',H)
bust(sf,'busto_m',H-0.36,0.13,0.55)
for o in list(f.values()): bpy.data.objects.remove(o)
for o in list(bpy.data.objects):
    if o.name not in out: bpy.data.objects.remove(o)
for i,(k,o) in enumerate(out.items()):
    bpy.context.scene.collection.objects.link(o)
    if len(o.data.polygons)>45000:
        bpy.context.view_layer.objects.active=o; mo=o.modifiers.new('d','DECIMATE'); mo.ratio=45000/len(o.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=S+'/casts/anat.blend')
for i,(k,o) in enumerate(out.items()): s=0.9/max(o.dimensions); o.scale=(s,)*3; o.location=((i%4)*1.05,0,-(i//4)*1.05)
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=4.4; co=bpy.data.objects.new('c',cam); bpy.context.scene.collection.objects.link(co)
co.location=(1.57,-6,-0.05); co.rotation_euler=(1.5708,0,0)
l=bpy.data.lights.new('s','SUN'); l.energy=3; lo_=bpy.data.objects.new('s',l); lo_.rotation_euler=(0.9,0,-0.8); bpy.context.scene.collection.objects.link(lo_)
w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.35,.35,1)
sc=bpy.context.scene; sc.camera=co; sc.render.engine='CYCLES'; sc.cycles.samples=10; sc.cycles.use_denoising=True; sc.render.resolution_x=1100; sc.render.resolution_y=560
sc.render.filepath=S+'/anat.png'; bpy.ops.render.render(write_still=True)
