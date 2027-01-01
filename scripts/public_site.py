"""Validate and regenerate the public photography sitemap; standard library only."""
import argparse
import json
import re
import sys
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, unquote
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://wny3rdalarm716-hub.github.io/wny3rdalarm.github.io/"
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
IMG = "http://www.google.com/schemas/sitemap-image/1.1"
STATIC = {
    "index.html": [],
    "ambient.html": [],
    "galleries/buffalo.html": ["lily-engine-4.jpg"],
    "galleries/armor.html": ["fire-station-night.jpg"],
    "galleries/fire-apparatus.html": ["lily-engine-4.jpg", "scranton-rescue-7.jpg", "fire-station-night.jpg", "rescue-truck-night.jpg"],
    "galleries/hamburg-southtowns.html": ["blake-rescue7.png", "blake-truck6.png", "blake-hazmat203.jpg"],
    "galleries/fire-apparatus-guide.html": ["lily-engine-4.jpg", "blake-truck6.png"],
    "links.html": [], "apparatus-history.html": ["hamburg-1927-federal.webp", "hamburg-former-rescue-5.webp", "hamburg-former-rescue-7-1997.webp"], "featured-department.html": [],
    "changelog.html": [], "department-directory.html": [], "recent-photos.html": [],
    "photo-request.html": [], "photography-policy.html": [],
    "media-kit.html": ["lily-engine-4.jpg"], "join.html": [],
    "fire-history-resources.html": [],
    "submit-photo.html": [], "department-spotlights.html": [], "buffalo-fire-history.html": [], "orchard-park-fire-history.html": ["orchard-park-1937-buick.webp"],
}

def page_url(path):
    return BASE + ("" if path == "index.html" else path)

def catalog():
    return json.loads((ROOT / "photo-catalog.json").read_text(encoding="utf-8"))

def pages():
    out = dict(STATIC)
    for item in catalog():
        slug, file = item["slug"], item["file"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            raise ValueError("Invalid catalog slug: " + slug)
        if Path(file).name != file or not re.fullmatch(r"[A-Za-z0-9_.-]+", file):
            raise ValueError("Invalid photo filename: " + file)
        path = "photos/" + slug + ".html"
        if path in out:
            raise ValueError("Duplicate photo slug: " + slug)
        out[path] = [file]
    return out

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.refs = []
        self.canonical = []
        self.noindex = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and a.get("name", "").lower() in ("robots", "googlebot"):
            self.noindex |= "noindex" in a.get("content", "").lower()
        if tag == "link" and "canonical" in a.get("rel", "").lower().split():
            self.canonical.append(a.get("href", ""))
        for k in ("href", "src", "poster"):
            if a.get(k):
                self.refs.append(a[k])
        if a.get("srcset") and not a["srcset"].startswith("data:"):
            self.refs.extend(x.strip().split()[0] for x in a["srcset"].split(",") if x.strip())
    handle_startendtag = handle_starttag

def local_path(ref, source):
    if not ref or ref.startswith(("#", "data:", "mailto:", "tel:", "javascript:", "blob:")):
        return None
    u = urlsplit(urljoin(page_url(source), ref))
    b = urlsplit(BASE)
    if (u.scheme, u.netloc) != (b.scheme, b.netloc) or not u.path.startswith(b.path):
        return None
    p = unquote(u.path[len(b.path):])
    return p + "index.html" if not p or p.endswith("/") else p

def check():
    issues = []
    entries = pages()
    for path, images in entries.items():
        f = ROOT / path
        if not f.is_file():
            issues.append("Missing sitemap page: " + path)
            continue
        doc = Page()
        doc.feed(f.read_text(encoding="utf-8"))
        if doc.noindex or doc.canonical != [page_url(path)]:
            issues.append("Invalid canonical/noindex: " + path)
        for image in images:
            if not (ROOT / "images" / image).is_file():
                issues.append("Missing sitemap image: " + image)
        for ref in doc.refs:
            target = local_path(ref, path)
            if target is None:
                continue
            # Never inspect internal operations, staff or other out-of-scope pages.
            scoped = target in entries or target.startswith(("photos/", "galleries/", "images/"))
            if scoped and not (ROOT / target).is_file():
                issues.append(path + " -> " + ref)
    for item in catalog():
        thumb = item.get("thumbnail")
        if thumb and (Path(thumb).name != thumb or not (ROOT / "images/optimized" / thumb).is_file()):
            issues.append("Missing or invalid thumbnail: " + thumb)
    return sorted(set(issues))

def generate():
    ET.register_namespace("", NS)
    ET.register_namespace("image", IMG)
    root = ET.Element("{" + NS + "}urlset")
    for path, images in pages().items():
        node = ET.SubElement(root, "{" + NS + "}url")
        ET.SubElement(node, "{" + NS + "}loc").text = page_url(path)
        for image in images:
            im = ET.SubElement(node, "{" + IMG + "}image")
            ET.SubElement(im, "{" + IMG + "}loc").text = BASE + "images/" + image
    ET.indent(root, space="  ")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True) + b"\n"

def signature(raw):
    root = ET.fromstring(raw)
    rows = []
    for node in root.findall("{" + NS + "}url"):
        loc = node.findtext("{" + NS + "}loc")
        images = sorted(x.text for x in node.findall(".//{" + IMG + "}loc"))
        rows.append((loc, tuple(images)))
    return sorted(rows)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="Regenerate checked-in sitemap")
    ap.add_argument("--output", type=Path, help="Write a separate sitemap candidate")
    args = ap.parse_args()
    issues = check()
    generated = generate()
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(generated)
    target = ROOT / "sitemap.xml"
    if issues:
        print("\n".join(issues), file=sys.stderr)
        return 1
    if args.write:
        target.write_bytes(generated)
    elif signature(target.read_bytes()) != signature(generated):
        print("Sitemap is stale. Run python scripts/public_site.py --write, then commit sitemap.xml.", file=sys.stderr)
        return 1
    print("Validated", len(pages()), "public pages, their local photography references, and sitemap.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
