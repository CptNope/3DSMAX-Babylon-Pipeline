"""Max-side adapters. Everything that touches the renderer runs only on explicit request."""
import json
from pathlib import Path
import subprocess
import tempfile


def profile(rt,nodes):
    """Read simple VRayMtl parameters. Preserve exporter output when uncertain."""
    seen=set()
    rows=[]
    def visit(mat):
        if mat is None: return
        key=rt.getHandleByAnim(mat)
        if key in seen: return
        seen.add(key)
        if str(rt.classOf(mat)).lower()=="vraymtl":
            row={"name":str(mat.name)}
            rows.append(row)
            try:
                if any(rt.getSubTexmap(mat,i) is not None for i in range(1,rt.getNumSubTexmaps(mat)+1)):
                    row["skip"]="map connected"
                elif max(mat.refraction.r,mat.refraction.g,mat.refraction.b)>0:
                    row["skip"]="refractive"
                else:
                    c=mat.diffuse
                    rgb=[float(v)/255 for v in (c.r,c.g,c.b)]
                    gloss=float(mat.reflection_glossiness)
                    metal=float(mat.metalness)
                    if not all(0<=x<=1 for x in rgb+[gloss,metal]):
                        row["skip"]="out-of-range scalar"
                    else:
                        row.update(linearRGB=rgb,glossiness=gloss,metalness=metal,
                                   useRoughness=bool(mat.brdf_useRoughness))
            except Exception:
                row["skip"]="unsupported VRayMtl parameters"
        for i in range(1,rt.getNumSubMtls(mat)+1):
            visit(rt.getSubMtl(mat,i))
    for n in nodes:
        visit(getattr(n,"material",None))
    return rows


def bake_selection(rt,root):
    """Bake only selected geometry to a new directory. Never clear an artist's queue."""
    nodes=list(rt.selection)
    if not nodes or any(rt.superClassOf(n)!=rt.GeometryClass for n in nodes):
        raise ValueError("Select only opaque geometry with non-overlapping UV channel 1.")
    labels=[str(n.name) for n in nodes]
    if len(set(labels))!=len(labels) or any(not name.strip() for name in labels):
        raise ValueError("Give each bake target a unique name.")
    if "vray" not in str(rt.classOf(rt.renderers.current)).replace("_","").replace("-","").lower():
        raise ValueError("Choose V-Ray in Render Setup first.")
    api=rt.BakeToTexture
    if len(api.getAllMaps()): raise ValueError("Existing bake queue left intact. Use a separate scene copy.")
    out=root/"state"/"bakes"
    out.mkdir(exist_ok=True,parents=True)
    dest=Path(tempfile.mkdtemp(prefix="selection-",dir=out))
    old_path=api.outputPath
    created=[]
    records=[]
    try:
        api.outputPath=str(dest)+"\\"
        class_id=rt.VRayCompleteMap.classID
        for index,node in enumerate(nodes):
            entry=api.addMapByClassID(node,class_id)
            if entry is None: raise RuntimeError("VRayCompleteMap is unavailable in this renderer.")
            created.append(entry.id)
            if not api.setOutputTo(node,rt.Name("FilesOnly")):
                raise RuntimeError("Could not set Files Only. Bake canceled.")
            entry.fileType="png"
            entry.fileName=f"complete_{index:04d}"
            entry.uvChannel=1
            entry.imageWidth=entry.imageHeight=1024
            entry.edgePadding=8
            entry.renderable=True
            records.append(dict(node=labels[index],file=f"complete_{index:04d}.png",uv=0))
        if not api.bakeableMapsAreValid() or not api.bake():
            raise RuntimeError("Bake failed or canceled. Check V-Ray, enabled maps and UVs.")
        for record in records:
            if not (dest/record["file"]).is_file():
                raise RuntimeError(f"Check generated filenames in {dest}. No preview replaced.")
        manifest=dest/"bakes.json"
        manifest.write_text(json.dumps(records),encoding="utf8")
        return manifest
    finally:
        try:
            for map_id in reversed(created):
                api.deleteMapById(map_id)
        finally:
            api.outputPath=old_path


def process_export(rt,root,source,selected,convert,sky,bakes):
    """Node runs as a child process on the staged GLB, never inside the Max scene."""
    out=source.with_name("processed.glb")
    args=["node",str(root/"process.mjs"),str(source),str(out)]
    if convert:
        profile_path=source.with_name("profile.json")
        profile_path.write_text(json.dumps(profile(rt,rt.selection if selected else rt.objects)),encoding="utf8")
        args.extend(["--materials",str(profile_path)])
    if sky: args.append("--sky")
    if bakes: args.extend(["--bakes",str(bakes)])
    proc=subprocess.run(args,cwd=root,capture_output=True,encoding="utf-8",errors="replace",
                        creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    if proc.returncode:
        raise RuntimeError("Processing failed. "+proc.stderr[-600:])
    return out,json.loads(proc.stdout)
