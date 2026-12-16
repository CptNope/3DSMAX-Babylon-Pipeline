"""Project-local surface bake reuse. Never edit or render the Max scene here."""
from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import struct


def digest(path):
    result=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1048576),b""): result.update(chunk)
    return result.hexdigest()


def read_index(path):
    try:
        data=json.loads(path.read_text(encoding="utf8"))
        if data.get("version")==1 and isinstance(data["objects"],dict): return data["objects"]
    except (AttributeError,KeyError,ValueError,OSError): pass
    return {}


def graph(rt,material,allow_files):
    """Read evaluated parameters, not wrapper addresses. Fail closed on opaque dependencies."""
    seen={}
    placement=False
    def value(obj,depth=0):
        nonlocal placement
        if depth>12: raise ValueError("deep material graph")
        if obj is None or isinstance(obj,(str,float,int,bool)): return obj
        if isinstance(obj,(list,tuple)): return [value(v,depth+1) for v in obj]
        cls=str(rt.classOf(obj)).lower()
        if cls in ("name","time","interval"): return [cls,str(obj)]
        if cls in ("color","acolor","point2","point3","point4","quat"):
            axes={"color":"rgb","acolor":"rgba","point2":"xy","point3":"xyz"}.get(cls,"xyzw")
            return [cls]+[float(getattr(obj,k)) for k in axes]
        if cls in ("array","bitarray"): return [value(v,depth+1) for v in obj]
        if any(k in cls for k in ("dirt","distance","falloff","curvature","triplanar",
                                  "multisubtex","osl","script","randomizer","camera","lightmap")):
            raise ValueError("scene-dependent map")
        key=int(rt.getHandleByAnim(obj))
        if not key: raise ValueError("missing graph identity")
        if key in seen: return ["ref",seen[key]]
        seen[key]=len(seen)
        if len(seen)>256: raise ValueError("large material graph")
        props=sorted(rt.getPropNames(obj),key=str)
        if not props: raise ValueError("unreadable map")
        fields={}
        for prop in props:
            name=str(prop).lstrip("#").lower()
            if name in ("name","showinviewport"): continue
            raw=rt.getProperty(obj,prop)
            if ((name=="coordtype" and raw==1) or (name=="mapping" and raw==3)
                    or (name=="mappingtype" and raw!=0) or (name=="worldspace" and raw)):
                placement=True
            if name in ("filename","hdrimapname","file_name") and raw:
                file=Path(str(raw))
                if (cls not in ("vraybitmap","bitmaptexture","vrayhdri") or not allow_files
                        or not file.is_absolute() or file.is_symlink() or
                        file.suffix.lower() not in (".png",".jpg",".jpeg") or not file.is_file()
                        or file.stat().st_size>64*1024*1024):
                    raise ValueError("unverified bitmap")
                fields[name]=digest(file)
            else:
                fields[name]=value(raw,depth+1)
        if cls in ("bitmaptexture","vraybitmap","vrayhdri") and not any(
                fields.get(k) for k in ("filename","hdrimapname","file_name")):
            raise ValueError("missing bitmap file")
        if cls=="vraymtl" or str(rt.superClassOf(obj)).lower() in ("texturemap","texmap"):
            fields["children"]=[value(rt.getSubTexmap(obj,i),depth+1)
                                for i in range(1,rt.getNumSubTexmaps(obj)+1)]
        return [cls,fields]
    return value(material),placement


def scene_rows(source,nodes,tracking):
    with source.open("rb") as stream:
        header=stream.read(20)
        length=struct.unpack_from("<I",header,12)[0]
        doc=json.loads(stream.read(length))
        sources=tracking["source_nodes"](nodes,doc)
        rows=tracking["index_scene"](doc,stream,28+length,{"objects":sources})
    return {r["name"]:r for r in rows if (r["id"] or "").startswith("max:")}


class BakeCache:
    """An index into the existing bake folders. Only successful exports update it."""
    def __init__(self,root,project):
        self.folder=root/"state"/"bakes"
        self.index=self.folder/("index-"+hashlib.sha256(project.encode("utf8")).hexdigest()+".json") if project else None
        self.records=read_index(self.index) if self.index else {}
        self.reused={}
        self.pending={}
        self.updates={}
        self.stale=[]
        self.notes=[]
        self.rendered=0

    def split(self,rt,source,nodes,tracking,requested,*,reuse=True,allow_files=False,excluded=()):
        """Return just the jobs to render. Valid other objects travel with full-scene plans."""
        if not self.index:
            self.notes.append("Save the Max scene to enable bake reuse.")
            return requested
        rows=scene_rows(source,nodes,tracking)
        by_name={str(n.name):n for n in nodes}
        jobs={job["node"]:job for job in requested}
        signatures={}
        def fingerprint(name,row,job):
            node=by_name[name]
            if str(node.material.name)!=job["material"]: raise ValueError("changed material")
            handle=int(rt.getHandleByAnim(node.material))
            if handle not in signatures:
                signatures[handle]=graph(rt,node.material,allow_files)
            params,placement=signatures[handle]
            return tracking["stamp"]([1,row["id"],name,row["shape"],row["material"],
                row["transform"] if placement else None,str(rt.classOf(rt.renderers.current)),
                str(getattr(rt,"sliderTime",0)),params,sorted(job["maps"]),
                {k:v for k,v in job.items() if k!="maps"}])
        for name,row in rows.items():
            key=row["id"]
            entry=self.records.get(key)
            wanted=jobs.get(name)
            if not wanted and (not entry or name in excluded): continue
            if not isinstance(entry,dict): entry={}
            job=wanted or entry.get("job")
            try:
                stamp=fingerprint(name,row,job)
                if wanted: self.pending[name]=(key,stamp)
                if not entry or (wanted and not reuse): continue
                if wanted and fingerprint(name,row,entry["job"])!=stamp: continue
                if entry.get("stamp")!=stamp: raise ValueError("inputs changed")
                old=entry["job"]
                if (not old["maps"] or old["node"]!=name or
                        not set(old["maps"]).issubset({"baseColor","glossiness","metalness"})):
                    raise ValueError("invalid record")
                directory=entry["directory"]
                if not re.fullmatch(r"surface-[a-zA-Z0-9_-]+",directory): raise ValueError()
                folder=self.folder/directory
                if folder.is_symlink() or folder.resolve().parent!=self.folder.resolve(): raise ValueError()
                paths={}
                for role,filename in old["maps"].items():
                    if not re.fullmatch(r"surface_[0-9]+_(baseColor|glossiness|metalness)\.png",filename):
                        raise ValueError()
                    path=folder/filename
                    if path.is_symlink() or not path.is_file() or digest(path)!=entry["hashes"][role]:
                        raise ValueError("invalid map")
                    paths[role]=path
                self.reused[name]=(old,paths)
            except Exception:
                if wanted and name not in self.pending:
                    self.notes.append(name+" • could not verify all inputs. Render without caching.")
                if entry and not wanted: self.stale.append(name)
        for name in sorted(jobs.keys()-rows.keys()):
            self.notes.append(name+" • no unique Max handle. Render without caching.")
        return [job for job in requested if job["node"] not in self.reused]

    def assemble(self,source,manifest=None):
        """Rebind verified maps to this exact staged GLB, without changing previous manifests."""
        fresh=[]
        if manifest:
            data=json.loads(manifest.read_text(encoding="utf8"))
            if data["sourceHash"]!=digest(source): raise ValueError("New bake belongs to another GLB.")
            fresh=data["targets"]
        self.rendered=len(fresh)
        if not fresh and not self.reused: return None
        folder=source.parent/"linked-bakes"
        folder.mkdir()
        targets=[]
        def link(job,paths):
            files={}
            for role,path in paths.items():
                filename=f"linked_{len(targets):04d}_{role}.png"
                shutil.copyfile(path,folder/filename)
                files[role]=filename
            targets.append(dict(job,maps=files))
        for job in fresh:
            paths={role:manifest.parent/file for role,file in job["maps"].items()}
            link(job,paths)
            if job["node"] in self.pending:
                key,stamp=self.pending[job["node"]]
                self.updates[key]=dict(stamp=stamp,job=job,directory=manifest.parent.name,
                                       hashes={k:digest(p) for k,p in paths.items()})
        for job,paths in self.reused.values(): link(job,paths)
        path=folder/"surface.json"
        # Stable ordering avoids material-table churn between fresh and cached exports.
        targets.sort(key=lambda r:r["node"])
        path.write_text(json.dumps(dict(version=1,sourceHash=digest(source),targets=targets)),encoding="utf8")
        return path

    def commit(self):
        if not self.index or not self.updates: return
        tmp=self.index.with_suffix(".tmp")
        tmp.write_text(json.dumps(dict(version=1,objects={**self.records,**self.updates})),encoding="utf8")
        os.replace(tmp,self.index)

    def report(self):
        return dict(reused=len(self.reused),rendered=self.rendered,stale=len(self.stale))
