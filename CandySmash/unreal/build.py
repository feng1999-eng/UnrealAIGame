"""Run inside Unreal Editor on the game thread. See README.md for steps."""
import asyncio
import json
import re
import runpy
from pathlib import Path
import unreal as u

ROOT = Path(__file__).resolve().parent
BASE = "/Game/Runtime/VFX/CandySmash"
SHOWCASE = "/Game/Showcase/CandySmash"
LEVEL = SHOWCASE + "/L_CandySmash"
STAGE_ASSETS = {
    "M_Bonbon", "M_Chips", "M_Courtyard", "M_Honey", "M_Panels", "M_Rose",
    "M_SkyBlue", "M_Star", "M_Streak", "SM_Bonbon", "SM_Cracks",
    "SM_Downstroke", "SM_Pavilion", "SM_Shards", "SM_Spirals", "SM_Star",
}
shaders = runpy.run_path(str(ROOT/"shaders.py"))
particles = runpy.run_path(str(ROOT/"particles.py"))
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


def asset_folder(asset):
    root = SHOWCASE if asset in STAGE_ASSETS else BASE
    return root + ("/Meshes" if asset.startswith("SM_") else "/Materials")


def load(path):
    obj = lib.load_asset(path)
    if not obj:
        raise RuntimeError("Missing: " + path)
    return obj


def import_mesh(name, replace=False):
    if levels.is_in_play_in_editor():
        raise RuntimeError("Exit Play before importing meshes")
    asset = "SM_" + name
    path = asset_folder(asset)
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


def motion_texture(replace=False):
    name = "T_CandyMotion"
    path = BASE+"/"+name
    if replace or not lib.does_asset_exist(path):
        task = props(u.AssetImportTask(), filename=str(ROOT/(name+".exr")), destination_path=BASE,
                     destination_name=name, automated=True, save=True, replace_existing=replace)
        tools.import_asset_tasks([task])
    tex = load(path)
    props(tex, compression_settings=u.TextureCompressionSettings.TC_HDR, srgb=False,
          mip_gen_settings=u.TextureMipGenSettings.TMGS_NO_MIPMAPS, filter=u.TextureFilter.TF_NEAREST,
          never_stream=True)
    lib.save_loaded_asset(tex, False)
    return tex


def material(name):
    renderer = shaders["RENDERER"].get(name)
    if levels.is_in_play_in_editor():
        raise RuntimeError("Exit Play before rebuilding materials")
    surface, motion, blend = shaders["MATS"][name]
    asset = "M_" + name
    path = asset_folder(asset)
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
        "BasePos": (u.MaterialExpressionWorldPosition, {
            "world_position_shader_offset": u.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS}),
        "WorldPos": (u.MaterialExpressionWorldPosition, {}),
        "Pivot": (u.MaterialExpressionActorPositionWS, {}),
        "ScreenUV": (u.MaterialExpressionScreenPosition, {}),
        "EyePos": (u.MaterialExpressionCameraPositionWS, {}),
        "ShadeN": (u.MaterialExpressionPixelNormalWS, {}),
        "UV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 0}),
        "SeedUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 1}),
        "HemUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 2}),
        "JointUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 3}),
        "RowUV": (u.MaterialExpressionTextureCoordinate, {"coordinate_index": 4}),
        "MotionTex": (u.MaterialExpressionTextureObject, {"texture": load(BASE+"/T_CandyMotion"),
                        "sampler_type": u.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR}),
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
        code = shaders["LIB"] + body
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


DEST = BASE
TEMPLATES = "/Niagara/DefaultAssets/Templates/"
TYPES = {"Position": "Niagara.NiagaraPosition", "SpriteSize": "CoreUObject.Vector2f",
         "Scale": "CoreUObject.Vector3f", "Velocity": "CoreUObject.Vector3f",
         "SpriteRotation": "Niagara.NiagaraFloat", "RibbonWidth": "Niagara.NiagaraFloat",
         "MaterialRandom": "Niagara.NiagaraFloat"}


def ref(path):
    return {"refPath": path + "." + path.split("/")[-1]}


def data(**fields):
    return {"propertyValues": json.dumps(fields)}


def value(kind, **fields):
    return {"struct": {"refPath": "/Script/" + kind}, "value": fields}


def param(name):
    return {"variable": {"name": "Particles." + name,
                         "type": {"classStructOrEnum": {"refPath": "/Script/" + TYPES[name]}}}}


class System:
    def __init__(self, call, name='CandySmash'):
        self.call = call
        self.name = name
        self.path = DEST + "/NS_" + name
        self.system = ref(self.path)

    async def nt(self, tool, **options):
        return await self.call("NiagaraToolsets.NiagaraToolset_System." + tool, **options)

    async def reset(self):
        if levels.is_in_play_in_editor():
            raise RuntimeError("Exit Play to change Niagara stacks")
        if not lib.does_asset_exist(self.path):
            await self.nt("CreateNiagaraSystem", assetName="NS_" + self.name, assetPath=DEST,
                          templateSystem=ref(TEMPLATES + "Systems/MinimalLightweight"))
        info = await self.nt("GetSystemSummary", system=self.system)
        for emitter in info["emitters"]:
            await self.nt("RemoveEmitter", emitterRef=dict(system=self.system, emitterName=emitter["emitterName"]))
        radius = 1050
        bounds = dict(min=dict.fromkeys("xyz", -radius), max=dict.fromkeys("xyz", radius), isValid=True)
        await self.nt("SetSystemData", system=self.system, systemData=data(bFixedBounds=True, bDeterminism=True))
        await self.nt("SetSystemData", system=self.system, systemData=data(FixedBounds=bounds, RandomSeed=321))

        await self.one_shot()

    async def one_shot(self):
        loc = dict(system=self.system, scriptName="SystemUpdateScript", moduleName="SystemState")
        kind = "ENiagara_EmitterStateOptions"
        once = value("NiagaraEditor.NiagaraExt_StackInputData_Enum",
                     enum=ref("/Niagara/Enums/"+kind), enumName=kind+"::NewEnumerator1")
        duration = value("Niagara.NiagaraFloat", value=4.8)
        for key, slot in (("Loop Behavior", once), ("Loop Duration", duration)):
            await self.nt("SetStackInputData", stackInputRef=dict(loc,inputNameStack=[key]),inputData=slot)

    async def put(self, script, module, key, x):
        if isinstance(x, str):
            slot = value("NiagaraEditor.NiagaraExt_StackInputData_HlslExpression", hlslExpression=x)
        elif isinstance(x, bool):
            slot = value("Niagara.NiagaraBool", value=-1 if x else 0)
        elif isinstance(x, int):
            slot = value("Niagara.NiagaraInt32", value=x)
        else:
            slot = value("Niagara.NiagaraFloat", value=float(x))
        locator = dict(self.emitter, scriptName=script+"Script", moduleName=module, inputNameStack=[key])
        await self.nt("SetStackInputData", stackInputRef=locator, inputData=slot)

    async def assign(self, script, attributes):
        if not attributes:
            return
        location = dict(self.emitter, scriptName=script+"Script")
        module = await self.nt("AddSetParametersModule", moduleLocationRef=location,
                               parameters=[param(k) for k in attributes])
        for key, expression in attributes.items():
            await self.put(script, module["moduleName"], "Particles."+key, expression)

    async def emit(self, name, material, lifetime, *, rate=0, burst=0, delay=0.,
                   offset=None, aligned=False, spawn=None, update=None, order=0):
        renderer = shaders["RENDERER"][material]
        template = "LocationBasedRibbon" if renderer == "ribbons" else "Minimal"
        self.emitter = dict(system=self.system, emitterName=name)
        await self.nt("AddEmitter", **self.emitter, templateEmitter=ref(TEMPLATES + "Emitters/" + template))
        await self.nt("SetEmitterData", emitterRef=self.emitter, emitterData=data(
            bLocalSpace=True, bDeterminism=True))
        module = "SpawnRate" if rate else "SpawnBurst_Instantaneous"
        await self.nt("AddModule", moduleLocationRef=dict(self.emitter, scriptName="EmitterUpdateScript"),
                      moduleAsset=ref("/Niagara/Modules/Emitter/" + module))
        if rate:
            await self.put("EmitterUpdate", module, "SpawnRate", float(rate))
        else:
            for key, x in [("Spawn Count", burst), ("Spawn Time", delay), ("UseLoopCountLimit", True),
                           ("Loop Count Limit", 1)]:
                await self.put("EmitterUpdate", module, key, x)
        await self.put("ParticleSpawn", "InitializeParticle", "Lifetime", float(lifetime))
        if offset:
            await self.put("ParticleSpawn", "InitializeParticle", "UsePositionOffset", True)
            await self.put("ParticleSpawn", "InitializeParticle", "Position Offset", offset)
        await self.assign("ParticleSpawn", spawn)
        await self.assign("ParticleUpdate", update)
        target = dict(self.emitter, rendererIndex=0)
        material_name = "M_" + material
        mat = ref(asset_folder(material_name) + "/" + material_name)
        settings = dict(bCastShadows=False, SortOrderHint=order)
        if renderer == "mesh_particles":
            await self.nt("RemoveRenderer", rendererRef=target)
            await self.nt("AddRenderer", newRendererLocation=self.emitter,
                          rendererClass={"refPath": "/Script/Niagara.NiagaraMeshRendererProperties"})
            await self.nt("SetRendererData", rendererRef=target, rendererData=data(bOverrideMaterials=True))
            mesh_name = "SM_" + shaders["MESHES"][material]
            settings.update(Meshes=[dict(mesh=ref(asset_folder(mesh_name) + "/" + mesh_name),
                                         scale=dict(x=1,y=1,z=1))],
                            bOverrideMaterials=True, OverrideMaterials=[dict(explicitMat=mat)])
        else:
            settings["Material"] = mat
            if aligned:
                settings["Alignment"] = "VelocityAligned"
        await self.nt("SetRendererData", rendererRef=target, rendererData=data(**settings))
        check = await self.nt("GetRendererData", rendererRef=target)
        if mat["refPath"] not in check["propertyValues"]:
            raise RuntimeError(name+" failed material binding")
        await asyncio.sleep(0)

    async def check(self):
        # An editor graph refresh may queue a second compile between these two queries.
        for attempt in range(25):
            try:
                state = await self.nt("GetSystemCompileState", system=self.system)
                issues = await self.nt("GetStackIssues", system=self.system)
                if not state["bIsStale"] and not state["bIsCompiling"]:
                    break
            except RuntimeError:
                if attempt == 24:
                    raise
            await asyncio.sleep(.35)
        else:
            raise RuntimeError(self.path + " is still compiling")
        if state["bHasErrors"] or state["bHasWarnings"] or issues["numErrors"] or issues["numWarnings"]:
            errors = [str(s)[:1400] for s in state["scripts"] if s["compileEvents"] or s["errorSummary"]]
            errors.extend(i["longDescription"] for i in issues["issues"] if i["severity"] != "Info")
            raise RuntimeError(" / ".join(errors)[:2600])
        info = await self.nt("GetSystemSummary", system=self.system)
        return self.name, state["aggregateStatus"], [i["emitterName"] for i in info["emitters"]]

    async def build(self):
        await self.reset()
        await particles["author"](self)
        summary = await self.check()
        if not lib.save_loaded_asset(load(self.path), False):
            raise RuntimeError(self.path)
        return summary


async def compile_saved(call_tool, names=('CandySmash',)):
    """Refresh bytecode for the last edited emitter, even when the graph reports UpToDate."""
    systems = [System(call_tool, n) for n in names]
    packages = [load(s.path).get_package() for s in systems]
    loader = u.EditorLoadingAndSavingUtils
    if levels.is_in_play_in_editor() or any(p in loader.get_dirty_content_packages() for p in packages):
        raise RuntimeError("Save Niagara edits and exit Play before reloading")
    world = editor.get_editor_world()
    switch = "fx.ForceCompileOnLoad"
    previous = u.SystemLibrary.get_console_variable_int_value(switch)
    try:
        u.SystemLibrary.execute_console_command(world, switch + " 1")
        ok, msg = loader.reload_packages(packages, u.ReloadPackagesInteractionMode.ASSUME_POSITIVE)
        if not ok:
            raise RuntimeError(str(msg))
    finally:
        u.SystemLibrary.execute_console_command(world, switch + " " + str(previous))
    await asyncio.sleep(0)
    result = []
    for system in systems:
        result.append(await system.check())
        if not lib.save_loaded_asset(load(system.path), False):
            raise RuntimeError(system.path)
    return result



async def import_all():
    motion_texture()
    for file in sorted((ROOT/"FBX").glob("SM_*.fbx")):
        import_mesh(file.stem[3:])
        await asyncio.sleep(0)

async def materials():
    for name in shaders["MATS"]:
        material(name)
        await asyncio.sleep(0)
