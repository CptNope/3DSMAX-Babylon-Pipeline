"""Stage the independently modeled, CC BY-SA walkthrough from an explicit file list."""
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess

HERE = Path(__file__).resolve().parent
PUBLIC = ("index.html", "credits.txt")
MODEL = "5d3699ebd3ba0991308d0330efef395df6fdd81719fbc8a3b1d2af075c0f8266"


def source(name):
    file = HERE / name
    if not file.is_file() or file.is_symlink():
        raise ValueError("Missing or linked walkthrough input " + name)
    return file


def review_layers(doc, objects=()):
    """Group the public mesh batches without exposing Max node names or handles."""
    layers = {}
    # Group complete assemblies, even when their components share materials
    # with furniture. Door braces and vehicle glass must follow their owners.
    props = [i for i, node in enumerate(doc["nodes"]) if node.get("name") == "Prop" and "mesh" in node]
    owners = {props[i]: row["label"] for row in objects for i in row["props"]}
    for index, node in enumerate(doc["nodes"]):
        if "mesh" not in node:
            continue
        name = node["name"]
        owner = owners.get(index, "")
        if owner.startswith("Yard "):
            layer = "Landscape"
        elif owner.startswith("Garage ") or name.startswith("Swing "):
            layer = "Doors and gates"
        elif name.endswith(" roof"):
            layer = "Roof"
        elif name.endswith(" ceiling"):
            layer = "Ceilings"
        elif name.startswith(("Trunks", "Canopy", "Floor • Lawn", "Furniture leaf",
                              "Furniture bloom", "Furniture sage", "Joinery mulch")):
            layer = "Landscape"
        elif name=="Prop" and doc["meshes"][node["mesh"]].get("name","").startswith(("Orchard ", "Border ", "Azure SUV", "Asphalt", "Broom finish")):
            layer = "Landscape"
        elif owner.startswith(("Outdoor lamp", "Light", "Ceiling fan", "Main bath ", "Hall bath ",
                               "Downstairs bath ", "Kitchen Corner", "Kitchen Sink", "Living Hearth", "Living Flue")):
            layer = "Fixtures and trim"
        elif name.startswith(("Prop", "Furniture ")):
            layer = "Furniture and decor"
        elif name.startswith(("Floor ", "Walkable_", "Steps ", "Stairs ")):
            layer = "Floors and stairs"
        elif name.startswith("Fence "):
            layer = "Fence"
        elif name.startswith("Shell "):
            layer = "Walls and siding"
        else:
            layer = "Fixtures and trim"
        layers.setdefault(layer, []).append(index)
    return layers


def publish_blueprint(root, runtime, vendor):
    output = root / "blueprint"
    tour = output / "tour"
    tour.mkdir(parents=True, exist_ok=False)
    for name in PUBLIC:
        shutil.copyfile(source(name), output / name)
    (tour / "vendor").mkdir()
    for name in vendor:
        shutil.copyfile(root / "vendor" / name, tour / "vendor" / name)
    for name in runtime:
        shutil.copyfile(root / name, tour / name)
    for name in ("model.json", "startup.js", "house.js", "openings.js", "landscape.js", "interior.js", "radiance.js", "indirect.js", "camera.js", "optics.js", "transport.js", "fixtures.json", "light.png", "evening.webp", "light-uv.bin"):
        shutil.copyfile(source(name), tour / name)
    shutil.copyfile(HERE.parent / "lightmaps" / "baked-light.js", tour / "baked-light.js")
    (tour / "status.json").write_text("{}", encoding="utf8")
    data = json.loads((tour / "model.json").read_text(encoding="utf8"))
    data["review"].update(contact=True,room=True)
    data["showcase"]="blueprint"
    with gzip.open(source("model.gz"), "rb") as stream:
        model = stream.read(40 * 1024 * 1024)
    if (hashlib.sha256(model).hexdigest() != MODEL or data["hash"] != MODEL or
            data["file"] != "scene.glb" or data["info"]["bytes"] != len(model)):
        raise ValueError("Unexpected walkthrough model")
    size = struct.unpack_from("<I", model, 12)[0]
    doc = json.loads(model[20:20 + size])
    objects = json.loads(source("objects.json").read_text(encoding="utf8"))
    if objects["hash"] != MODEL:
        raise ValueError("Furniture ranges must match the approved GLB")
    # Verify the object index against the actual position accessors.
    limits = {}
    props = []
    for node in doc["nodes"]:
        if node["name"] == "Prop":
            props.append(node)
        if node["name"].startswith("Furniture "):
            attributes = doc["meshes"][node["mesh"]]["primitives"][0]["attributes"]
            limits[node["name"][10:]] = doc["accessors"][attributes["POSITION"]]["count"]
    ends = {}
    order = []
    for item in objects["pieces"]:
        order.extend(item["props"])
        for key, start, end in item["parts"]:
            if not ends.get(key, 0) == start < end <= limits[key]:
                raise ValueError("Invalid object range " + key)
            ends[key] = end
    if order != list(range(len(props))) or len({p["label"] for p in objects["pieces"]}) != len(objects["pieces"]):
        raise ValueError("Invalid furniture index")
    data["objects"] = objects["pieces"]
    data["audit"] = {"layers": review_layers(doc)}
    leaves = {n["name"].split()[1] for n in doc["nodes"] if n.get("name", "").startswith("Swing ")}
    doors = data["doors"]
    if (len(doors) != 30 or sum(d["gate"] for d in doors) != 3 or
            len(leaves) != len(doors) or leaves != {d["id"] for d in doors} or
            len(data["review"]["views"]) != 13):
        raise ValueError("Check the Blueprint door schedule and camera stops")
    if any("uri" in item for key in ("buffers", "images") for item in doc.get(key, [])):
        raise ValueError("Walkthrough content must be self-contained")
    (tour / "scene.glb").write_bytes(model)
    lighting = data["bakedLight"]
    atlas = json.loads(source("atlas.json").read_text(encoding="utf8"))
    for name in ("light.png", "evening.webp", "light-uv.bin"):
        if hashlib.sha256(source(name).read_bytes()).hexdigest() != atlas["files"][name]:
            raise ValueError("Mismatched Blueprint lighting file " + name)
    layout = [{k: row[k] for k in ("name", "start", "count")} for row in atlas["receivers"]]
    if (lighting["hash"] != MODEL or lighting["receivers"] != layout or
            lighting["vertices"] != sum(r["count"] for r in layout) or
            lighting["vertices"] * 8 != source("light-uv.bin").stat().st_size or
            lighting["bytes"] != source("light.png").stat().st_size or
            lighting["eveningBytes"] != source("evening.webp").stat().st_size):
        raise ValueError("Mismatched Blueprint lightmap")
    (tour / "model.json").write_text(json.dumps(data,ensure_ascii=False),encoding="utf8")
    def customize(name, changes):
        path = tour / name
        text = path.read_text(encoding="utf8")
        for before, after in changes:
            if before not in text:
                raise ValueError("Check walkthrough integration in " + name + " for " + before)
            text = text.replace(before, after)
        path.write_text(text, encoding="utf8")

    customize("index.html", [
        ('<div id="loading" role="status">Loading 3D viewer…</div>',
         '<div id="loading" role="status"><span id="launchText">Downloading Blueprint…</span>'
         '<progress id="launchProgress" aria-label="Model download"></progress>'
         '<div id="launchActions"><button id="launchRetry" hidden>Retry</button>'
         '<a id="launchLight" href="#render=review">Use lighter graphics</a>'
         '<span id="launchMode" hidden>Lighter graphics selected</span>'
         '<a href="../../overview/tour.mp4" target="_blank" rel="noopener">Watch video</a></div></div>'
         '<script src="startup.js"></script>'),
        ('<script defer src="viewer.js">', '<script defer src="camera.js"></script><script defer src="optics.js"></script><script defer src="indirect.js"></script><script defer src="radiance.js"></script><script defer src="viewer.js">'),
        ('<small id="renderSource">', source("camera.html").read_text(encoding="utf8")+'<small id="renderSource">'),
        ("MaxLink / Scene review", "Blueprint House | MaxLink"),
        ('<script defer src="asset-rules.js">', '<script defer src="vendor/blueprint.js"></script><script defer src="asset-rules.js">'),
        ('<a href="vendor/collection.txt"', '<a href="../library/" target="_blank" rel="noopener">Downloads</a><a href="vendor/collection.txt"'),
        ('<span id="firmLabel">', '<a href="../credits.txt" id="workLink">Credits</a><span id="firmLabel">'),
        ('</aside>', '<a href="../credits.txt" id="panelCredits">Blueprint credits and license</a></aside>'),
        ('Balanced · 85%', 'Balanced · 85% · 1K shadows'),
        ('Performance · 70%', 'Performance · 70% · no sun shadows'),
        ('Full detail · 100%', 'Full detail · 100% · 1.5K shadows'),
        ('id="bearing" min="0" max="359" step="1" value="70"', 'id="bearing" min="0" max="359.5" step=".5" value="157.5"'),
        ('id="elevation" min="1" max="89" step="1" value="24"', 'id="elevation" min="1" max="89" step="1" value="40"'),
        ('value="1.55" step=".05" id="sun"', 'value="2.25" step=".05" id="sun"'),
        ('</head>', '<script defer src="landscape.js"></script><script defer src="openings.js"></script><script defer src="house.js"></script><script defer src="interior.js"></script><script defer src="baked-light.js"></script></head>')])
    meadow = json.loads(source("meadow.json").read_text(encoding="utf8"))
    if len(meadow)!=106 or any(len(row)!=4 or not all(type(x) in (float,int) for x in row) for row in meadow):
        raise ValueError("Check the public meadow placement schedule")
    customize("landscape.js", [("/* meadow survey */[]", json.dumps(meadow,allow_nan=False))])
    customize("viewer.js", [
        # Audit records the initial collision flags and restores them on layer changes.
        ("m.checkCollisions=true;m.receiveShadows=true;",
         'm.checkCollisions=!/^(Steps |Stairs |Swing )/.test(m.name);m.receiveShadows=true;'),
        # Frame inspections around the house, excluding the much larger background.
        ("if(!m.isEnabled()||!m.getTotalVertices())continue;",
         'if(!m.isEnabled()||!m.getTotalVertices()||/^(Floor • Lawn|Trunks|Canopy|Fence |Floor • Walk )/.test(m.name)||/^(Orchard |Border |Asphalt|Broom finish|Azure SUV)/.test(m.material?.name))continue;'),
        ("presentation.load(data,first,surfaces);", "if(first)interior.install(active);presentation.load(data,first,surfaces);"),
        ("sky.intensity=1.04", "sky.intensity=.57"),
        ("walk.minZ=.035;", "walk.fov=1.02;walk.minZ=.035;"),
        ("cinematic?4096:1536", "cinematic?4096:innerWidth<800?1536:Math.min(3072,engine.getCaps().maxTextureSize)"),
        ("new V(.7,-1,-.42)", "new V(-.29315,-.64279,-.70773)"),
        ("data.info.triangles<80000 && data.info.meshes<250", "true"),
        ("shadows.bias=.00035;shadows.normalBias=.012;",
         "sun.shadowFrustumSize=40;shadows.bias=innerWidth<800?.00056:.00032;shadows.normalBias=.01;shadows.useLightFacingNormalBias=true;shadows.frustumEdgeFalloff=.12;shadows.getShadowMap().refreshRate=0;"),
        ("walk.ellipsoid=new V(.19,.66,.19);walk.ellipsoidOffset=new V(0,-.61,0);",
         "walk.ellipsoid=new V(.17,.59,.17);walk.ellipsoidOffset=new V(0,-.22,0);"),
        ("if(m.isEnabled()&&m.isVisible&&m.getTotalVertices() &&",
         'if(!m.name.includes("Lawn")&&m.isEnabled()&&m.isVisible&&m.getTotalVertices() &&'),
        ('$("walk").onclick=()=>mode(walk)', '$("walk").onclick=()=>{if(scene.activeCamera===orbit)presentation.visit(1);else mode(walk);}'),
        ('$("reset").onclick=reset', '$("reset").onclick=()=>presentation.visit(0)')])
    customize("visual.js", [
        ("contact.radius=.25;contact.totalStrength=1.05;", "contact.radius=.14;contact.totalStrength=.34;"),
        ("sky.diffuse.set(.62,.70,.93)", "sky.diffuse.set(.98,.76,.83)"),
        ("sky.intensity*=.56", "sky.intensity*=.76"),
        ("sun.diffuse.set(.46,.59,1);sun.specular.set(.48,.63,1)",
         "sun.diffuse.set(.95,.68,.72);sun.specular.set(.97,.79,.86)")])
    customize("workspace.js", [
        ('bearing:"70",elevation:"24"', 'bearing:"157.5",elevation:"40"')])
    customize("immersive.js", [
        ("if(scene.activeCamera!==walk && preferred>=0)landing.value=String(preferred);",
         'if(scene.activeCamera!==walk)landing.value="view-1";')])
    customize("inspection.js", [
        # The largest horizontal surface here is the surrounding lawn.
        ("const largest=floors.reduce", 'const largest=floors.find(m=>m.name.startsWith("Walkable_Start"))||floors.reduce'),
        ('(l.area?"Level "+(i+1):"Model base")+" · "+l.y.toFixed(2)+" m"',
         '(l.y>2?"Second floor":l.y>-.15?"Ground floor":l.y>-.6?"Garage":"Garden")')])
    customize("client.js", [('yes?"Exit":"Present"', 'yes?"Show tools":"Present"')])
    customize("presentation.js", [
        ('const t=(animation.elapsed-(reduced?4500:1700))/(reduced?1:3500);',
         'const t=animation.elapsed>=4300?1:0;'),
        ('Hold arrows to move', 'Move with the thumbstick')])
    with (tour / "style.css").open("a", encoding="utf8") as f:
        f.write("""
#workLink{font-size:14px;font-weight:600;margin-right:16px;color:var(--teal);text-decoration:none}
#workLink:hover{text-decoration:underline}
body:not(.presenting) #workLink{margin-right:0}
@media(max-width:1080px){body:not(.presenting) #sync{display:none}}
#panelCredits{display:none}
@media(max-width:950px){
  body:not(.presenting) #workLink{display:none}
  #panelCredits{display:block;margin-top:16px;color:var(--teal)}
}
@media(max-width:440px){
  header:has(#projectSwitch){padding-inline:6px;gap:2px}
  header:has(#projectSwitch) button{padding-inline:5px;font-size:12px}
  header:has(#projectSwitch) #projectSwitch:after{display:none}
}
#lightControl{margin-bottom:10px}
#bouncePanel{margin:6px 0 10px}
#bouncePanel label{display:flex;align-items:center;gap:5px;font-size:13px}
#bouncePanel label{margin-top:6px}
#photoControls{background:#f3f6f6;padding:3px 9px 9px;border-radius:7px}
#photoControls label{justify-content:space-between}
#photoControls select{max-width:94px}
#archStill{width:100%;background:var(--teal);color:white;margin-top:10px}
#archHint{font-variant-numeric:tabular-nums;margin-bottom:9px}
#bouncePanel select{flex:1;min-width:0;font-size:12px;padding:5px}
#bouncePanel input[type=range]{flex:1;min-width:38px;width:auto}
#bouncePanel output{min-width:36px;text-align:right;font-variant-numeric:tabular-nums}
body.presenting #view:focus{outline:none}
#loading{z-index:20;text-align:center;padding:20px;color:#244545}
#launchText{max-width:30em;overflow-wrap:anywhere}
#launchProgress{width:min(280px,70vw);height:8px;accent-color:var(--teal)}
#launchActions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 18px;align-items:center;font-size:14px}
#launchActions a{color:#095e5d;text-decoration:underline;text-underline-offset:3px;padding:10px 0}
#launchRetry{background:#095e5d;color:white;padding:8px 16px}
#loading:has(#launchRetry:not([hidden]))::before{display:none}
@media(max-width:550px){body.presenting #firmLabel{display:none}#workLink{margin-right:auto}}
""")
    subprocess.run(["node", str(HERE / "furnish.mjs"), str(tour)], check=True)
    enriched = json.loads((tour / "model.json").read_text(encoding="utf8"))
    result = (tour / "scene.glb").read_bytes()
    size = struct.unpack_from("<I", result, 12)[0]
    doc = json.loads(result[20:20 + size])
    if (enriched["hash"] != hashlib.sha256(result).hexdigest() or
            enriched["bakedLight"]["hash"] != enriched["hash"] or
            any("uri" in item for key in ("buffers", "images") for item in doc.get(key, []))):
        raise ValueError("Invalid furnished model")
    customize("startup.js", [("MODEL_REVISION", enriched["hash"][:16])])
    enriched["audit"] = {"layers": review_layers(doc, enriched["objects"])}
    (tour / "model.json").write_text(json.dumps(enriched, ensure_ascii=False), encoding="utf8")
    library = output / "library"
    library.mkdir()
    for ext in ("html", "css", "js"):
        shutil.copyfile(source("library." + ext), library / ("index.html" if ext == "html" else "library." + ext))
    for asset in (tour / "vendor").glob("bp-*.glb"):
        preview = asset.with_suffix(".webp")
        shutil.copyfile(source("thumbs/" + preview.name), preview)
    from blueprint.gallery import publish_gallery
    publish_gallery(output, source)
    print("Blueprint House walkthrough", enriched["hash"])
