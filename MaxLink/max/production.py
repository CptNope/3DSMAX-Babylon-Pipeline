"""Max-side adapters. Everything that touches the renderer runs only on explicit request."""
import json
import re
from pathlib import Path
import subprocess
import shutil
import tempfile


def _first(obj,*names,default=None):
    for key in names:
        try:
            value=getattr(obj,key,None)
            if value is not None: return value
        except Exception:
            continue
    return default


def _rgb(c):
    return [float(x)/255 for x in (c.r,c.g,c.b)]


def _bitmap(rt,tex,folder,files):
    """Copy a supported direct source into the private staging folder under a neutral name."""
    kind=str(rt.classOf(tex)).lower()
    if kind not in ("bitmaptexture","vraybitmap","vrayhdri"):
        raise ValueError("bake the "+kind+" map")
    if folder is None: raise ValueError("bitmap recovery is off")
    coords=_first(tex,"coords","coordinates")
    if coords is None or _first(coords,"mapChannel")!=1:
        raise ValueError("confirm UV channel manually")
    if (_first(coords,"UVW_Type",default=0)!=0 or _first(coords,"realWorldScale",default=False) or _first(tex,"apply",default=False)
        or any(_first(coords,k,default=False) for k in ("U_Mirror","V_Mirror","noise_on"))
        or any(not _first(coords,k,default=True) for k in ("U_Tile","V_Tile"))
        or any(_first(coords,k,default=0)!=0 for k in ("U_Angle","V_Angle","W_Angle"))
        or _first(coords,"mappingType",default=0)!=0 or _first(coords,"mapping",default=0)!=0):
        raise ValueError("bake nonstandard UV mapping or crop")
    tile=[float(_first(coords,k,default=1)) for k in ("U_Tiling","V_Tiling")]
    if not all(0<v<=1024 for v in tile):
        raise ValueError("check zero, mirrored or excessive tiling")
    u,v=[float(_first(coords,k,default=0)) for k in ("U_Offset","V_Offset")]
    if not all(abs(n)<=1024 for n in (u,v)): raise ValueError("check UV offsets")
    # Match vrmat_uv.py. A vertical flip precedes and follows Max's UV transform.
    # Whole repeat shifts are equivalent for the tiled sources allowed above.
    offset=[u,1-tile[1]-v]
    path=Path(str(_first(tex,"HDRIMapName","fileName",default="")))
    if not path.is_absolute() or path.suffix.lower() not in (".png",".jpg",".jpeg"):
        raise ValueError("use an absolute PNG or JPEG source")
    if path not in files:
        try:
            if path.is_symlink() or not path.is_file() or path.stat().st_size>64*1024*1024:
                raise ValueError("check linked, missing or oversized bitmap")
            filename=f"map-{len(files):04d}"+path.suffix.lower()
            with path.open("rb") as src, (folder/filename).open("xb") as dst:
                shutil.copyfileobj(src,dst)
            files[path]=filename
        except OSError:
            raise ValueError("bitmap unavailable") from None
    entry=dict(file=files[path],uv=0,tile=tile)
    if any(not x.is_integer() for x in offset):entry["offset"]=offset
    return entry


def _normal(rt,wrapper,folder,files,amount):
    # Max tangent normals use -Y. glTF uses +Y. Honor an artist's existing flip.
    if (not _first(wrapper,"map1on","normal_map_on",default=True)
        or _first(wrapper,"method","map_type",default=0)!=0
        or _first(wrapper,"map_channel",default=1)!=1
        or _first(wrapper,"swap_rg","swap_red_green",default=False)
        or _first(wrapper,"flipred","flip_red",default=False)
        or (_first(wrapper,"bump_map") is not None and _first(wrapper,"map2on","bump_map_on",default=True))):
        raise ValueError("bake the combined or non-tangent normal map")
    strength=float(_first(wrapper,"mult_spin","normal_map_multiplier",default=1))
    if not 0<=strength<=10: raise ValueError("check normal strength")
    source=_first(wrapper,"normal_map")
    if source is None: raise ValueError("missing normal bitmap")
    entry=_bitmap(rt,source,folder,files)
    entry.update(scale=amount*strength/100,flipY=not bool(_first(wrapper,"flipgreen","flip_green",default=False)))
    return entry


def _channels(rt,mat,connected,row,folder,files):
    maps,blocked={},{}
    gloss="roughness" if row["useRoughness"] else "glossiness"
    slots={"diffuse":"baseColor","reflectionGlossiness":gloss,"metalness":"metalness",
           "bump":"height","self_illumination":"emissive","selfIllumination":"emissive",
           "reflection":"specularColor","coat_amount":"coatAmount","coat_glossiness":"coatGlossiness",
           "sheen_color":"sheenColor","sheen_roughness":"sheenRoughness","sheen_glossiness":"sheenGlossiness"}
    for name,role in slots.items():
        prop="texmap_"+name
        tex=_first(mat,prop)
        if tex is None: continue
        connected.discard(rt.getHandleByAnim(tex))
        if not _first(mat,prop+"_on",default=True) or role in maps: continue
        amount=_first(mat,prop+"_multiplier")
        if amount==0: continue
        group={"height":"normal","metalness":"surface",gloss:"surface",
               "coatAmount":"coat","coatGlossiness":"coat","sheenColor":"sheen",
               "sheenGlossiness":"sheen","sheenRoughness":"sheen"}.get(role,role)
        try:
            if group=="sheen":
                if "sheen" not in row: raise ValueError("review fabric sheen amount, color and roughness")
                if role!="sheenColor" and ("sheenGlossiness" in maps or "sheenRoughness" in maps):
                    raise ValueError("choose sheen roughness or glossiness")
            if role=="specularColor" and "specular" not in row:
                raise ValueError("review metal or non-Fresnel reflection map")
            if group=="coat" and "coat" not in row:
                raise ValueError("review coat amount and gloss")
            if amount is None or (role!="height" and amount!=100) or not 0<amount<=100:
                raise ValueError("check map amount")
            if role=="height" and str(rt.classOf(tex)).lower() in ("normal_bump","normalbump","vraynormalmap"):
                maps["normal"]=_normal(rt,tex,folder,files,float(amount))
                continue
            entry=_bitmap(rt,tex,folder,files)
            if role=="baseColor":
                # Only a successfully staged diffuse map can supply a hint. Never
                # forward the source filename, folder, arbitrary words or numbers.
                stem=Path(str(_first(tex,"HDRIMapName","fileName",default=""))).stem
                tokens=re.findall("[a-z]+",re.sub("([a-z])([A-Z])",r"\1 \2",stem).lower())
                allowed=set("oak veneer wood timber floor flooring boards planks parquet smoked honey walnut "
                            "linen fabric upholstery teal indigo navy cocoa marble limestone concrete terrazzo "
                            "brick grass turf dry white red grey gray rose dark glass metal leather".split())
                hint=" ".join(dict.fromkeys(t for t in tokens if t in allowed))
                if hint: row["catalogHint"]=hint
            if role=="height": entry["scale"]=float(amount)/100
            maps[role]=entry
        except ValueError as e:
            blocked[group]=str(e)
    # Shared textures can also appear in unsupported slots.
    for param in ("opacity","refraction","displacement","refractionGlossiness",
                  "refractionIOR","reflectionIOR","coat_color","coat_bump","sheen_amount"):
        prop="texmap_"+param
        tex=_first(mat,prop)
        if tex is None: continue
        if _first(mat,prop+"_on",default=True) and _first(mat,prop+"_multiplier",default=100)!=0:
            row["skip"]="check "+param+" map or bake"
            return
        connected.discard(rt.getHandleByAnim(tex))
    if connected:
        row["skip"]="unsupported map connection • check opacity, displacement or layered shading"
    if maps: row["maps"]=maps
    if blocked: row["blocked"]=blocked


def profile(rt,nodes,folder=None):
    """Read leaf materials. Stage maps only on explicit request and never change a Max node."""
    seen=set()
    files={}
    rows=[]
    def visit(mat):
        if mat is None: return
        key=rt.getHandleByAnim(mat)
        if key in seen: return
        seen.add(key)
        if str(rt.classOf(mat)).lower()=="vraymtl":
            row={"name":str(mat.name)}
            rows.append(row)
            connected=set()
            try:
                for i in range(1,rt.getNumSubTexmaps(mat)+1):
                    tex=rt.getSubTexmap(mat,i)
                    if tex is not None: connected.add(rt.getHandleByAnim(tex))
                _surface(mat,row)
                if connected and not row.get("skip"):
                    _channels(rt,mat,connected,row,folder,files)
                json.dumps(row,allow_nan=False)
            except Exception:
                row.clear()
                row.update(name=str(mat.name),skip="map connected" if connected else "unsupported VRayMtl parameters")
        for i in range(1,rt.getNumSubMtls(mat)+1):
            visit(rt.getSubMtl(mat,i))
    for n in nodes:
        visit(getattr(n,"material",None))
    return rows


def _surface(mat,row):
    rgb=_rgb(mat.diffuse)
    refract=_rgb(mat.refraction)
    gloss=float(mat.reflection_glossiness)
    metal=float(_first(mat,"reflection_metalness","metalness"))
    rough=bool(mat.brdf_useRoughness)
    if not all(0<=x<=1 for x in rgb+refract+[gloss,metal]):
        row["skip"]="out-of-range scalar"
        return
    row.update(linearRGB=rgb,glossiness=gloss,metalness=metal,useRoughness=rough)
    glass=max(refract)>0
    ior=_first(mat,"refraction_ior") if glass or _first(mat,"reflection_lockIOR") else _first(mat,"reflection_ior")
    notes=[]
    if ior is not None and 1<=ior<=3: row["ior"]=float(ior)
    if glass:
        transmission=max(refract)
        fog=_first(mat,"refraction_fogColor")
        if metal or "ior" not in row or (fog is not None and min(_rgb(fog))<.999):
            row["skip"]="check metallic, tinted volume or unsupported glass IOR"
            return
        # Refraction glossiness is separate from the reflection roughness switch.
        blur=1-float(_first(mat,"refraction_glossiness",default=1))
        if not 0<=blur<=1: raise ValueError()
        row["glass"]=dict(tint=[x/transmission for x in refract],transmission=transmission,
                          roughness=max(blur,gloss if rough else 1-gloss))
    reflection=_first(mat,"reflection")
    if reflection is not None and metal<1:
        if _first(mat,"reflection_fresnel",default=True):
            specular=_rgb(reflection)
            if all(0<=v<=1 for v in specular): row["specular"]=specular
        else:
            notes.append("non-Fresnel reflection needs a reference check")
    coat=_first(mat,"coat_amount","coatAmount",default=0)
    # A fully weighted mask replaces even a zero constant.
    if coat or (_first(mat,"texmap_coat_amount") is not None and
                _first(mat,"texmap_coat_amount_on",default=True) and
                _first(mat,"texmap_coat_amount_multiplier")==100):
        smooth=_first(mat,"coat_glossiness","coatGlossiness")
        if smooth is not None and 0<=smooth<=1 and 0<=coat<=1:
            row["coat"]=dict(amount=float(coat),roughness=1-float(smooth))
        else: notes.append("review clearcoat amount and gloss")
    # A color bitmap at full weight replaces the swatch but still uses
    # the artist's fibre amount. Blocked recovery suppresses the whole lobe.
    sheen=_first(mat,"sheen_color","sheenColor")
    if sheen is not None and not glass and not metal:
        try:
            amount=float(_first(mat,"sheen_amount","sheenAmount",default=1))
            mapped=(_first(mat,"texmap_sheen_color") is not None and
                    _first(mat,"texmap_sheen_color_on",default=True) and
                    _first(mat,"texmap_sheen_color_multiplier")==100)
            tint=[1.,1.,1.] if mapped else _rgb(sheen)
            if max(tint)>0 and amount!=0:
                width=_first(mat,"sheen_roughness","sheenRoughness")
                if width is None:width=1-float(_first(mat,"sheen_glossiness","sheenGlossiness"))
                if not all(0<=v<=1 for v in [amount,float(width),*tint]):raise ValueError()
                row["sheen"]=dict(color=[v*amount for v in tint],roughness=float(width))
        except (AttributeError,TypeError,ValueError):
            notes.append("review fabric sheen color, amount and gloss")
    emission=_first(mat,"selfIllumination","self_illumination")
    if emission is not None:
        intensity=float(_first(mat,"selfIllumination_multiplier","self_illumination_multiplier",default=1))
        if all(0<=x<=1 for x in _rgb(emission)) and 0<=intensity<=10000:
            if max(_rgb(emission)): row["emission"]=_rgb(emission)
            row["intensity"]=intensity
        else: notes.append("review self-illumination range")
    if notes: row["notes"]=notes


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


def process_export(rt,root,source,selected,convert,sky,bakes,recover=False,transmission=False,surface=None,quest=False,lod=False,assets=None,catalog=False):
    """Node runs as a child process on the staged GLB, never inside the Max scene."""
    out=source.with_name("processed.glb")
    args=["node",str(root/"process.mjs"),str(source),str(out)]
    if convert:
        stage=source.parent/"materials"
        stage.mkdir()
        profile_path=stage/"profile.json"
        profile_path.write_text(json.dumps(profile(rt,rt.selection if selected else rt.objects,stage if recover else None)),encoding="utf8")
        args.extend(["--materials",str(profile_path)])
        if catalog: args.append("--catalog")
        if transmission: args.extend(["--glass","transmission"])
    if lod: args.append("--lod")
    if quest: args.append("--quest")
    if sky: args.append("--sky")
    if bakes: args.extend(["--bakes",str(bakes)])
    if surface: args.extend(["--surface-bakes",str(surface)])
    if assets: args.extend(["--assets",str(assets)])
    proc=subprocess.run(args,cwd=root,capture_output=True,encoding="utf-8",errors="replace",
                        creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    if proc.returncode:
        raise RuntimeError("Processing failed. "+proc.stderr[-600:])
    return out,json.loads(proc.stdout)
