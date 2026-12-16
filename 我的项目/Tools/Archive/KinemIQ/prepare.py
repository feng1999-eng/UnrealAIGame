"""Prepare model-independent UE animation inputs. Run with Python 3 and numpy."""
import hashlib
import io
import json
from pathlib import Path
import re
import struct
import urllib.request
import zipfile

import numpy as np

OUTPUT = Path(__file__).resolve().parents[3] / "SourceAssets/Archive/KinemIQ"
REV = "cd0e39738982eed3b5947f2c0b3ee21f8f933c14"
CONFIG = f"https://raw.githubusercontent.com/Sayan11071998/UE5-Devil-May-Cry-Clone/{REV}/Content/Game/Player/DA_PlayerCombos.uasset"
MOTIONS = "https://github.com/Kinemiq/free-game-animations/releases/download/v1.0/KinemIQ_Free_Animations_CC0_GLB.zip"
DIGEST = "64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc"


def download(url):
    with urllib.request.urlopen(url, timeout=45) as response:
        return response.read()


def read_chains(data):
    # Only read numbered montage references. Never load external UE objects.
    result = {}
    for family in ("Light", "Heavy", "LightHeavy", "HeavyLight"):
        pattern = rb"/Game/Game/Player/Animations/Montages/\w+/AM_K_" + family.encode() + rb"Attack_(\d+)"
        indices = sorted({int(i) for i in re.findall(pattern, data)})
        if not indices or indices != list(range(1, len(indices) + 1)):
            raise ValueError(f"Unexpected chain layout for {family}: {indices}")
        result[family] = len(indices)
    return result


def world_tracks(blob):
    """Decode the pinned CC0 GLB's uniformly sampled local TRS tracks."""
    size = struct.unpack_from("<I", blob, 12)[0]
    gltf = json.loads(blob[20:20 + size])
    nodes = gltf["nodes"]
    channels = {}
    anim = gltf["animations"][0]
    for channel in anim["channels"]:
        target = channel["target"]
        sampler = anim["samplers"][channel["sampler"]]
        acc = gltf["accessors"][sampler["output"]]
        view = gltf["bufferViews"][acc["bufferView"]]
        if acc["componentType"] != 5126 or "byteStride" in view:
            raise ValueError("Expected tightly packed floating point tracks")
        start = 28 + size + view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        width = {"VEC4": 4, "VEC3": 3}[acc["type"]]
        values = np.frombuffer(blob, "<f4", acc["count"] * width, start)
        channels[target["node"], target["path"]] = values.reshape(-1, width)

    count = max(len(track) for track in channels.values())
    tracks = {}

    def visit(index, parent):
        node = nodes[index]

        def track(key, default):
            return np.broadcast_to(channels.get((index, key), node.get(key, default)), (count, len(default)))

        x, y, z, w = track("rotation", (0, 0, 0, 1)).T
        local = np.tile(np.eye(4), (count, 1, 1))
        local[:, :3, :3] = np.stack([
            1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w),
            2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w),
            2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)
        ], axis=1).reshape(count, 3, 3) * track("scale", (1, 1, 1))[:, None, :]
        local[:, :3, 3] = track("translation", (0, 0, 0))
        world = parent @ local
        if node["name"].lower().startswith(("root", "pelvis", "neck", "thigh", "calf", "foot", "ball_", "upperarm", "lowerarm", "hand", "middle_01", "index_01", "pinky_01")):
            tracks[node["name"]] = (world[:, :3, 3] * 100).round(4).tolist()
        for child in node.get("children", []):
            visit(child, world)

    visit(gltf["scenes"][0]["nodes"][0], np.eye(4))
    return tracks


if __name__ == "__main__":
    chains = read_chains(download(CONFIG))
    data = download(MOTIONS)
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected KinemIQ v1.0 archive")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        clips = {name: world_tracks(archive.read(f"GLB/{name}.glb"))
                 for name in ("Sword_slash", "Idle_with_a_sword", "Block_with_the_sword")}
    output = dict(source=CONFIG, motions=MOTIONS, license="KinemIQ CC0", chains=chains, clips=clips)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "motions.json").write_text(json.dumps(output, allow_nan=False), encoding="utf8")
    print(chains)
