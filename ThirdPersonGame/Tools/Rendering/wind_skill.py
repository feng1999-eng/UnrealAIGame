"""Rebuild the gameplay version of WindVortex with L_LynaePlay open, outside PIE."""
import unreal as u

SRC = "/Game/Showcase/WindVortex"
DST = "/Game/Runtime/VFX/WindVortex"
CAST = DST + "/BP_WindCast"
MESHES = {"Heart": 1, "Glow": 2, "Pinwheel": 3, "Threads": 4, "Wake": 5, "Shock": 10}
CUES = {"Infusion": (0, 66, 5), "Slipstream": (35, 72, 6), "Tempest": (60, 160, 9)}
lib = u.EditorAssetLibrary
tools = u.AssetToolsHelpers.get_asset_tools()
actors = u.get_editor_subsystem(u.EditorActorSubsystem)
levels = u.get_editor_subsystem(u.LevelEditorSubsystem)


def edit(obj, **values):
    for name, value in values.items():
        obj.set_editor_property(name, value)
    return obj


def save(obj):
    if not lib.save_loaded_asset(obj, False):
        raise RuntimeError(obj.get_path_name())
    return obj


def create(path, cls, factory):
    if lib.does_asset_exist(path):
        return lib.load_asset(path)
    folder, name = path.rsplit("/", 1)
    return tools.create_asset(name, folder, cls, factory)


def copy(path):
    target = DST + path
    if lib.does_asset_exist(target):
        return lib.load_asset(target)
    obj = lib.duplicate_asset(SRC + path, target)
    if not obj:
        raise RuntimeError(path)
    return obj


def runtime_assets():
    # The dedicated class lets E find this sequence even when other movies are present.
    factory = edit(u.BlueprintFactory(), parent_class=u.LevelSequenceActor)
    save(create(CAST, u.Blueprint, factory))
    clock = save(copy("/MPC_Cast"))
    for name in MESHES:
        save(copy("/Meshes/SM_" + name))
    for folder, names in [("/Materials", MESHES), ("/Niagara/Materials", [
            p.split("/")[-1].split(".")[0][2:] for p in lib.list_assets(SRC + "/Niagara/Materials")])]:
        for name in names:
            mat = copy(folder + "/M_" + name)
            for node in u.ObjectIterator(u.MaterialExpressionCollectionParameter):
                if node.get_outermost() == mat.get_outermost():
                    edit(node, collection=clock)
            errors = list(u.MaterialEditingLibrary.recompile_material(mat))
            if errors:
                raise RuntimeError(str(errors))
            save(mat)

    def local(obj):
        path = obj.get_path_name().replace(SRC + "/", DST + "/")
        return lib.load_asset(path)

    for name in CUES:
        system = copy("/Niagara/NS_" + name)
        renderers = [r for r in u.ObjectIterator(u.NiagaraRendererProperties)
                     if r.get_outermost() == system.get_outermost()]
        for r in renderers:
            r.modify()
            if isinstance(r, u.NiagaraMeshRendererProperties):
                meshes = list(r.get_editor_property("meshes"))
                overrides = list(r.get_editor_property("override_materials"))
                for item in meshes:
                    edit(item, mesh=local(item.get_editor_property("mesh")))
                for item in overrides:
                    edit(item, explicit_mat=local(item.get_editor_property("explicit_mat")))
                edit(r, meshes=meshes, override_materials=overrides)
            else:
                edit(r, material=local(r.get_editor_property("material")))
        save(system)


def build():
    world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
    if levels.is_in_play_in_editor() or world.get_path_name().split(".")[0] != "/Game/Runtime/Maps/L_LynaePlay":
        raise RuntimeError("Open L_LynaePlay and stop Play")
    labels = {a.get_actor_label(): a for a in actors.get_all_level_actors()}
    seq = create(DST + "/LS_WindSkill", u.LevelSequence, u.LevelSequenceFactoryNew())
    seq.modify()
    for binding in seq.get_bindings():
        binding.remove()
    for track in seq.get_tracks():
        seq.remove_track(track)
    seq.set_display_rate(u.FrameRate(30, 1))
    seq.set_playback_start(0)
    end = 164
    seq.set_playback_end(end)
    linear = u.MovieSceneKeyInterpolation.LINEAR
    track = edit(seq.add_track(u.MovieSceneMaterialParameterCollectionTrack),
                 mpc=lib.load_asset(DST + "/MPC_Cast"))
    section = track.add_section()
    section.set_range(0, end)
    rate = seq.get_tick_resolution()
    # Keep the shader clock in sync with the three Niagara lifecycles.
    for f, age in [(0, 0.), (20, 2.2), (26, 4.18), (36, 5.48), (60, 6.94), (end, 10.41)]:
        tick = round(f * rate.numerator / (30 * rate.denominator))
        section.add_scalar_parameter_key("CastTime", u.FrameNumber(tick), age, linear)

    def place(name, cls, z=-4000):
        label = "Wind | " + name
        obj = labels.get(label) or actors.spawn_actor_from_class(cls, u.Vector(0, 0, z), u.Rotator())
        obj.modify()
        obj.set_actor_label(label)
        obj.set_folder_path("Metro/WindSkill")
        return obj

    origin = place("Cast", lib.load_blueprint_class(CAST), 0)
    origin.set_sequence(seq)
    edit(origin, override_instance_data=True)
    edit(origin.default_instance_data, transform_origin_actor=origin)
    settings = origin.get_editor_property("playback_settings")
    edit(settings, play_rate=1.45, disable_camera_cuts=True)
    edit(origin, playback_settings=settings)
    # Local positions relative to the caster's capsule at key-down.
    impact = (880, 0, 20)
    flight = [(0, 80, 56, 64), (19, 106, 56, 110), (30, 99, 56, 106),
              (36, 146, 36, 85), (47, 463, 16, 65), (60, *impact)]
    for name in [*MESHES, *CUES]:
        fx = name in CUES
        obj = place(name, u.NiagaraActor if fx else u.StaticMeshActor)
        comp = obj.root_component
        comp.modify()
        comp.set_mobility(u.ComponentMobility.MOVABLE)
        comp.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        binding = seq.add_possessable(obj)
        if fx:
            start, stop, order = CUES[name]
            comp.set_asset(lib.load_asset(DST + "/Niagara/NS_" + name))
            edit(comp, auto_activate=False)
            child = seq.add_possessable(comp)
            child.set_parent(binding)
            clip = child.add_track(u.MovieSceneNiagaraSystemTrack).add_section()
            edit(clip, age_update_mode=u.NiagaraAgeUpdateMode.DESIRED_AGE,
                 section_start_behavior=u.NiagaraSystemSpawnSectionStartBehavior.ACTIVATE,
                 section_evaluate_behavior=u.NiagaraSystemSpawnSectionEvaluateBehavior.ACTIVATE_IF_INACTIVE,
                 section_end_behavior=u.NiagaraSystemSpawnSectionEndBehavior.SET_SYSTEM_INACTIVE)
            clip.set_range(start, stop)
        else:
            order = MESHES[name]
            comp.set_static_mesh(lib.load_asset(DST + "/Meshes/SM_" + name))
            comp.set_material(0, lib.load_asset(DST + "/Materials/M_" + name))
        edit(comp, cast_shadow=False, translucency_sort_priority=order)
        curve = binding.add_track(u.MovieScene3DTransformTrack).add_section()
        curve.set_range(0, end)
        channels = curve.get_channels_by_type(u.MovieSceneScriptingDoubleChannel)
        size = 1.0 if fx else 0.54
        for ch, value in zip(channels[3:], (0., 0., 90., size, size, size)):
            ch.set_default(value)
        for f, x, y, z in ([(0, *impact)] if name in ("Shock", "Tempest") else flight):
            for ch, value in zip(channels, (x, y, z)):
                ch.add_key(u.FrameNumber(f), float(value), interpolation=linear)
    save(seq)
    if not levels.save_current_level():
        raise RuntimeError("Level save failed")
