"""Plan and render V-Ray component maps. Importing this file does not touch Max."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import subprocess
import tempfile


ELEMENTS={"baseColor":"VRayDiffuseFilterMap","glossiness":"VRayMtlReflectGlossinessBake",
          "metalness":"VRayMetalnessMap"}
SLOTS={"baseColor":"diffuse","glossiness":"reflectionGlossiness","metalness":"metalness"}


def _active(mat,slot):
    key="texmap_"+slot
    tex=getattr(mat,key,None)
    if tex is None or not getattr(mat,key+"_on",True): return None
    if getattr(mat,key+"_multiplier",100)==0: return None
    return tex


def _needs_render(rt,mat,slot,tex):
    if str(rt.classOf(tex)).lower() not in ("bitmaptexture","vraybitmap","vrayhdri"): return True
    if getattr(mat,"texmap_"+slot+"_multiplier",100)!=100: return True
    path=Path(str(getattr(tex,"HDRIMapName",None) or getattr(tex,"fileName","")))
    if path.suffix.lower() not in (".png",".jpg",".jpeg"): return True
    coords=getattr(tex,"coords",None) or getattr(tex,"coordinates",None)
    return (coords is None or getattr(coords,"mapChannel",1)!=1 or getattr(coords,"realWorldScale",False)
            or getattr(tex,"apply",False) or getattr(coords,"UVW_Type",0)!=0
            or any(not getattr(coords,k,True) for k in ("U_Tile","V_Tile"))
            or any(getattr(coords,k,0)!=0 for k in ("mappingType","mapping","U_Offset","V_Offset","U_Angle","V_Angle","W_Angle"))
            or any(getattr(coords,k,False) for k in ("U_Mirror","V_Mirror","noise_on"))
            or any(not float(getattr(coords,k,1)).is_integer() for k in ("U_Tiling","V_Tiling")))


def candidates(rt,nodes,profiles,size=1024,encoding="raw"):
    """Select only named single-material opaque objects. No bitmap copies or queue edits."""
    if size not in (512,1024,2048) or encoding not in ("raw","gamma22","srgb"):
        raise ValueError("Unsupported bake settings.")
    renderer=str(rt.classOf(rt.renderers.current)).lower().replace("_","").replace("-","")
    if "vray" not in renderer: raise ValueError("Choose V-Ray in Render Setup first.")
    by_name={r["name"]:r for r in profiles}
    names=Counter(r["name"].strip().casefold() for r in profiles)
    labels=Counter(str(n.name) for n in nodes)
    jobs=[]
    notes=[]
    for node in nodes:
        if rt.superClassOf(node)!=rt.GeometryClass: continue
        label=str(node.name)
        mat=getattr(node,"material",None)
        if mat is None: continue
        def note(text): notes.append(label+" • "+text)
        if str(rt.classOf(mat)).lower()!="vraymtl":
            note("review layered or non-VRayMtl material manually")
            continue
        name=str(mat.name)
        row=by_name.get(name)
        if not label.strip() or labels[label]!=1 or not name.strip() or names[name.strip().casefold()]!=1 or not row:
            note("use unique object and material names")
            continue
        if row.get("skip") or row.get("glass"):
            note(row.get("skip") or "keep refractive glass separate")
            continue
        try:
            active={k:t for k,slot in SLOTS.items() if (t:=_active(mat,slot)) is not None}
            needed={k for k,t in active.items() if _needs_render(rt,mat,SLOTS[k],t)}
        except Exception:
            note("could not read material slots")
            continue
        for role,why in row.get("blocked",{}).items():
            if role in ("normal","emissive") and why!="bitmap recovery is off":
                note(role+" needs a separate map • "+why)
        surface={"metalness","glossiness"}
        if needed & surface:
            # Both channels share one texture. Include the mapped companion in the bake.
            needed.update(surface & active.keys())
            if "gpu" in renderer or "rt" in renderer:
                needed-=surface
                note("use V-Ray CPU for glossiness or metalness")
        for role in sorted(needed):
            if getattr(rt,ELEMENTS[role],None) is None:
                note(ELEMENTS[role]+" unavailable")
                if role in surface: needed-=surface
                else: needed.discard(role)
        if not needed: continue
        files={k:f"surface_{len(jobs):04d}_{k}.png" for k in sorted(needed)}
        jobs.append(dict(node=label,material=name,size=size,uv=0,maps=files,dataEncoding=encoding,
                         metalness=row["metalness"],roughness=row["glossiness"] if row["useRoughness"]
                         else 1-row["glossiness"]))
    return jobs,notes


def preflight(root,source,jobs):
    path=source.parent/"proposed.json"
    path.write_text(json.dumps(dict(version=1,targets=jobs),allow_nan=False),encoding="utf8")
    proc=subprocess.run(["node",str(root/"process.mjs"),str(source),"--check-bakes",str(path)],
                        cwd=root,capture_output=True,encoding="utf8",errors="replace",
                        creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    if proc.returncode: raise RuntimeError("Bake preflight failed. "+proc.stderr[-650:])
    return json.loads(proc.stdout)


def describe(ready,notes):
    count=sum(len(r["maps"]) for r in ready)
    pixels=sum(r["size"]**2*len(r["maps"]) for r in ready)
    lines=[f"{len(ready)} objects • {count} maps • {pixels/1e6:.1f} MP"]
    for r in ready:
        lines.append(f"{r['node']} / {r['material']} • "+", ".join(r["maps"]))
    if notes: lines+=["","Review"]+notes
    return "\n".join(lines)


def render(rt,root,source,nodes,checked):
    """Only called after preflight and confirmation. A canceled bake never updates the inbox."""
    jobs=checked["ready"]
    if not jobs: raise ValueError("No eligible targets.")
    with source.open("rb") as f:
        digest=hashlib.sha256()
        for chunk in iter(lambda:f.read(1048576),b""): digest.update(chunk)
    if digest.hexdigest()!=checked["sourceHash"]: raise ValueError("Export changed. Plan again.")
    api=rt.BakeToTexture
    if len(api.getAllMaps()): raise ValueError("Existing bake queue left intact. Use a scene copy with an empty queue.")
    lookup={str(n.name):n for n in nodes}
    folder=root/"state"/"bakes"
    folder.mkdir(exist_ok=True,parents=True)
    dest=Path(tempfile.mkdtemp(prefix="surface-",dir=folder))
    old_path=api.outputPath
    created=[]
    try:
        api.outputPath=str(dest)+"\\"
        for row in jobs:
            node=lookup[row["node"]]
            if str(node.material.name)!=row["material"]: raise ValueError("Material changed. Plan again.")
            for role,filename in row["maps"].items():
                element=ELEMENTS[role]
                entry=api.addMapByClassID(node,getattr(rt,element).classID)
                if entry is None: raise RuntimeError(element+" unavailable. Check V-Ray CPU support.")
                created.append(entry.id)
                if not api.setOutputTo(node,rt.Name("FilesOnly")):
                    raise RuntimeError("Files Only unavailable. Bake canceled.")
                entry.fileType="png"
                entry.fileName=Path(filename).stem
                entry.uvChannel=1
                entry.UDIMEnabled=False
                entry.imageWidth=entry.imageHeight=row["size"]
                entry.edgePadding=8
                entry.renderable=True
                if entry.frozen: raise RuntimeError(element+" unsupported. Check the active renderer.")
        if not api.bakeableMapsAreValid() or not api.bake():
            raise RuntimeError("Bake failed or canceled. Check renderer, maps and UVs.")
        for row in jobs:
            for filename in row["maps"].values():
                path=dest/filename
                if path.is_symlink() or not path.is_file() or path.stat().st_size<24:
                    raise RuntimeError("Missing or incomplete map. Check output in "+str(dest))
        manifest=dest/"surface.json"
        manifest.write_text(json.dumps(dict(version=1,sourceHash=checked["sourceHash"],targets=jobs),
                                       allow_nan=False,indent=2),encoding="utf8")
        return manifest
    finally:
        failed=[]
        try:
            for map_id in reversed(created):
                try: api.deleteMapById(map_id)
                except Exception: failed.append(map_id)
        finally:
            api.outputPath=old_path
        if failed: raise RuntimeError("Check Bake to Texture. Unable to remove MaxLink entries "+str(failed))
