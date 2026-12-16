"""Run in Blender background mode with the packaged Mistsplitter_Reforged.blend open."""
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector


def glow_strength(material, point):
    """Evaluate the four object-space color ramps before changing the pivot."""
    nodes = material.node_tree.nodes

    def ramp(suffix):
        mapping = nodes["映射" + suffix].inputs
        v = Euler(mapping["Rotation"].default_value).to_matrix() @ point
        factor = sum(v + mapping["Location"].default_value) / 3
        return nodes["颜色渐变" + suffix].color_ramp.evaluate(factor)[0]

    return 0.25 * (ramp("") + ramp(".001")) + 0.5 * ramp(".002") * ramp(".003")


def export():
    folder = Path(bpy.data.filepath).parent
    frame = bpy.data.objects["平面.004"]
    core = bpy.data.objects["主体"]
    parts = ("材质.002", "Full", "材质.003", "材质.001", "材质")
    # Match the existing character socket. The grip sits at the origin, tip along +Z.
    pivot = Vector((-0.0038, 6.05, -0.065))
    scale = Matrix.Diagonal((*frame.matrix_world.to_scale(), 1.0))
    axes = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    transform = axes @ Matrix.Scale(0.805, 4) @ scale @ Matrix.Translation(-pivot)
    transform @= frame.matrix_world.inverted()

    vertices, faces, normals, coords, strengths = [], [], [], [], []
    graph = bpy.context.evaluated_depsgraph_get()
    for part in (frame, core):
        evaluated = part.evaluated_get(graph)
        mesh = evaluated.data
        world = transform @ evaluated.matrix_world
        normal_transform = world.to_3x3().inverted().transposed()
        base = len(vertices)
        vertices.extend(world @ v.co for v in mesh.vertices)
        glow = [glow_strength(mesh.materials[0], v.co) for v in mesh.vertices] if part == core else None
        for face in mesh.loop_triangles:
            a, b, c = (vertices[base + i] for i in face.vertices)
            normal = (b - a).cross(c - a)
            longest = max((a - b).length, (b - c).length, (c - a).length)
            # Discard slivers below five micrometres in height before tangent generation.
            if normal.length <= 0.000005 * longest:
                continue
            region = parts.index(mesh.materials[face.material_index].name)
            axis = max(range(3), key=lambda i: abs(normal[i]))
            narrow = normal.length < max(2e-8, 0.01 * longest ** 2)
            normal.normalize()
            faces.append(tuple(base + i for i in face.vertices))
            for corner, index in enumerate(face.loops):
                vertex = mesh.loops[index].vertex_index
                local = vertices[base + vertex]
                smooth = (normal_transform @ mesh.corner_normals[index].vector).normalized()
                normals.append(smooth if smooth.dot(normal) > 0.15 else normal)
                # Project on the dominant plane to keep the UVs valid on side faces.
                # Each surface has its own UV band within a single material section.
                across = local.y if axis == 0 else local.x
                along = local.y if axis == 2 else local.z
                # These UVs select a band, so tiny triangles can use a full-size island.
                if narrow:
                    across, along = ((-0.06, 0.0), (0.06, 0.0), (0.0, 1.0))[corner]
                coords.append(((region + 0.5 + 5.0 * across) / 5, along))
                strengths.append((glow[vertex] / 16 if glow else 0.0, 0.0))

    name = "SM_MistsplitterReforged"
    output = bpy.data.meshes.new(name)
    output.from_pydata(vertices, [], faces)
    output.update()
    output.polygons.foreach_set("use_smooth", [True] * len(faces))
    output.normals_split_custom_set(normals)
    for channel, values in (("Surface", coords), ("Glow", strengths)):
        layer = output.uv_layers.new(name=channel)
        layer.uv.foreach_set("vector", [value for pair in values for value in pair])
    output.uv_layers.active_index = 0
    output.materials.append(bpy.data.materials.new("M_MistsplitterReforged"))
    item = bpy.data.objects.new(name, output)
    bpy.context.scene.collection.objects.link(item)
    bpy.ops.object.select_all(action="DESELECT")
    item.select_set(True)
    bpy.context.view_layer.objects.active = item
    for image, target in (("star.jpg", "T_MistStars"), ("star1.jpg", "T_MistSparkle")):
        (folder / (target + ".jpg")).write_bytes(bpy.data.images[image].packed_file.data)
    bpy.ops.export_scene.fbx(filepath=str(folder / (name + ".fbx")), use_selection=True,
                             object_types={"MESH"}, axis_forward="-Y", axis_up="Z",
                             use_mesh_modifiers=False, use_triangles=True, mesh_smooth_type="FACE",
                             use_tspace=True, bake_anim=False)


if __name__ == "__main__":
    export()
