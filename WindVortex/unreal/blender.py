"""Build the editable Blender scene and the per-layer Unreal static meshes."""
import gzip
import json
import runpy
import tempfile
from pathlib import Path
from math import cos, sin, tau
from random import Random

import bpy
from mathutils import Euler, Vector, Matrix


ROOT = Path(__file__).resolve().parent
motion = runpy.run_path(str(ROOT / "motion.py"))
FBX = ROOT / "FBX"
FBX.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.render.fps = 30
scene.frame_end = motion["DURATION"]*motion["FPS"]
scene.render.resolution_x, scene.render.resolution_y = 1600, 960
scene.world = bpy.data.worlds.new("Night")
scene.world.color = (.008, .028, .07)
hero = bpy.data.collections.new("01 | Wind weaver")
spell = bpy.data.collections.new("02 | Vortex")
land = bpy.data.collections.new("03 | Mountain pass")
for group in (hero, spell, land):
    scene.collection.children.link(group)
objects = {}


def material(name, rgb, light=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*rgb, 1)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    if light:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = light
    return mat


stone = material("Slate", (.043, .079, .115))
ice = material("Compressed air", (.34, .69, .94), 1.2)
blue = material("Plasma", (.012, .33, .87), 2.1)
white = material("Filaments", (.69, .94, 1), 4)
amber = material("Leaves", (.89, .23, .02))


def mesh(name, verts, faces, channels, group, mat, normals=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    if normals:
        data.normals_split_custom_set_from_vertices(normals)
    for i in range(0, len(channels[0]), 2):
        layer = data.uv_layers.new(name=f"Data{i//2}")
        layer.data.foreach_set("uv", [v for loop in data.loops
                                      for v in (channels[loop.vertex_index][i],
                                                1 - channels[loop.vertex_index][i+1])])
    if name == "Weaver":
        # Material slots are for editing the .blend only. UE reads colors from UV0/1.
        palette = {}
        for poly in data.polygons:
            color = tuple(round(c, 4) for c in channels[poly.vertices[0]][:3])
            if color not in palette:
                label = "Cloth " + "".join(f"{round(c*255):02X}" for c in color)
                palette[color] = len(palette)
                data.materials.append(material(label, [c**2.2 for c in color]))
            poly.material_index = palette[color]
    else:
        data.materials.append(mat)
    obj = bpy.data.objects.new("SM_"+name, data)
    group.objects.link(obj)
    objects[name] = obj
    return obj


def triples(coords):
    return zip(*[iter(coords)]*3)


with gzip.open(Path(tempfile.gettempdir()) / "WindVortex-source.json.gz", "rt") as f:
    source = json.load(f)
for name, data in source.items():
    if name == "Weaver":
        joints = motion["group_ids"](data)
        for uv, joint in zip(data["uv"], joints):
            uv.extend((joint,0))
    group = hero if name == "Weaver" else spell if name in ("Heart", "Pinwheel") else land
    mat = blue if name == "Heart" else ice if name == "Pinwheel" else stone
    mesh(name, [(x, -z, y) for x, y, z in triples(data["pos"])], list(triples(data["indices"])),
         data["uv"], group, mat, [(x, -z, y) for x, y, z in triples(data["normal"])])


# Ribbon geometry is editable in Blender. UV0 provides arc length and side,
# UV1 carries the strip index and family, including on the particle quads.
def strips(name, families, segments, sample, mat=ice):
    verts, faces, uv = [], [], []
    for family, count in enumerate(families):
        for i in range(count):
            for j in range(segments+1):
                u = j/segments
                k = len(verts)
                for side in (0, 1):
                    verts.append(sample(family, i, u, 2*side-1))
                    uv.append((u, side, i, family))
                if j:
                    faces.append((k-2, k, k+1, k-1))
    mesh(name, verts, faces, uv, spell, mat)


def filament(family, i, u, side):
    a = i*2.4 + u*(1.4+2.9*(i*.51 % 1))
    r = .46+.034*(i*.35 % 1)+.092*family + side*.005
    p = Vector((r*cos(a), r*sin(a), .041*sin(3*a+i)))
    p.rotate(Euler((i*1.74, i*3.78, 0)))
    return p


def flow(family, i, u, side):
    a = i*2.4 - u*(.65 + 1.45*(i*.343 % 1))
    r = 1.45+.89*(i*.49 % 1)-u*.15+side*.016
    return r*cos(a), r*sin(a), .28*sin(a+i)+side*.006


def pressure(family, i, u, side):
    x, y, z = flow(family, i, u, side)
    return x, y, (.21 + (i*.317 % 1)*(1.75 if family else .4) + z*.5 + side*.023)


def billboard(family, i, u, side):
    a, r = i*2.4, .73+2.1*(i*.227 % 1)
    w = [.009, .065, .38, .026][family]
    return r*cos(a)+(u*2-1)*w, r*sin(a), .15+(i*.617 % 1)*[3, 2.5, .15, .96][family]+side*w


strips("Threads", [70, 29], 72, filament, white)
strips("Wake", [26, 12, 18], 60, flow)
strips("Pressure", [40, 18, 25], 42, pressure)
strips("Motes", [510], 1, billboard, white)
strips("Debris", [0, 33, 0, 55], 1, billboard, amber)
strips("Dust", [0, 0, 58], 1, billboard, stone)
strips("Glow", [1], 1, lambda f,i,u,s: ((2*u-1)*1.85,0,s*1.85), blue)


def shock(family, i, u, side):
    angle = tau*u+i*2.39
    r = (4.5 if family==0 else 8.) + .06*side
    p = Vector((cos(angle)*r,sin(angle)*r,0))
    if family==0:
        p.rotate(Euler((i*.439,i*1.372,0)))
    return p


strips("Shock", [84, 9, 17], 84, shock)
strips("Ejecta", [210,85,64], 1, billboard, stone)
strips("Trail", [32], 36, lambda f,i,u,s:(.21*cos(i)+s*.025, -u*6, .23*sin(i)), white)


def cairn():
    """Fractured stone spires at the hit point. UVs carry per-piece pivots."""
    rng = Random(157)
    verts, faces, uv = [], [], []
    for i in range(58):
        a = tau*i/58
        r = .17 + rng.random()*1.91
        x, y = cos(a)*r, sin(a)*r
        h = (.7 + 1.45*rng.random())*(2.35-r)
        w = rng.uniform(.22,.59)
        start = len(verts)
        for z, radius in [(-.2,1.),(h*.77,.91),(h,.49)]:
            for j in range(6):
                k = a+tau*j/6
                verts.append((x+w*radius*cos(k)+.18*z,y+w*radius*sin(k),z+rng.uniform(-.09,.09)))
                uv.append((i,h,x,y))
        for j in range(6):
            for offset in (0,6):
                k = start+offset+j
                b = start+offset+(j+1)%6
                faces.append((k,b,b+6,k+6))
        faces.append(tuple(range(start+12,start+18)))
        faces.append(tuple(reversed(range(start,start+6))))
    mesh("Cairn", verts, faces, uv, land, stone)


cairn()

# Export at local origin, in metres. Preserve the UV payload and avoid creating
# dozens of imported material sections from the character preview palette.
for name, obj in objects.items():
    temp = obj.copy()
    temp.data = obj.data.copy()
    temp.data.materials.clear()
    scene.collection.objects.link(temp)
    temp.select_set(True)
    bpy.context.view_layer.objects.active = temp
    result = bpy.ops.export_scene.fbx(
        filepath=str(FBX/f"SM_{name}.fbx"), use_selection=True,
        axis_forward="-Y", axis_up="Z", apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_UNITS", object_types={"MESH"},
        bake_anim=False, use_custom_props=False, use_mesh_modifiers=False, mesh_smooth_type="FACE")
    if "FINISHED" not in result:
        raise RuntimeError(name)
    bpy.data.objects.remove(temp, do_unlink=True)


def light(name, location, power, color):
    data = bpy.data.lights.new(name, "POINT")
    data.energy, data.color, data.shadow_soft_size = power, color, 1.35
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = location


def space(p):
    return Vector((p[0],-p[2],p[1]))


def rig_character():
    body = objects["Weaver"]
    names = ("Base", "Spine", "Throw", "Forearm", "Balance")
    pivots = [(0,0,0), motion["HIPS"], motion["SHOULDER"], motion["ELBOW"], motion["SUPPORT"]]
    rig = bpy.data.objects.new("Throw rig",bpy.data.armatures.new("Wind weaver"))
    hero.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for i,name in enumerate(names):
        bone = rig.data.edit_bones.new(name)
        bone.head = space(pivots[i])
        bone.tail = bone.head+Vector((0,.29,0))
        if i:
            bone.parent = rig.data.edit_bones[names[(0,0,1,2,1)[i]]]
    bpy.ops.object.mode_set(mode="OBJECT")
    for i,name in enumerate(names):
        group = body.vertex_groups.new(name=name)
        group.add([j for j,part in enumerate(joints) if i==part],1.,"REPLACE")
    body.modifiers.new("Cast","ARMATURE").object = rig
    rig.show_in_front = True
    for frame in range(1,scene.frame_end+2):
        lean, twist, upper, forearm, balance = motion["angles"]((frame-1)/30)
        for i, angle in enumerate((lean,upper,forearm,balance),1):
            rot = Matrix.Rotation(angle,3,"X")
            if i==1:
                rot = Matrix.Rotation(twist,3,"Z") @ rot
            bone = rig.pose.bones[names[i]]
            bone.rotation_quaternion = rot.to_quaternion()
            bone.keyframe_insert(data_path="rotation_quaternion",frame=frame)
    rig.select_set(False)


rig_character()
origin = space(motion["CORE"])
light("Core", origin, 185, (.18, .75, 1))
light("Fill", (1, -3, 3), 315, (1, .9, .77))
camera = bpy.data.objects.new("Hero camera", bpy.data.cameras.new("Full"))
scene.collection.objects.link(camera)
camera.location = (.12, -6.96, 1.055)
camera.rotation_euler = (Vector((-.19, 0, 1.765))-camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.lens = 37.6
scene.camera = camera
for name in ("Dust", "Motes", "Glow", "Debris","Trail","Ejecta"):
    objects[name].hide_render = True
    objects[name].hide_set(True)  # camera-facing cards are expanded by the UE material
objects["Cairn"].location = (0,-18,0)
island = objects["Cliff"].copy()
land.objects.link(island)
island.location = (0,-18,0)
island.scale = (2.45,2.45,1)
blast = objects["Heart"].copy()
blast.name = "Impact sphere"
spell.objects.link(blast)
smooth = motion["smooth"]
for frame in range(1,scene.frame_end+2):
    t = (frame-1)/30
    age = t-motion["HIT"]
    eye, look = motion["shot"](t)
    camera.location = space(eye)
    camera.rotation_quaternion = (space(look)-camera.location).to_track_quat("-Z","Y")
    camera.rotation_mode = "QUATERNION"
    camera.keyframe_insert(data_path="location",frame=frame)
    camera.keyframe_insert(data_path="rotation_quaternion",frame=frame)
    objects["Cairn"].scale = (1,1,max(.001,1.-smooth(0,.31,age)))
    objects["Cairn"].keyframe_insert(data_path="scale",frame=frame)
    for name in ("Heart","Threads","Pinwheel","Wake","Shock","Impact"):
        ob = blast if name=="Impact" else objects[name]
        ob.location = space(motion["projectile"](t))
        ob.rotation_euler.z = t*(3.65 if name=="Pinwheel" else 2.15)
        v = smooth(0,1.32,t)*(1.-smooth(0,.19,age))
        if name in ("Pinwheel","Wake"):
            angles = motion["angles"](t)
            ob.rotation_mode = "QUATERNION"
            a = sum((angles[0], angles[2], angles[3]))*(1.-smooth(5.48,5.98,t))
            ob.rotation_quaternion = (Matrix.Rotation(a+.03,3,"X") @ Matrix.Rotation(ob.rotation_euler.z,3,"Z")).to_quaternion()
            ob.keyframe_insert(data_path="rotation_quaternion",frame=frame)
            v *= smooth(.94,2.16,t)*(1-.42*smooth(4.24,5.05,t)+.31*smooth(5.54,6.12,t))
        if name in ("Shock","Impact"):
            v = smooth(0,.51,age)*(1.-smooth(1.55,2.48,age))
            ob.location.z += .95*v
            if name=="Impact":
                v *= 9.26
        ob.scale = (max(.0001,v),)*3
        ob.keyframe_insert(data_path="location",frame=frame)
        ob.keyframe_insert(data_path="scale", frame=frame)
        ob.keyframe_insert(data_path="rotation_euler", frame=frame)
scene.frame_set(92)
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type == "VIEW_3D":
        area.spaces.active.region_3d.view_perspective = "CAMERA"
        area.spaces.active.shading.color_type = "MATERIAL"
        area.spaces.active.overlay.show_overlays = False
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"WindVortex.blend"), compress=True)
print("WIND BLENDER OK", bpy.app.version_string, len(objects))
