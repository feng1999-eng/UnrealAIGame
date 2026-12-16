"""Bake the CC0 Quaternius UAL2 Standard GLB for the Lynae MMD rig.

Run from Python 3 with numpy installed. The UE editor step exports reference
bones and imports the local tracks. No game client or external UE plugins.
"""
import argparse
import json
import struct
from pathlib import Path

import numpy as np


def matrix(q):
    x, y, z, w = np.moveaxis(np.asarray(q), -1, 0)
    s = 2 / (x*x + y*y + z*z + w*w)
    return np.stack([
        1-s*(y*y+z*z), s*(x*y-z*w), s*(x*z+y*w),
        s*(x*y+z*w), 1-s*(x*x+z*z), s*(y*z-x*w),
        s*(x*z-y*w), s*(y*z+x*w), 1-s*(x*x+y*y)
    ], axis=-1).reshape(x.shape + (3, 3))


def quat(m):
    # Pick the longest column of 4*q*q^T, including around half turns.
    m = np.asarray(m)
    a = np.zeros(m.shape[:-2] + (4, 4))
    tr = np.trace(m, axis1=-2, axis2=-1)
    a[..., :3, :3] = m + m.swapaxes(-1, -2) + (1-tr)[..., None, None] * np.eye(3)
    a[..., 3, 3] = 1+tr
    for j in range(3):
        x, y = (j+1) % 3, (j+2) % 3
        a[..., j, 3] = a[..., 3, j] = m[..., y, x] - m[..., x, y]
    k = np.argmax(a.diagonal(axis1=-2, axis2=-1), axis=-1)
    q = np.take_along_axis(a, k[..., None, None], axis=-1)[..., 0]
    q = normalize(q)
    if q.ndim == 2:
        q[1:] *= np.cumprod(np.where((q[1:]*q[:-1]).sum(-1) < 0, -1, 1))[:, None]
    return q


def normalize(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True).clip(min=1e-9)


def apply(m, v):
    return (m @ np.asarray(v)[..., None])[..., 0]


class Library:
    """Read uniform 30 Hz tracks in the author's Unreal-Godot GLB."""
    def __init__(self, blob):
        self.blob = blob
        size, = struct.unpack_from("<I", blob, 12)
        self.doc = json.loads(blob[20:20+size])
        self.offset = 28+size
        self.animations = {a["name"]: a for a in self.doc["animations"]}

    def values(self, index):
        acc = self.doc["accessors"][index]
        view = self.doc["bufferViews"][acc["bufferView"]]
        if acc["componentType"] != 5126 or "byteStride" in view:
            raise ValueError("Expected packed GLB float samples")
        start = self.offset + view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        width = {"VEC4": 4, "VEC3": 3, "SCALAR": 1}[acc["type"]]
        values = np.frombuffer(self.blob, "<f4", acc["count"]*width, start)
        return values.reshape(-1, width).astype(float)

    def sample(self, name=None):
        tracks = {}
        times = np.zeros((1, 1))
        if name:
            anim = self.animations[name]
            for channel in anim["channels"]:
                index = channel["target"]["node"]
                sampler = anim["samplers"][channel["sampler"]]
                times = self.values(sampler["input"])
                if not np.allclose(times[:, 0], np.arange(len(times))/30):
                    raise ValueError("This import expects 30 Hz samples")
                tracks[index, channel["target"]["path"]] = self.values(sampler["output"])
        points, rotations = {}, {}
        axes = np.array([[0, 0, 1], [-1, 0, 0], [0, 1, 0]])

        def visit(i, p, r):
            node = self.doc["nodes"][i]
            n = node["name"]

            def track(key, default):
                return np.asarray(tracks.get((i, key), node.get(key, default)))

            pos = p + apply(r, track("translation", [0, 0, 0])) * 100
            world = r @ matrix(track("rotation", [0, 0, 0, 1]))
            points[n] = pos
            rotations[n] = world
            for child in node.get("children", []):
                visit(child, pos, world)

        for node in self.doc["scenes"][0]["nodes"]:
            visit(node, np.zeros((len(times), 3)), axes)
        return points, rotations

def frame(a, b):
    x = normalize(a)
    z = normalize(np.cross(x, b))
    return np.stack([x, np.cross(z, x), z], axis=-1)


def match(a, b):
    """Shortest swing between the two reference axes. Preserve authored twist."""
    x, y = normalize(a), normalize(b)
    return matrix(normalize(np.r_[np.cross(x, y), 1 + x @ y]))


class Retarget:
    def __init__(self, lib, profile):
        self.lib = lib
        self.rig = profile
        self.bind = {name: np.array(v["pos"]) for name, v in profile.items()}
        self.ref, self.axes = lib.sample()
        self.ref = {n: p[0] for n, p in self.ref.items()}
        self.links = {}
        bind = self.bind
        ref = self.ref

        def link(target, source, child=None, end=None, adjust=None):
            if child:
                adjust = match(bind[child]-bind[target], ref[end]-ref[source])
            self.links[target] = (source, np.eye(3) if adjust is None else adjust)

        for bone, source in zip(("下半身", "上半身", "上半身1", "上半身2", "首", "頭"),
                                ("pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head")):
            link(bone, source)
        for side in ("_R", "_L"):
            suffix = side.lower()
            for extra in ("", "D"):
                link("足"+extra+side, "thigh"+suffix, "ひざ"+extra+side, "calf"+suffix)
                link("ひざ"+extra+side, "calf"+suffix, "足首"+extra+side, "foot"+suffix)
                link("足首"+extra+side, "foot"+suffix)
            link("足先EX"+side, "ball"+suffix)
            link("肩"+side, "clavicle"+suffix)
            link("腕"+side, "upperarm"+suffix, "ひじ"+side, "lowerarm"+suffix)
            link("ひじ"+side, "lowerarm"+suffix, "手首"+side, "hand"+suffix)
            # Match the palm plane, independently of the arm's A/T pose angle.
            palm = frame(bind["中指１"+side]-bind["手首"+side],
                         bind["人指１"+side]-bind["小指１"+side])
            src = frame(ref["middle_01"+suffix]-ref["hand"+suffix],
                        ref["index_01"+suffix]-ref["pinky_01"+suffix])
            link("手首"+side, "hand"+suffix, adjust=src @ palm.T)
            for digit, key in zip(("親指", "人指", "中指", "薬指", "小指"),
                                  ("thumb", "index", "middle", "ring", "pinky")):
                for i, char in enumerate("０１２" if key == "thumb" else "１２３", 1):
                    link(digit+char+side, key+f"_0{i}"+suffix, adjust=src @ palm.T)

    def bake(self, name):
        positions, rotations = self.lib.sample("Sword_"+name)
        count = len(positions["pelvis"])
        delta = {}
        for target, (source, adjust) in self.links.items():
            delta[target] = rotations[source] @ self.axes[source].T @ adjust

        def ancestor(n):
            parent = self.rig[n]["parent"]
            while parent in self.rig and parent not in delta:
                parent = self.rig[parent]["parent"]
            return parent if parent in delta else None

        local = {}
        for n, world in delta.items():
            parent = ancestor(n)
            parent_rot = delta.get(parent, np.eye(3))
            ref = matrix(self.rig[n]["q"])
            # Local delta in target bind space, including intervening MMD helper bones.
            relative = parent_rot.swapaxes(-1, -2) @ world
            q = quat(matrix(self.rig[n]["local"]) @ ref.T @ relative @ ref)
            local[n] = q

        def fk(n):
            parent = ancestor(n)
            if parent is None:
                return self.bind[n]
            return fk(parent) + apply(delta[parent], self.bind[n]-self.bind[parent])

        # Carry the source pelvis in mesh space. The character controller owns travel.
        root = positions["pelvis"] - positions["root"]
        root = root - self.ref["pelvis"]
        root[:, :2] *= 0.92
        floor = []
        for side in ("_L", "_R"):
            ankle = "足首D"+side
            heel = fk(ankle)
            for x in (-3, 13):
                sole = heel + apply(delta[ankle], [x, 0, -self.bind[ankle][2]])
                floor.append(sole[:, 2])
        height = -np.min(floor, axis=0)
        # Keep jumps airborne, correct contact only when a source foot is down.
        source_floor = np.minimum.reduce([
            positions[part+s][:, 2]-self.ref[part+s][2]
            for s in ("_l", "_r") for part in ("foot", "ball")])
        root[:, 2] = height + np.maximum(0, source_floor-0.5)
        assert root.shape == (count, 3)
        return {"Root": root, **local}


def clips(retarget):
    def join(first, recovery):
        a, b = retarget.bake(first), retarget.bake(recovery)
        return {n: np.concatenate((a[n], b[n][1:])) for n in a}

    heavy = retarget.bake("Heavy_Combo")
    result = {
        "RegularA": join("Regular_A", "Regular_A_Rec"),
        "RegularB": join("Regular_B", "Regular_B_Rec"),
        "RegularC": retarget.bake("Regular_C"),
        "Guard": retarget.bake("Block"),
        "Dash": retarget.bake("Dash"),
    }
    # Include six frames beyond each link for crossfading without dipping into idle.
    for i, (start, end) in enumerate(((0, 27), (21, 48), (42, 67), (61, 130)), 1):
        result[f"Heavy{i}"] = {n: v[start:end+1] for n, v in heavy.items()}
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("glb", type=Path)
    parser.add_argument("rig", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    rig = json.loads(args.rig.read_text(encoding="utf-8"))
    lib = Library(args.glb.read_bytes())
    data = clips(Retarget(lib, rig))
    for name, tracks in data.items():
        print(name, len(tracks["Root"]), "samples", len(tracks), "tracks")
        for key, value in tracks.items():
            if key != "Root" and not np.allclose(np.linalg.norm(value, axis=1), 1):
                raise ValueError(f"Bad rotation in {name}/{key}")
    args.output.write_text(json.dumps(data, default=lambda a: a.round(7).tolist(), allow_nan=False),
                           encoding="utf-8")


if __name__ == "__main__":
    main()
