"""Catch broken relative documentation links and machine-only demo URLs."""
from pathlib import Path
import re
import unittest
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[2]
MAX = ROOT / "MaxLink"


def documents():
    for folder in [ROOT, MAX, MAX / "docs", MAX / "lightmaps", MAX / "blueprint"]:
        yield from folder.glob("*.md")


class Documentation(unittest.TestCase):
    def test_links(self):
        for doc in documents():
            for line, text in enumerate(doc.read_text(encoding="utf8").splitlines(), 1):
                for link in re.findall(r"\]\(([^) ]+)", text):
                    with self.subTest(file=doc.name, line=line, link=link):
                        url = urlsplit(link)
                        self.assertNotIn(url.hostname, {"localhost", "127.0.0.1"})
                        if url.scheme:
                            continue
                        target = (doc.parent / unquote(url.path)).resolve() if url.path else doc
                        self.assertTrue(target.is_relative_to(ROOT) and target.exists())
                        if target.suffix == ".md" and url.fragment:
                            headings = re.findall(r"^#+ (.+)$", target.read_text(encoding="utf8"), re.M)
                            slugs = {re.sub(r"[^\w -]", "", h.lower()).replace(" ", "-") for h in headings}
                            self.assertIn(unquote(url.fragment), slugs)
