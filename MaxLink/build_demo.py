"""Build the procedural sample and the licensed walkthrough from public inputs only."""
import argparse
import hashlib
import re
import struct
import json
import shutil
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

import bridge
import example
from sample_finishes import finishes,table_maps

ASSETS = bridge.RUNTIME
VENDOR = ("engine-14.js", "library.glb", "Babylon-LICENSE.md", "NOTICE.md",
          "Plex-LICENSE.txt", "ibm-plex-sans-latin-400-normal.woff2", "ibm-plex-sans-latin-600-normal.woff2")
VENDOR += ("collection.txt",)
VENDOR += tuple(key+ext for key in "sofa dining coffee planter lamp vase books bowl hedge bush".split()
                for ext in (".glb",".webp"))
VENDOR += tuple(key+ext for key in "oak planks linen marble brick turf".split()
                for ext in (".jpg","-n.jpg",".webp"))


OVERVIEW = ("index.html", "overview.css", "overview.js", "approach.jpg", "living.jpg",
            "kitchen.jpg", "nook.jpg", "site.jpg", "bedroom.jpg", "before.jpg", "changes.jpg", "after.jpg",
            "garage.jpg", "primary.jpg", "bath.jpg", "porch.webp", "family.webp", "stairs.webp", "front.webp",
            "sheet-plan.jpg", "sheet-elevation.jpg", "plan.jpg", "designs.jpg", "side-by-side.jpg", "client-review.jpg", "room-cut.jpg", "sun.jpg", "editor.jpg", "stereo.jpg", "poster.jpg", "tour.mp4")


# A previously cached script must not be paired with markup from a newer build.
# Apply this only after all per-project customizations have finished.
_RUNTIME_URL = re.compile(
    r'(<(?:script|link)\b[^>]*?\b(?:src|href)=["\'])([.\w/-]+\.(?:js|css))(?:\?[^"\']*)?(["\'])',
    re.IGNORECASE,
)


def version_runtime(destination):
    root = destination.resolve()
    versions = {}
    for page in sorted(root.rglob("*.html")):
        def stamp(match):
            prefix, name, quote = match.groups()
            asset = (page.parent / name).resolve()
            if not asset.is_relative_to(root) or not asset.is_file():
                raise ValueError(f"Missing runtime dependency {name} in {page.name}")
            if asset not in versions:
                versions[asset] = hashlib.sha256(asset.read_bytes()).hexdigest()[:16]
            return f"{prefix}{name}?v={versions[asset]}{quote}"

        html = page.read_text(encoding="utf8")
        updated = _RUNTIME_URL.sub(stamp, html)
        if updated != html:
            page.write_text(updated, encoding="utf8")
    print("Verified and versioned", len(versions), "runtime dependencies")


class PageFiles(HTMLParser):
    """Verify literal links in the final HTML, including lazy-loaded images."""

    def __init__(self, root, page):
        super().__init__()
        self.root, self.page = root, page

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key not in {"src", "href", "poster"} or not value:
                continue
            url = urlsplit(value)
            if url.scheme or url.netloc or not url.path:
                continue
            target = (self.page.parent / unquote(url.path)).resolve()
            if target.is_dir():
                target = (target / "index.html").resolve()
            if not target.is_relative_to(self.root) or not target.is_file():
                raise ValueError(f"Broken local link {value} in {self.page.relative_to(self.root)}")


def check_release(destination):
    root = destination.resolve()
    for page in root.rglob("*.html"):
        checker = PageFiles(root, page)
        checker.feed(page.read_text(encoding="utf8"))
        checker.close()
    for folder in ("", "garden", "quest", "blueprint/tour"):
        site = root / folder
        manifest = json.loads((site / "model.json").read_bytes())
        if manifest.get("file") != "scene.glb" or not manifest.get("static"):
            raise ValueError(f"Expected a published scene in {site}")
        digest = hashlib.sha256()
        with (site / "scene.glb").open("rb") as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(block)
        if digest.hexdigest() != manifest.get("hash"):
            raise ValueError(f"Scene does not match model.json in {site}")


def publish_overview(destination):
    source = Path(__file__).resolve().parent
    page = destination / "overview"
    page.mkdir()
    for name in OVERVIEW:
        shutil.copyfile(source / "overview" / name, page / name)


def default_project(destination):
    # Install only on the hosted entry point after the other viewers are built.
    # Keep existing Courtyard URLs, saved poses and the Quest pairing working.
    index = destination / "index.html"
    page = index.read_text(encoding="utf8")
    route = """<script>
    const params = new URLSearchParams(location.search);
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (params.get("project") !== "courtyard" &&
        !["compare", "performance", "scheme"].some(key => fragment.has(key))) {
        location.replace("blueprint/tour/" + location.search + location.hash);
    }
    </script>"""
    index.write_text(page.replace("<head>", "<head>" + route, 1), encoding="utf8")


def build(destination):
    profile_site(destination,False)
    profile_site(destination/"quest",True)
    profile_site(destination/"garden",False,garden=True)


def garden_rules():
    rules=[dict(node="Chair "+side,preset="armchair") for side in ("east","west")]
    rules.append(dict(node="Bench poolside",preset="bench"))
    rules.extend(dict(node="Tree massing "+str(i),preset="cypress") for i in range(3))
    for i,(x,y,z,s) in enumerate([(6.55,-.02,1.04,.7),(7.06,-.02,2,.63),(7.44,-.02,.74,.54),
                                  (-6.42,-.02,1.19,.71),(-7.29,-.02,.96,.64),(-6.9,-.02,.19,.71),
                                  (-5.22,.2,1.6,.77),(-4.58,.2,1.68,.5)]):
        rules.append(dict(node="Shrub "+str(i),preset="shrub",at=[x,y,z],scale=s,yaw=i*67))
    return dict(version=1,strict=True,rules=rules)


def profile_site(destination,quest,garden=False):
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
        model = root / ("Garden study.glb" if garden else "Courtyard House.glb")
        profile=finishes(root)
        for earlier in (True,False):
            previous=earlier and not garden
            example.make(source,shift=-.9 if previous else 0,earlier=previous,bake_table=True,dense=True,garden=garden)
            assets=[]
            if garden and not earlier:
                bridge.put_json(root/"assets.json",garden_rules())
                assets=["--assets",str(root/"assets.json")]
            surface=table_maps(root,source)
            processed=root/("before.glb" if earlier else "after.glb")
            result = subprocess.run(["node", str(bridge.BASE / "process.mjs"), str(source), str(processed), "--sky", "--lod", *(["--quest"] if quest else []),
                                     "--materials",str(profile),"--surface-bakes",str(surface),*assets],
                                    capture_output=True, text=True)
            if result.returncode: raise RuntimeError(result.stderr)
            report = json.loads(result.stdout)
            expected_warnings=["6 web replacements increased the triangle count before LOD. Check the asset report."] if assets else []
            if report["warnings"]!=expected_warnings or report["mapsAdded"]!=7 or report["converted"]!=5 or len(report["surfaceBakes"])!=1:
                raise ValueError("Check the generated finishes "+str(report["warnings"]))
            geo=report["geometry"]
            if (geo["levels"]<60 if assets else geo["levels"]!=60) or not geo["far"]<geo["near"] or geo["cullable"]!=1:
                raise ValueError("Check adaptive geometry and small-object visibility.")
            shutil.copyfile(processed,model)
            payload=model.read_bytes()
            doc=json.loads(payload[20:20+struct.unpack_from("<I",payload,12)[0]])
            groups={"Landscape":("Crown","Trunk"),"Furniture":("Table","Sofa","Book","Detail_Book","Cushion","Rug","Cabinet","Artwork","Pool bench"),
                    "Roof":("Roof","Canopy","Shadow gap"),"Facade":("Window","Mullion","Scheme_","Post"),"Site":("Plinth","Pool","Floor","Walkable")}
            if garden:
                groups["Landscape"]+=("Tree massing","Shrub")
                groups["Furniture"]+=("Chair","Bench")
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
        if garden:
            manifest["paired"]=False
            manifest["processing"]["assets"]=report["assets"]
            manifest["warnings"]=report["warnings"]
            views=[dict(name=name,eye=eye,target=target,mode=mode) for name,eye,target,mode in [
                ("Pool terrace",[7.6,2.68,9.62],[2.57,1.53,.68],"orbit"),
                ("Lounge chairs",[2.02,1.39,3.51],[4.1,.74,1.42],"orbit"),
                ("Garden bench",[-1.88,1.31,4.37],[-3.55,.78,1.28],"orbit"),
                ("Cypress border",[9.54,2.9,6.85],[6.34,1.89,.22],"orbit"),
                ("Path to the house",[1.71,1.64,4.48],[1.68,1.47,-2],"walk"),
                ("Over the pool",[1.4,5.46,13.2],[0,1.47,-.2],"orbit")]]
            for view,scale in zip(views,[2,1.55,1.5,1.4,1,1.82]):
                view["portraitScale"]=scale
            manifest["review"]=dict(views=views,style="hdr",intensity=.32,rotation=35,sunlight=2.35,
                                    client=dict(ev=-.25))
        manifest["showcase"]="garden" if garden else "quest" if quest else "courtyard"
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
    from blueprint.publish import publish_blueprint
    publish_blueprint(destination, ASSETS, VENDOR)
    publish_overview(destination)
    default_project(destination)
    version_runtime(destination)
    check_release(destination)
