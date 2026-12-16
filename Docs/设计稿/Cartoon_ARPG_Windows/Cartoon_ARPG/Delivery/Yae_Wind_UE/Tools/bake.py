"""Blender batch conversion. Run node Tools/sample.cjs first."""
from pathlib import Path
import bpy, json, math
from mathutils import Vector, Quaternion
base=Path(__file__).resolve().parent.parent
out=base/'UE'
s=json.loads((out/'Cast60.json').read_text(encoding='utf8'))
g=json.loads((base/'Tools/Mesh.temp.json').read_text(encoding='utf8'))
scale=s['cmPerUnit']
def xyz(v,scale=scale):
    x,y,z=v
    return Vector((x*scale,-z*scale,y*scale))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.name='WindCast'
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=0.01
scene.render.fps=s['fps']
scene.frame_start=0
scene.frame_end=s['frames'][-1]['f']
arm=bpy.data.armatures.new('YaeRig')
rig=bpy.data.objects.new('Armature',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,head,parent=None):
    b=arm.edit_bones.new(name)
    b.head=head
    b.tail=head+Vector((0,1,0))
    b.parent=parent
    return b
root=bone('root',Vector())
eb=[bone(b['id'],xyz(b['world'])) for b in s['bones']]
for b,a in zip(s['bones'],eb):
    a.parent=root if b['parent']<0 else eb[b['parent']]
bone('FX_Wind',Vector(),root)
bpy.ops.object.mode_set(mode='OBJECT')
arm.display_type='STICK'
mesh=bpy.data.meshes.new('Yae')
obj=bpy.data.objects.new('SK_Yae',mesh)
scene.collection.objects.link(obj)
obj.parent=rig
obj.modifiers.new('Skin','ARMATURE').object=rig
textures=['Face','Hair','Body','Skin']
indices=[];faces=[];offset=0;seen=set()
for i,m in enumerate(g['slots']):
    n=m['count']
    if m['visible'] and i!=23: # skirt back is a duplicate; use a two-sided material
        for tri in g['faces'][offset:offset+n]:
            key=tuple(sorted(tri))
            if key in seen:continue
            seen.add(key)
            faces.append(tri)
            indices.append(textures.index(m['texture']))
    offset+=n
assert offset==len(g['faces'])
verts=g['vertices']
mesh.from_pydata([xyz(v[0]) for v in verts],[],faces)
mesh.update()
uv=mesh.uv_layers.new(name='UV0')
for l in mesh.loops:
    u,v=verts[l.vertex_index][2]
    uv.data[l.index].uv=(u,1-v)
for name in textures:
    m=bpy.data.materials.new('M_'+name)
    m.use_nodes=True
    tex=m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(out/'Textures'/(name+'.png')))
    tex.image.alpha_mode='STRAIGHT'
    tex.location=(-480,280)
    bs=m.node_tree.nodes.get('Principled BSDF')
    m.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
    m.node_tree.links.new(tex.outputs['Alpha'],bs.inputs['Alpha'])
    bs.inputs['Roughness'].default_value=1
    mesh.materials.append(m)
for p,i in zip(mesh.polygons,indices):
    p.material_index=i
    p.use_smooth=True
mesh.normals_split_custom_set_from_vertices([xyz(v[1],1).normalized() for v in verts])
groups=[obj.vertex_groups.new(name=b['id']) for b in s['bones']]
for i,v in enumerate(verts):
    weights={}
    for j,w in zip(v[3],v[4]):
        if w>0 and 0<=j<len(groups):weights[j]=weights.get(j,0)+w
    total=sum(weights.values())
    assert total>0,(i,v)
    for j,w in weights.items():groups[j].add([i],w/total,'REPLACE')
obj.shape_key_add(name='Basis')
keys=[]
for m in g['morphs']:
    k=obj.shape_key_add(name=m['id'],from_mix=False)
    for i,d in m['offsets']:k.data[i].co+=xyz(d)
    keys.append(k)
pb=[rig.pose.bones[b['id']] for b in s['bones']]
prev={}
for frame in s['frames']:
    f=frame['f']
    for i,v in zip(s['animatedBoneIndices'],frame['transforms']):
        b=pb[i]
        if b.name=='Hips':
            b.location=xyz(v[:3])
            b.keyframe_insert('location',frame=f,group=b.name)
        x,y,z,w=v[3:]
        q=Quaternion((w,x,-z,y)).normalized()
        if i in prev and q.dot(prev[i])<0:q.negate()
        prev[i]=q
        b.rotation_quaternion=q
        b.keyframe_insert('rotation_quaternion',frame=f,group=b.name)
    fx=rig.pose.bones['FX_Wind']
    fx.location=xyz(frame['fx'])
    fx.keyframe_insert('location',frame=f,group=fx.name)
    for i,w in zip(s['faceIndices'],frame['face']):
        keys[i].value=w
        keys[i].keyframe_insert('value',frame=f)
rig.animation_data.action.name='A_Yae_WindCast'
for act in bpy.data.actions:
    for lay in act.layers:
        for strip in lay.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for k in curve.keyframe_points:k.interpolation='LINEAR'
for name,t in [('Raise',1.25),('Release',s['release']),('Burst',s['hit']),('Recover',5.6)]:
    scene.timeline_markers.new(name,frame=round(t*s['fps']))
for i in (0,45,100,186,210,230,320,420):
    scene.frame_set(i)
    for n,field in [('hand_r','hand'),('FX_Wind','fx')]:
        err=(rig.pose.bones[n].head-xyz(s['frames'][i][field])).length
        assert err<.005,(i,n,err)
scene.frame_set(0)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Yae_Wind.blend'),compress=True,relative_remap=True)
bpy.ops.export_scene.fbx(filepath=str(out/'Yae_Wind.fbx'),object_types={'MESH','ARMATURE'},
    apply_unit_scale=True,apply_scale_options='FBX_SCALE_UNITS',axis_forward='-Z',axis_up='Y',
    use_mesh_modifiers=False,mesh_smooth_type='FACE',add_leaf_bones=False,
    bake_anim=True,bake_anim_use_all_actions=False,bake_anim_use_nla_strips=False,
    bake_anim_simplify_factor=0.0,bake_anim_step=1.0,path_mode='RELATIVE',embed_textures=False)
print('Exported',len(arm.bones),len(mesh.polygons),len(keys))
