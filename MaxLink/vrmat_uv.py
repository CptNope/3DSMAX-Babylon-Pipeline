"""Restore a V-Ray bitmap's tiling in a GLB without editing geometry or images."""
import argparse
import json
import math
from pathlib import Path
import struct
from xml.etree import ElementTree as ET

EXT = "KHR_texture_transform"


def read_mapping(path, texture):
    """Follow the named texture to its own UVW generator. Never assume slot order."""
    root = ET.parse(path)
    def plugin(url, kind):
        matches = [a for a in root.iter("Asset") if a.get("url") == url and a.get("type") == kind]
        if len(matches) != 1:
            raise ValueError(f"Expected one {kind} asset named {url}")
        return matches[0].find("./plugin/vrayplugin")

    def param(obj, name, default=None):
        node = obj.find(f"./parameters/parameter[@name='{name}']/value")
        return node.text.strip() if node is not None and node.text else default

    tex = plugin(texture, "texture")
    ref = param(tex, "uvwgen")
    if not ref:
        raise ValueError("Choose a texture with a UVW generator")
    gen = plugin(ref, "UVW")
    if gen.get("name") != "UVWGenChannel" or param(gen, "uvw_channel") != "1":
        raise ValueError("Expected UVWGenChannel on Max map channel 1")
    for axis in ("u", "v"):
        if param(gen, "crop_"+axis, "0") != "0" or param(gen, "wrap_"+axis, "1") != "1":
            raise ValueError("Cropped or mirrored maps need a surface bake")
    vectors = gen.findall("./parameters/parameter[@name='uvw_transform']/value/vector")
    rows = [[float(v.findtext(k, "nan")) for k in "xyz"] for v in vectors]
    if len(rows) != 4 or not all(math.isfinite(n) for row in rows for n in row):
        raise ValueError("Invalid UVW matrix")
    u, v = rows[0][0], rows[1][1]
    x, y, z = rows[3]
    if rows != [[u,0,0],[0,v,0],[0,0,1],[x,y,0]] or not (0 < u <= 1024 and 0 < v <= 1024):
        raise ValueError("Only positive, axis-aligned UV repeats are supported")
    # Conjugate by glTF's flipped V axis. Keep offsets per slot, never per image.
    return {"scale": [u,v], "offset": [x,1-v-y]}


def apply_mapping(doc, material, transform):
    matches = [i for i,m in enumerate(doc["materials"]) if m.get("name") == material]
    if len(matches) != 1:
        raise ValueError("Select a unique GLB material name")
    index = matches[0]
    slot = doc["materials"][index].get("pbrMetallicRoughness", {}).get("baseColorTexture")
    if not slot or slot.get("texCoord", 0) != 0 or EXT in slot.get("extensions", {}):
        raise ValueError("Expected an untransformed base-color texture on UV0")
    uses = [p for mesh in doc["meshes"] for p in mesh["primitives"] if p.get("material") == index]
    if not uses or any("TEXCOORD_0" not in p["attributes"] for p in uses):
        raise ValueError("Missing UVs on the selected material")
    sampler = doc["textures"][slot["index"]].get("sampler")
    if sampler is not None and any(doc["samplers"][sampler].get(a,10497)!=10497 for a in ("wrapS","wrapT")):
        raise ValueError("Expected repeat wrapping on both axes")
    slot.setdefault("extensions", {})[EXT] = transform
    if EXT not in doc.setdefault("extensionsUsed", []):
        doc["extensionsUsed"].append(EXT)


def restore(source, destination, vrmat, texture, material):
    transform = read_mapping(vrmat, texture)
    with source.open("rb") as f:
        magic, version, total, count, kind = struct.unpack("<4sIII4s", f.read(20))
        if (magic,version,kind)!=(b"glTF",2,b"JSON") or total!=source.stat().st_size or count>total-28:
            raise ValueError("Expected a complete binary glTF 2.0 model")
        doc = json.loads(f.read(count))
        apply_mapping(doc, material, transform)
        encoded = json.dumps(doc,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()
        encoded += b" " * (-len(encoded)%4)
        with destination.open("xb") as out:
            out.write(struct.pack("<4sIII4s",magic,version,total-count+len(encoded),len(encoded),kind))
            out.write(encoded)
            while block := f.read(1024*1024):
                out.write(block)
    return transform


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    p.add_argument("--vrmat",type=Path,required=True)
    p.add_argument("--texture",required=True,help="Exact texture asset URL in the .vrmat")
    p.add_argument("--material",required=True,help="Unique material name in the GLB")
    print(restore(**vars(p.parse_args())))
