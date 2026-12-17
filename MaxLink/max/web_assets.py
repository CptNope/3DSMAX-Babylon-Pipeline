"""Private, project-scoped web asset assignments. No writes to the Max scene."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile

PRESETS=("cypress","shrub","armchair","bench","sofa","dining","coffee","planter",
         "lamp","vase","books","bowl","hedge","bush")


def save_json(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent,mode="w",encoding="utf8",delete=False) as f:
        json.dump(data,f,ensure_ascii=False,indent=2,allow_nan=False)
    os.replace(f.name,path)


def identifier(node):
    handle=int(node.inode.handle)
    if handle<=0:raise ValueError("Select saved objects with valid handles.")
    return str(handle)


class AssetLibrary:
    def __init__(self,root,project):
        if not project:raise ValueError("Save this Max scene before assigning web assets.")
        key=hashlib.sha256(project.encode("utf8")).hexdigest()
        # Bound path lengths on Windows. File verification uses the full digest.
        self.folder=Path(root)/"state"/"assets"/key[:24]
        self.index=self.folder/"assignments.json"
        self.planting=self.folder/"planting.json"
        self.items={}
        if self.index.exists():
            record=json.loads(self.index.read_text(encoding="utf-8-sig"))
            if record.get("version")!=1 or not isinstance(record.get("objects"),dict):
                raise ValueError("Unexpected asset assignment file.")
            self.items=record["objects"]

    def import_file(self,file):
        file=Path(file)
        if (file.suffix.lower()!=".glb" or file.is_symlink() or not file.is_file()
                or file.stat().st_size>128*1024*1024):
            raise ValueError("Choose a regular, unlinked GLB up to 128 MiB.")
        self.folder.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory(dir=self.folder) as work:
            temp=Path(work)/"asset.glb"
            shutil.copyfile(file,temp)
            with temp.open("rb") as f:
                head=f.read(20)
                if head[:8]!=b"glTF\x02\x00\x00\x00" or head[16:20]!=b"JSON":
                    raise ValueError("Expected a binary glTF 2.0 model.")
                doc=json.loads(f.read(int.from_bytes(head[12:16],"little")))
                if (len(doc.get("scenes",[]))!=1 or not doc.get("meshes") or doc.get("animations")
                        or doc.get("skins") or any("uri" in x for k in ("buffers","images") for x in doc.get(k,[]))):
                    raise ValueError("Choose a static, self-contained GLB with one scene.")
                f.seek(0)
                digest=hashlib.sha256()
                for chunk in iter(lambda:f.read(1048576),b""):digest.update(chunk)
            key=digest.hexdigest()
            os.replace(temp,self.folder/(key[:24]+".glb"))
        return key

    def assign(self,nodes,choice,fit="height",yaw=0,scale=1):
        if not nodes:raise ValueError("Select one or more Max mesh objects.")
        if fit not in ("height","contain","bounds") or not -360<=yaw<=360 or not 0<scale<=1000:
            raise ValueError("Invalid asset fit, angle or scale.")
        updated=self.items.copy()
        for n in nodes:
            key=identifier(n)
            if choice is None:updated.pop(key,None)
            else:
                if choice not in PRESETS and not re.fullmatch("[a-f0-9]{64}",choice):
                    raise ValueError("Unknown asset choice.")
                updated[key]=dict(name=str(n.name),asset=choice,fit=fit,yaw=yaw,scale=scale)
        save_json(self.index,dict(version=1,objects=updated))
        self.items=updated

    def open_planting(self):
        if not self.planting.exists():save_json(self.planting,dict(version=1,rules=[]))
        return self.planting

    def manifest(self,objects,exported,stage,selection=False):
        """Resolve saved handles anew against this digest's source name map."""
        rules=[]
        substitutions=[]
        if not selection and self.planting.exists():
            layout=json.loads(self.planting.read_text(encoding="utf-8-sig"))
            rules=layout.get("rules")
            substitutions=layout.get("substitutions",[])
            if not isinstance(substitutions,list):raise ValueError("Expected an array of substitutions.")
            if (layout.get("version")!=1 or not isinstance(rules,list) or
                    any(not isinstance(row,dict) or "at" not in row for row in rules)):
                raise ValueError("Planting rules need an explicit at coordinate.")
        if self.items:
            for n in objects:
                try:key=identifier(n)
                except (AttributeError,TypeError,RuntimeError,ValueError):continue
                row=self.items.get(key)
                if not row:continue
                name=str(n.name)
                if exported.get(name,{}).get("handle")!=key:
                    raise ValueError("Web asset needs a unique exported mesh: "+name)
                choice=row["asset"]
                if choice in PRESETS:source=dict(preset=choice)
                elif re.fullmatch("[a-f0-9]{64}",choice):source=dict(file=choice[:24]+".glb",sha256=choice)
                else:raise ValueError("Invalid web asset identifier.")
                rules.append(dict(node=name,fit=row["fit"],scale=row["scale"],yaw=row["yaw"],**source))
        if not rules and not substitutions:return None
        folder=Path(stage)/"web-assets"
        folder.mkdir(exist_ok=True)
        for row in rules:
            if "file" not in row:continue
            name=row["file"]
            if not isinstance(name,str) or not re.fullmatch(r"[^/\\:\x00-\x1f]+\.glb",name,re.I):
                raise ValueError("Use a plain GLB filename in the project asset folder.")
            src=self.folder/name
            if src.is_symlink() or not src.is_file() or src.stat().st_size>128*1024*1024:
                raise ValueError("Missing or linked web asset. Reassign it or restore the original.")
            if not (folder/name).exists():shutil.copyfile(src,folder/name)
        path=folder/"assets.json"
        save_json(path,dict(version=1,strict=True,rules=rules,substitutions=substitutions))
        return path
