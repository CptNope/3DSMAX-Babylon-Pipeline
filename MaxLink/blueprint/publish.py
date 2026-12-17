"""Stage the independently modeled, CC BY-SA portfolio from an explicit file list."""
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import struct

HERE = Path(__file__).resolve().parent
PUBLIC = ("index.html", "portfolio.css", "credits.txt", "albert-sans.woff2",
          "albert-sans-license.txt", "approach.jpg", "porch.webp", "living.webp",
          "kitchen.webp", "bedroom.webp", "site.webp")
MODEL = "9424293b5964356b654d49d047306b35a08a670cc24b9bcc48a160c50a1bbe84"


def source(name):
    file = HERE / name
    if not file.is_file() or file.is_symlink():
        raise ValueError("Missing or linked portfolio input " + name)
    return file


def publish_portfolio(root, runtime, vendor):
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
    for name in ("model.json", "house.js", "landscape.js", "interior.js", "light.png", "evening.webp", "light-uv.bin"):
        shutil.copyfile(source(name), tour / name)
    shutil.copyfile(HERE.parent / "lightmaps" / "baked-light.js", tour / "baked-light.js")
    (tour / "status.json").write_text("{}", encoding="utf8")
    data = json.loads((tour / "model.json").read_text(encoding="utf8"))
    data["review"].update(contact=True,room=True)
    data["showcase"]="blueprint"
    with gzip.open(source("model.gz"), "rb") as stream:
        model = stream.read(24 * 1024 * 1024)
    if (hashlib.sha256(model).hexdigest() != MODEL or data["hash"] != MODEL or
            data["file"] != "scene.glb" or data["info"]["bytes"] != len(model)):
        raise ValueError("Unexpected portfolio model")
    size = struct.unpack_from("<I", model, 12)[0]
    doc = json.loads(model[20:20 + size])
    if any("uri" in item for key in ("buffers", "images") for item in doc.get(key, [])):
        raise ValueError("Portfolio content must be self-contained")
    (tour / "scene.glb").write_bytes(model)
    lighting = data["bakedLight"]
    evening = source("evening.webp").read_bytes()
    if hashlib.sha256(evening).hexdigest() != "a02778d03b7763006eccf863314f1f8eba2e9633ba950f488c8eda0f7328883a":
        raise ValueError("Mismatched Blueprint evening bake")
    lighting["eveningBytes"] = len(evening)
    (tour / "model.json").write_text(json.dumps(data,ensure_ascii=False),encoding="utf8")
    if (lighting["hash"] != MODEL or lighting["vertices"] * 8 != source("light-uv.bin").stat().st_size
            or lighting["bytes"] != source("light.png").stat().st_size):
        raise ValueError("Mismatched Blueprint lightmap")

    def customize(name, changes):
        path = tour / name
        text = path.read_text(encoding="utf8")
        for before, after in changes:
            if before not in text:
                raise ValueError("Check portfolio integration in " + name + " for " + before)
            text = text.replace(before, after)
        path.write_text(text, encoding="utf8")

    customize("index.html", [
        ("MaxLink / Scene review", "Blueprint House | Jeremy Anderson"),
        ('<span id="firmLabel">', '<a href="../" id="workLink">Credits</a><span id="firmLabel">'),
        ('value="1.55" step=".05" id="sun"', 'value="3.2" step=".05" id="sun"'),
        ('</head>', '<script defer src="landscape.js"></script><script defer src="house.js"></script><script defer src="interior.js"></script><script defer src="baked-light.js"></script></head>')])
    customize("viewer.js", [
        ("presentation.load(data,first,surfaces);", "if(first)interior.install(active);presentation.load(data,first,surfaces);"),
        ("sky.intensity=1.04", "sky.intensity=.61"),
        ("new B.ShadowGenerator(1536,sun)", "new B.ShadowGenerator(innerWidth<800?1024:2048,sun)"),
        ("new V(.7,-1,-.42)", "new V(.93,-1,-.64)"),
        ("data.info.triangles<80000 && data.info.meshes<250", "true"),
        ("shadows.bias=.00035;shadows.normalBias=.012;",
         "shadows.bias=.00034;shadows.normalBias=.01;shadows.getShadowMap().refreshRate=0;"),
        ("walk.ellipsoid=new V(.19,.66,.19);walk.ellipsoidOffset=new V(0,-.61,0);",
         "walk.ellipsoid=new V(.17,.59,.17);walk.ellipsoidOffset=new V(0,-.22,0);"),
        ("if(m.isEnabled()&&m.isVisible&&m.getTotalVertices() &&",
         'if(!m.name.includes("Lawn")&&m.isEnabled()&&m.isVisible&&m.getTotalVertices() &&'),
        ('$("walk").onclick=()=>mode(walk)', '$("walk").onclick=()=>{if(scene.activeCamera===orbit)presentation.visit(1);else mode(walk);}'),
        ('$("reset").onclick=reset', '$("reset").onclick=()=>presentation.visit(0)')])
    customize("immersive.js", [
        ("if(scene.activeCamera!==walk && preferred>=0)landing.value=String(preferred);",
         'if(scene.activeCamera!==walk)landing.value="view-1";')])
    customize("client.js", [('yes?"Exit":"Present"', 'yes?"Tools":"Present"')])
    customize("presentation.js", [
        ('orbit.setPosition(vector(v.eye));', 'orbit.setPosition(vector(v.eye));if(innerWidth<innerHeight)orbit.radius*=Math.min(1.95,innerHeight/innerWidth);'),
        ('const t=(animation.elapsed-(reduced?4500:1700))/(reduced?1:3500);',
         'const t=animation.elapsed>=4300?1:0;'),
        ('Hold arrows to move', 'Move with the thumbstick')])
    with (tour / "style.css").open("a", encoding="utf8") as f:
        f.write("""
#workLink{font-size:14px;font-weight:600;margin-right:16px;color:var(--teal);text-decoration:none}
#workLink:hover{text-decoration:underline}
body:not(.presenting) #workLink{display:none}
body.presenting #view:focus{outline:none}
@media(max-width:550px){body.presenting #firmLabel{display:none}#workLink{margin-right:auto}}
""")
    print("Blueprint House portfolio", MODEL)
