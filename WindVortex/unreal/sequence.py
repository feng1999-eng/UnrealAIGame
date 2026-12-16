"""Author native possessable transform tracks, camera cut and material clock."""
import asyncio
import runpy
from pathlib import Path
import unreal as u


root = Path(__file__).resolve().parent
stage = globals().get("stage_data") or runpy.run_path(str(root/"build_level.py"))
motion = runpy.run_path(str(root/"motion.py"))
base = stage["BASE"]
assets = u.EditorAssetLibrary
props = stage["props"]
tools = stage["tools"]
seq_api = u.MovieSceneSequenceExtensions
binding_api = u.MovieSceneBindingExtensions
sections = u.MovieSceneSectionExtensions
track_api = u.MovieSceneTrackExtensions
fps = motion["FPS"]
end = fps*motion["DURATION"]
linear = u.MovieSceneKeyInterpolation.LINEAR


def clock():
    path = base+"/MPC_Cast"
    if assets.does_asset_exist(path):
        return stage["load"](path)
    mpc = tools.create_asset("MPC_Cast", base, u.MaterialParameterCollection,
                             u.MaterialParameterCollectionFactoryNew())
    param = props(u.CollectionScalarParameter(), parameter_name="CastTime", default_value=-1.)
    props(mpc, scalar_parameters=[param])
    assert assets.save_loaded_asset(mpc, False)
    return mpc


def as_ue(p):
    x,y,z = p
    return (-100*z, 100*x, 100*y)


def transform(seq, actor, samples, camera=False):
    binding = seq_api.add_possessable(seq, actor)
    track = binding_api.add_track(binding, u.MovieScene3DTransformTrack)
    section = track_api.add_section(track)
    sections.set_range(section, 0, end)
    channels = sections.get_channels_by_type(section, u.MovieSceneScriptingDoubleChannel)
    if len(channels)!=9:
        raise RuntimeError("Expected nine channels: "+str(channels))
    for c in channels[6:]:
        c.set_default(1.)
    for frame, pose in samples:
        if camera:
            pos, target = map(as_ue,pose)
            rotation = stage["look_at"](pos, target)
            values = (*pos, 0., rotation.pitch, rotation.yaw)
        else:
            values = (*as_ue(pose), 0., 0., 90.)
        for ch, value in zip(channels, values):
            ch.add_key(u.FrameNumber(frame), value, interpolation=linear)
    return binding


async def author(folder=base, name="LS_WindCast", add_fx=None):
    stage["stage_world"]()
    path = folder + "/" + name
    seq = stage["load"](path) if assets.does_asset_exist(path) else tools.create_asset(
        name, folder, u.LevelSequence, u.LevelSequenceFactoryNew())
    for track in seq_api.get_tracks(seq):
        seq_api.remove_track(seq, track)
    for binding in seq_api.get_bindings(seq):
        binding_api.remove(binding)
    seq_api.set_display_rate(seq,u.FrameRate(fps,1))
    seq_api.set_playback_start(seq,0)
    seq_api.set_playback_end(seq,end)
    rate = seq_api.get_tick_resolution(seq)
    tick_end = round(motion["DURATION"]*rate.numerator/rate.denominator)
    track = seq_api.add_track(seq,u.MovieSceneMaterialParameterCollectionTrack)
    props(track,mpc=clock())
    section = track_api.add_section(track)
    sections.set_range(section,0,end)
    section.add_scalar_parameter_key("CastTime",u.FrameNumber(0),0.,linear)
    section.add_scalar_parameter_key("CastTime",u.FrameNumber(tick_end),float(motion["DURATION"]),linear)
    by_label = {a.get_actor_label():a for a in stage["actors"].get_all_level_actors()}
    camera = transform(seq,by_label["WV_Full"],
                       [(f,motion["shot"](f/fps)) for f in range(0,end+1)],True)
    cut = track_api.add_section(seq_api.add_track(seq,u.MovieSceneCameraCutTrack))
    cut.set_camera_binding_id(seq_api.get_binding_id(seq,camera))
    sections.set_range(cut,0,end)
    frames = [0,*range(125,211),312,317,end]
    flight = [(f,motion["projectile"](min(f,210)/fps) if f<317 else motion["CORE"]) for f in frames]
    for name in sorted(stage["ANCHORED"]):
        transform(seq,by_label["WV_"+name],flight)
        await asyncio.sleep(0)
    if add_fx:
        add_fx(seq, by_label, flight)
    if not assets.save_loaded_asset(seq,False):
        raise RuntimeError("Sequence save failed")
    controller = stage["place"](u.LevelSequenceActor,"Cast", (0,0,0),u.Rotator(),"06 Animation")
    controller.set_sequence(seq)
    settings = controller.get_editor_property("playback_settings")
    props(settings,auto_play=True,loop_count=props(u.MovieSceneSequenceLoopCount(),value=-1))
    props(controller,playback_settings=settings)
    stage["actors"].set_selected_level_actors([])
    if not stage["levels"].save_current_level():
        raise RuntimeError("Map save failed")
    return seq
