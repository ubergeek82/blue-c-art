#!/usr/bin/env python3
"""Turn a self-contained Blue C Art HTML export into a fast-loading site.

Usage (macOS, no extra installs needed):
    python3 tools/build_site.py ~/Downloads/Blue_C_Art_Map_V57.html

What it does:
  * Pulls every embedded base64 photo (src="data:image/...") out of the HTML.
  * Saves two sizes of each JPEG with macOS `sips`:
      images/display/  - up to 960px, used on the page (cards, thumbnails, popups)
      images/full/     - up to 1800px, loaded only in the full-screen viewer
    Other formats (e.g. the WebP logo) are copied unchanged into images/display/.
  * Adds lazy loading so photos download only when scrolled to / opened.
  * Points the viewer at the full-size photo (data-full attribute).
  * Writes index.html in the repo root. images/ is rebuilt from scratch.
"""
import base64
import concurrent.futures
import hashlib
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

DISPLAY_PX, DISPLAY_Q = 960, 45  # sips quality scale runs high; 45 is visually clean
FULL_PX, FULL_Q = 1800, 65

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMAGES = ROOT / "images"
DISPLAY, FULL = IMAGES / "display", IMAGES / "full"
EXT = {"jpeg": "jpg", "jpg": "jpg", "png": "png", "webp": "webp", "gif": "gif", "svg+xml": "svg"}
DATA_URI = re.compile(r'src="data:image/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)"')
IMG_TAG = re.compile(r"<img\b[^>]*>")
# The viewer builds its photo list from each thumbnail's src; use the full size instead.
VIEWER_SRC = "map(x=>x.src)"
VIEWER_FULL = "map(x=>x.dataset.full||x.src)"
# Map pin popups each create an <img> up front; make them lazy so all 42 don't
# download on page load.
POPUP_IMG = "const img=document.createElement('img');img.src="
POPUP_LAZY = "const img=document.createElement('img');img.loading='lazy';img.src="


def longest_edge(path):
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
                         check=True, capture_output=True, text=True).stdout
    return max(int(n) for n in re.findall(r"pixel(?:Width|Height): (\d+)", out))


def jpeg_variant(src, dest, max_px, quality):
    """Resize (never upscale) and recompress; keep the original if that's smaller."""
    cmd = ["sips", "-s", "format", "jpeg", "-s", "formatOptions", str(quality)]
    if longest_edge(src) > max_px:
        cmd += ["-Z", str(max_px)]
    subprocess.run(cmd + [str(src), "--out", str(dest)], check=True, capture_output=True)
    if dest.stat().st_size >= src.stat().st_size:
        shutil.copyfile(src, dest)


def main(src_path):
    html = pathlib.Path(src_path).expanduser().read_text(encoding="utf-8")

    if IMAGES.exists():
        shutil.rmtree(IMAGES)
    DISPLAY.mkdir(parents=True)
    FULL.mkdir()
    tmp = pathlib.Path(tempfile.mkdtemp())

    originals = {}  # name -> (original path, is_jpeg)

    def extract(m):
        kind, payload = m.group(1), m.group(2)
        data = base64.b64decode(re.sub(r"\s", "", payload))
        ext = EXT.get(kind, kind)
        name = f"{hashlib.sha256(data).hexdigest()[:16]}.{ext}"
        if name not in originals:
            (tmp / name).write_bytes(data)
            originals[name] = ext == "jpg"
        if originals[name]:
            return f'src="images/display/{name}" data-full="images/full/{name}"'
        return f'src="images/display/{name}"'

    html = DATA_URI.sub(extract, html)

    def process(item):
        name, is_jpeg = item
        src = tmp / name
        if is_jpeg:
            jpeg_variant(src, DISPLAY / name, DISPLAY_PX, DISPLAY_Q)
            jpeg_variant(src, FULL / name, FULL_PX, FULL_Q)
        else:
            shutil.copyfile(src, DISPLAY / name)

    with concurrent.futures.ThreadPoolExecutor() as pool:
        list(pool.map(process, originals.items()))
    original_bytes = sum((tmp / n).stat().st_size for n in originals)
    shutil.rmtree(tmp)

    # Lazy-load every image except the header logo (first <img>).
    first = True

    def lazy(m):
        nonlocal first
        tag = m.group(0)
        if first:
            first = False
            return tag
        if "loading=" not in tag:
            tag = tag.replace("<img", '<img loading="lazy" decoding="async"', 1)
        return tag

    html = IMG_TAG.sub(lazy, html)

    hooks = html.count(VIEWER_SRC)
    html = html.replace(VIEWER_SRC, VIEWER_FULL)
    if hooks == 0:
        print("WARNING: viewer code not found; full-size photos won't be used in the viewer.")
    if POPUP_IMG not in html:
        print("WARNING: map popup code not found; popup photos will load eagerly.")
    html = html.replace(POPUP_IMG, POPUP_LAZY)

    (ROOT / "index.html").write_text(html, encoding="utf-8")

    def mb(d):
        return sum(f.stat().st_size for f in d.iterdir()) / 1e6

    print(f"index.html:      {len(html.encode()) / 1e6:.2f} MB")
    print(f"original photos: {len(originals)} files, {original_bytes / 1e6:.1f} MB")
    print(f"images/display:  {mb(DISPLAY):.1f} MB")
    print(f"images/full:     {mb(FULL):.1f} MB")
    print(f"viewer hooks updated: {hooks}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
