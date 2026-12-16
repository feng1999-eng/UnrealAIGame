"""Import sampled rest meshes into the editable Blender file and export FBX."""
import gzip
import json
import tempfile
from pathlib import Path

with gzip.open(Path(tempfile.gettempdir()) / "CandySmash-geometry.json.gz") as src:
    geometries = json.load(src)

for name, data in geometries.items():
    layer = Layer(name)
    layer.verts = [(x,-z,y) for x,y,z in data["verts"]]
    layer.faces = data["faces"]
    layer.channels = data["channels"]
    if len(data["normals"]) == len(layer.verts):
        layer.normals = [(x,-z,y) for x,y,z in data["normals"]]
    for face in layer.faces:
        r,g,b = layer.channels[face[0]][2:5]
        layer.colors.append((round(r*255)<<16) | (round(g*255)<<8) | round(b*255))
    obj = layer.finish()
    if name != "Lollipop":
        obj.hide_set(True)
        obj.hide_render = True
