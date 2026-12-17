"""Refresh a static site's diffuse lighting. Keep Cycles inputs and floats private."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
CACHE=HERE.parent/"state"/"lighting"
RAW=("layout.json","uv.bin","diffuse.f32")
ASSETS=("light.png","light-uv.bin","baked-light.js")


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()


def key_for(cfg,source_hash):
    settings={k:v for k,v in cfg.items() if k not in ("source","output")}
    content=json.dumps([source_hash,settings,digest(HERE/"bake.py")],sort_keys=True,allow_nan=False)
    return hashlib.sha256(content.encode()).hexdigest()


def valid(folder):
    try:
        expected=json.loads((folder/"hashes.json").read_bytes())
        return all(not (folder/n).is_symlink() and digest(folder/n)==expected[n] for n in RAW)
    except (OSError,ValueError,KeyError,TypeError):
        return False


def prepare(config,blender="blender",refresh=False,check=False):
    cfg=json.loads(config.read_text(encoding="utf-8-sig"))
    source=(config.parent/cfg["source"]).resolve()
    dest=source.parent
    if source.name!="scene.glb" or dest in CACHE.resolve().parents or dest==CACHE.resolve():
        raise ValueError("Use a separate static snapshot folder with scene.glb.")
    manifest=dest/"model.json"
    data=json.loads(manifest.read_bytes())
    if not data.get("static") or data.get("file")!="scene.glb" or digest(source)!=data["hash"]:
        raise ValueError("Create an intact static snapshot before baking.")
    key=key_for(cfg,data["hash"])
    cache=CACHE/key
    lighting=data.get("bakedLight",{})
    if check:
        try:
            return (lighting.get("bakeKey")==key and lighting.get("hash")==data["hash"]
                    and lighting.get("encoder")==digest(HERE/"attach.mjs")
                    and digest(dest/"baked-light.js")==digest(HERE/"baked-light.js")
                    and all(digest(dest/n)==lighting["assets"][n] for n in ASSETS)
                    and 'src="baked-light.js"' in (dest/"index.html").read_text(encoding="utf8"))
        except (OSError,KeyError,TypeError):
            return False
    if not lighting and any((dest/n).exists() for n in ASSETS):
        raise ValueError("Lighting names already in use. Use a fresh snapshot.")
    if any((dest/n).is_symlink() for n in (*ASSETS,"model.json","index.html")):
        raise ValueError("Use an unlinked snapshot.")
    CACHE.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=CACHE) as folder:
        tmp=Path(folder)
        if refresh or not valid(cache):
            print("Baking diffuse lighting",flush=True)
            settings=tmp/"settings.json"
            settings.write_text(json.dumps(dict(cfg,source=str(source),output="bake")),encoding="utf8")
            subprocess.run([blender,"--background","--factory-startup","--disable-autoexec",
                            "--python-exit-code","1","--python",str(HERE/"bake.py"),"--",str(settings)],check=True)
            raw=tmp/"bake"
            if json.loads((raw/"layout.json").read_bytes())["source"]!=data["hash"]:
                raise ValueError("Scene changed during bake.")
            hashes={n:digest(raw/n) for n in RAW}
            (raw/"hashes.json").write_text(json.dumps(hashes),encoding="utf8")
            cache.mkdir(exist_ok=True)
            for n in (*RAW,"hashes.json"):os.replace(raw/n,cache/n)
        else:
            print("Reusing verified diffuse lighting")
        # Attach to a staging copy so a failed UV or emitter check cannot
        # replace any of the existing snapshot's working lighting files.
        for n in ("model.json","scene.glb","index.html"):shutil.copyfile(dest/n,tmp/n)
        subprocess.run(["node",str(HERE/"attach.mjs"),str(cache),str(tmp)],check=True)
        output=json.loads((tmp/"model.json").read_bytes())
        output["bakedLight"].update(bakeKey=key,encoder=digest(HERE/"attach.mjs"),
                                    assets={n:digest(tmp/n) for n in ASSETS})
        (tmp/"model.json").write_text(json.dumps(output),encoding="utf8")
        if json.loads(manifest.read_bytes())!=data or digest(source)!=data["hash"]:
            raise ValueError("Snapshot changed during bake.")
        with tempfile.TemporaryDirectory(dir=dest.parent) as work:
            files=(*ASSETS,"index.html","model.json")
            for n in files:shutil.copyfile(tmp/n,Path(work)/n)
            for n in files:os.replace(Path(work)/n,dest/n)
    return True


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config",type=Path)
    parser.add_argument("--blender",default="blender")
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--refresh",action="store_true")
    mode.add_argument("--check",action="store_true")
    args=parser.parse_args()
    ok=prepare(args.config,args.blender,args.refresh,args.check)
    print("Lighting is current." if ok else "Lighting is missing or stale.")
    raise SystemExit(0 if ok else 1)
