"""Match exported mesh nodes without editing the source scene."""
from collections import Counter
from functools import lru_cache
import hashlib
import json
import re


def edit_event(event):
    return str(event).lstrip("#").lower() in {
        "added","deleted","linkchanged","layerchanged","modelstructured","geometrychanged",
        "topologychanged","mappingchanged","modelotherevent","materialstructured",
        "materialotherevent","controllerstructured","controllerotherevent","namechanged","hidechanged"
    }


def stamp(value):
    raw=json.dumps(value,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
    return hashlib.sha256(raw).hexdigest()


def source_nodes(nodes,doc):
    """Match by exact unique name during this export, then track by Max node handle."""
    names=Counter(str(n.name) for n in nodes)
    exported=Counter(n.get("name") for n in doc["nodes"])
    matches={}
    for n in nodes:
        name=str(n.name)
        if not name or names[name]!=1 or exported[name]!=1: continue
        try:
            handle=int(n.inode.handle)
            layer=str(n.layer.name)
        except (AttributeError,TypeError,RuntimeError,ValueError):
            continue
        matches[name]={"handle":str(handle),"layer":layer}
    return matches


def index_scene(doc,stream,offset,report,collect=None):
    """Hash referenced content, independent of file offsets and table order."""
    nodes=doc["nodes"]
    parents={}
    for i,node in enumerate(nodes):
        for child in node.get("children",[]): parents[child]=i
    names=Counter(n.get("name") for n in nodes)
    sources=report.get("objects",{})
    sky=bool((report.get("processing") or {}).get("skyVertices"))
    @lru_cache(None)
    def block(index):
        view=doc["bufferViews"][index]
        stream.seek(offset+view.get("byteOffset",0))
        size=view["byteLength"]
        h=hashlib.sha256()
        while size:
            chunk=stream.read(min(size,1048576))
            if not chunk:raise ValueError("Truncated GLB buffer.")
            h.update(chunk);size-=len(chunk)
        return h.hexdigest()

    @lru_cache(None)
    def accessor(index):
        a=doc["accessors"][index]
        result=[a["componentType"],a["type"],a["count"],a.get("normalized",False)]
        if "bufferView" in a:
            view=doc["bufferViews"][a["bufferView"]]
            size={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a["componentType"]]
            dim={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT2":4,"MAT3":9,"MAT4":16}[a["type"]]
            width=size*dim
            start=a.get("byteOffset",0)
            stride=view.get("byteStride",width)
            count=a["count"]
            if start<0 or stride<width or count<1 or start+(count-1)*stride+width>view["byteLength"]:
                raise ValueError("Invalid GLB accessor bounds.")
            stream.seek(offset+view.get("byteOffset",0)+start)
            h=hashlib.sha256()
            while count:
                batch=min(count,max(1,1048576//stride))
                raw=stream.read((batch-1)*stride+width)
                if stride==width: h.update(raw)
                else:
                    for i in range(batch): h.update(raw[i*stride:i*stride+width])
                    if count>batch: stream.seek(stride-width,1)
                count-=batch
            result.append(h.hexdigest())
        if "sparse" in a:
            sparse=a["sparse"]
            result.append(sparse["count"])
            for k in ("indices","values"):
                part=sparse[k]
                result.append([block(part["bufferView"]),part.get("byteOffset",0),part.get("componentType")])
        return stamp(result)

    @lru_cache(None)
    def texture(i):
        tex=doc["textures"][i]
        source=tex.get("source")
        for extension in tex.get("extensions",{}).values():
            if isinstance(extension,dict) and "source" in extension:source=extension["source"]
        if source is None:return stamp(tex)
        image=doc["images"][source]
        sampler=doc["samplers"][tex["sampler"]] if "sampler" in tex else {}
        return stamp([sampler,image.get("mimeType"),block(image["bufferView"])])

    def resolve(obj,key=""):
        if isinstance(obj,list): return [resolve(v) for v in obj]
        if not isinstance(obj,dict): return obj
        value={k:resolve(v,k) for k,v in obj.items()}
        if key.lower().endswith("texture") and "index" in obj:
            value["index"]=texture(obj["index"])
        return value

    @lru_cache(None)
    def material(i):
        return stamp(resolve(doc["materials"][i])) if i is not None else None

    @lru_cache(None)
    def mesh(i):
        geometry=[]; finishes=[]
        for part in doc["meshes"][i]["primitives"]:
            attrs={k:accessor(v) for k,v in part["attributes"].items() if not (sky and k=="COLOR_0")}
            morph=[{k:accessor(v) for k,v in target.items()} for target in part.get("targets",[])]
            geometry.append([part.get("mode",4),attrs,accessor(part["indices"]) if "indices" in part else None,morph])
            finishes.append(material(part.get("material")))
        return stamp(geometry),stamp(finishes)

    rows=[]
    for i,n in enumerate(nodes):
        if "mesh" not in n: continue
        name=n.get("name","")
        source=sources.get(name,{}) if names[name]==1 else {}
        handle=source.get("handle","")
        identity="max:"+handle if isinstance(handle,str) and handle.isdecimal() else (
            "name:"+name if name and names[name]==1 else None)
        layer=source.get("layer")
        chain=[];seen=set();j=i
        while j is not None:
            if j in seen: raise ValueError("Circular node hierarchy.")
            seen.add(j);parent=nodes[j]
            chain.append(parent.get("matrix",[parent.get("translation",[0,0,0]),
                parent.get("rotation",[0,0,0,1]),parent.get("scale",[1,1,1])]))
            if not layer:
                match=re.match(r"^Layer_(.{1,80}?)__",parent.get("name",""),re.I)
                if match:layer=match[1].replace("_"," ")
                elif isinstance(parent.get("extras"),dict):layer=parent["extras"].get("layer")
            j=parents.get(j)
        geo,mat=mesh(n["mesh"])
        rows.append(dict(id=identity,node=i,name=name or "Unnamed",layer=layer if isinstance(layer,str) and layer else "Unassigned",
                         shape=geo,material=mat,transform=stamp(chain)))
    counts=Counter(r["id"] for r in rows)
    for r in rows:
        if counts[r["id"]]>1:r["id"]=None
    if collect:collect(accessor,block)
    return rows


def finish_bindings(doc,rows):
    """Identify a finish by its unambiguous, single-material Max owners.

    A Max animation handle can change between sessions. Use saved node handles
    instead, without writing GUIDs or custom attributes into an artist's file.
    Never infer a slot from the order of multi-material glTF primitives.
    """
    materials=doc.get("materials",[])
    names=Counter(m.get("name") for m in materials)
    owners={}
    for row in rows:
        if not (row["id"] or "").startswith("max:"): continue
        node=doc["nodes"][row["node"]]
        parts=doc["meshes"][node["mesh"]]["primitives"]
        slots={p.get("material") for p in parts}
        if len(slots)!=1 or None in slots: continue
        index=slots.pop()
        name=materials[index].get("name")
        if name and names[name]==1: owners.setdefault(name,[]).append(row["id"])
    return {name:stamp(sorted(ids)) for name,ids in owners.items()}


# These extensions leave core base color and metallic/roughness semantics intact.
# Their own parameters, images and transforms always stay in the signature.
PATCH_EXTENSIONS={"KHR_texture_transform","KHR_materials_clearcoat","KHR_materials_specular",
                  "KHR_materials_ior","KHR_materials_emissive_strength"}


def patch_factors(doc):
    """Extract only values which the live viewer can apply to an opaque PBR material."""
    factors={}
    names=Counter(m.get("name") for m in doc.get("materials",[]))
    for m in doc.get("materials",[]):
        name=m.get("name")
        if (not name or names[name]!=1 or m.get("alphaMode","OPAQUE")!="OPAQUE"
                or set(m.get("extensions",{}))-PATCH_EXTENSIONS): continue
        pbr=m.get("pbrMetallicRoughness",{})
        rgba=pbr.get("baseColorFactor",[1,1,1,1])
        if not isinstance(rgba,list) or len(rgba)!=4 or rgba[3]!=1: continue
        values=rgba[:3]+[pbr.get("metallicFactor",1),pbr.get("roughnessFactor",1)]
        if not all(type(n) in (int,float) and 0<=n<=1 for n in values): continue
        factors[name]=values
        for k in ("baseColorFactor","metallicFactor","roughnessFactor"):pbr.pop(k,None)
    return factors


def diff(before,after):
    a={r["id"]:r for r in before if r["id"]}
    b={r["id"]:r for r in after if r["id"]}
    changes=[]
    for key,row in b.items():
        old=a.get(key)
        kinds=["added"] if not old else [kind for field,kind in (
            ("transform","moved"),("shape","geometry"),("material","material"),
            ("layer","layer"),("name","renamed")) if old[field]!=row[field]]
        if kinds: changes.append(dict(node=row["node"],name=row["name"],kinds=kinds))
    for key,row in a.items():
        if key not in b:changes.append(dict(node=row["node"],name=row["name"],kinds=["removed"]))
    return changes


def layers(rows):
    groups={}
    for r in rows:groups.setdefault(r["layer"],[]).append(r["node"])
    return groups


def review(rows,previous,history,meta):
    changes=diff(previous,rows) if previous is not None else []
    added=sum(c["kinds"]==["added"] for c in changes)
    removed=sum(c["kinds"]==["removed"] for c in changes)
    entry=dict(revision=meta["revision"],updated=meta["updated"],added=added,removed=removed,
               modified=len(changes)-added-removed,bytes=meta["info"]["bytes"])
    return dict(layers=layers(rows),changes=changes,history=[entry,*history[:9]],
                unmatched=sum(not r["id"] for r in rows),handles=sum((r["id"] or "").startswith("max:") for r in rows))
