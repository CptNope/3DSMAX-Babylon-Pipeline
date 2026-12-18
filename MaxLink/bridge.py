"""A read-only HTTP preview and a local, single-writer GLB importer. Python 3.11+."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
import revisions
import mesh_patch
import subprocess
import argparse, datetime, hashlib, json, math, os, shutil, struct, tempfile, threading, time, webbrowser

BASE = Path(__file__).resolve().parent
INBOX = BASE / "incoming"
SITE = BASE / "site"
STATE = BASE / "state"
PORT = 8765
RUNTIME=("index.html","viewer.js","immersive.js","presentation.js","inspection.js","review.js","study.js",
         "pins.js","textures.js","visual.js","render.js","film.js","client.js","audit.js","geometry.js",
         "asset-rules.js","objects.js","library.js","editor.js","workspace.js","alternatives.js","alternatives.css","drawings.js","drawings.css","projects.js","style.css")

def inspect_model(file,report=None,geometry=None):
    size = file.stat().st_size
    with file.open("rb") as f:
        magic, version, length, count, kind = struct.unpack("<4sIII4s", f.read(20))
        if (magic, version, length, kind) != (b"glTF",2,size,b"JSON") or count > size-28 or count%4:
            raise ValueError("Expected a complete GLB 2.0 file.")
        d = json.loads(f.read(count))
        length, kind = struct.unpack("<I4s",f.read(8))
        if kind!=b"BIN\0" or length%4 or f.tell()+length!=size:
            raise ValueError("Missing or incomplete GLB binary data.")
        if len(d.get("buffers",[]))!=1 or not 0 <= length-d["buffers"][0]["byteLength"]<=3:
            raise ValueError("Invalid embedded buffer length.")
        if d["asset"]["version"]!="2.0" or not d.get("meshes") or not d.get("nodes"):
            raise ValueError("The file has no usable glTF 2.0 geometry.")
        if any("uri" in obj for key in ("images","buffers") for obj in d.get(key,[])):
            raise ValueError("Embed all textures and buffers in one GLB.")
        if set(d.get("extensionsUsed",[])) & {"KHR_draco_mesh_compression","EXT_meshopt_compression","KHR_texture_basisu","KHR_meshopt_compression"}:
            raise ValueError("Use uncompressed geometry and PNG or JPEG images in this offline build.")
        for view in d.get("bufferViews",[]):
            start=view.get("byteOffset",0)
            if start<0 or view["byteLength"]<1 or start+view["byteLength"]>length:
                raise ValueError("Invalid buffer view.")
        binary=hashlib.sha256()
        offset=f.tell()
        for block in iter(lambda:f.read(1048576),b""): binary.update(block)
        digest=binary.hexdigest()
        extensions=set(d.get("extensionsUsed",[]))|set(d.get("extensionsRequired",[]))
        def collect(accessor,block):
            if geometry is not None and extensions<=mesh_patch.EXTENSIONS:
                geometry.update(mesh_patch.describe(d,accessor,block) or {})
        rows=revisions.index_scene(d,f,offset,report or {},collect)
    triangles=0
    for mesh in d["meshes"]:
        for prim in mesh["primitives"]:
            a=prim["indices"] if "indices" in prim else prim["attributes"]["POSITION"]
            n=d["accessors"][a]["count"]
            mode=prim.get("mode",4)
            triangles+= n//3 if mode==4 else max(n-2,0) if mode in (5,6) else 0
    if not triangles: raise ValueError("No triangles exported.")
    info=dict(meshes=len(d["meshes"]),materials=len(d.get("materials",[])),images=len(d.get("images",[])),
              triangles=triangles,bytes=size,animations=len(d.get("animations",[])))
    # Keep all geometry, textures and unsupported material fields in the signature.
    bindings=revisions.finish_bindings(d,rows)
    transforms={}
    simple=not d.get("animations") and not d.get("skins") and extensions<=revisions.PATCH_EXTENSIONS
    for i,node in enumerate(d["nodes"]):
        if "matrix" in node or "extensions" in node: simple=False
        t=[node.pop("translation",[0,0,0]),node.pop("rotation",[0,0,0,1]),node.pop("scale",[1,1,1])]
        transforms[str(i)]=t
    factors=revisions.patch_factors(d) if simple else {}
    signature=revisions.stamp(["patch-v2",digest,d,sorted(factors)]) if simple else None
    if geometry:
        geometry.update(signature=mesh_patch.signature(d,geometry),doc=d,offset=offset)
    return info,signature,transforms,rows,bindings,factors

def replace_preview(temp,path):
    # A Windows HTTP reader can briefly deny replacement while serving the
    # previous revision. Keep the atomic rename and surface persistent failures.
    for delay in (.02,.04,.08,.16,.32):
        try:
            os.replace(temp,path)
            return
        except PermissionError:
            time.sleep(delay)
    os.replace(temp,path)

def put_json(path,data):
    temp=path.with_suffix(".tmp")
    temp.write_text(json.dumps(data,allow_nan=False,ensure_ascii=False),encoding="utf-8")
    replace_preview(temp,path)

def read_json(path):
    try: return json.loads(path.read_text(encoding="utf-8"))
    except (ValueError,OSError): return {}

def publish(source,site=SITE,state=STATE):
    started=time.perf_counter()
    site.mkdir(exist_ok=True,parents=True)
    state.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=state) as tmp:
        copy=Path(tmp)/"input.glb"
        shutil.copyfile(source,copy)
        with copy.open("rb") as f: key=hashlib.file_digest(f,"sha256").hexdigest()
        report=read_json(source.with_suffix(".json"))
        if report.get("sha256")!=key: report={}
        geometry={}
        info,sig,transforms,rows,bindings,factors=inspect_model(copy,report,geometry)
        name=report.get("title") or source.stem
        old=read_json(site/"model.json")
        cached=read_json(state/"cache.json")
        meta=dict(hash=key,file=key+".glb",title=name,info=info,warnings=report.get("warnings",[])[:80],
                  origin=report.get("origin","GLB folder"),scope=report.get("scope","File"),
                  processing=report.get("processing"),identity=revisions.stamp(report.get("objects",{})),
                  project=report.get("project") or revisions.stamp([name,source.name]),
                  finishBindings=bindings)
        target=site/meta["file"]
        if target.exists() and all(old.get(k)==v for k,v in meta.items() if k not in ("processing","warnings")):
            # A freshly rendered image and a verified cache hit can produce identical bytes.
            # Refresh the diagnostics without replacing the previous design revision.
            if any(old.get(k)!=meta[k] for k in ("processing","warnings")):
                old.update(meta,reportRevision=old.get("reportRevision",0)+1)
                put_json(site/"model.json",old)
            return old
        meta.update(revision=old.get("revision",0)+1,updated=datetime.datetime.now(datetime.timezone.utc).isoformat())
        same=(old.get("hash")==cached.get("hash") and cached.get("revision")==old.get("revision")
              and all(old.get(k)==meta[k] for k in ("title","project","scope","origin"))
              and old.get("file")==old.get("hash","")+".glb" and (site/old["file"]).is_file())
        exact=sig and sig==cached.get("signature")
        compatible=geometry.get("signature") and geometry["signature"]==cached.get("meshSignature")
        if same and (exact or compatible):
            changes={i:t for i,t in transforms.items() if cached["trs"].get(i)!=t}
            finishes={k:v for k,v in factors.items() if cached.get("factors",{}).get(k)!=v}
            if not exact and len(changes)+len(finishes)<=500:
                packet=mesh_patch.stage(copy,site,geometry["doc"],geometry["offset"],geometry,
                                        cached.get("shapes",[]),info["bytes"])
                if packet:
                    meta["meshPatch"]=dict(packet,base=old["hash"],nodes=changes,materials=finishes)
            elif exact and 0<len(changes)+len(finishes)<=500:
                # Older viewers only understand transform patches. They must
                # reload the GLB when even one material has changed.
                delta=dict(base=old["hash"],nodes=changes)
                if finishes:meta["surfacePatch"]=dict(delta,materials=finishes)
                else:meta["patch"]=delta
        audit=revisions.review(rows,cached.get("objects") if same else None,
            old.get("audit",{}).get("history",[]) if same else [],meta)
        if same:
            audit["previous"]=old["file"]
            audit["previousLayers"]=old["audit"]["layers"]
        audit["bridgeMs"]=round((time.perf_counter()-started)*1000,1)
        if type(report.get("exportMs")) in (float,int) and 0<=report["exportMs"]<86400000:
            audit["exportMs"]=report["exportMs"]
        meta["audit"]=audit
        replace_preview(copy,target)
        put_json(state/"cache.json",dict(hash=key,revision=meta["revision"],signature=sig,
                                        trs=transforms if sig or geometry.get("signature") else {},
                                        objects=rows,factors=factors,meshSignature=geometry.get("signature"),
                                        shapes=geometry.get("shapes",[])))
        put_json(site/"model.json",meta)
        for path in site.glob("*.mesh.glb"):
            digest=path.name[:-9]
            if (len(digest)==64 and all(c in '0123456789abcdef' for c in digest)
                    and path.name!=meta.get("meshPatch",{}).get("file")):
                try:path.unlink()
                except OSError:pass
        for path in site.glob("*.glb"):
            if len(path.stem)==64 and all(c in '0123456789abcdef' for c in path.stem) and path.name not in (target.name,old.get("file")):
                try: path.unlink()
                except OSError: pass
        print(f"Preview {meta['revision']} | {name} | {info['triangles']:,} triangles",flush=True)
        return meta

def watch():
    INBOX.mkdir(exist_ok=True)
    previous=processed=None
    while True:
        try:
            entries=[(p.stat().st_mtime_ns,p.stat().st_size,p) for p in INBOX.glob("*.glb") if p.is_file()]
            latest=max(entries,default=None)
            if latest and latest==previous and latest!=processed:
                try:
                    publish(latest[2])
                    put_json(SITE/"status.json",{})
                except Exception as err:
                    print(f"Skipped {latest[2].name}: {err}",flush=True)
                    put_json(SITE/"status.json",dict(error="Export skipped. "+str(err)[:240]))
                processed=latest
            previous=latest
        except OSError as err: print(err,flush=True)
        time.sleep(0.8)

class Viewer(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def list_directory(self,path): self.send_error(403)
    def end_headers(self):
        self.send_header("Cache-Control","no-cache" if "/vendor/" in self.path else "no-store")
        self.send_header("Cross-Origin-Resource-Policy","same-origin")
        self.send_header("Content-Security-Policy","default-src 'self'; img-src 'self' data: blob:; connect-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-eval'; worker-src 'self' blob:; frame-ancestors 'none'")
        super().end_headers()
    def send_head(self):
        port=self.server.server_port
        if self.headers.get('Host') not in (f'127.0.0.1:{port}',f'localhost:{port}'):
            self.send_error(403)
            return
        return super().send_head()

def validate_review(review,current):
    """Allow only the camera and finish fields for this exact GLB into a snapshot."""
    if not isinstance(review,dict) or review.get("version")!=1 or review.get("hash")!=current["hash"]:
        raise ValueError("Export settings again for the current GLB revision.")
    views=review.get("views")
    material=review.get("material","")
    shade=review.get("shade",-1)
    if not isinstance(views,list) or not 1<=len(views)<=40:
        raise ValueError("Expected 1 to 40 views.")
    if not isinstance(material,str) or len(material)>512 or type(shade)!=int or not -1<=shade<=29:
        raise ValueError("Invalid finish setting.")
    def triple(value):
        return isinstance(value,list) and len(value)==3 and all(type(x) in (int,float) and abs(x)<1e8 for x in value)
    clean=[]
    for view in views:
        if not isinstance(view,dict): raise ValueError("Expected a camera record.")
        name,mode=view.get("name"),view.get("mode")
        eye,target=view.get("eye"),view.get("target")
        if not isinstance(name,str) or not name.strip() or len(name)>48 or mode not in ("orbit","walk"):
            raise ValueError("Invalid viewpoint name or camera type.")
        if not triple(eye) or not triple(target) or math.dist(eye,target)<=.001:
            raise ValueError("Invalid viewpoint coordinates.")
        clean.append(dict(name=name.strip(),mode=mode,eye=eye,target=target))
    result=dict(views=clean,material=material,shade=shade)
    if "light" in review:
        if review["light"] not in ("day","golden","cloud","evening"):raise ValueError("Invalid lighting preset.")
        result["light"]=review["light"]
    if "sunlight" in review:
        level=review["sunlight"]
        if type(level) not in (int,float) or not 0<=level<=4:
            raise ValueError("Invalid sun intensity.")
        result["sunlight"]=level
    if "shadows" in review:
        if type(review["shadows"])!=bool:raise ValueError("Invalid shadow setting.")
        result["shadows"]=review["shadows"]
    if "scheme" in review:
        code=review["scheme"]
        if not isinstance(code,str) or not code.isascii() or not code.isalnum() or len(code)>16:
            raise ValueError("Invalid design alternative.")
        result["scheme"]=code.upper()
    if "style" in review:
        style=review["style"]
        if style not in ("original","hdr","white","clay","ink"): raise ValueError("Invalid visual style.")
        result["style"]=style
        if style=="hdr":
            level,angle,glass=review.get("intensity",.3),review.get("rotation",0),review.get("glass",True)
            if type(level) not in (int,float) or not 0<=level<=2 or type(angle) not in (int,float) or not 0<=angle<=360 or type(glass)!=bool:
                raise ValueError("Invalid environment settings.")
            result.update(intensity=level,rotation=angle,glass=glass)
            for key in ("contact","room"):
                if key in review:
                    if type(review[key])!=bool: raise ValueError("Invalid desktop lighting preference.")
                    result[key]=review[key]
    if "sequence" in review:
        shots=review["sequence"]
        if not isinstance(shots,list) or not 2<=len(shots)<=40: raise ValueError("Expected 2 to 40 camera shots.")
        result["sequence"]=[]
        for shot in shots:
            if not isinstance(shot,dict): raise ValueError("Expected a camera shot.")
            index,hold,move,ease=(shot.get(k) for k in ("view","hold","move","ease"))
            if type(index)!=int or not 0<=index<len(clean) or ease not in ("smooth","linear","cut"):
                raise ValueError("Invalid shot view or transition.")
            if type(hold) not in (int,float) or not 0.5<=hold<=15 or type(move) not in (int,float) or not .5<=move<=15:
                raise ValueError("Invalid shot time.")
            result["sequence"].append(dict(view=index,hold=hold,move=move,ease=ease))
    if "client" in review:
        prefs=review["client"]
        if not isinstance(prefs,dict): raise ValueError("Invalid client preferences.")
        firm,ev=prefs.get("firm",""),prefs.get("ev",0)
        if not isinstance(firm,str) or len(firm)>60 or type(ev) not in (int,float) or not -2<=ev<=2:
            raise ValueError("Invalid firm name or exposure.")
        options=dict(firm=firm.strip(),ev=ev)
        for key in ("present","verticals","adapt"):
            if type(prefs.get(key,False))!=bool: raise ValueError("Expected a presentation toggle.")
            options[key]=prefs.get(key,False)
        result["client"]=options
    if "finishes" in review:
        rows=review["finishes"]
        if not isinstance(rows,list) or len(rows)>100: raise ValueError("Expected up to 100 finishes.")
        choices={}
        for row in rows:
            if not isinstance(row,list) or len(row)!=2: raise ValueError("Invalid finish row.")
            name,choice=row
            if not isinstance(name,str) or not 1<=len(name)<=512 or name in choices or type(choice)!=int or not 0<=choice<=29:
                raise ValueError("Expected a unique material name and a valid finish.")
            choices[name]=choice
        result["finishes"]=[[name,choice] for name,choice in choices.items()]
    if review.get("includeLayers") is True:result["includeLayers"]=True
    return result

def snapshot(folder,site=None,review=None):
    site=SITE if site is None else site
    current=read_json(site/"model.json")
    source=site/(current["hash"]+".glb")
    if source.parent!=site or source.name!=current["file"]: raise ValueError("Invalid model path")
    presentation=validate_review(read_json(review),current) if review is not None else None
    folder.mkdir(parents=True,exist_ok=False)
    shutil.copytree(site/"vendor",folder/"vendor",ignore=shutil.ignore_patterns("engine-13.js","engine-12.js","engine-11.js","engine-10.js","engine-09.js","engine-08.js","engine-07.js","engine-06.js","engine.js","babylon.js","babylon.glTF2FileLoader.js"))
    for f in RUNTIME: shutil.copy2(site/f,folder)
    shutil.copy2(source,folder/"scene.glb")
    public={k:current[k] for k in ("title","hash","info","updated","revision")}
    if presentation:
        public["review"]=presentation
        if presentation.get("includeLayers"):
            public["audit"]={"layers":current.get("audit",{}).get("layers",{})}
    if current.get("sample"): public["sample"]=True
    put_json(folder/"model.json",dict(public,file="scene.glb",static=True,origin="Snapshot",warnings=[]))
    put_json(folder/"status.json",{})
    print("Created static website in",folder)

def variants(destination,site=None,review=None):
    """Stage both builds from the same immutable snapshot and publish the folder together."""
    if destination.exists(): raise FileExistsError("Choose a new website folder.")
    destination.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        root=Path(tmp)
        original=root/"original"
        snapshot(original,site,review)
        source=original/"scene.glb"
        raw=read_json(original/"model.json")
        with source.open("rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest()!=raw["hash"]:
                raise ValueError("The preview changed. Retry with a stable source.")
        out=root/"pair"
        for device,target in (("Desktop",out),("Quest",out/"quest")):
            shutil.copytree(original,target,ignore=shutil.ignore_patterns("scene.glb"))
            model=target/"scene.glb"
            args=["node",str(BASE/"process.mjs"),str(source.resolve()),str(model.resolve()),"--lod"]
            if device=="Quest": args.append("--quest")
            proc=subprocess.run(args,cwd=BASE,capture_output=True,encoding="utf8",errors="replace")
            if proc.returncode: raise RuntimeError(device+" export failed. "+proc.stderr[-600:])
            job=json.loads(proc.stdout)
            info=inspect_model(model)[0]
            with model.open("rb") as f: key=hashlib.file_digest(f,"sha256").hexdigest()
            # Exclude authoring metadata, inventories, warnings, file paths and history.
            stats={k:job[k] for k in ("before","after","gpu")}
            stats["geometry"]={k:v for k,v in job["geometry"].items() if k!="top"}
            put_json(target/"model.json",dict(raw,device=device,paired=True,hash=key,info=info,processing=stats))
            print(device,job["geometry"]["near"],"near triangles /",job["geometry"]["far"],"far")
        out.rename(destination)
    print("Created device websites in",destination)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    output=parser.add_mutually_exclusive_group()
    output.add_argument("--snapshot",type=Path)
    output.add_argument("--variants",type=Path,help="Make desktop and Quest sites from one static GLB")
    parser.add_argument("--review",type=Path,help="Include settings exported from this GLB in the snapshot")
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--port",type=int,default=PORT)
    args=parser.parse_args()
    if args.review and not (args.snapshot or args.variants): parser.error("--review requires --snapshot or --variants")
    if args.variants: variants(args.variants,review=args.review)
    elif args.snapshot: snapshot(args.snapshot,review=args.review)
    else:
        previous=read_json(SITE/"model.json")
        # This optional local navigation file is never copied to snapshots.
        if not (SITE/"local-projects.json").exists():
            put_json(SITE/"local-projects.json",[])
        if not (SITE/"model.json").is_file() or (previous.get("sample") and previous.get("sampleVersion")!=9):
            from example import make
            STATE.mkdir(exist_ok=True)
            with tempfile.TemporaryDirectory(dir=STATE) as tmp:
                demo=Path(tmp)/"Courtyard House.glb"
                make(demo)
                initial=publish(demo)
            put_json(SITE/"model.json",dict(initial,sample=True,sampleVersion=9))
            put_json(SITE/"status.json",{})
        with ThreadingHTTPServer(("127.0.0.1",args.port),partial(Viewer,directory=str(SITE))) as http:
            url=f"http://127.0.0.1:{http.server_port}/"
            print("MaxLink",url,"\nWatching",INBOX,"\nCtrl+C to stop.",flush=True)
            threading.Thread(target=watch,daemon=True).start()
            if not args.no_browser: webbrowser.open(url)
            try: http.serve_forever()
            except KeyboardInterrupt: pass
