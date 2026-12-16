"""Render with an isolated queue. Existing user jobs are left untouched."""
import unreal as u
from pathlib import Path

BASE = "/Game/Showcase/CandySmash/"

def render(target,width=1500,height=1200):
    mrq = u.get_editor_subsystem(u.MoviePipelineQueueSubsystem)
    if mrq.is_rendering() or u.get_editor_subsystem(u.LevelEditorSubsystem).is_in_play_in_editor():
        raise RuntimeError("An editor playback session is already active")
    folder = Path(target)
    folder.mkdir(exist_ok=True,parents=True)
    queue = u.MoviePipelineQueue()
    job = queue.allocate_new_job(u.MoviePipelineExecutorJob)
    for key,name in (("map","L_CandySmash"),("sequence","LS_CandySmash")):
        job.set_editor_property(key,u.SoftObjectPath(BASE+name+"."+name))
    config = u.MoviePipelinePrimaryConfig()
    setting = config.find_or_add_setting_by_class
    setting(u.MoviePipelineDeferredPassBase)
    setting(u.MoviePipelineImageSequenceOutput_PNG)
    output = setting(u.MoviePipelineOutputSetting)
    output.set_editor_properties(dict(output_resolution=u.IntPoint(width,height),
        file_name_format="Candy_{frame_number}",zero_pad_frame_numbers=4,
        output_directory=u.DirectoryPath(str(folder).replace("\\","/")),
        override_existing_output=True))
    aa=setting(u.MoviePipelineAntiAliasingSetting)
    aa.set_editor_properties(dict(temporal_sample_count=1,spatial_sample_count=1,
        override_anti_aliasing=True,anti_aliasing_method=u.AntiAliasingMethod.AAM_FXAA,
        engine_warm_up_count=4,render_warm_up_count=1))
    job.set_configuration(config)
    return mrq.render_queue_instance_with_executor(queue,u.MoviePipelinePIEExecutor)
