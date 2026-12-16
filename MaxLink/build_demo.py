"""Build only the procedural example. Never read the artist's manifest or inbox."""
import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import bridge
import example

ASSETS = ("index.html", "style.css", "viewer.js", "immersive.js", "presentation.js", "inspection.js","study.js","pins.js","textures.js","visual.js","film.js","client.js")
VENDOR = ("engine-08.js", "Babylon-LICENSE.md", "NOTICE.md",
          "Plex-LICENSE.txt", "ibm-plex-sans-latin-400-normal.woff2", "ibm-plex-sans-latin-600-normal.woff2")


def build(destination):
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
        example.make(source)
        result = subprocess.run(["node", str(bridge.BASE / "process.mjs"), str(source), str(model), "--sky"],
                                capture_output=True, text=True)
        if result.returncode:
            raise RuntimeError(result.stderr)
        report = json.loads(result.stdout)
        bridge.publish(model, out, root / "cache")
        bridge.snapshot(destination, site=out)
        manifest = bridge.read_json(destination / "model.json")
        manifest.update(origin="MaxLink demo", demo=True,
                        processing={key: report[key] for key in ("before","after","skyVertices")})
        bridge.put_json(destination / "model.json", manifest)
        expected = {*ASSETS, *("vendor/" + name for name in VENDOR),
                    "scene.glb", "model.json", "status.json"}
        actual = {p.relative_to(destination).as_posix() for p in destination.rglob("*") if p.is_file()}
        if actual != expected or (destination / "scene.glb").read_bytes() != model.read_bytes():
            raise ValueError("Unexpected content in the demo output.")
        print(json.loads((destination / "model.json").read_text(encoding="utf-8"))["info"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="A new directory for the public site")
    build(parser.parse_args().destination)
