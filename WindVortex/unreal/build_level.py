"""Run inside Unreal Editor on the game thread. See README.md for steps."""
import asyncio
import math
import re
import runpy
from pathlib import Path
import unreal as u

ROOT = Path(__file__).resolve().parent
BASE = "/Game/Showcase/WindVortex"
LEVEL = globals().get("level_path", BASE + "/L_WindVortex")
layers = runpy.run_path(str(ROOT / "materials.py"))
layers["LAYERS"].update(runpy.run_path(str(ROOT / "impact.py"))["effects"](layers))
lib = u.EditorAssetLibrary
tools = u.AssetToolsHelpers.get_asset_tools()
me = u.MaterialEditingLibrary
actors = u.get_editor_subsystem(u.EditorActorSubsystem)
levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
editor = u.get_editor_subsystem(u.UnrealEditorSubsystem)


def props(obj, **fields):
    for k, v in fields.items():
        obj.set_editor_property(k, v)
    return obj


def load(path):
    obj = lib.load_asset(path)
    if not obj:
        raise RuntimeError("Missing: " + path)
    return obj


def import_mesh(name, replace=False):
    if levels.is_in_play_in_editor():
        raise RuntimeError("Exit Play before importing meshes")
    asset = "SM_" + name
    path = BASE + "/Meshes"
    if not replace and lib.does_asset_exist(path + "/" + asset):
        return load(path + "/" + asset)
    file = ROOT / "FBX" / (asset + ".fbx")
    if not file.is_file():
        raise FileNotFoundError(str(file))
    options = props(u.FbxImportUI(), automated_import_should_detect_type=False,
                    import_as_skeletal=False, import_materials=False, import_textures=False,
                    mesh_type_to_import=u.FBXImportType.FBXIT_STATIC_MESH)
    props(options.get_editor_property("static_mesh_import_data"),
          combine_meshes=True, auto_generate_collision=False, generate_lightmap_u_vs=False,
          build_nanite=False, normal_import_method=u.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS)
    task = props(u.AssetImportTask(), filename=str(file), destination_path=path, destination_name=asset,
                 automated=True, save=True, replace_existing=replace, options=options)
    tools.import_asset_tasks([task])
    paths = list(task.get_editor_property("imported_object_paths"))
    if not paths:
        raise RuntimeError("FBX import failed: " + asset)
    return load(paths[0])


def material(name, *, folder=None, layer=None, renderer=None):
    if levels.is_in_play_in_editor():
        raise RuntimeError("Exit Play before rebuilding materials")
    surface, motion, blend = layer or layers["LAYERS"][name]
    path = folder or BASE + "/Materials"
    asset = "M_" + name
    ref = path + "/" + asset
    mat = load(ref) if lib.does_asset_exist(ref) else tools.create_asset(asset, path, u.Material, u.MaterialFactoryNew())
    me.delete_all_material_expressions(mat)
    mode = {"opaque": u.BlendMode.BLEND_OPAQUE, "add": u.BlendMode.BLEND_ADDITIVE,
            "glass": u.BlendMode.BLEND_TRANSLUCENT}[blend]
    props(mat, shading_model=u.MaterialShadingModel.MSM_UNLIT, blend_mode=mode,
          two_sided=True, is_sky=name == "Sky", enable_responsive_aa=blend != "opaque")
    if renderer:
        props(mat, **{"used_with_niagara_" + renderer: True})
    cache = {}
    inputs = {
        "Seconds": (u.MaterialExpressionTime, {}),
        "CastTime": (u.MaterialExpressionCollectionParameter, {
            "collection": load(BASE+"/MPC_Cast"), "parameter_name": "CastTime"}),
        "BasePos": (u.MaterialExpressionWorldPosition, {
            "world_position_shader_offset": u.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS}),
        "WorldPos": (u.MaterialExpressionWorldPosition, {}),
        "Pivot": (u.MaterialExpressionActorPositionWS, {}),
        "EyePos": (u.MaterialExpressionCameraPositionWS, {}),
        "ShadeN": (u.MaterialExpressionPixelNormalWS, {}),
        "WindUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 0}),
        "SeedUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 1}),
        "HemUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 2}),
        "JointUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 3}),
        "Life": (u.MaterialExpressionParticleRelativeTime, {}),
        "Grain": (u.MaterialExpressionParticleRandom, {}),
        "CenterWS": (u.MaterialExpressionParticlePositionWS, {}),
    }

    def connect(src, dst, pin=""):
        if not me.connect_material_expressions(src, "", dst, pin):
            raise RuntimeError("Invalid connection: "+pin)

    def output(src, slot):
        if not me.connect_material_property(src, "", slot):
            raise RuntimeError(str(slot))

    def custom(body, y, alpha=False):
        kind = u.CustomMaterialOutputType
        code = layers["COMMON"] + (layers["TIME"] if name not in ("Ridges",) else "") + body
        pins = [k for k in inputs if re.search(r"\b" + k + r"\b", code)]
        raw = me.create_material_expression(mat, u.MaterialExpressionCustom, -610, y)
        props(raw, description=name + (" | Motion" if y else " | Light"),
              output_type=kind.CMOT_FLOAT4 if alpha else kind.CMOT_FLOAT3,
              code=code, inputs=[props(u.CustomInput(), input_name=k) for k in pins])
        for k in pins:
            if k not in cache:
                cls, fields = inputs[k]
                cache[k] = props(me.create_material_expression(mat, cls, -1090, len(cache)*160), **fields)
            connect(cache[k], raw, k)
        return raw

    color = custom(surface, 0, blend != "opaque")
    if blend != "opaque":
        mask = props(me.create_material_expression(mat, u.MaterialExpressionComponentMask, -265, 245),
                     r=False, g=False, b=False, a=True)
        connect(color, mask)
        output(mask, u.MaterialProperty.MP_OPACITY)
    output(color, u.MaterialProperty.MP_EMISSIVE_COLOR)
    if motion:
        output(custom(motion, 655), u.MaterialProperty.MP_WORLD_POSITION_OFFSET)
    errors = list(me.recompile_material(mat))
    if errors:
        raise RuntimeError(str(errors))
    if not lib.save_loaded_asset(mat, False):
        raise RuntimeError("Cannot save " + ref)
    return mat


# X forward, Y screen right, Z up. Mesh X is right in the FBX, so turn
# the static actors through 90 degrees. Pivots are never baked into the FBX.
CORE = (-4, -26.5, 283)
ORIGIN = (0, 0, 0)
CAMERAS = {
    "Full": ((-696, 12, 105.5), (0, -19, 176.5), 51.08),
    "Detail": ((-289, -190, 365), (-4, -26.5, 261), 51.08),
    "Top": ((-4.1, -26.5, 1148), CORE, 51.08)
}
SORT = {"Dust": 1, "Glow": 2, "Pinwheel": 3, "Threads": 4, "Wake": 5,
        "Pressure": 6, "Motes": 7, "Debris": 8, "Burst": 9, "Shock": 10,
        "Ejecta": 11, "Trail": 2}
ANCHORED = {"Pinwheel", "Heart", "Threads", "Glow", "Wake"}
IMPACT = {"Burst", "Shock", "Ejecta"}
EXTRA = {"Burst": "Heart", "Island": "Cliff", "Valley": "Cliff", "Talus": "Rubble"}


def look_at(position, target):
    x, y, z = (b-a for a,b in zip(position, target))
    return u.Rotator(pitch=math.degrees(math.atan2(z, math.hypot(x,y))),
                     yaw=math.degrees(math.atan2(y,x)), roll=0)


def stage_world():
    if levels.is_in_play_in_editor():
        raise RuntimeError("Exit Play before editing the stage")
    world = editor.get_editor_world()
    if world.get_path_name().split(".")[0] != LEVEL:
        if u.EditorLoadingAndSavingUtils.get_dirty_map_packages() or u.EditorLoadingAndSavingUtils.get_dirty_content_packages():
            raise RuntimeError("Other work is unsaved. Refusing to switch maps.")
        if lib.does_asset_exist(LEVEL):
            if not levels.load_level(LEVEL):
                raise RuntimeError(LEVEL)
        elif not levels.new_level(LEVEL):
            raise RuntimeError("Could not make the new map")
        world = editor.get_editor_world()
    if world.get_path_name().split(".")[0] != LEVEL:
        raise RuntimeError("Unexpected editor world")
    return world


def place(cls, name, pos, rot, folder):
    label = "WV_" + name
    previous = next((a for a in actors.get_all_level_actors() if a.get_actor_label() == label), None)
    if previous:
        if not isinstance(previous, cls):
            raise RuntimeError("Conflicting actor: "+label)
        previous.set_actor_location_and_rotation(u.Vector(*pos), rot, False, True)
        return previous
    actor = actors.spawn_actor_from_class(cls, u.Vector(*pos), rot)
    actor.set_actor_label(label)
    actor.set_folder_path("WindVortex/" + folder)
    return actor


def place_mesh(name):
    asset = EXTRA.get(name,name)
    mat = "Ridges" if name.startswith("Ridge") else "Slate" if asset in ("Rubble", "Cliff") else name
    group = "01 Weaver" if name == "Weaver" else "02 Vortex" if name in ANCHORED else (
        "03 Wind" if name in SORT else "04 Landscape")
    geo = load("/Engine/BasicShapes/Sphere" if name == "Sky" else BASE + "/Meshes/SM_" + asset)
    shader = load(BASE + "/Materials/M_" + mat)
    pos = CORE if name in ANCHORED else ORIGIN
    if name in IMPACT:
        pos, group = (-1800,0,152), "07 Impact"
    if name in ("Island","Talus","Cairn"):
        pos, group = (-1800,0,0), "07 Impact"
    if name == "Valley":
        pos = (-900,0,-68)
    actor = place(u.StaticMeshActor, name, pos, u.Rotator(yaw=90), group)
    comp = actor.get_editor_property("static_mesh_component")
    comp.set_mobility(u.ComponentMobility.MOVABLE)
    comp.set_static_mesh(geo)
    comp.set_material(0, shader)
    props(comp, cast_shadow=False, translucency_sort_priority=SORT.get(name, 0))
    if name == "Sky":
        actor.set_actor_scale3d(u.Vector(210,210,210))
    if name in ("Island","Talus"):
        actor.set_actor_scale3d(u.Vector(2.6,2.6,1.))
    if name == "Valley":
        actor.set_actor_scale3d(u.Vector(5.1,5.1,1.))
    if name in SORT or name == "Heart":
        comp.set_bounds_scale(3.5)
    if name in ("Burst","Ejecta","Trail","Cairn","Weaver"):
        comp.set_bounds_scale({"Burst": 16., "Ejecta": 7., "Trail": 9., "Cairn": 5., "Weaver": 2.}[name])
    return actor


def finish_stage():
    world = stage_world()
    props(world.get_world_settings(), default_game_mode=u.GameModeBase)
    place(u.PlayerStart, "Start", (-910, 0, 158), u.Rotator(), "05 Cameras")
    pp = place(u.PostProcessVolume, "Exposure", (0,0,-600), u.Rotator(), "05 Cameras")
    settings = pp.get_editor_property("settings")
    for field, value in {
        "auto_exposure_method": u.AutoExposureMethod.AEM_MANUAL,
        "auto_exposure_apply_physical_camera_exposure": False,
        "auto_exposure_bias": 0., "bloom_intensity": .36, "bloom_threshold": .85,
        "tone_curve_amount": 0., "vignette_intensity": .22, "motion_blur_amount": 0.
    }.items():
        props(settings, **{"override_"+field: True, field: value})
    props(pp, unbound=True, settings=settings)
    for name, (pos, target, fov) in CAMERAS.items():
        cam = place(u.CameraActor, name, pos, look_at(pos, target), "05 Cameras")
        comp = cam.get_editor_property("camera_component")
        props(comp, aspect_ratio=5/3, constrain_aspect_ratio=True, field_of_view=fov,
              post_process_blend_weight=1., post_process_settings=settings)
        if name == "Full":
            props(cam, auto_activate_for_player=u.AutoReceiveInput.PLAYER0)
    actors.set_selected_level_actors([])
    set_view("Full")
    if not levels.save_current_level():
        raise RuntimeError("Map was not saved")
    return world


def set_view(name):
    pos, target, fov = CAMERAS[name]
    key = levels.get_active_viewport_config_key()
    levels.set_level_viewport_camera_info(u.Vector(*pos), look_at(pos, target), key)
    levels.set_level_viewport_fov(fov, key)
    levels.editor_set_game_view(True, key)
    levels.editor_invalidate_viewports()


async def assemble(exclude=()):
    stage_world()
    for key in sorted((ROOT / "FBX").glob("SM_*.fbx")):
        if key.stem[3:] not in exclude:
            place_mesh(key.stem[3:])
        await asyncio.sleep(0)
    for name in ("Sky", *EXTRA):
        if name not in exclude:
            place_mesh(name)
    return finish_stage()
