"""Run from UE Python with L_LynaePlay open and Play stopped."""
from pathlib import Path

import unreal as ue


ROOT = "/Game/Runtime"
METRO = ROOT + "/Environments/Metro"
STAGE = METRO + "/Materials/Lumen"
HERO = ROOT + "/Characters/Lynae/Materials"
SOURCES = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir())) / "SourceAssets"
MAIN = ROOT + "/Maps/L_LynaePlay"
lib = ue.EditorAssetLibrary
me = ue.MaterialEditingLibrary
tools = ue.AssetToolsHelpers.get_asset_tools()
meshes = ue.get_editor_subsystem(ue.StaticMeshEditorSubsystem)
actors = ue.get_editor_subsystem(ue.EditorActorSubsystem)
levels = ue.get_editor_subsystem(ue.LevelEditorSubsystem)
vec = ue.Vector
rot = ue.Rotator


def edit(obj, **values):
    for name, value in values.items():
        obj.set_editor_property(name, value)
    return obj


def scene():
    world = ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_editor_world()
    if levels.is_in_play_in_editor() or world.get_path_name().split(".")[0] != MAIN:
        raise RuntimeError("Open L_LynaePlay and stop Play first")
    return {actor.get_actor_label(): actor for actor in actors.get_all_level_actors()}


def save(obj):
    if not lib.save_loaded_asset(obj, False):
        raise RuntimeError(obj.get_path_name())
    return obj


def asset(path, cls, factory):
    if lib.does_asset_exist(path):
        return lib.load_asset(path)
    folder, name = path.rsplit("/", 1)
    return tools.create_asset(name, folder, cls, factory())


def copy_once(src, path):
    if lib.does_asset_exist(path):
        return lib.load_asset(path)
    return lib.duplicate_asset(src, path)


def shader(mat, description, code):
    nodes = [n for n in ue.ObjectIterator(ue.MaterialExpressionCustom)
             if n.get_outermost() == mat.get_outermost() and n.get_editor_property("description") == description]
    if len(nodes) != 1:
        raise RuntimeError(f"Check the Custom node on {mat.get_name()}")
    mat.modify()
    nodes[0].modify()
    edit(nodes[0], code=code)
    errors = list(me.recompile_material(mat))
    if errors:
        raise RuntimeError(str(errors))
    return save(mat)


def station_master():
    mat = asset(STAGE + "/M_MetroLumen", ue.Material, ue.MaterialFactoryNew)
    mat.modify()
    me.delete_all_material_expressions(mat)
    edit(mat, shading_model=ue.MaterialShadingModel.MSM_DEFAULT_LIT, two_sided=True, used_with_nanite=True)
    make = me.create_material_expression
    kind = ue.CustomMaterialOutputType
    mp = ue.MaterialProperty
    code = (SOURCES / "Environments/Metro/MetroLumen.hlsl").read_text(encoding="utf8")
    paint = edit(make(mat, ue.MaterialExpressionTextureSampleParameter2D, -960, -320),
                 parameter_name="Paint", texture=lib.load_asset(METRO + "/Textures/T_S_Tex_0070"))
    slot = edit(make(mat, ue.MaterialExpressionScalarParameter, -960, 50), parameter_name="Surface")
    world = make(mat, ue.MaterialExpressionWorldPosition, -960, 260)
    inputs = {"Paint": paint, "Surface": slot, "WorldPos": world}
    outputs = [("Radiance", kind.CMOT_FLOAT3), ("Rough", kind.CMOT_FLOAT1), ("Metal", kind.CMOT_FLOAT1)]
    node = edit(make(mat, ue.MaterialExpressionCustom, -520, -90),
                description="Platform surfaces", code=code, output_type=kind.CMOT_FLOAT3,
                inputs=[edit(ue.CustomInput(), input_name=name) for name in inputs],
                additional_outputs=[edit(ue.CustomOutput(), output_name=k, output_type=t) for k, t in outputs])
    for key, expr in inputs.items():
        if not me.connect_material_expressions(expr, "", node, key):
            raise RuntimeError(key)
    for key, out in (("", mp.MP_BASE_COLOR), ("Radiance", mp.MP_EMISSIVE_COLOR),
                     ("Rough", mp.MP_ROUGHNESS), ("Metal", mp.MP_METALLIC)):
        if not me.connect_material_property(node, key, out):
            raise RuntimeError(str(out))
    errors = list(me.recompile_material(mat))
    if errors:
        raise RuntimeError(str(errors))
    return save(mat)


def finish_mesh(mesh, cards, scale):
    settings = meshes.get_nanite_settings(mesh)
    edit(settings, enabled=True, fallback_target=ue.NaniteFallbackTarget.RELATIVE_ERROR,
         fallback_relative_error=0.0)
    meshes.set_nanite_settings(mesh, settings, False)
    build = meshes.get_lod_build_settings(mesh, 0)
    edit(build, recompute_tangents=not mesh.get_name().startswith("SM_Metro_"),
         max_lumen_mesh_cards=cards, distance_field_resolution_scale=scale,
         generate_distance_field_as_if_two_sided=True)
    meshes.set_lod_build_settings(mesh, 0, build)
    save(mesh)


def environment():
    labels = scene()
    parent = station_master()
    station = lib.load_asset(METRO + "/Meshes/SM_PlayStation")
    train = copy_once(METRO + "/Meshes/SM_Train", METRO + "/Meshes/SM_PlayTrain")
    for mesh, prefix, first, count in ((station, "Station", 0, 45), (train, "Train", 45, 2)):
        slots = list(mesh.get_editor_property("static_materials"))
        if len(slots) != count:
            raise RuntimeError(f"Unexpected material slots in {mesh.get_name()}")
        for index, slot in enumerate(slots):
            src = lib.load_asset(METRO + f"/Materials/MI_SM_{prefix}_{index:02d}")
            paint = me.get_material_instance_texture_parameter_value(src, "Paint")
            if not paint:
                raise RuntimeError(src.get_name())
            inst = asset(STAGE + f"/MI_{prefix}_{index:02d}", ue.MaterialInstanceConstant,
                         ue.MaterialInstanceConstantFactoryNew)
            me.set_material_instance_parent(inst, parent)
            me.set_material_instance_texture_parameter_value(inst, "Paint", paint)
            me.set_material_instance_scalar_parameter_value(inst, "Surface", float(first + index))
            me.update_material_instance(inst)
            edit(slot, material_interface=save(inst))
        mesh.modify()
        edit(mesh, static_materials=slots)
        finish_mesh(mesh, 96 if first == 0 else 48, 1.5)
    vehicle = labels["Metro Train"]
    vehicle.modify()
    component = vehicle.static_mesh_component
    component.modify()
    component.set_static_mesh(train)
    if component.get_editor_property("static_mesh") != train:
        raise RuntimeError("Train override not applied")


def lighting():
    labels = scene()

    def place(cls, name, pos, angle=None):
        key = "Metro | " + name
        angle = angle or rot()
        obj = labels.get(key)
        if obj is None:
            obj = actors.spawn_actor_from_class(cls, vec(*pos), angle)
            obj.set_actor_label(key)
            obj.set_folder_path("Metro/Lighting")
        if not isinstance(obj, cls):
            raise RuntimeError(key)
        obj.modify()
        obj.set_actor_location_and_rotation(vec(*pos), angle, False, True)
        return obj

    def panel(name, pos, aim, rgb, strength, radius, width, height, shadow=False):
        angle = ue.MathLibrary.find_look_at_rotation(vec(*pos), vec(*aim))
        obj = place(ue.RectLight, name, pos, angle)
        lamp = obj.get_component_by_class(ue.RectLightComponent)
        lamp.modify()
        lamp.set_mobility(ue.ComponentMobility.MOVABLE)
        edit(lamp, intensity_units=ue.LightUnits.CANDELAS, intensity=strength,
             light_color=ue.Color(*rgb, 255), attenuation_radius=radius,
             source_width=width, source_height=height, cast_shadows=shadow,
             contact_shadow_length=0.045 if shadow else 0.0, specular_scale=0.68,
             indirect_lighting_intensity=1.15, volumetric_scattering_intensity=0.55)

    panel("Platform key", (106, 278, 435), (-200, 420, 0), (255, 202, 153), 83, 1100, 105, 54, True)
    panel("Train windows", (-240, 887, 280), (-240, 240, 34), (80, 206, 255), 76, 990, 440, 50)
    panel("Wayfinding", (-1130, 140, 393), (-865, 50, 0), (255, 159, 92), 90, 1010, 340, 65)
    panel("Ticket hall", (-575, -677, 239), (-550, 40, 5), (255, 83, 162), 58, 930, 202, 156)
    panel("Opposite platform", (235, -350, 439), (30, -390, 0), (116, 149, 255), 94, 995, 325, 56)
    panel("West concourse", (995, 100, 400), (735, 380, 0), (255, 138, 94), 108, 1120, 225, 62)
    panel("Stairwell", (-1860, -28, 665), (-1140, -35, 0), (66, 191, 255), 290, 1480, 282, 105)
    panel("Track glow", (-1400, 880, 290), (-1410, 420, 0), (162, 102, 255), 63, 865, 245, 52)
    panel("East concourse", (-2475, 564, 411), (-2470, 550, 0), (255, 181, 105), 90, 1120, 280, 90)

    fog = place(ue.ExponentialHeightFog, "Haze", (0, 0, 60))
    air = fog.get_component_by_class(ue.ExponentialHeightFogComponent)
    air.modify()
    edit(air, fog_density=0.052, fog_height_falloff=0.18, start_distance=380.0,
         fog_inscattering_luminance=ue.LinearColor(0.093, 0.159, 0.30, 1),
         fog_max_opacity=0.62, enable_volumetric_fog=True, volumetric_fog_distance=3300.0,
         volumetric_fog_extinction_scale=1.1, volumetric_fog_scattering_distribution=0.3)
    volume = labels["Platform Exposure"]
    volume.modify()
    post = volume.get_editor_property("settings")
    params = dict(dynamic_global_illumination_method=ue.DynamicGlobalIlluminationMethod.LUMEN,
                  reflection_method=ue.ReflectionMethod.LUMEN,
                  lumen_scene_lighting_quality=1.0, lumen_final_gather_quality=1.0,
                  lumen_reflection_quality=1.0, lumen_max_roughness_to_trace_reflections=0.4,
                  auto_exposure_method=ue.AutoExposureMethod.AEM_MANUAL,
                  auto_exposure_apply_physical_camera_exposure=False, auto_exposure_bias=0.10,
                  bloom_intensity=0.52, bloom_threshold=1.12, vignette_intensity=0.39,
                  lens_flare_intensity=0.0, motion_blur_amount=0.0,
                  color_contrast=ue.Vector4(1, 1, 1, 1.045), color_saturation=ue.Vector4(1, 1, 1, 1.08))
    for name, value in params.items():
        edit(post, **{"override_" + name: True, name: value})
    edit(volume, settings=post)

    pos = (-300, 366, 127)
    angle = ue.MathLibrary.find_look_at_rotation(vec(*pos), vec(-125, 563, 106))
    portrait = place(ue.CameraActor, "Lynae portrait", pos, angle)
    portrait.set_folder_path("Metro/Cameras")
    lens = portrait.get_component_by_class(ue.CameraComponent)
    lens.modify()
    edit(lens, field_of_view=63.0, constrain_aspect_ratio=True, aspect_ratio=16 / 9)


def character():
    player = scene()["Lynae Player"]
    code = (SOURCES / "Characters/Lynae/LynaeJonnMetro.hlsl").read_text(encoding="utf8")
    parents = {}
    for name in ("M_Jonn", "M_JonnVeil"):
        mat = copy_once(HERO + "/" + name, HERO + "/Metro/" + name + "Metro")
        parents[name] = shader(mat, "Jonn 1.4 | Lynae PMX", code)
    overrides = []
    for slot in range(45):
        name = f"MI_Jonn_{slot:02d}"
        original = HERO + "/Jonn/" + name
        inst = copy_once(original, HERO + f"/Metro/MI_Metro_{slot:02d}")
        parent = lib.load_asset(original).get_editor_property("parent")
        me.set_material_instance_parent(inst, parents[parent.get_name()])
        me.update_material_instance(inst)
        overrides.append(save(inst))
    player.modify()
    player.mesh.modify()
    edit(player.mesh, override_materials=overrides)


def prop():
    path = ROOT + "/Items/MistsplitterReforged/M_MistsplitterReforged"
    mat = lib.load_asset(path)
    code = (SOURCES / "Items/MistsplitterReforged/Mistsplitter.hlsl").read_text(encoding="utf8")
    node = next(n for n in ue.ObjectIterator(ue.MaterialExpressionCustom)
                if n.get_outermost() == mat.get_outermost()
                and n.get_editor_property("description") == "Mistsplitter | Surface")
    pins = list(node.get_editor_property("inputs"))
    if not any(str(pin.get_editor_property("input_name")) == "Seconds" for pin in pins):
        mat.modify()
        node.modify()
        pins.append(edit(ue.CustomInput(), input_name="Seconds"))
        edit(node, inputs=pins)
    clock = next((n for n in ue.ObjectIterator(ue.MaterialExpressionTime)
                  if n.get_outermost() == mat.get_outermost()), None)
    if not clock:
        clock = me.create_material_expression(mat, ue.MaterialExpressionTime, -970, 700)
    if not me.connect_material_expressions(clock, "", node, "Seconds"):
        raise RuntimeError("Cannot connect material time")
    return shader(mat, "Mistsplitter | Surface", code)


# Split by surface and zone so a single card set does not have to cover the station interior.
def station_zone(x, y, z):
    if x < -2800:
        return "North"
    if x > 1600:
        return "South"
    if z < -35:
        return "Rails"
    if abs(y) > 978:
        return "TrackWallA" if y > 0 else "TrackWallB"
    if -28 < z < 6 and abs(y) < 913:
        return "Floor"
    if z > 395:
        return "Ceiling" if z < 590 else "Concourse"
    if abs(y) > 860:
        return "PlatformA" if y > 0 else "PlatformB"
    if x < -1170 and abs(y) < 412:
        return "Stairs"
    if x > 418:
        return "Lobby"
    return "PillarsA" if y >= 0 else "PillarsB"


def station_sections(source):
    queries = ue.GeometryScript_MeshQueries
    lists = ue.GeometryScript_List
    groups = ue.GeometryScript_PolyGroups
    options = edit(ue.GeometryScriptCopyMeshFromAssetOptions(), ignore_remove_degenerates=False)
    lod = edit(ue.GeometryScriptMeshReadLOD(), lod_type=ue.GeometryScriptLODType.SOURCE_MODEL)
    mesh, status = ue.GeometryScript_AssetUtils.copy_mesh_from_static_mesh(source, ue.DynamicMesh(), options, lod)
    if not mesh or mesh.get_triangle_count() != source.get_num_triangles(0):
        raise RuntimeError(str(status))
    triangles = lists.convert_triangle_list_to_array(queries.get_all_triangle_indices(mesh, False)[1])
    points = [v.to_tuple() for v in lists.convert_vector_list_to_array(queries.get_all_vertex_positions(mesh, False)[1])]
    parts = {}
    for index, tri in enumerate(triangles):
        vertices = (points[tri.x], points[tri.y], points[tri.z])
        center = [sum(column) / 3 for column in zip(*vertices)]
        parts.setdefault(station_zone(*center), []).append(index)
    groups.enable_polygroups(mesh)
    layer = ue.GeometryScriptGroupLayer()
    labels = sorted(parts)
    for index, name in enumerate(labels):
        _, selection = ue.GeometryScript_MeshSelection.convert_index_array_to_mesh_selection(
            mesh, parts[name], ue.GeometryScriptMeshSelectionType.TRIANGLES)
        groups.set_polygroup_for_mesh_selection(mesh, layer, selection, index, False, True)
    _, pieces, group_ids = ue.GeometryScript_MeshDecomposition.split_mesh_by_polygroups(mesh, layer, None)
    if len(pieces) != len(labels) or sum(p.get_triangle_count() for p in pieces) != len(triangles):
        raise RuntimeError("Incomplete station surface partition")
    return {labels[i]: piece for i, piece in zip(group_ids, pieces)}


def build_tangents(piece):
    # Packed colour atlases contain triangles with collapsed UVs. Keep their UV0
    # untouched and generate orthogonal surface tangents in a temporary UV set.
    uv = ue.GeometryScript_UVs
    uv.set_num_uv_sets(piece, 2)
    basis = ue.Transform()
    basis.scale3d = vec(100.0, 100.0, 100.0)
    uv.set_mesh_u_vs_from_box_projection(piece, 1, basis, ue.GeometryScriptMeshSelection(), 1)
    opts = edit(ue.GeometryScriptTangentsOptions(), type=ue.GeometryScriptTangentTypes.PER_TRIANGLE, uv_layer=1)
    ue.GeometryScript_Normals.compute_tangents(piece, opts)
    uv.set_num_uv_sets(piece, 1)


def build_section(name, piece, source_materials):
    build_tangents(piece)
    _, materials = ue.GeometryScript_Materials.compact_material_i_ds(piece, source_materials, False)
    path = METRO + "/Meshes/Platform/SM_Metro_" + name
    if lib.does_asset_exist(path):
        mesh = lib.load_asset(path)
        opts = edit(ue.GeometryScriptCopyMeshToAssetOptions(), replace_materials=True, new_materials=materials)
        ue.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(piece, mesh, opts, ue.GeometryScriptMeshWriteLOD())
    else:
        opts = edit(ue.GeometryScriptCreateNewStaticMeshAssetOptions(), enable_collision=False)
        mesh, status = ue.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(piece, path, opts)
        if not mesh:
            raise RuntimeError(str(status))
        slots = [edit(ue.StaticMaterial(), material_interface=m, material_slot_name=m.get_name()) for m in materials]
        edit(mesh, static_materials=slots)
    finish_mesh(mesh, 32 if name != "Floor" else 12, 1.0)
    if mesh.get_num_triangles(0) != piece.get_triangle_count():
        raise RuntimeError("Triangle count mismatch on " + name)
    return mesh


def platform():
    labels = scene()
    obj = labels["Sixth Street Station"]
    original = obj.static_mesh_component
    source = original.get_editor_property("static_mesh")
    sections = station_sections(source)
    for name, piece in sections.items():
        mesh = build_section(name, piece, original.get_materials())
        key = "Metro | " + name
        part = labels.get(key) or actors.spawn_actor_from_class(
            ue.StaticMeshActor, obj.get_actor_location(), obj.get_actor_rotation())
        part.modify()
        part.set_actor_label(key)
        part.set_folder_path("Metro/Architecture")
        comp = part.static_mesh_component
        comp.modify()
        comp.set_static_mesh(mesh)
        comp.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
        comp.set_visibility(True)
    # Preserve the original collision surface, including stairs and platform barriers.
    obj.modify()
    original.modify()
    original.set_visibility(False)


def preload_effect():
    labels = scene()
    name = "Metro | Candy materials"
    preload = labels.get(name) or actors.spawn_actor_from_class(ue.NiagaraActor, vec(0, 0, -1800), rot())
    preload.modify()
    preload.set_actor_label(name)
    preload.set_folder_path("Metro/Effects")
    comp = preload.niagara_component
    comp.modify()
    comp.set_asset(lib.load_asset(ROOT + "/VFX/CandySmash/NS_CandySmash"))
    edit(comp, auto_activate=True, cast_shadow=False, affect_dynamic_indirect_lighting=False)
    # A hidden component skips the render resources needed on the first cast.
    # Run this one-shot effect below the platform, outside the playable space.
    comp.set_rendering_enabled(True)
    comp.set_visibility(True)


def rebuild():
    """Rebuild the saved assets, leaving the current level open for inspection."""
    environment()
    platform()
    lighting()
    character()
    prop()
    preload_effect()
