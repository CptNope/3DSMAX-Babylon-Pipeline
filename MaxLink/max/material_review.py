"""Read-only checks. No renderer, UI or pymxs import needed for the test runner."""
from collections import defaultdict
from pathlib import Path
import json, struct

def scan(rt,nodes):
    """Collect leaf V-Ray material names and direct bitmap hookups for comparison."""
    seen=set()
    issues=[]
    sources=[]
    if not nodes: raise ValueError("Choose geometry to export first.")

    def maps(owner, parent, visited, direct=False):
        found=False
        for i in range(1,rt.getNumSubTexmaps(owner)+1):
            tex=rt.getSubTexmap(owner,i)
            if tex is None: continue
            key=rt.getHandleByAnim(tex)
            if key in visited: continue
            visited.add(key)
            cls=str(rt.classOf(tex))
            if cls.lower() in ("bitmaptexture","vraybitmap","vrayhdri"):
                # A reference may be disabled, resolved through search paths or tiled.
                # Do not publish paths or infer missing assets from os.path.exists.
                if direct: found=True
            else:
                issues.append(f"{parent} • check or bake {cls} texture")
                maps(tex,parent,visited)
        return found

    def material(mat):
        if mat is None: return
        key=rt.getHandleByAnim(mat)
        if key in seen: return
        seen.add(key)
        cls=str(rt.classOf(mat))
        if any(word in cls.lower() for word in ("blend","shellac","2sided","lightmtl","displac","override","flake","carpaint","wrapper")):
            issues.append(f"{mat.name} • {cls} may need baking")
        bitmap=maps(mat,mat.name,set(),True)
        if cls.lower()=="vraymtl":
            sources.append(dict(name=str(mat.name),bitmap=bitmap))
        for i in range(1,rt.getNumSubMtls(mat)+1):
            material(rt.getSubMtl(mat,i))

    for node in nodes:
        cls=str(rt.classOf(node))
        if any(word in cls.lower() for word in ("proxy","forest","railclone","scatter","vraylight","vraysun")):
            issues.append(f"{node.name} • check {cls} in the export")
        try: material(getattr(node,"material",None))
        except Exception: issues.append(f"{node.name} • material scan incomplete")
    return sources,list(dict.fromkeys(issues))

def glb_header(path):
    with Path(path).open("rb") as f:
        magic,version,size,length,kind=struct.unpack("<4sIII4s",f.read(20))
        if magic!=b"glTF" or version!=2 or size!=Path(path).stat().st_size or kind!=b"JSON" or length>size-20:
            raise ValueError("Expected a complete binary glTF 2.0 file.")
        return json.loads(f.read(length))

def texture_refs(tree):
    if isinstance(tree,dict):
        for key,value in tree.items():
            if key=="extras": continue
            if key.endswith("Texture") and isinstance(value,dict) and "index" in value:
                yield value
            else:
                yield from texture_refs(value)

def compare(sources,doc,baked=()):
    """Match by unique material name. Flags are review hints, not render comparisons."""
    names=defaultdict(list)
    target=defaultdict(list)
    used=defaultdict(list)
    issues=[]
    for src in sources: names[src["name"].strip().casefold()].append(src)
    for mesh in doc.get("meshes",[]):
        for primitive in mesh.get("primitives",[]):
            if "material" in primitive:
                used[primitive["material"]].append(primitive.get("attributes",{}))
    for index,mat in enumerate(doc.get("materials",[])):
        if index not in used: continue
        label=mat.get("name") or f"Material {index}"
        target[label.strip().casefold()].append(mat)
        for ref in texture_refs(mat):
            if ref["index"] not in range(len(doc.get("textures",[]))):
                issues.append(f"{label} • invalid GLB texture reference")
                continue
            uv=ref.get("extensions",{}).get("KHR_texture_transform",{}).get("texCoord",ref.get("texCoord",0))
            if any(f"TEXCOORD_{uv}" not in attrs for attrs in used[index]):
                issues.append(f"{label} • a mesh is missing UV channel {uv} in the GLB")
    # A successful component bake gives its material an instance-specific name.
    aliases={r["material"].strip().casefold() for r in baked
             if (r["material"]+" • "+r["node"]).strip().casefold() in target}
    for key,group in names.items():
        label=group[0]["name"]
        if not target[key] and key in aliases and len(group)==1: continue
        if not target[key]:
            issues.append(f"{label} • no assigned GLB material with the same name. Check renaming, merging or omission.")
        elif len(group)!=1 or len(target[key])!=1 or not key:
            issues.append(f"{label} • ambiguous material name. Use unique names for comparison.")
        elif group[0]["bitmap"] and not any(texture_refs(target[key][0])):
            issues.append(f"{label} • bitmap in Max but no texture slot in the GLB. Check enabled maps and baking.")
    return list(dict.fromkeys(issues))
