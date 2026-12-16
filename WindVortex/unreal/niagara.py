"""Build the alternate wind sequence with UE 5.9's Niagara editor toolset."""
import asyncio
import json
from pathlib import Path
import runpy
import unreal as u

ROOT = Path(__file__).resolve().parent
DEST = "/Game/Showcase/WindVortex/Niagara"
LEVEL = DEST + "/L_WindNiagara"
TEMPLATES = "/Niagara/DefaultAssets/Templates/"
stage = runpy.run_path(str(ROOT / "build_level.py"), init_globals={"level_path": LEVEL})
seq = runpy.run_path(str(ROOT / "sequence.py"), init_globals={"stage_data": stage})
fx = runpy.run_path(str(ROOT / "niagara_fx.py"))
props, lib = stage["props"], stage["lib"]
# Emitter bounds in local cm. Give the world-space wake room behind the moving root.
CUES = {
    "Infusion": (0, 211, 380, 5),
    "Slipstream": (161, 222, 900, 6),
    "Tempest": (208, 307, 1650, 9),
}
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


def shaders():
    if stage["levels"].is_in_play_in_editor():
        raise RuntimeError("Exit Play before editing the effects")
    for name, (renderer, blend, surface) in fx["MATERIALS"].items():
        stage["material"](name, folder=DEST + "/Materials", renderer=renderer,
                          layer=(surface, "", blend))


class System:
    def __init__(self, call, name):
        self.call = call
        self.name = name
        self.path = DEST + "/NS_" + name
        self.system = ref(self.path)

    async def nt(self, tool, **options):
        return await self.call("NiagaraToolsets.NiagaraToolset_System." + tool, **options)

    async def reset(self):
        if stage["levels"].is_in_play_in_editor():
            raise RuntimeError("Exit Play to change Niagara stacks")
        if not lib.does_asset_exist(self.path):
            await self.nt("CreateNiagaraSystem", assetName="NS_" + self.name, assetPath=DEST,
                          templateSystem=ref(TEMPLATES + "Systems/MinimalLightweight"))
        info = await self.nt("GetSystemSummary", system=self.system)
        for emitter in info["emitters"]:
            await self.nt("RemoveEmitter", emitterRef=dict(system=self.system, emitterName=emitter["emitterName"]))
        radius = CUES[self.name][2]
        bounds = dict(min=dict.fromkeys("xyz", -radius), max=dict.fromkeys("xyz", radius), isValid=True)
        await self.nt("SetSystemData", system=self.system, systemData=data(bFixedBounds=True, bDeterminism=True))
        await self.nt("SetSystemData", system=self.system, systemData=data(FixedBounds=bounds, RandomSeed=321))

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
        renderer = fx["MATERIALS"][material][0]
        template = "LocationBasedRibbon" if renderer == "ribbons" else "Minimal"
        self.emitter = dict(system=self.system, emitterName=name)
        await self.nt("AddEmitter", **self.emitter, templateEmitter=ref(TEMPLATES + "Emitters/" + template))
        await self.nt("SetEmitterData", emitterRef=self.emitter, emitterData=data(
            bLocalSpace=self.name != "Slipstream", bDeterminism=True))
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
        mat = ref(DEST + "/Materials/M_" + material)
        settings = dict(bCastShadows=False, SortOrderHint=order)
        if renderer == "mesh_particles":
            await self.nt("RemoveRenderer", rendererRef=target)
            await self.nt("AddRenderer", newRendererLocation=self.emitter,
                          rendererClass={"refPath": "/Script/Niagara.NiagaraMeshRendererProperties"})
            await self.nt("SetRendererData", rendererRef=target, rendererData=data(bOverrideMaterials=True))
            settings.update(Meshes=[dict(mesh=ref("/Game/Showcase/WindVortex/Meshes/SM_Heart"),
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
        for attempt in range(8):
            try:
                state = await self.nt("GetSystemCompileState", system=self.system)
                issues = await self.nt("GetStackIssues", system=self.system)
                if not state["bIsStale"] and not state["bIsCompiling"]:
                    break
            except RuntimeError:
                if attempt == 7:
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
        await fx[self.name](self)
        summary = await self.check()
        if not lib.save_loaded_asset(stage["load"](self.path), False):
            raise RuntimeError(self.path)
        return summary


async def compile_saved(call_tool, names=CUES):
    """Refresh bytecode for the last edited emitter, even when the graph reports UpToDate."""
    systems = [System(call_tool, n) for n in names]
    packages = [stage["load"](s.path).get_package() for s in systems]
    editor = u.EditorLoadingAndSavingUtils
    if stage["levels"].is_in_play_in_editor() or any(p in editor.get_dirty_content_packages() for p in packages):
        raise RuntimeError("Save Niagara edits and exit Play before reloading")
    world = stage["editor"].get_editor_world()
    switch = "fx.ForceCompileOnLoad"
    previous = u.SystemLibrary.get_console_variable_int_value(switch)
    try:
        u.SystemLibrary.execute_console_command(world, switch + " 1")
        ok, msg = editor.reload_packages(packages, u.ReloadPackagesInteractionMode.ASSUME_POSITIVE)
        if not ok:
            raise RuntimeError(str(msg))
    finally:
        u.SystemLibrary.execute_console_command(world, switch + " " + str(previous))
    await asyncio.sleep(0)
    result = []
    for system in systems:
        result.append(await system.check())
        if not lib.save_loaded_asset(stage["load"](system.path), False):
            raise RuntimeError(system.path)
    return result


def tracks(shot, actors, flight):
    for name, (start, stop, _, _) in CUES.items():
        actor = actors["WV_NS_" + name]
        comp = actor.get_editor_property("niagara_component")
        parent = (seq["seq_api"].add_possessable(shot, actor) if name == "Tempest"
                  else seq["transform"](shot, actor, flight))
        binding = seq["seq_api"].add_possessable(shot, comp)
        seq["binding_api"].set_parent(binding, parent)
        track = seq["binding_api"].add_track(binding, u.MovieSceneNiagaraSystemTrack)
        clip = seq["track_api"].add_section(track)
        props(clip, age_update_mode=u.NiagaraAgeUpdateMode.DESIRED_AGE,
              section_start_behavior=u.NiagaraSystemSpawnSectionStartBehavior.ACTIVATE,
              section_evaluate_behavior=u.NiagaraSystemSpawnSectionEvaluateBehavior.ACTIVATE_IF_INACTIVE,
              section_end_behavior=u.NiagaraSystemSpawnSectionEndBehavior.SET_SYSTEM_INACTIVE)
        seq["sections"].set_range(clip, start, stop)


async def scene():
    await stage["assemble"](exclude={"Ejecta", "Burst", "Trail"})
    for name, (_, _, _, priority) in CUES.items():
        pos = (-1800,0,152) if name=="Tempest" else stage["CORE"]
        actor = stage["place"](u.NiagaraActor, "NS_" + name, pos, u.Rotator(yaw=90), "08 Niagara")
        comp = actor.get_editor_property("niagara_component")
        comp.set_mobility(u.ComponentMobility.MOVABLE)
        props(comp, auto_activate=False, cast_shadow=False, translucency_sort_priority=priority)
        comp.set_asset(stage["load"](DEST + "/NS_" + name))
    return await seq["author"](DEST, "LS_WindNiagara", tracks)


async def build(call_tool):
    shaders()
    for name in CUES:
        await System(call_tool, name).build()
    stats = await compile_saved(call_tool)
    await scene()
    return stats
