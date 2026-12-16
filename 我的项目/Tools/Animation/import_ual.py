r"""In UE's Python console run this file with exec(open(path, encoding="utf8").read()).
Then call rebuild_ual(r"C:\path\to\python.exe") with a Python that has numpy.
The exported profile uses Lynae's MMD bone names. Results are separate UE sequences.
"""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import unreal as ue


def export_reference(mesh, reference, path):
    api = ue.AnimPoseExtensions
    pose = api.get_anim_pose_at_frame(reference, 0, ue.AnimPoseEvaluationOptions())
    rig = {}
    for name in api.get_bone_names(pose):
        world = api.get_ref_bone_pose(pose, name, ue.AnimPoseSpaces.WORLD)
        local = api.get_ref_bone_pose(pose, name, ue.AnimPoseSpaces.LOCAL)
        rig[str(name)] = dict(parent=str(mesh.get_bone_parent(name)),
                              pos=world.translation.to_tuple(), q=world.rotation.to_tuple(),
                              local=local.rotation.to_tuple())
    path.write_text(json.dumps(rig), encoding="utf-8")
    return pose


def write_sequence(mesh, pose, folder, key, tracks):
    name = "A_UAL_" + key
    path = folder + "/" + name
    assets = ue.EditorAssetLibrary
    if assets.does_asset_exist(path):
        anim = assets.load_asset(path)
        if anim.get_editor_property("skeleton") != mesh.skeleton:
            raise ValueError(f"Skeleton mismatch at {path}")
    else:
        factory = ue.AnimSequenceFactory()
        factory.set_editor_property("target_skeleton", mesh.skeleton)
        factory.set_editor_property("preview_skeletal_mesh", mesh)
        anim = ue.AssetToolsHelpers.get_asset_tools().create_asset(
            name, folder, ue.AnimSequence, factory)
    count = len(tracks["Root"])
    controller = anim.get_editor_property("controller")
    controller.open_bracket("Import UAL2 " + key)
    try:
        controller.set_frame_rate(ue.FrameRate(30, 1))
        controller.set_number_of_frames(ue.FrameNumber(value=count-1))
        existing = set(map(str, ue.AnimationLibrary.get_animation_track_names(anim)))
        for bone, samples in tracks.items():
            if bone not in existing:
                controller.add_bone_track(bone)
            ref = ue.AnimPoseExtensions.get_ref_bone_pose(pose, bone, ue.AnimPoseSpaces.LOCAL)
            if bone == "Root":
                positions = [ue.Vector(*p) for p in samples]
                rotations = [ref.rotation] * count
            else:
                positions = [ref.translation] * count
                rotations = [ue.Quat(*q) for q in samples]
            if not controller.set_bone_track_keys(bone, positions, rotations, [ref.scale3d]*count):
                raise ValueError(f"Track rejected at {name}/{bone}")
    finally:
        controller.close_bracket()
    if not assets.save_loaded_asset(anim, False):
        raise RuntimeError(f"Could not save {path}")
    return round(anim.get_play_length(), 3)


def add_grip(pose, folder, data, base):
    """Copy just the source's closed right fingers to separate locomotion clips."""
    assets = ue.EditorAssetLibrary
    grip = {n: ue.Quat(*v[0]) for n, v in data["RegularA"].items()
            if n.endswith("_R") and "指" in n}
    if len(grip) != 15:
        raise ValueError("Expected all 15 right finger joints")
    for key in ("Idle", "Walk", "Jog", "Jump", "Fall", "Land"):
        path = f"{folder}/A_UAL_{key}"
        anim = (assets.load_asset(path) if assets.does_asset_exist(path)
                else assets.duplicate_asset(base + key, path))
        size = ue.AnimationLibrary.get_num_frames(anim) + 1
        ctrl = anim.get_editor_property("controller")
        existing = set(map(str, ue.AnimationLibrary.get_animation_track_names(anim)))
        ctrl.open_bracket("Apply UAL2 hand pose")
        try:
            for name, q in grip.items():
                ref = ue.AnimPoseExtensions.get_ref_bone_pose(pose, name, ue.AnimPoseSpaces.LOCAL)
                if name not in existing:
                    ctrl.add_bone_track(name)
                if not ctrl.set_bone_track_keys(name, [ref.translation]*size, [q]*size, [ref.scale3d]*size):
                    raise ValueError(f"Could not import finger track {name}")
        finally:
            ctrl.close_bracket()
        if not assets.save_loaded_asset(anim, False):
            raise RuntimeError(f"Failed to save {path}")


LYNAE = "/Game/Runtime/Characters/Lynae"


def rebuild_ual(python, mesh_path=LYNAE + "/Meshes/SK_Lynae",
                reference_path=LYNAE + "/Animations/A_Platform",
                folder=LYNAE + "/Animations",
                locomotion="/Game/Library/Characters/Lynae/Movement/A_Lynae"):
    project = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
    source = project / "SourceAssets/Animations/Quaternius/UAL2_Standard.glb"
    tool = project / "Tools/Animation/retarget_ual.py"
    mesh = ue.EditorAssetLibrary.load_asset(mesh_path)
    reference = ue.EditorAssetLibrary.load_asset(reference_path)
    if reference.get_editor_property("skeleton") != mesh.skeleton:
        raise ValueError("Reference animation must match the target mesh")
    with TemporaryDirectory() as tmp:
        profile, output = Path(tmp)/"rig.json", Path(tmp)/"baked.json"
        pose = export_reference(mesh, reference, profile)
        subprocess.run([python, "-B", "-X", "utf8", str(tool),
                        str(source), str(profile), str(output)],
                       check=True, timeout=90, creationflags=subprocess.CREATE_NO_WINDOW)
        data = json.loads(output.read_text(encoding="utf-8"))
        if locomotion:
            add_grip(pose, folder + "/Movement", data, locomotion)
        return {key: write_sequence(mesh, pose, folder + "/Combat", key, tracks)
                for key, tracks in data.items()}
