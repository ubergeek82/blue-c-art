#!/usr/bin/env python3
"""Turn a self-contained Blue C Art HTML export into the site's content + photos.

Usage (macOS, no extra installs needed):
    python3 tools/build_site.py ~/Downloads/Blue_C_Art_Map_V57.html

What it does:
  * Pulls every embedded base64 photo out of the export and saves three sizes
    with macOS `sips`:
      images/thumb/    - up to 320px, for small thumbnails (list, photo strips)
      images/display/  - up to 960px, used on the page (cards, grids, map)
      images/full/     - up to 1800px, loaded only in the full-screen viewer
    Other formats (e.g. the WebP logo) are copied unchanged into images/display/.
  * Reads the export's text, links, map pins and galleries and writes them to
    data/content.json, which the site (index.html + js/) renders.

It never touches index.html, css/ or js/: the design lives there, the content
lives in data/content.json. You can also edit content.json by hand.
"""
import base64
import concurrent.futures
import hashlib
import html as htmllib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
from html.parser import HTMLParser

DISPLAY_PX, DISPLAY_Q = 960, 45  # sips quality scale runs high; 45 is visually clean
FULL_PX, FULL_Q = 1800, 65
THUMB_PX, THUMB_Q = 320, 50

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMAGES = ROOT / "images"
DISPLAY, FULL, THUMB = IMAGES / "display", IMAGES / "full", IMAGES / "thumb"
CONTENT = ROOT / "data" / "content.json"
EXT = {"jpeg": "jpg", "jpg": "jpg", "png": "png", "webp": "webp", "gif": "gif", "svg+xml": "svg"}
DATA_URI = re.compile(r'src="data:image/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)"')


# ---------------------------------------------------------------- photos --

def sips_dims(paths):
    """{filename: (width, height)} for many files in one sips call."""
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", *map(str, paths)],
                         check=True, capture_output=True, text=True).stdout
    dims, current, w = {}, None, None
    for line in out.splitlines():
        if not line.startswith(" "):
            current = pathlib.Path(line.strip()).name
        elif "pixelWidth" in line:
            w = int(line.split()[-1])
        elif "pixelHeight" in line:
            dims[current] = (w, int(line.split()[-1]))
    return dims


def jpeg_variant(src, dest, max_px, quality):
    """Resize (never upscale) and recompress; keep the original if that's smaller."""
    cmd = ["sips", "-s", "format", "jpeg", "-s", "formatOptions", str(quality)]
    if max(sips_dims([src])[src.name]) > max_px:
        cmd += ["-Z", str(max_px)]
    subprocess.run(cmd + [str(src), "--out", str(dest)], check=True, capture_output=True)
    if dest.stat().st_size >= src.stat().st_size:
        shutil.copyfile(src, dest)


def extract_photos(html):
    """Write images/ and return html with data URIs swapped for file paths."""
    if IMAGES.exists():
        shutil.rmtree(IMAGES)
    DISPLAY.mkdir(parents=True)
    FULL.mkdir()
    THUMB.mkdir()
    tmp = pathlib.Path(tempfile.mkdtemp())
    originals = {}  # name -> is_jpeg

    def swap(m):
        kind, payload = m.group(1), m.group(2)
        data = base64.b64decode(re.sub(r"\s", "", payload))
        ext = EXT.get(kind, kind)
        name = f"{hashlib.sha256(data).hexdigest()[:16]}.{ext}"
        if name not in originals:
            (tmp / name).write_bytes(data)
            originals[name] = ext == "jpg"
        extra = f' data-full="images/full/{name}" data-thumb="images/thumb/{name}"' if originals[name] else ""
        return f'src="images/display/{name}"{extra}'

    html = DATA_URI.sub(swap, html)

    def process(item):
        name, is_jpeg = item
        if is_jpeg:
            jpeg_variant(tmp / name, DISPLAY / name, DISPLAY_PX, DISPLAY_Q)
            jpeg_variant(tmp / name, FULL / name, FULL_PX, FULL_Q)
            jpeg_variant(tmp / name, THUMB / name, THUMB_PX, THUMB_Q)
        else:
            shutil.copyfile(tmp / name, DISPLAY / name)

    with concurrent.futures.ThreadPoolExecutor() as pool:
        list(pool.map(process, originals.items()))
    stats = (len(originals), sum((tmp / n).stat().st_size for n in originals))
    shutil.rmtree(tmp)
    return html, stats


# ------------------------------------------------------------ tiny DOM --

VOID = {"img", "br", "meta", "link", "input", "hr", "source", "area", "col", "wbr"}


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent, self.children = tag, dict(attrs), parent, []

    def all(self, tag=None, cls=None, **attrs):
        for c in self.children:
            if isinstance(c, Node):
                if ((tag is None or c.tag == tag)
                        and (cls is None or cls in c.attrs.get("class", "").split())
                        and all(c.attrs.get(k) == v for k, v in attrs.items())):
                    yield c
                yield from c.all(tag, cls, **attrs)

    def one(self, tag=None, cls=None, **attrs):
        return next(self.all(tag, cls, **attrs), None)

    def text(self):
        return re.sub(r"\s+", " ", "".join(
            c if isinstance(c, str) else c.text() for c in self.children)).strip()

    def lines(self):
        """Text split on <br>."""
        parts, buf = [], ""
        for c in self.children:
            if isinstance(c, Node) and c.tag == "br":
                parts.append(buf)
                buf = ""
            else:
                buf += c if isinstance(c, str) else c.text()
        parts.append(buf)
        return [re.sub(r"\s+", " ", p).strip() for p in parts if p.strip()]


class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = self.cur = Node("#root", {}, None)

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.cur)
        self.cur.children.append(node)
        if tag not in VOID:
            self.cur = node

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.children.append(data)


def parse(html):
    p = Parser()
    p.feed(html)
    return p.root


# --------------------------------------------------------- content model --

class ExportChanged(Exception):
    pass


def need(value, what):
    if value is None or value == "" or value == []:
        raise ExportChanged(f"couldn't find {what} in the export")
    return value


def photo(img):
    p = {"src": img.attrs["src"], "alt": img.attrs.get("alt", "")}
    for key in ("full", "thumb"):
        if img.attrs.get(f"data-{key}"):
            p[key] = img.attrs[f"data-{key}"]
    return p


def extract_content(html):
    doc = parse(html)

    # Header / contact
    header = need(doc.one("header"), "the header")
    contact = need(header.one(cls="contact"), "the contact block")
    def link(test):
        return next((a for a in contact.all("a") if test(a.attrs.get("href", ""))), None)

    tel = need(link(lambda h: h.startswith("tel:")), "phone link")
    mail = link(lambda h: h.startswith("mailto:"))
    fb = link(lambda h: "facebook.com" in h)
    line = re.search(r"LINE:\s*([\w.-]+)", " \n ".join(contact.lines()))
    contact_name = contact.one("strong")
    site = {
        "name": need(header.one("h1"), "site name").text(),
        "tagline": header.one("small").text() if header.one("small") else "",
        "logo": photo(need(header.one("img"), "logo")),
        "contact": {
            "label": contact_name.text() if contact_name else "Contact",
            "phone": tel.text(), "tel": tel.attrs["href"],
            "line": line.group(1) if line else "",
            "email": mail.text() if mail else "",
            "facebook": fb.attrs["href"] if fb else "",
        },
    }

    # Intro above the map
    map_panel = need(doc.one(id="mapPanel"), "the map panel")
    intro = map_panel.one(cls="intro")
    site["intro"] = {
        "eyebrow": intro.one(cls="eyebrow").text() if intro and intro.one(cls="eyebrow") else "",
        "title": intro.one("h2").text() if intro and intro.one("h2") else "",
        "text": intro.one("p").text() if intro and intro.one("p") else "",
    }

    # Map pins from the page script: {id:'rawai',name:'…',coords:[lat,lng]}
    pins = {m.group(1): {"name": m.group(2), "coords": [float(m.group(3)), float(m.group(4))]}
            for m in re.finditer(r"\{id:'(\w+)',name:'((?:[^'\\]|\\.)*)',coords:\[([-\d.]+),([-\d.]+)\]\}", html)}
    need(pins, "map pin data")

    projects = []
    for art in doc.all("article"):
        pid = art.attrs.get("id", "")
        if not pid.endswith("Project"):
            continue
        pid = pid[: -len("Project")]
        pin = need(pins.get(pid), f"a map pin for project '{pid}'")
        hero = need(art.one("img", cls="hero"), f"hero photo for '{pid}'")
        style = hero.attrs.get("style", "")
        eyebrow = art.one(cls="eyebrow").text() if art.one(cls="eyebrow") else ""
        num, _, rest = eyebrow.partition(" / ")
        area = rest.split(" · ")[0].strip()
        pin_note = re.search(r"\(([^)]*)\)\s*$", pin["name"])

        location, notes = "", []
        for p in art.all("p"):
            strong = p.one("strong")
            if strong and strong.text().lower() == "location":
                lines = [l for l in p.lines() if l.lower() != "location"]
                location, notes = (lines[0] if lines else ""), lines[1:]

        subtitle = art.one("p", cls="muted")
        projects.append({
            "id": pid,
            "number": num.strip(),
            "area": area.title(),
            "title": need(art.one("h2"), f"title for '{pid}'").text(),
            "subtitle": subtitle.text() if subtitle else "",
            "hero": {**photo(hero), **({"fit": "contain"} if "contain" in style else {}),
                     **({"bg": m.group(1)} if (m := re.search(r"background:\s*(#[0-9a-fA-F]{3,8})", style)) else {})},
            "photos": [photo(i) for i in art.one(cls="thumbs").all("img")] if art.one(cls="thumbs") else [photo(hero)],
            "location": location,
            "notes": notes,
            "links": [{"label": a.text(), "href": a.attrs["href"],
                       "primary": "secondary" not in a.attrs.get("class", "")}
                      for a in art.all("a", cls="btn")],
            "coords": pin["coords"],
            "pinNote": pin_note.group(1) if pin_note else "",
        })
    need(projects, "project cards")

    def gallery(panel_id, title_default):
        panel = doc.one(id=panel_id)
        if panel is None:
            return {"title": title_default, "photos": []}
        h = panel.one("h2")
        return {"title": h.text() if h else title_default, "photos": [photo(i) for i in panel.all("img")]}

    footer = doc.one("footer")
    tag = footer.one("p", cls="legal-tag") if footer else None
    # Footer small print: skip the tagline and the contact line (shown elsewhere).
    footer_notes = [p.text() for p in (footer.all("p") if footer else [])
                    if p is not tag and not any(a.attrs.get("href", "").startswith("tel:") for a in p.all("a"))]

    # Legal dialogs: kept as the export's own HTML, minus the close form.
    legal = []
    for m in re.finditer(r'<dialog class="legal-dialog" id="([\w-]+)"[^>]*>(.*?)</dialog>', html, re.S):
        body = re.sub(r'<form method="dialog">.*?</form>', "", m.group(2), flags=re.S)
        title = re.search(r"<h2[^>]*>(.*?)</h2>", body, re.S)
        body = re.sub(r"<h2[^>]*>.*?</h2>", "", body, count=1, flags=re.S).strip()
        legal.append({"id": m.group(1), "title": htmllib.unescape(re.sub("<[^>]+>", "", title.group(1))) if title else m.group(1),
                      "html": body})
    order = [a.attrs["href"][1:] for a in footer.all("a") if a.attrs.get("href", "").startswith("#")] if footer else []
    legal.sort(key=lambda d: order.index(d["id"]) if d["id"] in order else 99)

    return {
        "site": site,
        "projects": projects,
        "galleries": [
            {"id": "home-murals", **gallery("homePanel", "Home Murals")},
            {"id": "portraits", **gallery("portraitPanel", "Portraits")},
        ],
        "footer": {
            "tag": tag.text() if tag else "",
            "notes": footer_notes,
        },
        "legal": legal,
    }


def add_dimensions(content):
    """Record each display photo's size so the page can reserve space (no layout jump)."""
    photos = []

    def walk(o):
        if isinstance(o, dict):
            if "src" in o and o["src"].startswith("images/"):
                photos.append(o)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(content)
    dims = sips_dims(sorted({ROOT / p["src"] for p in photos}))
    for p in photos:
        w, h = dims[pathlib.Path(p["src"]).name]
        p["w"], p["h"] = w, h


def main(src_path):
    html = pathlib.Path(src_path).expanduser().read_text(encoding="utf-8")
    html, (count, original_bytes) = extract_photos(html)
    try:
        content = extract_content(html)
    except ExportChanged as e:
        sys.exit(f"ERROR: {e}.\nThe export's layout may have changed; tools/build_site.py needs updating.")
    add_dimensions(content)
    CONTENT.parent.mkdir(exist_ok=True)
    CONTENT.write_text(json.dumps(content, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    def mb(d):
        return sum(f.stat().st_size for f in d.iterdir()) / 1e6

    print(f"photos: {count} originals ({original_bytes / 1e6:.1f} MB) -> "
          f"thumb {mb(THUMB):.1f} MB, display {mb(DISPLAY):.1f} MB, full {mb(FULL):.1f} MB")
    print(f"content: {len(content['projects'])} map projects, "
          + ", ".join(f"{len(g['photos'])} {g['title'].lower()}" for g in content["galleries"])
          + f", {len(content['legal'])} legal pages -> data/content.json")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
