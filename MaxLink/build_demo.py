"""Build the procedural sample and the licensed portfolio from public inputs only."""
import argparse
import hashlib
import struct
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import bridge
import example
from sample_finishes import finishes,table_maps

ASSETS = bridge.RUNTIME
VENDOR = ("engine-09.js", "Babylon-LICENSE.md", "NOTICE.md",
          "Plex-LICENSE.txt", "ibm-plex-sans-latin-400-normal.woff2", "ibm-plex-sans-latin-600-normal.woff2")


def build(destination):
    profile_site(destination,False)
    profile_site(destination/"quest",True)


def profile_site(destination,quest):
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        out = root / "preview"
        (out / "vendor").mkdir(parents=True)
        for rel in (*ASSETS, *("vendor/" + name for name in VENDOR)):
            src = bridge.BASE / "site" / rel
            if src.is_symlink() or not src.is_file():
                raise ValueError(f"Missing or linked dependency {rel}. Run npm run vendor first.")
            shutil.copyfile(src, out / rel)
        source = root / "pavilion.glb"
        model = root / "Courtyard House.glb"
        profile=finishes(root)
        for earlier in (True,False):
            example.make(source,shift=-.9 if earlier else 0,earlier=earlier,bake_table=True,dense=True)
            surface=table_maps(root,source)
            processed=root/("before.glb" if earlier else "after.glb")
            result = subprocess.run(["node", str(bridge.BASE / "process.mjs"), str(source), str(processed), "--sky", "--lod", *(["--quest"] if quest else []),
                                     "--materials",str(profile),"--surface-bakes",str(surface)],
                                    capture_output=True, text=True)
            if result.returncode: raise RuntimeError(result.stderr)
            report = json.loads(result.stdout)
            if report["warnings"] or report["mapsAdded"]!=7 or report["converted"]!=5 or len(report["surfaceBakes"])!=1:
                raise ValueError("Check the generated finishes "+str(report["warnings"]))
            geo=report["geometry"]
            if geo["levels"]!=60 or not geo["far"]<geo["near"] or geo["cullable"]!=1:
                raise ValueError("Check adaptive geometry and small-object visibility.")
            shutil.copyfile(processed,model)
            payload=model.read_bytes()
            doc=json.loads(payload[20:20+struct.unpack_from("<I",payload,12)[0]])
            groups={"Landscape":("Crown","Trunk"),"Furniture":("Table","Sofa","Book","Detail_Book","Cushion","Rug","Cabinet","Artwork","Pool bench"),
                    "Roof":("Roof","Canopy","Shadow gap"),"Facade":("Window","Mullion","Scheme_","Post"),"Site":("Plinth","Pool","Floor","Walkable")}
            objects={n["name"]:dict(layer=next((k for k,v in groups.items() if n["name"].startswith(v)),"Walls"))
                     for n in doc["nodes"] if "mesh" in n}
            bridge.put_json(model.with_suffix(".json"),dict(sha256=hashlib.sha256(payload).hexdigest(),
                objects=objects,processing={"skyVertices":report["skyVertices"]}))
            live=bridge.publish(model,out,root/"cache")
        bridge.snapshot(destination, site=out)
        manifest = bridge.read_json(destination / "model.json")
        shutil.copyfile(root/"before.glb",destination/"previous.glb")
        manifest.update(origin="MaxLink demo",paired=True,device="Quest" if quest else "Desktop", demo=True,audit=dict(live["audit"],previous="previous.glb"),
                        processing={key: report[key] for key in ("before","after","skyVertices","materials","mapsAdded","converted","surfaceBakes","gpu","geometry")})
        bridge.put_json(destination / "model.json", manifest)
        expected = {*ASSETS, *("vendor/" + name for name in VENDOR),
                    "scene.glb", "previous.glb", "model.json", "status.json"}
        actual = {p.relative_to(destination).as_posix() for p in destination.rglob("*") if p.is_file()}
        if (actual != expected or (destination / "scene.glb").read_bytes() != model.read_bytes()
                or (destination/"previous.glb").read_bytes()!=(root/"before.glb").read_bytes()):
            raise ValueError("Unexpected content in the demo output.")
        print(json.loads((destination / "model.json").read_text(encoding="utf-8"))["info"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="A new directory for the public site")
    destination = parser.parse_args().destination
    build(destination)
    from blueprint.publish import publish_portfolio
    publish_portfolio(destination, ASSETS, VENDOR)
