"""Keep static pages and their scripts in step when the CDN caches old files."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from build_demo import version_runtime, check_release


class Release(unittest.TestCase):
    def test_version_uses_final_bytes_and_relative_path(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / "tour"
            folder.mkdir()
            script = root / "viewer.js"
            script.write_bytes(b"original")
            (folder / "style.css").write_bytes(b"css")
            page = folder / "index.html"
            page.write_text('<script defer src="../viewer.js"></script>'
                            "<link rel='stylesheet' href='style.css?old=test'>"
                            '<a href="https://example.org/test.js">Script</a>', encoding="utf8")
            version_runtime(root)
            first = page.read_text(encoding="utf8")
            self.assertIn("../viewer.js?v=" + hashlib.sha256(b"original").hexdigest()[:16], first)
            self.assertIn("style.css?v=" + hashlib.sha256(b"css").hexdigest()[:16], first)
            self.assertIn('https://example.org/test.js"', first)
            version_runtime(root)
            self.assertEqual(first, page.read_text(encoding="utf8"))
            script.write_bytes(b"changed")
            version_runtime(root)
            self.assertNotEqual(first, page.read_text(encoding="utf8"))

    def test_missing_image_and_stale_scene_stop_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ("", "garden", "quest", "blueprint/tour"):
                site = root / name
                site.mkdir(parents=True, exist_ok=True)
                (site / "index.html").write_text('<a href="#top">Home</a>', encoding="utf8")
                (site / "scene.glb").write_bytes(b"snapshot")
                (site / "model.json").write_text(json.dumps(dict(
                    static=True, file="scene.glb", hash=hashlib.sha256(b"snapshot").hexdigest())))
            (root / "index.html").write_text('<a href="garden/#view=1">Garden</a><img src="plan.jpg?v=3">')
            with self.assertRaisesRegex(ValueError, "plan.jpg"):
                check_release(root)
            (root / "plan.jpg").touch()
            check_release(root)
            (root / "quest/scene.glb").write_bytes(b"obsolete")
            with self.assertRaisesRegex(ValueError, "does not match"):
                check_release(root)

    def test_missing_dependency_stops_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "index.html").write_text('<script src="missing.js"></script>', encoding="utf8")
            with self.assertRaisesRegex(ValueError, "missing.js"):
                version_runtime(root)
