"""Standalone Niagara preview level, camera and repeating 60 fps sequence."""
import math
from pathlib import Path
import runpy
import unreal as u

b=runpy.run_path(str(Path(__file__).with_name("build.py")))
BASE, LEVEL, lib, load, levels, actors, editor, props = (b[key] for key in
    ("BASE","LEVEL","lib","load","levels","actors","editor","props"))
seq_api = u.MovieSceneSequenceExtensions
binding_api = u.MovieSceneBindingExtensions
sections = u.MovieSceneSectionExtensions
track_api = u.MovieSceneTrackExtensions
END = 288
SHOWCASE = b["SHOWCASE"]
SEQ = SHOWCASE + "/LS_CandySmash"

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
    label = "CS_" + name
    previous = next((a for a in actors.get_all_level_actors() if a.get_actor_label() == label), None)
    if previous:
        if not isinstance(previous, cls):
            raise RuntimeError("Conflicting actor: "+label)
        previous.set_actor_location_and_rotation(u.Vector(*pos), rot, False, True)
        return previous
    actor = actors.spawn_actor_from_class(cls, u.Vector(*pos), rot)
    actor.set_actor_label(label)
    actor.set_folder_path("CandySmash/" + folder)
    return actor



def box(name,at,size,mat):
    actor=place(u.StaticMeshActor,name,at,u.Rotator(yaw=45),"Stage")
    comp=actor.get_editor_property("static_mesh_component")
    comp.set_static_mesh(load("/Engine/BasicShapes/Cube"))
    comp.set_material(0,load(SHOWCASE+"/Materials/M_"+mat))
    props(comp,cast_shadow=False)
    actor.set_actor_scale3d(u.Vector(*size))


def sequence(camera,system,component,at,rot):
    seq = load(SEQ) if lib.does_asset_exist(SEQ) else b["tools"].create_asset(
        "LS_CandySmash",SHOWCASE,u.LevelSequence,u.LevelSequenceFactoryNew())
    for track in seq_api.get_tracks(seq):
        seq_api.remove_track(seq,track)
    for binding in seq_api.get_bindings(seq):
        binding_api.remove(binding)
    seq_api.set_display_rate(seq,u.FrameRate(60,1))
    seq_api.set_playback_start(seq,0)
    seq_api.set_playback_end(seq,END)
    cb=seq_api.add_possessable(seq,camera)
    cut=track_api.add_section(seq_api.add_track(seq,u.MovieSceneCameraCutTrack))
    cut.set_camera_binding_id(seq_api.get_binding_id(seq,cb))
    sections.set_range(cut,0,END)
    move=track_api.add_section(binding_api.add_track(cb,u.MovieScene3DTransformTrack))
    sections.set_range(move,0,END)
    channels=sections.get_channels_by_type(move,u.MovieSceneScriptingDoubleChannel)
    for ch in channels[6:]:
        ch.set_default(1.)
    for frame in [0,*range(126,172),END]:
        h=max(0.,frame/60-2.1)
        kick=math.exp(-h*8)
        xyz=at[0]+14*math.sin(h*84)*kick,at[1],at[2]+26*math.sin(h*62)*kick
        for ch,v in zip(channels,(*xyz,0.,rot.pitch,rot.yaw)):
            ch.add_key(u.FrameNumber(frame),v,interpolation=u.MovieSceneKeyInterpolation.LINEAR)
    parent=seq_api.add_possessable(seq,system)
    binding=seq_api.add_possessable(seq,component)
    binding_api.set_parent(binding,parent)
    clip=track_api.add_section(binding_api.add_track(binding,u.MovieSceneNiagaraSystemTrack))
    props(clip,age_update_mode=u.NiagaraAgeUpdateMode.DESIRED_AGE,
          section_start_behavior=u.NiagaraSystemSpawnSectionStartBehavior.ACTIVATE,
          section_evaluate_behavior=u.NiagaraSystemSpawnSectionEvaluateBehavior.ACTIVATE_IF_INACTIVE,
          section_end_behavior=u.NiagaraSystemSpawnSectionEndBehavior.SET_SYSTEM_INACTIVE)
    sections.set_range(clip,0,END)
    assert lib.save_loaded_asset(seq,False)
    controller=place(u.LevelSequenceActor,"Loop",(0,0,0),u.Rotator(),"Playback")
    controller.set_sequence(seq)
    settings=controller.get_editor_property("playback_settings")
    props(settings,auto_play=True,loop_count=props(u.MovieSceneSequenceLoopCount(),value=-1))
    props(controller,playback_settings=settings)


def build():
    world=stage_world()
    props(world.get_world_settings(),default_game_mode=u.GameModeBase)
    place(u.PlayerStart,"Start",(0,1433,188),u.Rotator(yaw=-90),"Playback")
    box("Floor",(0,0,-15),(70,70,.3),"Courtyard")
    stage=place(u.StaticMeshActor,"West",(0,0,0),u.Rotator(),"Stage")
    stage.set_actor_scale3d(u.Vector(1,1,1))
    comp=stage.get_editor_property("static_mesh_component")
    comp.set_static_mesh(load(SHOWCASE+"/Meshes/SM_Pavilion"))
    comp.set_material(0,load(SHOWCASE+"/Materials/M_Panels"))
    props(comp,cast_shadow=False)
    for a in actors.get_all_level_actors():
        # The combined pavilion replaces the two cubes in the first preview.
        if (a.get_actor_label()=="CS_East" and isinstance(a,u.StaticMeshActor)
                and str(a.get_folder_path())=="CandySmash/Stage"
                and a.get_editor_property("static_mesh_component").get_material(0)==load(SHOWCASE+"/Materials/M_Panels")):
            actors.destroy_actor(a)
    volume=place(u.PostProcessVolume,"Exposure",(0,0,-220),u.Rotator(),"Stage")
    settings=volume.get_editor_property("settings")
    for key,value in dict(auto_exposure_method=u.AutoExposureMethod.AEM_MANUAL,
        auto_exposure_apply_physical_camera_exposure=False,auto_exposure_bias=0.,
        bloom_intensity=.16,bloom_threshold=.85,tone_curve_amount=0.,
        vignette_intensity=0.,motion_blur_amount=0.).items():
        props(settings,**{"override_"+key:True,key:value})
    props(volume,unbound=True,settings=settings)
    at=(0,2270*math.sin(.98),169+2270*math.cos(.98))
    rot=look_at(at,(0,0,169))
    cam=place(u.CameraActor,"Camera",at,rot,"Playback")
    props(cam.get_editor_property("camera_component"),aspect_ratio=1.25,
          constrain_aspect_ratio=True,field_of_view=math.degrees(2*math.atan(1.25*math.tan(math.radians(15.5)))),
          post_process_blend_weight=1.,post_process_settings=settings)
    props(cam,auto_activate_for_player=u.AutoReceiveInput.PLAYER0)
    system=place(u.NiagaraActor,"CandySmash",(0,0,0),u.Rotator(),"Niagara")
    component=system.get_editor_property("niagara_component")
    component.set_mobility(u.ComponentMobility.MOVABLE)
    props(component,auto_activate=False,cast_shadow=False)
    component.set_asset(load(BASE+"/NS_CandySmash"))
    sequence(cam,system,component,at,rot)
    actors.set_selected_level_actors([])
    key=levels.get_active_viewport_config_key()
    levels.set_level_viewport_camera_info(u.Vector(*at), rot, key)
    levels.set_level_viewport_fov(46.,key)
    levels.editor_set_game_view(True,key)
    levels.editor_invalidate_viewports()
    assert levels.save_current_level()
    return world.get_path_name()
