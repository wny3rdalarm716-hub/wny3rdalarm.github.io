"""Produce a scoped change summary without publishing commit messages or private data."""
import argparse
import subprocess
from pathlib import Path
from public_site import ROOT, pages

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--head", default="HEAD")
    ap.add_argument("--output", type=Path, required=True)
    args = ap.parse_args()
    if not args.base or args.base == "0" * 40:
        raise SystemExit("No reliable comparison base")
    raw = subprocess.check_output(["git", "diff", "--name-only", "-z", args.base, args.head], cwd=ROOT)
    changed = set(raw.decode().rstrip("\0").split("\0"))
    archive = set(pages())
    photo_pages = sorted(p for p in changed if p in archive and p.startswith("photos/"))
    gallery_pages = sorted(p for p in changed if p in archive and p.startswith("galleries/"))
    other = sorted(p for p in changed if p in archive and not p.startswith(("photos/", "galleries/")))
    variants = sum(p.startswith("images/optimized/") for p in changed)
    lines = ["# WNY 3RD ALARM — website change summary", "", "Automatically generated from public photography changes. This is a source-change summary, not confirmation of live deployment.", ""]
    for title, items in (("Photo share pages", photo_pages), ("Photography galleries", gallery_pages), ("Other public pages", other)):
        if items:
            lines += ["## " + title, ""] + ["- " + p for p in items] + [""]
    if variants:
        lines += ["- Optimized photo assets changed: " + str(variants)]
    if "photo-catalog.json" in changed:
        lines += ["- Photography catalog updated."]
    if "sitemap.xml" in changed:
        lines += ["- Public sitemap updated."]
    if any(p.startswith("scripts/") or p.startswith(".github/workflows/") for p in changed):
        lines += ["- Repository maintenance tooling changed."]
    if len(lines) == 4:
        lines += ["No tracked public photography changes."]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text("\n".join(lines) + "\n", encoding="utf-8")

if __name__ == "__main__":
    main()
