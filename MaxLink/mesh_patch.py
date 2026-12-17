"""Build small, geometry-only GLBs for an already loaded, compatible scene."""
import hashlib
import json
import os
import struct
from collections import defaultdict

from revisions import PATCH_EXTENSIONS, stamp

# Unchanged unlit lamps and transmission glass elsewhere in the building do
# not affect geometry. Their complete materials stay in the layout signature.
EXTENSIONS=PATCH_EXTENSIONS|{"KHR_materials_unlit","KHR_materials_transmission","KHR_materials_sheen"}

MAX_BYTES=16*1024*1024
MAX_MESHES=128
SEMANTICS={"POSITION","NORMAL","TANGENT","COLOR_0",*("TEXCOORD_"+str(i) for i in range(6))}
WIDTH={5121:1,5123:2,5125:4,5126:4}
LANES={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4}


def describe(doc,accessor,block):
    """Keep hierarchy, material assignments, metadata and all embedded images
    in the compatibility key. Ignore storage offsets and vertex counts only.
    Called while the revision index still has its accessor digests cached.
    """
    if (doc.get("animations") or doc.get("skins") or doc.get("extensions")
            or any(n.get("extensions") or n.get("weights") for n in doc["nodes"])):
        return None
    if any("sparse" in a or "extensions" in a or "bufferView" not in a for a in doc.get("accessors",[])):
        return None
    if any(v.get("extensions") for v in doc["bufferViews"]):return None
    layout=[]
    shapes=[]
    for mesh in doc["meshes"]:
        if mesh.get("extensions") or mesh.get("weights"):return None
        parts=[]
        fingerprints=[]
        for p in mesh["primitives"]:
            if p.get("extensions") or p.get("targets"):return None
            refs=dict(p["attributes"])
            if "indices" in p:refs["indices"]=p["indices"]
            def schema(i):
                a=doc["accessors"][i]
                return [a["componentType"],a["type"],a.get("normalized",False)]
            parts.append([p.get("mode",4),p.get("material"),p.get("extras"),
                          {key:schema(i) for key,i in refs.items()}])
            fingerprints.append({key:[accessor(i),doc["accessors"][i].get("min"),
                                      doc["accessors"][i].get("max")] for key,i in refs.items()})
        shapes.append(stamp(fingerprints))
        layout.append([mesh.get("name"),mesh.get("extras"),parts])
    images=[block(img["bufferView"]) for img in doc.get("images",[])]
    return dict(layout=stamp([layout,images]),shapes=shapes)


def signature(doc,index):
    # Called after extracting the independently patchable transforms and PBR values.
    if not index:return None
    stable={k:v for k,v in doc.items() if k not in ("buffers","bufferViews","accessors","meshes")}
    return stamp(["mesh-v1",stable,index["layout"]])


def build(file,doc,offset,shapes,previous,limit):
    if len(previous)!=len(shapes):return None
    changed=[i for i,value in enumerate(shapes) if value!=previous[i]]
    if not 0<len(changed)<=MAX_MESHES:return None
    owners=defaultdict(list)
    for i,n in enumerate(doc["nodes"]):
        if "mesh" in n:owners[n["mesh"]].append(i)
    budget=min(MAX_BYTES,limit*4//5)
    packet=dict(asset={"version":"2.0"},scene=0,scenes=[{"nodes":list(range(len(changed)))}],
                nodes=[],meshes=[],accessors=[],bufferViews=[])
    body=bytearray()
    bindings=[]
    copied={}
    with file.open("rb") as stream:
        def copy(index):
            if index in copied:return copied[index]
            a=doc["accessors"][index]
            v=doc["bufferViews"][a["bufferView"]]
            width=WIDTH[a["componentType"]]*LANES[a["type"]]
            stride=v.get("byteStride",width)
            count=a["count"]
            if stride<width or stride>252 or len(body)+width*count>budget:
                raise ValueError("Ineligible geometry stream")
            stream.seek(offset+v.get("byteOffset",0)+a.get("byteOffset",0))
            start=len(body)
            # Gather just this accessor, even if it shares a buffer with other objects.
            while count:
                rows=min(count,max(1,1048576//stride))
                raw=stream.read((rows-1)*stride+width)
                if len(raw)!=(rows-1)*stride+width:raise ValueError("Short geometry stream")
                if stride==width:body.extend(raw)
                else:
                    packed=bytearray(rows*width)
                    for j in range(width):packed[j::width]=raw[j::stride]
                    body.extend(packed)
                    stream.seek(stride-width,1)
                count-=rows
            k=len(copied)
            copied[index]=k
            packet["bufferViews"].append(dict(buffer=0,byteOffset=start,byteLength=len(body)-start))
            body.extend(bytes(-len(body)%4))
            out={key:a[key] for key in ("componentType","type","normalized","count","min","max") if key in a}
            packet["accessors"].append(dict(out,bufferView=k))
            return k

        for slot,i in enumerate(changed):
            parts=doc["meshes"][i]["primitives"]
            if len(parts)!=1 or not owners[i]:return None
            p=parts[0]
            attrs=p["attributes"]
            if p.get("mode",4)!=4 or "POSITION" not in attrs or not set(attrs)<=SEMANTICS:return None
            positions=doc["accessors"][attrs["POSITION"]]
            count=positions["count"]
            if positions["componentType"]!=5126 or positions["type"]!="VEC3":return None
            if any(doc["accessors"][a]["count"]!=count for a in attrs.values()):return None
            prim=dict(attributes={key:copy(a) for key,a in attrs.items()})
            elements=count
            if "indices" in p:
                idx=doc["accessors"][p["indices"]]
                if idx["type"]!="SCALAR" or idx["componentType"] not in (5121,5123,5125):return None
                elements=idx["count"]
                prim["indices"]=copy(p["indices"])
            if elements%3:return None
            packet["meshes"].append(dict(primitives=[prim]))
            packet["nodes"].append(dict(mesh=slot,name="Update_"+str(slot)))
            bindings.append(dict(nodes=owners[i],vertices=count,triangles=elements//3))
    packet["buffers"]=[dict(byteLength=len(body))]
    header=json.dumps(packet,separators=(",",":"),allow_nan=False).encode()
    header+=b" "*(-len(header)%4)
    size=len(body)+len(header)+28
    if size>budget:return None
    raw=struct.pack("<4sIII4s",b"glTF",2,size,len(header),b"JSON")+header
    raw+=struct.pack("<I4s",len(body),b"BIN\0")+body
    return raw,dict(file=hashlib.sha256(raw).hexdigest()+".mesh.glb",bytes=size,meshes=bindings)


def stage(file,site,doc,offset,index,previous,limit):
    try:
        result=build(file,doc,offset,index["shapes"],previous,limit)
        if not result:return None
        raw,meta=result
        temp=file.with_name("geometry.glb")
        temp.write_bytes(raw)
        os.replace(temp,site/meta["file"])
        return meta
    except (KeyError,ValueError,TypeError,IndexError,OSError,OverflowError):
        # A packet is an optimization. The verified complete file is authoritative.
        return None
