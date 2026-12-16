import bpy, json
from mathutils import Vector
from pathlib import Path
base=Path(__file__).resolve().parent.parent/'UE'
s=json.loads((base/'Cast60.json').read_text(encoding='utf8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
sc.unit_settings.scale_length=0.01
sc.render.fps=60
bpy.ops.import_scene.fbx(filepath=str(base/'Yae_Wind.fbx'),anim_offset=0,use_image_search=False)
rig=next(o for o in sc.objects if o.type=='ARMATURE')
obj=next(o for o in sc.objects if o.type=='MESH')
print('Check',len(rig.pose.bones),len(obj.data.vertices),len(obj.data.polygons),len(obj.data.shape_keys.key_blocks),rig.animation_data.action.frame_range[:],sc.render.fps)
print([(im.name,im.size[:]) for im in bpy.data.images])
print('rig transform',rig.matrix_world)
print('mesh bounds',obj.dimensions[:])
print('root',[(b.name,b.head[:]) for b in rig.pose.bones if not b.parent])
err=0;faceerr=0
for i in range(421):
    sc.frame_set(i)
    for keyidx,expected in zip(s['faceIndices'],s['frames'][i]['face']):
        name=s['morphs'][keyidx]['id']
        faceerr=max(faceerr,abs(obj.data.shape_keys.key_blocks[name].value-expected))
    for n,f in [('hand_r','hand'),('FX_Wind','fx')]:
        got=rig.matrix_world@rig.pose.bones[n].head
        x,y,z=s['frames'][i][f]
        ref=Vector((x,-z,y))*s['cmPerUnit']
        if i in (0,100,210,268,420):print(i,n,got,ref,'diff',(got-ref).length)
        err=max(err,(got-ref).length)
print('max error (cm)',err)
assert err<.02,err
assert len(obj.data.shape_keys.key_blocks)==67
assert len([im for im in bpy.data.images if im.size[0]>0])>=4
assert len(rig.pose.bones)==458 and len(obj.data.polygons)==25371
print('face error',faceerr)
assert faceerr<.001
print('FBX OK')
