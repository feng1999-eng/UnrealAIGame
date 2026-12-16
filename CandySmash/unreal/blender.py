"""Run with Blender --background --factory-startup --python blender.py."""
import bpy
import sys
import runpy
from pathlib import Path
from math import sin, cos, pi, tau
from mathutils import Matrix, Vector
from random import Random

root = Path(__file__).resolve().parent
fbx = root / "FBX"
fbx.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.render.fps = 60
scene.frame_start, scene.frame_end = 0, 287
scene.world = bpy.data.worlds.new("Fondant")
scene.world.color = (.19, .09, .12)
rng = Random(391)
gold, pink, blue, purple = 0xffb71c, 0xff1682, 0x43baff, 0xaf32e4
palette = {}
meshes = {}


def rgb(c):
    return tuple(((c >> n) & 255)/255 for n in (16,8,0))


def candy_material(c):
    if c not in palette:
        mat = bpy.data.materials.new("Sugar %06X" % c)
        mat.diffuse_color = (*[x**2.2 for x in rgb(c)],1)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = mat.diffuse_color
        bsdf.inputs["Roughness"].default_value = .22
        palette[c] = mat
    return palette[c]


class Layer:
    def __init__(self, label):
        self.label = label
        self.verts, self.faces, self.channels, self.colors = [], [], [], []

    # Local space is right, up, towards camera. Each sweep is editable as a loose part.
    def surface(self, nx, ny, sample, dye, tag=0, extra=(0,0)):
        for i in range(nx+1):
            for j in range(ny+1):
                u,v = i/nx,j/ny
                x,y,z = sample(u,v)
                n = len(self.verts)
                self.verts.append((x,-z,y))
                self.channels.append((u,v,*rgb(dye),float(tag),*extra))
                if i and j:
                    self.faces.append((n-ny-2,n-1,n,n-ny-1))
                    self.colors.append(dye)

    def sphere(self, center, axes, color, tag=0, steps=24):
        def point(u,v):
            a,b = tau*u,pi*(v-.5)
            return tuple(x+r*d for x,r,d in zip(center,axes,(cos(b)*cos(a),sin(b),cos(b)*sin(a))))
        self.surface(steps,steps//2,point,color,tag)

    def star(self,x,y,z,r,color):
        for sign in [-1,1]:
            def point(u,v):
                a = tau*u
                d = (.54 if round(u*10)%2 else 1.) * r * (.001+.999*v)
                return (x+sin(a)*d,y+cos(a)*d,z+sign*r*(.41-.32*v))
            self.surface(10,2,point,color,5)

    def finish(self):
        name = "SM_"+self.label
        geo = bpy.data.meshes.new(name)
        geo.from_pydata(self.verts, [], self.faces)
        geo.update()
        for i,label in enumerate(("Stroke","DyeRG","DyeB_Kind","Motion","Row")):
            if 2*i >= len(self.channels[0]):
                break
            uv = geo.uv_layers.new(name=label)
            uv.data.foreach_set("uv",[v for p in geo.loops for v in
                (self.channels[p.vertex_index][i*2],1-self.channels[p.vertex_index][i*2+1])])
        slots = list(dict.fromkeys(self.colors))
        for c in slots:
            geo.materials.append(candy_material(c))
        for poly,c in zip(geo.polygons,self.colors):
            poly.material_index = slots.index(c)
            poly.use_smooth = self.label not in ("Shards","Star")
        if hasattr(self,"normals"):
            geo.normals_split_custom_set_from_vertices(self.normals)
        obj = bpy.data.objects.new(name, geo)
        scene.collection.objects.link(obj)
        meshes[self.label] = obj
        if "--blend-only" in sys.argv:
            return obj
        # Only one renderer slot per mesh. The palette travels in UV1 and UV2.
        export = obj.copy()
        export.data = geo.copy()
        export.data.materials.clear()
        scene.collection.objects.link(export)
        bpy.ops.object.select_all(action="DESELECT")
        export.select_set(True)
        bpy.context.view_layer.objects.active = export
        result = bpy.ops.export_scene.fbx(filepath=str(fbx/(name+".fbx")), use_selection=True,
            axis_forward="-Y",axis_up="Z",apply_unit_scale=True,apply_scale_options="FBX_SCALE_UNITS",
            object_types={"MESH"},bake_anim=False,use_mesh_modifiers=False,mesh_smooth_type="FACE")
        assert "FINISHED" in result
        bpy.data.objects.remove(export,do_unlink=True)
        return obj


runpy.run_path(str(root/"layers.py"),init_globals={"Layer":Layer})
prop = meshes["Lollipop"]
star = Layer("Star")
star.star(0,0,0,1,gold)
star.finish()
sweet = Layer("Bonbon")
sweet.sphere((0,0,0),(1,1,1),pink,2)
sweet.finish()

# A 3D helix wraps towards the raised head, with separate fine edge strips.
swirls = Layer("Spirals")
for i in range(15):
    flat = i < 8
    k = i if flat else i-8
    def helix(u,v):
        a = k*2.53 + (u-1)*(2.52 if flat else 3.71)
        w = (.047 if k>=5 else .62 if flat else .35) * sin(pi*u)**.73 * (v-.5)
        y = (.12+.17*u*u if flat else .59+.89*(k%5)+1.34*(u-.38)+w)
        r = (3.68+.46*sin(k*1.4)+w if flat else 3.85-.4*y+.45*w)+.48*(1-u)+.1*sin(4*a+k)
        return r*cos(a), y+.08*sin(3*a+k), -r*sin(a)
    swirls.surface(76,4,helix,[gold,pink,pink,blue,gold,pink,purple,blue][k],int(flat))
swirls.finish()

trail = Layer("Downstroke")
for k,(c,offset,width,length) in enumerate([
    (pink,0,2.17,1),(blue,.59,.79,.96),(gold,-.08,.9,1),(pink,-.77,.44,.92),
    (pink,1.08,.55,.84),(0xfff4ae,.3,.065,.96),(pink,-1.18,.114,.92),
    (blue,1.47,.17,.77),(gold,1.22,.082,.76),(pink,1.55,.095,.91)]):
    def strip(u,v):
        f = 1-length*(1-u)
        d = offset + width*(v-.5)*sin(pi*u*.96)**.7
        return (1.28*(1-f)+1.12*sin(pi*f)+d,5.43-4.26*f,-1.06+1.22*f+.025*k)
    trail.surface(84,4,strip,c,k,(offset,width))
trail.finish()

spikes = Layer("Shards")
for i in range(55):
    a = i*2.399
    tall = i<18
    r = (2.77 if tall else 1.7)+rng.random()*2.63
    h = (3.61 if tall else .8)+rng.random()*2.24 if sin(a)<0 else .23+rng.random()*1.37
    w = ((1.25 if tall else .34)+.95*rng.random())*(1 if sin(a)<0 else .59)
    def spike(u,v):
        d = (.04+u)*r
        side = w*(v-.5)*(1-u*.996)*(1-.36*(.4<u<.55))
        return d*cos(a)-side*sin(a),.11+h*u,d*sin(a)*.86+side*cos(a)
    spikes.surface(24,4,spike,[gold,pink,0xffed49,0xff5a37,blue,pink,gold][i%7],i)
spikes.finish()

fissures = Layer("Cracks")
for i in range(24):
    a = tau*(i+.39*rng.random())/24
    dist = rng.uniform(3.6,5.53)
    pts = [(0,0)]
    for j in range(12):
        b = a+rng.uniform(-.77,.77)
        x,z = pts[-1]
        pts.append((x+dist*cos(b)/12,z+dist*sin(b)/12))
    def crack(u,v):
        x,z = pts[round(12*u)]
        w = .19*(v-.5)*(1.01-u)
        return x-w*sin(a),.027,z+w*cos(a)
    fissures.surface(12,2,crack,0x671036)
fissures.finish()
disc = Layer("Disc")
disc.surface(4,4,lambda u,v: (2*u-1,0,2*v-1),pink)
disc.finish()

# Blender preview of the lift, 14-frame hold, drop and compression.
def ease(t,a,b):
    k=min(1,max(0,(t-a)/(b-a)))
    return k*k*(3-2*k)

for frame in range(289):
    t = frame/60
    f = min(1,max(0,(t-1.68)/.42))**1.95
    lift = ease(t,.09,1.44)
    hit = t-2.1
    recoil = ease(hit,.34,1.08)
    squash = ease(hit,0,.04)*(1-ease(hit,.075,.21))
    size = max(.0001,ease(t,0,.24)*(1-ease(hit,.43,1.03)))
    x = 1.28*(1-f)+1.12*sin(pi*f)-.96*(1-lift)+.9*sin(pi*lift)+1.27*recoil
    y = 5.43-4.26*f-3.65*(1-lift)+1.82*recoil-.13*squash
    z = -1.06+1.22*f+.54*sin(pi*f)+2.13*(1-lift)-.68*recoil
    prop.location = (x,-z,y)
    prop.rotation_mode = 'QUATERNION'
    prop.rotation_quaternion = (Matrix.Rotation(-(.42+2.04*lift-2.34*f+.48*recoil),3,'Y') @
                                Matrix.Rotation(-.54+.33*lift-.24*f,3,'X')).to_quaternion()
    prop.scale = Vector((1+.062*squash,1+.062*squash,1-.112*squash))*size
    for key in ('location','rotation_quaternion','scale'):
        prop.keyframe_insert(data_path=key,frame=frame)
    for name,scale in [('Spirals',ease(t,0,1.05)*(1-ease(t,1.48,1.88))),
                       ('Shards',ease(hit,0,.19)*(1-ease(hit,.31,.71))),
                       ('Cracks',ease(hit,0,.14)*(1-ease(hit,.64,1.22))),
                       ('Downstroke',ease(t,1.89,2.1)*(1-ease(t,2.1,2.22)))]:
        ob=meshes[name]
        ob.scale=(max(scale,.0001),)*3
        ob.keyframe_insert(data_path="scale",frame=frame)
    meshes["Spirals"].rotation_euler.z=2.85*t
    meshes["Spirals"].keyframe_insert(data_path="rotation_euler",frame=frame)
for name in ("Star","Bonbon","Disc"):
    meshes[name].hide_set(True)
    meshes[name].hide_render=True
bpy.ops.object.camera_add(location=(0,-18.2,13.9))
cam=bpy.context.object
cam.rotation_euler=(Vector((0,0,1.69))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.camera=cam
scene.render.resolution_x=1440
scene.render.resolution_y=1200
cam.data.lens=53
bpy.ops.object.light_add(type="SUN",rotation=(.5,-.24,-.54))
bpy.context.object.data.energy=3
scene.frame_set(136)
for area in bpy.context.screen.areas:
    if area.type=="VIEW_3D":
        area.spaces.active.region_3d.view_perspective="CAMERA"
        area.spaces.active.shading.color_type="MATERIAL"
        area.spaces.active.overlay.show_overlays=False
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/"CandySmash.blend"),compress=True)
print("CANDY OK",bpy.app.version_string,list(meshes))
