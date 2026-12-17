"""Publish reviewed image sheets. Only existing Blueprint library entries get GLB links."""
from html import escape
import json
import re
import shutil


def publish_gallery(output, source):
    gallery = output / "gallery"
    vendor = output / "tour" / "vendor"
    target = gallery / "views"
    target.mkdir(parents=True, exist_ok=True)
    rows = json.loads(source("gallery/models.json").read_text(encoding="utf8"))
    catalog = json.loads(source("props/catalog.json").read_text(encoding="utf8"))
    script = (vendor / "blueprint.js").read_text(encoding="utf8")
    published = json.loads(script.removeprefix("const blueprintModels=").strip().removesuffix(";"))
    if {"bp-" + key for key, row in rows.items() if "view" in row} != set(published):
        raise ValueError("Gallery and downloadable models disagree")
    cards, categories = [], set()
    for key, row in rows.items():
        if not re.fullmatch("[a-z0-9]+", key):
            raise ValueError("Invalid gallery ID")
        file = key + ".webp"
        sheet = source("gallery/views/" + file)
        data = sheet.read_bytes()
        if data[:4] != b"RIFF" or data[8:12] != b"WEBP" or any(
                tag in data for tag in (b"EXIF", b"XMP ")):
            raise ValueError("Expected a plain WebP preview for " + key)
        shutil.copyfile(sheet, target / file)
        attrs = ""
        terms = ""
        status = "Design study"
        if "view" in row:
            name, category, terms, size = published["bp-" + key]
            count = len(catalog[key]["placements"])
            view = row["view"]
            if not isinstance(view, int) or not 0 <= view < 13 or not (vendor / ("bp-" + key + ".glb")).is_file():
                raise ValueError("Missing gallery model or camera for " + key)
            status = "In walkthrough"
            attrs = f' data-count="{count}" data-view="{view}" data-size="{escape(size)}"'
        else:
            name, category = row["name"], row["category"]
        categories.add(category)
        note = escape(row.get("note", ""))
        lazy = ' loading="lazy"' if len(cards) >= 8 else ""
        cards.append(
            f'<a class="model" href="views/{file}" data-key="{key}" data-category="{escape(category)}"'
            f' data-note="{note}" data-terms="{escape(terms)}"{attrs}>'
            f'<span class="photo"><img src="views/{file}" width="1280" height="960" alt=""{lazy}></span>'
            f'<strong>{escape(name)}</strong><span class="state">{status}</span></a>')
    template = source("gallery/index.html").read_text(encoding="utf8")
    options = "".join(f'<option>{escape(c)}</option>' for c in sorted(categories))
    page = (template.replace("{{cards}}", "\n".join(cards)).replace("{{categories}}", options)
            .replace("{{total}}", str(len(rows))).replace("{{used}}", str(len(published)))
            .replace("{{studies}}", str(len(rows) - len(published))))
    (gallery / "index.html").write_text(page, encoding="utf8")
    for file in ("gallery.css", "gallery.js"):
        shutil.copyfile(source("gallery/" + file), gallery / file)
