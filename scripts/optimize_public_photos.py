"""Generate smaller WebP alternatives for catalogued public photographs.

Keep original images, captions, credits and social preview metadata intact.
Only change static public archive/gallery markup after verifying each derivative.
"""
import json
import re
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CATALOG = json.loads((ROOT / "photo-catalog.json").read_text(encoding="utf-8"))
OUT = ROOT / "images" / "optimized"
OUT.mkdir(parents=True, exist_ok=True)
pages = [
    ROOT / "index.html",
    ROOT / "department-directory.html",
    ROOT / "recent-photos.html",
    ROOT / "featured-department.html",
    ROOT / "galleries" / "fire-apparatus.html",
    ROOT / "galleries" / "buffalo.html",
    ROOT / "galleries" / "armor.html",
    ROOT / "galleries" / "hamburg-southtowns.html",
    ROOT / "galleries" / "fire-apparatus-guide.html",
] + [ROOT / "photos" / (p["slug"] + ".html") for p in CATALOG]

sources = {}
report = []
seen_stems = set()
for item in CATALOG:
    name = item["file"]
    if not re.fullmatch(r"[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)", name, re.I):
        raise ValueError("Unexpected catalog filename")
    original = ROOT / "images" / name
    if original.stem.lower() in seen_stems:
        raise ValueError("Duplicate photo stem: " + original.stem)
    seen_stems.add(original.stem.lower())
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", item["slug"]):
        raise ValueError("Invalid photo slug")
    with Image.open(original) as raw:
        image = ImageOps.exif_transpose(raw)
        image = image.convert("RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB")
    if image.width < 1 or image.height < 1:
        raise ValueError("Invalid image dimensions")
    variants = []
    seen = set()
    for target in (800, 1600):
        thumbnail = image.copy()
        thumbnail.thumbnail((target, target), Image.Resampling.LANCZOS)
        if thumbnail.width in seen:
            continue
        seen.add(thumbnail.width)
        out = OUT / f"{original.stem}-{target}.webp"
        tmp = out.with_suffix(".tmp")
        thumbnail.save(tmp, format="WEBP", quality=84, method=6)
        with Image.open(tmp) as verify:
            verify.load()
            if verify.size != thumbnail.size:
                raise ValueError("Derivative dimensions mismatch")
        if tmp.stat().st_size >= original.stat().st_size:
            tmp.unlink()
            continue
        tmp.replace(out)
        variants.append((out.name, thumbnail.width))
        report.append({"original": name, "variant": out.name, "original_bytes": original.stat().st_size, "optimized_bytes": out.stat().st_size})
    if variants:
        sources[name] = sorted(variants, key=lambda item: item[1])
        small = next((v[0] for v in variants if v[0].endswith("-800.webp")), None)
        if small:
            item["thumbnail"] = small

# Catalog changes are proposed for review together with the derivatives.
(ROOT / "photo-catalog.json").write_text(json.dumps(CATALOG, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

# Only match literal static <img> tags outside existing <picture> elements and scripts.
pattern = re.compile(r"<picture\b[\s\S]*?</picture>|<script\b[\s\S]*?</script>|<img\b[^>]*>", re.I)
for page in pages:
    html = page.read_text(encoding="utf-8")
    def replace(match):
        tag = match.group()
        if not tag.lower().startswith("<img"):
            return tag
        src = re.search(r'\bsrc="((?:\.\./)?images/([^/"]+))"', tag)
        if not src or src.group(2) not in sources:
            return tag
        prefix = "../" if src.group(1).startswith("../") else ""
        srcset = ", ".join(f"{prefix}images/optimized/{name} {width}w" for name, width in sources[src.group(2)])
        sizes = "(max-width: 760px) 92vw, 1000px" if page.parent.name == "photos" else "(max-width: 480px) 92vw, (max-width: 760px) 45vw, 350px"
        return f'<picture><source type="image/webp" srcset="{srcset}" sizes="{sizes}">{tag}</picture>'
    changed = pattern.sub(replace, html)
    if changed != html:
        page.write_text(changed, encoding="utf-8")

(ROOT / "scripts" / "photo-optimization-report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
print(json.dumps(report, indent=2))
if not report:
    print("No smaller derivatives found; originals retained.")
