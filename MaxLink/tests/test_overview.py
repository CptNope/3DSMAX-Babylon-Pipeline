"""Check the published guide without loading a GLB or starting a renderer."""
from html.parser import HTMLParser
from pathlib import Path
import tempfile
import unittest
from urllib.parse import urlsplit

from build_demo import publish_overview


class Overview(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if "id" in fields:
            self.ids.add(fields["id"])
        for key in ("src", "href", "poster"):
            if key in fields:
                self.links.append(fields[key])
        if "data-image" in fields:
            self.links.append(fields["data-image"] + ".jpg")


class TestOverview(unittest.TestCase):
    def test_public_guide(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            publish_overview(root)
            page = root / "overview"
            doc = Overview()
            doc.feed((page / "index.html").read_text(encoding="utf8"))
            destinations = set()
            for target in doc.links:
                with self.subTest(target=target):
                    url = urlsplit(target)
                    if url.scheme == "data":
                        continue
                    if url.scheme:
                        self.assertEqual(url.scheme, "https")
                        self.assertNotIn(url.hostname, {"localhost", "127.0.0.1"})
                        continue
                    if not url.path:
                        self.assertIn(url.fragment, doc.ids)
                    elif url.path.startswith("../"):
                        destinations.add(url.path)
                    else:
                        self.assertTrue((page / url.path).is_file())
            self.assertEqual(destinations, {"../", "../blueprint/tour/", "../blueprint/credits.txt",
                                            "../garden/", "../quest/", "../blueprint/library/", "../blueprint/gallery/"})
            images = {urlsplit(t).path for t in doc.links if urlsplit(t).path.endswith(".jpg")}
            self.assertEqual(images, {p.name for p in page.glob("*.jpg")})
            for image in images:
                self.assertEqual((page / image).read_bytes(),
                                 (Path(__file__).resolve().parents[1] / "overview" / image).read_bytes())
            self.assertFalse(list(page.rglob("*.glb")))
            self.assertTrue({"workflow", "live", "sharing", "tools", "examples", "future", "start"} <= doc.ids)
